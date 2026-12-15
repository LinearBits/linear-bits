import { describe, expect, it } from 'vitest';
import type { RunnerJsonValue } from '@/core/types';
import { runnerCaseOutputMatches } from '@/lib/run/runnerOutputMatch';
import { FOLLOW_UPS } from './data';
import { loadProblemFollowUps } from './index';
import type { FollowUpCase } from './types';

/**
 * Each problem's example input keys. The runner binds input keys to the learner's
 * parameters by name, so a twist's cases must use exactly these keys.
 * Paths are relative to packages/anim-animations/src/.
 */
const EXPECTED_INPUT_KEYS: Readonly<Record<string, readonly string[]>> = {
  // imported/prepSimulators/problems/two-sum.tsx
  'prep-arrays-two-sum': ['nums', 'target'],
  // two-sum-sorted/index.tsx
  'two-sum-sorted': ['values', 'target'],
  // imported/simulators/problems/subsets.tsx
  'imp-26-subsets': ['nums'],
  // binary-search/index.tsx
  'binary-search': ['values', 'target'],
  // imported/prepSimulators/problems/lru-cache.tsx
  'prep-design-lru-cache': ['cap', 'ops'],
  // imported/simulators/problems/climbing-stairs.tsx
  'imp-58-climbing-stairs': ['n'],
  // imported/simulators/problems/number-of-islands.tsx
  'imp-24-number-of-islands': ['grid'],
  // interval-scheduling/index.tsx
  'interval-scheduling': ['intervals'],
  // imported/prepSimulators/problems/get-all-element-counts.tsx
  'prep-hash-maps-get-all-element-counts': ['a'],
  // heap-operations/index.tsx
  'heap-operations': ['ops'],
  // imported/prepSimulators/problems/merge-intervals.tsx
  'prep-intervals-merge-intervals': ['intervals'],
  // reverse-linked-list/index.tsx
  'reverse-linked-list': ['values'],
  // imported/prepSimulators/problems/search-in-sorted-matrix.tsx
  'prep-matrices-search-in-sorted-matrix': ['mat', 'key'],
  // imported/prepSimulators/problems/subarray-sum-equals-k.tsx
  'prep-prefix-sum-subarray-sum-equals-k': ['nums', 'k'],
  // imported/prepSimulators/problems/minimum-window-substring.tsx
  'prep-sliding-window-minimum-window-substring': ['s', 't'],
  // imported/prepSimulators/problems/3sum.tsx
  'prep-sorting-3sum': ['nums'],
  // imported/prepSimulators/problems/validate-parentheses.tsx
  'prep-stacks-queues-validate-parentheses': ['str'],
  // imported/prepSimulators/problems/is-palindrome.tsx
  'prep-strings-is-palindrome': ['s'],
  // tree-traversals/index.tsx
  'tree-traversals': ['tree', 'order'],
  // imported/prepSimulators/problems/implement-trie-methods.tsx
  'prep-tries-implement-trie-methods': ['ops'],
};

/** Operation kinds the class-API problems' example scripts use (same source files as above). */
const EXPECTED_OP_KINDS: Readonly<Record<string, readonly string[]>> = {
  'prep-design-lru-cache': ['put', 'get'],
  'heap-operations': ['insert', 'extract'],
  'prep-tries-implement-trie-methods': ['insert', 'search', 'startsWith'],
};

type Input = FollowUpCase['input'];
type Op = { kind: string; key?: number; val?: number; value?: number; word?: string };
type Reference = (input: Input) => RunnerJsonValue;

const numbers = (input: Input, key: string) => input[key] as number[];
const integer = (input: Input, key: string) => input[key] as number;
const text = (input: Input, key: string) => input[key] as string;
const ops = (input: Input) => input.ops as Op[];
const pairsOf = (input: Input) => input.intervals as Array<[number, number]>;

function pairIndices(length: number): Array<[number, number]> {
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < length; i += 1) for (let j = i + 1; j < length; j += 1) pairs.push([i, j]);
  return pairs;
}

function islands(grid: string[][]): Array<Array<[number, number]>> {
  const seen = grid.map((row) => row.map(() => false));
  const found: Array<Array<[number, number]>> = [];
  grid.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (cell !== '1' || seen[r]![c]) return;
      const cells: Array<[number, number]> = [];
      const stack: Array<[number, number]> = [[r, c]];
      seen[r]![c] = true;
      while (stack.length > 0) {
        const [y, x] = stack.pop()!;
        cells.push([y, x]);
        for (const [dy, dx] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const ny = y + dy;
          const nx = x + dx;
          if (grid[ny]?.[nx] === '1' && !seen[ny]![nx]) {
            seen[ny]![nx] = true;
            stack.push([ny, nx]);
          }
        }
      }
      found.push(cells);
    }),
  );
  return found;
}

function mergeIntervals(intervals: Array<[number, number]>): Array<[number, number]> {
  const merged: Array<[number, number]> = [];
  for (const [start, end] of [...intervals].sort((a, b) => a[0] - b[0])) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

const cleaned = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const isPalindrome = (s: string) => s === [...s].reverse().join('');

const balanced = (s: string) => {
  let open = 0;
  for (const char of s) {
    open += char === '(' ? 1 : -1;
    if (open < 0) return false;
  }
  return open === 0;
};

/**
 * Brute-force references, deliberately independent of the authored approach,
 * keyed `problemId/followUpId`. Every checked follow-up must have one.
 */
const REFERENCES: Readonly<Record<string, Reference>> = {
  'prep-arrays-two-sum/all-value-pairs': (input) => {
    const nums = numbers(input, 'nums');
    const target = integer(input, 'target');
    const pairs = new Map<string, number[]>();
    for (const [i, j] of pairIndices(nums.length)) {
      if (nums[i]! + nums[j]! !== target) continue;
      const pair = [nums[i]!, nums[j]!].sort((a, b) => a - b);
      pairs.set(pair.join(','), pair);
    }
    return [...pairs.values()];
  },
  'prep-arrays-two-sum/count-pairs': (input) => {
    const nums = numbers(input, 'nums');
    const target = integer(input, 'target');
    return pairIndices(nums.length).filter(([i, j]) => nums[i]! + nums[j]! === target).length;
  },
  'two-sum-sorted/count-below': (input) => {
    const values = numbers(input, 'values');
    const target = integer(input, 'target');
    return pairIndices(values.length).filter(([i, j]) => values[i]! + values[j]! < target).length;
  },
  'two-sum-sorted/closest-sum': (input) => {
    const values = numbers(input, 'values');
    const target = integer(input, 'target');
    let best: [number, number] | null = null;
    let bestGap = Infinity;
    for (const [i, j] of pairIndices(values.length)) {
      const gap = Math.abs(values[i]! + values[j]! - target);
      if (gap < bestGap) {
        bestGap = gap;
        best = [i + 1, j + 1];
      }
    }
    return best;
  },
  'imp-26-subsets/with-duplicates': (input) => {
    const nums = numbers(input, 'nums');
    const subsets = new Map<string, number[]>();
    for (let mask = 0; mask < 1 << nums.length; mask += 1) {
      const subset = nums.filter((_, i) => mask & (1 << i)).sort((a, b) => a - b);
      subsets.set(subset.join(','), subset);
    }
    return [...subsets.values()];
  },
  'binary-search/first-occurrence': (input) =>
    numbers(input, 'values').indexOf(integer(input, 'target')),
  'binary-search/insert-position': (input) => {
    const values = numbers(input, 'values');
    const index = values.findIndex((value) => value >= integer(input, 'target'));
    return index === -1 ? values.length : index;
  },
  'binary-search/rotated': (input) => numbers(input, 'values').indexOf(integer(input, 'target')),
  'prep-design-lru-cache/lfu': (input) => {
    const capacity = integer(input, 'cap');
    const cache = new Map<number, { value: number; uses: number; lastUsed: number }>();
    const out: number[] = [];
    let clock = 0;
    for (const op of ops(input)) {
      clock += 1;
      const entry = cache.get(op.key!);
      if (op.kind === 'get') {
        if (!entry) {
          out.push(-1);
          continue;
        }
        entry.uses += 1;
        entry.lastUsed = clock;
        out.push(entry.value);
        continue;
      }
      if (entry) {
        entry.value = op.val!;
        entry.uses += 1;
        entry.lastUsed = clock;
        continue;
      }
      if (capacity === 0) continue;
      if (cache.size >= capacity) {
        const [victim] = [...cache.entries()].sort(
          ([, a], [, b]) => a.uses - b.uses || a.lastUsed - b.lastUsed,
        )[0]!;
        cache.delete(victim);
      }
      cache.set(op.key!, { value: op.val!, uses: 1, lastUsed: clock });
    }
    return out;
  },
  'imp-58-climbing-stairs/three-steps': (input) => {
    const ways = (n: number): number =>
      n < 0 ? 0 : n === 0 ? 1 : ways(n - 1) + ways(n - 2) + ways(n - 3);
    return ways(integer(input, 'n'));
  },
  'imp-58-climbing-stairs/list-ways': (input) => {
    const n = integer(input, 'n');
    const out: number[][] = [];
    const walk = (height: number, path: number[]) => {
      if (height === n) out.push([...path]);
      if (height >= n) return;
      for (const step of [1, 2]) walk(height + step, [...path, step]);
    };
    walk(0, []);
    return out;
  },
  'imp-24-number-of-islands/max-area': (input) =>
    Math.max(0, ...islands(input.grid as string[][]).map((cells) => cells.length)),
  'imp-24-number-of-islands/distinct-shapes': (input) => {
    const shapes = new Set<string>();
    for (const cells of islands(input.grid as string[][])) {
      const top = Math.min(...cells.map(([r]) => r));
      const left = Math.min(...cells.map(([, c]) => c));
      shapes.add(
        cells
          .map(([r, c]) => `${r - top}:${c - left}`)
          .sort()
          .join(','),
      );
    }
    return shapes.size;
  },
  'interval-scheduling/min-removals': (input) => {
    const intervals = pairsOf(input);
    let most = 0;
    for (let mask = 0; mask < 1 << intervals.length; mask += 1) {
      const kept = intervals.filter((_, i) => mask & (1 << i)).sort((a, b) => a[0] - b[0]);
      if (kept.every((interval, i) => i === 0 || kept[i - 1]![1] <= interval[0])) {
        most = Math.max(most, kept.length);
      }
    }
    return intervals.length - most;
  },
  'interval-scheduling/meeting-rooms': (input) => {
    const intervals = pairsOf(input);
    return Math.max(
      0,
      ...intervals.map(
        ([at]) => intervals.filter(([start, end]) => start <= at && at < end).length,
      ),
    );
  },
  'prep-hash-maps-get-all-element-counts/most-frequent': (input) => {
    const counts = new Map<number, number>();
    for (const value of numbers(input, 'a')) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...counts.entries()].sort(([va, ca], [vb, cb]) => cb - ca || va - vb)[0]![0];
  },
  'heap-operations/max-heap': (input) => {
    const values: number[] = [];
    const out: number[] = [];
    for (const op of ops(input)) {
      if (op.kind === 'insert') values.push(op.value!);
      else {
        values.sort((a, b) => a - b);
        out.push(values.pop()!);
      }
    }
    return out;
  },
  'prep-intervals-merge-intervals/free-gaps': (input) => {
    const merged = mergeIntervals(pairsOf(input));
    return merged.slice(1).map(([start], i) => [merged[i]![1], start]);
  },
  'reverse-linked-list/swap-pairs': (input) => {
    const values = [...numbers(input, 'values')];
    for (let i = 0; i + 1 < values.length; i += 2) {
      [values[i], values[i + 1]] = [values[i + 1]!, values[i]!];
    }
    return values.reduceRight<RunnerJsonValue>((next, value) => ({ Val: value, Next: next }), null);
  },
  'prep-matrices-search-in-sorted-matrix/count-at-most': (input) =>
    (input.mat as number[][]).flat().filter((value) => value <= integer(input, 'key')).length,
  'prep-prefix-sum-subarray-sum-equals-k/longest': (input) => {
    const nums = numbers(input, 'nums');
    let best = 0;
    for (let i = 0; i < nums.length; i += 1) {
      let sum = 0;
      for (let j = i; j < nums.length; j += 1) {
        sum += nums[j]!;
        if (sum === integer(input, 'k')) best = Math.max(best, j - i + 1);
      }
    }
    return best;
  },
  'prep-prefix-sum-subarray-sum-equals-k/divisible': (input) => {
    const nums = numbers(input, 'nums');
    let count = 0;
    for (let i = 0; i < nums.length; i += 1) {
      let sum = 0;
      for (let j = i; j < nums.length; j += 1) {
        sum += nums[j]!;
        if (sum % integer(input, 'k') === 0) count += 1;
      }
    }
    return count;
  },
  'prep-sliding-window-minimum-window-substring/in-order': (input) => {
    const s = text(input, 's');
    const t = text(input, 't');
    let best = '';
    for (let start = 0; start < s.length; start += 1) {
      let matched = 0;
      for (let end = start; end < s.length; end += 1) {
        if (s[end] === t[matched]) matched += 1;
        if (matched === t.length) {
          const window = s.slice(start, end + 1);
          if (!best || window.length < best.length) best = window;
          break;
        }
      }
    }
    return best;
  },
  'prep-sorting-3sum/four-sum': (input) => {
    const nums = [...numbers(input, 'nums')].sort((a, b) => a - b);
    const found = new Map<string, number[]>();
    for (let a = 0; a < nums.length; a += 1)
      for (let b = a + 1; b < nums.length; b += 1)
        for (let c = b + 1; c < nums.length; c += 1)
          for (let d = c + 1; d < nums.length; d += 1) {
            const quad = [nums[a]!, nums[b]!, nums[c]!, nums[d]!];
            if (quad.reduce((sum, value) => sum + value, 0) === 0) found.set(quad.join(','), quad);
          }
    return [...found.values()];
  },
  'prep-stacks-queues-validate-parentheses/min-additions': (input) => {
    let rest = text(input, 'str');
    while (rest.includes('()')) rest = rest.replaceAll('()', '');
    return rest.length;
  },
  'prep-stacks-queues-validate-parentheses/longest-valid': (input) => {
    const str = text(input, 'str');
    let best = 0;
    for (let i = 0; i < str.length; i += 1)
      for (let j = i + 1; j <= str.length; j += 1)
        if (balanced(str.slice(i, j))) best = Math.max(best, j - i);
    return best;
  },
  'prep-strings-is-palindrome/one-deletion': (input) => {
    const s = cleaned(text(input, 's'));
    if (isPalindrome(s)) return true;
    return [...s].some((_, i) => isPalindrome(s.slice(0, i) + s.slice(i + 1)));
  },
  'prep-strings-is-palindrome/permutation': (input) => {
    const counts = new Map<string, number>();
    for (const char of cleaned(text(input, 's'))) counts.set(char, (counts.get(char) ?? 0) + 1);
    return [...counts.values()].filter((count) => count % 2 === 1).length <= 1;
  },
  'prep-tries-implement-trie-methods/wildcard': (input) => {
    const words: string[] = [];
    const out: boolean[] = [];
    for (const op of ops(input)) {
      const word = op.word!;
      if (op.kind === 'insert') words.push(word);
      else if (op.kind === 'startsWith') out.push(words.some((stored) => stored.startsWith(word)));
      else {
        out.push(
          words.some(
            (stored) =>
              stored.length === word.length &&
              [...word].every((char, i) => char === '.' || char === stored[i]),
          ),
        );
      }
    }
    return out;
  },
};

const PROBLEM_IDS = Object.keys(EXPECTED_INPUT_KEYS);
const catalogEntries = Object.entries(FOLLOW_UPS);
const checkedFollowUps = catalogEntries.flatMap(([problemId, followUps]) =>
  followUps.flatMap((followUp) =>
    followUp.check
      ? [{ key: `${problemId}/${followUp.id}`, problemId, check: followUp.check }]
      : [],
  ),
);
const checkCases = checkedFollowUps.flatMap(({ key, problemId, check }) =>
  check.cases.map((runnerCase) => ({
    name: `${key}/${runnerCase.id}`,
    key,
    problemId,
    runnerCase,
  })),
);

describe('interviewer follow-up catalog', () => {
  it('covers exactly the 20 launch problems', () => {
    expect(PROBLEM_IDS).toHaveLength(20);
    expect(Object.keys(FOLLOW_UPS).sort()).toEqual([...PROBLEM_IDS].sort());
  });

  it.each(catalogEntries)('%s has 2–3 well-formed follow-ups', (_problemId, followUps) => {
    expect(followUps.length).toBeGreaterThanOrEqual(2);
    expect(followUps.length).toBeLessThanOrEqual(3);
    expect(new Set(followUps.map((followUp) => followUp.id)).size).toBe(followUps.length);
    for (const { id, question, nudge, answer, check } of followUps) {
      expect(id, 'kebab-case id').toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(question.trim(), `${id} question`).toMatch(/\?$/);
      expect(nudge.trim().length, `${id} nudge`).toBeGreaterThan(0);
      expect(nudge.length, `${id} nudge length`).toBeLessThanOrEqual(160);
      expect(answer.idea.trim().length, `${id} idea`).toBeGreaterThan(0);
      expect(answer.steps.length, `${id} steps`).toBeGreaterThanOrEqual(2);
      expect(answer.steps.length, `${id} steps`).toBeLessThanOrEqual(5);
      for (const step of answer.steps) expect(step.trim().length, `${id} step`).toBeGreaterThan(0);
      expect(answer.time, `${id} time`).toMatch(/^O\(.+\)$/);
      expect(answer.space, `${id} space`).toMatch(/^O\(.+\)$/);
      if (!check) continue;
      expect(check.contract.trim().length, `${id} contract`).toBeGreaterThan(0);
      expect(check.contract, `${id} contract is one line`).not.toMatch(/\n/);
      expect(check.cases.length, `${id} cases`).toBeGreaterThanOrEqual(3);
      expect(check.cases.length, `${id} cases`).toBeLessThanOrEqual(5);
      expect(new Set(check.cases.map((runnerCase) => runnerCase.id)).size).toBe(check.cases.length);
      for (const runnerCase of check.cases)
        expect(runnerCase.label.trim().length).toBeGreaterThan(0);
    }
  });

  it('has a reference for every checked follow-up and no orphan references', () => {
    expect(checkedFollowUps.map(({ key }) => key).sort()).toEqual(Object.keys(REFERENCES).sort());
  });

  it.each(checkCases)('$name expects the reference answer', ({ key, runnerCase }) => {
    const reference = REFERENCES[key];
    expect(reference, `missing reference for ${key}`).toBeTypeOf('function');
    // Round-trip the input so the reference sees exactly what the runner receives.
    const input = JSON.parse(JSON.stringify(runnerCase.input)) as Input;
    const actual = JSON.stringify(reference!(input));
    expect(
      runnerCaseOutputMatches(actual, {
        id: runnerCase.id,
        inputId: runnerCase.id,
        comparator: runnerCase.comparator,
      }),
      `${key}/${runnerCase.id}: reference printed ${actual}`,
    ).toBe(true);
  });

  it.each(checkCases)('$name uses the problem’s own input keys', ({ problemId, runnerCase }) => {
    expect(Object.keys(runnerCase.input).sort()).toEqual(
      [...EXPECTED_INPUT_KEYS[problemId]!].sort(),
    );
    const kinds = EXPECTED_OP_KINDS[problemId];
    if (kinds) {
      for (const op of runnerCase.input.ops as Op[]) expect(kinds).toContain(op.kind);
    }
  });
});

describe('loadProblemFollowUps', () => {
  it('resolves a known problem’s follow-ups', async () => {
    const followUps = await loadProblemFollowUps('prep-arrays-two-sum');
    expect(followUps).toBe(FOLLOW_UPS['prep-arrays-two-sum']);
    expect(followUps.length).toBeGreaterThan(0);
  });

  it('resolves extended flagship problem follow-ups and 3 twists on minimum-window-substring', async () => {
    expect(FOLLOW_UPS['prep-sliding-window-minimum-window-substring']).toHaveLength(3);
    for (const id of ['longest-substring', 'max-subarray-sum-k', 'course-schedule']) {
      const followUps = await loadProblemFollowUps(id);
      expect(followUps.length, id).toBeGreaterThanOrEqual(2);
      for (const item of followUps) {
        expect(item.question.endsWith('?')).toBe(true);
        expect(item.answer.time).toMatch(/^O\(.+\)$/);
        expect(item.answer.space).toMatch(/^O\(.+\)$/);
      }
    }
  });

  it('resolves an empty list for an unknown problem', async () => {
    await expect(loadProblemFollowUps('no-such-problem')).resolves.toEqual([]);
    await expect(loadProblemFollowUps('constructor')).resolves.toEqual([]);
  });
});
