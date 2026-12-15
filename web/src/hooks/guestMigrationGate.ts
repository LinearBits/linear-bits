/**
 * Serializes guest→account product migration with learning-store hydrate so the
 * two effects in useGuestDataSync / useLearningSync don't diverge on failure.
 *
 * Also tracks in-flight / completed migrations at module scope so React Strict
 * Mode remounts (which reset component refs) cannot double-create server rows.
 */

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

let gate: Gate | null = null;
const completedUserIds = new Set<string>();
const pendingEntitlementRetry = new Set<string>();
let inFlight: { userId: string; promise: Promise<void> } | null = null;
/**
 * Which migrations still owe the account a retry. Plans/résumés and learning
 * state migrate independently, so one finishing must not clear the other's
 * banner.
 */
export type GuestMigrationRetrySource = 'products' | 'plans' | 'learning';
const retrySources = new Set<GuestMigrationRetrySource>();
const retryListeners = new Set<() => void>();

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
const entitlementsWaitFor = new Set<string>();

export function markGuestMigrationEntitlementsWait(userId: string): void {
  entitlementsWaitFor.add(userId);
}

export function clearGuestMigrationEntitlementsWait(userId: string): void {
  entitlementsWaitFor.delete(userId);
}

function isGuestMigrationEntitlementsWait(userId: string): boolean {
  return entitlementsWaitFor.has(userId);
}

/** @internal test-only */
export function isGuestMigrationEntitlementsWaitForTests(userId: string): boolean {
  return isGuestMigrationEntitlementsWait(userId);
}

function notifyGuestMigrationRetry(): void {
  for (const listener of retryListeners) listener();
}

export function markGuestMigrationRetry(source: GuestMigrationRetrySource): void {
  if (retrySources.has(source)) return;
  retrySources.add(source);
  notifyGuestMigrationRetry();
}

/** Clear one migration's pending retry, or — on sign-out — every one. */
export function clearGuestMigrationRetry(source?: GuestMigrationRetrySource): void {
  const had = retrySources.size;
  if (source) retrySources.delete(source);
  else retrySources.clear();
  if (retrySources.size !== had) notifyGuestMigrationRetry();
}

export function isGuestMigrationRetryPending(): boolean {
  return retrySources.size > 0;
}

export function subscribeGuestMigrationRetry(listener: () => void): () => void {
  retryListeners.add(listener);
  return () => {
    retryListeners.delete(listener);
  };
}

export function armGuestMigrationGate(userId: string): void {
  if (gate?.userId === userId && !gate.settled) return;
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  gate = { userId, promise, resolve, settled: false };
}

export function completeGuestMigrationGate(userId: string): void {
  if (!gate || gate.userId !== userId || gate.settled) return;
  gate.settled = true;
  gate.resolve();
}

/** True when guest product migration already finished for this user (survives remount). */
export function isGuestMigrationDone(userId: string): boolean {
  return completedUserIds.has(userId);
}

/** True when migration ran but skipped plans/resumes waiting for billing catalog. */
export function isGuestMigrationPendingEntitlements(userId: string): boolean {
  return pendingEntitlementRetry.has(userId);
}

export function markGuestMigrationDone(userId: string): void {
  completedUserIds.add(userId);
  pendingEntitlementRetry.delete(userId);
  entitlementsWaitFor.delete(userId);
  completeGuestMigrationGate(userId);
}

/**
 * Run guest migration at most once per userId (until marked retry). Concurrent /
 * Strict Mode remounts share the same in-flight promise instead of double-creating.
 */
export function runGuestMigrationOnce(
  userId: string,
  work: () => Promise<GuestMigrationOutcome>,
): Promise<void> {
  if (completedUserIds.has(userId) && !pendingEntitlementRetry.has(userId)) {
    completeGuestMigrationGate(userId);
    return Promise.resolve();
  }
  if (inFlight?.userId === userId) return inFlight.promise;

  // Real work is starting: the `inFlight` branch above now covers the wait
  // with the same 60s grace, so the flag has done its job.
  entitlementsWaitFor.delete(userId);
  armGuestMigrationGate(userId);
  let resolvePromise!: () => void;
  let rejectPromise!: (err: unknown) => void;
  const promise = new Promise<void>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });
  inFlight = { userId, promise };
  void (async () => {
    try {
      const outcome = await work();
      if (outcome === 'done') {
        completedUserIds.add(userId);
        pendingEntitlementRetry.delete(userId);
      } else {
        completedUserIds.delete(userId);
        pendingEntitlementRetry.add(userId);
      }
      resolvePromise();
    } catch (err) {
      rejectPromise(err);
    } finally {
      // Always unblock learning hydrate — even when plans/resumes will retry later.
      completeGuestMigrationGate(userId);
      if (inFlight?.promise === promise) inFlight = null;
    }
  })();
  return promise;
}

/** Clear completed/in-flight state on sign-out so the next guest→auth can migrate. */
export function clearGuestMigrationDone(userId?: string): void {
  if (userId) {
    completedUserIds.delete(userId);
    pendingEntitlementRetry.delete(userId);
    entitlementsWaitFor.delete(userId);
  } else {
    completedUserIds.clear();
    pendingEntitlementRetry.clear();
    entitlementsWaitFor.clear();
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
export async function waitForGuestMigrationGate(userId: string, timeoutMs = 5_000): Promise<void> {
  if (completedUserIds.has(userId) && !pendingEntitlementRetry.has(userId)) {
    return;
  }
  // Entitlement retry still completed the gate once — do not block learning hydrate.
  if (pendingEntitlementRetry.has(userId) && (!gate || gate.settled || gate.userId !== userId)) {
    return;
  }
  // A live import is the only thing hydrate must not outrun. Wait on it first
  // — never race the short timeout against work that is actually running.
  const running = inFlight?.userId === userId ? inFlight : null;
  if (running) {
    await raceTimeout(
      running.promise.catch(() => undefined),
      IN_FLIGHT_GRACE_MS,
    );
    return;
  }
  if (!gate || gate.userId !== userId || gate.settled) return;
  const watchedGate = gate;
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
    const started = inFlight?.userId === userId ? inFlight : null;
    if (started) {
      await raceTimeout(
        started.promise.catch(() => undefined),
        IN_FLIGHT_GRACE_MS,
      );
      return;
    }
    const elapsed = Date.now() - startedAt;
    const bound = isGuestMigrationEntitlementsWait(userId) ? IN_FLIGHT_GRACE_MS : timeoutMs;
    if (elapsed >= bound) return;
    await raceTimeout(watchedGate.promise, Math.min(GATE_POLL_INTERVAL_MS, bound - elapsed));
  }
}

/** Test helper — clears any in-flight gate. */
export function resetGuestMigrationGate(): void {
  if (gate && !gate.settled) gate.resolve();
  gate = null;
  completedUserIds.clear();
  pendingEntitlementRetry.clear();
  entitlementsWaitFor.clear();
  inFlight = null;
  retrySources.clear();
  resetPendingGuestMigrationForTests();
}
