import { currentAccountSession, subscribeAccountSession } from '@/lib/session/accountSession';
import {
  MAX_KEY_LEN,
  eraseValue,
  fetchCloudValue,
  listValueKeys,
  resetCloudChunksForTests,
  storeValue,
  type AccountCloudWriteOutcome,
  type CloudRead,
  type StoredKey,
} from './accountCloudChunks';

export type { AccountCloudWriteOutcome } from './accountCloudChunks';

/**
 * Unified PostgreSQL-backed account cloud storage sync layer.
 *
 * Bridges local-first browser state (`localStorage`) with Pad's PostgreSQL
 * `public.extension_account_storage` table (`/api/extension-storage/{extension}/{key}`).
 *
 * - Keeps synchronous local reads/writes for zero-latency UI and guest/offline support.
 * - Hydrates signed-in account state from PostgreSQL once per session epoch.
 * - Coalesces rapid mutations with per-key debounced writes back to PostgreSQL.
 * - Automatically included in GDPR Art. 20 account export and Art. 17 erasure.
 * - Stores the values through `accountCloudChunks`, which splits one over the wire cap.
 */

const VALID_KEY_CHARS = /[^A-Za-z0-9._:-]/g;

let testModeEnabled = false;

/**
 * Enables background cloud hydration and debounced writes inside Vitest runs.
 * By default, background sync is quiescent during unit tests so unrelated
 * tests with strict `expect(fetch).toHaveBeenCalledTimes(n)` mocks are not
 * disturbed by background preference hydration.
 */
export function setAccountCloudSyncTestMode(enabled: boolean): void {
  testModeEnabled = enabled;
}

function isBackgroundSyncActive(): boolean {
  if (typeof fetch !== 'function') return false;
  if (testModeEnabled) return true;
  if (typeof window === 'undefined') return false;
  const isTestEnv =
    (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test') ||
    (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test');
  return !isTestEnv;
}

/** Normalizes any arbitrary scope or identifier into a valid extstorage key. */
export function sanitizeCloudKey(raw: string): string {
  const cleaned = raw.trim().replace(VALID_KEY_CHARS, '_').slice(0, MAX_KEY_LEN);
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return 'default';
  }
  return cleaned;
}

/** Scopes a browser-local key to the signed-in account (`base@account`); guests keep `base`. */
export function accountLocalKey(
  baseKey: string,
  accountId: string | null = currentAccountSession().accountId,
): string {
  return accountId ? `${baseKey}@${accountId}` : baseKey;
}

/** Reads the account's scoped copy, falling back to the guest copy under `baseKey` until one exists. */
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

const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearPendingTimers(): void {
  for (const timer of pendingTimers.values()) {
    clearTimeout(timer);
  }
  pendingTimers.clear();
}

function syncPendingEpoch(epoch: number): void {
  const prefix = `${epoch}:`;
  for (const key of pendingTimers.keys()) {
    if (!key.startsWith(prefix)) {
      clearPendingTimers();
      return;
    }
  }
}

subscribeAccountSession(() => {
  syncPendingEpoch(currentAccountSession().identityEpoch);
});

function storedKey(extensionId: string, key: string, signal?: AbortSignal): StoredKey {
  const session = currentAccountSession();
  const safeKey = sanitizeCloudKey(key);
  const turnKey = `${session.accountId}:${extensionId}:${safeKey}`;
  return { extensionId, safeKey, turnKey, signal: signal ?? session.signal };
}

/** Reads a JSON value for the signed-in account, preserving answered vs. failed transport metadata. */
export async function fetchAccountCloudValue<T = unknown>(
  extensionId: string,
  key: string,
  signal?: AbortSignal,
): Promise<CloudRead<T>> {
  return fetchCloudValue<T>(storedKey(extensionId, key, signal));
}

/** Reads a JSON value for the signed-in account from PostgreSQL (`extension_account_storage`). */
export async function readAccountCloudValue<T = unknown>(
  extensionId: string,
  key: string,
  signal?: AbortSignal,
): Promise<T | null> {
  const read = await fetchAccountCloudValue<T>(extensionId, key, signal);
  return read.answered ? read.value : null;
}

/**
 * Writes a JSON value for the signed-in account to PostgreSQL (`extension_account_storage`).
 * False when the value was not stored, whether refused, too large to split, or unsent.
 */
export async function writeAccountCloudValue(
  extensionId: string,
  key: string,
  value: unknown,
  signal?: AbortSignal,
): Promise<boolean> {
  return (await storeValue(storedKey(extensionId, key, signal), value)) === 'stored';
}

/** Writes only against the exact version returned by a previous cloud read. */
export async function writeAccountCloudVersion(
  extensionId: string,
  key: string,
  value: unknown,
  version: string,
): Promise<AccountCloudWriteOutcome> {
  if (!isBackgroundSyncActive() || !version) return 'failed';
  return storeValue(storedKey(extensionId, key), value, version);
}

/** Deletes a stored key for the signed-in account from PostgreSQL, with any write of it still scheduled. */
export async function deleteAccountCloudValue(
  extensionId: string,
  key: string,
  signal?: AbortSignal,
): Promise<boolean> {
  const session = currentAccountSession();
  if (!session.accountId || typeof fetch !== 'function') return false;
  const at = storedKey(extensionId, key, signal);
  const timerKey = `${session.identityEpoch}:${extensionId}:${at.safeKey}`;
  clearTimeout(pendingTimers.get(timerKey));
  pendingTimers.delete(timerKey);
  return eraseValue(at);
}

/** Lists all stored cloud keys for one module/extension for the signed-in account. */
export async function listAccountCloudKeys(
  extensionId: string,
  signal?: AbortSignal,
): Promise<string[]> {
  return listValueKeys(extensionId, signal);
}

const hydratedEpochs = new Set<string>();
const inflightHydrations = new Map<string, Promise<unknown>>();
const hydrationRetryTimers = new Set<ReturnType<typeof setTimeout>>();

/**
 * Schedules a debounced PostgreSQL write for the signed-in account.
 * No-ops for guests or signed-out visitors. `onSettled` hears whether the
 * write that ran was stored; one replaced by a newer write of the same key,
 * deleted meanwhile, or dropped because the account changed, reports nothing.
 */
export function scheduleAccountCloudWrite(
  extensionId: string,
  key: string,
  value: unknown,
  debounceMs = 350,
  onSettled?: (stored: boolean, outcome: AccountCloudWriteOutcome) => void,
): void {
  if (!isBackgroundSyncActive()) return;
  const session = currentAccountSession();
  if (!session.accountId) return;
  const safeKey = sanitizeCloudKey(key);
  syncPendingEpoch(session.identityEpoch);
  const timerKey = `${session.identityEpoch}:${extensionId}:${safeKey}`;
  const existing = pendingTimers.get(timerKey);
  if (existing !== undefined) {
    clearTimeout(existing);
  }
  const expectedEpoch = session.identityEpoch;
  const timer = setTimeout(() => {
    pendingTimers.delete(timerKey);
    if (currentAccountSession().identityEpoch !== expectedEpoch) return;
    void storeValue(storedKey(extensionId, safeKey), value).then((outcome) =>
      onSettled?.(outcome === 'stored', outcome),
    );
  }, debounceMs);
  pendingTimers.set(timerKey, timer);
}

/** Waits before re-reading after a failed hydration; the account's epoch bounds the series. */
const HYDRATION_RETRY_DELAYS_MS = [2_000, 8_000, 30_000] as const;

/**
 * Hydrates a local store from PostgreSQL once per signed-in account session.
 * Automatically re-hydrates when the user signs in or switches accounts.
 * A read the server did not answer is retried a few times instead of being
 * counted as "nothing stored": that left the remote value unapplied for the
 * whole session while local writes replaced it.
 */
export function hydrateFromAccountCloud<T>(options: {
  readonly extensionId: string;
  readonly key: string;
  readonly applyRemote: (remote: T, accountId: string) => void;
}): () => void {
  const safeKey = sanitizeCloudKey(options.key);
  let disposed = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let retryEpochKey = '';
  let retries = 0;
  const clearRetry = () => {
    if (retryTimer !== undefined) hydrationRetryTimers.delete(retryTimer);
    clearTimeout(retryTimer);
    retryTimer = undefined;
  };

  const runForCurrentSession = () => {
    if (disposed || !isBackgroundSyncActive()) return;
    const session = currentAccountSession();
    const accountId = session.accountId;
    if (!accountId) return;
    const epochKey = `${session.identityEpoch}:${options.extensionId}:${safeKey}`;
    if (hydratedEpochs.has(epochKey)) return;
    if (retryEpochKey !== epochKey) {
      clearRetry();
      retryEpochKey = epochKey;
      retries = 0;
    }

    let pending = inflightHydrations.get(epochKey) as Promise<CloudRead<T>> | undefined;
    if (!pending) {
      const request = fetchCloudValue<T>(storedKey(options.extensionId, safeKey, session.signal));
      inflightHydrations.set(epochKey, request);
      void request.then(() => {
        // Keep the request visible until its subscribers have applied the read.
        queueMicrotask(() => {
          if (inflightHydrations.get(epochKey) === request) {
            inflightHydrations.delete(epochKey);
          }
        });
      });
      pending = request;
    }

    const expectedEpoch = session.identityEpoch;
    void pending.then((read) => {
      if (disposed || currentAccountSession().identityEpoch !== expectedEpoch) return;
      if (!read.answered) {
        const delay = HYDRATION_RETRY_DELAYS_MS[retries];
        if (delay === undefined || retryTimer !== undefined) return;
        retries += 1;
        const timer = setTimeout(() => {
          hydrationRetryTimers.delete(timer);
          retryTimer = undefined;
          runForCurrentSession();
        }, delay);
        retryTimer = timer;
        hydrationRetryTimers.add(timer);
        return;
      }
      if (read.status !== undefined && read.status !== 200 && read.status !== 404) {
        return;
      }
      hydratedEpochs.add(epochKey);
      if (read.value !== null && read.value !== undefined) {
        options.applyRemote(read.value, accountId);
      }
    });
  };

  runForCurrentSession();
  const unsubscribe = subscribeAccountSession(runForCurrentSession);
  return () => {
    disposed = true;
    clearRetry();
    unsubscribe();
  };
}

/** Awaits any in-flight PostgreSQL hydration requests in tests. */
export async function flushAccountCloudHydrationsForTests(): Promise<void> {
  while (inflightHydrations.size > 0) {
    await Promise.allSettled([...inflightHydrations.values()]);
  }
  await Promise.resolve();
}

/** Clears internal hydration and timer caches between unit tests. */
export function resetAccountCloudStorageForTests(): void {
  clearPendingTimers();
  for (const timer of hydrationRetryTimers) {
    clearTimeout(timer);
  }
  hydrationRetryTimers.clear();
  hydratedEpochs.clear();
  inflightHydrations.clear();
  resetCloudChunksForTests();
  testModeEnabled = false;
}
