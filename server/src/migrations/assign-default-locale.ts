import type { Core, UID } from '@strapi/strapi';

interface Row {
  id: number;
  documentId: string;
  publishedAt?: string | Date | null;
}

/**
 * A document has one entry per locale, or two with Draft & Publish (the draft and
 * the published version), so entries are compared by document and version.
 */
const versionKey = (row: Pick<Row, 'documentId' | 'publishedAt'>) =>
  `${row.documentId}:${row.publishedAt ? 'published' : 'draft'}`;

/**
 * Assigns the default locale to the entries of `uid` that have no locale, which
 * is the case of entries written while the content type was not localized.
 *
 * Strapi already does this when a content type becomes localized (core
 * `enableI18n` migration, run after the database sync). This is a safety net for
 * entries it does not see, e.g. rows restored or imported after the switch. It is
 * idempotent: once every entry has a locale it only runs one select.
 *
 * An entry is skipped, with a warning, if its document already has an entry in
 * the default locale, so that a document never ends up with two entries in the
 * same locale. With Draft & Publish the draft and the published version are
 * checked separately, so both get the default locale.
 */
export const assignDefaultLocale = async (
  strapi: Core.Strapi,
  uid: UID.Schema,
  defaultLocale: string
): Promise<number> => {
  const query = strapi.db.query(uid);

  const orphans = (await query.findMany({
    select: ['id', 'documentId', 'publishedAt'],
    where: { locale: null },
  })) as Row[];

  if (!orphans.length) {
    return 0;
  }

  const documentIds = Array.from(new Set(orphans.map((row) => row.documentId)));

  const existing = (await query.findMany({
    select: ['documentId', 'publishedAt'],
    where: { documentId: { $in: documentIds }, locale: defaultLocale },
  })) as Pick<Row, 'documentId' | 'publishedAt'>[];

  const taken = new Set(existing.map(versionKey));
  const ids = orphans.filter((row) => !taken.has(versionKey(row))).map((row) => row.id);
  const skipped = orphans.length - ids.length;

  if (skipped) {
    strapi.log.warn(
      `[menus] ${skipped} ${uid} entries without a locale were not assigned to "${defaultLocale}", because their document already exists in that locale.`
    );
  }

  if (!ids.length) {
    return 0;
  }

  const { count } = await query.updateMany({
    where: { id: { $in: ids } },
    data: { locale: defaultLocale },
  });

  return count;
};
