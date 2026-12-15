import { useEffect } from 'react';
import { createMemoryStore, createSyncStore, type SyncStore } from '@/store/createSyncStore';
import { usePersonalizedStore } from '@/store/user-prefs/personalizationScope';
import { createServerSync, type ServerSync } from './sync/syncEngine';
import { SYNC_OK, syncFailure } from '@/lib/network/syncResult';
import { getUserSettings, mergeUserSettingsResult } from '@/platform';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  defaultPrefs,
  hydrateTypeAlongPrefs,
  loadPrefs,
  savePrefs,
  serializeTypeAlongPrefs,
  type TypeAlongPrefs,
} from '@/store/typealong/typeAlongStats';

const KEY = STORAGE_KEYS.TYPEALONG_PREFS;
const EMPTY = defaultPrefs();

export function mergeTypeAlongPrefs(local: TypeAlongPrefs, remote: TypeAlongPrefs): TypeAlongPrefs {
  const merged = { ...remote };
  for (const key of Object.keys(EMPTY) as (keyof TypeAlongPrefs)[]) {
    if (local[key] !== EMPTY[key]) Object.assign(merged, { [key]: local[key] });
  }
  return merged;
}

const preferencesSync: ServerSync<TypeAlongPrefs> = createServerSync<TypeAlongPrefs>({
  key: KEY,
  empty: EMPTY,
  pull: async (): Promise<TypeAlongPrefs | null> => {
    const local = store.get();
    const result = await getUserSettings();
    if (!result.ok) return null;
    return result.data?.typeAlongPrefs === undefined
      ? local
      : hydrateTypeAlongPrefs(result.data.typeAlongPrefs);
  },
  push: async (prefs) => {
    const result = await mergeUserSettingsResult({
      typeAlongPrefs: serializeTypeAlongPrefs(prefs),
    });
    if (result === null) return syncFailure(0, 'settings merge skipped');
    return result.ok ? SYNC_OK : syncFailure(result.status, result.error);
  },
  merge: mergeTypeAlongPrefs,
  persist: savePrefs,
  debounceMs: 350,
});

const store: SyncStore<TypeAlongPrefs> = createSyncStore<TypeAlongPrefs>(
  KEY,
  loadPrefs,
  preferencesSync.save,
);
preferencesSync.attach(store);
const temporaryStore = createMemoryStore<TypeAlongPrefs>(defaultPrefs());
let activeStore = store;

export function getPrefs(persist = activeStore === store): TypeAlongPrefs {
  return (persist ? store : temporaryStore).get();
}

export function patchPrefs(patch: Partial<TypeAlongPrefs>, persist = activeStore === store): void {
  (persist ? store : temporaryStore).update((previous) => ({ ...previous, ...patch }));
}

export function useTypeAlongPrefs(): TypeAlongPrefs {
  const [prefs, selectedStore] = usePersonalizedStore(store, temporaryStore);
  useEffect(() => {
    activeStore = selectedStore;
    return () => {
      if (activeStore === selectedStore) activeStore = store;
    };
  }, [selectedStore]);
  return prefs;
}
