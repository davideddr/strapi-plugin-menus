# Changelog

## Unreleased

- Optional Draft & Publish for menus with the new `draftAndPublish` option (default `false`, nothing changes when it is disabled). Saving writes only the drafts; menus are published, unpublished and reverted to the published version ("Discard changes") together with their items. The admin panel shows the status of menus, and a new `Publish` permission is registered.
- Content API: with Draft & Publish, `GET /api/menus` returns the published version by default and accepts `status=draft`; `POST`/`PUT` save the draft and also publish with `status=published`. The `status` param is added to the documentation plugin spec.
- Enabling the option on existing menus needs no manual migration: they stay published and their drafts are rebuilt at the next start.
- Optional localization of menus and menu items with the new `i18n` option (default `false`, behaviour unchanged). Each locale of a menu has its own title, slug and items; slugs are unique per locale; `locale` is supported by every endpoint, and `DELETE` accepts `locale=*`. Existing menus get the default locale when the option is enabled.
- Admin panel: locale selector in the list and in the editor, locales of each menu in the list, creation of a missing locale, "Fill in from another locale". Relation inputs only list entries of the menu locale.
- The two options can be enabled together: Draft & Publish then works per locale (each locale of a menu is saved, published, unpublished and reverted on its own).

## 1.2.0

- Deleted menu items are listed under the tree and can be restored, with their sub-items, until the menu is saved. A restored item goes last among its former siblings, or becomes a root item if its parent was deleted too.
- Drag and drop: the drop target is no longer re-created on every render of the tree.

## 1.1.0

- Drag and drop of menu items in the editor: reorder among siblings or move an item, with its sub-items, under another parent. Drops that would exceed `maxDepth` or nest an item inside itself are refused.
- `react-dnd` `^16.0.0` added to `peerDependencies`; the plugin uses the `DndProvider` already mounted by the Strapi admin.

## 1.0.0

First release for Strapi 5, rewritten from [`strapi-plugin-menus`](https://github.com/mattmilburn/strapi-plugin-menus) 1.6.1 (Strapi 4) by Matt Milburn.

- Built with `@strapi/sdk-plugin` 6, TypeScript strict mode.
- Same plugin id (`menus`), content types and tables as the Strapi 4 plugin.
- Document Service and `documentId` everywhere; menus are saved in a single transaction.
- Default Strapi 5 response format, with `Strapi-Response-Format: v4` support provided by Strapi core.
- `nested` param now works with both response formats and with any `populate` format.
- Admin RBAC permissions: `Read`, `Create`, `Update` and `Delete`.
- Admin panel rebuilt on the public Strapi 5 admin APIs (`Form`, `InputRenderer`, `Layouts`, `Table`, `Pagination`, `adminApi`).
- Custom fields, media (Media Library) and relation fields in custom layouts.
- Documentation plugin override updated to the Strapi 5 response format.
- Italian translation.
