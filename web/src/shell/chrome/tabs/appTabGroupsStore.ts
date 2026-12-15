/**
 * Which tab-strip category groups are collapsed.
 *
 * Group membership is derived from the catalog on every render, so the only
 * thing worth keeping on disk is the learner's collapse state.
 */
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';

const KEY = STORAGE_KEYS.APP_TAB_GROUP_UI;

function load(): string[] {
  const raw = readStorageJson<unknown>(KEY, null);
  if (!raw || typeof raw !== 'object') return [];
  const ids = (raw as { collapsedIds?: unknown }).collapsedIds;
  if (!Array.isArray(ids)) return [];
  const out: string[] = [];
  for (const entry of ids) {
    if (typeof entry !== 'string') continue;
    const id = entry.trim();
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

export const appTabGroupsStore = createSyncStore<string[]>(KEY, load, (value) =>
  writeStorageJson(KEY, { collapsedIds: value }),
);

export function setGroupCollapsed(id: string, collapsed: boolean): void {
  appTabGroupsStore.update((prev) => {
    if (prev.includes(id) === collapsed) return prev;
    return collapsed ? [...prev, id] : prev.filter((entry) => entry !== id);
  });
}

/**
 * Drop collapse state for groups that no longer exist (category fell below two
 * open tabs). Without this, reopening a second tab resurrects a stale fold.
 */
export function pruneCollapsedGroups(liveGroupIds: ReadonlySet<string>): void {
  // Bail before `update` — sync stores reload from localStorage on every
  // update, and a no-op recipe still notifies when the reload yields a new
  // array reference, which would loop any effect that calls this.
  if (!appTabGroupsStore.get().some((id) => !liveGroupIds.has(id))) return;
  appTabGroupsStore.update((prev) => prev.filter((id) => liveGroupIds.has(id)));
}

/** Re-read storage after seeding or clearing localStorage in tests. */
export function resetAppTabGroupsForTests(): void {
  appTabGroupsStore.set(load());
}
