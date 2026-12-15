import * as React from 'react';
import { useIntl } from 'react-intl';
import { useAPIErrorHandler, useForm, useNotification } from '@strapi/strapi/admin';
import {
  Button,
  Dialog,
  Field,
  Flex,
  SingleSelect,
  SingleSelectOption,
  Typography,
} from '@strapi/design-system';
import { Download } from '@strapi/icons';

import { useLazyGetMenuQuery } from '../services/api';
import type { Locale, MenuFormValues, PluginSchema } from '../types';
import { toFillValues, toFormValues } from '../utils/form';
import { getTranslation } from '../utils/getTranslation';

interface FillFromLocaleProps {
  documentId: string;
  /**
   * Locales the menu can be filled from, i.e. where it exists.
   */
  locales: Locale[];
  schema: PluginSchema;
  disabled?: boolean;
}

/**
 * Replaces the form values with the menu of another locale, whose items become
 * new items of the current locale.
 */
const FillFromLocale = ({ documentId, locales, schema, disabled }: FillFromLocaleProps) => {
  const { formatMessage } = useIntl();
  const { toggleNotification } = useNotification();
  const { _unstableFormatAPIError: formatAPIError } = useAPIErrorHandler();
  const setValues = useForm('FillFromLocale', (state) => state.setValues);
  const [source, setSource] = React.useState<string | undefined>(locales[0]?.code);
  const [getMenu, { isFetching }] = useLazyGetMenuQuery();

  const label = formatMessage({
    id: getTranslation('ui.locale.fill'),
    defaultMessage: 'Fill in from another locale',
  });

  const handleFill = async () => {
    if (!source) {
      return;
    }

    const res = await getMenu({ documentId, locale: source });

    if (res.error || !res.data?.data) {
      toggleNotification({
        type: 'danger',
        message: res.error
          ? formatAPIError(res.error as any)
          : formatMessage({ id: 'notification.error', defaultMessage: 'An error occurred' }),
      });
      return;
    }

    setValues(toFillValues(toFormValues(res.data.data, schema)) as MenuFormValues);
  };

  return (
    <Dialog.Root>
      <Dialog.Trigger>
        <Button variant="tertiary" size="S" startIcon={<Download />} disabled={disabled}>
          {label}
        </Button>
      </Dialog.Trigger>
      <Dialog.Content>
        <Dialog.Header>{label}</Dialog.Header>
        <Dialog.Body>
          <Flex direction="column" alignItems="stretch" gap={4} width="100%">
            <Typography textAlign="center">
              {formatMessage({
                id: getTranslation('ui.locale.fill.description'),
                defaultMessage:
                  'The title, slug and items of the selected locale will replace the current values.',
              })}
            </Typography>
            <Field.Root name="fill-locale">
              <Field.Label>
                {formatMessage({
                  id: getTranslation('ui.locale.fill.source'),
                  defaultMessage: 'Locale',
                })}
              </Field.Label>
              <SingleSelect
                value={source}
                onChange={(locale: string | number) => setSource(String(locale))}
              >
                {locales.map((locale) => (
                  <SingleSelectOption key={locale.code} value={locale.code}>
                    {locale.name}
                  </SingleSelectOption>
                ))}
              </SingleSelect>
            </Field.Root>
          </Flex>
        </Dialog.Body>
        <Dialog.Footer>
          <Dialog.Cancel>
            <Button variant="tertiary">
              {formatMessage({ id: 'app.components.Button.cancel', defaultMessage: 'Cancel' })}
            </Button>
          </Dialog.Cancel>
          <Dialog.Action>
            <Button onClick={handleFill} loading={isFetching} disabled={!source}>
              {formatMessage({
                id: getTranslation('ui.locale.fill.confirm'),
                defaultMessage: 'Fill in',
              })}
            </Button>
          </Dialog.Action>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>
  );
};

export { FillFromLocale };
