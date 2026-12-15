import type { ShareState } from '@/store/navigation/shareState';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';
import { readStorageJson } from './storage';
import { trimToNull } from '@/lib/utils/trimToNull';
import { isRecord } from '@/lib/utils/isRecord';

/**
 * Named saved workspaces (#87). A project is just a ShareState snapshot stored in
 * localStorage by name; loading one applies the same problem/mode/theme.
 */
const KEY = STORAGE_KEYS.PROJECTS;

function projectName(name: string): string | null {
  return trimToNull(name);
}

/** Every ShareState field is text; anything else is a corrupt or colliding row. */
function isProjectSnapshot(value: unknown): value is ShareState {
  return isRecord(value) && Object.values(value).every((field) => typeof field === 'string');
}

function loadProjects(): Record<string, ShareState> {
  const raw = readStorageJson<unknown>(KEY, {});
  if (!isRecord(raw)) return {};
  const projects: Record<string, ShareState> = {};
  for (const [name, snapshot] of Object.entries(raw)) {
    const key = projectName(name);
    if (key && isProjectSnapshot(snapshot)) projects[key] = snapshot;
  }
  return projects;
}

const store = createSyncStore<Record<string, ShareState>>(KEY, loadProjects);

export function saveProject(name: string, snapshot: ShareState): void {
  const key = projectName(name);
  if (!key) return;
  store.update((data) => ({ ...data, [key]: snapshot }));
}

export function deleteProject(name: string): void {
  const key = projectName(name);
  if (!key) return;
  store.update((data) => {
    const next = { ...data };
    delete next[key];
    return next;
  });
}

export function useProjects(): Record<string, ShareState> {
  return store.use();
}
