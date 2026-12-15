import { useCallback } from 'react';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createMemoryStore, createSyncStore } from '@/store/createSyncStore';
import { usePersonalizedStore } from './personalizationScope';

/**
 * Whether the Scene Book's notes column is rolled up so the artwork leads.
 * One switch for the whole book: a reader who studies by picture wants every
 * page to open that way, not to re-roll each spread.
 */
const KEY = STORAGE_KEYS.SCENE_NOTES_ROLLED;

function load(): boolean {
  return readStorageJson(KEY, false, (value): value is boolean => typeof value === 'boolean');
}

const store = createSyncStore<boolean>(KEY, load);
const temporary = createMemoryStore(false);

export function useSceneNotesRolled(): [boolean, (next: boolean) => void] {
  const [rolled, target] = usePersonalizedStore(store, temporary);
  const setRolled = useCallback(
    (next: boolean) => {
      target.set(next);
    },
    [target],
  );
  return [rolled, setRolled];
}

/** Re-read storage after seeding or clearing localStorage in tests. */
export function resetSceneNotesForTests(): void {
  store.set(load());
}
