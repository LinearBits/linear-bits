import { staticCatalog } from '@/content/staticCatalog';
import { getPluginMeta, type PluginMetaEntry } from '@/core/pluginMetaLookup';
import {
  buildProblemDojoDefinition,
  buildProblemDojoDescriptor,
} from './buildProblemDojoDefinition';
import {
  isProblemDojoGameId,
  pluginIdFromProblemDojoGameId,
  tryProblemDojoGameIdForPlugin,
  type ProblemDojoGameId,
} from './problemDojoGameId';
import type { ProblemDojoTrainingModel } from './problemDojoTraining';
import type { ProblemDojoCatalogDescriptor, ProblemDojoDefinition } from './problemDojoTypes';

const PROBLEM_DOJO_META: Record<
  string,
  Pick<PluginMetaEntry, 'pattern' | 'timeComplexity' | 'spaceComplexity'>
> = {
  'prep-hash-maps-get-all-element-counts': {
    pattern: 'Frequency map',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
  },
  'prep-database-department-top-three-salaries': {
    pattern: 'DENSE_RANK per department',
    timeComplexity: 'O(n log n)',
    spaceComplexity: 'O(n)',
  },
  'heap-operations': {
    pattern: 'Binary min-heap',
    timeComplexity: 'O(log n) per insert/extract',
    spaceComplexity: 'O(n)',
  },
  'prep-tries-implement-trie-methods': {
    pattern: 'Trie with 26-way branching',
    timeComplexity: 'O(s) insert, O(s) search/prefix',
    spaceComplexity: 'O(s) insert, O(1) search/prefix',
  },
  'reverse-linked-list': {
    pattern: 'In-place pointer reversal',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  'prep-matrices-search-in-sorted-matrix': {
    pattern: 'Staircase search from top-right',
    timeComplexity: 'O(m+n)',
    spaceComplexity: 'O(1)',
  },
  'prep-matrices-spiral-matrix': {
    pattern: 'Boundary Simulation',
    timeComplexity: 'O(m·n)',
    spaceComplexity: 'O(1)',
  },
  'tree-traversals': {
    pattern: 'Depth-first and breadth-first tree traversal',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
  },
  'two-sum-sorted': {
    pattern: 'Opposing two pointers',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  'prep-strings-is-palindrome': {
    pattern: 'Two pointers',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  'prep-stacks-queues-validate-parentheses': {
    pattern: 'Stack bracket matching',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
  },
  'prep-sorting-3sum': {
    pattern: 'Sort + Two Pointers',
    timeComplexity: 'O(n²)',
    spaceComplexity: 'O(1)',
  },
  'binary-search': {
    pattern: 'Iterative binary search',
    timeComplexity: 'O(log n)',
    spaceComplexity: 'O(1)',
  },
  'imp-58-climbing-stairs': {
    pattern: '1D DP / Fibonacci',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  'imp-61-edit-distance': {
    pattern: 'Two-dimensional edit-distance dynamic programming',
    timeComplexity: 'O(m*n)',
    spaceComplexity: 'O(m*n)',
  },
  'prep-streams-io-file-line-iterator': {
    pattern: 'Buffered line iterator',
    timeComplexity: 'O(file size)',
    spaceComplexity: 'O(longest line)',
  },
  'interval-scheduling': {
    pattern: 'Earliest-finish-time greedy selection',
    timeComplexity: 'O(n log n)',
    spaceComplexity: 'O(n)',
  },
  'prep-design-lru-cache': {
    pattern: 'Hash map + doubly linked list LRU',
    timeComplexity: 'O(1) get/put',
    spaceComplexity: 'O(capacity)',
  },
  'prep-intervals-merge-intervals': {
    pattern: 'Sort-by-Start Interval Sweep + Merge',
    timeComplexity: 'O(n log n)',
    spaceComplexity: 'O(n)',
  },
  'prep-sliding-window-minimum-window-substring': {
    pattern: 'Sliding Window with freq array',
    timeComplexity: 'O(m+n)',
    spaceComplexity: 'O(1)',
  },
  'imp-24-number-of-islands': {
    pattern: 'Grid flood fill',
    timeComplexity: 'O(m·n)',
    spaceComplexity: 'O(m·n)',
  },
  'prep-math-powx-n': {
    pattern: 'Binary exponentiation',
    timeComplexity: 'O(log n)',
    spaceComplexity: 'O(1)',
  },
  'prep-prefix-sum-subarray-sum-equals-k': {
    pattern: 'Prefix Sum Map',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
  },
  'imp-26-subsets': {
    pattern: 'Subsets via start-index recursion',
    timeComplexity: 'O(n * 2^n)',
    spaceComplexity: 'O(n * 2^n)',
  },
  'imp-0-08-topological-sort-with-dfs': {
    pattern: 'Topological sort DFS post-order',
    timeComplexity: 'O(V+E)',
    spaceComplexity: 'O(V)',
  },
};

const PROBLEM_DOJO_BRIEFS = {
  'prep-hash-maps-get-all-element-counts': {
    pattern: 'Frequency map',
    recipe: 'counts[a[i]] += 1, reusing the key when the value repeats',
    caseNotes: ['a = [1, 2, 2, 3, 3, 3] leaves {1:1, 2:2, 3:3}'],
  },
  'prep-database-department-top-three-salaries': {
    pattern: 'DENSE_RANK per department',
    recipe:
      'DENSE_RANK() OVER (PARTITION BY departmentId ORDER BY salary DESC), then keep rank <= 3',
    caseNotes: [
      'IT salaries 90000, 85000, 85000, 70000, 69000 get dense ranks 1, 2, 2, 3, 4 — 69000 is dropped',
    ],
  },
  'heap-operations': {
    pattern: 'Binary min-heap',
    recipe:
      'append then sift up on insert; on extract, move the last leaf to the root and sift down toward the smaller child',
    caseNotes: [
      'After 1 is extracted, 4 sits above children 3 and 2 and must swap with 2, the smaller child',
    ],
  },
  'prep-tries-implement-trie-methods': {
    pattern: 'Trie with 26-way branching',
    recipe:
      'insert creates a missing child and sets isEnd; search walks and requires isEnd; startsWith walks only',
    caseNotes: [
      'insert("cat"), then startsWith("ca") is true and search("car") is false — there is no r edge',
    ],
  },
  'reverse-linked-list': {
    pattern: 'In-place pointer reversal',
    recipe: 'save next, point curr at prev, then advance prev and curr',
    caseNotes: ['1 → 2 → 3 becomes 3 → 2 → 1, and prev is the new head when curr is null'],
  },
  'prep-matrices-search-in-sorted-matrix': {
    pattern: 'Staircase search from top-right',
    recipe: 'start at the top-right; step left when the cell is too big, down when it is too small',
    caseNotes: [
      '11 is smaller than 29, so the walk steps down; 30 is larger, so it steps left onto 29',
    ],
  },
  'prep-matrices-spiral-matrix': {
    pattern: 'Boundary Simulation',
    recipe:
      'walk the open top edge left to right, then the right edge down, the bottom edge right to left, and the left edge up, pulling each bound in after its side',
    caseNotes: ['After 1, 2, 3 the top bound drops, and the right edge takes 6 then 9'],
  },
  'tree-traversals': {
    pattern: 'Depth-first and breadth-first tree traversal',
    recipe:
      'preorder appends on arrival, inorder after the left subtree, postorder after both, level order when dequeued',
    caseNotes: [
      'Inorder of 4 / (2 / 1, 3) / (6 / 5, 7) is [1, 2, 3, 4, 5, 6, 7]. 4 is recorded between its subtrees',
    ],
  },
  'two-sum-sorted': {
    pattern: 'Opposing two pointers',
    recipe:
      'a short sum steps the left pointer; a long sum steps the right pointer; return 1-based positions',
    caseNotes: [
      'On [1, 2, 4, 6, 8, 9, 11] targeting 14, 1+11 is short and 4+11 is long; the hit is 6+8, returned as [4, 5]',
    ],
  },
  'prep-strings-is-palindrome': {
    pattern: 'Two pointers',
    recipe: 'skip a symbol, lowercase both letters, then step inward; a digit is content',
    caseNotes: [
      'On "Ab_a!" the underscore is skipped, A and a match once lowercased, and the bang is skipped',
    ],
  },
  'prep-stacks-queues-validate-parentheses': {
    pattern: 'Stack bracket matching',
    recipe: 'push each open; a close must match the top, then pop; empty at the end means valid',
    caseNotes: [
      "On \"([)]\" the next character is ')' and the stack top is '['. That mismatch is invalid",
    ],
  },
  'prep-sorting-3sum': {
    pattern: 'Sort + Two Pointers',
    recipe:
      'sort, fix each distinct anchor, step left on a short sum and right on a long sum, and skip a repeated pointer value',
    caseNotes: [
      'On sorted [-4, -1, -1, 0, 1, 2], anchor -4 with -1 and 2 sums to -3, so the left pointer steps',
    ],
  },
  'binary-search': {
    pattern: 'Iterative binary search',
    recipe:
      'compare mid; a smaller mid sets lo = mid + 1; a larger mid sets hi = mid - 1; lo > hi returns -1',
    caseNotes: ['On [1, 3, 5, 7, 9] the window [0, 4] has mid 2, and values[2] is the target 5'],
  },
  'imp-58-climbing-stairs': {
    pattern: '1D DP / Fibonacci',
    recipe: 'dp[i] = dp[i-1] + dp[i-2], with dp[0] = 1 and dp[1] = 1; n = 1 returns 1',
    caseNotes: ['For 5 steps, dp[3] = 2 + 1 = 3 and dp[5] = 5 + 3 = 8'],
  },
  'imp-61-edit-distance': {
    pattern: 'Two-dimensional edit-distance dynamic programming',
    recipe: 'a match copies the diagonal; a mismatch is 1 + min(up, left, diagonal)',
    caseNotes: [
      'On horse → ros, o against o copies dp[1][1] = 1, and o against s is 1 + min(3, 1, 2) = 2',
    ],
  },
  'prep-streams-io-file-line-iterator': {
    pattern: 'Buffered line iterator',
    recipe: 'hasNext parks a line when none is parked; next returns that line and clears the park',
    caseNotes: [
      'On "alpha\\nbeta\\ngamma", the first hasNext parks "alpha", and a second hasNext reuses it',
    ],
  },
  'interval-scheduling': {
    pattern: 'Earliest-finish-time greedy selection',
    recipe: 'sort by finish time; keep an interval whose start reaches the last kept end',
    caseNotes: ['On [[0,3],[1,2],[2,5],[4,6],[3,9]], finish order keeps [[1,2],[2,5]]'],
  },
  'prep-design-lru-cache': {
    pattern: 'Hash map + doubly linked list LRU',
    recipe: 'a hit or a put moves that key to the front; a new key in a full cache evicts the tail',
    caseNotes: [
      'Capacity 2: get(1) moves 1 to the front, so put(3,3) evicts 2 and get(2) returns -1',
    ],
  },
  'prep-intervals-merge-intervals': {
    pattern: 'Sort-by-Start Interval Sweep + Merge',
    recipe:
      'sort by start; if the next start reaches the open end, stretch that end, otherwise open a new interval',
    caseNotes: ['[2,6] stretches [1,3] to [1,6]; [8,10] opens a new interval because 8 is past 6'],
  },
  'prep-sliding-window-minimum-window-substring': {
    pattern: 'Sliding Window with freq array',
    recipe:
      'expand until need hits 0, then shrink from the left and keep the shortest complete window',
    caseNotes: ['On ADBECBANC with t=ABC, ADBEC is recorded first and the shortest window is CBA'],
  },
  'imp-24-number-of-islands': {
    pattern: 'Grid flood fill',
    recipe: 'an unvisited land cell starts one island; stamp every land cell 4-connected to it',
    caseNotes: ['On the 4×4 grid, (0,0) and (1,3) start two islands'],
  },
  'prep-math-powx-n': {
    pattern: 'Binary exponentiation',
    recipe:
      'multiply res by the base on a set bit, then square the base; a negative n starts from 1/x',
    caseNotes: ['On 2^10, bit 1 makes res 4 and bit 3 makes res 1024'],
  },
  'prep-prefix-sum-subarray-sum-equals-k': {
    pattern: 'Prefix Sum Map',
    recipe:
      'look up sum-k, then file sum; the map starts at {0:1}, and a repeated prefix adds every earlier start',
    caseNotes: ['On [1,1,1] with k=2, index 1 finds prefix 0 and index 2 finds prefix 1'],
  },
  'imp-26-subsets': {
    pattern: 'Subsets via start-index recursion',
    recipe: 'record a copy of the path, then include each later element, recurse, and undo it',
    caseNotes: ['On [1,2] the recorded order is [], [1], [1,2], [2]'],
  },
  'imp-0-08-topological-sort-with-dfs': {
    pattern: 'Topological sort DFS post-order',
    recipe: 'push a node after every successor finishes, then reverse that finish stack',
    caseNotes: ['Finish stack [4, 2, 5, 3, 0, 1] reverses to [1, 0, 3, 5, 2, 4]'],
  },
};

const SPIRAL_MATRIX_TRAINING: ProblemDojoTrainingModel = {
  family: 'simulation',
  pattern: 'Boundary Simulation',
  statement:
    'Given an m × n integer matrix, return all of its elements in clockwise spiral order, starting at the top-left cell and heading right.',
  scenario:
    'Spiral Matrix visible case: After 1, 2, 3 the top bound drops, and the right edge takes 6 then 9.',
  invariant: 'Every cell outside the open rectangle is already in the result, exactly once.',
  nextMove: 'Walk column 2 downward: 6, then 9.',
  guardrail: 'Skip the bottom and left legs. Those cells were already taken.',
  proof:
    'Each append takes one untouched cell and each lap shrinks the open rectangle, so it terminates. Complexity: O(m·n) time and O(1) space.',
  complexity: { time: 'O(m·n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Name the peel',
      objective: 'Pick the clockwise bound walk.',
      prompt:
        'Spiral Matrix: after 1, 2, 3 the top bound drops, and the next cells are 6 then 9. Which pattern fits?',
      correct: 'Four bounds peel the ring clockwise: right, down, left, up, then inward.',
      distractors: [
        'Spiral Matrix visits every cell with DFS and a visited set.',
        'Spiral Matrix rotates the matrix 90° and reads the first row.',
        'Spiral Matrix walks each row left to right, alternating direction.',
      ],
      explanation:
        'The right edge is next because the ring is clockwise. The bounds, not a visited set, own the taken cells.',
    },
    invariant: {
      title: 'What the bounds already own',
      objective: 'Say what is already settled.',
      prompt: 'Spiral Matrix, mid-lap: what must stay true?',
      correct: 'Every cell outside the open rectangle is already in the result, exactly once.',
      distractors: [
        'In Spiral Matrix the bottom row still needs a visit after top has passed bot.',
        'Spiral Matrix needs a visited matrix, because the bounds can overlap a taken cell.',
        'In Spiral Matrix the open rectangle still contains cells appended on this lap.',
      ],
      explanation:
        'Pulling a bound in is what retires that side. The open rectangle is the only work left.',
    },
    move: {
      title: 'Next edge',
      objective: 'Recall the step after the top row.',
      prompt:
        'Spiral Matrix: the top row of the 3×3 just finished. top is 1, bot is 2, left is 0, right is 2. What is next?',
      correct: 'Walk column 2 downward: 6, then 9.',
      distractors: [
        'Spiral Matrix walks row 2 leftward first.',
        'Spiral Matrix walks column 0 upward.',
        'Spiral Matrix appends 3 again. The corner belongs to two edges.',
      ],
      explanation: 'Clockwise order after the top edge is the right edge.',
    },
    guardrail: {
      title: "Don't reprint the last row",
      objective: 'Catch a pass over cells already taken.',
      prompt:
        'Spiral Matrix: a single row [1, 2, 3] just finished left to right, so top > bot. What must you check?',
      correct: 'Skip the bottom and left legs. Those cells were already taken.',
      distractors: [
        'Spiral Matrix walks the row again, right to left.',
        'Spiral Matrix walks the left column upward over 1.',
        'Spiral Matrix shrinks the bounds only after all four legs.',
      ],
      explanation: 'top > bot means the open rectangle is empty. Another leg reprints the row.',
    },
    proof: {
      title: 'Prove Spiral Matrix',
      objective: 'Justify why each cell appears once.',
      prompt: 'What proves Spiral Matrix terminates with each cell once?',
      correct:
        'Each append takes one untouched cell and each lap shrinks the open rectangle, so it terminates. Complexity: O(m·n) time and O(1) space.',
      distractors: [
        'Spiral Matrix uses a visited matrix to prevent a second visit, so extra space is required.',
        'In Spiral Matrix the left column always runs, even when left > right.',
        'In Spiral Matrix one lap is enough for any height.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const TREE_TRAVERSALS_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'Depth-first and breadth-first tree traversal',
  statement:
    'Given a binary tree and an order name — preorder, inorder, postorder, or level order — return the node values in that order. An empty tree returns [].',
  scenario:
    'Tree Traversals visible case: Inorder of 4 / (2 / 1, 3) / (6 / 5, 7) is [1, 2, 3, 4, 5, 6, 7]. 4 is recorded between its subtrees.',
  invariant: 'Each node is appended once, and only in the slot its order names.',
  nextMove: 'Inorder at 4, with the left subtree unfinished: descend to 2. Do not append 4 yet.',
  guardrail:
    'Level order enqueues left then right and dequeues from the front. A stack visits the right child first.',
  proof:
    'Each node is appended once. A missing child returns immediately, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Name the slot',
      objective: 'Pick when the root is recorded.',
      prompt:
        'Tree Traversals: inorder of 4 with children 2 and 6 is [1, 2, 3, 4, 5, 6, 7]. When is 4 recorded?',
      correct: 'After the left subtree and before the right.',
      distractors: [
        'Tree Traversals records 4 before either child. That list starts at 4.',
        'Tree Traversals records 4 after both children. That list ends at 4.',
        'Tree Traversals records 4 when it is dequeued, ahead of 2 and 6.',
      ],
      explanation: 'Inorder is left, node, right. 4 sits between [1, 2, 3] and [5, 6, 7].',
    },
    invariant: {
      title: 'One slot per node',
      objective: 'Say what the output already guarantees.',
      prompt: 'Tree Traversals, mid-walk: what must stay true?',
      correct:
        'Each node already in the output was appended in its order’s slot, and no node is in there twice.',
      distractors: [
        'Tree Traversals records a node both on arrival and on return.',
        'Tree Traversals writes a missing child as null so the shape is kept.',
        'Tree Traversals keeps the output so far as a prefix of the level-order list.',
      ],
      explanation:
        'The order names one moment to append. A second append, or a null, is a different list.',
    },
    move: {
      title: 'Not yet',
      objective: 'Recall the next step at the root.',
      prompt:
        'Tree Traversals: inorder has just arrived at 4. The left subtree is not done. What is next?',
      correct: 'Descend to 2. 4 is not appended yet.',
      distractors: [
        'Tree Traversals appends 4, then goes left.',
        'Tree Traversals appends 4, then goes right.',
        'Tree Traversals enqueues 2 and 6, and appends 4 now.',
      ],
      explanation: 'Inorder records the node only after the left subtree returns.',
    },
    guardrail: {
      title: 'Queue, not stack',
      objective: 'Keep a level in left-to-right order.',
      prompt:
        'Tree Traversals: level order should be [4, 2, 6, 1, 3, 5, 7]. Which check keeps 2 ahead of 6?',
      correct: 'Enqueue left then right, and dequeue from the front.',
      distractors: [
        'Tree Traversals pushes left then right on a stack and pops. 6 comes out first.',
        'Tree Traversals enqueues the leaves before the children of 4.',
        'Tree Traversals appends a node when it is enqueued, before its siblings.',
      ],
      explanation: 'A stack reverses the children. Level order needs the front of a queue.',
    },
    proof: {
      title: 'Prove Tree Traversals',
      objective: 'Justify why the list finishes.',
      prompt: 'What proves Tree Traversals terminates with each node once?',
      correct:
        'Each node is appended once. A missing child returns immediately, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Tree Traversals records on the way down and again on the way up, and still lists each node once.',
        'In Tree Traversals a stack and a queue produce the same order.',
        'Tree Traversals appends null for an empty child so the shape is preserved.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const TWO_SUM_SORTED_TRAINING: ProblemDojoTrainingModel = {
  family: 'two-pointers',
  pattern: 'Opposing two pointers',
  statement:
    'Given a sorted array and a target, return the 1-based positions of the two values that add up to it, or null if none exist.',
  scenario:
    'Two Sum II - Input Array Is Sorted visible case: On [1, 2, 4, 6, 8, 9, 11] targeting 14, 1+11 is short and 4+11 is long. The hit is 6+8, returned as [4, 5].',
  invariant:
    'Every value left of the left pointer is too small to pair with anything still in range, and every value right of the right pointer is too big.',
  nextMove: '4 + 11 is 15, over 14. Step the right pointer onto 9.',
  guardrail:
    'Return 1-based positions, and stop when the pointers meet. One index cannot be both numbers.',
  proof: 'Each step discards one end, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Which end',
      objective: 'Pick the pointer a short sum moves.',
      prompt:
        'Two Sum II - Input Array Is Sorted: pointers sit on 1 and 11, target 14, sum 12. Which pattern fits?',
      correct: 'A short sum steps the left pointer. The right value is still the best partner.',
      distractors: [
        'Two Sum II - Input Array Is Sorted steps the right pointer whenever the sum is short.',
        'Two Sum II - Input Array Is Sorted moves both pointers on every comparison.',
        'Two Sum II - Input Array Is Sorted scans every pair from the left.',
      ],
      explanation:
        'A smaller right value makes a short sum even shorter. Step the left pointer onto 2.',
    },
    invariant: {
      title: 'What the ends already dropped',
      objective: 'Say what is already ruled out.',
      prompt: 'Two Sum II - Input Array Is Sorted, mid-walk: what must stay true?',
      correct:
        'Every value left of the left pointer is too small to pair with anything still in range, and every value right of the right pointer is too big.',
      distractors: [
        'Two Sum II - Input Array Is Sorted may still need a value it already stepped past.',
        'In Two Sum II - Input Array Is Sorted both ends stay possible after one comparison.',
        'Two Sum II - Input Array Is Sorted has only compared the current pair, so the rest of the array is untouched.',
      ],
      explanation: 'Each move discards one end for every partner still inside the pointers.',
    },
    move: {
      title: 'Too big',
      objective: 'Recall the step from 4 and 11 toward a target of 14.',
      prompt:
        'Two Sum II - Input Array Is Sorted: the target is 14, and the pointers are on 4 and 11. The sum is 15. What is next?',
      correct: 'Step the right pointer onto 9. 11 is too big to pair with 4.',
      distractors: [
        'Two Sum II - Input Array Is Sorted steps the left pointer onto 6 because 15 is too big.',
        'Two Sum II - Input Array Is Sorted returns [3, 7], the 1-based ends.',
        'Two Sum II - Input Array Is Sorted moves both pointers inward.',
      ],
      explanation: 'A long sum discards the right value. Everything paired with 11 is even larger.',
    },
    guardrail: {
      title: '1-based, and not the same cell',
      objective: 'Catch an off-by-one return and a reused index.',
      prompt:
        'Two Sum II - Input Array Is Sorted: 6 + 8 = 14 at indexes 3 and 4. What must you check?',
      correct: 'Return [4, 5]. Stop when the pointers meet — one index cannot be both numbers.',
      distractors: [
        'Two Sum II - Input Array Is Sorted returns [3, 4], the 0-based indexes.',
        'Two Sum II - Input Array Is Sorted returns [6, 8], the values.',
        'Two Sum II - Input Array Is Sorted may use index 4 twice if the pointers meet there.',
      ],
      explanation: 'The contract asks for 1-based positions, and the two positions have to differ.',
    },
    proof: {
      title: 'Prove Two Sum II - Input Array Is Sorted',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Two Sum II - Input Array Is Sorted terminates with the right pair?',
      correct:
        'Each step discards one end, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Two Sum II - Input Array Is Sorted checks every pair, so the cost is the square of the length.',
        'Two Sum II - Input Array Is Sorted can return to an end it already left.',
        'Two Sum II - Input Array Is Sorted needs a hash map, so the extra space is linear.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const PALINDROME_TRAINING: ProblemDojoTrainingModel = {
  family: 'two-pointers',
  pattern: 'Two pointers',
  statement:
    'Return true when the string reads the same forward and backward after symbols are ignored and letters are lowercased.',
  scenario:
    'Valid Palindrome visible case: On "Ab_a!" the underscore is skipped, A and a match once lowercased, and the bang is skipped.',
  invariant:
    'Every letter or digit outside the pointers already matched its partner. Anything skipped was not a letter or digit.',
  nextMove: "The left pointer is on '_'. Step over it. Do not compare it with '!'.",
  guardrail: 'A digit is content. "0P" compares 0 with p and returns false.',
  proof:
    'Each step drops at least one end, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Skip the symbol',
      objective: 'Pick what happens on an underscore.',
      prompt: 'Valid Palindrome: on "Ab_a!" the left pointer is on \'_\'. Which pattern fits?',
      correct: "Skip '_'. Only a letter or a digit is compared.",
      distractors: [
        "Valid Palindrome compares '_' with '!'. Punctuation has to match too.",
        'Valid Palindrome returns false as soon as it sees a symbol.',
        "Valid Palindrome lowercases '_' and compares it with 'a'.",
      ],
      explanation: 'Underscore is not alphanumeric, so the left pointer steps over it.',
    },
    invariant: {
      title: 'What already matched',
      objective: 'Say what the outside of the window guarantees.',
      prompt: 'Valid Palindrome, mid-walk: what must stay true?',
      correct:
        'Every letter or digit outside the pointers already matched its partner. Anything skipped was not a letter or digit.',
      distractors: [
        'Valid Palindrome still owes a comparison for a symbol it stepped over.',
        'Valid Palindrome has only looked at the current pair, so the outside is unchecked.',
        'Valid Palindrome keeps the original case, so A and a are still different.',
      ],
      explanation: 'A matched pair is finished. A skipped cell was never part of the reading.',
    },
    move: {
      title: 'A and a',
      objective: 'Recall the step after the skip.',
      prompt: "Valid Palindrome: the pointers are on 'A' and 'a'. What is next?",
      correct: "They match. Both lower to 'a', then both pointers step inward.",
      distractors: [
        'Valid Palindrome calls this a mismatch because the cases differ.',
        "Valid Palindrome skips 'A'. Uppercase is junk.",
        "Valid Palindrome compares 'A' with the '_' it already passed.",
      ],
      explanation: "Case does not count. 'A' and 'a' are the same letter.",
    },
    guardrail: {
      title: 'Digits stay',
      objective: 'Catch a skip that drops a real character.',
      prompt: 'Valid Palindrome: the string is "0P". What must you check?',
      correct: "Compare '0' with 'p'. A digit is content, and they differ.",
      distractors: [
        'Valid Palindrome skips the digit, closes the window, and returns true.',
        "Valid Palindrome compares 'P' with itself after lowercasing.",
        "Valid Palindrome skips the letter and compares '0' with '0'.",
      ],
      explanation: "Digits stay. '0' is not 'p', so this string is not a palindrome.",
    },
    proof: {
      title: 'Prove Valid Palindrome',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Valid Palindrome terminates with the right answer?',
      correct:
        'Each step drops at least one end, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Valid Palindrome builds a cleaned copy, so the extra space is linear.',
        'Valid Palindrome compares every symbol, so commas have to mirror.',
        'Valid Palindrome can walk back out after the pointers meet.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const PARENTHESES_TRAINING: ProblemDojoTrainingModel = {
  family: 'stack',
  pattern: 'Stack bracket matching',
  statement:
    'Return true when every closer matches the most recent unmatched open of the same type, and nothing is left open.',
  scenario:
    "Valid Parentheses visible case: On \"([)]\" the next character is ')' and the stack top is '['.",
  invariant:
    'The stack holds unmatched opens, newest on top. Every closer so far matched the open that was on top.',
  nextMove: "On \"([{}])\" the next character is '}'. The top is '{'. Pop it.",
  guardrail: 'On "()}{" the stack is empty when \'}\' arrives. Return false before reading a top.',
  proof:
    'Each character is pushed or rejected once, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Mismatch on top',
      objective: 'Pick what a closer does to the newest open.',
      prompt:
        "Valid Parentheses: on \"([)]\" the next character is ')'. The stack is ['(', '[']. Which pattern fits?",
      correct: "')' wants '('. The top is '['. That mismatch is invalid.",
      distractors: [
        "Valid Parentheses pops '['. Any closer closes the newest open.",
        'Valid Parentheses counts opens and closes. Nesting order does not matter.',
        "Valid Parentheses pushes ')' and keeps scanning.",
      ],
      explanation: "A closer must match the top. '[' is not '(', so \"([)]\" is invalid.",
    },
    invariant: {
      title: 'Newest open on top',
      objective: 'Say what the stack already guarantees.',
      prompt: 'Valid Parentheses, mid-scan: what must stay true?',
      correct:
        'The stack holds unmatched opens, newest on top. Every closer so far matched the open that was on top.',
      distractors: [
        'Valid Parentheses keeps the oldest open on top, so it closes first.',
        'Valid Parentheses has only counted brackets, so order is still open.',
        'Valid Parentheses stores closers until an open arrives.',
      ],
      explanation: 'A pop retires the newest open. What remains is still waiting, in order.',
    },
    move: {
      title: 'Pop the brace',
      objective: 'Recall the step when the top matches.',
      prompt:
        "Valid Parentheses: on \"([{}])\" the next character is '}'. The top is '{'. What is next?",
      correct: "Pop '{'. '}' closes the newest open, and the scan continues.",
      distractors: [
        "Valid Parentheses pops '('. The first open has to close first.",
        'Valid Parentheses returns false. A brace cannot sit inside brackets.',
        "Valid Parentheses leaves '{' and pushes '}'.",
      ],
      explanation: "The top matches, so that pair is done. '[' and '(' are still open.",
    },
    guardrail: {
      title: 'Empty before the close',
      objective: 'Catch a closer with nothing to match.',
      prompt:
        'Valid Parentheses: on "()}{" the stack is empty when \'}\' arrives. What must you check?',
      correct: 'Return false. There is no top to match, and equal counts do not make it valid.',
      distractors: [
        "Valid Parentheses pushes '}' and finishes the string.",
        "Valid Parentheses pops the '(' from the pair it already closed.",
        "Valid Parentheses treats equal '{' and '}' counts as valid.",
      ],
      explanation: 'An empty stack cannot supply an open. "()}{" fails at the \'}\'.',
    },
    proof: {
      title: 'Prove Valid Parentheses',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Valid Parentheses terminates with the right answer?',
      correct:
        'Each character is pushed or rejected once, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Valid Parentheses tries every nesting, so the cost is exponential.',
        'Valid Parentheses only counts brackets, so the extra space is constant.',
        'Valid Parentheses can rescan a closer after the stack empties.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const THREE_SUM_TRAINING: ProblemDojoTrainingModel = {
  family: 'two-pointers',
  pattern: 'Sort + Two Pointers',
  statement:
    'Return every distinct triplet of values from three different positions that sums to 0.',
  scenario:
    '3Sum visible case: On sorted [-4, -1, -1, 0, 1, 2], anchor -4 with -1 and 2 sums to -3.',
  invariant:
    'For this anchor, every value left of the left pointer is too small to pair with the right, and every value right of the right pointer is too big to pair with the left.',
  nextMove: 'Anchor -1, left -1, right 2 sums to 0. Record [-1, -1, 2], then step both pointers.',
  guardrail:
    'After [-2, 0, 2], the next left value is another 0. Skip it, or the triplet is recorded twice.',
  proof:
    'Each anchor walks its pair inward, so it terminates. Complexity: O(n²) time and O(1) space.',
  complexity: { time: 'O(n²)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Short sum',
      objective: 'Pick which pointer a negative sum moves.',
      prompt:
        '3Sum: sorted [-4, -1, -1, 0, 1, 2]. Anchor -4, left -1, right 2. The sum is -3. Which pattern fits?',
      correct: 'Step the left pointer. A short sum needs a larger value.',
      distractors: [
        '3Sum steps the right pointer. A short sum needs a smaller value.',
        '3Sum records [-4, -1, 2]. A negative sum still counts.',
        '3Sum skips the anchor. -4 can never sit in a triplet.',
      ],
      explanation: 'The array is sorted, so moving left raises a short sum. -4 + -1 + 2 is -3.',
    },
    invariant: {
      title: 'What this anchor already ruled out',
      objective: 'Say what the pointers have settled.',
      prompt: '3Sum, mid-pair: what must stay true?',
      correct:
        'For this anchor, every value left of the left pointer is too small to pair with the right, and every value right of the right pointer is too big to pair with the left.',
      distractors: [
        '3Sum still owes a check for every pair it already stepped past.',
        '3Sum can return to a value the right pointer already left.',
        '3Sum has only counted the current triple, so the outside is unchecked.',
      ],
      explanation: 'A short step retires the left value. A long step retires the right value.',
    },
    move: {
      title: 'Record the hit',
      objective: 'Recall the step when the sum is zero.',
      prompt: '3Sum: anchor -1, left -1, right 2. The sum is 0. What is next?',
      correct: 'Record [-1, -1, 2], then step both pointers inward.',
      distractors: [
        '3Sum records it and stops. One triplet ends the search.',
        '3Sum steps only the left pointer.',
        '3Sum skips it. Two -1 values cannot share a triplet.',
      ],
      explanation: 'A zero sum is a hit. Both pointers move so the next pair is new.',
    },
    guardrail: {
      title: 'Skip the repeated zero',
      objective: 'Catch a duplicate triplet.',
      prompt: '3Sum: after [-2, 0, 2], the next left value is another 0. What must you check?',
      correct: 'Skip that 0. The same triplet would be recorded twice.',
      distractors: [
        '3Sum records [-2, 0, 2] again. Both zeros are real positions.',
        '3Sum stops the anchor. The first hit is the only one.',
        '3Sum steps the right pointer onto the same 2.',
      ],
      explanation: 'A repeated pointer value reprints the triplet. Advance past the duplicate 0.',
    },
    proof: {
      title: 'Prove 3Sum',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves 3Sum terminates with the right triplets?',
      correct:
        'Each anchor walks its pair inward, so it terminates. Complexity: O(n²) time and O(1) space.',
      distractors: [
        '3Sum checks every triple, so the cost is the cube of the length.',
        '3Sum stores a set of seen pairs, so the extra space is linear.',
        '3Sum can walk back out after the pointers meet.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const BINARY_SEARCH_TRAINING: ProblemDojoTrainingModel = {
  family: 'binary-search',
  pattern: 'Iterative binary search',
  statement:
    'Return the index of the target in a sorted array of distinct integers, or -1 when it is absent.',
  scenario:
    'Binary Search visible case: On [1, 3, 5, 7, 9] the window [0, 4] has mid 2, and values[2] is 5.',
  invariant:
    'Everything left of lo is smaller than the target, and everything right of hi is larger.',
  nextMove: 'values[4] is 8 and the target is 14. Set lo = 5.',
  guardrail: '30 is larger than 3. Set hi = mid - 1. Leaving mid in the window can loop.',
  proof:
    'Each probe drops at least half the window, so it terminates. Complexity: O(log n) time and O(1) space.',
  complexity: { time: 'O(log n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Middle hit',
      objective: 'Pick what an equal middle returns.',
      prompt:
        'Binary Search: the window is [0, 4] on [1, 3, 5, 7, 9], and the target is 5. Mid is 2. Which pattern fits?',
      correct: 'Return 2. values[2] is the target.',
      distractors: [
        'Binary Search keeps the right half. 5 might still sit past the middle.',
        'Binary Search returns 5, the value, instead of the index.',
        'Binary Search starts over at index 0 and scans forward.',
      ],
      explanation: 'The middle of [0, 4] is index 2, and that cell is the target.',
    },
    invariant: {
      title: 'What the window still owns',
      objective: 'Say what lo and hi already guarantee.',
      prompt: 'Binary Search, mid-search: what must stay true?',
      correct:
        'Everything left of lo is smaller than the target, and everything right of hi is larger.',
      distractors: [
        'Binary Search can still find the target in a half it already discarded.',
        'Binary Search has only checked the current middle, so the outside is unknown.',
        'Binary Search keeps both halves possible after one comparison.',
      ],
      explanation: 'A step retires one half, including the middle that was just compared.',
    },
    move: {
      title: 'Drop the left half',
      objective: 'Recall the step when the middle is too small.',
      prompt:
        'Binary Search: on [1, 3, 4, 6, 8, 9, 11, 14, 17] the target is 14. Mid is 4 and values[4] is 8. What is next?',
      correct: 'Set lo = 5. 8 is smaller, so drop the left half.',
      distractors: [
        'Binary Search sets hi = 3. 8 is smaller, so it keeps the left half.',
        'Binary Search returns 4. The middle is close enough.',
        'Binary Search sets lo = 4 and keeps the middle that was already too small.',
      ],
      explanation:
        '8 is less than 14, so everything through index 4 is too small. lo becomes mid + 1.',
    },
    guardrail: {
      title: 'Step past the middle',
      objective: 'Catch a window that never shrinks.',
      prompt:
        'Binary Search: on [10, 20, 30, 40, 50] the target is 3. Mid is 30. What must you check?',
      correct: 'Set hi = mid - 1. 30 is larger, so drop the right half.',
      distractors: [
        'Binary Search sets lo = mid. A larger middle means the target is to the right.',
        'Binary Search sets hi = mid. Leaving the middle in the window is safe.',
        'Binary Search returns 0. The target is smaller than every value.',
      ],
      explanation:
        '30 is greater than 3, so hi becomes mid - 1. Leaving mid in the window can loop.',
    },
    proof: {
      title: 'Prove Binary Search',
      objective: 'Justify why the window finishes.',
      prompt: 'What proves Binary Search terminates with the right index?',
      correct:
        'Each probe drops at least half the window, so it terminates. Complexity: O(log n) time and O(1) space.',
      distractors: [
        'Binary Search scans every cell, so the cost is linear.',
        'Binary Search stores the discarded halves, so the extra space is linear.',
        'Binary Search can return to a half it already dropped.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const CLIMBING_STAIRS_TRAINING: ProblemDojoTrainingModel = {
  family: 'dynamic-programming',
  pattern: '1D DP / Fibonacci',
  statement: 'Return how many ways you can climb n stairs when each move takes 1 or 2 steps.',
  scenario: 'Climbing Stairs visible case: For 5 steps, dp[2] is 2 and dp[1] is 1, so dp[3] is 3.',
  invariant:
    'Every filled cell is the number of ways to reach that step, built only from the two steps below.',
  nextMove: 'dp[4] is 5 and dp[3] is 3. dp[5] = 8.',
  guardrail: 'n is 1. Return 1. There is no cell below to add.',
  proof: 'Each step fills one new count, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Add the two below',
      objective: 'Pick the count for step 3.',
      prompt:
        'Climbing Stairs: n is 5 and you are filling step 3. dp[2] is 2 and dp[1] is 1. Which pattern fits?',
      correct: 'dp[3] = 2 + 1. Step 3 is the ways from one below plus two below.',
      distractors: [
        'Climbing Stairs copies dp[2]. Step 3 has the same count as the step just below.',
        'Climbing Stairs multiplies 2 by 1. The two earlier counts combine by product.',
        'Climbing Stairs sets dp[3] to 6. Three steps means three times dp[2].',
      ],
      explanation: 'Step 3 is reached from step 2 or step 1, so 2 + 1 = 3.',
    },
    invariant: {
      title: 'What a filled cell means',
      objective: 'Say what the table already stores.',
      prompt: 'Climbing Stairs, mid-table: what must stay true?',
      correct:
        'Every filled cell is the number of ways to reach that step, built only from the two steps below.',
      distractors: [
        'Climbing Stairs stores the best single path, so later steps can ignore the other route.',
        'Climbing Stairs has only filled the current step, so earlier cells are still guesses.',
        'Climbing Stairs counts jumps of any length, so a cell can depend on every earlier step.',
      ],
      explanation: 'A filled cell is finished. The next step reads only the last two.',
    },
    move: {
      title: 'Five steps is 8',
      objective: 'Recall the last addition.',
      prompt: 'Climbing Stairs: dp[4] is 5 and dp[3] is 3. What is next?',
      correct: 'dp[5] = 5 + 3 = 8. That is the number of ways to climb 5 steps.',
      distractors: [
        'Climbing Stairs returns 5. The last filled cell is already the answer.',
        'Climbing Stairs returns 15. The last two counts multiply.',
        'Climbing Stairs returns 2. Only a single 1-step and a single 2-step exist.',
      ],
      explanation: 'The top is one step from 4 or two steps from 3. 5 + 3 = 8.',
    },
    guardrail: {
      title: 'One stair',
      objective: 'Catch a sum that reads off the table.',
      prompt: 'Climbing Stairs: n is 1. What must you check?',
      correct: 'Return 1. A single step has one way up, and there is no cell below to add.',
      distractors: [
        'Climbing Stairs adds dp[0] to a missing cell below it.',
        'Climbing Stairs returns 0. You have not moved yet.',
        'Climbing Stairs returns 2. A 1-step and a 2-step both reach one stair.',
      ],
      explanation: 'A single stair never takes the sum. There is one way up.',
    },
    proof: {
      title: 'Prove Climbing Stairs',
      objective: 'Justify why the fill finishes.',
      prompt: 'What proves Climbing Stairs terminates with the right count?',
      correct:
        'Each step fills one new count, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Climbing Stairs tries every sequence, so the cost is exponential.',
        'Climbing Stairs keeps the whole table, so the extra space is linear.',
        'Climbing Stairs can recompute a step it already filled.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const EDIT_DISTANCE_TRAINING: ProblemDojoTrainingModel = {
  family: 'dynamic-programming',
  pattern: 'Two-dimensional edit-distance dynamic programming',
  statement: 'Return the fewest inserts, deletes, and replaces that turn one word into the other.',
  scenario:
    'Edit Distance visible case: On horse → ros, o against o copies the diagonal, so dp[2][2] is 1.',
  invariant:
    'dp[i][j] is the cheapest edit of those two prefixes, and every cell above it and to its left is already final.',
  nextMove: 'o against s: 1 + min(up 3, left 1, diagonal 2) = 2.',
  guardrail: 'An empty word into "abc" is three inserts. The answer is dp[0][3].',
  proof: 'Each cell is written once, so it terminates. Complexity: O(m*n) time and O(m*n) space.',
  complexity: { time: 'O(m*n)', space: 'O(m*n)' },
  gates: {
    recognize: {
      title: 'Matching o',
      objective: 'Pick what a matching letter copies.',
      prompt:
        'Edit Distance: turning "horse" into "ros", the cell is o against o. dp[1][1] is 1. Which pattern fits?',
      correct: 'Copy the diagonal. dp[2][2] is 1, and a match adds nothing.',
      distractors: [
        'Edit Distance adds 1. A matching letter still costs a replace.',
        'Edit Distance resets the cell to 0. A match clears the distance.',
        'Edit Distance adds the up, left, and diagonal cells.',
      ],
      explanation: 'o matches o, so the cell copies dp[1][1]. No edit is added.',
    },
    invariant: {
      title: 'What a cell already owns',
      objective: 'Say what the filled prefixes guarantee.',
      prompt: 'Edit Distance, mid-grid: what must stay true?',
      correct:
        'dp[i][j] is the cheapest edit of those two prefixes, and every cell above it and to its left is already final.',
      distractors: [
        'Edit Distance can still revise a cell once a later letter is seen.',
        'Edit Distance stores only the current row, so the diagonal is gone.',
        'Edit Distance has filled the cell, but the neighbors are still guesses.',
      ],
      explanation: 'A written cell is finished. The next cell reads up, left, and the diagonal.',
    },
    move: {
      title: 'o against s',
      objective: 'Recall the mismatch step.',
      prompt:
        'Edit Distance: the next letters are o and s. Up is 3, left is 1, diagonal is 2. What is next?',
      correct: 'The cell is 2. Add 1 to the cheapest of up, left, and diagonal.',
      distractors: [
        'Edit Distance takes 1 and stops. The cheapest neighbor is already the answer.',
        'Edit Distance adds all three neighbors, so the cell is 6.',
        'Edit Distance copies the up cell. A mismatch always deletes.',
      ],
      explanation: 'o is not s, so the cell is 1 + min(3, 1, 2) = 2. The left cell is the insert.',
    },
    guardrail: {
      title: 'Empty into abc',
      objective: 'Catch a border that is the whole answer.',
      prompt: 'Edit Distance: the source is empty and the target is "abc". What must you check?',
      correct: 'Return 3. Insert a, b, and c. That is the border cell dp[0][3].',
      distractors: [
        'Edit Distance returns 0. An empty source needs no edits.',
        'Edit Distance returns 1. One insert covers the whole word.',
        'Edit Distance looks inside the grid. The top row is only a border.',
      ],
      explanation: 'An empty word becomes "abc" by three inserts. No inner cell is filled.',
    },
    proof: {
      title: 'Prove Edit Distance',
      objective: 'Justify why the grid finishes.',
      prompt: 'What proves Edit Distance terminates with the right count?',
      correct:
        'Each cell is written once, so it terminates. Complexity: O(m*n) time and O(m*n) space.',
      distractors: [
        'Edit Distance tries every edit sequence, so the cost is exponential.',
        'Edit Distance keeps two rolling rows, so the extra space is linear.',
        'Edit Distance can rewrite a cell after the row is finished.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const FILE_LINE_ITERATOR_TRAINING: ProblemDojoTrainingModel = {
  family: 'design',
  pattern: 'Buffered line iterator',
  statement:
    'hasNext reports whether another line remains, and next returns that line without its newline.',
  scenario:
    'File Line Iterator visible case: On "alpha\\nbeta\\ngamma", nothing is parked, so the first hasNext parks "alpha".',
  invariant: 'Buffered scanner parks one line per hasNext() and hands it over on next().',
  nextMove: '"alpha" is parked. next returns "alpha" and clears the park.',
  guardrail:
    'On "alpha\\n\\nbeta\\n" the blank middle is a real line, and the final newline does not add another.',
  proof:
    'Each line is scanned once, so it terminates. Complexity: O(file size) time and O(longest line) space.',
  complexity: { time: 'O(file size)', space: 'O(longest line)' },
  gates: {
    recognize: {
      title: 'Park alpha',
      objective: 'Pick what the first hasNext does.',
      prompt:
        'File Line Iterator: the file is "alpha\\nbeta\\ngamma" and nothing is parked. Which pattern fits?',
      correct: 'Park "alpha" and return true. The line is not yielded yet.',
      distractors: [
        'File Line Iterator returns "alpha". hasNext yields the line.',
        'File Line Iterator scans through beta. hasNext reads two lines ahead.',
        'File Line Iterator returns false. The file has not been opened.',
      ],
      explanation:
        'Nothing is parked, so Scan reads "alpha" and parks it. hasNext only reports that a line is waiting.',
    },
    invariant: {
      title: 'The park is the next line',
      objective: 'Say what a parked line guarantees.',
      prompt: 'File Line Iterator, with a line parked: what must stay true?',
      correct: 'Buffered scanner parks one line per hasNext() and hands it over on next().',
      distractors: [
        'File Line Iterator may scan the next line on every hasNext, even when one is parked.',
        'File Line Iterator has already yielded the parked line, so the park is a copy.',
        'File Line Iterator keeps the newline on the parked text.',
      ],
      explanation:
        'Buffered scanner parks one line per hasNext() and hands it over on next(). The park is the unread line. A second hasNext reuses it.',
    },
    move: {
      title: 'Hand over alpha',
      objective: 'Recall what next does with the park.',
      prompt: 'File Line Iterator: "alpha" is parked. What is next?',
      correct: 'Return "alpha" and clear the park.',
      distractors: [
        'File Line Iterator returns "beta". next scans the following line.',
        'File Line Iterator returns "alpha\\n". The newline stays on the line.',
        'File Line Iterator returns true. next only reports that a line remains.',
      ],
      explanation:
        'next hands over the parked text and clears the park. The newline is not part of the line.',
    },
    guardrail: {
      title: 'Blank line, no phantom',
      objective: 'Catch a dropped empty line and a phantom trailing one.',
      prompt: 'File Line Iterator: the file is "alpha\\n\\nbeta\\n". What must you check?',
      correct:
        'Yield ["alpha", "", "beta"]. The blank middle is real, and the final newline adds nothing.',
      distractors: [
        'File Line Iterator yields ["alpha", "beta"]. A blank line is ignored.',
        'File Line Iterator yields ["alpha", "", "beta", ""]. The trailing newline is an extra line.',
        'File Line Iterator yields ["alpha"]. Only lines with letters count.',
      ],
      explanation: 'The empty middle line is a real line. The final newline only ends "beta".',
    },
    proof: {
      title: 'Prove File Line Iterator',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves File Line Iterator terminates with every line?',
      correct:
        'Each line is scanned once, so it terminates. Complexity: O(file size) time and O(longest line) space.',
      distractors: [
        'File Line Iterator rereads the file on every hasNext, so the cost is quadratic.',
        'File Line Iterator stores every line, so the extra space is the whole file.',
        'File Line Iterator can scan past a parked line and come back for it.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const INTERVAL_SCHEDULING_TRAINING: ProblemDojoTrainingModel = {
  family: 'greedy',
  pattern: 'Earliest-finish-time greedy selection',
  statement:
    'Sort by finish time, then keep each interval that starts at or after the last kept end.',
  scenario:
    'Interval Scheduling (Activity Selection) visible case: On [[0,3],[1,2],[2,5],[4,6],[3,9]], finish order keeps [[1,2],[2,5]].',
  invariant:
    'The kept set ends as early as possible. The next interval is kept only when its start reaches that end.',
  nextMove: 'After [1,2], the last end is 2. [0,3] starts at 0, so reject it.',
  guardrail:
    'On [[1,10],[2,3],[4,5]], start order keeps only [1,10]. Finish order keeps [2,3] and [4,5].',
  proof:
    'Each interval is considered once, so it terminates. Complexity: O(n log n) time and O(n) space.',
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Keep [1,2] then [2,5]',
      objective: 'Pick the finish-time set.',
      prompt:
        'Interval Scheduling (Activity Selection): the intervals are [[0,3],[1,2],[2,5],[4,6],[3,9]]. Which pattern fits?',
      correct: 'Sort by finish time and keep [[1,2],[2,5]]. Sharing the endpoint 2 is allowed.',
      distractors: [
        'Interval Scheduling (Activity Selection) keeps [[0,3],[4,6]]. The first interval by start is always kept.',
        'Interval Scheduling (Activity Selection) keeps [[1,2],[0,3],[2,5]]. Overlap is still kept.',
        'Interval Scheduling (Activity Selection) keeps [[3,9]]. The longest interval is the one to keep.',
      ],
      explanation:
        '[1,2] ends first. [2,5] starts at that end, so sharing the endpoint is allowed.',
    },
    invariant: {
      title: 'End as early as possible',
      objective: 'Say what a kept end guarantees.',
      prompt: 'Interval Scheduling (Activity Selection), after a keep: what must stay true?',
      correct:
        'The kept set ends as early as possible. The next interval is kept only when its start reaches that end.',
      distractors: [
        'Interval Scheduling (Activity Selection) may keep an interval that starts before the last end.',
        'Interval Scheduling (Activity Selection) treats a shared endpoint as an overlap.',
        'Interval Scheduling (Activity Selection) can change the sort key after the first keep.',
      ],
      explanation: 'The earliest finish leaves the most room for the next interval.',
    },
    move: {
      title: 'Reject [0,3]',
      objective: 'Recall the overlap check.',
      prompt:
        'Interval Scheduling (Activity Selection): [1,2] is kept and the next interval is [0,3]. What is next?',
      correct: 'Reject [0,3]. It starts at 0, before the last end 2.',
      distractors: [
        'Interval Scheduling (Activity Selection) keeps [0,3] and drops [1,2].',
        'Interval Scheduling (Activity Selection) keeps both, because [0,3] ends later.',
        'Interval Scheduling (Activity Selection) stops after the first rejection.',
      ],
      explanation: '0 is before the last kept end, so [0,3] overlaps [1,2].',
    },
    guardrail: {
      title: 'Start order blocks two jobs',
      objective: 'Catch the earliest-start trap.',
      prompt:
        'Interval Scheduling (Activity Selection): the intervals are [[1,10],[2,3],[4,5]]. What must you check?',
      correct: 'Finish order keeps [2,3] and [4,5]. Start order keeps only [1,10].',
      distractors: [
        'Interval Scheduling (Activity Selection) keeps [1,10] under both orders.',
        'Interval Scheduling (Activity Selection) keeps all three once they are sorted.',
        'Interval Scheduling (Activity Selection) keeps [1,10] and [4,5], because 4 is after 1.',
      ],
      explanation:
        '[1,10] starts first and blocks both short jobs. Finish order takes [2,3], then [4,5].',
    },
    proof: {
      title: 'Prove Interval Scheduling (Activity Selection)',
      objective: 'Justify why the sweep finishes.',
      prompt: 'What proves Interval Scheduling (Activity Selection) terminates with a largest set?',
      correct:
        'Each interval is considered once, so it terminates. Complexity: O(n log n) time and O(n) space.',
      distractors: [
        'Interval Scheduling (Activity Selection) retries rejected intervals, so the scan can loop.',
        'Interval Scheduling (Activity Selection) checks every subset, so the time is exponential.',
        'Interval Scheduling (Activity Selection) stores only a count, so the extra space is O(1).',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const LRU_TRAINING_MODEL: ProblemDojoTrainingModel = {
  family: 'linked-list',
  pattern: 'Hash map + doubly linked list LRU',
  statement:
    'A hit or a put moves that key to the front. A new key in a full cache evicts the tail.',
  scenario:
    'LRU Cache visible case: Capacity 2. After get(1) moves 1 to the front, put(3,3) evicts 2.',
  invariant:
    'The front is the newest key and the tail is the oldest. The map and the list name the same keys.',
  nextMove: 'get(1) hits. Return 1 and move key 1 to the front, ahead of 2.',
  guardrail:
    'put(2,20) overwrites a key that is already stored and moves it to the front. Nothing is evicted.',
  proof:
    'Each get or put moves one node, so it terminates. Complexity: O(1) get/put time and O(capacity) space.',
  complexity: { time: 'O(1) get/put', space: 'O(capacity)' },
  gates: {
    recognize: {
      title: 'Evict key 2',
      objective: 'Pick which key leaves when the cache is full.',
      prompt:
        'LRU Cache: capacity 2, after put(1,1), put(2,2), and get(1). put(3,3) runs next. Which pattern fits?',
      correct: 'Evict key 2. get(1) moved 1 to the front, so 2 is the tail.',
      distractors: [
        'LRU Cache evicts key 1. The first key inserted is always the one that leaves.',
        'LRU Cache rejects key 3. A new key is dropped when the cache is full.',
        'LRU Cache evicts nothing. get(1) freed a slot.',
      ],
      explanation:
        'get(1) makes 1 newest. Key 2 is now the tail, so put(3,3) evicts 2. get(2) returns -1.',
    },
    invariant: {
      title: 'Front is newest',
      objective: 'Say what the list order guarantees.',
      prompt: 'LRU Cache, after a hit or a put: what must stay true?',
      correct:
        'The front is the newest key and the tail is the oldest. The map and the list name the same keys.',
      distractors: [
        'LRU Cache may leave a hit where it already sits.',
        'LRU Cache can unlink a node and leave its map entry behind.',
        'LRU Cache lets the map alone choose the key to evict.',
      ],
      explanation: 'The list is the recency order. The map only finds the node.',
    },
    move: {
      title: 'Move 1 to the front',
      objective: 'Recall what a hit does besides returning the value.',
      prompt: 'LRU Cache: the order is 2, then 1, and get(1) hits. What is next?',
      correct: 'Return 1 and move key 1 to the front, ahead of 2.',
      distractors: [
        'LRU Cache returns 1 and leaves key 1 at the tail.',
        'LRU Cache returns -1. A hit still counts as a miss after two puts.',
        'LRU Cache evicts key 2 because a hit frees the oldest key.',
      ],
      explanation: 'A hit returns the value and moves that key to the front, away from eviction.',
    },
    guardrail: {
      title: 'Overwrite does not evict',
      objective: 'Catch an update that is treated as a new key.',
      prompt:
        'LRU Cache: capacity 2, both keys stored, and put(2,20) updates key 2. What must you check?',
      correct: 'Overwrite key 2 and move it to the front. Nothing is evicted.',
      distractors: [
        'LRU Cache evicts key 1, then stores 20 as a new key.',
        'LRU Cache rejects the put. An existing key cannot change.',
        'LRU Cache stores a second node for key 2.',
      ],
      explanation:
        'An existing key is overwritten and moved to the front. The size stays the same.',
    },
    proof: {
      title: 'Prove LRU Cache',
      objective: 'Justify why each call finishes.',
      prompt: 'What proves LRU Cache terminates with the right get results?',
      correct:
        'Each get or put moves one node, so it terminates. Complexity: O(1) get/put time and O(capacity) space.',
      distractors: [
        'LRU Cache scans the list to find a key, so each get is linear.',
        'LRU Cache stores every past value, so the extra space grows with the call count.',
        'LRU Cache can evict the front, so a just-used key may leave immediately.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const MERGE_INTERVALS_TRAINING: ProblemDojoTrainingModel = {
  family: 'interval',
  pattern: 'Sort-by-Start Interval Sweep + Merge',
  statement:
    'Sort by start. If the next start reaches the open end, stretch that end. Otherwise open a new interval.',
  scenario:
    'Merge Intervals visible case: [2,6] meets open [1,3], so the open end moves from 3 to 6.',
  invariant:
    'Only the open interval can still grow. Every earlier merged interval is already closed.',
  nextMove:
    'The open interval is [1,6]. [8,10] starts at 8, past 6, so close [1,6] and open [8,10].',
  guardrail: '[1,4] and [4,5] share an endpoint. 4 ≤ 4, so they become [1,5].',
  proof:
    'Each interval is merged or opened once, so it terminates. Complexity: O(n log n) time and O(n) space.',
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Stretch [1,3] to [1,6]',
      objective: 'Pick what an overlapping start does.',
      prompt:
        'Merge Intervals: [[1,3],[2,6],[8,10],[15,18]] is sorted, and [1,3] is open. Which pattern fits?',
      correct: 'Stretch [1,3] to [1,6]. 2 is before 3, and 6 reaches further.',
      distractors: [
        'Merge Intervals opens [2,6] beside [1,3]. A later start is always a new interval.',
        'Merge Intervals drops [2,6]. Overlap means the later interval is discarded.',
        'Merge Intervals replaces [1,3] with [2,6]. The later interval wins.',
      ],
      explanation: '2 ≤ 3, so they overlap. The open end moves from 3 to 6.',
    },
    invariant: {
      title: 'Only the open interval grows',
      objective: 'Say what stays closed.',
      prompt: 'Merge Intervals, after an interval is closed: what must stay true?',
      correct:
        'Only the open interval can still grow. Every earlier merged interval is already closed.',
      distractors: [
        'Merge Intervals can reopen an earlier interval when a later one overlaps it.',
        'Merge Intervals keeps every original interval and marks overlaps afterward.',
        'Merge Intervals may shrink a closed end when a shorter interval arrives.',
      ],
      explanation: 'Sorting by start means a new interval can only meet the one still open.',
    },
    move: {
      title: 'Open [8,10]',
      objective: 'Recall the gap check.',
      prompt: 'Merge Intervals: the open interval is [1,6] and the next is [8,10]. What is next?',
      correct: 'Close [1,6] and open [8,10]. 8 is past 6.',
      distractors: [
        'Merge Intervals stretches [1,6] to [1,10]. Every later interval extends the open one.',
        'Merge Intervals absorbs [8,10] because its start is after 1.',
        'Merge Intervals stops. The first gap ends the sweep.',
      ],
      explanation: '8 is past the open end 6, so [8,10] starts a new interval.',
    },
    guardrail: {
      title: 'Touching merges',
      objective: 'Catch a shared endpoint treated as a gap.',
      prompt: 'Merge Intervals: the intervals are [1,4] and [4,5]. What must you check?',
      correct: 'Merge them into [1,5]. 4 ≤ 4, so a shared endpoint overlaps.',
      distractors: [
        'Merge Intervals keeps both. A shared endpoint is a gap.',
        'Merge Intervals merges only when a start is strictly inside the open interval.',
        'Merge Intervals replaces [1,4] with [4,5].',
      ],
      explanation: 'Touching counts as overlap. The open end moves from 4 to 5.',
    },
    proof: {
      title: 'Prove Merge Intervals',
      objective: 'Justify why the sweep finishes.',
      prompt: 'What proves Merge Intervals terminates with the merged intervals?',
      correct:
        'Each interval is merged or opened once, so it terminates. Complexity: O(n log n) time and O(n) space.',
      distractors: [
        'Merge Intervals compares every pair, so the time is quadratic after the sort.',
        'Merge Intervals stores only the last end, so the extra space is O(1).',
        'Merge Intervals can revisit a closed interval, so the sweep can loop.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const MIN_WINDOW_TRAINING: ProblemDojoTrainingModel = {
  family: 'sliding-window',
  pattern: 'Sliding Window with freq array',
  statement: 'Expand until t is covered, then shrink from the left and keep the shortest window.',
  scenario:
    'Minimum Window Substring visible case: On ADBECBANC with t=ABC, the shortest window is CBA.',
  invariant:
    'need is how many required characters are still missing, repeats included. Shrink only while need is 0.',
  nextMove:
    'On ADBECBANC, C at index 4 makes need 0. Record ADBEC, then drop A and need rises to 1.',
  guardrail: 'On ACBDBA with t=ABBC, ACBDB and CBDBA are both length 5. Keep the leftmost, ACBDB.',
  proof: 'Each end only moves forward, so it terminates. Complexity: O(m+n) time and O(1) space.',
  complexity: { time: 'O(m+n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Keep CBA',
      objective: 'Pick the shortest cover.',
      prompt: 'Minimum Window Substring: s is ADBECBANC and t is ABC. Which pattern fits?',
      correct: 'Keep CBA. It holds A, B, and C in three letters.',
      distractors: [
        'Minimum Window Substring keeps ADBEC. The first complete window is the answer.',
        'Minimum Window Substring keeps BANC. The last complete window replaces the earlier one.',
        'Minimum Window Substring keeps ABC. The characters of t must appear in that order.',
      ],
      explanation:
        'ADBEC is complete but longer. Shrinking reaches CBA, and BANC is longer, so CBA stays.',
    },
    invariant: {
      title: 'need is still missing',
      objective: 'Say when a window is complete.',
      prompt: 'Minimum Window Substring, while the window moves: what must stay true?',
      correct:
        'need is how many required characters are still missing, repeats included. Shrink only while need is 0.',
      distractors: [
        'Minimum Window Substring may shrink while a required character is still missing.',
        'Minimum Window Substring counts a repeated letter in t only once.',
        'Minimum Window Substring records a window before need hits 0.',
      ],
      explanation: 'need hits 0 only when every required copy is inside the window.',
    },
    move: {
      title: 'Record ADBEC, then drop A',
      objective: 'Recall the first shrink.',
      prompt:
        'Minimum Window Substring: on ADBECBANC, C at index 4 makes need 0. The window is ADBEC. What is next?',
      correct: 'Record ADBEC, then drop the left A. need rises to 1.',
      distractors: [
        'Minimum Window Substring stops. The first complete window is final.',
        'Minimum Window Substring drops C. The character that just completed the window leaves first.',
        'Minimum Window Substring restarts both edges at index 5.',
      ],
      explanation:
        'A complete window is recorded, then the left edge advances. Dropping A makes the window miss A.',
    },
    guardrail: {
      title: 'Same length keeps the left one',
      objective: 'Catch a later tie replacing the first window.',
      prompt:
        'Minimum Window Substring: s is ACBDBA and t is ABBC. ACBDB and CBDBA are both length 5. What must you check?',
      correct: 'Return ACBDB. Equal length keeps the leftmost window.',
      distractors: [
        'Minimum Window Substring returns CBDBA. A later window of the same length replaces the first.',
        'Minimum Window Substring returns ABBC. The answer must equal t.',
        'Minimum Window Substring returns "". Two windows mean there is no unique answer.',
      ],
      explanation:
        'Both windows cover A, B, B, and C. The same length does not replace the one already recorded.',
    },
    proof: {
      title: 'Prove Minimum Window Substring',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Minimum Window Substring terminates with the shortest window?',
      correct:
        'Each end only moves forward, so it terminates. Complexity: O(m+n) time and O(1) space.',
      distractors: [
        'Minimum Window Substring restarts the left edge for every right edge, so the time is quadratic.',
        'Minimum Window Substring stores every window, so the extra space grows with s.',
        'Minimum Window Substring can move an edge backward, so the scan can loop.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const NUMBER_OF_ISLANDS_TRAINING: ProblemDojoTrainingModel = {
  family: 'graph-traversal',
  pattern: 'Grid flood fill',
  statement: 'An unvisited land cell starts one island. Stamp every land cell 4-connected to it.',
  scenario:
    'Number of Islands visible case: On [[1,1,0,0],[1,0,0,1],[0,0,1,1],[0,0,0,0]], (0,0) and (1,3) start two islands.',
  invariant:
    'A land cell is counted once, when it is first found unvisited. Stamped neighbors are not new islands.',
  nextMove:
    '(0,0) is unvisited land. Start island 1 and stamp every 4-connected land cell from there.',
  guardrail: 'On [[1,0,1],[1,0,1],[1,1,1]] the bottom row joins the right arm, so the count is 1.',
  proof:
    'Each cell is stamped at most once, so it terminates. Complexity: O(m·n) time and O(m·n) space.',
  complexity: { time: 'O(m·n)', space: 'O(m·n)' },
  gates: {
    recognize: {
      title: 'Two islands',
      objective: 'Count the 4-connected land groups.',
      prompt:
        'Number of Islands: the grid is [[1,1,0,0],[1,0,0,1],[0,0,1,1],[0,0,0,0]]. Which pattern fits?',
      correct: 'Count 2. (0,0) starts one island, and (1,3) starts the other.',
      distractors: [
        'Number of Islands counts 1. Every land cell touches another by a diagonal.',
        'Number of Islands counts 3. (2,2) is separate from (1,3).',
        'Number of Islands counts 4. Each land cell is its own island.',
      ],
      explanation:
        '(0,0) connects to (0,1) and (1,0). (1,3) connects down to (2,3) and left to (2,2).',
    },
    invariant: {
      title: 'Stamp before counting again',
      objective: 'Say when a land cell starts an island.',
      prompt: 'Number of Islands, during the scan: what must stay true?',
      correct:
        'A land cell is counted once, when it is first found unvisited. Stamped neighbors are not new islands.',
      distractors: [
        'Number of Islands counts a stamped neighbor again when the scan reaches it.',
        'Number of Islands waits to stamp a cell until every neighbor is finished.',
        'Number of Islands treats a diagonal neighbor as connected.',
      ],
      explanation: 'The stamp is what stops the same island from being counted twice.',
    },
    move: {
      title: 'Start at (0,0)',
      objective: 'Recall the first land cell.',
      prompt: 'Number of Islands: (0,0) is unvisited land. What is next?',
      correct: 'Start island 1 and stamp every 4-connected land cell from there.',
      distractors: [
        'Number of Islands skips (0,0). The first row is scanned only for water.',
        'Number of Islands counts (0,0) and (0,1) as two islands.',
        'Number of Islands also takes (1,1) across the diagonal.',
      ],
      explanation:
        'An unvisited 1 starts one island. Its 4-connected land is stamped so it is not counted again.',
    },
    guardrail: {
      title: 'The cup is one island',
      objective: 'Catch a flood that never steps up.',
      prompt: 'Number of Islands: the grid is [[1,0,1],[1,0,1],[1,1,1]]. What must you check?',
      correct: 'Count 1. The bottom row joins the right arm back to the start.',
      distractors: [
        'Number of Islands counts 2. The right arm never meets the left arm.',
        'Number of Islands counts 3. Each column of land is its own island.',
        'Number of Islands counts 0. A cup shape is water.',
      ],
      explanation:
        'The flood goes down the left arm, along the bottom, and up to (0,2). That cell is already stamped.',
    },
    proof: {
      title: 'Prove Number of Islands',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Number of Islands terminates with the island count?',
      correct:
        'Each cell is stamped at most once, so it terminates. Complexity: O(m·n) time and O(m·n) space.',
      distractors: [
        'Number of Islands revisits stamped cells, so the scan can loop.',
        'Number of Islands checks only the first row, so the time is linear in the width.',
        'Number of Islands stores only the count, so the extra space is O(1).',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const POW_X_N_TRAINING: ProblemDojoTrainingModel = {
  family: 'bit-manipulation',
  pattern: 'Binary exponentiation',
  statement:
    'On a set bit, multiply res by the base. Then square the base. A negative n starts from 1/x.',
  scenario: 'Pow(x, n) visible case: On 2^10, bit 1 makes res 4 and bit 3 makes res 1024.',
  invariant:
    'res is the product of the bases for set bits already seen. The base is x raised to the next power of two.',
  nextMove: 'Bit 0 of 2^10 was 0, so res is still 1 and the base is 4. Bit 1 multiplies res by 4.',
  guardrail:
    'n = -2147483648 does not fit in a 32-bit negation. |n| needs 64 bits, or the loop returns 1.',
  proof:
    'Each step drops one bit of |n|, so it terminates. Complexity: O(log n) time and O(1) space.',
  complexity: { time: 'O(log n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: '2^10 is 1024',
      objective: 'Multiply only the set bits.',
      prompt: 'Pow(x, n): x=2, n=10. Which pattern fits?',
      correct: '1024. Bit 1 multiplies 1×4, then bit 3 multiplies 4×256.',
      distractors: [
        'Pow(x, n) returns 2. Only the original base is ever multiplied.',
        'Pow(x, n) returns 20. Ten additions of 2.',
        'Pow(x, n) returns 512. The last square replaces the product.',
      ],
      explanation:
        'Bit 0 is skipped and the base becomes 4. Bit 1 sets res to 4. Bit 3 multiplies 4×256.',
    },
    invariant: {
      title: 'res tracks set bits',
      objective: 'Say what res and the base hold.',
      prompt: 'Pow(x, n), after bit 1 of 2^10: what must stay true?',
      correct: 'res is 4, the product so far. The base is 16, ready for the next bit.',
      distractors: [
        'Pow(x, n) keeps res at 1 until the last bit.',
        'Pow(x, n) squares res when the bit is 0.',
        'Pow(x, n) multiplies on every bit, including zeros.',
      ],
      explanation:
        'A zero bit leaves res alone and still squares the base for the next power of two.',
    },
    move: {
      title: 'First set bit',
      objective: 'Recall the multiply after the skipped bit.',
      prompt: 'Pow(x, n): bit 0 of 2^10 was 0, so res is 1 and the base is 4. What is next?',
      correct: 'Bit 1 is set. Multiply res by 4, then square the base to 16.',
      distractors: [
        'Pow(x, n) multiplies by the original 2, so res becomes 2.',
        'Pow(x, n) skips bit 1 because bit 0 was already skipped.',
        'Pow(x, n) adds 1 to res instead of multiplying.',
      ],
      explanation: 'The base has already been squared once. The first set bit multiplies 1×4.',
    },
    guardrail: {
      title: 'The lowest int',
      objective: 'Catch a 32-bit negation.',
      prompt: 'Pow(x, n): n is -2147483648. What must you check?',
      correct: '|n| needs 64 bits. A 32-bit negation stays negative, and the loop returns 1.',
      distractors: [
        'Pow(x, n) treats a negative exponent as zero and returns 1.',
        'Pow(x, n) negates n in a 32-bit int, then runs the usual loop.',
        'Pow(x, n) returns 2^2147483648 and never flips the base to 1/x.',
      ],
      explanation:
        '2^-3 is 0.125 after the base flips to 1/2. The lowest 32-bit n overflows that negation.',
    },
    proof: {
      title: 'Prove Pow(x, n)',
      objective: 'Justify why the bit loop finishes.',
      prompt: 'What proves Pow(x, n) terminates with x^n?',
      correct:
        'Each step drops one bit of |n|, so it terminates. Complexity: O(log n) time and O(1) space.',
      distractors: [
        'Pow(x, n) multiplies once per unit of the exponent, so the time is linear.',
        'Pow(x, n) stores one frame per bit, so the extra space is O(log n).',
        'Pow(x, n) can revisit a bit, so the loop can run forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const SUBARRAY_SUM_K_TRAINING: ProblemDojoTrainingModel = {
  family: 'prefix-sum',
  pattern: 'Prefix Sum Map',
  statement:
    'Look up sum-k, then file sum. Seed the map with {0:1}. A repeated prefix counts every earlier start.',
  scenario:
    'Subarray Sum Equals K visible case: On [1,1,1] with k=2, index 1 finds prefix 0 and index 2 finds prefix 1.',
  invariant:
    'The count includes every earlier prefix equal to sum-k. The current sum is filed only after that lookup.',
  nextMove: 'At index 1 the sum is 2 and need is 0. Map[0] is 1, so add 1, then file sum 2.',
  guardrail:
    'On [1,-1,1,-1] with k=0, prefix 0 is seen twice at the last index, so the count is 4.',
  proof: 'Each index is scanned once, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Two subarrays',
      objective: 'Count the slices that sum to k.',
      prompt: 'Subarray Sum Equals K: nums is [1,1,1] and k is 2. Which pattern fits?',
      correct: 'Count 2. Index 1 finds prefix 0, and index 2 finds prefix 1.',
      distractors: [
        'Subarray Sum Equals K counts 1. Only the first pair is a hit.',
        'Subarray Sum Equals K counts 3. The ends [1] and [1] also sum to 2.',
        'Subarray Sum Equals K counts 0. The map starts empty, so prefix 0 is missing.',
      ],
      explanation: 'Index 1 matches the seed {0:1}. Index 2 matches the prefix 1 filed at index 0.',
    },
    invariant: {
      title: 'File after the lookup',
      objective: 'Say what the map holds after a hit.',
      prompt: 'Subarray Sum Equals K, after index 1 of [1,1,1]: what must stay true?',
      correct: 'The count is 1. The map holds {0:1, 1:1, 2:1}, and 2 was filed after the lookup.',
      distractors: [
        'Subarray Sum Equals K files sum 2 before looking up 0.',
        'Subarray Sum Equals K drops prefix 0 once it has been used.',
        'Subarray Sum Equals K stores each value, not the running sum.',
      ],
      explanation: 'Lookup first, then file. A later index can still match prefix 1 and prefix 2.',
    },
    move: {
      title: 'Need is 0',
      objective: 'Recall the lookup at index 1.',
      prompt: 'Subarray Sum Equals K: at index 1 the sum is 2 and need is 0. What is next?',
      correct: 'Map[0] is 1, so add 1. Then file sum 2.',
      distractors: [
        'Subarray Sum Equals K skips the lookup. Two cells are too short to sum.',
        'Subarray Sum Equals K files sum 2 first, then looks up 0.',
        'Subarray Sum Equals K adds k itself instead of the map count.',
      ],
      explanation: 'The seed says prefix 0 happened once. That earlier start is the empty prefix.',
    },
    guardrail: {
      title: 'Zero repeats',
      objective: 'Count a prefix every time it appears.',
      prompt: 'Subarray Sum Equals K: nums is [1,-1,1,-1] and k is 0. What must you check?',
      correct: 'Count 4. Prefix 0 is seen twice at the last index, so add 2, not 1.',
      distractors: [
        'Subarray Sum Equals K counts 3. A seen-set stores each prefix once.',
        'Subarray Sum Equals K counts 2. Only the adjacent pairs [1,-1] count.',
        'Subarray Sum Equals K counts 0. A sum of 0 is the empty array.',
      ],
      explanation: 'The running sums are 1, 0, 1, 0. The second 0 matches two earlier prefixes.',
    },
    proof: {
      title: 'Prove Subarray Sum Equals K',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Subarray Sum Equals K terminates with the subarray count?',
      correct:
        'Each index is scanned once, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Subarray Sum Equals K checks every pair of endpoints, so the time is quadratic.',
        'Subarray Sum Equals K stores only the seed, so the extra space is O(1).',
        'Subarray Sum Equals K can revisit an index, so the scan can loop.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const SUBSETS_TRAINING: ProblemDojoTrainingModel = {
  family: 'backtracking',
  pattern: 'Subsets via start-index recursion',
  statement: 'Record a copy of the path first. Include each later element, recurse, and undo it.',
  scenario: 'Subsets visible case: On [1,2] the recorded order is [], [1], [1,2], [2].',
  invariant:
    'The stored row is a copy of the path. The live path still holds the include until it is undone.',
  nextMove: 'The path is [1] and the start index is 1. Include 2, record [1,2], then undo 2.',
  guardrail: 'Store a copy. Pushing the live path leaves every row as [] after the undos.',
  proof:
    'Each include moves the start index forward and each undo closes that branch, so it terminates. Complexity: O(n * 2^n) time and O(n * 2^n) space.',
  complexity: { time: 'O(n * 2^n)', space: 'O(n * 2^n)' },
  gates: {
    recognize: {
      title: 'Four subsets',
      objective: 'Count the empty path too.',
      prompt: 'Subsets: nums is [1,2]. Which pattern fits?',
      correct: 'Four subsets: [], [1], [1,2], [2]. The empty path is recorded first.',
      distractors: [
        'Subsets returns 3. The empty path is not a subset.',
        'Subsets returns 2. Only [] and [1,2] count.',
        'Subsets returns [1,2] and [2,1]. A different pick order is a different subset.',
      ],
      explanation:
        'The first call records []. Including 1 records [1], then [1,2]. Undoing both lets 2 record [2].',
    },
    invariant: {
      title: 'Copy, then undo',
      objective: 'Say what the stored row and the live path hold.',
      prompt: 'Subsets, just after [1,2] is recorded: what must stay true?',
      correct: 'The stored row is a copy. The live path is still [1,2] until 2 is popped.',
      distractors: [
        'Subsets clears the live path as soon as the row is stored.',
        'Subsets shares one array, so the stored row already changed.',
        'Subsets drops 1 from the path before 2 is undone.',
      ],
      explanation: 'The copy freezes [1,2]. The live path is what the next undo pops.',
    },
    move: {
      title: 'Extend [1]',
      objective: 'Recall the include after [1].',
      prompt: 'Subsets: the path is [1] and the start index is 1. What is next?',
      correct: 'Include 2, record [1,2], then undo 2.',
      distractors: [
        'Subsets restarts at 1, so the next path is [1,1].',
        'Subsets skips recording [1]. Only a finished path is stored.',
        'Subsets keeps 2 on the path, so the next sibling is [1,2,2].',
      ],
      explanation:
        'The loop starts at the next index. After the record, the undo opens the sibling that skips 2.',
    },
    guardrail: {
      title: 'Copy the path',
      objective: 'Catch a shared results row.',
      prompt: 'Subsets: the results list stores the live path. What must you check?',
      correct: 'Store a copy. Pushing the live path leaves every row as [] after the undos.',
      distractors: [
        'Subsets can share one array. Later pops do not change stored rows.',
        'Subsets records only when the start index reaches the end.',
        'Subsets drops the empty path. A call with nothing chosen stores nothing.',
      ],
      explanation: 'On [1,2] the four rows stay distinct only because each push copied the path.',
    },
    proof: {
      title: 'Prove Subsets',
      objective: 'Justify why the recursion finishes.',
      prompt: 'What proves Subsets terminates with every subset?',
      correct:
        'Each include moves the start index forward and each undo closes that branch, so it terminates. Complexity: O(n * 2^n) time and O(n * 2^n) space.',
      distractors: [
        'Subsets restarts the loop at 0, so a branch can run forever.',
        'Subsets stores one shared row, so the extra space is O(1).',
        'Subsets visits each element once, so the time is linear.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const TOPO_DFS_TRAINING: ProblemDojoTrainingModel = {
  family: 'topological-sort',
  pattern: 'Topological sort DFS post-order',
  statement: 'Push a node after every successor finishes. Reverse that finish stack.',
  scenario:
    'Topological Sort (DFS Post-Order) visible case: Finish stack [4, 2, 5, 3, 0, 1] reverses to [1, 0, 3, 5, 2, 4].',
  invariant:
    'A node is pushed only after every node it points at. The stack is reverse topological order.',
  nextMove: 'Node 2 points at unvisited 4. Recurse into 4, push 4, then return and push 2.',
  guardrail:
    'On edges 0→1, 0→3, 3→1, pre-order puts 1 before 3 and breaks 3→1. Edgeless 4 still needs its own DFS.',
  proof: 'Each node is pushed once, so it terminates. Complexity: O(V+E) time and O(V) space.',
  complexity: { time: 'O(V+E)', space: 'O(V)' },
  gates: {
    recognize: {
      title: 'Reverse the finish stack',
      objective: 'Read the 6-node order.',
      prompt:
        'Topological Sort (DFS Post-Order): edges are 0→2, 0→3, 1→3, 2→4, 3→4, 3→5. Which pattern fits?',
      correct: 'Order [1, 0, 3, 5, 2, 4]. The finish stack was [4, 2, 5, 3, 0, 1].',
      distractors: [
        'Topological Sort (DFS Post-Order) returns [4, 2, 5, 3, 0, 1]. The finish stack is already the answer.',
        'Topological Sort (DFS Post-Order) returns [0, 2, 4, 3, 5, 1]. Enter order is topological.',
        'Topological Sort (DFS Post-Order) returns [0, 1, 2, 3, 4, 5]. Node numbers are already sorted.',
      ],
      explanation:
        '4 finishes before 2, and 2 finishes before 0. Reversing the stack puts each source first.',
    },
    invariant: {
      title: 'Push after the successor',
      objective: 'Say when a node may be pushed.',
      prompt:
        'Topological Sort (DFS Post-Order), after 4 is pushed and 2 has not returned: what must stay true?',
      correct:
        '4 is on the stack and 2 is not. A node waits until every node it points at is pushed.',
      distractors: [
        'Topological Sort (DFS Post-Order) pushes 2 on entry, before 4 finishes.',
        'Topological Sort (DFS Post-Order) pops 4 as soon as 2 resumes.',
        'Topological Sort (DFS Post-Order) stores indegrees, so the stack is empty until the walk ends.',
      ],
      explanation: 'The push happens on the way out. 2 is still grey while 4 is already black.',
    },
    move: {
      title: 'Enter 4 before 2 finishes',
      objective: 'Recall the first push.',
      prompt: 'Topological Sort (DFS Post-Order): node 2 points at unvisited 4. What is next?',
      correct: 'Recurse into 4. Push 4, then return and push 2.',
      distractors: [
        'Topological Sort (DFS Post-Order) pushes 2 now, then walks to 4.',
        'Topological Sort (DFS Post-Order) skips 4. A node with no outgoing edge is omitted.',
        'Topological Sort (DFS Post-Order) counts indegrees before the walk starts.',
      ],
      explanation:
        '4 has nowhere to go, so it finishes immediately. 2 is pushed only after that return.',
    },
    guardrail: {
      title: 'The shortcut and the loner',
      objective: 'Catch pre-order and a missed source.',
      prompt:
        'Topological Sort (DFS Post-Order): edges are 0→1, 0→3, 3→1, 1→2, and node 4 has no edges. What must you check?',
      correct:
        'Order [4, 0, 3, 1, 2]. Pre-order puts 1 before 3 and breaks 3→1. The outer loop still starts 4.',
      distractors: [
        'Topological Sort (DFS Post-Order) returns [0, 1, 2, 3, 4]. Enter order is already topological.',
        'Topological Sort (DFS Post-Order) drops node 4. A node with no edges is not in the graph.',
        'Topological Sort (DFS Post-Order) puts 1 before 3 because 0 reaches 1 directly.',
      ],
      explanation:
        '0 reaches 1 directly and again through 3. Node 1 waits until 3 finishes. Node 4 is its own DFS.',
    },
    proof: {
      title: 'Prove Topological Sort (DFS Post-Order)',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Topological Sort (DFS Post-Order) terminates with a valid order?',
      correct:
        'Each node is pushed once, so it terminates. Complexity: O(V+E) time and O(V) space.',
      distractors: [
        'Topological Sort (DFS Post-Order) revisits a black node, so the walk can loop.',
        'Topological Sort (DFS Post-Order) sorts every pair, so the time is quadratic.',
        'Topological Sort (DFS Post-Order) stores only the current node, so the extra space is O(1).',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const FREQUENCY_TABLE_TRAINING: ProblemDojoTrainingModel = {
  family: 'hash-map',
  pattern: 'Frequency map',
  statement: 'Bump counts[x] by 1. A repeat uses the same key.',
  scenario: 'Build a Frequency Table visible case: a = [1, 2, 2, 3, 3, 3] leaves {1:1, 2:2, 3:3}.',
  invariant: 'After index i, counts[x] equals how many times x appears in a[0..i].',
  nextMove: 'a[i] is 2 and counts[2] is 1. counts[2] becomes 2. A repeat uses the same key.',
  guardrail:
    'On [-2, 0, -2, 7, 0, -2] the map is {-2:3, 0:2, 7:1}. An array indexed by the value cannot hold -2.',
  proof: 'Each value is counted once, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Three keys',
      objective: 'Read the finished tally.',
      prompt: 'Build a Frequency Table: a is [1, 2, 2, 3, 3, 3]. Which pattern fits?',
      correct: '{1:1, 2:2, 3:3}. One key per distinct value, and the value is its count.',
      distractors: [
        'Build a Frequency Table returns [1, 2, 3]. Duplicates are removed.',
        'Build a Frequency Table returns 3. Only the most frequent value is kept.',
        'Build a Frequency Table returns [1, 2, 2, 3, 3, 3]. The array is already the answer.',
      ],
      explanation: 'The second 2 bumps the same key. The three 3s leave counts[3] at 3.',
    },
    invariant: {
      title: 'The prefix is counted',
      objective: 'Say what the map holds mid-scan.',
      prompt: 'Build a Frequency Table, after a[0..2] of [1, 2, 2, 3, 3, 3]: what must stay true?',
      correct: 'The map is {1:1, 2:2}. Later 3s are not in it yet.',
      distractors: [
        'Build a Frequency Table already stores the final count of 3.',
        'Build a Frequency Table stores the last index of 2, not the count.',
        'Build a Frequency Table freezes a key the moment it is inserted.',
      ],
      explanation: 'Only the prefix already scanned is in the map. The 3s still have to bump it.',
    },
    move: {
      title: 'Bump the second 2',
      objective: 'Recall the update for a repeat.',
      prompt: 'Build a Frequency Table: a[i] is 2 and counts[2] is 1. What is next?',
      correct: 'counts[2] becomes 2. A repeat uses the same key.',
      distractors: [
        'Build a Frequency Table skips 2. It was already inserted.',
        'Build a Frequency Table inserts a second key for the second 2.',
        'Build a Frequency Table writes counts[2] = 1 so the latest sighting wins.',
      ],
      explanation: 'counts[a[i]] += 1. The second 2 does not create a new key.',
    },
    guardrail: {
      title: 'Negative keys',
      objective: 'Catch an array indexed by the value.',
      prompt: 'Build a Frequency Table: a is [-2, 0, -2, 7, 0, -2]. What must you check?',
      correct: 'The map is {-2:3, 0:2, 7:1}. An array indexed by the value cannot hold -2.',
      distractors: [
        'Build a Frequency Table drops -2. Only positive values are keys.',
        'Build a Frequency Table stores -2 at index 2 of an array.',
        'Build a Frequency Table counts 0 as empty and leaves it out.',
      ],
      explanation: 'Zero and -2 are ordinary keys. The three -2s share one key.',
    },
    proof: {
      title: 'Prove Build a Frequency Table',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Build a Frequency Table terminates with the tally?',
      correct:
        'Each value is counted once, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Build a Frequency Table sorts the keys, so the time is O(n log n).',
        'Build a Frequency Table stores only the mode, so the extra space is O(1).',
        'Build a Frequency Table needs a second pass, so one scan can loop.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DEPARTMENT_TOP_THREE_TRAINING: ProblemDojoTrainingModel = {
  family: 'sql',
  pattern: 'Dense rank per department after grouping',
  statement: 'DENSE_RANK restarts in each department. Keep rank at most 3, and a tie stays.',
  scenario:
    'Department Top Three Salaries visible case: IT ranks are 1, 2, 2, 3, 4. Janet on 69000 is rank 4 and is dropped.',
  invariant:
    'Rank restarts inside each department. Equal salaries share one rank, and the next distinct salary is the next integer.',
  nextMove: 'IT ranks are 1, 2, 2, 3, 4. Keep Max, Joe, Randy, and Will. Drop Janet.',
  guardrail:
    'Cy and Dee both earn the third-highest salary. ROW_NUMBER keeps one of them and drops the other.',
  proof:
    'Each department is ranked once, so it terminates. Complexity: O(n log n) time and O(n) space.',
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Janet is rank 4',
      objective: 'Read the IT ranks.',
      prompt:
        'Department Top Three Salaries: IT salaries are 90000, 85000, 85000, 70000, 69000. Which pattern fits?',
      correct:
        'Keep Max, Joe, Randy, and Will. Joe and Randy share rank 2. Janet on 69000 is rank 4.',
      distractors: [
        'Department Top Three Salaries keeps only Max, Joe, and Randy. Will is the fourth person.',
        'Department Top Three Salaries drops Randy. Two people cannot share rank 2.',
        'Department Top Three Salaries keeps Janet. Rank 4 is still inside the top three people.',
      ],
      explanation:
        'Dense ranks are 1, 2, 2, 3, 4. The tie stays, and the fourth distinct salary goes.',
    },
    invariant: {
      title: 'The rank restarts',
      objective: 'Say what happens at the next department.',
      prompt: 'Department Top Three Salaries, after IT is ranked: what must stay true for Sales?',
      correct: 'Henry on 80000 is rank 1 in Sales. The IT ranks do not continue.',
      distractors: [
        'Department Top Three Salaries makes Henry rank 2, after Max.',
        'Department Top Three Salaries ranks the whole company in one window.',
        'Department Top Three Salaries skips Sales because IT already used ranks 1 through 4.',
      ],
      explanation: 'The partition is the department. Sales starts again at rank 1.',
    },
    move: {
      title: 'Drop rank 4',
      objective: 'Recall the filter.',
      prompt: 'Department Top Three Salaries: IT ranks are 1, 2, 2, 3, 4. What is next?',
      correct: 'Keep every employee on rank 1, 2, or 3. Drop Janet.',
      distractors: [
        'Department Top Three Salaries keeps three people and breaks the tie by name.',
        'Department Top Three Salaries drops both Joe and Randy so the salaries are unique.',
        'Department Top Three Salaries keeps Janet because the department has five people.',
      ],
      explanation: 'The filter is dense rank at most 3. Both people on rank 2 stay.',
    },
    guardrail: {
      title: 'Do not split the tie',
      objective: 'Catch ROW_NUMBER on the third salary.',
      prompt:
        'Department Top Three Salaries: Cy and Dee both earn the third-highest salary. What must you check?',
      correct: 'Both stay. ROW_NUMBER would assign 3 and 4 and drop one of them.',
      distractors: [
        'Department Top Three Salaries uses ROW_NUMBER so each department has at most three rows.',
        'Department Top Three Salaries drops the whole department when two people tie.',
        'Department Top Three Salaries ranks the company, then keeps the first three rows.',
      ],
      explanation: 'Top three distinct salaries includes every employee on those salaries.',
    },
    proof: {
      title: 'Prove Department Top Three Salaries',
      objective: 'Justify why the query finishes.',
      prompt: 'What proves Department Top Three Salaries terminates with the right rows?',
      correct:
        'Each department is ranked once, so it terminates. Complexity: O(n log n) time and O(n) space.',
      distractors: [
        'Department Top Three Salaries compares every pair, so the time is quadratic.',
        'Department Top Three Salaries stores only three rows, so the extra space is O(1).',
        'Department Top Three Salaries can revisit a department, so the query can loop.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const HEAP_OPERATIONS_TRAINING: ProblemDojoTrainingModel = {
  family: 'heap',
  pattern: 'Binary min-heap',
  statement:
    'Append, then sift up. On extract, put the last leaf at the root and sift down toward the smaller child.',
  scenario:
    'Heap Operations visible case: After 1 leaves [1, 3, 2, 4], the root 4 sits above children 3 and 2.',
  invariant: 'The root is the minimum, and every parent stays ≤ both children.',
  nextMove: '4 is at the root with children 3 and 2. Swap 4 with 2, the smaller child.',
  guardrail: 'Swapping 4 with 3 leaves 3 above 2, and the next extract returns 3.',
  proof:
    'Each insert sifts up and each extract sifts down along one path, so it terminates. Complexity: O(log n) per insert/extract time and O(n) space.',
  complexity: { time: 'O(log n) per insert/extract', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Trade with 2',
      objective: 'Read the extract repair.',
      prompt: 'Heap Operations: insert 1, 4, 2, 3, then extract. Which pattern fits?',
      correct: 'Return 1. Then 4 sits above 3 and 2 and swaps with 2. The next extract returns 2.',
      distractors: [
        'Heap Operations swaps 4 with 3 and stops. The next extract returns 3.',
        'Heap Operations sifts 4 up after the extract.',
        'Heap Operations leaves 4 at the root. A former leaf is already valid.',
      ],
      explanation: 'The last leaf 4 moves to the root. The smaller child is 2, so 4 trades with 2.',
    },
    invariant: {
      title: 'Parent stays smaller',
      objective: 'Say what the heap holds after the swap.',
      prompt: 'Heap Operations, after 4 swaps with 2: what must stay true?',
      correct: 'The heap is [2, 3, 4]. 2 is ≤ both children.',
      distractors: [
        'Heap Operations is fully sorted, so the array must read [2, 3, 4] from a second sort.',
        'Heap Operations allows 3 to sit above 2 after the swap.',
        'Heap Operations puts the last inserted value back at the root.',
      ],
      explanation:
        'Heap order is parent ≤ children. The whole array does not have to be sorted before the swap.',
    },
    move: {
      title: 'Smaller child',
      objective: 'Recall which child 4 swaps with.',
      prompt: 'Heap Operations: 4 is at the root with children 3 and 2. What is next?',
      correct: 'Swap 4 with 2, the smaller child, then stop. 4 is a leaf.',
      distractors: [
        'Heap Operations swaps 4 with 3, the left child, and stops.',
        'Heap Operations swaps 4 with the larger child so it sinks faster.',
        'Heap Operations does not swap. A former leaf is already a valid root.',
      ],
      explanation:
        'A min-heap sifts down toward the smaller child. Swapping with 3 would leave 3 above 2.',
    },
    guardrail: {
      title: 'Do not stop at 3',
      objective: 'Catch the first smaller child.',
      prompt: 'Heap Operations: 4 could swap with 3 or with 2. What must you check?',
      correct: 'Swap with 2. Swapping with 3 leaves 3 above 2, and the next extract returns 3.',
      distractors: [
        'Heap Operations always swaps with the left child.',
        'Heap Operations sifts up from the root after extract.',
        'Heap Operations returns the last leaf and skips the root.',
      ],
      explanation:
        'The first child that beats the root can still sit above an even smaller sibling.',
    },
    proof: {
      title: 'Prove Heap Operations',
      objective: 'Justify why each repair finishes.',
      prompt: 'What proves Heap Operations terminates with the extracted minimums?',
      correct:
        'Each insert sifts up and each extract sifts down along one path, so it terminates. Complexity: O(log n) per insert/extract time and O(n) space.',
      distractors: [
        'Heap Operations sorts the whole array, so each insert takes quadratic time.',
        'Heap Operations stores only the root, so the extra space is O(1).',
        'Heap Operations can sift both directions on one insert, so the repair can loop.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const TRIE_METHODS_TRAINING: ProblemDojoTrainingModel = {
  family: 'trie',
  pattern: 'Trie with 26-way branching',
  statement:
    'Insert creates a missing edge and sets isEnd. Search needs isEnd. startsWith only walks.',
  scenario:
    'Implement Trie (Prefix Tree) visible case: insert("cat"), then startsWith("ca") is true and search("car") is false.',
  invariant:
    'The node you stand on is the prefix so far. isEnd is set only if that exact word was inserted.',
  nextMove:
    'insert("apple") already built the path. insert("app") sets isEnd on the existing second p.',
  guardrail: 'search("car") has no r edge. Search must not create that edge.',
  proof:
    'Each character walks or creates one edge, so it terminates. Complexity: O(s) insert, O(s) search/prefix time and O(s) insert, O(1) search/prefix space.',
  complexity: {
    time: 'O(s) insert, O(s) search/prefix',
    space: 'O(s) insert, O(1) search/prefix',
  },
  gates: {
    recognize: {
      title: 'No r edge',
      objective: 'Tell a prefix from a missing letter.',
      prompt:
        'Implement Trie (Prefix Tree): insert("cat"), then startsWith("ca") is true and search("car") is false. Which pattern fits?',
      correct:
        'c → a exists, so the prefix is true. There is no r edge, so search("car") is false.',
      distractors: [
        'Implement Trie (Prefix Tree) says search("car") is true. A path that starts with c was inserted.',
        'Implement Trie (Prefix Tree) creates the r edge during search, then returns true.',
        'Implement Trie (Prefix Tree) says startsWith("ca") is false. No word ends at a.',
      ],
      explanation:
        'startsWith only needs the path. search("car") stops at the missing r and must not create it.',
    },
    invariant: {
      title: 'isEnd is the word',
      objective: 'Say what a finished walk means.',
      prompt:
        'Implement Trie (Prefix Tree), after insert("app") and insert("apple"): what must stay true?',
      correct:
        'search("app") is true. search("ap") is false. The path exists, but "ap" is not isEnd.',
      distractors: [
        'Implement Trie (Prefix Tree) marks every node on the path isEnd.',
        'Implement Trie (Prefix Tree) copies "app" into a second tree for "apple".',
        'Implement Trie (Prefix Tree) treats any existing path as a stored word.',
      ],
      explanation:
        'isEnd is a mark on the node where a full word ended. A prefix is not that mark.',
    },
    move: {
      title: 'Mark the second p',
      objective: 'Recall insert on a shared path.',
      prompt:
        'Implement Trie (Prefix Tree): insert("apple") already built the path. insert("app") is next. What is next?',
      correct: 'Walk the existing edges and set isEnd on the second p. Create no new node.',
      distractors: [
        'Implement Trie (Prefix Tree) copies a → p → p into a second tree.',
        'Implement Trie (Prefix Tree) creates a new node for every letter, even when the edge exists.',
        'Implement Trie (Prefix Tree) marks every node on the path isEnd.',
      ],
      explanation:
        'Insert creates a child only when the letter is missing, then sets isEnd on the last node.',
    },
    guardrail: {
      title: 'Lookups stay read-only',
      objective: 'Catch a search that grows the trie.',
      prompt:
        'Implement Trie (Prefix Tree): search("car") reaches "ca" and the next letter is r. What must you check?',
      correct: 'Return false. A missing edge does not create a node.',
      distractors: [
        'Implement Trie (Prefix Tree) creates the r edge, then returns true.',
        'Implement Trie (Prefix Tree) returns true because startsWith("ca") was true.',
        'Implement Trie (Prefix Tree) keeps scanning after the missing edge.',
      ],
      explanation:
        'Insert is the only operation that grows the trie. Search and startsWith only walk.',
    },
    proof: {
      title: 'Prove Implement Trie (Prefix Tree)',
      objective: 'Justify why each call finishes.',
      prompt: 'What proves Implement Trie (Prefix Tree) terminates with the lookup answers?',
      correct:
        'Each character walks or creates one edge, so it terminates. Complexity: O(s) insert, O(s) search/prefix time and O(s) insert, O(1) search/prefix space.',
      distractors: [
        'Implement Trie (Prefix Tree) copies the trie on search, so the extra space is the whole dictionary.',
        'Implement Trie (Prefix Tree) explores every missing letter, so the time is exponential.',
        'Implement Trie (Prefix Tree) can walk an edge twice, so a lookup can loop.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const REVERSE_LIST_TRAINING: ProblemDojoTrainingModel = {
  family: 'linked-list',
  pattern: 'In-place pointer reversal',
  statement: 'Save next, point curr at prev, then advance both. Return prev when curr is null.',
  scenario: 'Reverse Linked List visible case: 1 → 2 → 3 becomes 3 → 2 → 1. prev is the new head.',
  invariant:
    'Nodes already visited point backward. The saved next still reaches the unvisited suffix.',
  nextMove: 'curr is 2, prev is 1, and next was saved as 3. Point 2 at 1, then advance.',
  guardrail: 'On 1 → 2 → 3, writing 1.next = prev before saving it loses the edge to 2.',
  proof: 'Each step flips one link, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: '3 is the new head',
      objective: 'Read the finished list.',
      prompt: 'Reverse Linked List: the list is 1 → 2 → 3. Which pattern fits?',
      correct: 'Return 3. The list is 3 → 2 → 1, and prev is the new head when curr is null.',
      distractors: [
        'Reverse Linked List returns 1. The original head still points at 2.',
        'Reverse Linked List returns a copied list. The original arrows stay.',
        'Reverse Linked List returns 2. The middle node becomes the head.',
      ],
      explanation: 'When curr is null the walk is finished. prev holds 3, the old tail.',
    },
    invariant: {
      title: 'The suffix is still reachable',
      objective: 'Say what the saved next holds.',
      prompt:
        'Reverse Linked List, after 1 points at null and next was saved as 2: what must stay true?',
      correct: '1 points backward. The saved next still reaches 2 → 3.',
      distractors: [
        'Reverse Linked List has already lost 2. The flip deleted the only edge.',
        'Reverse Linked List points 1 at 2 again. The original link is restored.',
        'Reverse Linked List stores the unvisited suffix on a second list.',
      ],
      explanation:
        'The reversed prefix points backward. The saved next is the only path into the rest.',
    },
    move: {
      title: 'Point 2 at 1',
      objective: 'Recall the write at the middle node.',
      prompt: 'Reverse Linked List: curr is 2, prev is 1, and next was saved as 3. What is next?',
      correct: 'Point 2 at 1. Then prev becomes 2 and curr becomes 3.',
      distractors: [
        'Reverse Linked List points 2 at 3 and leaves the original link.',
        'Reverse Linked List returns 2 immediately.',
        'Reverse Linked List points 1 at 2 again, then stops.',
      ],
      explanation: 'Save next, point curr at prev, then advance both pointers.',
    },
    guardrail: {
      title: 'Save next first',
      objective: 'Catch a flip that drops the suffix.',
      prompt:
        'Reverse Linked List: on 1 → 2 → 3 you write 1.next before saving it. What must you check?',
      correct: 'The edge to 2 is lost, so 3 can no longer be reached.',
      distractors: [
        'Reverse Linked List can read the old next from 1 again.',
        'Reverse Linked List only loses the value 1. The rest stays linked.',
        'Reverse Linked List still has prev, so the suffix is safe.',
      ],
      explanation:
        'The old next is the only path into the unvisited suffix. Save it before the flip.',
    },
    proof: {
      title: 'Prove Reverse Linked List',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Reverse Linked List terminates with the new head?',
      correct: 'Each step flips one link, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Reverse Linked List copies every node, so the extra space is O(n).',
        'Reverse Linked List rescans from the head after each flip, so the time is quadratic.',
        'Reverse Linked List can walk a flipped edge backward, so the loop can run forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const SORTED_MATRIX_TRAINING: ProblemDojoTrainingModel = {
  family: 'simulation',
  pattern: 'Staircase search from top-right',
  statement: 'Start at the top-right. A bigger cell steps left. A smaller cell steps down.',
  scenario:
    'Search a Sorted Matrix visible case: 11 steps down to 22, then 30 steps left onto 29 at [2, 2].',
  invariant: 'Rows above the cursor are too small. The column to its right is too big.',
  nextMove: 'The cursor is on 30 and the key is 29. Step left onto 29.',
  guardrail: 'A loop that stops while j > 0 never lands on 21 at [3, 0].',
  proof:
    'Each comparison drops one row or one column, so it terminates. Complexity: O(m+n) time and O(1) space.',
  complexity: { time: 'O(m+n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: '29 is at [2, 2]',
      objective: 'Read the staircase for 29.',
      prompt: 'Search a Sorted Matrix: the key is 29. Which pattern fits?',
      correct: '11 steps down to 22, then 30 steps left onto 29. Return [2, 2].',
      distractors: [
        'Search a Sorted Matrix starts at 1 and scans each row until 29.',
        'Search a Sorted Matrix steps down from 30, because a bigger cell is closer to the bottom.',
        'Search a Sorted Matrix binary-searches row 2 and stops on 13.',
      ],
      explanation:
        '11 and 22 are smaller, so those rows drop. 30 is bigger, so that column drops and the next cell is 29.',
    },
    invariant: {
      title: 'What the cursor has dropped',
      objective: 'Say which region is already gone.',
      prompt: 'Search a Sorted Matrix, after leaving 11 and 22 for key 29: what must stay true?',
      correct: 'The rows above the cursor are too small. Column 3, to the right, is too big.',
      distractors: [
        'Search a Sorted Matrix has already dropped every cell left of 30.',
        'Search a Sorted Matrix treats the cells below 30 as too small.',
        'Search a Sorted Matrix has compared only 30 so far.',
      ],
      explanation: 'A smaller corner drops its row. A bigger corner drops its column.',
    },
    move: {
      title: 'Left off 30',
      objective: 'Recall the step that finds 29.',
      prompt: 'Search a Sorted Matrix: the cursor is on 30 and the key is 29. What is next?',
      correct: 'Step left onto 29. Everything below 30 is larger.',
      distractors: [
        'Search a Sorted Matrix steps down from 30 onto 34.',
        'Search a Sorted Matrix steps up from 30 back to 22.',
        'Search a Sorted Matrix restarts at 10, the left edge of this row.',
      ],
      explanation: '30 is bigger than 29, so the rest of that column is bigger too.',
    },
    guardrail: {
      title: 'Land on the bottom-left',
      objective: 'Catch a loop that stops one column early.',
      prompt: 'Search a Sorted Matrix: the key is 21, the bottom-left cell. What must you check?',
      correct:
        'The walk must be allowed to reach j = 0. Stopping while j > 0 misses 21 and returns [-1, -1].',
      distractors: [
        'Search a Sorted Matrix can stop on 27, because the next left step is optional.',
        'Search a Sorted Matrix finds 21 by stepping up the first column.',
        'Search a Sorted Matrix treats a bottom-left key as absent.',
      ],
      explanation:
        'The path is 11, 22, 16, 29, 13, 27, then 21 at [3, 0]. The last column is legal.',
    },
    proof: {
      title: 'Prove Search a Sorted Matrix',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Search a Sorted Matrix terminates with the right cell?',
      correct:
        'Each comparison drops one row or one column, so it terminates. Complexity: O(m+n) time and O(1) space.',
      distractors: [
        'Search a Sorted Matrix visits every cell, so the cost is the area of the matrix.',
        'Search a Sorted Matrix binary-searches each row, so a miss still scans every row.',
        'Search a Sorted Matrix can return to a cell it already stepped off.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const KNAPSACK_TRAINING: ProblemDojoTrainingModel = {
  family: 'dynamic-programming',
  pattern: '0/1 Knapsack',
  statement:
    'Each item is used once. dp[i][w] is the best value from the first i items within capacity w.',
  scenario: '0/1 Knapsack visible case: weights 1, 3, 4, 5 and values 1, 4, 5, 7. dp[4][7] is 9.',
  invariant: 'A cell uses only earlier items. The current item is still a skip-or-take choice.',
  nextMove: 'Item weight 4 value 5 at capacity 7: skip is 5, take is 9. Write 9.',
  guardrail:
    'A left-to-right 1D fill reads the cell just written and can count the weight-1 item again.',
  proof:
    'Each cell is filled once, so it terminates. Complexity: O(n * capacity) time and O(capacity) space.',
  complexity: { time: 'O(n * capacity)', space: 'O(capacity)' },
  gates: {
    recognize: {
      title: 'The best pack is 9',
      objective: 'Read the finished table.',
      prompt:
        '0/1 Knapsack: capacity 7, weights 1, 3, 4, 5, values 1, 4, 5, 7. Which pattern fits?',
      correct: 'Take weight 3 value 4 and weight 4 value 5. dp[4][7] is 9.',
      distractors: [
        '0/1 Knapsack takes every item. dp[4][7] is 17.',
        '0/1 Knapsack keeps only weight 5 value 7. dp[4][7] is 7.',
        '0/1 Knapsack pairs weight 5 value 7 with weight 1 value 1. dp[4][7] is 8.',
      ],
      explanation: 'Weight 3 plus weight 4 fills the bag. 4 + 5 beats 7 + 1.',
    },
    invariant: {
      title: 'Earlier items only',
      objective: 'Say what a cell may use.',
      prompt: '0/1 Knapsack, while filling the row for weight 4 value 5: what must stay true?',
      correct: 'The take reads the previous row. This item has not been packed yet.',
      distractors: [
        '0/1 Knapsack reads the cell just written in this row.',
        '0/1 Knapsack may pack weight 5 before this row finishes.',
        '0/1 Knapsack stores the final answer in every cell of the row.',
      ],
      explanation:
        'The previous row is the best pack without this item. This row decides skip or take.',
    },
    move: {
      title: 'Take beats skip',
      objective: 'Recall the write at capacity 7.',
      prompt: '0/1 Knapsack: item weight 4 value 5, capacity 7, skip 5, take 9. What is next?',
      correct: 'Write dp[3][7] = 9. Take adds 5 to the previous row at capacity 3.',
      distractors: [
        '0/1 Knapsack writes 5, because skip avoids the heavier item.',
        '0/1 Knapsack writes 14, the sum of skip and take.',
        '0/1 Knapsack writes the 9 into dp[3][3].',
      ],
      explanation:
        'The previous row at capacity 3 is 4. Adding the value 5 gives 9, which beats 5.',
    },
    guardrail: {
      title: 'Do not reuse the item',
      objective: 'Catch a left-to-right 1D fill.',
      prompt:
        '0/1 Knapsack: a 1D row scans capacity left to right after placing weight 1 value 1. What must you check?',
      correct: 'The next cell reads the value just written, so that item is counted again.',
      distractors: [
        '0/1 Knapsack can scan either way. The previous item is unchanged.',
        '0/1 Knapsack only updates capacity 0 on a left-to-right scan.',
        '0/1 Knapsack drops the item, so the row stays zero.',
      ],
      explanation: 'Right to left still reads cells that belong to the previous item.',
    },
    proof: {
      title: 'Prove 0/1 Knapsack',
      objective: 'Justify why the table finishes.',
      prompt: 'What proves 0/1 Knapsack terminates with the best value?',
      correct:
        'Each cell is filled once, so it terminates. Complexity: O(n * capacity) time and O(capacity) space.',
      distractors: [
        '0/1 Knapsack tries every subset, so the time is O(2^n).',
        '0/1 Knapsack stores a full row per item, so the extra space is O(n * capacity).',
        '0/1 Knapsack can revisit a cell after a later item changes it.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ADD_BINARY_TRAINING: ProblemDojoTrainingModel = {
  family: 'string',
  pattern: 'Binary string addition',
  statement:
    'Walk from the right. Emit sum % 2 and keep sum / 2 as carry. A leftover carry is a leading 1.',
  scenario: 'Add Binary visible case: "11" + "1" is "100". The last column is the leftover carry.',
  invariant:
    'Bits already emitted are the low part of the sum. Carry is the only value still owed.',
  nextMove: 'The first column of "11" + "1" is 0+1+1. Emit 0 and set the carry to 1.',
  guardrail: 'Stopping when both strings end drops the final carry, so "11" + "1" returns "00".',
  proof:
    'Each step consumes one column, so it terminates. Complexity: O(max(len)) time and O(max(len)) space.',
  complexity: { time: 'O(max(len))', space: 'O(max(len))' },
  gates: {
    recognize: {
      title: '"11" + "1" is "100"',
      objective: 'Read the finished sum.',
      prompt: 'Add Binary: the strings are "11" and "1". Which pattern fits?',
      correct: 'Return "100". The last column is the leftover carry.',
      distractors: [
        'Add Binary returns "00". Both strings are finished after two bits.',
        'Add Binary returns "110". The strings are concatenated.',
        'Add Binary returns "10". The first column is dropped.',
      ],
      explanation:
        '1+1 writes 0 and carries 1. The next column writes 0 and carries 1. That carry is the leading 1.',
    },
    invariant: {
      title: 'Carry is the only debt',
      objective: 'Say what the next column still owes.',
      prompt: 'Add Binary, after the first column of "11" + "1" writes 0: what must stay true?',
      correct: 'The low bit is 0. The carry 1 is the only value still owed to the next column.',
      distractors: [
        'Add Binary has already written the leading 1.',
        'Add Binary clears the carry because both bits were 1.',
        'Add Binary stores the unfinished sum in a second string.',
      ],
      explanation: 'Emitted bits are final. Only the carry moves left.',
    },
    move: {
      title: 'Emit 0, carry 1',
      objective: 'Recall the first column.',
      prompt: 'Add Binary: the first column of "11" + "1" is carry 0, a=1, b=1. What is next?',
      correct: 'Emit 0. The next carry is 1.',
      distractors: [
        'Add Binary emits 1 and clears the carry.',
        'Add Binary emits 2, the raw sum.',
        'Add Binary skips the column because the bits match.',
      ],
      explanation: 'sum = 2. The bit is 2 % 2 and the carry is 2 / 2.',
    },
    guardrail: {
      title: 'Keep the last carry',
      objective: 'Catch a walk that stops on the last bits.',
      prompt:
        'Add Binary: both strings of "11" + "1" are used and the carry is still 1. What must you check?',
      correct: 'The loop must run once more. Stopping here returns "00" instead of "100".',
      distractors: [
        'Add Binary can stop. A carry with no bits left is discarded.',
        'Add Binary writes the carry into the first bit, so the answer is "10".',
        'Add Binary pads a 0 and returns "000".',
      ],
      explanation: 'The leftover carry is a real column. It becomes the leading 1.',
    },
    proof: {
      title: 'Prove Add Binary',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Add Binary terminates with the right sum?',
      correct:
        'Each step consumes one column, so it terminates. Complexity: O(max(len)) time and O(max(len)) space.',
      distractors: [
        'Add Binary parses both strings as integers, so a 64-one string still fits.',
        'Add Binary rescans from the right after every carry, so the time is quadratic.',
        'Add Binary can walk back into a column it already emitted.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ADD_SPACES_TRAINING: ProblemDojoTrainingModel = {
  family: 'string',
  pattern: 'String builder scan',
  statement:
    'A paren gets one space on each side. A space after a space is skipped. Trim the ends.',
  scenario:
    'Add Spaces Around Parentheses in a String visible case: "(a(b)c)" becomes "( a ( b ) c )".',
  invariant: 'prevSpace is true when the builder is empty or already ends in a space.',
  nextMove: 'The builder is "( a" and the next character is "(". Write a space, then "( ".',
  guardrail:
    'On "f((x))", prevSpace is already true at the second "(". Another space would double it.',
  proof: 'Each character is visited once, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'One space around each paren',
      objective: 'Read the padded string.',
      prompt:
        'Add Spaces Around Parentheses in a String: the input is "(a(b)c)". Which pattern fits?',
      correct: '"( a ( b ) c )". Each paren has one space on each side.',
      distractors: [
        'Add Spaces Around Parentheses in a String returns "(a (b) c)". Only the inner paren is padded.',
        'Add Spaces Around Parentheses in a String returns "( a( b) c )". A paren gets a space on one side.',
        'Add Spaces Around Parentheses in a String returns " ( a ( b ) c ) ". A space leads the first paren.',
      ],
      explanation:
        'prevSpace starts true, so the first "(" has no leading space. The trailing space is trimmed.',
    },
    invariant: {
      title: 'prevSpace matches the end',
      objective: 'Say when a space is already there.',
      prompt: 'Add Spaces Around Parentheses in a String, after writing "( ": what must stay true?',
      correct: 'prevSpace is true. The builder already ends in a space.',
      distractors: [
        'Add Spaces Around Parentheses in a String sets prevSpace false after every paren.',
        'Add Spaces Around Parentheses in a String forgets the last character and always pads.',
        'Add Spaces Around Parentheses in a String stores the space count in a second string.',
      ],
      explanation:
        'A paren writes itself and one trailing space, so the next pad must see that space.',
    },
    move: {
      title: 'Space before the inner paren',
      objective: 'Recall the write after a letter.',
      prompt:
        'Add Spaces Around Parentheses in a String: the builder is "( a" and the next character is "(". What is next?',
      correct: 'Write a space, then "( ". prevSpace was false.',
      distractors: [
        'Add Spaces Around Parentheses in a String writes "(" with no space.',
        'Add Spaces Around Parentheses in a String writes two spaces, then "(".',
        'Add Spaces Around Parentheses in a String skips the inner paren.',
      ],
      explanation:
        'The letter a cleared prevSpace, so this paren needs a space in front and one after.',
    },
    guardrail: {
      title: 'Do not double the space',
      objective: 'Catch a pad in front of a touching paren.',
      prompt:
        'Add Spaces Around Parentheses in a String: on "f((x))" the second "(" arrives while prevSpace is true. What must you check?',
      correct: 'Do not write another space. The builder becomes "f ( ( x ) )".',
      distractors: [
        'Add Spaces Around Parentheses in a String writes a second space, so the parens are "f (  ( x ) )".',
        'Add Spaces Around Parentheses in a String drops the second paren.',
        'Add Spaces Around Parentheses in a String keeps the parens touching: "f (( x ))".',
      ],
      explanation: 'The first paren already left a space. A touching paren adds no second one.',
    },
    proof: {
      title: 'Prove Add Spaces Around Parentheses in a String',
      objective: 'Justify why the scan finishes.',
      prompt:
        'What proves Add Spaces Around Parentheses in a String terminates with one space around each paren?',
      correct:
        'Each character is visited once, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Add Spaces Around Parentheses in a String rescans the builder after every paren, so the time is quadratic.',
        'Add Spaces Around Parentheses in a String edits the input in place, so the extra space is O(1).',
        'Add Spaces Around Parentheses in a String can return to a character it already wrote.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ADD_BIG_STRINGS_TRAINING: ProblemDojoTrainingModel = {
  family: 'string',
  pattern: 'Big integer string addition',
  statement:
    'Walk from the right. Emit sum % 10 and keep sum / 10 as carry. A leftover carry is a leading digit.',
  scenario: 'Add Two Big String Numbers visible case: "456" + "77" is "533".',
  invariant:
    'Digits already emitted are the low part of the sum. Carry is the only value still owed.',
  nextMove: 'The first column of "456" + "77" is 6+7. Emit 3 and set the carry to 1.',
  guardrail: 'Stopping when both strings of "999" + "1" end drops the carry and returns "000".',
  proof:
    'Each step consumes one column, so it terminates. Complexity: O(max(len)) time and O(max(len)) space.',
  complexity: { time: 'O(max(len))', space: 'O(max(len))' },
  gates: {
    recognize: {
      title: '"456" + "77" is "533"',
      objective: 'Read the finished sum.',
      prompt: 'Add Two Big String Numbers: the strings are "456" and "77". Which pattern fits?',
      correct: 'Return "533". The columns are 3, then 3, then 5.',
      distractors: [
        'Add Two Big String Numbers returns "45677". The strings are concatenated.',
        'Add Two Big String Numbers returns "335". The digits stay least-significant first.',
        'Add Two Big String Numbers returns "523". The carry is dropped after the first column.',
      ],
      explanation: '6+7 writes 3 and carries 1. 5+7+1 writes 3 and carries 1. 4+1 writes 5.',
    },
    invariant: {
      title: 'Carry is the only debt',
      objective: 'Say what the next column still owes.',
      prompt:
        'Add Two Big String Numbers, after the first column of "456" + "77" writes 3: what must stay true?',
      correct: 'The low digit is 3. The carry 1 is the only value still owed to the next column.',
      distractors: [
        'Add Two Big String Numbers has already written the leading 5.',
        'Add Two Big String Numbers clears the carry because 13 used both digits.',
        'Add Two Big String Numbers stores the unfinished sum in a second string.',
      ],
      explanation: 'Emitted digits are final. Only the carry moves left.',
    },
    move: {
      title: 'Emit 3, carry 1',
      objective: 'Recall the first column.',
      prompt:
        'Add Two Big String Numbers: the first column of "456" + "77" is 6 and 7. What is next?',
      correct: 'Emit 3. The next carry is 1.',
      distractors: [
        'Add Two Big String Numbers emits 13, the raw sum.',
        'Add Two Big String Numbers emits 6 and ignores 7.',
        'Add Two Big String Numbers emits 1 and clears the rest of the column.',
      ],
      explanation: 'sum = 13. The digit is 13 % 10 and the carry is 13 / 10.',
    },
    guardrail: {
      title: 'Keep the last carry',
      objective: 'Catch a walk that stops on the last digits.',
      prompt:
        'Add Two Big String Numbers: both strings of "999" + "1" are used and the carry is still 1. What must you check?',
      correct: 'The loop must run once more. Stopping here returns "000" instead of "1000".',
      distractors: [
        'Add Two Big String Numbers can stop. A carry with no digits left is discarded.',
        'Add Two Big String Numbers writes the carry into the first digit, so the answer is "1999".',
        'Add Two Big String Numbers pads a 0 and returns "0000".',
      ],
      explanation:
        '999 + 1 ripples a carry through every column. The leftover carry is the leading 1.',
    },
    proof: {
      title: 'Prove Add Two Big String Numbers',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Add Two Big String Numbers terminates with the right sum?',
      correct:
        'Each step consumes one column, so it terminates. Complexity: O(max(len)) time and O(max(len)) space.',
      distractors: [
        'Add Two Big String Numbers parses both strings as integers, so a 30-digit string still fits.',
        'Add Two Big String Numbers rescans from the right after every carry, so the time is quadratic.',
        'Add Two Big String Numbers can walk back into a column it already emitted.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ADD_TWO_NUMBERS_TRAINING: ProblemDojoTrainingModel = {
  family: 'linked-list',
  pattern: 'Digit carry',
  statement:
    'Add ones-first. Write sum % 10 and keep sum / 10 as carry. A leftover carry is one more node.',
  scenario: 'Add Two Numbers visible case: [2, 4, 3] + [5, 6, 4] is [7, 0, 8].',
  invariant:
    'The output list stores the completed low-order digits. Carry holds the remaining overflow.',
  nextMove: 'Position 1 is 4+6. Write 0 and set the carry to 1.',
  guardrail: 'Stopping when both lists of [9, 9] + [1] end drops the carry and returns [0, 0].',
  proof:
    'Each step appends one digit, so it terminates. Complexity: O(max(n,m)) time and output space; O(1) auxiliary space.',
  complexity: { time: 'O(max(n,m))', space: 'O(max(n,m)) output; O(1) auxiliary' },
  gates: {
    recognize: {
      title: '[2, 4, 3] + [5, 6, 4] is [7, 0, 8]',
      objective: 'Read the finished chain.',
      prompt: 'Add Two Numbers: the lists are [2, 4, 3] and [5, 6, 4]. Which pattern fits?',
      correct: 'Return [7, 0, 8]. That is 807, ones digit first.',
      distractors: [
        'Add Two Numbers returns [8, 0, 7]. The digits are stored most-significant first.',
        'Add Two Numbers returns [7, 10, 7]. The tens column is left as 10.',
        'Add Two Numbers returns [2, 4, 3, 5, 6, 4]. The lists are concatenated.',
      ],
      explanation: '2+5 writes 7. 4+6 writes 0 and carries 1. 3+4+1 writes 8.',
    },
    invariant: {
      title: 'Low digits are final',
      objective: 'Say what the next node still owes.',
      prompt:
        'Add Two Numbers, after position 0 of [2, 4, 3] + [5, 6, 4] writes 7: what must stay true?',
      correct: 'The ones node is 7. The carry is 0, so nothing is owed to the tens place yet.',
      distractors: [
        'Add Two Numbers has already written the hundreds digit 8.',
        'Add Two Numbers still owes a carry from 2+5.',
        'Add Two Numbers stores the unfinished sum on a second list.',
      ],
      explanation: 'Written nodes are final. Only the carry moves to the next place.',
    },
    move: {
      title: 'Write 0, carry 1',
      objective: 'Recall the tens column.',
      prompt: 'Add Two Numbers: position 1 is 4 and 6. What is next?',
      correct: 'Write 0. The next carry is 1.',
      distractors: [
        'Add Two Numbers writes 10, the raw sum.',
        'Add Two Numbers writes 4 and ignores 6.',
        'Add Two Numbers writes 1 and stops.',
      ],
      explanation: 'sum = 10. The node is 10 % 10 and the carry is 1.',
    },
    guardrail: {
      title: 'Keep the last carry',
      objective: 'Catch a walk that stops when both lists end.',
      prompt:
        'Add Two Numbers: both lists of [9, 9] + [1] are used and the carry is still 1. What must you check?',
      correct:
        'The loop must write one more node. Stopping here returns [0, 0] instead of [0, 0, 1].',
      distractors: [
        'Add Two Numbers can stop. A carry with no digits left is discarded.',
        'Add Two Numbers pads a zero node onto the shorter list before adding.',
        'Add Two Numbers writes the carry into the first node, so the answer is [1, 0].',
      ],
      explanation: '99 + 1 ripples a carry off the end. That leftover carry is the node 1.',
    },
    proof: {
      title: 'Prove Add Two Numbers',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Add Two Numbers terminates with the right chain?',
      correct:
        'Each step appends one digit, so it terminates. Complexity: O(max(n,m)) time and output space; O(1) auxiliary space.',
      distractors: [
        'Add Two Numbers converts both lists to integers, so a long chain still fits.',
        'Add Two Numbers reuses the input nodes, so it allocates no result nodes.',
        'Add Two Numbers can walk back into a digit it already wrote.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ALIEN_DICTIONARY_TRAINING: ProblemDojoTrainingModel = {
  family: 'topological-sort',
  pattern: "BFS topological sort (Kahn's)",
  statement: "The first differing letters are an edge. Kahn's order is the alphabet.",
  scenario: 'Alien Dictionary visible case: wrt, wrf, er, ett, rftt sorts as "wertf".',
  invariant: 'A letter is ready only when every predecessor is already placed.',
  nextMove: 'w is placed and e drops to in-degree 0. Enqueue e.',
  guardrail: 'abc listed before ab never differs. The answer is "".',
  proof:
    'Each step places one ready letter, so it terminates. Complexity: O(C) time and O(1) space.',
  complexity: { time: 'O(C)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'The order is wertf',
      objective: 'Read the finished alphabet.',
      prompt: 'Alien Dictionary: the words are wrt, wrf, er, ett, rftt. Which pattern fits?',
      correct: 'Return "wertf". w before e before r before t before f.',
      distractors: [
        'Alien Dictionary returns "wrtfe". Letters stay in first-seen order.',
        'Alien Dictionary returns "ftrwe". The finish stack is reversed.',
        'Alien Dictionary returns "". These words contain a cycle.',
      ],
      explanation: 'The edges are t→f, w→e, r→t, and e→r. Only w starts ready.',
    },
    invariant: {
      title: 'Ready means in-degree 0',
      objective: 'Say when a letter may be placed.',
      prompt: 'Alien Dictionary, before e is enqueued: what must stay true?',
      correct: 'e is ready only after w is placed. Its in-degree is then 0.',
      distractors: [
        'Alien Dictionary can place e while w is still unplaced.',
        'Alien Dictionary places every letter as soon as it is seen.',
        'Alien Dictionary stores the unfinished order on a second graph.',
      ],
      explanation: "w→e is e's only incoming edge. Removing w is what makes e ready.",
    },
    move: {
      title: 'Enqueue e',
      objective: 'Recall the step after w.',
      prompt: "Alien Dictionary: w is placed and e's in-degree falls to 0. What is next?",
      correct: 'Enqueue e. Every predecessor of e is already placed.',
      distractors: [
        'Alien Dictionary enqueues f. It is the last letter seen.',
        'Alien Dictionary enqueues r and t together.',
        'Alien Dictionary stops. One source is enough.',
      ],
      explanation: 'A letter joins the queue when its in-degree hits 0.',
    },
    guardrail: {
      title: 'A prefix has no edge',
      objective: 'Catch a longer word listed ahead of its prefix.',
      prompt: 'Alien Dictionary: the words are abc, then ab. What must you check?',
      correct: 'Return "". ab is a proper prefix of abc and is listed after it.',
      distractors: [
        'Alien Dictionary returns "abc". The longer word comes first.',
        'Alien Dictionary returns "c". The extra letter is the only edge.',
        'Alien Dictionary returns "ab". The extra letter is dropped.',
      ],
      explanation:
        'The words never differ. No letter order sorts a longer word ahead of its own prefix.',
    },
    proof: {
      title: 'Prove Alien Dictionary',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Alien Dictionary terminates with a valid alphabet?',
      correct:
        'Each step places one ready letter, so it terminates. Complexity: O(C) time and O(1) space.',
      distractors: [
        'Alien Dictionary compares every pair of words, so the time is quadratic in the word count.',
        'Alien Dictionary stores one node per character occurrence, so the extra space is O(C).',
        'Alien Dictionary can place a letter again after a later word changes its edge.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const LENGTH_K_STRINGS_TRAINING: ProblemDojoTrainingModel = {
  family: 'backtracking',
  pattern: 'k-length strings from charset with reuse',
  statement:
    'Append any charset letter, including one already used. Record the path at length k, then drop the last letter.',
  scenario:
    'All Length-K Strings From a Character Set visible case: "ab", k = 2 records aa, ab, ba, bb.',
  invariant:
    'The path is a prefix shorter than k, or a finished string that has just been recorded.',
  nextMove: 'After recording aa, drop the last a and append b. The next string is ab.',
  guardrail: 'Refusing a repeated letter on "ab", k = 2, drops aa and bb.',
  proof:
    'Each call appends one letter or returns, so it terminates. Complexity: O(k * s^k) time and O(k * s^k) space.',
  complexity: { time: 'O(k * s^k)', space: 'O(k * s^k)' },
  gates: {
    recognize: {
      title: 'Four strings from ab',
      objective: 'Read the recorded set.',
      prompt: 'All Length-K Strings From a Character Set: charset "ab", k = 2. Which pattern fits?',
      correct: 'Record aa, ab, ba, and bb. Letters may repeat, and order matters.',
      distractors: [
        'All Length-K Strings From a Character Set records ab only. Repeats are skipped.',
        'All Length-K Strings From a Character Set records a and b. Shorter prefixes count.',
        'All Length-K Strings From a Character Set records aa and bb. Different letters cannot share a string.',
      ],
      explanation: 'Each of the two positions tries a and then b. That is four strings.',
    },
    invariant: {
      title: 'The path is a prefix',
      objective: 'Say what the builder holds between records.',
      prompt:
        'All Length-K Strings From a Character Set, after recording aa and dropping the last a: what must stay true?',
      correct: 'The path is "a". The next append fills position 2.',
      distractors: [
        'All Length-K Strings From a Character Set leaves the path as "aa" after the record.',
        'All Length-K Strings From a Character Set clears the whole path before the next letter.',
        'All Length-K Strings From a Character Set stores every sibling on the same path.',
      ],
      explanation: 'Only the last letter is undone. The prefix "a" is still the first position.',
    },
    move: {
      title: 'ab after aa',
      objective: 'Recall the sibling of aa.',
      prompt:
        'All Length-K Strings From a Character Set: "aa" was just recorded on charset "ab". What is next?',
      correct: 'Drop the last a and append b. Record ab.',
      distractors: [
        'All Length-K Strings From a Character Set records aa again.',
        'All Length-K Strings From a Character Set changes the first letter first, so the next string is ba.',
        'All Length-K Strings From a Character Set stops. The first branch is the whole answer.',
      ],
      explanation: 'The second position still has b to try before the first position moves on.',
    },
    guardrail: {
      title: 'Allow the repeat',
      objective: 'Catch a search that bans a used letter.',
      prompt:
        'All Length-K Strings From a Character Set: a search refuses to reuse a letter on "ab", k = 2. What must you check?',
      correct: 'aa and bb are missing. ab and ba are different strings, not one pair.',
      distractors: [
        'All Length-K Strings From a Character Set is right to skip repeats. Length k cannot reuse a letter.',
        'All Length-K Strings From a Character Set only loses ba. The first order is enough.',
        'All Length-K Strings From a Character Set should also record the empty string.',
      ],
      explanation: 'Every position may use any charset letter, including one already on the path.',
    },
    proof: {
      title: 'Prove All Length-K Strings From a Character Set',
      objective: 'Justify why the search finishes.',
      prompt:
        'What proves All Length-K Strings From a Character Set terminates with every length-k string?',
      correct:
        'Each call appends one letter or returns, so it terminates. Complexity: O(k * s^k) time and O(k * s^k) space.',
      distractors: [
        'All Length-K Strings From a Character Set tries each letter once, so the time is O(s * k).',
        'All Length-K Strings From a Character Set keeps only the last string, so the extra space is O(k).',
        'All Length-K Strings From a Character Set can revisit a finished string after a later branch.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const PAINTED_AREA_TRAINING: ProblemDojoTrainingModel = {
  family: 'design',
  pattern: 'Jump array: hop over old paint and repoint to the day end',
  statement:
    'A bare cell is counted and jumps to the next unit. A painted cell hops and repoints to the day end.',
  scenario: 'Amount of New Area Painted Each Day visible case: [1,4) then [2,5) returns [3, 1].',
  invariant: 'jump[i] is 0 on a bare cell, or the next cell a later walk should try.',
  nextMove: 'On day 2, jump[2] is 3. Hop to 3 and repoint jump[2] to 5.',
  guardrail: 'Subtracting [3,6) from each earlier day separately counts cells 3 and 5 twice.',
  proof:
    'Each hop or paint advances the cursor, so it terminates. Complexity: O((n + C) log C) time and O(C) space.',
  complexity: { time: 'O((n + C) log C)', space: 'O(C)' },
  gates: {
    recognize: {
      title: 'Day 2 adds only 4',
      objective: 'Read the new area per day.',
      prompt:
        'Amount of New Area Painted Each Day: the days are [1,4) then [2,5). Which pattern fits?',
      correct: 'Return [3, 1]. Day 1 paints 1, 2, and 3. Day 2 only adds 4.',
      distractors: [
        'Amount of New Area Painted Each Day returns [3, 3]. Day 2 paints its whole stretch again.',
        'Amount of New Area Painted Each Day returns [3, 2]. Day 2 adds both 2 and 4.',
        'Amount of New Area Painted Each Day returns [4, 1]. The ranges include the right end.',
      ],
      explanation: 'Cells 2 and 3 are already painted. The only bare cell in [2,5) is 4.',
    },
    invariant: {
      title: 'A jump skips old paint',
      objective: 'Say what a painted cell stores.',
      prompt: 'Amount of New Area Painted Each Day, after day 1 paints [1,4): what must stay true?',
      correct: 'jump[1], jump[2], and jump[3] point at the next unit. Cell 4 is still bare.',
      distractors: [
        'Amount of New Area Painted Each Day leaves every jump at 0 after a cell is painted.',
        'Amount of New Area Painted Each Day points all three cells at 4 immediately.',
        'Amount of New Area Painted Each Day stores the painted days on a second list of cells.',
      ],
      explanation: 'A bare cell is counted once and then links to the following unit.',
    },
    move: {
      title: 'Hop off cell 2',
      objective: 'Recall the step on old paint.',
      prompt: 'Amount of New Area Painted Each Day: on day [2,5), jump[2] is 3. What is next?',
      correct: 'Hop to 3 and repoint jump[2] to 5. Cell 2 is not counted.',
      distractors: [
        'Amount of New Area Painted Each Day counts cell 2 again.',
        'Amount of New Area Painted Each Day stops the day at the first painted cell.',
        'Amount of New Area Painted Each Day jumps to 5 and counts 3 and 4 both.',
      ],
      explanation: "A painted cell is a hop. The link is repointed to this day's end.",
    },
    guardrail: {
      title: 'Do not subtract twice',
      objective: 'Catch an overlap counted per earlier day.',
      prompt:
        'Amount of New Area Painted Each Day: day [3,6) overlaps two earlier days. What must you check?',
      correct:
        'Cells 3 and 5 are already painted once. Subtracting each overlap separately counts them twice.',
      distractors: [
        'Amount of New Area Painted Each Day should add the two overlaps together.',
        'Amount of New Area Painted Each Day treats a double overlap as new paint.',
        'Amount of New Area Painted Each Day skips the day because any overlap means zero.',
      ],
      explanation:
        'The jump walk meets each painted cell once. A cell in two earlier ranges is still one cell.',
    },
    proof: {
      title: 'Prove Amount of New Area Painted Each Day',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Amount of New Area Painted Each Day terminates with the new area?',
      correct:
        'Each hop or paint advances the cursor, so it terminates. Complexity: O((n + C) log C) time and O(C) space.',
      distractors: [
        'Amount of New Area Painted Each Day subtracts every pair of days, so the time is quadratic.',
        'Amount of New Area Painted Each Day stores only the day list, so the extra space is O(n).',
        'Amount of New Area Painted Each Day can return to a cell after repointing its jump.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ARRAY_MANIPULATION_TRAINING: ProblemDojoTrainingModel = {
  family: 'prefix-sum',
  pattern: 'Difference Array + Prefix Sum',
  statement:
    'Mark +k at a and -k at b+1. The prefix sum is the array. The answer is the largest prefix.',
  scenario: 'Array Manipulation visible case: n = 8 and the three queries peak at 10.',
  invariant: 'The running prefix equals the value at the current index.',
  nextMove: 'Query [4, 8, 7] writes +7 at index 4 and -7 at index 9. The prefix at 4 becomes 10.',
  guardrail: 'Subtracting at b instead of b+1 drops index 5 from [1, 5, 3].',
  proof: 'Each query marks two ends, so it terminates. Complexity: O(n+m) time and O(n) space.',
  complexity: { time: 'O(n+m)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'The peak is 10',
      objective: 'Read the largest prefix.',
      prompt: 'Array Manipulation: n = 8, queries [1,5,3], [4,8,7], [6,7,1]. Which pattern fits?',
      correct: 'The largest value is 10. Index 4 holds 3 + 7.',
      distractors: [
        'Array Manipulation returns 11. Index 6 adds all three queries.',
        'Array Manipulation returns 3. Only the first query is applied.',
        'Array Manipulation returns 200. The sample is the five-element 100-query.',
      ],
      explanation:
        'The prefix is 3 until index 4, where +7 makes 10. Later indexes fall back below 10.',
    },
    invariant: {
      title: 'The prefix is the cell',
      objective: 'Say what the sweep has built.',
      prompt: 'Array Manipulation, when the sweep reaches index 4: what must stay true?',
      correct: 'The running total is the value at index 4, which is 10.',
      distractors: [
        'Array Manipulation stores the query list as the array value.',
        'Array Manipulation has already subtracted the end of [4, 8, 7].',
        'Array Manipulation keeps a separate copy of every prefix.',
      ],
      explanation:
        'Adding diff[i] to the running total reconstructs the cell. The max is the best total so far.',
    },
    move: {
      title: 'Mark both ends',
      objective: 'Recall the write for [4, 8, 7].',
      prompt: 'Array Manipulation: the query is [4, 8, 7]. What is next?',
      correct: 'Add 7 at index 4 and subtract 7 at index 9.',
      distractors: [
        'Array Manipulation adds 7 to every index from 4 through 8.',
        'Array Manipulation subtracts 7 at index 8, the last included cell.',
        'Array Manipulation adds 7 only at index 8.',
      ],
      explanation: 'Two marks replace a fill of the whole range. The fall happens just after 8.',
    },
    guardrail: {
      title: 'Subtract after the range',
      objective: 'Catch an end mark on the last included index.',
      prompt:
        'Array Manipulation: query [1, 5, 3] subtracts at index 5 instead of 6. What must you check?',
      correct: 'Index 5 never receives the +3. The fall has to wait until index 6.',
      distractors: [
        'Array Manipulation is right to subtract at the last included index.',
        'Array Manipulation should subtract at index 1 as well.',
        'Array Manipulation can ignore the end mark when n is 8.',
      ],
      explanation: 'b is included. The -k belongs at b+1.',
    },
    proof: {
      title: 'Prove Array Manipulation',
      objective: 'Justify why the sweep finishes.',
      prompt: 'What proves Array Manipulation terminates with the largest value?',
      correct:
        'Each query marks two ends, so it terminates. Complexity: O(n+m) time and O(n) space.',
      distractors: [
        'Array Manipulation fills every cell of every query, so the time is O(n*m).',
        'Array Manipulation stores only the queries, so the extra space is O(1).',
        'Array Manipulation can rescan a prefix after a later query changes an earlier mark.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const BASE_26_TRAINING: ProblemDojoTrainingModel = {
  family: 'math',
  pattern: 'Bijective base-26 encoding',
  statement: 'Decrement before the mod. The letter is A plus n % 26. Reverse the buffer.',
  scenario: 'Base 26 Encoding visible case: 28 becomes "AB".',
  invariant: 'The buffer holds the right-hand letters. n is the columns still to the left.',
  nextMove: 'For 28, decrement to 27. Emit B, then n becomes 1.',
  guardrail: 'Skipping the decrement turns 26 into "BA" instead of "Z".',
  proof:
    'Each step divides n by 26, so it terminates. Complexity: O(log n) time and O(log n) space.',
  complexity: { time: 'O(log n)', space: 'O(log n)' },
  gates: {
    recognize: {
      title: '28 is AB',
      objective: 'Read the finished title.',
      prompt: 'Base 26 Encoding: n is 28. Which pattern fits?',
      correct: 'Return "AB". The first remainder is B, then A.',
      distractors: [
        'Base 26 Encoding returns "BA". The buffer is not reversed.',
        'Base 26 Encoding returns "BB". 28 is two copies of 14.',
        'Base 26 Encoding returns "A". 28 divided by 26 is only one letter.',
      ],
      explanation:
        '27 % 26 is 1, which is B. The leftover 1 decrements to 0, which is A. Reverse to AB.',
    },
    invariant: {
      title: 'The buffer is the right side',
      objective: 'Say what is already peeled off.',
      prompt: 'Base 26 Encoding, after 28 emits B and n is 1: what must stay true?',
      correct: 'B is the right-hand letter. n = 1 is the column still to the left.',
      distractors: [
        'Base 26 Encoding has already written the A.',
        'Base 26 Encoding cleared n, so the title is just B.',
        'Base 26 Encoding stores the unfinished title in a second integer.',
      ],
      explanation: 'Letters leave least-significant first. What remains in n is still to the left.',
    },
    move: {
      title: 'Emit B first',
      objective: 'Recall the first step of 28.',
      prompt: 'Base 26 Encoding: n is 28. What is next?',
      correct: 'Decrement to 27. Emit B, then set n to 1.',
      distractors: [
        'Base 26 Encoding emits A from 28 % 26 and leaves n at 1.',
        'Base 26 Encoding emits both letters before dividing.',
        'Base 26 Encoding divides by 26 first and emits nothing.',
      ],
      explanation: 'The decrement makes 27. 27 % 26 is B, and 27 / 26 is 1.',
    },
    guardrail: {
      title: 'Decrement before 26',
      objective: 'Catch a mod that treats 26 as a zero digit.',
      prompt:
        'Base 26 Encoding: n is 26 and you take n % 26 before decrementing. What must you check?',
      correct: 'The remainder is 0, so the title becomes "BA" instead of "Z".',
      distractors: [
        'Base 26 Encoding still returns "Z". The order of the decrement does not matter.',
        'Base 26 Encoding returns "". 26 divides evenly, so there is no letter.',
        'Base 26 Encoding returns "A". 26 is the first letter.',
      ],
      explanation: 'There is no zero digit. Decrementing 26 makes 25, and 25 % 26 is Z.',
    },
    proof: {
      title: 'Prove Base 26 Encoding',
      objective: 'Justify why the loop finishes.',
      prompt: 'What proves Base 26 Encoding terminates with the column title?',
      correct:
        'Each step divides n by 26, so it terminates. Complexity: O(log n) time and O(log n) space.',
      distractors: [
        'Base 26 Encoding subtracts 1 each step, so the time is O(n).',
        'Base 26 Encoding stores only the last letter, so the extra space is O(1).',
        'Base 26 Encoding can return to a larger n after a later remainder.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const BASIC_CALCULATOR_TRAINING: ProblemDojoTrainingModel = {
  family: 'stack',
  pattern: 'Sign stack for nested expressions',
  statement:
    "On '(', save the result and the sign, then reset. On ')', add sign times the inner result back.",
  scenario: 'Basic Calculator visible case: "1-(2+3)" is -4.',
  invariant: 'The stack holds the outer result and the sign that applies to the open group.',
  nextMove: 'At the \'(\' in "1-(2+3)", push 1 and sign -1. The inner sum starts at 0.',
  guardrail: 'On \')\', dropping the saved minus adds 5, so "1-(2+3)" becomes 6.',
  proof: 'Each character is handled once, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: '"1-(2+3)" is -4',
      objective: 'Read the finished value.',
      prompt: 'Basic Calculator: the expression is "1-(2+3)". Which pattern fits?',
      correct: 'Return -4. The saved minus applies to the inner sum 5.',
      distractors: [
        'Basic Calculator returns 6. The group is added instead of subtracted.',
        'Basic Calculator returns 2. The expression is read as 1 - 2 + 3.',
        'Basic Calculator returns -6. The leading 1 is dropped.',
      ],
      explanation:
        'The inner group is 2+3 = 5. The sign banked before the parenthesis is -1, so 1 + (-1)*5 = -4.',
    },
    invariant: {
      title: 'The stack holds the outer sign',
      objective: 'Say what was saved at the parenthesis.',
      prompt: 'Basic Calculator, just after the \'(\' in "1-(2+3)": what must stay true?',
      correct: 'The stack holds 1 and sign -1. The inner result is 0.',
      distractors: [
        'Basic Calculator has already subtracted 2.',
        'Basic Calculator stores only the minus and drops the 1.',
        'Basic Calculator keeps the outer result in the same running total as the inner sum.',
      ],
      explanation: 'The open parenthesis banks the outer state so the inner sum can start clean.',
    },
    move: {
      title: 'Bank 1 and the minus',
      objective: 'Recall the push at the parenthesis.',
      prompt: 'Basic Calculator: the next character in "1-(2+3)" is \'(\'. What is next?',
      correct: 'Push 1 and sign -1. Reset the inner result to 0.',
      distractors: [
        'Basic Calculator subtracts 2 immediately.',
        'Basic Calculator pushes only the minus.',
        'Basic Calculator ignores the parenthesis and keeps adding.',
      ],
      explanation: 'The sign in front of the group has to survive until the matching close.',
    },
    guardrail: {
      title: 'Apply the saved sign',
      objective: 'Catch a close that adds the inner sum.',
      prompt:
        'Basic Calculator: at the \')\' of "1-(2+3)" the inner sum is 5. What must you check?',
      correct: 'Multiply 5 by the saved sign -1. Adding it raw returns 6 instead of -4.',
      distractors: [
        'Basic Calculator can add 5. The minus applied only to the 2.',
        'Basic Calculator returns the inner sum 5 and drops the outer 1.',
        'Basic Calculator negates every number, so the answer is -1-2-3.',
      ],
      explanation: 'The close pops the banked result and sign. The fold is outer + sign * inner.',
    },
    proof: {
      title: 'Prove Basic Calculator',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Basic Calculator terminates with the value of the expression?',
      correct:
        'Each character is handled once, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Basic Calculator restarts at each parenthesis, so the time is quadratic.',
        'Basic Calculator stores only the current number, so the extra space is O(1).',
        'Basic Calculator can reopen a group it already closed.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const BASIC_CALCULATOR_II_TRAINING: ProblemDojoTrainingModel = {
  family: 'stack',
  pattern: 'Operator-precedence stack scan',
  statement:
    'Plus and minus push a signed term. Times and divide fold into the stack top. The answer is the sum.',
  scenario: 'Basic Calculator II visible case: "3+2*2" is 7.',
  invariant:
    'The stack holds finished signed terms. The pending operator waits for the next number.',
  nextMove: 'In "3+2*2", after pushing 3 and 2, the last 2 multiplies the top: 2 * 2 = 4.',
  guardrail: 'Evaluating "3+2*2" left to right as (3+2)*2 returns 10 instead of 7.',
  proof: 'Each character is handled once, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: '"3+2*2" is 7',
      objective: 'Read the finished sum.',
      prompt: 'Basic Calculator II: the expression is "3+2*2". Which pattern fits?',
      correct: 'Return 7. The stack is [3, 4].',
      distractors: [
        'Basic Calculator II returns 10. It adds before it multiplies.',
        'Basic Calculator II returns 8. It multiplies every number.',
        'Basic Calculator II returns 3. It stops at the first term.',
      ],
      explanation:
        'Plus pushes 3, then plus pushes 2. The pending times folds 2 * 2 into the top. 3 + 4 = 7.',
    },
    invariant: {
      title: 'Signed terms stay on the stack',
      objective: 'Say what the stack holds after the first plus.',
      prompt: 'Basic Calculator II, just after the first "+" in "3+2*2": what must stay true?',
      correct: 'The stack holds 3. The pending operator is plus, waiting for the next number.',
      distractors: [
        'Basic Calculator II has already multiplied 2 * 2.',
        'Basic Calculator II stores the operators and drops the numbers.',
        'Basic Calculator II keeps one running total of 3 + 2.',
      ],
      explanation:
        'A plus only pushes. The multiply cannot fire until its right-hand number is complete.',
    },
    move: {
      title: 'Fold the multiply into the top',
      objective: 'Recall the last flush.',
      prompt:
        'Basic Calculator II: the last number in "3+2*2" is 2, and the pending operator is times. What is next?',
      correct: 'Replace the stack top 2 with 2 * 2. The stack becomes [3, 4].',
      distractors: [
        'Basic Calculator II pushes 2 as a third term.',
        'Basic Calculator II multiplies the whole stack by 2.',
        'Basic Calculator II adds 2 to 3 first.',
      ],
      explanation: 'Times and divide consume the previous term. Plus and minus start a new one.',
    },
    guardrail: {
      title: 'Multiply before you add',
      objective: 'Catch left-to-right evaluation.',
      prompt:
        'Basic Calculator II: "3+2*2" is on the stack as [3, 2] and the pending operator is times. What must you check?',
      correct: 'Fold 2 * 2 into the top. Adding first returns 10 instead of 7.',
      distractors: [
        'Basic Calculator II can add 3 + 2 first. The times applies to that sum.',
        'Basic Calculator II returns the last number, 2.',
        'Basic Calculator II truncates 2 * 2 toward zero and keeps 3.',
      ],
      explanation:
        'The pending operator is applied to the number that just ended, not to the whole expression.',
    },
    proof: {
      title: 'Prove Basic Calculator II',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Basic Calculator II terminates with the value of the expression?',
      correct:
        'Each character is handled once, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Basic Calculator II retries every operator, so the time is quadratic.',
        'Basic Calculator II stores only the last number, so the extra space is O(1).',
        'Basic Calculator II can leave a pending operator after the last number.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const BATTLESHIPS_TRAINING: ProblemDojoTrainingModel = {
  family: 'simulation',
  pattern: 'Single Pass',
  statement:
    "Count an X only when the cell above and the cell to the left are not X. That cell is the ship's top-left.",
  scenario:
    'Battleships in a Board visible case: the 3 by 4 board has 2 ships, counted at (0, 0) and (0, 3).',
  invariant:
    'Every ship counted so far was counted at its top-left X, and no later cell of that ship has been counted.',
  nextMove:
    'At (0, 3) the cell is X, the cell above is off the board, and the cell to the left is water. Count ship 2.',
  guardrail: 'On the 3-ship board, checking only the cell above also counts (0, 3) and returns 4.',
  proof: 'Each cell is visited once, so it terminates. Complexity: O(m·n) time and O(1) space.',
  complexity: { time: 'O(m·n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Two ships on the sample board',
      objective: 'Read the finished count.',
      prompt:
        'Battleships in a Board: the board is X . . X / . . . X / . . . X. Which pattern fits?',
      correct: 'Return 2. The corners are (0, 0) and (0, 3).',
      distractors: [
        'Battleships in a Board returns 4. It counts every X.',
        'Battleships in a Board returns 1. The vertical ship is joined to the first X.',
        'Battleships in a Board returns 3. The bottom X starts a new ship.',
      ],
      explanation:
        '(1, 3) and (2, 3) have an X above them, so they belong to the ship that started at (0, 3).',
    },
    invariant: {
      title: 'Only top-left corners are counted',
      objective: 'Say what stays true after (0, 3).',
      prompt: 'Battleships in a Board, just after counting (0, 3): what must stay true?',
      correct: 'Two ships are counted. The X cells below (0, 3) are not new ships.',
      distractors: [
        'Battleships in a Board has already counted (1, 3).',
        'Battleships in a Board cleared the X cells it counted.',
        'Battleships in a Board stores a visited set for the rest of the row.',
      ],
      explanation:
        'The count only grows at a top-left corner. Later cells of the same ship fail the above or left check.',
    },
    move: {
      title: 'Count the corner at (0, 3)',
      objective: 'Recall the second ship.',
      prompt: 'Battleships in a Board: the scan reaches (0, 3), which is X. What is next?',
      correct: 'Count it. The cell above is off the board and the cell to the left is water.',
      distractors: [
        'Battleships in a Board skips (0, 3) because another X exists in the row.',
        'Battleships in a Board floods the whole column before moving on.',
        'Battleships in a Board counts (0, 3) only after visiting (2, 3).',
      ],
      explanation:
        'A corner is an X with no X above and no X to the left. Both checks pass at (0, 3).',
    },
    guardrail: {
      title: 'Check the left neighbor too',
      objective: 'Catch a scan that only looks up.',
      prompt:
        'Battleships in a Board: on X . X X / X . . . / X . X . the cell (0, 3) is X and the cell above is empty. What must you check?',
      correct:
        'Also check the left cell. It is X, so (0, 3) is not a new ship. Counting it returns 4 instead of 3.',
      distractors: [
        'Battleships in a Board can count (0, 3). The cell above is water.',
        'Battleships in a Board must sink the ship by writing water over it.',
        'Battleships in a Board skips every X in column 3.',
      ],
      explanation:
        'The horizontal ship starts at (0, 2). (0, 3) continues it, so only the left check rejects it.',
    },
    proof: {
      title: 'Prove Battleships in a Board',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Battleships in a Board terminates with the number of ships?',
      correct:
        'Each cell is visited once, so it terminates. Complexity: O(m·n) time and O(1) space.',
      distractors: [
        'Battleships in a Board revisits each ship, so the time is quadratic in the number of X cells.',
        'Battleships in a Board stores a visited cell for every X, so the extra space is O(m·n).',
        'Battleships in a Board can leave a ship uncounted when its top-left is on the first row.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const BFS_SHORTEST_REACH_TRAINING: ProblemDojoTrainingModel = {
  family: 'graph-traversal',
  pattern: 'BFS from start node',
  statement:
    'Each edge counts 6. The first visit sets the distance. Unreached nodes stay -1, and the start is left out.',
  scenario: 'BFS: Shortest Reach visible case: from node 1 the answer is [6, 6, 12, 18, -1].',
  invariant:
    'A node already given a distance is not enqueued again. Node 6 stays -1 until an edge reaches it.',
  nextMove:
    'Dequeue node 1. Its neighbors 2 and 3 are unreached, so set both distances to 6 and enqueue them.',
  guardrail:
    'Starting at node 3, dropping the first slot instead of the start slot returns a list that still contains 0. The answer is [6, 12, 6, 12, -1].',
  proof:
    'Each node and edge is handled once, so it terminates. Complexity: O(V+E) time and O(V+E) space.',
  complexity: { time: 'O(V+E)', space: 'O(V+E)' },
  gates: {
    recognize: {
      title: 'From node 1 the distances skip the start',
      objective: 'Read the finished list.',
      prompt:
        'BFS: Shortest Reach: start at node 1 on the 6-node graph. Node 6 is isolated. Which pattern fits?',
      correct: 'Return [6, 6, 12, 18, -1]. Nodes 2 and 3 are one edge away.',
      distractors: [
        'BFS: Shortest Reach returns [0, 6, 6, 12, 18, -1]. It keeps the start.',
        'BFS: Shortest Reach returns [1, 1, 2, 3, -1]. It counts hops instead of 6.',
        'BFS: Shortest Reach returns [6, 6, 6, 6, 6]. It reaches the isolated node.',
      ],
      explanation:
        'Nodes 2 and 3 are 6. Node 4 is 12. Node 5 is 18. Node 6 stays -1. The start is omitted.',
    },
    invariant: {
      title: 'The first distance stays',
      objective: 'Say what stays true after nodes 2 and 3 are queued.',
      prompt:
        'BFS: Shortest Reach, just after node 1 sets dist[2] and dist[3] to 6: what must stay true?',
      correct: 'Nodes 2 and 3 will not be enqueued again. Node 6 is still -1.',
      distractors: [
        'BFS: Shortest Reach can shorten dist[2] when node 3 is visited.',
        'BFS: Shortest Reach marks a node only after its neighbors finish.',
        'BFS: Shortest Reach has already written dist[5] = 18.',
      ],
      explanation:
        'The distance is written when the node is discovered. A later edge sees a distance that is no longer -1.',
    },
    move: {
      title: 'Set the first layer to 6',
      objective: 'Recall the first dequeue.',
      prompt: 'BFS: Shortest Reach: node 1 is dequeued and its distance is 0. What is next?',
      correct: 'Set dist[2] = 6 and dist[3] = 6. Enqueue 2 and 3.',
      distractors: [
        'BFS: Shortest Reach sets both distances to 1.',
        'BFS: Shortest Reach enqueues node 6 because it has no edges.',
        'BFS: Shortest Reach writes the answer before visiting node 4.',
      ],
      explanation: 'Each edge adds 6. Nodes 2 and 3 are the only neighbors of node 1.',
    },
    guardrail: {
      title: 'Drop the start, not the first slot',
      objective: 'Catch a result that still contains 0.',
      prompt:
        'BFS: Shortest Reach: the start is node 3, not node 1. Distances are [6, 12, 0, 6, 12, -1]. What must you check?',
      correct:
        'Omit node 3. The answer is [6, 12, 6, 12, -1]. Dropping the first slot keeps the 0.',
      distractors: [
        'BFS: Shortest Reach always drops node 1, so the start stays in the list.',
        'BFS: Shortest Reach follows an edge only from its lower-numbered end.',
        'BFS: Shortest Reach returns -1 for every node past the start.',
      ],
      explanation:
        'The omitted slot is the start, wherever it sits. From node 3, nodes 1 and 4 are one edge away.',
    },
    proof: {
      title: 'Prove BFS: Shortest Reach',
      objective: 'Justify why the search finishes.',
      prompt: 'What proves BFS: Shortest Reach terminates with one distance per other node?',
      correct:
        'Each node and edge is handled once, so it terminates. Complexity: O(V+E) time and O(V+E) space.',
      distractors: [
        'BFS: Shortest Reach restarts from every node, so the time is quadratic.',
        'BFS: Shortest Reach stores only the current node, so the extra space is O(1).',
        'BFS: Shortest Reach can enqueue a node again after its distance is set.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const BINARY_SEARCH_RECURSIVE_TRAINING: ProblemDojoTrainingModel = {
  family: 'binary-search',
  pattern: 'Recursive binary search',
  statement:
    'Each call checks the middle, then recurses into the surviving half. An empty window returns -1.',
  scenario:
    'Binary Search (Recursive) visible case: on [1, 3, 4, 6, 8, 9, 11, 14, 17], target 9 is index 5.',
  invariant:
    'The target, if present, is inside the current [lo, hi]. A one-cell window is not empty.',
  nextMove:
    'search(0, 8) reads 8 at index 4. 8 is smaller than 9, so the next call is search(5, 8).',
  guardrail:
    'Target 17 sits at index 8. A base case of lo >= hi returns -1 at search(8, 8) before reading it.',
  proof:
    'Each call halves the window, so it terminates. Complexity: O(log n) time and O(log n) space.',
  complexity: { time: 'O(log n)', space: 'O(log n)' },
  gates: {
    recognize: {
      title: '9 is index 5',
      objective: 'Read the finished index.',
      prompt:
        'Binary Search (Recursive): the array is [1, 3, 4, 6, 8, 9, 11, 14, 17] and the target is 9. Which pattern fits?',
      correct: 'Return 5. search(5, 5) reads 9.',
      distractors: [
        'Binary Search (Recursive) returns 4. The first middle is the answer.',
        'Binary Search (Recursive) returns 6. 11 is close enough.',
        'Binary Search (Recursive) returns -1. An interior index needs a loop.',
      ],
      explanation:
        'search(0, 8) reads 8 and goes right. search(5, 8) reads 11 and goes left. search(5, 5) reads 9.',
    },
    invariant: {
      title: 'The live window still holds 9',
      objective: 'Say what stays true after the first call.',
      prompt:
        'Binary Search (Recursive), just after search(0, 8) chooses the right half: what must stay true?',
      correct: 'The next window is [5, 8]. Index 4 is too small and is not searched again.',
      distractors: [
        'Binary Search (Recursive) still includes index 4 in the next call.',
        'Binary Search (Recursive) has already returned -1.',
        'Binary Search (Recursive) keeps every discarded cell on the stack as a second search.',
      ],
      explanation: 'The call that saw 8 waits, but the next frame starts at mid + 1.',
    },
    move: {
      title: 'Recurse to search(5, 8)',
      objective: 'Recall the first right turn.',
      prompt:
        'Binary Search (Recursive): search(0, 8) reads values[4] = 8, and the target is 9. What is next?',
      correct: 'Call search(5, 8). Drop the middle that was too small.',
      distractors: [
        'Binary Search (Recursive) calls search(4, 8) and keeps index 4.',
        'Binary Search (Recursive) calls search(0, 3).',
        'Binary Search (Recursive) returns 4.',
      ],
      explanation: '8 is less than 9, so the surviving half starts at mid + 1.',
    },
    guardrail: {
      title: 'A one-cell window is not empty',
      objective: 'Catch a base case that skips the last cell.',
      prompt:
        'Binary Search (Recursive): the target is 17, at index 8. The next call is search(8, 8). What must you check?',
      correct: 'Read values[8]. The empty test is lo > hi. Using lo >= hi returns -1.',
      distractors: [
        'Binary Search (Recursive) can return -1. A one-cell window is empty.',
        'Binary Search (Recursive) returns 17, the value.',
        'Binary Search (Recursive) calls search(8, 8) again.',
      ],
      explanation: 'search(8, 8) still has a middle. Only the next call, search(9, 8), is empty.',
    },
    proof: {
      title: 'Prove Binary Search (Recursive)',
      objective: 'Justify why the calls finish.',
      prompt: 'What proves Binary Search (Recursive) terminates with the index or -1?',
      correct:
        'Each call halves the window, so it terminates. Complexity: O(log n) time and O(log n) space.',
      distractors: [
        'Binary Search (Recursive) compares every cell, so the time is linear.',
        'Binary Search (Recursive) stores only the current window, so the extra space is O(1).',
        'Binary Search (Recursive) can call search(mid, hi) and never shrink the window.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const BST_ITERATOR_TRAINING: ProblemDojoTrainingModel = {
  family: 'stack',
  pattern: 'Controlled Inorder (stack of left spine)',
  statement: "Push the left spine. next pops the top, then pushes the right child's left spine.",
  scenario:
    'Binary Search Tree Iterator visible case: [7, 3, 15, null, null, 9, 20] yields [3, 7, 9, 15, 20].',
  invariant:
    'The stack top is the next smallest unvisited node. Nodes under it are its unvisited ancestors.',
  nextMove: 'The constructor pushes 7, then 3. The first next pops 3. The stack left is [7].',
  guardrail:
    'After popping 7, pushing only 15 leaves 9 off the stack. The next value is 15 instead of 9.',
  proof:
    'Each node is pushed once, so it terminates. Complexity: O(1) amortized time and O(h) space.',
  complexity: { time: 'O(1) amortized', space: 'O(h)' },
  gates: {
    recognize: {
      title: 'Inorder is 3, 7, 9, 15, 20',
      objective: 'Read the finished sequence.',
      prompt:
        'Binary Search Tree Iterator: the tree is [7, 3, 15, null, null, 9, 20]. Which pattern fits?',
      correct: 'Return [3, 7, 9, 15, 20]. The first next pops 3.',
      distractors: [
        'Binary Search Tree Iterator returns [7, 3, 15, 9, 20]. It yields the root first.',
        'Binary Search Tree Iterator returns [3, 7, 15, 9, 20]. It skips the left spine of 15.',
        'Binary Search Tree Iterator returns [20, 15, 9, 7, 3]. It walks right spines.',
      ],
      explanation:
        'The left spine is 7 then 3, so 3 is on top. After 7, the next spine is 15 then 9.',
    },
    invariant: {
      title: '3 sits on top of 7',
      objective: 'Say what the stack holds after the constructor.',
      prompt:
        'Binary Search Tree Iterator, just after the constructor on [7, 3, 15, null, null, 9, 20]: what must stay true?',
      correct: 'The stack is [7, 3], with 3 on top. 15 is not on the stack yet.',
      distractors: [
        'Binary Search Tree Iterator has already pushed 9 and 20.',
        'Binary Search Tree Iterator stores only the root.',
        'Binary Search Tree Iterator has already yielded 3.',
      ],
      explanation:
        'pushLeft follows left children only. The right subtree waits until its parent is popped.',
    },
    move: {
      title: 'Pop 3 first',
      objective: 'Recall the first next.',
      prompt: 'Binary Search Tree Iterator: the stack is [7, 3] and next is called. What is next?',
      correct: 'Pop 3 and return it. 3 has no right child, so the stack left is [7].',
      distractors: [
        'Binary Search Tree Iterator pops 7 first.',
        'Binary Search Tree Iterator pushes 15 before yielding anything.',
        'Binary Search Tree Iterator returns 3 and also pops 7.',
      ],
      explanation:
        'The top is the next inorder node. Popping it opens its right subtree, which is empty.',
    },
    guardrail: {
      title: 'Push 9 under the new spine',
      objective: "Catch a next that skips the right child's left spine.",
      prompt:
        "Binary Search Tree Iterator: 7 was just popped. Its right child is 15, and 15's left child is 9. What must you check?",
      correct: 'Push 15, then 9. Pushing only 15 makes the next value 15 instead of 9.',
      distractors: [
        'Binary Search Tree Iterator can yield 15 next. 9 waits until the end.',
        'Binary Search Tree Iterator pushes 20 before 9.',
        'Binary Search Tree Iterator clears the stack when a right child appears.',
      ],
      explanation: 'The right child starts a new left spine. 9 has to sit on top of 15.',
    },
    proof: {
      title: 'Prove Binary Search Tree Iterator',
      objective: 'Justify why next finishes the tree.',
      prompt: 'What proves Binary Search Tree Iterator terminates with the inorder values?',
      correct:
        'Each node is pushed once, so it terminates. Complexity: O(1) amortized time and O(h) space.',
      distractors: [
        'Binary Search Tree Iterator restarts at the root on every next, so each call is O(n).',
        'Binary Search Tree Iterator stores every node, so the extra space is O(n) on every tree.',
        'Binary Search Tree Iterator can pop a node before its left child.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const INORDER_ITERATOR_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'Iterative inorder with stack',
  statement: "Push the left spine. next pops the top, then pushes the right child's left spine.",
  scenario:
    'Binary Tree In-Order Iterator visible case: [1, 2, 3, 4, 5, 6, 7] yields [4, 2, 5, 1, 6, 3, 7].',
  invariant: 'The stack top is the next inorder node. Its right subtree is not on the stack yet.',
  nextMove:
    'The constructor pushes 1, then 2, then 4. The first next pops 4. The stack left is [1, 2].',
  guardrail: 'On [5, 2, 8, null, 3, 6], after popping 5, pushing only 8 yields 8 before 6.',
  proof:
    'Each node is pushed once, so it terminates. Complexity: O(1) amortized time and O(h) space.',
  complexity: { time: 'O(1) amortized', space: 'O(h)' },
  gates: {
    recognize: {
      title: 'Inorder is 4, 2, 5, 1, 6, 3, 7',
      objective: 'Read the finished sequence.',
      prompt:
        'Binary Tree In-Order Iterator: the tree is [1, 2, 3, 4, 5, 6, 7]. Which pattern fits?',
      correct: 'Return [4, 2, 5, 1, 6, 3, 7]. The first next pops 4.',
      distractors: [
        'Binary Tree In-Order Iterator returns [1, 2, 4, 5, 3, 6, 7]. It yields the root first.',
        'Binary Tree In-Order Iterator returns [4, 2, 5, 1, 3, 6, 7]. It skips the left child of 3.',
        'Binary Tree In-Order Iterator returns [7, 3, 6, 1, 5, 2, 4]. It walks right spines.',
      ],
      explanation: 'The left spine is 1, 2, 4. After 1 is popped, the next spine is 3 then 6.',
    },
    invariant: {
      title: '4 sits on top',
      objective: 'Say what the stack holds after the constructor.',
      prompt:
        'Binary Tree In-Order Iterator, just after the constructor on [1, 2, 3, 4, 5, 6, 7]: what must stay true?',
      correct: 'The stack is [1, 2, 4], with 4 on top. 3 and 6 are not on the stack yet.',
      distractors: [
        'Binary Tree In-Order Iterator has already pushed 3 and 6.',
        'Binary Tree In-Order Iterator stores only the root.',
        'Binary Tree In-Order Iterator has already yielded 4.',
      ],
      explanation:
        'pushLeft follows left children only. The right subtree waits until its parent is popped.',
    },
    move: {
      title: 'Pop 4 first',
      objective: 'Recall the first next.',
      prompt:
        'Binary Tree In-Order Iterator: the stack is [1, 2, 4] and next is called. What is next?',
      correct: 'Pop 4 and return it. 4 has no right child, so the stack left is [1, 2].',
      distractors: [
        'Binary Tree In-Order Iterator pops 1 first.',
        'Binary Tree In-Order Iterator pushes 5 before yielding anything.',
        'Binary Tree In-Order Iterator returns 4 and also pops 2.',
      ],
      explanation:
        'The top is the next inorder node. Popping it opens its right subtree, which is empty.',
    },
    guardrail: {
      title: 'Push 6 on top of 8',
      objective: "Catch a next that skips the right child's left spine.",
      prompt:
        "Binary Tree In-Order Iterator: on [5, 2, 8, null, 3, 6], 5 was just popped. Its right child is 8, and 8's left child is 6. What must you check?",
      correct: 'Push 8, then 6. Pushing only 8 makes the next value 8 instead of 6.',
      distractors: [
        'Binary Tree In-Order Iterator can yield 8 next. 6 waits until the end.',
        'Binary Tree In-Order Iterator pushes 3 again after 5.',
        'Binary Tree In-Order Iterator clears the stack when a right child appears.',
      ],
      explanation: 'The right child starts a new left spine. 6 has to sit on top of 8.',
    },
    proof: {
      title: 'Prove Binary Tree In-Order Iterator',
      objective: 'Justify why next finishes the tree.',
      prompt: 'What proves Binary Tree In-Order Iterator terminates with the inorder values?',
      correct:
        'Each node is pushed once, so it terminates. Complexity: O(1) amortized time and O(h) space.',
      distractors: [
        'Binary Tree In-Order Iterator restarts at the root on every next, so each call is O(n).',
        'Binary Tree In-Order Iterator stores every node, so the extra space is O(n) on every tree.',
        'Binary Tree In-Order Iterator can pop a node before its left child.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const MAX_PATH_SUM_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'Postorder one-side gain',
  statement:
    'A path through a node may use both children. The gain sent upward uses only the better child, and a negative child is 0.',
  scenario: 'Binary Tree Maximum Path Sum visible case: [-10, 9, 20, null, null, 15, 7] is 42.',
  invariant:
    'The best so far is a real path. The value returned to a parent is one branch, never both.',
  nextMove:
    'At node 20 the children are 15 and 7. The path through 20 is 42. The gain sent up is 20 + 15 = 35.',
  guardrail:
    'On [10, 5, -20, 4, 3], handing both branches of 5 up to 10 returns 22. The answer is 19.',
  proof: 'Each node is visited once, so it terminates. Complexity: O(n) time and O(h) space.',
  complexity: { time: 'O(n)', space: 'O(h)' },
  gates: {
    recognize: {
      title: '15 + 20 + 7 is 42',
      objective: 'Read the finished path sum.',
      prompt:
        'Binary Tree Maximum Path Sum: the tree is [-10, 9, 20, null, null, 15, 7]. Which pattern fits?',
      correct: 'Return 42. The path is 15, 20, 7. The root -10 is not on it.',
      distractors: [
        'Binary Tree Maximum Path Sum returns 34. It forces the path through -10.',
        'Binary Tree Maximum Path Sum returns 35. It returns the one-branch gain instead of the best path.',
        'Binary Tree Maximum Path Sum returns 9. It stops at the left child of the root.',
      ],
      explanation:
        'Node 20 turns through both children: 15 + 20 + 7 = 42. The root path -10 + 9 + 35 is only 34.',
    },
    invariant: {
      title: 'The upward gain is one branch',
      objective: 'Say what node 20 sends to its parent.',
      prompt:
        'Binary Tree Maximum Path Sum, just after node 20 updates the best to 42: what must stay true?',
      correct: 'The best is 42. The gain sent to -10 is 35, not 42.',
      distractors: [
        'Binary Tree Maximum Path Sum sends 42 upward, both children included.',
        'Binary Tree Maximum Path Sum resets the best when it leaves node 20.',
        'Binary Tree Maximum Path Sum has already added -10 into the best.',
      ],
      explanation: 'A path continuing to the parent can keep only one child. 20 + 15 = 35.',
    },
    move: {
      title: 'Turn at 20, send 35 up',
      objective: 'Recall the visit of node 20.',
      prompt: 'Binary Tree Maximum Path Sum: node 20 has child gains 15 and 7. What is next?',
      correct: 'Set the best to 20 + 15 + 7 = 42. Return 20 + 15 = 35.',
      distractors: [
        'Binary Tree Maximum Path Sum returns 42 to the parent.',
        'Binary Tree Maximum Path Sum drops 7 and also drops it from the best.',
        'Binary Tree Maximum Path Sum returns 15 + 7 and leaves 20 out.',
      ],
      explanation:
        'Both children count in the path that turns here. Only the larger one continues upward.',
    },
    guardrail: {
      title: 'Do not hand a fork upward',
      objective: 'Catch a return that uses both children.',
      prompt:
        'Binary Tree Maximum Path Sum: on [10, 5, -20, 4, 3], node 5 has child gains 4 and 3. What must you check?',
      correct:
        'The path through 5 is 12, but the gain sent to 10 is 9. Sending 12 makes the root 22 instead of 19.',
      distractors: [
        'Binary Tree Maximum Path Sum can send 12 up. The root then answers 22.',
        'Binary Tree Maximum Path Sum drops the -20 node by deleting it from the tree.',
        'Binary Tree Maximum Path Sum answers 12 and never looks at 10.',
      ],
      explanation:
        '4 → 5 → 10 is 19, and that beats the fork 4 → 5 → 3, which is 12. A path cannot fork on the way up.',
    },
    proof: {
      title: 'Prove Binary Tree Maximum Path Sum',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Binary Tree Maximum Path Sum terminates with the best path?',
      correct: 'Each node is visited once, so it terminates. Complexity: O(n) time and O(h) space.',
      distractors: [
        'Binary Tree Maximum Path Sum retries every root, so the time is quadratic.',
        'Binary Tree Maximum Path Sum stores every path, so the extra space is O(n^2).',
        'Binary Tree Maximum Path Sum can leave a negative-only tree answered as 0.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const RIGHT_SIDE_VIEW_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'DFS right-first',
  statement: 'Visit the right child first. The first node at a new depth is the one you see.',
  scenario:
    'Binary Tree Right Side View visible case: [1, 2, 3, null, 5, null, 4] is seen as [1, 3, 4].',
  invariant: 'A depth already recorded stays recorded. A later node at that depth is hidden.',
  nextMove: 'After recording 1 at depth 0, the next call is the right child 3 at depth 1.',
  guardrail: 'On [1, 2, 3, 4], stopping after the right spine returns [1, 3] and misses 4.',
  proof: 'Each node is visited once, so it terminates. Complexity: O(n) time and O(h) space.',
  complexity: { time: 'O(n)', space: 'O(h)' },
  gates: {
    recognize: {
      title: 'The view is 1, 3, 4',
      objective: 'Read the finished view.',
      prompt:
        'Binary Tree Right Side View: the tree is [1, 2, 3, null, 5, null, 4]. Which pattern fits?',
      correct: 'Return [1, 3, 4]. Depth 2 is 4, not 5.',
      distractors: [
        'Binary Tree Right Side View returns [1, 3, 5]. It records the left side of depth 2.',
        'Binary Tree Right Side View returns [1, 2, 5]. It visits the left child first.',
        'Binary Tree Right Side View returns [1, 3]. It never opens the left subtree.',
      ],
      explanation:
        'Right-first reaches 1, then 3, then 4. Node 5 is also at depth 2, so it stays hidden.',
    },
    invariant: {
      title: 'Depth 1 already holds 3',
      objective: 'Say what stays true when node 2 is visited.',
      prompt:
        'Binary Tree Right Side View, just after 3 is recorded and the walk reaches node 2: what must stay true?',
      correct: 'Depth 1 stays 3. Node 2 is visited and not recorded.',
      distractors: [
        'Binary Tree Right Side View replaces 3 with 2.',
        'Binary Tree Right Side View records both 3 and 2 at depth 1.',
        'Binary Tree Right Side View skips node 2 entirely.',
      ],
      explanation:
        'The first node at a depth is the rightmost. Later nodes at that depth are hidden.',
    },
    move: {
      title: 'Open the right child of 1',
      objective: 'Recall the first step after the root.',
      prompt: 'Binary Tree Right Side View: 1 was just recorded at depth 0. What is next?',
      correct: 'Call the right child 3 at depth 1 and record it.',
      distractors: [
        'Binary Tree Right Side View calls the left child 2 first.',
        'Binary Tree Right Side View records 5 before 3.',
        'Binary Tree Right Side View stops after the root.',
      ],
      explanation: 'The right child is visited before the left, so 3 is the first node at depth 1.',
    },
    guardrail: {
      title: 'A left node can still be visible',
      objective: 'Catch a walk that only follows right children.',
      prompt:
        'Binary Tree Right Side View: the tree is [1, 2, 3, 4]. Depth 2 holds only 4, under 2. What must you check?',
      correct:
        'After the right spine [1, 3], still visit 2 and record 4. Stopping there returns [1, 3].',
      distractors: [
        'Binary Tree Right Side View can return [1, 3]. A left child is never visible.',
        'Binary Tree Right Side View records 4 in front of 3.',
        'Binary Tree Right Side View records 2 because it is left of 3.',
      ],
      explanation:
        'Depth 2 has no right-hand node. The first visit there is 4, so 4 is the view at that depth.',
    },
    proof: {
      title: 'Prove Binary Tree Right Side View',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Binary Tree Right Side View terminates with one node per depth?',
      correct: 'Each node is visited once, so it terminates. Complexity: O(n) time and O(h) space.',
      distractors: [
        'Binary Tree Right Side View restarts at every depth, so the time is quadratic.',
        'Binary Tree Right Side View stores every node in the view, so the extra space is O(n) beyond the recursion.',
        'Binary Tree Right Side View can record two nodes at the same depth.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ITERATIVE_TRAVERSAL_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'Stack iterative',
  statement: 'Push the left spine. Pop to visit, then step to the right child.',
  scenario:
    'Binary Tree Traversal Iteratively visible case: [1, 2, 3, 4, 5] walks as [4, 2, 5, 1, 3].',
  invariant: 'Nothing on the left spine is visited until that spine is fully pushed.',
  nextMove: 'The first spine pushes 1, then 2, then 4. The first pop visits 4.',
  guardrail: 'Visiting while pushing writes 1 before 4, so the list starts with 1 instead of 4.',
  proof: 'Each node is pushed once, so it terminates. Complexity: O(n) time and O(h) space.',
  complexity: { time: 'O(n)', space: 'O(h)' },
  gates: {
    recognize: {
      title: 'Inorder is 4, 2, 5, 1, 3',
      objective: 'Read the finished list.',
      prompt: 'Binary Tree Traversal Iteratively: the tree is [1, 2, 3, 4, 5]. Which pattern fits?',
      correct: 'Return [4, 2, 5, 1, 3]. The first pop visits 4.',
      distractors: [
        'Binary Tree Traversal Iteratively returns [1, 2, 4, 5, 3]. It visits on the way down.',
        'Binary Tree Traversal Iteratively returns [4, 5, 2, 1, 3]. It visits 5 before 2.',
        'Binary Tree Traversal Iteratively returns [1, 3, 2, 5, 4]. It walks the right child first.',
      ],
      explanation:
        'The left spine is 1, 2, 4. After 4 and 2, the right child of 2 is 5, then 1, then 3.',
    },
    invariant: {
      title: '4 is on top and unvisited',
      objective: 'Say what the stack holds before the first pop.',
      prompt:
        'Binary Tree Traversal Iteratively, just after the first left spine of [1, 2, 3, 4, 5]: what must stay true?',
      correct: 'The stack is [1, 2, 4], with 4 on top. The output is still empty.',
      distractors: [
        'Binary Tree Traversal Iteratively has already written 1.',
        'Binary Tree Traversal Iteratively has pushed 3 and 5.',
        'Binary Tree Traversal Iteratively stores only the root.',
      ],
      explanation:
        'The inner loop pushes left children and does not visit. The first visit is the pop of 4.',
    },
    move: {
      title: 'Pop 4 first',
      objective: 'Recall the first visit.',
      prompt:
        'Binary Tree Traversal Iteratively: the stack is [1, 2, 4] and cur is null. What is next?',
      correct: 'Pop 4 and append it. 4 has no right child, so the next pop is 2.',
      distractors: [
        'Binary Tree Traversal Iteratively pops 1 first.',
        'Binary Tree Traversal Iteratively pushes 5 before any pop.',
        'Binary Tree Traversal Iteratively appends 4 and also pops 2.',
      ],
      explanation: 'A null cursor means the spine is done. The top is the next inorder node.',
    },
    guardrail: {
      title: 'Do not visit on the push',
      objective: 'Catch a walk that writes the root first.',
      prompt:
        'Binary Tree Traversal Iteratively: 1 is pushed, and its left child 2 is still unvisited. What must you check?',
      correct: 'Leave 1 on the stack. Visiting it now starts the list with 1 instead of 4.',
      distractors: [
        'Binary Tree Traversal Iteratively can append 1 as soon as it is pushed.',
        'Binary Tree Traversal Iteratively pops 1 before pushing 2.',
        'Binary Tree Traversal Iteratively skips 4 because it is a leaf.',
      ],
      explanation: 'Inorder visits a node only after its left spine has been pushed and popped.',
    },
    proof: {
      title: 'Prove Binary Tree Traversal Iteratively',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Binary Tree Traversal Iteratively terminates with the inorder list?',
      correct: 'Each node is pushed once, so it terminates. Complexity: O(n) time and O(h) space.',
      distractors: [
        'Binary Tree Traversal Iteratively restarts at the root for every node, so the time is quadratic.',
        'Binary Tree Traversal Iteratively stores every node at once, so the extra space is always O(n).',
        'Binary Tree Traversal Iteratively can pop a node before its left child is pushed.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const VERTICAL_ORDER_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'BFS + Column Map',
  statement:
    'The root is column 0. A left child steps left. A right child steps right. BFS writes each column top to bottom.',
  scenario:
    'Binary Tree Vertical Order Traversal visible case: [3, 9, 20, null, null, 15, 7] is [9], [3, 15], [20], [7].',
  invariant:
    'A column lists nodes in the order they were dequeued. A later row cannot jump ahead of an earlier one.',
  nextMove: '20 is column 1. Its left child 15 steps to column 0 and is appended under 3.',
  guardrail: 'On the deep tree, a depth-first walk reaches 2 before 8. Column 1 is still [8, 2].',
  proof: 'Each node is enqueued once, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: '15 joins 3 in column 0',
      objective: 'Read the finished columns.',
      prompt:
        'Binary Tree Vertical Order Traversal: the tree is [3, 9, 20, null, null, 15, 7]. Which pattern fits?',
      correct: 'Return [9], [3, 15], [20], [7]. 15 sits under 3.',
      distractors: [
        'Binary Tree Vertical Order Traversal returns [9], [3], [20, 15], [7]. It keeps 15 in the column of 20.',
        'Binary Tree Vertical Order Traversal returns [9, 3, 15, 20, 7]. It ignores columns.',
        'Binary Tree Vertical Order Traversal returns [7], [20], [15, 3], [9]. It reads columns right to left.',
      ],
      explanation: '9 is column -1. 3 and 15 are column 0. 20 is column 1. 7 is column 2.',
    },
    invariant: {
      title: 'Column 0 is 3, then 15',
      objective: 'Say what stays true after 15 is dequeued.',
      prompt:
        'Binary Tree Vertical Order Traversal, just after 15 is appended: what must stay true?',
      correct: 'Column 0 is [3, 15]. 7 has not been written yet.',
      distractors: [
        'Binary Tree Vertical Order Traversal puts 15 ahead of 3.',
        'Binary Tree Vertical Order Traversal has already closed column 0.',
        'Binary Tree Vertical Order Traversal stores 15 in column 1.',
      ],
      explanation: 'BFS dequeues 3 before 15, so the higher node stays first in the column.',
    },
    move: {
      title: 'Step 15 one column left',
      objective: 'Recall the column of the left child of 20.',
      prompt:
        'Binary Tree Vertical Order Traversal: 20 is in column 1 and its left child is 15. What is next?',
      correct: 'Enqueue 15 at column 0. It will be appended after 3.',
      distractors: [
        'Binary Tree Vertical Order Traversal enqueues 15 at column 1.',
        'Binary Tree Vertical Order Traversal enqueues 15 at column 2.',
        'Binary Tree Vertical Order Traversal writes 15 before 3.',
      ],
      explanation: 'A left child is one column left of its parent. 1 - 1 = 0.',
    },
    guardrail: {
      title: '8 stays ahead of 2',
      objective: 'Catch a column sorted by discovery from a depth-first walk.',
      prompt:
        'Binary Tree Vertical Order Traversal: column 1 holds 8 at depth 1 and 2 at depth 3. A depth-first walk reaches 2 first. What must you check?',
      correct: 'Column 1 is [8, 2]. Writing 2 first puts the deeper node ahead of 8.',
      distractors: [
        'Binary Tree Vertical Order Traversal can write [2, 8]. Discovery order is the column order.',
        'Binary Tree Vertical Order Traversal sorts the column by value, so 2 comes before 8.',
        'Binary Tree Vertical Order Traversal drops 2 because it is not a direct child of 8.',
      ],
      explanation: 'BFS dequeues depth 1 before depth 3. The same column keeps that order.',
    },
    proof: {
      title: 'Prove Binary Tree Vertical Order Traversal',
      objective: 'Justify why the sweep finishes.',
      prompt: 'What proves Binary Tree Vertical Order Traversal terminates with the columns?',
      correct:
        'Each node is enqueued once, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Binary Tree Vertical Order Traversal restarts from every column, so the time is quadratic.',
        'Binary Tree Vertical Order Traversal stores only the current node, so the extra space is O(1).',
        'Binary Tree Vertical Order Traversal can enqueue a node again after its column is written.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ZIGZAG_LEVEL_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'BFS + Direction Toggle',
  statement:
    'Each level flips direction. Left-to-right writes slot i. Right-to-left writes slot size - 1 - i.',
  scenario:
    'Binary Tree Zigzag Level Order Traversal visible case: [3, 9, 20, null, null, 15, 7] is [3], [20, 9], [15, 7].',
  invariant: 'Children are still queued left, then right. Only the write slot flips.',
  nextMove: 'Level 1 has size 2 and fills right to left. 9 lands in slot 1. 20 lands in slot 0.',
  guardrail: 'Leaving level 1 left to right writes [9, 20] instead of [20, 9].',
  proof: 'Each node is enqueued once, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Level 1 is 20, then 9',
      objective: 'Read the finished rows.',
      prompt:
        'Binary Tree Zigzag Level Order Traversal: the tree is [3, 9, 20, null, null, 15, 7]. Which pattern fits?',
      correct: 'Return [3], [20, 9], [15, 7]. Level 1 is reversed.',
      distractors: [
        'Binary Tree Zigzag Level Order Traversal returns [3], [9, 20], [15, 7]. It never flips.',
        'Binary Tree Zigzag Level Order Traversal returns [3], [20, 9], [7, 15]. It flips every level.',
        'Binary Tree Zigzag Level Order Traversal returns [3], [9, 20], [7, 15]. It flips only the last level.',
      ],
      explanation:
        'The root stays [3]. Level 1 writes right to left. Level 2 writes left to right, so 15 stays ahead of 7.',
    },
    invariant: {
      title: 'The next queue is still left to right',
      objective: 'Say what stays true while level 1 is reversed.',
      prompt:
        'Binary Tree Zigzag Level Order Traversal, just after level 1 is written [20, 9]: what must stay true?',
      correct: 'The next queue is 15, then 7. The flip did not reverse the children.',
      distractors: [
        'Binary Tree Zigzag Level Order Traversal queues 7 before 15.',
        'Binary Tree Zigzag Level Order Traversal has already written level 2.',
        'Binary Tree Zigzag Level Order Traversal drops 9 because it was placed second.',
      ],
      explanation: 'The level is drained left to right. The slot formula is what reverses the row.',
    },
    move: {
      title: 'Put 20 in slot 0',
      objective: 'Recall the right-to-left placement.',
      prompt:
        'Binary Tree Zigzag Level Order Traversal: level 1 dequeues 9 first, and the level size is 2. What is next?',
      correct: 'Write 9 at slot 1. Write 20 at slot 0. The row is [20, 9].',
      distractors: [
        'Binary Tree Zigzag Level Order Traversal writes 9 at slot 0.',
        'Binary Tree Zigzag Level Order Traversal skips 9.',
        'Binary Tree Zigzag Level Order Traversal writes both values at slot 1.',
      ],
      explanation:
        'Right to left, position i lands at size - 1 - i. Position 0 lands at 1. Position 1 lands at 0.',
    },
    guardrail: {
      title: 'Flip after the root',
      objective: 'Catch a level that stays left to right.',
      prompt:
        'Binary Tree Zigzag Level Order Traversal: level 0 was [3], and level 1 dequeues 9 then 20. What must you check?',
      correct:
        'The direction has flipped. Writing left to right returns [9, 20] instead of [20, 9].',
      distractors: [
        'Binary Tree Zigzag Level Order Traversal can keep [9, 20]. The flip starts at level 2.',
        'Binary Tree Zigzag Level Order Traversal reverses the root as well.',
        'Binary Tree Zigzag Level Order Traversal reverses [15, 7] on this same step.',
      ],
      explanation:
        'The direction starts left to right and flips once per finished level. Level 1 is the first reversed row.',
    },
    proof: {
      title: 'Prove Binary Tree Zigzag Level Order Traversal',
      objective: 'Justify why the levels finish.',
      prompt:
        'What proves Binary Tree Zigzag Level Order Traversal terminates with one row per level?',
      correct:
        'Each node is enqueued once, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Binary Tree Zigzag Level Order Traversal restarts at every level, so the time is quadratic.',
        'Binary Tree Zigzag Level Order Traversal stores only the current node, so the extra space is O(1).',
        'Binary Tree Zigzag Level Order Traversal can write a node into two rows.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const BUBBLE_SORT_TRAINING: ProblemDojoTrainingModel = {
  family: 'sorting',
  pattern: 'Adjacent-swap sorting',
  statement:
    'Swap an adjacent pair that is out of order. Each pass locks the next largest value at the end.',
  scenario: 'Bubble Sort visible case: [5, 2, 8, 1, 9, 3] finishes as [1, 2, 3, 5, 8, 9].',
  invariant: 'The locked tail is sorted and no later pass swaps into it.',
  nextMove: 'The first pair is 5 then 2. Swap them. The array becomes [2, 5, 8, 1, 9, 3].',
  guardrail: 'On [1, 2, 4, 3, 5], skipping the pair 4 then 3 leaves 4 ahead of 3.',
  proof:
    'Each pass locks one more tail slot, so it terminates. Complexity: O(n²) time and O(1) space.',
  complexity: { time: 'O(n²)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'The array ends sorted',
      objective: 'Read the finished array.',
      prompt: 'Bubble Sort: the array is [5, 2, 8, 1, 9, 3]. Which pattern fits?',
      correct: 'Return nothing. The array is [1, 2, 3, 5, 8, 9]. The first pass locks 9.',
      distractors: [
        'Bubble Sort returns [5, 2, 8, 1, 9, 3]. It stops after one comparison.',
        'Bubble Sort returns [9, 8, 5, 3, 2, 1]. It sorts descending.',
        'Bubble Sort returns [2, 5, 1, 8, 3, 9]. It stops after the first pass.',
      ],
      explanation:
        'Each pass swaps adjacent inversions. The largest unsorted value lands at the end of that pass.',
    },
    invariant: {
      title: '9 stays at the end',
      objective: 'Say what the first pass locks.',
      prompt: 'Bubble Sort, just after the first pass of [5, 2, 8, 1, 9, 3]: what must stay true?',
      correct: 'Index 5 is 9. Later passes do not compare that slot.',
      distractors: [
        'Bubble Sort can swap 9 left on the next pass.',
        'Bubble Sort has already locked index 0.',
        'Bubble Sort cleared the swaps, so the array is [5, 2, 8, 1, 9, 3] again.',
      ],
      explanation:
        'The first pass ends as [2, 5, 1, 8, 3, 9]. The inner bound shrinks past the locked tail.',
    },
    move: {
      title: 'Swap 5 and 2',
      objective: 'Recall the first adjacent swap.',
      prompt:
        'Bubble Sort: the array is [5, 2, 8, 1, 9, 3] and the first pair is compared. What is next?',
      correct: 'Swap 5 and 2. The array becomes [2, 5, 8, 1, 9, 3].',
      distractors: [
        'Bubble Sort leaves 5 and 2. Five is already smaller.',
        'Bubble Sort swaps 5 with 9.',
        'Bubble Sort moves 1 to the front in one step.',
      ],
      explanation:
        'Only neighbors are compared. 5 is greater than 2, so the larger value steps right.',
    },
    guardrail: {
      title: 'Swap 4 and 3',
      objective: 'Catch a pass that skips the only inversion.',
      prompt:
        'Bubble Sort: the array is [1, 2, 4, 3, 5]. The scan reaches 4 then 3. What must you check?',
      correct: 'Swap them. Skipping the pair leaves 4 ahead of 3.',
      distractors: [
        'Bubble Sort can leave 4 and 3. They are not at the ends.',
        'Bubble Sort swaps 1 and 2 first.',
        'Bubble Sort locks 4 because it is near the middle.',
      ],
      explanation:
        '4 is greater than the next cell. That is the only inversion, so one swap sorts the array.',
    },
    proof: {
      title: 'Prove Bubble Sort',
      objective: 'Justify why the passes finish.',
      prompt: 'What proves Bubble Sort terminates with a sorted array?',
      correct:
        'Each pass locks one more tail slot, so it terminates. Complexity: O(n²) time and O(1) space.',
      distractors: [
        'Bubble Sort uses an auxiliary array, so the extra space is O(n).',
        'Bubble Sort is linear. Each value moves at most once.',
        'Bubble Sort can swap the locked tail on a later pass.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const OCEAN_VIEW_TRAINING: ProblemDojoTrainingModel = {
  family: 'stack',
  pattern: 'Right-to-Left Max Scan',
  statement:
    'Scan from the ocean. A building taller than every one already seen has a view. Reverse the indices at the end.',
  scenario: 'Buildings With an Ocean View visible case: [4, 2, 3, 1] sees from [0, 2, 3].',
  invariant:
    'maxH is the tallest building already seen toward the ocean. Collected indices are still right to left.',
  nextMove:
    'Index 3 is height 1 and sees the ocean. Index 2 is height 3, which beats 1, so record 2 and raise maxH to 3.',
  guardrail:
    'On [4, 3, 2, 3, 1], index 1 is also height 3. It is not strictly taller, so the answer stays [0, 3, 4].',
  proof: 'Each building is visited once, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'The view is 0, 2, 3',
      objective: 'Read the finished indices.',
      prompt: 'Buildings With an Ocean View: the heights are [4, 2, 3, 1]. Which pattern fits?',
      correct: 'Return [0, 2, 3]. Index 1 is blocked by the 3.',
      distractors: [
        'Buildings With an Ocean View returns [0, 1, 2, 3]. Every building sees the ocean.',
        'Buildings With an Ocean View returns [3, 2, 0]. It forgets to reverse.',
        'Buildings With an Ocean View returns [0]. Only the tallest building counts.',
      ],
      explanation:
        'From the right: 1 sees, 3 sees, 2 is shorter than 3, and 4 sees. Reverse 3, 2, 0 into [0, 2, 3].',
    },
    invariant: {
      title: 'maxH is 3 after index 2',
      objective: 'Say what the scan has kept.',
      prompt:
        'Buildings With an Ocean View, just after index 2 of [4, 2, 3, 1] is recorded: what must stay true?',
      correct: 'maxH is 3. The collected indices are 3, then 2, still right to left.',
      distractors: [
        'Buildings With an Ocean View has already returned [0, 2, 3].',
        'Buildings With an Ocean View set maxH to 2, the blocked building.',
        'Buildings With an Ocean View dropped index 3 once a taller building appeared.',
      ],
      explanation:
        'A later taller building does not erase a view that was already clear. The list is reversed only at the end.',
    },
    move: {
      title: 'Record index 2',
      objective: 'Recall the step that raises maxH from 1 to 3.',
      prompt:
        'Buildings With an Ocean View: index 3 recorded height 1, and the scan reaches index 2, height 3. What is next?',
      correct: 'Record 2 and set maxH to 3.',
      distractors: [
        'Buildings With an Ocean View skips 3 because 1 is not the tallest.',
        'Buildings With an Ocean View records index 1 next.',
        'Buildings With an Ocean View stops. The building nearest the ocean is enough.',
      ],
      explanation: '3 is strictly taller than every building already seen toward the ocean.',
    },
    guardrail: {
      title: 'An equal height blocks',
      objective: 'Catch a comparison that uses greater-or-equal.',
      prompt:
        'Buildings With an Ocean View: the heights are [4, 3, 2, 3, 1]. Index 3 set maxH to 3, and index 1 is also 3. What must you check?',
      correct:
        'Index 1 is not strictly taller. Adding it returns [0, 1, 3, 4] instead of [0, 3, 4].',
      distractors: [
        'Buildings With an Ocean View can record index 1. Equal heights both see.',
        'Buildings With an Ocean View drops index 3 once index 1 matches it.',
        'Buildings With an Ocean View returns only [4], the rightmost building.',
      ],
      explanation:
        'Every building to the right must be strictly shorter. A tie blocks the one farther from the ocean.',
    },
    proof: {
      title: 'Prove Buildings With an Ocean View',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Buildings With an Ocean View terminates with the view indices?',
      correct:
        'Each building is visited once, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Buildings With an Ocean View compares every pair, so the time is quadratic.',
        'Buildings With an Ocean View stores only maxH, so the extra space is O(1).',
        'Buildings With an Ocean View can return the indices right to left.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const CALCULATE_INFIX_TRAINING: ProblemDojoTrainingModel = {
  family: 'stack',
  pattern: 'Dual-stack infix calculator',
  statement:
    'Times and divide bind tighter. Equal operators reduce left to right. Division truncates.',
  scenario: 'Calculate Infix visible case: "2+3*4" is 14.',
  invariant:
    'The number stack holds values whose operator has not been applied. A tighter operator waits on top.',
  nextMove:
    'In "2+3*4", the plus stays pending when times arrives. 3 * 4 is 12, then 2 + 12 is 14.',
  guardrail:
    'On "20 - 9 / 2 / 2 - 3", flushing only a strictly tighter operator returns 14 instead of 15.',
  proof: 'Each character is handled once, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: '"2+3*4" is 14',
      objective: 'Read the finished value.',
      prompt: 'Calculate Infix: the expression is "2+3*4". Which pattern fits?',
      correct: 'Return 14. The times applies before the plus.',
      distractors: [
        'Calculate Infix returns 20. It adds 2 + 3 before multiplying.',
        'Calculate Infix returns 24. It multiplies every number.',
        'Calculate Infix returns 9. It stops at 2 + 3 * 2.',
      ],
      explanation:
        'The plus stays on the operator stack. Times reduces 3 and 4 to 12, then 2 + 12 is 14.',
    },
    invariant: {
      title: 'The plus is still pending',
      objective: 'Say what the stacks hold when times arrives.',
      prompt: 'Calculate Infix, just after the times in "2+3*4" is pushed: what must stay true?',
      correct: 'The numbers are 2 and 3. The operators are plus, then times.',
      distractors: [
        'Calculate Infix has already added 2 + 3.',
        'Calculate Infix dropped the plus when times arrived.',
        'Calculate Infix has already multiplied by 4.',
      ],
      explanation:
        'Times is tighter than plus, so plus waits. Times waits for its right-hand number.',
    },
    move: {
      title: 'Reduce 3 * 4 first',
      objective: 'Recall the end of "2+3*4".',
      prompt: 'Calculate Infix: "2+3*4" has ended, and times is on top of plus. What is next?',
      correct: 'Apply 3 * 4 = 12, then 2 + 12 = 14.',
      distractors: [
        'Calculate Infix applies 2 + 3 first.',
        'Calculate Infix returns the last number, 4.',
        'Calculate Infix applies plus and leaves times pending.',
      ],
      explanation: 'The end of the expression drains the operator stack from the top.',
    },
    guardrail: {
      title: 'Equal operators reduce left to right',
      objective: 'Catch a flush that waits for a strictly tighter operator.',
      prompt:
        'Calculate Infix: the expression is "20 - 9 / 2 / 2 - 3". The second divide meets a pending divide. What must you check?',
      correct:
        'Apply 9 / 2 = 4, then 4 / 2 = 2. Waiting for a strictly tighter operator returns 14 instead of 15.',
      distractors: [
        'Calculate Infix can leave both divides pending. Equal operators bind right to left.',
        'Calculate Infix returns 15.5. Division stays a fraction.',
        'Calculate Infix reads 20 as 2 and 0.',
      ],
      explanation:
        'A pending operator of equal precedence is applied before the new one is pushed. 20 - 2 - 3 is 15.',
    },
    proof: {
      title: 'Prove Calculate Infix',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Calculate Infix terminates with the value of the expression?',
      correct:
        'Each character is handled once, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Calculate Infix retries every operator, so the time is quadratic.',
        'Calculate Infix stores only the last number, so the extra space is O(1).',
        'Calculate Infix can leave an operator pending after the last number.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const CALCULATE_POSTFIX_TRAINING: ProblemDojoTrainingModel = {
  family: 'stack',
  pattern: 'Postfix evaluation stack',
  statement:
    'A number is pushed. An operator pops the right operand, then the left, and pushes the result.',
  scenario: 'Calculate Postfix visible case: ["2", "1", "+", "3", "*"] is 9.',
  invariant:
    'The stack holds only finished values. The top is the right operand of the next operator.',
  nextMove:
    'The plus pops 1, then 2, and pushes 3. The times then multiplies that 3 by the later 3.',
  guardrail:
    'On ["4", "13", "5", "/"], popping 5 as the left operand makes 5 / 13 = 0. The quotient is 13 / 5 = 2.',
  proof: 'Each token is handled once, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: '2 1 + 3 * is 9',
      objective: 'Read the finished value.',
      prompt: 'Calculate Postfix: the tokens are ["2", "1", "+", "3", "*"]. Which pattern fits?',
      correct: 'Return 9. The plus pushes 3, and the times multiplies it by 3.',
      distractors: [
        'Calculate Postfix returns 7. It adds every number.',
        'Calculate Postfix returns 6. It multiplies 2 * 1 * 3.',
        'Calculate Postfix returns 2. It stops at the first number.',
      ],
      explanation: '2 and 1 add to 3. That result and the later 3 multiply to 9.',
    },
    invariant: {
      title: 'The stack is one 3 after the plus',
      objective: 'Say what the plus leaves behind.',
      prompt:
        'Calculate Postfix, just after the plus in ["2", "1", "+", "3", "*"]: what must stay true?',
      correct: 'The stack is [3]. The later 3 has not been pushed.',
      distractors: [
        'Calculate Postfix still holds 2 and 1.',
        'Calculate Postfix has already multiplied by 3.',
        'Calculate Postfix stores the plus on the stack.',
      ],
      explanation:
        'An operator replaces its two operands with one result. The next token is still waiting.',
    },
    move: {
      title: 'Pop 1, then 2',
      objective: 'Recall the plus.',
      prompt: 'Calculate Postfix: the stack is [2, 1] and the next token is "+". What is next?',
      correct: 'Pop 1 as the right operand and 2 as the left. Push 2 + 1 = 3.',
      distractors: [
        'Calculate Postfix pops 2 first and adds 1 + 2 the other way.',
        'Calculate Postfix pushes the plus.',
        'Calculate Postfix multiplies before it adds.',
      ],
      explanation: 'The top is the right operand. The value under it is the left operand.',
    },
    guardrail: {
      title: '13 is the left operand',
      objective: 'Catch a divide that swaps its operands.',
      prompt:
        'Calculate Postfix: the tokens are ["4", "13", "5", "/"]. The stack is [4, 13, 5]. What must you check?',
      correct: 'Pop 5, then 13. The quotient is 13 / 5 = 2. Using 5 / 13 returns 0.',
      distractors: [
        'Calculate Postfix can divide 5 by 13. The top is the left operand.',
        'Calculate Postfix returns 4. The divide is ignored.',
        'Calculate Postfix returns 13 / 5 as the fraction 2.6.',
      ],
      explanation:
        'Division truncates toward zero. 13 / 5 is 2, and 4 + 2 is 6 for the full expression.',
    },
    proof: {
      title: 'Prove Calculate Postfix',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Calculate Postfix terminates with one value?',
      correct:
        'Each token is handled once, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Calculate Postfix retries every operator, so the time is quadratic.',
        'Calculate Postfix stores only the last number, so the extra space is O(1).',
        'Calculate Postfix can finish with the operator still on the stack.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const CARTESIAN_PRODUCT_TRAINING: ProblemDojoTrainingModel = {
  family: 'backtracking',
  pattern: 'DFS cartesian product across lists',
  statement:
    'Pick one element from each list, then drop the last pick. A key set keeps a repeated tuple once.',
  scenario:
    'Cartesian Product of Multiple Arrays visible case: [[1, 2], [3, 4], [5]] has 4 tuples.',
  invariant:
    'The path holds one pick from each list already entered, and no pick from a later list.',
  nextMove:
    'After (1, 3, 5) is recorded, drop 5 and then 3. The next pick from the second list is 4, so the next tuple is (1, 4, 5).',
  guardrail:
    'Joining ["a,b", "c"] and ["a", "b,c"] with commas makes both keys "a,b,c" and drops a real tuple. There are 4.',
  proof:
    'Each path picks one element per list, so it terminates. Complexity: O(m · n^m) time and O(m · n^m) space.',
  complexity: { time: 'O(m · n^m)', space: 'O(m · n^m)' },
  gates: {
    recognize: {
      title: 'Four tuples, each ending in 5',
      objective: 'Read the finished product.',
      prompt:
        'Cartesian Product of Multiple Arrays: the lists are [[1, 2], [3, 4], [5]]. Which pattern fits?',
      correct: 'Return (1, 3, 5), (1, 4, 5), (2, 3, 5), and (2, 4, 5).',
      distractors: [
        'Cartesian Product of Multiple Arrays returns only (1, 3, 5). It stops at the first path.',
        'Cartesian Product of Multiple Arrays returns (1, 2), (3, 4), and (5). It pairs lists instead of elements.',
        'Cartesian Product of Multiple Arrays returns 8 tuples. It repeats the last list.',
      ],
      explanation:
        'Two choices, two choices, then one choice: 2 × 2 × 1 = 4 paths, and none repeat.',
    },
    invariant: {
      title: 'The path is (1, 3) before the last list',
      objective: 'Say what is picked before list 2.',
      prompt:
        'Cartesian Product of Multiple Arrays, just after 1 and 3 are picked from [[1, 2], [3, 4], [5]]: what must stay true?',
      correct: 'The path is (1, 3). List 2 has not been picked, and (1, 4, 5) is not recorded yet.',
      distractors: [
        'Cartesian Product of Multiple Arrays has already recorded all 4 tuples.',
        'Cartesian Product of Multiple Arrays dropped 1 before picking 3.',
        'Cartesian Product of Multiple Arrays picked 5 before 3.',
      ],
      explanation: 'The search enters one list at a time. The last list is still open.',
    },
    move: {
      title: 'The next tuple is (1, 4, 5)',
      objective: 'Recall the sibling of 3.',
      prompt: 'Cartesian Product of Multiple Arrays: (1, 3, 5) was just recorded. What is next?',
      correct: 'Drop 5, then drop 3, and pick 4. The next tuple is (1, 4, 5).',
      distractors: [
        'Cartesian Product of Multiple Arrays starts over at (2, 3, 5).',
        'Cartesian Product of Multiple Arrays keeps 3 and appends 4.',
        'Cartesian Product of Multiple Arrays stops. One tuple from list 0 is enough.',
      ],
      explanation:
        'Backtracking drops the last pick so the next element of that list can be tried.',
    },
    guardrail: {
      title: 'A comma key drops a real tuple',
      objective: 'Catch a key that ignores element boundaries.',
      prompt:
        'Cartesian Product of Multiple Arrays: the lists are [["a,b", "a"], ["c", "b,c"]]. What must you check?',
      correct:
        'Keep 4 tuples. Joining with commas makes ["a,b", "c"] and ["a", "b,c"] the same key "a,b,c".',
      distractors: [
        'Cartesian Product of Multiple Arrays can return 3 tuples. Those two rows are the same.',
        'Cartesian Product of Multiple Arrays splits "a,b" into two elements.',
        'Cartesian Product of Multiple Arrays returns one tuple per list.',
      ],
      explanation:
        'The key length-prefixes each element, so "a,b" and "a" stay different elements.',
    },
    proof: {
      title: 'Prove Cartesian Product of Multiple Arrays',
      objective: 'Justify why the search finishes.',
      prompt:
        'What proves Cartesian Product of Multiple Arrays terminates with the distinct tuples?',
      correct:
        'Each path picks one element per list, so it terminates. Complexity: O(m · n^m) time and O(m · n^m) space.',
      distractors: [
        'Cartesian Product of Multiple Arrays is linear in the number of lists.',
        'Cartesian Product of Multiple Arrays stores only the current path, so the extra space is O(m).',
        'Cartesian Product of Multiple Arrays can revisit a finished tuple and grow forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ORIGINAL_STRING_TRAINING: ProblemDojoTrainingModel = {
  family: 'dynamic-programming',
  pattern: 'Memoized DFS (i, j, diff)',
  statement:
    'A digit run can split into lengths. A positive diff eats letters on the other side. At diff 0, the next letters must match.',
  scenario:
    'Check if an Original String Exists Given Two Encoded Strings visible case: "l2t" and "leet" is true.',
  invariant:
    'diff is how many more original characters the first string has accounted for than the second.',
  nextMove:
    'Both strings start with l, so the search moves to (1, 1, 0). The digit 2 then sets diff to 2.',
  guardrail:
    'On "l123e" and "44", reading 123 as one length cannot match 8 letters. Splitting it into 1, 2, and 3 returns true.',
  proof:
    'Each state is stored once, so it terminates. Complexity: O(m·n·2000) time and O(m·n·2000) space.',
  complexity: { time: 'O(m·n·2000)', space: 'O(m·n·2000)' },
  gates: {
    recognize: {
      title: '"l2t" and "leet" match',
      objective: 'Read whether one original string exists.',
      prompt:
        'Check if an Original String Exists Given Two Encoded Strings: the strings are "l2t" and "leet". Which pattern fits?',
      correct: 'Return true. The 2 covers the "ee" in "leet".',
      distractors: [
        'Check if an Original String Exists Given Two Encoded Strings returns false. A digit cannot stand for letters.',
        'Check if an Original String Exists Given Two Encoded Strings returns false. The strings have different lengths.',
        'Check if an Original String Exists Given Two Encoded Strings returns true only if every character is identical.',
      ],
      explanation:
        'The leading l matches. The 2 accounts for two letters, and those are the two e characters. Then t matches t.',
    },
    invariant: {
      title: 'diff is 2 after the digit',
      objective: 'Say what the digit did.',
      prompt:
        'Check if an Original String Exists Given Two Encoded Strings, just after the 2 in "l2t" is expanded against "leet": what must stay true?',
      correct: 'diff is 2. The two e characters of "leet" have not been eaten yet.',
      distractors: [
        'Check if an Original String Exists Given Two Encoded Strings has already matched t.',
        'Check if an Original String Exists Given Two Encoded Strings set diff to 0 because the letters l matched.',
        'Check if an Original String Exists Given Two Encoded Strings replaced "leet" with the digit 4.',
      ],
      explanation:
        'A length on the first string raises diff. Letters on the second string spend that difference.',
    },
    move: {
      title: 'Match l, then expand 2',
      objective: 'Recall the first two steps.',
      prompt:
        'Check if an Original String Exists Given Two Encoded Strings: "l2t" and "leet" start at (0, 0, 0). What is next?',
      correct: 'Match l with l, moving to (1, 1, 0). Then expand 2 and set diff to 2.',
      distractors: [
        'Check if an Original String Exists Given Two Encoded Strings expands 2 before matching l.',
        'Check if an Original String Exists Given Two Encoded Strings fails because e is not 2.',
        'Check if an Original String Exists Given Two Encoded Strings reads 2 as the letter two.',
      ],
      explanation:
        'At diff 0 the next letters must be equal. After that, the digit run is a length.',
    },
    guardrail: {
      title: '123 can split',
      objective: 'Catch a digit run read as one number.',
      prompt:
        'Check if an Original String Exists Given Two Encoded Strings: the strings are "l123e" and "44". What must you check?',
      correct:
        'Split 123 into 1, 2, and 3. One length of 123 does not match the 8 letters of 4 + 4.',
      distractors: [
        'Check if an Original String Exists Given Two Encoded Strings can return false. A run is always one number.',
        'Check if an Original String Exists Given Two Encoded Strings reads 44 as forty-four hidden letters.',
        'Check if an Original String Exists Given Two Encoded Strings returns true because both strings contain digits.',
      ],
      explanation:
        'l + 1 + 2 + 3 + e is 8 characters. 4 + 4 is 8 hidden letters. The leading l and the final e still have to line up.',
    },
    proof: {
      title: 'Prove Check if an Original String Exists Given Two Encoded Strings',
      objective: 'Justify why the search finishes.',
      prompt:
        'What proves Check if an Original String Exists Given Two Encoded Strings terminates with true or false?',
      correct:
        'Each state is stored once, so it terminates. Complexity: O(m·n·2000) time and O(m·n·2000) space.',
      distractors: [
        'Check if an Original String Exists Given Two Encoded Strings retries every split, so the time is exponential with no memo.',
        'Check if an Original String Exists Given Two Encoded Strings stores only the current indices, so the extra space is O(1).',
        'Check if an Original String Exists Given Two Encoded Strings can return true when the strings end with a nonzero diff.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const CROSSWORD_WORD_TRAINING: ProblemDojoTrainingModel = {
  family: 'simulation',
  pattern: 'Segment Extraction + Forward/Backward Match',
  statement:
    'A slot is the open cells between walls. It fits only when its length equals the word and every cell is blank or the matching letter, forward or backward.',
  scenario:
    'Check if Word Can Be Placed in Crossword visible case: "abc" fits row 1 of "#  " / "  c" / "  #".',
  invariant: 'Row 0 of that board is an open run of length 2, so it cannot hold "abc".',
  nextMove: 'Skip row 0. Row 1 is length 3, and "  c" matches "abc" left to right.',
  guardrail:
    'On "#t#" / "# #" / "#c#", "cat" clashes down column 1. The reverse "tac" fits. Checking only forward returns false.',
  proof:
    'Each cell is visited a constant number of times, so it terminates. Complexity: O(m·n) time and O(max(m,n)) space.',
  complexity: { time: 'O(m·n)', space: 'O(max(m,n))' },
  gates: {
    recognize: {
      title: '"abc" fits row 1',
      objective: 'Read the horizontal slot.',
      prompt:
        'Check if Word Can Be Placed in Crossword: the board is "#  " / "  c" / "  #" and the word is "abc". Which pattern fits?',
      correct: 'Return true. Row 1 is "  c", which matches "abc" left to right.',
      distractors: [
        'Check if Word Can Be Placed in Crossword returns false. Row 0 is only two open cells.',
        'Check if Word Can Be Placed in Crossword returns false. The letter c blocks the slot.',
        'Check if Word Can Be Placed in Crossword returns true on row 0, because blanks match any letter.',
      ],
      explanation:
        'A word must fill a whole slot. Row 0 is length 2. Row 1 is length 3, and the fixed c matches the last letter.',
    },
    invariant: {
      title: 'Row 0 is too short',
      objective: 'Say why the first row is skipped.',
      prompt:
        'Check if Word Can Be Placed in Crossword, while scanning "#  " / "  c" / "  #" for "abc": what must stay true?',
      correct: 'Row 0 is an open run of length 2. It cannot hold a word of length 3.',
      distractors: [
        'Check if Word Can Be Placed in Crossword may place "abc" in any three blanks, even across a wall.',
        'Check if Word Can Be Placed in Crossword treats "#" as a blank letter.',
        'Check if Word Can Be Placed in Crossword accepts a shorter slot when the extra letters are blanks.',
      ],
      explanation: 'Walls split the line. Only a run whose length equals the word is tested.',
    },
    move: {
      title: 'Test row 1 forward',
      objective: 'Recall the placement that succeeds.',
      prompt:
        'Check if Word Can Be Placed in Crossword: "abc" on "#  " / "  c" / "  #". What is next after row 0 is rejected?',
      correct: 'Test row 1. The cells are blank, blank, c, so "abc" matches left to right.',
      distractors: [
        'Check if Word Can Be Placed in Crossword stops after row 0 and returns false.',
        'Check if Word Can Be Placed in Crossword tries column 0 before finishing the rows.',
        'Check if Word Can Be Placed in Crossword reads row 1 right to left and rejects the c.',
      ],
      explanation:
        'Rows are scanned before columns. The first exact-length slot that matches either direction returns true.',
    },
    guardrail: {
      title: '"cat" fits only reversed',
      objective: 'Catch a forward-only scan.',
      prompt:
        'Check if Word Can Be Placed in Crossword: the board is "#t#" / "# #" / "#c#" and the word is "cat". What must you check?',
      correct: 'Column 1 reads t, blank, c. "cat" clashes. The reverse "tac" fits, so return true.',
      distractors: [
        'Check if Word Can Be Placed in Crossword returns false. Every row slot has length 1.',
        'Check if Word Can Be Placed in Crossword returns false. t does not start "cat".',
        'Check if Word Can Be Placed in Crossword places "cat" across the walls in row 0.',
      ],
      explanation:
        'A slot is tried forward and backward. Down the column, "tac" matches t, the blank, and c.',
    },
    proof: {
      title: 'Prove Check if Word Can Be Placed in Crossword',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Check if Word Can Be Placed in Crossword terminates with true or false?',
      correct:
        'Each cell is visited a constant number of times, so it terminates. Complexity: O(m·n) time and O(max(m,n)) space.',
      distractors: [
        'Check if Word Can Be Placed in Crossword tries every subset of cells, so the time is exponential.',
        'Check if Word Can Be Placed in Crossword stores the whole board copy, so the extra space is O(m·n).',
        'Check if Word Can Be Placed in Crossword can return true when a letter lands on "#".',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const PALINDROME_STREAM_TRAINING: ProblemDojoTrainingModel = {
  family: 'two-pointers',
  pattern: 'Buffered mirror compare',
  statement:
    'letter() only appends. isPalindrome() compares mirrored pairs from both ends after the stream ends.',
  scenario: 'Check Palindrome in Stream visible case: "abccba" returns true.',
  invariant: 'After the first letter("a"), the buffer holds only a. No pair has been compared.',
  nextMove: 'Compare index 0 with 5 (a and a), then 1 with 4 (b and b), then 2 with 3 (c and c).',
  guardrail:
    'On "neon", the outer n and n match, but e and o do not. Stopping after the ends returns true.',
  proof:
    'Each step moves both pointers inward, so it terminates. Complexity: O(n) total time and O(n) space.',
  complexity: { time: 'O(n) total', space: 'O(n)' },
  gates: {
    recognize: {
      title: '"abccba" is a palindrome',
      objective: 'Read the finished stream.',
      prompt: 'Check Palindrome in Stream: the letters are a, b, c, c, b, a. Which pattern fits?',
      correct:
        'Return true for "abccba". The pairs are a-a, b-b, and c-c, then the pointers cross.',
      distractors: [
        'Check Palindrome in Stream returns false. Two c characters in the middle break it.',
        'Check Palindrome in Stream returns true after comparing only the first and last letters.',
        'Check Palindrome in Stream compares each letter inside letter(), before the stream ends.',
      ],
      explanation:
        'The buffer is complete before any pair is checked. The three pairs match, and the pointers then cross.',
    },
    invariant: {
      title: 'letter() does not compare',
      objective: 'Say what the first letter stores.',
      prompt:
        'Check Palindrome in Stream, just after letter("a") on an empty stream: what must stay true?',
      correct: 'The buffer holds only a. Its mirror partner is still unknown.',
      distractors: [
        'Check Palindrome in Stream has already returned true because a single letter is a palindrome.',
        'Check Palindrome in Stream compared a with the last letter of the stream.',
        'Check Palindrome in Stream rejected a because the buffer length is odd.',
      ],
      explanation:
        'Each letter() call only appends. The partner of a position depends on the final length.',
    },
    move: {
      title: 'Start at both ends',
      objective: 'Recall the first comparison.',
      prompt: 'Check Palindrome in Stream: "abccba" is fully buffered. What is next?',
      correct: 'Compare index 0 and index 5. Both hold a, so step inward.',
      distractors: [
        'Check Palindrome in Stream compares the two middle c characters first.',
        'Check Palindrome in Stream returns false because the length is even.',
        'Check Palindrome in Stream drops the buffer and reads the stream again.',
      ],
      explanation:
        'isPalindrome() starts at the ends and walks inward while the left index is below the right.',
    },
    guardrail: {
      title: '"neon" fails inside',
      objective: 'Catch a check that only looks at the ends.',
      prompt: 'Check Palindrome in Stream: the letters are n, e, o, n. What must you check?',
      correct: 'The outer n and n match. The inner e and o do not, so return false.',
      distractors: [
        'Check Palindrome in Stream returns true. The first and last letters match.',
        'Check Palindrome in Stream returns true. Every stream of length 4 is a palindrome.',
        'Check Palindrome in Stream returns false because the first letter is n.',
      ],
      explanation:
        'A matching outer pair is not enough. The next pair, e and o, decides the answer.',
    },
    proof: {
      title: 'Prove Check Palindrome in Stream',
      objective: 'Justify why the check finishes.',
      prompt: 'What proves Check Palindrome in Stream terminates with true or false?',
      correct:
        'Each step moves both pointers inward, so it terminates. Complexity: O(n) total time and O(n) space.',
      distractors: [
        'Check Palindrome in Stream stores only the two ends, so the extra space is O(1).',
        'Check Palindrome in Stream rescans the buffer for every letter, so the time is O(n²).',
        'Check Palindrome in Stream can return true when an inner pair mismatches.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const CINEMA_SEAT_TRAINING: ProblemDojoTrainingModel = {
  family: 'bit-manipulation',
  pattern: 'Bitmask per Row',
  statement:
    'Start at 2 families per row. Seats 2-5 and 6-9 together keep 2. One open window among 2-5, 4-7, and 6-9 keeps 1. None keeps 0.',
  scenario: 'Cinema Seat Allocation visible case: n = 3 and the six reserved seats return 4.',
  invariant: 'Seats 1 and 10 in row 3 sit outside every window, so that row still counts as 2.',
  nextMove: 'Row 1 reserved 2, 3, and 8. Only window 4-7 is open, so subtract 1 from 6.',
  guardrail:
    'For n = 1000000000, seat 5 in row 1 leaves only 6-9, and seat 10 blocks nothing. The answer is 1999999999. An array of a billion rows does not fit.',
  proof:
    'Each reserved row is handled once, so it terminates. Complexity: O(reservations) time and O(reserved rows) space.',
  complexity: { time: 'O(reservations)', space: 'O(reserved rows)' },
  gates: {
    recognize: {
      title: 'n = 3 returns 4',
      objective: 'Read the three reserved rows.',
      prompt:
        'Cinema Seat Allocation: n = 3 and the reserved seats are (1, 2), (1, 3), (1, 8), (2, 6), (3, 1), (3, 10). Which pattern fits?',
      correct: 'Return 4. Start at 6. Row 1 and row 2 each lose one family. Row 3 keeps both.',
      distractors: [
        'Cinema Seat Allocation returns 6. Reserved seats never change the starting count.',
        'Cinema Seat Allocation returns 2. Every reserved row seats nobody.',
        'Cinema Seat Allocation returns 3. Row 3 loses a family because seats 1 and 10 are taken.',
      ],
      explanation:
        'Row 1 keeps only 4-7. Row 2 keeps only 2-5. Seats 1 and 10 sit outside 2-5, 4-7, and 6-9, so row 3 stays at 2.',
    },
    invariant: {
      title: 'Seats 1 and 10 are outside',
      objective: 'Say why row 3 is unchanged.',
      prompt:
        'Cinema Seat Allocation, on n = 3 with row 3 reserved at seats 1 and 10: what must stay true?',
      correct: 'Those seats sit outside 2-5, 4-7, and 6-9. Row 3 still counts as 2 families.',
      distractors: [
        'Cinema Seat Allocation drops row 3 to 0 because two seats are reserved.',
        'Cinema Seat Allocation treats seat 1 as part of the 2-5 window.',
        'Cinema Seat Allocation treats seat 10 as part of the 6-9 window.',
      ],
      explanation:
        'A family can sit only in 2-5, 4-7, or 6-9. The edge seats do not close any of those windows.',
    },
    move: {
      title: 'Row 1 keeps the middle',
      objective: 'Recall the first subtraction.',
      prompt:
        'Cinema Seat Allocation: n = 3 starts at 6. Row 1 has seats 2, 3, and 8 reserved. What is next?',
      correct: 'Windows 2-5 and 6-9 are blocked. Window 4-7 is open, so subtract 1.',
      distractors: [
        'Cinema Seat Allocation subtracts 2. Any reserved seat empties the row.',
        'Cinema Seat Allocation keeps 2. The middle window alone is enough for two families.',
        'Cinema Seat Allocation skips row 1 and inspects row 2 first.',
      ],
      explanation:
        'One surviving window seats one family. The row was counted as 2, so the running total falls to 5.',
    },
    guardrail: {
      title: 'A billion rows stay unstored',
      objective: 'Catch a scan of every row.',
      prompt:
        'Cinema Seat Allocation: n = 1000000000, with reserved seats (1, 5) and (1000000000, 10). What must you check?',
      correct:
        'Subtract 1 for row 1, because only 6-9 stays open. Seat 10 blocks nothing. The answer is 1999999999.',
      distractors: [
        'Cinema Seat Allocation allocates an array of 1000000000 rows and walks every row.',
        'Cinema Seat Allocation subtracts 2 for row 1. Seat 5 blocks every window.',
        'Cinema Seat Allocation subtracts 1 for the last row. Seat 10 closes 6-9.',
      ],
      explanation:
        'Only rows that contain a reservation are examined. Seat 5 blocks 2-5 and 4-7. Seat 10 is outside every window.',
    },
    proof: {
      title: 'Prove Cinema Seat Allocation',
      objective: 'Justify why the count finishes.',
      prompt: 'What proves Cinema Seat Allocation terminates with the family count?',
      correct:
        'Each reserved row is handled once, so it terminates. Complexity: O(reservations) time and O(reserved rows) space.',
      distractors: [
        'Cinema Seat Allocation visits every row, so the time is O(n) even when n is 1000000000.',
        'Cinema Seat Allocation stores a seat array for every row, so the extra space is O(n).',
        'Cinema Seat Allocation can count two families in a row whose three windows are all blocked.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const CLEAN_DIRECTORIES_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'Recursive directory walk',
  statement:
    'Clean every subdirectory first, then read the directory again. Remove it when no entries remain. Files stay, and the root follows the same rule.',
  scenario:
    'Clean Directories Recursively visible case: root/empty is removed and root/x.txt stays.',
  invariant: 'root/empty has no files and no children, so it is removed before root is judged.',
  nextMove:
    'Read root/empty first. It has no entries, so remove it. root still holds x.txt, so root stays.',
  guardrail:
    'cache holds .keep. A listing that skips dotfiles treats cache as empty and tries to remove it. tmp/old and then tmp are removed. cache and root stay.',
  proof:
    'Each directory is read a constant number of times, so it terminates. Complexity: O(entries log entries) time and O(entries) space.',
  complexity: { time: 'O(entries log entries)', space: 'O(entries)' },
  gates: {
    recognize: {
      title: 'Remove root/empty',
      objective: 'Read the tree that holds one file.',
      prompt:
        'Clean Directories Recursively: root holds x.txt and an empty directory named empty. Which pattern fits?',
      correct: 'Remove root/empty. Leave root/x.txt.',
      distractors: [
        'Clean Directories Recursively removes root/x.txt because every file in an empty tree goes too.',
        'Clean Directories Recursively removes root. The empty child makes the whole tree empty.',
        'Clean Directories Recursively leaves root/empty. Only files are deleted.',
      ],
      explanation:
        'empty has nothing in it, so it is removed. root still has x.txt, so root stays.',
    },
    invariant: {
      title: 'The empty child goes first',
      objective: 'Say what is true before root is judged.',
      prompt:
        'Clean Directories Recursively, just before root is read a second time: what must stay true?',
      correct:
        'root/empty is already gone. root has not been removed, because x.txt is still there.',
      distractors: [
        'Clean Directories Recursively has already removed root and x.txt together.',
        'Clean Directories Recursively still has root/empty, because the parent is judged first.',
        'Clean Directories Recursively deleted x.txt and kept the empty directory.',
      ],
      explanation: 'Children are cleaned before the parent is judged. A file keeps its directory.',
    },
    move: {
      title: 'Remove the empty leaf',
      objective: 'Recall the first deletion.',
      prompt:
        'Clean Directories Recursively: root holds x.txt and empty. What is next after the first read of root?',
      correct: 'Read root/empty. It has no entries, so remove it.',
      distractors: [
        'Clean Directories Recursively removes root before opening empty.',
        'Clean Directories Recursively deletes x.txt, then removes root.',
        'Clean Directories Recursively stops. A directory that holds a file is left untouched, children included.',
      ],
      explanation:
        'The walk enters every subdirectory before deciding whether the current directory is empty.',
    },
    guardrail: {
      title: '.keep keeps cache',
      objective: 'Catch a listing that skips dotfiles.',
      prompt:
        'Clean Directories Recursively: cache holds .keep, and tmp holds an empty directory old. What must you check?',
      correct: 'Remove root/tmp/old and then root/tmp. Leave cache, because .keep is a real entry.',
      distractors: [
        'Clean Directories Recursively removes cache. Names that start with a dot are not entries.',
        'Clean Directories Recursively removes root. Both children can be emptied.',
        'Clean Directories Recursively leaves tmp/old. Hidden names are the only entries that matter.',
      ],
      explanation: 'A dotfile is a file. cache is not empty, so it stays, and so does root.',
    },
    proof: {
      title: 'Prove Clean Directories Recursively',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Clean Directories Recursively terminates with the surviving tree?',
      correct:
        'Each directory is read a constant number of times, so it terminates. Complexity: O(entries log entries) time and O(entries) space.',
      distractors: [
        'Clean Directories Recursively stores only the current path, so the extra space is O(1).',
        'Clean Directories Recursively revisits every directory for each file, so the time is quadratic with no listing cost.',
        'Clean Directories Recursively can delete a file when its directory becomes empty.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const CLONE_GRAPH_TRAINING: ProblemDojoTrainingModel = {
  family: 'graph-traversal',
  pattern: 'DFS clone with hash map',
  statement:
    'Store each copy before walking its neighbors. An edge back to a stored node reuses that copy. An empty graph returns null.',
  scenario: 'Clone Graph visible case: the 5-node graph copies all 5 nodes.',
  invariant: 'The copy of node 0 is stored before the walk enters node 1.',
  nextMove: 'Create the copy of 0, then follow the edge 0→1.',
  guardrail:
    'Storing the copy of 0 only after its neighbors finish makes the edge 1→0 recurse forever. An empty adjacency list returns null.',
  proof: 'Each node is copied once, so it terminates. Complexity: O(V+E) time and O(V) space.',
  complexity: { time: 'O(V+E)', space: 'O(V)' },
  gates: {
    recognize: {
      title: 'Five nodes, one copy each',
      objective: 'Read the finished clone.',
      prompt:
        'Clone Graph: the adjacency lists are [1, 2], [0, 2, 3], [0, 1, 4], [1, 4], [2, 3]. Which pattern fits?',
      correct: 'Copy all 5 nodes. Store the copy of 0 before following 0→1.',
      distractors: [
        'Clone Graph returns the original nodes. The neighbor lists can be shared.',
        'Clone Graph copies node 0 twice, once for each neighbor.',
        'Clone Graph stops at node 0. The other nodes are reached by a later search.',
      ],
      explanation:
        'Every reachable node is copied once. The first visit to 0 stores that copy, then the walk enters 1.',
    },
    invariant: {
      title: 'Node 0 is stored early',
      objective: 'Say what the map holds before the first descent.',
      prompt: 'Clone Graph, just before the walk follows 0→1: what must stay true?',
      correct: 'The map already holds the copy of 0. Its neighbor list is not finished.',
      distractors: [
        'Clone Graph has not stored node 0 yet. The copy is created on the way back.',
        'Clone Graph has already copied nodes 1, 2, 3, and 4.',
        'Clone Graph has returned null. Node 0 still has neighbors left.',
      ],
      explanation: 'The copy is stored on the first visit, before any neighbor is entered.',
    },
    move: {
      title: 'Clone 0, then enter 1',
      objective: 'Recall the first two steps.',
      prompt: 'Clone Graph starts at node 0 of that 5-node graph. What is next?',
      correct: 'Store the copy of 0, then follow the edge 0→1.',
      distractors: [
        'Clone Graph follows 0→1 before any copy exists.',
        'Clone Graph copies node 2 first, because 2 appears in two lists.',
        'Clone Graph returns null until every edge has been seen.',
      ],
      explanation:
        'The first neighbor of 0 is 1. That edge is taken only after 0 itself is stored.',
    },
    guardrail: {
      title: 'A cycle must reuse the copy',
      objective: 'Catch a clone that is stored too late.',
      prompt:
        'Clone Graph: node 1 has an edge back to 0, which is already being copied. What must you check?',
      correct:
        'Reuse the stored copy of 0. Creating it only after the neighbors finish recurses forever.',
      distractors: [
        'Clone Graph copies 0 again for the edge 1→0.',
        'Clone Graph drops the edge 1→0. A copied graph cannot contain a cycle.',
        'Clone Graph returns null as soon as a neighbor points backward.',
      ],
      explanation:
        'The map answers "already copied" before the neighbor walk. That is what stops the cycle.',
    },
    proof: {
      title: 'Prove Clone Graph',
      objective: 'Justify why the copy finishes.',
      prompt: 'What proves Clone Graph terminates with a deep copy or null?',
      correct:
        'Each node is copied once, so it terminates. Complexity: O(V+E) time and O(V) space.',
      distractors: [
        'Clone Graph stores an edge list for every pair of nodes, so the extra space is O(V+E).',
        'Clone Graph retries every neighbor from scratch, so the time is exponential.',
        'Clone Graph can return the original node when the adjacency list is empty.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const COIN_CHANGE_TRAINING: ProblemDojoTrainingModel = {
  family: 'dynamic-programming',
  pattern: 'Unbounded knapsack / min coins DP',
  statement:
    'dp[a] is the fewest coins that make a. A coin c sets it from dp[a-c] + 1 when that is smaller. An amount that stays unreachable returns -1.',
  scenario: 'Coin Change visible case: coins {1, 3, 4} make 6 with 2 coins.',
  invariant:
    'dp[0] is 0. Making nothing takes no coins, and that is not the -1 of an impossible amount.',
  nextMove: 'Amount 6 takes a 3-coin on top of dp[3] = 1, so dp[6] = 2.',
  guardrail:
    'Taking the 4 first leaves 2, which needs two 1-coins, for 3 coins. Two 3-coins are fewer.',
  proof:
    'Each amount is filled once, so it terminates. Complexity: O(amount * len(coins)) time and O(amount) space.',
  complexity: { time: 'O(amount * len(coins))', space: 'O(amount)' },
  gates: {
    recognize: {
      title: '6 takes two coins',
      objective: 'Read the finished table.',
      prompt: 'Coin Change: the coins are {1, 3, 4} and the amount is 6. Which pattern fits?',
      correct: 'Return 2. dp[6] = 2, from a 3-coin on dp[3].',
      distractors: [
        'Coin Change returns 3. The largest coin, 4, is taken first.',
        'Coin Change returns 6. Only the coin 1 is used.',
        'Coin Change returns -1. 6 is not a multiple of 4.',
      ],
      explanation: 'dp[3] is 1. One more 3-coin makes 6, which is fewer than 4 then two 1-coins.',
    },
    invariant: {
      title: 'Amount 0 needs nothing',
      objective: 'Say what the first cell holds.',
      prompt: 'Coin Change, before any positive amount is filled: what must stay true?',
      correct: 'dp[0] is 0. Amount 0 is not impossible.',
      distractors: [
        'Coin Change sets dp[0] to -1. Nothing has been made yet.',
        'Coin Change sets dp[0] to the smallest coin.',
        'Coin Change leaves dp[0] blank until the last amount is filled.',
      ],
      explanation:
        'The empty sum is the base. Later cells add one coin to a cell that is already filled.',
    },
    move: {
      title: 'A 3-coin finishes 6',
      objective: 'Recall the update that wins.',
      prompt: 'Coin Change: coins {1, 3, 4}, and dp[3] is 1. What is next for amount 6?',
      correct: 'Take a 3-coin on dp[3]. dp[6] becomes 2.',
      distractors: [
        'Coin Change takes a 4-coin on dp[2] and stops at 3 coins.',
        'Coin Change takes six 1-coins, because 1 is listed first.',
        'Coin Change skips amount 6. Only amounts equal to a coin are filled.',
      ],
      explanation:
        'A 1-coin on dp[5] and a 4-coin on dp[2] both cost 3. The 3-coin on dp[3] costs 2.',
    },
    guardrail: {
      title: 'The largest coin is not enough',
      objective: 'Catch a greedy first pick.',
      prompt:
        'Coin Change: coins {1, 3, 4} and amount 6. The 4 is taken first. What must you check?',
      correct: 'That pick leaves 2 and finishes in 3 coins. Two 3-coins finish in 2.',
      distractors: [
        'Coin Change is done. The largest coin is always part of the answer.',
        'Coin Change returns -1. 4 does not divide 6.',
        'Coin Change returns 1. One coin of value 6 exists.',
      ],
      explanation:
        'Every coin is tried on every amount. The minimum is kept, not the first large coin.',
    },
    proof: {
      title: 'Prove Coin Change',
      objective: 'Justify why the table finishes.',
      prompt: 'What proves Coin Change terminates with a coin count or -1?',
      correct:
        'Each amount is filled once, so it terminates. Complexity: O(amount * len(coins)) time and O(amount) space.',
      distractors: [
        'Coin Change stores a choice list for every coin at every amount, so the extra space is O(amount * len(coins)).',
        'Coin Change retries every combination, so the time is exponential.',
        'Coin Change can return 0 when the amount is positive and no coin fits.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const COIN_CHANGE_II_TRAINING: ProblemDojoTrainingModel = {
  family: 'dynamic-programming',
  pattern: 'Unbounded knapsack / count ways DP',
  statement:
    'Each coin adds the ways that already use it. Order does not matter. Amount 0 has one empty way.',
  scenario: 'Coin Change II visible case: coins {1, 2, 5} make 5 in 4 ways.',
  invariant: 'Every row stores 1 in the amount-0 column. Using nothing is one way to make 0.',
  nextMove: 'The 5-coin row adds dp[2][5] = 3 and dp[3][0] = 1, so dp[3][5] = 4.',
  guardrail:
    'Counting 1 then 2 as different from 2 then 1 returns 9 for amount 5. Combinations return 4.',
  proof:
    'Each coin-and-amount cell is filled once, so it terminates. Complexity: O(amount * len(coins)) time and O(amount) space.',
  complexity: { time: 'O(amount * len(coins))', space: 'O(amount)' },
  gates: {
    recognize: {
      title: '5 has four combinations',
      objective: 'Read the finished count.',
      prompt: 'Coin Change II: the coins are {1, 2, 5} and the amount is 5. Which pattern fits?',
      correct: 'Return 4. dp[3][5] = 4.',
      distractors: [
        'Coin Change II returns 9. Each order of the same coins is its own way.',
        'Coin Change II returns 1. Only the coin 5 is used.',
        'Coin Change II returns 0. 5 is not a multiple of every coin.',
      ],
      explanation: 'The four combinations are 5, 2+2+1, 2+1+1+1, and five 1s. Order is ignored.',
    },
    invariant: {
      title: 'Amount 0 has one way',
      objective: 'Say what the first column holds.',
      prompt: 'Coin Change II, before any positive amount is filled: what must stay true?',
      correct: 'dp[i][0] is 1 in every row. The empty choice makes 0.',
      distractors: [
        'Coin Change II sets dp[i][0] to 0. No coins have been chosen.',
        'Coin Change II sets dp[i][0] to the number of coins.',
        'Coin Change II leaves the amount-0 column blank until the last coin.',
      ],
      explanation: 'Later cells add onto that 1. A zero there would wipe out every count.',
    },
    move: {
      title: 'The 5 adds one way',
      objective: 'Recall the last cell.',
      prompt: 'Coin Change II: coins {1, 2, 5}, and dp[2][5] is 3. What is next for amount 5?',
      correct: 'Add the skip count 3 to dp[3][0] = 1. dp[3][5] becomes 4.',
      distractors: [
        'Coin Change II replaces 3 with 1, because a 5-coin is available.',
        'Coin Change II adds the number of coins, so the cell becomes 6.',
        'Coin Change II skips the 5. A coin equal to the amount does not count.',
      ],
      explanation:
        'Skipping the 5 keeps the 3 ways from coins 1 and 2. Using one 5 on amount 0 adds the fourth way.',
    },
    guardrail: {
      title: 'Order is not a new way',
      objective: 'Catch a permutation count.',
      prompt:
        'Coin Change II: coins {1, 2, 5} and amount 5. 1 then 2 is counted apart from 2 then 1. What must you check?',
      correct: 'That split returns 9. The combination count is 4.',
      distractors: [
        'Coin Change II is done. Every order is a different combination.',
        'Coin Change II returns 1. Only sorted sequences are kept, and only one survives.',
        'Coin Change II returns 0. Repeated coins are not allowed.',
      ],
      explanation:
        'Coins stay in the outer loop, so each combination is written once. Amount-first loops count orders.',
    },
    proof: {
      title: 'Prove Coin Change II',
      objective: 'Justify why the count finishes.',
      prompt: 'What proves Coin Change II terminates with the number of combinations?',
      correct:
        'Each coin-and-amount cell is filled once, so it terminates. Complexity: O(amount * len(coins)) time and O(amount) space.',
      distractors: [
        'Coin Change II stores a list of combinations, so the extra space is O(amount * len(coins)).',
        'Coin Change II retries every order, so the time is exponential.',
        'Coin Change II can return 0 for amount 0.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const COMBINATION_SUM_II_TRAINING: ProblemDojoTrainingModel = {
  family: 'backtracking',
  pattern: 'Combination sum without reuse, skip duplicates',
  statement:
    'Sort the pool. Each element is used at most once. An equal value at the same depth is skipped, so each combination is recorded once.',
  scenario:
    'Combination Sum II visible case: candidates [10, 1, 2, 7, 6, 1, 5] and target 8 return four rows.',
  invariant:
    'At the root, the second 1 is skipped. The first 1 already opens every row that starts with 1.',
  nextMove:
    'Sort to [1, 1, 2, 5, 6, 7, 10]. Pick the first 1, then the second 1, then 6. Record [1, 1, 6].',
  guardrail:
    'Without the twin skip, [1, 2, 5] and [1, 7] are recorded twice, once from each 1. The answer has four rows, not six.',
  proof:
    'Each index moves forward, so it terminates. Complexity: O(n * 2^n) time and O(n * 2^n) space.',
  complexity: { time: 'O(n * 2^n)', space: 'O(n * 2^n)' },
  gates: {
    recognize: {
      title: 'Target 8 has four rows',
      objective: 'Read the finished combinations.',
      prompt:
        'Combination Sum II: the candidates are [10, 1, 2, 7, 6, 1, 5] and the target is 8. Which pattern fits?',
      correct: 'Return [1, 1, 6], [1, 2, 5], [1, 7], and [2, 6].',
      distractors: [
        'Combination Sum II returns [1, 2, 5] twice, once for each 1.',
        'Combination Sum II returns [10]. 10 is the largest value under the target.',
        'Combination Sum II reuses 1 until the target is filled, so [1, 1, 1, 1, 1, 1, 1, 1] is included.',
      ],
      explanation:
        'The sorted pool is [1, 1, 2, 5, 6, 7, 10]. Each index is used once, and equal values at one depth are skipped.',
    },
    invariant: {
      title: 'The second 1 is not a new start',
      objective: 'Say what the root level skips.',
      prompt:
        'Combination Sum II, at the root of [1, 1, 2, 5, 6, 7, 10] with target 8: what must stay true?',
      correct: 'The second 1 is skipped. The first 1 already opens every row that starts with 1.',
      distractors: [
        'Combination Sum II picks both 1s as separate starts, so every later row is stored twice.',
        'Combination Sum II drops every 1. Duplicate values cannot be used at all.',
        'Combination Sum II starts at 10, because the input lists 10 first.',
      ],
      explanation:
        'The two 1s may share one row, as in [1, 1, 6]. They do not each open [1, 2, 5].',
    },
    move: {
      title: 'Record [1, 1, 6]',
      objective: 'Recall the first recorded row.',
      prompt:
        'Combination Sum II: the pool is sorted to [1, 1, 2, 5, 6, 7, 10] and the target is 8. What is next?',
      correct: 'Pick the first 1, then the second 1, then 6. Record [1, 1, 6].',
      distractors: [
        'Combination Sum II picks 10 first and records nothing, because 10 is larger than 8.',
        'Combination Sum II records [1, 7] before any row that uses both 1s.',
        'Combination Sum II stops after the first 1. A duplicate cannot be picked next.',
      ],
      explanation:
        'The second 1 is a later index, so it may follow the first. 6 then uses up the remaining 6.',
    },
    guardrail: {
      title: 'Twins are not listed twice',
      objective: 'Catch a missing skip.',
      prompt:
        'Combination Sum II: candidates [10, 1, 2, 7, 6, 1, 5], target 8. The second 1 also starts a search. What must you check?',
      correct: 'That search records [1, 2, 5] and [1, 7] again. The real answer has four rows.',
      distractors: [
        'Combination Sum II is done. Each copy of 1 must open its own copies of those rows.',
        'Combination Sum II drops [1, 1, 6]. Two equal values cannot share a row.',
        'Combination Sum II adds [2, 2, 2, 2]. A value may be reused after it is picked.',
      ],
      explanation:
        'Skip a value that equals the previous one at the same depth. A later index of that value is still available deeper in the row.',
    },
    proof: {
      title: 'Prove Combination Sum II',
      objective: 'Justify why the search finishes.',
      prompt: 'What proves Combination Sum II terminates with each combination once?',
      correct:
        'Each index moves forward, so it terminates. Complexity: O(n * 2^n) time and O(n * 2^n) space.',
      distractors: [
        'Combination Sum II reuses a chosen value, so the time is unbounded.',
        'Combination Sum II stores only the current row, so the extra space is O(n).',
        'Combination Sum II can return a row whose values sum past the target.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const COMBINATIONS_TRAINING: ProblemDojoTrainingModel = {
  family: 'backtracking',
  pattern: 'Combinations 1..n choose k',
  statement:
    'Pick numbers in increasing order from 1..n. Record a row when its length is k. A level stops when too few larger numbers remain.',
  scenario: 'Combinations visible case: 4 choose 2 returns six rows.',
  invariant: 'At the root, the last start is 3. A row of length 2 cannot start with 4.',
  nextMove: 'Pick 1, then 2. Record [1, 2].',
  guardrail:
    'For 5 choose 3, the root stops at 3. Starting at 4 leaves only 5, which cannot finish three numbers.',
  proof:
    'Each start moves forward, so it terminates. Complexity: O(k * C(n,k)) time and O(k * C(n,k)) space.',
  complexity: { time: 'O(k * C(n,k))', space: 'O(k * C(n,k))' },
  gates: {
    recognize: {
      title: '4 choose 2 has six rows',
      objective: 'Read the finished combinations.',
      prompt: 'Combinations: n is 4 and k is 2. Which pattern fits?',
      correct: 'Return [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], and [3, 4].',
      distractors: [
        'Combinations returns [1, 2] only. The search stops after the first pair.',
        'Combinations returns [4, 1] as well. Order is another row.',
        'Combinations returns [1, 1]. A number may be repeated.',
      ],
      explanation: 'The numbers increase, and each pair from 1..4 is recorded once.',
    },
    invariant: {
      title: 'The root stops at 3',
      objective: 'Say which starts can open a pair.',
      prompt: 'Combinations, at the root of 4 choose 2: what must stay true?',
      correct: 'The last start is 3. A row cannot start with 4.',
      distractors: [
        'Combinations tries 4 at the root. Every number from 1 to n is a start.',
        'Combinations starts at 4 and walks downward.',
        'Combinations records a row as soon as one number is picked.',
      ],
      explanation: 'A start of 4 leaves no larger number, so the pair cannot be finished.',
    },
    move: {
      title: 'Record [1, 2] first',
      objective: 'Recall the first row.',
      prompt: 'Combinations: n is 4 and k is 2. What is next after the search opens?',
      correct: 'Pick 1, then 2. Record [1, 2].',
      distractors: [
        'Combinations picks 1 and 4 first, because 4 is the largest.',
        'Combinations records [1] before a second number is picked.',
        'Combinations picks 2 before 1.',
      ],
      explanation:
        'The next pick is always larger than the last. After [1, 2] is recorded, 2 is undone and 3 is tried.',
    },
    guardrail: {
      title: '5 choose 3 cannot start at 4',
      objective: 'Catch a start that cannot be finished.',
      prompt: 'Combinations: n is 5 and k is 3. The root tries 4. What must you check?',
      correct:
        'A start of 4 leaves only 5. That cannot finish three numbers, so the root stops at 3.',
      distractors: [
        'Combinations includes [4, 5]. Two numbers are enough when k is 3.',
        'Combinations includes [4, 5, 5]. The last number may repeat.',
        'Combinations includes [5, 4, 3]. Decreasing rows are kept.',
      ],
      explanation:
        'The last useful start is n - k + 1. For 5 choose 3 that is 3, and the rows run from [1, 2, 3] to [3, 4, 5].',
    },
    proof: {
      title: 'Prove Combinations',
      objective: 'Justify why the search finishes.',
      prompt: 'What proves Combinations terminates with every k-row once?',
      correct:
        'Each start moves forward, so it terminates. Complexity: O(k * C(n,k)) time and O(k * C(n,k)) space.',
      distractors: [
        'Combinations retries every permutation, so the time is O(n!).',
        'Combinations stores only the current row, so the extra space is O(k).',
        'Combinations can return a row that repeats a number.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const CONTINUOUS_SUBARRAY_TRAINING: ProblemDojoTrainingModel = {
  family: 'prefix-sum',
  pattern: 'Prefix-remainder first-index map',
  statement:
    'Seed remainder 0 at index -1. A repeated remainder at least two positions later is a multiple of k. Keep the first index.',
  scenario: 'Continuous Subarray Sum visible case: [23, 2, 4, 6, 7] and k = 6 returns true.',
  invariant: 'After 23, remainder 5 is stored at index 0. The seed 0 stays at -1.',
  nextMove:
    'Index 2 brings remainder 5 again. 2 - 0 = 2, so [2, 4] is a multiple of 6. Return true.',
  guardrail:
    'On [6, 6, 1] with k = 6, refiling remainder 0 at index 0 makes the second 6 look like a gap of 1. The answer is true.',
  proof:
    'Each index is scanned once, so it terminates. Complexity: O(n) time and O(min(n,k)) space.',
  complexity: { time: 'O(n)', space: 'O(min(n,k))' },
  gates: {
    recognize: {
      title: '[2, 4] is a multiple of 6',
      objective: 'Read the matching remainder.',
      prompt:
        'Continuous Subarray Sum: the array is [23, 2, 4, 6, 7] and k is 6. Which pattern fits?',
      correct:
        'Return true. Remainder 5 repeats from index 0 to index 2, so [2, 4] is a multiple of 6.',
      distractors: [
        'Continuous Subarray Sum returns false. 23 is not a multiple of 6.',
        'Continuous Subarray Sum returns true because 6 itself appears in the array.',
        'Continuous Subarray Sum returns true for [23, 2]. Their sum is 25.',
      ],
      explanation:
        '23 leaves remainder 5. Adding 2 and 4 returns to remainder 5, and the gap is 2.',
    },
    invariant: {
      title: 'Remainder 5 stays at index 0',
      objective: 'Say what the first store records.',
      prompt:
        'Continuous Subarray Sum, just after reading 23 from [23, 2, 4, 6, 7]: what must stay true?',
      correct: 'Remainder 5 is stored at index 0. Remainder 0 is still the seed at -1.',
      distractors: [
        'Continuous Subarray Sum has already returned true. 23 is longer than one element.',
        'Continuous Subarray Sum replaced the seed, so remainder 0 is now at index 0.',
        'Continuous Subarray Sum stored remainder 23, because the modulus has not been applied.',
      ],
      explanation: 'The first index of a remainder is kept. 23 mod 6 is 5.',
    },
    move: {
      title: 'Index 2 repeats remainder 5',
      objective: 'Recall the match.',
      prompt:
        'Continuous Subarray Sum: [23, 2, 4, 6, 7], k = 6, and remainder 5 is filed at index 0. What is next when index 2 is read?',
      correct: 'Remainder 5 is seen again. The gap is 2, so return true for [2, 4].',
      distractors: [
        'Continuous Subarray Sum stores remainder 5 again at index 2 and keeps scanning.',
        'Continuous Subarray Sum returns false. The gap from 0 to 2 is only one element.',
        'Continuous Subarray Sum checks [23, 2, 4] and rejects it because 29 is not a multiple of 6.',
      ],
      explanation: 'The subarray starts after the earlier index. nums[1] + nums[2] = 6.',
    },
    guardrail: {
      title: 'Do not refile remainder 0',
      objective: 'Catch a seed that gets overwritten.',
      prompt: 'Continuous Subarray Sum: the array is [6, 6, 1] and k is 6. What must you check?',
      correct: 'Keep remainder 0 at index -1. The second 6 then has gap 2, so [6, 6] returns true.',
      distractors: [
        'Continuous Subarray Sum returns false. The first 6 already used remainder 0.',
        'Continuous Subarray Sum returns true at the first 6. One element is enough.',
        'Continuous Subarray Sum returns true for [6, 1]. Their sum is 7.',
      ],
      explanation:
        'A map that moves remainder 0 from -1 to index 0 only ever sees a gap of 1 on the second 6.',
    },
    proof: {
      title: 'Prove Continuous Subarray Sum',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Continuous Subarray Sum terminates with true or false?',
      correct:
        'Each index is scanned once, so it terminates. Complexity: O(n) time and O(min(n,k)) space.',
      distractors: [
        'Continuous Subarray Sum checks every pair of endpoints, so the time is O(n²).',
        'Continuous Subarray Sum stores every prefix, so the extra space is O(n) even when k is 1.',
        'Continuous Subarray Sum can return true for a single element that is a multiple of k.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const BST_TO_DLL_TRAINING: ProblemDojoTrainingModel = {
  family: 'binary-search',
  pattern: 'Inorder DFS (first/last tracking)',
  statement:
    'Walk in order. Link each node to the previous one, and remember the first. After the walk, the first and last point at each other. An empty tree returns null.',
  scenario:
    'Convert Binary Search Tree to Sorted Doubly Linked List visible case: [4, 2, 5, 1, 3] returns head 1.',
  invariant: 'After the visit to 1, first and last are both 1. No right link has been written.',
  nextMove: 'The next visit is 2. Link 1.Right = 2 and 2.Left = 1.',
  guardrail:
    'Closing the circle when first is set makes 1.Left = 1. The circle waits until last is 5, then 1.Left = 5 and 5.Right = 1.',
  proof: 'Each node is linked once, so it terminates. Complexity: O(n) time and O(h) space.',
  complexity: { time: 'O(n)', space: 'O(h)' },
  gates: {
    recognize: {
      title: 'Head is 1, tail is 5',
      objective: 'Read the closed circle.',
      prompt:
        'Convert Binary Search Tree to Sorted Doubly Linked List: the tree is [4, 2, 5, 1, 3]. Which pattern fits?',
      correct: 'Return 1. Close the circle with 1.Left = 5 and 5.Right = 1.',
      distractors: [
        'Convert Binary Search Tree to Sorted Doubly Linked List returns 4. The root is the head.',
        'Convert Binary Search Tree to Sorted Doubly Linked List returns 5. The largest node is the head.',
        'Convert Binary Search Tree to Sorted Doubly Linked List leaves the circle open. 1.Left stays empty.',
      ],
      explanation:
        'In order the nodes are 1, 2, 3, 4, 5. The smallest is the head, and it points back to the largest.',
    },
    invariant: {
      title: '1 is first and last',
      objective: 'Say what the first visit stores.',
      prompt:
        'Convert Binary Search Tree to Sorted Doubly Linked List, just after visiting 1 in [4, 2, 5, 1, 3]: what must stay true?',
      correct: 'First and last are both 1. No right link has been written.',
      distractors: [
        'Convert Binary Search Tree to Sorted Doubly Linked List has already linked 1 to 4.',
        'Convert Binary Search Tree to Sorted Doubly Linked List set first to 4, because the walk started at the root.',
        'Convert Binary Search Tree to Sorted Doubly Linked List closed the circle, so 1.Left = 1.',
      ],
      explanation:
        '1 has no in-order predecessor. It becomes the head, and the next visit is what writes the first link.',
    },
    move: {
      title: 'Link 1 to 2',
      objective: 'Recall the first link.',
      prompt:
        'Convert Binary Search Tree to Sorted Doubly Linked List: [4, 2, 5, 1, 3], and 1 is already first. What is next?',
      correct: 'Visit 2. Link 1.Right = 2 and 2.Left = 1.',
      distractors: [
        'Convert Binary Search Tree to Sorted Doubly Linked List visits 4 next, because 4 is the parent.',
        'Convert Binary Search Tree to Sorted Doubly Linked List visits 3 next, the right child of 2.',
        'Convert Binary Search Tree to Sorted Doubly Linked List closes the circle before visiting 2.',
      ],
      explanation:
        'After the left child is placed, the node itself is linked, then its right subtree. 2 comes immediately after 1.',
    },
    guardrail: {
      title: 'Close the circle at the end',
      objective: 'Catch an early ring.',
      prompt:
        'Convert Binary Search Tree to Sorted Doubly Linked List: first has just been set to 1. What must you check?',
      correct: 'Do not close the circle yet. After 5 is last, set 1.Left = 5 and 5.Right = 1.',
      distractors: [
        'Convert Binary Search Tree to Sorted Doubly Linked List sets 1.Left = 1 now. The head is known.',
        'Convert Binary Search Tree to Sorted Doubly Linked List sets 1.Left = 4. The root is the predecessor.',
        'Convert Binary Search Tree to Sorted Doubly Linked List never closes the circle. The list stays linear.',
      ],
      explanation:
        'The last node is not known until the walk finishes. An empty tree returns null and never closes a ring.',
    },
    proof: {
      title: 'Prove Convert Binary Search Tree to Sorted Doubly Linked List',
      objective: 'Justify why the walk finishes.',
      prompt:
        'What proves Convert Binary Search Tree to Sorted Doubly Linked List terminates with the head or null?',
      correct: 'Each node is linked once, so it terminates. Complexity: O(n) time and O(h) space.',
      distractors: [
        'Convert Binary Search Tree to Sorted Doubly Linked List copies every node into an array first, so the extra space is O(n).',
        'Convert Binary Search Tree to Sorted Doubly Linked List revisits each node for both directions, so the time is O(n²).',
        'Convert Binary Search Tree to Sorted Doubly Linked List can return the root when the tree is empty.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const TREE_TO_DLL_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'Inorder flatten',
  statement:
    'Walk left, then the node, then right. Copy each visit onto the tail of a new list. Both ends are nil. An empty tree returns null.',
  scenario:
    'Convert Binary Tree to Doubly Linked List visible case: [1, 3, 2, 4, 5] returns head 4.',
  invariant: 'After the first visit, the head is 4 and it has no previous node.',
  nextMove: 'The next visit is 3. Link 4.Next = 3 and 3.Prev = 4.',
  guardrail:
    'On [7, 9, 4, 2, null, 8] the list is 2 ↔ 9 ↔ 7 ↔ 8 ↔ 4. Sorting the values into 2 ↔ 4 ↔ 7 ↔ 8 ↔ 9 is wrong.',
  proof: 'Each node is copied once, so it terminates. Complexity: O(n) time and O(h) space.',
  complexity: { time: 'O(n)', space: 'O(h)' },
  gates: {
    recognize: {
      title: 'Head 4, nil at both ends',
      objective: 'Read the in-order list.',
      prompt:
        'Convert Binary Tree to Doubly Linked List: the tree is [1, 3, 2, 4, 5]. Which pattern fits?',
      correct: 'Return head 4. The list is 4 ↔ 3 ↔ 5 ↔ 1 ↔ 2, with nil at both ends.',
      distractors: [
        'Convert Binary Tree to Doubly Linked List returns head 1. The root is the head.',
        'Convert Binary Tree to Doubly Linked List closes a circle, so 2.Next = 4.',
        'Convert Binary Tree to Doubly Linked List returns head 2. The rightmost node is first.',
      ],
      explanation:
        'The walk visits 4, 3, 5, 1, 2. The first visit is the head, and the tail does not point back.',
    },
    invariant: {
      title: '4 has no previous node',
      objective: 'Say what the first visit stores.',
      prompt:
        'Convert Binary Tree to Doubly Linked List, just after the first visit in [1, 3, 2, 4, 5]: what must stay true?',
      correct: 'The head is 4. It has no previous node.',
      distractors: [
        'Convert Binary Tree to Doubly Linked List has already linked 4 to 3.',
        'Convert Binary Tree to Doubly Linked List set the head to 1.',
        'Convert Binary Tree to Doubly Linked List set 4.Prev = 2.',
      ],
      explanation:
        '4 is the leftmost node. Nothing has been visited before it, so its previous pointer stays nil.',
    },
    move: {
      title: 'Link 4 to 3',
      objective: 'Recall the first link.',
      prompt:
        'Convert Binary Tree to Doubly Linked List: [1, 3, 2, 4, 5], and the head is 4. What is next?',
      correct: 'Visit 3. Link 4.Next = 3 and 3.Prev = 4.',
      distractors: [
        'Convert Binary Tree to Doubly Linked List visits 1 next, because 1 is the parent.',
        'Convert Binary Tree to Doubly Linked List visits 5 next.',
        'Convert Binary Tree to Doubly Linked List sets 2.Next = 4 before visiting 3.',
      ],
      explanation:
        'After the left child, the node is copied, then the right subtree. 3 is the next in-order visit.',
    },
    guardrail: {
      title: 'Visit order is not sorted order',
      objective: 'Catch a sort of the values.',
      prompt:
        'Convert Binary Tree to Doubly Linked List: the tree is [7, 9, 4, 2, null, 8]. What must you check?',
      correct: 'The list is 2 ↔ 9 ↔ 7 ↔ 8 ↔ 4. Sorting the values into 2 ↔ 4 ↔ 7 ↔ 8 ↔ 9 is wrong.',
      distractors: [
        'Convert Binary Tree to Doubly Linked List returns 2 ↔ 4 ↔ 7 ↔ 8 ↔ 9. The list must be sorted.',
        'Convert Binary Tree to Doubly Linked List returns 7 ↔ 9 ↔ 4 ↔ 2 ↔ 8. Level order is the list order.',
        'Convert Binary Tree to Doubly Linked List returns head 7. A tree that is not sorted has no in-order walk.',
      ],
      explanation:
        'The order is left, node, right. 9 is visited after its left child 2 and before the root 7.',
    },
    proof: {
      title: 'Prove Convert Binary Tree to Doubly Linked List',
      objective: 'Justify why the walk finishes.',
      prompt:
        'What proves Convert Binary Tree to Doubly Linked List terminates with the head or null?',
      correct: 'Each node is copied once, so it terminates. Complexity: O(n) time and O(h) space.',
      distractors: [
        'Convert Binary Tree to Doubly Linked List sorts the values first, so the time is O(n log n).',
        'Convert Binary Tree to Doubly Linked List stores a copy of every path, so the extra space is O(n²).',
        'Convert Binary Tree to Doubly Linked List can return the root when the tree is empty.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DECIMAL_TO_BASE_TRAINING: ProblemDojoTrainingModel = {
  family: 'math',
  pattern: 'Base conversion repeated divmod',
  statement:
    'Take the remainder, then divide by the base. The remainders come out least-significant first, so reverse them. Zero returns "0". A negative value converts its absolute value and keeps the sign.',
  scenario: 'Convert Decimal to Base N visible case: 45 in base 16 is "2D".',
  invariant: 'The first remainder of 45 in base 16 is 13, the digit D. The quotient left is 2.',
  nextMove: 'Divide 2 by 16. The remainder is 2. Reverse D then 2 into "2D".',
  guardrail:
    'For -45 in base 16, a direct remainder is -13, which is not a digit. Convert 45, reverse to "2D", then prefix the sign: "-2D".',
  proof:
    'Each division shrinks the value, so it terminates. Complexity: O(log n) time and O(log n) space.',
  complexity: { time: 'O(log n)', space: 'O(log n)' },
  gates: {
    recognize: {
      title: '45 in base 16 is "2D"',
      objective: 'Read the reversed digits.',
      prompt: 'Convert Decimal to Base N: the value is 45 and the base is 16. Which pattern fits?',
      correct: 'Return "2D". The remainders are 13 then 2, and 13 is the digit D.',
      distractors: [
        'Convert Decimal to Base N returns "D2". The first remainder is already the leading digit.',
        'Convert Decimal to Base N returns "45". The base does not change a two-digit value.',
        'Convert Decimal to Base N returns "2". Only the quotient is kept.',
      ],
      explanation:
        '45 divided by 16 is 2 remainder 13. 2 divided by 16 is 0 remainder 2. Reversing D, 2 gives "2D".',
    },
    invariant: {
      title: 'The first remainder is D',
      objective: 'Say what the first division stores.',
      prompt:
        'Convert Decimal to Base N, just after the first division of 45 by 16: what must stay true?',
      correct: 'The stored remainder is 13, the digit D. The value left to divide is 2.',
      distractors: [
        'Convert Decimal to Base N has already produced "2D".',
        'Convert Decimal to Base N stored 2 as the first digit and discarded 13.',
        'Convert Decimal to Base N stored 45, because the base is larger than 10.',
      ],
      explanation: 'Remainders are collected before the quotient is divided again. 13 maps to D.',
    },
    move: {
      title: 'Reverse D and 2',
      objective: 'Recall the second digit and the flip.',
      prompt: 'Convert Decimal to Base N: 45 in base 16 has stored D, and 2 remains. What is next?',
      correct: 'The next remainder is 2. Reverse D then 2 into "2D".',
      distractors: [
        'Convert Decimal to Base N stops. D is the whole answer.',
        'Convert Decimal to Base N writes "D2" and does not reverse.',
        'Convert Decimal to Base N divides 13 by 16 next.',
      ],
      explanation:
        'The least-significant digit comes out first. The final join reads the remainders from last to first.',
    },
    guardrail: {
      title: 'Negatives use the absolute value',
      objective: 'Catch a negative remainder.',
      prompt:
        'Convert Decimal to Base N: the value is -45 and the base is 16. What must you check?',
      correct: 'Convert 45, which is "2D", then prefix the sign. A direct remainder of -45 is -13.',
      distractors: [
        'Convert Decimal to Base N returns "2D". The sign is dropped.',
        'Convert Decimal to Base N uses remainder -13 as a digit index.',
        'Convert Decimal to Base N returns "0". A negative value has no base-16 form.',
      ],
      explanation:
        'Digit indexes are 0 through 15. The sign is attached after the absolute value is converted.',
    },
    proof: {
      title: 'Prove Convert Decimal to Base N',
      objective: 'Justify why the division finishes.',
      prompt: 'What proves Convert Decimal to Base N terminates with the digits?',
      correct:
        'Each division shrinks the value, so it terminates. Complexity: O(log n) time and O(log n) space.',
      distractors: [
        'Convert Decimal to Base N subtracts the base once per unit, so the time is O(n).',
        'Convert Decimal to Base N stores only the latest remainder, so the extra space is O(1).',
        'Convert Decimal to Base N can return an empty result when the value is 0.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ROMAN_NUMERAL_TRAINING: ProblemDojoTrainingModel = {
  family: 'greedy',
  pattern: 'Greedy roman numeral',
  statement:
    'Walk the values from 1000 down through the subtractive pairs to 1. Append a symbol while it still fits. 4, 9, 40, 90, 400, and 900 are pairs, not repeated smaller symbols.',
  scenario: 'Convert Integer to Roman Numeral visible case: 1994 is "MCMXCIV".',
  invariant: 'After one M, 994 remains. 1000 no longer fits.',
  nextMove: '900 fits. Append CM and leave 94. Then XC leaves 4, and IV finishes it.',
  guardrail: '3449 is "MMMCDXLIX". 400 is CD, not CCCC. 40 is XL, not XXXX. 9 is IX, not VIIII.',
  proof: 'The value table is fixed, so it terminates. Complexity: O(1) time and O(1) space.',
  complexity: { time: 'O(1)', space: 'O(1)' },
  gates: {
    recognize: {
      title: '1994 is MCMXCIV',
      objective: 'Read the greedy symbols.',
      prompt: 'Convert Integer to Roman Numeral: the number is 1994. Which pattern fits?',
      correct: 'Return "MCMXCIV". M, then CM for 900, XC for 90, and IV for 4.',
      distractors: [
        'Convert Integer to Roman Numeral returns "MDCCCCLXXXXIIII". Each place is repeated ones.',
        'Convert Integer to Roman Numeral returns "MCMXCIVI". The final 4 is IV plus another I.',
        'Convert Integer to Roman Numeral returns "MIM". 999 is written by subtracting 1 from 1000.',
      ],
      explanation: '1000 leaves 994. 900 leaves 94. 90 leaves 4. 4 is the pair IV.',
    },
    invariant: {
      title: '994 remains after M',
      objective: 'Say what the first symbol leaves.',
      prompt:
        'Convert Integer to Roman Numeral, just after the first M of 1994: what must stay true?',
      correct: '994 remains. 1000 no longer fits, so the next candidate is 900.',
      distractors: [
        'Convert Integer to Roman Numeral appends M again. 994 is still close to 1000.',
        'Convert Integer to Roman Numeral has finished. One M covers 1994.',
        'Convert Integer to Roman Numeral jumps to I. Only the thousands place was handled.',
      ],
      explanation:
        'A symbol is repeated only while the remainder is at least its value. 994 is below 1000 and at least 900.',
    },
    move: {
      title: 'CM, then XC, then IV',
      objective: 'Recall the three pairs.',
      prompt:
        'Convert Integer to Roman Numeral: 1994 has emitted M, and 994 remains. What is next?',
      correct: 'Append CM and leave 94. Then XC leaves 4, and IV finishes it.',
      distractors: [
        'Convert Integer to Roman Numeral appends DCCCC for 900.',
        'Convert Integer to Roman Numeral appends C for 100 and leaves the 94 untouched.',
        'Convert Integer to Roman Numeral appends MIM for the 999 that remains.',
      ],
      explanation:
        '900, 90, and 4 are entries in the value table. They are taken before the smaller plain symbols.',
    },
    guardrail: {
      title: '400, 40, and 9 are pairs',
      objective: 'Catch repeated symbols.',
      prompt: 'Convert Integer to Roman Numeral: the number is 3449. What must you check?',
      correct: 'Return "MMMCDXLIX". 400 is CD, 40 is XL, and 9 is IX.',
      distractors: [
        'Convert Integer to Roman Numeral returns "MMMCCCCXXXXVIIII". Four copies are allowed.',
        'Convert Integer to Roman Numeral returns "MMMDXLIX". 400 is D minus C written as DC.',
        'Convert Integer to Roman Numeral returns "MMMCDLIX". 40 is L minus X written as LX.',
      ],
      explanation: 'M is emitted three times. The leftover 449 uses the pairs 400, 40, and 9.',
    },
    proof: {
      title: 'Prove Convert Integer to Roman Numeral',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Convert Integer to Roman Numeral terminates with the numeral?',
      correct: 'The value table is fixed, so it terminates. Complexity: O(1) time and O(1) space.',
      distractors: [
        'Convert Integer to Roman Numeral scans a symbol once per unit, so the time is O(n).',
        'Convert Integer to Roman Numeral stores a choice for every value up to n, so the extra space is O(n).',
        'Convert Integer to Roman Numeral can emit IIII for 4.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const SORTED_ARRAY_BST_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'Mid divide BST',
  statement:
    'The array is already sorted. The middle index of a range is that subtree root. Recurse on the values before it and the values after it. An empty range is null.',
  scenario:
    'Convert Sorted Array to BST visible case: [-10,-3,0,5,9] returns [0,-10,5,null,-3,null,9].',
  invariant:
    '0 sits at index 2. The left range is indices 0 through 1. The right range is indices 3 through 4.',
  nextMove:
    'The left range middle is index 0, so -10 is the left child. Index 1 is -3, its right child.',
  guardrail:
    '[1,2,3,4,5,6,7] returns [4,2,6,1,3,5,7]. Taking the first value as the root builds a right spine.',
  proof:
    'Every index is placed once and an empty range returns, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Root is the middle 0',
      objective: 'Read the floor middle of the full array.',
      prompt: 'Convert Sorted Array to BST: the array is [-10,-3,0,5,9]. Which pattern fits?',
      correct: 'Return [0,-10,5,null,-3,null,9]. Index 2 is the root.',
      distractors: [
        'Convert Sorted Array to BST returns [-10,-3,0,5,9]. The first value is the root.',
        'Convert Sorted Array to BST returns [9,5,0,-3,-10]. The last value is the root.',
        'Convert Sorted Array to BST returns [-3,-10,0,null,null,5,9]. Index 1 is the root.',
      ],
      explanation: 'The range is indices 0 through 4. The middle index is 2, so 0 is the root.',
    },
    invariant: {
      title: 'Halves sit on either side of 0',
      objective: 'Say which indices remain after the root.',
      prompt: 'Convert Sorted Array to BST, just after placing 0: what must stay true?',
      correct: 'The left range is indices 0 through 1. The right range is indices 3 through 4.',
      distractors: [
        'Convert Sorted Array to BST still includes index 2 in the left range.',
        'Convert Sorted Array to BST starts the right range at index 2.',
        'Convert Sorted Array to BST is finished. Only the root was required.',
      ],
      explanation:
        'The root index is excluded from both child ranges. Values before it are smaller.',
    },
    move: {
      title: '-10 then -3',
      objective: 'Recall the left half.',
      prompt:
        'Convert Sorted Array to BST: 0 is placed, and the left range is indices 0 through 1. What is next?',
      correct: 'Place -10 from index 0. Index 1 is -3, its right child.',
      distractors: [
        'Convert Sorted Array to BST places -3 as the left child and leaves -10 unused.',
        'Convert Sorted Array to BST places both -10 and -3 as children of 0.',
        'Convert Sorted Array to BST places 5 before finishing the left range.',
      ],
      explanation:
        'The middle of indices 0 and 1 is index 0. The only remaining index is 1, on the right of -10.',
    },
    guardrail: {
      title: '1 through 7 is a perfect tree',
      objective: 'Catch a right spine.',
      prompt: 'Convert Sorted Array to BST: the array is [1,2,3,4,5,6,7]. What must you check?',
      correct: 'Return [4,2,6,1,3,5,7]. The middle of the full array is 4.',
      distractors: [
        'Convert Sorted Array to BST returns [1,null,2,null,3,null,4,null,5,null,6,null,7]. Insert values in order.',
        'Convert Sorted Array to BST returns [1,2,3,4,5,6,7]. The array order is already the level order.',
        'Convert Sorted Array to BST returns [7,6,5,4,3,2,1]. The last value is the root.',
      ],
      explanation: 'Index 3 is 4. Its left half is 1, 2, 3 and its right half is 5, 6, 7.',
    },
    proof: {
      title: 'Prove Convert Sorted Array to BST',
      objective: 'Justify why the build finishes.',
      prompt: 'What proves Convert Sorted Array to BST terminates with a balanced tree?',
      correct:
        'Every index is placed once and an empty range returns, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Convert Sorted Array to BST only walks the height, so the time is O(log n).',
        'Convert Sorted Array to BST stores nothing beyond the root, so the extra space is O(1).',
        'Convert Sorted Array to BST can leave a range unvisited when the middle is even.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const SORTED_LIST_BST_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'Inorder simulation',
  statement:
    'Count the nodes, then build each range in order. Build the left half first so the cursor lands on the middle value, take that node as the root, then build the right half. An empty list is null.',
  scenario:
    'Convert Sorted Linked List to BST visible case: 1→2→3→4→5→6→7 returns [4,2,6,1,3,5,7].',
  invariant: 'Before 4 is taken, the cursor has already placed 1, 2, and 3.',
  nextMove:
    'The left range takes 1 as a leaf, then 2, then 3 as the right child of 2. The cursor is then on 4.',
  guardrail:
    'Taking the head as the root first makes 1 the root and a right spine. An empty list returns null.',
  proof:
    'Every node is taken once and an empty range returns, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: '4 is the root',
      objective: 'Read the inorder build of 1 through 7.',
      prompt: 'Convert Sorted Linked List to BST: the list is 1→2→3→4→5→6→7. Which pattern fits?',
      correct: 'Return [4,2,6,1,3,5,7]. The left half is consumed before 4 is taken.',
      distractors: [
        'Convert Sorted Linked List to BST returns [1,null,2,null,3,null,4,null,5,null,6,null,7]. The head is the root.',
        'Convert Sorted Linked List to BST returns [7,6,5,4,3,2,1]. The tail is the root.',
        'Convert Sorted Linked List to BST returns [1,2,3,4,5,6,7]. List order is already the level order.',
      ],
      explanation:
        'The range middle is index 3. Building the left half first places 1, 2, and 3, so the cursor is on 4.',
    },
    invariant: {
      title: '1, 2, and 3 are already placed',
      objective: 'Say what the cursor has consumed before the root.',
      prompt: 'Convert Sorted Linked List to BST, just before 4 is taken: what must stay true?',
      correct: '1, 2, and 3 are already placed. The cursor is on 4.',
      distractors: [
        'Convert Sorted Linked List to BST still has the cursor on 1. The root is chosen first.',
        'Convert Sorted Linked List to BST has already placed 5, 6, and 7.',
        'Convert Sorted Linked List to BST is finished. 4 was never a node.',
      ],
      explanation:
        'The left half of a 7-node list is three nodes. They are taken before the middle value.',
    },
    move: {
      title: 'Leaf 1, then 2, then 3',
      objective: 'Recall the left half.',
      prompt:
        'Convert Sorted Linked List to BST: the left range is the first three nodes. What is next?',
      correct: 'Take 1 as a leaf, then 2, then 3 as the right child of 2.',
      distractors: [
        'Convert Sorted Linked List to BST takes 2 before 1. The middle of the half is chosen first.',
        'Convert Sorted Linked List to BST takes 4 before any left node.',
        'Convert Sorted Linked List to BST takes 1, 2, and 3 as three children of 4.',
      ],
      explanation:
        'The left range is indices 0 through 2. Its own left half is the single node 1, then 2, then 3.',
    },
    guardrail: {
      title: 'The head is not the root',
      objective: 'Catch a right spine.',
      prompt: 'Convert Sorted Linked List to BST: the list is 1→2→3→4→5→6→7. What must you check?',
      correct:
        'Do not take 1 as the root. The left half must be built before the middle node is taken.',
      distractors: [
        'Convert Sorted Linked List to BST should take the head immediately. A list has no middle index.',
        'Convert Sorted Linked List to BST should build the right half first so 7 becomes the root.',
        'Convert Sorted Linked List to BST should return null for a non-empty list.',
      ],
      explanation:
        'The cursor only reaches 4 after 1, 2, and 3 have been placed. An empty list is the case that returns null.',
    },
    proof: {
      title: 'Prove Convert Sorted Linked List to BST',
      objective: 'Justify why the build finishes.',
      prompt: 'What proves Convert Sorted Linked List to BST terminates with a balanced tree?',
      correct:
        'Every node is taken once and an empty range returns, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Convert Sorted Linked List to BST only walks the height, so the time is O(log n).',
        'Convert Sorted Linked List to BST stores nothing beyond the cursor, so the extra space is O(1).',
        'Convert Sorted Linked List to BST can skip a node when the list has no random access.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ATOI_TRAINING: ProblemDojoTrainingModel = {
  family: 'string',
  pattern: 'atoi parse with overflow guard',
  statement:
    'Skip leading spaces, read one sign, then digits. Stop at the first non-digit. A leading zero is still a digit. Clamp when the next digit would pass the signed limits.',
  scenario: 'Convert String to Integer visible case: "   -042" returns -42.',
  invariant:
    'Three spaces are skipped and the sign is negative. The accumulator is still 0, and the next character is 0.',
  nextMove: 'Fold 0, then 4, then 2. Apply the sign. The answer is -42.',
  guardrail:
    '"91283472332" clamps to 2147483647. "-91283472332" clamps to -2147483648. "words and 987" returns 0.',
  proof:
    'Each character is visited at most once, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: '"   -042" is -42',
      objective: 'Read spaces, sign, and digits.',
      prompt: 'Convert String to Integer: the text is "   -042". Which pattern fits?',
      correct: 'Return -42. Skip three spaces, read the minus, then fold 0, 4, and 2.',
      distractors: [
        'Convert String to Integer returns 42. The minus is only punctuation.',
        'Convert String to Integer returns 0. A leading zero ends the number.',
        'Convert String to Integer returns -34. A leading zero is an octal prefix.',
      ],
      explanation:
        'Spaces and one sign come first. Digits include the zero. The sign is applied at the end.',
    },
    invariant: {
      title: 'Sign is set, accumulator is 0',
      objective: 'Say what remains after the minus.',
      prompt: 'Convert String to Integer, just after the minus in "   -042": what must stay true?',
      correct: 'The sign is negative and the accumulator is 0. The next character is the digit 0.',
      distractors: [
        'Convert String to Integer has already returned -42. The sign finishes the parse.',
        'Convert String to Integer dropped the spaces, so the minus was never read.',
        'Convert String to Integer stored 0 as the final answer. A zero digit ends the scan.',
      ],
      explanation:
        'The sign is recorded before any digit. The accumulator stays 0 until a digit is folded in.',
    },
    move: {
      title: 'Fold 0, 4, and 2',
      objective: 'Recall the digit loop.',
      prompt:
        'Convert String to Integer: "   -042" has a negative sign and the next character is 0. What is next?',
      correct: 'Fold 0, then 4, then 2, and apply the sign. The answer is -42.',
      distractors: [
        'Convert String to Integer stops on the zero and returns 0.',
        'Convert String to Integer skips the zero and returns -4.',
        'Convert String to Integer folds 4 and 2 but drops the sign, returning 42.',
      ],
      explanation:
        'Each digit does accumulator * 10 + digit. Zero is a digit, and the sign is applied after the digits end.',
    },
    guardrail: {
      title: 'Clamp both directions',
      objective: 'Catch overflow and a letter start.',
      prompt: 'Convert String to Integer: the text is "91283472332". What must you check?',
      correct:
        'Clamp to 2147483647. The negative twin "-91283472332" clamps to -2147483648. "words and 987" returns 0.',
      distractors: [
        'Convert String to Integer wraps past the limit and keeps reading every digit.',
        'Convert String to Integer clamps only positive overflow, so "-91283472332" stays exact.',
        'Convert String to Integer reads the 987 in "words and 987".',
      ],
      explanation:
        'The guard fires before the next digit is folded. A letter before any digit means no number was read.',
    },
    proof: {
      title: 'Prove Convert String to Integer',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Convert String to Integer terminates with a clamped value?',
      correct:
        'Each character is visited at most once, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Convert String to Integer retries the whole text after every digit, so the time is O(n^2).',
        'Convert String to Integer stores every prefix, so the extra space is O(n).',
        'Convert String to Integer can scan forever when the text is only spaces.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const COPY_RANDOM_TRAINING: ProblemDojoTrainingModel = {
  family: 'linked-list',
  pattern: 'Interweave (3-pass, no map)',
  statement:
    'Insert each clone immediately after its original. Point a clone random at the clone that follows the original random target. Then unzip the two lists. A null random stays null.',
  scenario:
    'Copy List With Random Pointer visible case: [1,2], both randoms aimed at the second node, returns a copy [1,2] whose randoms both aim at the copy of 2.',
  invariant:
    "After the weave the chain is 1, 1', 2, 2'. Each clone sits one step after its original.",
  nextMove:
    "1.Random is original 2, so 1'.Random is 2'. 2.Random is original 2, so 2'.Random is 2' itself.",
  guardrail:
    '[4,4] with crossing randoms stays two nodes. A map keyed by value would merge them. A clone random must not point at an original node.',
  proof:
    'Each node is visited a fixed number of times, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Both copies aim at 2',
      objective: 'Read the woven copy of [1,2].',
      prompt:
        'Copy List With Random Pointer: values [1,2], and both randoms aim at the second node. Which pattern fits?',
      correct: 'Return a copy [1, 2]. Both randoms aim at the copy of 2, not the original 2.',
      distractors: [
        'Copy List With Random Pointer returns [1, 2] whose randoms still aim at the original 2.',
        'Copy List With Random Pointer returns one node. Both values are copied into the same cell.',
        'Copy List With Random Pointer returns [2, 1]. The random targets become the new order.',
      ],
      explanation:
        "The weave is 1, 1', 2, 2'. Each clone random steps one past the original target, which is 2'.",
    },
    invariant: {
      title: 'Clones sit one step after',
      objective: 'Say what the first pass leaves.',
      prompt: 'Copy List With Random Pointer, just after weaving [1,2]: what must stay true?',
      correct: "The chain is 1, 1', 2, 2'. The copy of a node is the next cell.",
      distractors: [
        'Copy List With Random Pointer has already unzipped. The copies form their own list.',
        'Copy List With Random Pointer stored the copies in a side table. The original chain is unchanged.',
        "Copy List With Random Pointer appended both copies at the end: 1, 2, 1', 2'.",
      ],
      explanation:
        'Pass 1 inserts each clone immediately after its original, before any random is copied.',
    },
    move: {
      title: "1' and 2' both aim at 2'",
      objective: 'Recall the random step.',
      prompt:
        "Copy List With Random Pointer: the chain is 1, 1', 2, 2', and both original randoms aim at 2. What is next?",
      correct: "Set 1'.Random to 2', and set 2'.Random to 2' itself.",
      distractors: [
        "Copy List With Random Pointer sets 1'.Random to the original 2.",
        "Copy List With Random Pointer sets 1'.Random to 1'. A random always points at its own clone.",
        'Copy List With Random Pointer leaves both clone randoms null until the lists are unzipped.',
      ],
      explanation:
        "The copy of a random target is the cell immediately after that original. 2 sits just before 2'.",
    },
    guardrail: {
      title: 'Two 4s stay two nodes',
      objective: 'Catch a value-keyed map.',
      prompt:
        'Copy List With Random Pointer: values [4,4], and the randoms cross. What must you check?',
      correct:
        'Keep two nodes. The first copy aims at the second copy, and the second copy aims at the first.',
      distractors: [
        'Copy List With Random Pointer merges the two 4s into one node because the values match.',
        'Copy List With Random Pointer points each copy random at an original 4.',
        'Copy List With Random Pointer drops the second 4. Equal values are duplicates.',
      ],
      explanation:
        'Identity is the node, not the value. Crossing randoms still refer to two different copies.',
    },
    proof: {
      title: 'Prove Copy List With Random Pointer',
      objective: 'Justify why the three passes finish.',
      prompt: 'What proves Copy List With Random Pointer terminates with a detached copy?',
      correct:
        'Each node is visited a fixed number of times, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Copy List With Random Pointer searches the list for every random target, so the time is O(n^2).',
        'Copy List With Random Pointer stores a side table of every node, so the extra space is O(n).',
        'Copy List With Random Pointer can loop forever when a random points at its own node.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const GOOD_NODES_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'DFS with max tracking',
  statement:
    'A node is good when its value is at least every value already on the path from the root. Carry that path maximum down. A tie counts. The root is always good.',
  scenario:
    'Count Good Nodes in Binary Tree visible case: [3,1,4,3,null,1,5] has 4 good nodes: the root 3, the left leaf 3, the node 4, and the node 5.',
  invariant:
    'On the path through the left child 1, the maximum is still 3. The node 1 itself is not good.',
  nextMove:
    'The left leaf 3 ties 3, so it counts. The right child 4 raises the maximum to 4, and 5 counts. The 1 under 4 does not.',
  guardrail:
    '[-1,5,-1,null,null,4] has 4 good nodes. Seeding the maximum at 0 drops the root. Letting 5 leak into the right arm drops the right -1 and the 4.',
  proof:
    'Each node is visited once and a missing child returns, so it terminates. Complexity: O(n) time and O(h) space.',
  complexity: { time: 'O(n)', space: 'O(h)' },
  gates: {
    recognize: {
      title: 'Four nodes count',
      objective: 'Read the path maximum on the sample tree.',
      prompt:
        'Count Good Nodes in Binary Tree: the tree is [3,1,4,3,null,1,5]. Which pattern fits?',
      correct: 'Return 4. The root 3, the left leaf 3, the node 4, and the node 5.',
      distractors: [
        'Count Good Nodes in Binary Tree returns 3. A tie with an ancestor does not count.',
        'Count Good Nodes in Binary Tree returns 6. Every non-null node is good.',
        'Count Good Nodes in Binary Tree returns 1. Only the root can be good.',
      ],
      explanation:
        'The left child 1 loses to 3. Its child 3 ties the path maximum. On the right, 4 and then 5 each raise it.',
    },
    invariant: {
      title: '1 does not lower the maximum',
      objective: 'Say what the left child leaves behind.',
      prompt:
        'Count Good Nodes in Binary Tree, just after visiting the left child 1: what must stay true?',
      correct: 'The path maximum is still 3. The node 1 is not good.',
      distractors: [
        'Count Good Nodes in Binary Tree lowers the maximum to 1. Children should see the latest value.',
        'Count Good Nodes in Binary Tree counts 1. Every visited node is good.',
        'Count Good Nodes in Binary Tree is finished. The left child ends the walk.',
      ],
      explanation:
        'A smaller node does not change the maximum carried to its children. The leaf 3 is still compared with 3.',
    },
    move: {
      title: 'Leaf 3, then 4, then 5',
      objective: 'Recall the rest of the walk.',
      prompt:
        'Count Good Nodes in Binary Tree: the root 3 is good, and the left child 1 is not. What is next?',
      correct: 'Count the left leaf 3. Then count 4, skip the 1 beneath it, and count 5.',
      distractors: [
        'Count Good Nodes in Binary Tree skips the left leaf. It equals an ancestor.',
        'Count Good Nodes in Binary Tree counts the 1 under 4. It is larger than the root.',
        'Count Good Nodes in Binary Tree counts only 4. A right child replaces the whole count.',
      ],
      explanation:
        'The leaf ties 3. The node 4 becomes the new maximum, so 5 counts and the 1 under 4 does not.',
    },
    guardrail: {
      title: 'Negatives and a tie',
      objective: 'Catch a zero seed and a leaked maximum.',
      prompt:
        'Count Good Nodes in Binary Tree: the tree is [-1,5,-1,null,null,4]. What must you check?',
      correct: 'Return 4. The root -1, the 5, the right -1, and the 4 all count.',
      distractors: [
        'Count Good Nodes in Binary Tree returns 2. The maximum starts at 0, so -1 is never good.',
        'Count Good Nodes in Binary Tree returns 2. The 5 stays in the maximum when the walk enters the right arm.',
        'Count Good Nodes in Binary Tree returns 3. A tie with the root does not count.',
      ],
      explanation:
        'Each arm gets the maximum of its own path. The right -1 ties the root, and 4 is compared with -1, not with 5.',
    },
    proof: {
      title: 'Prove Count Good Nodes in Binary Tree',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Count Good Nodes in Binary Tree terminates with the count?',
      correct:
        'Each node is visited once and a missing child returns, so it terminates. Complexity: O(n) time and O(h) space.',
      distractors: [
        'Count Good Nodes in Binary Tree rescans the path at every node, so the time is O(n^2).',
        'Count Good Nodes in Binary Tree stores a maximum for every node, so the extra space is O(n).',
        'Count Good Nodes in Binary Tree can skip a node when its value is negative.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const COUNT_INTERVALS_TRAINING: ProblemDojoTrainingModel = {
  family: 'interval',
  pattern: 'Sort + merge coverage',
  statement:
    'Sort by start. Extend a group while the next start is at most one past its end. Add end - start + 1 once per group. A span nested inside the group does not add again.',
  scenario: 'Count Intervals Range visible case: [1,3] [2,6] [8,10] [9,11] covers 10 integers.',
  invariant:
    'After [1,3] absorbs [2,6], the group is [1,6]. [8,10] starts at 8, past 7, so it opens a new group.',
  nextMove: '[1,6] adds 6. [8,10] absorbs [9,11] into [8,11], which adds 4. The total is 10.',
  guardrail:
    '[5,5] [1,6] [2,3] [10,12] covers 9. Sorted, [2,3] and [5,5] sit inside [1,6], then [10,12] adds 3. Adding every interval separately gives 12.',
  proof:
    'The sort orders every start and each interval is absorbed once, so it terminates. Complexity: O(n log n) time and O(n) space.',
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Two groups cover 10',
      objective: 'Read the merged spans.',
      prompt:
        'Count Intervals Range: the intervals are [1,3] [2,6] [8,10] [9,11]. Which pattern fits?',
      correct: 'Return 10. [1,3] and [2,6] become [1,6], then [8,10] and [9,11] become [8,11].',
      distractors: [
        'Count Intervals Range returns 14. Each interval length is added, including the overlap.',
        'Count Intervals Range returns 4. Only the gaps between intervals are counted.',
        'Count Intervals Range returns 11. The covered set runs from 1 through 11 with no gap.',
      ],
      explanation:
        '[1,6] covers 6 integers and [8,11] covers 4. The integer 7 is the gap between them.',
    },
    invariant: {
      title: '8 does not join [1,6]',
      objective: 'Say where the first group stops.',
      prompt: 'Count Intervals Range, just after [2,6] joins [1,3]: what must stay true?',
      correct: 'The group is [1,6]. [8,10] starts at 8, which is past 7, so it is not absorbed.',
      distractors: [
        'Count Intervals Range extends the group through 11. Later intervals always join.',
        'Count Intervals Range keeps [1,3] separate. [2,6] only overlaps, so it is a new group.',
        'Count Intervals Range has finished. Two intervals are the whole input.',
      ],
      explanation:
        'A neighbor joins only when its start is at most one past the running end. 8 is two past 6.',
    },
    move: {
      title: 'Add 6, then 4',
      objective: 'Recall both group sizes.',
      prompt:
        'Count Intervals Range: the first group is [1,6], and [8,10] [9,11] remain. What is next?',
      correct: 'Add 6 for [1,6]. Absorb [9,11] into [8,11] and add 4. The total is 10.',
      distractors: [
        'Count Intervals Range adds 6, then adds 3 and 3 for the last two intervals.',
        'Count Intervals Range adds 6 only. A later overlap is discarded.',
        'Count Intervals Range adds 4 for [8,11] and forgets the first group.',
      ],
      explanation:
        'Each finished group contributes end - start + 1 once. [9,11] extends 10 to 11 before that addition.',
    },
    guardrail: {
      title: 'Nested spans add nothing',
      objective: 'Catch an unsorted or unmerged sum.',
      prompt:
        'Count Intervals Range: the intervals are [5,5] [1,6] [2,3] [10,12]. What must you check?',
      correct: 'Return 9. After sorting, [2,3] and [5,5] sit inside [1,6], and [10,12] adds 3.',
      distractors: [
        'Count Intervals Range returns 12. Every interval length is added, including the nested ones.',
        'Count Intervals Range returns 5. The scan opens on [5,5] and never moves the start back to 1.',
        'Count Intervals Range returns 6. [10,12] is discarded because it comes after a nested span.',
      ],
      explanation:
        'Sort by start first. A span that ends inside the open group does not extend it and is not counted twice.',
    },
    proof: {
      title: 'Prove Count Intervals Range',
      objective: 'Justify why the sweep finishes.',
      prompt: 'What proves Count Intervals Range terminates with the covered count?',
      correct:
        'The sort orders every start and each interval is absorbed once, so it terminates. Complexity: O(n log n) time and O(n) space.',
      distractors: [
        'Count Intervals Range only scans once, so the time is O(n).',
        'Count Intervals Range stores nothing beyond two indices, so the extra space is O(1).',
        'Count Intervals Range can revisit a nested span forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const COUNT_BITS_TRAINING: ProblemDojoTrainingModel = {
  family: 'bit-manipulation',
  pattern: 'Brian Kernighan bit count',
  statement:
    'While n is not 0, replace n with n & (n - 1). That clears the lowest 1, so each pass counts one. Zero returns 0. A negative value is its 64-bit pattern, so -1 counts 64.',
  scenario: 'Count Set Bits in Number visible case: 13 is 1101 and the count is 3.',
  invariant: 'After the first clear, n is 12 (1100) and the count is 1. Two 1s remain.',
  nextMove: '12 & 11 is 8. Then 8 & 7 is 0. The count ends at 3.',
  guardrail:
    '-1 counts 64. Shifting a negative value right fills ones and never reaches 0. Zero returns 0.',
  proof:
    'Each pass clears one 1 and n reaches 0, so it terminates. Complexity: O(bits set) time and O(1) space.',
  complexity: { time: 'O(bits set)', space: 'O(1)' },
  gates: {
    recognize: {
      title: '13 has three 1s',
      objective: 'Read the clears on 1101.',
      prompt: 'Count Set Bits in Number: the value is 13 (1101). Which pattern fits?',
      correct: 'Return 3. 1101 clears as 13 to 12, 12 to 8, and 8 to 0.',
      distractors: [
        'Count Set Bits in Number returns 4. Every column of 1101 is counted, including the zero.',
        'Count Set Bits in Number returns 1. Only the lowest 1 is counted.',
        'Count Set Bits in Number returns 13. The value itself is the count.',
      ],
      explanation: '1101 has ones in three columns. Each n & (n - 1) removes exactly one of them.',
    },
    invariant: {
      title: '12 remains after one clear',
      objective: 'Say what the first pass leaves.',
      prompt: 'Count Set Bits in Number, just after the first clear of 13: what must stay true?',
      correct: 'n is 12 (1100) and the count is 1. The lowest 1 is gone.',
      distractors: [
        'Count Set Bits in Number sets n to 0. One clear removes every 1.',
        'Count Set Bits in Number sets n to 6. The value is halved.',
        'Count Set Bits in Number leaves n at 13. The count is the only thing that changes.',
      ],
      explanation:
        '13 & 12 clears the ones column and leaves 1100. The other two ones are still set.',
    },
    move: {
      title: '12 then 8 then 0',
      objective: 'Recall the remaining clears.',
      prompt: 'Count Set Bits in Number: 13 has become 12, and the count is 1. What is next?',
      correct: '12 & 11 is 8, then 8 & 7 is 0. The count ends at 3.',
      distractors: [
        'Count Set Bits in Number shifts 12 right to 6, then to 3.',
        'Count Set Bits in Number stops at 12. A multiple of 4 has no more ones.',
        'Count Set Bits in Number clears both remaining ones in one pass, so the count ends at 2.',
      ],
      explanation: '12 is 1100 and 8 is 1000. The third pass clears the last 1.',
    },
    guardrail: {
      title: '-1 is 64 ones',
      objective: 'Catch a shift that never ends.',
      prompt: 'Count Set Bits in Number: the value is -1. What must you check?',
      correct: 'Return 64. Each pass clears one of the 64 ones, and then n is 0.',
      distractors: [
        'Count Set Bits in Number returns 1. A negative value has a single sign flag.',
        'Count Set Bits in Number never returns. Shifting -1 right keeps filling ones.',
        'Count Set Bits in Number returns 0. A negative value has no ones.',
      ],
      explanation:
        'n & (n - 1) still clears one 1 in the 64-column pattern. A signed right shift of -1 stays -1.',
    },
    proof: {
      title: 'Prove Count Set Bits in Number',
      objective: 'Justify why the loop finishes.',
      prompt: 'What proves Count Set Bits in Number terminates with the count?',
      correct:
        'Each pass clears one 1 and n reaches 0, so it terminates. Complexity: O(bits set) time and O(1) space.',
      distractors: [
        'Count Set Bits in Number scans all 64 columns, so the time is O(1) for every input.',
        'Count Set Bits in Number stores the pattern, so the extra space is O(bits set).',
        'Count Set Bits in Number can loop forever on a positive power of two.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const COUNT_WORDS_TRAINING: ProblemDojoTrainingModel = {
  family: 'string',
  pattern: 'Scanner word tokenization',
  statement:
    'A word is a run of non-whitespace. Spaces, tabs, and newlines are gaps, including runs of them. Leading and trailing gaps are not words. A file of only gaps counts 0.',
  scenario: 'Count Words in File visible case: "  hello  world\\tfoo\\n\\nbar  " counts 4.',
  invariant: 'After hello, the count is 1. The two spaces before world are one gap.',
  nextMove:
    'world, then foo across the tab, then bar across the newlines. The count is 4. Trailing blanks add nothing.',
  guardrail:
    'A file of spaces, a tab, and newlines counts 0. Splitting the four-word line on single spaces yields 7 pieces.',
  proof:
    'Each byte is read once and the scan stops at end of file, so it terminates. Complexity: O(file size) time and O(longest word) space.',
  complexity: { time: 'O(file size)', space: 'O(longest word)' },
  gates: {
    recognize: {
      title: 'Four tokens',
      objective: 'Read gaps as separators.',
      prompt:
        'Count Words in File: the file is "  hello  world\\tfoo\\n\\nbar  ". Which pattern fits?',
      correct: 'Return 4: hello, world, foo, and bar.',
      distractors: [
        'Count Words in File returns 7. Splitting on a single space keeps the empty pieces.',
        'Count Words in File returns 1. A tab and a newline stay inside the first word.',
        'Count Words in File returns 5. The trailing blanks are an extra word.',
      ],
      explanation:
        'The double space, the tab, and the blank line are each one gap. Leading and trailing blanks are not tokens.',
    },
    invariant: {
      title: 'hello is the first tick',
      objective: 'Say what the first token leaves.',
      prompt: 'Count Words in File, just after scanning hello: what must stay true?',
      correct: 'The count is 1. The two spaces before world are one gap, not a word.',
      distractors: [
        'Count Words in File has counted the leading blanks, so the count is 3.',
        'Count Words in File is finished. hello is the whole file.',
        'Count Words in File stored the token hello and will add its letters to the count.',
      ],
      explanation:
        'A successful scan counts one token and drops the text. The next gap is skipped before world.',
    },
    move: {
      title: 'world, foo, bar',
      objective: 'Recall the remaining tokens.',
      prompt:
        'Count Words in File: hello is counted, and the rest is "  world\\tfoo\\n\\nbar  ". What is next?',
      correct: 'Count world, then foo, then bar. The count is 4. Trailing blanks add nothing.',
      distractors: [
        'Count Words in File counts world and then stops at the tab.',
        'Count Words in File counts the blank line between foo and bar as a word.',
        'Count Words in File counts world\\tfoo as one word. A tab is not a gap.',
      ],
      explanation:
        'Tab and newline are whitespace, same as a space. A run of them is still one gap.',
    },
    guardrail: {
      title: 'Only gaps count 0',
      objective: 'Catch an empty token.',
      prompt: 'Count Words in File: the file is " \\n\\t\\n". What must you check?',
      correct: 'Return 0. Spaces, a tab, and newlines are gaps, and no token remains.',
      distractors: [
        'Count Words in File returns 1. A non-empty file has at least one word.',
        'Count Words in File returns 4. Each whitespace character is a word.',
        'Count Words in File returns 7 for "  hello  world\\tfoo\\n\\nbar  " when split on one space.',
      ],
      explanation:
        'Scan returns false immediately when every byte is whitespace. Empty pieces from a single-space split are not words.',
    },
    proof: {
      title: 'Prove Count Words in File',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Count Words in File terminates with the count?',
      correct:
        'Each byte is read once and the scan stops at end of file, so it terminates. Complexity: O(file size) time and O(longest word) space.',
      distractors: [
        'Count Words in File rereads the file for every word, so the time is O(n^2).',
        'Count Words in File keeps every token, so the extra space is O(file size).',
        'Count Words in File can scan forever when the file ends with a newline.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ADD_LETTER_TRAINING: ProblemDojoTrainingModel = {
  family: 'hash-map',
  pattern: 'Bitmask Hash Set',
  statement:
    'Store each start word by its letters. Drop one letter from a target and look for the rest. A target counts once, even when two drops would hit. Order does not matter.',
  scenario:
    'Count Words Obtained After Adding a Letter visible case: start ant, act, tack and targets tack, act, acti counts 2.',
  invariant: 'The start set holds ant, act, and tack. tack has not been counted yet.',
  nextMove:
    'Drop k from tack and the rest is act, so it counts. act matches nothing. Drop i from acti and the rest is act.',
  guardrail:
    'cab with starts ab and bc counts once. Dropping c or a both hit, and the scan stops at the first.',
  proof:
    'Each target drops each of its letters once and then moves on, so it terminates. Complexity: O(n·26) time and O(n) space.',
  complexity: { time: 'O(n·26)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'tack and acti',
      objective: 'Read which targets add one letter.',
      prompt:
        'Count Words Obtained After Adding a Letter: starts are ant, act, tack, and targets are tack, act, acti. Which pattern fits?',
      correct: 'Return 2. tack drops k to act, and acti drops i to act. act matches nothing.',
      distractors: [
        'Count Words Obtained After Adding a Letter returns 3. act counts because it is already a start word.',
        'Count Words Obtained After Adding a Letter returns 1. Only acti is longer than every start word.',
        'Count Words Obtained After Adding a Letter returns 0. Rearranging letters is not allowed.',
      ],
      explanation:
        'A target must be one letter longer than some start word, in any order. act is the same length as act.',
    },
    invariant: {
      title: 'Three start words are stored',
      objective: 'Say what is known before the first target.',
      prompt:
        'Count Words Obtained After Adding a Letter, just before checking tack: what must stay true?',
      correct: 'ant, act, and tack are stored. The count is still 0.',
      distractors: [
        'Count Words Obtained After Adding a Letter has already counted tack. It appears in both lists.',
        'Count Words Obtained After Adding a Letter stores only the shortest start word.',
        'Count Words Obtained After Adding a Letter is finished. The start list is the answer.',
      ],
      explanation:
        'The start words are stored before any target is checked. Sharing a word does not count it.',
    },
    move: {
      title: 'Drop k, skip act, drop i',
      objective: 'Recall the three lookups.',
      prompt:
        'Count Words Obtained After Adding a Letter: the starts are stored, and the targets are tack, act, acti. What is next?',
      correct: 'Count tack by dropping k. Skip act. Count acti by dropping i. The total is 2.',
      distractors: [
        'Count Words Obtained After Adding a Letter counts tack by dropping t, leaving ack.',
        'Count Words Obtained After Adding a Letter counts act by dropping t, leaving ac.',
        'Count Words Obtained After Adding a Letter counts all three because each shares letters with act.',
      ],
      explanation: 'The remainder after one drop must be a whole start word. ack and ac are not.',
    },
    guardrail: {
      title: 'cab counts once',
      objective: 'Stop after the first hit.',
      prompt:
        'Count Words Obtained After Adding a Letter: starts are ab and bc, and the only target is cab. What must you check?',
      correct:
        'Return 1. Dropping c leaves ab, and dropping a leaves bc, but the target is counted once.',
      distractors: [
        'Count Words Obtained After Adding a Letter returns 2. Both successful drops are counted.',
        'Count Words Obtained After Adding a Letter returns 0. cab is not a rearrangement of one start word.',
        'Count Words Obtained After Adding a Letter returns 1 only when the added letter is the last character.',
      ],
      explanation:
        'The first hit stops the scan of that target. A second way to add a letter does not add another count.',
    },
    proof: {
      title: 'Prove Count Words Obtained After Adding a Letter',
      objective: 'Justify why the lookups finish.',
      prompt: 'What proves Count Words Obtained After Adding a Letter terminates with the count?',
      correct:
        'Each target drops each of its letters once and then moves on, so it terminates. Complexity: O(n·26) time and O(n) space.',
      distractors: [
        'Count Words Obtained After Adding a Letter compares every start word with every target, so the time is O(n^2).',
        'Count Words Obtained After Adding a Letter stores every drop, so the extra space is O(n·26).',
        'Count Words Obtained After Adding a Letter can rescan a target after both drops hit.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const COURSE_SCHEDULE_TRAINING: ProblemDojoTrainingModel = {
  family: 'topological-sort',
  pattern: 'Kahn BFS topological sort',
  statement:
    'Take a course only when its unmet prerequisites are 0. Taking it lowers the count of each course it unlocks. If courses remain when the queue is empty, a cycle blocks them and the answer is null.',
  scenario:
    'Course Schedule visible case: 0 unlocks 1 and 2, both unlock 3, and 3 unlocks 4. The order is [0, 1, 2, 3, 4].',
  invariant: 'After 0 and 1, the order is [0, 1]. Course 3 still needs one more prerequisite.',
  nextMove: 'Take 2, which frees 3. Take 3, which frees 4. The order finishes [0, 1, 2, 3, 4].',
  guardrail: '0→1→2→0, plus 3→4, returns null. Only [3, 4] can be taken.',
  proof:
    'Each course is enqueued at most once and each edge is followed once, so it terminates. Complexity: O(V+E) time and O(V+E) space.',
  complexity: { time: 'O(V+E)', space: 'O(V+E)' },
  gates: {
    recognize: {
      title: 'Order starts at 0',
      objective: 'Read the zero-count courses.',
      prompt:
        'Course Schedule: 0 unlocks 1 and 2, both unlock 3, and 3 unlocks 4. Which pattern fits?',
      correct: 'Return [0, 1, 2, 3, 4]. Only 0 starts with no prerequisites.',
      distractors: [
        'Course Schedule returns [4, 3, 2, 1, 0]. The last course is taken first.',
        'Course Schedule returns null. Two courses pointing at 3 are a cycle.',
        'Course Schedule returns [1, 2, 0, 3, 4]. A course can be taken before the one that unlocks it.',
      ],
      explanation: 'The unmet counts are 0, 1, 1, 2, 1. Only course 0 can start.',
    },
    invariant: {
      title: '3 still waits after 1',
      objective: 'Say what one unlock leaves.',
      prompt: 'Course Schedule, just after taking 0 and then 1: what must stay true?',
      correct: 'The order is [0, 1]. Course 3 still needs one more prerequisite.',
      distractors: [
        'Course Schedule has freed 3. One of its prerequisites is enough.',
        'Course Schedule has finished. 0 and 1 cover every course.',
        'Course Schedule has taken 2 already. Both children of 0 are taken together.',
      ],
      explanation:
        '3 starts with two unmet prerequisites. Taking 1 lowers that to one. 2 is still in the queue.',
    },
    move: {
      title: '2 frees 3, 3 frees 4',
      objective: 'Recall the rest of the order.',
      prompt: 'Course Schedule: the order is [0, 1], and 2 is ready. What is next?',
      correct: 'Take 2, which frees 3. Take 3, which frees 4. The order is [0, 1, 2, 3, 4].',
      distractors: [
        'Course Schedule takes 4 next. 3 can be skipped once 2 is taken.',
        'Course Schedule takes 3 before 2. 3 was already waiting.',
        'Course Schedule stops at [0, 1, 2]. Courses after a join are optional.',
      ],
      explanation:
        'Taking 2 drops 3 to 0. Taking 3 drops 4 to 0. Every course is then in the order.',
    },
    guardrail: {
      title: 'A cycle returns null',
      objective: 'Catch courses left waiting.',
      prompt: 'Course Schedule: edges are 0→1, 1→2, 2→0, and 3→4. What must you check?',
      correct: 'Return null. Only [3, 4] can be taken. 0, 1, and 2 still wait on each other.',
      distractors: [
        'Course Schedule returns [3, 4, 0, 1, 2]. The cycle can be broken by starting at 0.',
        'Course Schedule returns [0, 1, 2, 3, 4]. A cycle is still a valid order.',
        'Course Schedule returns [3, 4]. A partial order is enough when some courses are stuck.',
      ],
      explanation:
        'The queue starts at 3, then 4, and then empties. Three courses were never freed.',
    },
    proof: {
      title: 'Prove Course Schedule',
      objective: 'Justify why the queue finishes.',
      prompt: 'What proves Course Schedule terminates with an order or null?',
      correct:
        'Each course is enqueued at most once and each edge is followed once, so it terminates. Complexity: O(V+E) time and O(V+E) space.',
      distractors: [
        'Course Schedule retries every edge from scratch, so the time is O(V·E).',
        'Course Schedule stores only the current course, so the extra space is O(1).',
        'Course Schedule can spin on a cycle by enqueueing the same course again.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const CRITICAL_CONNECTIONS_TRAINING: ProblemDojoTrainingModel = {
  family: 'graph-traversal',
  pattern: "Tarjan's DFS (disc/low arrays)",
  statement:
    'Record the discovery time of each node and the earliest time its descendants can reach. An edge is critical when the child earliest time is strictly later than the parent discovery time. A back edge that lands on the parent keeps the edge.',
  scenario:
    'Critical Connections in a Network visible case: triangle 0-1-2 with tail 2-3-4. The critical edges are 3-4 and 2-3.',
  invariant:
    'After 2 reaches back to 0, the earliest time at 2 is 0. Edges inside the triangle stay.',
  nextMove:
    'The earliest time at 4 is 4, later than discovery 3, so 3-4 is critical. Then 3 is later than discovery 2, so 2-3 is critical.',
  guardrail:
    'The earliest time at 1 equals the discovery time of 0, so 0-1 is not critical. A comparison that uses >= marks it.',
  proof:
    'Each node and each edge is visited once, so it terminates. Complexity: O(V+E) time and O(V+E) space.',
  complexity: { time: 'O(V+E)', space: 'O(V+E)' },
  gates: {
    recognize: {
      title: 'The tail is critical',
      objective: 'Read the two bridges on the 5-node network.',
      prompt:
        'Critical Connections in a Network: nodes 0, 1, and 2 form a triangle, then 2-3-4. Which pattern fits?',
      correct: 'Return 3-4 and 2-3. The triangle edges stay.',
      distractors: [
        'Critical Connections in a Network returns every edge. Removing any edge disconnects a node.',
        'Critical Connections in a Network returns 0-1. It is the first edge followed.',
        'Critical Connections in a Network returns none. The network starts connected.',
      ],
      explanation:
        '4 can reach back only as far as 3, and 3 can reach back only as far as itself. The triangle has a back edge to 0.',
    },
    invariant: {
      title: '2 can reach time 0',
      objective: 'Say what the back edge changes.',
      prompt:
        'Critical Connections in a Network, just after 2 reaches back to 0: what must stay true?',
      correct: 'The earliest time at 2 is 0. The edges 0-1, 1-2, and 0-2 are not critical.',
      distractors: [
        'Critical Connections in a Network sets the earliest time at 2 to 2. A back edge does not count.',
        'Critical Connections in a Network has already marked 1-2 critical. It was followed before the back edge.',
        'Critical Connections in a Network is finished. The triangle has no tail.',
      ],
      explanation:
        '2 sees 0, which was discovered at time 0, so its earliest time drops to 0. That bypasses the triangle edges.',
    },
    move: {
      title: '3-4, then 2-3',
      objective: 'Recall the two strict comparisons.',
      prompt: 'Critical Connections in a Network: 4 has just been entered from 3. What is next?',
      correct:
        'Mark 3-4, because 4 is later than discovery 3. Then mark 2-3, because 3 is later than discovery 2.',
      distractors: [
        'Critical Connections in a Network marks 0-2. The walk returns to the triangle next.',
        'Critical Connections in a Network marks only 3-4. A node with one neighbor ends the search.',
        'Critical Connections in a Network marks nothing. 4 was discovered after 3, so the edge is a back edge.',
      ],
      explanation:
        '4 has no earlier neighbor, so its earliest time stays 4. 3 never sees a time earlier than 3.',
    },
    guardrail: {
      title: 'Equal times keep the edge',
      objective: 'Catch a >= comparison.',
      prompt:
        'Critical Connections in a Network: the earliest time at 1 equals the discovery time of 0. What must you check?',
      correct:
        'Keep 0-1. The child must be strictly later. The critical edges are still 3-4 and 2-3.',
      distractors: [
        'Critical Connections in a Network marks 0-1. Equal times mean the edge is critical.',
        'Critical Connections in a Network marks every edge whose child was discovered later.',
        'Critical Connections in a Network drops 2-3. A later equal time somewhere cancels every bridge.',
      ],
      explanation:
        'A back edge that lands on the parent makes the times equal. Removing 0-1 still leaves the path through 2.',
    },
    proof: {
      title: 'Prove Critical Connections in a Network',
      objective: 'Justify why the search finishes.',
      prompt: 'What proves Critical Connections in a Network terminates with the bridges?',
      correct:
        'Each node and each edge is visited once, so it terminates. Complexity: O(V+E) time and O(V+E) space.',
      distractors: [
        'Critical Connections in a Network restarts from every node, so the time is O(V·(V+E)).',
        'Critical Connections in a Network stores only the current node, so the extra space is O(1).',
        'Critical Connections in a Network can follow a back edge forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const CUSTOM_SORT_TRAINING: ProblemDojoTrainingModel = {
  family: 'hash-map',
  pattern: 'Frequency counting in custom-order pass',
  statement:
    'Count each letter in s. Walk the order and append a letter once for every time it occurs. Letters the order never names are appended after that. A letter the order names but s lacks is skipped.',
  scenario: 'Custom Sort String visible case: order "cba" and s "abcd" returns "cbad".',
  invariant: 'a, b, c, and d are each counted once. The result is still empty.',
  nextMove:
    'Append c, then b, then a. d is not in the order, so it is appended last. The result is "cbad".',
  guardrail:
    'order "cba" and s "aabbcd" returns "cbbaad". Emitting each letter once drops a repeat.',
  proof:
    'Each letter of s is counted once and written once, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: '"abcd" becomes "cbad"',
      objective: 'Read the order c, b, a, then the leftover.',
      prompt: 'Custom Sort String: the order is "cba" and s is "abcd". Which pattern fits?',
      correct: 'Return "cbad". c, then b, then a, and d last.',
      distractors: [
        'Custom Sort String returns "abcd". s is already the answer.',
        'Custom Sort String returns "dcba". Letters are reversed.',
        'Custom Sort String returns "cba". d is dropped because the order never names it.',
      ],
      explanation: 'The order emits c, b, and a. d has a count and is written after them.',
    },
    invariant: {
      title: 'Four counts, empty result',
      objective: 'Say what the tally leaves.',
      prompt: 'Custom Sort String, just after counting "abcd": what must stay true?',
      correct: 'a, b, c, and d each have count 1. Nothing has been written yet.',
      distractors: [
        'Custom Sort String has already written "cbad". Counting finishes the string.',
        'Custom Sort String counted only c, b, and a. d is ignored during the tally.',
        'Custom Sort String stored the counts in sorted order, so a is written first.',
      ],
      explanation:
        'The first pass only tallies. The order is walked after every letter of s has been counted.',
    },
    move: {
      title: 'c, then b, then a, then d',
      objective: 'Recall the emit order.',
      prompt: 'Custom Sort String: "abcd" is counted, and the order is "cba". What is next?',
      correct: 'Append c, then b, then a. Append d after them. The result is "cbad".',
      distractors: [
        'Custom Sort String appends a first. The tally walks the alphabet.',
        'Custom Sort String appends d between c and b. A leftover can split the order.',
        'Custom Sort String skips c. The order is only a hint.',
      ],
      explanation:
        'Each ordered letter is drained before the next one. Leftovers wait until the order is finished.',
    },
    guardrail: {
      title: 'Both copies are written',
      objective: 'Catch a single emit per letter.',
      prompt: 'Custom Sort String: the order is "cba" and s is "aabbcd". What must you check?',
      correct: 'Return "cbbaad". c once, b twice, a twice, then d.',
      distractors: [
        'Custom Sort String returns "cbad". Each distinct letter is written once.',
        'Custom Sort String returns "aabbcd". Repeats force alphabetical order.',
        'Custom Sort String returns "cbaad". One of the b copies is dropped.',
      ],
      explanation:
        'The count is how many times the letter is appended. d is still the leftover at the end.',
    },
    proof: {
      title: 'Prove Custom Sort String',
      objective: 'Justify why the passes finish.',
      prompt: 'What proves Custom Sort String terminates with a permutation of s?',
      correct:
        'Each letter of s is counted once and written once, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Custom Sort String comparison-sorts s, so the time is O(n log n).',
        'Custom Sort String stores a copy of s for every letter of the order, so the extra space is O(n).',
        'Custom Sort String can skip a repeated letter and still claim every character was written.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DECODE_NUMBERS_TRAINING: ProblemDojoTrainingModel = {
  family: 'backtracking',
  pattern: 'DFS decode with dictionary prefix matching',
  statement:
    'At each index try the one-digit key and, when the two digits are from 10 through 26, the two-digit key. A key never starts with 0. Record a decoding when the digits are consumed.',
  scenario: 'Decode Numbers visible case: "12" returns "ab" and "l".',
  invariant: 'After taking 1, the path is "a" and the remaining digit is 2.',
  nextMove: 'Take 2 to finish "ab". The other branch takes 12 as "l".',
  guardrail: '"106" returns only "jf". "0" and "06" are not keys. "30" returns nothing.',
  proof:
    'Each call consumes one digit or two and then returns, so it terminates. Complexity: O(s * 2^s) time and O(s * 2^s) space.',
  complexity: { time: 'O(s * 2^s)', space: 'O(s * 2^s)' },
  gates: {
    recognize: {
      title: '"12" is ab and l',
      objective: 'Read the one-digit and two-digit branches.',
      prompt: 'Decode Numbers: the digits are "12". Which pattern fits?',
      correct: 'Return "ab" and "l". 1 then 2, and 12 as one key.',
      distractors: [
        'Decode Numbers returns only "ab". A two-digit key is never tried.',
        'Decode Numbers returns only "l". Single digits are ignored once a pair fits.',
        'Decode Numbers returns nothing. 12 is past the alphabet.',
      ],
      explanation: '1 is a and 2 is b. 12 is l. Both consume the whole string.',
    },
    invariant: {
      title: '"a" still has 2 left',
      objective: 'Say what the first digit leaves.',
      prompt: 'Decode Numbers, just after taking 1 from "12": what must stay true?',
      correct: 'The path is "a" and the remaining digit is 2.',
      distractors: [
        'Decode Numbers has finished "ab". Taking 1 also consumes 2.',
        'Decode Numbers has recorded "l". The pair is chosen before the single digit.',
        'Decode Numbers dropped the 1. Only the last digit is decoded.',
      ],
      explanation:
        'The one-digit branch writes a and leaves index 1. The two-digit branch is a separate call.',
    },
    move: {
      title: 'Finish ab, and also l',
      objective: 'Recall both completions.',
      prompt: 'Decode Numbers: "12" has taken 1, and the path is "a". What is next?',
      correct: 'Take 2 to finish "ab". Separately, take 12 as "l".',
      distractors: [
        'Decode Numbers takes 2 and stops. The pair branch is abandoned.',
        'Decode Numbers takes 12 inside the "a" path, producing "al".',
        'Decode Numbers rejects 2. A digit already used in a pair cannot be a single key.',
      ],
      explanation:
        'From the remaining 2, the one-digit key finishes ab. The root also tries 12 on its own.',
    },
    guardrail: {
      title: 'Zero is not a key',
      objective: 'Reject a leading zero and a code past 26.',
      prompt: 'Decode Numbers: the digits are "106". What must you check?',
      correct: 'Return only "jf". 10 then 6. "0" and "06" are not keys. "30" returns nothing.',
      distractors: [
        'Decode Numbers returns "af" as well. 1, then 0, then 6.',
        'Decode Numbers returns "j" and "f" as two separate decodings.',
        'Decode Numbers returns "30" as a letter when the digits are "30".',
      ],
      explanation: '10 is j and the leftover 6 is f. A key cannot start with 0, and 30 is past 26.',
    },
    proof: {
      title: 'Prove Decode Numbers',
      objective: 'Justify why the branches finish.',
      prompt: 'What proves Decode Numbers terminates with every decoding?',
      correct:
        'Each call consumes one digit or two and then returns, so it terminates. Complexity: O(s * 2^s) time and O(s * 2^s) space.',
      distractors: [
        'Decode Numbers scans the digits once, so the time is O(s).',
        'Decode Numbers stores only the current path, so the extra space is O(1).',
        'Decode Numbers can retry a leading zero forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DECODE_STRING_TRAINING: ProblemDojoTrainingModel = {
  family: 'stack',
  pattern: 'Nested count-and-prefix stacks',
  statement:
    'On a digit, fold it into the running count. On [, push that count and the text so far, then start a fresh inner text. On ], pop both and append the inner text repeated by the count.',
  scenario: 'Decode String visible case: "3[a2[c]]" returns "accaccacc".',
  invariant:
    'At the inner [, the counts are 3 then 2, and the saved texts are "" then "a". The current text is empty.',
  nextMove:
    'c closes with count 2, so the current text becomes "acc". The outer ] repeats that 3 times: "accaccacc".',
  guardrail: '"10[a]2[bc]" returns "aaaaaaaaaabcbc". The first count is 1 then 10, not 0.',
  proof:
    'Each character is handled once and each ] pops one frame, so it terminates. Complexity: O(n·|out|) time and O(n + |out|) space.',
  complexity: { time: 'O(n·|out|)', space: 'O(n + |out|)' },
  gates: {
    recognize: {
      title: 'Nested c repeats',
      objective: 'Read the inner repeat before the outer one.',
      prompt: 'Decode String: the input is "3[a2[c]]". Which pattern fits?',
      correct: 'Return "accaccacc". The inner 2[c] becomes "cc", then that group repeats 3 times.',
      distractors: [
        'Decode String returns "3a2c". Brackets are deleted and digits stay.',
        'Decode String returns "aaaccc". Each count applies only to the next letter.',
        'Decode String returns "acacac". The 2 is ignored once the 3 is seen.',
      ],
      explanation:
        '2[c] is "cc" after the a, so one group is "acc". The 3 repeats that whole group.',
    },
    invariant: {
      title: 'Two frames are open',
      objective: 'Say what the inner bracket saved.',
      prompt: 'Decode String, just after the second [ in "3[a2[c]]": what must stay true?',
      correct:
        'Counts 3 and 2 are saved. The texts saved are "" and "a". The current text is empty.',
      distractors: [
        'Decode String has already written "accaccacc". A [ finishes the group.',
        'Decode String saved only the count 2. The outer 3 was overwritten.',
        'Decode String saved "a2" as the current text. Digits inside a group are letters.',
      ],
      explanation:
        'Each [ pushes the count gathered so far and the text outside the new group, then both running values reset.',
    },
    move: {
      title: 'cc, then acc three times',
      objective: 'Recall the two closes.',
      prompt: 'Decode String: "3[a2[c]]" has just read c, and the inner count is 2. What is next?',
      correct: 'Close the inner group to "acc". Close the outer group to "accaccacc".',
      distractors: [
        'Decode String repeats only c, producing "cc", and drops the a.',
        'Decode String repeats "ac" twice, producing "acac".',
        'Decode String repeats "acc" twice because the inner count replaces the outer one.',
      ],
      explanation:
        'The inner close is the saved "a" plus "c" twice. The outer close repeats that result 3 times.',
    },
    guardrail: {
      title: 'Ten is two digits',
      objective: 'Fold every digit into the count.',
      prompt: 'Decode String: the input is "10[a]2[bc]". What must you check?',
      correct: 'Return "aaaaaaaaaabcbc". The first count is 10, then "bc" repeats twice.',
      distractors: [
        'Decode String returns "bcbc". The last digit is 0, so "a" repeats zero times.',
        'Decode String returns "aabcbc". Each digit is its own one-letter group.',
        'Decode String returns "aaaaaaaaaa". The second group is dropped after a two-digit count.',
      ],
      explanation:
        '1 then 0 builds 10 before the bracket. A count that keeps only the latest digit is 0.',
    },
    proof: {
      title: 'Prove Decode String',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Decode String terminates with the expanded text?',
      correct:
        'Each character is handled once and each ] pops one frame, so it terminates. Complexity: O(n·|out|) time and O(n + |out|) space.',
      distractors: [
        'Decode String scans only the digits, so the time is O(1).',
        'Decode String stores nothing beyond the current letter, so the extra space is O(1).',
        'Decode String can reopen a group after its ] and loop forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DECODE_WAYS_TRAINING: ProblemDojoTrainingModel = {
  family: 'dynamic-programming',
  pattern: 'Rolling one-dimensional dynamic programming',
  statement:
    'A digit 1–9 can stand alone. A pair 10–26 can stand together. A code never starts with 0. The count for a prefix is the sum of those two doors, and only the last two counts are kept.',
  scenario: 'Decode Ways visible case: "226" returns 3.',
  invariant: 'After "22", the last two counts are 1 for the prefix "2" and 2 for the prefix "22".',
  nextMove:
    'The last 6 can stand alone, adding the 2 ways of "22", and 26 is a pair, adding the 1 way of "2". The total is 3.',
  guardrail: '"106" returns 1: only 10 then 6. "06" is not a code. "100" returns 0.',
  proof:
    'Each prefix is counted once from the two previous counts, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Three readings of 226',
      objective: 'Count both the single digit and the pair.',
      prompt: 'Decode Ways: the input is "226". Which pattern fits?',
      correct: 'Return 3. The readings are 2,2,6 and 22,6 and 2,26.',
      distractors: [
        'Decode Ways returns 2. A pair can be used only at the start.',
        'Decode Ways returns 1. The whole string is one code.',
        'Decode Ways returns 6. Every split of three digits is valid.',
      ],
      explanation:
        'After "22" there are 2 ways. The last 6 adds those 2, and the pair 26 adds the 1 way of the first "2".',
    },
    invariant: {
      title: 'Two counts after 22',
      objective: 'Keep the previous prefix and the one before it.',
      prompt: 'Decode Ways, just after "22" inside "226": what must stay true?',
      correct: 'The prefix "2" has 1 way. The prefix "22" has 2 ways.',
      distractors: [
        'Decode Ways has already stored 3. The last digit is counted early.',
        'Decode Ways stores only the latest digit, so both prefixes have count 1.',
        'Decode Ways stores 0 for "22" because 22 is past 9.',
      ],
      explanation:
        '2 alone is one way of the first digit. 22 is that way plus the pair 22 from the empty prefix.',
    },
    move: {
      title: '6 alone, plus 26',
      objective: 'Add the two open doors.',
      prompt: 'Decode Ways: "226" has just reached the last 6, and "22" has 2 ways. What is next?',
      correct:
        'Add the 2 ways of "22" for the single 6, and the 1 way of "2" for the pair 26. The total is 3.',
      distractors: [
        'Decode Ways repeats the 2 ways and stops. 26 is past 9, so the pair is closed.',
        'Decode Ways adds only the pair 26, so the total stays 1.',
        'Decode Ways multiplies the 2 ways by 6.',
      ],
      explanation:
        'A non-zero digit always opens the single-digit door. 26 is inside 10–26, so the pair door opens too.',
    },
    guardrail: {
      title: 'A zero needs a partner',
      objective: 'Reject a code that starts with 0.',
      prompt: 'Decode Ways: the input is "106". What must you check?',
      correct: 'Return 1. Only 10 then 6 works. "06" is not a code, and "100" returns 0.',
      distractors: [
        'Decode Ways returns 2. "06" is at most 26, so it is a second reading.',
        'Decode Ways returns 0. A 0 anywhere makes the whole string invalid.',
        'Decode Ways returns 3. The 0 can be skipped and the other digits read freely.',
      ],
      explanation:
        '10 is a code and the following 6 stands alone. A pair that starts with 0 is not a code, and a lone 0 is not a letter.',
    },
    proof: {
      title: 'Prove Decode Ways',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Decode Ways terminates with the number of readings?',
      correct:
        'Each prefix is counted once from the two previous counts, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Decode Ways tries every split, so the time is exponential.',
        'Decode Ways stores a count for every substring, so the extra space is O(n²).',
        'Decode Ways can reopen a prefix after it is counted and loop forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DEEP_COPY_RANDOM_TRAINING: ProblemDojoTrainingModel = {
  family: 'graph-traversal',
  pattern: 'Hash map clone',
  statement:
    'The first time a node is reached, allocate its clone and cache it before following next or random. A later visit returns that same clone, so a random cycle does not build a second copy.',
  scenario:
    'Deep Copy Random Pointers visible case: 7→13→11→10→1 is copied once. The cache holds 5 clones.',
  invariant:
    '13 is cached before its random is followed. That random aims at 7, which is already cached.',
  nextMove: 'Follow 13 next to 11 and cache it. 13 random then returns the existing clone of 7.',
  guardrail:
    'Two nodes both valued 5, with crossing randoms, stay two clones. A map keyed by the value 5 merges them into one.',
  proof:
    'Each node is allocated once and each link is followed once, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Five clones, one cache',
      objective: 'Copy the chain once and rewire random onto clones.',
      prompt:
        'Deep Copy Random Pointers: the list is 7→13→11→10→1, and 13 random aims at 7. Which pattern fits?',
      correct: 'Return a new chain of 5 clones. 13 random aims at the clone of 7.',
      distractors: [
        'Deep Copy Random Pointers returns the original 7. Random links are left on the source nodes.',
        'Deep Copy Random Pointers returns 7→13 only. A random that points backward stops the copy.',
        'Deep Copy Random Pointers returns one node. Equal visits of 7 collapse the chain.',
      ],
      explanation:
        'Next walks 7, 13, 11, 10, then 1, and each is cached on first sight. 13 random then finds the clone of 7.',
    },
    invariant: {
      title: '7 is already cached',
      objective: 'Say what is stored before 13 follows random.',
      prompt:
        'Deep Copy Random Pointers, just before 13 follows random back to 7: what must stay true?',
      correct: 'The clone of 7 is already in the cache. 13 itself is cached too.',
      distractors: [
        'Deep Copy Random Pointers has not cached 7 yet. Random is copied before next.',
        'Deep Copy Random Pointers cached the value 7, so any later 7 is the same node.',
        'Deep Copy Random Pointers dropped 7 when 13 was allocated.',
      ],
      explanation:
        'The walk reached 13 by following 7 next, and 7 was cached before that call. 13 is cached before its own random call.',
    },
    move: {
      title: 'Cache 11, then reuse 7',
      objective: 'Recall the next step from 13.',
      prompt:
        'Deep Copy Random Pointers: 13 is cached, its next is 11, and its random is 7. What is next?',
      correct: 'Cache 11, then return the existing clone of 7 for 13 random.',
      distractors: [
        'Deep Copy Random Pointers allocates a second 7 for the random link.',
        'Deep Copy Random Pointers skips 11 because 13 random already points backward.',
        'Deep Copy Random Pointers copies 13 random onto the original 7.',
      ],
      explanation:
        'Next is followed before random. 11 is new, so it is allocated. 7 is already cached, so random reuses that clone.',
    },
    guardrail: {
      title: 'Value 5 is not the key',
      objective: 'Keep two nodes that share a value.',
      prompt:
        'Deep Copy Random Pointers: two nodes are both valued 5, and their randoms cross. What must you check?',
      correct: 'Return two clones. The map is keyed by the node, not by the value 5.',
      distractors: [
        'Deep Copy Random Pointers returns one clone. The second 5 is already in the map.',
        'Deep Copy Random Pointers returns two clones that both random-point at the first original node.',
        'Deep Copy Random Pointers drops the second 5 because duplicate values are ignored.',
      ],
      explanation:
        'Both nodes have value 5, but they are different nodes. A value-keyed map treats the second visit as a cache hit and merges them.',
    },
    proof: {
      title: 'Prove Deep Copy Random Pointers',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Deep Copy Random Pointers terminates with an independent copy?',
      correct:
        'Each node is allocated once and each link is followed once, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Deep Copy Random Pointers stores nothing, so the extra space is O(1).',
        'Deep Copy Random Pointers revisits every node from every random, so the time is O(n²).',
        'Deep Copy Random Pointers follows a random cycle without a cache and loops forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DELETE_KTH_DLL_TRAINING: ProblemDojoTrainingModel = {
  family: 'linked-list',
  pattern: 'DLL walk delete',
  statement:
    'Walk once, counting from the last deletion. When the count reaches k, unlink that node on both sides and reset the count. The positions are the original order.',
  scenario: 'Delete Every Kth Node in DLL visible case: [1,2,3,4,5,6] with k=2 returns [1, 3, 5].',
  invariant: 'After 2 is unlinked, 1 next is 3 and 3 prev is 1. The count is back to 0.',
  nextMove: '3 is kept at count 1. 4 reaches count 2, so 3 next becomes 5 and 5 prev becomes 3.',
  guardrail:
    '[10,20,30,40,50,60,70] with k=3 returns [10, 20, 40, 50, 70]. Restarting from the head after each deletion also removes 50.',
  proof: 'Each node is visited once, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Drop the even places',
      objective: 'Delete positions 2, 4, and 6.',
      prompt:
        'Delete Every Kth Node in DLL: the list is [1,2,3,4,5,6] and k is 2. Which pattern fits?',
      correct: 'Return [1, 3, 5]. The unlinked values are 2, 4, and 6.',
      distractors: [
        'Delete Every Kth Node in DLL returns [2, 4, 6]. The count deletes the nodes it keeps.',
        'Delete Every Kth Node in DLL returns [1, 2, 3, 4, 5, 6]. k=2 is larger than one node, so nothing is removed.',
        'Delete Every Kth Node in DLL returns [1, 3]. The walk stops at the first deletion.',
      ],
      explanation:
        'Count 1 keeps 1, count 2 unlinks 2, and the count resets. The same pair repeats for 3 then 4, and 5 then 6.',
    },
    invariant: {
      title: 'Both links skip 2',
      objective: 'Say what the neighbors point at after the first deletion.',
      prompt:
        'Delete Every Kth Node in DLL, just after 2 is unlinked from [1,2,3,4,5,6] with k=2: what must stay true?',
      correct: '1 next is 3, and 3 prev is 1. The count is 0.',
      distractors: [
        'Delete Every Kth Node in DLL leaves 3 prev on 2. Only the forward link is rewritten.',
        'Delete Every Kth Node in DLL sets the count to 2. The counter keeps climbing after a deletion.',
        'Delete Every Kth Node in DLL makes 1 the tail. The rest of the list is dropped.',
      ],
      explanation:
        'A doubly linked deletion rewrites the neighbor on each side. The count resets so the next node starts at 1.',
    },
    move: {
      title: 'Then unlink 4',
      objective: 'Recall the next hit after 2.',
      prompt:
        'Delete Every Kth Node in DLL: 2 is gone, the count is 0, and the cursor is on 3. What is next?',
      correct: 'Keep 3 at count 1. Unlink 4, so 3 next is 5 and 5 prev is 3.',
      distractors: [
        'Delete Every Kth Node in DLL unlinks 3 next. The count does not reset, so the following node is also removed.',
        'Delete Every Kth Node in DLL unlinks 5. The stride is measured from the new head.',
        'Delete Every Kth Node in DLL stops. One deletion finishes the walk.',
      ],
      explanation:
        '3 is the first node after the reset, so it is kept. 4 is the second, so both of its neighbor links skip it.',
    },
    guardrail: {
      title: 'Do not restart at the head',
      objective: 'Keep counting along the original order.',
      prompt:
        'Delete Every Kth Node in DLL: the list is [10,20,30,40,50,60,70] and k is 3. What must you check?',
      correct: 'Return [10, 20, 40, 50, 70]. The removed values are 30 and 60.',
      distractors: [
        'Delete Every Kth Node in DLL also removes 50. After 30 is gone, the count restarts at the head.',
        'Delete Every Kth Node in DLL returns [10, 20, 30, 40, 50, 60, 70]. k=3 never lands on a node.',
        'Delete Every Kth Node in DLL returns null. k=1 is the only stride, and every node is removed.',
      ],
      explanation:
        'The count resets at the deletion and continues forward. Restarting at the head after removing 30 makes the next hit 50.',
    },
    proof: {
      title: 'Prove Delete Every Kth Node in DLL',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Delete Every Kth Node in DLL terminates with the surviving nodes?',
      correct: 'Each node is visited once, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Delete Every Kth Node in DLL restarts after every deletion, so the time is O(n²).',
        'Delete Every Kth Node in DLL stores the survivors in a second list, so the extra space is O(n).',
        'Delete Every Kth Node in DLL can walk backward through prev and loop forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DELETE_NODE_TRAINING: ProblemDojoTrainingModel = {
  family: 'linked-list',
  pattern: 'Copy next then delete',
  statement:
    "You are given the node, not the head. Copy the next node's value onto this node, then point this node at the node after next.",
  scenario:
    'Delete Node visible case: in [4,5,1,9], deleting the node that holds 5 returns [4, 1, 9].',
  invariant:
    'After the copy, the list reads [4, 1, 1, 9]. The given node and the next node both hold 1.',
  nextMove: 'Point the given node past that extra 1, so its next is 9. The list is [4, 1, 9].',
  guardrail:
    'In [1,2,3,4], deleting the first node returns [2, 3, 4]. The node stays, and its value becomes 2.',
  proof:
    'The node and its next are rewritten once, so it terminates. Complexity: O(1) time and O(1) space.',
  complexity: { time: 'O(1)', space: 'O(1)' },
  gates: {
    recognize: {
      title: '5 becomes 1, then the extra 1 goes',
      objective: 'Remove 5 without a previous pointer.',
      prompt:
        'Delete Node: the list is [4,5,1,9], and the only pointer is the node that holds 5. Which pattern fits?',
      correct: 'Return [4, 1, 9]. The given node takes the value 1, then skips the old 1.',
      distractors: [
        'Delete Node returns [4, 5, 9]. The next node is skipped and 5 stays.',
        'Delete Node returns [4, 1, 1, 9]. The value is copied and the extra node stays.',
        'Delete Node returns [4, 5, 1, 9]. A node with no previous pointer cannot change the list.',
      ],
      explanation:
        'The given node cannot be unlinked, because the previous node is unknown. It impersonates 1, and the original 1 is the node that is unlinked.',
    },
    invariant: {
      title: 'Two ones, briefly',
      objective: 'Say what the list holds after the copy and before the skip.',
      prompt:
        'Delete Node, just after the node that held 5 copies the next value in [4,5,1,9]: what must stay true?',
      correct: 'The list reads [4, 1, 1, 9]. The given node and the next node both hold 1.',
      distractors: [
        'Delete Node already reads [4, 1, 9]. The skip happens in the same write as the copy.',
        'Delete Node reads [4, 5, 5, 9]. The given node writes its own value forward.',
        'Delete Node reads [4, 5, 1, 9]. The next value is only inspected.',
      ],
      explanation:
        'The first write replaces 5 with 1 and leaves the successor in place, so 1 occupies two nodes until the skip.',
    },
    move: {
      title: 'Skip the extra 1',
      objective: 'Recall the relink after the copy.',
      prompt:
        'Delete Node: the list is [4, 1, 1, 9], and the given node is the first 1. What is next?',
      correct: 'Point that node at 9. The list becomes [4, 1, 9].',
      distractors: [
        'Delete Node points 4 at 9. Both ones are removed.',
        'Delete Node points the given node at the second 1. The duplicate stays.',
        'Delete Node restores 5 onto the given node.',
      ],
      explanation:
        'The next of the given node is the duplicate 1. Skipping that node leaves one 1, then 9.',
    },
    guardrail: {
      title: 'The first node stays',
      objective: 'Overwrite the node you were given.',
      prompt: 'Delete Node: the only pointer is the first node of [1,2,3,4]. What must you check?',
      correct: 'Return [2, 3, 4]. The same node stays, and its value becomes 2.',
      distractors: [
        'Delete Node unlinks the first node. That needs the previous node, which you do not have.',
        'Delete Node returns [1, 3, 4]. The next node is skipped and the value 1 stays.',
        'Delete Node returns [1, 2, 3, 4]. The first node has no previous pointer, so the list is unchanged.',
      ],
      explanation:
        'There is no previous node to retarget. The given node takes 2, and the old node that held 2 is the one unlinked.',
    },
    proof: {
      title: 'Prove Delete Node',
      objective: 'Justify why the rewrite finishes.',
      prompt: 'What proves Delete Node terminates with the value removed?',
      correct:
        'The node and its next are rewritten once, so it terminates. Complexity: O(1) time and O(1) space.',
      distractors: [
        'Delete Node walks from the head to find the previous node, so the time is O(n).',
        'Delete Node allocates a replacement list, so the extra space is O(n).',
        'Delete Node follows next until the tail and can loop on a cycle.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const FILE_SYSTEM_TRAINING: ProblemDojoTrainingModel = {
  family: 'trie',
  pattern: 'Path trie with file payloads',
  statement:
    "Walk each path segment. mkdir creates missing directories. A file appends text. ls on a directory returns its child names in lexicographic order, and ls on a file returns only that file's name.",
  scenario:
    'Design In-Memory File System visible case: mkdir /a/b, then append "hello" and " world" to /a/b/c. ls /a/b returns ["c"], and the read returns "hello world".',
  invariant:
    'After the two appends, /a/b/c is a file whose text is "hello world". /a/b has one child, c.',
  nextMove: 'ls /a/b lists that child: ["c"]. The read of /a/b/c returns "hello world".',
  guardrail:
    'ls /docs/readme returns ["readme"], not ["img", "readme"]. After zoo, apple, and m are created, ls / returns ["apple", "m", "zoo"].',
  proof:
    'Each path is walked once and a directory listing is sorted once, so it terminates. Complexity: O(p + k log k) ls · O(p) mkdir · O(p + L) add/read time and O(total stored data) space.',
  complexity: {
    time: 'O(p + k log k) ls · O(p) mkdir · O(p + L) add/read',
    space: 'O(total stored data)',
  },
  gates: {
    recognize: {
      title: 'c, then hello world',
      objective: 'Append twice, then list the parent.',
      prompt:
        'Design In-Memory File System: mkdir /a/b, then append "hello" and " world" to /a/b/c. Which pattern fits?',
      correct: 'ls /a/b returns ["c"]. The read of /a/b/c returns "hello world".',
      distractors: [
        'Design In-Memory File System returns ["a", "b", "c"] from ls /a/b. The listing includes every ancestor.',
        'Design In-Memory File System returns "hello" from the read. The second append replaces the text.',
        'Design In-Memory File System returns [] from ls /a/b. A file is not a child of its directory.',
      ],
      explanation: 'The second append adds " world" onto "hello". /a/b has one child, the file c.',
    },
    invariant: {
      title: 'The file holds both pieces',
      objective: 'Say what /a/b/c stores after both appends.',
      prompt:
        'Design In-Memory File System, just after the second append to /a/b/c: what must stay true?',
      correct: '/a/b/c is a file, and its text is "hello world". /a/b has the child c.',
      distractors: [
        'Design In-Memory File System stores "hello" and " world" as two children of /a/b.',
        'Design In-Memory File System stores " world" only. The first append is overwritten.',
        'Design In-Memory File System has not created c. add does not create a missing file.',
      ],
      explanation:
        'add creates the file if it is missing, marks it as a file, and appends. The parent directory keeps c as a child.',
    },
    move: {
      title: 'List c, then read it',
      objective: 'Recall the two results.',
      prompt:
        'Design In-Memory File System: /a/b/c holds "hello world", and the next calls are ls /a/b and read /a/b/c. What is next?',
      correct: 'ls returns ["c"]. The read returns "hello world".',
      distractors: [
        'Design In-Memory File System lists ["hello world"] from ls /a/b. The listing is the file text.',
        'Design In-Memory File System reads "c". The read returns the child name.',
        "Design In-Memory File System lists [] from ls /a/b. A file hides its parent's children.",
      ],
      explanation:
        'ls on a directory returns child names, not file text. The read returns the appended text.',
    },
    guardrail: {
      title: 'A file lists its name',
      objective: 'Do not list the folder when the path is a file.',
      prompt:
        'Design In-Memory File System: /docs/img is a directory, /docs/readme is a file, and ls is called on /docs/readme. What must you check?',
      correct: 'Return ["readme"]. After zoo, apple, and m, ls / returns ["apple", "m", "zoo"].',
      distractors: [
        'Design In-Memory File System returns ["img", "readme"]. ls on a file lists the parent directory.',
        'Design In-Memory File System returns []. A file has no children, so its listing is empty.',
        'Design In-Memory File System returns ["zoo", "apple", "m"]. Listings keep creation order.',
      ],
      explanation:
        'A file path lists only the last segment. A directory lists child names sorted, not in the order they were created.',
    },
    proof: {
      title: 'Prove Design In-Memory File System',
      objective: 'Justify why each call finishes.',
      prompt:
        'What proves Design In-Memory File System terminates with the listing or the file text?',
      correct:
        'Each path is walked once and a directory listing is sorted once, so it terminates. Complexity: O(p + k log k) ls · O(p) mkdir · O(p + L) add/read time and O(total stored data) space.',
      distractors: [
        'Design In-Memory File System scans every stored path on each call, so the time is O(n²).',
        'Design In-Memory File System stores nothing beyond the current segment, so the extra space is O(1).',
        'Design In-Memory File System can follow a parent link upward and loop forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const PARKING_SYSTEM_TRAINING: ProblemDojoTrainingModel = {
  family: 'design',
  pattern: 'Fixed-capacity counters',
  statement:
    'Each size has its own free count. A big car uses the big count, a medium car the medium count, and a small car the small count. The car parks only when that count is still above 0, and the call decrements only that count.',
  scenario:
    'Design Parking System visible case: 1 big, 1 medium, and 0 small. The calls big, medium, big, small return [true, true, false, false].',
  invariant:
    'After the first big and the medium park, the free counts are big 0, medium 0, and small 0.',
  nextMove:
    'The second big finds 0 and returns false. The small finds 0 and returns false. Neither call changes a count.',
  guardrail:
    '1 big, 0 medium, and 2 small. The calls small, big, big, medium, small, small return [true, true, false, false, true, false]. The second big is refused while a small space is still free.',
  proof:
    'Each call reads and maybe decrements one count, so it terminates. Complexity: O(1) time and O(1) space.',
  complexity: { time: 'O(1)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'One of each, then both full',
      objective: 'Park the first big and the medium, then refuse the rest.',
      prompt:
        'Design Parking System: there is 1 big space, 1 medium space, and 0 small spaces. The calls are big, medium, big, small. Which pattern fits?',
      correct: 'Return [true, true, false, false]. Every count ends at 0.',
      distractors: [
        'Design Parking System returns [true, true, true, false]. The second big uses the leftover medium space.',
        'Design Parking System returns [true, false, false, false]. Only the first car of the lot can park.',
        'Design Parking System returns [false, false, false, false]. A lot that starts with a zero count refuses every car.',
      ],
      explanation:
        'The first big takes the only big space, and the medium takes the only medium space. Both later calls find 0.',
    },
    invariant: {
      title: 'All three counts are 0',
      objective: 'Say what is free after the two successful parks.',
      prompt:
        'Design Parking System, just after the first big and the medium park in a lot of 1, 1, and 0: what must stay true?',
      correct: 'The free counts are big 0, medium 0, and small 0.',
      distractors: [
        'Design Parking System still has big 1. A successful park does not decrement.',
        'Design Parking System has medium 1. The big car spent the medium space.',
        'Design Parking System has small 1. An empty size is raised when another size fills.',
      ],
      explanation:
        'Each successful call decrements only its own size. Small started at 0 and was never touched.',
    },
    move: {
      title: 'Refuse both leftovers',
      objective: 'Recall the two failed calls.',
      prompt:
        'Design Parking System: the counts are big 0, medium 0, and small 0, and the next cars are a big and a small. What is next?',
      correct: 'Return false for the big and false for the small. No count changes.',
      distractors: [
        'Design Parking System returns true for the big. A full size still accepts one more car.',
        'Design Parking System returns true for the small. The small count is raised from 0 on demand.',
        'Design Parking System decrements big below 0 and returns true.',
      ],
      explanation: 'A count of 0 refuses the car and stays 0. No size borrows from another.',
    },
    guardrail: {
      title: 'A small space is not a big space',
      objective: 'Refuse a size that is full even when another size is free.',
      prompt:
        'Design Parking System: there is 1 big, 0 medium, and 2 small. The calls are small, big, big, medium, small, small. What must you check?',
      correct:
        'Return [true, true, false, false, true, false]. The second big is refused while one small space is still free.',
      distractors: [
        'Design Parking System returns true for the second big. Three free spaces at the start are one shared pool.',
        'Design Parking System returns false for the second small. A refused big car also spends a small space.',
        'Design Parking System returns false for the first big. A small car that parked first blocks every other size.',
      ],
      explanation:
        'The second big looks only at the big count, which is already 0. The remaining small space is still there for a later small car.',
    },
    proof: {
      title: 'Prove Design Parking System',
      objective: 'Justify why each call finishes.',
      prompt: 'What proves Design Parking System terminates with accept or refuse?',
      correct:
        'Each call reads and maybe decrements one count, so it terminates. Complexity: O(1) time and O(1) space.',
      distractors: [
        'Design Parking System scans every parked car, so the time is O(n).',
        'Design Parking System stores a space for every car that might arrive, so the extra space is O(n).',
        'Design Parking System retries a refused car until a space frees and can loop forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const TIC_TAC_TOE_TRAINING: ProblemDojoTrainingModel = {
  family: 'design',
  pattern: 'Row, column, and diagonal counters',
  statement:
    'Player 1 adds 1 and player 2 adds -1 to that row and that column. A cell on the main diagonal also updates that total, and a cell on the anti-diagonal updates the other. The move returns the player when a touched total reaches n or -n, otherwise 0.',
  scenario:
    'Design Tic-Tac-Toe visible case: on a board of size 3, (0,0) P1, (1,0) P2, (0,1) P1, (1,1) P2, (0,2) P1 returns [0, 0, 0, 0, 1].',
  invariant:
    'After (0,1) by player 1, row 0 is +2. The third cell of that row has not been played.',
  nextMove: '(0,2) by player 1 makes row 0 reach +3, so the move returns 1.',
  guardrail:
    'Player 2 completes (0,2), (1,1), (2,0). The calls return [0, 0, 0, 0, 0, 2]. Counting both players as +1 would declare a winner on move 4, when row 0 holds three marks from two players.',
  proof:
    'Each move updates a fixed set of totals, so it terminates. Complexity: O(1) per move time and O(n) space.',
  complexity: { time: 'O(1) per move', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Row 0 reaches 3',
      objective: 'Return 1 when player 1 fills the top row.',
      prompt:
        'Design Tic-Tac-Toe: n is 3, and the moves are (0,0) P1, (1,0) P2, (0,1) P1, (1,1) P2, (0,2) P1. Which pattern fits?',
      correct: 'Return [0, 0, 0, 0, 1]. Row 0 reaches +3 on the last move.',
      distractors: [
        'Design Tic-Tac-Toe returns [0, 0, 1, 0, 1]. Two marks in a row are already a win.',
        'Design Tic-Tac-Toe returns [0, 0, 0, 0, 0]. A full row is noticed only at the end of the game.',
        'Design Tic-Tac-Toe returns [0, 0, 0, 2, 1]. Player 2 wins the column of the fourth move.',
      ],
      explanation:
        'Player 1 plays all three cells of row 0. The fourth move leaves that row at +2, and (0,2) brings it to +3.',
    },
    invariant: {
      title: 'Row 0 is short one mark',
      objective: 'Say the row total before the winning cell.',
      prompt:
        'Design Tic-Tac-Toe, just after (0,1) by player 1 on the size-3 board: what must stay true?',
      correct: 'Row 0 is +2. Cell (0,2) is still empty.',
      distractors: [
        'Design Tic-Tac-Toe already has row 0 at +3. The third mark is counted early.',
        'Design Tic-Tac-Toe has row 0 at 0. Player 2 marks cancel player 1 marks in that row.',
        'Design Tic-Tac-Toe has the main diagonal at +3. The two player 1 cells sit on it.',
      ],
      explanation:
        'The player 1 cells so far in row 0 are (0,0) and (0,1). Player 2 has not played in that row.',
    },
    move: {
      title: 'The third cell of row 0',
      objective: 'Recall the move that reaches n.',
      prompt: 'Design Tic-Tac-Toe: row 0 is +2, and player 1 plays (0,2). What is next?',
      correct: 'Row 0 becomes +3. The move returns 1.',
      distractors: [
        'Design Tic-Tac-Toe returns 0. A row wins only when the column total also reaches 3.',
        'Design Tic-Tac-Toe returns 2. The previous player still owns the row.',
        'Design Tic-Tac-Toe adds 1 to every row. One move fills the board.',
      ],
      explanation:
        '(0,2) is the last cell of row 0, and it is not on the main diagonal. That row total is the one that reaches n.',
    },
    guardrail: {
      title: 'Opposite signs',
      objective: 'Do not treat every mark as +1.',
      prompt:
        'Design Tic-Tac-Toe: player 2 completes (0,2), (1,1), and (2,0) on a size-3 board. What must you check?',
      correct: 'Return [0, 0, 0, 0, 0, 2]. The anti-diagonal reaches -3 on the last move.',
      distractors: [
        'Design Tic-Tac-Toe returns a winner on move 4. Row 0 holds three marks, so the players do not matter.',
        'Design Tic-Tac-Toe returns 1. The anti-diagonal belongs to player 1.',
        'Design Tic-Tac-Toe returns [0, 0, 1]. A board of size 2 is the only anti-diagonal that counts.',
      ],
      explanation:
        'Player 2 contributes -1. On move 4, row 0 holds marks from both players and its total is +1, not 3.',
    },
    proof: {
      title: 'Prove Design Tic-Tac-Toe',
      objective: 'Justify why each move finishes.',
      prompt: 'What proves Design Tic-Tac-Toe terminates with a winner or 0?',
      correct:
        'Each move updates a fixed set of totals, so it terminates. Complexity: O(1) per move time and O(n) space.',
      distractors: [
        'Design Tic-Tac-Toe scans the whole board after every move, so the time is O(n²) per move.',
        'Design Tic-Tac-Toe stores only the last cell, so the extra space is O(1).',
        'Design Tic-Tac-Toe replays every earlier move from the start and can loop forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DETECT_CYCLE_TRAINING: ProblemDojoTrainingModel = {
  family: 'graph-traversal',
  pattern: 'Cycle detection DFS',
  statement:
    'Color a node grey when the search enters it and black when it leaves. An edge into a grey node is a cycle. An edge into a black node is a finished node, so it is skipped.',
  scenario:
    'Detect Cycle visible case: edges 0→1, 1→2, 2→0, and 2→3. The search returns true on the edge 2→0.',
  invariant: 'At node 2 the stack is 0, 1, 2. Node 0 is still grey.',
  nextMove: 'The edge 2→0 hits grey 0, so the answer is true. Node 3 is not visited.',
  guardrail:
    'Edges 0→1, 0→2, 1→3, 2→3, and 3→4 return false. When 2 looks at 3, 3 is already black.',
  proof:
    'Each node is entered once and each edge is followed once, so it terminates. Complexity: O(V+E) time and O(V) space.',
  complexity: { time: 'O(V+E)', space: 'O(V)' },
  gates: {
    recognize: {
      title: '2 points back at 0',
      objective: 'Catch the edge into a node still on the stack.',
      prompt: 'Detect Cycle: the edges are 0→1, 1→2, 2→0, and 2→3. Which pattern fits?',
      correct: 'Return true. The edge 2→0 hits 0 while 0 is still grey.',
      distractors: [
        'Detect Cycle returns false. A node can point back at an ancestor and stay acyclic.',
        'Detect Cycle returns true only after visiting 3 and 4. The tail must be finished first.',
        'Detect Cycle returns false. 2→0 is the same edge as 0→2 written twice.',
      ],
      explanation:
        'The search enters 0, then 1, then 2. From 2, 0 is still on the stack, so 2→0 closes a cycle before 3 is opened.',
    },
    invariant: {
      title: '0, 1, and 2 are grey',
      objective: 'Say who is still on the stack at node 2.',
      prompt: 'Detect Cycle, just as the search arrives at 2 in 0→1→2→0: what must stay true?',
      correct: 'The stack is 0, 1, 2. Node 0 is grey, not black.',
      distractors: [
        'Detect Cycle has already colored 0 black. Entering 1 finishes 0.',
        'Detect Cycle has only 2 on the stack. Ancestors are popped before the child is entered.',
        'Detect Cycle has colored 3 grey. The extra edge 2→3 is taken before 2→0.',
      ],
      explanation:
        'A node stays grey until every outgoing edge has been tried. 0 and 1 are still waiting when 2 is entered.',
    },
    move: {
      title: 'Stop on the grey hit',
      objective: 'Recall what 2→0 decides.',
      prompt: 'Detect Cycle: the stack is 0, 1, 2, and the next edge from 2 is 2→0. What is next?',
      correct: 'Return true. 0 is grey. Node 3 is not visited.',
      distractors: [
        'Detect Cycle follows 2→3 first. Edges are tried from the highest neighbor.',
        'Detect Cycle colors 0 black and keeps searching. A grey hit is only a cross edge.',
        'Detect Cycle returns false. The path 0→1→2 has no repeated node yet.',
      ],
      explanation:
        '0 is still on the stack, so 2→0 is a back edge. The search reports the cycle immediately.',
    },
    guardrail: {
      title: 'Black is not a cycle',
      objective: 'Skip an edge into a finished node.',
      prompt: 'Detect Cycle: the edges are 0→1, 0→2, 1→3, 2→3, and 3→4. What must you check?',
      correct: 'Return false. When 2 looks at 3, 3 is already black.',
      distractors: [
        'Detect Cycle returns true. Two edges into 3 close a cycle.',
        'Detect Cycle returns true. 0 reaches 3 by two paths, so 3 is grey twice.',
        'Detect Cycle returns false only if 4 is missing. A node with two parents is always a cycle.',
      ],
      explanation:
        'The first path finishes 3 and colors it black. The later edge 2→3 reaches a finished node, so it does not close a cycle.',
    },
    proof: {
      title: 'Prove Detect Cycle',
      objective: 'Justify why the search finishes.',
      prompt: 'What proves Detect Cycle terminates with true or false?',
      correct:
        'Each node is entered once and each edge is followed once, so it terminates. Complexity: O(V+E) time and O(V) space.',
      distractors: [
        'Detect Cycle restarts from every edge, so the time is O(E²).',
        'Detect Cycle stores only the current node, so the extra space is O(1).',
        'Detect Cycle can re-enter a black node and loop forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DETECT_LOOP_TRAINING: ProblemDojoTrainingModel = {
  family: 'two-pointers',
  pattern: 'Floyd cycle',
  statement:
    'Slow steps once and fast steps twice. When they meet, a loop exists. Reset one pointer to the head and walk both one step at a time; the next meeting is the loop entry. If fast runs off the end, there is no loop.',
  scenario:
    'Linked List Cycle II visible case: [1,2,3,4,5] with the tail back at index 1 returns the node of value 2. The first meeting is index 4, value 5.',
  invariant:
    'After the collision, slow is back at the head, value 1, and fast is still at index 4, value 5.',
  nextMove:
    'Both step once. Slow moves to index 1, and fast moves from the tail back to index 1. They meet on value 2.',
  guardrail:
    '[1,2,3] with the tail back at the head returns value 1. The first meeting is already the head, so the second phase compares before it steps. Stepping first returns value 2.',
  proof:
    'Each step moves forward along the list, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Entry is 2',
      objective: 'Return the node the tail points at.',
      prompt:
        'Linked List Cycle II: the list is [1,2,3,4,5], and the tail points back at index 1. Which pattern fits?',
      correct: 'Return the node of value 2. The runners first meet at index 4, value 5.',
      distractors: [
        'Linked List Cycle II returns the node of value 5. The first meeting is the loop entry.',
        'Linked List Cycle II returns null. A list that revisits 2 has no loop.',
        'Linked List Cycle II returns the node of value 1. The head is always the entry.',
      ],
      explanation:
        'Slow and fast first collide on 5. One pointer returns to 1, and one lockstep step brings both to 2.',
    },
    invariant: {
      title: 'Head and the meeting point',
      objective: 'Say where the two pointers stand after the reset.',
      prompt:
        'Linked List Cycle II, just after slow and fast collide on [1,2,3,4,5] and slow is reset: what must stay true?',
      correct: 'Slow is at value 1. Fast is still at index 4, value 5.',
      distractors: [
        'Linked List Cycle II has both pointers at value 2. The reset moves both of them.',
        'Linked List Cycle II has fast back at the head. Slow stays on the meeting point.',
        'Linked List Cycle II has already finished. The first meeting is the answer.',
      ],
      explanation:
        'Only the pointer that will walk the stem returns to the head. The other stays where the collision happened.',
    },
    move: {
      title: 'One step to 2',
      objective: 'Recall the lockstep step.',
      prompt:
        'Linked List Cycle II: slow is at value 1 and fast is at value 5, and the tail points at index 1. What is next?',
      correct: 'Both step once and meet on value 2. That node is the loop entry.',
      distractors: [
        'Linked List Cycle II steps fast twice. Fast keeps its race speed in the second phase.',
        'Linked List Cycle II meets on value 3. The entry is the node after the tail target.',
        'Linked List Cycle II meets on value 5 again. The second walk stays inside the meeting point.',
      ],
      explanation:
        'From the head, one step lands on 2. From the tail, the loop link also lands on 2.',
    },
    guardrail: {
      title: 'Compare before the first step',
      objective: 'Keep the head when the meeting is already there.',
      prompt:
        'Linked List Cycle II: the list is [1,2,3], and the tail points back at the head. What must you check?',
      correct:
        'Return the node of value 1. The runners already meet at the head, so the second phase does not step first.',
      distractors: [
        'Linked List Cycle II returns the node of value 2. The second phase always steps once before comparing.',
        'Linked List Cycle II returns null. A loop that includes the head is not a loop.',
        'Linked List Cycle II returns the node of value 3. The tail is the entry.',
      ],
      explanation:
        'The first collision is the head itself. Comparing before the lockstep walk reports value 1; stepping first reports value 2.',
    },
    proof: {
      title: 'Prove Linked List Cycle II',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Linked List Cycle II terminates with the entry or null?',
      correct:
        'Each step moves forward along the list, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Linked List Cycle II stores every visited node, so the extra space is O(n).',
        'Linked List Cycle II checks every pair of nodes, so the time is O(n²).',
        'Linked List Cycle II can circle the loop without the two pointers ever meeting.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DETECT_SQUARES_TRAINING: ProblemDojoTrainingModel = {
  family: 'hash-map',
  pattern: 'Point-frequency map with diagonal enumeration',
  statement:
    'Count how many times each point was added. A stored point is a diagonal corner when its horizontal and vertical distances from the query are equal and not zero. The ways are that count times the two other corners.',
  scenario: 'Detect Squares visible case: add (0,0), (0,1), and (1,0). count(1,1) returns 1.',
  invariant: 'The counts are (0,0) once, (0,1) once, and (1,0) once. (1,1) is not stored.',
  nextMove:
    '(0,0) is one away on both axes. (0,1) and (1,0) are each stored once, so the product is 1 × 1 × 1.',
  guardrail:
    'Two adds of (0,0), plus (0,1), (1,0), (3,1), (3,3), and (1,3), and a stored (1,1). count(1,1) returns 3. The query does not pair with itself. count(3,1) returns 1.',
  proof:
    'Each count scans the stored points once, so it terminates. Complexity: O(1) add · O(p) count time and O(p) space.',
  complexity: { time: 'O(1) add · O(p) count', space: 'O(p)' },
  gates: {
    recognize: {
      title: 'One square on (1,1)',
      objective: 'Complete the square from the three stored corners.',
      prompt:
        'Detect Squares: the adds are (0,0), (0,1), and (1,0). The query is (1,1). Which pattern fits?',
      correct: 'Return 1. (0,0) is the diagonal corner, and the product is 1 × 1 × 1.',
      distractors: [
        'Detect Squares returns 0. (1,1) was never added, so no square can include it.',
        'Detect Squares returns 3. Every stored point pairs with the query.',
        'Detect Squares returns 2. (0,1) and (1,0) are each a separate square.',
      ],
      explanation:
        '(0,0) is one away from (1,1) on both axes. The other corners (0,1) and (1,0) are stored once each.',
    },
    invariant: {
      title: 'Three corners, query absent',
      objective: 'Say what is stored before the count.',
      prompt: 'Detect Squares, just after (0,0), (0,1), and (1,0) are added: what must stay true?',
      correct: '(0,0), (0,1), and (1,0) are each stored once. (1,1) is absent.',
      distractors: [
        'Detect Squares has already stored (1,1). A count inserts the query.',
        'Detect Squares stores (0,0) twice. The two side points share that key.',
        'Detect Squares stores only (0,0). Points on an axis are dropped.',
      ],
      explanation:
        'add increments the count of the point it is given. The query is not inserted by count.',
    },
    move: {
      title: 'Multiply the three corners',
      objective: 'Recall the product for (0,0).',
      prompt:
        'Detect Squares: the query is (1,1), and (0,0), (0,1), and (1,0) are each stored once. What is next?',
      correct: 'Use (0,0) as the diagonal. Add 1 × 1 × 1. The total is 1.',
      distractors: [
        'Detect Squares skips (0,0). A diagonal corner must share x with the query.',
        'Detect Squares adds 1 for (0,1) and 1 for (1,0). Each side point is its own square.',
        'Detect Squares adds 0. The query is missing, so the product is empty.',
      ],
      explanation:
        'The distances from (1,1) to (0,0) match. The remaining corners are (0,1) and (1,0), one copy each.',
    },
    guardrail: {
      title: 'Repeats multiply',
      objective: 'Count two copies of a corner, and skip the query itself.',
      prompt:
        'Detect Squares: (0,0) was added twice, (1,1) is stored, and the side-2 corners (3,3), (3,1), and (1,3) are stored. What must you check?',
      correct: 'count(1,1) returns 3. count(3,1) returns 1. (1,1) does not pair with itself.',
      distractors: [
        'Detect Squares returns 1 for count(1,1). A repeated point still counts once.',
        'Detect Squares returns 4 for count(1,1). The stored query pairs with itself and adds another way.',
        'Detect Squares returns 0 for count(3,1). A second square size replaces the first.',
      ],
      explanation:
        'Two copies of (0,0) make two ways for the side-1 square, and the side-2 corners add one more. The query shares x with itself, so it is skipped.',
    },
    proof: {
      title: 'Prove Detect Squares',
      objective: 'Justify why a count finishes.',
      prompt: 'What proves Detect Squares terminates with the number of squares?',
      correct:
        'Each count scans the stored points once, so it terminates. Complexity: O(1) add · O(p) count time and O(p) space.',
      distractors: [
        'Detect Squares checks every pair of stored points, so the count time is O(p²).',
        'Detect Squares stores nothing beyond the last point, so the extra space is O(1).',
        'Detect Squares can recount the same corner forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DETONATE_BOMBS_TRAINING: ProblemDojoTrainingModel = {
  family: 'graph-traversal',
  pattern: 'Directed graph + DFS from each node',
  statement:
    'Bomb i reaches bomb j when the squared distance from i to j is at most the squared radius of i. Detonating one bomb detonates everything it can reach. The answer is the largest of those sets.',
  scenario:
    'Detonate the Maximum Bombs visible case: bombs at (10,10), (13,13), (16,16), and (19,19), each of radius 5, plus (40,40) of radius 1. The answer is 4.',
  invariant:
    'Neighbors along that diagonal are 18 apart in the square, and 5 squared is 25. Bomb 4 is not among them.',
  nextMove:
    'Start at bomb 0. It reaches 1, 1 reaches 2, and 2 reaches 3. The chain size is 4, and bomb 4 stays intact.',
  guardrail:
    'Bombs at (0,0) and (10,0), each of radius 6, both reach (5,0) of radius 1. The answer is 2. The small bomb reaches neither, and the outer bombs are 100 apart in the square.',
  proof:
    'Each start walks its outgoing edges once, so it terminates. Complexity: O(n³) time and O(n²) space.',
  complexity: { time: 'O(n³)', space: 'O(n²)' },
  gates: {
    recognize: {
      title: 'Four in a chain',
      objective: 'Count the diagonal and leave the far bomb.',
      prompt:
        'Detonate the Maximum Bombs: four bombs of radius 5 sit at (10,10), (13,13), (16,16), and (19,19), and one bomb of radius 1 sits at (40,40). Which pattern fits?',
      correct: 'Return 4. Bomb 0 reaches 1, then 2, then 3. Bomb 4 stays intact.',
      distractors: [
        'Detonate the Maximum Bombs returns 5. Every bomb is inside the first blast.',
        'Detonate the Maximum Bombs returns 2. A bomb reaches only its nearest neighbor.',
        'Detonate the Maximum Bombs returns 1. Equal radii never reach each other.',
      ],
      explanation:
        'A step of 3 and 3 is 18 in the square, and 25 covers it. The next step of 6 and 6 is 72, so the chain has to pass through the middle bombs. Bomb 4 is far outside.',
    },
    invariant: {
      title: '18 is inside 25',
      objective: 'Say which pairs the radius covers.',
      prompt:
        'Detonate the Maximum Bombs, before any chain starts on the five bombs: what must stay true?',
      correct:
        'Each diagonal neighbor is 18 in the square, and 25 covers that. Bomb 4 is not covered.',
      distractors: [
        'Detonate the Maximum Bombs has bomb 0 covering bomb 2 directly. 72 is within 25.',
        'Detonate the Maximum Bombs has bomb 4 covering bomb 0. A radius of 1 reaches across the board.',
        'Detonate the Maximum Bombs has no edges. Squared distance is never compared with the squared radius.',
      ],
      explanation:
        '3 squared plus 3 squared is 18, and 5 squared is 25. 6 squared plus 6 squared is 72, which 25 does not cover.',
    },
    move: {
      title: '0, then 1, then 2, then 3',
      objective: 'Recall the chain from bomb 0.',
      prompt:
        'Detonate the Maximum Bombs: bomb 0 can reach bomb 1, and the later bombs continue the diagonal. What is next?',
      correct: 'Detonate 0, then 1, then 2, then 3. The size is 4. Bomb 4 stays intact.',
      distractors: [
        'Detonate the Maximum Bombs stops after bomb 1. A reached bomb does not detonate its own neighbors.',
        'Detonate the Maximum Bombs also detonates bomb 4 from bomb 3. The chain keeps going until the board is empty.',
        'Detonate the Maximum Bombs starts at bomb 4. The smallest radius is tried first.',
      ],
      explanation:
        'The search follows the one neighbor that is inside the radius, and that neighbor does the same. Bomb 4 is never entered.',
    },
    guardrail: {
      title: 'Reach is one way',
      objective: 'Do not walk an edge backward.',
      prompt:
        'Detonate the Maximum Bombs: bombs at (0,0) and (10,0) have radius 6, and the bomb at (5,0) has radius 1. What must you check?',
      correct:
        'Return 2. Each outer bomb reaches the middle one, and the middle one reaches nobody.',
      distractors: [
        'Detonate the Maximum Bombs returns 3. An edge that exists one way also exists the other way.',
        'Detonate the Maximum Bombs returns 1. A radius of 6 cannot cover a gap of 5.',
        'Detonate the Maximum Bombs returns 3. The two outer bombs reach each other because both have radius 6.',
      ],
      explanation:
        '25 is within 36, so each outer bomb reaches the middle. The middle radius squared is 1, so it reaches neither, and 100 is beyond 36, so the outer bombs miss each other.',
    },
    proof: {
      title: 'Prove Detonate the Maximum Bombs',
      objective: 'Justify why every start finishes.',
      prompt: 'What proves Detonate the Maximum Bombs terminates with the largest chain?',
      correct:
        'Each start walks its outgoing edges once, so it terminates. Complexity: O(n³) time and O(n²) space.',
      distractors: [
        'Detonate the Maximum Bombs tries one start only, so the time is O(n).',
        'Detonate the Maximum Bombs stores a single counter, so the extra space is O(1).',
        'Detonate the Maximum Bombs can re-enter a detonated bomb and loop forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DIAGONAL_TRAVERSE_TRAINING: ProblemDojoTrainingModel = {
  family: 'simulation',
  pattern: 'Direction-switching matrix simulation',
  statement:
    'Start at the top-left heading up-right. On the top row, step right and head down-left. On the last column, step down and head down-left. On the last row, step right and head up-right. On the first column, step down and head up-right.',
  scenario:
    'Diagonal Traverse visible case: [[1,2,3],[4,5,6],[7,8,9]] returns [1, 2, 4, 7, 5, 3, 6, 8, 9].',
  invariant:
    'After 1 is taken, the cursor is on the top row, so the next cell is 2 and the direction becomes down-left.',
  nextMove:
    '2 steps down-left to 4. The first column then steps down to 7 and heads up-right, so the next reads are 5 and 3.',
  guardrail:
    '[[1,2,3],[4,5,6]] returns [1, 2, 4, 5, 3, 6]. From 5 the climb reaches 3, then the walk steps down to 6. Bounding the columns by the two rows stops before that last column.',
  proof: 'Each cell is read once, so it terminates. Complexity: O(m·n) time and O(1) extra space.',
  complexity: { time: 'O(m·n)', space: 'O(1) extra' },
  gates: {
    recognize: {
      title: 'Zigzag through 1 to 9',
      objective: 'Read the three-by-three grid in diagonal order.',
      prompt: 'Diagonal Traverse: the grid is [[1,2,3],[4,5,6],[7,8,9]]. Which pattern fits?',
      correct: 'Return [1, 2, 4, 7, 5, 3, 6, 8, 9].',
      distractors: [
        'Diagonal Traverse returns [1, 2, 3, 6, 5, 4, 7, 8, 9]. The walk follows rows.',
        'Diagonal Traverse returns [1, 4, 7, 2, 5, 8, 3, 6, 9]. The walk follows columns.',
        'Diagonal Traverse returns [1, 2, 3, 4, 5, 6, 7, 8, 9]. Diagonals are read left to right only.',
      ],
      explanation:
        '1 turns right to 2, 2 goes down-left to 4, and the first column turns down to 7. The climb then reads 5 and 3.',
    },
    invariant: {
      title: 'Top row turns right',
      objective: 'Say where the walk goes after the first cell.',
      prompt:
        'Diagonal Traverse, just after 1 is taken from the top-left of [[1,2,3],[4,5,6],[7,8,9]]: what must stay true?',
      correct: 'The next cell is 2. The direction is now down-left.',
      distractors: [
        'Diagonal Traverse steps up-right off the grid. The top row does not turn.',
        'Diagonal Traverse steps down to 4. The first move follows the column.',
        'Diagonal Traverse has already taken 2 and 4. The turn happens after the whole diagonal.',
      ],
      explanation:
        'Up-right cannot leave the top row, so the walk steps right onto 2 and reverses.',
    },
    move: {
      title: '4, then down to 7',
      objective: 'Recall the turn on the first column.',
      prompt:
        'Diagonal Traverse: 2 has just stepped to 4, and the direction is down-left. What is next?',
      correct: 'Step down to 7 and head up-right. The next reads are 5, then 3.',
      distractors: [
        'Diagonal Traverse steps left off the grid. The first column keeps going down-left.',
        'Diagonal Traverse steps right to 5. A column border steps sideways before it reverses.',
        'Diagonal Traverse jumps to 3. The diagonal skips the bottom-left cell.',
      ],
      explanation:
        'Down-left cannot leave the first column. The walk steps down onto 7 and heads up-right through 5 to 3.',
    },
    guardrail: {
      title: 'The last column still exists',
      objective: 'Do not size the columns by the row count.',
      prompt:
        'Diagonal Traverse: the grid is [[1,2,3],[4,5,6]], two rows and three columns. What must you check?',
      correct:
        'Return [1, 2, 4, 5, 3, 6]. From 5 the climb reaches 3, then the walk steps down to 6.',
      distractors: [
        'Diagonal Traverse returns [1, 2, 4, 5]. Column 2 is out of range because there are only two rows.',
        'Diagonal Traverse returns [1, 2, 3, 4, 5, 6]. A wide grid is read by rows.',
        'Diagonal Traverse returns [1, 4, 2, 5, 3, 6]. Every diagonal is read downward.',
      ],
      explanation:
        'The third column is real. From 5 the up-right step lands on 3, and the last column then steps down to 6.',
    },
    proof: {
      title: 'Prove Diagonal Traverse',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Diagonal Traverse terminates with every cell once?',
      correct:
        'Each cell is read once, so it terminates. Complexity: O(m·n) time and O(1) extra space.',
      distractors: [
        'Diagonal Traverse stores every diagonal before writing it, so the extra space is O(m·n).',
        'Diagonal Traverse rescans the grid for each diagonal, so the time is O((m·n)²).',
        'Diagonal Traverse can bounce on a border and loop forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DICTIONARY_SPELL_TRAINING: ProblemDojoTrainingModel = {
  family: 'trie',
  pattern: 'Trie dictionary + spell suggest',
  statement:
    'search walks the letters and returns true only when the last node is marked as a whole word. suggest walks to the prefix, then visits children in letter order, and stops after the limit. A missing prefix returns nothing.',
  scenario:
    'Dictionary and Spell visible case: the words are cat, cats, car, and card. search("cat") is true, search("ca") is false, and suggest("ca", 3) returns ["car", "card", "cat"].',
  invariant:
    'The node for "ca" exists, and its word flag is off. Under it, the letter r comes before t.',
  nextMove:
    'The walk under r emits "car", then "card". The walk under t emits "cat". The limit is 3, so "cats" is not emitted.',
  guardrail:
    'bat is stored before ball, bad, and ban. suggest("ba", 3) returns ["bad", "ball", "ban"]. bat is cut. search("b") is false. suggest("c", 2) returns nothing.',
  proof:
    'Each call walks a finite path and stops at the limit, so it terminates. Complexity: O(L) add/search · O(P + K·L²) suggest time and O(total chars) space.',
  complexity: {
    time: 'O(L) add/search · O(P + K·L²) suggest',
    space: 'O(total chars)',
  },
  gates: {
    recognize: {
      title: 'ca is not a word',
      objective: 'Tell a stored word from a prefix, then list three suggestions.',
      prompt: 'Dictionary and Spell: the words are cat, cats, car, and card. Which pattern fits?',
      correct:
        'search("cat") is true. search("ca") is false. suggest("ca", 3) returns ["car", "card", "cat"].',
      distractors: [
        'Dictionary and Spell returns true for search("ca"). Every prefix that was walked is a word.',
        'Dictionary and Spell returns ["cat", "cats", "car"]. Suggestions follow insertion order.',
        'Dictionary and Spell returns ["car", "card", "cat", "cats"]. The limit includes every match.',
      ],
      explanation:
        '"cat" ends on a word flag. "ca" is only the shared prefix. Letter order under it is car, card, then cat, and the limit drops cats.',
    },
    invariant: {
      title: 'r before t',
      objective: 'Say what the prefix node holds.',
      prompt:
        'Dictionary and Spell, just before suggest("ca", 3) on cat, cats, car, and card: what must stay true?',
      correct: 'The "ca" node exists and is not a word. Its children are r, then t.',
      distractors: [
        'Dictionary and Spell has marked "ca" as a word. search("cat") also marks every prefix.',
        'Dictionary and Spell stores the children as t, then r. Insertion order is the walk order.',
        'Dictionary and Spell has no "ca" node. Only complete words are stored.',
      ],
      explanation:
        'car, card, cat, and cats all pass through "ca", and none of them ends there. Children are kept in letter order.',
    },
    move: {
      title: 'car, card, then cat',
      objective: 'Recall the three words the limit keeps.',
      prompt:
        'Dictionary and Spell: suggest("ca", 3) is walking, and r comes before t. What is next?',
      correct: 'Emit "car", then "card", then "cat". Stop before "cats".',
      distractors: [
        'Dictionary and Spell emits "cat" first. The first inserted word leads the list.',
        'Dictionary and Spell emits "cats" before "cat". A longer word is preferred.',
        'Dictionary and Spell emits only "car". A limit of 3 still returns one word per branch.',
      ],
      explanation:
        'Under r the words are car and then card. Under t the first word is cat. The fourth word, cats, is past the limit.',
    },
    guardrail: {
      title: 'The earliest word can be cut',
      objective: 'Keep letter order, and reject a bare prefix.',
      prompt:
        'Dictionary and Spell: bat is stored first, then ball, bad, and ban. What must you check?',
      correct:
        'suggest("ba", 3) returns ["bad", "ball", "ban"]. search("b") is false. suggest("c", 2) returns nothing.',
      distractors: [
        'Dictionary and Spell returns ["bat", "ball", "bad"]. The first stored words fill the limit.',
        'Dictionary and Spell returns true for search("b"). A prefix that leads to words is itself a word.',
        'Dictionary and Spell returns ["bat"] for suggest("c", 2). A missing prefix falls back to the whole dictionary.',
      ],
      explanation:
        'bad, ball, and ban come before bat in letter order, so bat is the one the limit drops. "b" has no word flag, and "c" has no node.',
    },
    proof: {
      title: 'Prove Dictionary and Spell',
      objective: 'Justify why each call finishes.',
      prompt: 'What proves Dictionary and Spell terminates with the flag or the suggestion list?',
      correct:
        'Each call walks a finite path and stops at the limit, so it terminates. Complexity: O(L) add/search · O(P + K·L²) suggest time and O(total chars) space.',
      distractors: [
        'Dictionary and Spell scans every stored word on a search, so the search time is O(total chars).',
        'Dictionary and Spell stores only the last word, so the extra space is O(1).',
        'Dictionary and Spell can revisit a letter node and loop forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ADD_PARENTHESES_TRAINING: ProblemDojoTrainingModel = {
  family: 'dynamic-programming',
  pattern: 'Divide-and-conquer with memoization',
  statement:
    'Split at every operator. Evaluate every grouping of the left piece and every grouping of the right piece, then apply that operator to each pair. A piece with no operator is its number, and a run of digits is one number.',
  scenario: 'Different Ways to Add Parentheses visible case: "2-1-1" returns [0, 2].',
  invariant: 'The first minus splits into 2 and "1-1". The second minus splits into "2-1" and 1.',
  nextMove: '1-1 is 0, so 2-0 is 2. 2-1 is 1, so 1-1 is 0.',
  guardrail:
    '"10+5*2" returns [20, 30]. 10+(5*2) is 20 and (10+5)*2 is 30. Reading one digit at a time breaks the 10.',
  proof:
    'Each split shortens the expression, so it terminates. Complexity: O(C_n) time and O(C_n) space.',
  complexity: { time: 'O(C_n)', space: 'O(C_n)' },
  gates: {
    recognize: {
      title: 'Both groupings of 2-1-1',
      objective: 'Keep the value from each place the minus can sit.',
      prompt: 'Different Ways to Add Parentheses: the expression is "2-1-1". Which pattern fits?',
      correct: 'Return [0, 2]. (2-1)-1 is 0, and 2-(1-1) is 2.',
      distractors: [
        'Different Ways to Add Parentheses returns [0]. The expression is read only from left to right.',
        'Different Ways to Add Parentheses returns [2]. The right side is always grouped first.',
        'Different Ways to Add Parentheses returns [1]. The two ones cancel before the 2 is used.',
      ],
      explanation:
        'Each operator is a split. The first minus combines 2 with 0. The second minus combines 1 with 1.',
    },
    invariant: {
      title: 'Two places to split',
      objective: 'Say which pieces the two minuses create.',
      prompt:
        'Different Ways to Add Parentheses, before either split of "2-1-1" is combined: what must stay true?',
      correct: 'One split is 2 and "1-1". The other split is "2-1" and 1.',
      distractors: [
        'Different Ways to Add Parentheses has only the split 2 and "1-1". The second minus is not a split.',
        'Different Ways to Add Parentheses splits into three numbers at once. Both minuses are applied together.',
        'Different Ways to Add Parentheses has already stored 0. The combine happens before the sides are known.',
      ],
      explanation:
        'Every operator is tried as the root of the grouping. The two minuses give the two different pairs of pieces.',
    },
    move: {
      title: '0 from the first, 2 from the second',
      objective: 'Recall both combines.',
      prompt: 'Different Ways to Add Parentheses: "1-1" is 0 and "2-1" is 1. What is next?',
      correct: 'Combine 2-0 to get 2. Combine 1-1 to get 0. The values are 0 and 2.',
      distractors: [
        'Different Ways to Add Parentheses keeps only 2-0. The second split is discarded.',
        'Different Ways to Add Parentheses adds the two sides, so both splits produce 2.',
        'Different Ways to Add Parentheses combines 2 with 1 and with 1 again, producing 0 only.',
      ],
      explanation:
        'The operator between the two finished sides is applied to every pair. Here each side has one value.',
    },
    guardrail: {
      title: '10 is one number',
      objective: 'Read a multi-digit number as a single leaf.',
      prompt: 'Different Ways to Add Parentheses: the expression is "10+5*2". What must you check?',
      correct: 'Return [20, 30]. 10+(5*2) is 20, and (10+5)*2 is 30.',
      distractors: [
        'Different Ways to Add Parentheses returns [30]. Multiplication is always done before addition.',
        'Different Ways to Add Parentheses returns [20]. The plus is always the outer operator.',
        'Different Ways to Add Parentheses returns [12, 7]. The digits 1 and 0 are separate numbers.',
      ],
      explanation:
        'A span with no operator is parsed as one integer. 10 stays 10, then the plus and the times are the two splits.',
    },
    proof: {
      title: 'Prove Different Ways to Add Parentheses',
      objective: 'Justify why every grouping finishes.',
      prompt: 'What proves Different Ways to Add Parentheses terminates with every value?',
      correct:
        'Each split shortens the expression, so it terminates. Complexity: O(C_n) time and O(C_n) space.',
      distractors: [
        'Different Ways to Add Parentheses tries one left-to-right pass, so the time is O(n).',
        'Different Ways to Add Parentheses stores only the latest value, so the extra space is O(1).',
        'Different Ways to Add Parentheses can resplit a finished number and loop forever.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const NEAREST_STORES_TRAINING: ProblemDojoTrainingModel = {
  family: 'math',
  pattern: 'Brute-force nearest store by distance',
  statement:
    'For each customer, scan every store and keep the minimum squared distance. Reset that best before the next customer. Compare dx² + dy², and do not take a square root.',
  scenario:
    'Distance of Nearest Stores visible case: stores (0,0) and (4,0), customers (1,1) and (3,2), returns [2, 5].',
  invariant:
    'The best for the current customer is the smallest squared distance among stores already checked. It starts empty for every customer.',
  nextMove:
    'Customer (1,1) measures 2 then 10, so the best stays 2. Customer (3,2) measures 13 then 5, so the best becomes 5.',
  guardrail:
    'Carrying the best of 2 into customer (3,2) never updates, because 13 and 5 are both larger than 2. The second entry must be 5, not 2.',
  proof:
    'Each customer checks every store once, so it terminates. Complexity: O(s * c) time and O(1) space.',
  complexity: { time: 'O(s * c)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Squared distances 2 and 5',
      objective: 'Keep the nearer store for each customer.',
      prompt:
        'Distance of Nearest Stores: stores are (0,0) and (4,0). Customers are (1,1) and (3,2). Which pattern fits?',
      correct: 'Return [2, 5]. (1,1) is 2 from (0,0). (3,2) is 5 from (4,0).',
      distractors: [
        'Distance of Nearest Stores returns [10, 13]. Each customer keeps the farther store.',
        'Distance of Nearest Stores returns [2, 2]. The first customer’s best is reused.',
        'Distance of Nearest Stores returns [1.41, 2.24]. Each squared distance is replaced by its square root.',
      ],
      explanation:
        'Squared distance is dx² + dy². The first customer’s nearer store is 2. The second customer’s nearer store is 5.',
    },
    invariant: {
      title: 'Best belongs to one customer',
      objective: 'Reset the best when a new customer starts.',
      prompt:
        'Distance of Nearest Stores, after customer (1,1) records 2 and before customer (3,2) is scanned: what must stay true?',
      correct: 'The best is empty again. Customer (3,2) has not measured a store yet.',
      distractors: [
        'Distance of Nearest Stores keeps best at 2. The next customer starts from the previous best.',
        'Distance of Nearest Stores has already stored 5. The second customer is finished before its scan.',
        'Distance of Nearest Stores shares one best across both customers. Only the global minimum is kept.',
      ],
      explanation:
        'Each customer starts with no measurement. The recorded 2 stays in the result and does not seed the next scan.',
    },
    move: {
      title: '10 loses, then 5 wins',
      objective: 'Recall both comparisons.',
      prompt: 'Distance of Nearest Stores: customer (1,1) has measured 2. What is next?',
      correct:
        'Store (4,0) is 10, so the best stays 2. Then customer (3,2) measures 13, then replaces it with 5.',
      distractors: [
        'Distance of Nearest Stores replaces 2 with 10. The later store always wins.',
        'Distance of Nearest Stores stops after store (0,0). Customer (3,2) records 13.',
        'Distance of Nearest Stores adds the two distances, so customer (1,1) records 12.',
      ],
      explanation:
        'A larger squared distance is ignored. The next customer resets, then 5 replaces 13.',
    },
    guardrail: {
      title: 'Do not carry 2 forward',
      objective: 'Reject a best that belongs to the previous customer.',
      prompt:
        'Distance of Nearest Stores: the best of 2 is still set when customer (3,2) starts. What must you check?',
      correct:
        'Reset first. Otherwise 13 and 5 both lose to 2, and the result is [2, 2] instead of [2, 5].',
      distractors: [
        'Distance of Nearest Stores should keep 2. A smaller best from an earlier customer is still valid.',
        'Distance of Nearest Stores should take square roots before comparing. 5 would then beat 2.',
        'Distance of Nearest Stores should sort the stores by x. The nearest store is then the closest x.',
      ],
      explanation:
        'The best is per customer. 5 is larger than 2, so a carried best hides the real nearest store.',
    },
    proof: {
      title: 'Prove Distance of Nearest Stores',
      objective: 'Justify why every customer finishes.',
      prompt:
        'What proves Distance of Nearest Stores terminates with the nearest squared distances?',
      correct:
        'Each customer checks every store once, so it terminates. Complexity: O(s * c) time and O(1) space.',
      distractors: [
        'Distance of Nearest Stores binary-searches the stores, so the time is O(c log s).',
        'Distance of Nearest Stores stores a distance matrix, so the extra space is O(s * c).',
        'Distance of Nearest Stores can rescan a customer forever when two stores tie.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DISTINCT_SUBSEQ_TRAINING: ProblemDojoTrainingModel = {
  family: 'dynamic-programming',
  pattern: 'Subsequence-count dynamic programming',
  statement:
    'dp[i][j] is how many ways the first i letters of s form the first j letters of t. On a mismatch, copy the skip from the row above. On a match, add that skip to the diagonal take. An empty target is 1 way. An empty source forms nothing else.',
  scenario: 'Distinct Subsequences visible case: "babgbag" against "bag" fills dp[7][3] = 5.',
  invariant:
    'Every source prefix forms the empty target in 1 way. The empty source forms no letter of "bag".',
  nextMove:
    'The last g matches. The skip above is 1 and the diagonal take is 4, so the cell is 1 + 4 = 5.',
  guardrail:
    'Keeping only the skip on that match leaves 1 and drops the 4 ways that use this g. "rabbbit" against "rabbit" is 3, not the single left-to-right match.',
  proof:
    'Each cell is filled once from earlier cells, so it terminates. Complexity: O(m*n) time and O(m*n) space.',
  complexity: { time: 'O(m*n)', space: 'O(m*n)' },
  gates: {
    recognize: {
      title: 'Five ways to form bag',
      objective: 'Count different index choices, not one spelling.',
      prompt: 'Distinct Subsequences: s is "babgbag" and t is "bag". Which pattern fits?',
      correct: 'Return 5. The five index choices of b, a, and g are different subsequences.',
      distractors: [
        'Distinct Subsequences returns 1. One left-to-right spelling of bag is enough.',
        'Distinct Subsequences returns 3. Only the three b letters in babgbag are counted.',
        'Distinct Subsequences returns 7. Every letter of babgbag is its own subsequence.',
      ],
      explanation:
        'Two subsequences differ when they use different indexes of s. bag can be picked from babgbag in 5 ways.',
    },
    invariant: {
      title: 'Empty target is one way',
      objective: 'Keep the base column and the base row.',
      prompt:
        'Distinct Subsequences, before any letter of "babgbag" is paired with "bag": what must stay true?',
      correct: 'dp[0][0] through dp[7][0] are 1. dp[0][1], dp[0][2], and dp[0][3] are 0.',
      distractors: [
        'Distinct Subsequences sets every base cell to 0. The empty target has no way.',
        'Distinct Subsequences sets dp[0][3] to 1. The empty source already forms bag.',
        'Distinct Subsequences leaves the first column blank. Those cells are filled with the letters.',
      ],
      explanation:
        'Picking nothing forms the empty target once. No pick from an empty source can form b, a, or g.',
    },
    move: {
      title: 'Add 1 and 4',
      objective: 'Recall the last matching cell.',
      prompt:
        'Distinct Subsequences: the last g of "babgbag" matches the g of "bag". The skip above is 1 and the diagonal is 4. What is next?',
      correct: 'Add them. dp[7][3] = 1 + 4 = 5.',
      distractors: [
        'Distinct Subsequences copies the skip only, so dp[7][3] stays 1.',
        'Distinct Subsequences copies the diagonal only, so dp[7][3] stays 4.',
        'Distinct Subsequences multiplies 1 by 4, so dp[7][3] is 4.',
      ],
      explanation: 'A match may skip this letter or use it. Those two sets of ways are added.',
    },
    guardrail: {
      title: 'A match is skip plus take',
      objective: 'Do not drop the ways that use the matched letter.',
      prompt:
        'Distinct Subsequences: the last letters match, and only the cell above is copied. What must you check?',
      correct:
        'Add the diagonal too. Copying only the skip makes "babgbag" / "bag" return 1 instead of 5.',
      distractors: [
        'Distinct Subsequences is right to copy only the skip. A matched letter must be ignored.',
        'Distinct Subsequences should restart the row at 0. A match clears the earlier ways.',
        'Distinct Subsequences should return 3 for "babgbag" / "bag", the same count as "rabbbit" / "rabbit".',
      ],
      explanation:
        'The skip keeps ways that do not use this letter. The diagonal keeps ways that use it for the current target letter. "rabbbit" / "rabbit" is a different pair and returns 3.',
    },
    proof: {
      title: 'Prove Distinct Subsequences',
      objective: 'Justify why the table finishes.',
      prompt: 'What proves Distinct Subsequences terminates with the number of ways?',
      correct:
        'Each cell is filled once from earlier cells, so it terminates. Complexity: O(m*n) time and O(m*n) space.',
      distractors: [
        'Distinct Subsequences scans s once, so the time is O(m) and the extra space is O(1).',
        'Distinct Subsequences stores only the last row, so the extra space is O(n) while the time stays O(m*n).',
        'Distinct Subsequences can revisit a cell when two letters match and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const SPARSE_DOT_TRAINING: ProblemDojoTrainingModel = {
  family: 'two-pointers',
  pattern: 'Two-pointer merge of nonzero index-value pairs',
  statement:
    'Keep each vector as nonzero (index, value) pairs in increasing index order. Walk with one cursor each. Equal indexes multiply and both cursors step. The smaller index steps alone.',
  scenario: 'Dot Product of Two Sparse Vectors visible case: [1,0,0,2,3] · [0,3,0,4,0] returns 8.',
  invariant: 'Each cursor sits on the smallest still-unprocessed nonzero pair in its list.',
  nextMove:
    'Index 0 is only in the first list, then index 1 is only in the second. Index 3 is in both: 2×4 = 8. The leftover pair at index 4 has nothing to meet.',
  guardrail:
    '[2,3,0,5,0] · [0,4,0,6,7] returns 42, from 3×4 and 5×6. Stepping both cursors on a mismatch skips both matches and returns 0. Pairing the lists by position returns 61.',
  proof:
    'Each step drops one nonzero pair, so it terminates. Complexity: O(a + b) time and O(a + b) space.',
  complexity: { time: 'O(a + b)', space: 'O(a + b)' },
  gates: {
    recognize: {
      title: 'The shared index is 3',
      objective: 'Multiply only indexes stored in both lists.',
      prompt:
        'Dot Product of Two Sparse Vectors: the vectors are [1,0,0,2,3] and [0,3,0,4,0]. Which pattern fits?',
      correct:
        'Return 8. Index 3 is in both lists: 2×4. Index 4 is left over when the second list ends.',
      distractors: [
        'Dot Product of Two Sparse Vectors returns 6. It multiplies 1×3 and 2×0 and stops.',
        'Dot Product of Two Sparse Vectors returns 0. No index is stored in both lists.',
        'Dot Product of Two Sparse Vectors returns 12. It also multiplies the leftover 3 by 4.',
      ],
      explanation:
        'The nonzero pairs are (0,1), (3,2), (4,3) and (1,3), (3,4). Only index 3 is shared, and 2×4 is 8.',
    },
    invariant: {
      title: 'Cursors on the next pair',
      objective: 'Keep each cursor on the smallest remaining index.',
      prompt:
        'Dot Product of Two Sparse Vectors, after index 0 is skipped and before index 1 is skipped: what must stay true?',
      correct: 'The first cursor is on index 3. The second cursor is still on index 1.',
      distractors: [
        'Dot Product of Two Sparse Vectors has both cursors on index 3. The smaller index was skipped too.',
        'Dot Product of Two Sparse Vectors has finished. Index 0 had no partner, so the product is already 0.',
        'Dot Product of Two Sparse Vectors moved the second cursor. The larger index is the one that steps.',
      ],
      explanation:
        'Only the smaller index steps. Index 0 is behind index 1, so the first cursor moves and the second stays.',
    },
    move: {
      title: 'Skip 0, skip 1, then multiply',
      objective: 'Recall the one product in the sample.',
      prompt:
        'Dot Product of Two Sparse Vectors: the cursors are on index 0 and index 1. What is next?',
      correct:
        'Step the first cursor. Then step the second cursor. Then index 3 matches and 2×4 adds 8.',
      distractors: [
        'Dot Product of Two Sparse Vectors multiplies 1×3 now. The pair lists are zipped by position.',
        'Dot Product of Two Sparse Vectors steps both cursors. The mismatch drops index 3 as well.',
        'Dot Product of Two Sparse Vectors steps the second cursor first. Index 1 is larger, so it should move.',
      ],
      explanation:
        '0 is smaller than 1, so only the first cursor moves. Then 1 is smaller than 3, so only the second cursor moves. The next pair of indexes is equal.',
    },
    guardrail: {
      title: 'A mismatch steps one cursor',
      objective: 'Do not zip the pair lists by position.',
      prompt:
        'Dot Product of Two Sparse Vectors: the vectors are [2,3,0,5,0] and [0,4,0,6,7]. What must you check?',
      correct:
        'Return 42. Index 1 contributes 3×4 and index 3 contributes 5×6. Stepping both cursors on a mismatch returns 0.',
      distractors: [
        'Dot Product of Two Sparse Vectors returns 0. A mismatch should advance both cursors.',
        'Dot Product of Two Sparse Vectors returns 61. The pair lists are multiplied by position: 2×4, 3×6, and 5×7.',
        'Dot Product of Two Sparse Vectors returns 14. Only the last entries 2×7 are multiplied.',
      ],
      explanation:
        'Index 0 is only in the first vector and index 4 is only in the second. The two shared indexes are 1 and 3. Zipping by list position pairs the wrong values and totals 61.',
    },
    proof: {
      title: 'Prove Dot Product of Two Sparse Vectors',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Dot Product of Two Sparse Vectors terminates with the dot product?',
      correct:
        'Each step drops one nonzero pair, so it terminates. Complexity: O(a + b) time and O(a + b) space.',
      distractors: [
        'Dot Product of Two Sparse Vectors multiplies every index, so the time is the full vector length.',
        'Dot Product of Two Sparse Vectors stores a dense product table, so the extra space is the vector length squared.',
        'Dot Product of Two Sparse Vectors can revisit a skipped index and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DRAW_SKYLINE_TRAINING: ProblemDojoTrainingModel = {
  family: 'interval',
  pattern: 'Sweep line with height events',
  statement:
    'Turn each building into a start and an end. At the same x, starts come before ends, taller starts first and lower ends first. Keep the active heights, and emit a point only when the tallest one changes.',
  scenario: 'Draw Skyline visible case: buildings [1,5,3] and [2,8,4] return (1,3) (2,4) (8,0).',
  invariant:
    'The active heights are exactly the buildings covering the current x. Ground 0 is always present.',
  nextMove:
    'x=1 adds 3 and emits (1,3). x=2 adds 4 and emits (2,4). x=5 removes 3 and the max stays 4. x=8 removes 4 and emits (8,0).',
  guardrail:
    'Buildings [0,2,3], [0,1,2], [2,5,3], and [2,5,4] return (0,3) (2,4) (5,0). Ending [0,2,3] before the starts at x=2 emits a false drop to 0.',
  proof:
    'Each event updates the active heights once, so it terminates. Complexity: O(n^2) time and O(n) space.',
  complexity: { time: 'O(n^2)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Three turns, one silent end',
      objective: 'Emit only when the tallest height changes.',
      prompt: 'Draw Skyline: the buildings are [1,5,3] and [2,8,4]. Which pattern fits?',
      correct:
        'Return (1,3) (2,4) (8,0). The end at x=5 leaves height 4 active, so nothing is emitted there.',
      distractors: [
        'Draw Skyline returns (1,3) (2,4) (5,3) (8,0). Every edge emits a point.',
        'Draw Skyline returns (1,3) (5,0). The second building is ignored once the first has started.',
        'Draw Skyline returns (1,3) (2,4) (5,0) (8,0). Removing 3 drops the outline to the ground.',
      ],
      explanation:
        'Height 4 starts at x=2 and lasts until x=8. Removing 3 at x=5 does not change the tallest active height.',
    },
    invariant: {
      title: 'Heights covering this x',
      objective: 'Keep ground and every building that still covers x.',
      prompt:
        'Draw Skyline, after (2,4) is emitted and before the event at x=5: what must stay true?',
      correct: 'Heights 0, 3, and 4 are active. The tallest is 4.',
      distractors: [
        'Draw Skyline has only height 4 active. The earlier building was replaced.',
        'Draw Skyline has already dropped to 0. The next event is an end, so the outline is finished.',
        'Draw Skyline has heights 3 and 4, and ground was removed when the first building started.',
      ],
      explanation:
        'Both buildings cover x just after 2. Ground stays in the multiset so the last end can fall to 0.',
    },
    move: {
      title: 'Add 4, then ignore the end of 3',
      objective: 'Recall which events emit.',
      prompt: 'Draw Skyline: (1,3) has been emitted. What is next?',
      correct:
        'x=2 adds 4 and emits (2,4). x=5 removes 3 and emits nothing. x=8 removes 4 and emits (8,0).',
      distractors: [
        'Draw Skyline emits (2,3) next. A new building keeps the previous height.',
        'Draw Skyline emits (5,0) next. The first building ending clears the outline.',
        'Draw Skyline emits (2,7) next. The two heights are added together.',
      ],
      explanation:
        'The tallest height changes at the start of 4 and at the end of 4. It does not change when 3 ends underneath 4.',
    },
    guardrail: {
      title: 'Starts before ends at one x',
      objective: 'Do not let a shared edge dip to the ground.',
      prompt:
        'Draw Skyline: the buildings are [0,2,3], [0,1,2], [2,5,3], and [2,5,4]. What must you check?',
      correct:
        'Return (0,3) (2,4) (5,0). At x=2 the two starts happen before [0,2,3] ends, so the outline never touches 0 there.',
      distractors: [
        'Draw Skyline returns (0,3) (2,0) (2,4) (5,0). The end at x=2 is processed before the starts.',
        'Draw Skyline returns (0,2) (2,4) (5,0). The shorter start at x=0 is the one that emits.',
        'Draw Skyline returns (0,3) (1,3) (2,4) (5,3) (5,0). Every start and every end emits.',
      ],
      explanation:
        'Negative start marks sort before positive end marks. At x=0 the taller start is first, so only (0,3) prints. At x=5 the lower end leaves first and the outline stays at 4 until the last end.',
    },
    proof: {
      title: 'Prove Draw Skyline',
      objective: 'Justify why the sweep finishes.',
      prompt: 'What proves Draw Skyline terminates with the key points?',
      correct:
        'Each event updates the active heights once, so it terminates. Complexity: O(n^2) time and O(n) space.',
      distractors: [
        'Draw Skyline scans the buildings once, so the time is linear and the extra space is constant.',
        'Draw Skyline stores a point for every edge, so the extra space is quadratic.',
        'Draw Skyline can revisit an x forever when two buildings share an edge.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const EQUAL_SUM_ARRAYS_TRAINING: ProblemDojoTrainingModel = {
  family: 'greedy',
  pattern: 'Greedy largest-gain reductions',
  statement:
    'Each value is a die from 1 to 6. One change sets any die to any face. Raise a die on the smaller sum by up to 6 minus its face, or lower a die on the larger sum by up to its face minus 1. Spend the largest gains first. If one array has more than six times as many dice, return -1.',
  scenario:
    'Equal Sum Arrays With Minimum Number of Operations visible case: [1,2,3,4,5,6] and [1,1,2,2,2,2] return 3.',
  invariant:
    'The remaining gap is the larger sum minus the smaller sum. A gain of 0 is never spent.',
  nextMove:
    'The sums are 21 and 10, so the gap is 11. Bucket 5 has 3 dice. Three gains of 5 cover 11, and the last die only needs to move 1.',
  guardrail:
    'Seven 1s against [6] returns -1, because 7 is more than 6 times 1. Six 6s against [5] returns 7, not -1: six is not more than six times one, and the gap of 31 needs all six drops of 5 plus one rise of 1.',
  proof:
    'Each die is counted once and each gain bucket is spent once, so it terminates. Complexity: O(n+m) time and O(1) space.',
  complexity: { time: 'O(n+m)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Three gains of 5',
      objective: 'Close a gap of 11 with the biggest die changes.',
      prompt:
        'Equal Sum Arrays With Minimum Number of Operations: the arrays are [1,2,3,4,5,6] and [1,1,2,2,2,2]. Which pattern fits?',
      correct: 'Return 3. The sums are 21 and 10. Three gains of 5 cover the gap of 11.',
      distractors: [
        'Equal Sum Arrays With Minimum Number of Operations returns 11. Each operation closes the gap by 1.',
        'Equal Sum Arrays With Minimum Number of Operations returns 2. Two gains of 5 are 10, and that is close enough.',
        'Equal Sum Arrays With Minimum Number of Operations returns -1. The sums differ, so they cannot meet.',
      ],
      explanation:
        'The two 1s on the smaller sum can each rise by 5, and the 6 on the larger sum can fall by 5. Three of those moves cover 11. The last one only needs to move 1.',
    },
    invariant: {
      title: 'The gap is 11',
      objective: 'Keep the difference of the two sums.',
      prompt:
        'Equal Sum Arrays With Minimum Number of Operations, before any die of [1,2,3,4,5,6] or [1,1,2,2,2,2] is changed: what must stay true?',
      correct: 'The smaller sum is 10 and the larger sum is 21. The gap to close is 11.',
      distractors: [
        'Equal Sum Arrays With Minimum Number of Operations has already spent a gain of 5. The gap starts at 6.',
        'Equal Sum Arrays With Minimum Number of Operations treats both arrays as the side to raise. There is no larger sum.',
        'Equal Sum Arrays With Minimum Number of Operations starts from the array lengths. The gap is 0 because both arrays have 6 dice.',
      ],
      explanation:
        '21 − 10 = 11. The side with sum 10 is the one that can rise, and the side with sum 21 is the one that can fall.',
    },
    move: {
      title: 'Take all three 5s',
      objective: 'Recall how many gains of 5 are required.',
      prompt:
        'Equal Sum Arrays With Minimum Number of Operations: the gap is 11 and bucket 5 has 3 dice. What is next?',
      correct: 'Take 3. Three times 5 is 15, which covers 11, so the answer is 3.',
      distractors: [
        'Equal Sum Arrays With Minimum Number of Operations takes 2. Two times 5 leaves a gap of 1, which is ignored.',
        'Equal Sum Arrays With Minimum Number of Operations skips bucket 5. It starts with the gains of 4.',
        'Equal Sum Arrays With Minimum Number of Operations takes 1. One die changed to 6 is enough.',
      ],
      explanation:
        'The fewest moves come from the largest gains. Ceiling of 11 divided by 5 is 3, and the bucket has 3.',
    },
    guardrail: {
      title: 'Six times is still possible',
      objective: 'Return -1 only when one side has more than six times as many dice.',
      prompt:
        'Equal Sum Arrays With Minimum Number of Operations: one array is seven 1s and the other is [6]. What must you check?',
      correct:
        'Return -1. Seven dice cannot reach one die even as all 6s against a 1. Six 6s against [5] is still possible and returns 7.',
      distractors: [
        'Equal Sum Arrays With Minimum Number of Operations returns 7. Seven 1s can each become 6 and match the single 6.',
        'Equal Sum Arrays With Minimum Number of Operations returns -1 for six 6s against [5] too. Six times as many dice is already impossible.',
        'Equal Sum Arrays With Minimum Number of Operations returns 1. Changing the 6 into a 1 matches the seven 1s.',
      ],
      explanation:
        'The extreme sums are the length and six times the length. 7 is more than 6 times 1. Six dice against one die can still meet: drop all six 6s to 1 and raise the 5 to 6, which is 7 changes and closes a gap of 31.',
    },
    proof: {
      title: 'Prove Equal Sum Arrays With Minimum Number of Operations',
      objective: 'Justify why the count finishes.',
      prompt:
        'What proves Equal Sum Arrays With Minimum Number of Operations terminates with the fewest changes?',
      correct:
        'Each die is counted once and each gain bucket is spent once, so it terminates. Complexity: O(n+m) time and O(1) space.',
      distractors: [
        'Equal Sum Arrays With Minimum Number of Operations tries every face of every die, so the time is exponential.',
        'Equal Sum Arrays With Minimum Number of Operations stores a bucket per die, so the extra space grows with the arrays.',
        'Equal Sum Arrays With Minimum Number of Operations can respend a gain of 5 and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const EXCLUSIVE_TIME_TRAINING: ProblemDojoTrainingModel = {
  family: 'stack',
  pattern: 'Call stack with previous-timestamp accounting',
  statement:
    'A stack holds the running calls, and prev is the first tick not yet credited. A start credits the call on top with time minus prev, then pushes and sets prev to that time. An end credits the popped call with time minus prev plus 1, because the end tick is work, and sets prev to time plus 1.',
  scenario:
    'Exclusive Time of Functions visible case: logs 0:start:0, 1:start:2, 1:end:5, 0:end:6 return [3, 4].',
  invariant:
    'The stack is the chain of calls still running, newest on top. prev is the first tick nobody has been credited yet.',
  nextMove:
    '1:start:2 credits function 0 with ticks 0 and 1. 1:end:5 credits function 1 with ticks 2 through 5. 0:end:6 credits function 0 with tick 6. The totals are 3 and 4.',
  guardrail:
    'The same function calling itself, 0:start:0, 0:start:2, 0:end:5, 0:start:6, 0:end:6, 0:end:7, returns [8]. A start time stored by id lets the inner start overwrite 0, and the outer call is then timed from 6, so the answer drops to [2].',
  proof: 'Each log is read once, so it terminates. Complexity: O(logs) time and O(n + logs) space.',
  complexity: { time: 'O(logs)', space: 'O(n + logs)' },
  gates: {
    recognize: {
      title: 'Two ticks, then four, then one',
      objective: 'Give the child its inclusive end and resume the parent after it.',
      prompt:
        'Exclusive Time of Functions: the logs are 0:start:0, 1:start:2, 1:end:5, 0:end:6. Which pattern fits?',
      correct:
        'Return [3, 4]. Function 0 runs ticks 0, 1, and 6. Function 1 runs ticks 2 through 5.',
      distractors: [
        'Exclusive Time of Functions returns [7, 4]. Function 0 is credited for every tick from 0 through 6.',
        'Exclusive Time of Functions returns [3, 3]. The end tick 5 is left out of function 1.',
        'Exclusive Time of Functions returns [4, 4]. After function 1 ends, prev stays 5 and tick 5 is credited again.',
      ],
      explanation:
        'The start of 1 pauses 0 after two ticks. The end of 1 includes tick 5 and moves prev to 6. Function 0 then gets only tick 6.',
    },
    invariant: {
      title: 'Function 1 is on top',
      objective: 'Keep the paused caller under the new call.',
      prompt:
        'Exclusive Time of Functions, after 1:start:2 and before 1:end:5: what must stay true?',
      correct: 'The stack is 0 under 1. prev is 2. Function 0 already holds 2 ticks.',
      distractors: [
        'Exclusive Time of Functions has only function 1 on the stack. Function 0 was popped when it paused.',
        'Exclusive Time of Functions has prev at 0. The start of 1 does not move the credit boundary.',
        'Exclusive Time of Functions has already stored [3, 4]. Both ends are known before they are read.',
      ],
      explanation:
        'A start pauses the caller by leaving it on the stack. prev moves to the new start, so those ticks are not credited twice.',
    },
    move: {
      title: 'Include tick 5, then tick 6',
      objective: 'Recall both end credits.',
      prompt: 'Exclusive Time of Functions: function 1 is on top and prev is 2. What is next?',
      correct:
        '1:end:5 adds 4 ticks to function 1 and sets prev to 6. 0:end:6 adds 1 tick to function 0.',
      distractors: [
        'Exclusive Time of Functions adds 3 ticks to function 1. The end timestamp is exclusive.',
        'Exclusive Time of Functions adds 4 ticks to function 0. The caller receives the child interval.',
        'Exclusive Time of Functions pops function 0. The end log closes the oldest call.',
      ],
      explanation:
        'An end credits time minus prev plus 1, pops that frame, and sets prev to the next tick. The caller is still underneath.',
    },
    guardrail: {
      title: 'Two calls can share an id',
      objective: 'Store each start on its own stack frame.',
      prompt:
        'Exclusive Time of Functions: the logs are 0:start:0, 0:start:2, 0:end:5, 0:start:6, 0:end:6, 0:end:7. What must you check?',
      correct:
        'Return [8]. Each start is its own frame. A map of start time by id overwrites the outer 0 and the answer drops to [2].',
      distractors: [
        'Exclusive Time of Functions returns [2]. One id can have only one start time.',
        'Exclusive Time of Functions returns [6]. The last end at 7 is not counted.',
        'Exclusive Time of Functions returns [8, 0]. The inner call is a second function.',
      ],
      explanation:
        'Function 0 calls itself. Ticks 0 through 7 all belong to it, including both inner intervals. The stack keeps the outer frame when the inner one is pushed.',
    },
    proof: {
      title: 'Prove Exclusive Time of Functions',
      objective: 'Justify why every log is charged once.',
      prompt: 'What proves Exclusive Time of Functions terminates with the exclusive times?',
      correct:
        'Each log is read once, so it terminates. Complexity: O(logs) time and O(n + logs) space.',
      distractors: [
        'Exclusive Time of Functions scans every tick of the clock, so the time grows with the last timestamp.',
        'Exclusive Time of Functions stores only the current id, so the extra space is constant.',
        'Exclusive Time of Functions can reread a nested start and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ADD_OPERATORS_TRAINING: ProblemDojoTrainingModel = {
  family: 'backtracking',
  pattern: 'Backtracking with prevVal for * precedence',
  statement:
    'Place +, -, *, or no operator between the digits. No operand may start with 0, except a lone 0. Track the running value and the previous operand. Multiplication undoes that operand and reapplies it times the new one.',
  scenario: 'Expression Add Operators visible case: "123" aimed at 6 returns "1+2+3" and "1*2*3".',
  invariant:
    'The previous operand is the last piece that multiplication is allowed to rewrite. A longer operand that would start with 0 is not tried.',
  nextMove:
    'After "2+3" the value is 5 and the previous operand is 3. "*2" replaces it: 5 - 3 + 3*2 = 8.',
  guardrail:
    '"232" aimed at 8 includes "2+3*2", which is 8, not 10. "105" aimed at 5 returns "1*0+5" and "10-5". "1*05" is not an answer, because 05 starts with 0.',
  proof:
    'Each placement consumes at least one digit, so it terminates. Complexity: O(n * 4^n) time and O(n) space.',
  complexity: { time: 'O(n * 4^n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Two ways to make 6',
      objective: 'Keep both the sum and the product.',
      prompt:
        'Expression Add Operators: the digits are "123" and the target is 6. Which pattern fits?',
      correct: 'Return "1+2+3" and "1*2*3". Both evaluate to 6.',
      distractors: [
        'Expression Add Operators returns only "1+2+3". Multiplication is not allowed between digits.',
        'Expression Add Operators returns "12+3" and "1+23". Joining digits is the only way to change the value.',
        'Expression Add Operators returns "1+2*3". That expression is 7, and it is kept anyway.',
      ],
      explanation: '1+2+3 is 6, and 1*2*3 is 6. 1+2*3 is 7, so it is discarded.',
    },
    invariant: {
      title: 'The last operand can be rewritten',
      objective: 'Remember the operand multiplication binds to.',
      prompt:
        'Expression Add Operators, after the path is "2+3" and before the next operator: what must stay true?',
      correct: 'The running value is 5. The previous operand is 3.',
      distractors: [
        'Expression Add Operators has previous operand 5. Multiplication binds to the whole sum.',
        'Expression Add Operators has previous operand 2. The first operand stays the one that "*" rewrites.',
        'Expression Add Operators has already recorded "2+3". The target is checked before the digits are finished.',
      ],
      explanation:
        'Plus sets the previous operand to the value just added. Multiplication will undo that 3, not the whole 5.',
    },
    move: {
      title: 'Undo 3, then multiply it',
      objective: 'Recall the precedence update.',
      prompt:
        'Expression Add Operators: the path is "2+3", the value is 5, and the previous operand is 3. What is next for "*2"?',
      correct: 'Set the value to 5 - 3 + 3*2, which is 8. The new previous operand is 6.',
      distractors: [
        'Expression Add Operators sets the value to 5*2, which is 10. The previous operand is ignored.',
        'Expression Add Operators sets the value to 5+2, which is 7. "*" is treated as "+".',
        'Expression Add Operators sets the value to 2*3*2, which is 12. The plus is discarded.',
      ],
      explanation:
        'Star binds to the previous operand only. Remove 3 from the running value, add 3*2, and remember 6 as the operand a later star would rewrite.',
    },
    guardrail: {
      title: '05 is not an operand',
      objective: 'Reject a multi-digit number that starts with 0.',
      prompt:
        'Expression Add Operators: the digits are "105" and the target is 5. What must you check?',
      correct: 'Return "1*0+5" and "10-5". "1*05" is not an answer.',
      distractors: [
        'Expression Add Operators returns "1*05". A leading 0 is kept when the operand is multiplied.',
        'Expression Add Operators returns only "10-5". A 0 cannot stand alone as an operand.',
        'Expression Add Operators returns "105". Using no operators is allowed even when the number misses the target.',
      ],
      explanation:
        'A lone 0 is an operand. Growing it into 05 is stopped. 1*0+5 is 5, and 10-5 is 5.',
    },
    proof: {
      title: 'Prove Expression Add Operators',
      objective: 'Justify why every placement finishes.',
      prompt: 'What proves Expression Add Operators terminates with the matching expressions?',
      correct:
        'Each placement consumes at least one digit, so it terminates. Complexity: O(n * 4^n) time and O(n) space.',
      distractors: [
        'Expression Add Operators tries one left-to-right pass, so the time is linear.',
        'Expression Add Operators stores every partial value in a table, so the extra space is quadratic.',
        'Expression Add Operators can regrow a finished operand and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const EXPRESSION_TREE_TRAINING: ProblemDojoTrainingModel = {
  family: 'stack',
  pattern: 'Postfix stack to expression tree',
  statement:
    'Scan the postfix tokens. A number pushes a leaf. An operator pops the right child, then the left child, and pushes that subtree. evaluate walks up from the leaves. Division truncates toward zero.',
  scenario:
    'Design an Expression Tree With Evaluate Function visible case: postfix 3 4 + 2 * evaluates to 14.',
  invariant:
    'The stack holds finished subtrees. An operator always finds both children already on top, and the later one is the right child.',
  nextMove:
    '+ pops 4 as the right child and 3 as the left, leaving (3+4). * then pops 2 as the right child. (3+4)*2 is 14.',
  guardrail:
    'Postfix 7 10 - 2 / 4 0 * + returns -1. 7-10 is -3, and -3/2 truncates toward zero to -1, not -2. 4*0 adds 0. Popping the minus operands the other way would compute 10-7.',
  proof:
    'Each token pushes one leaf or replaces two nodes with one, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Fourteen from 3, 4, and 2',
      objective: 'Build the operator over the sum, then multiply.',
      prompt:
        'Design an Expression Tree With Evaluate Function: the postfix is 3 4 + 2 *. Which pattern fits?',
      correct: 'Return 14. The tree is ((3+4)*2).',
      distractors: [
        'Design an Expression Tree With Evaluate Function returns 11. The tokens are applied left to right as 3+4*2.',
        'Design an Expression Tree With Evaluate Function returns 14, but the tree is (3+(4*2)). The star is built first.',
        'Design an Expression Tree With Evaluate Function returns 24. Both operators add their children.',
      ],
      explanation:
        '3 and 4 combine first. 2 is the right child of the multiplication, so the sum is doubled.',
    },
    invariant: {
      title: 'Both children are already stacked',
      objective: 'Keep finished subtrees until the operator arrives.',
      prompt:
        'Design an Expression Tree With Evaluate Function, after 3 and 4 are pushed and before +: what must stay true?',
      correct: 'The stack is the leaf 3 under the leaf 4. No operator has been applied.',
      distractors: [
        'Design an Expression Tree With Evaluate Function has already added them. A number is applied as soon as it is read.',
        'Design an Expression Tree With Evaluate Function has 4 under 3. The earlier number sits on top.',
        'Design an Expression Tree With Evaluate Function has an empty stack. The two numbers were stored off to the side.',
      ],
      explanation:
        'Numbers only push leaves. The operator is what pops them, and the top leaf is the right child.',
    },
    move: {
      title: 'Right child first',
      objective: 'Recall which leaf is popped for each side.',
      prompt:
        'Design an Expression Tree With Evaluate Function: the stack is 3 under 4, and the next token is +. What is next?',
      correct:
        'Pop 4 as the right child and 3 as the left. Push (3+4). Then * pops 2 on the right and that sum on the left.',
      distractors: [
        'Design an Expression Tree With Evaluate Function pops 3 first as the right child. The earlier leaf is the right side.',
        'Design an Expression Tree With Evaluate Function pops only 4. One operand is enough for +.',
        'Design an Expression Tree With Evaluate Function pushes + before popping. The operator waits under the leaves.',
      ],
      explanation:
        'The scan reached 4 last, so 4 is nearest the operator and becomes the right child. The same rule makes 2 the right child of *.',
    },
    guardrail: {
      title: 'Toward zero, not downward',
      objective: 'Truncate division and keep the right child on the right.',
      prompt:
        'Design an Expression Tree With Evaluate Function: the postfix is 7 10 - 2 / 4 0 * +. What must you check?',
      correct: 'Return -1. 7-10 is -3, and -3/2 truncates toward zero to -1. 4*0 then adds 0.',
      distractors: [
        'Design an Expression Tree With Evaluate Function returns -2. Division floors toward negative infinity.',
        'Design an Expression Tree With Evaluate Function returns 1. The minus pops 7 as the right child, so the node is 10-7.',
        'Design an Expression Tree With Evaluate Function returns 0. A zero operand makes the whole expression 0.',
      ],
      explanation:
        'The right child of the minus is 10, so the value is negative. Truncation of -1.5 is -1, and multiplying 4 by 0 contributes nothing.',
    },
    proof: {
      title: 'Prove Design an Expression Tree With Evaluate Function',
      objective: 'Justify why the scan finishes.',
      prompt:
        'What proves Design an Expression Tree With Evaluate Function terminates with the value?',
      correct:
        'Each token pushes one leaf or replaces two nodes with one, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Design an Expression Tree With Evaluate Function rewrites the tokens in place, so the extra space is constant.',
        'Design an Expression Tree With Evaluate Function tries every parenthesization, so the time is exponential.',
        'Design an Expression Tree With Evaluate Function can push an operator forever when a child is missing.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const FACTORIAL_TRAINING: ProblemDojoTrainingModel = {
  family: 'math',
  pattern: 'Iterative factorial',
  statement:
    'Start the product at 1. Multiply each integer from 2 through n. The loop does not run for 0 or 1, so those stay 1. A negative n returns 0.',
  scenario: 'Factorial Number visible case: 5! multiplies 1×2×3×4×5 and returns 120.',
  invariant:
    'The accumulator is the product of every integer from 1 through the last factor already folded in. It starts at 1.',
  nextMove: '1×2 is 2, ×3 is 6, ×4 is 24, ×5 is 120.',
  guardrail:
    '0! returns 1, because nothing from 2 upward is multiplied. A negative n returns 0. Seeding the product at 0 makes 5! return 0. 20! is 2432902008176640000, and a 32-bit accumulator already overflows at 13!.',
  proof:
    'Each integer from 2 through n is multiplied once, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Five factors make 120',
      objective: 'Fold 2 through 5 into a product that starts at 1.',
      prompt: 'Factorial Number: n is 5. Which pattern fits?',
      correct: 'Return 120. The product is 1×2×3×4×5.',
      distractors: [
        'Factorial Number returns 15. The integers from 1 through 5 are added.',
        'Factorial Number returns 25. Only the last factor is squared.',
        'Factorial Number returns 0. The product is seeded at 0.',
      ],
      explanation: '2 makes 2, 3 makes 6, 4 makes 24, and 5 makes 120.',
    },
    invariant: {
      title: 'The product so far',
      objective: 'Keep the product of the factors already used.',
      prompt:
        'Factorial Number, after 2 and 3 have been multiplied and before 4: what must stay true?',
      correct: 'The accumulator is 6. The factors still waiting are 4 and 5.',
      distractors: [
        'Factorial Number has already stored 120. The remaining factors were applied early.',
        'Factorial Number has accumulator 1. Each factor replaces the product instead of extending it.',
        'Factorial Number has accumulator 5. The upper bound is multiplied first.',
      ],
      explanation: '1×2×3 is 6. 4 and 5 have not been folded in yet.',
    },
    move: {
      title: '24, then 120',
      objective: 'Recall the last two multiplications.',
      prompt: 'Factorial Number: the accumulator is 6 and the next factor is 4. What is next?',
      correct: '6×4 is 24. Then 24×5 is 120.',
      distractors: [
        'Factorial Number adds 4, so the accumulator becomes 10.',
        'Factorial Number multiplies by 5 next. The last factor is taken before 4.',
        'Factorial Number stops at 6. Factors above 3 are ignored.',
      ],
      explanation: 'The loop walks upward. 4 folds into 6, then 5 folds into 24.',
    },
    guardrail: {
      title: 'The empty product is 1',
      objective: 'Do not run the loop for 0, and do not seed the product at 0.',
      prompt: 'Factorial Number: n is 0. What must you check?',
      correct:
        'Return 1. No factor from 2 upward exists, so the seed is the answer. A negative n returns 0.',
      distractors: [
        'Factorial Number returns 0. An empty product is 0.',
        'Factorial Number returns 0 for n = 0 and 1 for a negative n. The two guards are swapped.',
        'Factorial Number loops from 0. Multiplying by 0 makes 5! return 0 as well.',
      ],
      explanation:
        'The seed 1 is the identity. 0! and 1! never enter the loop. A negative n is rejected before that seed is used.',
    },
    proof: {
      title: 'Prove Factorial Number',
      objective: 'Justify why the product finishes.',
      prompt: 'What proves Factorial Number terminates with n!?',
      correct:
        'Each integer from 2 through n is multiplied once, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Factorial Number stores every partial product, so the extra space grows with n.',
        'Factorial Number recurses once per factor and also keeps a table, so the extra space is quadratic.',
        'Factorial Number can multiply the same factor again when n is 0 and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const FIBONACCI_TRAINING: ProblemDojoTrainingModel = {
  family: 'math',
  pattern: 'Fibonacci iterative',
  statement:
    'F(0) is 0 and F(1) is 1, and those return immediately. For a larger n, carry the previous two values, starting at 0 and 1. Each step replaces the pair with the second value and their sum.',
  scenario: 'Fibonacci Number visible case: F(7) slides (0, 1) forward and returns 13.',
  invariant:
    'The pair is two consecutive Fibonacci numbers, and the second one is the latest value computed.',
  nextMove:
    'Before the last step the pair is 5 and 8. Their sum is 13, and the pair becomes 8 and 13.',
  guardrail:
    'F(0) returns 0 and F(1) returns 1. Seeding both values at 1 makes F(7) return 21. F(47) is 2971215073, already past a signed 32-bit limit, and F(50) is 12586269025.',
  proof:
    'Each index from 2 through n is added once, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'F(7) is 13',
      objective: 'Roll the pair from (0, 1) up to index 7.',
      prompt: 'Fibonacci Number: n is 7. Which pattern fits?',
      correct: 'Return 13. The pair ends as 8 and 13.',
      distractors: [
        'Fibonacci Number returns 21. Both seeds start at 1.',
        'Fibonacci Number returns 8. The loop stops at the previous value.',
        'Fibonacci Number returns 1. Every n returns the second seed.',
      ],
      explanation: 'The values are 0, 1, 1, 2, 3, 5, 8, 13. Index 7 holds 13.',
    },
    invariant: {
      title: 'The pair is 5 and 8',
      objective: 'Keep the two latest values, in order.',
      prompt:
        'Fibonacci Number, after F(6) has been computed and before the step for 7: what must stay true?',
      correct: 'The pair is 5 then 8. 13 has not been written yet.',
      distractors: [
        'Fibonacci Number has already stored 13. The last sum happens before its index.',
        'Fibonacci Number has the pair 8 then 5. The newer value is kept first.',
        'Fibonacci Number has the pair 0 then 1. The seeds stay in place for every index.',
      ],
      explanation: 'F(5) is 5 and F(6) is 8. The next sum is the first time 13 exists.',
    },
    move: {
      title: 'Add 5 and 8',
      objective: 'Recall the last slide.',
      prompt: 'Fibonacci Number: the pair is 5 and 8. What is next?',
      correct: 'Add them to get 13. The pair becomes 8 and 13, and 13 is F(7).',
      distractors: [
        'Fibonacci Number adds 8 and 8, so the next value is 16.',
        'Fibonacci Number keeps 8. The first of the pair is discarded without being added.',
        'Fibonacci Number writes 5 as F(7). The older value is the answer.',
      ],
      explanation:
        'The new value is the sum. The old second value becomes the first of the next pair.',
    },
    guardrail: {
      title: 'Zero is not one',
      objective: 'Return n itself when n is 0 or 1.',
      prompt: 'Fibonacci Number: n is 0. What must you check?',
      correct:
        'Return 0. F(1) returns 1. Seeding both values at 1 makes F(7) return 21 instead of 13.',
      distractors: [
        'Fibonacci Number returns 1 for n = 0. The sequence starts at 1.',
        'Fibonacci Number returns 0 for both n = 0 and n = 1. The second base is the same as the first.',
        'Fibonacci Number still loops when n is 0. The pair must slide once.',
      ],
      explanation:
        'The base case returns n before any pair is seeded. The seeds 0 and 1 are what make index 7 land on 13.',
    },
    proof: {
      title: 'Prove Fibonacci Number',
      objective: 'Justify why the pair finishes.',
      prompt: 'What proves Fibonacci Number terminates with F(n)?',
      correct:
        'Each index from 2 through n is added once, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Fibonacci Number stores the whole sequence, so the extra space grows with n.',
        'Fibonacci Number branches to both earlier indexes, so the time is exponential.',
        'Fibonacci Number can slide the pair backward and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const FILL_ONES_TRAINING: ProblemDojoTrainingModel = {
  family: 'simulation',
  pattern: 'First row/col as markers',
  statement:
    'Remember whether the first row and the first column already hold a 1. An interior 1 writes a marker in its row lane and its column lane. Fill the interior from those markers, then fill the first row and first column from the saved flags.',
  scenario:
    'Fill Rows and Columns With 1s visible case: a 3×3 with a 1 at (1,1) ends as [[0,1,0],[1,1,1],[0,1,0]], five ones.',
  invariant:
    'The saved flags still say whether the original first row and first column contained a 1. Interior markers live in those lanes and have not yet been used to rebuild them.',
  nextMove:
    'The 1 at (1,1) writes markers at (1,0) and (0,1). The interior then fills (1,2) and (2,1). (2,2) stays 0, and the saved flags are false so the borders are not rebuilt.',
  guardrail:
    'A 4×4 with 1s at (0,2) and (2,1) ends as [[1,1,1,1],[0,1,1,0],[1,1,1,1],[0,1,1,0]]. Filling row 0 before the interior turns every column marker on, and every inner cell becomes 1.',
  proof:
    'Each cell is visited a constant number of times, so it terminates. Complexity: O(m·n) time and O(1) space.',
  complexity: { time: 'O(m·n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Five ones in a cross',
      objective: 'Fill the row and the column of the single interior 1.',
      prompt:
        'Fill Rows and Columns With 1s: the matrix is [[0,0,0],[0,1,0],[0,0,0]]. Which pattern fits?',
      correct: 'Return [[0,1,0],[1,1,1],[0,1,0]]. That is 5 ones. Row 1 and column 1 are filled.',
      distractors: [
        'Fill Rows and Columns With 1s returns a matrix of all ones. One 1 fills every cell.',
        'Fill Rows and Columns With 1s returns the input unchanged. The 1 is already in place.',
        'Fill Rows and Columns With 1s returns [[1,1,1],[1,1,1],[0,1,0]]. The marker in row 0 fills that whole row.',
      ],
      explanation:
        'The center writes a row marker and a column marker. Those two lines become 1s. The corners off both lines stay 0.',
    },
    invariant: {
      title: 'The borders are only markers',
      objective: 'Keep the original border flags separate from the lanes.',
      prompt:
        'Fill Rows and Columns With 1s, after (1,1) is marked and before the interior is filled: what must stay true?',
      correct:
        'Markers sit at (1,0) and (0,1). The saved flags are still false, because the original borders had no 1.',
      distractors: [
        'Fill Rows and Columns With 1s has already rebuilt row 0. A marker in that row means the row originally held a 1.',
        'Fill Rows and Columns With 1s has saved flags that are true. Writing a marker sets the original-border flag.',
        'Fill Rows and Columns With 1s has filled (2,2). The interior is filled in the same pass as the mark.',
      ],
      explanation:
        'The flags were saved before any marker was written. A 1 placed in the lane is a note, not evidence that the border started with a 1.',
    },
    move: {
      title: 'Fill the two arms',
      objective: 'Recall which interior cells the markers turn on.',
      prompt:
        'Fill Rows and Columns With 1s: markers are at (1,0) and (0,1), and the center is already 1. What is next?',
      correct: 'Fill (1,2) from the row marker and (2,1) from the column marker. Leave (2,2) at 0.',
      distractors: [
        'Fill Rows and Columns With 1s fills (2,2) too. Any nearby 1 spreads to the diagonal.',
        'Fill Rows and Columns With 1s clears the markers. The lanes go back to 0 after the note is read.',
        'Fill Rows and Columns With 1s fills row 0 completely. The column marker is treated as an original 1.',
      ],
      explanation:
        'An interior cell becomes 1 when its row lane or its column lane is marked. (2,2) has neither. The false flags leave the rest of the borders alone.',
    },
    guardrail: {
      title: 'Fill the marker row last',
      objective: 'Do not let a rebuilt first row mark every column.',
      prompt:
        'Fill Rows and Columns With 1s: the matrix has 1s at (0,2) and (2,1). What must you check?',
      correct:
        'Return [[1,1,1,1],[0,1,1,0],[1,1,1,1],[0,1,1,0]]. Row 0 is filled only after the interior, from the saved flag.',
      distractors: [
        'Fill Rows and Columns With 1s returns a matrix of all ones. Row 0 is filled before the interior reads the column markers.',
        'Fill Rows and Columns With 1s returns [[0,0,1,0],[0,1,1,0],[1,1,1,1],[0,1,1,0]]. The original 1 in row 0 does not fill that row.',
        'Fill Rows and Columns With 1s returns [[1,1,1,1],[1,1,1,1],[1,1,1,1],[1,1,1,1]]. The left column is filled even though it started empty.',
      ],
      explanation:
        'The 1 at (0,2) is recorded in the flag, not used as a live column marker during the interior pass. Filling that row first would turn every column marker on.',
    },
    proof: {
      title: 'Prove Fill Rows and Columns With 1s',
      objective: 'Justify why the passes finish.',
      prompt: 'What proves Fill Rows and Columns With 1s terminates with the filled matrix?',
      correct:
        'Each cell is visited a constant number of times, so it terminates. Complexity: O(m·n) time and O(1) space.',
      distractors: [
        'Fill Rows and Columns With 1s stores a copy of the matrix, so the extra space grows with the cell count.',
        'Fill Rows and Columns With 1s scans once per 1, so the time depends on how the ones are arranged.',
        'Fill Rows and Columns With 1s can revisit a marker forever when a border cell is 1.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const BOOKCASE_TRAINING: ProblemDojoTrainingModel = {
  family: 'dynamic-programming',
  pattern: 'Bottom-Up DP',
  statement:
    'Books stay in order. dp[i] is the least height for the first i books. The last shelf is some suffix that still fits the width, as tall as its tallest book, added to the best height before that suffix.',
  scenario: 'Filling Bookcase Shelves visible case: seven books of width 4 finish at dp[7] = 6.',
  invariant: 'dp[i] is the least height for exactly the first i books. dp[0] is 0.',
  nextMove:
    'Books 4 through 7 have thickness 4 and height 2. They sit on dp[3] = 4, so dp[7] = 4 + 2 = 6. A shelf of only the last book costs 7.',
  guardrail:
    'Books (1,3), (2,4), and (3,2) on width 4 return 6. The first two share a shelf of height 4, and the last book adds 2. One book per shelf costs 9, and the last two do not fit together.',
  proof:
    'Each prefix tries the suffixes that still fit, so it terminates. Complexity: O(n²) time and O(n) space.',
  complexity: { time: 'O(n²)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'Seven books, height 6',
      objective: 'Keep the cheapest way to shelve every prefix.',
      prompt:
        'Filling Bookcase Shelves: the books are (1,1), (2,3), (2,3), (1,1), (1,1), (1,1), (1,2), and the width is 4. Which pattern fits?',
      correct: 'Return 6. dp[7] is 6. The last shelf is books 4 through 7.',
      distractors: [
        'Filling Bookcase Shelves returns 12. Each book gets its own shelf.',
        'Filling Bookcase Shelves returns 7. The last book sits alone on a shelf of height 2.',
        'Filling Bookcase Shelves returns 4. The whole row fits on the shelf that holds the first three books.',
      ],
      explanation:
        'The first three books cost 4. Books 4 through 7 use the whole width and add their tallest book, which is 2.',
    },
    invariant: {
      title: 'The first three cost 4',
      objective: 'Keep a finished answer for every shorter prefix.',
      prompt:
        'Filling Bookcase Shelves, before the last book is placed on the width-4 row: what must stay true?',
      correct: 'dp[3] is 4 and dp[6] is 5. dp[0] is 0.',
      distractors: [
        'Filling Bookcase Shelves has dp[7] already equal to 6. The last shelf is chosen before the earlier prefixes exist.',
        'Filling Bookcase Shelves has dp[3] equal to 7. Each of the first three books has its own shelf.',
        'Filling Bookcase Shelves has dp[0] equal to the first book height. An empty prefix still takes a shelf.',
      ],
      explanation:
        'Books 2 and 3 share a shelf of height 3 on top of the first book. Six books can be done in height 5, which is one worse than grouping the last four together.',
    },
    move: {
      title: 'Add 2 on top of 4',
      objective: 'Recall the suffix that wins for all seven books.',
      prompt:
        'Filling Bookcase Shelves: books 4 through 7 fit in width 4 and their tallest book is 2. What is next?',
      correct:
        'Add that 2 to dp[3], which is 4. dp[7] becomes 6. Leaving the last book alone costs 7.',
      distractors: [
        'Filling Bookcase Shelves adds 2 to dp[6]. The last book is the only one on the new shelf, so the height is 7.',
        'Filling Bookcase Shelves adds the thicknesses. The last shelf contributes 4, not its height.',
        'Filling Bookcase Shelves reorders the tall book to the front. Order does not matter.',
      ],
      explanation:
        'The last shelf starts at book 4. Everything before it is already solved by dp[3], and this shelf is only as tall as the book of height 2.',
    },
    guardrail: {
      title: 'The last two may not share',
      objective: 'Reject a suffix whose thickness exceeds the width.',
      prompt:
        'Filling Bookcase Shelves: the books are (1,3), (2,4), and (3,2), and the width is 4. What must you check?',
      correct:
        'Return 6. The first two share a shelf of height 4, and the last book adds 2. One book per shelf costs 9.',
      distractors: [
        'Filling Bookcase Shelves returns 9. Each book needs its own shelf.',
        'Filling Bookcase Shelves returns 4. The last two books share a shelf with the first.',
        'Filling Bookcase Shelves returns 8. The last two books share a shelf even though their thickness is 5.',
      ],
      explanation:
        'Thickness 2 + 3 is 5, which is past the width, so the last book cannot join the middle book. It can only sit on the shelf after the first two.',
    },
    proof: {
      title: 'Prove Filling Bookcase Shelves',
      objective: 'Justify why the table finishes.',
      prompt: 'What proves Filling Bookcase Shelves terminates with the minimum height?',
      correct:
        'Each prefix tries the suffixes that still fit, so it terminates. Complexity: O(n²) time and O(n) space.',
      distractors: [
        'Filling Bookcase Shelves walks the books once, so the time is linear and the extra space is constant.',
        'Filling Bookcase Shelves stores a height for every pair of books, so the extra space is quadratic.',
        'Filling Bookcase Shelves can reopen a finished prefix when a later book is shorter and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const RECIPES_TRAINING: ProblemDojoTrainingModel = {
  family: 'topological-sort',
  pattern: "Topological sort (Kahn's)",
  statement:
    'Point each ingredient at the recipes that need it. A recipe starts with a count of its ingredients. Supplies begin available. When a count hits zero the recipe is made and becomes an ingredient itself. A cycle never reaches zero.',
  scenario:
    'Find All Possible Recipes From Given Supplies visible case: bread from yeast and flour, then sandwich from bread and meat, returns [bread, sandwich].',
  invariant:
    "A recipe's count is how many of its ingredients are still missing. Only a count of zero is queued.",
  nextMove:
    'Flour drops bread from 1 to 0, so bread is made. Meat drops sandwich to 1, and bread then drops it to 0.',
  guardrail:
    'Burger is listed before bread, and cake and pie each need the other. The makeable recipes are bread, sandwich, and burger. Cake and pie stay at count 1.',
  proof:
    'Each ingredient is released once, so it terminates. Complexity: O(V+E) time and O(V+E) space.',
  complexity: { time: 'O(V+E)', space: 'O(V+E)' },
  gates: {
    recognize: {
      title: 'Bread, then sandwich',
      objective: 'Make a recipe only after every ingredient is available.',
      prompt:
        'Find All Possible Recipes From Given Supplies: bread needs yeast and flour, sandwich needs bread and meat, and the supplies are yeast, flour, and meat. Which pattern fits?',
      correct: 'Return [bread, sandwich]. Bread is made first, and then it supplies the sandwich.',
      distractors: [
        'Find All Possible Recipes From Given Supplies returns [bread]. A recipe cannot be an ingredient.',
        'Find All Possible Recipes From Given Supplies returns [sandwich, bread]. The sandwich is listed second, so it is made first.',
        'Find All Possible Recipes From Given Supplies returns nothing. Meat is a supply, but bread is not.',
      ],
      explanation: 'Yeast and flour finish bread. Meat and the new bread finish the sandwich.',
    },
    invariant: {
      title: 'Bread still needs one',
      objective: 'Keep the remaining count until it hits zero.',
      prompt:
        'Find All Possible Recipes From Given Supplies, after yeast is released and before flour: what must stay true?',
      correct: 'Bread still needs 1 ingredient. Sandwich still needs 2. Nothing has been made yet.',
      distractors: [
        'Find All Possible Recipes From Given Supplies has already made bread. One supply is enough.',
        'Find All Possible Recipes From Given Supplies has dropped sandwich to 1. Yeast is one of its ingredients.',
        'Find All Possible Recipes From Given Supplies has an empty queue. Flour and meat were discarded with yeast.',
      ],
      explanation:
        'Yeast is only an ingredient of bread. Flour is the other one, and it has not been released.',
    },
    move: {
      title: 'Flour finishes bread',
      objective: 'Recall the two drops that make the sandwich.',
      prompt:
        'Find All Possible Recipes From Given Supplies: bread still needs 1, and flour is released. What is next?',
      correct:
        'Make bread and queue it. Meat then leaves sandwich needing 1, and bread leaves it needing 0.',
      distractors: [
        'Find All Possible Recipes From Given Supplies makes the sandwich now. Flour was its last ingredient.',
        'Find All Possible Recipes From Given Supplies makes bread but does not queue it. A finished recipe is not an ingredient.',
        'Find All Possible Recipes From Given Supplies waits for meat before making bread. Supplies must be released in alphabetical order.',
      ],
      explanation:
        'Flour is the last missing ingredient of bread. Bread then joins the supplies and finishes the sandwich after meat.',
    },
    guardrail: {
      title: 'A cycle stays at 1',
      objective: 'Leave recipes that wait on each other, and do not require list order.',
      prompt:
        'Find All Possible Recipes From Given Supplies: burger is listed before bread, cake needs pie and sugar, and pie needs cake and flour. What must you check?',
      correct: 'Return bread, sandwich, and burger. Cake and pie each stay at count 1.',
      distractors: [
        'Find All Possible Recipes From Given Supplies returns every recipe. Sugar and flour are supplies, so the cycle is broken.',
        'Find All Possible Recipes From Given Supplies returns only bread. Burger is listed before the recipes it needs, so it is skipped.',
        'Find All Possible Recipes From Given Supplies returns cake and pie as well. Each has one supply, and that is enough.',
      ],
      explanation:
        'Bread unlocks sandwich, and sandwich unlocks burger, whatever the list order. Cake and pie each still wait on the other.',
    },
    proof: {
      title: 'Prove Find All Possible Recipes From Given Supplies',
      objective: 'Justify why the queue finishes.',
      prompt:
        'What proves Find All Possible Recipes From Given Supplies terminates with the makeable recipes?',
      correct:
        'Each ingredient is released once, so it terminates. Complexity: O(V+E) time and O(V+E) space.',
      distractors: [
        'Find All Possible Recipes From Given Supplies retries the recipe list until it stops changing, so the time is quadratic in the recipes alone.',
        'Find All Possible Recipes From Given Supplies stores only the supplies, so the extra space is constant.',
        'Find All Possible Recipes From Given Supplies can requeue a cycle and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const SUBSET_WORDS_TRAINING: ProblemDojoTrainingModel = {
  family: 'string',
  pattern: 'Multiset match',
  statement:
    'Tally the letters in the text once. A word qualifies when every letter it needs is still within that tally. Each word is checked against the full pile, so one word does not spend letters for the next.',
  scenario: 'Find All Subset Words visible case: text aabbc keeps ["abc", "aab"] and drops "bbb".',
  invariant:
    'The text tally never changes. After "abc" is accepted, aabbc still holds two a, two b, and one c.',
  nextMove:
    '"aab" needs two a and one b, and both fit. "bbb" needs a third b, and the pile only has two, so that word stops.',
  guardrail:
    'Text codebase and the words code, base, cab, ace, and bad all qualify. Accepting code does not remove the c that cab still needs.',
  proof:
    'Each word is weighed against the tally once, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Keep abc and aab',
      objective: 'Match a word to the text pile without spending it.',
      prompt:
        'Find All Subset Words: the text is aabbc and the words are abc, aab, and bbb. Which pattern fits?',
      correct: 'Return ["abc", "aab"]. "bbb" needs three b letters and the text has two.',
      distractors: [
        'Find All Subset Words returns ["abc"]. Accepting abc spends a b, so aab no longer fits.',
        'Find All Subset Words returns ["abc", "aab", "bbb"]. A letter only has to appear once.',
        'Find All Subset Words returns nothing. bbb overdraws, so the scan stops.',
      ],
      explanation:
        'abc and aab each fit the pile of two a, two b, and one c. The third b in bbb does not.',
    },
    invariant: {
      title: 'The pile is not spent',
      objective: 'Keep the original tally after an accepted word.',
      prompt: 'Find All Subset Words, after abc is accepted from aabbc: what must stay true?',
      correct: 'The tally is still two a, two b, and one c. aab has not been tested yet.',
      distractors: [
        'Find All Subset Words has one a, one b, and no c left. abc spent those letters.',
        'Find All Subset Words has already rejected aab. The next word inherits the remainder.',
        'Find All Subset Words has an empty tally. The first accepted word clears the pile.',
      ],
      explanation: 'Every word starts from the same tally. Accepting abc does not change aabbc.',
    },
    move: {
      title: 'The third b fails',
      objective: 'Recall which of the remaining words fit the same pile.',
      prompt:
        'Find All Subset Words: aabbc still has two a, two b, and one c. What is next for aab and bbb?',
      correct: 'Accept aab. Reject bbb when its third b is needed and only two are available.',
      distractors: [
        'Find All Subset Words rejects aab. The second a is more than the text holds.',
        'Find All Subset Words accepts bbb. Two b letters in the text are enough for three.',
        'Find All Subset Words stops after abc. A later word is not tested.',
      ],
      explanation:
        'aab needs two a and one b. bbb needs three b, and the pile stops that word alone.',
    },
    guardrail: {
      title: 'code does not spend cab',
      objective: 'Reject a shared budget across words.',
      prompt:
        'Find All Subset Words: the text is codebase and the words are code, base, cab, ace, and bad. What must you check?',
      correct: 'Return all five. Accepting code leaves the c that cab still needs.',
      distractors: [
        'Find All Subset Words returns only code. The later words share one pile and run out of letters.',
        'Find All Subset Words returns code and base. cab repeats c, so it fails after code.',
        'Find All Subset Words returns nothing. Five words cannot all fit inside one eight-letter text.',
      ],
      explanation:
        'Each word is weighed against codebase on its own. code, base, cab, ace, and bad each fit that pile.',
    },
    proof: {
      title: 'Prove Find All Subset Words',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Find All Subset Words terminates with the words that fit?',
      correct:
        'Each word is weighed against the tally once, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Find All Subset Words tries every subset of the text, so the time is exponential and the extra space is linear.',
        'Find All Subset Words stores a tally per word, so the extra space grows with the word list.',
        'Find All Subset Words can reopen an accepted word when a later word fails and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const ANAGRAM_INDEX_TRAINING: ProblemDojoTrainingModel = {
  family: 'sliding-window',
  pattern: 'Sliding window freq',
  statement:
    'A window the length of the pattern slides across the text. The pattern letters start owed. Each new letter pays one, and the letter that falls off the left is owed again. Every count at zero means that start is an anagram.',
  scenario:
    'Find Anagram Substring Indices visible case: s is cbaebabacd and p is abc, so the starts are [0, 6].',
  invariant:
    'The window is exactly three letters. At index 2 it holds cba and every count is zero.',
  nextMove:
    'At index 8 the window is bac. Adding c and dropping the a at index 5 brings every count back to zero, so record 6.',
  guardrail:
    's is abbaab and p is aab, so the starts are [2, 3]. The window abb has two b and one a, which is not two a and one b. s ab with p abc is empty because the pattern is longer.',
  proof:
    'Each letter enters and leaves the window once, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Starts at 0 and 6',
      objective: 'Match a fixed-length window to the pattern counts.',
      prompt: 'Find Anagram Substring Indices: s is cbaebabacd and p is abc. Which pattern fits?',
      correct: 'Return [0, 6]. The windows are cba and bac.',
      distractors: [
        'Find Anagram Substring Indices returns [0]. Only a window that spells abc in order counts.',
        'Find Anagram Substring Indices returns [0, 1, 6]. Every window that contains a, b, and c counts, whatever its length.',
        'Find Anagram Substring Indices returns nothing. cba is not the same string as abc.',
      ],
      explanation: 'cba at index 0 and bac at index 6 each hold one a, one b, and one c.',
    },
    invariant: {
      title: 'The window is cba',
      objective: 'Keep the window the same length as the pattern.',
      prompt:
        'Find Anagram Substring Indices, when the right edge first reaches index 2 of cbaebabacd: what must stay true?',
      correct: 'The window is cba and every count is zero. The start 0 is already recorded.',
      distractors: [
        'Find Anagram Substring Indices is still owed one a. The letters arrived as c, b, a, so a was never paid.',
        'Find Anagram Substring Indices holds all three letters plus the next e. The window grows until the text ends.',
        'Find Anagram Substring Indices has not recorded 0. A match is stored only at the end of the scan.',
      ],
      explanation:
        'abc owes one of each letter. c, b, and a pay that debt, and the window is exactly three letters.',
    },
    move: {
      title: 'Record 6 at bac',
      objective: 'Recall the add and the drop that clear the counts.',
      prompt:
        'Find Anagram Substring Indices: the right edge is the c at index 8, and the a at index 5 falls off. What is next?',
      correct: 'The window is bac and every count is zero. Record 6.',
      distractors: [
        'Find Anagram Substring Indices skips 6. The a that fell off is still counted, so the window stays unbalanced.',
        'Find Anagram Substring Indices records 8. The index of the newest letter is the start.',
        'Find Anagram Substring Indices records 5. The letter that falls off is the start of the match.',
      ],
      explanation:
        'Adding c pays the leftover c, and dropping the a at index 5 clears the surplus a. The window bac starts at 6.',
    },
    guardrail: {
      title: 'Two b is not two a',
      objective: 'Reject a window whose counts match the letters but not the amounts.',
      prompt: 'Find Anagram Substring Indices: s is abbaab and p is aab. What must you check?',
      correct: 'Return [2, 3]. The windows are baa and aab. abb is not a match.',
      distractors: [
        'Find Anagram Substring Indices returns [0]. abb contains a and b, so the first window counts.',
        'Find Anagram Substring Indices returns [0, 2, 3]. Every window of length 3 that uses only a and b counts.',
        'Find Anagram Substring Indices returns nothing. A pattern with a repeated letter has no anagram window.',
      ],
      explanation:
        'aab needs two a and one b. abb has those letters in the wrong amounts. baa and aab have the right amounts.',
    },
    proof: {
      title: 'Prove Find Anagram Substring Indices',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Find Anagram Substring Indices terminates with the anagram starts?',
      correct:
        'Each letter enters and leaves the window once, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Find Anagram Substring Indices compares the pattern with every substring, so the time is quadratic and the extra space is linear.',
        'Find Anagram Substring Indices stores a count table per start index, so the extra space grows with the text.',
        'Find Anagram Substring Indices can reopen a recorded start when a later window fails and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const FIND_REPLACE_TRAINING: ProblemDojoTrainingModel = {
  family: 'string',
  pattern: 'Index Map',
  statement:
    'File a replacement only when its source matches the original string at that index. Then scan left to right: write the target and jump by the source length, or copy one character.',
  scenario:
    'Find and Replace in String visible case: abcd with a→eee at 0 and cd→ffff at 2 becomes eeebffff.',
  invariant:
    'Both matches are filed before any character is written. Index 1, the b, has no replacement.',
  nextMove:
    'Write eee and jump 1, copy b, then write ffff and jump 2. The jump is the source length, not the target length.',
  guardrail:
    'Operations at 2, 0, and 2 are cd→xx, a→y, and ce→zzz. ce does not match the original cd, so the filed xx stays. The result is ybxx.',
  proof: 'Each index is visited once, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'eee, b, ffff',
      objective: 'Apply every match against the original string.',
      prompt:
        'Find and Replace in String: s is abcd, indices are 0 and 2, sources are a and cd, and targets are eee and ffff. Which pattern fits?',
      correct: 'Return eeebffff. a and cd both match the original.',
      distractors: [
        'Find and Replace in String returns eeebcd. After eee is written, index 2 is no longer cd.',
        'Find and Replace in String returns eeeffff. The b between the two matches is skipped.',
        'Find and Replace in String returns abcd. A target longer than its source is illegal.',
      ],
      explanation: 'a at 0 becomes eee, b is copied, and cd at 2 becomes ffff.',
    },
    invariant: {
      title: 'Both matches are filed first',
      objective: 'Keep the original matches before the scan writes anything.',
      prompt:
        'Find and Replace in String, before the left-to-right scan of abcd starts: what must stay true?',
      correct: 'Index 0 files a→eee and index 2 files cd→ffff. Index 1 has no replacement.',
      distractors: [
        'Find and Replace in String has already written eee. The map is built while the result is written.',
        'Find and Replace in String has filed b→b. Every character is a replacement.',
        'Find and Replace in String has filed only index 0. The later index is tested after the first write.',
      ],
      explanation: 'Both operations match abcd, so both are filed before i moves.',
    },
    move: {
      title: 'Jump by the source',
      objective: 'Recall the write and the jump at the first match.',
      prompt: 'Find and Replace in String: index 0 files a→eee. What is next?',
      correct: 'Write eee and jump 1. Then copy b, and at index 2 write ffff and jump 2.',
      distractors: [
        'Find and Replace in String writes eee and jumps 3. The jump is the target length, so b and c are skipped.',
        'Find and Replace in String writes eee and stays at index 0. The next character is read again.',
        'Find and Replace in String copies a and then writes eee after it. The source stays in the result.',
      ],
      explanation:
        'The matched source is one character, so i advances by 1 even though three characters were written.',
    },
    guardrail: {
      title: 'A miss does not erase a hit',
      objective: 'Reject a later operation that fails at an index already filed.',
      prompt:
        'Find and Replace in String: s is abcd, the indices are 2, 0, and 2, the sources are cd, a, and ce, and the targets are xx, y, and zzz. What must you check?',
      correct: 'Return ybxx. ce does not match the original cd, so the filed xx stays.',
      distractors: [
        'Find and Replace in String returns ybzzz. The later operation at index 2 replaces the earlier one.',
        'Find and Replace in String returns ybcd. A second operation at index 2 clears the filed match.',
        'Find and Replace in String returns xxbcd. The operations must be applied in index order, so a at 0 is seen too late.',
      ],
      explanation:
        'cd matches and is filed. ce does not match abcd, so it is never filed. a becomes y and b is copied.',
    },
    proof: {
      title: 'Prove Find and Replace in String',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Find and Replace in String terminates with the rebuilt string?',
      correct:
        'Each index is visited once, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Find and Replace in String retries the operations after every write, so the time is quadratic and the extra space is constant.',
        'Find and Replace in String stores only the original string, so the extra space is constant.',
        'Find and Replace in String can revisit an index when a target is longer than its source and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DEGREE_TRAINING: ProblemDojoTrainingModel = {
  family: 'graph-traversal',
  pattern: 'Degree count from adjacency',
  statement:
    'In an undirected adjacency list, each edge is stored at both ends. The degree of a vertex is the length of its own row. The other rows are the same edges read from the other end.',
  scenario: 'Find Degree of Vertex visible case: row 2 is [0, 1, 3, 4], so deg(2) = 4.',
  invariant: 'Only row 2 is being counted. The four neighbors are 0, 1, 3, and 4.',
  nextMove:
    'The fourth entry, 4, raises the count from 3 to 4. That is the degree. Row 0 also lists 2, and that entry is not added.',
  guardrail:
    'Row 3 of the five-vertex list is [1, 2, 4], so deg(3) = 3. Counting every row that mentions 3 doubles each edge and returns 6.',
  proof: 'The row is read once, so it terminates. Complexity: O(1) time and O(1) space.',
  complexity: { time: 'O(1)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Four neighbors',
      objective: 'Read the degree from one adjacency row.',
      prompt: 'Find Degree of Vertex: row 2 is [0, 1, 3, 4]. Which pattern fits?',
      correct: 'Return deg(2) = 4. The row length is the degree.',
      distractors: [
        'Find Degree of Vertex returns 8. Every row that lists 2 is added as well.',
        'Find Degree of Vertex returns 3. The vertex itself is subtracted from the row.',
        'Find Degree of Vertex returns 6. Every row in the graph is counted.',
      ],
      explanation: 'The edges touching 2 are stored as 0, 1, 3, and 4 in its own row.',
    },
    invariant: {
      title: 'Stay on row 2',
      objective: 'Keep the count inside the queried row.',
      prompt:
        'Find Degree of Vertex, while the entries of row 2 are being counted: what must stay true?',
      correct:
        'The neighbors seen so far are a prefix of [0, 1, 3, 4]. No other row has been opened.',
      distractors: [
        'Find Degree of Vertex has also opened row 0. The edge 2–0 must be counted from both ends.',
        'Find Degree of Vertex has marked 2 visited. A degree count is a graph search.',
        'Find Degree of Vertex has already stored 4. The answer is known before the row is read.',
      ],
      explanation:
        'Each edge is stored in this row once. The matching entry in the neighbor row is the same edge.',
    },
    move: {
      title: 'The fourth entry finishes it',
      objective: 'Recall the last neighbor that makes the degree 4.',
      prompt:
        'Find Degree of Vertex: three neighbors of vertex 2 have been counted, and the last entry is 4. What is next?',
      correct: 'The count rises to 4. That is deg(2). The 2 stored in row 0 is not added.',
      distractors: [
        'Find Degree of Vertex adds the 2 from row 0. The count becomes 5.',
        'Find Degree of Vertex stops at 3. The last neighbor is the vertex itself.',
        'Find Degree of Vertex opens row 4 and counts its neighbors too.',
      ],
      explanation: 'Entry 4 is the edge 2–4. After it, the row is finished, and the degree is 4.',
    },
    guardrail: {
      title: 'Do not count both ends',
      objective: 'Reject a scan that adds the reverse entry of every edge.',
      prompt: 'Find Degree of Vertex: row 3 is [1, 2, 4]. What must you check?',
      correct: 'Return deg(3) = 3. Counting every row that mentions 3 returns 6.',
      distractors: [
        'Find Degree of Vertex returns 6. Each edge is stored twice, so both copies count.',
        'Find Degree of Vertex returns 4. The vertex 3 is included in its own degree.',
        'Find Degree of Vertex returns 1. Only the first neighbor is an edge.',
      ],
      explanation:
        'The three neighbors are the three edges. The reverse entries in rows 1, 2, and 4 are those same edges.',
    },
    proof: {
      title: 'Prove Find Degree of Vertex',
      objective: 'Justify why the row read finishes.',
      prompt: 'What proves Find Degree of Vertex terminates with the degree?',
      correct: 'The row is read once, so it terminates. Complexity: O(1) time and O(1) space.',
      distractors: [
        'Find Degree of Vertex searches every row, so the time grows with the whole graph and the extra space is linear.',
        'Find Degree of Vertex stores a visited mark per vertex, so the extra space grows with the graph.',
        'Find Degree of Vertex can reopen a neighbor row when an edge is stored twice and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const NODE_DISTANCE_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'LCA + heights',
  statement:
    'The distance between two nodes is the number of edges on the path between them. Find their lowest common ancestor, then add the depth of each node measured down from that ancestor.',
  scenario:
    'Find Distance of Two Nodes in a Binary Tree visible case: nodes 6 and 4 meet at 5, and the distance is 1 + 2 = 3.',
  invariant: 'The ancestor is 5. Depths are counted down from 5, not from the root 3.',
  nextMove: '6 is one edge below 5. 4 is two edges below 5, through 2. The distance is 3.',
  guardrail:
    'Nodes 7 and 5 meet at 5, because 5 is an ancestor of 7. The depths are 2 and 0, so the distance is 2. Adding the root depths 3 and 1 returns 4.',
  proof: 'Each node is visited once, so it terminates. Complexity: O(n) time and O(h) space.',
  complexity: { time: 'O(n)', space: 'O(h)' },
  gates: {
    recognize: {
      title: 'One edge plus two',
      objective: 'Add the two depths measured from the ancestor.',
      prompt:
        'Find Distance of Two Nodes in a Binary Tree: the tree is [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], and the nodes are 6 and 4. Which pattern fits?',
      correct: 'Return 3. The ancestor is 5, and the depths are 1 and 2.',
      distractors: [
        'Find Distance of Two Nodes in a Binary Tree returns 5. The root depths of 6 and 4 are added and the shared path is kept.',
        'Find Distance of Two Nodes in a Binary Tree returns 2. Only the deeper node is counted.',
        'Find Distance of Two Nodes in a Binary Tree returns 4. The path is counted in nodes rather than edges.',
      ],
      explanation:
        '6 is the left child of 5. 4 sits under 2, which sits under 5. That path has three edges.',
    },
    invariant: {
      title: 'Depths start at 5',
      objective: 'Keep the ancestor fixed before either depth is measured.',
      prompt:
        'Find Distance of Two Nodes in a Binary Tree, once 5 is known to be the ancestor of 6 and 4: what must stay true?',
      correct: 'Depths are counted down from 5. The root 3 is not the start of either depth.',
      distractors: [
        'Find Distance of Two Nodes in a Binary Tree counts depth from 3. The ancestor has not changed the starting point.',
        'Find Distance of Two Nodes in a Binary Tree has already added the depths. The ancestor is found after the sum.',
        'Find Distance of Two Nodes in a Binary Tree treats 2 as the ancestor. 4 and 6 both sit under 2.',
      ],
      explanation: '6 and 4 split at 5. Node 2 is an ancestor of 4 only.',
    },
    move: {
      title: 'Add 1 and 2',
      objective: 'Recall the two depths under node 5.',
      prompt:
        'Find Distance of Two Nodes in a Binary Tree: 6 is one edge below 5, and 4 is reached by 5, then 2, then 4. What is next?',
      correct: 'Add 1 and 2. The distance is 3.',
      distractors: [
        'Find Distance of Two Nodes in a Binary Tree adds the root depths 2 and 3. The distance is 5.',
        'Find Distance of Two Nodes in a Binary Tree stops at 2. The edge from 5 to 6 is not on the path.',
        'Find Distance of Two Nodes in a Binary Tree multiplies the depths. The distance is 2.',
      ],
      explanation: 'One edge reaches 6, and two edges reach 4. Their sum is the path 6–5–2–4.',
    },
    guardrail: {
      title: 'An ancestor has depth 0',
      objective: 'Reject a sum of root depths when one node sits on the path to the other.',
      prompt:
        'Find Distance of Two Nodes in a Binary Tree: the nodes are 7 and 5, and 5 is an ancestor of 7. What must you check?',
      correct: 'Return 2. The depths from 5 are 2 and 0. The root depths 3 and 1 sum to 4.',
      distractors: [
        'Find Distance of Two Nodes in a Binary Tree returns 4. Both root depths are added.',
        'Find Distance of Two Nodes in a Binary Tree returns 0. An ancestor means the nodes are the same.',
        'Find Distance of Two Nodes in a Binary Tree returns 3. The root depth of 7 is the whole distance.',
      ],
      explanation: 'The path is 7–2–5. Node 5 contributes no extra edges below itself.',
    },
    proof: {
      title: 'Prove Find Distance of Two Nodes in a Binary Tree',
      objective: 'Justify why the search finishes.',
      prompt:
        'What proves Find Distance of Two Nodes in a Binary Tree terminates with the edge count?',
      correct: 'Each node is visited once, so it terminates. Complexity: O(n) time and O(h) space.',
      distractors: [
        'Find Distance of Two Nodes in a Binary Tree compares every pair of nodes, so the time is quadratic and the extra space is constant.',
        'Find Distance of Two Nodes in a Binary Tree stores a depth for every node, so the extra space is linear in the whole tree.',
        'Find Distance of Two Nodes in a Binary Tree can climb back to the root after the ancestor is found and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DISTINCT_PALI_TRAINING: ProblemDojoTrainingModel = {
  family: 'trie',
  pattern: 'Suffix trie + palindrome check',
  statement:
    'Insert every suffix into a trie, so each path is one distinct substring. The empty root is not counted. A path counts when it reads the same both ways.',
  scenario:
    'Find Distinct Palindromic Substrings visible case: aba has 3 distinct palindromes, "a", "aba", and "b".',
  invariant: 'The two a letters in aba share one trie path. That path has been counted once.',
  nextMove:
    'The path aba reads the same both ways, so the count becomes 3 with "a", "aba", and "b". The path ab does not.',
  guardrail:
    'aabb has 4 distinct palindromes: "a", "aa", "b", and "bb". Counting both copies of "a" and both copies of "b" returns 6, and "ab" is not a palindrome.',
  proof:
    'Each trie path is checked once, so it terminates. Complexity: O(n³) time and O(n²) space.',
  complexity: { time: 'O(n³)', space: 'O(n²)' },
  gates: {
    recognize: {
      title: 'Three strings in aba',
      objective: 'Count each palindromic path once.',
      prompt: 'Find Distinct Palindromic Substrings: the string is aba. Which pattern fits?',
      correct: 'Return 3. The strings are "a", "aba", and "b".',
      distractors: [
        'Find Distinct Palindromic Substrings returns 4. The first a and the last a are separate answers.',
        'Find Distinct Palindromic Substrings returns 6. Every substring of aba is a palindrome.',
        'Find Distinct Palindromic Substrings returns 1. Only the whole string aba counts.',
      ],
      explanation:
        'a, b, and aba each read the same both ways. The second a is the same path as the first.',
    },
    invariant: {
      title: 'One path for a',
      objective: 'Keep a repeated letter on the path already counted.',
      prompt:
        'Find Distinct Palindromic Substrings, after the path "a" has been counted in aba: what must stay true?',
      correct: 'The last a uses that same path. It is not a new palindrome.',
      distractors: [
        'Find Distinct Palindromic Substrings opens a second path for the last a. Repeated letters never share a node.',
        'Find Distinct Palindromic Substrings has counted the empty root. The empty string is a palindrome.',
        'Find Distinct Palindromic Substrings has already counted ab. Every prefix of a palindrome is a palindrome.',
      ],
      explanation:
        'Both a letters are the suffix or the prefix "a", and that suffix is inserted once.',
    },
    move: {
      title: 'aba is the third',
      objective: 'Recall which paths of aba are palindromes.',
      prompt:
        'Find Distinct Palindromic Substrings: "a" and "b" are already counted in aba. What is next for the path aba?',
      correct: 'Count aba. The total is 3. The path ab is not a palindrome.',
      distractors: [
        'Find Distinct Palindromic Substrings skips aba. A string longer than one letter is not checked.',
        'Find Distinct Palindromic Substrings counts ab as well. It starts and ends with different letters, but it sits inside a palindrome.',
        'Find Distinct Palindromic Substrings counts the last a again. The total becomes 4.',
      ],
      explanation:
        'aba reads the same both ways. ab and ba do not, and the second a was already counted.',
    },
    guardrail: {
      title: 'Both copies of a are one',
      objective: 'Reject a count of occurrences instead of distinct paths.',
      prompt: 'Find Distinct Palindromic Substrings: the string is aabb. What must you check?',
      correct: 'Return 4. The strings are "a", "aa", "b", and "bb". "ab" is not a palindrome.',
      distractors: [
        'Find Distinct Palindromic Substrings returns 6. Both copies of a and both copies of b count.',
        'Find Distinct Palindromic Substrings returns 5. ab is included because it sits between the palindromes.',
        'Find Distinct Palindromic Substrings returns 2. Only the even-length blocks aa and bb count.',
      ],
      explanation:
        'The single a and the single b are each one path. aa and bb are two more, and ab is not a palindrome.',
    },
    proof: {
      title: 'Prove Find Distinct Palindromic Substrings',
      objective: 'Justify why the trie walk finishes.',
      prompt:
        'What proves Find Distinct Palindromic Substrings terminates with the distinct count?',
      correct:
        'Each trie path is checked once, so it terminates. Complexity: O(n³) time and O(n²) space.',
      distractors: [
        'Find Distinct Palindromic Substrings checks each path in constant time, so the time is linear and the extra space is constant.',
        'Find Distinct Palindromic Substrings stores one node per letter of the input, so the extra space is linear.',
        'Find Distinct Palindromic Substrings can revisit a shared path every time the letter occurs and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const DUP_MISSING_TRAINING: ProblemDojoTrainingModel = {
  family: 'bit-manipulation',
  pattern: 'XOR + math',
  statement:
    'XOR the array with 1..n. Matching numbers cancel, leaving the duplicate XOR the missing value. The lowest set bit splits those two numbers, and the one that occurs in the array is the duplicate.',
  scenario: 'Find Duplicate and Missing visible case: [1, 2, 2, 4] returns [2, 3].',
  invariant: 'After the fold, xorAll is 1, which is 2 XOR 3. The lowest set bit is 1.',
  nextMove:
    'The set-bit bucket is X = 3 and the other bucket is Y = 2. 3 never occurs in the array, so 3 is missing and 2 is the duplicate.',
  guardrail:
    '[3, 5, 1, 3, 2] returns [3, 4]. Index 2 holds 1, not the duplicate. 3 occurs at index 0 and index 3.',
  proof:
    'The array is scanned a constant number of times, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: '2 twice, 3 absent',
      objective: 'Name the duplicate and the missing value.',
      prompt: 'Find Duplicate and Missing: the array is [1, 2, 2, 4]. Which pattern fits?',
      correct: 'Return [2, 3]. 2 is the duplicate and 3 is the missing value.',
      distractors: [
        'Find Duplicate and Missing returns [3, 2]. The missing value is reported first.',
        'Find Duplicate and Missing returns [2, 4]. The last value is treated as missing.',
        'Find Duplicate and Missing returns [1, 3]. The first value is the duplicate.',
      ],
      explanation: '1 and 4 appear once. 2 appears twice, and 3 is absent from 1..4.',
    },
    invariant: {
      title: 'The fold is 1',
      objective: 'Keep the XOR of the duplicate and the missing value.',
      prompt:
        'Find Duplicate and Missing, after [1, 2, 2, 4] and 1..4 have been folded: what must stay true?',
      correct: 'xorAll is 1, which is 2 XOR 3. The two answers have not been split yet.',
      distractors: [
        'Find Duplicate and Missing has xorAll equal to 2. The duplicate is the whole accumulator.',
        'Find Duplicate and Missing has already returned [2, 3]. The split happens during the first fold.',
        'Find Duplicate and Missing has xorAll equal to 0. A duplicate and a missing value cancel each other.',
      ],
      explanation:
        '1 and 4 cancel. 2 remains from the extra copy, and 3 remains because it was expected and never seen. 2 XOR 3 is 1.',
    },
    move: {
      title: '3 is not in the array',
      objective: 'Recall which bucket value is present.',
      prompt:
        'Find Duplicate and Missing: X is 3, Y is 2, and the array is [1, 2, 2, 4]. What is next?',
      correct: '3 never occurs, so 3 is missing and 2 is the duplicate. Return [2, 3].',
      distractors: [
        'Find Duplicate and Missing returns [3, 2]. X is always the duplicate.',
        'Find Duplicate and Missing returns [2, 4]. Y is the last even value in the array.',
        'Find Duplicate and Missing returns [1, 2]. The lowest set bit is the missing value.',
      ],
      explanation:
        'The scan looks for 3 and does not find it. The other bucket, 2, is the value that occurs twice.',
    },
    guardrail: {
      title: 'Index 2 is not the duplicate',
      objective: 'Reject a read of one index when the array is unsorted.',
      prompt: 'Find Duplicate and Missing: the array is [3, 5, 1, 3, 2]. What must you check?',
      correct: 'Return [3, 4]. Index 2 holds 1. 3 occurs at index 0 and index 3.',
      distractors: [
        'Find Duplicate and Missing returns [1, 4]. Index 2 is the duplicate.',
        'Find Duplicate and Missing returns [5, 4]. The largest value is the duplicate.',
        'Find Duplicate and Missing returns [3, 5]. The value after the first 3 is missing.',
      ],
      explanation: 'The numbers 1..5 should appear once. 3 appears twice and 4 never appears.',
    },
    proof: {
      title: 'Prove Find Duplicate and Missing',
      objective: 'Justify why the passes finish.',
      prompt: 'What proves Find Duplicate and Missing terminates with the two values?',
      correct:
        'The array is scanned a constant number of times, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Find Duplicate and Missing sorts the array, so the time is O(n log n) and the extra space is linear.',
        'Find Duplicate and Missing stores a count for every value, so the extra space is linear.',
        'Find Duplicate and Missing can rescan the array once per value and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const FIND_DUP_NUM_TRAINING: ProblemDojoTrainingModel = {
  family: 'two-pointers',
  pattern: 'Floyd cycle',
  statement:
    'Each value is a jump from that index. A repeated value closes a cycle, and the cycle entrance is the duplicate. One walker jumps once and the other jumps twice until they meet, then both jump once from the start and from that meeting index.',
  scenario:
    'Find the Duplicate Number visible case: [1, 3, 4, 2, 2] returns 2. The first collision is index 4.',
  invariant:
    'During the race, one walker jumps once and the other jumps twice. They first meet at index 4, inside the cycle.',
  nextMove:
    'Reset one walker to index 0 and leave the other at 4. Both then jump once. They meet at 2, which is the duplicate.',
  guardrail:
    '[3, 1, 3, 4, 2] returns 3. The first collision is index 2, and that index is not the duplicate.',
  proof:
    'Each phase advances at least one walker, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'The entrance is 2',
      objective: 'Read the duplicate from the cycle entrance.',
      prompt: 'Find the Duplicate Number: the array is [1, 3, 4, 2, 2]. Which pattern fits?',
      correct: 'Return 2. The first collision is index 4, and the entrance is 2.',
      distractors: [
        'Find the Duplicate Number returns 4. The first collision index is the duplicate.',
        'Find the Duplicate Number returns 1. The value at index 0 is the duplicate.',
        'Find the Duplicate Number returns 3. The second value is the duplicate.',
      ],
      explanation:
        'Index 4 holds 2, and index 3 also holds 2. The walkers first meet at 4, then the entrance walk meets at 2.',
    },
    invariant: {
      title: 'The race meets at 4',
      objective: 'Keep the two speeds until the first collision.',
      prompt:
        'Find the Duplicate Number, while the walkers race through [1, 3, 4, 2, 2]: what must stay true?',
      correct: 'One walker jumps once and the other jumps twice. Their first meeting is index 4.',
      distractors: [
        'Find the Duplicate Number advances both walkers once from the start. The race uses one speed.',
        'Find the Duplicate Number has already returned 2. The entrance is known before the race ends.',
        'Find the Duplicate Number meets at index 2. The first collision is the entrance.',
      ],
      explanation:
        'The faster walker gains one hop each round. They collide at index 4, which is inside the loop.',
    },
    move: {
      title: 'Reset and meet at 2',
      objective: 'Recall the second walk that finds the entrance.',
      prompt:
        'Find the Duplicate Number: the walkers have met at index 4 in [1, 3, 4, 2, 2]. What is next?',
      correct: 'Reset one walker to index 0. Both jump once until they meet at 2.',
      distractors: [
        'Find the Duplicate Number returns 4. The first meeting index is the answer.',
        'Find the Duplicate Number keeps the faster walker at two jumps. The entrance walk uses the race speeds.',
        'Find the Duplicate Number starts both walkers at index 4. The start of the array is no longer used.',
      ],
      explanation:
        'One walker restarts at 0 and the other stays at 4. Equal steps meet at the entrance, which is 2.',
    },
    guardrail: {
      title: 'Index 2 is not the value',
      objective: 'Reject the first collision when it is not the entrance.',
      prompt: 'Find the Duplicate Number: the array is [3, 1, 3, 4, 2]. What must you check?',
      correct: 'Return 3. The first collision is index 2, and that index is not the duplicate.',
      distractors: [
        'Find the Duplicate Number returns 2. The first collision index is the duplicate.',
        'Find the Duplicate Number returns 1. The second value is the duplicate.',
        'Find the Duplicate Number returns 4. The last new value before a repeat is the duplicate.',
      ],
      explanation:
        '3 is stored at index 0 and index 2. The race meets at index 2, and the entrance walk meets at 3.',
    },
    proof: {
      title: 'Prove Find the Duplicate Number',
      objective: 'Justify why the two walks finish.',
      prompt: 'What proves Find the Duplicate Number terminates with the duplicate?',
      correct:
        'Each phase advances at least one walker, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Find the Duplicate Number stores every seen value, so the time is linear and the extra space is linear.',
        'Find the Duplicate Number sorts the array, so the time is O(n log n) and the extra space is linear.',
        'Find the Duplicate Number can keep racing after the walkers meet and never start the entrance walk.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const LARGE_FILES_TRAINING: ProblemDojoTrainingModel = {
  family: 'graph-traversal',
  pattern: 'Filesystem walk with size filter',
  statement:
    'Visit every entry. Skip directories. Keep a file only when its size is strictly greater than 5 MiB, which is 5,242,880 bytes. Then sort the kept paths.',
  scenario:
    'Find Files Size Larger Than 5M visible case: big.bin is 6 MiB and huge.zip is 10 MiB, so the paths are root/big.bin, root/huge.zip.',
  invariant:
    'root is a directory and is not in the list. After big.bin is kept, the only match is root/big.bin.',
  nextMove:
    'medium.dat is 3 MiB, so it is skipped. huge.zip is 10 MiB, so it is appended. Sorting leaves big.bin before huge.zip.',
  guardrail:
    'exact.bin is 5,242,880 bytes and is skipped. app.log is one byte over and is kept. old.log is 5,200,000 bytes and is skipped. The paths are root/logs/app.log, root/video.mp4.',
  proof:
    'Every entry is visited once and the kept paths are sorted, so it terminates. Complexity: O(entries log entries) time and O(entries) space.',
  complexity: { time: 'O(entries log entries)', space: 'O(entries)' },
  gates: {
    recognize: {
      title: 'Two files over 5 MiB',
      objective: 'Keep only files strictly larger than 5 MiB.',
      prompt:
        'Find Files Size Larger Than 5M: root is a directory, small.txt is 1 KiB, big.bin is 6 MiB, medium.dat is 3 MiB, and huge.zip is 10 MiB. Which pattern fits?',
      correct:
        'Return root/big.bin, root/huge.zip. The directory and the smaller files are left out.',
      distractors: [
        'Find Files Size Larger Than 5M returns root as well. A directory is a match when the walk enters it.',
        'Find Files Size Larger Than 5M returns root/medium.dat as well. 3 MiB is over the limit.',
        'Find Files Size Larger Than 5M returns only root/huge.zip. Only the largest file is kept.',
      ],
      explanation:
        '6 MiB and 10 MiB are over 5 MiB. 1 KiB and 3 MiB are not, and root is a directory.',
    },
    invariant: {
      title: 'Only big.bin so far',
      objective: 'Keep directories out of the match list.',
      prompt:
        'Find Files Size Larger Than 5M, after big.bin is kept and before medium.dat is weighed: what must stay true?',
      correct: 'The only match is root/big.bin. root was skipped because it is a directory.',
      distractors: [
        'Find Files Size Larger Than 5M already lists root. Entering a directory records its path.',
        'Find Files Size Larger Than 5M already lists huge.zip. Later files are collected before earlier ones.',
        'Find Files Size Larger Than 5M has an empty list. A file is recorded only after the walk ends.',
      ],
      explanation:
        'The directory was skipped, small.txt was under the limit, and big.bin was appended.',
    },
    move: {
      title: 'Append huge.zip',
      objective: 'Recall the last file and the sort.',
      prompt:
        'Find Files Size Larger Than 5M: medium.dat is 3 MiB and huge.zip is 10 MiB. What is next?',
      correct:
        'Skip medium.dat. Append root/huge.zip. The sorted paths are root/big.bin, root/huge.zip.',
      distractors: [
        'Find Files Size Larger Than 5M appends medium.dat. 3 MiB is close enough to 5 MiB.',
        'Find Files Size Larger Than 5M puts huge.zip first. The largest file sorts to the front.',
        'Find Files Size Larger Than 5M stops after big.bin. One match is enough.',
      ],
      explanation:
        'medium.dat is under the limit. huge.zip is over it, and big.bin already sorts before huge.zip.',
    },
    guardrail: {
      title: 'Exact 5 MiB is not larger',
      objective: 'Reject a file that is equal to the limit, and still descend into directories.',
      prompt:
        'Find Files Size Larger Than 5M: exact.bin is 5,242,880 bytes, logs is a directory, app.log is 5,242,881 bytes, old.log is 5,200,000 bytes, and video.mp4 is 7 MiB. What must you check?',
      correct: 'Return root/logs/app.log, root/video.mp4. exact.bin and old.log stay out.',
      distractors: [
        'Find Files Size Larger Than 5M returns root/exact.bin as well. A file equal to 5 MiB qualifies.',
        'Find Files Size Larger Than 5M returns only root/video.mp4. A directory named logs is not descended into.',
        'Find Files Size Larger Than 5M returns root/logs/old.log as well. 5,200,000 bytes is over 5 MiB.',
      ],
      explanation:
        'The test is strictly greater than 5,242,880. app.log is one byte over, and the walk still enters logs.',
    },
    proof: {
      title: 'Prove Find Files Size Larger Than 5M',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Find Files Size Larger Than 5M terminates with the sorted paths?',
      correct:
        'Every entry is visited once and the kept paths are sorted, so it terminates. Complexity: O(entries log entries) time and O(entries) space.',
      distractors: [
        'Find Files Size Larger Than 5M walks the entries once and does not sort, so the time is linear in the entries and the extra space is constant.',
        'Find Files Size Larger Than 5M stores only the current path, so the extra space is constant.',
        'Find Files Size Larger Than 5M can reopen a directory after its files are weighed and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const FIRST_LAST_TRAINING: ProblemDojoTrainingModel = {
  family: 'binary-search',
  pattern: 'Binary search bounds',
  statement:
    'The array is sorted, so the target occupies one contiguous block. The first search finds the leftmost index whose value is at least the target. The second finds the first index whose value is past the target, and the last position is one before that.',
  scenario:
    'Find First and Last Position of Element in Sorted Array visible case: [5, 7, 7, 8, 8, 10] and target 8 return [3, 4].',
  invariant:
    'The lower search has converged at index 3, and the value there is 8. Index 4 is the same value, but it is not the first.',
  nextMove:
    'The upper search closes at index 5, where the value is 10. The last 8 is one step left, at index 4.',
  guardrail:
    'Target 10 returns [5, 5]. The upper search must be allowed to stop at index 6, one past the end. Capping it at 5 prints [5, 4]. Target 6 returns [-1, -1].',
  proof:
    'Each search halves the remaining range, so it terminates. Complexity: O(log n) time and O(1) space.',
  complexity: { time: 'O(log n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'The block of 8s',
      objective: 'Return the first and last index of the target.',
      prompt:
        'Find First and Last Position of Element in Sorted Array: the array is [5, 7, 7, 8, 8, 10] and the target is 8. Which pattern fits?',
      correct: 'Return [3, 4]. The first 8 is at index 3 and the last 8 is at index 4.',
      distractors: [
        'Find First and Last Position of Element in Sorted Array returns [3, 3]. Only the first match is kept.',
        'Find First and Last Position of Element in Sorted Array returns [4, 4]. The rightmost 8 is both ends.',
        'Find First and Last Position of Element in Sorted Array returns [-1, -1]. A repeated value is treated as absent.',
      ],
      explanation: '8 occupies indexes 3 and 4. The values on either side are 7 and 10.',
    },
    invariant: {
      title: 'The first 8 is index 3',
      objective: 'Keep the leftmost match, not a later copy.',
      prompt:
        'Find First and Last Position of Element in Sorted Array, when the lower search on target 8 has converged: what must stay true?',
      correct: 'It stops at index 3, whose value is 8. Index 4 is not the first.',
      distractors: [
        'Find First and Last Position of Element in Sorted Array stops at index 4. The later 8 is the lower bound.',
        'Find First and Last Position of Element in Sorted Array stops at index 1. The value 7 is the insertion point for 8.',
        'Find First and Last Position of Element in Sorted Array has already recorded the last index. The upper search runs first.',
      ],
      explanation:
        'A value of 8 can be the first one, so the search keeps that index and discards the right side.',
    },
    move: {
      title: 'One step left of 10',
      objective: 'Recall where the upper search closes.',
      prompt:
        'Find First and Last Position of Element in Sorted Array: the upper search for target 8 closes at index 5. What is next?',
      correct: 'The value there is 10. The last 8 is index 4. Return [3, 4].',
      distractors: [
        'Find First and Last Position of Element in Sorted Array returns [3, 5]. The closing index is the last match.',
        'Find First and Last Position of Element in Sorted Array returns [3, 3]. The upper search is ignored once the first match is known.',
        'Find First and Last Position of Element in Sorted Array returns [4, 5]. The first index is moved to the closing index.',
      ],
      explanation: 'Index 5 is the first value above 8. The last 8 sits one step left of it.',
    },
    guardrail: {
      title: 'The end may be one past the array',
      objective: 'Reject an upper search that cannot stop at n.',
      prompt:
        'Find First and Last Position of Element in Sorted Array: the array is [5, 7, 7, 8, 8, 10] and the target is 10. What must you check?',
      correct: 'Return [5, 5]. The upper search stops at index 6. Capping it at 5 prints [5, 4].',
      distractors: [
        'Find First and Last Position of Element in Sorted Array returns [5, 4]. The upper search is not allowed to pass the last index.',
        'Find First and Last Position of Element in Sorted Array returns [-1, -1]. A target at the last index has no value above it, so it is absent.',
        'Find First and Last Position of Element in Sorted Array returns [4, 5]. The 8 before 10 is included in the block.',
      ],
      explanation:
        'Nothing is above 10, so the upper bound is one past the end, at index 6. The last position is 5.',
    },
    proof: {
      title: 'Prove Find First and Last Position of Element in Sorted Array',
      objective: 'Justify why the two searches finish.',
      prompt:
        'What proves Find First and Last Position of Element in Sorted Array terminates with the two indexes?',
      correct:
        'Each search halves the remaining range, so it terminates. Complexity: O(log n) time and O(1) space.',
      distractors: [
        'Find First and Last Position of Element in Sorted Array scans every index, so the time is linear and the extra space is linear.',
        'Find First and Last Position of Element in Sorted Array stores a bound for every value, so the extra space grows with the array.',
        'Find First and Last Position of Element in Sorted Array can reopen a discarded half when the target repeats and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const FIRST_UNIQUE_TRAINING: ProblemDojoTrainingModel = {
  family: 'hash-map',
  pattern: 'Frequency map',
  statement:
    'Count every character in a frequency map. Then scan the string in its original order and return the first index whose count is 1. If every count is at least 2, return -1.',
  scenario:
    'First Unique Character in a String visible case: notebook returns 0. n appears once, and o appears three times.',
  invariant:
    'The counts are finished before the second scan. n is 1, o is 3, and t, e, b, and k are each 1.',
  nextMove:
    'Index 0 holds n, and its count is 1, so return 0. Index 1 holds o, whose count is 3, so it is not a candidate.',
  guardrail:
    'aabb returns -1. a and b each appear twice. Returning 0 would treat the first character as unique before its later copy is counted.',
  proof: 'The string is scanned twice, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'n is the first unique',
      objective: 'Return the earliest index whose character appears once.',
      prompt: 'First Unique Character in a String: the string is notebook. Which pattern fits?',
      correct: 'Return 0. n appears once. o appears three times, so index 1 is not unique.',
      distractors: [
        'First Unique Character in a String returns 1. The first o is the first character that will repeat.',
        'First Unique Character in a String returns 2. t is unique, and a later unique letter replaces n.',
        'First Unique Character in a String returns -1. o repeats, so the whole string has no unique character.',
      ],
      explanation:
        'n, t, e, b, and k each appear once. n is the earliest of them. o appears at indexes 1, 5, and 6.',
    },
    invariant: {
      title: 'The counts are finished',
      objective: 'Keep the full counts before choosing an index.',
      prompt:
        'First Unique Character in a String, after notebook has been counted and before the second scan: what must stay true?',
      correct: 'n is 1 and o is 3. No index has been returned yet.',
      distractors: [
        'First Unique Character in a String has already returned 0. The answer is chosen while the counts are still growing.',
        'First Unique Character in a String has o equal to 1. Only the first o has been counted.',
        'First Unique Character in a String has dropped n. A letter that appears once is removed from the map.',
      ],
      explanation:
        'The first pass sees every letter, including the two later o letters, before any index is chosen.',
    },
    move: {
      title: 'Stop at the first count of 1',
      objective: 'Recall which index the second scan returns.',
      prompt:
        'First Unique Character in a String: the second scan of notebook is at index 0, and n has count 1. What is next?',
      correct: 'Return 0. Do not continue to o, whose count is 3, or to t at index 2.',
      distractors: [
        'First Unique Character in a String skips n. The scan looks for a repeated letter first.',
        'First Unique Character in a String returns 2. t is the first unique letter after the repeated o.',
        'First Unique Character in a String returns 1. The second scan starts at the first repeated letter.',
      ],
      explanation:
        'The second scan follows the string. Index 0 already has a count of 1, so the later unique letters are not needed.',
    },
    guardrail: {
      title: 'A repeated first letter is not unique',
      objective: 'Reject an answer chosen before the rest of the string is counted.',
      prompt: 'First Unique Character in a String: the string is aabb. What must you check?',
      correct: 'Return -1. a and b each appear twice.',
      distractors: [
        'First Unique Character in a String returns 0. The first character is unique until a later copy is seen.',
        'First Unique Character in a String returns 2. The first b is unique because it differs from a.',
        'First Unique Character in a String returns 1. The second a is the first repeated index, and that index is the answer.',
      ],
      explanation: 'Both letters finish with count 2. The second scan never sees a count of 1.',
    },
    proof: {
      title: 'Prove First Unique Character in a String',
      objective: 'Justify why the two scans finish.',
      prompt:
        'What proves First Unique Character in a String terminates with the earliest unique index?',
      correct:
        'The string is scanned twice, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'First Unique Character in a String compares every pair of letters, so the time is quadratic and the extra space is linear.',
        'First Unique Character in a String stores a count for every distinct string, so the extra space grows with the input.',
        'First Unique Character in a String can recount the string after each candidate and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const LIST_INTERSECT_TRAINING: ProblemDojoTrainingModel = {
  family: 'two-pointers',
  pattern: 'Two pointers reset',
  statement:
    "One pointer starts on each list. When a pointer reaches the end, it continues at the other list's head. They meet at the first shared node, or both become nil if the lists never join.",
  scenario:
    'Find Intersection of Two Lists visible case: A is 3, 7 then 8, 4, 5, and B is 9 then the same tail. They meet at node 8.',
  invariant:
    'After each pointer has switched heads, both have walked a path of length len(A) + len(B). The remaining distance to node 8 is the same.',
  nextMove:
    'The pointer that fell off A continues at 9. The pointer that fell off B continues at 3. They next stand on the same node, 8.',
  guardrail:
    'A is 4, 1 and B is 5, 6, 1 before the shared tail 8, 4, 5. Both lists contain a 1, but those are different nodes. The intersection is node 8.',
  proof:
    'Each pointer walks each list once, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'They meet at 8',
      objective: 'Return the first node that both lists share.',
      prompt:
        'Find Intersection of Two Lists: A is 3, 7, 8, 4, 5 and B is 9, 8, 4, 5, and the tail from 8 is shared. Which pattern fits?',
      correct: 'Return node 8. That is the first node reachable from both heads.',
      distractors: [
        'Find Intersection of Two Lists returns node 4. The second shared node is the junction.',
        "Find Intersection of Two Lists returns node 9. B's first node is the junction because B is shorter.",
        'Find Intersection of Two Lists returns nil. The lists have different lengths, so they cannot join.',
      ],
      explanation:
        '3 and 7 belong only to A, and 9 belongs only to B. From 8 onward the nodes are the same.',
    },
    invariant: {
      title: 'The lengths even out',
      objective: 'Keep both pointers on a path of the same combined length.',
      prompt:
        'Find Intersection of Two Lists, after each pointer has fallen off its own list: what must stay true?',
      correct:
        'One pointer has continued at 9 and the other at 3. Both still have the same distance left to node 8.',
      distractors: [
        'Find Intersection of Two Lists has already returned 8. The meeting is known before either pointer switches.',
        'Find Intersection of Two Lists leaves the shorter pointer at nil. Only the longer list is allowed to switch.',
        'Find Intersection of Two Lists has counted the two lengths and skipped ahead by the difference.',
      ],
      explanation:
        'Switching heads makes each pointer walk both prefixes. The extra node on A is paid for by the hop onto B.',
    },
    move: {
      title: 'Switch, then meet',
      objective: 'Recall where the pointers stand when the node ids match.',
      prompt:
        'Find Intersection of Two Lists: the pointer from A has reached nil, and the pointer from B has reached nil. What is next?',
      correct: 'Continue from 9 and from 3. They meet at node 8.',
      distractors: [
        'Find Intersection of Two Lists returns nil. Both pointers reached the end, so there is no junction.',
        'Find Intersection of Two Lists restarts both pointers on A. The shorter list is discarded.',
        'Find Intersection of Two Lists meets at node 4. The first shared value after the switch is skipped.',
      ],
      explanation:
        'The end of a list is the moment to take the other head. The next shared node those walks reach is 8.',
    },
    guardrail: {
      title: 'Equal values are not equal nodes',
      objective: 'Reject a stop on a repeated value that is not the shared node.',
      prompt:
        'Find Intersection of Two Lists: A is 4, 1 and B is 5, 6, 1, then both continue through 8, 4, 5. What must you check?',
      correct: 'Return node 8. The two nodes that store 1 are different nodes.',
      distractors: [
        'Find Intersection of Two Lists returns the node 1 on A. Both lists store 1, so that value is the junction.',
        'Find Intersection of Two Lists returns node 4. The shared tail starts at the second 4.',
        'Find Intersection of Two Lists returns nil. Different prefixes mean the lists never join.',
      ],
      explanation:
        "A's 1 and B's 1 are separate nodes. The first node with one identity on both lists is 8.",
    },
    proof: {
      title: 'Prove Find Intersection of Two Lists',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Find Intersection of Two Lists terminates with the junction or nil?',
      correct:
        'Each pointer walks each list once, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Find Intersection of Two Lists stores every node of A, so the time is linear and the extra space is linear.',
        'Find Intersection of Two Lists compares every pair of nodes, so the time is quadratic and the extra space is constant.',
        'Find Intersection of Two Lists can switch heads on every step and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const SORTED_INTERSECT_TRAINING: ProblemDojoTrainingModel = {
  family: 'two-pointers',
  pattern: 'Two pointers',
  statement:
    'One pointer sits on each sorted array. Advance the pointer on the smaller value. When the values match, record one copy and advance both.',
  scenario:
    'Find Intersection of Two Sorted Arrays visible case: [1, 2, 4, 5, 6] and [2, 3, 5, 7] return [2, 5].',
  invariant:
    'Each pointer still stands on the smallest value in its array that has not been decided. A smaller value can never match anything still ahead.',
  nextMove:
    '1 is smaller than 2, so the first pointer moves. The next pair is 2 and 2, which is recorded, and both pointers move.',
  guardrail:
    '[1, 2, 2, 2, 4, 5] and [2, 2, 3, 5, 5] return [2, 2, 5]. The first array has three 2s and the second has two, so only two copies are kept.',
  proof:
    'Each step advances at least one pointer, so it terminates. Complexity: O(n+m) time and O(1) space.',
  complexity: { time: 'O(n+m)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'The shared values',
      objective: 'Return the values that appear in both sorted arrays.',
      prompt:
        'Find Intersection of Two Sorted Arrays: the arrays are [1, 2, 4, 5, 6] and [2, 3, 5, 7]. Which pattern fits?',
      correct: 'Return [2, 5]. Each match records one copy and both pointers move.',
      distractors: [
        'Find Intersection of Two Sorted Arrays returns [1, 2, 3, 4, 5, 6, 7]. Every value from either array is kept.',
        'Find Intersection of Two Sorted Arrays returns [2]. Only the first match is kept.',
        'Find Intersection of Two Sorted Arrays returns []. Sorted arrays with different lengths share nothing.',
      ],
      explanation:
        '1 has no partner, 2 matches, 3 and 4 are skipped, and 5 matches. 6 and 7 are left over.',
    },
    invariant: {
      title: 'The smaller value is finished',
      objective: 'Keep each pointer on the next undecided value.',
      prompt:
        'Find Intersection of Two Sorted Arrays, with the pointers on 4 and 3: what must stay true?',
      correct: '3 is smaller, so only that pointer moves. 4 can still match a later value.',
      distractors: [
        'Find Intersection of Two Sorted Arrays records 4. The larger value is the one that belongs in the result.',
        'Find Intersection of Two Sorted Arrays moves both pointers. Every step consumes one value from each array.',
        'Find Intersection of Two Sorted Arrays restarts the second pointer at 2. A miss means the scan starts over.',
      ],
      explanation: 'Anything still ahead in the first array is at least 4, so 3 cannot match it.',
    },
    move: {
      title: 'A tie records one copy',
      objective: 'Recall what happens when the two values are equal.',
      prompt:
        'Find Intersection of Two Sorted Arrays: the pointers stand on 2 and 2 after skipping 1. What is next?',
      correct: 'Record 2 and advance both pointers. The result so far is [2].',
      distractors: [
        'Find Intersection of Two Sorted Arrays records 2 and advances only the first pointer. The second 2 stays available.',
        'Find Intersection of Two Sorted Arrays skips both 2s. A tie means the value is a duplicate.',
        'Find Intersection of Two Sorted Arrays records 2 twice. Both arrays contain the value, so each copy is emitted.',
      ],
      explanation: 'One equal pair emits one copy. The next comparison is 4 against 3.',
    },
    guardrail: {
      title: 'Copies follow the smaller count',
      objective: 'Reject a result that keeps every duplicate from the longer run.',
      prompt:
        'Find Intersection of Two Sorted Arrays: the arrays are [1, 2, 2, 2, 4, 5] and [2, 2, 3, 5, 5]. What must you check?',
      correct:
        'Return [2, 2, 5]. Three 2s against two 2s keep two copies, and one 5 against two 5s keeps one.',
      distractors: [
        'Find Intersection of Two Sorted Arrays returns [2, 2, 2, 5]. Every 2 in the first array is kept.',
        'Find Intersection of Two Sorted Arrays returns [2, 5]. Repeated values collapse to one copy.',
        'Find Intersection of Two Sorted Arrays returns [2, 2, 5, 5]. The second array supplies two 5s.',
      ],
      explanation:
        'Each match consumes one copy from each array. The third 2 in the first array has no partner left.',
    },
    proof: {
      title: 'Prove Find Intersection of Two Sorted Arrays',
      objective: 'Justify why the scan finishes.',
      prompt:
        'What proves Find Intersection of Two Sorted Arrays terminates with the shared values?',
      correct:
        'Each step advances at least one pointer, so it terminates. Complexity: O(n+m) time and O(1) space.',
      distractors: [
        'Find Intersection of Two Sorted Arrays compares every pair, so the time is O(n) and the extra space is O(n).',
        'Find Intersection of Two Sorted Arrays stores a lookup of the first array, so the time is O(n+m) and the extra space is O(n).',
        'Find Intersection of Two Sorted Arrays can move a pointer backward and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const K_CLOSEST_TRAINING: ProblemDojoTrainingModel = {
  family: 'sorting',
  pattern: 'Sort by distance to origin',
  statement:
    'Order the points by x² + y² and keep the first k. The square root is unnecessary because it does not change the order.',
  scenario:
    'Find K Closest to Center visible case: (1, 3), (-2, 2), (5, 8), and (0, 1) with k = 2 return (0, 1) and (-2, 2).',
  invariant:
    'The prefix already chosen holds the closest points so far, ordered by squared distance. The next pass looks only at the points still outside that prefix.',
  nextMove:
    'Squared distances are 10, 8, 89, and 1. The first place goes to (0, 1), and the second place goes to (-2, 2).',
  guardrail:
    '(3, 3), (5, -1), and (-2, 4) all have |x| + |y| = 6, but x² + y² is 18, 26, and 20. The two closest are (3, 3) and (-2, 4).',
  proof:
    'Each pass places the next closest point and the unsorted region shrinks, so it terminates. Complexity: O(n log n) time and O(n) space.',
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'The two nearest points',
      objective: 'Return the k points with the smallest squared distance.',
      prompt:
        'Find K Closest to Center: the points are (1, 3), (-2, 2), (5, 8), and (0, 1), and k is 2. Which pattern fits?',
      correct: 'Return (0, 1) and (-2, 2). Their squared distances are 1 and 8.',
      distractors: [
        'Find K Closest to Center returns (1, 3) and (-2, 2). The first two listed points are the answer.',
        'Find K Closest to Center returns (0, 1) and (1, 3). A smaller x is closer than a smaller squared distance.',
        'Find K Closest to Center returns (5, 8). The farthest point is the one to keep.',
      ],
      explanation:
        '1 is smaller than 8, 8 is smaller than 10, and 89 is last. The first two places are the answer.',
    },
    invariant: {
      title: 'The prefix is already closest',
      objective: 'Keep finished places ordered by squared distance.',
      prompt: 'Find K Closest to Center, after (0, 1) has been placed first: what must stay true?',
      correct: 'Position 0 stays (0, 1). The next pass compares only (-2, 2), (1, 3), and (5, 8).',
      distractors: [
        'Find K Closest to Center restarts the order. Placing one point does not lock it.',
        'Find K Closest to Center compares (0, 1) again. Every pass scans the whole list.',
        'Find K Closest to Center has already returned both points. One placed point finishes k = 2.',
      ],
      explanation:
        'A finished place holds a point closer than everything still unsorted. The next closest among those is (-2, 2).',
    },
    move: {
      title: 'Take the first k',
      objective: 'Recall which places survive after the order is finished.',
      prompt:
        'Find K Closest to Center: the order is (0, 1), (-2, 2), (1, 3), (5, 8), and k is 2. What is next?',
      correct: 'Keep (0, 1) and (-2, 2). (1, 3) and (5, 8) stay outside the answer.',
      distractors: [
        'Find K Closest to Center keeps (1, 3) and (5, 8). The last k places are the closest.',
        'Find K Closest to Center keeps only (0, 1). k counts the number of passes, not the number of points.',
        'Find K Closest to Center keeps all four points. Sorting is the whole answer.',
      ],
      explanation: 'The sort puts the nearest points first. The answer is the prefix of length k.',
    },
    guardrail: {
      title: 'Manhattan distance ties the wrong point',
      objective: 'Reject an order that adds |x| and |y| instead of squaring them.',
      prompt:
        'Find K Closest to Center: the points are (3, 3), (5, -1), and (-2, 4), and k is 2. What must you check?',
      correct: 'Return (3, 3) and (-2, 4). Squared distances are 18 and 20, and (5, -1) is 26.',
      distractors: [
        'Find K Closest to Center returns any two points. All three have |x| + |y| = 6, so they are equally close.',
        'Find K Closest to Center returns (5, -1) and (-2, 4). A negative coordinate is closer to the origin.',
        'Find K Closest to Center returns (3, 3) and (5, -1). The first two listed points win the tie.',
      ],
      explanation:
        'Adding the absolute coordinates ties every point at 6. Squaring separates them into 18, 26, and 20.',
    },
    proof: {
      title: 'Prove Find K Closest to Center',
      objective: 'Justify why the ordering finishes.',
      prompt: 'What proves Find K Closest to Center terminates with the k nearest points?',
      correct:
        'Each pass places the next closest point and the unsorted region shrinks, so it terminates. Complexity: O(n log n) time and O(n) space.',
      distractors: [
        'Find K Closest to Center compares a constant number of points, so the time is O(1) and the extra space is O(1).',
        'Find K Closest to Center tries every subset of size k, so the time is O(n) and the extra space is O(1).',
        'Find K Closest to Center can swap a finished point back into the unsorted region and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const KTH_LARGEST_TRAINING: ProblemDojoTrainingModel = {
  family: 'sorting',
  pattern: 'Quickselect / partition',
  statement:
    'The kth largest value sits at index n - k in ascending order. Partition around a pivot and keep searching only the side that still holds that index.',
  scenario:
    'Kth Largest Element in an Array visible case: [3, 2, 1, 5, 6, 4] with k = 2 has target index 4, and the value there is 5.',
  invariant:
    'A placed pivot is in its final position. Everything to its left is less than or equal to it, and everything to its right is greater.',
  nextMove:
    'The pivot 4 lands at index 3, which is left of target 4. Discard the left side and search indexes 4 through 5. The next pivot, 5, lands on index 4.',
  guardrail:
    '[3, 2, 3, 1, 2, 4, 5, 5] with k = 4 returns 3. The two 5s and the two 3s each count separately, so the 4th largest is not 2.',
  proof:
    'Each partition places the pivot and shrinks the active range, so it terminates. Complexity: O(n) average time and O(1) space.',
  complexity: { time: 'O(n) average', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'Index 4 holds 5',
      objective: 'Return the value at index n - k.',
      prompt:
        'Kth Largest Element in an Array: the array is [3, 2, 1, 5, 6, 4] and k is 2. Which pattern fits?',
      correct: 'Return 5. The target index is 4, and the value that lands there is 5.',
      distractors: [
        'Kth Largest Element in an Array returns 6. The largest value is the 2nd largest.',
        'Kth Largest Element in an Array returns 4. The pivot chosen first is the answer.',
        'Kth Largest Element in an Array returns 2. Index k itself holds the answer.',
      ],
      explanation: 'Ascending order is 1, 2, 3, 4, 5, 6. Index 6 - 2 = 4 holds 5, the 2nd largest.',
    },
    invariant: {
      title: 'The pivot stays put',
      objective: 'Keep values on the correct side of a placed pivot.',
      prompt:
        'Kth Largest Element in an Array, after 4 has been placed at index 3: what must stay true?',
      correct:
        '1, 2, and 3 sit to the left of 4. 6 and 5 sit to the right, and index 4 is still in the active range.',
      distractors: [
        'Kth Largest Element in an Array has finished. The first pivot is always the kth largest.',
        'Kth Largest Element in an Array moves 4 again on the next pass. A placed pivot can still change sides.',
        'Kth Largest Element in an Array discards index 4. The target is thrown away with the larger values.',
      ],
      explanation:
        'Index 3 is left of the target, so the left side cannot hold the answer. The right side still can.',
    },
    move: {
      title: 'Search the right side',
      objective: 'Recall which side remains after the first partition.',
      prompt:
        'Kth Largest Element in an Array: the pivot 4 lands at index 3, and the target index is 4. What is next?',
      correct: 'Search indexes 4 through 5. The next pivot is 5, and it lands on index 4.',
      distractors: [
        'Kth Largest Element in an Array searches indexes 0 through 2. The answer is on the side with the smaller values.',
        'Kth Largest Element in an Array returns 4. A pivot that misses the target is still the answer.',
        'Kth Largest Element in an Array restarts on the whole array. A miss means the partition is discarded.',
      ],
      explanation:
        'Index 3 is too far left, so everything at or before 4 is out of the search. The remaining values are 6 and 5.',
    },
    guardrail: {
      title: 'Duplicates count separately',
      objective: 'Reject an answer that collapses repeated values.',
      prompt:
        'Kth Largest Element in an Array: the array is [3, 2, 3, 1, 2, 4, 5, 5] and k is 4. What must you check?',
      correct: 'Return 3. Two 5s, one 4, and then 3 make 3 the 4th largest.',
      distractors: [
        'Kth Largest Element in an Array returns 2. Equal values collapse, so the distinct order is 5, 4, 3, 2.',
        'Kth Largest Element in an Array returns 5. The largest value is the answer for every k.',
        'Kth Largest Element in an Array returns 4. Index k holds the answer before any partition.',
      ],
      explanation: 'Ascending order is 1, 2, 2, 3, 3, 4, 5, 5. Index 8 - 4 = 4 holds 3.',
    },
    proof: {
      title: 'Prove Kth Largest Element in an Array',
      objective: 'Justify why the search finishes.',
      prompt:
        'What proves Kth Largest Element in an Array terminates with the value at index n - k?',
      correct:
        'Each partition places the pivot and shrinks the active range, so it terminates. Complexity: O(n) average time and O(1) space.',
      distractors: [
        'Kth Largest Element in an Array sorts the whole array, so the time is O(n) average and the extra space is O(n).',
        'Kth Largest Element in an Array stores every index it visits, so the time is O(n log n) and the extra space is O(n).',
        'Kth Largest Element in an Array can place the pivot back into the discarded side and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const BST_KTH_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'Reverse inorder',
  statement:
    'Visit the right subtree, then the node, then the left subtree. Stop when k nodes have been counted.',
  scenario:
    'Find Kth Largest in BST visible case: the tree is 5 with children 3 and 8, and k is 2. The walk counts 9, then 8, and stops.',
  invariant:
    'Nodes already counted are strictly larger than the current node. k is the number of larger nodes still needed, including the one being counted.',
  nextMove:
    '9 is counted first and k drops to 1. The next count is 8, which drops k to 0, so 7 is never visited.',
  guardrail:
    'On 4 with children 2 and 6, k = 3 counts 7, then 6, then 5. Stopping at 6 returns the 2nd largest.',
  proof:
    'Each visit counts one node and the remaining count decreases, so it terminates. Complexity: O(h+k) time and O(h) space.',
  complexity: { time: 'O(h+k)', space: 'O(h)' },
  gates: {
    recognize: {
      title: 'The second count is 8',
      objective: 'Return the kth node in descending order.',
      prompt:
        'Find Kth Largest in BST: the tree is 5, 3, 8, 2, 4, 7, 9 and k is 2. Which pattern fits?',
      correct: 'Return 8. The walk counts 9 first, then 8, and stops.',
      distractors: [
        'Find Kth Largest in BST returns 9. The largest value is the 2nd largest.',
        'Find Kth Largest in BST returns 3. The 2nd node in a left-first walk is the answer.',
        'Find Kth Largest in BST returns 7. The left child of 8 is the next largest after 9.',
      ],
      explanation:
        'Descending order starts 9, 8, 7. The second of those is 8, and 7 is not visited.',
    },
    invariant: {
      title: 'One count remains',
      objective: 'Keep k as the number of nodes still to count.',
      prompt: 'Find Kth Largest in BST, after 9 has been counted: what must stay true?',
      correct: 'k is 1. The next node counted is 8, and 7 has not been counted.',
      distractors: [
        'Find Kth Largest in BST has already returned 9. The first node visited finishes k = 2.',
        'Find Kth Largest in BST next counts 7. The left child comes before its parent.',
        'Find Kth Largest in BST resets k to 2 at node 8. Each subtree starts its own count.',
      ],
      explanation: '9 used one of the two counts. The parent 8 is the next descending value.',
    },
    move: {
      title: 'Stop at 8',
      objective: 'Recall which nodes are skipped once k reaches 0.',
      prompt: 'Find Kth Largest in BST: 8 has just been counted and k is now 0. What is next?',
      correct: 'Return 8. Do not visit 7, and do not visit the left subtree of 5.',
      distractors: [
        'Find Kth Largest in BST continues to 7. Every child of the current node is counted.',
        'Find Kth Largest in BST continues to 5. The root is always counted before the answer is returned.',
        'Find Kth Largest in BST returns 9. The first counted node stays the answer.',
      ],
      explanation:
        'k reaching 0 means later descending values are not needed. 7 is smaller than 8.',
    },
    guardrail: {
      title: 'The left child of 6 still counts',
      objective: 'Reject a stop on the right spine before k is finished.',
      prompt:
        'Find Kth Largest in BST: the tree is 4, 2, 6, 1, 3, 5, 7 and k is 3. What must you check?',
      correct: 'Return 5. The counts are 7, then 6, then 5.',
      distractors: [
        'Find Kth Largest in BST returns 6. The right child of the root is the 3rd largest.',
        'Find Kth Largest in BST returns 7. The largest value is the answer for every k.',
        'Find Kth Largest in BST returns 3. A left-first walk reaches the answer on the third count.',
      ],
      explanation:
        '7 and 6 use two counts. One remains, so the walk enters the left child of 6, which is 5.',
    },
    proof: {
      title: 'Prove Find Kth Largest in BST',
      objective: 'Justify why the walk finishes.',
      prompt: 'What proves Find Kth Largest in BST terminates with the kth descending value?',
      correct:
        'Each visit counts one node and the remaining count decreases, so it terminates. Complexity: O(h+k) time and O(h) space.',
      distractors: [
        'Find Kth Largest in BST visits every node, so the time is O(h) and the extra space is O(1).',
        'Find Kth Largest in BST stores the whole descending list, so the time is O(h+k) and the extra space is O(n).',
        'Find Kth Largest in BST can recount a node and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const STREAM_KTH_TRAINING: ProblemDojoTrainingModel = {
  family: 'heap',
  pattern: 'Min-heap size k',
  statement:
    'A min-heap stores only the k largest values seen so far. Its root is the smallest of those, which is the kth largest.',
  scenario:
    'Find Kth Largest in Stream visible case: k is 3, the initial values are 4 and 5, and the stream is 8, 2, 9. add returns [4, 4, 5].',
  invariant:
    'The heap never holds more than k values, and every value outside it is smaller than the root.',
  nextMove:
    'After 8, the heap is 4, 5, 8 and the root is 4. Adding 2 does not change it. Adding 9 evicts 4, and the root becomes 5.',
  guardrail:
    'k is 2 and the initial values are 5, 6, 7. The heap is trimmed to 6 and 7 before the stream starts. add(1) returns 6, and add(8) returns 7.',
  proof:
    'Each add pushes once and pops at most once, so it terminates. Complexity: O(n log k) time and O(k) space.',
  complexity: { time: 'O(n log k)', space: 'O(k)' },
  gates: {
    recognize: {
      title: 'The answers are 4, 4, 5',
      objective: 'Return the kth largest after each add.',
      prompt:
        'Find Kth Largest in Stream: k is 3, the initial values are 4 and 5, and the stream is 8, 2, 9. Which pattern fits?',
      correct: 'Return [4, 4, 5]. The root is 4 after 8, stays 4 after 2, and becomes 5 after 9.',
      distractors: [
        'Find Kth Largest in Stream returns [8, 8, 9]. The largest value seen so far is the answer.',
        'Find Kth Largest in Stream returns [4, 2, 2]. The newest value replaces the root.',
        'Find Kth Largest in Stream returns [5, 5, 8]. The initial list is sorted and its last value is the answer.',
      ],
      explanation:
        'The three largest after 8 are 4, 5, and 8. 2 is smaller than 4, and 9 replaces 4.',
    },
    invariant: {
      title: 'Only three values stay',
      objective: 'Keep the heap at the k largest values.',
      prompt: 'Find Kth Largest in Stream, after 8 has been added: what must stay true?',
      correct: 'The heap is 4, 5, and 8. The root is 4, the smallest of the three largest.',
      distractors: [
        'Find Kth Largest in Stream stores 4 and 5 only. The initial values are never joined by later ones.',
        'Find Kth Largest in Stream stores every value so far. The heap grows with the stream.',
        'Find Kth Largest in Stream has root 8. The largest value sits at the root.',
      ],
      explanation:
        'A min-heap root is the smallest stored value. Among the three largest, that smallest is the 3rd largest.',
    },
    move: {
      title: '9 evicts 4',
      objective: 'Recall which arrival changes the root.',
      prompt:
        'Find Kth Largest in Stream: the heap is 4, 5, 8, and the next value is 9. What is next?',
      correct: 'Evict 4 and return 5. The heap is now 5, 8, and 9.',
      distractors: [
        'Find Kth Largest in Stream returns 4. A larger arrival does not enter a full heap.',
        'Find Kth Largest in Stream returns 9. The newest value becomes the answer.',
        'Find Kth Largest in Stream evicts 8. The largest stored value makes room for the arrival.',
      ],
      explanation:
        '9 is larger than the root, so it enters and the smallest stored value leaves. The new root is 5.',
    },
    guardrail: {
      title: 'Trim the initial list first',
      objective: 'Reject a heap that keeps every initial value when there are more than k.',
      prompt:
        'Find Kth Largest in Stream: k is 2, the initial values are 5, 6, and 7, and the stream is 1, 8. What must you check?',
      correct: 'Return [6, 7]. The heap starts as 6 and 7. add(1) keeps 6, and add(8) evicts 6.',
      distractors: [
        'Find Kth Largest in Stream returns [5, 5]. The first initial value stays the root.',
        'Find Kth Largest in Stream returns [7, 8]. The largest stored value is the kth largest.',
        'Find Kth Largest in Stream returns [1, 1]. The stream replaces the initial heap.',
      ],
      explanation:
        '5 is the smallest of the three initial values, so it is removed before add is called. 1 is smaller than 6.',
    },
    proof: {
      title: 'Prove Find Kth Largest in Stream',
      objective: 'Justify why each add finishes.',
      prompt:
        'What proves Find Kth Largest in Stream terminates with the kth largest after each add?',
      correct:
        'Each add pushes once and pops at most once, so it terminates. Complexity: O(n log k) time and O(k) space.',
      distractors: [
        'Find Kth Largest in Stream sorts the whole history on every add, so the time is O(n log k) and the extra space is O(n).',
        'Find Kth Largest in Stream stores every arrival, so the time is O(n) and the extra space is O(k).',
        'Find Kth Largest in Stream can push the same value forever and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const LEAVES_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'Height-based DFS',
  statement:
    "A node's height is one more than its taller child. A missing child has height -1, so a leaf has height 0. Equal heights leave in the same round.",
  scenario:
    'Find Leaves of Binary Tree visible case: the tree is 1, 2, 3, null, 4. The rounds are [4, 3], then [2], then [1].',
  invariant:
    'A node is placed only after both children have a height. Its height is one more than the taller child.',
  nextMove:
    '4 has two missing children, so its height is 0 and it joins the first round. 2 then has heights -1 and 0, so its height is 1.',
  guardrail:
    '3 is also height 0, so it joins 4 in the first round. Grouping by depth from the root would put 4 alone and pair 2 with 3.',
  proof:
    'Each node is placed once and the walk does not return to it, so it terminates. Complexity: O(n) time and O(n) space.',
  complexity: { time: 'O(n)', space: 'O(n)' },
  gates: {
    recognize: {
      title: 'The first round is 4 and 3',
      objective: 'Return the nodes removed in each leaf round.',
      prompt: 'Find Leaves of Binary Tree: the tree is 1, 2, 3, null, 4. Which pattern fits?',
      correct: 'Return [4, 3], then [2], then [1]. 4 and 3 are both height 0.',
      distractors: [
        'Find Leaves of Binary Tree returns [4], then [2, 3], then [1]. Deeper nodes leave before shallower ones.',
        'Find Leaves of Binary Tree returns [1], then [2, 3], then [4]. The root leaves first.',
        'Find Leaves of Binary Tree returns [4, 2, 3, 1]. Every node is a leaf of its own parent, so one round holds all of them.',
      ],
      explanation: '4 and 3 have no children. 2 still has 4, and 1 still has both 2 and 3.',
    },
    invariant: {
      title: 'Children are placed first',
      objective: 'Keep a node unplaced until both child heights are known.',
      prompt:
        'Find Leaves of Binary Tree, while standing on 2 before its right child returns: what must stay true?',
      correct: '2 is not in a round yet. 4 must be placed at height 0 before 2 can take height 1.',
      distractors: [
        'Find Leaves of Binary Tree has already placed 2 in the first round. A node with a null left child is a leaf.',
        'Find Leaves of Binary Tree has already placed 1. The root is grouped before its children.',
        'Find Leaves of Binary Tree gives 2 height 0. A missing left child cancels the right child.',
      ],
      explanation:
        'The left child of 2 is missing, height -1. The right child is 4, and 2 waits for that height.',
    },
    move: {
      title: '2 is one taller than 4',
      objective: 'Recall the height written after both children return.',
      prompt:
        "Find Leaves of Binary Tree: 4 has been placed at height 0, and 2's left child is missing. What is next?",
      correct: 'Place 2 at height 1. The first round is still only 4 until 3 is placed.',
      distractors: [
        'Find Leaves of Binary Tree places 2 at height 0 beside 4. A parent leaves with its child.',
        'Find Leaves of Binary Tree places 1 next. The root follows the first leaf immediately.',
        'Find Leaves of Binary Tree places 3 at height 1. A right child of the root is taller than a leaf.',
      ],
      explanation: 'max(-1, 0) + 1 is 1. 3 is visited after 2 and is a leaf, so it joins 4.',
    },
    guardrail: {
      title: 'Depth from the root splits the leaves',
      objective: 'Reject a grouping that uses distance from the root.',
      prompt:
        'Find Leaves of Binary Tree: 4 is deeper than 3, and both are current leaves. What must you check?',
      correct: 'Keep 4 and 3 in the first round. 2 stays in the second round, and 1 in the third.',
      distractors: [
        'Find Leaves of Binary Tree returns [4], then [2, 3], then [1]. Nodes at the same depth leave together.',
        'Find Leaves of Binary Tree returns [3], then [4, 2], then [1]. The shallower leaf leaves first.',
        'Find Leaves of Binary Tree returns [4, 2], then [3], then [1]. A parent leaves in the same round as its only child.',
      ],
      explanation:
        'Height is measured down to a leaf, not up to the root. 3 and 4 are both one step from nothing below them.',
    },
    proof: {
      title: 'Prove Find Leaves of Binary Tree',
      objective: 'Justify why every node is grouped once.',
      prompt: 'What proves Find Leaves of Binary Tree terminates with one round per height?',
      correct:
        'Each node is placed once and the walk does not return to it, so it terminates. Complexity: O(n) time and O(n) space.',
      distractors: [
        'Find Leaves of Binary Tree removes one leaf per scan of the whole tree, so the time is O(1) and the extra space is O(n).',
        'Find Leaves of Binary Tree stores only the current round, so the time is O(n) and the extra space is O(1).',
        'Find Leaves of Binary Tree can place the same leaf in every round and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const NARY_LCA_TRAINING: ProblemDojoTrainingModel = {
  family: 'tree',
  pattern: 'N-ary tree LCA post-order',
  statement:
    'A target returns itself. Any other node is the ancestor when two different children each report a hit.',
  scenario:
    'N-ary Tree Lowest Common Ancestor visible case: 7 and 4 meet at 2. 7 is the left child of 2, and 4 is the right child.',
  invariant:
    'A node with one hit is not the split. The found node is passed upward until a second child also reports a hit.',
  nextMove:
    '2 counts 7 as its first hit and 4 as its second. Two hits make 2 the ancestor, so 5 never sees a second hit.',
  guardrail:
    '5 and 4 meet at 5. 5 is a target, so it returns itself before looking at 4. The split is not 2.',
  proof:
    'Each node is visited once and then left, so it terminates. Complexity: O(n) time and O(h) space.',
  complexity: { time: 'O(n)', space: 'O(h)' },
  gates: {
    recognize: {
      title: '7 and 4 meet at 2',
      objective: 'Return the deepest node that covers both targets.',
      prompt:
        'N-ary Tree Lowest Common Ancestor: the tree has 2 with children 7 and 4, under 5, under 3. The targets are 7 and 4. Which pattern fits?',
      correct: 'Return 2. Both children of 2 are targets, so 2 collects two hits.',
      distractors: [
        'N-ary Tree Lowest Common Ancestor returns 5. The parent of 2 is the first shared node.',
        'N-ary Tree Lowest Common Ancestor returns 3. The root is the only shared node.',
        'N-ary Tree Lowest Common Ancestor returns 7. The first target found is the ancestor.',
      ],
      explanation: '7 and 4 have no shared descendant below 2. Their paths split at 2.',
    },
    invariant: {
      title: 'One hit is not a split',
      objective: 'Keep passing a single hit upward.',
      prompt:
        'N-ary Tree Lowest Common Ancestor, after 7 has returned to 2 and 4 has not been asked: what must stay true?',
      correct: '2 has one hit. It is not the ancestor yet, and 5 has not been given a hit.',
      distractors: [
        'N-ary Tree Lowest Common Ancestor has already returned 2. The first child hit finishes the search.',
        'N-ary Tree Lowest Common Ancestor has already returned 7. A target leaf is the ancestor of both targets.',
        'N-ary Tree Lowest Common Ancestor has two hits at 5. A parent counts the same child twice.',
      ],
      explanation:
        'One reporting child means both targets may still sit in that one subtree. 4 has not been seen.',
    },
    move: {
      title: 'The second child decides it',
      objective: 'Recall what the second hit does.',
      prompt:
        'N-ary Tree Lowest Common Ancestor: 2 has already counted 7, and the next child is 4. What is next?',
      correct: 'Count a second hit and return 2. 5 receives only that one result.',
      distractors: [
        'N-ary Tree Lowest Common Ancestor returns 4. The later target replaces the earlier one.',
        'N-ary Tree Lowest Common Ancestor keeps searching under 4. A target is not enough to return.',
        'N-ary Tree Lowest Common Ancestor returns 5. Two hits are required at the root before any answer is kept.',
      ],
      explanation: '4 is a target, so it returns itself. That is the second child hit at 2.',
    },
    guardrail: {
      title: 'A target is its own ancestor',
      objective: 'Reject a search that walks below a target looking for the other one.',
      prompt:
        'N-ary Tree Lowest Common Ancestor: the targets are 5 and 4, and 4 sits under 5. What must you check?',
      correct: 'Return 5. 5 is a target, so it answers before its children are visited.',
      distractors: [
        'N-ary Tree Lowest Common Ancestor returns 2. The parent of 4 is the deepest shared node.',
        'N-ary Tree Lowest Common Ancestor returns 4. The lower target is the ancestor.',
        'N-ary Tree Lowest Common Ancestor returns 3. A target that has children cannot be the ancestor.',
      ],
      explanation:
        '4 is a descendant of 5, and a node counts as a descendant of itself. No node above 5 collects a second hit.',
    },
    proof: {
      title: 'Prove N-ary Tree Lowest Common Ancestor',
      objective: 'Justify why the walk finishes.',
      prompt:
        'What proves N-ary Tree Lowest Common Ancestor terminates with the deepest shared node?',
      correct:
        'Each node is visited once and then left, so it terminates. Complexity: O(n) time and O(h) space.',
      distractors: [
        'N-ary Tree Lowest Common Ancestor stores every ancestor pair, so the time is O(n) and the extra space is O(n).',
        'N-ary Tree Lowest Common Ancestor compares the two root paths only, so the time is O(h) and the extra space is O(1).',
        'N-ary Tree Lowest Common Ancestor can recount a child and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const MAJORITY_TRAINING: ProblemDojoTrainingModel = {
  family: 'voting',
  pattern: 'Boyer-Moore voting',
  statement:
    'A match adds a vote and a rival cancels one. When the count hits 0, the next value becomes the candidate. The last candidate is the majority.',
  scenario:
    'Find Majority Element visible case: [2, 2, 1, 1, 1, 2, 2] returns 2. The candidate becomes 1 in the middle, then the last 2 replaces it.',
  invariant:
    'The count is the number of uncancelled votes for the current candidate. A count of 0 means that candidate is gone.',
  nextMove:
    'After [2, 2, 1, 1] the count is 0. The next 1 is adopted, the following 2 cancels it, and the last 2 is adopted with count 1.',
  guardrail:
    '[1, 1, 5, 5, 2, 5, 5, 5, 3] returns 5. The candidate changes from 1 to 2 to 5. The first value and the last value are not the majority.',
  proof:
    'Each value casts or cancels one vote, so it terminates. Complexity: O(n) time and O(1) space.',
  complexity: { time: 'O(n)', space: 'O(1)' },
  gates: {
    recognize: {
      title: 'The last candidate is 2',
      objective: 'Return the value that still has an uncancelled vote.',
      prompt: 'Find Majority Element: the array is [2, 2, 1, 1, 1, 2, 2]. Which pattern fits?',
      correct:
        'Return 2. The candidate becomes 1 when the count hits 0, and the last 2 replaces it.',
      distractors: [
        'Find Majority Element returns 1. The value in the middle occurs three times in a row.',
        'Find Majority Element returns 2 from the first pair. Later cancellations cannot change the first candidate.',
        'Find Majority Element returns nothing. The count hits 0, so there is no majority.',
      ],
      explanation: '2 occurs four times and 1 occurs three times. Four is more than half of seven.',
    },
    invariant: {
      title: 'A zero count drops the candidate',
      objective: 'Keep the count equal to the uncancelled votes.',
      prompt: 'Find Majority Element, after [2, 2, 1, 1]: what must stay true?',
      correct:
        'The count is 0. The two 1s cancelled the two opening 2s, so there is no candidate left.',
      distractors: [
        'Find Majority Element still holds 2 with count 2. Rivals are skipped instead of cancelling.',
        'Find Majority Element holds both 2 and 1. Every distinct value keeps its own count.',
        'Find Majority Element has already returned 1. Three equal values in a row finish the sweep.',
      ],
      explanation: 'Each 1 removes one vote from 2. After two removals the count is 0.',
    },
    move: {
      title: 'Adopt, cancel, adopt',
      objective: 'Recall the candidate after the count returns to 0.',
      prompt:
        'Find Majority Element: the count is 0 and the remaining values are 1, 2, 2. What is next?',
      correct: 'Adopt 1, let the next 2 cancel it, and adopt the last 2. The result is 2.',
      distractors: [
        'Find Majority Element adopts 1 and keeps it. A new candidate cannot be cancelled.',
        'Find Majority Element returns the first 2 again. A zero count restores the original candidate.',
        'Find Majority Element skips the rest. A zero count means the scan is finished.',
      ],
      explanation:
        'A zero count takes the current value. The following rival spends that vote, and the last 2 starts again.',
    },
    guardrail: {
      title: 'Neither end is the majority',
      objective: 'Reject the first value and the last value when the candidate has changed.',
      prompt:
        'Find Majority Element: the array is [1, 1, 5, 5, 2, 5, 5, 5, 3]. What must you check?',
      correct:
        'Return 5. The candidate changes from 1 to 2 to 5, and the final 3 only lowers the count to 1.',
      distractors: [
        'Find Majority Element returns 1. The first value is the majority.',
        'Find Majority Element returns 3. The last value replaces the candidate.',
        'Find Majority Element returns 2. The middle value is the one that survives.',
      ],
      explanation:
        '5 occurs five times in nine values. 1, 2, and 3 are each cancelled before the sweep ends.',
    },
    proof: {
      title: 'Prove Find Majority Element',
      objective: 'Justify why one sweep is enough.',
      prompt:
        'What proves Find Majority Element terminates with the value that occurs more than n/2 times?',
      correct:
        'Each value casts or cancels one vote, so it terminates. Complexity: O(n) time and O(1) space.',
      distractors: [
        'Find Majority Element stores a count for every distinct value, so the time is O(n) and the extra space is O(n).',
        'Find Majority Element sorts the array, so the time is O(1) and the extra space is O(1).',
        'Find Majority Element can cancel the same value forever and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

const WINDOW_MAX_TRAINING: ProblemDojoTrainingModel = {
  family: 'monotonic-deque',
  pattern: 'Monotonic decreasing deque',
  statement:
    'Keep a decreasing deque of indices. Drop a smaller tail before the new index enters, drop a front index that has left the window, and read the front as the maximum.',
  scenario:
    'Sliding Window Maximum visible case: [1, 3, -1, -3, 5, 3] with k = 3 returns [3, 3, 5, 5].',
  invariant:
    'Values in the deque decrease from front to back. The front index is still inside the window, and every index behind it is smaller.',
  nextMove:
    'At index 4 the value is 5. It pops -3, -1, and 3, so the front becomes 5. The last window then keeps 5 in front of 3.',
  guardrail:
    '[4, 4, 2, 1] with k = 2 returns [4, 4, 2]. The second 4 pops the first because the deque stores indices. Storing values cannot tell the two 4s apart.',
  proof:
    'Each index enters the deque once and leaves it once, so it terminates. Complexity: O(n) time and O(k) space.',
  complexity: { time: 'O(n)', space: 'O(k)' },
  gates: {
    recognize: {
      title: 'The maxima are 3, 3, 5, 5',
      objective: 'Return the maximum of each window of length k.',
      prompt:
        'Sliding Window Maximum: the array is [1, 3, -1, -3, 5, 3] and k is 3. Which pattern fits?',
      correct: 'Return [3, 3, 5, 5]. The first two windows are topped by 3, and the last two by 5.',
      distractors: [
        'Sliding Window Maximum returns [3, -1, 5, 3]. Each window contributes its last value.',
        'Sliding Window Maximum returns [1, 3, 5]. Only the first value of each window is kept.',
        'Sliding Window Maximum returns [5]. One maximum for the whole array is the answer.',
      ],
      explanation:
        'Windows [1, 3, -1] and [3, -1, -3] both peak at 3. Windows [-1, -3, 5] and [-3, 5, 3] both peak at 5.',
    },
    invariant: {
      title: 'The front is the largest remaining index',
      objective: 'Keep the deque decreasing and inside the window.',
      prompt: 'Sliding Window Maximum, after index 2 has been pushed: what must stay true?',
      correct: 'The deque holds index 1 then index 2, values 3 then -1. The front is 3.',
      distractors: [
        'Sliding Window Maximum holds 1, 3, and -1. Every value in the window stays in the deque.',
        'Sliding Window Maximum holds -1 at the front. The newest value is the maximum.',
        'Sliding Window Maximum has already dropped 3. A later smaller value replaces the front.',
      ],
      explanation:
        '1 was popped because 3 is larger and newer. -1 stays behind 3 because it might win after 3 leaves.',
    },
    move: {
      title: '5 clears the tail',
      objective: 'Recall which indices a larger value removes.',
      prompt:
        'Sliding Window Maximum: index 4 holds 5, and the deque still has 3, -1, and -3. What is next?',
      correct: 'Pop all three tails and push 5. This window maximum is 5.',
      distractors: [
        'Sliding Window Maximum pushes 5 behind -3. A new value always waits at the tail.',
        'Sliding Window Maximum pops only the front. The largest stored value is the one that leaves.',
        'Sliding Window Maximum returns -3. The value leaving the window is the recorded maximum.',
      ],
      explanation:
        '5 is larger than 3, -1, and -3, so none of them can be the maximum while 5 is inside the window.',
    },
    guardrail: {
      title: 'Equal values need indices',
      objective: 'Reject a deque that stores values and cannot tell two equal entries apart.',
      prompt: 'Sliding Window Maximum: the array is [4, 4, 2, 1] and k is 2. What must you check?',
      correct:
        'Return [4, 4, 2]. The second 4 pops the first index, and that newer 4 stays through the next window.',
      distractors: [
        'Sliding Window Maximum returns [4, 2, 2]. The two 4s are the same value, so the newer one expires with the older one.',
        'Sliding Window Maximum returns [4, 4, 4]. A 4 never leaves once it has been seen.',
        'Sliding Window Maximum returns [4, 2, 1]. Each window contributes its last value.',
      ],
      explanation:
        'Index 0 is popped when index 1 arrives. Index 1 expires only at index 3, so the second window is still 4.',
    },
    proof: {
      title: 'Prove Sliding Window Maximum',
      objective: 'Justify why the scan finishes.',
      prompt: 'What proves Sliding Window Maximum terminates with one maximum per window?',
      correct:
        'Each index enters the deque once and leaves it once, so it terminates. Complexity: O(n) time and O(k) space.',
      distractors: [
        'Sliding Window Maximum scans every window from scratch, so the time is O(n) and the extra space is O(1).',
        'Sliding Window Maximum stores every index for the whole scan, so the time is O(n) and the extra space is O(n).',
        'Sliding Window Maximum can push the same index on every step and never finish.',
      ],
      explanation:
        'A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.',
    },
  },
};

export const PROBLEM_DOJO_AUTHORED_TRAINING: Record<string, ProblemDojoTrainingModel> = {
  'binary-search': BINARY_SEARCH_TRAINING,
  'prep-hash-maps-get-all-element-counts': FREQUENCY_TABLE_TRAINING,
  'prep-database-department-top-three-salaries': DEPARTMENT_TOP_THREE_TRAINING,
  'heap-operations': HEAP_OPERATIONS_TRAINING,
  'prep-tries-implement-trie-methods': TRIE_METHODS_TRAINING,
  'reverse-linked-list': REVERSE_LIST_TRAINING,
  'prep-matrices-search-in-sorted-matrix': SORTED_MATRIX_TRAINING,
  'imp-63-0-1-knapsack': KNAPSACK_TRAINING,
  'prep-math-add-binary': ADD_BINARY_TRAINING,
  'prep-streams-io-add-spaces-around-parentheses-in': ADD_SPACES_TRAINING,
  'prep-math-add-two-big-string-numbers': ADD_BIG_STRINGS_TRAINING,
  'prep-linked-lists-add-two-numbers': ADD_TWO_NUMBERS_TRAINING,
  'imp-2-alien-dictionary': ALIEN_DICTIONARY_TRAINING,
  'imp-28-combination-of-subset-strings': LENGTH_K_STRINGS_TRAINING,
  'prep-design-amount-of-new-area-painted-each-day': PAINTED_AREA_TRAINING,
  'prep-prefix-sum-array-manipulation': ARRAY_MANIPULATION_TRAINING,
  'prep-math-base-26-encoding': BASE_26_TRAINING,
  'prep-stacks-queues-basic-calculator': BASIC_CALCULATOR_TRAINING,
  'prep-math-basic-calculator-ii': BASIC_CALCULATOR_II_TRAINING,
  'prep-matrices-battleships-in-a-board': BATTLESHIPS_TRAINING,
  'imp-0-01-bfs-shortest-reach': BFS_SHORTEST_REACH_TRAINING,
  'binary-search-recursive': BINARY_SEARCH_RECURSIVE_TRAINING,
  'prep-trees-binary-search-tree-iterator': BST_ITERATOR_TRAINING,
  'prep-streams-io-binary-tree-in-order-iterator': INORDER_ITERATOR_TRAINING,
  'prep-trees-binary-tree-maximum-path-sum': MAX_PATH_SUM_TRAINING,
  'prep-trees-binary-tree-right-side-view': RIGHT_SIDE_VIEW_TRAINING,
  'prep-trees-binary-tree-traversal-iteratively': ITERATIVE_TRAVERSAL_TRAINING,
  'prep-trees-binary-tree-vertical-order-traversal': VERTICAL_ORDER_TRAINING,
  'prep-trees-binary-tree-zigzag-level-order-traversal': ZIGZAG_LEVEL_TRAINING,
  'bubble-sort': BUBBLE_SORT_TRAINING,
  'prep-stacks-queues-buildings-with-an-ocean-view': OCEAN_VIEW_TRAINING,
  'prep-stacks-queues-calculate-infix': CALCULATE_INFIX_TRAINING,
  'prep-stacks-queues-calculate-postfix': CALCULATE_POSTFIX_TRAINING,
  'imp-42-cartesian-product-of-multiple-arrays': CARTESIAN_PRODUCT_TRAINING,
  'imp-57-check-if-an-original-string-exists-given-two-enc': ORIGINAL_STRING_TRAINING,
  'prep-matrices-check-if-word-can-be-placed-in-crossword': CROSSWORD_WORD_TRAINING,
  'prep-streams-io-check-palindrome-in-stream': PALINDROME_STREAM_TRAINING,
  'prep-math-cinema-seat-allocation': CINEMA_SEAT_TRAINING,
  'prep-streams-io-clean-directories-recursively': CLEAN_DIRECTORIES_TRAINING,
  'imp-0-02-clone-graph': CLONE_GRAPH_TRAINING,
  'imp-59-coin-change': COIN_CHANGE_TRAINING,
  'imp-60-coin-change-ii': COIN_CHANGE_II_TRAINING,
  'imp-29-combination-sum-ii': COMBINATION_SUM_II_TRAINING,
  'imp-27-combinations': COMBINATIONS_TRAINING,
  'prep-prefix-sum-continuous-subarray-sum': CONTINUOUS_SUBARRAY_TRAINING,
  'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list': BST_TO_DLL_TRAINING,
  'prep-trees-convert-binary-tree-to-doubly': TREE_TO_DLL_TRAINING,
  'prep-math-convert-decimal-to-base-n': DECIMAL_TO_BASE_TRAINING,
  'prep-math-convert-integer-to-roman-numeral': ROMAN_NUMERAL_TRAINING,
  'prep-trees-convert-sorted-array-to-bst': SORTED_ARRAY_BST_TRAINING,
  'prep-trees-convert-sorted-linked-list-to-bst': SORTED_LIST_BST_TRAINING,
  'prep-math-convert-string-to-integer': ATOI_TRAINING,
  'prep-linked-lists-copy-list-with-random-pointer': COPY_RANDOM_TRAINING,
  'prep-trees-count-good-nodes-in-binary-tree': GOOD_NODES_TRAINING,
  'prep-intervals-count-intervals-range': COUNT_INTERVALS_TRAINING,
  'prep-math-count-set-bits-in-number': COUNT_BITS_TRAINING,
  'prep-streams-io-count-words-in-file': COUNT_WORDS_TRAINING,
  'prep-strings-count-words-obtained-after-adding-a-letter': ADD_LETTER_TRAINING,
  'imp-20-course-schedule': COURSE_SCHEDULE_TRAINING,
  'imp-25-critical-connections-in-a-network': CRITICAL_CONNECTIONS_TRAINING,
  'prep-strings-custom-sort-string': CUSTOM_SORT_TRAINING,
  'imp-30-decode-numbers': DECODE_NUMBERS_TRAINING,
  'prep-stacks-queues-decode-string': DECODE_STRING_TRAINING,
  'imp-78-decode-ways': DECODE_WAYS_TRAINING,
  'prep-linked-lists-deep-copy-random-pointers': DEEP_COPY_RANDOM_TRAINING,
  'prep-linked-lists-delete-every-kth-node-in-dll': DELETE_KTH_DLL_TRAINING,
  'prep-linked-lists-delete-node': DELETE_NODE_TRAINING,
  'prep-design-design-in-memory-file-system': FILE_SYSTEM_TRAINING,
  'prep-design-design-parking-system': PARKING_SYSTEM_TRAINING,
  'prep-design-design-tic-tac-toe': TIC_TAC_TOE_TRAINING,
  'imp-23-detect-cycle': DETECT_CYCLE_TRAINING,
  'prep-linked-lists-detect-loop': DETECT_LOOP_TRAINING,
  'prep-design-detect-squares': DETECT_SQUARES_TRAINING,
  'imp-16-detonate-the-maximum-bombs': DETONATE_BOMBS_TRAINING,
  'prep-matrices-diagonal-traverse': DIAGONAL_TRAVERSE_TRAINING,
  'prep-design-dictionary-and-spell': DICTIONARY_SPELL_TRAINING,
  'imp-39-different-ways-to-add-parentheses': ADD_PARENTHESES_TRAINING,
  'prep-intervals-distance-of-nearest-stores': NEAREST_STORES_TRAINING,
  'imp-76-distinct-subsequences': DISTINCT_SUBSEQ_TRAINING,
  'prep-design-dot-product-of-two-sparse-vectors': SPARSE_DOT_TRAINING,
  'prep-intervals-draw-skyline': DRAW_SKYLINE_TRAINING,
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations': EQUAL_SUM_ARRAYS_TRAINING,
  'prep-design-exclusive-time-of-functions': EXCLUSIVE_TIME_TRAINING,
  'imp-31-expression-add-operators': ADD_OPERATORS_TRAINING,
  'prep-design-design-an-expression-tree-with-evaluate-function': EXPRESSION_TREE_TRAINING,
  'prep-math-factorial-number': FACTORIAL_TRAINING,
  'prep-math-fibonacci-number': FIBONACCI_TRAINING,
  'prep-matrices-fill-rows-and-columns-with-1s': FILL_ONES_TRAINING,
  'imp-62-filling-bookcase-shelves': BOOKCASE_TRAINING,
  'imp-15-find-all-possible-recipes-from-given-supplies': RECIPES_TRAINING,
  'prep-strings-find-all-subset-words': SUBSET_WORDS_TRAINING,
  'prep-strings-find-anagram-substring-indices': ANAGRAM_INDEX_TRAINING,
  'prep-strings-find-and-replace-in-string': FIND_REPLACE_TRAINING,
  'imp-22-find-degree-of-vertex': DEGREE_TRAINING,
  'prep-trees-find-distance-of-two-nodes': NODE_DISTANCE_TRAINING,
  'prep-tries-find-distinct-palindromic-sub': DISTINCT_PALI_TRAINING,
  'prep-arrays-find-duplicate-and-missing': DUP_MISSING_TRAINING,
  'prep-arrays-find-duplicate-number': FIND_DUP_NUM_TRAINING,
  'prep-streams-io-find-files-size-larger-than-5m': LARGE_FILES_TRAINING,
  'imp-53-find-first-and-last-position-of-element-in-sorte': FIRST_LAST_TRAINING,
  'prep-strings-find-first-unique-character': FIRST_UNIQUE_TRAINING,
  'prep-linked-lists-find-intersection-of-two-lists': LIST_INTERSECT_TRAINING,
  'prep-arrays-find-intersection-of-two-sorted': SORTED_INTERSECT_TRAINING,
  'prep-hash-maps-find-k-closest-to-center': K_CLOSEST_TRAINING,
  'prep-hash-maps-find-kth-largest': KTH_LARGEST_TRAINING,
  'prep-trees-find-kth-largest-in-bst': BST_KTH_TRAINING,
  'prep-streams-io-find-kth-largest-in-stream': STREAM_KTH_TRAINING,
  'prep-trees-find-leaves-of-binary-tree': LEAVES_TRAINING,
  'prep-trees-nary-tree-lowest-common-ancestor': NARY_LCA_TRAINING,
  'prep-arrays-find-majority-element': MAJORITY_TRAINING,
  'prep-stacks-queues-find-max-in-sliding-window': WINDOW_MAX_TRAINING,
  'imp-58-climbing-stairs': CLIMBING_STAIRS_TRAINING,
  'imp-61-edit-distance': EDIT_DISTANCE_TRAINING,
  'imp-24-number-of-islands': NUMBER_OF_ISLANDS_TRAINING,
  'prep-math-powx-n': POW_X_N_TRAINING,
  'prep-prefix-sum-subarray-sum-equals-k': SUBARRAY_SUM_K_TRAINING,
  'imp-26-subsets': SUBSETS_TRAINING,
  'imp-0-08-topological-sort-with-dfs': TOPO_DFS_TRAINING,
  'interval-scheduling': INTERVAL_SCHEDULING_TRAINING,
  'prep-design-lru-cache': LRU_TRAINING_MODEL,
  'prep-intervals-merge-intervals': MERGE_INTERVALS_TRAINING,
  'prep-sliding-window-minimum-window-substring': MIN_WINDOW_TRAINING,
  'prep-streams-io-file-line-iterator': FILE_LINE_ITERATOR_TRAINING,
  'prep-matrices-spiral-matrix': SPIRAL_MATRIX_TRAINING,
  'prep-sorting-3sum': THREE_SUM_TRAINING,
  'prep-stacks-queues-validate-parentheses': PARENTHESES_TRAINING,
  'prep-strings-is-palindrome': PALINDROME_TRAINING,
  'tree-traversals': TREE_TRAVERSALS_TRAINING,
  'two-sum-sorted': TWO_SUM_SORTED_TRAINING,
};

function buildMetaByGameId(): ReadonlyMap<ProblemDojoGameId, PluginMetaEntry> {
  const byGameId = new Map<ProblemDojoGameId, PluginMetaEntry>();
  for (const item of staticCatalog.items) {
    if (item.kind !== 'problem' || !item.pluginId?.trim()) continue;
    const id = item.pluginId.trim().toLowerCase();
    const meta: PluginMetaEntry = {
      id,
      title: item.title,
      difficulty: item.difficulty ?? 'Medium',
      tags: [...item.tags],
      summary: item.summary ?? item.title,
      group: id.startsWith('prep-') ? 'prep' : id.startsWith('imp-') ? 'imported' : 'curated',
      ...(PROBLEM_DOJO_META[id] ?? {}),
    };
    const gameId = tryProblemDojoGameIdForPlugin(meta.id);
    if (!gameId || byGameId.has(gameId)) continue;
    byGameId.set(gameId, meta);
  }
  return byGameId;
}

const META_BY_GAME_ID = buildMetaByGameId();

// Built on first use: every descriptor derives a full training model, and the
// one production path (loading a single definition) never reads the list.
let descriptors: readonly ProblemDojoCatalogDescriptor[] | null = null;
let descriptorByGameId: Map<ProblemDojoGameId, ProblemDojoCatalogDescriptor> | null = null;
const DEFINITION_BY_GAME_ID = new Map<ProblemDojoGameId, ProblemDojoDefinition>();

export function listProblemDojoDescriptors(): readonly ProblemDojoCatalogDescriptor[] {
  return (descriptors ??= Array.from(META_BY_GAME_ID.values(), (meta) =>
    buildProblemDojoDescriptor(meta),
  ));
}

export function getProblemDojoDescriptor(
  gameId: string | null | undefined,
): ProblemDojoCatalogDescriptor | undefined {
  if (!isProblemDojoGameId(gameId)) return undefined;
  descriptorByGameId ??= new Map(
    listProblemDojoDescriptors().map((descriptor) => [descriptor.gameId, descriptor]),
  );
  return descriptorByGameId.get(gameId);
}

export function getProblemDojoDescriptorForPlugin(
  pluginId: string | null | undefined,
): ProblemDojoCatalogDescriptor | undefined {
  const gameId = tryProblemDojoGameIdForPlugin(pluginId);
  return gameId ? getProblemDojoDescriptor(gameId) : undefined;
}

function metaForGame(gameId: ProblemDojoGameId): PluginMetaEntry | undefined {
  const known = META_BY_GAME_ID.get(gameId);
  if (known) return known;
  const pluginId = pluginIdFromProblemDojoGameId(gameId);
  if (!pluginId) return undefined;
  const plugin = getPluginMeta(pluginId);
  if (!plugin) return undefined;
  const id = pluginId.trim().toLowerCase();
  return {
    ...plugin,
    id,
    tags: [...plugin.tags],
    summary: plugin.summary || plugin.title,
    ...(PROBLEM_DOJO_META[id] ?? {}),
  };
}

export function getProblemDojoDefinition(
  gameId: string | null | undefined,
): ProblemDojoDefinition | undefined {
  if (!isProblemDojoGameId(gameId)) return undefined;
  const cached = DEFINITION_BY_GAME_ID.get(gameId);
  if (cached) return cached;
  const meta = metaForGame(gameId);
  if (!meta) return undefined;
  const authored = PROBLEM_DOJO_AUTHORED_TRAINING[meta.id];
  const definition = buildProblemDojoDefinition(
    authored ? { ...meta, training: authored } : meta,
    PROBLEM_DOJO_BRIEFS[meta.id as keyof typeof PROBLEM_DOJO_BRIEFS],
  );
  DEFINITION_BY_GAME_ID.set(gameId, definition);
  return definition;
}

export function getProblemDojoDefinitionForPlugin(
  pluginId: string | null | undefined,
): ProblemDojoDefinition | undefined {
  const gameId = tryProblemDojoGameIdForPlugin(pluginId);
  return gameId ? getProblemDojoDefinition(gameId) : undefined;
}

export function listProblemDojoDefinitions(): readonly ProblemDojoDefinition[] {
  return listProblemDojoDescriptors().map((descriptor) =>
    getProblemDojoDefinition(descriptor.gameId)!,
  );
}
