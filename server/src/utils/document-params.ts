import type { Core } from '@strapi/strapi';
import { contentTypes } from '@strapi/utils';

import { UID_MENU } from '../constants';

export type DocumentStatus = 'draft' | 'published';

/**
 * Whether Draft & Publish is enabled for menus. It is read from the registered
 * model, which `register` updates from the `draftAndPublish` option for both
 * menus and menu items.
 */
export const isDraftAndPublishEnabled = (strapi: Core.Strapi): boolean =>
  contentTypes.hasDraftAndPublish(strapi.getModel(UID_MENU) as any);

/**
 * Params shared by every Document Service call made by the plugin on menus and
 * menu items. With Draft & Publish enabled it selects the version to read or
 * write (the draft by default); with it disabled it adds nothing, so the calls
 * are the same as without the option.
 */
export const getDocumentParams = (
  strapi: Core.Strapi,
  status: DocumentStatus = 'draft'
): { status?: DocumentStatus } => (isDraftAndPublishEnabled(strapi) ? { status } : {});
