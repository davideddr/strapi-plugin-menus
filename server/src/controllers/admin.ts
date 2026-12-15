import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';

import { UID_MENU } from '../constants';
import {
  documentParams,
  getDocumentParams,
  isDraftAndPublishEnabled,
  type DocumentOptions,
} from '../utils/document-params';
import { getService } from '../utils/get-service';

const toPositiveInt = (value: unknown, fallback: number) => {
  const number = Number(value);

  return Number.isInteger(number) && number > 0 ? number : fallback;
};

const toArray = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.map(String);
  }

  return typeof value === 'string' && value ? value.split(',') : [];
};

const getAdminPopulate = (strapi: Core.Strapi) =>
  ({
    items: { populate: getService(strapi, 'menu-item').getAdminPopulation() },
  }) as any;

const SORTABLE_FIELDS = ['title', 'slug', 'createdAt', 'updatedAt'];

/**
 * Response with a single menu. With Draft & Publish enabled, `meta` holds the
 * publication status of the menu (in the given locale when menus are localized).
 * `meta` can be extended, e.g. with the locales of the menu.
 */
const toMenuResponse = async (
  strapi: Core.Strapi,
  menu: any,
  options: DocumentOptions = {},
  extraMeta?: Record<string, unknown>
) => {
  const publicationMeta =
    menu && isDraftAndPublishEnabled(strapi)
      ? (await getService(strapi, 'menu').getPublicationMeta([menu.documentId], options)).get(
          menu.documentId
        )
      : undefined;

  if (!publicationMeta && !extraMeta) {
    return { data: menu };
  }

  return { data: menu, meta: { ...publicationMeta, ...extraMeta } };
};

/**
 * Document options of an admin request, read from the `locale` query param. They
 * are empty when menus are not localized.
 */
const getDocumentOptions = (strapi: Core.Strapi, ctx: any, options?: { allowAll?: boolean }) =>
  getService(strapi, 'i18n').getDocumentOptions(ctx.query, options);

/**
 * Controller for the admin panel. Admin routes are protected by RBAC policies, so
 * data is read and written with the Document Service directly.
 */
const adminController = ({ strapi }: { strapi: Core.Strapi }) => ({
  async config(ctx: any) {
    const configService = getService(strapi, 'config');

    ctx.body = {
      config: { ...configService.get(), draftAndPublish: isDraftAndPublishEnabled(strapi) },
      schema: await configService.schema(),
      i18nEnabled: getService(strapi, 'i18n').isEnabled(),
    };
  },

  async find(ctx: any) {
    const page = toPositiveInt(ctx.query.page, 1);
    const pageSize = Math.min(toPositiveInt(ctx.query.pageSize, 10), 100);
    const [sortField, sortOrder] = String(ctx.query.sort ?? 'title:asc').split(':');
    const sort = `${SORTABLE_FIELDS.includes(sortField) ? sortField : 'title'}:${
      sortOrder?.toLowerCase() === 'desc' ? 'desc' : 'asc'
    }`;
    const filters = ctx.query._q
      ? {
          $or: [
            { title: { $containsi: String(ctx.query._q) } },
            { slug: { $containsi: String(ctx.query._q) } },
          ],
        }
      : {};
    const options = await getDocumentOptions(strapi, ctx);
    const params = documentParams(options);

    const [results, total] = await Promise.all([
      strapi.documents(UID_MENU).findMany({
        ...getDocumentParams(strapi),
        filters,
        sort,
        start: (page - 1) * pageSize,
        limit: pageSize,
        populate: { items: { fields: ['documentId'] } },
        ...params,
      }),
      strapi.documents(UID_MENU).count({ ...getDocumentParams(strapi), filters, ...params }),
    ]);

    const publicationMeta = isDraftAndPublishEnabled(strapi)
      ? await getService(strapi, 'menu').getPublicationMeta(
          results.map((menu: any) => menu.documentId),
          options
        )
      : null;

    const i18n = getService(strapi, 'i18n');
    const locales = await i18n.getAvailableLocales(results.map((menu: any) => menu.documentId));

    ctx.body = {
      results: results.map(({ items, ...menu }: any) => ({
        ...menu,
        itemsCount: Array.isArray(items) ? items.length : 0,
        ...(publicationMeta ? { status: publicationMeta.get(menu.documentId)?.status } : {}),
        ...(i18n.isEnabled() ? { locales: locales.get(menu.documentId) ?? [] } : {}),
      })),
      pagination: {
        page,
        pageSize,
        pageCount: Math.ceil(total / pageSize),
        total,
      },
    };
  },

  /**
   * When menus are localized, the response also lists the locales in which the
   * menu exists. A menu that exists in other locales only is returned with
   * `data: null`, so that the admin panel can create the missing locale.
   */
  async findOne(ctx: any) {
    const { documentId } = ctx.params;
    const options = await getDocumentOptions(strapi, ctx);
    const menu = await strapi.documents(UID_MENU).findOne({
      ...getDocumentParams(strapi),
      documentId,
      populate: getAdminPopulate(strapi),
      ...documentParams(options),
    });

    const i18n = getService(strapi, 'i18n');

    if (!i18n.isEnabled()) {
      if (!menu) {
        return ctx.notFound();
      }

      ctx.body = await toMenuResponse(strapi, menu, options);
      return;
    }

    const availableLocales = (await i18n.getAvailableLocales([documentId])).get(documentId) ?? [];

    if (!menu && !availableLocales.length) {
      return ctx.notFound();
    }

    ctx.body = await toMenuResponse(strapi, menu ?? null, options, { availableLocales });
  },

  async create(ctx: any) {
    const { data } = ctx.request.body ?? {};

    if (!data || typeof data !== 'object') {
      throw new errors.ValidationError('Missing "data" payload in the request body');
    }

    const menu = await getService(strapi, 'menu').create({
      data,
      populate: getAdminPopulate(strapi),
      ...documentParams(await getDocumentOptions(strapi, ctx)),
    });

    ctx.body = { data: menu };
  },

  async update(ctx: any) {
    const { data } = ctx.request.body ?? {};

    if (!data || typeof data !== 'object') {
      throw new errors.ValidationError('Missing "data" payload in the request body');
    }

    const menu = await getService(strapi, 'menu').update(ctx.params.documentId, {
      data,
      populate: getAdminPopulate(strapi),
      ...documentParams(await getDocumentOptions(strapi, ctx)),
    });

    if (!menu) {
      return ctx.notFound();
    }

    ctx.body = { data: menu };
  },

  async delete(ctx: any) {
    const menu = await getService(strapi, 'menu').delete(
      ctx.params.documentId,
      documentParams(await getDocumentOptions(strapi, ctx, { allowAll: true }))
    );

    if (!menu) {
      return ctx.notFound();
    }

    ctx.body = { data: menu };
  },

  async publish(ctx: any) {
    const options = await getDocumentOptions(strapi, ctx);
    const menu = await getService(strapi, 'menu').publish(ctx.params.documentId, {
      populate: getAdminPopulate(strapi),
      ...documentParams(options),
    });

    if (!menu) {
      return ctx.notFound();
    }

    ctx.body = await toMenuResponse(strapi, menu, options);
  },

  async unpublish(ctx: any) {
    const options = await getDocumentOptions(strapi, ctx);
    const menu = await getService(strapi, 'menu').unpublish(ctx.params.documentId, {
      populate: getAdminPopulate(strapi),
      ...documentParams(options),
    });

    if (!menu) {
      return ctx.notFound();
    }

    ctx.body = await toMenuResponse(strapi, menu, options);
  },

  async discardDraft(ctx: any) {
    const options = await getDocumentOptions(strapi, ctx);
    const menu = await getService(strapi, 'menu').discardDraft(ctx.params.documentId, {
      populate: getAdminPopulate(strapi),
      ...documentParams(options),
    });

    if (!menu) {
      return ctx.notFound();
    }

    ctx.body = await toMenuResponse(strapi, menu, options);
  },

  async generateUid(ctx: any) {
    const { data = {} } = ctx.request.body ?? {};

    const options = await getDocumentOptions(strapi, ctx);

    ctx.body = { data: await getService(strapi, 'uid').generate(data, options) };
  },

  async checkUidAvailability(ctx: any) {
    const { value, documentId } = ctx.request.body ?? {};

    if (typeof value !== 'string' || !value) {
      throw new errors.ValidationError('`value` is required');
    }

    const options = await getDocumentOptions(strapi, ctx);
    const uid = getService(strapi, 'uid');
    const isAvailable = await uid.checkAvailability(value, documentId, options);

    ctx.body = {
      isAvailable,
      suggestion: isAvailable ? null : await uid.generate({ title: value }, options),
    };
  },

  async searchRelations(ctx: any) {
    ctx.body = await getService(strapi, 'relations').search(ctx.params.field, {
      q: ctx.query._q ? String(ctx.query._q) : undefined,
      page: toPositiveInt(ctx.query.page, 1),
      pageSize: Math.min(toPositiveInt(ctx.query.pageSize, 10), 100),
      omit: toArray(ctx.query.omit),
      ...documentParams(await getDocumentOptions(strapi, ctx)),
    });
  },
});

export default adminController;
