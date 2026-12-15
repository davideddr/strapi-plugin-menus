import type { MessageDescriptor } from 'react-intl';

export type Translatable = string | MessageDescriptor;

export interface FieldInputConfig {
  name: string;
  type: string;
  label?: Translatable;
  description?: Translatable;
  placeholder?: Translatable;
  required?: boolean;
  step?: number;
  customField?: string;
  options?: Array<string | { label: Translatable; value: string }>;
}

export interface FieldLayout {
  input?: FieldInputConfig;
  grid?: { col?: number; s?: number; xs?: number };
}

export interface PluginConfig {
  maxDepth: number | null;
  /** Whether Draft & Publish is enabled for menus. */
  draftAndPublish?: boolean;
  i18n?: boolean;
  layouts: {
    menuItem?: Record<string, FieldLayout[]>;
  };
}

export interface AttributeSchema {
  type: string;
  required?: boolean;
  enum?: string[];
  multiple?: boolean;
  allowedTypes?: string[];
  relation?: string;
  target?: string;
  customField?: string;
  options?: Record<string, unknown>;
  metadata?: {
    relationType: string;
    targetModel: string;
    mainField: string;
  };
  [key: string]: unknown;
}

export interface PluginSchema {
  menu: Record<string, AttributeSchema>;
  menuItem: Record<string, AttributeSchema>;
}

export interface ConfigResponse {
  config: PluginConfig;
  schema: PluginSchema;
  /**
   * Whether menus are localized: the `i18n` option is enabled and the i18n plugin
   * is available.
   */
  i18nEnabled?: boolean;
}

/**
 * A locale of the i18n plugin, as returned by `GET /i18n/locales`.
 */
export interface Locale {
  id: number;
  name: string;
  code: string;
  isDefault: boolean;
}

export type MenuStatus = 'draft' | 'published' | 'modified';

export interface MenuListItem {
  id: number;
  documentId: string;
  title: string;
  slug: string;
  itemsCount: number;
  /**
   * Locales in which the menu exists, only when menus are localized.
   */
  locales?: string[];
  createdAt: string;
  updatedAt: string;
  /** Only with Draft & Publish enabled. */
  status?: MenuStatus;
}

export interface Pagination {
  page: number;
  pageSize: number;
  pageCount: number;
  total: number;
}

export interface MenuItemEntity {
  id: number;
  documentId: string;
  order: number | null;
  title: string;
  url: string | null;
  target: string | null;
  parent: { id: number; documentId: string } | null;
  [key: string]: unknown;
}

export interface MenuEntity {
  id: number;
  documentId: string;
  title: string;
  slug: string;
  items: MenuItemEntity[];
  [key: string]: unknown;
}

/**
 * Meta of a menu returned by the admin API. With Draft & Publish enabled it holds
 * the publication status of the menu; when menus are localized, the locales in
 * which the menu exists.
 */
export interface MenuMeta {
  status?: MenuStatus;
  publishedAt?: string | null;
  availableLocales?: string[];
}

/**
 * A menu returned by the admin API. When menus are localized, `data` is `null` if
 * the menu does not exist in the requested locale but exists in others.
 */
export interface MenuResponse {
  data: MenuEntity | null;
  meta?: MenuMeta;
}

/**
 * A menu item in the edit form. Existing items are identified by `documentId`,
 * new ones by `tempId`. `parent` holds the key of the parent item.
 */
export interface MenuItemValue {
  documentId?: string;
  tempId?: string;
  order: number;
  title: string;
  url: string;
  target: string | null;
  parent: string | null;
  [key: string]: unknown;
}

export interface MenuFormValues {
  title: string;
  slug: string;
  items: MenuItemValue[];
}

export interface RelationValue {
  documentId: string;
  id?: number;
  label: string;
}

export interface RelationSearchResponse {
  results: RelationValue[];
  pagination: Pagination;
}
