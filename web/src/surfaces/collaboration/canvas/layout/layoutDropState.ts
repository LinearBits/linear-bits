import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

/** Ephemeral drag-over target for layout slot drop zones (header popover + host body grid). */
export type LayoutDropTarget = { hostId: string; slotIndex: number } | null;

interface LayoutDropStore {
  target: LayoutDropTarget;
  listeners: Set<() => void>;
}

const LAYOUT_DROP_TOKEN = createRuntimeToken<LayoutDropStore>('collaboration/layout-drop-target');

function storeOf(runtime: AppRuntime): LayoutDropStore {
  return runtime.get(LAYOUT_DROP_TOKEN, (rt) => {
    const store: LayoutDropStore = { target: null, listeners: new Set() };
    rt.onAccountReset(() => {
      store.target = null;
      store.listeners.forEach((l) => l());
    });
    return store;
  });
}

function normalizeDropTarget(next: LayoutDropTarget): LayoutDropTarget {
  if (!next) return null;
  const hostId = next.hostId.trim();
  if (!hostId || !Number.isInteger(next.slotIndex) || next.slotIndex < 0) return null;
  return { hostId, slotIndex: next.slotIndex };
}

export function getLayoutDropTarget(runtime: AppRuntime): LayoutDropTarget {
  return storeOf(runtime).target;
}

export function setLayoutDropTarget(runtime: AppRuntime, next: LayoutDropTarget): void {
  const store = storeOf(runtime);
  const normalized = normalizeDropTarget(next);
  if (
    store.target?.hostId === normalized?.hostId &&
    store.target?.slotIndex === normalized?.slotIndex
  )
    return;
  store.target = normalized;
  store.listeners.forEach((l) => l());
}

export function subscribeLayoutDropTarget(runtime: AppRuntime, listener: () => void): () => void {
  const { listeners } = storeOf(runtime);
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLayoutDropTarget(): LayoutDropTarget {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeLayoutDropTarget(runtime, listener),
    [runtime],
  );
  const getSnapshot = useCallback(() => getLayoutDropTarget(runtime), [runtime]);
  return useSyncExternalStore(subscribe, getSnapshot);
}
