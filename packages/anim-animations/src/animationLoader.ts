import type { ProblemPlugin } from '@linear-anim/runtime';

export function createAnimationLoader(
  loadUncached: (id: string) => Promise<ProblemPlugin<any, any> | undefined>,
) {
  const loaded = new Map<string, ProblemPlugin<any, any>>();
  const MAX_LOADED_ANIMATIONS = 8;
  const pendingLoads = new Map<string, Promise<ProblemPlugin<any, any> | undefined>>();
  let cacheGeneration = 0;

  function load(pluginId: string): Promise<ProblemPlugin<any, any> | undefined> {
    const cached = loaded.get(pluginId);
    if (cached) {
      loaded.delete(pluginId);
      loaded.set(pluginId, cached);
      return Promise.resolve(cached);
    }

    const existing = pendingLoads.get(pluginId);
    if (existing) return existing;

    const generation = cacheGeneration;
    const pending = loadUncached(pluginId)
      .then((plugin) => {
        if (plugin && generation === cacheGeneration && pendingLoads.get(pluginId) === pending) {
          loaded.set(pluginId, plugin);
          if (loaded.size > MAX_LOADED_ANIMATIONS) loaded.delete(loaded.keys().next().value!);
        }
        return plugin;
      })
      .finally(() => {
        if (pendingLoads.get(pluginId) === pending) pendingLoads.delete(pluginId);
      });
    pendingLoads.set(pluginId, pending);
    return pending;
  }

  function invalidate(pluginId?: string) {
    cacheGeneration += 1;
    if (pluginId) {
      loaded.delete(pluginId);
      pendingLoads.delete(pluginId);
    } else {
      loaded.clear();
      pendingLoads.clear();
    }
  }

  return { load, invalidate };
}
