import type { Core } from '@strapi/strapi';

import { UID_MENU } from '../constants';
import { documentParams, type DocumentOptions } from '../utils/document-params';

const uidService = ({ strapi }: { strapi: Core.Strapi }) => ({
  /**
   * Whether the slug is free. When menus are localized slugs are unique per
   * locale, so only the menus of the given locale are checked.
   */
  async checkAvailability(slug: string, excludeDocumentId?: string, options: DocumentOptions = {}) {
    const filters: Record<string, unknown> = { slug };

    // Do not check a menu against itself.
    if (excludeDocumentId) {
      filters.documentId = { $ne: excludeDocumentId };
    }

    const count = await strapi.documents(UID_MENU).count({ filters, ...documentParams(options) });

    return count === 0;
  },

  async generate(data: Record<string, unknown>, options: DocumentOptions = {}) {
    return strapi
      .plugin('content-manager')
      .service('uid')
      .generateUIDField({
        contentTypeUID: UID_MENU,
        field: 'slug',
        data,
        ...documentParams(options),
      }) as Promise<string>;
  },
});

export default uidService;
