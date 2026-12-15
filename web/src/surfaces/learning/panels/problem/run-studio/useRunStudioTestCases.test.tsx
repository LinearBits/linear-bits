/**
 * @vitest-environment happy-dom
 */
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content';
import type { ProblemPlugin } from '@/core';
import { useRunStudioTestCases } from './useRunStudioTestCases';

const RUNNER_CASES = [
  { id: 'a', inputId: 'a', comparator: { kind: 'exact' as const, expected: 1 } },
  { id: 'b', inputId: 'b', comparator: { kind: 'exact' as const, expected: 2 } },
];

vi.mock('@/content/runtimeProblemBriefs', () => ({
  briefFor: () => ({
    statements: [],
    points: [],
    cases: [{ label: 'Example 1' }, { label: 'Example 2', output: 'two' }],
    runnerCases: RUNNER_CASES,
  }),
}));

// Never settles: these cases come from the mocked brief, not from a public-brief shard.
vi.mock('@/content/readTierPublicBriefLookup', () => ({
  loadPublicBriefShardsFor: () => new Promise(() => {}),
}));

vi.mock('@/lib/run', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/run/judgeCases')>('@/lib/run/judgeCases');
  return {
    formatRunnableInput: (value: unknown) => JSON.stringify(value),
    parseRunnableInput: () => ({ ok: false as const, error: 'unused' }),
    hiddenCaseHint: actual.hiddenCaseHint,
    isWithheldSampleTransform: actual.isWithheldSampleTransform,
    // The second example is withheld for this problem; the first stays visible.
    withheldSampleIds: () => new Set(['b']),
    resolveHiddenCases: () => [
      {
        id: 'held-out-b',
        from: 'b',
        transform: 'sample' as const,
        input: { n: 2 },
        runnerCase: RUNNER_CASES[1]!,
        scale: 'small' as const,
      },
    ],
  };
});

const ITEM = { id: 'demo' } as Item;
const PLUGIN = {
  inputs: [
    { id: 'a', label: 'first', value: { n: 1 } },
    { id: 'b', label: 'second', value: { n: 2 } },
  ],
} as unknown as ProblemPlugin<any, any>;

describe('useRunStudioTestCases with a withheld sample', () => {
  it('keeps the withheld example visible but publishes no expectation for it', () => {
    const { result } = renderHook(() => useRunStudioTestCases(ITEM, PLUGIN));
    const [first, second] = result.current.testCases;

    expect(first?.expected).toBe(1);
    expect(second?.input).toEqual({ n: 2 });
    expect(second?.expected).toBeUndefined();
    expect(second?.runnerCase).toBeUndefined();
    // The worked-example outcome is the same answer by another name.
    expect(second?.workedOutcome).toBeUndefined();
    expect(second?.visibility).toBe('withheld');
  });

  it('grades the withheld example exactly once, under a separate case id', () => {
    const { result } = renderHook(() => useRunStudioTestCases(ITEM, PLUGIN));
    const graded = result.current.gradedCases;

    expect(graded.map((testCase) => testCase.id)).toEqual(['a', 'held-out-b']);
    expect(graded[1]?.visibility).toBe('withheld');
    expect(graded[1]?.expected).toBeUndefined();
    // Labelled by the example it belongs to, and never described as secret: the
    // input is on screen and the problem panel still publishes the outcome.
    expect(graded[1]?.label).toBe('Example 2');
    expect(graded[1]?.detail).toBe('Expected output not repeated here');
    expect(graded[1]?.detail).not.toMatch(/hidden|withheld|secret/i);
  });
});
