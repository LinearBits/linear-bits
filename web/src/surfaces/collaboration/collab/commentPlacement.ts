import { useSyncExternalStore } from 'react';

/**
 * Comment placement mode, shared by the canvas toolbar's Comment button and the
 * CommentLayer inside the flow that turns the next click into a pin.
 */
let placing = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setCommentPlacing(next: boolean): void {
  if (placing === next) return;
  placing = next;
  for (const listener of listeners) listener();
}

export function useCommentPlacing(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => placing,
    () => false,
  );
}
