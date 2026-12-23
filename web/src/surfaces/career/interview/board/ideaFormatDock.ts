/**
 * Where a text card's formatting bar docks while the card is edited. The
 * card's selection toolbar offers a slot; the card's editor claims the dock
 * (the toolbar switches to its writing layout) and portals its bar into the
 * slot, so the words keep the whole card and the controls stay one size at
 * any zoom. With no slot on offer — no toolbar for this card — the editor
 * keeps its own pill above the text.
 */
import { useCallback, useRef, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

interface FormatDockStore {
  slots: Map<string, HTMLElement>;
  claims: Map<string, number>;
  listeners: Set<() => void>;
}

const FORMAT_DOCK_TOKEN = createRuntimeToken<FormatDockStore>('career/idea-format-dock');

function storeOf(runtime: AppRuntime): FormatDockStore {
  return runtime.get(FORMAT_DOCK_TOKEN, (rt) => {
    const store: FormatDockStore = { slots: new Map(), claims: new Map(), listeners: new Set() };
    onAccountDeparture(rt, () => {
      store.slots.clear();
      store.claims.clear();
      for (const listener of store.listeners) listener();
    });
    return store;
  });
}

function emit(store: FormatDockStore): void {
  for (const listener of store.listeners) listener();
}

/** Ref for the slot card `id`'s toolbar offers. */
export function useFormatDockSlot(id: string): (element: HTMLElement | null) => void {
  const runtime = useAppRuntime();
  const offered = useRef<HTMLElement | null>(null);
  return useCallback(
    (element: HTMLElement | null) => {
      const store = storeOf(runtime);
      const previous = offered.current;
      offered.current = element;
      if (element) store.slots.set(id, element);
      else if (previous && store.slots.get(id) === previous) store.slots.delete(id);
      else return;
      emit(store);
    },
    [id, runtime],
  );
}

/** The slot on offer for card `id`, or null. */
export function useFormatDock(id: string): HTMLElement | null {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const getSnapshot = useCallback(() => storeOf(runtime).slots.get(id) ?? null, [id, runtime]);
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

/** Card `id`'s editor takes the dock; returns the release. */
export function claimFormatDock(id: string, runtime: AppRuntime = currentAppRuntime()): () => void {
  const store = storeOf(runtime);
  store.claims.set(id, (store.claims.get(id) ?? 0) + 1);
  emit(store);
  return () => {
    const left = (store.claims.get(id) ?? 1) - 1;
    if (left > 0) store.claims.set(id, left);
    else store.claims.delete(id);
    emit(store);
  };
}

/** Whether an editor of card `id` has claimed the dock. */
export function useFormatDockClaimed(id: string): boolean {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const getSnapshot = useCallback(() => storeOf(runtime).claims.has(id), [id, runtime]);
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
