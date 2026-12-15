import { useEffect, useState } from 'react';
import { getPrefetchedPlugin, loadPluginRegistry } from '@/core/prefetchPlugin';
import type { ProblemPlugin } from '@/core/types';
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
  const activePluginId = enabled ? pluginId : undefined;
  const syncPlugin = getPrefetchedPlugin(activePluginId);
  // One keyed slot instead of parallel plugin/loading/error states: every field
  // carries the id it describes, so a switch to a new problem can never surface
  // the previous plugin's "not found" message while the new chunk is in flight.
  const [resolved, setResolved] = useState<PluginResolution | null>(null);

  useEffect(() => {
    if (!activePluginId) {
      setResolved(null);
      return;
    }

    const already = getPrefetchedPlugin(activePluginId);
    if (already) {
      setResolved({ id: activePluginId, plugin: already, error: null });
      return;
    }

    let cancelled = false;
    setResolved(null);

    void loadPluginRegistry()
      .then(async (registry) => {
        const plugin =
          registry.getLoadedPlugin(activePluginId) ?? (await registry.loadPlugin(activePluginId));
        if (cancelled) return;
        setResolved({
          id: activePluginId,
          plugin,
          error: plugin ? null : `Plugin "${activePluginId}" not found`,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (reloadOnceForStaleChunk(err)) return;
        const message = err instanceof Error ? err.message : String(err);
        if (import.meta.env.DEV) {
          console.error(`[useWorkspacePlugin] failed to load "${activePluginId}"`, err);
        }
        // The log above is DEV-only, so a stale-deploy chunk 404 that leaves the
        // canvas stuck on "unavailable" was invisible in production.
        reportCrash(err, {
          where: 'workspace-plugin-load',
          extra: { pluginId: activePluginId },
        });
        setResolved({
          id: activePluginId,
          plugin: undefined,
          error: message || `Failed to load plugin "${activePluginId}"`,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [activePluginId]);

  const settled = resolved && resolved.id === activePluginId ? resolved : null;
  const plugin = syncPlugin ?? settled?.plugin;
  const pluginError = plugin ? null : (settled?.error ?? null);
  const pluginLoading = Boolean(activePluginId) && !plugin && !pluginError;

  return { plugin, pluginLoading, pluginError };
}
