import omit from 'lodash/omit';
import { factories, type Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';

import { UID_MENU, UID_MENU_ITEM } from '../constants';
import {
  ALL_LOCALES,
  documentParams,
  getDocumentParams,
  isDraftAndPublishEnabled,
  type DocumentOptions,
} from '../utils/document-params';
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
  'locale',
  'localizations',
];

const VERSION_FIELDS = ['documentId', 'updatedAt', 'publishedAt'];

const menuService = factories.createCoreService(
  UID_MENU,
  ({ strapi }: { strapi: Core.Strapi }) => ({
    /**
     * Creates a menu with its items. With Draft & Publish enabled the menu is
     * created as a draft, and published as well when `status` is `published`.
     * When menus are localized it is created in the given locale (the default
     * locale otherwise).
     */
    async create(params: Params = {}) {
      const { data = {}, status, ...query } = params;
      const items = data.items as ItemInput[] | undefined;
      const publish = this.shouldPublish(status);
      const options = await this.getOptions(query);

      await this.assertSlugAvailable(data.slug, undefined, options);

      const documentId = await strapi.db.transaction(async () => {
        const menu = await strapi.documents(UID_MENU).create({
          ...getDocumentParams(strapi, 'draft', options),
          data: omit(data, MENU_OMIT_KEYS) as any,
        });

        if (items) {
          await getService(strapi, 'menu-item').syncItems(menu.documentId, items, options);
        }

        if (publish) {
          await this.publishVersions(menu.documentId, options);
        }

        return menu.documentId;
      });

      return this.findSaved(documentId, query, status);
    },

    /**
     * Updates a menu and its items. With Draft & Publish enabled only the draft
     * is changed, and published as well when `status` is `published`. When
     * menus are localized and the menu does not exist in the given locale yet,
     * that locale is created.
     */
    async update(documentId: string, params: Params = {}) {
      const { data = {}, status, ...query } = params;
      const items = data.items as ItemInput[] | undefined;
      const publish = this.shouldPublish(status);
      const options = await this.getOptions(query);

      if (!(await this.exists(documentId))) {
        return null;
      }

      if (data.slug !== undefined) {
        await this.assertSlugAvailable(data.slug, documentId, options);
      }

      await strapi.db.transaction(async () => {
        await strapi.documents(UID_MENU).update({
          ...getDocumentParams(strapi, 'draft', options),
          documentId,
          data: omit(data, MENU_OMIT_KEYS) as any,
        });

        if (items) {
          await getService(strapi, 'menu-item').syncItems(documentId, items, options);
        }

        if (publish) {
          await this.publishVersions(documentId, options);
        }
      });

      return this.findSaved(documentId, query, status);
    },

    /**
     * Deletes a menu with its items, both the draft and the published version.
     * When menus are localized, only the given locale is deleted, or every locale
     * with `locale: '*'`.
     */
    async delete(documentId: string, params: Params = {}) {
      const options = await this.getOptions(params, { allowAll: true });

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
     * Publishes the draft of a menu and of its items. Items deleted from the draft
     * are deleted from the published menu too. Returns the draft, or `null` if the
     * menu does not exist.
     */
    async publish(documentId: string, params: Params = {}) {
      this.assertDraftAndPublish();

      const options = await this.getOptions(params);

      if (!(await this.findDraft(documentId, options))) {
        return null;
      }

      await strapi.db.transaction(() => this.publishVersions(documentId, options));

      return this.findDraftWith(documentId, params);
    },

    /**
     * Removes the published version of a menu and of its items. The drafts are
     * kept. Returns the draft, or `null` if the menu does not exist.
     */
    async unpublish(documentId: string, params: Params = {}) {
      this.assertDraftAndPublish();

      const options = await this.getOptions(params);
      const locale = documentParams({ locale: options.locale });

      if (!(await this.findDraft(documentId, options))) {
        return null;
      }

      await strapi.db.transaction(async () => {
        // Read the items before unpublishing the menu, which unlinks them.
        const published = await getService(strapi, 'menu-item').findByMenu(documentId, {
          ...locale,
          status: 'published',
        });

        for (const item of published) {
          await strapi
            .documents(UID_MENU_ITEM)
            .unpublish({ ...locale, documentId: item.documentId });
        }

        await strapi.documents(UID_MENU).unpublish({ ...locale, documentId });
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

      const options = await this.getOptions(params);
      const locale = documentParams({ locale: options.locale });

      const published = await strapi.documents(UID_MENU).findOne({
        ...locale,
        documentId,
        status: 'published',
        fields: ['documentId'],
      } as any);

      if (!published) {
        if (await this.findDraft(documentId, options)) {
          throw new errors.ValidationError('This menu has never been published');
        }

        return null;
      }

      await strapi.db.transaction(async () => {
        const menuItemService = getService(strapi, 'menu-item');
        const [draftItems, publishedItems] = await Promise.all([
          menuItemService.findByMenu(documentId, locale),
          menuItemService.findByMenu(documentId, {
            ...locale,
            status: 'published',
            withTree: true,
          }),
        ]);
        const publishedIds = new Set(publishedItems.map((item) => item.documentId));

        // Items that only exist as a draft are deleted.
        for (const item of draftItems) {
          if (!publishedIds.has(item.documentId)) {
            await strapi
              .documents(UID_MENU_ITEM)
              .delete({ ...locale, documentId: item.documentId });
          }
        }

        // The menu first, so the items can be linked to its new draft, then the
        // items with every parent before its children, for the same reason.
        await strapi.documents(UID_MENU).discardDraft({ ...locale, documentId });

        for (const item of sortItems(publishedItems)) {
          await strapi
            .documents(UID_MENU_ITEM)
            .discardDraft({ ...locale, documentId: item.documentId });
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
     * published yet. When menus are localized, only the given locale is published.
     */
    async publishVersions(documentId: string, options: DocumentOptions = {}) {
      const menuItemService = getService(strapi, 'menu-item');
      const locale = documentParams({ locale: options.locale });
      const [draftItems, publishedItems] = await Promise.all([
        menuItemService.findByMenu(documentId, { ...locale, withTree: true }),
        menuItemService.findByMenu(documentId, { ...locale, status: 'published' }),
      ]);
      const draftIds = new Set(draftItems.map((item) => item.documentId));

      // Items deleted from the draft. They have no draft left, so deleting the
      // document deletes the published item.
      for (const item of publishedItems) {
        if (!draftIds.has(item.documentId)) {
          await strapi.documents(UID_MENU_ITEM).delete({ ...locale, documentId: item.documentId });
        }
      }

      await strapi.documents(UID_MENU).publish({ ...locale, documentId });

      for (const item of sortItems(draftItems)) {
        await strapi.documents(UID_MENU_ITEM).publish({ ...locale, documentId: item.documentId });
      }
    },

    /**
     * Publication status of the given menus, by `documentId`, in the given locale
     * when menus are localized.
     */
    async getPublicationMeta(
      documentIds: string[],
      options: DocumentOptions = {}
    ): Promise<Map<string, MenuPublicationMeta>> {
      const locale = documentParams({ locale: options.locale });
      const result = new Map<string, MenuPublicationMeta>();

      if (!documentIds.length) {
        return result;
      }

      const menuFilters = { documentId: { $in: documentIds } };
      const itemParams = {
        ...locale,
        filters: { root_menu: { documentId: { $in: documentIds } } },
        fields: ['documentId', 'updatedAt'],
        populate: { root_menu: { fields: ['documentId'] } },
      };

      const [drafts, published, draftItems, publishedItems] = (await Promise.all([
        strapi.documents(UID_MENU).findMany({
          ...locale,
          status: 'draft',
          filters: menuFilters,
          fields: VERSION_FIELDS,
        } as any),
        strapi.documents(UID_MENU).findMany({
          ...locale,
          status: 'published',
          filters: menuFilters,
          fields: VERSION_FIELDS,
        } as any),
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

    findDraft(documentId: string, options: DocumentOptions = {}) {
      return strapi.documents(UID_MENU).findOne({
        ...documentParams({ locale: options.locale }),
        documentId,
        status: 'draft',
        fields: ['documentId'],
      } as any);
    },

    /**
     * Document options (the locale) of service params, validated. Empty when
     * menus are not localized.
     */
    getOptions(params: unknown, options?: { allowAll?: boolean }): Promise<DocumentOptions> {
      return getService(strapi, 'i18n').getDocumentOptions(params, options);
    },

    /**
     * Whether the menu exists, in any locale when menus are localized. With Draft
     * & Publish every menu has a draft, so the drafts are checked.
     */
    async exists(documentId: string): Promise<boolean> {
      const isLocalized: boolean = getService(strapi, 'i18n').isEnabled();
      // `findFirst` does not accept the `*` locale, `findMany` does.
      const menus = await strapi.documents(UID_MENU).findMany({
        ...getDocumentParams(strapi, 'draft', isLocalized ? { locale: ALL_LOCALES } : {}),
        filters: { documentId },
        fields: ['documentId'],
        limit: 1,
      });

      return menus.length > 0;
    },

    findDraftWith(documentId: string, params: Params) {
      return strapi.documents(UID_MENU).findOne({ ...params, documentId, status: 'draft' } as any);
    },

    assertDraftAndPublish() {
      if (!isDraftAndPublishEnabled(strapi)) {
        throw new errors.ApplicationError('Draft & Publish is not enabled for menus');
      }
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
