import { createSyncStore } from '@/store/createSyncStore';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';

/** The bottom dock's pins; it holds only the question cue. */
const STORAGE_KEY = 'linear-pad:pinned-tools';

/** Reads `{ pinned: [...] }`; anything else means the cue is not pinned. */
export function parseCuePinned(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const { pinned } = raw as { pinned?: unknown };
  return Array.isArray(pinned) && pinned.includes('cue');
}

const cueStore = createSyncStore<boolean>(
  STORAGE_KEY,
  () => parseCuePinned(readStorageJson<unknown>(STORAGE_KEY, null)),
  (cue) => writeStorageJson(STORAGE_KEY, { pinned: cue ? ['cue'] : [] }),
);

export function useCuePinned(): boolean {
  return cueStore.use();
}

export function setCuePinned(pinned: boolean): void {
  cueStore.set(pinned);
}
