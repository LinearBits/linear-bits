import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const generatedSupport = vi.hoisted(
  () =>
    ({
      'problem-a': {
        contentVersion: '1',
        judgeLanguages: ['go'],
        variants: [],
      },
    }) as Record<
      string,
      {
        contentVersion: string;
        judgeLanguages: string[];
        variants: Array<{
          variantKey: string;
          sourceSha256: string;
          role: 'primary' | 'alternative';
          runMode: 'quick' | 'full';
          judge: boolean;
        }>;
      }
    >,
);

// Every shard serves the same fixture table: lookups only ever read the shard that
// the id hashes to, so the fixture row is found wherever 'problem-a' lands.
vi.mock('./runnerVariantSupport/index.generated', () => ({
  RUNNER_VARIANT_SUPPORT_SCHEMA_VERSION: 1,
  RUNNER_VARIANT_SUPPORT_PLAN_DIGEST: 'a'.repeat(64),
  RUNNER_VARIANT_SUPPORT_SHARD_LOADERS: Array.from(
    { length: 32 },
    () => () =>
      Promise.resolve({
        RUNNER_VARIANT_SUPPORT_SHARD: generatedSupport,
        RUNNER_SNIPPET_SUPPORT_SHARD: {},
      }),
  ),
}));

import {
  filterRunnerVerifiedVariants,
  hasRunnerVerifiedProblemSource,
  runnerJudgeSupports,
  runnerVariantSupportReady,
} from './verifiedLanguages';

beforeAll(() => runnerVariantSupportReady());

const variants = [
  { lang: 'go', file: 'solution.go', text: 'go', role: 'primary' as const },
  { lang: 'python', file: 'solution.py', text: 'py', role: 'primary' as const },
  { lang: 'Java', file: 'Solution.java', text: 'java', role: 'primary' as const },
];

function supported(
  variantKey: string,
  role: 'primary' | 'alternative' = 'primary',
  runMode: 'quick' | 'full' = 'full',
): (typeof generatedSupport)['problem-a']['variants'][number] {
  return {
    variantKey,
    sourceSha256: 'b'.repeat(64),
    role,
    runMode,
    judge: variantKey.startsWith('go:'),
  };
}

describe('filterRunnerVerifiedVariants', () => {
  beforeEach(() => {
    generatedSupport['problem-a']!.contentVersion = '1';
    generatedSupport['problem-a']!.judgeLanguages = ['go'];
    generatedSupport['problem-a']!.variants = [];
  });

  it('defaults to no executable variants when a problem has no generated evidence', () => {
    expect(filterRunnerVerifiedVariants('missing-problem', variants)).toEqual([]);
  });

  it('keeps exact suite-native and verified per-case-fallback entries only', () => {
    generatedSupport['problem-a']!.variants = [
      supported('go:file:solution.go'),
      supported('java:file:solution.java', 'primary', 'quick'),
    ];

    expect(
      filterRunnerVerifiedVariants('problem-a', variants).map((variant) => variant.lang),
    ).toEqual(['go', 'Java']);
  });

  it('fails closed on duplicate current identities or a generated role mismatch', () => {
    generatedSupport['problem-a']!.variants = [
      supported('go:file:solution.go'),
      supported('python:file:solution.py', 'alternative'),
    ];

    expect(
      filterRunnerVerifiedVariants('problem-a', [...variants, { ...variants[0]! }]).map(
        (variant) => variant.lang,
      ),
    ).toEqual([]);
  });

  it('rejects the whole problem when a valid row has a malformed or duplicate sibling', () => {
    const valid = supported('go:file:solution.go');
    generatedSupport['problem-a']!.variants = [
      valid,
      { ...supported('python:file:solution.py'), sourceSha256: 'not-a-sha' },
    ];
    expect(filterRunnerVerifiedVariants('problem-a', variants)).toEqual([]);

    generatedSupport['problem-a']!.variants = [valid, { ...valid }];
    expect(filterRunnerVerifiedVariants('problem-a', variants)).toEqual([]);
  });

  it('rejects duplicate or non-canonical judge languages for the whole problem', () => {
    generatedSupport['problem-a']!.variants = [supported('go:file:solution.go')];
    generatedSupport['problem-a']!.judgeLanguages = ['go', 'go'];
    expect(filterRunnerVerifiedVariants('problem-a', variants)).toEqual([]);

    generatedSupport['problem-a']!.judgeLanguages = ['Go'];
    expect(filterRunnerVerifiedVariants('problem-a', variants)).toEqual([]);
  });
});

describe('runnerJudgeSupports', () => {
  it('requires the exact generated content version and judge language', () => {
    generatedSupport['problem-a']!.contentVersion = '1';
    generatedSupport['problem-a']!.judgeLanguages = ['go'];
    generatedSupport['problem-a']!.variants = [supported('go:file:solution.go')];

    expect(runnerJudgeSupports('problem-a', '1', 'go')).toBe(true);
    expect(runnerJudgeSupports('problem-a', 'stale', 'go')).toBe(false);
    expect(runnerJudgeSupports('problem-a', '1', 'python')).toBe(false);
    expect(runnerJudgeSupports('missing-problem', '1', 'go')).toBe(false);
  });
});

describe('hasRunnerVerifiedProblemSource', () => {
  it('requires a valid generated problem row with executable variants', async () => {
    generatedSupport['problem-a']!.contentVersion = '1';
    generatedSupport['problem-a']!.judgeLanguages = ['go'];
    generatedSupport['problem-a']!.variants = [supported('go:file:solution.go')];

    await expect(hasRunnerVerifiedProblemSource('problem-a')).resolves.toBe(true);
    await expect(hasRunnerVerifiedProblemSource('missing-problem')).resolves.toBe(false);
    await expect(hasRunnerVerifiedProblemSource('  ')).resolves.toBe(false);
  });
});
