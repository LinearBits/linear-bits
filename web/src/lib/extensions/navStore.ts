import { useEffect, useSyncExternalStore } from 'react';
import type { ModuleAccess } from '@linearbits/sdk';
import type { ExtensionNavItem } from './contributions';
import { HAS_EXTENSION_PACKS } from './presence';

export interface LoadedExtensionNavItem {
  readonly owner: string;
  readonly moduleAccess?: ModuleAccess | undefined;
  readonly navItem: ExtensionNavItem;
  /** The item's own flag, its module switch, and every required pack are on. */
  readonly isEnabled: (flags: { isFlagEnabled(key: string): boolean }) => boolean;
}

const EMPTY_NAV_ITEMS: readonly LoadedExtensionNavItem[] = Object.freeze([]);
let snapshot: readonly LoadedExtensionNavItem[] = EMPTY_NAV_ITEMS;
let loadStarted = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): readonly LoadedExtensionNavItem[] {
  return snapshot;
}

export function publishExtensionNavItems(items: readonly LoadedExtensionNavItem[]): void {
  snapshot = Object.freeze([...items]);
  for (const listener of listeners) listener();
}

/**
 * Boot-safe hook returning extension-contributed navigation items without
 * statically pulling `installedPacks` onto the cold HTML-splash import graph.
 */
export function useLoadedExtensionNavItems(): readonly LoadedExtensionNavItem[] {
  const items = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    if (!HAS_EXTENSION_PACKS || loadStarted) return;
    loadStarted = true;
    void import('./contributions')
      .then(({ getGatedExtensionNavItems }) => {
        publishExtensionNavItems(getGatedExtensionNavItems());
      })
      .catch(() => {
        loadStarted = false;
      });
  }, []);
  return items;
}
