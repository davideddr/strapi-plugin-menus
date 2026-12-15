import type { Core } from '@strapi/strapi';

import { PLUGIN_ID, UID_MENU, UID_MENU_ITEM } from './constants';
import { assignDefaultLocale } from './migrations/assign-default-locale';
import { rebuildDrafts } from './migrations/draft-and-publish';
import { isDraftAndPublishEnabled } from './utils/document-params';
import { getService } from './utils/get-service';

const bootstrap = async ({ strapi }: { strapi: Core.Strapi }) => {
  const draftAndPublish = isDraftAndPublishEnabled(strapi);

  await strapi
    .service('admin::permission')
    .actionProvider.registerMany([
      { section: 'plugins', displayName: 'Read', uid: 'read', pluginName: PLUGIN_ID },
      { section: 'plugins', displayName: 'Create', uid: 'create', pluginName: PLUGIN_ID },
      { section: 'plugins', displayName: 'Update', uid: 'update', pluginName: PLUGIN_ID },
      { section: 'plugins', displayName: 'Delete', uid: 'delete', pluginName: PLUGIN_ID },
      ...(draftAndPublish
        ? [{ section: 'plugins', displayName: 'Publish', uid: 'publish', pluginName: PLUGIN_ID }]
        : []),
    ]);

  const defaultLocale = await getService(strapi, 'i18n').getDefaultLocale();

  // Locales first: with both options enabled at the same start, the drafts are
  // rebuilt in the locale of each menu.
  if (defaultLocale) {
    // Menus are saved with their items, so both tables are updated together.
    await strapi.db.transaction(async () => {
      for (const uid of [UID_MENU, UID_MENU_ITEM] as const) {
        await assignDefaultLocale(strapi, uid, defaultLocale);
      }
    });
  }

  if (draftAndPublish) {
    await rebuildDrafts(strapi);
  }
};

export default bootstrap;
