/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CookieConsentBanner } from './CookieConsentBanner';
import {
  analyticsAllowed,
  getConsent,
  reopenConsent,
  resetConsentForTests,
  setConsent,
} from '@/lib/consent/consentStore';
import { STORAGE_KEYS } from '@/store/storageKeys';

/**
 * Stands in for the index.html bootstrap. The real one owns GTM injection and
 * loads it under denied defaults; this bridge only tracks consent updates.
 */
function installBootstrap(stored: unknown = null) {
  const state = { decision: stored, updates: [] as boolean[] };
  (window as unknown as Record<string, unknown>).__lpConsent = {
    get: () => state.decision,
    set: (analytics: boolean) => {
      state.decision = { v: 1, analytics, ts: 1 };
      state.updates.push(analytics);
      window.localStorage.setItem(STORAGE_KEYS.CONSENT, JSON.stringify(state.decision));
      return state.decision;
    },
    clear: () => {
      state.decision = null;
      state.updates.push(false);
      window.localStorage.removeItem(STORAGE_KEYS.CONSENT);
    },
  };
  return state;
}

describe('CookieConsentBanner', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete (window as unknown as Record<string, unknown>).__lpConsent;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('asks an undecided visitor and grants storage when they accept', () => {
    const boot = installBootstrap(null);
    resetConsentForTests();

    render(<CookieConsentBanner />);
    expect(screen.getByRole('dialog', { name: /cookie preferences/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    expect(boot.updates).toEqual([true]);
    expect(analyticsAllowed()).toBe(true);
    expect(screen.queryByRole('dialog', { name: /cookie preferences/i })).toBeNull();
  });

  it('records a rejection and keeps storage denied', () => {
    const boot = installBootstrap(null);
    resetConsentForTests();

    render(<CookieConsentBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));

    expect(boot.updates).toEqual([false]);
    expect(analyticsAllowed()).toBe(false);
    // Still a decision — the banner must not nag on every navigation.
    expect(getConsent()).not.toBeNull();
    expect(screen.queryByRole('dialog', { name: /cookie preferences/i })).toBeNull();
  });

  it('stays hidden for a visitor who already decided', () => {
    installBootstrap({ v: 1, analytics: true, ts: 1 });
    resetConsentForTests();

    render(<CookieConsentBanner />);

    expect(screen.queryByRole('dialog', { name: /cookie preferences/i })).toBeNull();
  });

  it('reappears after the footer reopens cookie settings', () => {
    installBootstrap({ v: 1, analytics: true, ts: 1 });
    resetConsentForTests();
    render(<CookieConsentBanner />);
    expect(screen.queryByRole('dialog', { name: /cookie preferences/i })).toBeNull();

    act(() => reopenConsent());

    expect(screen.getByRole('dialog', { name: /cookie preferences/i })).toBeTruthy();
    expect(window.localStorage.getItem(STORAGE_KEYS.CONSENT)).toBeNull();
  });

  it('withdrawing consent denies analytics as well as reopening the banner', () => {
    const boot = installBootstrap({ v: 1, analytics: true, ts: 1 });
    resetConsentForTests();
    expect(analyticsAllowed()).toBe(true);

    reopenConsent();

    // Both readers must agree: a stale "granted" here would keep events flowing
    // from a visitor who just withdrew consent.
    expect(analyticsAllowed()).toBe(false);
    expect(boot.decision).toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEYS.CONSENT)).toBeNull();
  });

  it('fails closed when the bootstrap is missing entirely', () => {
    resetConsentForTests();

    // A stripped index.html must not silently become "measure everyone".
    expect(analyticsAllowed()).toBe(false);
    expect(getConsent()).toBeNull();
    render(<CookieConsentBanner />);
    expect(screen.getByRole('dialog', { name: /cookie preferences/i })).toBeTruthy();
  });

  it('records a decision even with no bootstrap so the banner stops asking', () => {
    resetConsentForTests();
    setConsent(false);

    expect(analyticsAllowed()).toBe(false);
    expect(getConsent()).not.toBeNull();
  });

  it.each(['/admin', '/erp/pos/terminal', '/jobs/r/abcdefghij12'])(
    'stays out of non-marketing surface at %s',
    (path) => {
      installBootstrap(null);
      resetConsentForTests();
      window.history.replaceState({}, '', path);

      render(<CookieConsentBanner />);
      expect(screen.queryByRole('dialog', { name: /cookie preferences/i })).toBeNull();

      // Still undecided, so the learner surfaces must ask on the way back out.
      act(() => {
        window.history.replaceState({}, '', '/learn');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
      expect(screen.getByRole('dialog', { name: /cookie preferences/i })).toBeTruthy();
    },
  );
});
