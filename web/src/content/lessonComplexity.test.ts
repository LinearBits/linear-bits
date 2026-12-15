import { describe, expect, it } from 'vitest';
import { LESSON_LIST } from './lessons';

const EXPECTED_BOUNDS: Record<string, RegExp[]> = {
  'backtracking-recursion-tree': [/O\(2\^n\) time/, /O\(n\) auxiliary space/],
  'binary-search-boundaries-without-off-by-one': [/O\(log n\) time/, /O\(1\) auxiliary space/],
  'dp-overlapping-subproblems': [
    /O\(2\^n\) time/,
    /O\(n\) time/,
    /O\(n\) space/,
    /O\(1\) auxiliary space/,
  ],
  'greedy-exchange-argument': [
    /O\(n log n\) time/,
    /returning the selected intervals takes O\(n\) space/,
  ],
  'greedy-interval-scheduling': [/O\(n log n\)/, /O\(n\).*additional space/],
  'greedy-scheduling-wrong-heuristics': [/O\(n log n\) time/, /O\(n\) additional space/],
  'sorting-sort-scan-deduplicate': [/O\(n²\) time/, /O\(1\) auxiliary space/, /O\(log n\).*sort/],
  'linked-lists-find-middle': [/O\(n\) time/, /O\(1\) auxiliary space/],
  'stacks-queues-lifo-invariants': [/O\(n\) time/, /O\(n\) auxiliary space/],
  'trees-recursion-subtree': [/O\(n\) time/, /O\(h\) space/],
  'trees-four-traversals': [/O\(n\) time/, /O\(h\) call-stack space/, /O\(w\) queue space/],
  'database-ranking-within-groups': [
    /indexes/,
    /execution plan/,
    /O\(n log n\) comparison work/,
    /O\(n\) working space/,
  ],
  'prefix-sum-running-history': [/O\(n\) expected time/, /O\(n\) distinct prefix sums/],
  'streams-io-lazy-iteration': [/O\(B\) time/, /O\(L\) buffered space/],
};

describe('lesson complexity coverage', () => {
  it('states the key time and space bounds for every covered algorithm lesson', () => {
    for (const [lessonId, expectedBounds] of Object.entries(EXPECTED_BOUNDS)) {
      const lesson = LESSON_LIST.find((candidate) => candidate.id === lessonId);
      const complexity = lesson?.blocks
        .filter(
          (block): block is Extract<typeof block, { kind: 'callout' }> =>
            block.kind === 'callout' && block.title?.toLowerCase() === 'complexity',
        )
        .map((block) => block.text)
        .join(' ');

      expect(lesson, lessonId).toBeDefined();
      expect(complexity, lessonId).toBeTruthy();
      for (const expected of expectedBounds) {
        expect(complexity, lessonId).toMatch(expected);
      }
    }
  });
});
