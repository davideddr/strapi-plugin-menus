import type { Core } from '@strapi/strapi';
import { contentTypes } from '@strapi/utils';

import { UID_MENU } from '../constants';

export type DocumentStatus = 'draft' | 'published';

/**
 * Options shared by the Document Service calls of the plugin. They are kept in a
 * single place so that every call reads and writes the same version of a menu:
 * the same locale (when menus are localized) and the same status (when Draft &
 * Publish is enabled).
 */
export interface DocumentOptions {
  locale?: string;
  status?: DocumentStatus;
}

/**
 * Locale accepted by the Document Service to target every locale of a document.
 * In Strapi 5 only `findMany`, `delete`, `publish`, `unpublish` and
 * `discardDraft` accept it.
 */
export const ALL_LOCALES = '*';

/**
 * Whether Draft & Publish is enabled for menus. It is read from the registered
 * model, which `register` updates from the `draftAndPublish` option for both
 * menus and menu items.
 */
export const isDraftAndPublishEnabled = (strapi: Core.Strapi): boolean =>
  contentTypes.hasDraftAndPublish(strapi.getModel(UID_MENU) as any);

/**
 * Picks the locale from request or service params. Empty values are ignored, so
 * that the Document Service keeps its defaults. The status is not picked: it is
 * chosen by each operation, see `getDocumentParams`.
 */
export const pickDocumentOptions = (params: unknown): DocumentOptions => {
  if (typeof params !== 'object' || params === null) {
    return {};
  }

  const { locale } = params as Record<string, unknown>;

  return typeof locale === 'string' && locale ? { locale } : {};
};

/**
 * Params to spread into a Document Service call. Options that are not set are
 * omitted, so the call is the same as without options.
 */
export const documentParams = ({ locale, status }: DocumentOptions = {}): DocumentOptions => ({
  ...(locale ? { locale } : {}),
  ...(status ? { status } : {}),
});

/**
 * Params shared by every Document Service call made by the plugin on menus and
 * menu items. With Draft & Publish enabled it selects the version to read or
 * write (the draft by default); with it disabled the status is left out. The
 * locale of `options` is kept, so with both options disabled the calls are the
 * same as without them.
 */
export const getDocumentParams = (
  strapi: Core.Strapi,
  status: DocumentStatus = 'draft',
  options: DocumentOptions = {}
): DocumentOptions =>
  documentParams({
    locale: options.locale,
    status: isDraftAndPublishEnabled(strapi) ? status : undefined,
  });
