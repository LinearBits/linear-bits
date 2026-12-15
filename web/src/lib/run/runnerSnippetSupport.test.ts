import { describe, expect, it, vi } from 'vitest';

const shardLoads = vi.hoisted(() => [] as number[]);

vi.mock('./runnerVariantSupport/index.generated', () => ({
  RUNNER_VARIANT_SUPPORT_SCHEMA_VERSION: 1,
  RUNNER_VARIANT_SUPPORT_PLAN_DIGEST: 'a'.repeat(64),
  RUNNER_VARIANT_SUPPORT_SHARD_LOADERS: Array.from({ length: 32 }, (_, index) => () => {
    shardLoads.push(index);
    return Promise.resolve({
      RUNNER_VARIANT_SUPPORT_SHARD: {},
      RUNNER_SNIPPET_SUPPORT_SHARD: {
        'lesson-a:snippet:0': {
          language: 'python',
          sourceSha256: 'e651ef002de96727cf3b1f8533ebb5c1036d12d795ec486c4cbd4ed2872fde31',
        },
      },
    });
  }),
}));

import { runnerSnippetSupported } from './runnerSnippetSupport';
import { runnerVariantSupportShardIndex } from './runnerVariantSupportSharding';

describe('runnerSnippetSupported', () => {
  it('requires an exact item, normalized language, and source digest', async () => {
    await expect(
      runnerSnippetSupported({
        itemId: 'lesson-a:snippet:0',
        code: "print('ok')",
        language: 'python',
      }),
    ).resolves.toBe(true);
    await expect(
      runnerSnippetSupported({
        itemId: 'lesson-a:snippet:0',
        code: "print('changed')",
        language: 'python',
      }),
    ).resolves.toBe(false);
    await expect(
      runnerSnippetSupported({
        itemId: 'problem-a',
        code: "print('ok')",
        language: 'python',
      }),
    ).resolves.toBe(false);
    await expect(
      runnerSnippetSupported({
        itemId: 'lesson-a:snippet:0',
        code: "print('ok')",
        language: 'typescript',
      }),
    ).resolves.toBe(false);
  });

  it('fetches only the shard holding the item, once', () => {
    expect(new Set(shardLoads)).toEqual(
      new Set(
        ['lesson-a:snippet:0', 'problem-a'].map((itemId) => runnerVariantSupportShardIndex(itemId)),
      ),
    );
    expect(shardLoads.length).toBe(new Set(shardLoads).size);
  });
});
