import { describe, expect, it } from 'vitest';

import { getMenuStatus } from '../status';

const v = (documentId: string, updatedAt: string) => ({ documentId, updatedAt });

describe('getMenuStatus', () => {
  const menu = v('m1', '2026-01-01T10:00:00.000Z');
  const items = [v('a', '2026-01-01T10:00:00.000Z'), v('b', '2026-01-01T10:00:00.000Z')];

  it('is `draft` without a published version', () => {
    expect(
      getMenuStatus({ draft: menu, published: null, draftItems: items, publishedItems: [] })
    ).toBe('draft');
  });

  it('is `published` when the draft matches the published version', () => {
    expect(
      getMenuStatus({ draft: menu, published: menu, draftItems: items, publishedItems: items })
    ).toBe('published');
  });

  it('is `modified` when the menu or an item was updated after the publication', () => {
    const later = '2026-01-02T10:00:00.000Z';

    expect(
      getMenuStatus({
        draft: v('m1', later),
        published: menu,
        draftItems: items,
        publishedItems: items,
      })
    ).toBe('modified');
    expect(
      getMenuStatus({
        draft: menu,
        published: menu,
        draftItems: [items[0], v('b', later)],
        publishedItems: items,
      })
    ).toBe('modified');
  });

  it('is `modified` when items were added or deleted', () => {
    expect(
      getMenuStatus({ draft: menu, published: menu, draftItems: [items[0]], publishedItems: items })
    ).toBe('modified');
    expect(
      getMenuStatus({
        draft: menu,
        published: menu,
        draftItems: [items[0], v('c', '2026-01-01T09:00:00.000Z')],
        publishedItems: items,
      })
    ).toBe('modified');
  });
});
