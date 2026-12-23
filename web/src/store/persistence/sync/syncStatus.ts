import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

/**
 * Observable outcome of the last server sync push.
 *
 * Before this existed, `doPush` handled a failure by setting `dirty = true` and nothing
 * else — no log, no callback, no UI. Every failure mode was completely silent, while the
 * studio told the learner their work was "queued for account sync". A non-retryable 400
 * meant that claim was simply false, and the edit was lost on tab close.
 *
 * Status is tracked per store inside `AppRuntime`; readers get the worst-health-wins
 * aggregate. Module-level sync engines without a runtime handle dispatch stateless
 * window events that `installSyncStatus(runtime)` applies synchronously.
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

const SET_STATUS_EVENT = 'linearbits:sync-status-set';
const RESET_STATUS_EVENT = 'linearbits:sync-status-reset';

/** Worst health wins the aggregate: a single unrecoverable store is the headline. */
const SEVERITY: Record<SyncHealth, number> = {
  idle: 0,
  synced: 1,
  pending: 2,
  'signed-out': 3,
  error: 4,
};

interface SyncStatusState {
  /**
   * Six engines share this module. A single slot meant the last writer won, so one
   * store's healthy push erased another store's permanent failure and the UI went
   * back to claiming everything was saved. Keep them apart and derive the answer.
   */
  readonly byStore: Map<string, SyncStatus>;
  readonly listeners: Set<(value: SyncStatus) => void>;
  readonly storeListeners: Map<string, Set<() => void>>;
  aggregate: SyncStatus;
  listenersInstalled: boolean;
  listenerController: AbortController | null;
}

const SYNC_STATUS_TOKEN = createRuntimeToken<SyncStatusState>('store/sync/syncStatus');

function sameStatus(a: SyncStatus, b: SyncStatus): boolean {
  return a.health === b.health && a.status === b.status && a.code === b.code;
}

function recompute(state: SyncStatusState): void {
  let worst = INITIAL;
  for (const status of state.byStore.values()) {
    if (SEVERITY[status.health] > SEVERITY[worst.health]) worst = status;
  }
  if (sameStatus(state.aggregate, worst)) return;
  // Cached, not rebuilt per call: `getSyncStatus` is a useSyncExternalStore
  // snapshot and a fresh object every read would loop the render.
  state.aggregate = worst;
  for (const listener of [...state.listeners]) listener(state.aggregate);
}

function applySet(state: SyncStatusState, next: SyncStatus, store: string): void {
  const previous = state.byStore.get(store);
  if (previous && sameStatus(previous, next)) return;
  state.byStore.set(store, next);
  recompute(state);
  for (const listener of [...(state.storeListeners.get(store) ?? [])]) listener();
}

function applyReset(state: SyncStatusState, store?: string): void {
  const changed =
    store === undefined ? [...state.byStore.keys()] : state.byStore.has(store) ? [store] : [];
  if (store === undefined) state.byStore.clear();
  else state.byStore.delete(store);
  recompute(state);
  for (const key of changed) {
    for (const listener of [...(state.storeListeners.get(key) ?? [])]) listener();
  }
}

function installListeners(state: SyncStatusState): void {
  if (
    state.listenersInstalled ||
    typeof window === 'undefined' ||
    typeof window.addEventListener !== 'function'
  ) {
    return;
  }
  const controller = new AbortController();
  state.listenerController = controller;
  state.listenersInstalled = true;
  window.addEventListener(
    SET_STATUS_EVENT,
    (event) => {
      const detail = (event as CustomEvent<{ next: SyncStatus; store: string }>).detail;
      if (detail) applySet(state, detail.next, detail.store);
    },
    { signal: controller.signal },
  );
  window.addEventListener(
    RESET_STATUS_EVENT,
    (event) => {
      const detail = (event as CustomEvent<{ store?: string }>).detail;
      applyReset(state, detail?.store);
    },
    { signal: controller.signal },
  );
}

function stateOf(runtime: AppRuntime): SyncStatusState {
  return runtime.get(SYNC_STATUS_TOKEN, (rt) => {
    const state: SyncStatusState = {
      byStore: new Map(),
      listeners: new Set(),
      storeListeners: new Map(),
      aggregate: INITIAL,
      listenersInstalled: false,
      listenerController: null,
    };
    installListeners(state);
    rt.onAccountReset(() => {
      applyReset(state);
    });
    return state;
  });
}

/** Attach sync-status event handling to `runtime` for this window. */
export function installSyncStatus(runtime: AppRuntime): void {
  installListeners(stateOf(runtime));
}

/** Worst-health-wins across every synced store. */
export function getSyncStatus(runtime: AppRuntime = currentAppRuntime()): SyncStatus {
  return stateOf(runtime).aggregate;
}

/** Status of one store, or `idle` when it has not pushed yet. */
export function getSyncStatusFor(
  store: string,
  runtime: AppRuntime = currentAppRuntime(),
): SyncStatus {
  return stateOf(runtime).byStore.get(store) ?? INITIAL;
}

export function setSyncStatus(
  next: SyncStatus,
  store: string = DEFAULT_STORE,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (runtime) {
    applySet(stateOf(runtime), next, store);
    return;
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(SET_STATUS_EVENT, { detail: { next, store } }));
  }
}

export function subscribeSyncStatus(
  listener: (value: SyncStatus) => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  const state = stateOf(runtime);
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
}

/** Store-level changes are observable even while another store owns the aggregate. */
export function subscribeSyncStatusFor(
  store: string,
  listener: () => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  const state = stateOf(runtime);
  const subscriptions = state.storeListeners.get(store) ?? new Set<() => void>();
  subscriptions.add(listener);
  state.storeListeners.set(store, subscriptions);
  return () => {
    subscriptions.delete(listener);
    if (subscriptions.size === 0) state.storeListeners.delete(store);
  };
}

/** Reset one store's status, or every store when no store is given. */
export function resetSyncStatus(
  store?: string,
  runtime: AppRuntime = currentAppRuntime(),
  detach = false,
): void {
  if (runtime) {
    const state = stateOf(runtime);
    applyReset(state, store);
    if (detach) {
      state.listenerController?.abort();
      state.listenerController = null;
      state.listenersInstalled = false;
    }
    return;
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(RESET_STATUS_EVENT, { detail: { store } }));
  }
}

/** True when unacknowledged local work exists — i.e. "saved here, not on your account". */
export function syncHasUnsavedWork(value: SyncStatus = INITIAL): boolean {
  return value.health === 'pending' || value.health === 'error' || value.health === 'signed-out';
}
