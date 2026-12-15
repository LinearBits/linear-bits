import { PACK_PROBLEM_SUMMARY, PLUGIN_MANIFEST_NUMBERS } from '@/lib/_generated/catalogBoot';
import { hasOwn } from '@/lib/runtime/hasOwn';
import type { PluginMetaSummaryEntry } from './pluginMetaSummary';

export function getPackProblemSummary(id: string): PluginMetaSummaryEntry | undefined {
  return hasOwn(PACK_PROBLEM_SUMMARY, id) ? PACK_PROBLEM_SUMMARY[id] : undefined;
}

export function hasPluginMeta(id: string): boolean {
  const key = id.trim().toLowerCase();
  return hasOwn(PLUGIN_MANIFEST_NUMBERS, key) || hasOwn(PACK_PROBLEM_SUMMARY, key);
}
