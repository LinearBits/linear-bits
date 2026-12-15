/**
 * Fire-and-forget plugin chunk warmup. Dynamically imports the registry so
 * callers (store / Studio open) do not sync-pull the animations package.
 *
 * Shares one registry import promise with {@link useWorkspacePlugin} so a
 * open/neighbor prefetch and the canvas hook resolve the same module instance.
 */

import type { ProblemPlugin } from './types';

type RegistryModule = typeof import('@/core/registry');

let registryPromise: Promise<RegistryModule> | null = null;
let registryMod: RegistryModule | null = null;

/** Shared dynamic import of the plugin registry (prefetch + workspace hook). */
export function loadPluginRegistry(): Promise<RegistryModule> {
  if (registryPromise) return registryPromise;
  const pending = import('@/core/registry')
    .then((mod) => {
      if (registryPromise === pending) registryMod = mod;
      return mod;
    })
    .catch((error) => {
      if (registryPromise === pending) registryPromise = null;
      throw error;
    });
  registryPromise = pending;
  return pending;
}

/** Sync hit when the registry module has already resolved (e.g. after prefetch). */
export function getPrefetchedPlugin(
  pluginId: string | undefined,
): ProblemPlugin<any, any> | undefined {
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
  registryPromise = null;
  registryMod = null;
}
