import { useCallback, useSyncExternalStore } from 'react';
import {
  DEFAULT_SIDEBAR_BEHAVIOR,
  isSidebarBehavior,
  type SidebarBehavior,
} from '@linearbits/design/ui/SidebarControl';
import { canonicalBrowseTrackId } from '@/content/browseTrackAliases';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createMemoryStore, createSyncStore } from '@/store/createSyncStore';
import { usePersonalizedStore } from './personalizationScope';

/**
 * Global navigation sidebar layout state. One store for the whole app: the
 * sidebar frames every routed surface, so choosing Expanded, Collapsed, or
 * Expand on hover persists across Learn, Jobs, ERP, and Settings.
 */
export interface AppSidebarPrefs {
  /** Desktop sidebar mode; compact/immersive surfaces downgrade `'open'` to `'expandable'`. */
  behavior: SidebarBehavior;
  /** Whether Learn's Courses & tracks disclosure is expanded inside the compact sidebar. */
  tracksExpanded: boolean;
  /** Course (track) ids whose topic lists are expanded. */
  openCourses: string[];
  /**
   * Section ids (`prep`, `courses`, `study`, `explore`, …) whose branches are collapsed. Stored as the exception so a
   * newly shipped group starts expanded instead of hidden behind stale prefs.
   */
  closedGroups: string[];
  pinnedPages: string[];
  recentPages: string[];
}

const DEFAULTS: AppSidebarPrefs = {
  behavior: DEFAULT_SIDEBAR_BEHAVIOR,
  tracksExpanded: false,
  openCourses: [],
  closedGroups: [],
  pinnedPages: [],
  recentPages: [],
};

function pageIds(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && !!id))].slice(
    0,
    limit,
  );
}

function clampPrefs(value: unknown): AppSidebarPrefs {
  const raw = (value && typeof value === 'object' ? value : {}) as Partial<AppSidebarPrefs>;
  const behavior = isSidebarBehavior(raw.behavior) ? raw.behavior : DEFAULT_SIDEBAR_BEHAVIOR;
  return {
    behavior,
    tracksExpanded: raw.tracksExpanded === true,
    pinnedPages: pageIds(raw.pinnedPages, 32),
    recentPages: pageIds(raw.recentPages, 6),
    openCourses: Array.isArray(raw.openCourses)
      ? // Keep the most recently opened when capped — slicing from the front
        // would discard the course the learner just expanded.
        [
          ...new Set(
            raw.openCourses
              .filter((id): id is string => typeof id === 'string')
              .map(canonicalBrowseTrackId),
          ),
        ].slice(-64)
      : [],
    closedGroups: Array.isArray(raw.closedGroups)
      ? raw.closedGroups.filter((id): id is string => typeof id === 'string').slice(-32)
      : [],
  };
}

const KEY = STORAGE_KEYS.APP_SIDEBAR;
const explicitBehavior = createMemoryStore(false);

function load(): AppSidebarPrefs {
  const raw = readStorageJson<Partial<AppSidebarPrefs> | null>(KEY, null);
  explicitBehavior.set(isSidebarBehavior(raw?.behavior));
  return clampPrefs(raw);
}

const store = createSyncStore<AppSidebarPrefs>(KEY, load);
const temporary = createMemoryStore<AppSidebarPrefs>(DEFAULTS);

export function useAppSidebarPrefs(): [AppSidebarPrefs, (patch: Partial<AppSidebarPrefs>) => void] {
  const [prefs, target] = usePersonalizedStore(store, temporary);
  const patchPrefs = useCallback(
    (patch: Partial<AppSidebarPrefs>) => {
      if (target === store && isSidebarBehavior(patch.behavior)) explicitBehavior.set(true);
      target.update((prev) => clampPrefs({ ...prev, ...patch }));
    },
    [target],
  );
  return [prefs, patchPrefs];
}

/** True once a desktop sidebar behavior has been explicitly persisted in `appSidebarPrefs`. */
export function hasExplicitAppSidebarBehavior(): boolean {
  return explicitBehavior.get();
}

/** Synchronous read of the desktop sidebar behavior (safe for skeletons/placeholders). */
export function readAppSidebarBehavior(): SidebarBehavior {
  return store.get().behavior;
}

/** Updates the global desktop sidebar behavior in the persistent store. */
export function setAppSidebarBehavior(behavior: SidebarBehavior): void {
  if (!isSidebarBehavior(behavior)) return;
  if (store.get().behavior === behavior && hasExplicitAppSidebarBehavior()) return;
  explicitBehavior.set(true);
  store.update((prev) => clampPrefs({ ...prev, behavior }));
}

/** Reactive hook for the global desktop sidebar behavior (works with or without PersonalizationScope). */
export function useAppSidebarBehavior(): [SidebarBehavior, (next: SidebarBehavior) => void] {
  const behavior = useSyncExternalStore(
    store.subscribe,
    () => store.get().behavior,
    () => DEFAULT_SIDEBAR_BEHAVIOR,
  );
  return [behavior, setAppSidebarBehavior];
}

/** Re-read storage after seeding or clearing localStorage in tests. */
export function resetAppSidebarPrefsForTests(): void {
  store.set(load());
}
