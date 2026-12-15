/**
 * A table of snapshots addressed by an opaque key, with per-key subscriptions.
 *
 * Several surfaces (type-along runs, echo selection) render as *flat* canvas
 * siblings that cannot share a React context, so their shared state lives in a
 * module store keyed by session id. Each grew its own subscribe/notify/cache
 * plumbing, and they disagreed on details that matter: whether listeners are
 * per-key or global, and whether notification is synchronous.
 *
 * Notification is deferred to a microtask, coalescing several mutations into one
 * flush. This keeps a burst of writes from repeatedly waking subscribers and
 * avoids re-entering React if a caller updates a store during render. The table
 * is mutated synchronously, so `get` is always current; only the re-render
 * signal waits.
 */
export interface KeyedStore<T> {
  get(key: string): T | null;
  set(key: string, value: T): void;
  /**
   * Write without notifying. For hydrate-on-read from `getSnapshot`, which must
   * stay pure with respect to subscribers — a notify there re-enters React.
   */
  seed(key: string, value: T): void;
  /** Remove one entry, notifying only if it existed. */
  remove(key: string): boolean;
  /** Drop every entry, notifying each key that had subscribers. */
  clear(): void;
  /** Subscribe to one key. Returns the unsubscribe function. */
  subscribe(key: string, listener: () => void): () => void;
  /** Signal subscribers of `key` without changing the stored value. */
  notify(key: string): void;
}

export type KeyedStoreOptions = {
  /**
   * `microtask` (default) coalesces notifies and avoids waking subscribers in
   * the middle of a caller's render. `sync` is for stores that only mutate from
   * effects and event handlers and need the UI to see the write before the next
   * paint (guided marks, prefs).
   */
  notify?: 'microtask' | 'sync';
  /** Bound retained entries; active subscriptions can temporarily exceed the limit. */
  maxEntries?: number;
};

export function createKeyedStore<T>(options: KeyedStoreOptions = {}): KeyedStore<T> {
  if (
    options.maxEntries !== undefined &&
    (!Number.isSafeInteger(options.maxEntries) || options.maxEntries < 1)
  ) {
    throw new RangeError('maxEntries must be a positive integer');
  }
  const syncNotify = options.notify === 'sync';
  const maxEntries = options.maxEntries ?? Infinity;
  const entries = new Map<string, T>();
  const listeners = new Map<string, Set<() => void>>();
  const pending = new Set<string>();
  let scheduled = false;

  function trim(protectedKey?: string): void {
    if (entries.size <= maxEntries) return;
    for (const key of entries.keys()) {
      if (key === protectedKey || listeners.has(key)) continue;
      entries.delete(key);
      if (entries.size <= maxEntries) break;
    }
  }

  function retain(key: string, value: T): void {
    if (maxEntries === Infinity) {
      entries.set(key, value);
      return;
    }
    entries.delete(key);
    entries.set(key, value);
    trim(key);
  }

  function deliver(key: string): void {
    for (const listener of listeners.get(key) ?? []) {
      try {
        listener();
      } catch {
        // One throwing subscriber must not silence the others.
      }
    }
  }

  function flush(): void {
    scheduled = false;
    const keys = [...pending];
    pending.clear();
    for (const key of keys) deliver(key);
  }

  function notify(key: string): void {
    if (syncNotify) {
      deliver(key);
      return;
    }
    pending.add(key);
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(flush);
  }

  return {
    get(key) {
      if (maxEntries === Infinity) return entries.get(key) ?? null;
      if (!entries.has(key)) return null;
      const value = entries.get(key) as T;
      entries.delete(key);
      entries.set(key, value);
      return value ?? null;
    },
    set(key, value) {
      retain(key, value);
      notify(key);
    },
    seed(key, value) {
      retain(key, value);
    },
    remove(key) {
      if (!entries.delete(key)) return false;
      notify(key);
      return true;
    },
    clear() {
      const keys = new Set([...entries.keys(), ...listeners.keys()]);
      entries.clear();
      for (const key of keys) notify(key);
    },
    subscribe(key, listener) {
      let set = listeners.get(key);
      if (!set) {
        set = new Set();
        listeners.set(key, set);
      }
      set.add(listener);
      return () => {
        set.delete(listener);
        if (set.size === 0 && listeners.get(key) === set) {
          listeners.delete(key);
          trim();
        }
      };
    },
    notify,
  };
}
