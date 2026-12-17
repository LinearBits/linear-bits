import { describe, expect, it } from 'vitest';
import type { RunnerJsonValue } from '@/core/types';
import {
  canonicalOutputMatches,
  canonicalSuiteMatchesContentVersion,
  hasPassedCanonicalCases,
  isMeaningfullyIndependentSource,
  normalizeCanonicalOutput,
} from './canonicalRunEvidence';
import { runnerCaseOutputMatches, sortInnerArrays } from '@/lib/run/runnerOutputMatch';

describe('canonical run evidence', () => {
  it('normalizes line endings, whitespace, and equivalent JSON', () => {
    expect(normalizeCanonicalOutput('  ok\r\n')).toBe('ok');
    expect(canonicalOutputMatches('{ "answer": 2 }', { answer: 2 })).toBe(true);
  });

  it('does not accept output that differs from the expected result', () => {
    expect(canonicalOutputMatches('3', 4)).toBe(false);
  });

  it('accepts the value from a labeled authored result without accepting the wrong value', () => {
    expect(canonicalOutputMatches('2\n', 'dup = 2')).toBe(true);
    expect(canonicalOutputMatches('3\n', 'dup = 2')).toBe(false);
  });

  it('reads the result line when the learner also printed debug output', () => {
    // A single print used to break every case: parsing the whole stdout failed and
    // the run was scored as wrong even though the harness printed the right answer.
    expect(
      runnerCaseOutputMatches('checking 2\nchecking 7\n[0,1]\n', {
        id: 'exact-with-debug',
        inputId: 'a',
        comparator: { kind: 'exact', expected: [0, 1] },
      }),
    ).toBe(true);
    expect(
      runnerCaseOutputMatches('debug\n[1,2]\n', {
        id: 'unordered-with-debug',
        inputId: 'b',
        comparator: { kind: 'unordered', expected: [2, 1] },
      }),
    ).toBe(true);
    expect(
      runnerCaseOutputMatches('debug\n[9]\n', {
        id: 'wrong-with-debug',
        inputId: 'c',
        comparator: { kind: 'exact', expected: [0, 1] },
      }),
    ).toBe(false);
  });

  it('matches exact, unordered, multi-valid, and named predicate policies', () => {
    expect(
      runnerCaseOutputMatches('false\n', {
        id: 'exact',
        inputId: 'a',
        comparator: { kind: 'exact', expected: false },
      }),
    ).toBe(true);
    expect(
      runnerCaseOutputMatches('[1,{"x":2},1]', {
        id: 'unordered',
        inputId: 'b',
        comparator: { kind: 'unordered', expected: [1, 1, { x: 2 }] },
      }),
    ).toBe(true);
    expect(
      runnerCaseOutputMatches('"either"', {
        id: 'multi',
        inputId: 'c',
        comparator: { kind: 'one-of', options: ['first', 'either'] },
      }),
    ).toBe(true);
    expect(
      runnerCaseOutputMatches('[1]', {
        id: 'non-empty',
        inputId: 'd',
        comparator: { kind: 'predicate', predicate: 'non-empty' },
      }),
    ).toBe(true);
    expect(
      runnerCaseOutputMatches('1', {
        id: 'truthy',
        inputId: 'e',
        comparator: { kind: 'predicate', predicate: 'truthy' },
      }),
    ).toBe(false);
  });

  it('accepts every valid topological order and rejects duplicates or violated edges', () => {
    const runnerCase = {
      id: 'topological',
      inputId: 'dag',
      comparator: {
        kind: 'topological' as const,
        nodeCount: 5,
        edges: [
          [0, 1],
          [0, 2],
          [1, 3],
          [2, 3],
          [3, 4],
        ] as Array<[number, number]>,
      },
    };
    expect(runnerCaseOutputMatches('[0,1,2,3,4]', runnerCase)).toBe(true);
    expect(runnerCaseOutputMatches('[0,2,1,3,4]', runnerCase)).toBe(true);
    expect(runnerCaseOutputMatches('[4,3,2,1,0]', runnerCase)).toBe(false);
    expect(runnerCaseOutputMatches('[0,1,1,3,4]', runnerCase)).toBe(false);
  });

  it('erases free inner order under normalize: sort-inner, and only that order', () => {
    // Subsets/3sum shape: outer multiset, inner order free on both sides.
    const setOfSets = {
      id: 'sos',
      inputId: 'a',
      comparator: {
        kind: 'unordered' as const,
        expected: [[1, 2], [1, 2, 3], []] as (number[] | never[])[],
        normalize: 'sort-inner' as const,
      },
    };
    expect(runnerCaseOutputMatches('[[],[3,2,1],[2,1]]', setOfSets)).toBe(true);
    // A different multiset (wrong answer) still fails.
    expect(runnerCaseOutputMatches('[[],[3,2,1],[2,2]]', setOfSets)).toBe(false);
    // A duplicated group changes the multiset and fails.
    expect(runnerCaseOutputMatches('[[2,1],[3,2,1],[2,1]]', setOfSets)).toBe(false);

    // Find-leaves shape: outer order pinned, inner order free.
    const orderedRounds = {
      id: 'rounds',
      inputId: 'b',
      comparator: {
        kind: 'exact' as const,
        expected: [[4, 5, 3], [2], [1]],
        normalize: 'sort-inner' as const,
      },
    };
    expect(runnerCaseOutputMatches('[[3,5,4],[2],[1]]', orderedRounds)).toBe(true);
    // Swapping OUTER rounds is a wrong answer for exact + sort-inner.
    expect(runnerCaseOutputMatches('[[2],[3,5,4],[1]]', orderedRounds)).toBe(false);
  });

  it('sorts inner arrays exactly as the per-comparison keyed sort did', () => {
    // The previous implementation, kept verbatim as the parity oracle.
    const key = (value: unknown): string => {
      if (Array.isArray(value)) return `[${value.map(key).join(',')}]`;
      if (value !== null && typeof value === 'object') {
        return `{${Object.entries(value)
          .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
          .map(([name, entry]) => `${JSON.stringify(name)}:${key(entry)}`)
          .join(',')}}`;
      }
      return JSON.stringify(value);
    };
    const reference = (value: unknown) =>
      Array.isArray(value)
        ? value.map((element) =>
            Array.isArray(element)
              ? [...element].sort((left, right) => {
                  const [a, b] = [key(left), key(right)];
                  return a < b ? -1 : a > b ? 1 : 0;
                })
              : element,
          )
        : value;
    let seed = 7;
    const next = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) % 7;
    const leaf = (): RunnerJsonValue => [0, 'b', 'a', null, true, { y: 1, x: 2 }, [2, 1]][next()]!;
    for (let round = 0; round < 50; round += 1) {
      const value = Array.from({ length: next() + 1 }, () =>
        next() < 5 ? Array.from({ length: next() + 2 }, leaf) : leaf(),
      );
      expect(JSON.stringify(sortInnerArrays(value))).toBe(JSON.stringify(reference(value)));
    }
  });

  it('re-derives the expected form when a comparator is rebuilt in place', () => {
    const comparator: { kind: 'exact'; expected: RunnerJsonValue; normalize: 'sort-inner' } = {
      kind: 'exact',
      expected: [[2, 1], [3]],
      normalize: 'sort-inner',
    };
    const runnerCase = { id: 'c', inputId: 'c', comparator };
    expect(runnerCaseOutputMatches('[[1,2],[3]]', runnerCase)).toBe(true);
    expect(runnerCaseOutputMatches('[[1,2],[3]]', runnerCase)).toBe(true);
    comparator.expected = [[3], [2, 1]];
    expect(runnerCaseOutputMatches('[[1,2],[3]]', runnerCase)).toBe(false);
    expect(runnerCaseOutputMatches('[[3],[1,2]]', runnerCase)).toBe(true);

    const unordered = {
      kind: 'unordered' as const,
      expected: [[1, 2], [3]] as RunnerJsonValue[],
      normalize: 'sort-inner' as const,
    };
    const unorderedCase = { id: 'u', inputId: 'u', comparator: unordered };
    expect(runnerCaseOutputMatches('[[3],[2,1]]', unorderedCase)).toBe(true);
    unordered.expected = [[4]];
    expect(runnerCaseOutputMatches('[[3],[2,1]]', unorderedCase)).toBe(false);
    expect(runnerCaseOutputMatches('[[4]]', unorderedCase)).toBe(true);
  });

  it('requires every testcase with an authored runner policy', () => {
    const cases = [
      {
        id: 'a',
        runnerCase: { id: 'a', inputId: 'a', comparator: { kind: 'exact' as const, expected: 1 } },
      },
      {
        id: 'b',
        runnerCase: { id: 'b', inputId: 'b', comparator: { kind: 'exact' as const, expected: 2 } },
      },
      { id: 'custom' },
    ];
    expect(hasPassedCanonicalCases(cases, new Set(['a']))).toBe(false);
    expect(hasPassedCanonicalCases(cases, new Set(['a', 'b']))).toBe(true);
  });

  it('never completes a problem with no canonical runner policies', () => {
    expect(hasPassedCanonicalCases([{ id: 'custom' }], new Set(['custom']))).toBe(false);
  });

  it('only accepts a canonical suite bound to the current content version', () => {
    expect(canonicalSuiteMatchesContentVersion('1', '1')).toBe(true);
    expect(canonicalSuiteMatchesContentVersion('2', '1')).toBe(false);
    expect(canonicalSuiteMatchesContentVersion('1', undefined)).toBe(false);
  });

  it('rejects cosmetic edits and identifier-only rewrites of the reference', () => {
    const reference = `func solve(values []int) int {
  total := 0
  for _, value := range values {
    total += value
  }
  return total
}`;
    const cosmetic = `// learner attempt
func solve(nums []int) int {
  sum := 0
  for _, item := range nums { sum += item }
  return sum
}`;

    expect(isMeaningfullyIndependentSource(cosmetic, reference, true)).toBe(false);
  });

  it('requires an explicit fresh attempt and accepts a structurally different solution', () => {
    const reference = `func solve(values []int) int {
  total := 0
  for _, value := range values { total += value }
  return total
}`;
    const independent = `func solve(values []int) int {
  if len(values) == 0 { return 0 }
  return values[0] + solve(values[1:])
}`;

    expect(isMeaningfullyIndependentSource(independent, reference, false)).toBe(false);
    expect(isMeaningfullyIndependentSource(independent, reference, true)).toBe(true);
  });

  it('does not credit a long draft that rewrites its opening and copies the rest', () => {
    // Comparing only a prefix of each side would read this as independent: the rewritten
    // opening fills the prefix, and the threshold scales with whatever was compared.
    const line = (name: string, index: number) =>
      `  ${name}${index} := ${index} * 3\n  total += ${name}${index}`;
    const shared = Array.from({ length: 900 }, (_, index) => line('value', index + 60)).join('\n');
    const opening = (shape: 'same' | 'reshaped') =>
      Array.from({ length: 60 }, (_, index) =>
        shape === 'same'
          ? line('value', index)
          : `  if item${index} := ${index}; item${index} > 1 {\n    total += item${index}\n  }`,
      ).join('\n');
    const wrap = (body: string) => `func solve() int {\n  total := 0\n${body}\n  return total\n}`;
    const reference = wrap(`${opening('same')}\n${shared}`);
    const copiedTail = wrap(`${opening('reshaped')}\n${shared}`);

    expect(isMeaningfullyIndependentSource(copiedTail, reference, true)).toBe(false);
  });

  it('accepts a draft whose length alone puts it that far from the reference', () => {
    const reference = `func solve(values []int) int {
  total := 0
${Array.from({ length: 400 }, (_, index) => `  total += values[${index}] * ${index}`).join('\n')}
  return total
}`;
    const short = `func solve(values []int) int {
  sum := 0
  for _, value := range values { sum += value }
  return sum
}`;

    expect(isMeaningfullyIndependentSource(short, reference, true)).toBe(true);
  });

  it('accepts a non-trivial fresh draft when reference source is withheld from the client', () => {
    const draft = `func solve(values []int) int {
  total := 0
  for _, value := range values { total += value }
  return total
}`;
    expect(isMeaningfullyIndependentSource(draft, '', false)).toBe(false);
    expect(isMeaningfullyIndependentSource(draft, '', true)).toBe(true);
    expect(isMeaningfullyIndependentSource('func f() {}', '', true)).toBe(false);
  });
});
