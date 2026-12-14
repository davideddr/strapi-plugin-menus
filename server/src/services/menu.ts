import omit from 'lodash/omit';
import { factories, type Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';

import { UID_MENU, UID_MENU_ITEM } from '../constants';
import { getDocumentParams, isDraftAndPublishEnabled } from '../utils/document-params';
import { getService } from '../utils/get-service';
import { sortParentsFirst, type ItemInput } from '../utils/items';
import { getMenuStatus, type MenuStatus, type VersionInfo } from '../utils/status';

type Params = Record<string, any> & { data?: Record<string, any> };

export interface MenuPublicationMeta {
  status: MenuStatus;
  publishedAt: string | Date | null;
}

const MENU_OMIT_KEYS = [
  'id',
  'documentId',
  'items',
  'createdAt',
  'updatedAt',
  'createdBy',
  'updatedBy',
];

const VERSION_FIELDS = ['documentId', 'updatedAt', 'publishedAt'];

const menuService = factories.createCoreService(
  UID_MENU,
  ({ strapi }: { strapi: Core.Strapi }) => ({
    /**
     * Creates a menu with its items. With Draft & Publish enabled the menu is
     * created as a draft, and published as well when `status` is `published`.
     */
    async create(params: Params = {}) {
      const { data = {}, status, ...query } = params;
      const items = data.items as ItemInput[] | undefined;
      const publish = this.shouldPublish(status);

      await this.assertSlugAvailable(data.slug);

      const documentId = await strapi.db.transaction(async () => {
        const menu = await strapi.documents(UID_MENU).create({
          ...getDocumentParams(strapi),
          data: omit(data, MENU_OMIT_KEYS) as any,
        });

        if (items) {
          await getService(strapi, 'menu-item').syncItems(menu.documentId, items);
        }

        if (publish) {
          await this.publishVersions(menu.documentId);
        }

        return menu.documentId;
      });

      return this.findSaved(documentId, query, status);
    },

    /**
     * Updates a menu and its items. With Draft & Publish enabled only the draft
     * is changed, and published as well when `status` is `published`.
     */
    async update(documentId: string, params: Params = {}) {
      const { data = {}, status, ...query } = params;
      const items = data.items as ItemInput[] | undefined;
      const publish = this.shouldPublish(status);

      const menu = await strapi.documents(UID_MENU).findOne({
        ...getDocumentParams(strapi),
        documentId,
        fields: ['documentId'],
      });

      if (!menu) {
        return null;
      }

      if (data.slug !== undefined) {
        await this.assertSlugAvailable(data.slug, documentId);
      }

      await strapi.db.transaction(async () => {
        await strapi.documents(UID_MENU).update({
          ...getDocumentParams(strapi),
          documentId,
          data: omit(data, MENU_OMIT_KEYS) as any,
        });

        if (items) {
          await getService(strapi, 'menu-item').syncItems(documentId, items);
        }

        if (publish) {
          await this.publishVersions(documentId);
        }
      });

      return this.findSaved(documentId, query, status);
    },

    async delete(documentId: string, params: Params = {}) {
      const menu = await strapi.documents(UID_MENU).findOne({ ...params, documentId });

      if (!menu) {
        return null;
      }

      await strapi.db.transaction(async () => {
        await getService(strapi, 'menu-item').deleteByMenu(documentId);
        await strapi.documents(UID_MENU).delete({ documentId });
      });

      return menu;
    },

    /**
     * Publishes the draft of a menu and of its items. Items deleted from the draft
     * are deleted from the published menu too. Returns the draft, or `null` if the
     * menu does not exist.
     */
    async publish(documentId: string, params: Params = {}) {
      this.assertDraftAndPublish();

      if (!(await this.findDraft(documentId))) {
        return null;
      }

      await strapi.db.transaction(() => this.publishVersions(documentId));

      return this.findDraftWith(documentId, params);
    },

    /**
     * Removes the published version of a menu and of its items. The drafts are
     * kept. Returns the draft, or `null` if the menu does not exist.
     */
    async unpublish(documentId: string, params: Params = {}) {
      this.assertDraftAndPublish();

      if (!(await this.findDraft(documentId))) {
        return null;
      }

      await strapi.db.transaction(async () => {
        // Read the items before unpublishing the menu, which unlinks them.
        const published = await getService(strapi, 'menu-item').findByMenu(documentId, {
          status: 'published',
        });

        for (const item of published) {
          await strapi.documents(UID_MENU_ITEM).unpublish({ documentId: item.documentId });
        }

        await strapi.documents(UID_MENU).unpublish({ documentId });
      });

      return this.findDraftWith(documentId, params);
    },

    /**
     * Replaces the draft of a menu and of its items with their published version:
     * items created in the draft are deleted and items deleted from the draft are
     * restored. Returns the draft, or `null` if the menu does not exist.
     */
    async discardDraft(documentId: string, params: Params = {}) {
      this.assertDraftAndPublish();

      const published = await strapi.documents(UID_MENU).findOne({
        documentId,
        status: 'published',
        fields: ['documentId'],
      } as any);

      if (!published) {
        if (await this.findDraft(documentId)) {
          throw new errors.ValidationError('This menu has never been published');
        }

        return null;
      }

      await strapi.db.transaction(async () => {
        const menuItemService = getService(strapi, 'menu-item');
        const [draftItems, publishedItems] = await Promise.all([
          menuItemService.findByMenu(documentId),
          menuItemService.findByMenu(documentId, { status: 'published', withTree: true }),
        ]);
        const publishedIds = new Set(publishedItems.map((item) => item.documentId));

        // Items that only exist as a draft are deleted.
        for (const item of draftItems) {
          if (!publishedIds.has(item.documentId)) {
            await strapi.documents(UID_MENU_ITEM).delete({ documentId: item.documentId });
          }
        }

        // The menu first, so the items can be linked to its new draft, then the
        // items with every parent before its children, for the same reason.
        await strapi.documents(UID_MENU).discardDraft({ documentId });

        for (const item of sortItems(publishedItems)) {
          await strapi.documents(UID_MENU_ITEM).discardDraft({ documentId: item.documentId });
        }
      });

      return this.findDraftWith(documentId, params);
    },

    /**
     * Publishes the draft of a menu and of its items. Must run inside a transaction.
     *
     * The menu is published first and the items after it, with every parent before
     * its children: a relation of a published entry can only point to a published
     * entry, so `root_menu` and `parent` would be lost if their target was not
     * published yet.
     */
    async publishVersions(documentId: string) {
      const menuItemService = getService(strapi, 'menu-item');
      const [draftItems, publishedItems] = await Promise.all([
        menuItemService.findByMenu(documentId, { withTree: true }),
        menuItemService.findByMenu(documentId, { status: 'published' }),
      ]);
      const draftIds = new Set(draftItems.map((item) => item.documentId));

      // Items deleted from the draft. They have no draft left, so deleting the
      // document deletes the published item.
      for (const item of publishedItems) {
        if (!draftIds.has(item.documentId)) {
          await strapi.documents(UID_MENU_ITEM).delete({ documentId: item.documentId });
        }
      }

      await strapi.documents(UID_MENU).publish({ documentId });

      for (const item of sortItems(draftItems)) {
        await strapi.documents(UID_MENU_ITEM).publish({ documentId: item.documentId });
      }
    },

    /**
     * Publication status of the given menus, by `documentId`.
     */
    async getPublicationMeta(documentIds: string[]): Promise<Map<string, MenuPublicationMeta>> {
      const result = new Map<string, MenuPublicationMeta>();

      if (!documentIds.length) {
        return result;
      }

      const menuFilters = { documentId: { $in: documentIds } };
      const itemParams = {
        filters: { root_menu: { documentId: { $in: documentIds } } },
        fields: ['documentId', 'updatedAt'],
        populate: { root_menu: { fields: ['documentId'] } },
      };

      const [drafts, published, draftItems, publishedItems] = (await Promise.all([
        strapi
          .documents(UID_MENU)
          .findMany({ status: 'draft', filters: menuFilters, fields: VERSION_FIELDS } as any),
        strapi
          .documents(UID_MENU)
          .findMany({ status: 'published', filters: menuFilters, fields: VERSION_FIELDS } as any),
        strapi.documents(UID_MENU_ITEM).findMany({ ...itemParams, status: 'draft' } as any),
        strapi.documents(UID_MENU_ITEM).findMany({ ...itemParams, status: 'published' } as any),
      ])) as unknown as Array<Array<VersionInfo & { root_menu?: { documentId: string } }>>;

      const byMenu = (items: typeof draftItems, documentId: string) =>
        items.filter((item) => item.root_menu?.documentId === documentId);

      documentIds.forEach((documentId) => {
        const publishedMenu = published.find((menu) => menu.documentId === documentId);

        result.set(documentId, {
          status: getMenuStatus({
            draft: drafts.find((menu) => menu.documentId === documentId),
            published: publishedMenu,
            draftItems: byMenu(draftItems, documentId),
            publishedItems: byMenu(publishedItems, documentId),
          }),
          publishedAt: publishedMenu?.publishedAt ?? null,
        });
      });

      return result;
    },

    shouldPublish(status: unknown) {
      return status === 'published' && isDraftAndPublishEnabled(strapi);
    },

    /**
     * The menu just saved: the published version when it was published, the
     * draft otherwise.
     */
    findSaved(documentId: string, query: Record<string, any>, status: unknown) {
      return strapi.documents(UID_MENU).findOne({
        ...query,
        ...getDocumentParams(strapi, this.shouldPublish(status) ? 'published' : 'draft'),
        documentId,
      });
    },

    findDraft(documentId: string) {
      return strapi.documents(UID_MENU).findOne({
        documentId,
        status: 'draft',
        fields: ['documentId'],
      } as any);
    },

    findDraftWith(documentId: string, params: Params) {
      return strapi.documents(UID_MENU).findOne({ ...params, documentId, status: 'draft' } as any);
    },

    assertDraftAndPublish() {
      if (!isDraftAndPublishEnabled(strapi)) {
        throw new errors.ApplicationError('Draft & Publish is not enabled for menus');
      }
    },

    async assertSlugAvailable(slug: unknown, excludeDocumentId?: string) {
      if (typeof slug !== 'string' || !slug) {
        return;
      }

      const isAvailable = await getService(strapi, 'uid').checkAvailability(
        slug,
        excludeDocumentId
      );

      if (!isAvailable) {
        throw new errors.ValidationError(`The slug ${slug} is already taken`, {
          errors: [
            {
              path: ['slug'],
              message: `The slug ${slug} is already taken`,
              name: 'ValidationError',
            },
          ],
        });
      }
    },
  })
);

/**
 * Menu items sorted with every parent before its children.
 */
const sortItems = <T extends { documentId: string; parent?: { documentId: string } | null }>(
  items: T[]
) =>
  sortParentsFirst(
    items,
    (item) => item.documentId,
    (item) => item.parent?.documentId ?? null
  );

export default menuService;
