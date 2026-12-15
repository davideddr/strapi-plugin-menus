import { adminApi } from '@strapi/strapi/admin';

import { PLUGIN_ID } from '../pluginId';
import type {
  ConfigResponse,
  Locale,
  MenuEntity,
  MenuListItem,
  MenuResponse,
  Pagination,
  RelationSearchResponse,
} from '../types';

/**
 * Query params of a localized request. `locale` is only set when menus are
 * localized, otherwise requests are sent without it.
 */
interface LocaleParam {
  locale?: string;
}

const localeConfig = ({ locale }: LocaleParam) => (locale ? { params: { locale } } : undefined);

const menusApi = adminApi
  .enhanceEndpoints({ addTagTypes: ['MenusConfig', 'MenusMenu', 'MenusLocale'] })
  .injectEndpoints({
    endpoints: (builder) => ({
      menusGetMenusConfig: builder.query<ConfigResponse, void>({
        query: () => `/${PLUGIN_ID}/config`,
        providesTags: ['MenusConfig'],
      }),

      menusGetLocales: builder.query<Locale[], void>({
        query: () => '/i18n/locales',
        providesTags: ['MenusLocale'],
      }),

      menusGetMenus: builder.query<
        { results: MenuListItem[]; pagination: Pagination },
        {
          page?: number | string;
          pageSize?: number | string;
          sort?: string;
          _q?: string;
        } & LocaleParam
      >({
        query: (params) => ({ url: `/${PLUGIN_ID}`, method: 'GET', config: { params } }),
        providesTags: (result) => [
          { type: 'MenusMenu' as const, id: 'LIST' },
          ...(result?.results ?? []).map(({ documentId }) => ({
            type: 'MenusMenu' as const,
            id: documentId,
          })),
        ],
      }),

      menusGetMenu: builder.query<MenuResponse, { documentId: string } & LocaleParam>({
        query: ({ documentId, locale }) => ({
          url: `/${PLUGIN_ID}/${documentId}`,
          method: 'GET',
          config: localeConfig({ locale }),
        }),
        providesTags: (_result, _error, { documentId }) => [
          { type: 'MenusMenu' as const, id: documentId },
        ],
      }),

      menusCreateMenu: builder.mutation<
        MenuEntity,
        { data: Record<string, unknown> } & LocaleParam
      >({
        query: ({ data, locale }) => ({
          url: `/${PLUGIN_ID}`,
          method: 'POST',
          data: { data },
          config: localeConfig({ locale }),
        }),
        transformResponse: (response: { data: MenuEntity }) => response.data,
        invalidatesTags: [{ type: 'MenusMenu', id: 'LIST' }],
      }),

      menusUpdateMenu: builder.mutation<
        MenuEntity,
        { documentId: string; data: Record<string, unknown> } & LocaleParam
      >({
        query: ({ documentId, data, locale }) => ({
          url: `/${PLUGIN_ID}/${documentId}`,
          method: 'PUT',
          data: { data },
          config: localeConfig({ locale }),
        }),
        transformResponse: (response: { data: MenuEntity }) => response.data,
        invalidatesTags: (_result, _error, { documentId }) => [
          { type: 'MenusMenu', id: 'LIST' },
          { type: 'MenusMenu', id: documentId },
        ],
      }),

      menusDeleteMenu: builder.mutation<MenuEntity, { documentId: string } & LocaleParam>({
        query: ({ documentId, locale }) => ({
          url: `/${PLUGIN_ID}/${documentId}`,
          method: 'DELETE',
          config: localeConfig({ locale }),
        }),
        invalidatesTags: (_result, _error, { documentId }) => [
          { type: 'MenusMenu', id: 'LIST' },
          { type: 'MenusMenu', id: documentId },
        ],
      }),

      menusPublishMenu: builder.mutation<MenuResponse, { documentId: string } & LocaleParam>({
        query: ({ documentId, locale }) => ({
          url: `/${PLUGIN_ID}/${documentId}/publish`,
          method: 'POST',
          config: localeConfig({ locale }),
        }),
        invalidatesTags: (_result, _error, { documentId }) => [
          { type: 'MenusMenu', id: 'LIST' },
          { type: 'MenusMenu', id: documentId },
        ],
      }),

      menusUnpublishMenu: builder.mutation<MenuResponse, { documentId: string } & LocaleParam>({
        query: ({ documentId, locale }) => ({
          url: `/${PLUGIN_ID}/${documentId}/unpublish`,
          method: 'POST',
          config: localeConfig({ locale }),
        }),
        invalidatesTags: (_result, _error, { documentId }) => [
          { type: 'MenusMenu', id: 'LIST' },
          { type: 'MenusMenu', id: documentId },
        ],
      }),

      menusDiscardDraft: builder.mutation<MenuResponse, { documentId: string } & LocaleParam>({
        query: ({ documentId, locale }) => ({
          url: `/${PLUGIN_ID}/${documentId}/discard`,
          method: 'POST',
          config: localeConfig({ locale }),
        }),
        invalidatesTags: (_result, _error, { documentId }) => [
          { type: 'MenusMenu', id: 'LIST' },
          { type: 'MenusMenu', id: documentId },
        ],
      }),

      menusGenerateSlug: builder.mutation<string, { data: Record<string, unknown> } & LocaleParam>({
        query: ({ data, locale }) => ({
          url: `/${PLUGIN_ID}/uid/generate`,
          method: 'POST',
          data: { data },
          config: localeConfig({ locale }),
        }),
        transformResponse: (response: { data: string }) => response.data,
      }),

      menusCheckSlugAvailability: builder.query<
        { isAvailable: boolean; suggestion: string | null },
        { value: string; documentId?: string } & LocaleParam
      >({
        query: ({ locale, ...body }) => ({
          url: `/${PLUGIN_ID}/uid/check-availability`,
          method: 'POST',
          data: body,
          config: localeConfig({ locale }),
        }),
        keepUnusedDataFor: 0,
      }),

      menusSearchRelations: builder.query<
        RelationSearchResponse,
        {
          field: string;
          _q?: string;
          page?: number;
          pageSize?: number;
          omit?: string[];
        } & LocaleParam
      >({
        query: ({ field, ...params }) => ({
          url: `/${PLUGIN_ID}/relations/${field}`,
          method: 'GET',
          config: { params },
        }),
      }),
    }),
    overrideExisting: false,
  });

export const {
  useMenusGetMenusConfigQuery: useGetMenusConfigQuery,
  useMenusGetLocalesQuery: useGetLocalesQuery,
  useMenusGetMenusQuery: useGetMenusQuery,
  useMenusGetMenuQuery: useGetMenuQuery,
  useLazyMenusGetMenuQuery: useLazyGetMenuQuery,
  useMenusCreateMenuMutation: useCreateMenuMutation,
  useMenusUpdateMenuMutation: useUpdateMenuMutation,
  useMenusDeleteMenuMutation: useDeleteMenuMutation,
  useMenusPublishMenuMutation: usePublishMenuMutation,
  useMenusUnpublishMenuMutation: useUnpublishMenuMutation,
  useMenusDiscardDraftMutation: useDiscardDraftMutation,
  useMenusGenerateSlugMutation: useGenerateSlugMutation,
  useLazyMenusCheckSlugAvailabilityQuery: useLazyCheckSlugAvailabilityQuery,
  useLazyMenusSearchRelationsQuery: useLazySearchRelationsQuery,
} = menusApi;
