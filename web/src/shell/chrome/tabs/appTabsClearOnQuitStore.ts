/**
 * Prefer session-scoped open tabs (clear when the browser tab closes) vs
 * restoring the strip across visits from localStorage.
 */
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';

const KEY = STORAGE_KEYS.APP_TABS_CLEAR_ON_QUIT;

function load(): boolean {
  const raw = readStorageJson<unknown>(KEY, null);
  if (raw == null) return true;
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'object' && raw !== null && 'enabled' in raw) {
    return (raw as { enabled?: unknown }).enabled !== false;
  }
  return true;
}

export const appTabsClearOnQuitStore = createSyncStore<boolean>(KEY, load, (value) =>
  writeStorageJson(KEY, { enabled: value }),
);

export function isClearTabsOnQuit(): boolean {
  return appTabsClearOnQuitStore.get();
}

/** Preference only — appTabsStore rebinds persistence after changing it. */
export function setClearTabsOnQuitPreference(enabled: boolean): void {
  if (appTabsClearOnQuitStore.get() === enabled) return;
  appTabsClearOnQuitStore.set(enabled);
}

/** Re-read storage after seeding or clearing localStorage in tests. */
export function resetAppTabsClearOnQuitForTests(): void {
  appTabsClearOnQuitStore.set(load());
}
