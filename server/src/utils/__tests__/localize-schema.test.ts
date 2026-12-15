import { describe, expect, it } from 'vitest';

import { isLocalizedSchema, localizeSchema } from '../localize-schema';

const createSchema = () => ({
  pluginOptions: { 'content-manager': { visible: false } },
  __schema__: { pluginOptions: { 'content-manager': { visible: false } } },
  attributes: {
    title: { type: 'string' },
    order: { type: 'integer' },
    shared: { type: 'string', pluginOptions: { i18n: { localized: false } } },
    parent: { type: 'relation', relation: 'manyToOne', target: 'plugin::menus.menu-item' },
    locale: { type: 'string', private: true },
    localizations: { type: 'relation', relation: 'oneToMany', private: true },
  } as Record<string, any>,
});

describe('localizeSchema', () => {
  it('localizes the content type, keeping its plugin options', () => {
    const schema = localizeSchema(createSchema());

    expect(isLocalizedSchema(schema)).toBe(true);
    expect(schema.pluginOptions).toEqual({
      'content-manager': { visible: false },
      i18n: { localized: true },
    });
    expect(schema.__schema__.pluginOptions.i18n).toEqual({ localized: true });
  });

  it('localizes attributes unless they opt out', () => {
    const { attributes } = localizeSchema(createSchema());

    expect(attributes.title.pluginOptions).toEqual({ i18n: { localized: true } });
    expect(attributes.order.pluginOptions).toEqual({ i18n: { localized: true } });
    expect(attributes.parent.pluginOptions).toEqual({ i18n: { localized: true } });
    expect(attributes.shared.pluginOptions).toEqual({ i18n: { localized: false } });
  });

  it('makes locale and localizations public', () => {
    const { attributes } = localizeSchema(createSchema());

    expect(attributes.locale).toEqual({ type: 'string', private: false });
    expect(attributes.localizations.private).toBe(false);
    expect(attributes.localizations.pluginOptions).toBeUndefined();
  });

  it('is idempotent', () => {
    const once = localizeSchema(createSchema());
    const twice = localizeSchema(localizeSchema(createSchema()));

    expect(twice).toEqual(once);
  });
});

describe('isLocalizedSchema', () => {
  it('is false for schemas that are not localized', () => {
    expect(isLocalizedSchema(undefined)).toBe(false);
    expect(isLocalizedSchema(createSchema())).toBe(false);
    expect(isLocalizedSchema({ pluginOptions: { i18n: { localized: false } } })).toBe(false);
  });
});
