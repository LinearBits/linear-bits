import { fnv1a32 } from '@/lib/utils/fnv1a';
import { tryProblemDojoGameIdForPlugin } from './problemDojoGameId';

export const PROBLEM_DOJO_SEED_SHARD_COUNT = 32;

export function normalizeProblemDojoSeedPluginId(
  pluginId: string | null | undefined,
): string | null {
  const gameId = tryProblemDojoGameIdForPlugin(pluginId);
  return gameId?.slice('problem:'.length) ?? null;
}

/** FNV-1a keeps shard placement stable across the generator and browser runtime. */
export function problemDojoSeedShardIndex(pluginId: string): number {
  return fnv1a32(pluginId) % PROBLEM_DOJO_SEED_SHARD_COUNT;
}
