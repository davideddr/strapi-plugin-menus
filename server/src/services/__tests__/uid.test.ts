import { describe, expect, it, vi } from 'vitest';

import uidService from '../uid';

const createStrapi = (count = 0) => {
  const documents = { count: vi.fn(async () => count) };
  const generateUIDField = vi.fn(async () => 'main-menu');
  const strapi = {
    documents: vi.fn(() => documents),
    getModel: () => ({ options: { draftAndPublish: false } }),
    plugin: vi.fn(() => ({ service: () => ({ generateUIDField }) })),
  };

  return { strapi: strapi as any, documents, generateUIDField };
};

describe('uid service', () => {
  it('checks availability without locale as before', async () => {
    const { strapi, documents } = createStrapi(0);

    await expect(uidService({ strapi }).checkAvailability('main-menu', 'doc1')).resolves.toBe(true);
    expect(documents.count).toHaveBeenCalledWith({
      filters: { slug: 'main-menu', documentId: { $ne: 'doc1' } },
    });
  });

  it('checks availability in the given locale', async () => {
    const { strapi, documents } = createStrapi(1);

    await expect(
      uidService({ strapi }).checkAvailability('main-menu', undefined, { locale: 'it' })
    ).resolves.toBe(false);
    expect(documents.count).toHaveBeenCalledWith({ filters: { slug: 'main-menu' }, locale: 'it' });
  });

  it('generates a slug unique in the given locale', async () => {
    const { strapi, generateUIDField } = createStrapi();
    const service = uidService({ strapi });

    await service.generate({ title: 'Main menu' });
    expect(generateUIDField).toHaveBeenLastCalledWith({
      contentTypeUID: 'plugin::menus.menu',
      field: 'slug',
      data: { title: 'Main menu' },
    });

    await service.generate({ title: 'Main menu' }, { locale: 'it' });
    expect(generateUIDField).toHaveBeenLastCalledWith({
      contentTypeUID: 'plugin::menus.menu',
      field: 'slug',
      data: { title: 'Main menu' },
      locale: 'it',
    });
  });
});
