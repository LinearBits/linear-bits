import { describe, expect, it } from 'vitest';
import { checkoutReturnConfirmed, paidPlanConfirmed } from './checkoutReturn';

describe('checkoutReturnConfirmed', () => {
  it('treats a free-to-pro flip as a plan purchase', () => {
    expect(
      checkoutReturnConfirmed({
        kind: 'plan',
        planBefore: 'free',
        planNow: 'pro',
        statusBefore: 'none',
        statusNow: 'active',
        creditsGrew: false,
        unlocksGrew: false,
      }),
    ).toBe(true);
  });

  it('confirms an interval change on a plan that was already active', () => {
    expect(
      checkoutReturnConfirmed({
        kind: 'plan',
        planBefore: 'pro',
        planNow: 'pro',
        statusBefore: 'active',
        statusNow: 'active',
        creditsGrew: false,
        unlocksGrew: false,
        pendingPurchase: true,
        periodEndBefore: '2026-11-01T00:00:00Z',
        periodEndNow: '2027-10-01T00:00:00Z',
        intervalBefore: 'month',
        intervalNow: 'year',
      }),
    ).toBe(true);
  });

  it('rejects a typed success URL when the plan never moved', () => {
    expect(
      checkoutReturnConfirmed({
        kind: 'plan',
        planBefore: 'free',
        planNow: 'free',
        statusBefore: 'none',
        statusNow: 'none',
        creditsGrew: false,
        unlocksGrew: false,
      }),
    ).toBe(false);
  });
});

describe('paidPlanConfirmed', () => {
  it('is true for an active or trialing paid plan', () => {
    expect(paidPlanConfirmed('pro', 'active')).toBe(true);
    expect(paidPlanConfirmed('pro', 'trialing')).toBe(true);
    expect(paidPlanConfirmed('free', 'active')).toBe(false);
    expect(paidPlanConfirmed('pro', 'none')).toBe(false);
  });
});
