import type { PluginMetaEntry } from './pluginMetaLookup';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { getPackProblemSummary } from './pluginBoot';
import {
  PLUGIN_META_SUMMARY,
  PROBLEM_COUNT,
  type PluginMetaSummaryEntry,
} from '../plugins/_generated/pluginMetaSummary';

export { PLUGIN_META_SUMMARY, PROBLEM_COUNT, type PluginMetaSummaryEntry };

export { getPackProblemSummary };

/** Catalog boot enrichment without pulling the full PLUGIN_META table. */
export function getPluginMeta(id: string): PluginMetaEntry | undefined {
  const key = id.trim().toLowerCase();
  // Ids arrive from URLs and shared boards; `constructor` / `__proto__` must miss.
  const summary = hasOwn(PLUGIN_META_SUMMARY, key)
    ? PLUGIN_META_SUMMARY[key]
    : getPackProblemSummary(key);
  if (!summary) return undefined;
  return {
    id: key,
    title: summary.t,
    difficulty: summary.d,
    ...(summary.n ? { number: summary.n } : {}),
    ...(summary.p ? { pattern: summary.p } : {}),
    tags: [],
    summary: '',
    group: 'curated',
  };
}
