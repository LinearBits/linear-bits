/**
 * Where a text card's formatting bar docks while the card is edited. The
 * card's selection toolbar offers a slot; the card's editor claims the dock
 * (the toolbar switches to its writing layout) and portals its bar into the
 * slot, so the words keep the whole card and the controls stay one size at
 * any zoom. With no slot on offer — no toolbar for this card — the editor
 * keeps its own pill above the text.
 */
import { useCallback, useRef, useSyncExternalStore } from 'react';

const slots = new Map<string, HTMLElement>();
const claims = new Map<string, number>();
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Ref for the slot card `id`'s toolbar offers. */
export function useFormatDockSlot(id: string): (element: HTMLElement | null) => void {
  const offered = useRef<HTMLElement | null>(null);
  return useCallback(
    (element: HTMLElement | null) => {
      const previous = offered.current;
      offered.current = element;
      if (element) slots.set(id, element);
      else if (previous && slots.get(id) === previous) slots.delete(id);
      else return;
      emit();
    },
    [id],
  );
}

/** The slot on offer for card `id`, or null. */
export function useFormatDock(id: string): HTMLElement | null {
  return useSyncExternalStore(
    subscribe,
    () => slots.get(id) ?? null,
    () => null,
  );
}

/** Card `id`'s editor takes the dock; returns the release. */
export function claimFormatDock(id: string): () => void {
  claims.set(id, (claims.get(id) ?? 0) + 1);
  emit();
  return () => {
    const left = (claims.get(id) ?? 1) - 1;
    if (left > 0) claims.set(id, left);
    else claims.delete(id);
    emit();
  };
}

/** Whether an editor of card `id` has claimed the dock. */
export function useFormatDockClaimed(id: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => claims.has(id),
    () => false,
  );
}
