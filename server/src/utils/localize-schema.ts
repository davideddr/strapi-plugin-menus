type Schema = Record<string, any>;

const LOCALIZED = { localized: true };

/**
 * Marks a content type schema as localized, in place. Every attribute is
 * localized too, unless it explicitly opts out with
 * `pluginOptions.i18n.localized: false`, so that each locale of a menu has its
 * own title and each locale of a menu item its own fields.
 *
 * `locale` and `localizations` are added by the i18n plugin to every content type
 * and are private when the content type is not localized. They are made public,
 * as the i18n plugin does for localized content types.
 */
export const localizeSchema = (schema: Schema): Schema => {
  schema.pluginOptions = { ...schema.pluginOptions, i18n: LOCALIZED };

  if (schema.__schema__) {
    schema.__schema__.pluginOptions = { ...schema.__schema__.pluginOptions, i18n: LOCALIZED };
  }

  Object.entries((schema.attributes ?? {}) as Record<string, Schema>).forEach(
    ([name, attribute]) => {
      if (name === 'locale' || name === 'localizations') {
        attribute.private = false;
        return;
      }

      if (attribute.pluginOptions?.i18n?.localized === false) {
        return;
      }

      attribute.pluginOptions = { ...attribute.pluginOptions, i18n: LOCALIZED };
    }
  );

  return schema;
};

export const isLocalizedSchema = (schema: Schema | undefined): boolean =>
  schema?.pluginOptions?.i18n?.localized === true;
