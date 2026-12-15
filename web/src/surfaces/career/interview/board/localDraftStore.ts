/**
 * One in-memory copy of a localStorage draft for every mounted reader. A tool
 * can be mounted twice at once (the Tools view keeps its tool mounted while the
 * rail's panel shows the same one), and two copies that each autosave their
 * own state overwrite each other's work. Through this store both copies read
 * and write the same value.
 *
 * Storage stays the source of truth between mounts: a first reader, a read
 * with nobody mounted, and another tab's write all adopt what is stored unless
 * a write of ours is still pending.
 */
import { useSyncExternalStore } from 'react';
import { onPageHidden } from '@/lib/utils/onPageHidden';

export interface LocalDraftStore<T> {
  get(): T;
  /** Replace the draft; written after `delayMs` (coalesced), or at once with 0. */
  set(next: T | ((prev: T) => T)): void;
  /** Write a pending change now. */
  flush(): void;
  /** When a write last reached storage (null before any). */
  savedAt(): number | null;
  /** The last write did not reach storage (quota, private mode): edits live only in memory. */
  saveFailed(): boolean;
  /**
   * Resolve the key again; when it moved (a key that names its owner now names
   * another), write what is pending where it was, forget the value and tell
   * readers. True when it moved.
   */
  rekey(): boolean;
  /** The current draft, or null when nothing is stored or pending. */
  peek(): T | null;
  use(): T;
  useSavedAt(): number | null;
  useSaveFailed(): boolean;
  subscribe(listener: () => void): () => void;
}

export function createLocalDraftStore<T>({
  key,
  parse,
  empty,
  delayMs = 0,
}: {
  /** The storage key, or how to find it (read again on each load; see `rekey`). */
  key: string | (() => string);
  /** The stored value, or null when unreadable. */
  parse: (raw: unknown) => T | null;
  empty: () => T;
  delayMs?: number;
}): LocalDraftStore<T> {
  /**
   * `raw` is the storage string this value came from (or last wrote), null when
   * none; `key` is where it lives, fixed when it loaded.
   */
  let cache: { value: T; raw: string | null; key: string } | null = null;
  let saved: number | null = null;
  let failed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<() => void>();
  const currentKey = () => cache?.key ?? (typeof key === 'function' ? key() : key);

  const readRaw = (at: string): string | null => {
    try {
      return localStorage.getItem(at);
    } catch {
      return null;
    }
  };
  const fromRaw = (raw: string | null): T | null => {
    if (!raw) return null;
    try {
      return parse(JSON.parse(raw));
    } catch {
      return null;
    }
  };
  const load = () => {
    // A key that names its owner moved on (another account): what was pending
    // lands where it was loaded from, and the draft is read anew.
    if (cache && typeof key === 'function' && key() !== cache.key) {
      if (timer !== null) write({ quiet: true });
      cache = null;
    }
    if (!cache) {
      const at = currentKey();
      const raw = readRaw(at);
      cache = { value: fromRaw(raw) ?? empty(), raw, key: at };
    }
    return cache;
  };
  /** Adopt storage when it changed under us and nothing of ours is pending. */
  const refresh = (): boolean => {
    if (!cache || timer !== null) return false;
    const raw = readRaw(cache.key);
    if (raw === cache.raw) return false;
    cache = { value: fromRaw(raw) ?? empty(), raw, key: cache.key };
    return true;
  };
  const emit = () => {
    for (const listener of listeners) listener();
  };
  const write = ({ quiet = false }: { quiet?: boolean } = {}) => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (!cache) return;
    try {
      const raw = JSON.stringify(cache.value);
      localStorage.setItem(cache.key, raw);
      cache = { value: cache.value, raw, key: cache.key };
      saved = Date.now();
      failed = false;
      if (!quiet) emit();
    } catch {
      // Private mode or quota: the draft stays in memory, and readers can say so.
      if (failed) return;
      failed = true;
      if (!quiet) emit();
    }
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === currentKey() && refresh()) emit();
  };
  const onHide = () => {
    if (timer !== null) write();
  };
  /** A phone sent to the background often never sees `pagehide`, only the tab hiding. */
  let stopHidden: (() => void) | null = null;

  const store: LocalDraftStore<T> = {
    get: () => load().value,
    peek: () => {
      if (!listeners.size) refresh();
      const current = load();
      return current.raw !== null || timer !== null ? current.value : null;
    },
    set(next) {
      const current = load();
      const value =
        typeof next === 'function' ? (next as (prev: T) => T)(current.value) : (next as T);
      if (Object.is(value, current.value)) return;
      cache = { value, raw: current.raw, key: current.key };
      if (timer !== null) clearTimeout(timer);
      timer = null;
      if (delayMs > 0) timer = setTimeout(write, delayMs);
      emit();
      if (delayMs <= 0) write();
    },
    flush: () => {
      if (timer !== null) write();
    },
    rekey: () => {
      if (!cache || typeof key !== 'function' || key() === cache.key) return false;
      // The pending change lands where it was loaded from, before the key moves on.
      if (timer !== null) write({ quiet: true });
      cache = null;
      saved = null;
      failed = false;
      emit();
      return true;
    },
    savedAt: () => saved,
    saveFailed: () => failed,
    subscribe(listener) {
      if (!listeners.size) {
        refresh();
        if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
        stopHidden = onPageHidden(onHide);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size) return;
        if (timer !== null) write();
        if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
        stopHidden?.();
        stopHidden = null;
      };
    },
    use: () => useSyncExternalStore(store.subscribe, store.get, store.get),
    useSavedAt: () => useSyncExternalStore(store.subscribe, store.savedAt, store.savedAt),
    useSaveFailed: () => useSyncExternalStore(store.subscribe, store.saveFailed, store.saveFailed),
  };
  return store;
}
