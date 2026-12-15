/**
 * Observable outcome of the last server sync push.
 *
 * Before this existed, `doPush` handled a failure by setting `dirty = true` and nothing
 * else — no log, no callback, no UI. Every failure mode was completely silent, while the
 * studio told the learner their work was "queued for account sync". A non-retryable 400
 * meant that claim was simply false, and the edit was lost on tab close.
 *
 * Deliberately a module-level singleton (not React state): the sync engines are
 * singletons themselves and a store's synchronous `save` must be able to report into
 * this without reaching for context. Status is tracked per store; readers get the
 * worst-health-wins aggregate.
 */

type SyncHealth =
  | 'idle' // nothing pushed yet this session
  | 'synced' // last push acknowledged by the server
  | 'pending' // local changes not yet acknowledged (retrying, or debounced)
  | 'error' // last push failed and will NOT be retried automatically
  | 'signed-out'; // the server rejected our session; sync is paused

export interface SyncStatus {
  health: SyncHealth;
  /** HTTP status of the last failure, 0 for a network error. */
  status: number;
  /** Machine-readable failure code from syncResult (e.g. `bad_request`). */
  code: string;
}

const INITIAL: SyncStatus = { health: 'idle', status: 0, code: '' };

/** Fallback store id for callers outside the sync engines. */
const DEFAULT_STORE = 'default';

/**
 * Six engines share this module. A single slot meant the last writer won, so one
 * store's healthy push erased another store's permanent failure and the UI went
 * back to claiming everything was saved. Keep them apart and derive the answer.
 */
const byStore = new Map<string, SyncStatus>();
const listeners = new Set<(value: SyncStatus) => void>();
const storeListeners = new Map<string, Set<() => void>>();

/** Worst health wins the aggregate: a single unrecoverable store is the headline. */
const SEVERITY: Record<SyncHealth, number> = {
  idle: 0,
  synced: 1,
  pending: 2,
  'signed-out': 3,
  error: 4,
};

let aggregate: SyncStatus = INITIAL;

function sameStatus(a: SyncStatus, b: SyncStatus): boolean {
  return a.health === b.health && a.status === b.status && a.code === b.code;
}

function recompute(): void {
  let worst = INITIAL;
  for (const status of byStore.values()) {
    if (SEVERITY[status.health] > SEVERITY[worst.health]) worst = status;
  }
  if (sameStatus(aggregate, worst)) return;
  // Cached, not rebuilt per call: `getSyncStatus` is a useSyncExternalStore
  // snapshot and a fresh object every read would loop the render.
  aggregate = worst;
  for (const listener of listeners) listener(aggregate);
}

/** Worst-health-wins across every synced store. */
export function getSyncStatus(): SyncStatus {
  return aggregate;
}

/** Status of one store, or `idle` when it has not pushed yet. */
export function getSyncStatusFor(store: string): SyncStatus {
  return byStore.get(store) ?? INITIAL;
}

export function setSyncStatus(next: SyncStatus, store: string = DEFAULT_STORE): void {
  const previous = byStore.get(store);
  if (previous && sameStatus(previous, next)) return;
  byStore.set(store, next);
  recompute();
  for (const listener of storeListeners.get(store) ?? []) listener();
}

export function subscribeSyncStatus(listener: (value: SyncStatus) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Store-level changes are observable even while another store owns the aggregate. */
export function subscribeSyncStatusFor(store: string, listener: () => void): () => void {
  const subscriptions = storeListeners.get(store) ?? new Set<() => void>();
  subscriptions.add(listener);
  storeListeners.set(store, subscriptions);
  return () => {
    subscriptions.delete(listener);
    if (subscriptions.size === 0) storeListeners.delete(store);
  };
}

/** Reset one store's status, or every store when no store is given. */
export function resetSyncStatus(store?: string): void {
  const changed = store === undefined ? [...byStore.keys()] : byStore.has(store) ? [store] : [];
  if (store === undefined) byStore.clear();
  else byStore.delete(store);
  recompute();
  for (const key of changed) {
    for (const listener of storeListeners.get(key) ?? []) listener();
  }
}

/** True when unacknowledged local work exists — i.e. "saved here, not on your account". */
export function syncHasUnsavedWork(value: SyncStatus = aggregate): boolean {
  return value.health === 'pending' || value.health === 'error' || value.health === 'signed-out';
}
