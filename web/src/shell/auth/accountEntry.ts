/**
 * Reporting "an account was created" to analytics, for every way in.
 *
 * A password signup may sign into an existing account, so every method uses
 * the backend's created marker (`auth_new=1` on an OAuth redirect or
 * `account_created` in a JSON response). This module turns that marker into
 * the one `sign_up` event ad campaigns count as a conversion.
 *
 * `method` cannot be recovered from the callback either — the redirect does not
 * name the provider — so the button that started it leaves a note behind.
 */
import { clearOfferCheckoutSnapshot } from '@linearbits/shared/billing/offerCheckoutSnapshot';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { track, type AnalyticsParams } from '@/lib/analytics/track';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  clearPublicProblemActivation,
  completePublicProblemSignIn,
} from '@/store/acquisition/publicProblemActivationState';
import { clearWalletWelcome, markWalletWelcomePending } from '@/store/acquisition/walletWelcome';
import { clearPendingReferralCode, pendingReferralCode } from '@/lib/analytics/acquisitionCampaign';
import { announceAccessGranted } from './accessGrantSignal';
import { isReferralsEnabled } from './referralsGate';

/** Providers that reach the app through their own sign-in path. */
export type AccountEntryMethod = NonNullable<AnalyticsParams['method']>;

const OAUTH_METHODS = new Set<string>(['github', 'google']);

/** Called immediately before a full-page redirect to the provider. */
export function rememberOAuthMethod(method: 'github' | 'google'): void {
  try {
    sessionStorage.setItem(STORAGE_KEYS.PENDING_OAUTH_METHOD, method);
  } catch {
    // Private mode: the event still fires, just without a method.
  }
}

/**
 * Reads and clears the note. Returns null when the redirect did not start here
 * — a bookmarked callback URL, or storage the browser refused.
 */
export function consumeOAuthMethod(): AccountEntryMethod | null {
  let value: string | null = null;
  try {
    value = sessionStorage.getItem(STORAGE_KEYS.PENDING_OAUTH_METHOD);
    sessionStorage.removeItem(STORAGE_KEYS.PENDING_OAUTH_METHOD);
  } catch {
    return null;
  }
  return value && OAUTH_METHODS.has(value) ? (value as AccountEntryMethod) : null;
}

/** Clear account/checkout continuations that must never transfer to another user. */
export function clearAccountEntryContinuations(): void {
  clearPublicProblemActivation();
  // The welcome names one account's wallet; it must not greet the next person
  // to sign in on this tab.
  clearWalletWelcome();
  clearOfferCheckoutSnapshot();
  try {
    for (const key of [
      STORAGE_KEYS.PENDING_GUEST_MIGRATE,
      STORAGE_KEYS.PENDING_PLAN_CHECKOUT,
      STORAGE_KEYS.PENDING_PLAN_PURCHASE,
      STORAGE_KEYS.PENDING_PREMIUM_ACTION,
      STORAGE_KEYS.PENDING_COMPANY_ORDER,
      STORAGE_KEYS.PENDING_OAUTH_METHOD,
    ]) {
      sessionStorage.removeItem(key);
    }
  } catch {
    // Storage is best-effort; the in-memory public-problem handoff is still gone.
  }
}

/**
 * One event per successful authentication. `created` must come from the server:
 * counting a returning member as a sign-up inflates every conversion number
 * downstream of it.
 */
export function trackAccountEntry(
  created: boolean,
  method: AccountEntryMethod | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  track(created ? 'sign_up' : 'sign_in', method ? { method } : {}, runtime);
  // Same authority as the event: only the server's "created" may welcome
  // anybody, or a returning member is told they just received an allowance.
  if (created) markWalletWelcomePending();
  completePublicProblemSignIn(created, method);
  if (created) void claimPendingReferral(runtime);
}

/**
 * Redeems the referral code a `/start?ref=CODE` landing parked, now that the
 * visitor has an account. Fire-and-forget: the week lands server-side and the
 * profile card reports it; the sign-up flow never waits on it.
 *
 * Only a refusal that cannot change — unknown code, own code, already
 * claimed, billing history — drops the code. A transport failure or an
 * unverified address keeps it for the next sign-in, where the profile card
 * can try again.
 */
export async function claimPendingReferral(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<boolean> {
  // Paused, not dropped: the parked code is claimed once the switch is back on.
  if (!isReferralsEnabled(runtime)) return false;
  const code = pendingReferralCode();
  if (!code) return false;
  const { claimReferral } = await import('@/platform/api/referralsApi');
  const result = await claimReferral(code);
  if (result.ok) {
    clearPendingReferralCode();
    track('referral_claim', { surface: 'onboarding' }, runtime);
    // The claim granted a Pro week; the plan snapshot read at sign-in is Free.
    announceAccessGranted();
    return true;
  }
  // A paused program also answers 409, but that refusal lifts when the switch
  // is back on — the code stays parked for the next try.
  const paused = result.status === 409 && /paused/i.test(result.error);
  if (!paused && (result.status === 400 || result.status === 404 || result.status === 409)) {
    clearPendingReferralCode();
  }
  return false;
}
