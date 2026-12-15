import { useEffect, useState } from 'react';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';

/**
 * Fired after every save so same-tab readers (the sidebar's Pinned group, the
 * palette's Recent list) follow a favorite toggled in the launcher without a
 * reload — the `storage` event only reaches other tabs.
 */
const LAUNCHER_PREFERENCES_EVENT = 'admin:launcher-preferences';

export type ModuleLauncherPreferences = {
  favorites: string[];
  recent: string[];
  density: 'compact';
};

const STORAGE_KEY_PREFIX = 'linear-pad.admin.launcher.v2';

export function defaultPreferences(): ModuleLauncherPreferences {
  return {
    favorites: [],
    recent: [],
    density: 'compact',
  };
}

function normalizeIds(value: unknown, limit?: number): string[] {
  if (!Array.isArray(value)) return [];

  const ids: string[] = [];
  const seen = new Set<string>();
  for (const candidate of value) {
    if (typeof candidate !== 'string') continue;
    const id = candidate.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    if (limit && ids.length === limit) break;
  }
  return ids;
}

function normalizePreferences(value: unknown): ModuleLauncherPreferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return defaultPreferences();
  }

  const preferences = value as Partial<ModuleLauncherPreferences>;
  return {
    favorites: normalizeIds(preferences.favorites),
    recent: normalizeIds(preferences.recent, 5),
    density: 'compact',
  };
}

function storageKey(ownerId: string): string | null {
  const normalizedOwnerId = ownerId.trim();
  return normalizedOwnerId
    ? `${STORAGE_KEY_PREFIX}.${encodeURIComponent(normalizedOwnerId)}`
    : null;
}

export function loadLauncherPreferences(ownerId: string): ModuleLauncherPreferences {
  try {
    const key = storageKey(ownerId);
    const store = safeLocalStorage();
    if (!key || !store) return defaultPreferences();
    const stored = store.getItem(key);
    return stored ? normalizePreferences(JSON.parse(stored)) : defaultPreferences();
  } catch {
    return defaultPreferences();
  }
}

export function saveLauncherPreferences(
  preferences: ModuleLauncherPreferences,
  ownerId: string,
): ModuleLauncherPreferences {
  const normalized = normalizePreferences(preferences);
  try {
    const key = storageKey(ownerId);
    const store = safeLocalStorage();
    if (key && store) {
      store.setItem(key, JSON.stringify(normalized));
    }
  } catch {
    return normalized;
  }
  try {
    window.dispatchEvent(new Event(LAUNCHER_PREFERENCES_EVENT));
  } catch {
    // No window (SSR/tests without a DOM): nobody to tell.
  }
  return normalized;
}

/** Live view of one operator's launcher preferences. */
export function useLauncherPreferences(ownerId: string): ModuleLauncherPreferences {
  const [preferences, setPreferences] = useState(() => loadLauncherPreferences(ownerId));
  useEffect(() => {
    const reload = () => {
      const next = loadLauncherPreferences(ownerId);
      setPreferences((current) =>
        JSON.stringify(current) === JSON.stringify(next) ? current : next,
      );
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === storageKey(ownerId)) reload();
    };
    reload();
    window.addEventListener(LAUNCHER_PREFERENCES_EVENT, reload);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(LAUNCHER_PREFERENCES_EVENT, reload);
      window.removeEventListener('storage', onStorage);
    };
  }, [ownerId]);
  return preferences;
}

export function toggleFavorite(
  preferences: ModuleLauncherPreferences,
  moduleId: string,
): ModuleLauncherPreferences {
  const current = normalizePreferences(preferences);
  const [id] = normalizeIds([moduleId], 1);
  if (!id) return current;

  const favorites = current.favorites.includes(id)
    ? current.favorites.filter((favorite) => favorite !== id)
    : [id, ...current.favorites];
  return { ...current, favorites };
}

export function recordRecent(
  preferences: ModuleLauncherPreferences,
  moduleId: string,
): ModuleLauncherPreferences {
  const current = normalizePreferences(preferences);
  const [id] = normalizeIds([moduleId], 1);
  if (!id) return current;

  return normalizePreferences({
    ...current,
    recent: [id, ...current.recent.filter((recentId) => recentId !== id)].slice(0, 5),
  });
}
