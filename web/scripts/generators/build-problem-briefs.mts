/**
 * Generates problem statements + written test cases for every plugin.
 * Run: `npm run build-problem-briefs`  (check: `--check`).
 */
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { emit, parseArgs } from '../lib/generated.mjs';
import type { Frame, ProblemPlugin, RunnerCase, SampleInput } from '@/core/types';
import { IMPORTED_DATA } from '@linear-anim/animations/src/imported/manifest';
import { PREP_DATA } from '@linear-anim/animations/src/imported/prepManifest';
import { PROBLEM_GISTS } from '@/content/gists';
import {
  composeTaskAsk,
  ensurePeriod,
  isPlaceholderAsk,
  secondFromSummary,
  titleToAsk,
} from './problem-brief-utils.mjs';
import { formatJsonDisplay } from '@/lib/utils/formatJsonDisplay';
import { extractBriefEquation, stripInlineMarkdownMarkers } from '@/content/problemBriefStructure';
import { assertValidRunnerCases } from '../runner-case-validation.mts';
import { loadRunnerCompatibilityPlugins } from '../runnerCompatibilityCorpus.mts';

function cleanText(value: string | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

function inputDisplayLabel(input: SampleInput<unknown>, pluginId: string): string {
  if (pluginId === 'prep-design-random-pick-index') {
    const value = input.value as { nums?: unknown; target?: unknown; draws?: unknown };
    if (
      Array.isArray(value.nums) &&
      typeof value.target === 'number' &&
      Array.isArray(value.draws)
    ) {
      return `${JSON.stringify(value.nums)} target=${value.target} draws=${JSON.stringify(value.draws)}`;
    }
  }
  if (pluginId === 'prep-design-find-servers-that-handled-most-number-of-requests') {
    const value = input.value as { k?: unknown; arrival?: unknown; load?: unknown };
    if (typeof value.k === 'number' && Array.isArray(value.arrival) && Array.isArray(value.load)) {
      return `k=${value.k}, arrival=${JSON.stringify(value.arrival)}, load=${JSON.stringify(value.load)}`;
    }
  }
  if (pluginId === 'prep-math-cinema-seat-allocation') {
    const value = input.value as { n?: unknown; reservedSeats?: unknown };
    if (typeof value.n === 'number' && Array.isArray(value.reservedSeats)) {
      return `n=${value.n}, reservedSeats=${JSON.stringify(value.reservedSeats)}`;
    }
  }
  if (pluginId === 'prep-trees-path-sum-to-k') {
    const value = input.value as { tree?: unknown; k?: unknown };
    if (Array.isArray(value.tree) && typeof value.k === 'number') {
      return `tree=${JSON.stringify(value.tree)}, k=${value.k}`;
    }
  }
  if (pluginId === 'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another') {
    const value = input.value as {
      tree?: unknown;
      startValue?: unknown;
      destValue?: unknown;
    };
    if (
      Array.isArray(value.tree) &&
      typeof value.startValue === 'number' &&
      typeof value.destValue === 'number'
    ) {
      return `tree=${JSON.stringify(value.tree)}, start=${value.startValue}, dest=${value.destValue}`;
    }
  }
  if (
    pluginId === 'prep-trees-nary-tree-diameter' ||
    pluginId === 'prep-trees-nary-tree-lowest-common-ancestor'
  ) {
    const value = input.value as { tree?: unknown; a?: unknown; b?: unknown };
    if (Array.isArray(value.tree)) {
      const targets =
        typeof value.a === 'number' && typeof value.b === 'number'
          ? `, a=${value.a}, b=${value.b}`
          : '';
      return `tree=${JSON.stringify(value.tree)}${targets} (binary-indexed slots: child indices 2i+1 and 2i+2)`;
    }
  }
  if (pluginId === 'prep-trees-lowest-common-ancestor-of-a-binary-tree') {
    const value = input.value as { tree?: unknown; p?: unknown; q?: unknown };
    const { tree, p, q } = value;
    if (
      Array.isArray(tree) &&
      typeof p === 'number' &&
      typeof q === 'number' &&
      tree[p] != null &&
      tree[q] != null
    ) {
      return `tree=${JSON.stringify(tree)}, p=${tree[p]}, q=${tree[q]}`;
    }
  }
  // Trim only: an authored label can carry meaningful inner spacing (a board
  // row of blank cells), which whitespace collapsing would silently rewrite.
  const label = input.label.trim();
  if (label.startsWith('[') || label.includes('=')) return label;
  return formatJsonDisplay(input.value);
}

const outDir = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'src',
  'content',
  '_generated',
);

interface BriefCase {
  label: string;
  input: string;
  /** Learner-facing verdict label, never an executable runner expectation. */
  output?: string;
  note?: string;
}

const ADDITIONAL_RANDOM_CASES: Readonly<Record<string, BriefCase>> = {
  'prep-design-random-pick-index': {
    label: 'Example 2',
    input: '[4,9,4,4] target=4 draws=[0,1,0]',
    output: 'index 3',
    note: 'The first match at index 0 stays after index 2, then the draw at index 3 replaces it. Each of indices 0, 2, and 3 is equally likely across random runs.',
  },
  'prep-design-random-pick-with-weight': {
    label: 'Example 2',
    input: 'weights=[2,5,3], tickets=[1,2,3,7,8,10]',
    output: '[0, 0, 1, 1, 2, 2]',
    note: 'Prefix totals [2,7,10] assign tickets 1–2 to index 0, 3–7 to index 1, and 8–10 to index 2; the six test tickets yield [0,0,1,1,2,2].',
  },
};

interface BriefEntry {
  statements: [string, string];
  pattern?: string;
  recipe?: string;
  equation?: string;
  cases: BriefCase[];
  runnerCases?: RunnerCase[];
}

const prepById = new Map(PREP_DATA.map((p) => [p.id, p]));
const importedById = new Map(IMPORTED_DATA.map((p) => [p.id, p]));

const PROBLEM_GUIDANCE: Readonly<
  Record<string, { pattern?: string; recipe?: string; ask?: string; insight?: string }>
> = {
  'union-find': {
    pattern: 'Kruskal minimum spanning tree with disjoint sets',
    recipe: 'sort edges by weight; find both roots; union different sets; stop after V − 1 edges',
    insight:
      'Sort edges by weight. Add an edge only when it joins two different sets; skip edges that would create a cycle.',
  },
  'tree-traversals': {
    pattern: 'Depth-first and breadth-first tree traversal',
    recipe: 'choose the visit order; recurse with a base case or drain a queue level by level',
    insight:
      'Depth-first order is defined by when a node is visited relative to its children, while breadth-first order follows queue levels.',
  },
  trie: {
    pattern: 'Prefix tree',
    recipe:
      'walk one edge per character; create missing nodes on insert; mark and check word endings',
    insight:
      'Words share prefix paths, so a terminal marker must distinguish a complete word from a prefix.',
  },
  'binary-search': {
    pattern: 'Iterative binary search',
    recipe:
      'keep a closed sorted window; compare mid; discard the impossible half; stop when lo > hi',
    insight:
      'Compare the middle value with the target, then discard the half that cannot contain it.',
  },
  'binary-search-recursive': {
    ask: 'Return the index of a target in a sorted array using recursive binary search, or −1 when it is absent.',
    pattern: 'Recursive binary search',
    recipe: 'base case lo > hi; compare mid; recurse only into the half that can contain target',
  },
  'two-sum-sorted': {
    pattern: 'Opposing two pointers',
    recipe:
      'start at both ends; move left rightward when the sum is small; move right leftward when large',
    insight:
      'Sorted order proves which pointer can move: raise a small sum from the left or lower a large sum from the right.',
  },
  'max-subarray-sum-k': {
    ask: 'Return the maximum sum among all contiguous windows of exactly k elements.',
    pattern: 'Fixed-size sliding window',
    recipe:
      'sum the first k values; add the entering value; subtract the leaving value; track the maximum',
  },
  'longest-substring': {
    ask: 'Return the length of the longest substring that contains no repeated character.',
    pattern: 'Variable-size sliding window',
    recipe:
      'expand right; move left past repeated characters; update last-seen positions; track the longest window',
  },
  'reverse-linked-list': {
    pattern: 'In-place pointer reversal',
    recipe:
      'save next; point current to previous; advance previous and current; return the old tail',
    insight:
      'Maintain previous as the fully reversed prefix and current as the first node of the unprocessed suffix.',
  },
  'linked-list-cycle': {
    pattern: 'Floyd fast and slow pointers',
    recipe:
      'move slow by one and fast by two; meeting means a cycle; fast reaching null means no cycle',
  },
  'bubble-sort': {
    pattern: 'Adjacent-swap sorting',
    recipe:
      'scan adjacent pairs; swap inversions; shrink the unsorted prefix as the sorted suffix grows; stop after a swap-free pass',
    insight:
      'After each full pass, the largest remaining value is fixed at the end of the unsorted range.',
  },
  'selection-sort': {
    ask: 'Sort the array in ascending order by repeatedly selecting the smallest remaining value.',
    pattern: 'Selection sort',
    recipe:
      'find the minimum in the unsorted suffix; swap it into the next prefix position; repeat',
  },
  'insertion-sort': {
    ask: 'Sort the array in ascending order by inserting each value into its sorted prefix.',
    pattern: 'Insertion sort',
    recipe:
      'take the next key; shift larger prefix values right; place the key into the opened gap',
  },
  'quick-sort': {
    ask: 'Sort the array in ascending order with partition-based quicksort.',
    pattern: 'Lomuto partition quicksort',
    recipe:
      'choose the tail pivot; partition smaller values left; seat the pivot; process both remaining ranges',
  },
  'merge-sort': {
    ask: 'Sort the array in ascending order by merging successively larger sorted runs.',
    pattern: 'Bottom-up merge sort',
    recipe:
      'treat each value as a run; merge neighboring runs; double the run width after each pass',
  },
  'heap-sort': {
    ask: 'Sort the array in ascending order in place using a max heap.',
    pattern: 'In-place max-heap sort',
    recipe:
      'heapify the array; swap the root with the unsorted tail; shrink; sift the new root down',
  },
  'heap-operations': {
    pattern: 'Binary min-heap',
    recipe:
      'append then sift up on insert; replace the root with the tail then sift down on extract',
    insight:
      'The array parent-child rule localizes every repair to one ancestor path when sifting up or down.',
  },
  'n-queens': {
    pattern: 'Choose, explore, and unchoose backtracking',
    recipe:
      'place one queen per row; reject used columns and diagonals; recurse; undo failed placements',
  },
  'interval-scheduling': {
    ask: 'Return a largest set of pairwise non-overlapping intervals (shared endpoints allowed), sorted by end then start.',
    pattern: 'Earliest-finish-time greedy selection',
    recipe:
      'sort by end, then start; accept an interval whose start reaches the last end; update the last end',
  },
  'imp-0-07-shortest-distance-from-all-buildings': {
    ask: 'Return the minimum total grid distance from one empty cell to every building, or −1 when no such cell exists.',
    pattern: 'Repeated breadth-first search with distance accumulation',
  },
  'imp-5-swim-in-rising-water': {
    ask: 'Return the earliest water level at which a path can reach the bottom-right cell.',
    pattern: 'Minimax Dijkstra traversal',
  },
  'imp-6-find-shortest-path-with-dijkstra-s': {
    ask: 'Compute shortest paths from the source through a graph whose edge weights are nonnegative.',
    pattern: 'Dijkstra shortest-path relaxation',
  },
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati': {
    ask: 'Return the fewest grid steps from the top-left to the bottom-right while eliminating at most k obstacles.',
    pattern: 'Breadth-first search over position and remaining eliminations',
  },
  'imp-12-shortest-path-in-binary-matrix': {
    ask: 'Return the length of the shortest clear eight-direction path across the binary matrix, or −1 when blocked.',
    pattern: 'Eight-direction breadth-first search',
  },
  'imp-24-number-of-islands': {
    ask: 'Count the connected components of land cells in the binary grid.',
    pattern: 'Grid flood fill',
  },
  'imp-44-word-search': {
    ask: 'Determine whether the word can be traced through adjacent board cells without reusing a cell.',
    pattern: 'Backtracking grid search',
  },
  'imp-45-word-search-ii': {
    ask: 'Return every dictionary word that can be traced through adjacent board cells without reusing a cell.',
    pattern: 'Trie-guided grid backtracking',
  },
  'imp-55-leftmost-column-with-at-least-a-one': {
    ask: 'Return the leftmost column containing a 1 in the row-sorted binary matrix, or −1 when none exists.',
    pattern: 'Top-right staircase elimination',
  },
  'imp-56-squares-of-a-sorted-array': {
    ask: 'Square every value and return the results in nondecreasing order.',
    pattern: 'Opposing two pointers by absolute value',
  },
  'imp-61-edit-distance': {
    ask: 'Return the minimum insertions, deletions, and replacements needed to transform one string into the other.',
    pattern: 'Two-dimensional edit-distance dynamic programming',
  },
  'imp-65-longest-common-subsequence': {
    ask: 'Return the length of the longest subsequence shared by both strings.',
    pattern: 'Two-dimensional subsequence dynamic programming',
  },
  'imp-67-longest-palindromic-subsequence': {
    ask: 'Return the length of the longest palindromic subsequence in the string.',
    pattern: 'Interval dynamic programming',
  },
  'imp-71-maximal-square': {
    ask: 'Return the area of the largest all-1 square in the binary matrix.',
    pattern: 'Square-side dynamic programming',
  },
  'imp-73-maximum-number-of-points-with-cost': {
    ask: 'Return the maximum points collected across matrix rows after paying the column-movement cost.',
    pattern: 'Row dynamic programming with directional maxima',
  },
  'imp-74-minimum-path-sum': {
    ask: 'Return the minimum sum along a path from the top-left to the bottom-right using only right and down moves.',
    pattern: 'Grid path dynamic programming',
  },
  'imp-75-minimum-deletions-to-make-string-balanced': {
    ask: 'Return the fewest deletions needed so no a appears after any b.',
    pattern: 'Prefix-count dynamic programming',
  },
  'imp-76-distinct-subsequences': {
    ask: 'Count how many distinct subsequences of the source equal the target string.',
    pattern: 'Subsequence-count dynamic programming',
    insight:
      'Track how many prefixes of the source form each prefix of the target. When characters match, add the ways from the previous prefixes.',
  },
  'imp-78-decode-ways': {
    ask: 'Count the valid ways to decode the digit string using the mapping 1 through 26.',
    pattern: 'Rolling one-dimensional dynamic programming',
  },
  'imp-81-range-sum-query-2d-immutable': {
    ask: 'Preprocess the immutable matrix and return each requested rectangular range sum.',
    pattern: 'Two-dimensional prefix sums',
  },
  'imp-82-regular-expression-matching': {
    ask: 'Determine whether the entire string matches a pattern containing dot and star operators.',
    pattern: 'Memoized string-and-pattern state search',
    insight:
      'Match suffixes of the text and pattern. A star can skip its preceding token or consume one matching character.',
  },
  'imp-83-sentence-screen-fitting': {
    ask: 'Return how many complete repetitions of the sentence fit on the screen without splitting words.',
    pattern: 'Circular sentence offset simulation',
  },
  'imp-85-valid-palindrome-iii': {
    ask: 'Determine whether deleting at most k characters can make the string a palindrome.',
    pattern: 'Longest-palindromic-subsequence dynamic programming',
  },
  'prep-design-read-n-characters-given-read4-ii-call-multiple-times': {
    ask: 'Implement Read(n) on top of read4 while preserving unread buffered characters across calls.',
    insight:
      'Drain the saved four-character buffer before refilling it, and retain any unused characters for the next Read call.',
    pattern: 'Persistent read4 buffer',
    recipe: 'drain leftovers; call read4 only when empty; copy up to n; preserve the unread suffix',
  },
  'prep-math-powx-n': {
    pattern: 'Binary exponentiation',
    recipe:
      'invert for a negative exponent; multiply on set bits; square the base; halve the exponent',
  },
  'prep-stacks-queues-simplify-path': {
    pattern: 'Canonical path stack',
  },
  'prep-database-department-top-three-salaries': {
    pattern: 'Dense rank per department after grouping',
  },
  'imp-69-longest-valid-parentheses': {
    pattern: 'Index stack with sentinel',
  },
  'prep-math-basic-calculator-ii': {
    ask: 'Evaluate a string arithmetic expression that uses +, −, ×, and ÷, with no parentheses.',
    pattern: 'Operator-precedence stack scan',
  },
  'prep-design-amount-of-new-area-painted-each-day': {
    pattern: 'Jump array: hop over old paint and repoint to the day end',
  },
  'prep-design-design-in-memory-file-system': {
    pattern: 'Path trie with file payloads',
  },
  'prep-design-design-parking-system': {
    pattern: 'Fixed-capacity counters',
  },
  'prep-design-design-tic-tac-toe': {
    pattern: 'Row, column, and diagonal counters',
  },
  'prep-design-detect-squares': {
    pattern: 'Point-frequency map with diagonal enumeration',
  },
  'prep-design-dot-product-of-two-sparse-vectors': {
    pattern: 'Two-pointer merge of nonzero index-value pairs',
  },
  'prep-design-exclusive-time-of-functions': {
    pattern: 'Call stack with previous-timestamp accounting',
  },
  'prep-design-design-an-expression-tree-with-evaluate-function': {
    pattern: 'Postfix stack to expression tree',
  },
  'prep-design-find-median-from-data-stream': {
    pattern: 'Balanced max-heap and min-heap',
  },
  'prep-design-guess-the-word': {
    pattern: 'Minimax guess, then filter candidates by positional match count',
  },
  'prep-design-insert-delete-getrandom-o1': {
    pattern: 'Array plus value-to-index map',
  },
  'prep-design-logger-rate-limiter': {
    pattern: 'Last-printed timestamp map',
  },
  'prep-design-my-calendar-i': {
    pattern: 'Linear interval-overlap scan',
  },
  'prep-design-random-pick-index': {
    pattern: 'One-pass reservoir sampling over matching indices',
  },
  'prep-design-random-pick-with-weight': {
    pattern: 'Prefix sums plus binary search',
  },
  'prep-design-range-module': {
    pattern: 'Sorted disjoint interval set',
  },
  'prep-design-rle-iterator': {
    pattern: 'Stateful run cursor',
  },
  'prep-design-sequentially-ordinal-rank-tracker': {
    pattern: 'Two heaps around the current ordinal rank',
  },
  'prep-design-snapshot-array': {
    pattern: 'Per-index version history with binary search',
  },
  'prep-design-stock-price-fluctuation': {
    pattern: 'Timestamp map plus lazy min-heap and max-heap',
  },
  'prep-math-k-closest-points-to-origin': {
    pattern: 'Sort by squared Euclidean distance',
  },
  'prep-math-maximum-split-of-positive-even-integers': {
    pattern: 'Greedy distinct-even construction',
  },
  'prep-matrices-diagonal-traverse': {
    pattern: 'Direction-switching matrix simulation',
  },
  'prep-strings-custom-sort-string': {
    pattern: 'Frequency counting in custom-order pass',
  },
  'prep-strings-minimum-add-to-make-parentheses-valid': {
    pattern: 'Running balance with unmatched-close counter',
  },
  'prep-strings-run-length-encoding': {
    pattern: 'Run-length encoding scan',
  },
  'prep-linked-lists-insert-into-a-sorted-circular-linked-list': {
    pattern: 'Circular-list boundary scan',
    insight:
      'Insert in a normal sorted gap, across the maximum-to-minimum seam, or after a full loop',
    recipe:
      'find a normal sorted gap or the maximum-to-minimum wraparound; link the new node between prev and curr; after a full cycle, insert beside any node',
  },
  'prep-linked-lists-reverse-nodes-in-k-group': {
    pattern: 'Fixed-group pointer reversal',
    insight:
      'Use a dummy head to reverse each complete group, reconnect both boundaries, and leave a short tail untouched',
    recipe:
      'find the kth node; reverse the complete group; reconnect the previous tail and next group; stop when fewer than k nodes remain',
  },
  'prep-prefix-sum-continuous-subarray-sum': {
    pattern: 'Prefix-remainder first-index map',
    recipe:
      'seed remainder 0 at index −1; normalize each running remainder; store only its first index; return true when it recurs at least two positions later',
  },
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations': {
    pattern: 'Greedy largest-gain reductions',
    recipe:
      'check length feasibility; compute the sum gap; collect every element’s maximum possible gain; consume gains from largest to smallest until the gap closes',
  },
  'prep-stacks-queues-basic-calculator': {
    ask: 'Evaluate a string arithmetic expression that uses +, −, parentheses, and spaces.',
    pattern: 'Sign stack for nested expressions',
    recipe:
      'scan each whole number with its pending sign; combine unary signs before a number or group; on an opening parenthesis save the outer result and sign; on closing, collapse the inner result; ignore spaces',
  },
  'prep-stacks-queues-decode-string': {
    pattern: 'Nested count-and-prefix stacks',
    recipe:
      'accumulate the repeat count; on an opening bracket save the count and prefix; on closing, expand the inner text and append it to the restored prefix',
  },
  'prep-trees-binary-tree-maximum-path-sum': {
    pattern: 'Postorder one-side gain',
    recipe:
      'return the node value plus its best nonnegative child gain; update a global maximum with both child gains through the node',
  },
  'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another': {
    pattern: 'Root paths with common-prefix removal',
    recipe:
      'find root-to-start and root-to-destination paths; remove their common prefix; emit U for the remaining start path, then append the destination suffix',
  },
  'imp-4-floyd-city-of-blinding-lights': {
    insight:
      'Allow each city as an intermediate stop, and keep the shorter of the current route and the route through that city.',
  },
  'imp-60-coin-change-ii': {
    insight:
      'Start with one way to make zero. For each coin, add the ways to make the remaining amount so each combination is counted once.',
  },
  'imp-66-longest-increasing-subsequence': {
    insight:
      'For each subsequence length, keep the smallest possible tail. Use binary search to update the right tail as each value arrives.',
  },
  'imp-77-unique-paths': {
    insight:
      'Each grid cell inherits paths from above and left. Update one row of path counts in place.',
  },
  'prep-hash-maps-sort-pairs': {
    insight:
      'Map each origin to its destination. Start from the origin that is never a destination, then follow the links.',
  },
  'prep-math-count-set-bits-in-number': {
    insight:
      'Repeatedly clear the lowest set bit with n & (n − 1), counting each clear until the number reaches zero.',
  },
  'prep-math-hamming-distance': {
    insight:
      'XOR marks the bit positions where the two numbers differ. Count the set bits in that result.',
  },
  'prep-math-power-two': {
    insight:
      'A positive power of two has exactly one set bit. Clearing that bit with n & (n − 1) leaves zero.',
  },
  'prep-strings-is-palindrome': {
    insight:
      'Move pointers inward, skip non-alphanumeric characters, and compare the remaining characters without case.',
  },
  'prep-strings-rotate-string': {
    insight: 'A rotation of s appears as a substring of s + s with the same length as s.',
  },
  'prep-strings-word-break': {
    insight:
      'Mark a prefix reachable when an earlier reachable prefix is followed by a dictionary word.',
  },
};

const CASE_OUTPUT_GUIDANCE: Readonly<Record<string, readonly unknown[]>> = {
  'two-sum-sorted': [
    [1, 2],
    [3, 4],
  ],
  'bubble-sort': [
    [1, 2, 3, 5, 8, 9],
    [3, 4, 5, 6, 7],
  ],
  'selection-sort': [
    [1, 2, 3, 5, 8, 9],
    [3, 4, 5, 6, 7],
  ],
  'insertion-sort': [
    [1, 2, 3, 5, 8, 9],
    [3, 4, 5, 6, 7],
  ],
  'merge-sort': [
    [1, 2, 3, 5, 8, 9],
    [2, 3, 4, 5, 6, 7, 8],
  ],
  'quick-sort': [
    [1, 2, 3, 5, 7, 8, 9],
    [2, 3, 4, 5, 6, 7],
  ],
  'heap-sort': [
    [1, 2, 3, 5, 8, 9],
    [2, 3, 4, 5, 6, 7, 8],
  ],
  'prep-strings-word-break': [true, true],
  'reverse-linked-list': [
    [5, 4, 3, 2, 1],
    [4, 9, 1, 7],
  ],
  'validate-parentheses-core': [true, false],
  'valid-palindrome-core': [true, false],
  trie: [true, true],
  'heap-operations': [
    [1, 3],
    [2, 1],
  ],
  'n-queens': [
    [1, 3, 0, 2],
    [1, 3, 5, 0, 2, 4],
  ],
  'binary-search': [5, -1],
  'binary-search-recursive': [5, -1],
  'imp-44-word-search': [true, false],
  'imp-82-regular-expression-matching': [true, true],
  'prep-math-is-palindromic-number': [true, false],
  'prep-streams-io-check-palindrome-in-stream': [true, false],
  'prep-stacks-queues-validate-parentheses': [true, false],
  'prep-strings-is-palindrome': [true, false],
  'prep-trees-is-complete': [true, false],
  'prep-design-design-in-memory-file-system': [[['c'], 'hello world'], [['readme']]],
  'prep-design-detect-squares': [1, 1],
  'prep-design-dictionary-and-spell': [[true, false, ['car', 'card', 'cat']], [['car', 'cat']]],
  'prep-design-guess-the-word': [
    { word: 'acckzz', guesses: 1 },
    { word: 'abcczz', guesses: 2 },
  ],
  'prep-design-random-pick-with-weight': [
    [0, 1],
    [0, 0, 1, 1, 2, 2],
  ],
  'prep-design-read-n-characters-given-read4-ii-call-multiple-times': [
    [
      { count: 1, text: 'a' },
      { count: 2, text: 'bc' },
      { count: 0, text: '' },
    ],
    [
      { count: 3, text: 'abc' },
      { count: 1, text: 'd' },
    ],
  ],
  'prep-design-rle-iterator': [
    [2, 1],
    [8, 8, 5],
  ],
  'prep-design-sequentially-ordinal-rank-tracker': [['alameda', 'branta'], ['aurora']],
  'prep-design-stock-price-fluctuation': [[10, 5, 5], { current: 5, max: 5, min: 3 }],
};

function isPlaceholderLine(value: string | undefined): boolean {
  const text = cleanText(value);
  return /^(?:read the setup|see\b.*\bpattern\.?$)/i.test(text);
}

function acquiredInsight(value: string | undefined): string {
  const text = cleanText(value);
  if (!text) return '';
  const dash = text.lastIndexOf('—');
  const decoded = dash >= 0 ? text.slice(dash + 1).trim() : text;
  return decoded.length >= 12 ? ensurePeriod(decoded) : '';
}

function recallKey(value: string | undefined): string {
  return cleanText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function hasUnbalancedDelimiters(value: string): boolean {
  const stack: string[] = [];
  const matching: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  for (const char of value) {
    if (char === '(' || char === '[' || char === '{') {
      stack.push(char);
    } else if (matching[char]) {
      if (stack.pop() !== matching[char]) return true;
    }
  }
  return stack.length > 0;
}

function prepRecipe(prep: (typeof PREP_DATA)[number] | undefined): string {
  if (!prep) return '';
  const recall = cleanText(prep.memorize);
  const titleOnly =
    recallKey(recall) === recallKey(prep.title) || recallKey(recall) === recallKey(prep.slug);
  const structurallyIncomplete = /[:([{]\s*$/.test(recall) || hasUnbalancedDelimiters(recall);
  if (titleOnly || structurallyIncomplete || !recall) {
    return acquiredInsight(prep.acquired).replace(/\.$/, '');
  }
  return recall;
}

function gistForPlugin(
  id: string,
  meta: { title: string; summary: string; tags: string[] },
): string {
  const curated = PROBLEM_GISTS[id];
  if (curated) return ensurePeriod(cleanText(curated));

  const sentence =
    cleanText(meta.summary)
      .match(/^.*?[.!?](\s|$)/)?.[0]
      ?.trim()
      .replace(/[.!?]+$/, '') ?? '';
  if (sentence.split(/\s+/).length >= 5 && sentence.length <= 120) {
    return `${sentence}.`;
  }

  return ensurePeriod(`Solve “${meta.title}” for the given input`);
}

function insightForPlugin(
  meta: { summary: string },
  first: string,
  prep?: (typeof PREP_DATA)[number],
  imported?: (typeof IMPORTED_DATA)[number],
): string {
  const distinct = (value: string | undefined): string | undefined => {
    const cleaned = cleanText(value);
    if (!cleaned || recallKey(cleaned) === recallKey(first)) return undefined;
    return ensurePeriod(cleaned);
  };
  if (prep?.visual && !isPlaceholderLine(prep.visual)) {
    const visual = distinct(prep.visual);
    if (visual) return visual;
  }
  if (imported?.visual) {
    const visual = distinct(imported.visual);
    if (visual) return visual;
  }
  const acquired = distinct(acquiredInsight(prep?.acquired));
  if (acquired) return acquired;
  const fromSummary = secondFromSummary(meta.summary, first);
  if (fromSummary) return fromSummary;
  if (prep?.pattern) {
    const pattern = distinct(`Core pattern: ${prep.pattern}`);
    if (pattern) return pattern;
  }
  if (prep?.memorize) {
    const memorize = distinct(prep.memorize);
    if (memorize) return memorize;
  }
  return 'Walk a sample in the Run stage to see how state evolves.';
}

function askForPlugin(
  id: string,
  meta: { title: string; summary: string; tags: string[] },
): string {
  const gist = PROBLEM_GISTS[id];
  if (gist && !isPlaceholderLine(gist) && !isPlaceholderAsk(gist, id, meta.title)) {
    return ensurePeriod(cleanText(gist));
  }
  const prep = prepById.get(id);
  if (prep) {
    const storedAsk = cleanText(prep.ask);
    if (storedAsk && !isPlaceholderAsk(storedAsk, prep.slug, prep.title)) {
      return ensurePeriod(storedAsk);
    }
    const composed = composeTaskAsk(meta.title, meta.summary, prep.visual);
    if (composed) return composed;
    return titleToAsk(prep.title, prep.slug);
  }
  return ensurePeriod(gistForPlugin(id, meta));
}

function caseDisplayOutput(
  plugin: ProblemPlugin<any, any>,
  frames: readonly Frame<any>[] | null,
  index: number,
): string | undefined {
  const authored = CASE_OUTPUT_GUIDANCE[plugin.meta.id];
  if (authored && index < authored.length) return formatJsonDisplay(authored[index]);
  if (!frames?.length) return undefined;
  try {
    const verdict = plugin.verdict?.(frames as Frame<any>[]);
    if (!verdict?.label) return undefined;
    const output = verdict.label.replace(/^→\s*/, '').trim();
    return output || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Keep whole sentences up to `limit`; a single over-long sentence is cut at a
 * word boundary. Output descriptions sit inside a small card, so a runaway
 * caption would push the value out of view.
 */
function clampSentences(text: string, limit = 190): string {
  const clean = cleanText(text);
  if (clean.length <= limit) return clean;
  const sentences = clean.match(/[^.!?]+[.!?]*/g) ?? [clean];
  let out = '';
  for (const sentence of sentences) {
    const next = (out + sentence).trimEnd();
    if (next.length > limit) break;
    out = next;
  }
  if (out.length >= 40) return out;
  const words = clean.slice(0, limit).split(' ');
  words.pop();
  return `${words.join(' ').replace(/[,;:—-]$/, '')}…`;
}

/**
 * Plain-language description of what the run produced. The animation's closing
 * caption already explains *why* the answer is the answer, so it is the honest
 * source; an authored input hint outranks it.
 */
function caseOutputNote(
  input: SampleInput<any>,
  frames: readonly Frame<any>[] | null,
): string | undefined {
  const hint = cleanText(input.hint);
  if (hint) return ensurePeriod(hint);
  // Several timelines close on a bare "Done." curtain frame; the substance sits
  // on the last step that actually did something, so scan backwards past it.
  for (let i = (frames?.length ?? 0) - 1; i >= 0; i--) {
    const caption = cleanText(frames?.[i]?.move.caption);
    if (caption.length >= 16 && !/^(?:done|complete|finished)[.!]?$/i.test(caption)) {
      return ensurePeriod(clampSentences(caption));
    }
  }
  const note = cleanText(frames?.at(-1)?.move.note);
  // A bare state stamp ("best 12", "sorted ✓") is the output, not a description.
  if (note.length >= 24 && note.includes(' ')) return ensurePeriod(clampSentences(note));
  return undefined;
}

function casesForPlugin(plugin: ProblemPlugin<any, any>): BriefCase[] {
  const cases = plugin.inputs.slice(0, 2).map((input, i) => {
    let frames: Frame<any>[] | null = null;
    try {
      frames = plugin.record(input.value);
    } catch {
      frames = null;
    }
    const output = caseDisplayOutput(plugin, frames, i);
    const note = stripInlineMarkdownMarkers(caseOutputNote(input, frames) ?? '');
    return {
      label: `Example ${i + 1}`,
      input: inputDisplayLabel(input, plugin.meta.id),
      ...(output ? { output } : {}),
      ...(note ? { note } : {}),
    };
  });
  if (cases.length < 2 && ADDITIONAL_RANDOM_CASES[plugin.meta.id]) {
    cases.push(ADDITIONAL_RANDOM_CASES[plugin.meta.id]!);
  }
  return cases;
}

function briefForPlugin(plugin: ProblemPlugin<any, any>): BriefEntry {
  const id = plugin.meta.id;
  const prep = prepById.get(id);
  const imported = importedById.get(id);
  const guidance = PROBLEM_GUIDANCE[id];
  const meta = {
    title: plugin.meta.title,
    summary: plugin.meta.summary,
    tags: plugin.meta.tags,
  };
  // A reviewed statement (PROBLEM_GISTS) is the canonical ask; the older
  // guidance asks only fill in for a problem that has none.
  const first =
    PROBLEM_GISTS[id] || !guidance?.ask ? askForPlugin(id, meta) : ensurePeriod(guidance.ask);
  const second = stripInlineMarkdownMarkers(
    guidance?.insight
      ? ensurePeriod(guidance.insight)
      : insightForPlugin(meta, first, prep, imported),
  );
  const pattern = cleanText(guidance?.pattern ?? prep?.pattern ?? imported?.pattern);
  const prepRecall = prepRecipe(prep);
  const rawRecipe = cleanText(
    guidance?.recipe ??
      (prepRecall || undefined) ??
      (imported?.visual ? `${imported.pattern}; ${imported.visual}` : undefined),
  );
  const recipe =
    rawRecipe &&
    ![first, second].some((line) => cleanText(line).toLowerCase() === rawRecipe.toLowerCase())
      ? rawRecipe
      : '';
  const equation = extractBriefEquation(recipe, second, first);
  // An output description that only echoes the brief teaches nothing twice.
  const statementKeys = new Set([recallKey(first), recallKey(second)]);
  const cases = casesForPlugin(plugin).map(({ note, ...rest }) =>
    note && !statementKeys.has(recallKey(note)) ? { ...rest, note } : rest,
  );
  return {
    statements: [first, second],
    ...(pattern ? { pattern } : {}),
    ...(recipe ? { recipe } : {}),
    ...(equation ? { equation } : {}),
    cases,
    ...(plugin.runnerCases?.length ? { runnerCases: plugin.runnerCases } : {}),
  };
}

const briefs: Record<string, BriefEntry> = {};
const seen = new Set<string>();

// Examples replay simulator inputs, so the sync scene-only plugin lists would
// brief every imported/prep problem with its placeholder concept/scene input.
for (const plugin of await loadRunnerCompatibilityPlugins()) {
  const id = plugin.meta.id;
  if (seen.has(id)) continue;
  seen.add(id);
  assertValidRunnerCases(
    id,
    plugin.inputs.map((input) => input.id),
    plugin.runnerCases,
  );
  briefs[id] = briefForPlugin(plugin);
}

const BANNER =
  '// AUTO-GENERATED by scripts/build-problem-briefs.mts — do not edit by hand.\n' +
  '// Run `npm run build-problem-briefs` after changing plugins, prep data, or gists.\n' +
  '// Output: src/content/_generated/problemBriefs.ts\n';

const outFile =
  BANNER +
  `import type { RunnerCase } from '@/core/types';\n\n` +
  `export interface GeneratedProblemBriefCase {\n` +
  `  label: string;\n  input: string;\n  /** Learner-facing visual verdict, never a runner expectation. */\n  output?: string;\n  /** Plain-language description of that output, shown under it. */\n  note?: string;\n}\n\n` +
  `export interface GeneratedProblemBrief {\n` +
  `  statements: [string, string];\n  pattern?: string;\n  recipe?: string;\n  equation?: string;\n  cases: GeneratedProblemBriefCase[];\n  runnerCases?: RunnerCase[];\n}\n\n` +
  `export const GENERATED_PROBLEM_BRIEFS: Record<string, GeneratedProblemBrief> = ${JSON.stringify(briefs, null, 2)};\n`;

const target = join(outDir, 'problemBriefs.ts');
const { check } = parseArgs(process.argv.slice(2), ['--check']);
const report = check
  ? `✓ problem briefs up to date (${Object.keys(briefs).length} plugins).`
  : `✓ wrote problemBriefs.ts (${Object.keys(briefs).length} plugins).`;

emit([[target, outFile]], {
  check,
  runCommand: 'build-problem-briefs',
  summary: (written) => (check || written ? report : null),
});
