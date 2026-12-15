import { fnv1a32 } from '@/lib/utils/fnv1a';

/**
 * The generated runner-support table is split into hash shards so a problem
 * open downloads one small chunk instead of the whole catalog's table. The
 * generator (scripts/runnerVariantSupportGeneration.mts) places rows with this
 * same function, and a unit test pins every committed row to its shard. Kept
 * apart from the loader so the generator can import it before any shard exists.
 */
export const RUNNER_VARIANT_SUPPORT_SHARD_COUNT = 32;

/** Shard for a problem id (variant rows) or a lesson item id (snippet rows). */
export function runnerVariantSupportShardIndex(id: string): number {
  return fnv1a32(id) % RUNNER_VARIANT_SUPPORT_SHARD_COUNT;
}
