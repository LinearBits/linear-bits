/**
 * What this guest itself put into a tool the room may not read back: its own
 * blind retro card, its anonymous poll pick, its anonymous pulse check-in.
 * The host's published tree withholds those (see `ToolDef.publish`), so the
 * author remembers them here for this tab, keyed by tool and item.
 */
import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'linear-pad:toolkit-echo';
const MAX_ENTRIES = 200;

let entries: Record<string, unknown> | null = null;
let version = 0;
const listeners = new Set<() => void>();

function load(): Record<string, unknown> {
  if (entries) return entries;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    entries =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
  } catch {
    entries = {};
  }
  return entries;
}

function save(next: Record<string, unknown>): void {
  const keys = Object.keys(next);
  if (keys.length > MAX_ENTRIES) {
    for (const key of keys.slice(0, keys.length - MAX_ENTRIES)) delete next[key];
  }
  entries = next;
  version += 1;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // best-effort
  }
  for (const listener of listeners) listener();
}

export function rememberEcho(key: string, value: unknown): void {
  save({ ...load(), [key]: value });
}

export function forgetEcho(key: string): void {
  const current = load();
  if (!(key in current)) return;
  const next = { ...current };
  delete next[key];
  save(next);
}

export function recallEcho<T>(key: string, isValue: (value: unknown) => value is T): T | null {
  const value = load()[key];
  return isValue(value) ? value : null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Re-render when any remembered entry changes. */
export function useEchoVersion(): number {
  return useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
}
