import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { readStorageText, removeStorageValue, writeStorageText } from '@/store/persistence';
import {
  STORAGE_DOJO_EXTRA_PROGRESS_KEYS,
  STORAGE_DOJO_PREFIX,
  STORAGE_KEYS,
} from '@/store/storageKeys';

/**
 * Bulk export/import/reset for Dojo progress — the device-local star/level
 * data the settings panel lets a learner back up, restore, or erase. Kept
 * separate from the settings UI so the storage-scanning logic can be tested
 * and reused without mounting a component.
 */

const SETTINGS_KEYS = new Set<string>([
  STORAGE_KEYS.DOJO_THEME,
  STORAGE_KEYS.DOJO_ACCENT,
  STORAGE_KEYS.DOJO_MUTED,
]);

/**
 * True only for Dojo progress keys. Settings (theme/accent/mute) are excluded so
 * an import cannot silently restyle the shell, and every non-Dojo key is
 * excluded so these controls never touch notes, drafts, plans or SRS state.
 */
function isDojoProgressKey(key: string): boolean {
  if (SETTINGS_KEYS.has(key)) return false;
  return key.startsWith(STORAGE_DOJO_PREFIX) || STORAGE_DOJO_EXTRA_PROGRESS_KEYS.includes(key);
}

function collectProgressEntries(): Record<string, string> {
  const data: Record<string, string> = {};
  const store = safeLocalStorage();
  if (!store) return data; // quota / privacy mode — nothing readable to export
  for (const key of Object.keys(store)) {
    if (!isDojoProgressKey(key)) continue;
    const value = readStorageText(key, null);
    if (value != null) data[key] = value;
  }
  return data;
}

export function exportProgress(): void {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    localOnly: true as const,
    entries: collectProgressEntries(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = `dojo-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  } finally {
    // Revoking in the same task can cancel the download before the browser
    // has read the blob (Firefox, older Safari); let the click dispatch first.
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

export function applyImportedProgress(entries: Record<string, unknown>): number {
  let applied = 0;
  for (const [key, value] of Object.entries(entries)) {
    if (!isDojoProgressKey(key)) continue;
    if (typeof value !== 'string') continue;
    writeStorageText(key, value);
    applied += 1;
  }
  return applied;
}

export function resetAllDojoProgress(): void {
  const store = safeLocalStorage();
  if (store) {
    for (const key of Object.keys(store)) {
      if (isDojoProgressKey(key)) removeStorageValue(key);
    }
  }
  location.reload();
}
