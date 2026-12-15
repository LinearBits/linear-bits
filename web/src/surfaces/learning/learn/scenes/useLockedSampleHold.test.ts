import { describe, expect, it } from 'vitest';
import { lockedSampleLabel } from './useLockedSampleHold';

describe('lockedSampleLabel', () => {
  const offer = { cost: 1, balance: 3 };

  it('names each hold the reader is waiting on', () => {
    expect(lockedSampleLabel('Rail', 'wallet-pending', offer)).toBe(
      'Rail is locked — checking your tokens',
    );
    expect(lockedSampleLabel('Rail', 'plan-pending', offer)).toBe(
      'Rail is locked — checking your plan',
    );
    expect(lockedSampleLabel('Rail', 'plan-unconfirmed', offer)).toBe(
      'Rail is locked — plan could not be confirmed',
    );
    expect(lockedSampleLabel('Rail', 'balance-unread', offer)).toBe(
      'Rail — token balance could not be read',
    );
  });

  it('falls through to the priced unlock line once nothing is held', () => {
    expect(lockedSampleLabel('Rail', null, offer)).toBe(
      'Rail is locked — unlock it to choose this scene',
    );
    expect(lockedSampleLabel('Rail', null, { cost: 3, balance: 0 })).toBe(
      'Rail is locked — 3 tokens open this problem and its scene',
    );
  });
});
