/**
 * Fire-and-forget plugin chunk warmup. Dynamically imports the registry so
 * callers (store / Studio open) do not sync-pull the animations package.
 *
 * Shares one registry import promise with {@link useWorkspacePlugin} so a
 * open/neighbor prefetch and the canvas hook resolve the same module instance.
 */

import { once } from '@/lib/utils/pureMemo';
import type { ProblemPlugin } from './types';

type RegistryModule = typeof import('@/core/registry');

const registryImportState = once(() => ({
  registryPromise: null as Promise<RegistryModule> | null,
  registryMod: null as RegistryModule | null,
}));

/** Shared dynamic import of the plugin registry (prefetch + workspace hook). */
export function loadPluginRegistry(): Promise<RegistryModule> {
  const cache = registryImportState();
  if (cache.registryPromise) return cache.registryPromise;
  const pending = import('@/core/registry')
    .then((mod) => {
      if (cache.registryPromise === pending) cache.registryMod = mod;
      return mod;
    })
    .catch((error) => {
      if (cache.registryPromise === pending) cache.registryPromise = null;
      throw error;
    });
  cache.registryPromise = pending;
  return pending;
}

/** Sync hit when the registry module has already resolved (e.g. after prefetch). */
export function getPrefetchedPlugin(
  pluginId: string | undefined,
): ProblemPlugin<any, any> | undefined {
  const { registryMod } = registryImportState();
  const id = pluginId?.trim();
  if (!id || !registryMod) return undefined;
  return registryMod.getLoadedPlugin(id);
}

/** Warm a problem plugin chunk if it is not already loaded. */
export function prefetchPlugin(pluginId: string | undefined): void {
  const id = pluginId?.trim();
  if (!id) return;
  void loadPluginRegistry()
    .then((registry) => {
      if (registry.getLoadedPlugin(id)) return;
      return registry.loadPlugin(id);
    })
    .catch((err: unknown) => {
      if (import.meta.env.DEV) {
        console.warn(`[prefetchPlugin] failed to warm "${id}"`, err);
      }
    });
}

/** Test-only: drop the registry import cache between cases. */
export function resetPrefetchPluginForTests(): void {
  const cache = registryImportState();
  cache.registryPromise = null;
  cache.registryMod = null;
}
