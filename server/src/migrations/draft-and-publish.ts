import type { Core } from '@strapi/strapi';
import { contentTypes as contentTypesUtils } from '@strapi/utils';

import { UID_MENU, UID_MENU_ITEM } from '../constants';
import { ALL_LOCALES } from '../utils/document-params';
import { getService } from '../utils/get-service';

type ContentTypes = Record<string, any> | undefined;

interface SyncEvent {
  oldContentTypes?: ContentTypes;
  contentTypes?: ContentTypes;
}

let isPending = false;

/**
 * Sets `options.draftAndPublish` on menus and menu items. Called in `register`,
 * before the database models are built from the content types.
 */
export const enableDraftAndPublish = (strapi: Core.Strapi) => {
  [UID_MENU, UID_MENU_ITEM].forEach((uid) => {
    const contentType = strapi.contentType(uid as any) as any;

    contentType.options = { ...contentType.options, draftAndPublish: true };
  });
};

/**
 * Whether Draft & Publish has just been enabled on menus, comparing the schema
 * saved at the previous start with the current one. Strapi compares the same
 * schemas to clone the existing (published) entries into drafts.
 */
export const isDraftAndPublishJustEnabled = ({ oldContentTypes, contentTypes }: SyncEvent) => {
  const oldMenu = oldContentTypes?.[UID_MENU];
  const menu = contentTypes?.[UID_MENU];

  return Boolean(
    oldMenu &&
    menu &&
    !contentTypesUtils.hasDraftAndPublish(oldMenu) &&
    contentTypesUtils.hasDraftAndPublish(menu)
  );
};

/**
 * Registers a hook that detects when Draft & Publish is enabled on a database
 * with existing menus. The drafts are rebuilt later, in `bootstrap`, after
 * Strapi has run its own migration.
 */
export const detectDraftAndPublishEnabled = (strapi: Core.Strapi) => {
  strapi.hook('strapi::content-types.afterSync').register((event: SyncEvent) => {
    if (isDraftAndPublishJustEnabled(event)) {
      isPending = true;
    }
  });
};

/**
 * When Draft & Publish has just been enabled, Strapi keeps the existing entries
 * as the published version and clones each of them into a draft, one entry at a
 * time. Menus and their items stay published and visible to the Content API, but
 * the drafts can miss `root_menu` or `parent` when an item is cloned before the
 * entry it points to. The drafts of every menu are rebuilt from the published
 * version, in order (the menu, then parents before children), as "Discard
 * changes" does.
 *
 * It runs once, at the start that enables the option. It only rewrites drafts,
 * which are identical to the published version at that point, so running it
 * again would not change anything.
 */
export const rebuildDrafts = async (strapi: Core.Strapi) => {
  if (!isPending) {
    return;
  }

  isPending = false;

  // Every locale of every menu, when menus are localized.
  const isLocalized = getService(strapi, 'i18n').isEnabled();
  const menus = (await strapi.documents(UID_MENU).findMany({
    status: 'published',
    fields: isLocalized ? ['documentId', 'locale'] : ['documentId'],
    ...(isLocalized ? { locale: ALL_LOCALES } : {}),
  } as any)) as unknown as Array<{ documentId: string; locale?: string | null }>;

  let failed = 0;

  for (const { documentId, locale } of menus) {
    try {
      await getService(strapi, 'menu').discardDraft(documentId, isLocalized ? { locale } : {});
    } catch (error) {
      failed += 1;
      strapi.log.error(
        `[menus] Could not rebuild the draft of menu ${documentId}${locale ? ` (${locale})` : ''}: ${(error as Error).message}. ` +
          'Its published version is not affected; use "Discard changes" in the admin panel to rebuild it.'
      );
    }
  }

  strapi.log.info(
    `[menus] Draft & Publish enabled: rebuilt the drafts of ${menus.length - failed} of ${menus.length} menus from their published version.`
  );
};

/**
 * For tests only.
 */
export const resetPendingMigration = (value = false) => {
  isPending = value;
};
