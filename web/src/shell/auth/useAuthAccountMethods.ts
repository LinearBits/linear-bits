import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  platformFetchResult,
  withUnsentSyncWriteStash,
  type PlatformResult,
} from '@/platform/api/platformClient';
import { updateProfile } from '@/platform/api/profileApi';
import type { Profile } from '@linearbits/shared/api/types';
import type { AuthApi } from '@/platform/session/authContext';
import {
  eraseAccountVault,
  prepareAccountCleanup,
  requestAccountCleanup,
} from '@/hooks/accountCleanupGate';
import { clearAccountEntryContinuations } from './accountEntry';
import { publishAuthChanged } from './authBroadcast';
import {
  isAccountSuspended,
  meResponseSchema,
  type AuthSession,
  type Me,
} from './authSessionHelpers';

interface IdentityRefValue {
  id: string | null;
  anonymous: boolean;
  standing: string | null;
}

interface UseAuthAccountMethodsArgs {
  runtime: AppRuntime;
  configured: boolean;
  userId: string | null;
  isAnonymous: boolean;
  identityRef: MutableRefObject<IdentityRefValue>;
  identityVersionRef: MutableRefObject<number>;
  initialMeBootRef: MutableRefObject<Promise<void> | null>;
  signingIn: MutableRefObject<Promise<string | null> | null>;
  guestAbortRef: MutableRefObject<AbortController | null>;
  revalidateMeRef: MutableRefObject<((version: number) => Promise<PlatformResult<Me>>) | null>;
  setProfile: Dispatch<SetStateAction<Profile | null>>;
  applyMe: (me: Me, opts?: { sessionReplaced?: boolean }) => void;
  applySession: (sess: AuthSession) => void;
  clearLocalSession: () => void;
  clearDefinitiveSession: (options?: { stashUnsent?: boolean }) => Promise<void>;
  clearSuspendedSession: () => void;
  markSessionUnverified: () => void;
  reverifyIdentity: () => Promise<void>;
  cancelPendingGuest: () => void;
}

export function useAuthAccountMethods({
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
}: UseAuthAccountMethodsArgs) {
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
      } else {
        markSessionUnverified();
        return identityRef.current.id ?? activeId;
      }
    }
    if (signingIn.current) return signingIn.current;

    signingIn.current = (async () => {
      const guestAbort = new AbortController();
      guestAbortRef.current = guestAbort;
      try {
        const version = identityVersionRef.current;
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
            markSessionUnverified();
          }
          return null;
        }
        applySession(sessResult.data);
        publishAuthChanged(runtime);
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
    guestAbortRef,
    identityRef,
    identityVersionRef,
    initialMeBootRef,
    revalidateMeRef,
    runtime,
    signingIn,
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
    const meResult = await platformFetchResult<Me>('/api/auth/me', { schema: meResponseSchema });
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
    if (userId && !isAnonymous) {
      markSessionUnverified();
      return userId;
    }
    return null;
  }, [
    configured,
    userId,
    isAnonymous,
    identityVersionRef,
    applyMe,
    clearDefinitiveSession,
    clearSuspendedSession,
    markSessionUnverified,
  ]);

  const updateMyProfile = useCallback<AuthApi['updateMyProfile']>(
    async (patch) => {
      const version = identityVersionRef.current;
      const expectedId = isAnonymous ? null : userId;
      if (!expectedId) return { error: 'profile-update-failed' };
      const id = await ensureSignedInAccount();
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
    [ensureSignedInAccount, identityRef, identityVersionRef, isAnonymous, setProfile, userId],
  );

  const signOut = useCallback<AuthApi['signOut']>(
    async (options) => {
      cancelPendingGuest();
      const version = identityVersionRef.current;
      const force = options?.force === true;
      if (!isAnonymous) {
        const prepared = force
          ? await withUnsentSyncWriteStash(() => prepareAccountCleanup(runtime))
          : await prepareAccountCleanup(runtime);
        if (version !== identityVersionRef.current) return { error: 'sign-out-session-changed' };
        if (!force && !prepared) return { error: 'sign-out-sync-failed' };
      }
      const result = await platformFetchResult('/api/auth/logout', { method: 'POST' });
      if (version !== identityVersionRef.current) return { error: 'sign-out-session-changed' };
      if (!result.ok && result.status !== 401) {
        return { error: result.error || 'sign-out-failed' };
      }
      if (!isAnonymous)
        requestAccountCleanup(
          {
            keepUnsentSyncWrites: force,
            accountId: identityRef.current.id,
          },
          runtime,
        );
      clearAccountEntryContinuations();
      clearLocalSession();
      publishAuthChanged(runtime);
      return {};
    },
    [cancelPendingGuest, clearLocalSession, identityRef, identityVersionRef, isAnonymous, runtime],
  );

  const completeAccountClosure = useCallback<AuthApi['completeAccountClosure']>(
    (accountId) => {
      if (identityRef.current.id === accountId && !identityRef.current.anonymous) {
        void clearDefinitiveSession({ stashUnsent: false });
      }
      eraseAccountVault(accountId);
      publishAuthChanged(runtime);
    },
    [clearDefinitiveSession, identityRef, runtime],
  );

  return {
    ensureSignedIn,
    ensureSignedInAccount,
    updateMyProfile,
    signOut,
    completeAccountClosure,
  };
}
