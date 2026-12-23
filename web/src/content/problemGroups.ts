import { canonicalItemId } from '@/lib/content/itemAliases';

/**
 * Clusters of catalog problems that share the same solution idea. The first
 * member of each group is the canonical/representative problem.
 */
export interface ProblemGroup {
  id: string;
  title: string;
  idea: string;
  memberIds: readonly string[];
}

export const PROBLEM_GROUPS: readonly ProblemGroup[] = [
  {
    id: 'bfs-shortest-path',
    title: 'BFS shortest path',
    idea: 'Level-by-level BFS from the source, counting layers until the target is reached.',
    memberIds: [
      'imp-0-01-bfs-shortest-reach',
      'imp-0-03-find-shortest-path-with-bfs',
      'imp-0-05-has-path-from-source-to-destination',
      'imp-12-shortest-path-in-binary-matrix',
      'imp-0-07-shortest-distance-from-all-buildings',
    ],
  },
  {
    id: 'bfs-state-space',
    title: 'BFS over states',
    idea: 'BFS where each node is an augmented state (position plus budget), not just a cell.',
    memberIds: ['imp-11-shortest-path-in-a-grid-with-obstacles-eliminati', 'imp-80-race-car'],
  },
  {
    id: 'bfs-word-transform',
    title: 'BFS word transform',
    idea: 'BFS over strings, expanding each by one legal edit until the goal appears.',
    memberIds: ['imp-10-word-ladder', 'imp-3-remove-invalid-parentheses'],
  },
  {
    id: 'dfs-flood-fill',
    title: 'Flood fill',
    idea: 'DFS/BFS from each unvisited cell, marking the whole connected region as seen.',
    memberIds: [
      'number-of-islands',
      'prep-matrices-max-region',
      'prep-matrices-find-path-between-cells',
      'imp-16-detonate-the-maximum-bombs',
      'imp-0-04-graph-traversal',
    ],
  },
  {
    id: 'topological-sort',
    title: 'Topological sort',
    idea: 'Order nodes by repeatedly taking zero in-degree nodes (Kahn) or by DFS postorder.',
    memberIds: [
      'course-schedule',
      'topological-sort',
      'imp-2-alien-dictionary',
      'imp-15-find-all-possible-recipes-from-given-supplies',
    ],
  },
  {
    id: 'union-find',
    title: 'Union-Find',
    idea: 'Union connected elements into disjoint sets and query components via find with path compression.',
    memberIds: [
      'union-find',
      'imp-8-merging-communities',
      'imp-9-similar-string-groups',
      'imp-14-the-earliest-moment-when-everyone-become-friends',
      'imp-18-number-of-good-paths',
      'imp-1-subset-component',
      'prep-hash-maps-remove-duplicate-contacts',
    ],
  },
  {
    id: 'dijkstra',
    title: 'Dijkstra',
    idea: 'Grow shortest distances with a min-heap, always settling the cheapest frontier node.',
    memberIds: ['dijkstra', 'imp-5-swim-in-rising-water'],
  },
  {
    id: 'memoized-clone',
    title: 'Memoized clone',
    idea: 'Copy a linked structure by mapping each original node to its clone before wiring pointers.',
    memberIds: [
      'imp-0-02-clone-graph',
      'prep-linked-lists-deep-copy-random-pointers',
      'prep-linked-lists-copy-list-with-random-pointer',
    ],
  },
  {
    id: 'include-exclude-enumeration',
    title: 'Include/exclude',
    idea: 'At each element branch on take vs skip, recursing on the rest.',
    memberIds: [
      'subsets',
      'imp-27-combinations',
      'imp-29-combination-sum-ii',
      'imp-37-maximum-length-of-a-concatenated-string-with-uni',
    ],
  },
  {
    id: 'choice-list-dfs',
    title: 'Choice-list DFS',
    idea: 'DFS over positions, appending each allowed choice and recursing to the next slot.',
    memberIds: [
      'imp-36-letter-combinations-of-a-phone-number',
      'imp-28-combination-of-subset-strings',
      'imp-42-cartesian-product-of-multiple-arrays',
      'imp-32-generate-binary-strings',
    ],
  },
  {
    id: 'constrained-generation',
    title: 'Constrained generation',
    idea: 'Build the output character by character, pruning branches that violate the invariant.',
    memberIds: [
      'imp-34-generate-parentheses',
      'imp-33-strobogrammatic-number-ii',
      'imp-31-expression-add-operators',
    ],
  },
  {
    id: 'prefix-partition',
    title: 'Prefix partition',
    idea: 'Try every valid prefix, then recurse on the remaining suffix.',
    memberIds: ['imp-40-restore-ip-addresses', 'imp-30-decode-numbers'],
  },
  {
    id: 'swap-permutations',
    title: 'Swap permutations',
    idea: 'Fix each index by swapping in every candidate, recurse, then swap back.',
    memberIds: ['imp-41-permutations', 'imp-43-permutations'],
  },
  {
    id: 'grid-word-search',
    title: 'Grid word search',
    idea: 'DFS from each cell along matching letters, marking cells visited on the current path.',
    memberIds: [
      'imp-44-word-search',
      'prep-matrices-word-search-on-board',
      'imp-45-word-search-ii',
      'prep-matrices-check-if-word-can-be-placed-in-crossword',
    ],
  },
  {
    id: 'dfs-path-enumeration',
    title: 'Path enumeration',
    idea: 'DFS carrying the current path, emitting it at every terminal node, then backtracking.',
    memberIds: [
      'imp-0-06-print-all-paths-from-source-to-destination',
      'prep-trees-print-all-root-to-leaf-paths',
      'imp-13-robot-room-cleaner',
    ],
  },
  {
    id: 'boundary-binary-search',
    title: 'Boundary search',
    idea: 'Binary search for the first index where a monotonic predicate flips.',
    memberIds: [
      'binary-search',
      'imp-48-find-smallest-letter-greater-than-target',
      'imp-53-find-first-and-last-position-of-element-in-sorte',
      'imp-50-find-right-interval',
      'imp-51-missing-number-in-arithmetic-progression',
      'imp-52-missing-number',
      'prep-math-square-root',
    ],
  },
  {
    id: 'rotated-peak-search',
    title: 'Rotated/peak search',
    idea: 'Binary search using which half is locally ordered to decide where to go next.',
    memberIds: ['imp-46-search-in-rotated-sorted-array', 'imp-54-find-peak-element'],
  },
  {
    id: 'binary-search-on-answer',
    title: 'Search on answer',
    idea: 'Binary search the answer value, checking feasibility with a linear scan.',
    memberIds: [
      'imp-47-maximum-length-of-ribbon-cut',
      'prep-hash-maps-find-x-to-make-array-sum-to-k',
    ],
  },
  {
    id: 'staircase-search',
    title: 'Staircase search',
    idea: 'Start at a matrix corner and step along a row or column based on the comparison.',
    memberIds: [
      'prep-matrices-search-in-sorted-matrix',
      'prep-matrices-search-a-2d-matrix-ii',
      'imp-55-leftmost-column-with-at-least-a-one',
    ],
  },
  {
    id: 'quickselect',
    title: 'Quickselect',
    idea: 'Partition around a pivot and recurse only into the side holding the k-th element.',
    memberIds: ['imp-49-kth-largest-element-in-an-array', 'prep-hash-maps-find-kth-largest'],
  },
  {
    id: 'converging-two-pointers',
    title: 'Converging pointers',
    idea: 'Two pointers move inward from both ends based on a comparison.',
    memberIds: [
      'two-sum-sorted',
      'prep-sorting-3sum',
      'prep-arrays-trap-most-water',
      'prep-arrays-trap-rain-water',
      'prep-stacks-queues-trapping-rain-water',
      'imp-56-squares-of-a-sorted-array',
      'prep-arrays-find-intersection-of-two-sorted',
      'prep-strings-is-palindrome',
      'prep-arrays-reverse-array',
      'prep-strings-swap-adjacent-in-lr-string',
    ],
  },
  {
    id: 'read-write-compaction',
    title: 'Read/write compaction',
    idea: 'A slow write pointer keeps surviving elements while a fast read pointer scans.',
    memberIds: ['prep-arrays-move-all-zeros-to-end', 'prep-arrays-remove-duplicates-in-place'],
  },
  {
    id: 'floyd-cycle',
    title: "Floyd's cycle",
    idea: 'Fast and slow pointers meet inside a cycle, then one resets to find its start.',
    memberIds: [
      'linked-list-cycle',
      'prep-linked-lists-detect-loop',
      'prep-arrays-find-duplicate-number',
    ],
  },
  {
    id: 'pointer-switch-intersection',
    title: 'Pointer switch',
    idea: 'Walk two chains, switching heads at the end so both cover equal length and meet.',
    memberIds: [
      'prep-linked-lists-find-intersection-of-two-lists',
      'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
    ],
  },
  {
    id: 'greedy-subsequence-match',
    title: 'Subsequence match',
    idea: 'Greedily advance a pointer through the target for each source character.',
    memberIds: [
      'prep-strings-shortest-way-to-form-string',
      'prep-strings-number-of-matching-subsequences',
    ],
  },
  {
    id: 'pointer-reversal',
    title: 'Pointer reversal',
    idea: 'Iterate with prev/curr, flipping each next pointer in place.',
    memberIds: [
      'reverse-linked-list',
      'prep-linked-lists-reverse-linked-list',
      'prep-linked-lists-reverse-nodes-in-k-group',
    ],
  },
  {
    id: 'two-way-merge',
    title: 'Two-way merge',
    idea: 'Repeatedly take the smaller head of two sorted sequences.',
    memberIds: [
      'prep-linked-lists-merge-two-sorted-lists',
      'prep-arrays-merge-two-sorted-arrays',
      'prep-linked-lists-sort-linked-list',
    ],
  },
  {
    id: 'k-way-merge',
    title: 'K-way merge',
    idea: 'A min-heap of current heads pops the global smallest across k sorted sources.',
    memberIds: [
      'prep-linked-lists-merge-k-sorted-lists',
      'prep-streams-io-merge-k-sorted-streams-in-one',
    ],
  },
  {
    id: 'top-k-heap',
    title: 'Top-K heap',
    idea: 'Keep a size-k min-heap; pop on overflow so the k largest remain.',
    memberIds: ['prep-streams-io-find-kth-largest-in-stream', 'heap-operations'],
  },
  {
    id: 'top-k-frequency',
    title: 'Top-K frequent',
    idea: 'Count frequencies, then select the k best via heap or bucket sort.',
    memberIds: [
      'prep-hash-maps-find-top-k-frequent-elements',
      'prep-sorting-top-k-frequent-elements',
      'prep-hash-maps-find-top-k-tweet-words-in-last',
    ],
  },
  {
    id: 'two-heaps-median',
    title: 'Two heaps',
    idea: 'Balance a max-heap of the low half against a min-heap of the high half.',
    memberIds: [
      'prep-streams-io-find-median-in-stream',
      'prep-design-find-median-from-data-stream',
      'prep-design-sequentially-ordinal-rank-tracker',
    ],
  },
  {
    id: 'heap-scheduling',
    title: 'Heap scheduling',
    idea: 'A min-heap ordered by availability time assigns each task to the earliest free slot.',
    memberIds: [
      'prep-design-meeting-rooms-iii',
      'prep-design-find-servers-that-handled-most-number-of-requests',
      'prep-arrays-task-scheduler',
    ],
  },
  {
    id: 'need-have-window',
    title: 'Need/have window',
    idea: 'Expand right adding counts, shrink left once all needs are covered, track the best window.',
    memberIds: [
      'prep-strings-min-window-substring',
      'prep-sliding-window-minimum-window-substring',
      'prep-strings-shortest-subarray-contains-all',
      'longest-substring',
      'prep-strings-longest-substring-with-unique',
    ],
  },
  {
    id: 'fixed-window',
    title: 'Fixed window',
    idea: 'Slide a constant-size window, adding the entering element and removing the leaving one.',
    memberIds: [
      'max-subarray-sum-k',
      'prep-arrays-max-sum-of-subarray-size-k',
      'prep-stacks-queues-find-moving-average-in-sliding',
      'prep-strings-find-anagram-substring-indices',
    ],
  },
  {
    id: 'monotonic-deque-window',
    title: 'Monotonic deque',
    idea: 'A deque keeps candidate maxima in decreasing order; the front is the window max.',
    memberIds: [
      'prep-stacks-queues-find-max-in-sliding-window',
      'prep-stacks-queues-implement-queue-with-max',
    ],
  },
  {
    id: 'monotonic-stack',
    title: 'Monotonic stack',
    idea: 'A stack of increasing values; each pop resolves the popped element against the new one.',
    memberIds: [
      'prep-arrays-max-rectangle-in-histogram',
      'imp-70-maximal-rectangle',
      'prep-sorting-max-chunks-to-make-sorted-ii',
    ],
  },
  {
    id: 'bracket-matching',
    title: 'Bracket matching',
    idea: 'Push opens, pop on close; imbalances mark invalid positions.',
    memberIds: [
      'prep-stacks-queues-validate-parentheses',
      'prep-strings-minimum-remove-to-make-valid-parentheses',
      'prep-strings-minimum-add-to-make-parentheses-valid',
      'imp-69-longest-valid-parentheses',
    ],
  },
  {
    id: 'expression-parsing',
    title: 'Expression parsing',
    idea: 'A stack holds pending operands, operators, or frames while scanning tokens.',
    memberIds: [
      'prep-stacks-queues-calculate-infix',
      'prep-stacks-queues-calculate-postfix',
      'prep-stacks-queues-infix-to-postfix',
      'prep-stacks-queues-prefix-to-postfix',
      'prep-stacks-queues-basic-calculator',
      'prep-math-basic-calculator-ii',
      'prep-stacks-queues-decode-string',
      'prep-stacks-queues-simplify-path',
      'prep-design-exclusive-time-of-functions',
      'prep-design-design-an-expression-tree-with-evaluate-function',
    ],
  },
  {
    id: 'fibonacci-1d-dp',
    title: '1D DP',
    idea: 'dp[i] combines a constant number of earlier states, filled left to right.',
    memberIds: [
      'climbing-stairs',
      'prep-math-fibonacci-number',
      'imp-78-decode-ways',
      'prep-strings-word-break',
      'imp-62-filling-bookcase-shelves',
      'imp-75-minimum-deletions-to-make-string-balanced',
    ],
  },
  {
    id: 'unbounded-knapsack',
    title: 'Unbounded knapsack',
    idea: 'dp[amount] improves by reusing each option unlimited times.',
    memberIds: ['imp-59-coin-change', 'imp-60-coin-change-ii', 'imp-64-perfect-squares'],
  },
  {
    id: 'two-string-alignment-dp',
    title: 'String alignment DP',
    idea: 'dp[i][j] aligns prefixes of two strings via match/insert/delete transitions.',
    memberIds: [
      'edit-distance',
      'imp-65-longest-common-subsequence',
      'imp-76-distinct-subsequences',
      'imp-82-regular-expression-matching',
      'imp-57-check-if-an-original-string-exists-given-two-enc',
    ],
  },
  {
    id: 'palindromic-interval-dp',
    title: 'Interval DP',
    idea: 'dp over substrings [i..j], matching the ends or taking the best inner split.',
    memberIds: [
      'imp-67-longest-palindromic-subsequence',
      'imp-85-valid-palindrome-iii',
      'prep-strings-min-insertions-to-form-palin',
    ],
  },
  {
    id: 'grid-path-dp',
    title: 'Grid path DP',
    idea: 'dp[r][c] extends from the top and left neighbors across the grid.',
    memberIds: [
      'imp-74-minimum-path-sum',
      'imp-77-unique-paths',
      'imp-71-maximal-square',
      'prep-matrices-longest-line-of-consecutive-one-in-matrix',
      'imp-73-maximum-number-of-points-with-cost',
    ],
  },
  {
    id: 'grid-dfs-memo',
    title: 'Grid DFS + memo',
    idea: 'DFS from each cell with a memoized best so every cell is solved once.',
    memberIds: [
      'prep-matrices-longest-increasing-path-in-a-matrix',
      'prep-matrices-longest-increasing-path',
    ],
  },
  {
    id: 'lis',
    title: 'Longest increasing subsequence',
    idea: 'dp[i] is the best chain ending at i, extended from smaller earlier elements.',
    memberIds: ['imp-66-longest-increasing-subsequence', 'imp-68-longest-string-chain'],
  },
  {
    id: 'kadane-running-best',
    title: 'Kadane',
    idea: 'Track the best value ending here; extend or restart at each element.',
    memberIds: ['prep-arrays-max-profit-selling-stocks', 'prep-arrays-max-product-of-subarray'],
  },
  {
    id: 'interval-merge',
    title: 'Interval merge',
    idea: 'Sort by start and fold overlapping intervals into a running merged one.',
    memberIds: [
      'prep-intervals-merge-intervals',
      'prep-intervals-insert-interval',
      'prep-intervals-count-intervals-range',
      'prep-intervals-schedule-meetings',
      'interval-scheduling',
      'prep-design-my-calendar-i',
      'prep-design-range-module',
    ],
  },
  {
    id: 'sweep-line',
    title: 'Sweep line',
    idea: 'Turn intervals into +1/-1 events, sort, and scan a running count.',
    memberIds: [
      'prep-intervals-meeting-rooms-ii',
      'prep-hash-maps-find-year-with-most-population',
      'prep-intervals-draw-skyline',
      'prep-prefix-sum-array-manipulation',
    ],
  },
  {
    id: 'prefix-sum-map',
    title: 'Prefix sum + map',
    idea: 'Hash seen prefix sums; sum-k lookups count subarrays ending here.',
    memberIds: [
      'prep-prefix-sum-subarray-sum-equals-k',
      'prep-prefix-sum-continuous-subarray-sum',
      'prep-trees-path-sum-to-k',
    ],
  },
  {
    id: 'prefix-suffix-sweep',
    title: 'Prefix/suffix sweep',
    idea: 'Precompute running aggregates from both directions and combine per index.',
    memberIds: [
      'prep-arrays-self-exclude-product',
      'imp-81-range-sum-query-2d-immutable',
      'prep-stacks-queues-buildings-with-an-ocean-view',
    ],
  },
  {
    id: 'frequency-counting',
    title: 'Frequency counting',
    idea: 'Count occurrences in a hash map, then answer by comparing counts.',
    memberIds: [
      'prep-strings-is-anagram',
      'prep-strings-ransom-note',
      'prep-strings-find-first-unique-character',
      'prep-hash-maps-get-all-element-counts',
      'prep-hash-maps-find-most-popular-cost-books',
      'prep-strings-custom-sort-string',
      'prep-strings-find-all-subset-words',
    ],
  },
  {
    id: 'canonical-key-grouping',
    title: 'Canonical key grouping',
    idea: 'Map each string to a canonical key and bucket equals together.',
    memberIds: [
      'prep-strings-group-anagrams',
      'prep-strings-group-shifted-strings',
      'prep-strings-strings-differ-by-one-character',
      'prep-strings-find-repeated-substrings-size-k',
      'prep-strings-count-words-obtained-after-adding-a-letter',
    ],
  },
  {
    id: 'xor-bit-tricks',
    title: 'XOR/bit tricks',
    idea: 'Exploit XOR self-cancellation and bit masks to isolate the answer.',
    memberIds: [
      'prep-math-find-single-number',
      'prep-math-find-missing-number',
      'prep-arrays-find-duplicate-and-missing',
      'prep-math-hamming-distance',
      'prep-math-count-set-bits-in-number',
      'prep-math-power-two',
      'prep-math-is-binary',
      'prep-math-is-odd-number',
    ],
  },
  {
    id: 'postorder-aggregation',
    title: 'Postorder aggregation',
    idea: 'Recurse into children first, then combine their results at the parent.',
    memberIds: [
      'prep-trees-get-height',
      'prep-trees-nary-tree-height',
      'prep-trees-get-diameter',
      'prep-trees-nary-tree-diameter',
      'prep-trees-is-balanced',
      'prep-trees-binary-tree-maximum-path-sum',
      'prep-trees-longest-path-with-different-adjacent-characters',
      'prep-trees-sum-of-nodes',
      'prep-trees-find-leaves-of-binary-tree',
      'prep-trees-print-leaves',
      'prep-trees-count-good-nodes-in-binary-tree',
    ],
  },
  {
    id: 'level-order-bfs',
    title: 'Level-order BFS',
    idea: 'Queue-driven BFS processing the tree one level at a time.',
    memberIds: [
      'prep-trees-level-order',
      'prep-trees-nary-tree-level-order',
      'prep-trees-binary-tree-zigzag-level-order-traversal',
      'prep-trees-print-side-view',
      'prep-trees-binary-tree-right-side-view',
      'prep-trees-is-complete',
      'prep-trees-populate-next-pointers-to-right',
      'prep-trees-print-vertical',
      'prep-trees-binary-tree-vertical-order-traversal',
      'prep-trees-vertical-order-traversal-of-a-binary-tree',
    ],
  },
  {
    id: 'iterative-traversal-stack',
    title: 'Iterative traversal',
    idea: 'An explicit stack simulates recursion, pausing and resuming the walk.',
    memberIds: [
      'prep-trees-binary-tree-traversal-iteratively',
      'prep-trees-nary-tree-traversal-iteratively',
      'prep-trees-binary-search-tree-iterator',
      'prep-streams-io-binary-tree-in-order-iterator',
      'prep-trees-nary-tree-monarchy-succession',
    ],
  },
  {
    id: 'bst-inorder-invariant',
    title: 'BST inorder',
    idea: 'Inorder traversal of a BST yields sorted order; exploit or repair that invariant.',
    memberIds: [
      'prep-trees-is-bst',
      'prep-trees-recover-binary-search-tree',
      'prep-trees-find-kth-largest-in-bst',
      'prep-trees-inorder-successor-in-bst',
      'prep-trees-convert-binary-tree-to-doubly',
      'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list',
    ],
  },
  {
    id: 'balanced-bst-from-sorted',
    title: 'BST from sorted',
    idea: 'Recurse on the middle element as root to keep both halves balanced.',
    memberIds: [
      'prep-trees-convert-sorted-array-to-bst',
      'prep-trees-convert-sorted-linked-list-to-bst',
    ],
  },
  {
    id: 'tree-structural-compare',
    title: 'Structural compare',
    idea: 'Recursively compare node pairs, descending both structures in lockstep.',
    memberIds: ['prep-trees-is-symmetric', 'prep-trees-is-subtree', 'prep-trees-flip-tree'],
  },
  {
    id: 'lca',
    title: 'Lowest common ancestor',
    idea: 'Recurse both subtrees; the first node seeing targets on both sides is the LCA.',
    memberIds: [
      'prep-trees-lowest-common-ancestor-of-a-binary-tree',
      'prep-trees-nary-tree-lowest-common-ancestor',
      'prep-trees-find-distance-of-two-nodes',
      'prep-trees-nary-tree-distance-of-two-nodes',
      'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another',
    ],
  },
  {
    id: 'tree-serialization',
    title: 'Tree serialization',
    idea: 'Encode the tree with null markers in a fixed traversal order and rebuild by replaying it.',
    memberIds: [
      'prep-trees-serialize-and-deserialize-binary-tree',
      'prep-trees-serialize-and-deserialize',
    ],
  },
  {
    id: 'trie-prefix-tree',
    title: 'Trie',
    idea: 'Store words along shared character paths for prefix queries.',
    memberIds: [
      'trie',
      'prep-tries-implement-trie-methods',
      'prep-design-phone-directory',
      'prep-design-dictionary-and-spell',
      'prep-strings-sum-of-prefix-scores-of-strings',
    ],
  },
  {
    id: 'digit-carry-arithmetic',
    title: 'Digit carry',
    idea: 'Process digits right to left, carrying overflow like grade-school arithmetic.',
    memberIds: [
      'prep-math-add-two-big-string-numbers',
      'prep-math-add-binary',
      'prep-linked-lists-add-two-numbers',
      'prep-math-multiply-string-numbers',
      'prep-math-multiply-strings',
      'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation',
    ],
  },
  {
    id: 'binary-exponentiation',
    title: 'Fast power',
    idea: 'Square the base while halving the exponent.',
    memberIds: ['prep-math-powx-n', 'prep-math-power-x-of-y'],
  },
  {
    id: 'base-conversion',
    title: 'Base conversion',
    idea: 'Repeated divmod by the base yields digits; multiply-accumulate converts back.',
    memberIds: [
      'prep-math-convert-decimal-to-base-n',
      'prep-math-base-26-encoding',
      'prep-design-tiny-url',
    ],
  },
  {
    id: 'next-permutation',
    title: 'Next permutation',
    idea: 'Find the rightmost ascent, swap in the next larger digit, reverse the suffix.',
    memberIds: ['prep-arrays-next-permutation', 'prep-math-next-greater-element-iii'],
  },
  {
    id: 'reverse-segments',
    title: 'Reverse segments',
    idea: 'Reverse the whole sequence, then reverse each segment to restore local order.',
    memberIds: [
      'prep-arrays-rotate-array',
      'prep-strings-reverse-words',
      'prep-strings-reverse-words-in-a-string',
    ],
  },
  {
    id: 'digit-loop',
    title: 'Digit loop',
    idea: 'Peel digits with modulo and division in a loop.',
    memberIds: [
      'prep-math-reverse-number',
      'prep-math-is-palindromic-number',
      'prep-math-sum-of-digits',
    ],
  },
  {
    id: 'sort-by-key-sweep',
    title: 'Sort by key + sweep',
    idea: 'Sort by a computed key, then sweep once to select or aggregate.',
    memberIds: [
      'prep-math-k-closest-points-to-origin',
      'prep-hash-maps-find-k-closest-to-center',
      'prep-sorting-sort-integers-by-the-power-value',
      'prep-sorting-the-number-of-weak-characters-in-the-game',
      'prep-math-maximum-number-of-visible-points',
    ],
  },
  {
    id: 'greedy-line-packing',
    title: 'Greedy line packing',
    idea: 'Greedily fill each line with words that fit before moving on.',
    memberIds: [
      'prep-strings-text-justification',
      'prep-strings-word-wrap',
      'imp-83-sentence-screen-fitting',
    ],
  },
  {
    id: 'in-place-matrix-transform',
    title: 'In-place transform',
    idea: 'Use first row/column or index math as markers to rewrite the matrix in place.',
    memberIds: [
      'prep-matrices-fill-rows-and-columns-with-1s',
      'prep-matrices-rotate-matrix-by-90-degrees',
      'prep-matrices-remove-all-ones-with-row-and-column-flips',
    ],
  },
  {
    id: 'boundary-simulation',
    title: 'Boundary simulation',
    idea: 'Walk the matrix with direction vectors, shrinking bounds as layers finish.',
    memberIds: [
      'prep-matrices-spiral-matrix',
      'prep-matrices-print-matrix-in-spiral-order',
      'prep-matrices-diagonal-traverse',
    ],
  },
  {
    id: 'rate-limiting',
    title: 'Rate limiting',
    idea: 'Track last-seen timestamps per key and admit only outside the window.',
    memberIds: ['prep-streams-io-rate-limiter-iterator', 'prep-design-logger-rate-limiter'],
  },
  {
    id: 'filesystem-walk',
    title: 'Filesystem walk',
    idea: 'Recursive DFS over directory nodes, acting on each entry.',
    memberIds: [
      'prep-streams-io-clean-directories-recursively',
      'prep-streams-io-find-files-size-larger-than-5m',
      'prep-design-design-in-memory-file-system',
    ],
  },
  {
    id: 'buffered-iterators',
    title: 'Buffered iterators',
    idea: 'Wrap a chunked source, buffering leftovers between reads.',
    memberIds: [
      'prep-design-read-n-characters-given-read4-ii-call-multiple-times',
      'prep-design-rle-iterator',
      'prep-streams-io-file-line-iterator',
    ],
  },
  {
    id: 'snapshot-state',
    title: 'Snapshot state',
    idea: 'Store per-key version history and binary search it at snapshot reads.',
    memberIds: ['prep-design-snapshot-array', 'prep-design-version-control-snapshot'],
  },
  {
    id: 'sorting-visualized',
    title: 'Classic sorts',
    idea: 'The canonical comparison sorts, visualized step by step.',
    memberIds: [
      'bubble-sort',
      'selection-sort',
      'insertion-sort',
      'merge-sort',
      'quick-sort',
      'heap-sort',
    ],
  },
];

const GROUPS_BY_ID = new Map(PROBLEM_GROUPS.map((group) => [group.id, group]));

function buildGroupIdByItem(): ReadonlyMap<string, string> {
  const byItem = new Map<string, string>();
  for (const group of PROBLEM_GROUPS) {
    for (const memberId of group.memberIds) {
      byItem.set(memberId, group.id);
      const canonical = canonicalItemId(memberId);
      if (!byItem.has(canonical)) byItem.set(canonical, group.id);
    }
  }
  return byItem;
}

const GROUP_ID_BY_ITEM = buildGroupIdByItem();

/** The id of the group containing the given item, if any. */
export function groupIdForItem(itemId: string): string | undefined {
  return GROUP_ID_BY_ITEM.get(itemId) ?? GROUP_ID_BY_ITEM.get(canonicalItemId(itemId));
}

export type GroupedProblemEntry<T extends { id: string }> =
  { kind: 'single'; item: T } | { kind: 'stack'; group: ProblemGroup; items: T[] };

/**
 * Collapse a flat item list into singles and stacks. A stack forms only when
 * at least two members of a group are present; it takes the position of the
 * first member encountered and keeps the members in list order.
 */
export function groupProblemItems<T extends { id: string }>(
  items: readonly T[],
): Array<GroupedProblemEntry<T>> {
  const membersByGroup = new Map<string, T[]>();
  for (const item of items) {
    const groupId = groupIdForItem(item.id);
    if (!groupId) continue;
    const members = membersByGroup.get(groupId);
    if (members) members.push(item);
    else membersByGroup.set(groupId, [item]);
  }

  const out: Array<GroupedProblemEntry<T>> = [];
  const emitted = new Set<string>();
  for (const item of items) {
    const groupId = groupIdForItem(item.id);
    if (!groupId) {
      out.push({ kind: 'single', item });
      continue;
    }
    const members = membersByGroup.get(groupId) ?? [];
    if (members.length < 2) {
      out.push({ kind: 'single', item });
      continue;
    }
    if (emitted.has(groupId)) continue;
    emitted.add(groupId);
    out.push({ kind: 'stack', group: GROUPS_BY_ID.get(groupId)!, items: members });
  }
  return out;
}
