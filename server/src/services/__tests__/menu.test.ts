import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UID_MENU, UID_MENU_ITEM } from '../../constants';

// `@strapi/strapi` cannot be loaded by vitest: only the core service factory is
// needed, without the methods inherited from the core service.
vi.mock('@strapi/strapi', () => ({
  factories: {
    createCoreService:
      (_uid: string, cfg: (opts: { strapi: unknown }) => unknown) =>
      ({ strapi }: { strapi: unknown }) =>
        cfg({ strapi }),
  },
}));
import menuService from '../menu';
import menuItemService from '../menu-item';

type Entry = { id: number; documentId: string; parent?: { documentId: string } | null };

const short = (uid: string) => (uid === UID_MENU ? 'menu' : 'item');

/**
 * Minimal Strapi mock: records every Document Service call that changes data,
 * and returns the given draft and published items of menu `m1`.
 */
const createStrapi = ({
  draftAndPublish = true,
  draftItems = [] as Entry[],
  publishedItems = [] as Entry[],
  publishedMenu = true,
}) => {
  const calls: string[] = [];
  const findManyParams: any[] = [];
  const services: Record<string, any> = {};

  const model = (uid: string) => ({
    uid,
    kind: 'collectionType',
    options: { draftAndPublish },
    attributes: { title: { type: 'string' }, root_menu: {}, parent: {} },
  });

  const documents = (uid: string) => ({
    findOne: vi.fn(async ({ documentId, status }: any) => {
      if (uid === UID_MENU && status === 'published' && !publishedMenu) {
        return null;
      }

      if (uid === UID_MENU_ITEM && status === 'published') {
        return publishedItems.find((item) => item.documentId === documentId) ?? null;
      }

      return { documentId };
    }),
    findMany: vi.fn(async (params: any) => {
      findManyParams.push(params);

      if (uid !== UID_MENU_ITEM) {
        return [];
      }

      return params.status === 'published' ? publishedItems : draftItems;
    }),
    create: vi.fn(async ({ data }: any) => {
      calls.push(`create:${short(uid)}:${data.title}`);
      return { documentId: `new-${data.title}` };
    }),
    update: vi.fn(async ({ documentId }: any) => {
      calls.push(`update:${short(uid)}:${documentId}`);
      return { documentId };
    }),
    delete: vi.fn(async ({ documentId }: any) => {
      calls.push(`delete:${short(uid)}:${documentId}`);
    }),
    publish: vi.fn(async ({ documentId }: any) => {
      calls.push(`publish:${short(uid)}:${documentId}`);
    }),
    unpublish: vi.fn(async ({ documentId }: any) => {
      calls.push(`unpublish:${short(uid)}:${documentId}`);
    }),
    discardDraft: vi.fn(async ({ documentId }: any) => {
      calls.push(`discard:${short(uid)}:${documentId}`);
    }),
  });

  const strapi: any = {
    contentType: model,
    getModel: model,
    documents,
    db: {
      transaction: (cb: () => unknown) => cb(),
      query: () => ({
        delete: vi.fn(async ({ where }: any) => {
          calls.push(`deleteDraftRow:item:${where.id}`);
        }),
      }),
    },
    plugin: () => ({ service: (name: string) => services[name] }),
  };

  services.menu = menuService({ strapi });
  services['menu-item'] = menuItemService({ strapi });
  services.uid = { checkAvailability: async () => true };

  return { strapi, calls, findManyParams, menu: services.menu, menuItem: services['menu-item'] };
};

const item = (documentId: string, parent: string | null = null, id = 0): Entry => ({
  id,
  documentId,
  parent: parent ? { documentId: parent } : null,
});

describe('menu service with Draft & Publish', () => {
  let ctx: ReturnType<typeof createStrapi>;

  describe('publish', () => {
    beforeEach(() => {
      ctx = createStrapi({
        draftItems: [item('c', 'b'), item('a'), item('b', 'a')],
        publishedItems: [item('a'), item('b', 'a'), item('x')],
      });
    });

    it('deletes removed items, then publishes the menu and its items parents first', async () => {
      await ctx.menu.publish('m1');

      expect(ctx.calls).toEqual([
        'delete:item:x',
        'publish:menu:m1',
        'publish:item:a',
        'publish:item:b',
        'publish:item:c',
      ]);
    });

    it('reads the draft and the published items of the menu', async () => {
      await ctx.menu.publish('m1');

      const itemQueries = ctx.findManyParams.filter((params) => params.filters?.root_menu);

      expect(itemQueries.map((params) => params.status).sort()).toEqual(['draft', 'published']);
      expect(itemQueries[0].filters).toEqual({ root_menu: { documentId: 'm1' } });
    });

    it('rejects circular parent relations', async () => {
      ctx = createStrapi({ draftItems: [item('a', 'b'), item('b', 'a')] });

      await expect(ctx.menu.publish('m1')).rejects.toThrow(/circular/);
    });
  });

  it('unpublishes the items and then the menu', async () => {
    ctx = createStrapi({ publishedItems: [item('a'), item('b', 'a')] });

    await ctx.menu.unpublish('m1');

    expect(ctx.calls).toEqual(['unpublish:item:a', 'unpublish:item:b', 'unpublish:menu:m1']);
  });

  describe('discardDraft', () => {
    it('deletes draft only items and restores the published menu and items parents first', async () => {
      ctx = createStrapi({
        draftItems: [item('a'), item('new')],
        publishedItems: [item('c', 'b'), item('b', 'a'), item('a')],
      });

      await ctx.menu.discardDraft('m1');

      expect(ctx.calls).toEqual([
        'delete:item:new',
        'discard:menu:m1',
        'discard:item:a',
        'discard:item:b',
        'discard:item:c',
      ]);
    });

    it('refuses to discard the draft of a menu never published', async () => {
      ctx = createStrapi({ publishedMenu: false });

      await expect(ctx.menu.discardDraft('m1')).rejects.toThrow(/never been published/);
      expect(ctx.calls).toEqual([]);
    });
  });

  it('publishes after saving when `status` is `published`', async () => {
    ctx = createStrapi({ draftItems: [item('a')] });

    await ctx.menu.update('m1', { data: { title: 'Menu' }, status: 'published' });

    expect(ctx.calls).toEqual(['update:menu:m1', 'publish:menu:m1', 'publish:item:a']);
  });

  it('only deletes the draft of an item removed from a published menu', async () => {
    ctx = createStrapi({
      draftItems: [item('a', null, 1), item('b', null, 2), item('c', null, 3)],
      publishedItems: [item('a'), item('b')],
    });

    await ctx.menuItem.syncItems('m1', [{ documentId: 'a', title: 'A' }]);

    expect(ctx.calls).toEqual(['deleteDraftRow:item:2', 'delete:item:c', 'update:item:a']);
  });

  it('deletes the published items removed from the draft with the menu', async () => {
    ctx = createStrapi({ draftItems: [item('a')], publishedItems: [item('a'), item('x')] });

    await ctx.menu.delete('m1');

    expect(ctx.calls).toEqual(['delete:item:a', 'delete:item:x', 'delete:menu:m1']);
  });
});

describe('menu service without Draft & Publish', () => {
  it('does not pass `status` to the Document Service', async () => {
    const ctx = createStrapi({
      draftAndPublish: false,
      draftItems: [item('a', null, 1), item('b', null, 2)],
    });

    await ctx.menuItem.syncItems('m1', [{ documentId: 'a', title: 'A' }]);

    expect(ctx.calls).toEqual(['delete:item:b', 'update:item:a']);
    expect(ctx.findManyParams.every((params) => !('status' in params))).toBe(true);
  });

  it('does not publish on save, even with `status`', async () => {
    const ctx = createStrapi({ draftAndPublish: false, draftItems: [item('a')] });

    await ctx.menu.update('m1', { data: { title: 'Menu' }, status: 'published' });

    expect(ctx.calls).toEqual(['update:menu:m1']);
  });

  it('refuses publication actions', async () => {
    const ctx = createStrapi({ draftAndPublish: false });

    await expect(ctx.menu.publish('m1')).rejects.toThrow(/not enabled/);
    await expect(ctx.menu.unpublish('m1')).rejects.toThrow(/not enabled/);
    await expect(ctx.menu.discardDraft('m1')).rejects.toThrow(/not enabled/);
  });
});
