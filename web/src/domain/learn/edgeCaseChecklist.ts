export interface InterviewCheckItem {
  readonly id: string;
  readonly label: string;
  readonly why: string;
}

export interface PatternDefenseKit {
  readonly patternLabel: string;
  readonly clarifyingQuestions: readonly InterviewCheckItem[];
  readonly edgeCases: readonly InterviewCheckItem[];
}

const UNIVERSAL_CLARIFYING: readonly InterviewCheckItem[] = [
  {
    id: 'cl-empty',
    label: 'Can input be empty, null, or size 1?',
    why: 'Prevents null dereference and decides base-case return values.',
  },
  {
    id: 'cl-bounds',
    label: 'What are max input size n and value ranges?',
    why: 'Pins target Big-O and flags 32-bit overflow or negative values.',
  },
  {
    id: 'cl-mutate',
    label: 'May I mutate the input in-place or must I preserve it?',
    why: 'Determines whether O(1) space sorting or pointer swaps are allowed.',
  },
];

const PATTERN_KITS: Readonly<Record<string, PatternDefenseKit>> = {
  'sliding-window': {
    patternLabel: 'Sliding Window',
    clarifyingQuestions: [
      ...UNIVERSAL_CLARIFYING,
      {
        id: 'cl-sw-neg',
        label: 'Are all numbers non-negative (or can values be negative)?',
        why: 'Negative numbers break monotonic window shrinking — switch to Prefix Sum + Hash Map.',
      },
      {
        id: 'cl-sw-charset',
        label: 'Is the alphabet ASCII, lowercase English, or full Unicode?',
        why: 'Decides fixed 26/128 array vs. hash map for frequency counts.',
      },
    ],
    edgeCases: [
      {
        id: 'ec-sw-empty',
        label: 'Empty input or window target larger than length',
        why: 'Return 0 or empty string cleanly.',
      },
      {
        id: 'ec-sw-single',
        label: 'Single element that matches / fails condition',
        why: 'Catches r - l + 1 off-by-one bugs.',
      },
      {
        id: 'ec-sw-all-same',
        label: 'All identical elements / duplicate characters',
        why: 'Verifies shrink loop decrements counts accurately.',
      },
      {
        id: 'ec-sw-no-valid',
        label: 'No valid window exists anywhere',
        why: 'Guards returning Infinity instead of 0 or -1.',
      },
      {
        id: 'ec-sw-whole',
        label: 'Entire input is the only valid window',
        why: 'Ensures final window update runs at right = n - 1.',
      },
    ],
  },
  'binary-search': {
    patternLabel: 'Binary Search',
    clarifyingQuestions: [
      ...UNIVERSAL_CLARIFYING,
      {
        id: 'cl-bs-dups',
        label: 'Are duplicates allowed — and do we want first, last, or any index?',
        why: 'Controls < vs <= and whether we tighten high = mid vs mid - 1.',
      },
      {
        id: 'cl-bs-missing',
        label: 'What should be returned when target is absent?',
        why: 'Insertion index vs -1 changes the post-loop return value.',
      },
    ],
    edgeCases: [
      {
        id: 'ec-bs-1',
        label: 'Length 1 array (target present and absent)',
        why: 'Catches low < high vs low <= high infinite loops.',
      },
      {
        id: 'ec-bs-2',
        label: 'Length 2 array [a, b] searching for b',
        why: 'Exposes mid bias infinite loop when low = mid.',
      },
      {
        id: 'ec-bs-bounds',
        label: 'Target smaller than min or larger than max',
        why: 'Verifies clamping and out-of-range checks.',
      },
      {
        id: 'ec-bs-dups',
        label: 'All elements identical [5, 5, 5, 5]',
        why: 'Tests first/last occurrence boundary convergence.',
      },
      {
        id: 'ec-bs-overflow',
        label: 'Large bounds (10⁹) using mid = lo + floor((hi-lo)/2)',
        why: 'Avoids 32-bit signed addition overflow.',
      },
    ],
  },
  tree: {
    patternLabel: 'Trees & BST',
    clarifyingQuestions: [
      ...UNIVERSAL_CLARIFYING,
      {
        id: 'cl-tr-bst',
        label: 'Is it strictly a BST (with duplicate policy) or a general binary tree?',
        why: 'Determines O(h) pruning vs full O(n) traversal.',
      },
      {
        id: 'cl-tr-neg',
        label: 'Can node values be negative (e.g., max path sum)?',
        why: 'Requires clamping child contributions with max(0, gain) and initializing best = -Infinity.',
      },
    ],
    edgeCases: [
      {
        id: 'ec-tr-null',
        label: 'Empty root (null)',
        why: 'Base case must return 0 / true / [] without dereferencing.',
      },
      {
        id: 'ec-tr-leaf',
        label: 'Single root node (no children)',
        why: 'Checks leaf detection and depth 1 vs 0 definition.',
      },
      {
        id: 'ec-tr-skew',
        label: 'Completely skewed linked-list-like tree',
        why: 'Recursion depth hits O(n) space; verifies stack limits.',
      },
      {
        id: 'ec-tr-neg',
        label: 'All negative node values',
        why: 'Ensures max path doesn’t mistakenly return 0.',
      },
      {
        id: 'ec-tr-int-bound',
        label: 'BST node equal to INT_MIN / INT_MAX',
        why: 'Use -Infinity/+Infinity or null bounds instead of 32-bit sentinels.',
      },
    ],
  },
  graph: {
    patternLabel: 'Graphs & Grids',
    clarifyingQuestions: [
      ...UNIVERSAL_CLARIFYING,
      {
        id: 'cl-gr-dir',
        label: 'Is the graph directed or undirected, weighted or unweighted?',
        why: 'Selects BFS vs Dijkstra vs Bellman-Ford and edge symmetrization.',
      },
      {
        id: 'cl-gr-conn',
        label: 'Can the graph have cycles, self-loops, or disconnected components?',
        why: 'Requires visited sets, 3-color cycle detection, and outer loop over all nodes.',
      },
    ],
    edgeCases: [
      {
        id: 'ec-gr-disconn',
        label: 'Disconnected components / isolated vertices',
        why: 'Loop over all 0..n-1 nodes, not just node 0.',
      },
      {
        id: 'ec-gr-cycle',
        label: 'Cycle or self-loop (u -> u)',
        why: 'Marks visited on enqueue (BFS) or uses visiting/visited states (DFS).',
      },
      {
        id: 'ec-gr-empty',
        label: '0 edges or 1x1 grid',
        why: 'Handles trivial shortest path or 0 dependencies.',
      },
      {
        id: 'ec-gr-unreach',
        label: 'Target unreachable from source',
        why: 'Returns -1 instead of Infinity.',
      },
      {
        id: 'ec-gr-bounds',
        label: 'Grid boundary checks (r < 0 || r >= R || c < 0 || c >= C)',
        why: 'Prevents jagged-row or out-of-bounds reads.',
      },
    ],
  },
  dp: {
    patternLabel: 'Dynamic Programming',
    clarifyingQuestions: [
      ...UNIVERSAL_CLARIFYING,
      {
        id: 'cl-dp-mod',
        label: 'Can counts overflow — should results be modulo 10⁹ + 7?',
        why: 'Counting paths/ways grows exponentially fast.',
      },
      {
        id: 'cl-dp-order',
        label: 'Does element reuse happen once (0/1) or unlimited (unbounded)?',
        why: 'Flips inner loop direction (backward for 0/1 vs forward for unbounded).',
      },
    ],
    edgeCases: [
      {
        id: 'ec-dp-zero',
        label: 'Target/capacity = 0 or empty sequence',
        why: 'Verifies dp[0] base case (0 vs 1 ways).',
      },
      {
        id: 'ec-dp-impossible',
        label: 'No valid combination achieves target',
        why: 'Guards Infinity sentinel conversion to -1.',
      },
      {
        id: 'ec-dp-single',
        label: 'Single item smaller/larger than capacity',
        why: 'Checks transition bounds without out-of-range indexing.',
      },
      {
        id: 'ec-dp-order',
        label: 'Loop order for combinations vs permutations',
        why: 'Outer coins = combinations; outer amount = permutations.',
      },
      {
        id: 'ec-dp-space',
        label: 'Can 2D table compress to 1D row?',
        why: 'Classic interviewer follow-up to drop space from O(m·n) to O(n).',
      },
    ],
  },
  'linked-list': {
    patternLabel: 'Linked List',
    clarifyingQuestions: [
      ...UNIVERSAL_CLARIFYING,
      {
        id: 'cl-ll-cycle',
        label: 'Can the list contain a cycle or are lists guaranteed acyclic?',
        why: 'Determines fast/slow termination checks.',
      },
      {
        id: 'cl-ll-head',
        label: 'Can the head node itself be removed or swapped?',
        why: 'Signals using a dummy sentinel node before head.',
      },
    ],
    edgeCases: [
      { id: 'ec-ll-empty', label: 'Empty list (head === null)', why: 'Avoids null.next crash.' },
      {
        id: 'ec-ll-one',
        label: 'Single-node list',
        why: 'Tests reversal, middle finding, and nth-from-end removal.',
      },
      {
        id: 'ec-ll-two',
        label: 'Two-node list (even length)',
        why: 'Checks fast && fast.next loop guard and left/right middle choice.',
      },
      {
        id: 'ec-ll-head-rm',
        label: 'Operation modifies or deletes the head node',
        why: 'Dummy node eliminates special-case branches.',
      },
      {
        id: 'ec-ll-tail',
        label: 'Tail pointer properly nulled after reorder',
        why: 'Prevents accidental cycle creation on output list.',
      },
    ],
  },
  intervals: {
    patternLabel: 'Intervals & Greedy',
    clarifyingQuestions: [
      ...UNIVERSAL_CLARIFYING,
      {
        id: 'cl-iv-touch',
        label: 'Do touching endpoints like [1, 2] and [2, 3] count as overlapping?',
        why: 'Decides < vs <= during merge or meeting-room overlap checks.',
      },
      {
        id: 'cl-iv-sorted',
        label: 'Are intervals already sorted by start or end time?',
        why: 'Determines O(n) scan vs O(n log n) sort prerequisite.',
      },
    ],
    edgeCases: [
      {
        id: 'ec-iv-touch',
        label: 'Touching boundaries [1, 3] & [3, 5]',
        why: 'Matches exact inclusive/exclusive spec.',
      },
      {
        id: 'ec-iv-nested',
        label: 'Fully nested interval [1, 10] containing [2, 5]',
        why: 'Keep max(end) instead of blindly overwriting end.',
      },
      {
        id: 'ec-iv-single',
        label: 'Single interval or empty list',
        why: 'Returns copy cleanly without crashing.',
      },
      {
        id: 'ec-iv-same',
        label: 'Identical intervals [2, 4], [2, 4]',
        why: 'Checks tie-breaker sort order.',
      },
    ],
  },
};

const DEFAULT_KIT: PatternDefenseKit = {
  patternLabel: 'Core Algorithm',
  clarifyingQuestions: [
    ...UNIVERSAL_CLARIFYING,
    {
      id: 'cl-gen-dups',
      label: 'Are duplicate inputs possible, and does output order matter?',
      why: 'Decides Set vs frequency Map and whether sorting changes answer validity.',
    },
    {
      id: 'cl-gen-neg',
      label: 'Can values be negative, zero, or non-ASCII?',
      why: 'Prevents hidden assumptions in hash keys, sums, and indexing.',
    },
  ],
  edgeCases: [
    {
      id: 'ec-gen-empty',
      label: 'Empty input / zero length',
      why: 'Confirms clean base-case return.',
    },
    {
      id: 'ec-gen-single',
      label: 'Single element input',
      why: 'Catches loop-bound and pair-comparison off-by-ones.',
    },
    {
      id: 'ec-gen-dups',
      label: 'All elements equal / heavy duplicates',
      why: 'Tests pointer advancement and deduplication.',
    },
    {
      id: 'ec-gen-neg',
      label: 'Negative numbers, zero, or extreme bounds',
      why: 'Guards initializers (0 vs -Infinity) and overflow.',
    },
    {
      id: 'ec-gen-sorted',
      label: 'Already sorted and reverse-sorted inputs',
      why: 'Checks worst-case partitioning and monotonic invariants.',
    },
  ],
};

export function inferPatternDefenseKit(hints: readonly (string | undefined)[]): PatternDefenseKit {
  const haystack = hints.filter(Boolean).join(' ').toLowerCase();
  if (/sliding.?window|substring|subarray/.test(haystack) && !/prefix/.test(haystack)) {
    return PATTERN_KITS['sliding-window']!;
  }
  if (/binary.?search|bisect|rotated|sorted.*search/.test(haystack)) {
    return PATTERN_KITS['binary-search']!;
  }
  if (/linked.?list|list.?node|cycle|fast.*slow/.test(haystack)) {
    return PATTERN_KITS['linked-list']!;
  }
  if (/\btree\b|\bbst\b|trie|ancestor|inorder|preorder/.test(haystack)) {
    return PATTERN_KITS.tree!;
  }
  if (/graph|grid|island|bfs|dfs|dijkstra|topolog|union.?find|matrix/.test(haystack)) {
    return PATTERN_KITS.graph!;
  }
  if (/dynamic.?prog|\bdp\b|knapsack|memo|subsequence|coin.?change/.test(haystack)) {
    return PATTERN_KITS.dp!;
  }
  if (/interval|meeting|schedule|merge.?range|greedy/.test(haystack)) {
    return PATTERN_KITS.intervals!;
  }
  return DEFAULT_KIT;
}
