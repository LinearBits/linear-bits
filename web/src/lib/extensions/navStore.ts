import { useCallback, useEffect, useSyncExternalStore } from 'react';
import type { ModuleAccess } from '@linearbits/sdk';
import type { ActiveProductMode } from '@/lib/navigation/productMode';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { ExtensionNavItem } from './contributions';
import { HAS_EXTENSION_PACKS } from './presence';

export interface LoadedExtensionNavItem {
  readonly owner: string;
  readonly productMode?: ActiveProductMode | null;
  readonly moduleAccess?: ModuleAccess | undefined;
  readonly navItem: ExtensionNavItem;
  /** The item's own flag, its module switch, and every required pack are on. */
  readonly isEnabled: (flags: { isFlagEnabled(key: string): boolean }) => boolean;
}

const EMPTY_NAV_ITEMS: readonly LoadedExtensionNavItem[] = Object.freeze([]);

interface ExtensionNavState {
  snapshot: readonly LoadedExtensionNavItem[];
  loadStarted: boolean;
  listeners: Set<() => void>;
}

const EXTENSION_NAV_TOKEN = createRuntimeToken<ExtensionNavState>('lib/extensions/navStore');

function navState(runtime: AppRuntime): ExtensionNavState {
  return runtime.get(EXTENSION_NAV_TOKEN, () => ({
    snapshot: EMPTY_NAV_ITEMS,
    loadStarted: false,
    listeners: new Set(),
  }));
}

export function publishExtensionNavItems(
  items: readonly LoadedExtensionNavItem[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = navState(runtime);
  state.snapshot = Object.freeze([...items]);
  for (const listener of [...state.listeners]) listener();
}

/**
 * Boot-safe hook returning extension-contributed navigation items without
 * statically pulling `installedPacks` onto the cold HTML-splash import graph.
 */
export function useLoadedExtensionNavItems(): readonly LoadedExtensionNavItem[] {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const state = navState(runtime);
      state.listeners.add(listener);
      return () => {
        state.listeners.delete(listener);
      };
    },
    [runtime],
  );
  const getSnapshot = useCallback(() => navState(runtime).snapshot, [runtime]);
  const items = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    const state = navState(runtime);
    if (!HAS_EXTENSION_PACKS || state.loadStarted) return;
    state.loadStarted = true;
    void import('./contributions')
      .then(({ getGatedExtensionNavItems }) => {
        publishExtensionNavItems(getGatedExtensionNavItems(), runtime);
      })
      .catch(() => {
        state.loadStarted = false;
      });
  }, [runtime]);
  return items;
}
