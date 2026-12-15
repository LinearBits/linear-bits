/**
 * Generates verified multi-case judge expectations (runnerCases) for imported/prep problems.
 *
 * For every problem, each sample input is run through the SAME harness the Run Studio
 * uses (buildRunnableProgram) with the Go reference solution, executed locally
 * (viteLocalCodeRunner sandbox — no Piston server needed), then cross-checked by:
 *   1. a second Go run (catches map-iteration/randomness nondeterminism), and
 *   2. the verified Python port, compared with the exact runtime comparator
 *      (runnerCaseOutputMatches), so acceptance semantics match the judge bit-for-bit.
 * A problem is emitted only when EVERY sample input passes all gates.
 *
 * Multi-valid-answer safety: problems whose statement admits more than one correct
 * output are classified below, weakest comparator that is still SOUND —
 * UNORDERED_OUTPUT_PROBLEMS and TIE_GUARDED_UNORDERED for unique answer SETS
 * (multiset compare), AUTHORED_ANSWER_SETS for answers whose full valid set can be
 * enumerated from the input (`one-of`), and MULTI_VALID_SKIP for everything else,
 * which gets a shape-only `predicate: 'non-empty'` check. The invariant everywhere
 * is one-directional: a correct solution must never be marked wrong. A weaker
 * comparator therefore also passes some wrong solutions, which is why predicate
 * cases are excluded from completion evidence in the Run Studio and labelled as a
 * shape check on screen.
 *
 * Output: packages/anim-animations/src/imported/runnerCases.generated.ts
 * (merged in factory.tsx/prepFactory.tsx behind authored sim/manifest cases).
 *
 * `--hidden` writes the trusted judge's PRIVATE corpus instead:
 * $LINEARBITS_PRIVATE_ROOT/linear-bits/judge/hidden-cases.json (default
 * ../linear-private). Its inputs are new random draws inside the constraints the
 * samples satisfy, verified by every certified Go and Python variant; see the
 * "hidden cases" section below. The corpus never enters this repository: build:judge
 * turns it into a gitignored hidden bundle whose digest the public bundle pins.
 * `--seed <hex>` / `--reseed` choose the secret seed (default: the corpus's own).
 *
 * Run:   `npm run generate-runner-cases`            (full regeneration, executes code)
 * Hidden:`npm run generate-hidden-cases`            (private hidden corpus)
 * Check: `npm run check-runner-cases`               (cheap structural validation, no execution)
 *        `npm run check-hidden-cases`               (private corpus structure, no execution)
 * Flags: `--only id1,id2` regenerate a subset (other entries preserved; a targeted
 *        problem's prior verified entry is dropped only when it is now explicitly
 *        skipped or replaced by a newly accepted one — failed-execution/disagreement,
 *        possibly a transient toolchain flake, retain the old entry with a warning);
 *        `--verify-go id1,id2` re-run the GO ports against the emitted module (spot check);
 *        `--verify id1,id2` re-run the PYTHON ports against the emitted module (spot check);
 *        `--verify-java-all` compile/run every emitted case through its Java port (read-only).
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { ProblemPlugin, RunnerCase, RunnerJsonValue } from '@/core/types';
import { buildRunnableProgram, buildRunnableSuiteProgram, splitSuiteStdout } from '@/lib/run';
import { runnerCaseOutputMatches, sortInnerArrays } from '@/lib/run/runnerOutputMatch';
import { splitSuiteOutcomes } from '@/lib/run/runnerHarness';
import { isPrimaryChainVariant, runnerVariantKey } from '@/lib/run/runnerVariantIdentity';
import { RUNNER_VARIANT_SUPPORT } from '@/lib/run/runnerVariantSupport.generated';
import { codeVariants } from '@/domain/learn/codeVariants';
import { validateRunnerCasePropagation, validateRunnerCases } from '../runner-case-validation.mts';
import { executeLocalCode } from '../viteLocalCodeRunner.mts';
import { loadRunnerCompatibilityPlugins } from '../runnerCompatibilityCorpus.mts';
import { derivePrivateCase } from '../private-case-families';
import {
  constrainProblemInput,
  generateInput,
  problemScalarLimit,
  inputMagnitude,
  mineOutputShape,
  mineSchema,
  outputFitsShape,
  satisfiesSchema,
  seededRng,
  type GenerationMode,
  type OutputShape,
  type Schema,
  withTreeSlotSelectors,
} from '../hidden-case-generation';
import { HIDDEN_CORPUS_KIND, hiddenCorpusPath } from '../production-server/judgeArtifacts.mjs';
// The simulators' own enumerators, so the private judge case and the published
// one-of cases come from one source of truth.
import { balancedBsts as sortedArrayBsts } from '@linear-anim/animations/src/imported/prepSimulators/problems/convert-sorted-array-to-bst';
import { balancedBsts as sortedListBsts } from '@linear-anim/animations/src/imported/prepSimulators/problems/convert-sorted-linked-list-to-bst';
import { validAnswers as customSortAnswers } from '@linear-anim/animations/src/imported/prepSimulators/problems/custom-sort-string';
import { validAnswers as happyStringAnswers } from '@linear-anim/animations/src/imported/prepSimulators/problems/longest-happy-string';

const here = dirname(fileURLToPath(import.meta.url));
const animationsRoot = join(here, '..', '..', '..', 'packages', 'anim-animations');
const targetFile = join(animationsRoot, 'src', 'imported', 'runnerCases.generated.ts');
const GENERATED_MODULE = '@linear-anim/animations/src/imported/runnerCases.generated';
const javaSupportTargetFile = join(
  here,
  '..',
  '..',
  'src',
  'lib',
  'run',
  'javaRunnerSupport.generated.ts',
);

/** Inputs of concept/scene/design placeholder plugins are not machine-runnable samples. */
const PLACEHOLDER_INPUT_IDS = new Set(['concept', 'scene', 'design']);

function isPlainRecord(value: unknown): value is Record<string, RunnerJsonValue> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

/** Longest serialized expectation we are willing to embed (briefs inline these). */
const MAX_EXPECTED_JSON = 2_000;

const CONCURRENCY = 6;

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
    options: (input) => balancedBstOptions(input, 'nums', sortedArrayBsts),
  },
  'prep-trees-convert-sorted-linked-list-to-bst': {
    why: 'every height-balanced BST whose in-order sequence is the list is a correct answer',
    options: (input) => balancedBstOptions(input, 'list', sortedListBsts),
  },
};

function loadBalancerAnswerFormats(input: RunnerJsonValue): RunnerJsonValue[] | null {
  const initial = readField(input, 'servers');
  const ops = readField(input, 'ops');
  if (
    !Array.isArray(initial) ||
    !initial.every((server) => typeof server === 'string') ||
    !Array.isArray(ops)
  )
    return null;
  const servers = [...initial] as string[];
  const names: RunnerJsonValue[] = [];
  const go: RunnerJsonValue[] = [];
  let cursor = 0;
  for (const op of ops) {
    if (!isPlainRecord(op)) return null;
    if (op.kind === 'next') {
      if (servers.length === 0) {
        names.push(null);
        go.push(['', false]);
      } else {
        const server = servers[cursor]!;
        names.push(server);
        go.push([server, true]);
        cursor = (cursor + 1) % servers.length;
      }
    } else if (op.kind === 'add' && typeof op.server === 'string') {
      if (!servers.includes(op.server)) servers.push(op.server);
    } else if (op.kind === 'remove' && typeof op.server === 'string') {
      const at = servers.indexOf(op.server);
      if (at < 0) continue;
      servers.splice(at, 1);
      if (at < cursor) cursor--;
      if (cursor >= servers.length) cursor = 0;
    } else {
      return null;
    }
  }
  return [names, go];
}

function phoneDirectoryAnswerFormats(input: RunnerJsonValue): RunnerJsonValue[] | null {
  const ops = readField(input, 'ops');
  if (!Array.isArray(ops)) return null;
  const contacts = new Map<string, string>();
  const plain: RunnerJsonValue[] = [];
  const go: RunnerJsonValue[] = [];
  for (const op of ops) {
    if (!isPlainRecord(op)) return null;
    if (op.kind === 'add' && typeof op.number === 'string' && typeof op.name === 'string') {
      if (contacts.has(op.number)) return null;
      contacts.set(op.number, op.name);
    } else if (op.kind === 'lookup' && typeof op.number === 'string') {
      const name = contacts.get(op.number);
      plain.push(name ?? null);
      go.push([name ?? '', name !== undefined]);
    } else if (op.kind === 'suggest' && typeof op.prefix === 'string') {
      const names = [...contacts]
        .filter(([number]) => number.startsWith(op.prefix as string))
        .map(([, name]) => name);
      plain.push(names);
      go.push(names);
    } else {
      return null;
    }
  }
  return [plain, go];
}

const MAX_RANDOM_CHOICES = 200;

/** Every value a uniform pick from the inclusive range between `a` and `b` can return. */
function rangeValues(a: number, b: number): number[] | null {
  const low = Math.min(a, b);
  const size = Math.max(a, b) - low + 1;
  if (size > MAX_RANDOM_CHOICES) return null;
  return Array.from({ length: size }, (_, offset) => low + offset);
}

/** The values in [0, maxVal] that `blocked` leaves free, or `[-1]` when none is. */
function freeValues(maxVal: number, blocked: readonly RunnerJsonValue[]): number[] | null {
  if (maxVal < 0) return [-1];
  const taken = new Set(blocked.filter((value): value is number => typeof value === 'number'));
  const free = rangeValues(0, maxVal)?.filter((value) => !taken.has(value));
  if (!free) return null;
  return free.length > 0 ? free : [-1];
}

/**
 * Work caps for the simulator enumerators, which walk every answer: `s` has up to
 * |s|! arrangements, and happy strings and balanced BSTs grow exponentially. An
 * input past a cap declines instead of being walked; one under it can still
 * decline on MAX_EXPECTED_JSON when its answer set is large.
 */
const MAX_CUSTOM_SORT_LETTERS = 8;
const MAX_HAPPY_STRING_LETTERS = 12;
const MAX_BALANCED_BST_VALUES = 8;

function customSortOptions(input: RunnerJsonValue): string[] | null {
  const order = readText(input, 'order');
  const s = readText(input, 's');
  if (order === null || s === null || s.length > MAX_CUSTOM_SORT_LETTERS) return null;
  if (!/^[a-z]*$/.test(order) || !/^[a-z]*$/.test(s)) return null;
  if (new Set(order).size !== order.length) return null;
  return customSortAnswers({ order, s });
}

function happyStringOptions(input: RunnerJsonValue): string[] | null {
  const [a, b, c] = ['a', 'b', 'c'].map((key) => readField(input, key));
  const isCount = (value: RunnerJsonValue | undefined): value is number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
  if (!isCount(a) || !isCount(b) || !isCount(c)) return null;
  if (a + b + c > MAX_HAPPY_STRING_LETTERS) return null;
  return happyStringAnswers({ a, b, c });
}

/** Every balanced BST over a strictly increasing integer field; a missing field declines. */
function balancedBstOptions(
  input: RunnerJsonValue,
  key: string,
  enumerate: (sorted: number[]) => RunnerJsonValue[],
): RunnerJsonValue[] | null {
  const values = readField(input, key);
  if (!Array.isArray(values) || values.length > MAX_BALANCED_BST_VALUES) return null;
  if (!values.every((value) => typeof value === 'number' && Number.isSafeInteger(value))) {
    return null;
  }
  const sorted = values as number[];
  if (sorted.some((value, index) => index > 0 && sorted[index - 1]! >= value)) return null;
  return enumerate(sorted);
}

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
const MULTI_VALID_SKIP: Readonly<Record<string, string>> = {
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

/* --------------------------------------------- authored comparator arithmetic */

/**
 * Field readers. Every one returns an empty/zero value rather than throwing when
 * an input is not the shape the authored comparator was written against: the
 * guard or enumerator that gets an empty list then declines, and the problem is
 * skipped instead of graded on a misread input.
 */
function readField(input: RunnerJsonValue, key: string): RunnerJsonValue | undefined {
  return isPlainRecord(input) ? input[key] : undefined;
}

function readArray(input: RunnerJsonValue, key: string): RunnerJsonValue[] {
  const value = readField(input, key);
  return Array.isArray(value) ? value : [];
}

function readCount(input: RunnerJsonValue, key: string): number {
  const value = readField(input, key);
  return typeof value === 'number' && Number.isInteger(value) ? value : 0;
}

function readText(input: RunnerJsonValue, key: string): string | null {
  const value = readField(input, key);
  return typeof value === 'string' ? value : null;
}

function descendingCounts(items: readonly RunnerJsonValue[]): number[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = JSON.stringify(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.values()].sort((left, right) => right - left);
}

/** The top k are a SET only when the kth rank does not tie with the (k+1)th. */
function topKIsUnique(items: readonly RunnerJsonValue[], k: number): boolean {
  if (items.length === 0 || k <= 0) return false;
  const counts = descendingCounts(items);
  if (k >= counts.length) return k === counts.length;
  return counts[k - 1]! > counts[k]!;
}

function squaredDistance(point: RunnerJsonValue): number | null {
  if (!Array.isArray(point) || point.length !== 2) return null;
  const [x, y] = point;
  if (typeof x !== 'number' || typeof y !== 'number') return null;
  return x * x + y * y;
}

function kClosestIsUnique(points: readonly RunnerJsonValue[], k: number): boolean {
  if (points.length === 0 || k <= 0) return false;
  const distances = points.map(squaredDistance);
  if (distances.some((distance) => distance === null)) return false;
  const sorted = (distances as number[]).slice().sort((left, right) => left - right);
  if (k >= sorted.length) return k === sorted.length;
  return sorted[k - 1]! < sorted[k]!;
}

function mostCommonCostIsUnique(books: readonly RunnerJsonValue[]): boolean {
  if (books.length === 0) return false;
  const costs = books.map((book) => readField(book, 'cost'));
  if (costs.some((cost) => typeof cost !== 'number')) return false;
  const counts = descendingCounts(costs as RunnerJsonValue[]);
  return counts.length === 1 || counts[0]! > counts[1]!;
}

/** Every index strictly greater than both neighbours (out-of-range counts as -∞). */
function peakIndices(values: readonly RunnerJsonValue[]): number[] | null {
  if (values.length === 0) return null;
  if (values.some((value) => typeof value !== 'number')) return null;
  const nums = values as number[];
  const peaks = nums
    .map((_, index) => index)
    .filter(
      (index) =>
        (index === 0 || nums[index]! > nums[index - 1]!) &&
        (index === nums.length - 1 || nums[index]! > nums[index + 1]!),
    );
  return peaks.length > 0 ? peaks : null;
}

/** Guards the O(n²) enumerators below; samples are far under it. */
const MAX_ENUMERATED_STRING = 400;

function longestPalindromes(text: string | null): string[] | null {
  if (text === null || text.length > MAX_ENUMERATED_STRING) return null;
  if (text.length === 0) return [''];
  let best = 0;
  const found = new Set<string>();
  for (let start = 0; start < text.length; start += 1) {
    for (let end = start + 1; end <= text.length; end += 1) {
      const slice = text.slice(start, end);
      if (slice.length < best) continue;
      if (slice !== [...slice].reverse().join('')) continue;
      if (slice.length > best) {
        best = slice.length;
        found.clear();
      }
      found.add(slice);
    }
  }
  return found.size > 0 ? [...found] : null;
}

/**
 * True when exactly one set of distinct positive even numbers of the largest
 * possible size sums to `finalSum` (an odd or non-positive sum has the single
 * answer []). Halving turns it into distinct positive integers summing to m:
 * the largest size k is the biggest with 1+…+k ≤ m, and the sets are counted by
 * brute force over that size.
 */
function maximalEvenSplitIsUnique(finalSum: number): boolean {
  if (finalSum <= 0 || finalSum % 2 !== 0) return true;
  const m = finalSum / 2;
  let k = 0;
  while (((k + 1) * (k + 2)) / 2 <= m) k += 1;
  if (m > 400) return false;
  let count = 0;
  const walk = (next: number, left: number, remaining: number): void => {
    if (count > 1) return;
    if (left === 0) {
      if (remaining === 0) count += 1;
      return;
    }
    for (let value = next; value <= remaining; value += 1) {
      // The smallest sum still reachable from here is value + (value+1) + …
      if (left * value + (left * (left - 1)) / 2 > remaining) break;
      walk(value + 1, left - 1, remaining - value);
    }
  };
  walk(1, k, m);
  return count === 1;
}

const MAX_ENUMERATED_ORDERS = 64;

/**
 * Every order of the words' distinct letters that is consistent with their
 * sorted order. `[""]` when the words contradict themselves (a longer word
 * before its own prefix, or a precedence cycle); declines past
 * MAX_ENUMERATED_ORDERS.
 */
function alienLetterOrders(rawWords: readonly RunnerJsonValue[]): RunnerJsonValue[] | null {
  const words = rawWords.filter((word): word is string => typeof word === 'string');
  if (words.length !== rawWords.length) return null;
  const letters = [...new Set(words.join(''))].sort();
  const after = new Map<string, Set<string>>(letters.map((letter) => [letter, new Set()]));
  for (let index = 0; index + 1 < words.length; index += 1) {
    const [left, right] = [words[index]!, words[index + 1]!];
    const at = [...left].findIndex((ch, k) => k < right.length && ch !== right[k]);
    if (at === -1) {
      if (left.length > right.length) return [''];
      continue;
    }
    after.get(left[at]!)!.add(right[at]!);
  }
  const indegree = new Map(letters.map((letter) => [letter, 0]));
  for (const targets of after.values()) {
    for (const target of targets) indegree.set(target, indegree.get(target)! + 1);
  }
  const orders: string[] = [];
  const order: string[] = [];
  const walk = (): boolean => {
    if (order.length === letters.length) {
      orders.push(order.join(''));
      return orders.length <= MAX_ENUMERATED_ORDERS;
    }
    for (const letter of letters) {
      if (indegree.get(letter) !== 0 || order.includes(letter)) continue;
      order.push(letter);
      for (const target of after.get(letter)!) indegree.set(target, indegree.get(target)! - 1);
      const keepGoing = walk();
      for (const target of after.get(letter)!) indegree.set(target, indegree.get(target)! + 1);
      order.pop();
      if (!keepGoing) return false;
    }
    return true;
  };
  if (!walk()) return null;
  return orders.length > 0 ? orders : [''];
}

const MAX_ENUMERATED_PATHS = 64;

/**
 * Every shortest path from `src` to `dst` in an unweighted graph given as
 * adjacency lists, walked over the BFS layer DAG. `[null]` when `dst` cannot be
 * reached (what the reference returns); declines past MAX_ENUMERATED_PATHS.
 */
function allShortestPaths(
  rawAdj: readonly RunnerJsonValue[],
  src: number,
  dst: number,
): RunnerJsonValue[] | null {
  const adj = rawAdj.map((row) => (Array.isArray(row) ? row.map(Number) : []));
  const n = adj.length;
  if (src < 0 || src >= n || dst < 0 || dst >= n) return null;
  const dist = new Array<number>(n).fill(-1);
  dist[src] = 0;
  const queue = [src];
  for (let head = 0; head < queue.length; head += 1) {
    const node = queue[head]!;
    for (const next of adj[node] ?? []) {
      if (next < 0 || next >= n || dist[next] !== -1) continue;
      dist[next] = dist[node]! + 1;
      queue.push(next);
    }
  }
  if (dist[dst] === -1) return [null];
  const paths: number[][] = [];
  const walk = (node: number, path: number[]): boolean => {
    if (node === dst) {
      paths.push([...path]);
      return paths.length <= MAX_ENUMERATED_PATHS;
    }
    for (const next of adj[node] ?? []) {
      if (dist[next] !== dist[node]! + 1 || dist[next]! > dist[dst]!) continue;
      path.push(next);
      const keepGoing = walk(next, path);
      path.pop();
      if (!keepGoing) return false;
    }
    return true;
  };
  return walk(src, [src]) ? paths : null;
}

const MAX_ENUMERATED_WRAP_WORDS = 14;

/**
 * Every line split of `words` whose non-last lines have the minimum summed
 * squared slack. A word wider than the line admits no wrap, so `null` (what the
 * reference returns) is the only answer; an empty list is likewise `null`.
 */
function minimumCostWraps(
  rawWords: readonly RunnerJsonValue[],
  maxWidth: number,
): RunnerJsonValue[] | null {
  const words = rawWords.filter((word): word is string => typeof word === 'string');
  if (words.length !== rawWords.length || !(maxWidth > 0)) return null;
  if (words.length === 0 || words.some((word) => word.length > maxWidth)) return [null];
  if (words.length > MAX_ENUMERATED_WRAP_WORDS) return null;
  let best = Number.POSITIVE_INFINITY;
  let found: string[][] = [];
  const walk = (start: number, lines: string[], cost: number) => {
    if (cost > best) return;
    if (start === words.length) {
      if (cost < best) {
        best = cost;
        found = [];
      }
      found.push([...lines]);
      return;
    }
    let length = -1;
    for (let end = start; end < words.length; end += 1) {
      length += words[end]!.length + 1;
      if (length > maxWidth) break;
      const last = end === words.length - 1;
      const slack = maxWidth - length;
      lines.push(words.slice(start, end + 1).join(' '));
      walk(end + 1, lines, cost + (last ? 0 : slack * slack));
      lines.pop();
    }
  };
  walk(0, [], 0);
  return found.length > 0 ? found : null;
}

const MAX_ENUMERATED_REMOVAL_STATES = 20_000;

function isBalancedParens(text: string): boolean {
  let depth = 0;
  for (const ch of text) {
    if (ch === '(') depth += 1;
    else if (ch === ')' && --depth < 0) return false;
  }
  return depth === 0;
}

/**
 * Every balanced string reachable by deleting the fewest parentheses (letters
 * stay). Breadth-first over deletion count, so the first level holding a
 * balanced string is the minimum; declines when the frontier grows too large.
 */
function minimalBalancedRemovals(text: string | null): string[] | null {
  if (text === null || text.length > MAX_ENUMERATED_STRING) return null;
  let level = new Set([text]);
  while (level.size > 0) {
    const balanced = [...level].filter(isBalancedParens);
    if (balanced.length > 0) return balanced.sort();
    const next = new Set<string>();
    for (const candidate of level) {
      for (let index = 0; index < candidate.length; index += 1) {
        const ch = candidate[index];
        if (ch === '(' || ch === ')')
          next.add(candidate.slice(0, index) + candidate.slice(index + 1));
      }
      if (next.size > MAX_ENUMERATED_REMOVAL_STATES) return null;
    }
    level = next;
  }
  return null;
}

/** Every substring of maximal length that occurs at least twice (overlaps allowed). */
function longestRepeatedSubstrings(text: string | null): string[] | null {
  if (text === null || text.length > MAX_ENUMERATED_STRING) return null;
  for (let length = text.length - 1; length >= 1; length -= 1) {
    const seen = new Map<string, number>();
    for (let start = 0; start + length <= text.length; start += 1) {
      const slice = text.slice(start, start + length);
      seen.set(slice, (seen.get(slice) ?? 0) + 1);
    }
    const repeated = [...seen.entries()].filter(([, count]) => count > 1).map(([slice]) => slice);
    if (repeated.length > 0) return repeated;
  }
  // No substring repeats, so the empty string is the only correct answer.
  return [''];
}

/**
 * How one problem's cases are compared. `exact` is the default and the strongest;
 * everything else exists because the statement admits more than one right answer.
 */
type ComparatorPolicy =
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

function topologicalConstraints(
  input: RunnerJsonValue,
): { nodeCount: number; edges: Array<[number, number]> } | null {
  const adjacency = readArray(input, 'adj');
  if (adjacency.length === 0) return null;
  const edges: Array<[number, number]> = [];
  const seen = new Set<string>();
  for (const [before, rawNeighbors] of adjacency.entries()) {
    if (!Array.isArray(rawNeighbors)) return null;
    for (const rawAfter of rawNeighbors) {
      // `Number.isSafeInteger` is not a type predicate, so it leaves `rawAfter`
      // as the whole `RunnerJsonValue` union and the two range comparisons were
      // being made against a value TypeScript still believed could be an object.
      // The typeof guard is redundant at runtime — isSafeInteger already rejects
      // everything that is not a number — and is what carries the narrowing.
      if (
        typeof rawAfter !== 'number' ||
        !Number.isSafeInteger(rawAfter) ||
        rawAfter < 0 ||
        rawAfter >= adjacency.length
      ) {
        return null;
      }
      const after = Number(rawAfter);
      const key = `${before}:${after}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push([before, after]);
    }
  }
  return { nodeCount: adjacency.length, edges };
}

function comparatorPolicyFor(id: string): ComparatorPolicy {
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
function comparatorFor(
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

type ProblemStatus =
  | 'accepted'
  | 'skipped-authored'
  | 'skipped-multivalid'
  | 'skipped-no-inputs'
  | 'failed-execution'
  | 'disagreement';

interface ProblemOutcome {
  id: string;
  status: ProblemStatus;
  detail?: string;
  cases?: RunnerCase[];
}

function truncate(value: string, max = 160): string {
  const text = value.replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

async function runProgram(
  language: 'go' | 'python' | 'java',
  source: string,
  stdin: string,
): Promise<{ ok: true; stdout: string } | { ok: false; detail: string }> {
  try {
    const result = await executeLocalCode(
      {
        language,
        files: [
          {
            name: language === 'go' ? 'main.go' : language === 'java' ? 'Main.java' : 'main.py',
            content: source,
          },
        ],
        stdin,
      },
      language === 'java' ? { timeoutMs: 30_000 } : {},
    );
    if (result.compile && result.compile.code !== 0) {
      return { ok: false, detail: `${language} compile: ${truncate(result.compile.stderr)}` };
    }
    if (result.run.code !== 0) {
      return {
        ok: false,
        detail: `${language} exit ${result.run.code}: ${truncate(result.run.stderr)}`,
      };
    }
    return { ok: true, stdout: result.run.stdout };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

function primaryPython(plugin: ProblemPlugin<any, any>): string | undefined {
  return plugin.extraCode?.find((code) => code.lang === 'python' && code.role === 'primary')?.text;
}

function primaryJava(plugin: ProblemPlugin<any, any>): string | undefined {
  return plugin.extraCode?.find((code) => code.lang === 'java' && code.role === 'primary')?.text;
}

async function oracleForProblem(
  plugin: ProblemPlugin<any, any>,
  generated: Record<string, RunnerCase[]>,
): Promise<ProblemOutcome> {
  const id = plugin.meta.id;
  // factory.tsx merges runnerCases.generated.ts into plugin.runnerCases at import
  // time, so "has cases" alone would misread our own prior output as authored and
  // silently drop it on every regeneration. Authored = cases we did not emit.
  // Reference equality can fail across module instances, so fall back to structure.
  const prior = generated[id];
  const isOwnGenerated =
    plugin.runnerCases &&
    prior &&
    (plugin.runnerCases === prior || JSON.stringify(plugin.runnerCases) === JSON.stringify(prior));
  if (plugin.runnerCases?.length && !isOwnGenerated) {
    return { id, status: 'skipped-authored' };
  }

  const inputs = plugin.inputs ?? [];
  if (!inputs.length || inputs.every((input) => PLACEHOLDER_INPUT_IDS.has(input.id))) {
    return { id, status: 'skipped-no-inputs', detail: 'no machine-runnable sample inputs' };
  }
  const inputIds = inputs.map((input) => input.id);
  if (new Set(inputIds).size !== inputIds.length) {
    return { id, status: 'failed-execution', detail: 'duplicate sample input ids' };
  }

  const goCode = plugin.code?.lang === 'go' ? plugin.code.text : undefined;
  if (!goCode) return { id, status: 'failed-execution', detail: 'no Go reference solution' };
  const pythonCode = primaryPython(plugin);
  if (!pythonCode) {
    return { id, status: 'failed-execution', detail: 'no Python port for cross-check' };
  }

  const policy = comparatorPolicyFor(id);
  const cases: RunnerCase[] = [];
  for (const input of inputs) {
    const goBuilt = buildRunnableProgram(goCode, 'go', input.value, id);
    if (!goBuilt.ok) {
      return {
        id,
        status: 'failed-execution',
        detail: `[${input.id}] go harness: ${goBuilt.error}`,
      };
    }
    const first = await runProgram('go', goBuilt.program.source, goBuilt.program.stdin);
    if (!first.ok)
      return { id, status: 'failed-execution', detail: `[${input.id}] ${first.detail}` };

    let expected: RunnerJsonValue;
    try {
      expected = JSON.parse(first.stdout.trim()) as RunnerJsonValue;
    } catch {
      return {
        id,
        status: 'failed-execution',
        detail: `[${input.id}] stdout is not JSON: ${truncate(first.stdout)}`,
      };
    }
    const policyResult = comparatorFor(policy, input.value as RunnerJsonValue, expected);
    if (!policyResult.ok) {
      return { id, status: 'skipped-multivalid', detail: `[${input.id}] ${policyResult.detail}` };
    }
    if (JSON.stringify(policyResult.comparator).length > MAX_EXPECTED_JSON) {
      return { id, status: 'failed-execution', detail: `[${input.id}] expected output too large` };
    }
    const candidate: RunnerCase = {
      id: input.id,
      inputId: input.id,
      comparator: policyResult.comparator,
    };
    if (!runnerCaseOutputMatches(first.stdout, candidate)) {
      // The reference disagreeing with its own comparator means the policy does
      // not fit this answer — a shape check on a scalar, or an authored answer
      // set that missed the reference's option. Both must skip, never downgrade.
      return {
        id,
        status: 'disagreement',
        detail: `[${input.id}] ${policy.kind} comparator rejects the reference output ${truncate(first.stdout, 60)}`,
      };
    }

    const second = await runProgram('go', goBuilt.program.source, goBuilt.program.stdin);
    if (!second.ok) {
      return { id, status: 'failed-execution', detail: `[${input.id}] rerun ${second.detail}` };
    }
    if (!runnerCaseOutputMatches(second.stdout, candidate)) {
      return {
        id,
        status: 'disagreement',
        detail: `[${input.id}] go reruns diverge (nondeterministic output)`,
      };
    }

    const pyBuilt = buildRunnableProgram(pythonCode, 'python', input.value, id);
    if (!pyBuilt.ok) {
      return {
        id,
        status: 'failed-execution',
        detail: `[${input.id}] python harness: ${pyBuilt.error}`,
      };
    }
    const py = await runProgram('python', pyBuilt.program.source, pyBuilt.program.stdin);
    if (!py.ok) return { id, status: 'failed-execution', detail: `[${input.id}] ${py.detail}` };
    if (!runnerCaseOutputMatches(py.stdout, candidate)) {
      return {
        id,
        status: 'disagreement',
        detail: `[${input.id}] python ${truncate(py.stdout, 80)} != go ${truncate(first.stdout, 80)}`,
      };
    }

    cases.push(candidate);
  }

  const errors = validateRunnerCases(inputIds, cases);
  if (errors.length) {
    return { id, status: 'failed-execution', detail: `validation: ${errors.join('; ')}` };
  }
  return { id, status: 'accepted', cases };
}

/* --------------------------------------------------------------- hidden cases */

/**
 * The trusted judge's hidden suite: NEW inputs drawn at random inside the
 * constraints every published sample satisfies (scripts/hidden-case-generation.ts),
 * never a sample or a fixed transform of one. The secret is the seed, which lives
 * with the corpus in the private checkout; this code is public on purpose.
 *
 * A case is kept only when every runner-certified Go and Python variant of the
 * problem (reference ports AND alternative approaches) agrees with the Go
 * reference under the problem's comparator policy, the Go reference agrees with
 * itself on a rerun, and the answer has the shape the samples' answers have.
 * Alternatives that exploit a different precondition than the reference diverge
 * on an input that breaks one, which is the strongest legality signal available
 * without a machine-readable statement. The complexity case is sized so the
 * slowest certified variant still passes well inside the run limit: the
 * certification gate runs every variant on this suite and a timeout there would
 * withdraw the variant from Run Studio.
 *
 * Java is not executed here (no JRE in every maintainer shell): the production
 * certification gate runs the Java ports on the full suite and drops Java for any
 * problem whose ports disagree.
 */
const HIDDEN_RANDOM_TARGET = 4;
const HIDDEN_MIN_NON_DERIVED = 2;
const HIDDEN_CANDIDATE_ATTEMPTS = 60;
const HIDDEN_SMALL_CANDIDATES = 10;
/** Ascending: stop at the first rung a variant cannot clear. */
const HIDDEN_LARGE_LADDER = [150, 400, 1_000, 2_000] as const;
const HIDDEN_LARGE_PYTHON_BUDGET_MS = 900;
const HIDDEN_LARGE_GO_BUDGET_MS = 6_000;
const MAX_HIDDEN_SMALL_EXPECTED_JSON = 4_000;
const MAX_HIDDEN_LARGE_EXPECTED_JSON = 20_000;
const HIDDEN_CORPUS_SCHEMA_VERSION = 2;

/**
 * Inputs whose legality is a grammar or a protocol rather than a shape: arithmetic
 * expressions, operation scripts whose reads need earlier writes, relational rows
 * with hierarchy invariants, and fixed-format records. A string of legal
 * characters is not a legal expression, so these keep only the derived family
 * until each has a structural generator.
 */
const STRUCTURED_INPUT_PROBLEMS = new Set([
  'imp-39-different-ways-to-add-parentheses',
  'prep-design-design-an-expression-tree-with-evaluate-function',
  'prep-math-basic-calculator-ii',
  'prep-stacks-queues-basic-calculator',
  'prep-stacks-queues-calculate-infix',
  'prep-stacks-queues-calculate-postfix',
  'prep-stacks-queues-infix-to-postfix',
  'prep-stacks-queues-prefix-to-postfix',
  'prep-strings-minimum-time-difference',
  'prep-design-design-in-memory-file-system',
  'prep-design-detect-squares',
  'prep-design-logger-rate-limiter',
  'prep-design-range-module',
  'prep-design-sequentially-ordinal-rank-tracker',
  'prep-design-snapshot-array',
  'prep-design-stock-price-fluctuation',
  'prep-design-version-control-snapshot',
  'prep-design-lru-cache',
  'prep-design-load-balancer',
  'prep-design-phone-directory',
  'prep-stacks-queues-implement-queue-with-max',
  'prep-stacks-queues-implement-stack-with-min',
  'prep-tries-implement-trie-methods',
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
]);

/** Mirrors the harnesses: these resolve p/q as serialized tree slots, not values. */
const TREE_SELECTOR_BY_INDEX = new Set([
  'prep-trees-lowest-common-ancestor-of-a-binary-tree',
  'lowest-common-ancestor-of-a-binary-tree',
]);

type HiddenFamily = GenerationMode | 'derived';
type StrongComparator = Exclude<RunnerCase['comparator'], { kind: 'predicate' }>;

interface HiddenCorpusCase {
  id: string;
  family: HiddenFamily;
  input: RunnerJsonValue;
  comparator: StrongComparator;
  scale: 'small' | 'large';
  /** Array elements plus string characters: what the complexity case is sized by. */
  magnitude: number;
  /** Variant keys that reproduced the expectation (Go reference counted twice). */
  agreed: string[];
}

interface HiddenCorpus {
  schema_version: typeof HIDDEN_CORPUS_SCHEMA_VERSION;
  kind: typeof HIDDEN_CORPUS_KIND;
  /** Secret. Keyed per problem with HMAC, so `--only` regenerates reproducibly. */
  seed: string;
  problems: Record<string, HiddenCorpusCase[]>;
  /** Problems that ship with fewer than HIDDEN_MIN_NON_DERIVED random cases, and why. */
  below_bar: Record<string, string>;
}

interface RunnableVariant {
  key: string;
  language: 'go' | 'python';
  source: string;
  primary: boolean;
}

function repositoryRoot(): string {
  return join(here, '..', '..', '..');
}

function corpusPathOrExit(): string {
  const path = hiddenCorpusPath(repositoryRoot(), process.env);
  if (!path) {
    console.error('✗ LINEARBITS_PRIVATE_ROOT is empty: the hidden corpus has no home.');
    process.exit(1);
  }
  return path;
}

function readCorpus(path: string): HiddenCorpus | null {
  if (!existsSync(path)) return null;
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as HiddenCorpus;
  if (
    parsed.schema_version !== HIDDEN_CORPUS_SCHEMA_VERSION ||
    parsed.kind !== HIDDEN_CORPUS_KIND
  ) {
    throw new Error(`${path} is not a v${HIDDEN_CORPUS_SCHEMA_VERSION} hidden judge corpus`);
  }
  return parsed;
}

/** One case per line: reviewable diffs without a 5 MB pretty-print. */
function writeCorpus(path: string, corpus: HiddenCorpus): void {
  const problems = Object.entries(corpus.problems)
    .filter(([, cases]) => cases.length > 0)
    .sort(([left], [right]) => left.localeCompare(right, 'en'));
  const belowBar = Object.entries(corpus.below_bar).sort(([left], [right]) =>
    left.localeCompare(right, 'en'),
  );
  const body = [
    '{',
    `"schema_version": ${corpus.schema_version},`,
    `"kind": ${JSON.stringify(corpus.kind)},`,
    `"seed": ${JSON.stringify(corpus.seed)},`,
    `"below_bar": ${JSON.stringify(Object.fromEntries(belowBar), null, 1)},`,
    '"problems": {',
    problems
      .map(
        ([id, cases]) =>
          `${JSON.stringify(id)}: [\n${cases.map((item) => JSON.stringify(item)).join(',\n')}\n]`,
      )
      .join(',\n'),
    '}',
    '}',
    '',
  ].join('\n');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, body);
}

/** The oracle: the Go reference port, else the Python one. */
function referenceVariant(variants: readonly RunnableVariant[]): RunnableVariant | undefined {
  return (
    variants.find((variant) => variant.language === 'go' && variant.primary) ??
    variants.find((variant) => variant.language === 'python' && variant.primary)
  );
}

/** Runner support is keyed by catalog problem id; a promoted twin's plugin id differs. */
let catalogIdsByPlugin: Map<string, string[]> | null = null;
function supportKeysFor(pluginId: string): string[] {
  if (!catalogIdsByPlugin) {
    catalogIdsByPlugin = new Map();
    const bundlePath = join(here, '..', '..', 'server', 'judge', 'generated', 'judge-bundle.json');
    const bundle = existsSync(bundlePath)
      ? (JSON.parse(readFileSync(bundlePath, 'utf8')) as {
          problems: Record<string, { plugin_id: string }>;
        })
      : { problems: {} };
    for (const [problemId, problem] of Object.entries(bundle.problems)) {
      catalogIdsByPlugin.set(problem.plugin_id, [
        ...(catalogIdsByPlugin.get(problem.plugin_id) ?? []),
        problemId,
      ]);
    }
  }
  return [pluginId, ...(catalogIdsByPlugin.get(pluginId) ?? [])];
}

function runnableVariants(plugin: ProblemPlugin<any, any>): RunnableVariant[] {
  const table = RUNNER_VARIANT_SUPPORT as Readonly<
    Record<string, { variants: ReadonlyArray<{ variantKey: string; role: string }> } | undefined>
  >;
  const support = supportKeysFor(plugin.meta.id)
    .map((key) => table[key])
    .find(Boolean);
  if (!support) return [];
  const roles = new Map(support.variants.map((entry) => [entry.variantKey, entry.role]));
  const out: RunnableVariant[] = [];
  for (const variant of codeVariants(plugin)) {
    if (variant.role === 'support') continue;
    const key = runnerVariantKey(variant);
    const language = key?.slice(0, key.indexOf(':'));
    if (!key || (language !== 'go' && language !== 'python')) continue;
    const primary = isPrimaryChainVariant(variant);
    if (roles.get(key) !== (primary ? 'primary' : 'alternative')) continue;
    out.push({ key, language, source: variant.text, primary });
  }
  return out;
}

async function timedSuite(
  variant: RunnableVariant,
  slug: string,
  inputs: readonly RunnerJsonValue[],
  timeoutMs = 20_000,
): Promise<
  { ok: true; outputs: Array<string | null>; ms: number } | { ok: false; detail: string }
> {
  const built = buildRunnableSuiteProgram(variant.source, variant.language, inputs, slug);
  if (!built.ok) return { ok: false, detail: `${variant.key} harness: ${built.error}` };
  const started = Date.now();
  let result;
  try {
    result = await executeLocalCode(
      {
        language: variant.language,
        files: [
          {
            name: variant.language === 'go' ? 'main.go' : 'main.py',
            content: built.program.source,
          },
        ],
        stdin: built.program.stdin,
      },
      { timeoutMs },
    );
  } catch (error) {
    return {
      ok: false,
      detail: `${variant.key}: ${error instanceof Error ? error.message : error}`,
    };
  }
  const ms = Date.now() - started;
  if (result.compile && result.compile.code !== 0) {
    return { ok: false, detail: `${variant.key} compile: ${truncate(result.compile.stderr)}` };
  }
  if (result.run.code !== 0) {
    return {
      ok: false,
      detail: `${variant.key} exit ${result.run.code}: ${truncate(result.run.stderr)}`,
    };
  }
  const outcomes = splitSuiteOutcomes(result.run.stdout, inputs.length);
  if (!outcomes) return { ok: false, detail: `${variant.key}: suite markers unreadable` };
  return {
    ok: true,
    outputs: outcomes.map((outcome) => (outcome.crashed ? null : outcome.stdout)),
    ms,
  };
}

function parsedJson(stdout: string | null): { ok: true; value: RunnerJsonValue } | { ok: false } {
  if (stdout === null) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(stdout.trim()) as RunnerJsonValue };
  } catch {
    return { ok: false };
  }
}

interface CandidateVerdict {
  ok: boolean;
  reason?: string;
  comparator?: StrongComparator;
}

/** The comparator every variant must satisfy, from the Go reference's answer. */
function judgeCandidate(
  policy: ComparatorPolicy,
  shape: OutputShape,
  input: RunnerJsonValue,
  reference: string | null,
  others: ReadonlyArray<string | null>,
  maxExpectedJson: number,
): CandidateVerdict {
  const parsed = parsedJson(reference);
  if (!parsed.ok) return { ok: false, reason: 'reference crashed or printed non-JSON' };
  if (!outputFitsShape(shape, parsed.value))
    return { ok: false, reason: 'answer outside the samples’ answer shape' };
  const policyResult = comparatorFor(policy, input, parsed.value);
  if (!policyResult.ok) return { ok: false, reason: policyResult.detail };
  if (policyResult.comparator.kind === 'predicate')
    return { ok: false, reason: 'predicate comparator' };
  if (JSON.stringify(policyResult.comparator).length > maxExpectedJson) {
    return { ok: false, reason: 'expectation too large' };
  }
  const runnerCase: RunnerCase = {
    id: 'candidate',
    inputId: 'candidate',
    comparator: policyResult.comparator,
  };
  if (!runnerCaseOutputMatches(reference!, runnerCase))
    return { ok: false, reason: 'reference rejects itself' };
  for (const output of others) {
    if (output === null || !runnerCaseOutputMatches(output, runnerCase)) {
      return { ok: false, reason: 'variants disagree' };
    }
  }
  return { ok: true, comparator: policyResult.comparator };
}

function isScalarOnly(schema: Schema): boolean {
  return (
    schema.kind === 'object' &&
    Object.values(schema.fields).every((field) =>
      ['int', 'bool', 'const', 'float'].includes(field.kind),
    )
  );
}

/** Scalar-only problems need room above the samples or every draw is a sample. */
function widenScalars(id: string, schema: Schema, factor: number): Schema {
  if (schema.kind !== 'object') return schema;
  const fields = Object.fromEntries(
    Object.entries(schema.fields).map(([key, field]) => {
      if (field.kind !== 'int') return [key, field];
      const span = Math.max(3, field.max - field.min);
      const max = factor <= 1 ? field.max + span : Math.max(field.max + span, field.max * factor);
      return [key, { ...field, max: Math.min(max, problemScalarLimit(id, key)) }];
    }),
  );
  return { ...schema, fields };
}

interface HiddenOutcome {
  id: string;
  cases: HiddenCorpusCase[];
  belowBar?: string;
}

async function derivedFallbackCase(
  plugin: ProblemPlugin<any, any>,
  variants: readonly RunnableVariant[],
  policy: ComparatorPolicy,
  shape: OutputShape,
): Promise<HiddenCorpusCase | null> {
  const derived = derivePrivateCase(
    plugin.meta.id,
    (plugin.inputs ?? []).map((input) => ({ id: input.id, value: input.value as RunnerJsonValue })),
  );
  if (!derived.ok) return null;
  const input = derived.candidate.input;
  const runs = await Promise.all(
    variants.map((variant) => timedSuite(variant, plugin.meta.id, [input])),
  );
  if (runs.some((run) => !run.ok)) return null;
  const outputs = runs.map((run) => (run.ok ? run.outputs[0]! : null));
  const referenceIndex = variants.indexOf(referenceVariant(variants)!);
  const verdict = judgeCandidate(
    policy,
    shape,
    input,
    outputs[referenceIndex] ?? null,
    outputs.filter((_, index) => index !== referenceIndex),
    MAX_HIDDEN_LARGE_EXPECTED_JSON,
  );
  if (!verdict.ok) return null;
  return {
    id: `judge-hidden-derived-${derived.candidate.family}`,
    family: 'derived',
    input,
    comparator: verdict.comparator!,
    scale: 'small',
    magnitude: inputMagnitude(input),
    agreed: variants.map((variant) => variant.key),
  };
}

async function hiddenCasesForProblem(
  plugin: ProblemPlugin<any, any>,
  seed: string,
): Promise<HiddenOutcome> {
  const id = plugin.meta.id;
  const policy = comparatorPolicyFor(id);
  const samples = (plugin.inputs ?? [])
    .filter((input) => !PLACEHOLDER_INPUT_IDS.has(input.id))
    .map((input) => input.value as RunnerJsonValue);
  if (samples.length === 0) return { id, cases: [], belowBar: 'no machine-runnable samples' };
  const variants = runnableVariants(plugin);
  const reference = referenceVariant(variants);
  if (!reference) return { id, cases: [], belowBar: 'no certified Go or Python reference port' };
  const others = variants.filter((variant) => variant !== reference);

  // The samples' own answers define the answer shape a hidden case must keep.
  const sampleRun = await timedSuite(reference, id, samples);
  if (!sampleRun.ok) return { id, cases: [], belowBar: `samples: ${sampleRun.detail}` };
  const sampleOutputs = sampleRun.outputs.map(parsedJson);
  if (sampleOutputs.some((output) => !output.ok)) {
    return { id, cases: [], belowBar: 'reference answers to the samples are not JSON' };
  }
  const shape = mineOutputShape(
    sampleOutputs.map((output) => (output as { value: RunnerJsonValue }).value),
  );

  const finish = async (
    cases: HiddenCorpusCase[],
    reason: string | undefined,
  ): Promise<HiddenOutcome> => {
    const nonDerived = cases.filter((item) => item.family !== 'derived').length;
    if (nonDerived < HIDDEN_MIN_NON_DERIVED) {
      const fallback = await derivedFallbackCase(plugin, variants, policy, shape);
      if (fallback) cases.push(fallback);
      return {
        id,
        cases,
        belowBar: `${nonDerived} random case(s): ${reason ?? 'too few candidates survived the oracle'}`,
      };
    }
    return { id, cases };
  };

  if (STRUCTURED_INPUT_PROBLEMS.has(id))
    return finish([], 'input grammar needs a structural generator');
  let schema: Schema;
  try {
    schema = mineSchema(samples);
    if (TREE_SELECTOR_BY_INDEX.has(id)) schema = withTreeSlotSelectors(schema);
  } catch (error) {
    return finish([], error instanceof Error ? error.message : String(error));
  }
  const scalarOnly = isScalarOnly(schema);
  const smallSchema = scalarOnly ? widenScalars(id, schema, 1) : schema;
  const rng = seededRng(seed, `hidden:${id}`);
  const seen = new Set(samples.map((sample) => JSON.stringify(sample)));
  const modes: GenerationMode[] = ['edge-small', 'edge-duplicates', 'edge-extremes'];
  const small: Array<{ family: GenerationMode; input: RunnerJsonValue }> = [];
  let lastError = '';
  for (
    let attempt = 0;
    attempt < HIDDEN_CANDIDATE_ATTEMPTS && small.length < HIDDEN_SMALL_CANDIDATES;
    attempt += 1
  ) {
    const mode: GenerationMode = attempt < modes.length ? modes[attempt]! : 'random';
    let input: RunnerJsonValue;
    try {
      input = constrainProblemInput(
        id,
        generateInput(smallSchema, rng, { mode, largeLength: 0 }),
        rng,
      );
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      continue;
    }
    const key = JSON.stringify(input);
    if (seen.has(key) || !satisfiesSchema(smallSchema, input)) continue;
    seen.add(key);
    small.push({ family: mode, input });
  }
  if (small.length === 0)
    return finish([], lastError || 'no legal candidate differs from the samples');

  const oracle = [reference, reference, ...others];
  const inputs = small.map((item) => item.input);
  const batch = await Promise.all(oracle.map((variant) => timedSuite(variant, id, inputs)));
  // outputs[v][i]: variant v's answer to candidate i, null when it crashed.
  let outputs: Array<Array<string | null>>;
  let crashDetail = '';
  if (batch.every((run) => run.ok)) {
    outputs = batch.map((run) => (run.ok ? run.outputs : []));
  } else {
    // One candidate that breaks a precondition crashes the whole suite; judge
    // the candidates one at a time so the legal ones survive.
    crashDetail = batch.flatMap((run) => (run.ok ? [] : [run.detail]))[0] ?? '';
    const singles = await mapPool(inputs, 2, (input) =>
      Promise.all(oracle.map((variant) => timedSuite(variant, id, [input]))),
    );
    outputs = oracle.map((_, variantIndex) =>
      singles.map((runs) => {
        const run = runs[variantIndex]!;
        return run.ok ? run.outputs[0]! : null;
      }),
    );
  }
  const [first, ...rest] = outputs;
  const accepted: HiddenCorpusCase[] = [];
  const counters = new Map<string, number>();
  const rejections = new Map<string, number>();
  for (let index = 0; index < small.length; index += 1) {
    const verdict = judgeCandidate(
      policy,
      shape,
      small[index]!.input,
      first![index] ?? null,
      rest.map((variantOutputs) => variantOutputs[index] ?? null),
      MAX_HIDDEN_SMALL_EXPECTED_JSON,
    );
    if (!verdict.ok) {
      rejections.set(verdict.reason!, (rejections.get(verdict.reason!) ?? 0) + 1);
      continue;
    }
    const family = small[index]!.family;
    // Keep the edge families when they survive; fill the rest with plain random draws.
    if (accepted.length >= HIDDEN_RANDOM_TARGET) break;
    const ordinal = (counters.get(family) ?? 0) + 1;
    counters.set(family, ordinal);
    accepted.push({
      id: `judge-hidden-${family}-${ordinal}`,
      family,
      input: small[index]!.input,
      comparator: verdict.comparator!,
      scale: 'small',
      magnitude: inputMagnitude(small[index]!.input),
      agreed: [reference.key, reference.key, ...others.map((variant) => variant.key)],
    });
  }

  // Complexity: the largest rung every certified variant clears inside budget.
  let large: HiddenCorpusCase | null = null;
  for (const [rung, length] of HIDDEN_LARGE_LADDER.entries()) {
    const largeSchema = scalarOnly ? widenScalars(id, schema, 2 + rung * 2) : schema;
    let input: RunnerJsonValue;
    try {
      input = constrainProblemInput(
        id,
        generateInput(largeSchema, rng, { mode: 'large', largeLength: length }),
        rng,
      );
    } catch {
      break;
    }
    // Never a sample or an earlier case; a scalar problem's next rung may still be new.
    if (seen.has(JSON.stringify(input))) {
      if (scalarOnly) continue;
      break;
    }
    if (!scalarOnly && inputMagnitude(input) <= Math.max(...samples.map(inputMagnitude))) break;
    if (!satisfiesSchema(largeSchema, input, true)) break;
    const runs = await Promise.all([
      timedSuite(reference, id, [input]),
      timedSuite(reference, id, [input]),
      ...others.map((variant) => timedSuite(variant, id, [input])),
    ]);
    const all = [reference, reference, ...others];
    const withinBudget = runs.every(
      (run, index) =>
        run.ok &&
        run.ms <=
          (all[index]!.language === 'python'
            ? HIDDEN_LARGE_PYTHON_BUDGET_MS
            : HIDDEN_LARGE_GO_BUDGET_MS),
    );
    if (!withinBudget) break;
    const outputs = runs.map((run) => (run.ok ? run.outputs[0]! : null));
    const verdict = judgeCandidate(
      policy,
      shape,
      input,
      outputs[0]!,
      outputs.slice(1),
      MAX_HIDDEN_LARGE_EXPECTED_JSON,
    );
    if (!verdict.ok) break;
    seen.add(JSON.stringify(input));
    large = {
      id: 'judge-hidden-large-1',
      family: 'large',
      input,
      comparator: verdict.comparator!,
      scale: 'large',
      magnitude: inputMagnitude(input),
      agreed: all.map((variant) => variant.key),
    };
  }
  const cases = large ? [...accepted, large] : accepted;
  const reason =
    [...rejections.entries()].map(([why, count]) => `${count} ${why}`).join('; ') || crashDetail;
  const outcome = await finish(cases, reason || undefined);
  if (!large && !outcome.belowBar) outcome.belowBar = 'no complexity case cleared every variant';
  return outcome;
}

async function hiddenMode(only: string[] | null): Promise<void> {
  const corpusPath = corpusPathOrExit();
  const existing = readCorpus(corpusPath);
  const seedFlag = process.argv.indexOf('--seed');
  const seed =
    (seedFlag >= 0 ? process.argv[seedFlag + 1] : undefined) ??
    (process.argv.includes('--reseed') ? undefined : existing?.seed) ??
    randomBytes(32).toString('hex');
  const pluginsById = new Map((await allPlugins()).map((plugin) => [plugin.meta.id, plugin]));
  const targets = [...pluginsById.values()]
    .filter((plugin) =>
      (plugin.runnerCases ?? []).some((runnerCase) => runnerCase.comparator.kind !== 'predicate'),
    )
    .map((plugin) => plugin.meta.id)
    .filter((id) => !only || only.includes(id));
  const corpus: HiddenCorpus = {
    schema_version: HIDDEN_CORPUS_SCHEMA_VERSION,
    kind: HIDDEN_CORPUS_KIND,
    seed,
    problems: only && existing && existing.seed === seed ? { ...existing.problems } : {},
    below_bar: only && existing && existing.seed === seed ? { ...existing.below_bar } : {},
  };
  const started = Date.now();
  let done = 0;
  const outcomes = await mapPool(targets, 4, async (id) => {
    const outcome = await hiddenCasesForProblem(pluginsById.get(id)!, seed);
    done += 1;
    if (done % 20 === 0)
      console.log(`… ${done}/${targets.length} (${Math.round((Date.now() - started) / 1000)}s)`);
    return outcome;
  });
  for (const outcome of outcomes) {
    if (outcome.cases.length) corpus.problems[outcome.id] = outcome.cases;
    else delete corpus.problems[outcome.id];
    if (outcome.belowBar) corpus.below_bar[outcome.id] = outcome.belowBar;
    else delete corpus.below_bar[outcome.id];
  }
  writeCorpus(corpusPath, corpus);
  const all = Object.values(corpus.problems).flat();
  const byFamily = all.reduce<Record<string, number>>(
    (counts, item) => ({ ...counts, [item.family]: (counts[item.family] ?? 0) + 1 }),
    {},
  );
  console.log(
    `\n✓ wrote ${corpusPath} (${Object.keys(corpus.problems).length} problems, ${all.length} hidden cases, ${Math.round((Date.now() - started) / 1000)}s)`,
  );
  console.log(`families: ${JSON.stringify(byFamily)}`);
  console.log(
    `below the bar (≥${HIDDEN_MIN_NON_DERIVED} random + 1 complexity case): ${Object.keys(corpus.below_bar).length}`,
  );
  for (const [id, reason] of Object.entries(corpus.below_bar).sort())
    console.log(`  ${id}: ${reason}`);
}

/**
 * Structural validation of the private corpus — no execution, so it can sit in
 * `check:generated`. Without the private checkout (OSS, CI) there is nothing to
 * check and the judge build ships with Submit disabled; that is reported, not failed.
 */
async function hiddenCheckMode(): Promise<void> {
  const corpusPath = hiddenCorpusPath(repositoryRoot(), process.env);
  const corpus = corpusPath ? readCorpus(corpusPath) : null;
  if (!corpus) {
    console.log(
      `• hidden judge corpus not available (${corpusPath ?? 'LINEARBITS_PRIVATE_ROOT unset'}); trusted Submit stays disabled in this checkout.`,
    );
    return;
  }
  const pluginsById = new Map((await allPlugins()).map((plugin) => [plugin.meta.id, plugin]));
  const errors: string[] = [];
  if (!/^[a-f0-9]{32,}$/.test(corpus.seed)) errors.push('seed must be at least 128 bits of hex');
  for (const [id, cases] of Object.entries(corpus.problems)) {
    const plugin = pluginsById.get(id);
    if (!plugin) {
      errors.push(`${id}: no such plugin`);
      continue;
    }
    const samples = new Set((plugin.inputs ?? []).map((input) => JSON.stringify(input.value)));
    const ids = new Set<string>();
    for (const item of cases) {
      if (ids.has(item.id)) errors.push(`${id}: duplicate hidden case ${item.id}`);
      ids.add(item.id);
      if (!item.id.startsWith('judge-hidden-'))
        errors.push(`${id}[${item.id}]: id must start judge-hidden-`);
      if (samples.has(JSON.stringify(item.input)))
        errors.push(`${id}[${item.id}]: input is a published sample`);
      if (item.comparator.kind === ('predicate' as string))
        errors.push(`${id}[${item.id}]: predicate comparator`);
      for (const issue of validateRunnerCases(
        [item.id],
        [{ id: item.id, inputId: item.id, comparator: item.comparator }],
      )) {
        errors.push(`${id}[${item.id}]: ${issue}`);
      }
    }
  }
  const authoritative = [...pluginsById.values()].filter((plugin) =>
    (plugin.runnerCases ?? []).some((runnerCase) => runnerCase.comparator.kind !== 'predicate'),
  );
  const missing = authoritative.filter((plugin) => !corpus.problems[plugin.meta.id]?.length);
  if (missing.length) {
    console.warn(
      `! ${missing.length} authoritative problem(s) have no hidden case and stay unjudgeable: ${missing
        .slice(0, 8)
        .map((plugin) => plugin.meta.id)
        .join(', ')}${missing.length > 8 ? ', …' : ''}`,
    );
  }
  if (errors.length) {
    console.error(`✗ ${corpusPath} is invalid:\n- ${errors.join('\n- ')}`);
    process.exit(1);
  }
  const total = Object.values(corpus.problems).reduce((sum, cases) => sum + cases.length, 0);
  console.log(
    `✓ hidden judge corpus valid (${Object.keys(corpus.problems).length} problems, ${total} cases, ${Object.keys(corpus.below_bar).length} below the bar).`,
  );
}

async function mapPool<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      results[index] = await worker(items[index]!);
    }
  });
  await Promise.all(lanes);
  return results;
}

/** Simulator-backed corpus: the sync imported/prep lists carry only placeholder inputs. */
async function allPlugins(): Promise<ProblemPlugin<any, any>[]> {
  const seen = new Set<string>();
  const plugins: ProblemPlugin<any, any>[] = [];
  for (const plugin of await loadRunnerCompatibilityPlugins()) {
    if (seen.has(plugin.meta.id)) continue;
    seen.add(plugin.meta.id);
    plugins.push(plugin);
  }
  return plugins;
}

async function loadExistingCases(): Promise<Record<string, RunnerCase[]>> {
  if (!existsSync(targetFile)) return {};
  const loaded = (await import(GENERATED_MODULE)) as {
    GENERATED_RUNNER_CASES: Record<string, RunnerCase[]>;
  };
  return loaded.GENERATED_RUNNER_CASES;
}

function writeModule(casesById: Record<string, RunnerCase[]>): void {
  const sorted = Object.fromEntries(
    Object.entries(casesById).sort(([left], [right]) => left.localeCompare(right, 'en')),
  );
  const banner =
    '// AUTO-GENERATED by web/scripts/generate-runner-cases.mts — do not edit by hand.\n' +
    '// Verified judge expectations: Go reference executed twice + Python port agreement,\n' +
    '// compared with the runtime comparator. Regenerate: `npm run generate-runner-cases`.\n';
  const source =
    banner +
    `import type { RunnerCase } from '@linear-anim/runtime';\n\n` +
    '/** Merged behind authored simulator/manifest cases in factory.tsx / prepFactory.tsx. */\n' +
    `export const GENERATED_RUNNER_CASES: Record<string, RunnerCase[]> = ${JSON.stringify(sorted, null, 2)};\n`;
  writeFileSync(targetFile, source);
  const prettier = spawnSync('npx', ['prettier', '--write', targetFile], {
    cwd: animationsRoot,
    stdio: 'pipe',
    encoding: 'utf8',
  });
  if (prettier.status !== 0) {
    console.warn(`⚠ prettier formatting failed:\n${prettier.stderr}`);
  }
}

function parseIdList(flag: string): string[] | null {
  const index = process.argv.indexOf(flag);
  if (index < 0) return null;
  return (process.argv[index + 1] ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

/**
 * `--audit`: read-only coverage census, no code execution. Classifies every
 * generator target so gaps are visible without a full (expensive) regeneration:
 *   graded              — generated entry with at least one real expectation
 *   predicate-only      — generated entry that is all shape checks (never latches
 *                         completion; the Run Studio shows the practice-only note)
 *   authored-cases      — plugin ships its own runnerCases; generator defers
 *   placeholder-inputs  — concept/scene/design samples; nothing is machine-runnable
 *   missing-reference   — no Go reference or Python port to oracle against
 *   ungenerated         — runnable + referenced but absent from the artifact.
 *                         Mostly the actionable regeneration backlog (oracle
 *                         failures), but also holds permanent policy declines
 *                         (one-of/tie-guard refusing an input) and problems
 *                         added since the last full run — confirm with --only.
 */
async function auditMode(): Promise<void> {
  const generated = await loadExistingCases();
  const buckets = new Map<string, string[]>();
  const put = (bucket: string, id: string) => {
    buckets.set(bucket, [...(buckets.get(bucket) ?? []), id]);
  };
  for (const plugin of await allPlugins()) {
    const id = plugin.meta.id;
    const prior = generated[id];
    const isOwnGenerated =
      plugin.runnerCases &&
      prior &&
      (plugin.runnerCases === prior ||
        JSON.stringify(plugin.runnerCases) === JSON.stringify(prior));
    if (plugin.runnerCases?.length && !isOwnGenerated) {
      put('authored-cases', id);
      continue;
    }
    const inputs = plugin.inputs ?? [];
    if (!inputs.length || inputs.every((input) => PLACEHOLDER_INPUT_IDS.has(input.id))) {
      put('placeholder-inputs', id);
      continue;
    }
    const goCode = plugin.code?.lang === 'go' ? plugin.code.text : undefined;
    if (!goCode || !primaryPython(plugin)) {
      put('missing-reference', id);
      continue;
    }
    if (!prior) {
      put('ungenerated', id);
      continue;
    }
    const allPredicate = prior.every((runnerCase) => runnerCase.comparator.kind === 'predicate');
    put(allPredicate ? 'predicate-only' : 'graded', id);
  }
  const order = [
    'graded',
    'predicate-only',
    'authored-cases',
    'placeholder-inputs',
    'missing-reference',
    'ungenerated',
  ];
  for (const bucket of order) {
    const ids = buckets.get(bucket) ?? [];
    console.log(`${bucket}: ${ids.length}`);
    if (bucket !== 'graded') for (const id of ids.sort()) console.log(`  ${id}`);
  }
}

async function checkMode(): Promise<void> {
  const casesById = await loadExistingCases();
  const pluginsById = new Map((await allPlugins()).map((plugin) => [plugin.meta.id, plugin]));
  const errors: string[] = [];
  for (const [id, cases] of Object.entries(casesById)) {
    const plugin = pluginsById.get(id);
    if (!plugin) {
      errors.push(`${id}: no such plugin`);
      continue;
    }
    for (const issue of validateRunnerCases(
      plugin.inputs.map((input) => input.id),
      cases,
    )) {
      errors.push(`${id}: ${issue}`);
    }
    // A stale exact comparator on a newly classified multi-valid problem can
    // reject correct learner answers and can award completion under a policy we
    // already know is unsound. That is release-invalid, not a warning.
    if (
      MULTI_VALID_SKIP[id] &&
      cases.some((runnerCase) => runnerCase.comparator.kind !== 'predicate')
    ) {
      errors.push(
        `${id}: listed in MULTI_VALID_SKIP but has a non-shape comparator — regenerate runner cases`,
      );
    }
  }

  // Coverage is part of the contract. Without this loop a new problem can have
  // runnable Go + Python + Java references but no generated entry, and the structural
  // validation above has nothing to inspect and exits green.
  for (const plugin of pluginsById.values()) {
    const id = plugin.meta.id;
    const prior = casesById[id];
    const isOwnGenerated =
      plugin.runnerCases &&
      prior &&
      (plugin.runnerCases === prior ||
        JSON.stringify(plugin.runnerCases) === JSON.stringify(prior));
    if (plugin.runnerCases?.length && !isOwnGenerated) continue;
    const inputs = plugin.inputs ?? [];
    if (!inputs.length || inputs.every((input) => PLACEHOLDER_INPUT_IDS.has(input.id))) continue;
    const goCode = plugin.code?.lang === 'go' ? plugin.code.text : undefined;
    if (!goCode || !primaryPython(plugin) || !primaryJava(plugin)) {
      errors.push(`${id}: runnable problem is missing the Go/Python/Java oracle trio`);
      continue;
    }
    if (!prior?.length) errors.push(`${id}: runnable problem has no generated runner cases`);
  }

  const appBriefs = (
    (await import('@/content/_generated/problemBriefs')) as {
      GENERATED_PROBLEM_BRIEFS: Record<string, { runnerCases?: RunnerCase[] }>;
    }
  ).GENERATED_PROBLEM_BRIEFS;
  errors.push(...validateRunnerCasePropagation(casesById, appBriefs));
  const javaSupport = (await import('@/lib/run/javaRunnerSupport.generated')) as {
    JAVA_RUNNER_VERIFIED_PROBLEM_IDS: readonly string[];
    JAVA_RUNNER_UNSUPPORTED_CATEGORIES: Readonly<Record<string, readonly string[]>>;
  };
  const javaVerified = new Set(javaSupport.JAVA_RUNNER_VERIFIED_PROBLEM_IDS);
  const javaUnsupported = javaSupport.JAVA_RUNNER_UNSUPPORTED_CATEGORIES;
  for (const id of Object.keys(casesById)) {
    if (!javaVerified.has(id) && !javaUnsupported[id]?.length) {
      errors.push(`${id}: Java runner support is unclassified — refresh Java support`);
    }
  }
  // A simulator-authored suite (plugin.runnerCases that this generator did not
  // emit) is as real a suite as a generated one; Run Studio grades Java on it.
  const hasSuite = (id: string) =>
    Boolean(casesById[id]?.length || pluginsById.get(id)?.runnerCases?.length);
  for (const id of javaVerified) {
    if (!hasSuite(id)) errors.push(`${id}: Java verified allowlist points to a missing suite`);
    if (javaUnsupported[id]) errors.push(`${id}: Java support is both verified and unsupported`);
  }
  for (const id of Object.keys(javaUnsupported)) {
    if (!hasSuite(id)) errors.push(`${id}: Java unsupported map points to a missing suite`);
  }
  if (errors.length) {
    console.error(`✗ runnerCases.generated.ts is invalid:\n- ${errors.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`✓ runner cases valid (${Object.keys(casesById).length} problems).`);
}

interface PortVerificationOutcome {
  id: string;
  caseCount: number;
  failures: string[];
}

function javaFailureCategories(failures: readonly string[]): string[] {
  const categories = new Set<string>();
  for (const failure of failures) {
    if (/timed out|output limit|spawn|ENOENT/i.test(failure)) categories.add('infrastructure');
    else if (/compile:/i.test(failure)) categories.add('compile');
    else if (/exit \d+|output java\.[\w.]+(?:Exception|Error)/i.test(failure))
      categories.add('runtime');
    else if (/does not match/i.test(failure)) categories.add('output');
    else categories.add('harness');
  }
  return [...categories].sort();
}

function writeJavaSupport(outcomes: readonly PortVerificationOutcome[]): void {
  const verified = outcomes
    .filter((outcome) => outcome.failures.length === 0)
    .map((outcome) => outcome.id)
    .sort();
  const unsupported = Object.fromEntries(
    outcomes
      .filter((outcome) => outcome.failures.length > 0)
      // The tuple annotation is load-bearing: without it `map` widens each pair
      // to `(string | string[])[]`, the destructured `left`/`right` below are
      // `string | string[]`, and `localeCompare` is called on a type that may
      // not have it. The other two sorts in this file take their pairs from
      // `Object.entries`, which keeps the tuple and never had the problem.
      .map((outcome): [string, string[]] => [outcome.id, javaFailureCategories(outcome.failures)])
      .sort(([left], [right]) => left.localeCompare(right, 'en')),
  );
  const source = `// AUTO-GENERATED by scripts/generate-runner-cases.mts --refresh-java-support.\n// Java is offered in Run Studio only for ids that passed every emitted canonical case.\n\nexport const JAVA_RUNNER_VERIFIED_PROBLEM_IDS = ${JSON.stringify(verified, null, 2)} as const;\n\nexport const JAVA_RUNNER_UNSUPPORTED_CATEGORIES: Readonly<Record<string, readonly string[]>> = ${JSON.stringify(unsupported, null, 2)};\n\nconst JAVA_RUNNER_VERIFIED = new Set<string>(JAVA_RUNNER_VERIFIED_PROBLEM_IDS);\n\nexport function javaRunnerVerifiedProblem(problemId: string): boolean {\n  return JAVA_RUNNER_VERIFIED.has(problemId);\n}\n`;
  writeFileSync(javaSupportTargetFile, source);
  const prettier = spawnSync('npx', ['prettier', '--write', javaSupportTargetFile], {
    cwd: join(here, '../..'),
    stdio: 'pipe',
    encoding: 'utf8',
  });
  if (prettier.status !== 0) console.warn(`⚠ prettier formatting failed:\n${prettier.stderr}`);
}

/** Read-only port verification against the emitted expectations unless support is refreshed. */
async function verifyMode(
  ids: string[] | null,
  language: 'go' | 'python' | 'java',
  refreshJavaSupport = false,
  preserveVerified: readonly string[] = [],
): Promise<void> {
  const casesById = await loadExistingCases();
  const pluginsById = new Map((await allPlugins()).map((plugin) => [plugin.meta.id, plugin]));
  const selected = ids ?? Object.keys(casesById);
  let done = 0;
  const outcomes = await mapPool(selected, language === 'java' ? 2 : CONCURRENCY, async (id) => {
    const cases = casesById[id];
    const plugin = pluginsById.get(id);
    const code = plugin
      ? language === 'go'
        ? plugin.code?.lang === 'go'
          ? plugin.code.text
          : undefined
        : language === 'python'
          ? primaryPython(plugin)
          : primaryJava(plugin)
      : undefined;
    const failures: string[] = [];
    if (!cases || !plugin || !code) {
      failures.push(`missing cases, plugin, or ${language} port`);
    } else {
      const inputs = cases.map((runnerCase) =>
        plugin.inputs.find((sample) => sample.id === runnerCase.inputId),
      );
      const suite = inputs.every((input) => input !== undefined)
        ? buildRunnableSuiteProgram(
            code,
            language,
            inputs.map((input) => input.value),
            id,
          )
        : null;
      if (suite?.ok) {
        const result = await runProgram(language, suite.program.source, suite.program.stdin);
        if (!result.ok) {
          failures.push(`[suite] ${result.detail}`);
        } else {
          const outputs = splitSuiteStdout(result.stdout, cases.length);
          if (outputs) {
            outputs.forEach((stdout, index) => {
              const runnerCase = cases[index]!;
              if (!runnerCaseOutputMatches(stdout, runnerCase)) {
                failures.push(
                  `[${runnerCase.inputId}] output ${truncate(stdout, 80)} does not match`,
                );
              }
            });
          } else {
            failures.push('[suite] output markers were incomplete');
          }
        }
      } else {
        for (const runnerCase of cases) {
          const input = plugin.inputs.find((sample) => sample.id === runnerCase.inputId);
          const built = input && buildRunnableProgram(code, language, input.value, id);
          if (!built || !built.ok) {
            failures.push(
              `[${runnerCase.inputId}] ${built && !built.ok ? built.error : `${language} harness failed`}`,
            );
            continue;
          }
          const result = await runProgram(language, built.program.source, built.program.stdin);
          if (!result.ok || !runnerCaseOutputMatches(result.stdout, runnerCase)) {
            failures.push(
              `[${runnerCase.inputId}] ${result.ok ? `output ${truncate(result.stdout, 80)} does not match` : result.detail}`,
            );
          }
        }
      }
    }
    done += 1;
    if (done % 25 === 0) console.log(`… ${done}/${selected.length}`);
    return { id, caseCount: cases?.length ?? 0, failures } satisfies PortVerificationOutcome;
  });
  const failed = outcomes.filter((outcome) => outcome.failures.length > 0);
  for (const outcome of failed) {
    for (const failure of outcome.failures) console.error(`✗ ${outcome.id}: ${failure}`);
  }
  const verifiedCases = outcomes
    .filter((outcome) => outcome.failures.length === 0)
    .reduce((sum, outcome) => sum + outcome.caseCount, 0);
  console.log(
    `${language} verification: ${outcomes.length - failed.length}/${outcomes.length} problems, ${verifiedCases} cases passed`,
  );
  if (language === 'java' && refreshJavaSupport) {
    const selectedIds = new Set(outcomes.map((outcome) => outcome.id));
    const preserved = preserveVerified
      .filter((id) => !selectedIds.has(id))
      .map((id) => ({ id, caseCount: 0, failures: [] }) satisfies PortVerificationOutcome);
    writeJavaSupport([...preserved, ...outcomes]);
  }
  if (failed.length) process.exit(1);
}

async function main(): Promise<void> {
  const hidden = process.argv.includes('--hidden');
  if (process.argv.includes('--check')) return hidden ? hiddenCheckMode() : checkMode();
  if (process.argv.includes('--audit')) return auditMode();
  if (process.argv.includes('--refresh-java-support')) return verifyMode(null, 'java', true);
  if (process.argv.includes('--refresh-java-failures')) {
    const support = (await import('@/lib/run/javaRunnerSupport.generated')) as {
      JAVA_RUNNER_VERIFIED_PROBLEM_IDS: readonly string[];
      JAVA_RUNNER_UNSUPPORTED_CATEGORIES: Readonly<Record<string, readonly string[]>>;
    };
    return verifyMode(
      Object.keys(support.JAVA_RUNNER_UNSUPPORTED_CATEGORIES),
      'java',
      true,
      support.JAVA_RUNNER_VERIFIED_PROBLEM_IDS,
    );
  }
  if (process.argv.includes('--verify-java-all')) return verifyMode(null, 'java');
  const verifyJavaIds = parseIdList('--verify-java');
  if (verifyJavaIds) return verifyMode(verifyJavaIds, 'java');
  const verifyGoIds = parseIdList('--verify-go');
  if (verifyGoIds) return verifyMode(verifyGoIds, 'go');
  const verifyIds = parseIdList('--verify');
  if (verifyIds) return verifyMode(verifyIds, 'python');

  const only = parseIdList('--only');
  if (hidden) return hiddenMode(only);
  const plugins = (await allPlugins()).filter((plugin) => !only || only.includes(plugin.meta.id));
  if (!plugins.length) throw new Error('No matching plugins.');

  const generated = await loadExistingCases();
  const started = Date.now();
  let done = 0;
  const outcomes = await mapPool(plugins, CONCURRENCY, async (plugin) => {
    const outcome = await oracleForProblem(plugin, generated);
    done += 1;
    if (done % 25 === 0) console.log(`… ${done}/${plugins.length}`);
    return outcome;
  });

  const byStatus = new Map<ProblemStatus, ProblemOutcome[]>();
  for (const outcome of outcomes) {
    byStatus.set(outcome.status, [...(byStatus.get(outcome.status) ?? []), outcome]);
  }
  const accepted = byStatus.get('accepted') ?? [];

  const casesById: Record<string, RunnerCase[]> = only ? await loadExistingCases() : {};
  if (only) {
    // Drop a targeted problem's prior entry only on an explicit skip; a
    // failed-execution/disagreement may be a transient toolchain flake, so the
    // previously verified entry is retained rather than silently deleted.
    for (const outcome of outcomes) {
      if (outcome.status.startsWith('skipped-')) {
        delete casesById[outcome.id];
      } else if (outcome.status !== 'accepted' && casesById[outcome.id]) {
        console.warn(`! ${outcome.id}: ${outcome.status} — retained previously verified entry`);
      }
    }
  }
  for (const outcome of accepted) casesById[outcome.id] = outcome.cases!;
  writeModule(casesById);

  const seconds = Math.round((Date.now() - started) / 1000);
  console.log(
    `\n✓ wrote runnerCases.generated.ts (${Object.keys(casesById).length} problems, ${seconds}s)`,
  );
  const acceptedCases = accepted.reduce((sum, outcome) => sum + outcome.cases!.length, 0);
  console.log(
    [
      `accepted: ${accepted.length} (${acceptedCases} cases)`,
      `skipped-multivalid: ${(byStatus.get('skipped-multivalid') ?? []).length}`,
      `skipped-authored: ${(byStatus.get('skipped-authored') ?? []).length}`,
      `skipped-no-inputs: ${(byStatus.get('skipped-no-inputs') ?? []).length}`,
      `failed-execution: ${(byStatus.get('failed-execution') ?? []).length}`,
      `disagreement: ${(byStatus.get('disagreement') ?? []).length}`,
    ].join('\n'),
  );
  for (const status of ['skipped-multivalid', 'failed-execution', 'disagreement'] as const) {
    for (const outcome of byStatus.get(status) ?? []) {
      console.log(`  ${status} ${outcome.id}: ${outcome.detail}`);
    }
  }
}

await main();
