import omit from 'lodash/omit';
import { factories, type Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';

import { UID_MENU } from '../constants';
import { ALL_LOCALES, documentParams, type DocumentOptions } from '../utils/document-params';
import { getService } from '../utils/get-service';
import type { ItemInput } from '../utils/items';

type Params = Record<string, any> & { data?: Record<string, any> };

const MENU_OMIT_KEYS = [
  'id',
  'documentId',
  'items',
  'createdAt',
  'updatedAt',
  'createdBy',
  'updatedBy',
  'locale',
  'localizations',
];

const menuService = factories.createCoreService(
  UID_MENU,
  ({ strapi }: { strapi: Core.Strapi }) => ({
    async create(params: Params = {}) {
      const { data = {}, ...query } = params;
      const items = data.items as ItemInput[] | undefined;
      const options: DocumentOptions = await getService(strapi, 'i18n').getDocumentOptions(query);

      await this.assertSlugAvailable(data.slug, undefined, options);

      const documentId = await strapi.db.transaction(async () => {
        const menu = await strapi.documents(UID_MENU).create({
          data: omit(data, MENU_OMIT_KEYS) as any,
          ...documentParams(options),
        });

        if (items) {
          await getService(strapi, 'menu-item').syncItems(menu.documentId, items, options);
        }

        return menu.documentId;
      });

      return strapi.documents(UID_MENU).findOne({ ...query, documentId });
    },

    /**
     * Updates a menu. When menus are localized and the menu does not exist in the
     * given locale yet, that locale is created.
     */
    async update(documentId: string, params: Params = {}) {
      const { data = {}, ...query } = params;
      const items = data.items as ItemInput[] | undefined;
      const options: DocumentOptions = await getService(strapi, 'i18n').getDocumentOptions(query);

      if (!(await this.exists(documentId))) {
        return null;
      }

      if (data.slug !== undefined) {
        await this.assertSlugAvailable(data.slug, documentId, options);
      }

      await strapi.db.transaction(async () => {
        await strapi.documents(UID_MENU).update({
          documentId,
          data: omit(data, MENU_OMIT_KEYS) as any,
          ...documentParams(options),
        });

        if (items) {
          await getService(strapi, 'menu-item').syncItems(documentId, items, options);
        }
      });

      return strapi.documents(UID_MENU).findOne({ ...query, documentId });
    },

    /**
     * Deletes a menu with its items. When menus are localized, only the given
     * locale is deleted, or every locale with `locale: '*'`.
     */
    async delete(documentId: string, params: Params = {}) {
      const options: DocumentOptions = await getService(strapi, 'i18n').getDocumentOptions(params, {
        allowAll: true,
      });

      // `findFirst` and `findOne` do not accept the `*` locale, `findMany` does.
      const menu =
        options.locale === ALL_LOCALES
          ? (
              await strapi
                .documents(UID_MENU)
                .findMany({ ...params, filters: { documentId }, locale: ALL_LOCALES, limit: 1 })
            )[0]
          : await strapi.documents(UID_MENU).findOne({ ...params, documentId });

      if (!menu) {
        return null;
      }

      await strapi.db.transaction(async () => {
        await getService(strapi, 'menu-item').deleteByMenu(documentId, options);
        await strapi.documents(UID_MENU).delete({ documentId, ...documentParams(options) });
      });

      return menu;
    },

    /**
     * Whether the menu exists, in any locale when menus are localized.
     */
    async exists(documentId: string): Promise<boolean> {
      const isLocalized: boolean = getService(strapi, 'i18n').isEnabled();
      const anyLocale = isLocalized ? { locale: ALL_LOCALES } : {};
      // `findFirst` does not accept the `*` locale, `findMany` does.
      const menus = await strapi.documents(UID_MENU).findMany({
        filters: { documentId },
        fields: ['documentId'],
        limit: 1,
        ...anyLocale,
      });

      return menus.length > 0;
    },

    async assertSlugAvailable(
      slug: unknown,
      excludeDocumentId?: string,
      options: DocumentOptions = {}
    ) {
      if (typeof slug !== 'string' || !slug) {
        return;
      }

      const isAvailable = await getService(strapi, 'uid').checkAvailability(
        slug,
        excludeDocumentId,
        options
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

export default menuService;
