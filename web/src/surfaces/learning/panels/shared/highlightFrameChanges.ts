import { createSyncStore } from '@/store/createSyncStore';
import { readStorageText, writeStorageText } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

const store = createSyncStore<boolean>(
  STORAGE_KEYS.HIGHLIGHT_FRAME_CHANGES,
  () => readStorageText(STORAGE_KEYS.HIGHLIGHT_FRAME_CHANGES) !== '0',
  (value) => writeStorageText(STORAGE_KEYS.HIGHLIGHT_FRAME_CHANGES, value ? '1' : '0'),
);

export function getHighlightFrameChanges(): boolean {
  return store.get();
}

export function setHighlightFrameChanges(next: boolean): void {
  store.set(next);
}

export function useHighlightFrameChanges(): boolean {
  return store.use();
}
