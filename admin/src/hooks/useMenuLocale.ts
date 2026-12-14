import { useQueryParams } from '@strapi/strapi/admin';

import { useGetLocalesQuery, useGetMenusConfigQuery } from '../services/api';
import type { Locale } from '../types';

interface MenuLocale {
  /**
   * Whether menus are localized. When false, `locale` is always undefined and no
   * locale is sent to the API.
   */
  isEnabled: boolean;
  isLoading: boolean;
  /**
   * Current locale: the `locale` query param, or the default locale.
   */
  locale: string | undefined;
  locales: Locale[];
  setLocale: (locale: string) => void;
}

/**
 * Locale of the menus pages, kept in the `locale` query param.
 */
export const useMenuLocale = (): MenuLocale => {
  const [{ query }, setQuery] = useQueryParams<{ locale?: string }>();
  const configQuery = useGetMenusConfigQuery();
  const isEnabled = Boolean(configQuery.data?.i18nEnabled);
  const localesQuery = useGetLocalesQuery(undefined, { skip: !isEnabled });

  const locales = localesQuery.data ?? [];
  const defaultLocale = locales.find((locale) => locale.isDefault)?.code ?? locales[0]?.code;
  const queryLocale = typeof query.locale === 'string' ? query.locale : undefined;

  return {
    isEnabled,
    isLoading: configQuery.isLoading || (isEnabled && localesQuery.isLoading),
    locale: isEnabled ? (queryLocale ?? defaultLocale) : undefined,
    locales,
    setLocale: (locale) => setQuery({ locale }),
  };
};
