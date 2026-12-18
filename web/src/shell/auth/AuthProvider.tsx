import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { sameJsonValue } from '@/lib/utils/sameJsonValue';
import { createMeRevalidator } from './revalidateMe';
import { EntitlementsProvider } from '@linearbits/shared/billing/EntitlementsProvider';
import { hasStaffEntitlements } from '@linearbits/shared/permissions';
import {
  platformAuthRequest,
  platformFetchResult,
  setPlatformFetchAudience,
  withUnsentSyncWriteStash,
  type PlatformResult,
} from '@/platform/api/platformClient';
import { updateProfile } from '@/platform/api/profileApi';
import { accountStandingKey } from '@/platform/session/accountStanding';
import type { Profile } from '@/platform/api/types';
import {
  AuthContext,
  type AuthApi,
  type AuthProviderCapabilities,
} from '@/platform/session/authContext';
import { markPendingGuestMigration } from '@/hooks/pendingGuestMigration';
import {
  clearAccountEntryContinuations,
  consumeOAuthMethod,
  rememberOAuthMethod,
  trackAccountEntry,
} from './accountEntry';
import {
  eraseAccountVault,
  prepareAccountCleanup,
  requestAccountCleanup,
} from '@/hooks/accountCleanupGate';
import { setProgressionRequestAudience } from '@/platform/api/progression';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { subscribeSessionUnauthorized } from '@/lib/session/sessionSignal';
import { publishAccountSession, refreshAccountSession } from '@/lib/session/accountSession';
import { useIdentityEpoch } from '@/platform/session/useAccountSession';
import { AccessGrantRefresh } from './AccessGrantRefresh';
import { publishAuthChanged, subscribeAuthChanged } from './authBroadcast';
import { requestForgotPassword, submitResetPassword } from './authPasswordReset';
import { readSignedInHint, readSignedInOwner, writeSignedInHint } from '@/store/auth/signedInHint';
import { useBackendStatus } from '@/lib/network/useBackendStatus';
import { consumeAuthCallback, HANDLED_AUTH_CALLBACK } from './authCallbackOnce';
import {
  DISABLED_PROVIDERS,
  normalizeProviders,
  oauthStartUrl,
  sanitizeAuthCallbackError,
} from './authProviderOptions';

const noop = async () => {};

type AuthSession = {
  profile_id: string;
  profile: Profile;
  /** Present only when this response is what created the account. */
  account_created?: boolean;
};

function isAccountSuspended(result: PlatformResult<unknown>): boolean {
  return !result.ok && result.status === 403 && result.error === 'account suspended';
}

type OtpChallenge = {
  challenge_id: string;
  expires_in: number;
};

/** /api/auth/me may carry impersonation flags alongside the profile fields. */
type Me = Profile & { impersonating?: boolean; impersonator_email?: string };

/** Structural comparison avoids serializing the full profile payload on every re-read. */
const sameProfile = (a: Me, b: Me): boolean => sameJsonValue(a, b);

/**
 * The account facts a same-id re-read may legitimately move. Epoch-audienced
 * readers cache against them: the token wallet keys on the epoch so a plan or
 * admin role or grant change that arrives through `refreshProfile` alone re-reads
 * the balance without an entitlements round trip, and entitlements' cached
 * `/api/billing/me` outranks the profile's plan.
 */

/** Bootstrap retry backoff after a transport or 5xx failure; stops after the last. */
const BOOTSTRAP_RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 30_000] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const backendHealth = useBackendStatus().health;
  const [configured, setConfigured] = useState(false);
  const configuredRef = useRef(false);
  configuredRef.current = configured;
  const [loading, setLoading] = useState(true);
  const [authUnavailable, setAuthUnavailable] = useState(false);
  const identityEpoch = useIdentityEpoch();
  const [userId, setUserId] = useState<string | null>(null);
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [providers, setProviders] = useState<AuthProviderCapabilities>(DISABLED_PROVIDERS);
  const [providersLoading, setProvidersLoading] = useState(true);
  const [providersError, setProvidersError] = useState(false);
  const [authCallbackError, setAuthCallbackError] = useState<string | null>(null);
  const [impersonating, setImpersonating] = useState(false);
  const [impersonatorEmail, setImpersonatorEmail] = useState<string | null>(null);
  const signingIn = useRef<Promise<string | null> | null>(null);
  const guestAbortRef = useRef<AbortController | null>(null);
  const cancelPendingGuest = useCallback(() => guestAbortRef.current?.abort(), []);
  const reverifyInflight = useRef<Promise<void> | null>(null);
  const reverifyPending = useRef(false);
  const initialMeBootRef = useRef<Promise<void> | null>(null);
  const authCallback = useRef<{
    success: boolean;
    created: boolean;
    error: string | null;
  } | null>(null);
  // Bootstrap retries re-read the memoized callback, so the conversion event
  // needs its own once-per-load latch or a flaky network multiplies sign-ups.
  const entryReported = useRef(false);
  const clearAuthCallbackError = useCallback(() => setAuthCallbackError(null), []);

  // The identity (and account standing) last adopted. A plain re-read of the
  // same account (a billing poll, ensureSignedIn's revalidation) changes
  // nothing; a new identity is published to the account session, and a new
  // standing or cookie behind the same identity refetches the query layer.
  const identityRef = useRef<{ id: string | null; anonymous: boolean; standing: string | null }>({
    id: null,
    anonymous: true,
    standing: null,
  });
  // A late /me response cannot restore a session superseded by a newer one.
  const identityVersionRef = useRef(0);
  // Coalesce concurrent stash-and-clear calls for the same identity version so
  // cleanup runs once and refreshProfile skips /api/auth/me during teardown.
  const clearingSessionRef = useRef<{ version: number; promise: Promise<void> } | null>(null);
  const adoptIdentity = useCallback(
    (id: string | null, anonymous: boolean, standing: string | null, replaced: boolean) => {
      const previous = identityRef.current;
      const changed =
        previous.id !== id || previous.anonymous !== anonymous || previous.standing !== standing;
      identityRef.current = { id, anonymous, standing };
      const advanced = changed || replaced;
      const sameIdentityRefresh =
        advanced && previous.id === id && previous.anonymous === anonymous;
      if (advanced) {
        identityVersionRef.current += 1;
      }
      return { advanced, sameIdentityRefresh };
    },
    [],
  );

  const clearPriorAccountIfChanged = useCallback((id: string, anonymous: boolean) => {
    const previous = identityRef.current;
    const liveAccount = previous.id && !previous.anonymous ? previous.id : null;
    const signedInHint = readSignedInHint();
    const rememberedAccount = signedInHint ? readSignedInOwner() : null;
    // Older browser state has only the boolean hint, so its cached learner
    // content has no provable owner and must be cleared on the first verified boot.
    if (
      (liveAccount && (anonymous || liveAccount !== id)) ||
      (!liveAccount && signedInHint && (anonymous || rememberedAccount !== id))
    ) {
      requestAccountCleanup({
        accountId: liveAccount ?? rememberedAccount,
        deferred: !anonymous,
      });
      clearAccountEntryContinuations();
    }
  }, []);

  /**
   * `sessionReplaced`: this read follows a sign-in or a cross-tab/401 re-verify,
   * where a new cookie may back the same profile id; that still re-reads the
   * account's server state.
   */
  const applyMe = useCallback(
    (me: Me, opts?: { sessionReplaced?: boolean }) => {
      clearPriorAccountIfChanged(me.id, me.is_anonymous);
      setAuthUnavailable(false);
      setAuthCallbackError((current) => (current === 'account suspended' ? null : current));
      const { advanced: audienceChanged, sameIdentityRefresh } = adoptIdentity(
        me.id,
        me.is_anonymous,
        accountStandingKey(me),
        opts?.sessionReplaced === true,
      );
      setUserId(me.id);
      setIsAnonymous(me.is_anonymous);
      setProfile((current) => (current && sameProfile(current, me) ? current : me));
      if (!me.impersonating) {
        writeSignedInHint(!me.is_anonymous, me.id);
      }
      if (audienceChanged) {
        const audience = me.is_anonymous ? `guest:${me.id}` : `user:${me.id}`;
        const confirmsSpeculation = !me.is_anonymous && opts?.sessionReplaced !== true;
        setPlatformFetchAudience(audience, { confirmsSpeculation });
        setProgressionRequestAudience(audience, {
          confirmsSpeculation,
        });
        publishAccountSession({ id: me.id, anonymous: me.is_anonymous });
        if (sameIdentityRefresh) {
          refreshAccountSession();
        }
      }
      setImpersonating(Boolean(me.impersonating));
      setImpersonatorEmail(me.impersonator_email ?? null);
    },
    [adoptIdentity, clearPriorAccountIfChanged],
  );

  const applySession = useCallback(
    (sess: AuthSession) => {
      clearPriorAccountIfChanged(sess.profile_id, sess.profile.is_anonymous);
      setAuthUnavailable(false);
      setAuthCallbackError((current) => (current === 'account suspended' ? null : current));
      const { sameIdentityRefresh } = adoptIdentity(
        sess.profile_id,
        sess.profile.is_anonymous,
        accountStandingKey(sess.profile),
        true,
      );
      setUserId(sess.profile_id);
      setIsAnonymous(sess.profile.is_anonymous);
      setProfile(sess.profile);
      writeSignedInHint(!sess.profile.is_anonymous, sess.profile_id);
      setPlatformFetchAudience(
        sess.profile.is_anonymous ? `guest:${sess.profile_id}` : `user:${sess.profile_id}`,
      );
      setProgressionRequestAudience(
        sess.profile.is_anonymous ? `guest:${sess.profile_id}` : `user:${sess.profile_id}`,
      );
      publishAccountSession({ id: sess.profile_id, anonymous: sess.profile.is_anonymous });
      if (sameIdentityRefresh) {
        refreshAccountSession();
      }
      setImpersonating(false);
      setImpersonatorEmail(null);
    },
    [adoptIdentity, clearPriorAccountIfChanged],
  );

  const applyVerifiedSession = useCallback(
    async (session: AuthSession): Promise<boolean> => {
      cancelPendingGuest();
      const version = identityVersionRef.current;
      const meResult = await platformFetchResult<Me>('/api/auth/me');
      if (version !== identityVersionRef.current) {
        return identityRef.current.id === session.profile_id && !identityRef.current.anonymous;
      }
      if (!meResult.ok || !meResult.data) return false;
      const me = meResult.data;
      if (me.id !== session.profile_id || me.is_anonymous) return false;
      // Every in-page sign-in (password, signup, OTP, wallet, reset) lands here.
      // Without the flag a sign-in on a route that doesn't mount the sync hooks
      // reads as a cold signed-in load later, and hydrate overwrites the guest's
      // local learning history with the new account's empty server state.
      if (isAnonymous) markPendingGuestMigration();
      applyMe(me, { sessionReplaced: true });
      publishAuthChanged();
      return true;
    },
    [applyMe, cancelPendingGuest, isAnonymous],
  );

  const stopImpersonation = useCallback(async (): Promise<{ error?: string }> => {
    const result = await platformAuthRequest('/api/auth/stop-impersonation', { method: 'POST' });
    // Reloading regardless meant a failed call looked identical to a successful
    // one: the admin came back still impersonating, with the banner's exit button
    // stuck in its pending state and no indication of why.
    if (!result.ok) return { error: result.error };
    requestAccountCleanup({ accountId: identityRef.current.id, deferred: true });
    publishAuthChanged();
    // Reload so every provider/cache resets into the restored admin session.
    window.location.reload();
    return {};
  }, []);

  const markSessionUnverified = useCallback(() => {
    setAuthUnavailable(true);
    setProfile((current) => {
      if (
        !current ||
        (!current.is_admin &&
          !current.admin_role &&
          !Object.keys(current.admin_modules ?? {}).length)
      ) {
        return current;
      }
      return { ...current, is_admin: false, admin_role: '', admin_modules: {} };
    });
  }, []);

  // The session-clearing callbacks are declared below the boot effect, which
  // needs them when a re-run finds the session gone.
  const definitiveLossRef = useRef<(suspended: boolean) => void>(() => {});

  useEffect(() => {
    let alive = true;
    let running = false;
    let needsRetry = false;
    let retryStep = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const clearRetryTimer = (): void => {
      if (retryTimer !== null) clearTimeout(retryTimer);
      retryTimer = null;
    };

    const bootstrap = async (): Promise<void> => {
      if (!alive || running) return;
      running = true;
      clearRetryTimer();
      try {
        let needsRetryAfterRace = false;
        // The URL callback is consumed once; retries re-read it until a settled
        // answer handles it, after which re-runs must not replay it.
        const firstRead = authCallback.current === null;
        const callback = (authCallback.current ??= consumeAuthCallback());
        if (firstRead && callback.error) {
          setAuthCallbackError(sanitizeAuthCallbackError(callback.error));
        }
        // Start both boot reads together, but identity owns `loading` while
        // sign-in capabilities own `providersLoading`. A slow capabilities
        // endpoint must not hold public/premium-aware pages behind its deadline.
        const mePending = platformFetchResult<Me>('/api/auth/me');
        const meSettled = mePending.then(
          () => {},
          () => {},
        );
        initialMeBootRef.current = meSettled;
        const providersPending = platformFetchResult<AuthProviderCapabilities>(
          '/api/auth/providers',
          { auth: false },
        );
        const versionAtRequest = identityVersionRef.current;
        const meResult = await mePending;
        if (!alive) return;
        // An in-page sign-in can finish while this read is in flight. Its
        // answer then describes the session that was replaced.
        const identityMoved = versionAtRequest !== identityVersionRef.current;
        const suspended = isAccountSuspended(meResult);
        if (meResult.status !== 0) setConfigured(true);
        // Only apply a result for the identity that initiated this read.
        if (identityMoved) needsRetryAfterRace = true;
        else if (meResult.ok && meResult.data) applyMe(meResult.data);
        else if (!meResult.ok && meResult.status !== 401 && !suspended) markSessionUnverified();
        else {
          // A definitive loss of access: the server has spoken, so
          // the signed-in layout hint from the previous session must go too, or
          // an expired session would flash signed-in chrome on every cold load.
          // A re-run (health flap, retry on visibility) can find an identity
          // already in memory. Leaving it would keep signed-in chrome and the
          // account's plan on screen after its local data was wiped.
          const heldAccount = Boolean(identityRef.current.id) && !identityRef.current.anonymous;
          if (identityRef.current.id) definitiveLossRef.current(suspended);
          if (!heldAccount && readSignedInHint()) {
            requestAccountCleanup({ accountId: readSignedInOwner() });
            clearAccountEntryContinuations();
          }
          setAuthUnavailable(false);
          writeSignedInHint(false);
          if (suspended) setAuthCallbackError('account suspended');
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
          publishAuthChanged();
          if (!entryReported.current) {
            entryReported.current = true;
            trackAccountEntry(callback.created, consumeOAuthMethod());
          }
        }
        if (
          !identityMoved &&
          callback.success &&
          (!meResult.ok || !meResult.data || meResult.data.is_anonymous)
        ) {
          // Cookie blocked only when we got a definitive empty/anonymous session, not on outage.
          if (meResult.ok || meResult.status === 401) {
            setAuthCallbackError('session-cookie-blocked');
          }
        }
        if (!identityMoved && (meResult.ok || meResult.status === 401 || suspended)) {
          authCallback.current = HANDLED_AUTH_CALLBACK;
        }
        setLoading(false);
        if (initialMeBootRef.current !== null) initialMeBootRef.current = null;

        const providersResult = await providersPending;
        if (!alive) return;
        if (providersResult.status !== 0) setConfigured(true);
        // A failed capabilities fetch is not "this deployment has no social or
        // phone sign-in": rendering the sheet with every option missing hides the
        // only way some accounts can get in, and looks deliberate.
        const providersOk = providersResult.ok && !!providersResult.data;
        setProviders(normalizeProviders(providersOk ? providersResult.data : null));
        setProvidersError(!providersOk);
        setProvidersLoading(false);
        const identitySettled = meResult.ok || meResult.status === 401 || suspended;
        needsRetry = !providersOk || !identitySettled || needsRetryAfterRace;
      } catch (error) {
        // Every flag that ends the boot spinner is set inside the `try`, so an
        // unexpected throw anywhere above (a storage-denied browser, a malformed
        // callback, a listener that raises) used to strand the whole app in
        // `auth.loading === true` with no retry and an unhandled rejection —
        // a permanent spinner, not a degraded sign-in.
        if (!alive) return;
        reportCrash(error, { where: 'auth-bootstrap' });
        markSessionUnverified();
        setProvidersError(true);
        setProvidersLoading(false);
        setLoading(false);
        if (initialMeBootRef.current !== null) initialMeBootRef.current = null;
        needsRetry = true;
      } finally {
        running = false;
        scheduleRetry();
      }
    };

    // A cold-load 5xx on /api/auth/me used to leave a signed-in tab as a guest
    // until the learner switched tabs or reconnected. Retry on our own, a few
    // times, while the tab is visible; `online`/`visibilitychange` still fire
    // an immediate attempt.
    const scheduleRetry = (): void => {
      clearRetryTimer();
      if (!alive || !needsRetry) {
        retryStep = 0;
        return;
      }
      const delay = BOOTSTRAP_RETRY_DELAYS_MS[retryStep];
      if (delay === undefined || document.visibilityState !== 'visible') return;
      retryStep += 1;
      retryTimer = setTimeout(() => {
        retryTimer = null;
        retryNow();
      }, delay);
    };

    const retryNow = (): void => {
      if (alive && needsRetry) void bootstrap();
    };
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') retryNow();
    };

    if (backendHealth === 'ok') void bootstrap();
    else {
      needsRetry = true;
      // Keep a previously verified identity through a health flap. Clearing
      // configured here would make the sync hook treat the outage as sign-out.
      if (configuredRef.current) markSessionUnverified();
      else {
        setConfigured(false);
        setProvidersError(true);
      }
      setProvidersLoading(false);
      setLoading(false);
    }
    window.addEventListener('online', retryNow);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      clearRetryTimer();
      window.removeEventListener('online', retryNow);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [applyMe, backendHealth, markSessionUnverified]);

  const launchOAuth = useCallback(
    (provider: 'google' | 'github', entry: { enabled: boolean; start_url: string }) => {
      if (!configured) return { error: 'not-configured' };
      if (!entry.enabled) return { error: `${provider} sign-in unavailable` };
      const target = oauthStartUrl(entry.start_url);
      if (!target) return { error: `${provider} sign-in unavailable` };
      rememberOAuthMethod(provider);
      // Full-page nav remounts the SPA; keep guest->account migration intent.
      if (isAnonymous) markPendingGuestMigration();
      cancelPendingGuest();
      window.location.assign(target);
      return {};
    },
    [configured, isAnonymous, cancelPendingGuest],
  );

  const startGoogleSignIn = useCallback<AuthApi['startGoogleSignIn']>(
    () => launchOAuth('google', providers.google),
    [launchOAuth, providers.google],
  );

  const startGitHubSignIn = useCallback<AuthApi['startGitHubSignIn']>(
    () => launchOAuth('github', providers.github),
    [launchOAuth, providers.github],
  );

  const startPhoneOtp = useCallback<AuthApi['startPhoneOtp']>(
    async (phone, channel) => {
      if (!configured) return { error: 'not-configured' };
      if (!providers.phone.enabled || !providers.phone.channels.includes(channel)) {
        return { error: 'phone sign-in unavailable' };
      }
      const res = await platformAuthRequest<OtpChallenge>('/api/auth/otp/start', {
        method: 'POST',
        body: JSON.stringify({ phone, channel }),
      });
      if (!res.ok) return { error: res.error };
      return { challengeId: res.data.challenge_id, expiresIn: res.data.expires_in };
    },
    [configured, providers.phone],
  );

  const verifyPhoneOtp = useCallback<AuthApi['verifyPhoneOtp']>(
    async (challengeId, code) => {
      if (!configured) return { error: 'not-configured' };
      cancelPendingGuest();
      const res = await platformAuthRequest<AuthSession>('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ challenge_id: challengeId, code }),
      });
      if (!res.ok) return { error: res.error };
      if (!(await applyVerifiedSession(res.data))) return { error: 'session-cookie-blocked' };
      trackAccountEntry(res.data.account_created === true, 'phone');
      return {};
    },
    [configured, applyVerifiedSession, cancelPendingGuest],
  );

  const signInWithWallet = useCallback<AuthApi['signInWithWallet']>(async () => {
    if (!configured || !providers.wallet.enabled) return { error: 'wallet sign-in unavailable' };
    cancelPendingGuest();
    const { signInWithEthereum } = await import('@linearbits/shared/api/walletAuthApi');
    const res = await signInWithEthereum();
    if (!res.ok) return { error: res.error };
    if (!(await applyVerifiedSession(res.data))) return { error: 'session-cookie-blocked' };
    trackAccountEntry(res.data.account_created === true, 'wallet');
    return {};
  }, [configured, providers.wallet.enabled, applyVerifiedSession, cancelPendingGuest]);

  const clearLocalSession = useCallback(() => {
    setAuthUnavailable(false);
    const { sameIdentityRefresh } = adoptIdentity(null, true, null, true);
    setUserId(null);
    setProfile(null);
    setIsAnonymous(true);
    writeSignedInHint(false);
    setPlatformFetchAudience('anon');
    setProgressionRequestAudience('anon');
    publishAccountSession({ id: null, anonymous: true });
    if (sameIdentityRefresh) {
      refreshAccountSession();
    }
    setImpersonating(false);
    setImpersonatorEmail(null);
  }, [adoptIdentity]);

  /**
   * Adopt a definitive session loss without leaving this account's state behind.
   *
   * `stashUnsent` is a dead session (401 / empty `/me`): flush while stashing
   * whatever cannot land, then keep that stash through cleanup so the same
   * account replays it on the next sign-in. Account closure must not stash.
   */
  const clearDefinitiveSession = useCallback(
    async (options?: { stashUnsent?: boolean }) => {
      const version = identityVersionRef.current;
      const accountId = identityRef.current.id;
      const signedIn = Boolean(accountId) && !identityRef.current.anonymous;
      if (signedIn && options?.stashUnsent) {
        if (clearingSessionRef.current?.version === version) {
          return clearingSessionRef.current.promise;
        }
        const promise = (async () => {
          // Drop signed-in UI chrome immediately before awaiting async flush so
          // a suspended/revoked session never stays visibly authenticated during cleanup.
          setUserId(null);
          setProfile(null);
          setIsAnonymous(true);
          setImpersonating(false);
          setImpersonatorEmail(null);
          await withUnsentSyncWriteStash(() => prepareAccountCleanup());
          if (version !== identityVersionRef.current) return;
          requestAccountCleanup({
            keepUnsentSyncWrites: true,
            accountId,
          });
          clearAccountEntryContinuations();
          clearLocalSession();
        })();
        clearingSessionRef.current = { version, promise };
        try {
          await promise;
        } finally {
          if (clearingSessionRef.current?.promise === promise) {
            clearingSessionRef.current = null;
          }
        }
        return;
      }
      if (signedIn) {
        requestAccountCleanup({ accountId });
        clearAccountEntryContinuations();
      }
      clearLocalSession();
    },
    [clearLocalSession],
  );

  const clearSuspendedSession = useCallback(() => {
    void clearDefinitiveSession({ stashUnsent: true });
    setAuthCallbackError('account suspended');
  }, [clearDefinitiveSession]);

  definitiveLossRef.current = (suspended) => {
    if (suspended) clearSuspendedSession();
    else void clearDefinitiveSession({ stashUnsent: true });
  };

  const refreshProfile = useCallback(async () => {
    if (!identityRef.current.id) return;
    if (clearingSessionRef.current?.version === identityVersionRef.current) return;
    // `/api/auth/me` is the only endpoint that returns the full signed-in profile.
    // The public `/api/profiles/{id}` shape omits plan_id, subscription_status and
    // is_admin, so refreshing through it flat-replaced the profile with a downgraded
    // copy — a subscriber returning from Stripe checkout read back as Free, and an
    // admin lost admin access, until a full page reload.
    // Use platformFetchResult so a 5xx/outage does not look like signed-out.
    const version = identityVersionRef.current;
    const meResult = await platformFetchResult<Me>('/api/auth/me');
    if (version !== identityVersionRef.current) return;
    if (meResult.ok && meResult.data) applyMe(meResult.data);
    else if (isAccountSuspended(meResult)) clearSuspendedSession();
    else if (meResult.ok || meResult.status === 401) {
      // A missing OR revoked session answers 204 No Content, which arrives here as
      // ok with a null body. Falling through every branch left a revoked session
      // rendering as signed in — still granting Pro — until a full reload.
      await clearDefinitiveSession({ stashUnsent: true });
      setAuthUnavailable(false);
    } else markSessionUnverified();
  }, [applyMe, clearDefinitiveSession, clearSuspendedSession, markSessionUnverified]);

  const onBillingAccountMismatch = useCallback(() => {
    void refreshProfile();
  }, [refreshProfile]);

  /** Ask the server who we are and adopt the answer, including "nobody". */
  const reverifyIdentity = useCallback(async () => {
    if (reverifyInflight.current) {
      reverifyPending.current = true;
      return reverifyInflight.current;
    }
    reverifyInflight.current = (async () => {
      try {
        do {
          reverifyPending.current = false;
          const version = identityVersionRef.current;
          const meResult = await platformFetchResult<Me>('/api/auth/me');
          // The answer describes a superseded identity: ask again.
          if (version !== identityVersionRef.current) {
            reverifyPending.current = true;
            continue;
          }
          if (reverifyPending.current) continue;
          if (meResult.ok && meResult.data) applyMe(meResult.data, { sessionReplaced: true });
          else if (isAccountSuspended(meResult)) clearSuspendedSession();
          else if (meResult.ok || meResult.status === 401)
            await clearDefinitiveSession({ stashUnsent: true });
          else markSessionUnverified();
        } while (reverifyPending.current);
      } finally {
        reverifyInflight.current = null;
      }
    })();
    return reverifyInflight.current;
  }, [applyMe, clearDefinitiveSession, clearSuspendedSession, markSessionUnverified]);

  // Another tab signed in or out. The cookie is shared, so this tab's in-memory
  // identity is now potentially stale — re-verify against the server rather than
  // trusting the ping's contents.
  useEffect(() => {
    if (!configured) return;
    return subscribeAuthChanged(() => {
      cancelPendingGuest();
      void reverifyIdentity();
    });
  }, [cancelPendingGuest, configured, reverifyIdentity]);

  // A protected API can report expiry or suspension before /me is read. Without this the
  // entitlement layer re-locks Pro content (see shell/billing/sessionIntegrity)
  // while this provider keeps reporting a signed-in profile — a header that
  // greets you by name over a page that says your session expired.
  useEffect(() => {
    if (!configured) return;
    return subscribeSessionUnauthorized((path) => {
      if (path === '/api/auth/me') return;
      // Only a signed-in account has an identity a 401 can invalidate. Guests
      // and signed-out visitors hit credentialed 401s routinely, and another
      // tab's sign-in already arrives through the auth broadcast.
      const { id, anonymous } = identityRef.current;
      if (!id || anonymous) return;
      void reverifyIdentity();
    });
  }, [configured, reverifyIdentity]);

  const revalidateMeRef = useRef<((version: number) => Promise<PlatformResult<Me>>) | null>(null);
  revalidateMeRef.current ??= createMeRevalidator(() => platformFetchResult<Me>('/api/auth/me'));

  const ensureSignedIn = useCallback(async (): Promise<string | null> => {
    if (initialMeBootRef.current) await initialMeBootRef.current;
    if (!configured && !identityRef.current.id) return null;
    const activeId = identityRef.current.id ?? userId;
    if (activeId) {
      const version = identityVersionRef.current;
      const meResult = await revalidateMeRef.current!(version);
      if (version !== identityVersionRef.current) return identityRef.current.id;
      if (meResult.ok && meResult.data) {
        applyMe(meResult.data);
        return meResult.data.id;
      }
      if (isAccountSuspended(meResult)) {
        clearSuspendedSession();
        return null;
      }
      if (meResult.ok || meResult.status === 401) {
        await clearDefinitiveSession({ stashUnsent: true });
        // Fall through to guest creation.
      } else {
        // Transport/5xx: keep the in-memory session rather than pretending signed-out,
        // but mark chrome unverified so a stale admin/plan header is not trusted.
        markSessionUnverified();
        return userId;
      }
    }
    if (signingIn.current) return signingIn.current;

    signingIn.current = (async () => {
      const guestAbort = new AbortController();
      guestAbortRef.current = guestAbort;
      try {
        const version = identityVersionRef.current;
        // Must use credentials:include (default) so the browser stores Set-Cookie —
        // auth:false → omit would drop the guest session on cross-origin API hosts.
        const sessResult = await platformFetchResult<AuthSession>('/api/auth/guest', {
          method: 'POST',
          signal: guestAbort.signal,
        });
        if (version !== identityVersionRef.current) {
          if (!guestAbort.signal.aborted) await reverifyIdentity();
          return identityRef.current.id;
        }
        if (guestAbort.signal.aborted) return identityRef.current.id;
        if (!sessResult.ok || !sessResult.data) {
          if (isAccountSuspended(sessResult)) {
            clearSuspendedSession();
          } else if (!sessResult.ok && sessResult.status !== 401) {
            // A 5xx/offline must not look like "no guest session" — chrome stays
            // unverified so later calls do not invent a second anonymous identity.
            markSessionUnverified();
          }
          return null;
        }
        applySession(sessResult.data);
        // The endpoint may create a guest or return a session that another tab
        // already signed in. Tell other tabs to recheck either way.
        publishAuthChanged();
        return sessResult.data.profile_id;
      } finally {
        if (guestAbortRef.current === guestAbort) guestAbortRef.current = null;
        signingIn.current = null;
      }
    })();
    return signingIn.current;
  }, [
    configured,
    userId,
    applySession,
    applyMe,
    clearDefinitiveSession,
    clearSuspendedSession,
    markSessionUnverified,
    reverifyIdentity,
  ]);

  const ensureSignedInAccount = useCallback(async (): Promise<string | null> => {
    if (!configured) return null;
    const version = identityVersionRef.current;
    const meResult = await platformFetchResult<Me>('/api/auth/me');
    if (version !== identityVersionRef.current) return null;
    if (meResult.ok && meResult.data) {
      applyMe(meResult.data);
      if (meResult.data.is_anonymous) return null;
      return meResult.data.id;
    }
    if (isAccountSuspended(meResult)) {
      clearSuspendedSession();
      return null;
    }
    if (meResult.ok || meResult.status === 401) {
      await clearDefinitiveSession({ stashUnsent: true });
      return null;
    }
    // Transport/5xx: only trust an in-memory non-anonymous session.
    if (userId && !isAnonymous) {
      markSessionUnverified();
      return userId;
    }
    return null;
  }, [
    configured,
    userId,
    isAnonymous,
    applyMe,
    clearDefinitiveSession,
    clearSuspendedSession,
    markSessionUnverified,
  ]);

  const passwordAuthRequest = useCallback(
    async (
      path: '/api/auth/signup' | '/api/auth/login',
      body: Record<string, string | boolean>,
    ) => {
      if (!configured) return { error: 'not-configured' };
      cancelPendingGuest();
      const res = await platformAuthRequest<AuthSession>(path, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (!res.ok) return { error: res.error };
      if (!(await applyVerifiedSession(res.data))) return { error: 'session-cookie-blocked' };
      trackAccountEntry(
        path === '/api/auth/signup' && res.data.account_created === true,
        'password',
      );
      return {};
    },
    [configured, applyVerifiedSession, cancelPendingGuest],
  );

  const signUpEmail = useCallback<AuthApi['signUpEmail']>(
    (email, password, displayName, username, options) =>
      passwordAuthRequest('/api/auth/signup', {
        email,
        password,
        display_name: displayName,
        ...(username?.trim() ? { username: username.trim() } : {}),
        // The API refuses a sign-up without it (migration 288 records it).
        accept_terms: options?.acceptTerms === true,
      }),
    [passwordAuthRequest],
  );

  const signInPassword = useCallback<AuthApi['signInPassword']>(
    (identifier, password) => passwordAuthRequest('/api/auth/login', { identifier, password }),
    [passwordAuthRequest],
  );

  const forgotPassword = useCallback<AuthApi['forgotPassword']>(
    (email) => requestForgotPassword(configured, email),
    [configured],
  );

  const resetPassword = useCallback<AuthApi['resetPassword']>(
    (token, password) =>
      submitResetPassword(configured, token, password, refreshProfile, publishAuthChanged),
    [configured, refreshProfile],
  );

  const updateMyProfile = useCallback<AuthApi['updateMyProfile']>(
    async (patch) => {
      const version = identityVersionRef.current;
      const expectedId = isAnonymous ? null : userId;
      if (!expectedId) return { error: 'profile-update-failed' };
      const id = await ensureSignedInAccount();
      // Without an error channel a rejected rename or avatar change repainted the
      // old value with no explanation, so the edit looked saved until a reload.
      if (
        id !== expectedId ||
        identityRef.current.id !== expectedId ||
        version !== identityVersionRef.current
      ) {
        return { error: 'profile-update-failed' };
      }
      const next = await updateProfile(patch, expectedId);
      if (
        !next ||
        next.id !== expectedId ||
        next.is_anonymous ||
        identityRef.current.id !== expectedId ||
        version !== identityVersionRef.current
      ) {
        return { error: 'profile-update-failed' };
      }
      setProfile(next);
      return {};
    },
    [ensureSignedInAccount, isAnonymous, userId],
  );

  const signOut = useCallback<AuthApi['signOut']>(
    async (options) => {
      cancelPendingGuest();
      const version = identityVersionRef.current;
      // Flush while the HttpOnly session cookie still authorizes the write. The
      // post-logout cleanup below is reset-only so it cannot upload account A's
      // state under a replacement identity. `force` is the learner's answer to a
      // flush that keeps failing: try once more with every write stashed under
      // this account before it is sent, so whatever still fails to land replays
      // on this account's next sign-in instead of being lost.
      const force = options?.force === true;
      if (!isAnonymous) {
        const prepared = force
          ? await withUnsentSyncWriteStash(prepareAccountCleanup)
          : await prepareAccountCleanup();
        if (version !== identityVersionRef.current) return { error: 'sign-out-session-changed' };
        if (!force && !prepared) return { error: 'sign-out-sync-failed' };
      }
      const result = await platformFetchResult('/api/auth/logout', { method: 'POST' });
      if (version !== identityVersionRef.current) return { error: 'sign-out-session-changed' };
      // A 401 means the server already dropped the session, which is the outcome
      // we wanted. Any other failure leaves the HttpOnly cookie alive, so clearing
      // local state would show a signed-out shell backed by a live session — the
      // next request would silently re-authenticate as the "signed out" user.
      if (!result.ok && result.status !== 401) {
        return { error: result.error || 'sign-out-failed' };
      }
      // The user menu renders on every chrome route, but the account-data cleanup
      // lives with the sync hooks, which only sync routes mount. Ask the gate:
      // clear now if that module is loaded, or leave a marker the next sync mount
      // consumes — otherwise this account's learner state survives in localStorage
      // and the next sign-in merges it into a different account. Guests keep
      // their local state.
      if (!isAnonymous)
        requestAccountCleanup({
          keepUnsentSyncWrites: force,
          accountId: identityRef.current.id,
        });
      clearAccountEntryContinuations();
      clearLocalSession();
      publishAuthChanged();
      return {};
    },
    [cancelPendingGuest, clearLocalSession, isAnonymous],
  );

  const completeAccountClosure = useCallback<AuthApi['completeAccountClosure']>(
    (accountId) => {
      if (identityRef.current.id === accountId && !identityRef.current.anonymous) {
        void clearDefinitiveSession({ stashUnsent: false });
      }
      // The sign-out above sets this account's device-only work aside for its
      // next sign-in, and a closed account never signs in again.
      eraseAccountVault(accountId);
      publishAuthChanged();
    },
    [clearDefinitiveSession],
  );

  const exposedProfile = configured ? profile : null;
  const exposedAnonymous = configured ? isAnonymous : true;

  const value = useMemo<AuthApi>(
    () => ({
      configured,
      loading,
      authUnavailable: configured ? authUnavailable : false,
      identityEpoch,
      userId: configured ? userId : null,
      profile: exposedProfile,
      isAnonymous: exposedAnonymous,
      impersonating: configured ? impersonating : false,
      impersonatorEmail: configured ? impersonatorEmail : null,
      stopImpersonation,
      ensureSignedIn: configured ? ensureSignedIn : async () => null,
      ensureSignedInAccount: configured ? ensureSignedInAccount : async () => null,
      updateMyProfile: configured
        ? updateMyProfile
        : async () => ({ error: 'not-configured' as const }),
      providers,
      providersLoading,
      // Unclamped: not-configured IS the outage the panel has to describe, so
      // gating this on `configured` would hide it on exactly that boot.
      providersError,
      authCallbackError,
      clearAuthCallbackError,
      startGoogleSignIn: configured ? startGoogleSignIn : () => ({ error: 'not-configured' }),
      startGitHubSignIn: configured ? startGitHubSignIn : () => ({ error: 'not-configured' }),
      startPhoneOtp: configured ? startPhoneOtp : async () => ({ error: 'not-configured' }),
      verifyPhoneOtp: configured ? verifyPhoneOtp : async () => ({ error: 'not-configured' }),
      signInWithWallet: configured ? signInWithWallet : async () => ({ error: 'not-configured' }),
      signUpEmail: configured ? signUpEmail : async () => ({ error: 'not-configured' }),
      signInPassword: configured ? signInPassword : async () => ({ error: 'not-configured' }),
      forgotPassword: configured ? forgotPassword : async () => ({ error: 'not-configured' }),
      resetPassword: configured ? resetPassword : async () => ({ error: 'not-configured' }),
      signOut: configured ? signOut : async () => ({}),
      completeAccountClosure,
      refreshProfile: configured ? refreshProfile : noop,
    }),
    [
      configured,
      loading,
      authUnavailable,
      identityEpoch,
      userId,
      exposedProfile,
      exposedAnonymous,
      impersonating,
      impersonatorEmail,
      stopImpersonation,
      ensureSignedIn,
      ensureSignedInAccount,
      updateMyProfile,
      providers,
      providersLoading,
      providersError,
      authCallbackError,
      clearAuthCallbackError,
      startGoogleSignIn,
      startGitHubSignIn,
      startPhoneOtp,
      verifyPhoneOtp,
      signInWithWallet,
      signUpEmail,
      signInPassword,
      forgotPassword,
      resetPassword,
      signOut,
      completeAccountClosure,
      refreshProfile,
    ],
  );

  const billingProfile = useMemo(
    () =>
      exposedProfile
        ? {
            id: exposedProfile.id,
            plan_id: exposedProfile.plan_id ?? null,
            subscription_status: exposedProfile.subscription_status ?? null,
            // The owner and every admin are Pro by default — the rule the API's
            // entitlement checks apply — not only the legacy `is_admin` flag.
            is_admin: hasStaffEntitlements(exposedProfile),
            is_anonymous: exposedProfile.is_anonymous,
          }
        : null,
    [exposedProfile],
  );

  return (
    <AuthContext.Provider value={value}>
      <EntitlementsProvider
        profile={billingProfile}
        isAnonymous={exposedAnonymous}
        authVerified={configured && !authUnavailable}
        identityEpoch={identityEpoch}
        onAccountMismatch={onBillingAccountMismatch}
      >
        <AccessGrantRefresh refreshProfile={refreshProfile} />
        {children}
      </EntitlementsProvider>
    </AuthContext.Provider>
  );
}
