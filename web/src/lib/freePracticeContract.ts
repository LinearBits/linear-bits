/** The 24-step Easy-only Free Practice Plan and its public recall cohort. */
export const FREE_PRACTICE_PLAN_SIZE = 24;
export const FREE_PRACTICE_PATTERN_COUNT = 16;

/** Curated Easy plan steps in the open authored library. */
export const FREE_PRACTICE_ITEM_IDS = [
  'prep-arrays-two-sum',
  'valid-palindrome-core',
  'frequency-counts-core',
  'reverse-linked-list',
  'validate-parentheses-core',
  'tree-traversals',
  'binary-search',
  'climbing-stairs',
  'max-subarray-sum-k',
  'prep-arrays-max-profit-selling-stocks',
  'prep-strings-is-anagram',
  'linked-list-cycle',
  'prep-trees-get-height',
  'prep-trees-flip-tree',
  'prep-matrices-nearest-bikes',
  'prep-arrays-merge-two-sorted-arrays',
  'imp-32-generate-binary-strings',
  'imp-0-04-graph-traversal',
  'imp-0-05-has-path-from-source-to-destination',
  'insertion-sort',
  'prep-intervals-schedule-meetings',
  'prep-math-add-binary',
  'prep-streams-io-check-palindrome-in-stream',
  'prep-design-design-parking-system',
] as const;

type FreePracticeItemId = (typeof FREE_PRACTICE_ITEM_IDS)[number];

type PublicRecallEntry = {
  pattern: import('@/lib/analytics/track').AnalyticsPattern;
  answer: string;
  acceptedAnswers?: readonly string[];
};

/**
 * Compact continuation metadata for the public recall → account handoff.
 * Covers all 24 Free Practice Plan Easy stops as well as the 25 Memory
 * Gallery Tour stops without pulling the full catalog into app chrome.
 */
export const FREE_PRACTICE_RECALL_CONTRACT = {
  'prep-arrays-two-sum': { pattern: 'arrays', answer: 'Hash map' },
  'two-sum-sorted': {
    pattern: 'arrays',
    answer: 'Opposing two pointers',
    acceptedAnswers: ['two pointers moving inward', 'two pointers from both ends'],
  },
  'valid-palindrome-core': { pattern: 'strings', answer: 'Two pointers' },
  'frequency-counts-core': { pattern: 'hash-maps', answer: 'Frequency map' },
  'reverse-linked-list': { pattern: 'linked-lists', answer: 'In-place pointer reversal' },
  'validate-parentheses-core': { pattern: 'stacks-queues', answer: 'Stack bracket matching' },
  'tree-traversals': { pattern: 'trees', answer: 'Depth-first and breadth-first tree traversal' },
  'trie-methods-core': { pattern: 'tries', answer: 'Trie with 26-way branching' },
  'heap-operations': { pattern: 'heaps', answer: 'Binary min-heap' },
  'sorted-matrix-search-core': { pattern: 'matrices', answer: 'Staircase search from top-right' },
  'department-salaries-core': {
    pattern: 'database',
    answer: 'Dense rank per department after grouping',
  },
  subsets: { pattern: 'backtracking', answer: 'Subsets via start-index recursion' },
  'number-of-islands': { pattern: 'graphs', answer: 'Grid flood fill' },
  'topological-sort': { pattern: 'graphs', answer: 'Topological sort DFS post-order' },
  'binary-search': { pattern: 'binary-search', answer: 'Iterative binary search' },
  'climbing-stairs': { pattern: 'dynamic-programming', answer: '1D DP / Fibonacci' },
  'edit-distance': {
    pattern: 'dynamic-programming',
    answer: 'Two-dimensional edit-distance dynamic programming',
  },
  'interval-scheduling': { pattern: 'greedy', answer: 'Earliest-finish-time greedy selection' },
  'minimum-window-substring-core': {
    pattern: 'sliding-window',
    answer: 'Sliding Window with freq array',
  },
  'three-sum-core': { pattern: 'sorting', answer: 'Sort + Two Pointers' },
  'merge-intervals-core': { pattern: 'intervals', answer: 'Sort-by-Start Interval Sweep + Merge' },
  'subarray-sum-k-core': { pattern: 'prefix-sum', answer: 'Prefix Sum Map' },
  'powx-n-core': { pattern: 'math', answer: 'Binary exponentiation' },
  'file-line-iterator-core': { pattern: 'streams-io', answer: 'Buffered line iterator' },
  'lru-cache-core': { pattern: 'design', answer: 'Hash map + doubly linked list LRU' },
  'max-subarray-sum-k': { pattern: 'arrays', answer: 'Fixed-size sliding window' },
  'prep-arrays-max-profit-selling-stocks': { pattern: 'arrays', answer: 'One pass min price' },
  'prep-strings-is-anagram': { pattern: 'strings', answer: 'Frequency count' },
  'linked-list-cycle': { pattern: 'linked-lists', answer: 'Floyd fast and slow pointers' },
  'prep-trees-get-height': { pattern: 'trees', answer: 'Post-order height' },
  'prep-trees-flip-tree': { pattern: 'trees', answer: 'Swap children' },
  'prep-matrices-nearest-bikes': {
    pattern: 'matrices',
    answer: 'Nearest pair by Manhattan distance',
  },
  'prep-arrays-merge-two-sorted-arrays': { pattern: 'arrays', answer: 'Merge from end' },
  'imp-32-generate-binary-strings': {
    pattern: 'backtracking',
    answer: 'DFS generate binary strings',
  },
  'imp-0-04-graph-traversal': { pattern: 'graphs', answer: 'DFS and BFS traversal' },
  'imp-0-05-has-path-from-source-to-destination': { pattern: 'graphs', answer: 'BFS reachability' },
  'insertion-sort': { pattern: 'sorting', answer: 'Insertion sort' },
  'prep-intervals-schedule-meetings': {
    pattern: 'intervals',
    answer: 'Sort by start + adjacency check',
  },
  'prep-math-add-binary': { pattern: 'math', answer: 'Binary string addition' },
  'prep-streams-io-check-palindrome-in-stream': {
    pattern: 'streams-io',
    answer: 'Buffered mirror compare',
  },
  'prep-design-design-parking-system': { pattern: 'design', answer: 'Fixed-capacity counters' },
} as const satisfies Record<string, PublicRecallEntry>;

export type FreePracticeRecallId = keyof typeof FREE_PRACTICE_RECALL_CONTRACT;

// Compile-time check: every curated Free Practice step must appear in the recall contract.
const _freePracticeRecallCoverageCheck: Record<FreePracticeItemId, PublicRecallEntry> =
  FREE_PRACTICE_RECALL_CONTRACT;
void _freePracticeRecallCoverageCheck;
