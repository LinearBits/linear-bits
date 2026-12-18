/**
 * Tombstones for server DELETEs that have not been acknowledged yet.
 *
 * The sync engine's PUT is upsert-only, so a delete has to go out as its own
 * request. Until the server acks it the row still exists remotely, and the next
 * pull/merge would resurrect what the learner just cleared. Holding a tombstone
 * across those merges is what makes an offline delete stick.
 *
 * Tombstones are PERSISTED: an in-memory-only set died with the tab, so a delete
 * made offline (or one whose DELETE kept failing) came back on the next hydrate.
 * They are stored under a profile-scoped key so user A's un-acked delete never
 * strips the same row from user B on a shared browser, and they outlive
 * sign-out so A's next session still sends them.
 */
import { readStorageJson, removeStorageValue, writeStorageJson } from '@/store/persistence/storage';
import { isSyncActive } from './syncSession';

/** Minimal shape accepted from deleteNote/deleteRead (full SyncResult) or tests. */
type PendingDeleteSendResult = {
  ok: boolean;
  retryable?: boolean;
  status?: number;
};

export interface PendingDeletesOptions {
  /**
   * Where the tombstone ids live. Resolved lazily on every access because the
   * profile scope is bound after these module singletons are constructed — and
   * because an account switch must swap to the new profile's (empty) set rather
   * than replay the previous learner's deletes.
   */
  storageKey: () => string;
  /**
   * Issue the server DELETE for one tombstone id. `deletedAt` is when the
   * learner deleted it (absent for a tombstone persisted before stamps were).
   */
  send: (id: string, deletedAt?: string) => Promise<PendingDeleteSendResult>;
}

export interface PendingDeletes {
  /**
   * Record a tombstone and release it once the server acknowledges the DELETE.
   *
   * Recording is unconditional: a delete made while sync is inactive (guest,
   * offline, signed out) used to leave no trace at all, so the first hydrate
   * after signing in pulled the row straight back. When sync is inactive the id
   * is only enqueued; `resume()` sends it once sync comes up.
   */
  track(id: string): void;
  /**
   * Drop a tombstone because the row exists again locally. Persisted tombstones
   * outlive the tab, so without this a delete-then-rewrite (especially offline)
   * left a tombstone that stripped the rewritten row on the next hydrate.
   */
  forget(id: string): void;
  has(id: string): boolean;
  get size(): number;
  /** Re-send every outstanding tombstone (hydrate / sync became active). */
  resume(): void;
  /**
   * Explicit logout: send every outstanding tombstone once, now, while the
   * session is still valid, and resolve whether all of them were released.
   */
  flushAndWait(): Promise<boolean>;
  /**
   * Sign-out / account switch: stop this session's sends and forget the
   * in-memory set. The persisted tombstones stay under their profile scope —
   * they are that account's un-acked deletes, and wiping them let its next
   * sign-in pull the deleted rows back. Another account never reads them: its
   * scope key differs.
   */
  clear(): void;
}

const RETRY_BASE_MS = 2000;
const RETRY_MAX_MS = 30_000;
const MAX_ATTEMPTS = 6;

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

function isStampRecord(value: unknown): value is Record<string, string> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((entry) => typeof entry === 'string')
  );
}

/**
 * When each tombstone was made, beside the id list. The server orders a delete
 * against other devices' edits by this stamp, so a retry or a later resume must
 * send the original time, not its own.
 */
const stampKeyOf = (scope: string) => `${scope}:at`;

/** DELETE already gone (404) or explicit success → release the tombstone. */
function isDeleteAcknowledged(result: PendingDeleteSendResult): boolean {
  return result.ok || result.status === 404;
}

function isAuthFailure(result: PendingDeleteSendResult): boolean {
  return result.status === 401 || result.status === 403;
}

/**
 * Permanent client errors (bad id / kind, etc.) must not retry forever across
 * hydrates. Unknown `{ ok: false }` shapes stay retryable for offline/network.
 */
function isPoisonFailure(result: PendingDeleteSendResult): boolean {
  if (result.ok || isDeleteAcknowledged(result) || isAuthFailure(result)) return false;
  return result.retryable === false;
}

export function createPendingDeletes(options: PendingDeletesOptions): PendingDeletes {
  let scope: string | null = null;
  let ids = new Set<string>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  /** Ids with a send in flight or a retry armed — `resume()` must not double-send. */
  const running = new Set<string>();
  let epoch = 0;
  const idGenerations = new Map<string, number>();

  const bumpIdGeneration = (id: string): number => {
    const next = (idGenerations.get(id) ?? 0) + 1;
    idGenerations.set(id, next);
    return next;
  };

  const cancelTimers = (): void => {
    epoch += 1;
    idGenerations.clear();
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    running.clear();
  };

  const ensureScope = (): void => {
    const next = options.storageKey();
    if (next === scope) return;
    scope = next;
    ids = new Set(readStorageJson<string[]>(next, [], isIdList));
    cancelTimers();
  };

  /** Re-read each time: another tab may have stamped or released ids. */
  const readStamps = (): Record<string, string> =>
    scope ? readStorageJson<Record<string, string>>(stampKeyOf(scope), {}, isStampRecord) : {};

  const persist = (stamps = readStamps()): void => {
    if (!scope) return;
    if (ids.size === 0) removeStorageValue(scope);
    else writeStorageJson(scope, [...ids]);
    for (const id of Object.keys(stamps)) if (!ids.has(id)) delete stamps[id];
    if (Object.keys(stamps).length === 0) removeStorageValue(stampKeyOf(scope));
    else writeStorageJson(stampKeyOf(scope), stamps);
  };

  const sendOne = (id: string): Promise<PendingDeleteSendResult> => {
    const at = readStamps()[id];
    return at ? options.send(id, at) : options.send(id);
  };

  // Another tab owns the same tombstones. Without adopting its writes, a delete
  // still retrying here went out after the learner had re-written that row in
  // the other tab (which forgot the tombstone), and deleted the new row on the
  // server; this tab's next persist also put the forgotten tombstone back.
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (event: StorageEvent) => {
      if (scope === null || (event.key !== null && event.key !== scope)) return;
      let stored: unknown = [];
      try {
        stored = event.key === null || event.newValue === null ? [] : JSON.parse(event.newValue);
      } catch {
        return;
      }
      if (!isIdList(stored)) return;
      const next = new Set(stored);
      for (const id of ids) {
        if (next.has(id)) continue;
        bumpIdGeneration(id);
        running.delete(id);
      }
      ids = next;
    });
  }

  const release = (id: string): void => {
    running.delete(id);
    if (!ids.delete(id)) return;
    persist();
  };

  const schedule = (id: string, attempt: number): void => {
    // A cleared tombstone means the session ended (sign-out / account switch);
    // retrying past that point would delete the row for the next account. Giving
    // up after MAX_ATTEMPTS only ends this session's retry loop — the tombstone
    // stays persisted, so `resume()` picks it up on the next hydrate.
    if (!ids.has(id) || attempt >= MAX_ATTEMPTS) {
      running.delete(id);
      return;
    }
    const delay = Math.min(RETRY_BASE_MS * 2 ** attempt, RETRY_MAX_MS);
    const timer = setTimeout(() => {
      timers.delete(timer);
      send(id, attempt + 1);
    }, delay);
    timers.add(timer);
  };

  const send = (id: string, attempt: number): void => {
    if (!ids.has(id)) {
      running.delete(id);
      return;
    }
    if (!isSyncActive()) {
      running.delete(id); // enqueue-only: the id is recorded, the request deferred
      return;
    }
    const sentEpoch = epoch;
    const sentGen = idGenerations.get(id) ?? 0;
    running.add(id);
    sendOne(id).then(
      (result) => {
        if (sentEpoch !== epoch || (idGenerations.get(id) ?? 0) !== sentGen) return;
        if (isDeleteAcknowledged(result)) {
          release(id);
          return;
        }
        // Auth: keep the tombstone for resume after sign-in; do not burn retries.
        if (isAuthFailure(result)) {
          running.delete(id);
          return;
        }
        // Poison 4xx: drop so one bad id cannot resurrect-loop forever.
        if (isPoisonFailure(result)) {
          release(id);
          return;
        }
        schedule(id, attempt);
      },
      () => {
        if (sentEpoch !== epoch || (idGenerations.get(id) ?? 0) !== sentGen) return;
        schedule(id, attempt);
      },
    );
  };

  return {
    track(id) {
      ensureScope();
      if (ids.has(id)) {
        if (!running.has(id)) send(id, 0);
        return;
      }
      const stamps = readStamps();
      bumpIdGeneration(id);
      stamps[id] = new Date().toISOString();
      ids.add(id);
      persist(stamps);
      if (!running.has(id)) send(id, 0);
    },
    forget(id) {
      ensureScope();
      bumpIdGeneration(id);
      if (!ids.delete(id)) return;
      running.delete(id);
      persist();
    },
    has(id) {
      ensureScope();
      return ids.has(id);
    },
    get size() {
      ensureScope();
      return ids.size;
    },
    resume() {
      ensureScope();
      for (const id of ids) {
        if (!running.has(id)) send(id, 0);
      }
    },
    async flushAndWait() {
      ensureScope();
      if (ids.size === 0) return true;
      if (!isSyncActive()) return false;
      const sentEpoch = epoch;
      // A send already in flight is resent rather than awaited (its promise is
      // not kept); a second DELETE of the same row answers 404, an ack too.
      await Promise.all(
        [...ids].map(async (id) => {
          const sentGen = idGenerations.get(id) ?? 0;
          let result: PendingDeleteSendResult;
          try {
            result = await sendOne(id);
          } catch {
            return;
          }
          if (sentEpoch !== epoch || (idGenerations.get(id) ?? 0) !== sentGen) return;
          if (isDeleteAcknowledged(result) || isPoisonFailure(result)) release(id);
        }),
      );
      return ids.size === 0;
    },
    clear: () => {
      cancelTimers();
      ids = new Set();
      // Re-read on the next access, under whichever profile is active then.
      scope = null;
    },
  };
}
