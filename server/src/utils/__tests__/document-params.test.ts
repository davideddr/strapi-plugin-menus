import { describe, expect, it } from 'vitest';

import { documentParams, pickDocumentOptions } from '../document-params';

describe('pickDocumentOptions', () => {
  it('picks a non empty locale', () => {
    expect(pickDocumentOptions({ locale: 'it', populate: '*' })).toEqual({ locale: 'it' });
    expect(pickDocumentOptions({ locale: '*' })).toEqual({ locale: '*' });
  });

  it('ignores missing, empty and invalid values', () => {
    expect(pickDocumentOptions(undefined)).toEqual({});
    expect(pickDocumentOptions(null)).toEqual({});
    expect(pickDocumentOptions({})).toEqual({});
    expect(pickDocumentOptions({ locale: '' })).toEqual({});
    expect(pickDocumentOptions({ locale: ['it', 'en'] })).toEqual({});
  });
});

describe('documentParams', () => {
  it('omits options that are not set, so calls stay the same without i18n', () => {
    expect(documentParams()).toEqual({});
    expect(documentParams({})).toEqual({});
    expect(documentParams({ locale: undefined })).toEqual({});
  });

  it('returns the locale', () => {
    expect(documentParams({ locale: 'fr' })).toEqual({ locale: 'fr' });
  });
});
