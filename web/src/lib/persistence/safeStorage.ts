/**
 * The only safe way to reach `localStorage` / `sessionStorage`.
 *
 * `typeof localStorage === 'undefined'` is NOT a guard. Both are getters on the
 * global, and a browser configured to block storage access (Chrome's "block
 * third-party cookies" in an embedded context, Firefox's strict mode, Safari
 * private browsing in some versions) throws a `SecurityError` from the getter
 * itself — so the check written to prevent a crash *is* the crash. When such a
 * guard sits on a module's evaluation path, the whole bundle fails to boot and
 * the visitor gets a blank page.
 *
 * Reach for the read/write helpers in `store/persistence/storage.ts` first;
 * these accessors exist for the few call sites that need the raw API (`length`,
 * `key(i)` enumeration, or a `StorageEvent.storageArea`).
 */

export function safeLocalStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function safeSessionStorage(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Visit every key in `storage` (localStorage by default) that starts with one of
 * `prefixes` (`''` matches every key). Keys are snapshotted before the first
 * visit, so `visit` may remove the key it is handed; storage that cannot be
 * enumerated visits nothing.
 */
export function eachStorageKey(
  prefixes: string | readonly string[],
  visit: (key: string, storage: Storage) => void,
  storage: Storage | null = safeLocalStorage(),
): void {
  if (!storage) return;
  const wanted = typeof prefixes === 'string' ? [prefixes] : prefixes;
  const keys: string[] = [];
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key !== null && wanted.some((prefix) => key.startsWith(prefix))) keys.push(key);
    }
  } catch {
    return;
  }
  for (const key of keys) visit(key, storage);
}
