import type { MutableRefObject } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { sameJsonValue } from '@/lib/utils/sameJsonValue';
import { platformFetchResult, type PlatformResult } from '@/platform/api/platformClient';
import type { AuthProviderCapabilities } from '@/platform/session/authContext';
import {
  authSessionResponseSchema,
  otpChallengeResponseSchema,
  profileResponseSchema,
} from '@linearbits/shared/api';
import type { Profile } from '@linearbits/shared/api/types';
import { readSignedInHint, readSignedInOwner, writeSignedInHint } from '@/store/auth/signedInHint';
import { requestAccountCleanup } from '@/hooks/accountCleanupGate';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import {
  clearAccountEntryContinuations,
  consumeOAuthMethod,
  trackAccountEntry,
} from './accountEntry';
import { publishAuthChanged } from './authBroadcast';
import { consumeAuthCallback, HANDLED_AUTH_CALLBACK } from './authCallbackOnce';
import { normalizeProviders, sanitizeAuthCallbackError } from './authProviderOptions';

export type AuthSession = {
  profile_id: string;
  profile: Profile;
  /** Present only when this response is what created the account. */
  account_created?: boolean;
};

export function isAccountSuspended(result: PlatformResult<unknown>): boolean {
  return !result.ok && result.status === 403 && result.error === 'account suspended';
}

export type OtpChallenge = {
  challenge_id: string;
  expires_in: number;
};

/** /api/auth/me may carry impersonation flags alongside the profile fields. */
export type Me = Profile & { impersonating?: boolean; impersonator_email?: string };

/** Boundary checks for the session endpoints: a malformed body fails typed instead of reaching a screen. */
export const meResponseSchema = profileResponseSchema<Me>();
export const authSessionSchema = authSessionResponseSchema<AuthSession>();
export const otpChallengeSchema = otpChallengeResponseSchema<OtpChallenge>();

/** Structural comparison avoids serializing the full profile payload on every re-read. */
export const sameProfile = (a: Me, b: Me): boolean => sameJsonValue(a, b);

/** Bootstrap retry backoff after a transport or 5xx failure; stops after the last. */
export const BOOTSTRAP_RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 30_000] as const;

export function stripProfileAdminPrivileges(current: Profile | null): Profile | null {
  if (
    !current ||
    (!current.is_admin && !current.admin_role && !Object.keys(current.admin_modules ?? {}).length)
  ) {
    return current;
  }
  return { ...current, is_admin: false, admin_role: '', admin_modules: {} };
}

export interface AuthBootstrapDeps {
  runtime?: AppRuntime;
  isAlive: () => boolean;
  authCallbackRef: MutableRefObject<{
    success: boolean;
    created: boolean;
    error: string | null;
  } | null>;
  initialMeBootRef: MutableRefObject<Promise<void> | null>;
  identityVersionRef: MutableRefObject<number>;
  identityRef: MutableRefObject<{
    id: string | null;
    anonymous: boolean;
    standing: string | null;
  }>;
  entryReportedRef: MutableRefObject<boolean>;
  definitiveLossRef: MutableRefObject<(suspended: boolean) => void>;
  applyMe: (me: Me, opts?: { sessionReplaced?: boolean }) => void;
  markSessionUnverified: () => void;
  setConfigured: (value: boolean) => void;
  setAuthUnavailable: (value: boolean) => void;
  setAuthCallbackError: (value: string | null) => void;
  setLoading: (value: boolean) => void;
  setProviders: (value: AuthProviderCapabilities) => void;
  setProvidersError: (value: boolean) => void;
  setProvidersLoading: (value: boolean) => void;
}

/**
 * Executes one `/api/auth/me` + `/api/auth/providers` bootstrap cycle and
 * returns whether the caller should schedule another retry attempt.
 */
export async function runAuthBootstrapAttempt(deps: AuthBootstrapDeps): Promise<boolean> {
  try {
    let needsRetryAfterRace = false;
    // The URL callback is consumed once; retries re-read it until a settled
    // answer handles it, after which re-runs must not replay it.
    const firstRead = deps.authCallbackRef.current === null;
    const callback = (deps.authCallbackRef.current ??= consumeAuthCallback());
    if (firstRead && callback.error) {
      deps.setAuthCallbackError(sanitizeAuthCallbackError(callback.error));
    }
    // Start both boot reads together, but identity owns `loading` while
    // sign-in capabilities own `providersLoading`. A slow capabilities
    // endpoint must not hold public/premium-aware pages behind its deadline.
    const mePending = platformFetchResult<Me>('/api/auth/me', { schema: meResponseSchema });
    const meSettled = mePending.then(
      () => {},
      () => {},
    );
    deps.initialMeBootRef.current = meSettled;
    const providersPending = platformFetchResult<AuthProviderCapabilities>('/api/auth/providers', {
      auth: false,
    });
    const versionAtRequest = deps.identityVersionRef.current;
    const meResult = await mePending;
    if (!deps.isAlive()) return false;
    // An in-page sign-in can finish while this read is in flight. Its
    // answer then describes the session that was replaced.
    const identityMoved = versionAtRequest !== deps.identityVersionRef.current;
    const suspended = isAccountSuspended(meResult);
    if (meResult.status !== 0) deps.setConfigured(true);
    // Only apply a result for the identity that initiated this read.
    if (identityMoved) needsRetryAfterRace = true;
    else if (meResult.ok && meResult.data) deps.applyMe(meResult.data);
    else if (!meResult.ok && meResult.status !== 401 && !suspended) deps.markSessionUnverified();
    else {
      // A definitive loss of access: the server has spoken, so
      // the signed-in layout hint from the previous session must go too, or
      // an expired session would flash signed-in chrome on every cold load.
      // A re-run (health flap, retry on visibility) can find an identity
      // already in memory. Leaving it would keep signed-in chrome and the
      // account's plan on screen after its local data was wiped.
      const heldAccount =
        Boolean(deps.identityRef.current.id) && !deps.identityRef.current.anonymous;
      if (deps.identityRef.current.id) deps.definitiveLossRef.current(suspended);
      if (!heldAccount && readSignedInHint()) {
        requestAccountCleanup({ accountId: readSignedInOwner() }, deps.runtime);
        clearAccountEntryContinuations();
      }
      deps.setAuthUnavailable(false);
      writeSignedInHint(false);
      if (suspended) deps.setAuthCallbackError('account suspended');
    }
    // Returning from an OAuth redirect is an identity change other tabs cannot
    // see: the cookie is shared, but they are still rendering the guest (or the
    // previous account) until something tells them to re-verify.
    if (
      !identityMoved &&
      callback.success &&
      meResult.ok &&
      meResult.data &&
      !meResult.data.is_anonymous
    ) {
      publishAuthChanged(deps.runtime);
      if (!deps.entryReportedRef.current) {
        deps.entryReportedRef.current = true;
        trackAccountEntry(callback.created, consumeOAuthMethod(), deps.runtime);
      }
    }
    if (
      !identityMoved &&
      callback.success &&
      (!meResult.ok || !meResult.data || meResult.data.is_anonymous)
    ) {
      // Cookie blocked only when we got a definitive empty/anonymous session, not on outage.
      if (meResult.ok || meResult.status === 401) {
        deps.setAuthCallbackError('session-cookie-blocked');
      }
    }
    if (!identityMoved && (meResult.ok || meResult.status === 401 || suspended)) {
      deps.authCallbackRef.current = HANDLED_AUTH_CALLBACK;
    }
    deps.setLoading(false);
    if (deps.initialMeBootRef.current !== null) deps.initialMeBootRef.current = null;

    const providersResult = await providersPending;
    if (!deps.isAlive()) return false;
    if (providersResult.status !== 0) deps.setConfigured(true);
    // A failed capabilities fetch is not "this deployment has no social or
    // phone sign-in": rendering the sheet with every option missing hides the
    // only way some accounts can get in, and looks deliberate.
    const providersOk = providersResult.ok && !!providersResult.data;
    deps.setProviders(normalizeProviders(providersOk ? providersResult.data : null));
    deps.setProvidersError(!providersOk);
    deps.setProvidersLoading(false);
    const identitySettled = meResult.ok || meResult.status === 401 || suspended;
    return !providersOk || !identitySettled || needsRetryAfterRace;
  } catch (error) {
    // Every flag that ends the boot spinner is set inside the `try`, so an
    // unexpected throw anywhere above (a storage-denied browser, a malformed
    // callback, a listener that raises) used to strand the whole app in
    // `auth.loading === true` with no retry and an unhandled rejection —
    // a permanent spinner, not a degraded sign-in.
    if (!deps.isAlive()) return false;
    reportCrash(error, { where: 'auth-bootstrap' });
    deps.markSessionUnverified();
    deps.setProvidersError(true);
    deps.setProvidersLoading(false);
    deps.setLoading(false);
    if (deps.initialMeBootRef.current !== null) deps.initialMeBootRef.current = null;
    return true;
  }
}
