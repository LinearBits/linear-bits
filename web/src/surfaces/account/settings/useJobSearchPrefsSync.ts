import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/platform/session/authContext';
import { getUserSettings, mergeSettingsNamespace } from '@/platform/api/userSettingsApi';
import {
  adoptJobSearchPrefs,
  claimJobSearchPrefs,
  JOB_SEARCH_PREFS_SETTINGS_FIELD,
  releaseJobSearchPrefsOwner,
  useJobSearchPrefs,
} from '@/store/user-prefs/jobSearchPrefs';

const PUSH_DEBOUNCE_MS = 600;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function remotePrefsOf(settings: unknown): unknown {
  if (!isRecord(settings) || !isRecord(settings.jobs)) return null;
  return settings.jobs[JOB_SEARCH_PREFS_SETTINGS_FIELD] ?? null;
}

function stampOf(value: unknown): number {
  return isRecord(value) && typeof value.updatedAt === 'number' ? value.updatedAt : 0;
}

/**
 * Carries the Jobs search preferences on a signed-in account: the newer of the
 * account copy and this browser's wins on sign-in, and later local changes are
 * written to the account's `jobs` settings namespace (next to its saved
 * searches). Guests and impersonating admins stay local.
 */
export function useJobSearchPrefsSync(): void {
  const { userId, isAnonymous, loading, impersonating } = useAuth();
  const prefs = useJobSearchPrefs();
  const account = !loading && userId && !isAnonymous && !impersonating ? userId : null;
  const [hydratedFor, setHydratedFor] = useState<string | null>(null);
  const syncedStamp = useRef(0);
  // A failed read leaves the account unhydrated (nothing is pushed over a copy
  // we could not see); it is read again on the next focus, visibility or reconnect.
  const [loadAttempt, setLoadAttempt] = useState(0);
  const loadFailedForRef = useRef<string | null>(null);
  // A failed push only reset a ref, which re-runs nothing: the account copy
  // stayed stale until some other pref changed. Retry it on the same signals.
  const [pushAttempt, setPushAttempt] = useState(0);
  const pushFailedRef = useRef(false);

  useEffect(() => {
    if (!account) return;
    const retry = () => {
      if (document.visibilityState === 'hidden') return;
      if (pushFailedRef.current) {
        pushFailedRef.current = false;
        setPushAttempt((n) => n + 1);
      }
      if (loadFailedForRef.current !== account) return;
      loadFailedForRef.current = null;
      setLoadAttempt((n) => n + 1);
    };
    window.addEventListener('focus', retry);
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      window.removeEventListener('focus', retry);
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [account]);

  const signedOut = !loading && !impersonating && account === null;

  useEffect(() => {
    if (!account) {
      // Signed out (not still loading, not an admin viewing as a member): an
      // account's copy is set aside and the signed-out reader starts from the
      // defaults, so the next account to sign in is never handed it.
      if (signedOut) releaseJobSearchPrefsOwner();
      setHydratedFor((prev) => (prev === null ? prev : null));
      syncedStamp.current = 0;
      loadFailedForRef.current = null;
      return;
    }
    if (hydratedFor === account) return;
    // The live copy becomes this account's before anything is read or pushed:
    // another account's copy is set aside, this account's own comes back.
    claimJobSearchPrefs(account);
    let cancelled = false;
    const failed = () => {
      if (!cancelled) loadFailedForRef.current = account;
    };
    void getUserSettings().then((read) => {
      if (cancelled) return;
      if (!read.ok) {
        failed();
        return;
      }
      loadFailedForRef.current = null;
      const remote = remotePrefsOf(read.data);
      adoptJobSearchPrefs(remote);
      syncedStamp.current = stampOf(remote);
      setHydratedFor(account);
    }, failed);
    return () => {
      cancelled = true;
    };
  }, [account, hydratedFor, loadAttempt, signedOut]);

  // The debounced push still waiting, run as the host unmounts: leaving the
  // page inside the debounce dropped the change from the account copy, so
  // every other device kept reading the old prefs.
  const pendingPushRef = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      const push = pendingPushRef.current;
      pendingPushRef.current = null;
      push?.();
    },
    [],
  );

  useEffect(() => {
    // A push queued for another account (or before sign-out) is never sent.
    pendingPushRef.current = null;
    if (!account || hydratedFor !== account) return;
    if (prefs.updatedAt <= syncedStamp.current) return;
    const stamp = prefs.updatedAt;
    const push = () => {
      pendingPushRef.current = null;
      syncedStamp.current = stamp;
      void mergeSettingsNamespace('jobs', (current) => ({
        ...(isRecord(current) ? current : {}),
        [JOB_SEARCH_PREFS_SETTINGS_FIELD]: prefs,
      }))
        .then((saved) => {
          if (saved === null && syncedStamp.current === stamp) {
            syncedStamp.current = 0;
            pushFailedRef.current = true;
          }
        })
        .catch(() => {
          if (syncedStamp.current === stamp) {
            syncedStamp.current = 0;
            pushFailedRef.current = true;
          }
        });
    };
    pendingPushRef.current = push;
    const timer = setTimeout(push, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [account, hydratedFor, prefs, pushAttempt]);
}
