export const ARRAYS_DEPTH_ITEM_IDS = [
  'two-sum-sorted',
  'max-subarray-sum-k',
  'longest-substring',
  'bubble-sort',
  'selection-sort',
  'insertion-sort',
  'merge-sort',
  'quick-sort',
  'heap-sort',
  'prep-arrays-find-duplicate-and-missing',
  'prep-arrays-find-duplicate-number',
  'prep-arrays-find-intersection-of-two-sorted',
  'prep-arrays-find-majority-element',
  'prep-arrays-jump-game',
  'prep-arrays-max-product-of-subarray',
  'prep-arrays-max-profit-selling-stocks',
  'prep-arrays-max-rectangle-in-histogram',
  'prep-arrays-max-sum-of-subarray-size-k',
  'prep-arrays-merge-two-sorted-arrays',
  'prep-arrays-move-all-zeros-to-end',
  'prep-arrays-next-permutation',
  'prep-arrays-remove-duplicates-in-place',
  'prep-arrays-reverse-array',
  'prep-arrays-rotate-array',
  'prep-arrays-self-exclude-product',
  'prep-arrays-task-scheduler',
  'prep-arrays-trap-most-water',
  'prep-arrays-trap-rain-water',
  'prep-arrays-two-sum',
] as const;

/**
 * Sorting algorithms authored with the Arrays depth set (their plates live
 * there) but taught in the Sorting wing since migration 374, so the room names
 * that wing.
 */
export const SORTING_ALGORITHM_DEPTH_ITEM_IDS: ReadonlySet<string> = new Set([
  'bubble-sort',
  'selection-sort',
  'insertion-sort',
  'merge-sort',
  'quick-sort',
  'heap-sort',
]);

export const DYNAMIC_PROGRAMMING_DEPTH_ITEM_IDS = [
  'climbing-stairs',
  'edit-distance',
  'imp-57-check-if-an-original-string-exists-given-two-enc',
  'imp-59-coin-change',
  'imp-60-coin-change-ii',
  'imp-62-filling-bookcase-shelves',
  'imp-63-0-1-knapsack',
  'imp-64-perfect-squares',
  'imp-65-longest-common-subsequence',
  'imp-66-longest-increasing-subsequence',
  'imp-67-longest-palindromic-subsequence',
  'imp-68-longest-string-chain',
  'imp-69-longest-valid-parentheses',
  'imp-70-maximal-rectangle',
  'imp-71-maximal-square',
  'imp-72-maximum-and-sum-of-array',
  'imp-73-maximum-number-of-points-with-cost',
  'imp-74-minimum-path-sum',
  'imp-75-minimum-deletions-to-make-string-balanced',
  'imp-76-distinct-subsequences',
  'imp-77-unique-paths',
  'imp-78-decode-ways',
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-',
  'imp-80-race-car',
  'imp-81-range-sum-query-2d-immutable',
  'imp-82-regular-expression-matching',
  'imp-83-sentence-screen-fitting',
  'imp-84-student-attendance-record-ii',
  'imp-85-valid-palindrome-iii',
] as const;

export const COURSE_DEPTH_PLUGIN_ALIASES: Readonly<Record<string, string>> = {
  'climbing-stairs': 'imp-58-climbing-stairs',
  'edit-distance': 'imp-61-edit-distance',
};
