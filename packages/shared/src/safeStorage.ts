/**
 * Safe browser storage helpers that guard against SecurityError thrown by the
 * `localStorage` / `sessionStorage` getters themselves (strict privacy modes,
 * sandboxed iframes, Safari private browsing) and deduplicate warnings so a
 * blocked environment never floods the console.
 */
export type StorageKind = 'local' | 'session';

const warnedKeys = new Set<string>();

function reportFailure(kind: StorageKind, action: string, key: string, error: unknown): void {
  const dedupeKey = `${kind}:${action}:${key}`;
  if (warnedKeys.has(dedupeKey)) return;
  warnedKeys.add(dedupeKey);
  console.warn(
    `[safe-storage] ${kind}Storage.${action}("${key}") failed; continuing without persistence.`,
    error,
  );
}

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

export interface SafeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  keys(): string[];
  clear(): void;
}

export function createSafeStorage(kind: StorageKind): SafeStorage {
  const getStore = () => (kind === 'local' ? safeLocalStorage() : safeSessionStorage());
  return {
    getItem(key) {
      const store = getStore();
      if (!store) return null;
      try {
        return store.getItem(key);
      } catch (error) {
        reportFailure(kind, 'getItem', key, error);
        return null;
      }
    },
    setItem(key, value) {
      const store = getStore();
      if (!store) return;
      try {
        store.setItem(key, value);
      } catch (error) {
        reportFailure(kind, 'setItem', key, error);
      }
    },
    removeItem(key) {
      const store = getStore();
      if (!store) return;
      try {
        store.removeItem(key);
      } catch (error) {
        reportFailure(kind, 'removeItem', key, error);
      }
    },
    keys() {
      const store = getStore();
      if (!store) return [];
      try {
        const result: string[] = [];
        for (let i = 0; i < store.length; i += 1) {
          const k = store.key(i);
          if (k !== null) result.push(k);
        }
        return result;
      } catch (error) {
        reportFailure(kind, 'keys', '*', error);
        return [];
      }
    },
    clear() {
      const store = getStore();
      if (!store) return;
      try {
        store.clear();
      } catch (error) {
        reportFailure(kind, 'clear', '*', error);
      }
    },
  };
}

export const safeLocal = createSafeStorage('local');
export const safeSession = createSafeStorage('session');

export function resetSafeStorageWarningsForTests(): void {
  warnedKeys.clear();
}
