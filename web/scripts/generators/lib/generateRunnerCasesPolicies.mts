/**
 * Multi-valid-answer classification tables and comparator policy resolution
 * for `generate-runner-cases.mts`.
 */
import type { RunnerCase, RunnerJsonValue } from '@/core/types';
import { sortInnerArrays } from '@/lib/run/runnerOutputMatch';
import {
  alienLetterOrders,
  allShortestPaths,
  customSortOptions,
  freeValues,
  happyStringOptions,
  kClosestIsUnique,
  loadBalancerAnswerFormats,
  longestPalindromes,
  longestRepeatedSubstrings,
  maximalEvenSplitIsUnique,
  minimalBalancedRemovals,
  minimumCostWraps,
  mostCommonCostIsUnique,
  peakIndices,
  phoneDirectoryAnswerFormats,
  rangeValues,
  readArray,
  readCount,
  readText,
  sortedArrayBstOptions,
  sortedListBstOptions,
  topKIsUnique,
  topologicalConstraints,
} from './generateRunnerCasesEnumerators.mts';

/** Inputs of concept/scene/design placeholder plugins are not machine-runnable samples. */
export const PLACEHOLDER_INPUT_IDS = new Set(['concept', 'scene', 'design']);

/** Longest serialized expectation we are willing to embed (briefs inline these). */
export const MAX_EXPECTED_JSON = 2_000;

/**
 * Problems whose answer is a unique SET but whose element order is
 * implementation-defined ("return in any order"). Safe with the runtime
 * `unordered` comparator (top-level multiset compare) because each element is
 * itself unambiguous: strings, scalars, or sequences that ARE the answer
 * (permutations, paths). Never list problems whose elements have ambiguous
 * inner order (subsets, combinations, 3sum groups) — those belong in
 * MULTI_VALID_SKIP.
 */
const UNORDERED_OUTPUT_PROBLEMS = new Set([
  'imp-28-combination-of-subset-strings',
  'imp-0-06-print-all-paths-from-source-to-destination',
  'imp-3-remove-invalid-parentheses',
  'imp-15-find-all-possible-recipes-from-given-supplies',
  'imp-30-decode-numbers',
  'imp-31-expression-add-operators',
  // NOTE: prep-tries-find-distinct-palindromic-sub is NOT here — its reference
  // returns the distinct COUNT (a unique scalar), so it grades exact.
  'imp-32-generate-binary-strings',
  'imp-33-strobogrammatic-number-ii',
  'imp-34-generate-parentheses',
  'imp-36-letter-combinations-of-a-phone-number',
  'imp-39-different-ways-to-add-parentheses',
  'imp-40-restore-ip-addresses',
  'imp-41-permutations',
  'imp-42-cartesian-product-of-multiple-arrays', // tuple inner order pinned by list position; only enumeration order free
  'imp-43-permutations',
  'imp-45-word-search-ii',
  'prep-arrays-two-sum', // both sample inputs have exactly one valid pair; index order is free
  'prep-database-customer-order-counts',
  'prep-database-customers-above-average-spend',
  'prep-database-customers-without-orders',
  'prep-database-duplicate-active-emails',
  'prep-database-employee-department-roster',
  'prep-database-latest-order-per-customer',
  'prep-database-managers-with-two-reports',
  'prep-database-monthly-payment-totals',
  'prep-database-reporting-hierarchy-depth',
  'prep-database-second-highest-distinct-salary',
  'prep-design-find-servers-that-handled-most-number-of-requests',
  'prep-strings-find-all-subset-words',
  'prep-strings-find-repeated-substrings-size-k',
]);

/**
 * Problems whose answer is a unique SET OF SETS: the collection of groups is
 * pinned by the statement, but BOTH the collection order and the order inside
 * each group are implementation-defined ("return the triplets/subsets/groups in
 * any order"). Emitted as `unordered` + `normalize: 'sort-inner'` — each inner
 * array is canonically sorted on both sides, then the outer arrays are compared
 * as multisets. Sound: two correct solutions differ only in orderings, which the
 * normalization erases; a wrong solution changes the multiset and fails. Never
 * list problems where the SET itself is convention-defined (duplicate handling,
 * tie-breaking) — those stay in MULTI_VALID_SKIP.
 */
const SET_OF_SETS_PROBLEMS: Readonly<Record<string, string>> = {
  'imp-25-critical-connections-in-a-network':
    'the bridge set is unique; [a,b] vs [b,a] and listing order are free',
  'imp-26-subsets': 'the subset collection is unique; inner and outer order are free',
  'imp-27-combinations': 'the combination collection is unique; inner and outer order are free',
  'imp-29-combination-sum-ii':
    'the de-duplicated combination set is unique; inner and outer order are free',
  'prep-sorting-3sum': 'the unique-triplet set is pinned; inner and outer order are free',
  'prep-strings-group-anagrams': 'the group partition is unique; inner and outer order are free',
  'prep-strings-group-shifted-strings':
    'the shift-class partition is unique; inner and outer order are free',
};

/**
 * Problems whose OUTER order is pinned by the statement but whose inner-group
 * order is free. Emitted as `exact` + `normalize: 'sort-inner'`: inner arrays are
 * canonically sorted on both sides, outer positions must match one-for-one.
 */
const INNER_FREE_ORDERED_PROBLEMS: Readonly<Record<string, string>> = {
  'prep-trees-find-leaves-of-binary-tree':
    'leaf-removal rounds are pinned in order; order within each round is free',
};

/**
 * Problems whose answer SET is pinned but whose element order is free — SO LONG AS
 * the authored guard confirms this particular input has no tie.
 *
 * "Top k by frequency" and "k closest" are unordered answers right up until two
 * candidates tie for the last slot, at which point two different sets are both
 * correct and an expectation of either fails the other. The guard re-derives the
 * ranking from the input and refuses to emit when the boundary is not strict, so
 * these entries stay sound if a sample is ever edited. Without a guard they belong
 * in MULTI_VALID_SKIP, which is where they were.
 */
const TIE_GUARDED_UNORDERED: Readonly<
  Record<string, { why: string; unique: (input: RunnerJsonValue) => boolean }>
> = {
  'prep-database-department-top-three-salaries': {
    why: 'every employee at a top-three distinct salary is in the answer; only row order is free',
    unique: () => true,
  },
  'prep-hash-maps-find-k-closest-to-center': {
    why: 'the k closest pairs are a set when the kth distance is strictly closest',
    unique: (input) => kClosestIsUnique(readArray(input, 'pairs'), readCount(input, 'k')),
  },
  'prep-hash-maps-find-most-popular-cost-books': {
    why: 'the books at the single most common cost are a set when that cost is unique',
    unique: (input) => mostCommonCostIsUnique(readArray(input, 'books')),
  },
  'prep-hash-maps-find-top-k-frequent-elements': {
    why: 'the top k elements are a set when the kth frequency is strictly greater than the next',
    unique: (input) => topKIsUnique(readArray(input, 'a'), readCount(input, 'k')),
  },
  'prep-math-maximum-split-of-positive-even-integers': {
    why: 'the maximal split is a set when exactly one set of distinct evens reaches the largest count',
    unique: (input) => maximalEvenSplitIsUnique(readCount(input, 'finalSum')),
  },
  'prep-math-k-closest-points-to-origin': {
    why: 'the k closest points are a set when the kth distance is strictly closest',
    unique: (input) => kClosestIsUnique(readArray(input, 'points'), readCount(input, 'k')),
  },
  'prep-sorting-top-k-frequent-elements': {
    why: 'the top k elements are a set when the kth frequency is strictly greater than the next',
    unique: (input) => topKIsUnique(readArray(input, 'nums'), readCount(input, 'k')),
  },
};

/**
 * Complete enumerations of a problem's valid answers for a given input, emitted as
 * the runtime `one-of` comparator.
 *
 * "Any peak index" and "any longest palindrome" are not gradeable from one
 * reference output, but they ARE gradeable: the valid set is small and decidable
 * straight from the input. An enumerator must be COMPLETE — a missing option fails
 * a correct solution, which is the one outcome worth more than coverage. Two things
 * defend that: the enumerator returns null rather than guessing when the input is
 * not the shape it was written for, and the oracle then requires both the Go
 * reference and the Python port to land inside the enumerated set.
 */
const AUTHORED_ANSWER_SETS: Readonly<
  Record<string, { why: string; options: (input: RunnerJsonValue) => RunnerJsonValue[] | null }>
> = {
  'imp-54-find-peak-element': {
    why: 'every index that is greater than its neighbours is a correct answer',
    options: (input) => peakIndices(readArray(input, 'values')),
  },
  'prep-strings-longest-palindromic-substring': {
    why: 'every palindromic substring of maximal length is a correct answer',
    options: (input) => longestPalindromes(readText(input, 's')),
  },
  'prep-tries-longest-repeated-substring': {
    why: 'every repeated substring of maximal length is a correct answer',
    options: (input) => longestRepeatedSubstrings(readText(input, 'str')),
  },
  'imp-2-alien-dictionary': {
    why: 'every letter order consistent with the sorted words is a correct answer; "" when none is',
    options: (input) => alienLetterOrders(readArray(input, 'words')),
  },
  'imp-0-03-find-shortest-path-with-bfs': {
    why: 'every shortest src→dst path is a correct answer; null when dst is unreachable',
    options: (input) =>
      allShortestPaths(readArray(input, 'adj'), readCount(input, 'src'), readCount(input, 'dst')),
  },
  'prep-strings-word-wrap': {
    why: 'every wrap with the minimum total squared slack (last line free) is a correct answer',
    options: (input) => minimumCostWraps(readArray(input, 'words'), readCount(input, 'maxWidth')),
  },
  'prep-strings-minimum-remove-to-make-valid-parentheses': {
    why: 'every balanced string left by the fewest deletions is a correct answer',
    options: (input) => minimalBalancedRemovals(readText(input, 's')),
  },
  'prep-design-load-balancer': {
    why: 'round-robin answers are fixed; Go includes the success flag while Python returns names',
    options: loadBalancerAnswerFormats,
  },
  'prep-design-phone-directory': {
    why: 'lookup and suggestion answers are fixed; Go includes a lookup success flag',
    options: phoneDirectoryAnswerFormats,
  },
  'prep-math-random-number': {
    why: 'each seeded generator picks differently; every value in the inclusive range is correct',
    options: (input) => rangeValues(readCount(input, 'minVal'), readCount(input, 'maxVal')),
  },
  'prep-math-random-number-not-in-array': {
    why: 'each seeded generator picks differently; every unblocked value in [0, maxVal] is correct, -1 when none is left',
    options: (input) => freeValues(readCount(input, 'maxVal'), readArray(input, 'blocked')),
  },
  // The four below publish simulator-authored one-of cases (so their public path is
  // `skipped-authored`); listing them here gives the private case the same answer set.
  'prep-strings-custom-sort-string': {
    why: "letters order never names may go anywhere; every arrangement keeping order's precedence is correct",
    options: (input) => customSortOptions(input),
  },
  'prep-strings-longest-happy-string': {
    why: 'every happy string of maximum length within the counts is a correct answer',
    options: (input) => happyStringOptions(input),
  },
  'prep-trees-convert-sorted-array-to-bst': {
    why: 'every height-balanced BST whose in-order sequence is nums is a correct answer',
    options: sortedArrayBstOptions,
  },
  'prep-trees-convert-sorted-linked-list-to-bst': {
    why: 'every height-balanced BST whose in-order sequence is the list is a correct answer',
    options: sortedListBstOptions,
  },
};

/**
 * Problems a judge must NOT auto-grade from reference output: a different, equally
 * correct solution can legitimately print something else. Keyed by id with the
 * reason kept short — revisit an entry only with a hand-authored comparator.
 *
 * These are no longer left ungraded. They get the runtime `predicate: 'non-empty'`
 * comparator: a SHAPE check, and the honest ceiling for an answer nobody can pin
 * down from the reference. It is sound (a correct solution returns a non-empty
 * answer, so it never fails one) and deliberately incomplete (a wrong answer of the
 * right shape passes it). Two things keep that from becoming a lie: the Run Studio
 * renders the comparator as "Any non-empty value" and says the problem is not
 * graded for correctness, and `attestingCases` excludes predicate cases from
 * completion evidence, so a shape check can never latch a problem as solved.
 *
 * The oracle still gates every entry: a reference output that is empty, false, or
 * unparseable fails `non-empty` and the problem stays unemitted.
 */
export const MULTI_VALID_SKIP: Readonly<Record<string, string>> = {
  'prep-design-guess-the-word': 'guess strategy is free; transcript differs per solution',
  'prep-design-insert-delete-getrandom-o1': 'getRandom output is random',
  'prep-design-random-pick-index': 'random output',
  'prep-design-random-pick-with-weight': 'random output',
  'prep-design-tiny-url': 'generated codes are implementation-defined',
  'prep-matrices-find-path-between-cells': 'multiple valid paths',
  'prep-streams-io-rate-limiter-iterator': 'wall-clock dependent',
  'prep-trees-serialize-and-deserialize': 'serialization format is implementation-defined',
  'prep-trees-serialize-and-deserialize-binary-tree':
    'serialization format is implementation-defined',
};

/**
 * How one problem's cases are compared. `exact` is the default and the strongest;
 * everything else exists because the statement admits more than one right answer.
 */
export type ComparatorPolicy =
  | { kind: 'exact' }
  | { kind: 'exact-sort-inner' }
  | { kind: 'unordered'; unique?: (input: RunnerJsonValue) => boolean }
  | { kind: 'unordered-sort-inner' }
  | { kind: 'one-of'; options: (input: RunnerJsonValue) => RunnerJsonValue[] | null }
  | { kind: 'topological' }
  | { kind: 'any-json' }
  | { kind: 'shape-only' };

const ANY_JSON_OUTPUT_PROBLEMS = new Set([
  'prep-design-guess-the-word',
  'prep-design-random-pick-index',
  'prep-design-random-pick-with-weight',
]);

export function comparatorPolicyFor(id: string): ComparatorPolicy {
  if (ANY_JSON_OUTPUT_PROBLEMS.has(id)) return { kind: 'any-json' };
  if (id === 'imp-20-course-schedule' || id === 'imp-0-08-topological-sort-with-dfs') {
    return { kind: 'topological' };
  }
  const answers = AUTHORED_ANSWER_SETS[id];
  if (answers) return { kind: 'one-of', options: answers.options };
  const guarded = TIE_GUARDED_UNORDERED[id];
  if (guarded) return { kind: 'unordered', unique: guarded.unique };
  if (UNORDERED_OUTPUT_PROBLEMS.has(id)) return { kind: 'unordered' };
  if (SET_OF_SETS_PROBLEMS[id]) return { kind: 'unordered-sort-inner' };
  if (INNER_FREE_ORDERED_PROBLEMS[id]) return { kind: 'exact-sort-inner' };
  if (MULTI_VALID_SKIP[id]) return { kind: 'shape-only' };
  return { kind: 'exact' };
}

/**
 * The comparator for one input, or the reason there is none. A policy that cannot
 * be satisfied on this input declines rather than falling back to `exact`: falling
 * back is exactly how a judge starts failing correct code.
 */
export function comparatorFor(
  policy: ComparatorPolicy,
  input: RunnerJsonValue,
  expected: RunnerJsonValue,
): { ok: true; comparator: RunnerCase['comparator'] } | { ok: false; detail: string } {
  if (policy.kind === 'any-json') {
    return { ok: true, comparator: { kind: 'predicate', predicate: 'any-json' } };
  }
  if (policy.kind === 'shape-only') {
    // `non-empty` when the reference produced a non-empty container (every
    // correct solution to these multi-valid problems does too); the weaker
    // `any-json` when the answer is legitimately a scalar, null, or empty
    // (random picks, "no valid split" nulls) — which `non-empty` would fail.
    const nonEmpty =
      typeof expected === 'string' || Array.isArray(expected)
        ? expected.length > 0
        : expected !== null && typeof expected === 'object' && Object.keys(expected).length > 0;
    return {
      ok: true,
      comparator: { kind: 'predicate', predicate: nonEmpty ? 'non-empty' : 'any-json' },
    };
  }
  if (policy.kind === 'one-of') {
    const options = policy.options(input);
    if (!options || options.length === 0) {
      return { ok: false, detail: 'authored answer set declined this input' };
    }
    const serialized = JSON.stringify(options);
    if (serialized.length > MAX_EXPECTED_JSON) {
      return { ok: false, detail: `answer set too large (${serialized.length} chars)` };
    }
    return { ok: true, comparator: { kind: 'one-of', options } };
  }
  if (policy.kind === 'topological') {
    if (expected === null) return { ok: true, comparator: { kind: 'exact', expected: null } };
    const constraints = topologicalConstraints(input);
    if (!constraints || !Array.isArray(expected)) {
      return { ok: false, detail: 'topological comparator declined this input or output' };
    }
    return { ok: true, comparator: { kind: 'topological', ...constraints } };
  }
  if (policy.kind === 'unordered') {
    if (policy.unique && !policy.unique(input)) {
      return { ok: false, detail: 'answer set is not uniquely determined for this input' };
    }
    if (!Array.isArray(expected)) {
      return { ok: false, detail: 'classified unordered but output is not an array' };
    }
    return { ok: true, comparator: { kind: 'unordered', expected } };
  }
  if (policy.kind === 'unordered-sort-inner' || policy.kind === 'exact-sort-inner') {
    if (!Array.isArray(expected)) {
      return { ok: false, detail: `classified ${policy.kind} but output is not an array` };
    }
    // Embed the expectation pre-normalized so the on-screen expected value shows
    // the same canonical form the judge compares against.
    const normalized = sortInnerArrays(expected);
    return {
      ok: true,
      comparator:
        policy.kind === 'unordered-sort-inner'
          ? {
              kind: 'unordered',
              expected: normalized as RunnerJsonValue[],
              normalize: 'sort-inner',
            }
          : { kind: 'exact', expected: normalized, normalize: 'sort-inner' },
    };
  }
  return { ok: true, comparator: { kind: 'exact', expected } };
}
