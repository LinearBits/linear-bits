/**
 * Problem families — hand-curated runs of problems that share one core idea,
 * listed in the order a learner should meet them. The Library's Recommended
 * order keeps each family together, so 3Sum sits right behind Two Sum II even
 * though they live in different chapters.
 *
 * Ids are plugin ids (see src/plugins/_generated/pluginMeta.ts); a problem
 * belongs to at most one family. problemFamilies.test.ts holds both rules.
 */
import { canonicalItemId } from '@/lib/content/itemAliases';
import type { Item } from './types';

export interface ProblemFamily {
  id: string;
  title: string;
  ids: readonly string[];
}

export const PROBLEM_FAMILIES: readonly ProblemFamily[] = [
  {
    id: 'pair-sum',
    title: 'Two Sum & k-Sum',
    ids: ['prep-arrays-two-sum', 'two-sum-sorted', 'prep-sorting-3sum'],
  },
  {
    id: 'prefix-sum',
    title: 'Prefix sums',
    ids: [
      'prep-arrays-self-exclude-product',
      'prep-prefix-sum-subarray-sum-equals-k',
      'prep-prefix-sum-continuous-subarray-sum',
      'prep-trees-path-sum-to-k',
      'imp-81-range-sum-query-2d-immutable',
      'prep-prefix-sum-array-manipulation',
    ],
  },
  {
    id: 'two-pointers-in-place',
    title: 'Two pointers in place',
    ids: [
      'prep-arrays-reverse-array',
      'prep-arrays-move-all-zeros-to-end',
      'prep-arrays-remove-duplicates-in-place',
      'imp-56-squares-of-a-sorted-array',
      'prep-arrays-find-intersection-of-two-sorted',
      'prep-arrays-merge-two-sorted-arrays',
    ],
  },
  {
    id: 'water',
    title: 'Water between walls',
    ids: [
      'prep-arrays-trap-most-water',
      'prep-arrays-trap-rain-water',
      'prep-stacks-queues-trapping-rain-water',
    ],
  },
  {
    id: 'histogram',
    title: 'Largest rectangle',
    ids: [
      'prep-arrays-max-rectangle-in-histogram',
      'imp-71-maximal-square',
      'imp-70-maximal-rectangle',
    ],
  },
  {
    id: 'fixed-window',
    title: 'Fixed sliding window',
    ids: [
      'prep-arrays-max-sum-of-subarray-size-k',
      'max-subarray-sum-k',
      'prep-stacks-queues-find-moving-average-in-sliding',
    ],
  },
  {
    id: 'variable-window',
    title: 'Growing and shrinking windows',
    ids: [
      'prep-strings-longest-substring-with-unique',
      'longest-substring',
      'prep-strings-shortest-subarray-contains-all',
      'prep-strings-find-anagram-substring-indices',
      'prep-strings-min-window-substring',
      'prep-sliding-window-minimum-window-substring',
      'prep-math-maximum-number-of-visible-points',
    ],
  },
  {
    id: 'monotonic',
    title: 'Monotonic stacks and deques',
    ids: [
      'prep-stacks-queues-implement-stack-with-min',
      'prep-stacks-queues-implement-queue-with-max',
      'prep-stacks-queues-find-max-in-sliding-window',
      'prep-stacks-queues-buildings-with-an-ocean-view',
      'prep-sorting-max-chunks-to-make-sorted-ii',
    ],
  },
  {
    id: 'rotate',
    title: 'Rotations',
    ids: [
      'prep-arrays-rotate-array',
      'prep-strings-rotate-string',
      'prep-matrices-rotate-matrix-by-90-degrees',
    ],
  },
  {
    id: 'best-run',
    title: 'Best running subarray',
    ids: ['prep-arrays-max-profit-selling-stocks', 'prep-arrays-max-product-of-subarray'],
  },
  {
    id: 'next-permutation',
    title: 'Next arrangement',
    ids: [
      'prep-arrays-next-permutation',
      'prep-math-next-greater-element-iii',
      'prep-math-maximum-swap',
    ],
  },
  {
    id: 'missing-number',
    title: 'Missing and single numbers',
    ids: [
      'imp-52-missing-number',
      'prep-math-find-missing-number',
      'prep-math-find-single-number',
      'prep-arrays-find-duplicate-and-missing',
      'imp-51-missing-number-in-arithmetic-progression',
      'prep-arrays-find-majority-element',
    ],
  },
  {
    id: 'binary-search',
    title: 'Binary search',
    ids: [
      'binary-search',
      'binary-search-recursive',
      'imp-48-find-smallest-letter-greater-than-target',
      'imp-53-find-first-and-last-position-of-element-in-sorte',
      'imp-46-search-in-rotated-sorted-array',
      'imp-54-find-peak-element',
      'imp-50-find-right-interval',
      'prep-math-square-root',
      'imp-47-maximum-length-of-ribbon-cut',
      'prep-hash-maps-find-x-to-make-array-sum-to-k',
      'prep-design-random-pick-with-weight',
    ],
  },
  {
    id: 'sorted-matrix',
    title: 'Searching a sorted grid',
    ids: [
      'prep-matrices-search-in-sorted-matrix',
      'prep-matrices-search-a-2d-matrix-ii',
      'imp-55-leftmost-column-with-at-least-a-one',
    ],
  },
  {
    id: 'kth-element',
    title: 'Kth largest and k closest',
    ids: [
      'prep-hash-maps-find-kth-largest',
      'imp-49-kth-largest-element-in-an-array',
      'prep-streams-io-find-kth-largest-in-stream',
      'prep-trees-find-kth-largest-in-bst',
      'prep-math-k-closest-points-to-origin',
      'prep-hash-maps-find-k-closest-to-center',
    ],
  },
  {
    id: 'frequency',
    title: 'Counting and top-k frequent',
    ids: [
      'prep-hash-maps-get-all-element-counts',
      'prep-hash-maps-find-most-popular-cost-books',
      'prep-hash-maps-find-top-k-frequent-elements',
      'prep-sorting-top-k-frequent-elements',
      'prep-hash-maps-find-top-k-tweet-words-in-last',
      'prep-arrays-task-scheduler',
    ],
  },
  {
    id: 'median',
    title: 'Running median',
    ids: [
      'prep-design-find-median-from-data-stream',
      'prep-streams-io-find-median-in-stream',
      'prep-design-sequentially-ordinal-rank-tracker',
    ],
  },
  {
    id: 'sorting',
    title: 'Sorting algorithms',
    ids: [
      'bubble-sort',
      'selection-sort',
      'insertion-sort',
      'merge-sort',
      'quick-sort',
      'heap-operations',
      'heap-sort',
    ],
  },
  {
    id: 'merge-sorted',
    title: 'Merging sorted runs',
    ids: [
      'prep-linked-lists-merge-two-sorted-lists',
      'prep-linked-lists-merge-k-sorted-lists',
      'prep-streams-io-merge-k-sorted-streams-in-one',
      'prep-linked-lists-sort-linked-list',
    ],
  },
  {
    id: 'reverse-list',
    title: 'Reversing a linked list',
    ids: [
      'reverse-linked-list',
      'prep-linked-lists-reverse-linked-list',
      'prep-linked-lists-print-from-end',
      'prep-linked-lists-reverse-nodes-in-k-group',
    ],
  },
  {
    id: 'cycle',
    title: 'Fast and slow pointers',
    ids: [
      'linked-list-cycle',
      'prep-linked-lists-detect-loop',
      'prep-arrays-find-duplicate-number',
      'prep-linked-lists-find-intersection-of-two-lists',
      'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
    ],
  },
  {
    id: 'clone',
    title: 'Cloning with a map',
    ids: [
      'prep-linked-lists-deep-copy-random-pointers',
      'prep-linked-lists-copy-list-with-random-pointer',
      'imp-0-02-clone-graph',
    ],
  },
  {
    id: 'digit-arithmetic',
    title: 'Grade-school arithmetic',
    ids: [
      'prep-linked-lists-add-two-numbers',
      'prep-math-add-two-big-string-numbers',
      'prep-math-add-binary',
      'prep-math-multiply-string-numbers',
      'prep-math-multiply-strings',
    ],
  },
  {
    id: 'bits-and-powers',
    title: 'Bits and powers',
    ids: [
      'prep-math-is-odd-number',
      'prep-math-power-two',
      'prep-math-is-binary',
      'prep-math-count-set-bits-in-number',
      'prep-math-hamming-distance',
      'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation',
      'prep-math-log-two',
      'prep-math-power-x-of-y',
      'prep-math-powx-n',
    ],
  },
  {
    id: 'bases',
    title: 'Number bases and names',
    ids: [
      'prep-math-convert-decimal-to-base-n',
      'prep-math-base-26-encoding',
      'prep-math-convert-integer-to-roman-numeral',
      'prep-math-integer-to-english-words',
    ],
  },
  {
    id: 'digits',
    title: 'Working digit by digit',
    ids: [
      'prep-math-sum-of-digits',
      'prep-math-reverse-number',
      'prep-math-is-palindromic-number',
      'prep-math-is-strobogrammatic-number',
      'imp-33-strobogrammatic-number-ii',
    ],
  },
  {
    id: 'parse-number',
    title: 'Parsing numbers',
    ids: ['prep-math-convert-string-to-integer', 'prep-strings-valid-number'],
  },
  {
    id: 'palindromes',
    title: 'Palindromes',
    ids: [
      'prep-strings-is-palindrome',
      'prep-streams-io-check-palindrome-in-stream',
      'prep-strings-longest-palindromic-substring',
      'imp-67-longest-palindromic-subsequence',
      'prep-strings-min-insertions-to-form-palin',
      'imp-85-valid-palindrome-iii',
      'prep-tries-find-distinct-palindromic-sub',
    ],
  },
  {
    id: 'anagrams',
    title: 'Anagrams and letter counts',
    ids: [
      'prep-strings-is-anagram',
      'prep-strings-ransom-note',
      'prep-strings-find-first-unique-character',
      'prep-strings-is-isomorphic',
      'prep-strings-group-anagrams',
      'prep-strings-group-shifted-strings',
      'prep-strings-find-all-subset-words',
    ],
  },
  {
    id: 'reverse-words',
    title: 'Reversing words',
    ids: [
      'prep-strings-reverse-words-in-a-string',
      'prep-strings-reverse-words',
      'prep-streams-io-reverse-content-of-file-in-place',
    ],
  },
  {
    id: 'run-length',
    title: 'Encoding strings',
    ids: ['prep-strings-run-length-encoding', 'prep-design-rle-iterator', 'prep-design-tiny-url'],
  },
  {
    id: 'parentheses',
    title: 'Parentheses',
    ids: [
      'prep-stacks-queues-validate-parentheses',
      'prep-strings-minimum-add-to-make-parentheses-valid',
      'prep-strings-minimum-remove-to-make-valid-parentheses',
      'imp-34-generate-parentheses',
      'imp-69-longest-valid-parentheses',
      'imp-3-remove-invalid-parentheses',
      'imp-39-different-ways-to-add-parentheses',
      'prep-streams-io-add-spaces-around-parentheses-in',
    ],
  },
  {
    id: 'expressions',
    title: 'Evaluating expressions',
    ids: [
      'prep-stacks-queues-calculate-postfix',
      'prep-stacks-queues-infix-to-postfix',
      'prep-stacks-queues-prefix-to-postfix',
      'prep-stacks-queues-calculate-infix',
      'prep-math-basic-calculator-ii',
      'prep-stacks-queues-basic-calculator',
      'prep-design-design-an-expression-tree-with-evaluate-function',
      'prep-stacks-queues-decode-string',
      'imp-31-expression-add-operators',
    ],
  },
  {
    id: 'intervals',
    title: 'Intervals and meetings',
    ids: [
      'prep-design-my-calendar-i',
      'prep-intervals-merge-intervals',
      'prep-intervals-insert-interval',
      'prep-intervals-schedule-meetings',
      'interval-scheduling',
      'prep-intervals-meeting-rooms-ii',
      'prep-design-meeting-rooms-iii',
      'prep-intervals-count-intervals-range',
      'prep-hash-maps-find-year-with-most-population',
      'prep-design-amount-of-new-area-painted-each-day',
      'prep-design-range-module',
      'prep-intervals-weighted-job-scheduler',
      'prep-intervals-draw-skyline',
    ],
  },
  {
    id: 'rate-limit',
    title: 'Rate limiting',
    ids: ['prep-design-logger-rate-limiter', 'prep-streams-io-rate-limiter-iterator'],
  },
  {
    id: 'randomness',
    title: 'Randomness',
    ids: [
      'prep-math-random-number',
      'prep-math-random-number-not-in-array',
      'prep-design-random-pick-index',
    ],
  },
  {
    id: 'tree-traversal',
    title: 'Tree traversals and iterators',
    ids: [
      'tree-traversals',
      'prep-trees-binary-tree-traversal-iteratively',
      'prep-streams-io-binary-tree-in-order-iterator',
      'prep-trees-binary-search-tree-iterator',
      'prep-trees-nary-tree-traversal-iteratively',
      'prep-trees-nary-tree-monarchy-succession',
    ],
  },
  {
    id: 'tree-dfs',
    title: 'Simple tree recursion',
    ids: [
      'prep-trees-sum-of-nodes',
      'prep-trees-flip-tree',
      'prep-trees-is-symmetric',
      'prep-trees-is-subtree',
      'prep-trees-print-leaves',
      'prep-trees-print-all-root-to-leaf-paths',
      'prep-trees-count-good-nodes-in-binary-tree',
      'imp-38-nested-list-weight-sum',
    ],
  },
  {
    id: 'tree-height',
    title: 'Height, diameter and paths',
    ids: [
      'prep-trees-get-height',
      'prep-trees-nary-tree-height',
      'prep-trees-is-balanced',
      'prep-trees-find-leaves-of-binary-tree',
      'prep-trees-get-diameter',
      'prep-trees-nary-tree-diameter',
      'prep-trees-binary-tree-maximum-path-sum',
      'prep-trees-longest-path-with-different-adjacent-characters',
    ],
  },
  {
    id: 'level-order',
    title: 'Level by level',
    ids: [
      'prep-trees-level-order',
      'prep-trees-nary-tree-level-order',
      'prep-trees-binary-tree-zigzag-level-order-traversal',
      'prep-trees-print-side-view',
      'prep-trees-binary-tree-right-side-view',
      'prep-trees-populate-next-pointers-to-right',
      'prep-trees-is-complete',
    ],
  },
  {
    id: 'vertical-order',
    title: 'Vertical order',
    ids: [
      'prep-trees-print-vertical',
      'prep-trees-binary-tree-vertical-order-traversal',
      'prep-trees-vertical-order-traversal-of-a-binary-tree',
    ],
  },
  {
    id: 'lca',
    title: 'Common ancestors and distances',
    ids: [
      'prep-trees-lowest-common-ancestor-of-a-binary-tree',
      'prep-trees-nary-tree-lowest-common-ancestor',
      'prep-trees-find-distance-of-two-nodes',
      'prep-trees-nary-tree-distance-of-two-nodes',
      'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another',
    ],
  },
  {
    id: 'bst',
    title: 'Binary search trees',
    ids: [
      'prep-trees-is-bst',
      'prep-trees-inorder-successor-in-bst',
      'prep-trees-convert-sorted-array-to-bst',
      'prep-trees-convert-sorted-linked-list-to-bst',
      'prep-trees-recover-binary-search-tree',
    ],
  },
  {
    id: 'flatten',
    title: 'Flattening to a list',
    ids: [
      'prep-trees-convert-binary-tree-to-doubly',
      'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list',
      'prep-linked-lists-flatten-doubly-linked-list',
    ],
  },
  {
    id: 'serialize',
    title: 'Serializing trees',
    ids: [
      'prep-trees-serialize-and-deserialize-binary-tree',
      'prep-trees-serialize-and-deserialize',
    ],
  },
  {
    id: 'trie',
    title: 'Tries',
    ids: [
      'prep-strings-longest-common-prefix',
      'prep-tries-implement-trie-methods',
      'trie',
      'prep-strings-sum-of-prefix-scores-of-strings',
      'prep-design-phone-directory',
      'prep-design-dictionary-and-spell',
      'prep-design-design-in-memory-file-system',
      'prep-tries-longest-repeated-substring',
    ],
  },
  {
    id: 'word-search',
    title: 'Words on a grid',
    ids: [
      'imp-44-word-search',
      'prep-matrices-word-search-on-board',
      'imp-45-word-search-ii',
      'prep-matrices-check-if-word-can-be-placed-in-crossword',
    ],
  },
  {
    id: 'spiral',
    title: 'Walking a matrix',
    ids: [
      'prep-matrices-print-matrix-in-spiral-order',
      'prep-matrices-spiral-matrix',
      'prep-matrices-diagonal-traverse',
    ],
  },
  {
    id: 'matrix-flags',
    title: 'Row and column markers',
    ids: [
      'prep-matrices-fill-rows-and-columns-with-1s',
      'prep-matrices-remove-all-ones-with-row-and-column-flips',
    ],
  },
  {
    id: 'grid-regions',
    title: 'Islands and regions',
    ids: [
      'imp-24-number-of-islands',
      'prep-matrices-max-region',
      'prep-matrices-battleships-in-a-board',
      'prep-matrices-find-path-between-cells',
      'imp-13-robot-room-cleaner',
    ],
  },
  {
    id: 'increasing-path',
    title: 'Longest increasing path',
    ids: [
      'prep-matrices-longest-increasing-path',
      'prep-matrices-longest-increasing-path-in-a-matrix',
    ],
  },
  {
    id: 'nearest',
    title: 'Nearest by distance',
    ids: [
      'prep-intervals-distance-of-nearest-stores',
      'prep-matrices-nearest-bikes',
      'prep-matrices-min-distance-of-meeting-point',
    ],
  },
  {
    id: 'graph-bfs',
    title: 'Graph search',
    ids: [
      'imp-0-04-graph-traversal',
      'imp-0-05-has-path-from-source-to-destination',
      'imp-7-is-graph-bipartite',
      'imp-0-01-bfs-shortest-reach',
      'imp-0-03-find-shortest-path-with-bfs',
      'imp-0-06-print-all-paths-from-source-to-destination',
      'imp-16-detonate-the-maximum-bombs',
      'imp-10-word-ladder',
      'imp-80-race-car',
    ],
  },
  {
    id: 'grid-bfs',
    title: 'Shortest paths on a grid',
    ids: [
      'imp-12-shortest-path-in-binary-matrix',
      'imp-0-07-shortest-distance-from-all-buildings',
      'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati',
    ],
  },
  {
    id: 'weighted-paths',
    title: 'Weighted shortest paths',
    ids: [
      'imp-6-find-shortest-path-with-dijkstra-s',
      'imp-5-swim-in-rising-water',
      'imp-4-floyd-city-of-blinding-lights',
    ],
  },
  {
    id: 'topological',
    title: 'Ordering with dependencies',
    ids: [
      'imp-23-detect-cycle',
      'imp-0-08-topological-sort-with-dfs',
      'imp-20-course-schedule',
      'imp-15-find-all-possible-recipes-from-given-supplies',
      'imp-2-alien-dictionary',
    ],
  },
  {
    id: 'union-find',
    title: 'Union-find',
    ids: [
      'union-find',
      'imp-8-merging-communities',
      'imp-14-the-earliest-moment-when-everyone-become-friends',
      'prep-hash-maps-remove-duplicate-contacts',
      'imp-9-similar-string-groups',
      'imp-18-number-of-good-paths',
      'imp-1-subset-component',
    ],
  },
  {
    id: 'degree',
    title: 'Graph structure',
    ids: [
      'imp-22-find-degree-of-vertex',
      'imp-17-maximal-network-rank',
      'imp-19-maximum-score-of-a-node-sequence',
      'imp-25-critical-connections-in-a-network',
    ],
  },
  {
    id: 'subsets',
    title: 'Subsets and combinations',
    ids: [
      'imp-32-generate-binary-strings',
      'imp-26-subsets',
      'imp-27-combinations',
      'imp-28-combination-of-subset-strings',
      'imp-29-combination-sum-ii',
      'imp-36-letter-combinations-of-a-phone-number',
      'imp-42-cartesian-product-of-multiple-arrays',
      'imp-37-maximum-length-of-a-concatenated-string-with-uni',
    ],
  },
  {
    id: 'permutations',
    title: 'Permutations and placement',
    ids: ['imp-41-permutations', 'imp-43-permutations', 'imp-40-restore-ip-addresses', 'n-queens'],
  },
  {
    id: 'one-d-dp',
    title: 'Counting steps',
    ids: [
      'prep-math-fibonacci-number',
      'imp-58-climbing-stairs',
      'imp-78-decode-ways',
      'imp-30-decode-numbers',
    ],
  },
  {
    id: 'knapsack',
    title: 'Coins and knapsacks',
    ids: [
      'imp-59-coin-change',
      'imp-60-coin-change-ii',
      'imp-64-perfect-squares',
      'imp-63-0-1-knapsack',
      'imp-62-filling-bookcase-shelves',
      'imp-79-partition-array-into-two-arrays-to-minimize-sum-',
    ],
  },
  {
    id: 'string-dp',
    title: 'Comparing two strings',
    ids: [
      'imp-65-longest-common-subsequence',
      'imp-61-edit-distance',
      'imp-76-distinct-subsequences',
      'prep-strings-number-of-matching-subsequences',
      'imp-82-regular-expression-matching',
      'imp-57-check-if-an-original-string-exists-given-two-enc',
    ],
  },
  {
    id: 'subsequence-dp',
    title: 'Longest increasing subsequence',
    ids: ['imp-66-longest-increasing-subsequence', 'imp-68-longest-string-chain'],
  },
  {
    id: 'grid-dp',
    title: 'Paths through a grid',
    ids: [
      'imp-77-unique-paths',
      'imp-74-minimum-path-sum',
      'imp-73-maximum-number-of-points-with-cost',
      'prep-matrices-longest-line-of-consecutive-one-in-matrix',
    ],
  },
  {
    id: 'line-breaking',
    title: 'Breaking text into lines',
    ids: [
      'prep-strings-word-break',
      'prep-strings-word-wrap',
      'imp-83-sentence-screen-fitting',
      'prep-strings-text-justification',
    ],
  },
  {
    id: 'files',
    title: 'Walking files',
    ids: [
      'prep-streams-io-count-words-in-file',
      'prep-streams-io-find-files-size-larger-than-5m',
      'prep-streams-io-clean-directories-recursively',
      'prep-design-log-analyzer',
    ],
  },
  {
    id: 'greedy',
    title: 'Greedy choices',
    ids: [
      'prep-arrays-jump-game',
      'prep-math-maximum-split-of-positive-even-integers',
      'prep-strings-minimum-time-to-make-rope-colorful',
      'prep-strings-longest-happy-string',
      'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations',
    ],
  },
  {
    id: 'custom-sort',
    title: 'Sorting by a custom key',
    ids: [
      'prep-strings-custom-sort-string',
      'prep-sorting-sort-integers-by-the-power-value',
      'prep-strings-minimum-time-difference',
      'prep-sorting-the-number-of-weak-characters-in-the-game',
      'prep-sorting-minimum-deletions-to-make-character-frequencies-unique',
    ],
  },
  {
    id: 'hash-keys',
    title: 'Choosing a hash key',
    ids: [
      'prep-hash-maps-object-as-key',
      'prep-strings-find-repeated-substrings-size-k',
      'prep-strings-strings-differ-by-one-character',
      'prep-hash-maps-sort-pairs',
    ],
  },
  {
    id: 'string-scan',
    title: 'Scanning strings with pointers',
    ids: [
      'prep-strings-swap-even-odd',
      'prep-strings-find-and-replace-in-string',
      'prep-strings-swap-adjacent-in-lr-string',
      'prep-strings-shortest-way-to-form-string',
    ],
  },
  {
    id: 'list-walk',
    title: 'Walking a linked list',
    ids: [
      'prep-linked-lists-find-node',
      'prep-linked-lists-delete-node',
      'prep-linked-lists-insert-into-a-sorted-circular-linked-list',
      'prep-linked-lists-delete-every-kth-node-in-dll',
      'prep-linked-lists-last-men-standing',
    ],
  },
  {
    id: 'stack-sim',
    title: 'Simulating with a stack',
    ids: ['prep-stacks-queues-simplify-path', 'prep-design-exclusive-time-of-functions'],
  },
  {
    id: 'map-design',
    title: 'Hash map–backed designs',
    ids: ['prep-design-insert-delete-getrandom-o1', 'prep-design-lru-cache'],
  },
  {
    id: 'design-counters',
    title: 'Designing with counters',
    ids: [
      'prep-design-design-parking-system',
      'prep-design-design-tic-tac-toe',
      'prep-design-dot-product-of-two-sparse-vectors',
    ],
  },
  {
    id: 'snapshots',
    title: 'Snapshots and timestamps',
    ids: [
      'prep-design-snapshot-array',
      'prep-design-version-control-snapshot',
      'prep-design-stock-price-fluctuation',
    ],
  },
  {
    id: 'servers',
    title: 'Assigning work to servers',
    ids: [
      'prep-design-load-balancer',
      'prep-design-find-servers-that-handled-most-number-of-requests',
    ],
  },
  {
    id: 'buffered-io',
    title: 'Buffered readers',
    ids: [
      'prep-streams-io-file-line-iterator',
      'prep-design-read-n-characters-given-read4-ii-call-multiple-times',
    ],
  },
  {
    id: 'geometry',
    title: 'Points and shapes',
    ids: ['prep-intervals-is-overlapped', 'prep-intervals-is-square', 'prep-design-detect-squares'],
  },
  {
    id: 'bitmasks',
    title: 'Bitmask states',
    ids: [
      'prep-strings-count-words-obtained-after-adding-a-letter',
      'prep-math-cinema-seat-allocation',
      'imp-72-maximum-and-sum-of-array',
    ],
  },
  {
    id: 'state-dp',
    title: 'Small-state DP',
    ids: [
      'imp-75-minimum-deletions-to-make-string-balanced',
      'imp-84-student-attendance-record-ii',
    ],
  },
  {
    id: 'number-basics',
    title: 'Number basics',
    ids: [
      'prep-math-fizzbuzz',
      'prep-math-factorial-number',
      'prep-math-prime-number',
      'prep-math-minimum-moves-to-equal-array-elements',
      'prep-math-minimum-cost-to-set-cooking-time',
    ],
  },
  {
    id: 'sql-queries',
    title: 'SQL queries',
    ids: [
      'prep-database-employee-department-roster',
      'prep-database-customer-order-counts',
      'prep-database-customers-without-orders',
      'prep-database-duplicate-active-emails',
      'prep-database-second-highest-distinct-salary',
      'prep-database-monthly-payment-totals',
      'prep-database-managers-with-two-reports',
      'prep-database-customers-above-average-spend',
      'prep-database-latest-order-per-customer',
      'prep-database-department-top-three-salaries',
      'prep-database-reporting-hierarchy-depth',
    ],
  },
];

export interface ProblemFamilySlot {
  family: ProblemFamily;
  /** Position inside the family, 0-based. */
  index: number;
}

let slotById: Map<string, ProblemFamilySlot> | null = null;

function familyIndex(): Map<string, ProblemFamilySlot> {
  if (slotById) return slotById;
  slotById = new Map();
  for (const family of PROBLEM_FAMILIES) {
    family.ids.forEach((id, index) => {
      const slot = { family, index };
      slotById!.set(id, slot);
      // Legacy plugin ids collapse onto a curated catalog id ("imp-26-subsets" → "subsets").
      const canonical = canonicalItemId(id);
      if (canonical !== id) slotById!.set(canonical, slot);
    });
  }
  return slotById;
}

/** The family an item belongs to, by plugin id first, then catalog id. */
export function problemFamilySlot(
  item: Pick<Item, 'id'> & Partial<Pick<Item, 'pluginId'>>,
): ProblemFamilySlot | null {
  const index = familyIndex();
  return (
    (item.pluginId ? index.get(item.pluginId) : undefined) ??
    index.get(item.id) ??
    index.get(canonicalItemId(item.id)) ??
    null
  );
}

export interface LibraryLeadRow {
  /** Catalog item id. */
  id: string;
  /** True for an operator pin; false for a family member the pin pulls in. */
  pinned: boolean;
  family: ProblemFamily | null;
}

/**
 * The rows Recommended opens with for a pin list: the pins in order, then the
 * rest of each pinned problem's family. The admin Library order panel shows
 * this so an operator sees what a pin brings with it.
 */
export function libraryLeadRows(pinnedIds: readonly string[]): LibraryLeadRow[] {
  const rows: LibraryLeadRow[] = [];
  const seen = new Set<string>();
  for (const raw of pinnedIds) {
    const id = canonicalItemId(raw);
    if (seen.has(id)) continue;
    seen.add(id);
    rows.push({ id, pinned: true, family: problemFamilySlot({ id })?.family ?? null });
  }
  for (const pin of rows.slice()) {
    for (const member of pin.family?.ids ?? []) {
      const id = canonicalItemId(member);
      if (seen.has(id)) continue;
      seen.add(id);
      rows.push({ id, pinned: false, family: pin.family });
    }
  }
  return rows;
}
