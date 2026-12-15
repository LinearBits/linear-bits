import type { StoreSaver, SyncStore } from '@/store/createSyncStore';
import { syncFailure, type SyncResult } from '@/lib/network/syncResult';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import {
  readStorageText,
  removeStorageValue,
  writeStorageJson,
  writeStorageText,
} from '@/store/persistence/storage';
import {
  learningEventQueueIsAccountScope,
  learningEventQueueScope,
} from '@/store/persistence/learningEventQueue';
import { noteLocalLearningWrite } from '@/store/persistence/localLearningOwner';
import { isSyncActive, registerSync } from './syncSession';
import { resetSyncStatus, setSyncStatus } from './syncStatus';

/**
 * Turns a localStorage-backed store into an offline-first, server-synced one by
 * supplying a drop-in `save` for `createSyncStore(key, load, save)`. The contract:
 *
 *  - `save` writes localStorage synchronously first (unchanged offline behavior),
 *    then — only when sync is active and we are not applying a server value — fires
 *    a debounced background push. Guests / offline users never reach the push branch.
 *  - `hydrate` (guest → account) pulls, MERGES with local, and converge-pushes — the
 *    anonymous→auth migration that carries a guest's local work up into their account.
 *  - `hydrateReplace` (account load / account switch) pulls and REPLACES local with the
 *    server value, discarding whatever the previous session left in the singleton store —
 *    unless this profile has a persisted unpushed save (offline work), which is merged.
 *  - `reset` clears the store to empty (on sign-out) so the next user never inherits
 *    the previous account's data from the shared localStorage.
 *
 * The suppress flag + once-per-userId hydrate + single explicit converge push are
 * what prevent a pull→save→push loop.
 */
export interface ServerSyncConfig<T> {
  key: string;
  /** Lower values hydrate first; route-critical stores should use 0-20. */
  hydratePriority?: number;
  /** The empty/cleared value for this store (used by reset and replace fallback). */
  empty: T;
  /** Server truth as the store's value, or null when the backend is unavailable. */
  pull: () => Promise<T | null>;
  /** Push the store's value; only `ok: true` acknowledges persisted server state. */
  push: (value: T, opts?: { keepalive?: boolean }) => Promise<SyncResult>;
  /** Pure merge of local and remote — must match the server's ON CONFLICT merge. */
  merge: (local: T, remote: T) => T;
  /**
   * Convert a successful push response body into the store's value before applying.
   * Required to apply push acks — wire shapes like `{ problems }` must not land in the
   * store. When omitted, a successful PUT leaves local state unchanged (local is SoT).
   */
  fromPushValue?: (raw: unknown) => T | null;
  /**
   * Extra cleanup on `reset` (sign-out / account switch), after the store is emptied.
   * For stores that mirror state into side-channel storage keys the empty value does
   * not cover — those must not leak into the next account's session.
   */
  onReset?: () => void;
  /**
   * Mirror a pulled server value that REPLACED local into side-channel storage
   * keys (per-item keys the UI reads). Runs only after the engine has confirmed the
   * pull is still current — same epoch, sync still active — so a pull that lands
   * after a sign-out or account switch cannot paint the previous account's rows
   * into the next one's keys. `merge` already runs behind that same check.
   */
  onReplacedFromRemote?: (value: T) => void;
  /**
   * Override the local write (default: `writeStorageJson(key, value)`). For stores
   * whose blob is too large to re-serialize on every keystroke — the override can
   * coalesce writes as long as `load` keeps returning the not-yet-written value, and
   * returns `STORAGE_WRITE_DEFERRED` when it does (see createSyncStore).
   */
  persist?: StoreSaver<T>;
  /** Write now whatever a coalescing `persist` (and its side-channel keys) still holds. */
  flushPersist?: () => void;
  debounceMs?: number;
  /**
   * When this store may push and hydrate. Defaults to the full learning session.
   * Bookmarks and tags also run for signed-in accounts without Pro.
   */
  syncActive?: () => boolean;
  /** `marks` hydrates on its own for every signed-in account. */
  lane?: 'marks';
  /**
   * The store's un-acked DELETEs. Logout's `flushAndWait` sends them too, and
   * they count as pending writes: a delete is work that has not reached the
   * server yet just like an unpushed edit.
   */
  pendingDeletes?: { readonly size: number; flushAndWait: () => Promise<boolean> };
}

export interface ServerSync<T> {
  /** Pass as the third arg to createSyncStore. */
  save: StoreSaver<T>;
  /** Wire the created store back in (needed for push/applyRemote). */
  attach: (store: SyncStore<T>) => void;
  /**
   * Guest → account: merge local into the account and converge-push.
   * Returns false when the pull or the converge-push did not land, for the same
   * reason `hydrateReplace` does — a migration recorded as complete on a failed
   * merge is never retried, and the next load replaces the guest's local work
   * with the account's empty state.
   */
  hydrate: () => Promise<boolean>;
  /**
   * Account load / switch: replace local with the server value (no merge, no push).
   * Returns false when the pull failed/unavailable so callers can retry instead of
   * treating an empty local store as a completed hydrate.
   */
  hydrateReplace: () => Promise<boolean>;
  /** Sign-out: clear the store to empty so the next user starts clean. */
  reset: () => void;
  /** Re-arm a push for revisions saved while sync was inactive. */
  resumeUnpushed?: () => void;
  /** `final` (unmount / pagehide) also abandons the retry backoff. */
  flush: (final?: boolean) => void;
  /** Explicit logout: dispatch pending work and wait for the request to settle. */
  flushAndWait: () => Promise<boolean>;
  /** Check if the engine currently has dirty unpushed work or in-flight writes. */
  hasPendingWrites?: () => boolean;
  /** Apply a server-authoritative store update without marking the store dirty or pushing. */
  applyRemoteUpdate?: (recipe: (prev: T) => T) => void;
  /** Current local revision counter. */
  getRevision?: () => number;
  /**
   * Mark a single local revision as already persisted on the server (e.g. via a
   * dedicated per-item endpoint) when no earlier or later unpushed revision exists.
   */
  settleSingleRevision?: (prevRev: number, settledRev: number) => void;
  /** Set when this engine syncs outside the Pro learning session. */
  lane?: 'marks';
  /** Land coalesced local writes now (a Free sign-out sets the stored copy aside). */
  flushPersist?: () => void;
}

// A retryable idle push retries on capped exponential backoff until the backend
// explicitly acknowledges persistence. Dirty state is never cleared by a resolved
// HTTP failure.
const RETRY_BASE_MS = 2000;
const RETRY_MAX_MS = 30_000;

/**
 * A push that will never be retried is silent permanent data loss — the value
 * exists only in this browser's localStorage and nothing will ever carry it up.
 * Narrow on purpose: a retryable failure is still in flight (and its 5xx subset
 * is already reported by platformClient), and 401/403 is ordinary session expiry
 * that the status badge already surfaces as 'signed-out'.
 *
 * The store key stays in `extra`, never in the message: ~16 engines share this
 * funnel, so a server-side schema change that rejects all of them must dedupe to
 * one report rather than spend the whole session budget saying the same thing.
 */
function reportUnrecoverablePush(key: string, result: SyncResult): void {
  if (result.retryable || result.status === 401 || result.status === 403) return;
  reportCrash(new Error(`Sync push rejected permanently (${result.code})`), {
    where: 'sync-push-rejected',
    extra: { key, status: result.status, code: result.code },
  });
}

/** Also shared across every engine, for the same budget reason: one systemic
 * pull bug should cost one report, not one per store. */
let pullThrowReported = false;

/**
 * A capped push already landed every row that fits; replaying it resends the
 * same megabytes and drops the same tail, so it waits for the next edit instead.
 * A locked-row push is the same: the server strips the same locked (or retired)
 * ids on every replay, so the backoff loop re-PUT the whole store every 30s for
 * as long as the tab stayed open. The unpushed marker keeps those rows for the
 * next edit or load.
 */
function retriesHelp(result: SyncResult): boolean {
  return (
    result.retryable &&
    result.code !== 'rows_capped_pending' &&
    result.code !== 'locked_rows_pending'
  );
}

/** Store values are JSON-persisted, so equal serializations mean equal state. */
function sameSerialized(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  try {
    return JSON.stringify(left) === JSON.stringify(right);
  } catch {
    return false;
  }
}

export function createServerSync<T>(config: ServerSyncConfig<T>): ServerSync<T> {
  const debounceMs = config.debounceMs ?? 2000;
  const syncActive = config.syncActive ?? isSyncActive;
  let store: SyncStore<T> | null = null;
  let suppressed = false;
  let dirty = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryAttempt = 0;
  let revision = 0;
  let lastSyncedRevision = 0;
  let inFlight = 0;
  let epoch = 0;

  /**
   * "This device holds a save the server has not acked", persisted the way
   * pendingDeletes persists tombstones. `dirty` is module state that dies with the
   * tab, so work saved offline was silently replaced by the next hydrateReplace.
   *
   * ONE key whose VALUE is the profile scope that owns those unpushed bytes. The
   * store's value lives in a single profile-agnostic localStorage slot, so a
   * per-profile marker key could vouch for bytes a *different* profile wrote; with
   * one key, every path that overwrites the slot (replace / reset) clears it.
   */
  const unpushedKey = `${config.key}:unpushed`;
  // Armed on every save — per keystroke for notes and drafts — and each setItem
  // dispatches a cross-tab `storage` event, so skip the write while the marker
  // already names this scope. A read-check rather than a memo: it stays right
  // across a failed (quota) write and a same-document clear, and the read costs
  // a fraction of the write it replaces.
  const markUnpushed = (): void => {
    const scope = learningEventQueueScope();
    if (readStorageText(unpushedKey) !== scope) writeStorageText(unpushedKey, scope);
  };
  const clearUnpushed = (): void => removeStorageValue(unpushedKey);
  const hasUnpushed = (): boolean => readStorageText(unpushedKey) === learningEventQueueScope();

  const clearRetry = (): void => {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const clearDebounce = (): void => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const scheduleRetry = (): void => {
    if (retryTimer || !syncActive()) return;
    const base = Math.min(RETRY_BASE_MS * 2 ** Math.min(retryAttempt, 4), RETRY_MAX_MS);
    const delay = base + Math.random() * Math.min(base / 2, 1_000);
    retryAttempt += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void doPush();
    }, delay);
  };

  const requestPush = async (value: T, keepalive = false): Promise<SyncResult> => {
    try {
      return await config.push(value, { keepalive });
    } catch (error) {
      return syncFailure(0, error instanceof Error ? error.message : 'Network error');
    }
  };

  const requestPull = async (): Promise<T | null> => {
    try {
      return await config.pull();
    } catch (error) {
      // Adapters signal transport/HTTP failure by RETURNING null, so a throw is
      // our own bug — a transform crashing on an unexpected payload. Collapsing
      // it to null made it indistinguishable from being offline: hydrate and
      // hydrateReplace both keep local, so the learner's server data just never
      // arrives, on every load, and nothing anywhere records why.
      if (!pullThrowReported) {
        pullThrowReported = true;
        reportCrash(error, { where: 'sync-pull-adapter', extra: { key: config.key } });
      }
      return null;
    }
  };

  /** Apply a value from the server without triggering a push. */
  const applyRemote = (value: T): void => {
    if (!store) return;
    suppressed = true;
    try {
      store.set(value);
    } finally {
      suppressed = false;
    }
  };

  const applyRemoteUpdate = (recipe: (prev: T) => T): void => {
    if (!store) return;
    suppressed = true;
    try {
      store.update(recipe);
    } finally {
      suppressed = false;
    }
  };

  /**
   * Apply server-merged push payload only when the adapter can convert wire → store.
   * Without `fromPushValue`, skip — successful PUT already accepted what we sent, and
   * applying raw `{ problems }` / `{ reads }` bodies would corrupt the store.
   */
  const applyPushValue = (result: SyncResult, pushedRevision: number): void => {
    if (!result.ok || result.value === undefined || revision !== pushedRevision) return;
    if (!config.fromPushValue) return;
    const next = config.fromPushValue(result.value);
    if (next == null) return;
    applyRemote(next);
  };

  let lastPushPermanentlyRejected = false;
  const doPush = (
    keepalive = false,
    retryOnFailure = false,
    forceWhileInactive = false,
  ): Promise<boolean> => {
    if (!store || !dirty || (!forceWhileInactive && !syncActive())) {
      return Promise.resolve(true);
    }
    // The in-flight guard keeps ordinary debounced pushes from stacking, but a
    // keepalive flush is the last chance to persist before unload: the request it
    // would wait on is about to be torn down with the page, and the PUT it
    // duplicates is idempotent, so the flush pushes anyway.
    if (inFlight > 0 && !keepalive) return Promise.resolve(true);
    const value = store.get();
    const pushedRevision = revision;
    const pushedEpoch = epoch;
    inFlight += 1;
    return requestPush(value, keepalive)
      .then((result) => {
        if (epoch !== pushedEpoch) return false;
        if (result.ok) {
          applyPushValue(result, pushedRevision);
          lastSyncedRevision = Math.max(lastSyncedRevision, pushedRevision);
          if (revision === pushedRevision) {
            dirty = false;
            clearUnpushed();
          }
          retryAttempt = 0;
          lastPushPermanentlyRejected = false;
          clearRetry();
          setSyncStatus(
            { health: dirty ? 'pending' : 'synced', status: result.status, code: '' },
            config.key,
          );
          if (dirty && !keepalive) schedule();
          return true;
        }
        dirty = true;
        // Only a rejection the server will repeat for this payload forever. A
        // dead session, a conflict, or a capped push whose tail is still on
        // this device are all recoverable, and letting sign-out proceed past
        // them would wipe work that never left the browser.
        lastPushPermanentlyRejected =
          !result.retryable &&
          result.code !== 'rows_capped_pending' &&
          result.status !== 401 &&
          result.status !== 403 &&
          result.status !== 409;
        markUnpushed(); // dirty with no ack — the next load must merge, not replace
        // Report every failure — these used to be entirely silent. A retryable one is
        // still in flight; a non-retryable one will never be retried, so the learner's
        // work exists only on this device and the UI must stop claiming otherwise.
        // 401/403 (session died mid-flight) is reported but does NOT deactivate sync:
        // it is already non-retryable, so there is no retry loop, and the next local
        // edit gets a fresh attempt that succeeds if the session has been restored.
        setSyncStatus(
          {
            health:
              result.status === 401 || result.status === 403
                ? 'signed-out'
                : result.retryable
                  ? 'pending'
                  : 'error',
            status: result.status,
            code: result.code,
          },
          config.key,
        );
        // The badge above is a signal to the learner, not a sink for us: a
        // non-retryable rejection is never retried and never logged, so a 4xx
        // from a server-side schema change loses work in total silence.
        reportUnrecoverablePush(config.key, result);
        if (retriesHelp(result) && (!keepalive || retryOnFailure)) scheduleRetry();
        return false;
      })
      .finally(() => {
        inFlight -= 1;
        if (epoch !== pushedEpoch && dirty && syncActive() && !keepalive) schedule();
      });
  };

  const schedule = (): void => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void doPush();
    }, debounceMs);
  };

  const save: StoreSaver<T> = (value) => {
    // Local-first, always.
    const written = (config.persist ?? ((v: T) => writeStorageJson(config.key, v)))(value);
    // A server-applied value is not a new local revision. Counting it made every
    // push ack look like a concurrent local edit, so `dirty` never cleared and the
    // store re-pushed the same value on every debounce tick — forever.
    if (suppressed) return written;
    revision += 1;
    if (config.lane !== 'marks') noteLocalLearningWrite();
    // A signed-in learner's edit is unpushed whether or not sync is active right
    // now (hydrate took the `!configured` branch offline): without the marker
    // the next hydrateReplace would REPLACE it with the server's stale value.
    if (learningEventQueueIsAccountScope()) markUnpushed();
    if (syncActive()) {
      dirty = true;
      markUnpushed();
      setSyncStatus({ health: 'pending', status: 0, code: '' }, config.key);
      schedule();
    }
    return written;
  };

  const attach = (s: SyncStore<T>): void => {
    store = s;
  };

  /** The local store already equals the server's state: synced with no push. */
  const settleMatchingRemote = (): void => {
    lastSyncedRevision = revision;
    dirty = false;
    clearUnpushed();
    retryAttempt = 0;
    clearRetry();
    setSyncStatus({ health: 'synced', status: 200, code: '' }, config.key);
  };

  const settleSingleRevision = (prevRev: number, settledRev: number): void => {
    if (lastSyncedRevision === prevRev && revision === settledRev && inFlight === 0) {
      clearDebounce();
      settleMatchingRemote();
    }
  };

  const hydrate = async (): Promise<boolean> => {
    if (!store || !syncActive()) return false;
    const hydrateEpoch = ++epoch;
    clearDebounce();
    clearRetry();
    const remote = await requestPull();
    // A failed pull leaves the guest's bytes in the slot with nothing acked, exactly
    // like a failed converge push below — arm the marker so the next load merges
    // instead of replacing that work away. A superseded epoch still does not mark.
    if (remote == null) {
      if (epoch === hydrateEpoch && syncActive()) markUnpushed();
      return false;
    }
    if (epoch !== hydrateEpoch || !syncActive()) return false;
    const merged = config.merge(store.get(), remote);
    applyRemote(merged); // suppressed → no push
    // Nothing local was newer (the common case right after guest import), so the
    // converge push would only echo the server's own state back to it.
    if (sameSerialized(merged, remote)) {
      settleMatchingRemote();
      return true;
    }
    const pushedRevision = revision;
    inFlight += 1;
    const result = await requestPush(store.get()); // converge: server gets any local-newer records
    inFlight -= 1;
    // A superseded epoch means a newer hydrate owns the outcome; report success
    // so this stale call cannot veto the migration the live one is completing.
    if (epoch !== hydrateEpoch || !syncActive()) return true;
    dirty = !result.ok || revision !== pushedRevision;
    if (result.ok) {
      applyPushValue(result, pushedRevision);
      lastSyncedRevision = Math.max(lastSyncedRevision, pushedRevision);
      dirty = revision !== pushedRevision;
      if (!dirty) clearUnpushed();
      retryAttempt = 0;
      clearRetry();
      setSyncStatus(
        { health: dirty ? 'pending' : 'synced', status: result.status, code: '' },
        config.key,
      );
      if (dirty) schedule();
      return true;
    } else {
      // The merged guest work reached neither the server nor a marker, so the next
      // load took the replace path and deleted it. Any dirty-without-ack state marks.
      markUnpushed();
      setSyncStatus(
        {
          health:
            result.status === 401 || result.status === 403
              ? 'signed-out'
              : result.retryable
                ? 'pending'
                : 'error',
          status: result.status,
          code: result.code,
        },
        config.key,
      );
      if (retriesHelp(result)) scheduleRetry();
      return false;
    }
  };

  const hydrateReplace = async (): Promise<boolean> => {
    if (!store || !syncActive()) return false;
    const hydrateEpoch = ++epoch;
    clearDebounce();
    clearRetry();
    retryAttempt = 0;
    dirty = false;
    const startRevision = revision;
    const remote = await requestPull();
    if (epoch !== hydrateEpoch || !syncActive()) return false;
    // Transport failure → keep local. Callers must `reset()` before switching accounts
    // so a failed pull cannot leak the previous user's deck into the next session.
    // Return false so callers do not mark hydrate complete (empty local ≠ done).
    if (remote == null) return false;
    // THIS profile has a save the server never acked — made offline (the marker
    // outlives the tab, `dirty` does not) or landed while this pull was in flight.
    // Replacing would drop it from memory, from localStorage and from the push queue.
    // A marker owned by another profile describes bytes this pull is about to
    // overwrite, so it never promotes them into this account.
    //
    // An edit made during the pull is merged too even when its push already
    // acked (which released the marker): the pull predates that ack, so
    // replacing with it reverted the edit on screen and left the next edit
    // building on the stale body.
    if (hasUnpushed() || revision !== startRevision) {
      const merged = config.merge(store.get(), remote);
      applyRemote(merged);
      // The marker outlived work the server already holds (an unacked keepalive
      // flush that did land): nothing is left to retry.
      if (sameSerialized(merged, remote)) {
        settleMatchingRemote();
        return true;
      }
      const pushedRevision = revision;
      // A teardown `flush` dispatches a keepalive push and releases nothing —
      // its ack never arrives, since the request outlives the page — so
      // whether it landed is unknown until now. An ordinary unacked edit
      // (offline close, a rejected push) leaves the same marker. Either way,
      // retry exactly once, scoped to this key, mirroring `hydrate`'s own
      // converge push: if it lands, the marker releases and this device is
      // confirmed synced; if it does not, fall back to the normal backoff
      // loop instead of silently losing the retry attempt.
      const retried = await requestPush(merged);
      if (epoch !== hydrateEpoch || !syncActive()) return true;
      if (retried.ok) {
        applyPushValue(retried, pushedRevision);
        dirty = revision !== pushedRevision;
        if (!dirty) clearUnpushed();
        retryAttempt = 0;
        clearRetry();
        setSyncStatus(
          { health: dirty ? 'pending' : 'synced', status: retried.status, code: '' },
          config.key,
        );
        if (dirty) schedule();
      } else {
        dirty = true;
        markUnpushed();
        setSyncStatus(
          {
            health:
              retried.status === 401 || retried.status === 403
                ? 'signed-out'
                : retried.retryable
                  ? 'pending'
                  : 'error',
            status: retried.status,
            code: retried.code,
          },
          config.key,
        );
        reportUnrecoverablePush(config.key, retried);
        if (retriesHelp(retried)) scheduleRetry();
      }
      return true;
    }
    // No unpushed local work: the server is truth, so REPLACE. This is what keeps a
    // delete made on another device deleted here instead of merging it back up.
    applyRemote(remote);
    config.onReplacedFromRemote?.(remote);
    lastSyncedRevision = revision;
    dirty = false;
    clearUnpushed(); // the shared slot is now the server's bytes: no scope owns unpushed work
    return true;
  };

  const reset = (): void => {
    epoch += 1;
    clearDebounce();
    clearRetry(); // abandon pending work so sign-out never re-pushes stale data
    retryAttempt = 0;
    applyRemote(config.empty);
    lastSyncedRevision = revision;
    dirty = false;
    clearUnpushed(); // sign-out / account switch: the emptied slot owes nobody a push
    config.onReset?.();
    resetSyncStatus(config.key);
  };

  /**
   * Drain the debounced push now. `final` marks a teardown (unmount / pagehide):
   * only then is the retry backoff abandoned. A tab switch fires this too, and
   * clearing the backoff there killed the retry loop for good — the keepalive push
   * it does instead never re-arms one, so a failing push stopped being retried
   * until the learner's next edit.
   */
  const flush = (final = false): void => {
    clearDebounce();
    if (final) clearRetry();
    if (dirty && syncActive()) {
      // Keepalive so the write survives unload. Only a teardown gives up on a
      // failure: a tab switch retries it, and once it settles re-arms the
      // debounce an edit made meanwhile skipped on the in-flight guard.
      const flushEpoch = epoch;
      void doPush(true, !final).then((ok) => {
        if (!final && ok && dirty && !timer && epoch === flushEpoch && syncActive()) schedule();
      });
      // The ack for a teardown push never arrives — the page dies, or sign-out's
      // reset bumps the epoch — so the marker cannot be released here: releasing
      // it at dispatch used to make a keepalive that never actually landed
      // indistinguishable from a genuine ack, and the next load's `hydrateReplace`
      // would silently REPLACE this device's edit away with stale server state.
      // The marker stays armed; `hydrateReplace` retries the push exactly once,
      // scoped to this key, before it decides whether to merge or replace.
    }
  };

  const flushAndWait = async (): Promise<boolean> => {
    clearDebounce();
    const deletesFlushed = config.pendingDeletes?.flushAndWait() ?? Promise.resolve(true);
    while (dirty) {
      if (!(await doPush(true, true, true))) {
        await deletesFlushed;
        // A rejection no retry can change (a malformed or over-size payload)
        // is not a reason to hold the caller: sign-out waited on it forever
        // and the learner could not leave a shared machine. Anything another
        // attempt might fix still reports "not flushed".
        return lastPushPermanentlyRejected;
      }
    }
    return (await deletesFlushed) && !dirty;
  };

  const engine: ServerSync<T> = {
    save,
    attach,
    hydrate,
    hydrateReplace,
    reset,
    flush,
    flushAndWait,
    hasPendingWrites: () => dirty || inFlight > 0 || (config.pendingDeletes?.size ?? 0) > 0,
    resumeUnpushed: () => {
      if (!store || !syncActive() || revision === lastSyncedRevision) return;
      dirty = true;
      markUnpushed();
      setSyncStatus({ health: 'pending', status: 0, code: '' }, config.key);
      schedule();
    },
    applyRemoteUpdate,
    getRevision: () => revision,
    settleSingleRevision,
    ...(config.lane ? { lane: config.lane } : {}),
    ...(config.flushPersist ? { flushPersist: config.flushPersist } : {}),
  };
  registerSync(engine, config.hydratePriority);
  return engine;
}
