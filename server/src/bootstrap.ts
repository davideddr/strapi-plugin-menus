import type { Core } from '@strapi/strapi';

import { PLUGIN_ID, UID_MENU, UID_MENU_ITEM } from './constants';
import { assignDefaultLocale } from './migrations/assign-default-locale';
import { getService } from './utils/get-service';

const bootstrap = async ({ strapi }: { strapi: Core.Strapi }) => {
  await strapi.service('admin::permission').actionProvider.registerMany([
    { section: 'plugins', displayName: 'Read', uid: 'read', pluginName: PLUGIN_ID },
    { section: 'plugins', displayName: 'Create', uid: 'create', pluginName: PLUGIN_ID },
    { section: 'plugins', displayName: 'Update', uid: 'update', pluginName: PLUGIN_ID },
    { section: 'plugins', displayName: 'Delete', uid: 'delete', pluginName: PLUGIN_ID },
  ]);

  const defaultLocale = await getService(strapi, 'i18n').getDefaultLocale();

  if (defaultLocale) {
    // Menus are saved with their items, so both tables are updated together.
    await strapi.db.transaction(async () => {
      for (const uid of [UID_MENU, UID_MENU_ITEM] as const) {
        await assignDefaultLocale(strapi, uid, defaultLocale);
      }
    });
  }
};

export default bootstrap;
