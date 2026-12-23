import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { readStorageText, writeStorageText } from '@/store/persistence/storage';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { LAST_ITEM_KEY } from './workspaceConstants';

/**
 * The last problem the learner opened, as a subscribable value.
 *
 * A surface that stays mounted (the sidebar's Continue row) must follow every
 * open without reading localStorage on each navigation. While anyone is
 * subscribed the value lives on `AppRuntime`: writers in this tab go through
 * {@link writeLastItemId}, and other tabs arrive as a `storage` event. With no
 * subscribers nothing is cached, so a read never serves a value written behind
 * this module's back.
 */
const LAST_ITEM_CHANGED_EVENT = 'linear-pad:last-item-changed';

interface LastItemState {
  readonly listeners: Set<() => void>;
  snapshot: string | null;
  onStorage: (event: StorageEvent) => void;
  onLocalChange: (event: Event) => void;
}

const LAST_ITEM_TOKEN = createRuntimeToken<LastItemState>('store/workspace/lastItemId');

function readStored(): string {
  const stored = readStorageText(LAST_ITEM_KEY, null)?.trim() ?? '';
  return stored ? canonicalItemId(stored) : '';
}

function publish(state: LastItemState, next: string) {
  if (next === state.snapshot) return;
  state.snapshot = next;
  for (const listener of [...state.listeners]) listener();
}

function stateOf(runtime: AppRuntime): LastItemState {
  return runtime.get(LAST_ITEM_TOKEN, (rt) => {
    const state: LastItemState = {
      listeners: new Set(),
      snapshot: null,
      onStorage(event: StorageEvent) {
        // Same-tab stores announce their own keys through `storage` as well (drafts,
        // notes); only this key, or a whole-storage clear (null key), can change it.
        if (event.key !== null && event.key !== LAST_ITEM_KEY) return;
        publish(state, readStored());
      },
      onLocalChange(event: Event) {
        const next = (event as CustomEvent<string>).detail;
        if (typeof next === 'string') publish(state, next);
      },
    };
    const handleCleared = () => {
      if (state.listeners.size > 0) publish(state, readStored());
    };
    // Sign-out moves this key into the departed account's vault without a storage
    // event, so the always-mounted Continue row kept naming that account's problem.
    rt.onAccountReset(handleCleared);
    onAccountStateCleared(handleCleared);
    return state;
  });
}

function subscribe(runtime: AppRuntime, listener: () => void): () => void {
  const state = stateOf(runtime);
  if (state.listeners.size === 0 && typeof window !== 'undefined') {
    state.snapshot = readStored();
    window.addEventListener('storage', state.onStorage);
    window.addEventListener(LAST_ITEM_CHANGED_EVENT, state.onLocalChange);
  }
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
    if (state.listeners.size > 0) return;
    state.snapshot = null;
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', state.onStorage);
      window.removeEventListener(LAST_ITEM_CHANGED_EVENT, state.onLocalChange);
    }
  };
}

function getSnapshot(runtime: AppRuntime): string {
  const state = stateOf(runtime);
  return state.snapshot ?? readStored();
}

export function writeLastItemId(itemId: string): void {
  const canonical = canonicalItemId(itemId.trim());
  writeStorageText(LAST_ITEM_KEY, canonical);
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent<string>(LAST_ITEM_CHANGED_EVENT, { detail: canonical }));
  }
}

/** Last opened item id, or '' when there is none. */
export function useLastItemId(): string {
  const runtime = useAppRuntime();
  const subscribeRt = useCallback(
    (listener: () => void) => subscribe(runtime, listener),
    [runtime],
  );
  const readRt = useCallback(() => getSnapshot(runtime), [runtime]);
  return useSyncExternalStore(subscribeRt, readRt, () => '');
}
