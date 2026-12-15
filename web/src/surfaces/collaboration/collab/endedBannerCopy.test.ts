import { describe, expect, it } from 'vitest';
import { endedBannerMessage } from './endedBannerCopy';

describe('endedBannerMessage', () => {
  it('keeps review-and-score for the interview host only', () => {
    expect(endedBannerMessage('interview', true)).toMatch(/Review and score here/);
    expect(endedBannerMessage('interview', false)).not.toMatch(/Review and score/);
    expect(endedBannerMessage('interview', false)).toMatch(/invite link was closed/);
  });

  it('uses the plain copy for rooms and study boards', () => {
    for (const noun of ['room', 'study board']) {
      for (const host of [true, false]) {
        expect(endedBannerMessage(noun, host)).toBe(
          'This session is over, so the board shows what was saved. Nothing you change here is shared.',
        );
      }
    }
  });
});
