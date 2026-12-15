import { describe, expect, it } from 'vitest';
import { runAllowanceIsTopTier, runQuotaLabel, runQuotaResetLabel } from './useRunQuota';

const ready = { ready: true, unlimited: false, none: false };

describe('runQuotaLabel', () => {
  it('names what is left of today', () => {
    expect(runQuotaLabel({ ...ready, limit: 10, remaining: 7 })).toBe('7 of 10 runs left today');
    expect(runQuotaLabel({ ...ready, limit: 1, remaining: 1 })).toBe('1 of 1 run left today');
    expect(runQuotaLabel({ ...ready, limit: 10, remaining: 0 })).toBe('0 of 10 runs left today');
  });

  it('follows the period the admin chose', () => {
    expect(runQuotaLabel({ ...ready, limit: 30, remaining: 12, period: 'week' })).toBe(
      '12 of 30 runs left this week',
    );
    expect(runQuotaLabel({ ...ready, limit: 100, remaining: 99, period: 'month' })).toBe(
      '99 of 100 runs left this month',
    );
    expect(runQuotaLabel({ ...ready, limit: 3, remaining: 1, period: 'never' })).toBe(
      '1 of 3 runs left',
    );
  });

  it('never counts above the limit, which a same-day retune can leave behind', () => {
    expect(runQuotaLabel({ ...ready, limit: 5, remaining: 9 })).toBe('5 of 5 runs left today');
  });

  it('suppresses label for Pro until approaching the cap (>80% used)', () => {
    // 500 total limit: 20% is 100.
    expect(runQuotaLabel({ ...ready, limit: 500, remaining: 500 }, { isPro: true })).toBeNull();
    expect(runQuotaLabel({ ...ready, limit: 500, remaining: 200 }, { isPro: true })).toBeNull();
    expect(runQuotaLabel({ ...ready, limit: 500, remaining: 101, isPro: true })).toBeNull();
    expect(runQuotaLabel({ ...ready, limit: 500, remaining: 100, isPro: true })).toBe(
      '100 of 500 runs left today',
    );
    expect(runQuotaLabel({ ...ready, limit: 500, remaining: 5, isPro: true })).toBe(
      '5 of 500 runs left today',
    );
    expect(runQuotaLabel({ ...ready, limit: 500, remaining: 0, isPro: true })).toBe(
      '0 of 500 runs left today',
    );
  });

  it('says nothing for unlimited plans, plans without an allowance, or before the answer', () => {
    expect(runQuotaLabel({ ...ready, unlimited: true, limit: 0, remaining: 0 })).toBeNull();
    expect(runQuotaLabel({ ...ready, none: true, limit: 0, remaining: 0 })).toBeNull();
    expect(runQuotaLabel({ ...ready, ready: false, limit: 10, remaining: 7 })).toBeNull();
    expect(runQuotaLabel({ ...ready, limit: 0, remaining: 0 })).toBeNull();
  });
});

describe('runQuotaResetLabel', () => {
  const now = new Date('2026-10-15T21:30:00Z');

  it('rounds to hours when the refill is an hour or more away', () => {
    expect(runQuotaResetLabel(new Date('2026-10-16T00:00:00Z'), now)).toBe('in 3 hours');
    expect(runQuotaResetLabel(new Date('2026-10-15T22:35:00Z'), now)).toBe('in 1 hour');
  });

  it('counts minutes under an hour and never says zero', () => {
    expect(runQuotaResetLabel(new Date('2026-10-15T21:50:00Z'), now)).toBe('in 20 minutes');
    expect(runQuotaResetLabel(new Date('2026-10-15T21:30:10Z'), now)).toBe('in 1 minute');
  });

  it('is null without a refill time', () => {
    expect(runQuotaResetLabel(null, now)).toBeNull();
  });
});

describe('runAllowanceIsTopTier', () => {
  const plans = [
    { id: 'free', allowances: { sandbox_runs: { limit: 5, period: 'day' as const } } },
    { id: 'pro', allowances: { sandbox_runs: { limit: 500, period: 'day' as const } } },
  ];

  it('reads a comped or granted account from its server limit, not its plan id', () => {
    // A comp the plan id does not show: 500 runs is the sold plan's allowance.
    expect(runAllowanceIsTopTier({ unlimited: false, limit: 500 }, plans, false)).toBe(true);
    // A paid plan id with a Free-sized allowance still has an upgrade to offer.
    expect(runAllowanceIsTopTier({ unlimited: false, limit: 5 }, plans, true)).toBe(false);
    expect(runAllowanceIsTopTier({ unlimited: false, limit: 50 }, plans, false)).toBe(false);
  });

  it('keeps selling while the sold plan is unmetered', () => {
    const unmeteredPro = [
      plans[0]!,
      { id: 'pro', allowances: { sandbox_runs: { limit: -1, period: 'day' as const } } },
    ];
    expect(runAllowanceIsTopTier({ unlimited: false, limit: 500 }, unmeteredPro, true)).toBe(false);
    expect(runAllowanceIsTopTier({ unlimited: true, limit: 0 }, unmeteredPro, false)).toBe(true);
  });

  it('falls back to the seeded allowances before the catalog answers', () => {
    expect(runAllowanceIsTopTier({ unlimited: false, limit: 500 }, undefined, false)).toBe(true);
    expect(runAllowanceIsTopTier({ unlimited: false, limit: 5 }, undefined, true)).toBe(false);
  });
});
