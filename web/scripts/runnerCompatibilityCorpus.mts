import type { ProblemPlugin } from '@/core/types';
import { GROUP_LOADERS, PLUGIN_GROUPS } from '@/plugins';

/**
 * The exact product plugin corpus, including simulator-owned inputs and cases.
 *
 * Loaded through the product's group loaders: the sync `importedPlugins` /
 * `prepPlugins` lists are simulator-less scene plugins whose runner cases
 * reference inputs they do not carry.
 */
export async function loadRunnerCompatibilityPlugins(): Promise<ProblemPlugin<any, any>[]> {
  const groups = await Promise.all(PLUGIN_GROUPS.map((group) => GROUP_LOADERS[group]()));
  return groups.flat();
}
