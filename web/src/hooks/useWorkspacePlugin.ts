import { useQuery } from '@tanstack/react-query';
import { getPrefetchedPlugin, loadPluginRegistry } from '@/core/prefetchPlugin';
import type { ProblemPlugin } from '@/core/types';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { reloadOnceForStaleChunk } from '@/lib/runtime/staleChunkRecovery';
import { reportCrash } from '@/lib/telemetry/crashReporter';

/** A settled load attempt, tagged with the plugin id it describes. */
type PluginResolution = {
  id: string;
  plugin: ProblemPlugin<any, any> | undefined;
  error: string | null;
};

/**
 * Resolves the heavy plugin implementation for a problem, loading its group's chunk
 * on demand (#code-split). Metadata is already available synchronously for the
 * catalog/sidebar; only the canvas needs the full plugin, so this returns a loading
 * flag while the chunk fetches.
 *
 * Cache lives solely in `@/core/registry` (`loaded`). Prefetch via
 * {@link prefetchPlugin} populates that cache; this hook reads it sync when the
 * registry module is already warm so the hub does not flash "unavailable".
 */
export function useWorkspacePlugin(pluginId: string | undefined, enabled = true) {
  const runtime = useAppRuntime();
  const activePluginId = enabled ? pluginId : undefined;
  const syncPlugin = getPrefetchedPlugin(activePluginId);
  const query = useQuery<PluginResolution | null>(
    {
      queryKey: ['workspace-plugin', activePluginId ?? null],
      queryFn: async () => {
        const id = activePluginId!;
        const already = getPrefetchedPlugin(id);
        if (already) return { id, plugin: already, error: null };
        try {
          const registry = await loadPluginRegistry();
          const plugin = registry.getLoadedPlugin(id) ?? (await registry.loadPlugin(id));
          return {
            id,
            plugin,
            error: plugin ? null : `Plugin "${id}" not found`,
          };
        } catch (err: unknown) {
          if (reloadOnceForStaleChunk(err)) {
            return new Promise<PluginResolution | null>(() => undefined);
          }
          const message = err instanceof Error ? err.message : String(err);
          if (import.meta.env.DEV) {
            console.error(`[useWorkspacePlugin] failed to load "${id}"`, err);
          }
          // The log above is DEV-only, so a stale-deploy chunk 404 that leaves the
          // canvas stuck on "unavailable" was invisible in production.
          reportCrash(err, {
            where: 'workspace-plugin-load',
            extra: { pluginId: id },
          });
          return {
            id,
            plugin: undefined,
            error: message || `Failed to load plugin "${id}"`,
          };
        }
      },
      enabled: Boolean(activePluginId) && !syncPlugin,
      staleTime: Infinity,
      // A loaded plugin stays in the registry; only a failure would be remembered here.
      gcTime: 0,
    },
    runtime.queryClient,
  );

  const resolved = query.data;
  const settled = resolved && resolved.id === activePluginId ? resolved : null;
  const plugin = syncPlugin ?? settled?.plugin;
  const pluginError = plugin ? null : (settled?.error ?? null);
  const pluginLoading = Boolean(activePluginId) && !plugin && !pluginError;

  return { plugin, pluginLoading, pluginError };
}
