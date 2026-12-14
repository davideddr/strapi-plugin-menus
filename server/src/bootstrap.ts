import type { Core } from '@strapi/strapi';

import { PLUGIN_ID } from './constants';
import { rebuildDrafts } from './migrations/draft-and-publish';
import { isDraftAndPublishEnabled } from './utils/document-params';

const bootstrap = async ({ strapi }: { strapi: Core.Strapi }) => {
  const draftAndPublish = isDraftAndPublishEnabled(strapi);

  await strapi
    .service('admin::permission')
    .actionProvider.registerMany([
      { section: 'plugins', displayName: 'Read', uid: 'read', pluginName: PLUGIN_ID },
      { section: 'plugins', displayName: 'Create', uid: 'create', pluginName: PLUGIN_ID },
      { section: 'plugins', displayName: 'Update', uid: 'update', pluginName: PLUGIN_ID },
      { section: 'plugins', displayName: 'Delete', uid: 'delete', pluginName: PLUGIN_ID },
      ...(draftAndPublish
        ? [{ section: 'plugins', displayName: 'Publish', uid: 'publish', pluginName: PLUGIN_ID }]
        : []),
    ]);

  if (draftAndPublish) {
    await rebuildDrafts(strapi);
  }
};

export default bootstrap;
