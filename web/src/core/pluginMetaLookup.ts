/**
 * Sync plugin metadata lookup — no animation loaders.
 * Safe for catalog boot and other eager paths that only need titles/tags.
 */
import { PLUGIN_META, type PluginMetaEntry } from '../plugins/_generated/pluginMeta';
import { getPackProblemMeta } from './packProblemMeta';

export type { PluginMetaEntry } from '../plugins/_generated/pluginMeta';

function normalizePluginId(id: string): string {
  return id.trim().toLowerCase();
}

function buildMetaById(): ReadonlyMap<string, PluginMetaEntry> {
  const entries: [string, PluginMetaEntry][] = [];
  const seen = new Set<string>();
  for (const m of PLUGIN_META) {
    const id = normalizePluginId(m.id);
    if (!id) continue;
    if (seen.has(id)) {
      // Plain member access: `import.meta.env?.DEV` defeats Vite's define
      // replacement and inlines the whole env object into the chunk.
      if (import.meta.env.DEV) {
        console.warn(`[core/pluginMetaLookup] Duplicate plugin id "${m.id}" ignored`);
      }
      continue;
    }
    seen.add(id);
    entries.push([id, m]);
  }
  return new Map(entries);
}

const metaById = buildMetaById();

/** One plugin's metadata (sync), or undefined if the id is unknown. */
export function getPluginMeta(id: string): PluginMetaEntry | undefined {
  const key = normalizePluginId(id);
  return metaById.get(key) ?? getPackProblemMeta(key);
}
