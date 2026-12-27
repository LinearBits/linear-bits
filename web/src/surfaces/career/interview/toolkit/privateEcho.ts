/**
 * What this guest itself put into a tool the room may not read back: its own
 * blind retro card, its anonymous poll pick, its anonymous pulse check-in.
 * The host's published tree withholds those (see `ToolDef.publish`), so the
 * author remembers them here for this tab, keyed by tool and item.
 */
import { safeSession } from '@/lib/persistence/safeStorage';
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

const STORAGE_KEY = 'linear-pad:toolkit-echo';
const MAX_ENTRIES = 200;

interface EchoStore {
  entries: Record<string, unknown> | null;
  version: number;
  listeners: Set<() => void>;
}

const ECHO_STORE_TOKEN = createRuntimeToken<EchoStore>('career/toolkit-private-echo');
function readStorageEntries(): Record<string, unknown> {
  const raw = safeSession.getItem(STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function storeOf(runtime: AppRuntime): EchoStore {
  return runtime.get(ECHO_STORE_TOKEN, (rt) => {
    const store: EchoStore = { entries: null, version: 0, listeners: new Set() };
    rt.onAccountReset(() => {
      store.entries = null;
      store.version += 1;
      for (const listener of store.listeners) listener();
    });
    return store;
  });
}

function load(store: EchoStore): Record<string, unknown> {
  store.entries ??= readStorageEntries();
  return store.entries;
}

function save(store: EchoStore, next: Record<string, unknown>): void {
  const keys = Object.keys(next);
  if (keys.length > MAX_ENTRIES) {
    for (const key of keys.slice(0, keys.length - MAX_ENTRIES)) delete next[key];
  }
  store.entries = next;
  store.version += 1;
  safeSession.setItem(STORAGE_KEY, JSON.stringify(next));
  for (const listener of store.listeners) listener();
}

export function rememberEcho(
  key: string,
  value: unknown,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const store = storeOf(runtime);
  save(store, { ...load(store), [key]: value });
}

export function forgetEcho(key: string, runtime: AppRuntime = currentAppRuntime()): void {
  const store = storeOf(runtime);
  const current = load(store);
  if (!(key in current)) return;
  const next = { ...current };
  delete next[key];
  save(store, next);
}

export function recallEcho<T>(
  key: string,
  isValue: (value: unknown) => value is T,
  runtime: AppRuntime = currentAppRuntime(),
): T | null {
  const value = load(storeOf(runtime))[key];
  return isValue(value) ? value : null;
}

/** Re-render when any remembered entry changes. */
export function useEchoVersion(explicitRuntime?: AppRuntime): number {
  const fallbackRuntime = useAppRuntime();
  const runtime = explicitRuntime ?? fallbackRuntime;
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const read = useCallback(() => storeOf(runtime).version, [runtime]);
  return useSyncExternalStore(subscribe, read, () => 0);
}
