import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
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
type StorageKeyWriteListener = (key: string) => void;

const KEY_WRITE_EVENT = 'linearbits:storage-key-write';
const WRITE_FAILURE_EVENT = 'linearbits:storage-write-failure';
const WRITE_SUCCESS_EVENT = 'linearbits:storage-write-success';

interface StorageWriteMonitorState {
  readonly writeFailureListeners: Set<StorageWriteFailureListener>;
  readonly warnedKeySpaces: Set<string>;
  readonly failedWrites: Map<string, StorageWriteFailure>;
  lastWriteFailure: StorageWriteFailure | null;
  listenersInstalled: boolean;
  listenerController: AbortController | null;
}

const STORAGE_WRITE_MONITOR_TOKEN = createRuntimeToken<StorageWriteMonitorState>(
  'store/storage/writeMonitor',
);

function refreshLastWriteFailure(state: StorageWriteMonitorState): boolean {
  let next = state.lastWriteFailure;
  if (!next || !state.failedWrites.has(next.key)) {
    const failures = [...state.failedWrites.values()];
    next = failures[failures.length - 1] ?? null;
  }
  if (next === state.lastWriteFailure) return false;
  state.lastWriteFailure = next;
  return true;
}

function notifyWriteFailureListeners(
  state: StorageWriteMonitorState,
  failure: StorageWriteFailure | null,
): void {
  for (const listener of [...state.writeFailureListeners]) {
    try {
      listener(failure);
    } catch {
      // a broken listener must not make writes throw
    }
  }
}

function recordWriteFailure(
  state: StorageWriteMonitorState,
  storageKey: string,
  error: unknown,
): void {
  const failure: StorageWriteFailure = { key: storageKey, reason: classifyWriteError(error) };
  const keySpace = keySpaceOf(storageKey);
  state.failedWrites.delete(storageKey); // re-insert so the newest failure sorts last
  state.failedWrites.set(storageKey, failure);
  state.lastWriteFailure = failure;
  if (!state.warnedKeySpaces.has(keySpace)) {
    state.warnedKeySpaces.add(keySpace);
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
  notifyWriteFailureListeners(state, failure);
}

function recordWriteSuccess(state: StorageWriteMonitorState, storageKey: string): void {
  if (!state.failedWrites.delete(storageKey)) return;
  const keySpace = keySpaceOf(storageKey);
  if (![...state.failedWrites.keys()].some((key) => keySpaceOf(key) === keySpace)) {
    state.warnedKeySpaces.delete(keySpace);
  }
  if (refreshLastWriteFailure(state)) notifyWriteFailureListeners(state, state.lastWriteFailure);
}

function installMonitorListeners(state: StorageWriteMonitorState): void {
  if (
    state.listenersInstalled ||
    typeof window === 'undefined' ||
    typeof window.addEventListener !== 'function'
  ) {
    return;
  }
  const controller = new AbortController();
  state.listenerController = controller;
  state.listenersInstalled = true;
  window.addEventListener(
    WRITE_FAILURE_EVENT,
    (event) => {
      const detail = (event as CustomEvent<{ key: string; error: unknown }>).detail;
      if (detail) recordWriteFailure(state, detail.key, detail.error);
    },
    { signal: controller.signal },
  );
  window.addEventListener(
    WRITE_SUCCESS_EVENT,
    (event) => {
      const detail = (event as CustomEvent<{ key: string }>).detail;
      if (detail) recordWriteSuccess(state, detail.key);
    },
    { signal: controller.signal },
  );
}

function stateOf(runtime: AppRuntime): StorageWriteMonitorState {
  return runtime.get(STORAGE_WRITE_MONITOR_TOKEN, (rt) => {
    const state: StorageWriteMonitorState = {
      writeFailureListeners: new Set(),
      warnedKeySpaces: new Set(),
      failedWrites: new Map(),
      lastWriteFailure: null,
      listenersInstalled: false,
      listenerController: null,
    };
    installMonitorListeners(state);
    rt.onAccountReset(() => {
      state.lastWriteFailure = null;
      state.failedWrites.clear();
      state.warnedKeySpaces.clear();
      notifyWriteFailureListeners(state, null);
    });
    return state;
  });
}

/** Attach storage write-failure monitoring to `runtime` for this window. */
export function installStorageWriteMonitor(runtime: AppRuntime): void {
  installMonitorListeners(stateOf(runtime));
}

/** Returns an outstanding persistence failure, or null when every key-space is healthy. */
export function getLastStorageWriteFailure(
  runtime: AppRuntime = currentAppRuntime(),
): StorageWriteFailure | null {
  return stateOf(runtime).lastWriteFailure;
}

/** Subscribe to persistence failures (e.g. quota exceeded) and recoveries. Returns an unsubscribe. */
export function onStorageWriteFailure(
  listener: StorageWriteFailureListener,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  const state = stateOf(runtime);
  state.writeFailureListeners.add(listener);
  return () => {
    state.writeFailureListeners.delete(listener);
  };
}

/**
 * Hear every key this document writes or removes through these helpers, after
 * the write lands. Account sync uses it to notice per-item learner records
 * (run history, type-along records) without touching each writer. Listeners run
 * on every write, keystroke saves included, so they must stay cheap.
 */
export function onStorageKeyWrite(listener: StorageKeyWriteListener): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const handler = (event: Event) => {
    const key = (event as CustomEvent<string>).detail;
    if (typeof key !== 'string') return;
    try {
      listener(key);
    } catch (error) {
      // A broken listener must not make writes throw.
      reportCrash(error, { where: 'storage-key-write-listener' });
    }
  };
  window.addEventListener(KEY_WRITE_EVENT, handler);
  return () => {
    window.removeEventListener(KEY_WRITE_EVENT, handler);
  };
}

function notifyKeyWrite(storageKey: string): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  window.dispatchEvent(new CustomEvent(KEY_WRITE_EVENT, { detail: storageKey }));
}

export function resetStorageWriteFailuresForTests(
  runtime: AppRuntime = currentAppRuntime(),
  detach = false,
): void {
  const state = stateOf(runtime);
  state.lastWriteFailure = null;
  state.failedWrites.clear();
  state.warnedKeySpaces.clear();
  state.writeFailureListeners.clear();
  if (detach) {
    state.listenerController?.abort();
    state.listenerController = null;
    state.listenersInstalled = false;
  }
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

function reportWriteFailure(storageKey: string, error: unknown): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  window.dispatchEvent(
    new CustomEvent(WRITE_FAILURE_EVENT, { detail: { key: storageKey, error } }),
  );
}

function reportWriteSuccess(storageKey: string): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  window.dispatchEvent(new CustomEvent(WRITE_SUCCESS_EVENT, { detail: { key: storageKey } }));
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
  notifyKeyWrite(storageKey);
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
