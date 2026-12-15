import { describe, expect, it } from 'vitest';
import {
  ENTITLEMENT_GRACE_MS,
  ENTITLEMENT_MAX_AGE_MS,
  ENTITLEMENT_REVALIDATE_MIN_INTERVAL_MS,
  entitlementFreshness,
  freshnessAllowsUnlock,
  shouldRevalidate,
} from './entitlementFreshness';

const NOW = 1_700_000_000_000;

describe('entitlementFreshness', () => {
  it('reports unknown before anything has been fetched', () => {
    expect(entitlementFreshness({ checkedAt: null, now: NOW, sessionExpired: false })).toBe(
      'unknown',
    );
  });

  it.each([
    [0, 'fresh'],
    [ENTITLEMENT_MAX_AGE_MS - 1, 'fresh'],
    [ENTITLEMENT_MAX_AGE_MS, 'stale'],
    [ENTITLEMENT_GRACE_MS - 1, 'stale'],
    [ENTITLEMENT_GRACE_MS, 'expired'],
  ])('ages a snapshot fetched %sms ago to %s', (age, expected) => {
    expect(entitlementFreshness({ checkedAt: NOW - age, now: NOW, sessionExpired: false })).toBe(
      expected,
    );
  });

  it('expires immediately once the session is known to be gone', () => {
    expect(entitlementFreshness({ checkedAt: NOW, now: NOW, sessionExpired: true })).toBe(
      'expired',
    );
  });

  it('treats a snapshot from the future (clock moved back) as stale, not fresh', () => {
    // An NTP correction or a manual clock change must not keep a snapshot
    // "fresh" for as long as the clock was wound back.
    for (const ahead of [1, ENTITLEMENT_MAX_AGE_MS, ENTITLEMENT_GRACE_MS]) {
      expect(
        entitlementFreshness({ checkedAt: NOW + ahead, now: NOW, sessionExpired: false }),
      ).toBe('stale');
    }
    expect(freshnessAllowsUnlock('stale')).toBe(true);
  });
});

describe('freshnessAllowsUnlock', () => {
  it.each(['fresh', 'stale'] as const)('keeps %s snapshots actionable', (freshness) => {
    expect(freshnessAllowsUnlock(freshness)).toBe(true);
  });

  it.each(['unknown', 'expired'] as const)('fails closed on a %s snapshot', (freshness) => {
    expect(freshnessAllowsUnlock(freshness)).toBe(false);
  });
});

describe('shouldRevalidate', () => {
  it('does nothing for a fresh snapshot', () => {
    expect(
      shouldRevalidate({ freshness: 'fresh', lastAttemptAt: null, now: NOW, inflight: false }),
    ).toBe(false);
  });

  it.each(['unknown', 'stale', 'expired'] as const)('fires for a %s snapshot', (freshness) => {
    expect(shouldRevalidate({ freshness, lastAttemptAt: null, now: NOW, inflight: false })).toBe(
      true,
    );
  });

  it('never stacks a second attempt on an in-flight one', () => {
    expect(
      shouldRevalidate({ freshness: 'expired', lastAttemptAt: null, now: NOW, inflight: true }),
    ).toBe(false);
  });

  it('does not block revalidation behind an attempt the clock now places in the future', () => {
    expect(
      shouldRevalidate({
        freshness: 'stale',
        lastAttemptAt: NOW + 60 * 60_000,
        now: NOW,
        inflight: false,
      }),
    ).toBe(true);
  });

  it('rate-limits tab flipping to one attempt per interval', () => {
    const justTried = NOW - (ENTITLEMENT_REVALIDATE_MIN_INTERVAL_MS - 1);
    expect(
      shouldRevalidate({ freshness: 'stale', lastAttemptAt: justTried, now: NOW, inflight: false }),
    ).toBe(false);

    const longEnough = NOW - ENTITLEMENT_REVALIDATE_MIN_INTERVAL_MS;
    expect(
      shouldRevalidate({
        freshness: 'stale',
        lastAttemptAt: longEnough,
        now: NOW,
        inflight: false,
      }),
    ).toBe(true);
  });
});
