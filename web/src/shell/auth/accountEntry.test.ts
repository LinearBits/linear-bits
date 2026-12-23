/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
const publicProblem = vi.hoisted(() => ({
  clear: vi.fn(),
  completeSignIn: vi.fn(),
}));
vi.mock('@/store/acquisition/publicProblemActivationState', () => ({
  clearPublicProblemActivation: publicProblem.clear,
  completePublicProblemSignIn: publicProblem.completeSignIn,
}));
const referrals = vi.hoisted(() => ({ claim: vi.fn() }));
vi.mock('@/platform/api/referralsApi', () => ({ claimReferral: referrals.claim }));
import {
  claimPendingReferral,
  clearAccountEntryContinuations,
  consumeOAuthMethod,
  rememberOAuthMethod,
  trackAccountEntry,
} from './accountEntry';
import { REFERRAL_STORAGE_KEY } from '@/lib/analytics/acquisitionCampaign';
import { setReferralsEnabled } from './referralsGate';
import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';
import { STORAGE_KEYS } from '@/store/storageKeys';

type DataLayerWindow = Window & { dataLayer?: unknown[] };

function dataLayer(): unknown[] {
  return (window as DataLayerWindow).dataLayer ?? [];
}

let runtime: AppRuntime;

describe('accountEntry', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
    window.sessionStorage.clear();
    window.localStorage.clear();
    (window as DataLayerWindow).dataLayer = [];
    resetConsentForTests();
    setConsent(true);
    publicProblem.clear.mockClear();
    publicProblem.completeSignIn.mockClear();
    referrals.claim.mockReset();
  });

  afterEach(() => {
    resetConsentForTests();
    setReferralsEnabled(true, runtime);
  });

  it('carries the provider across the redirect exactly once', () => {
    rememberOAuthMethod('google');
    expect(window.sessionStorage.getItem(STORAGE_KEYS.PENDING_OAUTH_METHOD)).toBe('google');

    expect(consumeOAuthMethod()).toBe('google');
    // A second boot (a reload of the callback URL) must not re-attribute.
    expect(consumeOAuthMethod()).toBeNull();
  });

  it('ignores a method it never wrote', () => {
    window.sessionStorage.setItem(STORAGE_KEYS.PENDING_OAUTH_METHOD, 'password');
    expect(consumeOAuthMethod()).toBeNull();
  });

  it('clears pending auth and billing handoffs before another user can inherit them', () => {
    for (const key of [
      STORAGE_KEYS.PENDING_GUEST_MIGRATE,
      STORAGE_KEYS.PENDING_PLAN_CHECKOUT,
      STORAGE_KEYS.PENDING_PLAN_PURCHASE,
      STORAGE_KEYS.PENDING_PREMIUM_ACTION,
      STORAGE_KEYS.PENDING_COMPANY_ORDER,
      STORAGE_KEYS.PENDING_OAUTH_METHOD,
    ]) {
      window.sessionStorage.setItem(key, 'pending');
    }

    clearAccountEntryContinuations();

    expect(publicProblem.clear).toHaveBeenCalledOnce();
    expect(window.sessionStorage.length).toBe(0);
  });

  it('reports a created account as the sign_up conversion', () => {
    trackAccountEntry(true, 'google');
    expect(dataLayer()).toEqual([{ event: 'sign_up', method: 'google' }]);
    expect(publicProblem.completeSignIn).toHaveBeenCalledWith(true, 'google');
  });

  it('reports a returning member as a sign_in, never a conversion', () => {
    trackAccountEntry(false, 'github');
    expect(dataLayer()).toEqual([{ event: 'sign_in', method: 'github' }]);
    expect(publicProblem.completeSignIn).toHaveBeenCalledWith(false, 'github');
  });

  // The allowance is quoted before sign-up and was never mentioned after it. The
  // latch is what lets the app chrome say it — and only the server's "created"
  // may set it, or a returning member is welcomed to an account they have had
  // for months.
  it('latches the wallet welcome for a created account only', () => {
    trackAccountEntry(false, 'google');
    expect(window.sessionStorage.getItem(STORAGE_KEYS.PENDING_WALLET_WELCOME)).toBeNull();

    trackAccountEntry(true, 'google');
    expect(window.sessionStorage.getItem(STORAGE_KEYS.PENDING_WALLET_WELCOME)).toBe('1');

    // Signing out must not leave it to greet the next person on this tab.
    clearAccountEntryContinuations();
    expect(window.sessionStorage.getItem(STORAGE_KEYS.PENDING_WALLET_WELCOME)).toBeNull();
  });

  it('still reports the event when the provider note was lost', () => {
    trackAccountEntry(true, null);
    expect(dataLayer()).toEqual([{ event: 'sign_up' }]);
  });

  it('holds a parked referral code while the referrals switch is off', async () => {
    window.localStorage.setItem(REFERRAL_STORAGE_KEY, 'ABCD2345');
    setReferralsEnabled(false, runtime);
    await expect(claimPendingReferral(runtime)).resolves.toBe(false);
    expect(referrals.claim).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(REFERRAL_STORAGE_KEY)).toBe('ABCD2345');

    setReferralsEnabled(true, runtime);
    referrals.claim.mockResolvedValue({ ok: true });
    await expect(claimPendingReferral(runtime)).resolves.toBe(true);
    expect(referrals.claim).toHaveBeenCalledWith('ABCD2345');
  });

  it('keeps the code through a server-side pause but drops it on a final 409', async () => {
    window.localStorage.setItem(REFERRAL_STORAGE_KEY, 'ABCD2345');
    setReferralsEnabled(true, runtime);
    referrals.claim.mockResolvedValue({
      ok: false,
      status: 409,
      error: 'The referral program is paused.',
    });
    await expect(claimPendingReferral(runtime)).resolves.toBe(false);
    expect(window.localStorage.getItem(REFERRAL_STORAGE_KEY)).toBe('ABCD2345');

    referrals.claim.mockResolvedValue({ ok: false, status: 409, error: 'already claimed' });
    await expect(claimPendingReferral(runtime)).resolves.toBe(false);
    expect(window.localStorage.getItem(REFERRAL_STORAGE_KEY)).toBeNull();
  });

  it('measures nobody who has not accepted analytics', () => {
    resetConsentForTests();
    setConsent(false);
    trackAccountEntry(true, 'google');
    expect(dataLayer()).toEqual([]);
  });
});
