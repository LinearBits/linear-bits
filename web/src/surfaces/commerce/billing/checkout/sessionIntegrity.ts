import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import {
  ENTITLEMENT_MAX_AGE_MS,
  ENTITLEMENT_REVALIDATE_MIN_INTERVAL_MS,
  entitlementFreshness,
  freshnessAllowsUnlock,
  shouldRevalidate,
  type EntitlementFreshness,
} from '@/platform/api/entitlementFreshness';
import { subscribeSessionUnauthorized } from '@/lib/session/sessionSignal';
import { platformFetchResult } from '@/platform/api/platformClient';
import { publishAuthChanged } from '@/shell/auth/authBroadcast';
import { useAuthOptional } from '@/platform/session/authContext';
import { refreshTokens } from '@/store/billing/tokensStore';

/**
 * Mid-session integrity for the entitlement snapshot.
 *
 * Both halves of "who you are" are fetched once at boot and then trusted for as
 * long as the tab lives: the session cookie is HttpOnly (invisible to the SPA)
 * and `/api/billing/me` has no revalidation trigger. So a session that lapses
 * over lunch keeps writing into a dead API, and a subscription cancelled or
 * refunded server-side keeps every Pro surface unlocked until a full reload.
 *
 * This module is the missing trigger. It lives at module scope rather than in a
 * provider because the app's composition root is owned elsewhere — every gate
 * that calls {@link useSessionIntegrity} shares one set of listeners, one
 * in-flight check and one verdict, so a screen with a dozen gates still makes
 * one request per trigger.
 *
 * It deliberately does NOT own identity: `AuthProvider` is still the authority
 * on who is signed in. What lives here is the entitlement snapshot's age and a
 * single authoritative `/api/auth/me` re-check on the way to deciding it.
 */
interface IntegrityState {
  /** Epoch ms of the last successful `/api/billing/me`. */
  checkedAt: number | null;
  /** True once a re-check definitively found no signed-in session. */
  sessionExpired: boolean;
  accountChanged: boolean;
  revalidating: boolean;
}

let state: IntegrityState = {
  checkedAt: null,
  sessionExpired: false,
  accountChanged: false,
  revalidating: false,
};
let lastAttemptAt: number | null = null;
type IntegrityRegistration = {
  refresh: () => Promise<boolean | void>;
  userId: string | null;
  identityEpoch: number | null;
  refreshProfile: (() => Promise<void>) | null;
};
let currentRegistration: IntegrityRegistration | null = null;
const refreshRegistrations = new Set<IntegrityRegistration>();
let mismatchFromUserId: string | null = null;
/** Triggers are pointless (and misleading) for a browser that never signed in. */
let hasAccount = false;
/**
 * The `me` payload `checkedAt` was last stamped from. Gates mount and unmount on
 * every navigation, so stamping per subscriber would reset the snapshot's age
 * every time the learner opened a page and it would never age out at all. The
 * provider builds a new object per `/api/billing/me`, so identity is the fetch.
 */
let markedMe: unknown = null;

const listeners = new Set<() => void>();
let detachTriggers: (() => void) | null = null;
/** A session refusal that arrived mid-flight runs once the in-flight
 * check finishes, see {@link revalidateSession}. */
let queuedUnauthorized = false;
let staleTimer: ReturnType<typeof setTimeout> | null = null;
/** Floor so a retry that bails out immediately (offline, still in flight)
 * cannot reschedule itself into a zero-delay loop. */
const STALE_RETRY_FLOOR_MS = 1_000;

function emit(next: Partial<IntegrityState>): void {
  const merged = { ...state, ...next };
  if (
    merged.checkedAt === state.checkedAt &&
    merged.sessionExpired === state.sessionExpired &&
    merged.accountChanged === state.accountChanged &&
    merged.revalidating === state.revalidating
  ) {
    return;
  }
  state = merged;
  for (const listener of listeners) listener();
  scheduleStaleTimer();
}

/**
 * `trusted` is computed from `Date.now()` during render, but nothing calls
 * `emit()` just because time passed. A gate that renders once and then sits on
 * a focused, otherwise-idle tab — no visibility/online/401 event, no unrelated
 * re-render — kept showing the freshness it had at that one render forever,
 * even once the snapshot ran past `ENTITLEMENT_MAX_AGE_MS` and, given enough
 * idle time, past the full grace window. Schedule the next revalidation from
 * the snapshot's own age instead of waiting for a browser event or an
 * unrelated re-render to notice.
 */
function scheduleStaleTimer(): void {
  if (staleTimer) {
    clearTimeout(staleTimer);
    staleTimer = null;
  }
  if (!detachTriggers || state.checkedAt === null || state.sessionExpired) return;
  const now = Date.now();
  // A clock that jumped backwards leaves `checkedAt` (and the last attempt) in
  // the future. Scheduling from them waited out the whole jump — hours with no
  // revalidation — while entitlementFreshness already reads such a snapshot as
  // stale. Clamped to now, the timer fires at the retry floor and the check
  // re-stamps the snapshot on the current clock.
  const dueAt = state.checkedAt > now ? now : state.checkedAt + ENTITLEMENT_MAX_AGE_MS;
  const attemptedAt = lastAttemptAt === null ? null : Math.min(lastAttemptAt, now);
  const retryFloor =
    attemptedAt === null ? dueAt : attemptedAt + ENTITLEMENT_REVALIDATE_MIN_INTERVAL_MS;
  let delay = Math.max(dueAt, retryFloor) - now;
  if (delay <= 0) delay = STALE_RETRY_FLOOR_MS;
  staleTimer = setTimeout(() => {
    staleTimer = null;
    void revalidateSession('idle').finally(scheduleStaleTimer);
  }, delay);
}

/** Records that entitlements were just fetched successfully. */
export function markEntitlementsChecked(now = Date.now()): void {
  hasAccount = true;
  mismatchFromUserId = null;
  emit({ checkedAt: now, sessionExpired: false, accountChanged: false });
}

/**
 * Forget the account behind the snapshot.
 *
 * Signing out is not an expiry: the provider drops `me` on a deliberate identity
 * change, whereas a lapsed session leaves the last snapshot sitting there. Without
 * this, a learner who pressed Sign out would be told on their next tab focus that
 * their session "expired", and the triggers would keep re-checking an account
 * nobody is using.
 */
function forgetAccount(): void {
  hasAccount = false;
  markedMe = null;
  lastAttemptAt = null;
  emit({ checkedAt: null, sessionExpired: false });
}

type RevalidationTrigger =
  /** Returning to the tab or coming back online — age decides. */
  | 'idle'
  /** A credentialed call reported expiry or suspension. */
  | 'unauthorized'
  /** The learner pressed "check again" — no guards but the in-flight one. */
  | 'manual';

/**
 * The actual `/api/auth/me` round trip, with none of the age/min-interval
 * guards. Called both after {@link revalidateSession}'s guards pass, and
 * directly for a refusal queued while a check was already in flight:
 * that refusal is new evidence the finished check did not have, so it must not be
 * re-subjected to the min-interval guard `lastAttemptAt` was just stamped for.
 */
async function runRevalidation(): Promise<void> {
  const registration = currentRegistration;
  if (!registration) return;
  lastAttemptAt = Date.now();
  emit({ revalidating: true });
  try {
    const me = await platformFetchResult<{ id?: string; is_anonymous?: boolean }>('/api/auth/me');
    if (
      currentRegistration?.refresh !== registration.refresh ||
      currentRegistration.userId !== registration.userId ||
      currentRegistration.identityEpoch !== registration.identityEpoch
    )
      return;
    if (me.ok) {
      const signedIn = !!me.data?.id && me.data.is_anonymous !== true;
      if (!signedIn) {
        // Every other tab is rendering the same dead session; they re-verify
        // for themselves rather than trusting anything this one claims.
        emit({ sessionExpired: true, accountChanged: false });
        publishAuthChanged();
        return;
      }
      if (registration.userId && me.data?.id !== registration.userId) {
        mismatchFromUserId = registration.userId;
        emit({ checkedAt: null, sessionExpired: false, accountChanged: true });
        publishAuthChanged();
        await registration.refreshProfile?.();
        return;
      }
      if (state.accountChanged) {
        mismatchFromUserId = null;
        emit({ accountChanged: false });
      }
      emit({ sessionExpired: false });
    } else if (me.status === 401 || (me.status === 403 && me.error === 'account suspended')) {
      emit({ sessionExpired: true, accountChanged: false });
      publishAuthChanged();
      return;
    }
    // A transport or auth-service failure cannot establish which account the
    // cookie belongs to. Keep the existing snapshot on its aging clock.
    if (!me.ok) return;
    // The provider writes `checkedAt` back through markEntitlementsChecked when
    // its fetch lands, so a failed refresh leaves the snapshot ageing normally.
    // The token wallet is a separate request and goes stale on its own: a
    // spend in another tab, or a month that rolled while this one sat idle,
    // never changes the plan key that would reload it.
    await Promise.all([registration.refresh(), refreshTokens()]);
  } finally {
    emit({ revalidating: false });
    if (queuedUnauthorized) {
      queuedUnauthorized = false;
      void runRevalidation();
    }
  }
}

/**
 * Re-verify the session, then the entitlements behind it.
 *
 * A raw refusal is not proof of session loss — anonymous reads legitimately
 * return 401. The verdict comes from `/api/auth/me`; only a definitive empty,
 * revoked, or suspended answer clears it.
 * A transport failure or a 5xx leaves the previous verdict standing: an offline
 * learner must not be logged out by their own train tunnel.
 */
async function revalidateSession(trigger: RevalidationTrigger = 'idle'): Promise<void> {
  // A first billing fetch can fail before there is a snapshot to age. Manual
  // retry still needs to verify the signed-in identity before refetching it.
  if (!hasAccount && !(trigger === 'manual' && currentRegistration?.userId)) return;
  if (state.revalidating) {
    // The in-flight check already has a `/api/auth/me` request out — a
    // redundant fetch would race it. But an `unauthorized` trigger is new
    // evidence the in-flight check did not have, so run once more right after
    // it resolves instead of letting it vanish, same as if it had arrived a
    // moment later.
    if (trigger === 'unauthorized') queuedUnauthorized = true;
    return;
  }
  const now = Date.now();
  const freshness = entitlementFreshness({
    checkedAt: state.checkedAt,
    now,
    sessionExpired: state.sessionExpired,
  });
  // A refusal is evidence the snapshot may be wrong regardless of its age, so
  // skip the age check but keep the min-interval guard against repeated requests.
  const effectiveFreshness =
    trigger === 'unauthorized' && freshness === 'fresh' ? 'stale' : freshness;
  if (
    trigger !== 'manual' &&
    !shouldRevalidate({
      freshness: effectiveFreshness,
      lastAttemptAt,
      now,
      inflight: state.revalidating,
    })
  ) {
    return;
  }
  await runRevalidation();
}

function installTriggers(): void {
  if (detachTriggers || typeof window === 'undefined') return;
  const onVisibility = (): void => {
    if (document.visibilityState === 'visible') void revalidateSession();
  };
  const onOnline = (): void => void revalidateSession();
  const offUnauthorized = subscribeSessionUnauthorized(
    () => void revalidateSession('unauthorized'),
  );
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('online', onOnline);
  detachTriggers = () => {
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('online', onOnline);
    offUnauthorized();
    detachTriggers = null;
    if (staleTimer) {
      clearTimeout(staleTimer);
      staleTimer = null;
    }
  };
  // A snapshot may already exist (another gate mounted earlier, or this is a
  // re-mount) — start the clock now rather than waiting for the next `emit`.
  scheduleStaleTimer();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  installTriggers();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) detachTriggers?.();
  };
}

const getSnapshot = (): IntegrityState => state;

export interface SessionIntegrity {
  freshness: EntitlementFreshness;
  /** True once a re-check found the signed-in session gone. */
  sessionExpired: boolean;
  /** True while the auth cookie belongs to a different account than this snapshot. */
  accountChanged: boolean;
  /** True while a re-check is in flight — gates hold instead of flashing a lock. */
  revalidating: boolean;
  /**
   * False when the snapshot may no longer be acted on. Premium answers derived
   * from it must fail closed rather than unlock on a value cached forever.
   */
  trusted: boolean;
  /** Re-check now, ignoring the age and min-interval guards. */
  revalidate: () => void;
}

/**
 * Subscribes a gate to the shared verdict and keeps the module wired to the
 * live entitlements provider. Safe without a provider (returns `unknown`
 * freshness and trusts the snapshot, matching the no-backend build).
 */
export function useSessionIntegrity(): SessionIntegrity {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const shared = useOptionalEntitlements();
  const auth = useAuthOptional();
  const sharedMe = shared?.me ?? null;
  const sharedRefresh = shared?.refresh;
  const hasProvider = !!shared;
  const userId = auth?.userId ?? null;
  const identityEpoch = auth?.identityEpoch ?? null;
  const refreshProfile = auth?.refreshProfile ?? null;

  useEffect(() => {
    if (!sharedRefresh) return;
    const registration = { refresh: sharedRefresh, userId, identityEpoch, refreshProfile };
    refreshRegistrations.add(registration);
    currentRegistration = registration;
    return () => {
      refreshRegistrations.delete(registration);
      currentRegistration = null;
      for (const remaining of refreshRegistrations) currentRegistration = remaining;
    };
  }, [sharedRefresh, userId, identityEpoch, refreshProfile]);

  useEffect(() => {
    if (snapshot.accountChanged && mismatchFromUserId && userId !== mismatchFromUserId) {
      mismatchFromUserId = null;
      emit({ accountChanged: false });
    }
  }, [snapshot.accountChanged, userId]);

  useEffect(() => {
    // `me` is only ever populated by a successful /api/billing/me, and the
    // provider builds a fresh object per response — so a NEW identity here is
    // exactly "the snapshot was just re-verified". A browser that never gets
    // one (guest, or a build with no backend) has nothing to revalidate.
    if (!sharedMe) {
      // Don't undo a verdict this module just reached: the expiry path leaves
      // the provider alone, so a null `me` from a LIVE provider means a
      // deliberate sign-out. A hook rendered with no provider at all knows
      // nothing and must not wipe what the rest of the tree established.
      if (hasProvider && !state.sessionExpired) forgetAccount();
      return;
    }
    if (state.accountChanged) return;
    if (sharedMe === markedMe) return;
    markedMe = sharedMe;
    markEntitlementsChecked();
  }, [sharedMe, hasProvider]);

  const freshness = entitlementFreshness({
    checkedAt: snapshot.checkedAt,
    now: Date.now(),
    sessionExpired: snapshot.sessionExpired,
  });

  const revalidate = useCallback(() => void revalidateSession('manual'), []);
  const accountChanged = snapshot.accountChanged || shared?.accountMismatch === true;

  return {
    freshness,
    sessionExpired: snapshot.sessionExpired,
    accountChanged,
    revalidating: snapshot.revalidating,
    // No provider means a no-backend build: `unknown` is not a lapsed subscription.
    // A live provider that has never fetched still fail-closes.
    trusted: hasProvider
      ? !accountChanged && freshnessAllowsUnlock(freshness)
      : freshness !== 'expired',
    revalidate,
  };
}

/** Test helper — clears module state, triggers and the registered refresher. */
export function resetSessionIntegrityForTests(): void {
  state = { checkedAt: null, sessionExpired: false, accountChanged: false, revalidating: false };
  lastAttemptAt = null;
  currentRegistration = null;
  refreshRegistrations.clear();
  mismatchFromUserId = null;
  hasAccount = false;
  markedMe = null;
  queuedUnauthorized = false;
  detachTriggers?.();
  listeners.clear();
  if (staleTimer) {
    clearTimeout(staleTimer);
    staleTimer = null;
  }
}
