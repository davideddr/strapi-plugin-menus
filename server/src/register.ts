import type { Core } from '@strapi/strapi';

import type { MenusPluginConfig } from './config';
import { PLUGIN_ID, UID_MENU, UID_MENU_ITEM } from './constants';
import {
  detectDraftAndPublishEnabled,
  enableDraftAndPublish,
} from './migrations/draft-and-publish';
import documentationService from './services/documentation';
import { localizeSchema } from './utils/localize-schema';

/**
 * Localizes menus and menu items when the `i18n` option is enabled. Content types
 * are registered before the `register` lifecycle and synced with the database
 * after it, so changing their options here is the same as declaring them in the
 * schema. Strapi then assigns the default locale to the existing entries.
 */
const registerI18n = (strapi: Core.Strapi) => {
  const { i18n } = strapi.config.get<Partial<MenusPluginConfig>>(`plugin::${PLUGIN_ID}`, {});

  if (i18n !== true) {
    return;
  }

  if (!strapi.plugin('i18n')) {
    strapi.log.warn('[menus] The `i18n` option is ignored because the i18n plugin is disabled.');
    return;
  }

  [UID_MENU, UID_MENU_ITEM].forEach((uid) => {
    strapi.get('content-types').extend(uid, localizeSchema);
  });
};

const register = ({ strapi }: { strapi: Core.Strapi }) => {
  if (strapi.config.get(`plugin::${PLUGIN_ID}.draftAndPublish`) === true) {
    enableDraftAndPublish(strapi);
    detectDraftAndPublishEnabled(strapi);
  }

  registerI18n(strapi);

  const documentation = strapi.plugin('documentation');

  if (!documentation) {
    return;
  }

  // Menus are documented with a hand written spec, since the generated one does
  // not know about the `nested` param and the shape of nested items.
  documentation.service('override').registerOverride(documentationService({ strapi }).overrides(), {
    pluginOrigin: PLUGIN_ID,
    excludeFromGeneration: [PLUGIN_ID],
  });
};

export default register;
