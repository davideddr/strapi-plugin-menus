import { describe, expect, it } from 'vitest';

import { UID_MENU } from '../../constants';
import { isDraftAndPublishJustEnabled } from '../draft-and-publish';

const schemas = (draftAndPublish: boolean) => ({
  [UID_MENU]: { uid: UID_MENU, options: { draftAndPublish } },
});

describe('isDraftAndPublishJustEnabled', () => {
  it('detects the start that enables Draft & Publish', () => {
    expect(
      isDraftAndPublishJustEnabled({ oldContentTypes: schemas(false), contentTypes: schemas(true) })
    ).toBe(true);
  });

  it('ignores the following starts and a database without menus', () => {
    expect(
      isDraftAndPublishJustEnabled({ oldContentTypes: schemas(true), contentTypes: schemas(true) })
    ).toBe(false);
    expect(
      isDraftAndPublishJustEnabled({ oldContentTypes: undefined, contentTypes: schemas(true) })
    ).toBe(false);
    expect(isDraftAndPublishJustEnabled({ oldContentTypes: {}, contentTypes: schemas(true) })).toBe(
      false
    );
  });

  it('ignores disabling Draft & Publish', () => {
    expect(
      isDraftAndPublishJustEnabled({ oldContentTypes: schemas(true), contentTypes: schemas(false) })
    ).toBe(false);
  });
});
