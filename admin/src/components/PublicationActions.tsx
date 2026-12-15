import * as React from 'react';
import { useIntl } from 'react-intl';
import { ConfirmDialog, useAPIErrorHandler, useNotification } from '@strapi/strapi/admin';
import { Button, Dialog, IconButton, MenuItem, SimpleMenu } from '@strapi/design-system';
import { Cross, More, Upload } from '@strapi/icons';

import {
  useDiscardDraftMutation,
  usePublishMenuMutation,
  useUnpublishMenuMutation,
} from '../services/api';
import type { MenuResponse, MenuStatus } from '../types';
import { getTranslation } from '../utils/getTranslation';

interface PublicationActionsProps {
  documentId: string;
  /** Locale of the menu, when menus are localized. */
  locale?: string;
  status: MenuStatus;
  /** Whether the form has unsaved changes. */
  modified: boolean;
  canPublish: boolean;
  canUpdate: boolean;
  /** Called with the reloaded menu after its draft has been discarded. */
  onDiscarded: (response: MenuResponse) => void;
}

type PendingAction = 'unpublish' | 'discard' | null;

/**
 * Publish button and secondary menu (unpublish, discard changes) of a saved menu.
 * Only rendered when Draft & Publish is enabled.
 */
const PublicationActions = ({
  documentId,
  locale,
  status,
  modified,
  canPublish,
  canUpdate,
  onDiscarded,
}: PublicationActionsProps) => {
  const { formatMessage } = useIntl();
  const { toggleNotification } = useNotification();
  const { _unstableFormatAPIError: formatAPIError } = useAPIErrorHandler();
  const [publishMenu, { isLoading: isPublishing }] = usePublishMenuMutation();
  const [unpublishMenu] = useUnpublishMenuMutation();
  const [discardDraft] = useDiscardDraftMutation();
  const [pendingAction, setPendingAction] = React.useState<PendingAction>(null);
  const args = { documentId, ...(locale ? { locale } : {}) };

  const notifyResult = (
    res: { data: MenuResponse } | { error: unknown },
    message: { id: string; defaultMessage: string }
  ): res is { data: MenuResponse } => {
    if ('error' in res) {
      toggleNotification({ type: 'danger', message: formatAPIError(res.error as any) });
      return false;
    }

    toggleNotification({ type: 'success', message: formatMessage(message) });
    return true;
  };

  const handlePublish = async () => {
    notifyResult(await publishMenu(args), {
      id: getTranslation('ui.published'),
      defaultMessage: 'Published',
    });
  };

  const handleUnpublish = async () => {
    notifyResult(await unpublishMenu(args), {
      id: getTranslation('ui.unpublished'),
      defaultMessage: 'Unpublished',
    });
    setPendingAction(null);
  };

  const handleDiscard = async () => {
    const res = await discardDraft(args);

    if (
      notifyResult(res, { id: getTranslation('ui.discarded'), defaultMessage: 'Changes discarded' })
    ) {
      onDiscarded(res.data);
    }

    setPendingAction(null);
  };

  const canUnpublish = canPublish && status !== 'draft';
  const canDiscard = canUpdate && status === 'modified';

  return (
    <>
      {canPublish && (
        <Button
          variant="secondary"
          startIcon={<Upload />}
          loading={isPublishing}
          disabled={modified || status === 'published'}
          onClick={handlePublish}
        >
          {formatMessage({ id: getTranslation('ui.publish'), defaultMessage: 'Publish' })}
        </Button>
      )}
      {(canPublish || canUpdate) && (
        <SimpleMenu
          tag={IconButton}
          icon={<More />}
          label={formatMessage({
            id: getTranslation('ui.more.actions'),
            defaultMessage: 'More actions',
          })}
          popoverPlacement="bottom-end"
        >
          <MenuItem
            startIcon={<Cross />}
            disabled={!canUnpublish}
            onSelect={() => setPendingAction('unpublish')}
          >
            {formatMessage({ id: getTranslation('ui.unpublish'), defaultMessage: 'Unpublish' })}
          </MenuItem>
          <MenuItem
            startIcon={<Cross />}
            variant="danger"
            disabled={!canDiscard}
            onSelect={() => setPendingAction('discard')}
          >
            {formatMessage({
              id: getTranslation('ui.discard'),
              defaultMessage: 'Discard changes',
            })}
          </MenuItem>
        </SimpleMenu>
      )}
      <Dialog.Root
        open={pendingAction !== null}
        onOpenChange={(open: boolean) => !open && setPendingAction(null)}
      >
        <ConfirmDialog onConfirm={pendingAction === 'discard' ? handleDiscard : handleUnpublish}>
          {pendingAction === 'discard'
            ? formatMessage({
                id: getTranslation('ui.discard.confirm'),
                defaultMessage:
                  'The menu and its items will be reverted to their published version. Changes that are not published will be lost.',
              })
            : formatMessage({
                id: getTranslation('ui.unpublish.confirm'),
                defaultMessage:
                  'The menu and its items will no longer be returned by the Content API. The draft is kept.',
              })}
        </ConfirmDialog>
      </Dialog.Root>
    </>
  );
};

export { PublicationActions };
