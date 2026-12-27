/**
 * The only safe way to reach `localStorage` / `sessionStorage`.
 *
 * Re-exports the canonical getter-safe accessors from `@linearbits/shared` so
 * Learn, ERP, and Jobs share one implementation while keeping Learn's
 * `eachStorageKey` enumeration helper beside them.
 */
import {
  safeLocal,
  safeLocalStorage,
  safeSession,
  safeSessionStorage,
} from '@linearbits/shared/safeStorage';

export { safeLocal, safeLocalStorage, safeSession, safeSessionStorage };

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
