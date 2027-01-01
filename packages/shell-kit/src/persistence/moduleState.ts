import { serviceApiUrl, type ProductServiceScope } from '@linearbits/shared/api';
import { safeLocalStorage } from '@linearbits/shared/safeStorage';
import type { ModuleStateStore } from '@linearbits/sdk';
import {
  currentAccountSession,
  subscribeAccountSession,
  type AccountSession,
} from '../session/accountSession';

export const MAX_EXTSTORAGE_KEY_LEN = 128;
const DEFAULT_CLOUD_WRITE_DEBOUNCE_MS = 1000;
const VALID_KEY_CHARS = /[^A-Za-z0-9._:-]/g;

let customStorageScope: ProductServiceScope | 'local' = 'core';
let customStorageFetch: typeof fetch | null = null;

/**
 * Configures where cloud-backed module state reads/writes (`/api/extension-storage/*`).
 * Uses Core Platform on unified/edge deployments, or `'local'` / `'erp'` for custom domains.
 */
export function configureExtensionStorageTarget(options: {
  scope?: ProductServiceScope | 'local';
  fetchImpl?: typeof fetch | null;
}): void {
  if (options.scope !== undefined) customStorageScope = options.scope;
  if (options.fetchImpl !== undefined) customStorageFetch = options.fetchImpl;
}

export function sanitizeCloudKey(raw: string): string {
  const cleaned = raw.trim().replace(VALID_KEY_CHARS, '_').slice(0, MAX_EXTSTORAGE_KEY_LEN);
  if (!cleaned || cleaned === '.' || cleaned === '..') return 'default';
  return cleaned;
}

export function accountLocalKey(
  baseKey: string,
  accountId: string | null = currentAccountSession().accountId,
): string {
  return accountId ? `${baseKey}@${accountId}` : baseKey;
}

export function readAccountLocalItem(
  storage: Pick<Storage, 'getItem'> | null | undefined,
  baseKey: string,
  accountId: string | null = currentAccountSession().accountId,
): string | null {
  if (!storage) return null;
  try {
    const key = accountLocalKey(baseKey, accountId);
    const scoped = storage.getItem(key);
    return scoped !== null || key === baseKey ? scoped : storage.getItem(baseKey);
  } catch {
    return null;
  }
}

function endpointBaseUrl(extensionId: string): string {
  const path = `/api/extension-storage/${encodeURIComponent(extensionId)}`;
  if (customStorageScope === 'local') return path;
  return serviceApiUrl(customStorageScope, path);
}

function endpointUrl(extensionId: string, key: string): string {
  const safeKey = sanitizeCloudKey(key);
  const path = `/api/extension-storage/${encodeURIComponent(extensionId)}/${encodeURIComponent(safeKey)}`;
  if (customStorageScope === 'local') return path;
  return serviceApiUrl(customStorageScope, path);
}

export interface ModuleStateStoreOptions {
  readonly localPrefix?: string | undefined;
  readonly storage?: (() => Storage | null) | undefined;
  readonly fetchImpl?: typeof fetch | undefined;
  readonly signedIn?: boolean | undefined;
  readonly accountSession?: AccountSession | undefined;
  readonly onError?: ((error: unknown) => void) | undefined;
}

export function createModuleStateStore(
  moduleId: string,
  options: ModuleStateStoreOptions = {},
): ModuleStateStore {
  const prefix = options.localPrefix ?? `linearbits:mod:${moduleId}:`;
  const backing = options.storage ?? safeLocalStorage;
  const customStorage = Boolean(options.storage);
  const fetchFn = options.fetchImpl ?? customStorageFetch ?? fetch;
  const scope = options.accountSession;
  const pendingWrites = new Map<string, ReturnType<typeof setTimeout>>();
  let pendingEpoch: number | null = null;
  const clearPendingWrites = () => {
    for (const timer of pendingWrites.values()) clearTimeout(timer);
    pendingWrites.clear();
  };
  const isCurrent = () =>
    !scope ||
    (!scope.signal.aborted && currentAccountSession().identityEpoch === scope.identityEpoch);
  const isAvailable = () =>
    isCurrent() &&
    (options.signedIn !== undefined
      ? options.signedIn
      : currentAccountSession().accountId !== null);
  const baseKey = (key: string) => `${prefix}${key}`;

  if (scope) {
    scope.signal.addEventListener('abort', clearPendingWrites, { once: true });
  }

  const store: ModuleStateStore = {
    get available(): boolean {
      return isAvailable();
    },
    getLocal<T>(key: string, fallback: T): T {
      if (!isCurrent()) return fallback;
      const storage = backing();
      const raw = customStorage
        ? (storage?.getItem(baseKey(key)) ?? null)
        : readAccountLocalItem(storage, baseKey(key), (scope ?? currentAccountSession()).accountId);
      if (raw === null) return fallback;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return fallback;
      }
    },
    setLocal<T>(key: string, value: T): void {
      if (!isCurrent()) return;
      try {
        const keyName = customStorage
          ? baseKey(key)
          : accountLocalKey(baseKey(key), (scope ?? currentAccountSession()).accountId);
        backing()?.setItem(keyName, JSON.stringify(value));
      } catch (error) {
        options.onError?.(error);
      }
    },
    removeLocal(key: string): void {
      if (!isCurrent()) return;
      try {
        const keyName = customStorage
          ? baseKey(key)
          : accountLocalKey(baseKey(key), (scope ?? currentAccountSession()).accountId);
        backing()?.removeItem(keyName);
      } catch (error) {
        options.onError?.(error);
      }
    },
    async readCloud<T = unknown>(key: string, signal?: AbortSignal): Promise<T | null> {
      if (!isAvailable()) return null;
      const effectiveSignal = signal ?? scope?.signal;
      const res = await fetchFn(endpointUrl(moduleId, key), {
        method: 'GET',
        credentials: 'include',
        ...(effectiveSignal ? { signal: effectiveSignal } : {}),
      });
      if (res.status === 404) return null;
      if (!res.ok)
        throw new Error(`Failed to read cloud state for ${moduleId}/${key} (${res.status})`);
      const data = (await res.json()) as { value?: T } | null;
      return (data && 'value' in data ? data.value : (data as T | null)) ?? null;
    },
    async writeCloud(key: string, value: unknown, signal?: AbortSignal): Promise<boolean> {
      if (!isAvailable()) return false;
      try {
        const res = await fetchFn(endpointUrl(moduleId, key), {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ value }),
          ...(signal ? { signal } : {}),
        });
        return res.ok;
      } catch {
        return false;
      }
    },
    async deleteCloud(key: string, signal?: AbortSignal): Promise<boolean> {
      if (!isAvailable()) return false;
      try {
        const res = await fetchFn(endpointUrl(moduleId, key), {
          method: 'DELETE',
          credentials: 'include',
          ...(signal ? { signal } : {}),
        });
        return res.ok || res.status === 404;
      } catch {
        return false;
      }
    },
    scheduleWrite(key: string, value: unknown, debounceMs = DEFAULT_CLOUD_WRITE_DEBOUNCE_MS): void {
      if (!isAvailable()) return;
      const session = currentAccountSession();
      const expectedEpoch = session.identityEpoch;
      if (pendingEpoch !== null && pendingEpoch !== expectedEpoch) {
        clearPendingWrites();
      }
      pendingEpoch = expectedEpoch;
      const existing = pendingWrites.get(key);
      if (existing !== undefined) clearTimeout(existing);
      const timer = setTimeout(
        () => {
          pendingWrites.delete(key);
          if (!isAvailable() || currentAccountSession().identityEpoch !== expectedEpoch) return;
          void store.writeCloud(key, value, scope?.signal ?? session.signal);
        },
        Math.max(0, debounceMs),
      );
      pendingWrites.set(key, timer);
    },
    hydrate<T>(key: string, applyRemote: (remote: T, accountId: string) => void): () => void {
      if (!isCurrent()) return () => undefined;
      let disposed = false;
      let hydratedEpoch: number | null = null;
      let inFlightEpoch: number | null = null;

      const attempt = () => {
        if (disposed || !isAvailable()) return;
        const session = currentAccountSession();
        if (pendingEpoch !== null && pendingEpoch !== session.identityEpoch) {
          clearPendingWrites();
          pendingEpoch = session.identityEpoch;
        }
        if (
          hydratedEpoch === session.identityEpoch ||
          inFlightEpoch === session.identityEpoch
        ) {
          return;
        }
        inFlightEpoch = session.identityEpoch;
        const accountId = session.accountId ?? '';
        void store
          .readCloud<T>(key, scope?.signal ?? session.signal)
          .then((remote) => {
            if (inFlightEpoch === session.identityEpoch) inFlightEpoch = null;
            if (disposed || !isCurrent()) return;
            if (currentAccountSession().identityEpoch !== session.identityEpoch) return;
            hydratedEpoch = session.identityEpoch;
            if (remote !== null) applyRemote(remote, accountId);
          })
          .catch((error) => {
            if (inFlightEpoch === session.identityEpoch) inFlightEpoch = null;
            options.onError?.(error);
          });
      };

      const unsubscribe = subscribeAccountSession(attempt);
      const dispose = () => {
        if (disposed) return;
        disposed = true;
        unsubscribe();
        scope?.signal.removeEventListener('abort', dispose);
      };
      scope?.signal.addEventListener('abort', dispose, { once: true });
      attempt();
      return dispose;
    },
    async keys(): Promise<string[]> {
      if (!isAvailable()) return [];
      const res = await fetchFn(endpointBaseUrl(moduleId), {
        method: 'GET',
        credentials: 'include',
        ...(scope ? { signal: scope.signal } : {}),
      });
      if (res.status === 404) return [];
      if (!res.ok) throw new Error(`Failed to list cloud keys for ${moduleId} (${res.status})`);
      const data = (await res.json()) as { keys?: unknown } | unknown[] | null;
      const raw = Array.isArray(data)
        ? data
        : data && typeof data === 'object' && Array.isArray(data.keys)
          ? data.keys
          : [];
      return isCurrent() ? raw.filter((item): item is string => typeof item === 'string') : [];
    },
  };

  return store;
}
