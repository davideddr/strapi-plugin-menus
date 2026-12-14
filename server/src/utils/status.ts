export type MenuStatus = 'draft' | 'published' | 'modified';

export interface VersionInfo {
  documentId: string;
  updatedAt?: string | Date | null;
  publishedAt?: string | Date | null;
}

export interface MenuVersions {
  draft?: VersionInfo | null;
  published?: VersionInfo | null;
  draftItems: VersionInfo[];
  publishedItems: VersionInfo[];
}

const toTime = (value: VersionInfo['updatedAt']) => (value ? new Date(value).getTime() : 0);

/**
 * A version is modified when it was updated after its published counterpart, as
 * in the content manager: publishing copies `updatedAt` from the draft, and
 * discarding a draft copies it back from the published version.
 */
const isModified = (draft: VersionInfo, published: VersionInfo) =>
  toTime(draft.updatedAt) > toTime(published.updatedAt);

/**
 * Publication status of a menu and its items:
 * - `draft`: the menu has never been published, or it was unpublished;
 * - `modified`: the menu or one of its items changed since the last publication,
 *   including items added or deleted;
 * - `published`: the draft and the published version are the same.
 */
export const getMenuStatus = ({
  draft,
  published,
  draftItems,
  publishedItems,
}: MenuVersions): MenuStatus => {
  if (!published) {
    return 'draft';
  }

  if (!draft) {
    return 'published';
  }

  if (isModified(draft, published) || draftItems.length !== publishedItems.length) {
    return 'modified';
  }

  const publishedById = new Map(publishedItems.map((item) => [item.documentId, item]));

  const hasItemChanges = draftItems.some((item) => {
    const publishedItem = publishedById.get(item.documentId);

    return !publishedItem || isModified(item, publishedItem);
  });

  return hasItemChanges ? 'modified' : 'published';
};
