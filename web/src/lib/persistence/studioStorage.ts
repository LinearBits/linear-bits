/**
 * Unified keyed storage for the interview console — one guarded JSON read/write
 * path shared by layout prefs, launch config, prep drafts, console config, and
 * saved templates. Replaces the scattered try/catch JSON blocks that each
 * console module used to hand-roll.
 */
export type StorageKind = 'local' | 'session';

/** Return the backing Storage, or null when unavailable (SSR / disabled / quota-probing throws). */
function backing(kind: StorageKind): Storage | null {
  try {
    const store = kind === 'local' ? window.localStorage : window.sessionStorage;
    return store ?? null;
  } catch {
    return null;
  }
}

/**
 * Read + JSON.parse + validate a stored value. Returns `fallback()` on any
 * failure (missing key, parse error, failed validation, unavailable storage).
 * `validate` should return the typed value or `null` to reject malformed data.
 */
export function readStored<T>(
  kind: StorageKind,
  key: string,
  validate: (raw: unknown) => T | null,
  fallback: () => T,
): T {
  const store = backing(kind);
  if (!store) return fallback();
  try {
    const raw = store.getItem(key);
    if (raw == null) return fallback();
    const parsed = JSON.parse(raw) as unknown;
    const value = validate(parsed);
    return value ?? fallback();
  } catch {
    return fallback();
  }
}

/** JSON.stringify + persist a value. Returns false when storage is unavailable or full. */
export function writeStored<T>(kind: StorageKind, key: string, value: T): boolean {
  const store = backing(kind);
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Remove a stored key. Returns false when storage is unavailable. */
export function removeStored(kind: StorageKind, key: string): boolean {
  const store = backing(kind);
  if (!store) return false;
  try {
    store.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
