import { useSyncExternalStore } from 'react';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
import { fetchRunQuota, type RunQuotaState } from '@/platform/api/runQuotaApi';
import type { UsagePeriod } from '@/platform/api/usageLimitApi';
import { createRefillTimer, refillTimeIsFuture } from './refillTimer';

/**
 * One shared daily run allowance for the whole app.
 *
 * The Run button, the lock banner, the dashboard card and the header all need
 * the same number, and a per-consumer fetch would be a request storm on every
 * route change. The state lives here and consumers subscribe. Keyed by account
 * so a sign-out never shows the previous learner's runs.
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

let snapshot: RunQuotaSnapshot = IDLE;
let inflight: { key: string; profileId: string; promise: Promise<void> } | null = null;
// Bumped by every account change and forced refresh; a response is applied only
// while its generation is current, so a slow reply cannot repopulate an
// allowance after sign-out.
let generation = 0;
const listeners = new Set<() => void>();
const refill = createRefillTimer(() => refreshRunQuota());

function scheduleRefill(): void {
  const state = snapshot.status === 'ready' && snapshot.accountKey ? snapshot.state : null;
  refill.schedule(state && !state.unlimited ? state.resets_at : null);
}

registerAccountSessionReset(() => {
  generation += 1;
  inflight = null;
  refill.reset();
  setSnapshot(IDLE);
});

function emit(): void {
  for (const listener of listeners) listener();
}

function setSnapshot(next: RunQuotaSnapshot): void {
  if (
    snapshot.accountKey === next.accountKey &&
    snapshot.profileId === next.profileId &&
    snapshot.status === next.status &&
    snapshot.state === next.state &&
    snapshot.accountMismatch === next.accountMismatch
  )
    return;
  snapshot = next;
  scheduleRefill();
  emit();
}

export function getRunQuotaSnapshot(): RunQuotaSnapshot {
  return snapshot;
}

function subscribeRunQuota(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRunQuotaStore(
  accountKey: string | null,
  profileId: string | null,
): RunQuotaSnapshot {
  const current = useSyncExternalStore(subscribeRunQuota, getRunQuotaSnapshot, getRunQuotaSnapshot);
  return accountKey &&
    profileId &&
    current.accountKey === accountKey &&
    current.profileId === profileId
    ? current
    : IDLE;
}

async function load(accountKey: string, profileId: string, forGeneration: number): Promise<void> {
  const sameAccount = snapshot.accountKey === accountKey && snapshot.profileId === profileId;
  setSnapshot({
    accountKey,
    profileId,
    status: 'loading',
    state: sameAccount ? snapshot.state : null,
    accountMismatch: sameAccount ? snapshot.accountMismatch : false,
  });
  const res = await fetchRunQuota(profileId);
  if (forGeneration !== generation) return;
  if (!res.ok) {
    if (res.status === 412) {
      setSnapshot({ accountKey, profileId, status: 'error', state: null, accountMismatch: true });
      return;
    }
    // 402: this plan has no allowance in the catalog. Not an outage, and not
    // "zero left": the Pro prompt is the right answer, so say so distinctly.
    if (res.status === 402) {
      setSnapshot({ accountKey, profileId, status: 'none', state: null, accountMismatch: false });
      return;
    }
    // A later read can fail after a run already painted the server's figure;
    // keep that rather than dropping to an error state mid-session.
    const stillSameAccount = snapshot.accountKey === accountKey && snapshot.profileId === profileId;
    const prior = stillSameAccount ? snapshot.state : null;
    const kept = prior && refillTimeIsFuture(prior.resets_at) ? prior : null;
    setSnapshot({
      accountKey,
      profileId,
      status: kept ? 'ready' : 'error',
      state: kept,
      accountMismatch: snapshot.accountMismatch,
    });
    return;
  }
  if (!res.data) {
    setSnapshot({ accountKey, profileId, status: 'error', state: null, accountMismatch: false });
    return;
  }
  setSnapshot({ accountKey, profileId, status: 'ready', state: res.data, accountMismatch: false });
}

function start(accountKey: string, profileId: string): Promise<void> {
  if (inflight?.key === accountKey && inflight.profileId === profileId) return inflight.promise;
  const forGeneration = generation;
  const promise = load(accountKey, profileId, forGeneration).finally(() => {
    if (
      inflight?.key === accountKey &&
      inflight.profileId === profileId &&
      forGeneration === generation
    )
      inflight = null;
  });
  inflight = { key: accountKey, profileId, promise };
  return promise;
}

/** Loads the allowance for accountKey if it is not already loaded. */
export function ensureRunQuota(accountKey: string | null, profileId: string | null): void {
  if (!accountKey || !profileId) {
    refill.reset();
    if (snapshot !== IDLE) {
      generation += 1;
      inflight = null;
      setSnapshot(IDLE);
    }
    return;
  }
  if (snapshot.accountKey !== accountKey || snapshot.profileId !== profileId) {
    refill.reset();
  }
  if (
    (snapshot.accountKey === accountKey &&
      snapshot.profileId === profileId &&
      snapshot.status !== 'idle' &&
      snapshot.status !== 'error') ||
    (inflight?.key === accountKey && inflight.profileId === profileId)
  )
    return;
  generation += 1;
  void start(accountKey, profileId);
}

export function refreshRunQuota(): Promise<void> {
  const key = snapshot.accountKey;
  const profileId = snapshot.profileId;
  if (!key || !profileId) return Promise.resolve();
  generation += 1;
  inflight = null;
  return start(key, profileId);
}

/**
 * Paints the allowance a run-token response (or a 402) just reported, so the
 * Run button moves in the same frame as the run. A run is spent by
 * POST /api/learning/run-token, which never passes through this store.
 */
export function noteRunQuota(
  quota: { limit: number; remaining: number; resetsAt: string; period?: string },
  expectedAccountKey: string | null,
): void {
  if (
    !snapshot.accountKey ||
    snapshot.accountKey !== expectedAccountKey ||
    snapshot.accountMismatch
  )
    return;
  const state = snapshot.state;
  if (state?.unlimited) return;
  generation += 1;
  inflight = null;
  setSnapshot({
    ...snapshot,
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

/** Test-only: forget everything. */
export function resetRunQuotaStoreForTests(): void {
  generation += 1;
  inflight = null;
  snapshot = IDLE;
  refill.reset();
  emit();
}
