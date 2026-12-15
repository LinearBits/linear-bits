import { safeLocalStorage } from './safeStorage';

/** Platform localStorage keys — must stay in sync with store/storageKeys.ts. */
const NS = 'linear-pad';
const k = (...parts: string[]) => [NS, ...parts].join(':');

export const PLATFORM_STORAGE_KEYS = {
  PENDING_UNLOAD_FLUSHES: k('pending-unload-flushes'),
} as const;

export type PlatformStorageKey = (typeof PLATFORM_STORAGE_KEYS)[keyof typeof PLATFORM_STORAGE_KEYS];

function localStore(): Storage | null {
  return safeLocalStorage();
}

function readRaw(key: string): string | null {
  try {
    return localStore()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Returns whether the write actually landed, so callers can gate follow-up work. */
function writeRaw(key: string, value: string): boolean {
  const store = localStore();
  if (!store) return false;
  try {
    store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function removeRaw(key: string): void {
  try {
    localStore()?.removeItem(key);
  } catch {
    // ignore
  }
}

export function readText(key: PlatformStorageKey): string | null {
  return readRaw(key);
}

export function writeText(key: PlatformStorageKey, value: string): boolean {
  return writeRaw(key, value);
}

export function removeText(key: PlatformStorageKey): void {
  removeRaw(key);
}
