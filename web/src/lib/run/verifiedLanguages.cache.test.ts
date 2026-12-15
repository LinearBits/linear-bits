import { describe, expect, it, vi } from 'vitest';

/** Counts how often validation touches the row's digest field. */
const reads = vi.hoisted(() => ({ sha: 0 }));

const table = vi.hoisted(() => ({
  'problem-a': {
    contentVersion: '1',
    judgeLanguages: ['go'],
    variants: [
      {
        variantKey: 'go:file:solution.go',
        get sourceSha256() {
          reads.sha += 1;
          return 'b'.repeat(64);
        },
        role: 'primary',
        runMode: 'full',
        judge: true,
      },
    ],
  },
}));

vi.mock('./runnerVariantSupport/index.generated', () => ({
  RUNNER_VARIANT_SUPPORT_SCHEMA_VERSION: 1,
  RUNNER_VARIANT_SUPPORT_PLAN_DIGEST: 'a'.repeat(64),
  RUNNER_VARIANT_SUPPORT_SHARD_LOADERS: Array.from(
    { length: 32 },
    () => () =>
      Promise.resolve({ RUNNER_VARIANT_SUPPORT_SHARD: table, RUNNER_SNIPPET_SUPPORT_SHARD: {} }),
  ),
}));

import { runnerJudgeSupports, runnerVariantSupportReady } from './verifiedLanguages';

describe('generated row validation', () => {
  it('validates a row on its first lookup only, not on every render-time lookup', async () => {
    await runnerVariantSupportReady('problem-a');

    expect(runnerJudgeSupports('problem-a', '1', 'go')).toBe(true);
    const firstLookup = reads.sha;
    expect(runnerJudgeSupports('problem-a', '1', 'go')).toBe(true);
    const repeatLookup = reads.sha - firstLookup;

    // What remains on a repeat is the per-call judge-variant check alone.
    expect(repeatLookup).toBeLessThan(firstLookup);
    expect(runnerJudgeSupports('problem-a', 'stale', 'go')).toBe(false);
  });
});
