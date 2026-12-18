interface GrammarScenePlate {
  readonly id: string;
  readonly tabLabel: string;
  readonly title: string;
  readonly wing: string;
  readonly sceneImage: string;
  readonly sceneAlt: string;
  readonly cipherImage: string;
  readonly cipherName: string;
  readonly handCue: string;
  readonly visualParadox: string;
  readonly constraintQuestion: string;
  readonly invariantRule: string;
  readonly codeMapping: string;
  readonly recallPrompt: string;
  readonly recallChoices: readonly {
    readonly label: string;
    readonly correct: boolean;
    readonly explanation: string;
  }[];
  readonly href: string;
}

interface ComplexityStairTier {
  readonly id: string;
  readonly notation: string;
  readonly title: string;
  readonly image: string;
  readonly imageAlt: string;
  readonly opsAt10: string;
  readonly opsAt1000: string;
  readonly intuition: string;
  readonly examples: readonly string[];
}

export const GRAMMAR_SCENE_PLATES: readonly GrammarScenePlate[] = [
  {
    id: 'prefix-ledger',
    tabLabel: 'Prefix Ledger',
    title: 'Subarray Sum Equals K',
    wing: 'Hash Archive · Causal Inference',
    sceneImage: '/assets/scene-book/subarray-k-ledger-of-readings.webp',
    sceneAlt:
      'Subarray Sum Equals K memory room with a running odometer and ledger of past readings',
    cipherImage: '/assets/memory-language/cipher/beacon/chalk-pair.webp',
    cipherName: 'Chalk Pair Beacon',
    handCue: 'Negatives break sliding windows—the ledger counts earlier prefixes instead.',
    visualParadox:
      'Negative numbers can push a running sum down and back up—so shrinking a window fails.',
    constraintQuestion:
      'How do you count EVERY contiguous slice ending now without scanning backward?',
    invariantRule:
      'Every slice ending at i with sum k equals prefix[i] − k appearing earlier in the ledger.',
    codeMapping: 'ans += seen[prefix - k]; seen[prefix] += 1  # seed {0: 1}',
    recallPrompt: 'What must live in the ledger BEFORE reading index 0?',
    recallChoices: [
      {
        label: 'Seed seen[0] = 1 so slices starting at index 0 count',
        correct: true,
        explanation:
          'Locked — when prefix itself equals k, prefix - k == 0 matches the empty-prefix seed.',
      },
      {
        label: 'Start with an empty map {} and shrink left on negatives',
        correct: false,
        explanation:
          'Careful — an empty map misses full-prefix hits, and negatives violate window monotonicity.',
      },
    ],
    href: '/learn/memory/rooms',
  },
  {
    id: 'zero-indegree',
    tabLabel: 'Zero-Indegree',
    title: 'Alien Dictionary · Topo Sort',
    wing: 'Graph Observatory · Dependency Wheel',
    sceneImage: '/assets/scene-book/alien-dictionary-zero-indegree-w-wheel-v3.webp',
    sceneAlt: 'Alien Dictionary topological wheel releasing letters once zero dependencies remain',
    cipherImage: '/assets/memory-language/cipher/beacon/gear-nest.webp',
    cipherName: 'Gear Nest Beacon',
    handCue: 'Only the first differing character between adjacent words creates an edge.',
    visualParadox:
      'Comparing every pair of letters muddles order—and cycles leave letters trapped on the wheel.',
    constraintQuestion:
      'Which nodes are safe to emit next, and how do you catch an impossible cycle?',
    invariantRule:
      'Only nodes with indegree == 0 can launch; if emitted < total chars, a cycle locked the rest.',
    codeMapping: 'if indeg[v] == 0: q.append(v);  # cycle iff len(order) < len(indeg)',
    recallPrompt:
      'When comparing adjacent words word[i] and word[i+1], where does the edge come from?',
    recallChoices: [
      {
        label: 'First mismatched index only (break right after adding edge)',
        correct: true,
        explanation:
          'Locked — later characters carry zero lexicographical constraint once an earlier letter differs.',
      },
      {
        label: 'Every differing index across the pair of words',
        correct: false,
        explanation:
          'Bug caught — subsequent letters in "ab" vs "ba" would add false reverse edges.',
      },
    ],
    href: '/learn/memory',
  },
  {
    id: 'lca-reports',
    tabLabel: 'Two Reports Meet',
    title: 'Lowest Common Ancestor',
    wing: 'Binary Tree Gardens · Signal Return',
    sceneImage: '/assets/scene-book/binary-lca-two-reports-meet.webp',
    sceneAlt: 'Binary tree LCA memory scene where signals from left and right branches converge',
    cipherImage: '/assets/memory-language/cipher/beacon/lamp-carrier.webp',
    cipherName: 'Lamp Carrier Beacon',
    handCue: 'Both branches glowing? YOU are the lowest split point!',
    visualParadox:
      'Walking back up with parent pointers requires extra memory—yet top-down recursion has none.',
    constraintQuestion:
      'How does one post-order return carry both "found one target" and "found the split node"?',
    invariantRule:
      'Return non-null upward on match; the first node receiving non-null from BOTH left and right is LCA.',
    codeMapping: 'if left and right: return root; return left or right',
    recallPrompt: 'If left returns a node and right returns None, what must this node bubble up?',
    recallChoices: [
      {
        label: 'Bubble up left (carrying the found target or LCA higher)',
        correct: true,
        explanation:
          'Locked — the non-null signal travels up until it either meets its sibling or reaches root.',
      },
      {
        label: 'Return None because both targets were not below this node',
        correct: false,
        explanation:
          'Bug caught — returning None drops the discovered target before it can meet its partner.',
      },
    ],
    href: '/learn/memory/rooms',
  },
  {
    id: 'heuristic-search',
    tabLabel: 'Heuristic A*',
    title: 'A* Informed Frontier',
    wing: 'Binary Ridge · Priority Beacon',
    sceneImage: '/assets/memory-language/guide/a-star-v1.webp',
    sceneAlt: 'A-star search field guide plate showing g(n) path cost plus admissible h(n) beacon',
    cipherImage: '/assets/memory-language/cipher/inference/order-matters.webp',
    cipherName: 'Order Matters Inference',
    handCue: 'Score = exact miles walked g(n) + straight-line compass h(n).',
    visualParadox:
      'Pure BFS explores blind in every direction; greedy-by-heuristic gets fooled by dead-end walls.',
    constraintQuestion:
      'What heap priority guarantees optimal shortest path while steering toward goal?',
    invariantRule:
      'Pop minimum f(n) = g(n) + h(n) where h(n) never overestimates remaining true distance.',
    codeMapping: 'heappush(pq, (g_next + heuristic(nxt, goal), g_next, nxt))',
    recallPrompt: 'Why must heuristic h(n) never overestimate the true remaining cost?',
    recallChoices: [
      {
        label: 'An admissible h(n) guarantees the first goal popped is optimal',
        correct: true,
        explanation:
          'Locked — if h never exaggerates cost, no suboptimal path can beat the true shortest path out of the heap.',
      },
      {
        label: 'To make the priority queue sort in descending order',
        correct: false,
        explanation:
          'Not quite — admissibility ensures optimality when popping minimum f(n), not heap direction.',
      },
    ],
    href: '/learn/memory',
  },
];

export const COMPLEXITY_STAIRS: readonly ComplexityStairTier[] = [
  {
    id: 'o1',
    notation: 'O(1)',
    title: 'Instant Portal',
    image: '/assets/complexity-stairs/professor-quest-o-1-portal.webp',
    imageAlt: 'Professor Quest stepping directly through an O(1) constant-time portal',
    opsAt10: '1 op',
    opsAt1000: '1 op',
    intuition: 'Direct address jump—zero dependence on input size.',
    examples: ['Hash table lookup', 'Array index read', 'Stack push / pop'],
  },
  {
    id: 'ologn',
    notation: 'O(log n)',
    title: 'Halving Leaps',
    image: '/assets/complexity-stairs/professor-quest-o-log-n-leaps.webp',
    imageAlt: 'Professor Quest taking halving leaps across an O(log n) staircase',
    opsAt10: '~3 ops',
    opsAt1000: '~10 ops',
    intuition: 'Discard half the search space with every single check.',
    examples: ['Binary search', 'Balanced BST lookup', 'Heap sift-up / down'],
  },
  {
    id: 'on',
    notation: 'O(n)',
    title: 'Single-Pass Platforms',
    image: '/assets/complexity-stairs/professor-quest-o-n-platforms.webp',
    imageAlt: 'Professor Quest walking evenly spaced O(n) platforms once',
    opsAt10: '10 ops',
    opsAt1000: '1,000 ops',
    intuition: 'Each element enters and leaves your window or stack at most once.',
    examples: ['Two pointers', 'Sliding window', 'Monotonic stack', 'BFS / DFS'],
  },
  {
    id: 'onlogn',
    notation: 'O(n log n)',
    title: 'Divide & Merge Tiers',
    image: '/assets/complexity-stairs/professor-quest-o-n-log-n-tiers.webp',
    imageAlt: 'Professor Quest climbing O(n log n) layered divide-and-merge tiers',
    opsAt10: '~33 ops',
    opsAt1000: '~10,000 ops',
    intuition: 'Halve into log n levels, spending linear work across each tier.',
    examples: ['Merge sort', 'Interval sweep', 'Sorting + greedy scan'],
  },
  {
    id: 'on2',
    notation: 'O(n²)',
    title: 'All-Pairs Grid',
    image: '/assets/complexity-stairs/professor-quest-o-n2-grid.webp',
    imageAlt: 'Professor Quest surveying an O(n squared) square grid of pairs',
    opsAt10: '100 ops',
    opsAt1000: '1,000,000 ops',
    intuition: 'Nested loops or 2D DP tables pairing every row against every column.',
    examples: ['2D Edit Distance DP', 'All-pairs matrix scan', 'Naive pair check'],
  },
  {
    id: 'o2n',
    notation: 'O(2ⁿ)',
    title: 'Binary Branching',
    image: '/assets/complexity-stairs/professor-quest-o-2n-branching.webp',
    imageAlt: 'Professor Quest before an O(2 to the n) branching tree of choices',
    opsAt10: '1,024 ops',
    opsAt1000: 'Universe atoms exceeded',
    intuition: 'Two choices (include / skip) at every index double the frontier.',
    examples: ['Subsets backtracking', 'Unmemoized Fibonacci', 'Power set'],
  },
  {
    id: 'onfact',
    notation: 'O(n!)',
    title: 'Permutation Fan',
    image: '/assets/complexity-stairs/professor-quest-o-n-factorial-fan.webp',
    imageAlt: 'Professor Quest looking at an O(n factorial) permutation fan',
    opsAt10: '3.6M ops',
    opsAt1000: 'Intractable',
    intuition: 'Choosing every remaining slot in order multiplies n × (n−1) × … × 1.',
    examples: ['Permutations', 'N-Queens search', 'Traveling Salesperson brute'],
  },
];
