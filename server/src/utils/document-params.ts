/**
 * Options shared by the Document Service calls of the plugin. They are kept in a
 * single place so that every call reads and writes the same version of a menu.
 */
export interface DocumentOptions {
  locale?: string;
}

/**
 * Locale accepted by the Document Service to target every locale of a document.
 */
export const ALL_LOCALES = '*';

/**
 * Picks the document options from request or service params. Empty values are
 * ignored, so that the Document Service keeps its defaults.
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
export const documentParams = ({ locale }: DocumentOptions = {}): DocumentOptions =>
  locale ? { locale } : {};
