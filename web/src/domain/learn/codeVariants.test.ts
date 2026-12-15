import { describe, expect, it } from 'vitest';
import {
  isPrimaryChainVariant,
  runnerVariantInventory,
  runnerVariantKey,
  solutionCodeVariants,
  type CodeVariant,
} from './codeVariants';

/** Bundled shapes: ports carry role 'primary'; alternates role 'alternative'. */
const bundledPrimary: CodeVariant = {
  lang: 'go',
  file: 'solution.go',
  text: 'bundled go',
  approachId: 'primary',
  approachLabel: 'Hash map',
  role: 'primary',
};
describe('published solution variants', () => {
  it('keeps reference language ports and alternative methods from API rows', () => {
    const live = solutionCodeVariants([
      { language: 'go', file: 'solution.go', code: 'live go', isPrimary: true },
      { language: 'java', file: 'Solution.java', code: 'live java', isPrimary: false },
      { language: 'python', file: 'solution.py', code: 'live python', isPrimary: false },
      { language: 'java', file: 'variants/brute-force.java', code: 'live brute', isPrimary: false },
    ]);

    expect(live.map((variant) => variant.file)).toEqual([
      'solution.go',
      'Solution.java',
      'solution.py',
      'variants/brute-force.java',
    ]);
    expect(live.map(isPrimaryChainVariant)).toEqual([true, true, true, false]);
  });

  it('keeps method teaching notes attached to the selected API solution', () => {
    const [variant] = solutionCodeVariants([
      {
        language: 'go',
        file: 'variants/per-index-complement-search.go',
        code: 'live binary search',
        methodSummary: 'Search the sorted suffix for each complement.',
        methodTimeComplexity: 'O(n log n)',
        methodSpaceComplexity: 'O(1)',
      },
    ]);
    expect(variant).toMatchObject({
      methodSummary: 'Search the sorted suffix for each complement.',
      methodTimeComplexity: 'O(n log n)',
      methodSpaceComplexity: 'O(1)',
    });
  });

  it('keeps one authored method identity across differently named language ports', () => {
    const variants = solutionCodeVariants([
      {
        language: 'go',
        file: 'variants/hash-set.go',
        code: 'go source',
        approachId: 'hash-set-lookup',
        approachLabel: 'Hash set lookup',
      },
      {
        language: 'java',
        file: 'variants/hash-set-lookup.java',
        code: 'java source',
        approachId: 'hash-set-lookup',
        approachLabel: 'Hash set lookup',
      },
    ]);
    expect(variants.map((variant) => variant.approachId)).toEqual([
      'hash-set-lookup',
      'hash-set-lookup',
    ]);
    expect(variants.map((variant) => variant.approachLabel)).toEqual([
      'Hash set lookup',
      'Hash set lookup',
    ]);
  });
});

describe('production runner variant identity', () => {
  it('uses the normalized transport file so later approach metadata cannot change identity', () => {
    expect(runnerVariantKey(bundledPrimary)).toBe('go:file:solution.go');
    expect(
      runnerVariantKey({
        ...bundledPrimary,
        file: '.\\Solution.go',
        approachId: 'server-enriched-label',
      }),
    ).toBe('go:file:solution.go');
    expect(runnerVariantKey({ lang: 'ts', file: 'solution.ts' })).toBe(
      'typescript:file:solution.ts',
    );
  });

  it('denies rows without a stable file or approach identity', () => {
    const unstable: CodeVariant = { lang: 'go', text: 'package main' };

    expect(runnerVariantKey(unstable)).toBeNull();
    expect(runnerVariantInventory([bundledPrimary, unstable])).toEqual([
      {
        key: 'go:file:solution.go',
        source: bundledPrimary.text,
        role: 'primary',
        variant: bundledPrimary,
      },
    ]);
  });
});
