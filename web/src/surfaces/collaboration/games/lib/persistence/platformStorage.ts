import { STORAGE_KEYS } from '../../store/storageKeys';

export const PLATFORM_STORAGE_KEYS = {
  GUEST_ID: STORAGE_KEYS.GAMES_GUEST_ID,
  PERSONAL_ROOM: STORAGE_KEYS.GAMES_PERSONAL_ROOM,
} as const;

export type PlatformStorageKey = (typeof PLATFORM_STORAGE_KEYS)[keyof typeof PLATFORM_STORAGE_KEYS];

function localStore(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readText(key: PlatformStorageKey): string | null {
  try {
    return localStore()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeText(key: PlatformStorageKey, value: string): void {
  try {
    localStore()?.setItem(key, value);
  } catch {
    // ignore restricted storage
  }
}
