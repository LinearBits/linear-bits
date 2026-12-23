/**
 * A change counter for the two server-supplied overlays on memory rooms:
 * admin publication overrides, and operator dot placements.
 *
 * Both arrive from public mirrors fetched fire-and-forget at boot, and both are
 * stored on `AppRuntime`. Setters bump the version; components subscribe
 * through {@link useMemoryRoomOverlayVersion} and use it as a memo dependency,
 * so the next paint reads the fresh map.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

interface MemoryRoomOverlayState {
  version: number;
  listeners: Set<() => void>;
}

const MEMORY_ROOM_OVERLAY_TOKEN = createRuntimeToken<MemoryRoomOverlayState>(
  'lib/memory/memoryRoomOverlayStore',
);

function overlayState(runtime: AppRuntime): MemoryRoomOverlayState {
  return runtime.get(MEMORY_ROOM_OVERLAY_TOKEN, () => ({
    version: 0,
    listeners: new Set(),
  }));
}

/** Called by the overlay setters after they replace their map. */
export function bumpMemoryRoomOverlays(runtime: AppRuntime = currentAppRuntime()): void {
  const state = overlayState(runtime);
  state.version += 1;
  for (const listener of [...state.listeners]) {
    try {
      listener();
    } catch (error) {
      // A throwing subscriber must not stop the others from learning.
      if (typeof globalThis.reportError === 'function') globalThis.reportError(error);
      else console.error('Memory room overlay listener failed', error);
    }
  }
}

/**
 * Re-render when an overlay mirror lands. Use the returned value as a memo
 * dependency wherever `memoryRoomOverride` / `memoryRoomPlacements` is read.
 */
export function useMemoryRoomOverlayVersion(): number {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const state = overlayState(runtime);
      state.listeners.add(listener);
      return () => {
        state.listeners.delete(listener);
      };
    },
    [runtime],
  );
  const getSnapshot = useCallback(() => overlayState(runtime).version, [runtime]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
