/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  premiumActionReturnUrls,
  readPendingPremiumAction,
  storePendingPremiumAction,
} from './pendingPremiumAction';

describe('pendingPremiumAction', () => {
  beforeEach(() => {
    vi.useRealTimers();
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/learn/studio?item=locked-one&auth=callback#code');
  });

  it('stores only a same-origin, short-lived replay route', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-26T12:00:00Z'));
    storePendingPremiumAction('pro', '/learn/studio?item=locked-one&billing=success#code', {
      kind: 'start-debug-trace',
      itemId: 'locked-one',
    });
    expect(readPendingPremiumAction()).toMatchObject({
      planId: 'pro',
      returnPath: '/learn/studio?item=locked-one#code',
      intent: { kind: 'start-debug-trace', itemId: 'locked-one' },
    });

    storePendingPremiumAction('pro', 'https://example.net/steal');
    expect(readPendingPremiumAction()?.returnPath).toBe('/learn/studio?item=locked-one#code');

    vi.advanceTimersByTime(31 * 60 * 1000);
    expect(readPendingPremiumAction()).toBeNull();
    expect(window.sessionStorage.getItem(STORAGE_KEYS.PENDING_PREMIUM_ACTION)).toBeNull();
  });

  it('builds checkout returns that preserve the locked route and distinguish cancel', () => {
    expect(premiumActionReturnUrls('/learn/studio?item=locked-one#code')).toEqual({
      success_url: `${window.location.origin}/subscribed?billing=success`,
      cancel_url: `${window.location.origin}/learn/studio?item=locked-one&billing=cancel#code`,
    });
  });

  it('rejects unknown, over-broad, and malformed replay intents', () => {
    storePendingPremiumAction('pro', '/learn/studio?item=locked-one', {
      kind: 'open-problem',
      itemId: 'locked-one',
    });
    const raw = JSON.parse(
      window.sessionStorage.getItem(STORAGE_KEYS.PENDING_PREMIUM_ACTION)!,
    ) as Record<string, unknown>;
    raw.intent = { kind: 'open-problem', itemId: 'locked-one', solution: 'secret' };
    window.sessionStorage.setItem(STORAGE_KEYS.PENDING_PREMIUM_ACTION, JSON.stringify(raw));

    expect(readPendingPremiumAction()).toBeNull();
    expect(window.sessionStorage.getItem(STORAGE_KEYS.PENDING_PREMIUM_ACTION)).toBeNull();
  });
});
