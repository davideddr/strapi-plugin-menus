import { useIntl } from 'react-intl';
import { SingleSelect, SingleSelectOption } from '@strapi/design-system';

import type { Locale } from '../types';
import { getTranslation } from '../utils/getTranslation';

interface LocaleSelectProps {
  value: string | undefined;
  locales: Locale[];
  onChange: (locale: string) => void;
  /**
   * Locales in which the menu exists. Other locales are marked as missing.
   */
  availableLocales?: string[];
  disabled?: boolean;
}

const LocaleSelect = ({
  value,
  locales,
  onChange,
  availableLocales,
  disabled,
}: LocaleSelectProps) => {
  const { formatMessage } = useIntl();

  return (
    <SingleSelect
      size="S"
      aria-label={formatMessage({ id: getTranslation('ui.locale'), defaultMessage: 'Locale' })}
      value={value}
      disabled={disabled}
      onChange={(locale: string | number) => onChange(String(locale))}
    >
      {locales.map((locale) => (
        <SingleSelectOption key={locale.code} value={locale.code}>
          {availableLocales && !availableLocales.includes(locale.code)
            ? formatMessage(
                {
                  id: getTranslation('ui.locale.missing.option'),
                  defaultMessage: '{name} (not created)',
                },
                { name: locale.name }
              )
            : locale.name}
        </SingleSelectOption>
      ))}
    </SingleSelect>
  );
};

export { LocaleSelect };
