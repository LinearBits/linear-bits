import { PATTERN_FLOWCHART_RESULTS, type FlowchartPatternResult } from './patternFlowchartResults';

export type { FlowchartPatternResult };

interface FlowchartChoice {
  readonly label: string;
  readonly hint: string;
  readonly nextId: string;
}

interface FlowchartQuestionNode {
  readonly kind: 'question';
  readonly id: string;
  readonly prompt: string;
  readonly subprompt: string;
  readonly choices: readonly FlowchartChoice[];
}

export type FlowchartNode = FlowchartQuestionNode | FlowchartPatternResult;

export interface ConstraintComplexityRule {
  readonly bound: string;
  readonly targetBigO: string;
  readonly likelyPatterns: readonly string[];
}

/** AlgoMonster-style constraint-size → expected time-complexity cheat strip. */
export const CONSTRAINT_COMPLEXITY_RULES: readonly ConstraintComplexityRule[] = [
  {
    bound: 'n ≤ 20',
    targetBigO: 'O(2^n) or O(n!)',
    likelyPatterns: ['Backtracking', 'Bitmask DP', 'Subsets / Permutations'],
  },
  {
    bound: 'n ≤ 500',
    targetBigO: 'O(n³)',
    likelyPatterns: ['Interval DP', 'Floyd-Warshall', '3-state DP'],
  },
  {
    bound: 'n ≤ 5,000',
    targetBigO: 'O(n²)',
    likelyPatterns: ['2D DP', 'Nested two-pointer', 'All-pairs comparison'],
  },
  {
    bound: 'n ≤ 10⁵',
    targetBigO: 'O(n log n) or O(n)',
    likelyPatterns: ['Sliding Window', 'Two Pointers', 'Heap', 'Sort + Greedy', 'Prefix Sum + Map'],
  },
  {
    bound: 'n ≤ 10⁹',
    targetBigO: 'O(log n) or O(√n)',
    likelyPatterns: ['Binary Search on Answer', 'Fast Exponentiation', 'Math / Bitwise'],
  },
];

export const PATTERN_FLOWCHART_NODES: Readonly<Record<string, FlowchartNode>> = {
  root: {
    kind: 'question',
    id: 'root',
    prompt: 'What is the primary input structure?',
    subprompt:
      'Start from the data shape given in the prompt to narrow down the core algorithmic move.',
    choices: [
      {
        label: 'Array or String',
        hint: 'Subarrays, substrings, pairs, sums, or sorted order',
        nextId: 'q-array',
      },
      {
        label: 'Tree or Hierarchy',
        hint: 'Binary tree, BST, paths, ancestors, or prefixes',
        nextId: 'q-tree',
      },
      {
        label: 'Graph or 2D Grid',
        hint: 'Nodes, edges, islands, shortest paths, dependencies',
        nextId: 'q-graph',
      },
      {
        label: 'Linked List',
        hint: 'Node pointers, cycles, reversal, k-way merge',
        nextId: 'res-linked-list',
      },
      {
        label: 'Intervals or Top-K / Stream',
        hint: 'Overlapping ranges, scheduling, running median',
        nextId: 'q-stream',
      },
      {
        label: 'All Combinations / Optimization',
        hint: 'Generate all valid states, min cost, or count ways',
        nextId: 'q-opt',
      },
    ],
  },
  'q-array': {
    kind: 'question',
    id: 'q-array',
    prompt: 'What does the problem ask about the array or string?',
    subprompt: 'Match the constraint or objective to pick the right O(n) or O(log n) scan.',
    choices: [
      {
        label: 'Sorted input or monotonic predicate',
        hint: 'Search target, rotated array, or min feasible capacity',
        nextId: 'res-binary-search',
      },
      {
        label: 'Contiguous subarray / substring window',
        hint: 'Longest/shortest valid window with condition',
        nextId: 'res-sliding-window',
      },
      {
        label: 'Subarray sum equals K or range sum',
        hint: 'Negative numbers allowed, exact target sum',
        nextId: 'res-prefix-sum',
      },
      {
        label: 'Pairs / triplets or in-place partition',
        hint: 'Sorted two-sum, container water, palindrome',
        nextId: 'res-two-pointers',
      },
      {
        label: 'Next greater/smaller or histogram area',
        hint: 'Nested brackets, spans, water trapping',
        nextId: 'res-monotonic-stack',
      },
      {
        label: 'Fast lookup, anagrams, or frequency',
        hint: 'Complement checks, grouping keys, duplicates',
        nextId: 'res-hash-map',
      },
    ],
  },
  'q-tree': {
    kind: 'question',
    id: 'q-tree',
    prompt: 'What kind of tree operation is required?',
    subprompt: 'Decide between level-order queues, recursive DFS post-order, or prefix trees.',
    choices: [
      {
        label: 'Level-by-level / right side / zigzag view',
        hint: 'Depth layers or shortest root-to-leaf distance',
        nextId: 'res-tree-bfs',
      },
      {
        label: 'Path sum, diameter, LCA, or BST check',
        hint: 'Combine left & right subtree results bottom-up',
        nextId: 'res-tree-dfs',
      },
      {
        label: 'Word prefixes / dictionary / board word search',
        hint: 'Shared string prefixes across many queries',
        nextId: 'res-trie',
      },
    ],
  },
  'q-graph': {
    kind: 'question',
    id: 'q-graph',
    prompt: 'What property of the graph or grid matters most?',
    subprompt: 'Edge weights and direction immediately dictate the traversal engine.',
    choices: [
      {
        label: 'Unweighted shortest path or grid flood-fill',
        hint: 'Minimum hops, word ladder, island counting',
        nextId: 'res-graph-bfs',
      },
      {
        label: 'Weighted shortest path (non-negative weights)',
        hint: 'Minimum effort, rising water, network delay',
        nextId: 'res-dijkstra',
      },
      {
        label: 'Dependencies / prerequisites / build order',
        hint: 'Course schedule, alien dictionary, DAG ordering',
        nextId: 'res-toposort',
      },
      {
        label: 'Dynamic connectivity / grouping components',
        hint: 'Earliest friends, redundant edges, merging sets',
        nextId: 'res-union-find',
      },
    ],
  },
  'q-stream': {
    kind: 'question',
    id: 'q-stream',
    prompt: 'Are you merging ranges or maintaining running extrema?',
    subprompt: 'Sorting handles offline intervals; heaps handle dynamic priority order.',
    choices: [
      {
        label: 'Overlapping intervals / meeting rooms',
        hint: 'Merge, insert, sweep-line count',
        nextId: 'res-intervals',
      },
      {
        label: 'Top-K / K-way merge / running median',
        hint: 'Keep K best elements or split stream in two halves',
        nextId: 'res-heap',
      },
      {
        label: 'Stateful O(1) cache / API design',
        hint: 'LRU cache, GetRandom O(1), rate limiter',
        nextId: 'res-design',
      },
    ],
  },
  'q-opt': {
    kind: 'question',
    id: 'q-opt',
    prompt: 'Do you need ALL valid solutions, or just the optimal value / count?',
    subprompt:
      'Check the input bound: n ≤ 20 screams backtracking; overlapping subproblems scream DP.',
    choices: [
      {
        label: 'Generate all subsets / permutations / placements',
        hint: 'Small n (≤ 20), explore & undo choices',
        nextId: 'res-backtracking',
      },
      {
        label: 'Min/max cost or number of ways (overlapping states)',
        hint: 'Coin change, edit distance, grid paths, knapsack',
        nextId: 'res-dp',
      },
      {
        label: 'Local choice never hurts future options',
        hint: 'Jump game, activity selection, exchange argument',
        nextId: 'res-greedy',
      },
    ],
  },

  ...PATTERN_FLOWCHART_RESULTS,
};
