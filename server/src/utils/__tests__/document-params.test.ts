import { describe, expect, it } from 'vitest';

import { documentParams, getDocumentParams, pickDocumentOptions } from '../document-params';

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

describe('getDocumentParams', () => {
  const strapi = (draftAndPublish: boolean) =>
    ({ getModel: () => ({ options: { draftAndPublish } }) }) as any;

  it('adds nothing with both options disabled', () => {
    expect(getDocumentParams(strapi(false))).toEqual({});
    expect(getDocumentParams(strapi(false), 'published')).toEqual({});
  });

  it('adds the status with Draft & Publish only', () => {
    expect(getDocumentParams(strapi(true))).toEqual({ status: 'draft' });
    expect(getDocumentParams(strapi(true), 'published')).toEqual({ status: 'published' });
  });

  it('adds the locale with i18n only', () => {
    expect(getDocumentParams(strapi(false), 'draft', { locale: 'it' })).toEqual({ locale: 'it' });
  });

  it('adds both with Draft & Publish and i18n', () => {
    expect(getDocumentParams(strapi(true), 'published', { locale: 'it' })).toEqual({
      locale: 'it',
      status: 'published',
    });
  });

  it('ignores a status in the options, the status argument wins', () => {
    expect(getDocumentParams(strapi(true), 'draft', { locale: 'it', status: 'published' })).toEqual(
      { locale: 'it', status: 'draft' }
    );
  });
});
