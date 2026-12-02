import { useIntl } from 'react-intl';
import { Box, Flex, IconButton, Typography } from '@strapi/design-system';
import { ArrowClockwise } from '@strapi/icons';

import { getTranslation } from '../utils/getTranslation';
import { getItemKey, type RemovedEntry } from '../utils/tree';

interface RemovedItemsProps {
  entries: RemovedEntry[];
  disabled?: boolean;
  onRestore: (entry: RemovedEntry) => void;
}

/**
 * Items removed since the menu was last saved, most recent first, each with a restore button.
 */
const RemovedItems = ({ entries, disabled, onRestore }: RemovedItemsProps) => {
  const { formatMessage } = useIntl();

  if (!entries.length) {
    return null;
  }

  const untitled = formatMessage({ id: getTranslation('ui.untitled'), defaultMessage: 'Untitled' });

  return (
    <Box background="neutral100" hasRadius padding={4}>
      <Flex direction="column" alignItems="stretch" gap={2}>
        <Typography variant="sigma" textColor="neutral600" tag="h3">
          {formatMessage(
            {
              id: getTranslation('ui.removed.title'),
              defaultMessage: 'Deleted items ({number})',
            },
            { number: entries.length }
          )}
        </Typography>
        {entries.map((entry) => {
          const root = entry.items.find((item) => getItemKey(item) === entry.key);
          const title = root?.title || untitled;

          return (
            <Flex key={`${entry.key}-${entry.removedAt}`} justifyContent="space-between" gap={2}>
              <Flex direction="column" alignItems="flex-start" minWidth={0}>
                <Typography textColor="neutral800" ellipsis>
                  {title}
                </Typography>
                {entry.items.length > 1 && (
                  <Typography variant="pi" textColor="neutral600">
                    {formatMessage(
                      {
                        id: getTranslation('ui.removed.count'),
                        defaultMessage:
                          '{number, plural, one {with # sub-item} other {with # sub-items}}',
                      },
                      { number: entry.items.length - 1 }
                    )}
                  </Typography>
                )}
              </Flex>
              <IconButton
                variant="ghost"
                disabled={disabled}
                label={formatMessage(
                  { id: getTranslation('ui.restore.menuItem'), defaultMessage: 'Restore {title}' },
                  { title }
                )}
                onClick={() => onRestore(entry)}
              >
                <ArrowClockwise />
              </IconButton>
            </Flex>
          );
        })}
      </Flex>
    </Box>
  );
};

export { RemovedItems };
