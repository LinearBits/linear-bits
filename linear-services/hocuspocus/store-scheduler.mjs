import { createHash } from 'node:crypto';
import { withTimeout } from './timeout.mjs';

const DEFAULT_RETRY_DELAY_MS = 1000;
const MAX_RETRY_DELAY_MS = 30_000;
const DEFAULT_FLUSH_MAX_ATTEMPTS = 3;
const DEFAULT_FLUSH_RETRY_DELAY_MS = 100;
const DEFAULT_FLUSH_ATTEMPT_TIMEOUT_MS = 4500;
const DEFAULT_STORE_CONCURRENCY = 8;

function docLogTag(documentName) {
  return createHash('sha256').update(String(documentName)).digest('hex').slice(0, 10);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * `isPermanentFailure(error)` names a failure that writing the same state again
 * can never clear (a document over the size ceiling). Its entry parks: no timer
 * retries it and the shutdown flush skips it; only a newer state, which may be
 * smaller, arms it again. Once its document has unloaded nothing can replace
 * that state, so the entry is dropped through `onDiscard`.
 */
export function createStoreScheduler({
  pendingStores,
  runStore,
  debounceMs,
  storeConcurrency = DEFAULT_STORE_CONCURRENCY,
  retryDelayMs = DEFAULT_RETRY_DELAY_MS,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  isPermanentFailure = () => false,
  onFailure = () => {},
  onRecovered = () => {},
  onDiscard = () => {},
}) {
  let draining = false;
  let activeFlush = null;
  let running = 0;
  const ready = new Map();
  const limit = Math.max(1, storeConcurrency);
  const retryDelay = (failures) =>
    Math.min(MAX_RETRY_DELAY_MS, retryDelayMs * 2 ** Math.min(5, Math.max(0, failures - 1)));

  const cancelTimer = (entry) => {
    if (entry.timer == null) return;
    clearTimer(entry.timer);
    entry.timer = null;
  };

  const discard = (documentName, entry) => {
    pendingStores.delete(documentName);
    onDiscard(documentName, entry.state, entry.parked);
  };

  const dispatchReady = () => {
    for (const [documentName, entry] of ready) {
      if (draining || running >= limit) return;
      ready.delete(documentName);
      void attempt(documentName, entry);
    }
  };

  const arm = (documentName, entry, delayMs) => {
    if (draining || entry.inFlight || pendingStores.get(documentName) !== entry) return;
    entry.timer = setTimer(() => {
      entry.timer = null;
      ready.set(documentName, entry);
      dispatchReady();
    }, delayMs);
  };

  const attempt = async (documentName, entry) => {
    if (pendingStores.get(documentName) !== entry) return { ok: true };
    if (entry.inFlight) return entry.inFlight;
    cancelTimer(entry);
    ready.delete(documentName);
    const version = entry.version;
    const state = entry.state;
    entry.immediate = false;
    running += 1;
    const task = Promise.resolve().then(async () => {
      let result;
      try {
        await runStore(documentName, state);
        result = { ok: true, version };
      } catch (error) {
        entry.failures += 1;
        onFailure(documentName, error);
        result = { ok: false, error, version };
      }

      entry.inFlight = null;
      if (pendingStores.get(documentName) !== entry) return result;
      if (!result.ok) {
        if (!isPermanentFailure(result.error)) {
          if (!draining) arm(documentName, entry, retryDelay(entry.failures));
        } else if (entry.version !== version) {
          // A newer state arrived meanwhile and may fit: it gets its own attempt.
          if (!draining) arm(documentName, entry, entry.immediate ? 0 : debounceMs);
        } else {
          entry.parked = result.error;
          if (entry.unloaded) discard(documentName, entry);
        }
        return result;
      }

      entry.failures = 0;
      if (entry.version === version) {
        pendingStores.delete(documentName);
        onRecovered(documentName);
      } else if (!draining) {
        // A state scheduled `immediate` while this write was in flight (the last
        // peer left) must not wait out a debounce now that the write is done.
        arm(documentName, entry, entry.immediate ? 0 : debounceMs);
      }
      return result;
    }).finally(() => {
      running -= 1;
      dispatchReady();
    });
    entry.inFlight = task;
    return task;
  };

  /**
   * `immediate` skips the debounce: Hocuspocus has already debounced the store,
   * and once a document's last peer has gone nobody is left to resync its final
   * edits if the relay dies inside a second debounce window.
   */
  const schedule = (documentName, state, { immediate = false } = {}) => {
    const wait = immediate ? 0 : debounceMs;
    const existing = pendingStores.get(documentName);
    if (existing) {
      existing.state = state;
      existing.version += 1;
      existing.immediate ||= immediate;
      if (existing.parked) existing.failures = 0;
      existing.parked = null;
      if (existing.inFlight || draining || ready.has(documentName)) return;
      if (existing.timer != null) {
        // Coalesce into the original deadline; editing a busy room must not postpone a ready save or shorten an outage backoff.
        if (!immediate || existing.failures > 0) return;
        cancelTimer(existing);
      }
      arm(documentName, existing, wait);
      return;
    }
    const entry = {
      timer: null,
      state,
      version: 1,
      failures: 0,
      inFlight: null,
      immediate,
      /** The permanent failure that parked this state, else null. */
      parked: null,
      /** The document has unloaded: a state that parks now is dropped. */
      unloaded: false,
    };
    pendingStores.set(documentName, entry);
    if (!draining) arm(documentName, entry, wait);
  };

  /**
   * Run a document's pending store now and wait for it. A document that was just
   * unloaded can be loaded again before its debounced store has run, and a load
   * that raced it read a row without that session's last edits — which the new
   * session's first store then coalesced away. Resolves null once nothing is
   * pending for the document, or with the newest state it could not write, which
   * the load has to carry itself: the row does not have it yet. A parked state is
   * handed back without another attempt, and kept rather than dropped: the new
   * session carries it.
   */
  const settle = async (documentName) => {
    for (let round = 0; round < 3; round += 1) {
      const entry = pendingStores.get(documentName);
      if (!entry) return null;
      entry.unloaded = false;
      if (entry.parked || (!entry.inFlight && (draining || running >= limit))) break;
      if (entry.failures > 0 && entry.timer != null) break;
      const result = await attempt(documentName, entry);
      if (!result.ok) break;
    }
    return pendingStores.get(documentName)?.state ?? null;
  };

  /**
   * The document has unloaded. A parked state is dropped now, since no later edit
   * can replace it; any other pending store carries on and is dropped if it parks.
   */
  const documentUnloaded = (documentName) => {
    const entry = pendingStores.get(documentName);
    if (!entry) return;
    if (entry.parked) discard(documentName, entry);
    else entry.unloaded = true;
  };

  /**
   * Drops any pending store for a deleted/erased document so a debounced or
   * retried flush cannot resurrect the deleted Yjs row in Postgres.
   */
  const evict = (documentName) => {
    const entry = pendingStores.get(documentName);
    if (!entry) return;
    entry.unloaded = true;
    cancelTimer(entry);
    ready.delete(documentName);
    pendingStores.delete(documentName);
  };

  /** Pending stores still being tried; a parked one waits for a newer state. */
  const activeCount = () => {
    let count = 0;
    for (const entry of pendingStores.values()) if (!entry.parked) count += 1;
    return count;
  };

  const flushImpl = async ({
    maxAttempts = DEFAULT_FLUSH_MAX_ATTEMPTS,
    attemptTimeoutMs = DEFAULT_FLUSH_ATTEMPT_TIMEOUT_MS,
    wait = delay,
    onError = console.error,
  } = {}) => {
    draining = true;
    for (const entry of pendingStores.values()) cancelTimer(entry);
    ready.clear();

    const failures = [];
    const failedDocuments = new Set();
    try {
      while (true) {
        const pending = [...pendingStores.entries()]
          .filter(([documentName, entry]) => !failedDocuments.has(documentName) && !entry.parked)
          .sort(([, a], [, b]) => Number(Boolean(b.inFlight)) - Number(Boolean(a.inFlight)));
        if (pending.length === 0) break;

        // A deadline stops waiting for a database write. It still owns its slot until it settles.
        let available = limit;
        for (const name of failedDocuments) {
          if (pendingStores.get(name)?.inFlight) available -= 1;
        }
        if (available <= 0) {
          failures.push(new Error(`No store slots available for ${pending.length} queued document(s)`));
          break;
        }

        let nextIndex = 0;
        const flushEntry = async (documentName, entry) => {
          let failedAttempts = 0;
          while (pendingStores.get(documentName) === entry) {
            const result = await withTimeout(
              attempt(documentName, entry),
              attemptTimeoutMs,
              `store ${documentName}`,
            );
            if (pendingStores.get(documentName) !== entry || entry.parked) return;
            if (result.ok) {
              failedAttempts = 0;
              continue;
            }
            failedAttempts += 1;
            if (failedAttempts >= Math.max(1, maxAttempts)) throw result.error;
            await wait(DEFAULT_FLUSH_RETRY_DELAY_MS * failedAttempts);
          }
        };

        // Keep the wait for a worker slot outside the individual store deadline.
        const worker = async () => {
          while (nextIndex < pending.length) {
            const [documentName, entry] = pending[nextIndex++];
            try {
              await flushEntry(documentName, entry);
            } catch (error) {
              failedDocuments.add(documentName);
              failures.push(error);
              onError(`[hocuspocus] shutdown flush failed for doc:${docLogTag(documentName)}:`, error);
              if (entry.inFlight) return;
            }
          }
        };
        const workerCount = Math.min(pending.length, available);
        await Promise.all(Array.from({ length: workerCount }, worker));
      }
      for (const [documentName, entry] of pendingStores) {
        if (!entry.parked) continue;
        onError(
          `[hocuspocus] shutdown flush skipped doc:${docLogTag(documentName)}: its ${entry.state.byteLength}-byte state cannot be stored:`,
          entry.parked,
        );
      }
    } finally {
      draining = false;
      // Re-arm any non-parked, non-in-flight entries skipped or queued during flush.
      for (const [documentName, entry] of pendingStores) {
        if (entry.parked || entry.inFlight || entry.timer != null) continue;
        arm(documentName, entry, entry.failures > 0 ? retryDelay(entry.failures) : debounceMs);
      }
    }

    if (failures.length > 0) {
      throw new AggregateError(failures, `Failed to flush ${failures.length} pending document(s)`);
    }
  };

  const flush = (options) => {
    if (activeFlush) return activeFlush;
    const task = flushImpl(options);
    activeFlush = task.finally(() => {
      activeFlush = null;
    });
    return activeFlush;
  };

  return { schedule, settle, flush, documentUnloaded, evict, activeCount };
}
