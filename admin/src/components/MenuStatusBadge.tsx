import { useIntl } from 'react-intl';
import { Status, Typography } from '@strapi/design-system';

import type { MenuStatus } from '../types';
import { getTranslation } from '../utils/getTranslation';

const VARIANTS = {
  draft: 'secondary',
  published: 'success',
  modified: 'alternative',
} as const;

const LABELS = {
  draft: { id: getTranslation('ui.status.draft'), defaultMessage: 'Draft' },
  published: { id: getTranslation('ui.status.published'), defaultMessage: 'Published' },
  modified: { id: getTranslation('ui.status.modified'), defaultMessage: 'Modified' },
};

interface MenuStatusBadgeProps {
  status: MenuStatus;
  size?: 'XS' | 'S' | 'M';
}

/**
 * Publication status of a menu, styled as the status of a document in the
 * content manager.
 */
const MenuStatusBadge = ({ status, size = 'S' }: MenuStatusBadgeProps) => {
  const { formatMessage } = useIntl();
  const label = formatMessage(LABELS[status]);

  return (
    <Status variant={VARIANTS[status]} size={size} role="status" aria-label={label}>
      <Typography tag="span" variant="omega" fontWeight="bold">
        {label}
      </Typography>
    </Status>
  );
};

export { MenuStatusBadge };
