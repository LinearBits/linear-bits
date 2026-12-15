import { describe, expect, it, vi } from 'vitest';
import { canonicalItemId } from '@/lib/content/itemAliases';

const loader = vi.hoisted(() => ({ calls: [] as number[], failOnce: new Set<number>() }));

vi.mock('./runnerVariantSupport/index.generated', () => ({
  RUNNER_VARIANT_SUPPORT_SCHEMA_VERSION: 1,
  RUNNER_VARIANT_SUPPORT_PLAN_DIGEST: 'a'.repeat(64),
  RUNNER_VARIANT_SUPPORT_SHARD_LOADERS: Array.from({ length: 32 }, (_, index) => () => {
    loader.calls.push(index);
    if (loader.failOnce.delete(index)) return Promise.reject(new Error('chunk failed'));
    const row = {
      contentVersion: '1',
      judgeLanguages: ['go'],
      variants: [
        {
          variantKey: 'go:file:solution.go',
          sourceSha256: 'b'.repeat(64),
          role: 'primary',
          runMode: 'full',
          judge: true,
        },
      ],
    };
    return Promise.resolve({
      RUNNER_VARIANT_SUPPORT_SHARD: { 'problem-a': row, 'problem-b': row },
      RUNNER_SNIPPET_SUPPORT_SHARD: {},
    });
  }),
}));

import { runnerVariantSupportShardIndex } from './runnerVariantSupportSharding';
import {
  hasRunnerVerifiedProblemSource,
  runnerJudgeSupports,
  runnerVariantSupportLoaded,
  runnerVariantSupportReady,
} from './verifiedLanguages';

describe('sharded runner support', () => {
  it('loads nothing at import and default-denies until the shard resolves', async () => {
    expect(loader.calls).toEqual([]);
    expect(runnerJudgeSupports('problem-a', '1', 'go')).toBe(false);
    expect(runnerVariantSupportLoaded('problem-a')).toBe(false);

    await runnerVariantSupportReady('problem-a');

    expect(loader.calls).toEqual([runnerVariantSupportShardIndex('problem-a')]);
    expect(runnerVariantSupportLoaded('problem-a')).toBe(true);
    expect(runnerJudgeSupports('problem-a', '1', 'go')).toBe(true);

    await runnerVariantSupportReady('problem-a');
    expect(loader.calls).toHaveLength(1);
  });

  it('loads the curated id shard alongside an alias', async () => {
    const alias = 'imp-6-find-shortest-path-with-dijkstra-s';
    const curated = canonicalItemId(alias);
    expect(curated).not.toBe(alias);
    loader.calls.length = 0;

    await runnerVariantSupportReady(alias);

    expect(new Set(loader.calls)).toEqual(
      new Set([alias, curated].map(runnerVariantSupportShardIndex)),
    );
    expect(runnerVariantSupportLoaded(alias)).toBe(true);
  });

  it('treats a failed shard as unconfirmed and retries it on the next call', async () => {
    const index = runnerVariantSupportShardIndex('problem-b');
    // The fixture ids hash to distinct shards, so this one has not been fetched yet.
    expect(loader.calls).not.toContain(index);
    loader.failOnce.add(index);

    await expect(hasRunnerVerifiedProblemSource('problem-b')).resolves.toBe(false);
    expect(runnerVariantSupportLoaded('problem-b')).toBe(false);

    await expect(hasRunnerVerifiedProblemSource('problem-b')).resolves.toBe(true);
    expect(runnerVariantSupportLoaded('problem-b')).toBe(true);
  });
});
