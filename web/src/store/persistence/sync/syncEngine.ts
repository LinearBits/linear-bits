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
import {
  RETRY_BASE_MS,
  RETRY_MAX_MS,
  reportUnrecoverablePush,
  retriesHelp,
  sameSerialized,
  statusHealthForFailure,
  type ServerSync,
  type ServerSyncConfig,
} from './syncEngineTypes';

export type { ServerSync, ServerSyncConfig };

/** Also shared across every engine via a tab-scoped sessionStorage flag, for
 * the same budget reason: one systemic pull bug should cost one report, not one per store. */
const PULL_THROW_REPORTED_KEY = 'linearbits:sync-pull-throw-reported';

function hasReportedPullThrow(): boolean {
  try {
    return (
      typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(PULL_THROW_REPORTED_KEY) === '1'
    );
  } catch {
    return false;
  }
}

function markPullThrowReported(): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(PULL_THROW_REPORTED_KEY, '1');
  } catch {
    // Storage unavailable — best-effort crash-report deduplication.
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

  const unpushedKey = `${config.key}:unpushed`;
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
      if (!hasReportedPullThrow()) {
        markPullThrowReported();
        reportCrash(error, { where: 'sync-pull-adapter', extra: { key: config.key } });
      }
      return null;
    }
  };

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
        lastPushPermanentlyRejected =
          !result.retryable &&
          result.code !== 'rows_capped_pending' &&
          result.status !== 401 &&
          result.status !== 403 &&
          result.status !== 409;
        markUnpushed();
        setSyncStatus(
          { health: statusHealthForFailure(result), status: result.status, code: result.code },
          config.key,
        );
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
    const written = (config.persist ?? ((v: T) => writeStorageJson(config.key, v)))(value);
    if (suppressed) return written;
    revision += 1;
    if (config.lane !== 'marks') noteLocalLearningWrite();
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
    if (remote == null) {
      if (epoch === hydrateEpoch && syncActive()) markUnpushed();
      return false;
    }
    if (epoch !== hydrateEpoch || !syncActive()) return false;
    const merged = config.merge(store.get(), remote);
    applyRemote(merged);
    if (sameSerialized(merged, remote)) {
      settleMatchingRemote();
      return true;
    }
    const pushedRevision = revision;
    inFlight += 1;
    const result = await requestPush(store.get());
    inFlight -= 1;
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
    }
    markUnpushed();
    setSyncStatus(
      { health: statusHealthForFailure(result), status: result.status, code: result.code },
      config.key,
    );
    if (retriesHelp(result)) scheduleRetry();
    return false;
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
    if (remote == null) return false;
    if (hasUnpushed() || revision !== startRevision) {
      const merged = config.merge(store.get(), remote);
      applyRemote(merged);
      if (sameSerialized(merged, remote)) {
        settleMatchingRemote();
        return true;
      }
      const pushedRevision = revision;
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
          { health: statusHealthForFailure(retried), status: retried.status, code: retried.code },
          config.key,
        );
        reportUnrecoverablePush(config.key, retried);
        if (retriesHelp(retried)) scheduleRetry();
      }
      return true;
    }
    applyRemote(remote);
    config.onReplacedFromRemote?.(remote);
    lastSyncedRevision = revision;
    dirty = false;
    clearUnpushed();
    return true;
  };

  const reset = (): void => {
    epoch += 1;
    clearDebounce();
    clearRetry();
    retryAttempt = 0;
    applyRemote(config.empty);
    lastSyncedRevision = revision;
    dirty = false;
    clearUnpushed();
    config.onReset?.();
    resetSyncStatus(config.key);
  };

  const flush = (final = false): void => {
    clearDebounce();
    if (final) clearRetry();
    if (dirty && syncActive()) {
      const flushEpoch = epoch;
      void doPush(true, !final).then((ok) => {
        if (!final && ok && dirty && !timer && epoch === flushEpoch && syncActive()) schedule();
      });
    }
  };

  const flushAndWait = async (): Promise<boolean> => {
    clearDebounce();
    const deletesFlushed = config.pendingDeletes?.flushAndWait() ?? Promise.resolve(true);
    while (dirty) {
      if (!(await doPush(true, true, true))) {
        await deletesFlushed;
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
