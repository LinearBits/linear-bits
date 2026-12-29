import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { createMeRevalidator, createSessionClearCoalescer } from './revalidateMe';
import { EntitlementsProvider } from '@linearbits/shared/billing/EntitlementsProvider';
import { hasStaffEntitlements } from '@linearbits/shared/permissions';
import {
  platformAuthRequest,
  platformFetchResult,
  setPlatformFetchAudience,
  withUnsentSyncWriteStash,
  type PlatformResult,
} from '@/platform/api/platformClient';
import { accountStandingKey } from '@/platform/session/accountStanding';
import type { Profile } from '@linearbits/shared/api/types';
import {
  AuthContext,
  type AuthApi,
  type AuthProviderCapabilities,
} from '@/platform/session/authContext';
import { markPendingGuestMigration } from '@/hooks/pendingGuestMigration';
import { clearAccountEntryContinuations } from './accountEntry';
import { prepareAccountCleanup, requestAccountCleanup } from '@/hooks/accountCleanupGate';
import { setProgressionRequestAudience } from '@/platform/api/progression';
import { subscribeSessionUnauthorized } from '@/lib/session/sessionSignal';
import { publishAccountSession, refreshAccountSession } from '@/lib/session/accountSession';
import { useIdentityEpoch } from '@/platform/session/useAccountSession';
import { AccessGrantRefresh } from './AccessGrantRefresh';
import { publishAuthChanged, subscribeAuthChanged } from './authBroadcast';
import { readSignedInHint, readSignedInOwner, writeSignedInHint } from '@/store/auth/signedInHint';
import { useBackendStatus } from '@/lib/network/useBackendStatus';
import { DISABLED_PROVIDERS } from './authProviderOptions';
import {
  isAccountSuspended,
  sameProfile,
  stripProfileAdminPrivileges,
  type AuthSession,
  meResponseSchema,
  type Me,
} from './authSessionHelpers';
import { startAuthBootstrapController } from './authBootstrapController';
import { useAuthSignInActions } from './useAuthProviderSignInActions';
import { useAuthAccountMethods } from './useAuthAccountMethods';

const noop = async () => {};

export function AuthProvider({ children }: { children: ReactNode }) {
  const runtime = useAppRuntime();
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
  const clearCoalescerRef = useRef<ReturnType<typeof createSessionClearCoalescer> | null>(null);
  clearCoalescerRef.current ??= createSessionClearCoalescer();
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

  const clearPriorAccountIfChanged = useCallback(
    (id: string, anonymous: boolean) => {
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
        requestAccountCleanup(
          {
            accountId: liveAccount ?? rememberedAccount,
            deferred: !anonymous,
          },
          runtime,
        );
        clearAccountEntryContinuations();
      }
    },
    [runtime],
  );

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
        setPlatformFetchAudience(audience, { confirmsSpeculation, runtime });
        setProgressionRequestAudience(audience, { confirmsSpeculation }, runtime);
        publishAccountSession({ id: me.id, anonymous: me.is_anonymous });
        if (sameIdentityRefresh) {
          refreshAccountSession();
        }
      }
      setImpersonating(Boolean(me.impersonating));
      setImpersonatorEmail(me.impersonator_email ?? null);
    },
    [adoptIdentity, clearPriorAccountIfChanged, runtime],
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
        { runtime },
      );
      setProgressionRequestAudience(
        sess.profile.is_anonymous ? `guest:${sess.profile_id}` : `user:${sess.profile_id}`,
        undefined,
        runtime,
      );
      publishAccountSession({ id: sess.profile_id, anonymous: sess.profile.is_anonymous });
      if (sameIdentityRefresh) {
        refreshAccountSession();
      }
      setImpersonating(false);
      setImpersonatorEmail(null);
    },
    [adoptIdentity, clearPriorAccountIfChanged, runtime],
  );

  const applyVerifiedSession = useCallback(
    async (session: AuthSession): Promise<boolean> => {
      cancelPendingGuest();
      const version = identityVersionRef.current;
      const meResult = await platformFetchResult<Me>('/api/auth/me', { schema: meResponseSchema });
      if (version !== identityVersionRef.current) {
        return identityRef.current.id === session.profile_id && !identityRef.current.anonymous;
      }
      if (!meResult.ok || !meResult.data) return false;
      const me = meResult.data;
      if (me.id !== session.profile_id || me.is_anonymous) return false;
      if (isAnonymous) markPendingGuestMigration(runtime);
      applyMe(me, { sessionReplaced: true });
      publishAuthChanged(runtime);
      return true;
    },
    [applyMe, cancelPendingGuest, isAnonymous, runtime],
  );

  const stopImpersonation = useCallback(async (): Promise<{ error?: string }> => {
    const result = await platformAuthRequest('/api/auth/stop-impersonation', { method: 'POST' });
    if (!result.ok) return { error: result.error };
    requestAccountCleanup({ accountId: identityRef.current.id, deferred: true }, runtime);
    publishAuthChanged(runtime);
    window.location.reload();
    return {};
  }, [runtime]);

  const markSessionUnverified = useCallback(() => {
    setAuthUnavailable(true);
    setProfile(stripProfileAdminPrivileges);
  }, []);

  // The session-clearing callbacks are declared below the boot effect, which
  // needs them when a re-run finds the session gone.
  const definitiveLossRef = useRef<(suspended: boolean) => void>(() => {});

  useEffect(
    () =>
      startAuthBootstrapController({
        runtime,
        backendHealth,
        configuredRef,
        authCallbackRef: authCallback,
        initialMeBootRef,
        identityVersionRef,
        identityRef,
        entryReportedRef: entryReported,
        definitiveLossRef,
        applyMe,
        markSessionUnverified,
        setConfigured,
        setAuthUnavailable,
        setAuthCallbackError,
        setLoading,
        setProviders,
        setProvidersError,
        setProvidersLoading,
      }),
    [applyMe, backendHealth, markSessionUnverified, runtime],
  );

  const clearLocalSession = useCallback(() => {
    setAuthUnavailable(false);
    const { sameIdentityRefresh } = adoptIdentity(null, true, null, true);
    setUserId(null);
    setProfile(null);
    setIsAnonymous(true);
    writeSignedInHint(false);
    setPlatformFetchAudience('anon', { runtime });
    setProgressionRequestAudience('anon', undefined, runtime);
    publishAccountSession({ id: null, anonymous: true });
    if (sameIdentityRefresh) {
      refreshAccountSession();
    }
    setImpersonating(false);
    setImpersonatorEmail(null);
  }, [adoptIdentity, runtime]);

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
        return clearCoalescerRef.current!.run(version, async () => {
          setUserId(null);
          setProfile(null);
          setIsAnonymous(true);
          setImpersonating(false);
          setImpersonatorEmail(null);
          await withUnsentSyncWriteStash(() => prepareAccountCleanup(runtime));
          if (version !== identityVersionRef.current) return;
          requestAccountCleanup({ keepUnsentSyncWrites: true, accountId }, runtime);
          clearAccountEntryContinuations();
          clearLocalSession();
        });
      }
      if (signedIn) {
        requestAccountCleanup({ accountId }, runtime);
        clearAccountEntryContinuations();
      }
      clearLocalSession();
    },
    [clearLocalSession, runtime],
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
    if (clearCoalescerRef.current!.isClearing(identityVersionRef.current)) return;
    const version = identityVersionRef.current;
    const meResult = await platformFetchResult<Me>('/api/auth/me', { schema: meResponseSchema });
    if (version !== identityVersionRef.current) return;
    if (meResult.ok && meResult.data) applyMe(meResult.data);
    else if (isAccountSuspended(meResult)) clearSuspendedSession();
    else if (meResult.ok || meResult.status === 401) {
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
          const meResult = await platformFetchResult<Me>('/api/auth/me', {
            schema: meResponseSchema,
          });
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

  useEffect(() => {
    if (!configured) return;
    return subscribeAuthChanged(() => {
      cancelPendingGuest();
      void reverifyIdentity();
    }, runtime);
  }, [cancelPendingGuest, configured, reverifyIdentity, runtime]);

  useEffect(() => {
    if (!configured) return;
    return subscribeSessionUnauthorized((path) => {
      if (path === '/api/auth/me') return;
      const { id, anonymous } = identityRef.current;
      if (!id || anonymous) return;
      void reverifyIdentity();
    });
  }, [configured, reverifyIdentity]);

  const revalidateMeRef = useRef<((version: number) => Promise<PlatformResult<Me>>) | null>(null);
  revalidateMeRef.current ??= createMeRevalidator(() =>
    platformFetchResult<Me>('/api/auth/me', { schema: meResponseSchema }),
  );

  const {
    ensureSignedIn,
    ensureSignedInAccount,
    updateMyProfile,
    signOut,
    completeAccountClosure,
  } = useAuthAccountMethods({
    runtime,
    configured,
    userId,
    isAnonymous,
    identityRef,
    identityVersionRef,
    initialMeBootRef,
    signingIn,
    guestAbortRef,
    revalidateMeRef,
    setProfile,
    applyMe,
    applySession,
    clearLocalSession,
    clearDefinitiveSession,
    clearSuspendedSession,
    markSessionUnverified,
    reverifyIdentity,
    cancelPendingGuest,
  });

  const signInActions = useAuthSignInActions({
    runtime,
    configured,
    isAnonymous,
    providers,
    cancelPendingGuest,
    applyVerifiedSession,
    refreshProfile,
  });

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
      providersError,
      authCallbackError,
      clearAuthCallbackError,
      startGoogleSignIn: configured
        ? signInActions.startGoogleSignIn
        : () => ({ error: 'not-configured' }),
      startGitHubSignIn: configured
        ? signInActions.startGitHubSignIn
        : () => ({ error: 'not-configured' }),
      startPhoneOtp: configured
        ? signInActions.startPhoneOtp
        : async () => ({ error: 'not-configured' }),
      verifyPhoneOtp: configured
        ? signInActions.verifyPhoneOtp
        : async () => ({ error: 'not-configured' }),
      signInWithWallet: configured
        ? signInActions.signInWithWallet
        : async () => ({ error: 'not-configured' }),
      signUpEmail: configured
        ? signInActions.signUpEmail
        : async () => ({ error: 'not-configured' }),
      signInPassword: configured
        ? signInActions.signInPassword
        : async () => ({ error: 'not-configured' }),
      forgotPassword: configured
        ? signInActions.forgotPassword
        : async () => ({ error: 'not-configured' }),
      resetPassword: configured
        ? signInActions.resetPassword
        : async () => ({ error: 'not-configured' }),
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
      signInActions,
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
