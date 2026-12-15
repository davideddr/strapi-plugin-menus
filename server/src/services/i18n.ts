import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';

import { UID_MENU } from '../constants';
import { ALL_LOCALES, pickDocumentOptions, type DocumentOptions } from '../utils/document-params';
import { isLocalizedSchema } from '../utils/localize-schema';

/**
 * Localization of menus, enabled with the `i18n` option when the i18n plugin is
 * available. When it is disabled every method is a no-op, so that menus behave
 * exactly as non localized content types.
 */
const i18nService = ({ strapi }: { strapi: Core.Strapi }) => ({
  /**
   * Whether menus are localized. Read from the model, which is localized in
   * `register` when the option is enabled and the i18n plugin is available.
   */
  isEnabled(): boolean {
    return Boolean(strapi.plugin('i18n')) && isLocalizedSchema(strapi.getModel(UID_MENU));
  },

  async getDefaultLocale(): Promise<string | undefined> {
    if (!this.isEnabled()) {
      return undefined;
    }

    return strapi.plugin('i18n').service('locales').getDefaultLocale();
  },

  /**
   * Document options of a request or of service params. The locale is ignored
   * when menus are not localized. Otherwise it must be `*` (only where allowed)
   * or the code of an existing locale.
   */
  async getDocumentOptions(
    params: unknown,
    { allowAll = false }: { allowAll?: boolean } = {}
  ): Promise<DocumentOptions> {
    if (!this.isEnabled()) {
      return {};
    }

    const options = pickDocumentOptions(params);

    if (!options.locale) {
      return options;
    }

    if (options.locale === ALL_LOCALES) {
      if (!allowAll) {
        throw new errors.ValidationError(`Invalid locale ${ALL_LOCALES} for this operation`);
      }

      return options;
    }

    const locale = await strapi.plugin('i18n').service('locales').findByCode(options.locale);

    if (!locale) {
      throw new errors.ValidationError(`Locale ${options.locale} not found`);
    }

    return options;
  },

  /**
   * Locales in which each of the given menus exists, by `documentId`.
   */
  async getAvailableLocales(documentIds: string[]): Promise<Map<string, string[]>> {
    const byDocumentId = new Map<string, string[]>();

    if (!this.isEnabled() || !documentIds.length) {
      return byDocumentId;
    }

    const entries = (await strapi.db.query(UID_MENU).findMany({
      select: ['documentId', 'locale'],
      where: { documentId: { $in: documentIds } },
      orderBy: { locale: 'asc' },
    })) as Array<{ documentId: string; locale: string | null }>;

    entries.forEach(({ documentId, locale }) => {
      if (!locale) {
        return;
      }

      const locales = byDocumentId.get(documentId) ?? [];

      if (!locales.includes(locale)) {
        locales.push(locale);
      }

      byDocumentId.set(documentId, locales);
    });

    return byDocumentId;
  },
});

export default i18nService;
