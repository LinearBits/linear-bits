// @vitest-environment happy-dom

import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  analyticsAllowed,
  getConsent,
  resetConsentForTests,
  subscribeConsent,
} from './consentStore';

describe('consent cross-tab synchronization', () => {
  let decision: { v: 1; analytics: boolean; ts: number } | null;

  beforeEach(() => {
    decision = null;
    (window as unknown as Record<string, unknown>).__lpConsent = {
      clear: () => {
        decision = null;
      },
      get: () => decision,
      set: (analytics: boolean) => {
        decision = { v: 1, analytics, ts: 1 };
        return decision;
      },
    };
    resetConsentForTests();
  });

  it('publishes acceptance and withdrawal received from another tab', () => {
    const listener = vi.fn();
    subscribeConsent(listener);

    decision = { v: 1, analytics: true, ts: 2 };
    window.dispatchEvent(new Event('linear-pad:consent-storage'));
    expect(analyticsAllowed()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    decision = null;
    window.dispatchEvent(new Event('linear-pad:consent-storage'));
    expect(getConsent()).toBeNull();
    expect(analyticsAllowed()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('honours a pre-hydration bootstrap click that lands before React mounts', () => {
    // index.html's `__lpConsent.set` / `.clear` dispatch the same event the
    // cross-tab path uses; the store must re-read, not keep its boot snapshot.
    const bridge = (window as unknown as { __lpConsent: { set: (a: boolean) => unknown } })
      .__lpConsent;
    expect(analyticsAllowed()).toBe(false);
    bridge.set(true);
    window.dispatchEvent(new Event('linear-pad:consent-storage'));
    expect(analyticsAllowed()).toBe(true);
    expect(getConsent()).toMatchObject({ analytics: true });
  });

  it('gives a subscriber that never read the store the new decision', () => {
    const fresh = createTestRuntime();
    const seen: boolean[] = [];
    subscribeConsent(() => seen.push(analyticsAllowed(fresh)), fresh);
    getConsent(fresh);
    decision = { v: 1, analytics: true, ts: 2 };
    window.dispatchEvent(new Event('linear-pad:consent-storage'));
    expect(seen).toEqual([true]);
  });
});
