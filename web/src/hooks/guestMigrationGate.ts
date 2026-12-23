/**
 * Serializes guest→account product migration with learning-store hydrate so the
 * two effects in useGuestDataSync / useLearningSync don't diverge on failure.
 *
 * Also tracks in-flight / completed migrations on `AppRuntime` so React Strict
 * Mode remounts (which reset component refs) cannot double-create server rows.
 */

import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  consumePendingGuestMigration,
  guestSignInsFromThisPage,
  markPendingGuestMigration,
  resetPendingGuestMigrationForTests,
} from './pendingGuestMigration';

export { consumePendingGuestMigration, guestSignInsFromThisPage, markPendingGuestMigration };

type Gate = {
  userId: string;
  promise: Promise<void>;
  resolve: () => void;
  settled: boolean;
};

export type GuestMigrationOutcome = 'done' | 'retry';

/**
 * Which migrations still owe the account a retry. Plans/résumés and learning
 * state migrate independently, so one finishing must not clear the other's
 * banner.
 */
export type GuestMigrationRetrySource = 'products' | 'plans' | 'learning';

interface GuestMigrationGateState {
  gate: Gate | null;
  completedUserIds: Set<string>;
  pendingEntitlementRetry: Set<string>;
  inFlight: { userId: string; promise: Promise<void> } | null;
  retrySources: Set<GuestMigrationRetrySource>;
  retryListeners: Set<() => void>;
  /**
   * `useGuestDataSync` calls `ensureCatalog()` and returns without arming
   * anything while `entitlementsLoading` is true — `runGuestMigrationOnce`
   * (and the `armGuestMigrationGate` it implies) only happens once that
   * settles. Marking here lets `waitForGuestMigrationGate` tell "migration is
   * genuinely expected but blocked on a catalog fetch" apart from "nobody is
   * ever going to complete this gate", so it can extend its wait instead of
   * racing a flat short timeout that can expire before the catalog fetch even
   * starts. See Learn infra flaw audit item 9.
   */
  entitlementsWaitFor: Set<string>;
}

const GUEST_MIGRATION_GATE_TOKEN = createRuntimeToken<GuestMigrationGateState>(
  'hooks/guestMigrationGate',
);

function gateState(runtime: AppRuntime): GuestMigrationGateState {
  return runtime.get(GUEST_MIGRATION_GATE_TOKEN, () => ({
    gate: null,
    completedUserIds: new Set(),
    pendingEntitlementRetry: new Set(),
    inFlight: null,
    retrySources: new Set(),
    retryListeners: new Set(),
    entitlementsWaitFor: new Set(),
  }));
}

export function markGuestMigrationEntitlementsWait(
  userId: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  gateState(runtime).entitlementsWaitFor.add(userId);
}

export function clearGuestMigrationEntitlementsWait(
  userId: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  gateState(runtime).entitlementsWaitFor.delete(userId);
}

/** @internal test-only */
export function isGuestMigrationEntitlementsWaitForTests(
  userId: string,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return gateState(runtime).entitlementsWaitFor.has(userId);
}

function notifyGuestMigrationRetry(state: GuestMigrationGateState): void {
  for (const listener of state.retryListeners) listener();
}

export function markGuestMigrationRetry(
  source: GuestMigrationRetrySource,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = gateState(runtime);
  if (state.retrySources.has(source)) return;
  state.retrySources.add(source);
  notifyGuestMigrationRetry(state);
}

/** Clear one migration's pending retry, or — on sign-out — every one. */
export function clearGuestMigrationRetry(
  source?: GuestMigrationRetrySource,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = gateState(runtime);
  const had = state.retrySources.size;
  if (source) state.retrySources.delete(source);
  else state.retrySources.clear();
  if (state.retrySources.size !== had) notifyGuestMigrationRetry(state);
}

export function isGuestMigrationRetryPending(runtime: AppRuntime = currentAppRuntime()): boolean {
  return gateState(runtime).retrySources.size > 0;
}

export function subscribeGuestMigrationRetry(
  listener: () => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  const state = gateState(runtime);
  state.retryListeners.add(listener);
  return () => {
    state.retryListeners.delete(listener);
  };
}

export function armGuestMigrationGate(
  userId: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = gateState(runtime);
  if (state.gate?.userId === userId && !state.gate.settled) return;
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  state.gate = { userId, promise, resolve, settled: false };
}

export function completeGuestMigrationGate(
  userId: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = gateState(runtime);
  if (!state.gate || state.gate.userId !== userId || state.gate.settled) return;
  state.gate.settled = true;
  state.gate.resolve();
}

/** True when guest product migration already finished for this user (survives remount). */
export function isGuestMigrationDone(
  userId: string,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return gateState(runtime).completedUserIds.has(userId);
}

/** True when migration ran but skipped plans/resumes waiting for billing catalog. */
export function isGuestMigrationPendingEntitlements(
  userId: string,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return gateState(runtime).pendingEntitlementRetry.has(userId);
}

export function markGuestMigrationDone(
  userId: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = gateState(runtime);
  state.completedUserIds.add(userId);
  state.pendingEntitlementRetry.delete(userId);
  state.entitlementsWaitFor.delete(userId);
  completeGuestMigrationGate(userId, runtime);
}

/**
 * Run guest migration at most once per userId (until marked retry). Concurrent /
 * Strict Mode remounts share the same in-flight promise instead of double-creating.
 */
export function runGuestMigrationOnce(
  userId: string,
  work: () => Promise<GuestMigrationOutcome>,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<void> {
  const state = gateState(runtime);
  if (state.completedUserIds.has(userId) && !state.pendingEntitlementRetry.has(userId)) {
    completeGuestMigrationGate(userId, runtime);
    return Promise.resolve();
  }
  if (state.inFlight?.userId === userId) return state.inFlight.promise;

  // Real work is starting: the `inFlight` branch above now covers the wait
  // with the same 60s grace, so the flag has done its job.
  state.entitlementsWaitFor.delete(userId);
  armGuestMigrationGate(userId, runtime);
  let resolvePromise!: () => void;
  let rejectPromise!: (err: unknown) => void;
  const promise = new Promise<void>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });
  state.inFlight = { userId, promise };
  void (async () => {
    try {
      const outcome = await work();
      if (outcome === 'done') {
        state.completedUserIds.add(userId);
        state.pendingEntitlementRetry.delete(userId);
      } else {
        state.completedUserIds.delete(userId);
        state.pendingEntitlementRetry.add(userId);
      }
      resolvePromise();
    } catch (err) {
      rejectPromise(err);
    } finally {
      // Always unblock learning hydrate — even when plans/resumes will retry later.
      completeGuestMigrationGate(userId, runtime);
      if (state.inFlight?.promise === promise) state.inFlight = null;
    }
  })();
  return promise;
}

/** Clear completed/in-flight state on sign-out so the next guest→auth can migrate. */
export function clearGuestMigrationDone(
  userId?: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = gateState(runtime);
  if (userId) {
    state.completedUserIds.delete(userId);
    state.pendingEntitlementRetry.delete(userId);
    state.entitlementsWaitFor.delete(userId);
  } else {
    state.completedUserIds.clear();
    state.pendingEntitlementRetry.clear();
    state.entitlementsWaitFor.clear();
  }
}

/** Resolve with `promise` or after `ms`, whichever is first, without leaving the timer armed. */
async function raceTimeout(promise: Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      promise,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Upper bound on how long a wait may be extended for a migration that is really
 * running. The short timeout exists for a gate nobody ever completes; a slow but
 * live migration should not be abandoned, or learning hydrate reads a
 * half-migrated account and then writes that partial state back.
 */
const IN_FLIGHT_GRACE_MS = 60_000;

/**
 * How often the short-timeout wait below re-checks whether entitlements are
 * still loading. Small enough that the extension kicks in well inside the
 * original 5s window in the common case; see item 9's comment above.
 */
const GATE_POLL_INTERVAL_MS = 200;

/** Resolves when guest migration finishes for this user, or after `timeoutMs`. */
export async function waitForGuestMigrationGate(
  userId: string,
  timeoutMs = 5_000,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<void> {
  const state = gateState(runtime);
  if (state.completedUserIds.has(userId) && !state.pendingEntitlementRetry.has(userId)) {
    return;
  }
  // Entitlement retry still completed the gate once — do not block learning hydrate.
  if (
    state.pendingEntitlementRetry.has(userId) &&
    (!state.gate || state.gate.settled || state.gate.userId !== userId)
  ) {
    return;
  }
  // A live import is the only thing hydrate must not outrun. Wait on it first
  // — never race the short timeout against work that is actually running.
  const running = state.inFlight?.userId === userId ? state.inFlight : null;
  if (running) {
    await raceTimeout(
      running.promise.catch(() => undefined),
      IN_FLIGHT_GRACE_MS,
    );
    return;
  }
  if (!state.gate || state.gate.userId !== userId || state.gate.settled) return;
  const watchedGate = state.gate;
  const startedAt = Date.now();
  // Polling (instead of one flat `sleep(timeoutMs)`) is what lets this notice
  // `markGuestMigrationEntitlementsWait` even though `useGuestDataSync`'s own
  // effect — the one that would call it — runs strictly after this one's
  // synchronous prefix in `ProductSyncHooks`, so the flag cannot be visible
  // yet at the moment a single race would be constructed. Ordinary short
  // custom timeouts (tests) still resolve at their exact bound, since the
  // per-iteration sleep is capped at whatever time remains, not the full poll
  // interval. See Learn infra flaw audit item 9.
  while (!watchedGate.settled) {
    // The entitlements wait ends by starting the import (which clears the flag);
    // from then on the short bound below would release hydrate mid-import.
    const started = state.inFlight?.userId === userId ? state.inFlight : null;
    if (started) {
      await raceTimeout(
        started.promise.catch(() => undefined),
        IN_FLIGHT_GRACE_MS,
      );
      return;
    }
    const elapsed = Date.now() - startedAt;
    const bound = state.entitlementsWaitFor.has(userId) ? IN_FLIGHT_GRACE_MS : timeoutMs;
    if (elapsed >= bound) return;
    await raceTimeout(watchedGate.promise, Math.min(GATE_POLL_INTERVAL_MS, bound - elapsed));
  }
}

/** Test helper — clears any in-flight gate. */
export function resetGuestMigrationGate(runtime: AppRuntime = currentAppRuntime()): void {
  if (runtime) {
    const state = gateState(runtime);
    if (state.gate && !state.gate.settled) state.gate.resolve();
    state.gate = null;
    state.completedUserIds.clear();
    state.pendingEntitlementRetry.clear();
    state.entitlementsWaitFor.clear();
    state.inFlight = null;
    state.retrySources.clear();
  }
  resetPendingGuestMigrationForTests(runtime);
}
