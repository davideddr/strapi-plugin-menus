import { factories, type Core } from '@strapi/strapi';

import { MENU_ITEM_SYSTEM_RELATIONS, UID_MENU_ITEM } from '../constants';
import {
  documentParams,
  getDocumentParams,
  isDraftAndPublishEnabled,
  type DocumentOptions,
} from '../utils/document-params';
import { planItemsSync, type ExistingItem, type ItemInput } from '../utils/items';

export interface MenuItemVersion extends ExistingItem {
  updatedAt?: string | Date | null;
  parent?: { documentId: string } | null;
}

export interface FindByMenuOptions extends DocumentOptions {
  /** Also returns `updatedAt` and the `documentId` of the parent of each item. */
  withTree?: boolean;
}

const menuItemService = factories.createCoreService(
  UID_MENU_ITEM,
  ({ strapi }: { strapi: Core.Strapi }) => ({
    /**
     * Attribute names a client is allowed to write on a menu item.
     */
    getWritableAttributes(): string[] {
      const { attributes } = strapi.getModel(UID_MENU_ITEM);

      return Object.keys(attributes).filter((name) => !MENU_ITEM_SYSTEM_RELATIONS.includes(name));
    },

    /**
     * Population used by the admin panel to edit menu items, including custom
     * relation and media fields.
     */
    getAdminPopulation(): Record<string, unknown> {
      const { attributes } = strapi.getModel(UID_MENU_ITEM);

      return Object.entries(attributes).reduce<Record<string, unknown>>(
        (acc, [name, attribute]) => {
          if (name === 'root_menu' || name === 'createdBy' || name === 'updatedBy') {
            return acc;
          }

          if (name === 'parent') {
            acc[name] = { fields: ['documentId'] };
            return acc;
          }

          if (attribute.type === 'media' || attribute.type === 'relation') {
            acc[name] = true;
          }

          return acc;
        },
        {}
      );
    },

    /**
     * Items of a menu. With Draft & Publish enabled, `status` selects the draft
     * (default) or the published items. When menus are localized, only the items
     * of the given locale are returned, or the items of every locale with
     * `locale: '*'`.
     */
    async findByMenu(
      menuDocumentId: string,
      { status = 'draft', withTree = false, ...options }: FindByMenuOptions = {}
    ): Promise<MenuItemVersion[]> {
      const items = await strapi.documents(UID_MENU_ITEM).findMany({
        ...getDocumentParams(strapi, status, options),
        filters: { root_menu: { documentId: menuDocumentId } },
        fields: withTree ? ['documentId', 'updatedAt'] : ['documentId'],
        ...(withTree ? { populate: { parent: { fields: ['documentId'] } } } : {}),
      } as any);

      return items as unknown as MenuItemVersion[];
    },

    /**
     * Makes the items of a menu match `items` exactly: missing items are deleted,
     * new items are created and existing items are updated. Must run inside a
     * transaction to avoid leaving a menu half saved.
     *
     * With Draft & Publish enabled only the draft items are changed: an item
     * removed from the draft stays in the published menu until it is published.
     */
    async syncItems(menuDocumentId: string, items: ItemInput[], options: DocumentOptions = {}) {
      const existing = await this.findByMenu(menuDocumentId, options);
      const { toDelete, toSave } = planItemsSync(items, existing, this.getWritableAttributes());
      const params = getDocumentParams(strapi, 'draft', options);

      for (const item of toDelete) {
        await this.deleteDraft(item, options);
      }

      const documentIdsByRef = new Map<string, string>();

      for (const item of toSave) {
        const parent = item.parentRef ? (documentIdsByRef.get(item.parentRef) ?? null) : null;
        const data = { ...item.data, root_menu: menuDocumentId, parent } as any;

        const saved = item.documentId
          ? await strapi
              .documents(UID_MENU_ITEM)
              .update({ ...params, documentId: item.documentId, data })
          : await strapi.documents(UID_MENU_ITEM).create({ ...params, data });

        documentIdsByRef.set(item.ref, saved!.documentId);
      }
    },

    /**
     * Deletes an item from the draft of a menu, in the given locale. Without
     * Draft & Publish, or when the item has never been published, the whole
     * document (in that locale) is deleted. Otherwise only the draft row is
     * deleted, since the Document Service cannot delete a draft alone, and the
     * published item is kept until the menu is published.
     */
    async deleteDraft(item: ExistingItem, options: DocumentOptions = {}) {
      const params = documentParams({ locale: options.locale });

      if (isDraftAndPublishEnabled(strapi)) {
        const published = await strapi.documents(UID_MENU_ITEM).findOne({
          ...params,
          documentId: item.documentId,
          status: 'published',
          fields: ['documentId'],
        } as any);

        if (published) {
          await strapi.db.query(UID_MENU_ITEM).delete({ where: { id: item.id } });
          return;
        }
      }

      await strapi.documents(UID_MENU_ITEM).delete({ ...params, documentId: item.documentId });
    },

    /**
     * Deletes every item of a menu, in the given locale or in every locale with
     * `locale: '*'`. With Draft & Publish enabled this includes the published
     * items that are no longer in the draft.
     */
    async deleteByMenu(menuDocumentId: string, options: DocumentOptions = {}) {
      const locale = { locale: options.locale };
      const items = await this.findByMenu(menuDocumentId, locale);
      const params = documentParams(locale);

      if (isDraftAndPublishEnabled(strapi)) {
        const draftIds = new Set(items.map((item) => item.documentId));
        const published = await this.findByMenu(menuDocumentId, {
          ...locale,
          status: 'published',
        });

        items.push(...published.filter((item) => !draftIds.has(item.documentId)));
      }

      for (const item of items) {
        await strapi.documents(UID_MENU_ITEM).delete({ documentId: item.documentId, ...params });
      }
    },
  })
);

export default menuItemService;
