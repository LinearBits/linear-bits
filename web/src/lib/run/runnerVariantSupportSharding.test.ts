import { describe, expect, it } from 'vitest';
import {
  RUNNER_SNIPPET_SUPPORT,
  RUNNER_VARIANT_SUPPORT,
  RUNNER_VARIANT_SUPPORT_PLAN_DIGEST,
} from './runnerVariantSupport.generated';
import {
  RUNNER_VARIANT_SUPPORT_PLAN_DIGEST as HEADER_PLAN_DIGEST,
  RUNNER_VARIANT_SUPPORT_SHARD_LOADERS,
} from './runnerVariantSupport/index.generated';
import {
  RUNNER_VARIANT_SUPPORT_SHARD_COUNT,
  runnerVariantSupportShardIndex,
} from './runnerVariantSupportSharding';
import { RUNNER_VARIANT_SUPPORT_MANIFEST_VALID } from './runnerVariantSupportShards';

describe('committed runner support shards', () => {
  it('place every row in the shard its id hashes to, and nothing else', async () => {
    expect(RUNNER_VARIANT_SUPPORT_SHARD_LOADERS).toHaveLength(RUNNER_VARIANT_SUPPORT_SHARD_COUNT);
    expect(RUNNER_VARIANT_SUPPORT_MANIFEST_VALID).toBe(true);
    expect(HEADER_PLAN_DIGEST).toBe(RUNNER_VARIANT_SUPPORT_PLAN_DIGEST);

    const variants: Record<string, unknown> = {};
    const snippets: Record<string, unknown> = {};
    const shards = await Promise.all(RUNNER_VARIANT_SUPPORT_SHARD_LOADERS.map((load) => load()));
    shards.forEach((shard, index) => {
      for (const [table, merged] of [
        [shard.RUNNER_VARIANT_SUPPORT_SHARD, variants],
        [shard.RUNNER_SNIPPET_SUPPORT_SHARD, snippets],
      ] as const) {
        for (const [id, row] of Object.entries(table)) {
          expect(runnerVariantSupportShardIndex(id), id).toBe(index);
          expect(merged, id).not.toHaveProperty([id]);
          merged[id] = row;
        }
      }
    });

    expect(variants).toEqual(RUNNER_VARIANT_SUPPORT);
    expect(snippets).toEqual(RUNNER_SNIPPET_SUPPORT);
    // Same order the single generated table had, so whole-table readers see no change.
    const ids = Object.keys(RUNNER_VARIANT_SUPPORT);
    expect(ids).toEqual([...ids].sort((left, right) => left.localeCompare(right)));
  });
});
