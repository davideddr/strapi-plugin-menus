import { describe, expect, it, vi } from 'vitest';

import i18nService from '../i18n';

const createStrapi = ({
  localized = true,
  hasI18n = true,
  rows = [] as Array<{ documentId: string; locale: string | null }>,
} = {}) => {
  const locales = {
    getDefaultLocale: vi.fn(async () => 'en'),
    findByCode: vi.fn(async (code: string) => (['en', 'it'].includes(code) ? { code } : null)),
  };
  const strapi = {
    plugin: vi.fn((name: string) =>
      name === 'i18n' && hasI18n ? { service: () => locales } : undefined
    ),
    getModel: vi.fn(() => ({
      pluginOptions: localized ? { i18n: { localized: true } } : {},
    })),
    db: { query: vi.fn(() => ({ findMany: vi.fn(async () => rows) })) },
  };

  return i18nService({ strapi: strapi as any });
};

describe('i18n service', () => {
  it('is disabled when menus are not localized or the i18n plugin is missing', async () => {
    for (const service of [createStrapi({ localized: false }), createStrapi({ hasI18n: false })]) {
      expect(service.isEnabled()).toBe(false);
      await expect(service.getDefaultLocale()).resolves.toBeUndefined();
      await expect(service.getDocumentOptions({ locale: 'it' })).resolves.toEqual({});
      await expect(service.getAvailableLocales(['a'])).resolves.toEqual(new Map());
    }
  });

  it('reads and validates the locale', async () => {
    const service = createStrapi();

    expect(service.isEnabled()).toBe(true);
    await expect(service.getDefaultLocale()).resolves.toBe('en');
    await expect(service.getDocumentOptions({})).resolves.toEqual({});
    await expect(service.getDocumentOptions({ locale: 'it' })).resolves.toEqual({ locale: 'it' });
    await expect(service.getDocumentOptions({ locale: 'xx' })).rejects.toThrow(/xx not found/);
  });

  it('only accepts every locale where allowed', async () => {
    const service = createStrapi();

    await expect(service.getDocumentOptions({ locale: '*' })).rejects.toThrow(/Invalid locale/);
    await expect(service.getDocumentOptions({ locale: '*' }, { allowAll: true })).resolves.toEqual({
      locale: '*',
    });
  });

  it('lists the locales of each menu', async () => {
    const service = createStrapi({
      rows: [
        { documentId: 'a', locale: 'en' },
        { documentId: 'a', locale: 'it' },
        { documentId: 'b', locale: 'it' },
        { documentId: 'b', locale: null },
      ],
    });

    const locales = await service.getAvailableLocales(['a', 'b']);

    expect(locales.get('a')).toEqual(['en', 'it']);
    expect(locales.get('b')).toEqual(['it']);
  });
});
