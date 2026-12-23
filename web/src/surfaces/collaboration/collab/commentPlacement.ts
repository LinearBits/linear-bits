import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

/**
 * Comment placement mode, shared by the canvas toolbar's Comment button and the
 * CommentLayer inside the flow that turns the next click into a pin.
 */
interface CommentPlacementStore {
  placing: boolean;
  listeners: Set<() => void>;
}

const COMMENT_PLACEMENT_TOKEN = createRuntimeToken<CommentPlacementStore>(
  'collaboration/comment-placement',
);

function storeOf(runtime: AppRuntime): CommentPlacementStore {
  return runtime.get(COMMENT_PLACEMENT_TOKEN, (rt) => {
    const store: CommentPlacementStore = { placing: false, listeners: new Set() };
    rt.onAccountReset(() => {
      store.placing = false;
      for (const listener of store.listeners) listener();
    });
    return store;
  });
}

function subscribe(runtime: AppRuntime, listener: () => void): () => void {
  const { listeners } = storeOf(runtime);
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setCommentPlacing(runtime: AppRuntime, next: boolean): void {
  const store = storeOf(runtime);
  if (store.placing === next) return;
  store.placing = next;
  for (const listener of store.listeners) listener();
}

export function useCommentPlacing(): boolean {
  const runtime = useAppRuntime();
  const sub = useCallback((listener: () => void) => subscribe(runtime, listener), [runtime]);
  const getSnapshot = useCallback(() => storeOf(runtime).placing, [runtime]);
  return useSyncExternalStore(sub, getSnapshot, () => false);
}
