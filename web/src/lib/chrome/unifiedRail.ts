/**
 * Whether the unified ERP rail is on screen beside the current page.
 *
 * The host (App.tsx) owns that decision; sealed apps such as Jobs read it here
 * to drop navigation the rail already carries, without importing the host.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

/** The unified rail's widths, shared by the host's placeholder and the rail's own skeleton. */
export const UNIFIED_RAIL_EXPANDED_W = 'var(--studio-rail-w, 13.5rem)';
export const UNIFIED_RAIL_COLLAPSED_W = 'var(--studio-icon-rail-w, 3rem)';

interface UnifiedRailState {
  visible: boolean;
  railCollapsed: boolean;
  headerNavHidden: boolean;
  headerThemeHidden: boolean;
  listeners: Set<() => void>;
}

const UNIFIED_RAIL_TOKEN = createRuntimeToken<UnifiedRailState>('lib/chrome/unifiedRail');

function railState(runtime: AppRuntime): UnifiedRailState {
  return runtime.get(UNIFIED_RAIL_TOKEN, () => ({
    visible: false,
    railCollapsed: false,
    headerNavHidden: false,
    headerThemeHidden: false,
    listeners: new Set(),
  }));
}

function emit(state: UnifiedRailState): void {
  for (const listener of [...state.listeners]) listener();
}

export function setUnifiedRailVisible(
  next: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = railState(runtime);
  if (state.visible === next) return;
  state.visible = next;
  emit(state);
}

/** The rail reports its own collapse: an icon strip does not carry a module's page links. */
export function setUnifiedRailCollapsed(
  next: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = railState(runtime);
  if (state.railCollapsed === next) return;
  state.railCollapsed = next;
  emit(state);
}

/** True while the rail is laid out expanded beside the page, with its page links. */
export function isUnifiedRailVisible(runtime: AppRuntime = currentAppRuntime()): boolean {
  const state = railState(runtime);
  return state.visible && !state.railCollapsed;
}

/**
 * Whether the desktop header hides its primary pills because a rail replaces
 * them (the unified rail, Jobs, the ERP home). The account menu then lists the
 * pills' destinations itself, so none of them becomes unreachable.
 */
export function setHeaderNavHidden(next: boolean, runtime: AppRuntime = currentAppRuntime()): void {
  const state = railState(runtime);
  if (state.headerNavHidden === next) return;
  state.headerNavHidden = next;
  emit(state);
}

export function isHeaderNavHidden(runtime: AppRuntime = currentAppRuntime()): boolean {
  return railState(runtime).headerNavHidden;
}

/** Whether the header omits its theme toggle (e.g. Learn workspace routes with the rail). */
export function setHeaderThemeHidden(
  next: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = railState(runtime);
  if (state.headerThemeHidden === next) return;
  state.headerThemeHidden = next;
  emit(state);
}

export function isHeaderThemeHidden(runtime: AppRuntime = currentAppRuntime()): boolean {
  return railState(runtime).headerThemeHidden;
}

function useRailFlag(read: (runtime: AppRuntime) => boolean): boolean {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const state = railState(runtime);
      state.listeners.add(listener);
      return () => {
        state.listeners.delete(listener);
      };
    },
    [runtime],
  );
  const getSnapshot = useCallback(() => read(runtime), [read, runtime]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useUnifiedRailVisible(): boolean {
  return useRailFlag(isUnifiedRailVisible);
}

export function useHeaderNavHidden(): boolean {
  return useRailFlag(isHeaderNavHidden);
}

export function useHeaderThemeHidden(): boolean {
  return useRailFlag(isHeaderThemeHidden);
}
