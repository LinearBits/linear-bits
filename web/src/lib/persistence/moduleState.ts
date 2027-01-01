import type { ModuleStateStore } from '@linearbits/sdk';
import { apiUrl } from '@linearbits/shared/api/request';
import { currentAccountSession, type AccountSession } from '@/lib/session/accountSession';
import { combinedAbortScope } from '@/lib/session/abortScope';
import {
  accountLocalKey,
  deleteAccountCloudValue,
  fetchAccountCloudValue,
  hydrateFromAccountCloud,
  listAccountCloudKeys,
  readAccountLocalItem,
  sanitizeCloudKey,
  scheduleAccountCloudWrite,
  writeAccountCloudValue,
} from './accountCloudStorage';
import { safeLocalStorage } from './safeStorage';

export { accountLocalKey, readAccountLocalItem } from './accountCloudStorage';

export interface ModuleStateStoreOptions {
  /** Optional custom localStorage key prefix (defaults to `linearbits:mod:<moduleId>:`). */
  readonly localPrefix?: string | undefined;
  /** Optional storage provider override (for tests). */
  readonly storage?: (() => Storage | null) | undefined;
  /** Optional fetch override for cloud storage reads/writes (for isolated tests). */
  readonly fetchImpl?: typeof fetch | undefined;
  /** Optional explicit signed-in override (defaults to live `currentAccountSession()`). */
  readonly signedIn?: boolean | undefined;
  /** Bind a rendered host to its account; omit for stores shared across account changes. */
  readonly accountSession?: AccountSession | undefined;
  /** Optional error reporter for local storage write failures. */
  readonly onError?: ((error: unknown) => void) | undefined;
}

/**
 * Creates the canonical local-first + PostgreSQL synced `ModuleStateStore`
 * for a platform module. Every module gets automatic account-scoped localStorage
 * plus debounced PostgreSQL sync via `/api/extension-storage/<moduleId>/<key>`,
 * covered by GDPR Art. 20 export and Art. 17 erasure.
 */
export function createModuleStateStore(
  moduleId: string,
  options: ModuleStateStoreOptions = {},
): ModuleStateStore {
  const prefix = options.localPrefix ?? `linearbits:mod:${moduleId}:`;
  const backing = options.storage ?? safeLocalStorage;
  const customStorage = Boolean(options.storage);
  const customFetch = options.fetchImpl;
  const scope = options.accountSession;
  const isCurrent = () =>
    !scope ||
    (!scope.signal.aborted && currentAccountSession().identityEpoch === scope.identityEpoch);
  const withSignal = async <T>(
    signal: AbortSignal | undefined,
    operation: (signal: AbortSignal | undefined) => Promise<T>,
  ): Promise<T> => {
    if (!scope) return operation(signal);
    const request = combinedAbortScope([scope.signal, signal]);
    try {
      return await operation(request.signal);
    } finally {
      request.cleanup();
    }
  };
  const baseKey = (key: string) => `${prefix}${key}`;
  const isAvailable = () =>
    isCurrent() &&
    (options.signedIn !== undefined
      ? options.signedIn
      : currentAccountSession().accountId !== null);

  return {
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
      } catch {
        // Best-effort cleanup.
      }
    },
    async readCloud<T = unknown>(key: string, signal?: AbortSignal): Promise<T | null> {
      if (!isCurrent()) return null;
      return withSignal(signal, async (effectiveSignal) => {
        if (effectiveSignal?.aborted) {
          if (!isCurrent()) return null;
          const err = new Error('Cloud read aborted');
          err.name = 'AbortError';
          throw err;
        }
        if (!customFetch) {
          if (!isAvailable()) return null;
          const read = await fetchAccountCloudValue<T>(moduleId, key, effectiveSignal);
          if (!isCurrent()) return null;
          if (!read.answered) {
            if (effectiveSignal?.aborted) {
              const err = new Error('Cloud read aborted');
              err.name = 'AbortError';
              throw err;
            }
            throw new Error(
              `Failed to read cloud state for ${moduleId}/${key}${read.status ? ` (${read.status})` : ''}`,
            );
          }
          if (read.status !== undefined && read.status !== 200 && read.status !== 404) {
            throw new Error(`Failed to read cloud state for ${moduleId}/${key} (${read.status})`);
          }
          return read.value;
        }
        if (!isAvailable()) return null;
        let res: Response;
        try {
          res = await customFetch(
            apiUrl(
              `/api/extension-storage/${encodeURIComponent(moduleId)}/${encodeURIComponent(sanitizeCloudKey(key))}`,
            ),
            {
              method: 'GET',
              credentials: 'include',
              ...(effectiveSignal ? { signal: effectiveSignal } : {}),
            },
          );
        } catch (err) {
          if (!isCurrent()) return null;
          throw err;
        }
        if (!isCurrent()) return null;
        if (res.status === 404) return null;
        if (!res.ok) {
          throw new Error(`Failed to read cloud state for ${moduleId}/${key} (${res.status})`);
        }
        const body = (await res.json()) as { value?: T };
        return isCurrent() ? (body.value ?? null) : null;
      });
    },
    async writeCloud(key: string, value: unknown, signal?: AbortSignal): Promise<boolean> {
      if (!isCurrent()) return false;
      return withSignal(signal, async (signal) => {
        if (!customFetch) {
          const written = await writeAccountCloudValue(moduleId, key, value, signal);
          return isCurrent() && written;
        }
        if (!isAvailable()) return false;
        const res = await customFetch(
          apiUrl(
            `/api/extension-storage/${encodeURIComponent(moduleId)}/${encodeURIComponent(sanitizeCloudKey(key))}`,
          ),
          {
            method: 'PUT',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ value }),
            ...(signal ? { signal } : {}),
          },
        );
        return isCurrent() && res.ok;
      });
    },
    async deleteCloud(key: string, signal?: AbortSignal): Promise<boolean> {
      if (!isCurrent()) return false;
      const deleted = await withSignal(signal, (signal) =>
        deleteAccountCloudValue(moduleId, key, signal),
      );
      return isCurrent() && deleted;
    },
    scheduleWrite(key: string, value: unknown, debounceMs?: number): void {
      if (!isCurrent()) return;
      scheduleAccountCloudWrite(moduleId, key, value, debounceMs);
    },
    hydrate<T>(key: string, applyRemote: (remote: T, accountId: string) => void): () => void {
      if (!isCurrent()) return () => undefined;
      const unsubscribe = hydrateFromAccountCloud<T>({
        extensionId: moduleId,
        key,
        applyRemote: (remote, accountId) => {
          if (isCurrent()) applyRemote(remote, accountId);
        },
      });
      const dispose = () => {
        unsubscribe();
        scope?.signal.removeEventListener('abort', dispose);
      };
      scope?.signal.addEventListener('abort', dispose, { once: true });
      return dispose;
    },
    async keys(): Promise<string[]> {
      if (!isCurrent()) return [];
      const keys = await listAccountCloudKeys(moduleId, scope?.signal);
      return isCurrent() ? keys : [];
    },
  };
}
