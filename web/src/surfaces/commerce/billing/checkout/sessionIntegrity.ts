import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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
 * This module is the missing trigger. State lives on `AppRuntime` rather than
 * at module scope so every gate sharing a runtime shares one set of listeners,
 * one in-flight check and one verdict — a screen with a dozen gates still makes
 * one request per trigger, while isolated runtimes and tests stay completely
 * independent.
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

type IntegrityRegistration = {
  refresh: () => Promise<boolean | void>;
  userId: string | null;
  identityEpoch: number | null;
  refreshProfile: (() => Promise<void>) | null;
};

interface SessionIntegrityStore {
  runtime: AppRuntime;
  state: IntegrityState;
  lastAttemptAt: number | null;
  currentRegistration: IntegrityRegistration | null;
  refreshRegistrations: Set<IntegrityRegistration>;
  mismatchFromUserId: string | null;
  /** Triggers are pointless (and misleading) for a browser that never signed in. */
  hasAccount: boolean;
  /**
   * The `me` payload `checkedAt` was last stamped from. Gates mount and unmount on
   * every navigation, so stamping per subscriber would reset the snapshot's age
   * every time the learner opened a page and it would never age out at all. The
   * provider builds a new object per `/api/billing/me`, so identity is the fetch.
   */
  markedMe: unknown;
  listeners: Set<() => void>;
  detachTriggers: (() => void) | null;
  /** A session refusal that arrived mid-flight runs once the in-flight
   * check finishes, see {@link revalidateSession}. */
  queuedUnauthorized: boolean;
  staleTimer: ReturnType<typeof setTimeout> | null;
}

const FRESH_STATE: IntegrityState = Object.freeze({
  checkedAt: null,
  sessionExpired: false,
  accountChanged: false,
  revalidating: false,
});

/** Floor so a retry that bails out immediately (offline, still in flight)
 * cannot reschedule itself into a zero-delay loop. */
const STALE_RETRY_FLOOR_MS = 1_000;

const SESSION_INTEGRITY_TOKEN = createRuntimeToken<SessionIntegrityStore>(
  'commerce/sessionIntegrity',
);

function integrityStore(runtime: AppRuntime): SessionIntegrityStore {
  return runtime.get(SESSION_INTEGRITY_TOKEN, (rt) => {
    const store: SessionIntegrityStore = {
      runtime: rt,
      state: { ...FRESH_STATE },
      lastAttemptAt: null,
      currentRegistration: null,
      refreshRegistrations: new Set(),
      mismatchFromUserId: null,
      hasAccount: false,
      markedMe: null,
      listeners: new Set(),
      detachTriggers: null,
      queuedUnauthorized: false,
      staleTimer: null,
    };
    rt.onAccountReset(() => {
      store.mismatchFromUserId = null;
      store.queuedUnauthorized = false;
      forgetAccount(store);
    });
    return store;
  });
}

function emit(store: SessionIntegrityStore, next: Partial<IntegrityState>): void {
  const merged = { ...store.state, ...next };
  if (
    merged.checkedAt === store.state.checkedAt &&
    merged.sessionExpired === store.state.sessionExpired &&
    merged.accountChanged === store.state.accountChanged &&
    merged.revalidating === store.state.revalidating
  ) {
    return;
  }
  store.state = merged;
  for (const listener of store.listeners) listener();
  scheduleStaleTimer(store);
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
function scheduleStaleTimer(store: SessionIntegrityStore): void {
  if (store.staleTimer) {
    clearTimeout(store.staleTimer);
    store.staleTimer = null;
  }
  if (!store.detachTriggers || store.state.checkedAt === null || store.state.sessionExpired) {
    return;
  }
  const now = Date.now();
  // A clock that jumped backwards leaves `checkedAt` (and the last attempt) in
  // the future. Scheduling from them waited out the whole jump — hours with no
  // revalidation — while entitlementFreshness already reads such a snapshot as
  // stale. Clamped to now, the timer fires at the retry floor and the check
  // re-stamps the snapshot on the current clock.
  const dueAt = store.state.checkedAt > now ? now : store.state.checkedAt + ENTITLEMENT_MAX_AGE_MS;
  const attemptedAt = store.lastAttemptAt === null ? null : Math.min(store.lastAttemptAt, now);
  const retryFloor =
    attemptedAt === null ? dueAt : attemptedAt + ENTITLEMENT_REVALIDATE_MIN_INTERVAL_MS;
  let delay = Math.max(dueAt, retryFloor) - now;
  if (delay <= 0) delay = STALE_RETRY_FLOOR_MS;
  store.staleTimer = setTimeout(() => {
    store.staleTimer = null;
    void revalidateSession(store, 'idle').finally(() => scheduleStaleTimer(store));
  }, delay);
}

/** Records that entitlements were just fetched successfully. */
export function markEntitlementsChecked(runtime: AppRuntime, now = Date.now()): void {
  const store = integrityStore(runtime);
  store.hasAccount = true;
  store.mismatchFromUserId = null;
  emit(store, { checkedAt: now, sessionExpired: false, accountChanged: false });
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
function forgetAccount(store: SessionIntegrityStore): void {
  store.hasAccount = false;
  store.markedMe = null;
  store.lastAttemptAt = null;
  emit(store, { checkedAt: null, sessionExpired: false });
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
async function runRevalidation(store: SessionIntegrityStore): Promise<void> {
  const registration = store.currentRegistration;
  if (!registration) return;
  store.lastAttemptAt = Date.now();
  emit(store, { revalidating: true });
  try {
    const me = await platformFetchResult<{ id?: string; is_anonymous?: boolean }>('/api/auth/me');
    if (
      store.currentRegistration?.refresh !== registration.refresh ||
      store.currentRegistration.userId !== registration.userId ||
      store.currentRegistration.identityEpoch !== registration.identityEpoch
    )
      return;
    if (me.ok) {
      const signedIn = !!me.data?.id && me.data.is_anonymous !== true;
      if (!signedIn) {
        // Every other tab is rendering the same dead session; they re-verify
        // for themselves rather than trusting anything this one claims.
        emit(store, { sessionExpired: true, accountChanged: false });
        publishAuthChanged(store.runtime);
        return;
      }
      if (registration.userId && me.data?.id !== registration.userId) {
        store.mismatchFromUserId = registration.userId;
        emit(store, { checkedAt: null, sessionExpired: false, accountChanged: true });
        publishAuthChanged(store.runtime);
        await registration.refreshProfile?.();
        return;
      }
      if (store.state.accountChanged) {
        store.mismatchFromUserId = null;
        emit(store, { accountChanged: false });
      }
      emit(store, { sessionExpired: false });
    } else if (me.status === 401 || (me.status === 403 && me.error === 'account suspended')) {
      emit(store, { sessionExpired: true, accountChanged: false });
      publishAuthChanged(store.runtime);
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
    await Promise.all([registration.refresh(), refreshTokens(undefined, store.runtime)]);
  } finally {
    emit(store, { revalidating: false });
    if (store.queuedUnauthorized) {
      store.queuedUnauthorized = false;
      void runRevalidation(store);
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
async function revalidateSession(
  store: SessionIntegrityStore,
  trigger: RevalidationTrigger = 'idle',
): Promise<void> {
  // A first billing fetch can fail before there is a snapshot to age. Manual
  // retry still needs to verify the signed-in identity before refetching it.
  if (!store.hasAccount && !(trigger === 'manual' && store.currentRegistration?.userId)) return;
  if (store.state.revalidating) {
    // The in-flight check already has a `/api/auth/me` request out — a
    // redundant fetch would race it. But an `unauthorized` trigger is new
    // evidence the in-flight check did not have, so run once more right after
    // it resolves instead of letting it vanish, same as if it had arrived a
    // moment later.
    if (trigger === 'unauthorized') store.queuedUnauthorized = true;
    return;
  }
  const now = Date.now();
  const freshness = entitlementFreshness({
    checkedAt: store.state.checkedAt,
    now,
    sessionExpired: store.state.sessionExpired,
  });
  // A refusal is evidence the snapshot may be wrong regardless of its age, so
  // skip the age check but keep the min-interval guard against repeated requests.
  const effectiveFreshness =
    trigger === 'unauthorized' && freshness === 'fresh' ? 'stale' : freshness;
  if (
    trigger !== 'manual' &&
    !shouldRevalidate({
      freshness: effectiveFreshness,
      lastAttemptAt: store.lastAttemptAt,
      now,
      inflight: store.state.revalidating,
    })
  ) {
    return;
  }
  await runRevalidation(store);
}

function installTriggers(store: SessionIntegrityStore): void {
  if (store.detachTriggers || typeof window === 'undefined') return;
  const onVisibility = (): void => {
    if (document.visibilityState === 'visible') void revalidateSession(store);
  };
  const onOnline = (): void => void revalidateSession(store);
  const offUnauthorized = subscribeSessionUnauthorized(
    () => void revalidateSession(store, 'unauthorized'),
  );
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('online', onOnline);
  store.detachTriggers = () => {
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('online', onOnline);
    offUnauthorized();
    store.detachTriggers = null;
    if (store.staleTimer) {
      clearTimeout(store.staleTimer);
      store.staleTimer = null;
    }
  };
  // A snapshot may already exist (another gate mounted earlier, or this is a
  // re-mount) — start the clock now rather than waiting for the next `emit`.
  scheduleStaleTimer(store);
}

function subscribe(store: SessionIntegrityStore, listener: () => void): () => void {
  store.listeners.add(listener);
  installTriggers(store);
  return () => {
    store.listeners.delete(listener);
    if (store.listeners.size === 0) store.detachTriggers?.();
  };
}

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
 * Subscribes a gate to the shared verdict and keeps the runtime wired to the
 * live entitlements provider. Safe without a provider (returns `unknown`
 * freshness and trusts the snapshot, matching the no-backend build).
 */
export function useSessionIntegrity(): SessionIntegrity {
  const runtime = useAppRuntime();
  const store = integrityStore(runtime);
  const sub = useCallback((listener: () => void) => subscribe(store, listener), [store]);
  const getSnapshot = useCallback(() => store.state, [store]);
  const snapshot = useSyncExternalStore(sub, getSnapshot, getSnapshot);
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
    store.refreshRegistrations.add(registration);
    store.currentRegistration = registration;
    return () => {
      store.refreshRegistrations.delete(registration);
      store.currentRegistration = null;
      for (const remaining of store.refreshRegistrations) store.currentRegistration = remaining;
    };
  }, [store, sharedRefresh, userId, identityEpoch, refreshProfile]);

  useEffect(() => {
    if (
      snapshot.accountChanged &&
      store.mismatchFromUserId &&
      userId !== store.mismatchFromUserId
    ) {
      store.mismatchFromUserId = null;
      emit(store, { accountChanged: false });
    }
  }, [store, snapshot.accountChanged, userId]);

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
      if (hasProvider && !store.state.sessionExpired) forgetAccount(store);
      return;
    }
    if (store.state.accountChanged) return;
    if (sharedMe === store.markedMe) return;
    store.markedMe = sharedMe;
    markEntitlementsChecked(runtime);
  }, [runtime, store, sharedMe, hasProvider]);

  const freshness = entitlementFreshness({
    checkedAt: snapshot.checkedAt,
    now: Date.now(),
    sessionExpired: snapshot.sessionExpired,
  });

  const revalidate = useCallback(() => void revalidateSession(store, 'manual'), [store]);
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

/** Test helper — clears runtime integrity state, triggers and the registered refresher. */
export function resetSessionIntegrityForTests(runtime: AppRuntime): void {
  const store = integrityStore(runtime);
  store.state = { ...FRESH_STATE };
  store.lastAttemptAt = null;
  store.currentRegistration = null;
  store.refreshRegistrations.clear();
  store.mismatchFromUserId = null;
  store.hasAccount = false;
  store.markedMe = null;
  store.queuedUnauthorized = false;
  store.detachTriggers?.();
  store.listeners.clear();
  if (store.staleTimer) {
    clearTimeout(store.staleTimer);
    store.staleTimer = null;
  }
}
