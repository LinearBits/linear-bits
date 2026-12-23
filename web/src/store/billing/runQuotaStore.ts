import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
import { fetchRunQuota, type RunQuotaState } from '@/platform/api/runQuotaApi';
import type { UsagePeriod } from '@/platform/api/usageLimitApi';
import { createRefillTimer, refillTimeIsFuture, type RefillTimer } from './refillTimer';

/**
 * One shared daily run allowance for the whole app.
 *
 * The Run button, the lock banner, the dashboard card and the header all need
 * the same number, and a per-consumer fetch would be a request storm on every
 * route change. The state lives on `AppRuntime` and consumers subscribe. Keyed
 * by account so a sign-out never shows the previous learner's runs.
 *
 * `none` is the answer for a signed-in member whose plan has no allowance in
 * the catalog (a 402 from the server): there is nothing to count, and the
 * plain Pro prompt stands.
 */

type RunQuotaStatus = 'idle' | 'loading' | 'ready' | 'none' | 'error';

export interface RunQuotaSnapshot {
  accountKey: string | null;
  profileId: string | null;
  status: RunQuotaStatus;
  /** Null until the first successful load, or after an account change. */
  state: RunQuotaState | null;
  accountMismatch: boolean;
}

const IDLE: RunQuotaSnapshot = {
  accountKey: null,
  profileId: null,
  status: 'idle',
  state: null,
  accountMismatch: false,
};

interface RunQuotaStoreRecord {
  snapshot: RunQuotaSnapshot;
  inflight: { key: string; profileId: string; promise: Promise<void> } | null;
  // Bumped by every account change and forced refresh; a response is applied only
  // while its generation is current, so a slow reply cannot repopulate an
  // allowance after sign-out.
  generation: number;
  readonly listeners: Set<() => void>;
  readonly refill: RefillTimer;
}

const RUN_QUOTA_STORE_TOKEN = createRuntimeToken<RunQuotaStoreRecord>('store/billing/runQuota');

function emit(record: RunQuotaStoreRecord): void {
  for (const listener of [...record.listeners]) listener();
}

function scheduleRefill(record: RunQuotaStoreRecord): void {
  const state =
    record.snapshot.status === 'ready' && record.snapshot.accountKey ? record.snapshot.state : null;
  record.refill.schedule(state && !state.unlimited ? state.resets_at : null);
}

function setSnapshot(record: RunQuotaStoreRecord, next: RunQuotaSnapshot): void {
  const snap = record.snapshot;
  if (
    snap.accountKey === next.accountKey &&
    snap.profileId === next.profileId &&
    snap.status === next.status &&
    snap.state === next.state &&
    snap.accountMismatch === next.accountMismatch
  )
    return;
  record.snapshot = next;
  scheduleRefill(record);
  emit(record);
}

function recordOf(runtime: AppRuntime): RunQuotaStoreRecord {
  return runtime.get(RUN_QUOTA_STORE_TOKEN, (rt) => {
    const record: RunQuotaStoreRecord = {
      snapshot: IDLE,
      inflight: null,
      generation: 0,
      listeners: new Set(),
      refill: createRefillTimer(() => void refreshRunQuota(rt)),
    };
    const reset = () => {
      record.generation += 1;
      record.inflight = null;
      record.refill.reset();
      setSnapshot(record, IDLE);
    };
    rt.onAccountReset(reset);
    registerAccountSessionReset(reset);
    return record;
  });
}

export function getRunQuotaSnapshot(runtime: AppRuntime = currentAppRuntime()): RunQuotaSnapshot {
  return recordOf(runtime).snapshot;
}

function subscribeRunQuota(runtime: AppRuntime, listener: () => void): () => void {
  const record = recordOf(runtime);
  record.listeners.add(listener);
  return () => {
    record.listeners.delete(listener);
  };
}

export function useRunQuotaStore(
  accountKey: string | null,
  profileId: string | null,
): RunQuotaSnapshot {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeRunQuota(runtime, listener),
    [runtime],
  );
  const read = useCallback(() => getRunQuotaSnapshot(runtime), [runtime]);
  const current = useSyncExternalStore(subscribe, read, read);
  return accountKey &&
    profileId &&
    current.accountKey === accountKey &&
    current.profileId === profileId
    ? current
    : IDLE;
}

async function load(
  record: RunQuotaStoreRecord,
  accountKey: string,
  profileId: string,
  forGeneration: number,
): Promise<void> {
  const sameAccount =
    record.snapshot.accountKey === accountKey && record.snapshot.profileId === profileId;
  setSnapshot(record, {
    accountKey,
    profileId,
    status: 'loading',
    state: sameAccount ? record.snapshot.state : null,
    accountMismatch: sameAccount ? record.snapshot.accountMismatch : false,
  });
  const res = await fetchRunQuota(profileId);
  if (forGeneration !== record.generation) return;
  if (!res.ok) {
    if (res.status === 412) {
      setSnapshot(record, {
        accountKey,
        profileId,
        status: 'error',
        state: null,
        accountMismatch: true,
      });
      return;
    }
    // 402: this plan has no allowance in the catalog. Not an outage, and not
    // "zero left": the Pro prompt is the right answer, so say so distinctly.
    if (res.status === 402) {
      setSnapshot(record, {
        accountKey,
        profileId,
        status: 'none',
        state: null,
        accountMismatch: false,
      });
      return;
    }
    // A later read can fail after a run already painted the server's figure;
    // keep that rather than dropping to an error state mid-session.
    const stillSameAccount =
      record.snapshot.accountKey === accountKey && record.snapshot.profileId === profileId;
    const prior = stillSameAccount ? record.snapshot.state : null;
    const kept = prior && refillTimeIsFuture(prior.resets_at) ? prior : null;
    setSnapshot(record, {
      accountKey,
      profileId,
      status: kept ? 'ready' : 'error',
      state: kept,
      accountMismatch: record.snapshot.accountMismatch,
    });
    return;
  }
  if (!res.data) {
    setSnapshot(record, {
      accountKey,
      profileId,
      status: 'error',
      state: null,
      accountMismatch: false,
    });
    return;
  }
  setSnapshot(record, {
    accountKey,
    profileId,
    status: 'ready',
    state: res.data,
    accountMismatch: false,
  });
}

function start(record: RunQuotaStoreRecord, accountKey: string, profileId: string): Promise<void> {
  if (record.inflight?.key === accountKey && record.inflight.profileId === profileId) {
    return record.inflight.promise;
  }
  const forGeneration = record.generation;
  const promise = load(record, accountKey, profileId, forGeneration).finally(() => {
    if (
      record.inflight?.key === accountKey &&
      record.inflight.profileId === profileId &&
      forGeneration === record.generation
    ) {
      record.inflight = null;
    }
  });
  record.inflight = { key: accountKey, profileId, promise };
  return promise;
}

/** Loads the allowance for accountKey if it is not already loaded. */
export function ensureRunQuota(
  accountKey: string | null,
  profileId: string | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const record = recordOf(runtime);
  if (!accountKey || !profileId) {
    record.refill.reset();
    if (record.snapshot !== IDLE) {
      record.generation += 1;
      record.inflight = null;
      setSnapshot(record, IDLE);
    }
    return;
  }
  if (record.snapshot.accountKey !== accountKey || record.snapshot.profileId !== profileId) {
    record.refill.reset();
  }
  if (
    (record.snapshot.accountKey === accountKey &&
      record.snapshot.profileId === profileId &&
      record.snapshot.status !== 'idle' &&
      record.snapshot.status !== 'error') ||
    (record.inflight?.key === accountKey && record.inflight.profileId === profileId)
  )
    return;
  record.generation += 1;
  void start(record, accountKey, profileId);
}

export function refreshRunQuota(runtime: AppRuntime = currentAppRuntime()): Promise<void> {
  const record = recordOf(runtime);
  const key = record.snapshot.accountKey;
  const profileId = record.snapshot.profileId;
  if (!key || !profileId) return Promise.resolve();
  record.generation += 1;
  record.inflight = null;
  return start(record, key, profileId);
}

/**
 * Paints the allowance a run-token response (or a 402) just reported, so the
 * Run button moves in the same frame as the run. A run is spent by
 * POST /api/learning/run-token, which never passes through this store.
 */
export function noteRunQuota(
  quota: { limit: number; remaining: number; resetsAt: string; period?: string },
  expectedAccountKey: string | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const record = recordOf(runtime);
  const snap = record.snapshot;
  if (!snap.accountKey || snap.accountKey !== expectedAccountKey || snap.accountMismatch) return;
  const state = snap.state;
  if (state?.unlimited) return;
  record.generation += 1;
  record.inflight = null;
  setSnapshot(record, {
    ...snap,
    status: 'ready',
    state: {
      ...state,
      unlimited: false,
      debug_allowed: state?.debug_allowed ?? false,
      limit: quota.limit,
      remaining: quota.remaining,
      resets_at: quota.resetsAt,
      ...(quota.period ? { period: quota.period as UsagePeriod } : {}),
    },
  });
}

/** Test-only: forget everything on the given runtime. */
export function resetRunQuotaStoreForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const record = recordOf(runtime);
  record.generation += 1;
  record.inflight = null;
  record.snapshot = IDLE;
  record.refill.reset();
  emit(record);
}
