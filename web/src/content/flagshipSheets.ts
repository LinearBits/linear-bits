import { FREE_PRACTICE_ITEM_IDS } from './freePracticePlan';

/**
 * Core 75 — LinearBits' flagship Blind-75-caliber essential pattern sheet.
 * Ordered along the DSA prerequisite progression across 19 topics (15 Easy, 50 Medium, 10 Hard).
 */
export const CORE_75_ITEM_IDS = [
  // Arrays & Hashing (10)
  'prep-arrays-two-sum',
  'prep-strings-is-anagram',
  'prep-strings-group-anagrams',
  'prep-hash-maps-find-top-k-frequent-elements',
  'prep-arrays-self-exclude-product',
  'prep-arrays-find-majority-element',
  'prep-arrays-find-duplicate-number',
  'prep-arrays-max-product-of-subarray',
  'prep-arrays-next-permutation',
  'prep-arrays-rotate-array',
  // Two Pointers & Strings (6)
  'valid-palindrome-core',
  'two-sum-sorted',
  'three-sum-core',
  'prep-arrays-trap-most-water',
  'prep-arrays-trap-rain-water',
  'prep-strings-longest-palindromic-substring',
  // Sliding Window (5)
  'prep-arrays-max-profit-selling-stocks',
  'longest-substring',
  'prep-strings-shortest-subarray-contains-all',
  'minimum-window-substring-core',
  'prep-stacks-queues-find-max-in-sliding-window',
  // Stacks & Queues (5)
  'validate-parentheses-core',
  'prep-stacks-queues-implement-stack-with-min',
  'prep-stacks-queues-decode-string',
  'prep-stacks-queues-simplify-path',
  'prep-arrays-max-rectangle-in-histogram',
  // Binary Search (6)
  'binary-search',
  'sorted-matrix-search-core',
  'imp-46-search-in-rotated-sorted-array',
  'imp-53-find-first-and-last-position-of-element-in-sorte',
  'imp-54-find-peak-element',
  'imp-47-maximum-length-of-ribbon-cut',
  // Linked Lists (7)
  'reverse-linked-list',
  'prep-linked-lists-merge-two-sorted-lists',
  'linked-list-cycle',
  'prep-linked-lists-detect-loop',
  'prep-linked-lists-add-two-numbers',
  'prep-linked-lists-copy-list-with-random-pointer',
  'prep-linked-lists-merge-k-sorted-lists',
  // Trees (9)
  'prep-trees-flip-tree',
  'prep-trees-get-height',
  'prep-trees-get-diameter',
  'prep-trees-is-symmetric',
  'prep-trees-level-order',
  'prep-trees-binary-tree-right-side-view',
  'prep-trees-is-bst',
  'prep-trees-lowest-common-ancestor-of-a-binary-tree',
  'prep-trees-binary-tree-maximum-path-sum',
  // Tries & Heaps (4)
  'trie-methods-core',
  'imp-45-word-search-ii',
  'imp-49-kth-largest-element-in-an-array',
  'prep-design-find-median-from-data-stream',
  // Backtracking (5)
  'subsets',
  'imp-41-permutations',
  'imp-29-combination-sum-ii',
  'imp-44-word-search',
  'n-queens',
  // Graphs (7)
  'number-of-islands',
  'imp-0-02-clone-graph',
  'course-schedule',
  'is-bipartite',
  'union-find',
  'dijkstra',
  'imp-2-alien-dictionary',
  // Dynamic Programming (7)
  'climbing-stairs',
  'imp-78-decode-ways',
  'imp-59-coin-change',
  'prep-strings-word-break',
  'imp-66-longest-increasing-subsequence',
  'imp-65-longest-common-subsequence',
  'edit-distance',
  // Greedy, Intervals, Prefix Sum & Design (4)
  'prep-arrays-jump-game',
  'merge-intervals-core',
  'subarray-sum-k-core',
  'lru-cache-core',
] as const;

const INTERVIEW_150_EXTRA_ITEM_IDS = [
  // Arrays, Strings & Hash Maps (+12)
  'frequency-counts-core',
  'prep-arrays-merge-two-sorted-arrays',
  'max-subarray-sum-k',
  'prep-arrays-task-scheduler',
  'prep-strings-is-isomorphic',
  'prep-strings-find-first-unique-character',
  'prep-strings-longest-common-prefix',
  'prep-strings-reverse-words-in-a-string',
  'prep-strings-rotate-string',
  'prep-strings-custom-sort-string',
  'prep-strings-group-shifted-strings',
  'prep-strings-text-justification',
  // Sliding Window & Prefix Sum (+5)
  'prep-strings-find-anagram-substring-indices',
  'prep-strings-find-repeated-substrings-size-k',
  'prep-prefix-sum-continuous-subarray-sum',
  'prep-prefix-sum-array-manipulation',
  'prep-design-random-pick-with-weight',
  // Stacks, Queues & Sorting (+7)
  'prep-stacks-queues-basic-calculator',
  'prep-stacks-queues-buildings-with-an-ocean-view',
  'prep-stacks-queues-implement-queue-with-max',
  'prep-stacks-queues-find-moving-average-in-sliding',
  'merge-sort',
  'quick-sort',
  'prep-sorting-max-chunks-to-make-sorted-ii',
  // Binary Search & Matrices (+8)
  'imp-56-squares-of-a-sorted-array',
  'imp-52-missing-number',
  'imp-48-find-smallest-letter-greater-than-target',
  'imp-55-leftmost-column-with-at-least-a-one',
  'prep-matrices-print-matrix-in-spiral-order',
  'prep-matrices-search-a-2d-matrix-ii',
  'prep-matrices-rotate-matrix-by-90-degrees',
  'prep-matrices-longest-increasing-path',
  // Linked Lists (+3)
  'prep-linked-lists-reverse-nodes-in-k-group',
  'prep-linked-lists-insert-into-a-sorted-circular-linked-list',
  'prep-linked-lists-find-intersection-of-two-lists',
  // Trees, Tries & Heaps (+10)
  'tree-traversals',
  'prep-trees-binary-search-tree-iterator',
  'prep-trees-binary-tree-vertical-order-traversal',
  'prep-trees-binary-tree-zigzag-level-order-traversal',
  'prep-trees-serialize-and-deserialize',
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
  'prep-trees-path-sum-to-k',
  'prep-design-dictionary-and-spell',
  'heap-operations',
  'prep-design-meeting-rooms-iii',
  // Backtracking (+5)
  'imp-34-generate-parentheses',
  'imp-36-letter-combinations-of-a-phone-number',
  'imp-27-combinations',
  'imp-40-restore-ip-addresses',
  'imp-31-expression-add-operators',
  // Graphs (+9)
  'imp-0-01-bfs-shortest-reach',
  'topological-sort',
  'imp-10-word-ladder',
  'imp-12-shortest-path-in-binary-matrix',
  'imp-15-find-all-possible-recipes-from-given-supplies',
  'imp-14-the-earliest-moment-when-everyone-become-friends',
  'imp-5-swim-in-rising-water',
  'imp-25-critical-connections-in-a-network',
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati',
  // Dynamic Programming (+9)
  'imp-60-coin-change-ii',
  'imp-63-0-1-knapsack',
  'imp-64-perfect-squares',
  'imp-67-longest-palindromic-subsequence',
  'imp-77-unique-paths',
  'imp-74-minimum-path-sum',
  'imp-71-maximal-square',
  'imp-76-distinct-subsequences',
  'imp-82-regular-expression-matching',
  // Greedy, Intervals, Math & Design (+7)
  'interval-scheduling',
  'prep-intervals-insert-interval',
  'prep-intervals-meeting-rooms-ii',
  'prep-intervals-draw-skyline',
  'powx-n-core',
  'prep-math-k-closest-points-to-origin',
  'prep-design-insert-delete-getrandom-o1',
] as const;

/**
 * Interview 150 — Complete NeetCode-150 / Top-Interview-150 caliber roadmap
 * extending Core 75 across 20 topics (28 Easy, 97 Medium, 25 Hard).
 */
export const INTERVIEW_150_ITEM_IDS = [
  ...CORE_75_ITEM_IDS,
  ...INTERVIEW_150_EXTRA_ITEM_IDS,
] as const;

export type FlagshipSheetId = 'free-practice' | 'linearbits-75' | 'linearbits-150';

export interface FlagshipSheetDef {
  readonly id: FlagshipSheetId;
  readonly label: string;
  readonly shortLabel: string;
  readonly tagline: string;
  readonly itemIds: readonly string[];
}

export const FLAGSHIP_SHEETS: readonly FlagshipSheetDef[] = [
  {
    id: 'free-practice',
    label: 'Free 24',
    shortLabel: 'Free 24',
    tagline: '24 Easy problems across 16 courses — completely open',
    itemIds: FREE_PRACTICE_ITEM_IDS,
  },
  {
    id: 'linearbits-75',
    label: 'Core 75',
    shortLabel: 'Core 75',
    tagline: '75 high-signal problems covering every essential pattern',
    itemIds: CORE_75_ITEM_IDS,
  },
  {
    id: 'linearbits-150',
    label: 'Interview 150',
    shortLabel: 'Interview 150',
    tagline: '150-problem complete interview roadmap across 20 topics',
    itemIds: INTERVIEW_150_ITEM_IDS,
  },
] as const;

export function flagshipSheetById(id: string | null | undefined): FlagshipSheetDef | undefined {
  if (!id) return undefined;
  return FLAGSHIP_SHEETS.find((sheet) => sheet.id === id);
}
