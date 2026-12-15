import { reportCrash } from '@/lib/telemetry/crashReporter';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';

export type StorageKey = string;
export type StorageValidator<T> = (value: unknown) => value is T;

type StorageWriteFailureReason = 'quota' | 'security' | 'unknown';

export interface StorageWriteFailure {
  key: string;
  reason: StorageWriteFailureReason;
}

type StorageWriteFailureListener = (failure: StorageWriteFailure | null) => void;

const writeFailureListeners = new Set<StorageWriteFailureListener>();
const warnedKeySpaces = new Set<string>();
const failedWrites = new Map<string, StorageWriteFailure>();
let lastWriteFailure: StorageWriteFailure | null = null;

function refreshLastWriteFailure(): boolean {
  let next = lastWriteFailure;
  if (!next || !failedWrites.has(next.key)) {
    const failures = [...failedWrites.values()];
    next = failures[failures.length - 1] ?? null;
  }
  if (next === lastWriteFailure) return false;
  lastWriteFailure = next;
  return true;
}

/** Returns an outstanding persistence failure, or null when every key-space is healthy. */
export function getLastStorageWriteFailure(): StorageWriteFailure | null {
  return lastWriteFailure;
}

/** Subscribe to persistence failures (e.g. quota exceeded) and recoveries. Returns an unsubscribe. */
export function onStorageWriteFailure(listener: StorageWriteFailureListener): () => void {
  writeFailureListeners.add(listener);
  return () => {
    writeFailureListeners.delete(listener);
  };
}

type StorageKeyWriteListener = (key: string) => void;
const keyWriteListeners = new Set<StorageKeyWriteListener>();

/**
 * Hear every key this document writes or removes through these helpers, after
 * the write lands. Account sync uses it to notice per-item learner records
 * (run history, type-along records) without touching each writer. Listeners run
 * on every write, keystroke saves included, so they must stay cheap.
 */
export function onStorageKeyWrite(listener: StorageKeyWriteListener): () => void {
  keyWriteListeners.add(listener);
  return () => {
    keyWriteListeners.delete(listener);
  };
}

function notifyKeyWrite(storageKey: string): void {
  for (const listener of keyWriteListeners) {
    try {
      listener(storageKey);
    } catch (error) {
      // A broken listener must not make writes throw.
      reportCrash(error, { where: 'storage-key-write-listener' });
    }
  }
}

export function resetStorageWriteFailuresForTests(): void {
  lastWriteFailure = null;
  failedWrites.clear();
  warnedKeySpaces.clear();
  writeFailureListeners.clear();
}

const DOJO_SUB_NAMESPACES = new Set(['game', 'muted', 'theme', 'accent']);
const SUB_NAMESPACE_HUBS = new Set(['memory-room', 'memory-rooms', 'memory-alphabet']);

/** Keys follow `linear-pad:<feature>:...` — warn once per feature, not per key. */
function keySpaceOf(storageKey: string): string {
  if (!storageKey.includes(':')) {
    return storageKey.split('.', 2).join('.');
  }
  const parts = storageKey.split(':');
  if (parts[0] === 'linear-pad' && parts.length >= 3) {
    if (parts[1] === 'dojo' && DOJO_SUB_NAMESPACES.has(parts[2]!)) {
      return parts.slice(0, 3).join(':');
    }
    if (SUB_NAMESPACE_HUBS.has(parts[1]!)) {
      return parts.slice(0, 3).join(':');
    }
  }
  return parts.slice(0, 2).join(':');
}

function classifyWriteError(error: unknown): StorageWriteFailureReason {
  if (error instanceof DOMException) {
    if (
      error.name === 'QuotaExceededError' ||
      error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      error.code === 22 ||
      error.code === 1014
    ) {
      return 'quota';
    }
    if (error.name === 'SecurityError') return 'security';
  }
  return 'unknown';
}

function notifyWriteFailureListeners(failure: StorageWriteFailure | null): void {
  for (const listener of writeFailureListeners) {
    try {
      listener(failure);
    } catch {
      // a broken listener must not make writes throw
    }
  }
}

function reportWriteFailure(storageKey: string, error: unknown): void {
  const failure: StorageWriteFailure = { key: storageKey, reason: classifyWriteError(error) };
  const keySpace = keySpaceOf(storageKey);
  failedWrites.delete(storageKey); // re-insert so the newest failure sorts last
  failedWrites.set(storageKey, failure);
  lastWriteFailure = failure;
  if (!warnedKeySpaces.has(keySpace)) {
    warnedKeySpaces.add(keySpace);
    console.warn(
      `[storage] Failed to persist "${keySpace}" data (${failure.reason}); changes may not be saved.`,
      error,
    );
    // Inside the warn-once guard on purpose: a quota-exhausted key-space fails on
    // every keystroke, and reporting each one would spend the session budget here.
    // Only the key-space travels — the full key carries item and problem ids.
    // A SecurityError is the browser enforcing its storage policy. The app has
    // already degraded to memory-only state and tells the learner; it is not an outage.
    if (failure.reason !== 'security') {
      reportCrash(error, { where: 'storage-write', extra: { keySpace, reason: failure.reason } });
    }
  }
  notifyWriteFailureListeners(failure);
}

function reportWriteSuccess(storageKey: string): void {
  if (!failedWrites.delete(storageKey)) return;
  const keySpace = keySpaceOf(storageKey);
  if (![...failedWrites.keys()].some((key) => keySpaceOf(key) === keySpace)) {
    warnedKeySpaces.delete(keySpace);
  }
  if (refreshLastWriteFailure()) notifyWriteFailureListeners(lastWriteFailure);
}

function normalizeStorageKey(key: StorageKey): string | null {
  const normalized = key.trim();
  return normalized || null;
}

const localStore = safeLocalStorage;

function readWithStorage<T>(
  key: StorageKey,
  fallback: T,
  read: (storage: Storage, storageKey: string) => T,
): T {
  const storageKey = normalizeStorageKey(key);
  if (!storageKey) return fallback;
  const storage = localStore();
  if (!storage) return fallback;
  try {
    return read(storage, storageKey);
  } catch {
    return fallback;
  }
}

function writeWithStorage(
  key: StorageKey,
  write: (storage: Storage, storageKey: string) => void,
): boolean {
  const storageKey = normalizeStorageKey(key);
  if (!storageKey) return false;
  const storage = localStore();
  if (!storage) {
    if (typeof window !== 'undefined') {
      reportWriteFailure(
        storageKey,
        new DOMException('Browser storage is unavailable', 'SecurityError'),
      );
    }
    return false;
  }
  try {
    write(storage, storageKey);
    reportWriteSuccess(storageKey);
  } catch (error) {
    reportWriteFailure(storageKey, error);
    return false;
  }
  if (keyWriteListeners.size > 0) notifyKeyWrite(storageKey);
  return true;
}

export function readStorageJson<T>(
  key: StorageKey,
  fallback: T,
  validate?: StorageValidator<T> | undefined,
): T {
  return readWithStorage(key, fallback, (storage, storageKey) => {
    const raw = storage.getItem(storageKey);
    if (raw == null) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (validate && !validate(parsed)) return fallback;
    return parsed as T;
  });
}

export function writeStorageJson(key: StorageKey, value: unknown): void {
  tryWriteStorageJson(key, value);
}

export function tryWriteStorageJson(key: StorageKey, value: unknown): boolean {
  return writeWithStorage(key, (storage, storageKey) => {
    const serialized = JSON.stringify(value);
    if (serialized === undefined) {
      storage.removeItem(storageKey);
      return;
    }
    storage.setItem(storageKey, serialized);
  });
}

export function readStorageText(key: StorageKey, fallback: string | null = null): string | null {
  return readWithStorage(
    key,
    fallback,
    (storage, storageKey) => storage.getItem(storageKey) ?? fallback,
  );
}

export function writeStorageText(key: StorageKey, value: string): void {
  tryWriteStorageText(key, value);
}

export function tryWriteStorageText(key: StorageKey, value: string): boolean {
  return writeWithStorage(key, (storage, storageKey) => {
    if (value == null) {
      storage.removeItem(storageKey);
      return;
    }
    storage.setItem(storageKey, value);
  });
}

export function removeStorageValue(key: StorageKey): void {
  tryRemoveStorageValue(key);
}

export function tryRemoveStorageValue(key: StorageKey): boolean {
  return writeWithStorage(key, (storage, storageKey) => storage.removeItem(storageKey));
}
