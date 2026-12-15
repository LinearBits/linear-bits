import {
  createSyncStore as createSyncStoreCore,
  type StoreSaver,
  type SyncStore,
} from '@linearbits/shared/store/createSyncStore';
import { writeStorageJson } from '@/store/persistence/storage';

export type { StoreSaver, SyncStore };

/**
 * localStorage-backed store with a default persister for the given key.
 * Cross-tab updates reload via the shared storage-event listener.
 */
export function createSyncStore<T>(
  key: string,
  load: () => T,
  save: StoreSaver<T> = (value) => writeStorageJson(key, value),
): SyncStore<T> {
  return createSyncStoreCore(load, save, { storageKey: key, reload: load });
}

/** In-memory store with the same subscribe/use surface; nothing persisted. */
export function createMemoryStore<T>(initial: T): SyncStore<T> {
  return createSyncStoreCore(
    () => initial,
    () => {},
  );
}
