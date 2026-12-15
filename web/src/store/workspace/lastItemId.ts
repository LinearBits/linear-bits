import { useSyncExternalStore } from 'react';
import { readStorageText, writeStorageText } from '@/store/persistence/storage';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { LAST_ITEM_KEY } from './workspaceConstants';

/**
 * The last problem the learner opened, as a subscribable value.
 *
 * A surface that stays mounted (the sidebar's Continue row) must follow every
 * open without reading localStorage on each navigation. While anyone is
 * subscribed the value lives here: writers in this tab go through
 * {@link writeLastItemId}, and other tabs arrive as a `storage` event. With no
 * subscribers nothing is cached, so a read never serves a value written behind
 * this module's back.
 */
const listeners = new Set<() => void>();
let snapshot: string | null = null;

function readStored(): string {
  const stored = readStorageText(LAST_ITEM_KEY, null)?.trim() ?? '';
  return stored ? canonicalItemId(stored) : '';
}

function publish(next: string) {
  if (next === snapshot) return;
  snapshot = next;
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  // Same-tab stores announce their own keys through `storage` as well (drafts,
  // notes); only this key, or a whole-storage clear (null key), can change it.
  if (event.key !== null && event.key !== LAST_ITEM_KEY) return;
  publish(readStored());
}

// Sign-out moves this key into the departed account's vault without a storage
// event, so the always-mounted Continue row kept naming that account's problem.
onAccountStateCleared(() => {
  if (listeners.size > 0) publish(readStored());
});

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) {
    snapshot = readStored();
    window.addEventListener('storage', onStorage);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    snapshot = null;
    window.removeEventListener('storage', onStorage);
  };
}

function getSnapshot(): string {
  return snapshot ?? readStored();
}

export function writeLastItemId(itemId: string): void {
  const canonical = canonicalItemId(itemId.trim());
  writeStorageText(LAST_ITEM_KEY, canonical);
  if (listeners.size > 0) publish(canonical);
}

/** Last opened item id, or '' when there is none. */
export function useLastItemId(): string {
  return useSyncExternalStore(subscribe, getSnapshot, () => '');
}
