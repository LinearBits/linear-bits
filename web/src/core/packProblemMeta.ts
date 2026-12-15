import type { PluginMetaEntry } from './pluginMetaLookup';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { PACK_PROBLEM_META } from '@/lib/_generated/packProblemMeta';

/**
 * An installed pack problem's full meta (summary, tags, complexities). Its own
 * lazy module: first paint carries only the pack summary in catalogBoot, and
 * the live catalog loads this without the built-in PLUGIN_META table.
 */
export function getPackProblemMeta(id: string): PluginMetaEntry | undefined {
  const key = id.trim().toLowerCase();
  const meta = hasOwn(PACK_PROBLEM_META, key) ? PACK_PROBLEM_META[key] : undefined;
  return meta && { ...meta, tags: [...meta.tags] };
}
