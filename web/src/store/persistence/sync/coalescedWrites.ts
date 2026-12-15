import { STORAGE_WRITE_DEFERRED } from '@linearbits/shared/store/createSyncStore';
import { onPageHidden } from '@/lib/utils/onPageHidden';
import type { SyncStore } from '@/store/createSyncStore';
import {
  readStorageJson,
  tryRemoveStorageValue,
  tryWriteStorageJson,
  tryWriteStorageText,
} from '@/store/persistence/storage';

export interface CoalescedBlobWriter<T> {
  /**
   * Drop-in `persist` for `createServerSync`: remembers the value, writes it once per
   * interval, and tells the store the write is deferred.
   */
  persist: (value: T) => typeof STORAGE_WRITE_DEFERRED;
  /** Write now (timer, page hide, sign-out). */
  flush: () => void;
  /** The remembered, not-yet-written value — `load` must serve this over storage. */
  pending: () => T | null;
  /** Whether a write is currently pending or timer active. */
  hasPending?: () => boolean;
  /** Forget the remembered value without writing it (test seam). */
  abandon: () => void;
}

/**
 * One storage write per `intervalMs` for a consolidated sync blob that is only a
 * mirror of per-item keys: paying a full JSON.stringify of everything the learner
 * owns on each keystroke bought nothing. The page can go away between writes, so
 * the flush also runs on page hide. `store` is a getter because the store is
 * built from the engine's `save`, which is built from this `persist`.
 */
export function createCoalescedBlobWriter<T>(
  key: string,
  store: () => SyncStore<T>,
  intervalMs: number,
): CoalescedBlobWriter<T> {
  let pendingValue: T | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const abandon = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
    pendingValue = null;
    // The deferred write will never land; the store must stop waiting for it.
    store().markStorageWritten();
  };

  const flush = (): void => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    const value = pendingValue;
    if (value === null || !tryWriteStorageJson(key, value) || !Object.is(pendingValue, value))
      return;
    pendingValue = null;
    // Without this the next `update` sees storage differ from the baseline its
    // `set` captured and re-parses the store's own write as another tab's.
    store().markStorageWritten();
  };

  const persist = (value: T): typeof STORAGE_WRITE_DEFERRED => {
    pendingValue = value;
    if (!timer) timer = setTimeout(flush, intervalMs);
    return STORAGE_WRITE_DEFERRED;
  };

  onPageHidden(flush);
  return {
    persist,
    flush,
    pending: () => pendingValue,
    hasPending: () => pendingValue !== null || timer !== null,
    abandon,
  };
}

export interface KeyedWriteQueue {
  /** Queue `value` for `key`; `null` queues a removal. Later calls for the same key replace earlier ones. */
  schedule: (key: string, value: string | null) => void;
  /** Drop a queued write so it cannot land after a value written around it. */
  cancel: (key: string) => void;
  /** The queued value (`null` = removal), or undefined when nothing is queued for `key`. */
  pending: (key: string) => string | null | undefined;
  /** Keys with a queued write. */
  keys: () => string[];
  /** Whether any writes are currently queued (zero-allocation check). */
  hasPending?: () => boolean;
  /** Number of currently queued writes. */
  pendingCount?: () => number;
  /** Write everything queued now (timer, page hide). */
  flush: () => void;
  /** Drop everything queued without writing (sign-out) and return the abandoned keys. */
  abandon: () => string[];
  /** `readStorageJson`, except a queued value that parses and passes `guard` wins. */
  readJson: <T>(key: string, fallback: T, guard: (value: unknown) => value is T) => T;
}

/**
 * Coalesce per-item localStorage writes across a burst of keystrokes: the last
 * value per key lands once, `intervalMs` after the first, or on page hide. Readers
 * that must not lag the keystroke consult `pending` / `readJson` first.
 */
export function createKeyedWriteQueue(intervalMs: number): KeyedWriteQueue {
  const pending = new Map<string, string | null>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = (): void => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const flush = (): void => {
    clearTimer();
    if (pending.size === 0) return;
    for (const [key, value] of [...pending]) {
      if (pending.get(key) !== value) continue;
      const saved = value === null ? tryRemoveStorageValue(key) : tryWriteStorageText(key, value);
      if (saved && pending.get(key) === value) pending.delete(key);
    }
  };

  const schedule = (key: string, value: string | null): void => {
    pending.set(key, value);
    if (!timer) timer = setTimeout(flush, intervalMs);
  };

  const readJson = <T>(key: string, fallback: T, guard: (value: unknown) => value is T): T => {
    const queued = pending.get(key);
    if (typeof queued === 'string') {
      try {
        const parsed: unknown = JSON.parse(queued);
        if (guard(parsed)) return parsed;
      } catch {
        // fall through to storage
      }
    }
    return readStorageJson<T>(key, fallback, guard);
  };

  onPageHidden(flush);
  return {
    schedule,
    cancel: (key) => {
      pending.delete(key);
    },
    pending: (key) => pending.get(key),
    keys: () => [...pending.keys()],
    hasPending: () => pending.size > 0,
    pendingCount: () => pending.size,
    flush,
    abandon: () => {
      const keys = [...pending.keys()];
      clearTimer();
      pending.clear();
      return keys;
    },
    readJson,
  };
}
