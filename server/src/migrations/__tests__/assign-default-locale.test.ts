import { describe, expect, it, vi } from 'vitest';

import { assignDefaultLocale } from '../assign-default-locale';

interface Row {
  id: number;
  documentId: string;
  locale: string | null;
  publishedAt?: string | null;
}

/**
 * In memory `strapi.db.query` supporting the queries of the migration.
 */
const createStrapi = (rows: Row[]) => {
  const matches = (row: Row, where: Record<string, any>) =>
    Object.entries(where).every(([key, condition]) => {
      const value = (row as any)[key];

      if (condition && typeof condition === 'object' && '$in' in condition) {
        return condition.$in.includes(value);
      }

      return value === condition;
    });

  const query = {
    findMany: vi.fn(async ({ where }: any) => rows.filter((row) => matches(row, where))),
    updateMany: vi.fn(async ({ where, data }: any) => {
      const updated = rows.filter((row) => matches(row, where));

      updated.forEach((row) => Object.assign(row, data));

      return { count: updated.length };
    }),
  };

  const strapi = {
    db: { query: vi.fn(() => query) },
    log: { warn: vi.fn() },
  };

  return { strapi: strapi as any, query };
};

describe('assignDefaultLocale', () => {
  it('assigns the default locale to entries without a locale', async () => {
    const rows: Row[] = [
      { id: 1, documentId: 'a', locale: null },
      { id: 2, documentId: 'b', locale: null },
      { id: 3, documentId: 'c', locale: 'it' },
    ];
    const { strapi } = createStrapi(rows);

    await expect(assignDefaultLocale(strapi, 'plugin::menus.menu', 'en')).resolves.toBe(2);
    expect(rows.map((row) => row.locale)).toEqual(['en', 'en', 'it']);
  });

  it('assigns the default locale to both the draft and the published version', async () => {
    const rows: Row[] = [
      { id: 1, documentId: 'a', locale: null, publishedAt: null },
      { id: 2, documentId: 'a', locale: null, publishedAt: '2025-01-01' },
      { id: 3, documentId: 'b', locale: 'en', publishedAt: null },
      { id: 4, documentId: 'b', locale: null, publishedAt: null },
    ];
    const { strapi } = createStrapi(rows);

    await expect(assignDefaultLocale(strapi, 'plugin::menus.menu', 'en')).resolves.toBe(2);
    expect(rows.map((row) => row.locale)).toEqual(['en', 'en', 'en', null]);
  });

  it('is idempotent', async () => {
    const rows: Row[] = [{ id: 1, documentId: 'a', locale: null }];
    const { strapi, query } = createStrapi(rows);

    await assignDefaultLocale(strapi, 'plugin::menus.menu', 'en');
    await expect(assignDefaultLocale(strapi, 'plugin::menus.menu', 'en')).resolves.toBe(0);
    expect(query.updateMany).toHaveBeenCalledTimes(1);
    expect(rows[0].locale).toBe('en');
  });

  it('skips entries whose document already exists in the default locale', async () => {
    const rows: Row[] = [
      { id: 1, documentId: 'a', locale: 'en' },
      { id: 2, documentId: 'a', locale: null },
      { id: 3, documentId: 'b', locale: null },
    ];
    const { strapi } = createStrapi(rows);

    await expect(assignDefaultLocale(strapi, 'plugin::menus.menu', 'en')).resolves.toBe(1);
    expect(rows.map((row) => row.locale)).toEqual(['en', null, 'en']);
    expect(strapi.log.warn).toHaveBeenCalledTimes(1);
  });

  it('does nothing when every entry has a locale', async () => {
    const { strapi, query } = createStrapi([{ id: 1, documentId: 'a', locale: 'en' }]);

    await expect(assignDefaultLocale(strapi, 'plugin::menus.menu', 'en')).resolves.toBe(0);
    expect(query.findMany).toHaveBeenCalledTimes(1);
    expect(query.updateMany).not.toHaveBeenCalled();
  });
});
