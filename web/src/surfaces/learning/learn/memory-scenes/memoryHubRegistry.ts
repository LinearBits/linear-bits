import {
  MEMORY_HUB_ALGORITHM_IDS,
  type AlgorithmMemoryCatalogItem,
  type AlgorithmMemoryDistrict,
  type AlgorithmMemoryFamily,
  type AlgorithmMemoryFamilyId,
} from './memoryHubTypes';

export const ALGORITHM_MEMORY_FAMILIES = [
  {
    id: 'backtracking',
    title: 'Backtracking Memory Maze',
    shortTitle: 'Backtracking',
    summary: 'Remember the choice tree by making every dead end visibly reversible.',
    theme: {
      name: 'Midnight Maze Theater',
      premise: 'Every choice opens a stage door; failed scenes rewind before the next door opens.',
      accent: 'violet',
    },
    ritual: {
      rhythm: 'Choose → test → descend → undo',
      steps: [
        'Name the next legal choice.',
        'Reject it the instant a constraint breaks.',
        'Descend with the choice recorded.',
        'Undo exactly what this frame changed.',
      ],
    },
    districts: [
      {
        id: 'constraint-citadel',
        title: 'Constraint Citadel',
        shortTitle: 'Constraints',
        description: 'Place candidates on a board while rows, columns, and local rules stay safe.',
        mnemonic: 'Place, police, pull back.',
        accent: 'rose',
        classifier: {
          titleIncludes: ['n queens', 'n-queens', 'sudoku', 'word search', 'maze', 'restore ip'],
          tags: ['constraint-satisfaction', 'board-search', 'pruning'],
        },
      },
      {
        id: 'combination-cabinet',
        title: 'Combination Cabinet',
        shortTitle: 'Choose',
        description: 'Choose a set without caring which order its members entered.',
        mnemonic: 'Advance the start so a set cannot reshuffle itself.',
        accent: 'amber',
        classifier: {
          titleIncludes: ['subset', 'combination', 'phone number', 'choose k'],
          tags: ['subsets', 'combinations', 'include-exclude'],
        },
      },
      {
        id: 'permutation-carousel',
        title: 'Permutation Carousel',
        shortTitle: 'Arrange',
        description: 'Fill one seat at a time while tracking which candidates are already aboard.',
        mnemonic: 'Same cast, different seats.',
        accent: 'pink',
        classifier: {
          titleIncludes: ['permutation', 'arrangement', 'letter case', 'anagram sequence'],
          tags: ['permutations', 'arrangements', 'used-set'],
        },
      },
      {
        id: 'partition-forest',
        title: 'Partition Forest',
        shortTitle: 'Partition',
        description: 'Cut a path into valid pieces and retreat when the remaining suffix fails.',
        mnemonic: 'A valid piece earns one deeper step.',
        accent: 'mint',
        classifier: {
          titleIncludes: ['partition', 'palindrome', 'parentheses', 'path', 'generate'],
          tags: ['partitioning', 'recursion-tree', 'backtracking'],
        },
        fallback: true,
      },
    ],
  },
  {
    id: 'graphs',
    title: 'Graph Signal Atlas',
    shortTitle: 'Graphs',
    summary:
      'Turn invisible relationships into frontiers, dependency towers, and connected islands.',
    theme: {
      name: 'Signal City',
      premise: 'Nodes are radio towers, edges are live wires, and every traversal leaves a beacon.',
      accent: 'blue',
    },
    ritual: {
      rhythm: 'Model → mark → frontier → prove',
      steps: [
        'Name the nodes and the meaning of each edge.',
        'Mark a node when its contract says it is seen.',
        'Advance the correct queue, stack, or priority frontier.',
        'State what the completed marks certify.',
      ],
    },
    districts: [
      {
        id: 'traversal-harbor',
        title: 'Traversal Harbor',
        shortTitle: 'Traverse',
        description: 'Sweep components with BFS or DFS without visiting the same node twice.',
        mnemonic: 'Mark before the ferry leaves.',
        accent: 'blue',
        classifier: {
          titleIncludes: [
            'island',
            'clone graph',
            'bfs',
            'dfs',
            'flood fill',
            'bipartite',
            'detonate the maximum bombs',
            'graph traversal',
            'has path from source to destination',
            'print all paths',
            'remove invalid parentheses',
            'robot room cleaner',
            'shortest distance from all buildings',
            'word ladder',
          ],
          tags: ['breadth-first-search', 'depth-first-search', 'graph-traversal'],
        },
      },
      {
        id: 'dependency-tower',
        title: 'Dependency Tower',
        shortTitle: 'Order',
        description: 'Expose cycles and release work only after every prerequisite is satisfied.',
        mnemonic: 'Zero debt enters the queue.',
        accent: 'violet',
        classifier: {
          titleIncludes: [
            'course schedule',
            'topological',
            'alien dictionary',
            'dependency',
            'detect cycle',
          ],
          tags: ['topological-sort', 'dag', 'cycle-detection'],
        },
      },
      {
        id: 'weighted-railway',
        title: 'Weighted Railway',
        shortTitle: 'Weights',
        description: 'Grow cheapest routes or trees through a frontier ordered by cost.',
        mnemonic: 'The cheapest unsettled ticket moves next.',
        accent: 'amber',
        classifier: {
          titleIncludes: [
            'dijkstra',
            'network delay',
            'cheapest flight',
            'shortest path',
            'minimum spanning',
            'bellman',
            'floyd',
            'swim in rising water',
          ],
          tags: ['weighted-graph', 'shortest-path', 'minimum-spanning-tree'],
        },
      },
      {
        id: 'connectivity-bridge',
        title: 'Connectivity Bridge',
        shortTitle: 'Connect',
        description: 'Track components, merge representatives, and detect impossible connections.',
        mnemonic: 'Find the captain before joining the crews.',
        accent: 'mint',
        classifier: {
          titleIncludes: [
            'union find',
            'union-find',
            'connected component',
            'redundant connection',
            'provinces',
            'critical connections',
            'find degree of vertex',
            'maximal network rank',
            'maximum score of a node sequence',
            'merging communities',
            'number of good paths',
            'similar string groups',
            'subset component',
            'earliest moment when everyone become friends',
          ],
          tags: ['disjoint-set', 'connectivity', 'graphs'],
        },
        fallback: true,
      },
    ],
  },
  {
    id: 'binary-search',
    title: 'Binary Search Boundary Lab',
    shortTitle: 'Binary Search',
    summary: 'Remember binary search as a boundary-finding machine, not a memorized loop.',
    theme: {
      name: 'Halfway Observatory',
      premise: 'A telescope splits the sky in half until the first true star sits on the boundary.',
      accent: 'lime',
    },
    ritual: {
      rhythm: 'Predicate → midpoint → discard → converge',
      steps: [
        'Write the monotone yes-or-no question.',
        'Choose a midpoint without overflowing.',
        'Discard the half that cannot contain the boundary.',
        'Return the surviving boundary, not the last lucky guess.',
      ],
    },
    districts: [
      {
        id: 'boundary-gates',
        title: 'Boundary Gates',
        shortTitle: 'Bounds',
        description: 'Find exact values, insertion points, or the first and last valid position.',
        mnemonic: 'The loop protects the answer boundary.',
        accent: 'lime',
        classifier: {
          titleIncludes: [
            'binary search',
            'search insert',
            'first and last',
            'first bad',
            'lower bound',
            'upper bound',
          ],
          tags: ['binary-search', 'bounds', 'exact-search'],
        },
      },
      {
        id: 'rotated-ridge',
        title: 'Rotated Ridge',
        shortTitle: 'Rotated',
        description:
          'Use the sorted half or local slope to survive rotated and mountain-shaped data.',
        mnemonic: 'One half is still honest.',
        accent: 'rose',
        classifier: {
          titleIncludes: ['rotated', 'peak', 'mountain', 'find minimum'],
          tags: ['rotated-array', 'peak-finding', 'mountain-array'],
        },
      },
      {
        id: 'answer-foundry',
        title: 'Answer Foundry',
        shortTitle: 'Answer',
        description: 'Search a numeric answer space whose feasibility changes only once.',
        mnemonic: 'Ask whether this answer is already enough.',
        accent: 'amber',
        classifier: {
          titleIncludes: [
            'koko',
            'ship capacity',
            'minimum speed',
            'split array',
            'bouquet',
            'minimum time',
          ],
          tags: ['binary-search-on-answer', 'answer-space', 'monotonic-predicate'],
        },
      },
      {
        id: 'numeric-observatory',
        title: 'Numeric Observatory',
        shortTitle: 'Numeric',
        description:
          'Apply the same shrinking invariant to matrices and implicit numeric sequences.',
        mnemonic: 'Sorted can be implicit.',
        accent: 'blue',
        classifier: {
          titleIncludes: [
            'matrix',
            'sqrt',
            'square root',
            'median',
            'multiplication table',
            'kth largest element in an array',
            'squares of a sorted array',
          ],
          tags: ['matrix-search', 'numeric-search', 'binary-search'],
        },
        fallback: true,
      },
    ],
  },
  {
    id: 'greedy',
    title: 'Greedy One-Chance Market',
    shortTitle: 'Greedy',
    summary: 'Make one irreversible local choice and remember the proof that makes it safe.',
    theme: {
      name: 'One-Chance Market',
      premise:
        'Every stall disappears after one purchase, so the exchange receipt must justify it.',
      accent: 'amber',
    },
    ritual: {
      rhythm: 'Rank → take → certify → move',
      steps: [
        'Choose the order that exposes the safest local move.',
        'Take only the information the future still needs.',
        'Name the exchange or dominance reason the move is safe.',
        'Move forward without reopening settled choices.',
      ],
    },
    districts: [
      {
        id: 'deadline-dock',
        title: 'Deadline Dock',
        shortTitle: 'Schedule',
        description: 'Sort jobs or intervals by the boundary that leaves the most future room.',
        mnemonic: 'Finish early; rent tomorrow.',
        accent: 'amber',
        classifier: {
          titleIncludes: [
            'interval scheduling',
            'non-overlapping',
            'meeting',
            'minimum arrows',
            'job scheduling',
            'activity selection',
          ],
          tags: ['scheduling', 'interval-greedy', 'deadlines'],
        },
      },
      {
        id: 'reach-relay',
        title: 'Reach Relay',
        shortTitle: 'Reach',
        description: 'Carry the farthest reachable frontier or the cheapest reset point.',
        mnemonic: 'Keep the best runway seen so far.',
        accent: 'lime',
        classifier: {
          titleIncludes: ['jump game', 'gas station', 'circuit', 'can reach'],
          tags: ['reachability', 'farthest-reach', 'gas-station'],
        },
      },
      {
        id: 'exchange-market',
        title: 'Exchange Market',
        shortTitle: 'Exchange',
        description: 'Pair, assign, or reorder resources so a local exchange can never hurt.',
        mnemonic: 'Swap the proof before you trust the choice.',
        accent: 'pink',
        classifier: {
          titleIncludes: ['assign', 'candy', 'boats', 'lemonade', 'queue reconstruction', 'change'],
          tags: ['allocation', 'exchange-argument', 'pairing'],
        },
      },
      {
        id: 'frontier-mint',
        title: 'Frontier Mint',
        shortTitle: 'Frontier',
        description:
          'Compress the past into the one best price, score, partition, or cooldown state.',
        mnemonic: 'Keep only what can beat tomorrow.',
        accent: 'mint',
        classifier: {
          titleIncludes: [
            'stock',
            'task scheduler',
            'partition labels',
            'maximum subarray',
            'wiggle',
          ],
          tags: ['greedy', 'local-optimum', 'frontier'],
        },
        fallback: true,
      },
    ],
  },
  {
    id: 'sliding-window',
    title: 'Sliding Window Glass Train',
    shortTitle: 'Sliding Window',
    summary: 'See one moving range whose small ledger replaces repeated rescans.',
    theme: {
      name: 'Glass Train',
      premise:
        'The right door boards new evidence while the left door ejects whatever breaks the rule.',
      accent: 'pink',
    },
    ritual: {
      rhythm: 'Expand → satisfy → record → contract',
      steps: [
        'Name exactly what the window stores.',
        'Expand the right edge and update the ledger once.',
        'Record the answer only when the window contract permits it.',
        'Contract the left edge until the next expansion is meaningful.',
      ],
    },
    districts: [
      {
        id: 'fixed-window-tram',
        title: 'Fixed Window Tram',
        shortTitle: 'Fixed',
        description: 'Seed one fixed-size range, then subtract the exit and add the arrival.',
        mnemonic: 'One out, one in.',
        accent: 'blue',
        classifier: {
          titleIncludes: ['size k', 'fixed window', 'maximum average', 'max sum', 'k radius'],
          tags: ['fixed-window', 'rolling-sum', 'window-size-k'],
        },
      },
      {
        id: 'frequency-aquarium',
        title: 'Frequency Aquarium',
        shortTitle: 'Cover',
        description: 'Track required counts while the smallest valid covering window breathes.',
        mnemonic: 'Satisfied kinds, not total characters.',
        accent: 'mint',
        classifier: {
          titleIncludes: [
            'minimum window',
            'anagram',
            'permutation in string',
            'find all anagrams',
          ],
          tags: ['frequency-counting', 'covering-window', 'anagrams'],
        },
      },
      {
        id: 'uniqueness-hotel',
        title: 'Uniqueness Hotel',
        shortTitle: 'Distinct',
        description: 'Move the left boundary past repeats while distinct guests keep their rooms.',
        mnemonic: 'The last duplicate evicts the prefix.',
        accent: 'violet',
        classifier: {
          titleIncludes: ['longest substring', 'distinct', 'repeating character', 'at most k'],
          tags: ['distinct-window', 'last-seen', 'character-replacement'],
        },
      },
      {
        id: 'monotonic-elevator',
        title: 'Monotonic Elevator',
        shortTitle: 'Deque',
        description: 'Keep only candidates that can still become the window maximum or minimum.',
        mnemonic: 'Expired leaves the front; dominated leaves the back.',
        accent: 'rose',
        classifier: {
          titleIncludes: ['sliding window maximum', 'sliding window minimum', 'deque', 'monotonic'],
          tags: ['monotonic-queue', 'deque', 'sliding-window'],
        },
        fallback: true,
      },
    ],
  },
  {
    id: 'sorting',
    title: 'Sorting Clockwork Laundry',
    shortTitle: 'Sorting',
    summary: 'Remember every sort by the boundary where order becomes permanently trustworthy.',
    theme: {
      name: 'Clockwork Laundry',
      premise:
        'Numbers enter tangled and leave through machines with visibly different invariants.',
      accent: 'rose',
    },
    ritual: {
      rhythm: 'Region → compare → move → certify',
      steps: [
        'Name the region already guaranteed to be ordered.',
        'Identify the comparison that grows that region.',
        'Move values without losing unread data.',
        'State why the new boundary is permanently safe.',
      ],
    },
    districts: [
      {
        id: 'elementary-workshop',
        title: 'Elementary Workshop',
        shortTitle: 'Elementary',
        description: 'Grow a sorted edge through swaps, selection, or insertion.',
        mnemonic: 'Bubble the edge, select the next, insert the card.',
        accent: 'amber',
        classifier: {
          titleIncludes: ['bubble sort', 'selection sort', 'insertion sort'],
          tags: ['bubble-sort', 'selection-sort', 'insertion-sort'],
        },
      },
      {
        id: 'divide-forge',
        title: 'Divide Forge',
        shortTitle: 'Divide',
        description: 'Split the input, then trust either merging or a partition boundary.',
        mnemonic: 'Merge trusts halves; quicksort trusts the pivot.',
        accent: 'violet',
        classifier: {
          titleIncludes: ['merge sort', 'quicksort', 'quick sort', 'sort list'],
          tags: ['merge-sort', 'quick-sort', 'divide-and-conquer'],
        },
      },
      {
        id: 'distribution-silo',
        title: 'Distribution Silo',
        shortTitle: 'Structure',
        description:
          'Exploit heaps, digit places, buckets, or bounded keys instead of plain comparison.',
        mnemonic: 'Structure pays for fewer comparisons.',
        accent: 'blue',
        classifier: {
          titleIncludes: ['heap sort', 'counting sort', 'radix sort', 'bucket sort'],
          tags: ['heap-sort', 'counting-sort', 'radix-sort', 'bucket-sort'],
        },
      },
      {
        id: 'order-lens',
        title: 'Order Lens',
        shortTitle: 'Sort + scan',
        description: 'Sort first so duplicates, pairs, and neighboring structure become visible.',
        mnemonic: 'Order reveals the scan.',
        accent: 'mint',
        classifier: {
          titleIncludes: ['3sum', 'three sum', 'sort colors', 'largest number', 'deduplicate'],
          tags: ['sorting', 'two-pointers', 'deduplication'],
        },
        fallback: true,
      },
    ],
  },
  {
    id: 'intervals',
    title: 'Interval Timeline Tailor',
    shortTitle: 'Intervals',
    summary: 'Turn ranges into fabric: sort the seams, then merge, schedule, or sweep.',
    theme: {
      name: 'Timeline Tailor',
      premise:
        'Every interval is a strip of cloth whose start and end decide whether seams overlap.',
      accent: 'mint',
    },
    ritual: {
      rhythm: 'Convention → sort → compare → stitch',
      steps: [
        'Declare whether touching endpoints overlap.',
        'Sort by the boundary that exposes the next decision.',
        'Compare only with the active interval or frontier.',
        'Merge, emit, or schedule without revisiting finished cloth.',
      ],
    },
    districts: [
      {
        id: 'overlap-tailor',
        title: 'Overlap Tailor',
        shortTitle: 'Merge',
        description: 'Merge or insert ranges against the one active output interval.',
        mnemonic: 'Only the last seam can still change.',
        accent: 'mint',
        classifier: {
          titleIncludes: ['merge intervals', 'insert interval', 'interval intersection'],
          tags: ['interval-merging', 'insert-interval', 'overlap'],
        },
      },
      {
        id: 'schedule-station',
        title: 'Schedule Station',
        shortTitle: 'Schedule',
        description: 'Count rooms or choose non-overlapping work by sorting arrival and departure.',
        mnemonic: 'The next ending frees the next room.',
        accent: 'amber',
        classifier: {
          titleIncludes: ['meeting room', 'calendar', 'non-overlapping', 'interval scheduling'],
          tags: ['interval-scheduling', 'meeting-rooms', 'calendar'],
        },
      },
      {
        id: 'sweep-lighthouse',
        title: 'Sweep Lighthouse',
        shortTitle: 'Sweep',
        description: 'Convert starts and ends into ordered events, then scan the active count.',
        mnemonic: 'Events change the skyline.',
        accent: 'blue',
        classifier: {
          titleIncludes: [
            'skyline',
            'car pooling',
            'maximum events',
            'airplanes',
            'employee count',
          ],
          tags: ['sweep-line', 'events', 'difference-array'],
        },
      },
      {
        id: 'coverage-park',
        title: 'Coverage Park',
        shortTitle: 'Coverage',
        description:
          'Find gaps, shared coverage, or the smallest set of points that pierces ranges.',
        mnemonic: 'Watch the uncovered gap.',
        accent: 'rose',
        classifier: {
          titleIncludes: [
            'employee free time',
            'minimum arrows',
            'range module',
            'covered intervals',
          ],
          tags: ['intervals', 'coverage', 'gaps'],
        },
        fallback: true,
      },
    ],
  },
  {
    id: 'prefix-sum',
    title: 'Prefix Sum Receipt River',
    shortTitle: 'Prefix Sum',
    summary: 'Remember every earlier running total as a receipt that can cancel the current one.',
    theme: {
      name: 'Receipt River',
      premise:
        'Each checkpoint prints a cumulative receipt; subtracting two receipts reveals the water between.',
      accent: 'blue',
    },
    ritual: {
      rhythm: 'Seed → accumulate → query → remember',
      steps: [
        'Seed the empty prefix before reading data.',
        'Advance the running aggregate once.',
        'Ask which earlier prefix would create the target range.',
        'Record the current prefix for future ranges.',
      ],
    },
    districts: [
      {
        id: 'target-ledger',
        title: 'Target Ledger',
        shortTitle: 'Target',
        description: 'Count target-sum subarrays by looking up current prefix minus target.',
        mnemonic: 'Current minus target asks the past.',
        accent: 'violet',
        classifier: {
          titleIncludes: [
            'subarray sum',
            'sum equals k',
            'nice subarrays',
            'continuous subarray',
            'path sum',
          ],
          tags: ['target-sum', 'prefix-frequency', 'subarray-counting'],
        },
      },
      {
        id: 'range-vault',
        title: 'Range Vault',
        shortTitle: 'Ranges',
        description: 'Answer immutable range queries by subtracting two stored cumulative totals.',
        mnemonic: 'Right receipt minus left receipt.',
        accent: 'blue',
        classifier: {
          titleIncludes: [
            'range sum',
            'running sum',
            'prefix sum query',
            'immutable',
            'pick with weight',
          ],
          tags: ['range-query', 'cumulative-sum', 'immutable-array'],
        },
      },
      {
        id: 'balance-bridge',
        title: 'Balance Bridge',
        shortTitle: 'Balance',
        description: 'Encode balance, parity, or equal counts as a repeated prefix state.',
        mnemonic: 'The same balance twice encloses zero change.',
        accent: 'mint',
        classifier: {
          titleIncludes: [
            'contiguous array',
            'pivot index',
            'equilibrium',
            'zero sum',
            'equal 0 and 1',
          ],
          tags: ['balance', 'parity-prefix', 'zero-sum'],
        },
      },
      {
        id: 'plane-grid',
        title: 'Prefix Plane Grid',
        shortTitle: '2D + diff',
        description:
          'Extend prefix differences across matrices or apply range updates at boundaries.',
        mnemonic: 'Corners remember a rectangle.',
        accent: 'rose',
        classifier: {
          titleIncludes: ['matrix', '2d', 'difference array', 'flight bookings', 'range addition'],
          tags: ['two-dimensional-prefix', 'difference-array', 'prefix-sum'],
        },
        fallback: true,
      },
    ],
  },
  {
    id: 'math',
    title: 'Math Impossible Kitchen',
    shortTitle: 'Math',
    summary: 'Turn arithmetic tricks into physical recipes with explicit overflow and sign rules.',
    theme: {
      name: 'Impossible Kitchen',
      premise:
        'Prime sieves, exponent ovens, and geometry counters make invisible arithmetic tangible.',
      accent: 'violet',
    },
    ritual: {
      rhythm: 'Structure → reduce → guard → verify',
      steps: [
        'Name the algebraic or number-theory structure.',
        'Reduce the problem with a reusable identity.',
        'Guard signs, zero, precision, and overflow.',
        'Verify the result against a tiny exact case.',
      ],
    },
    districts: [
      {
        id: 'divisor-temple',
        title: 'Divisor Temple',
        shortTitle: 'Factors',
        description: 'Use divisibility, Euclid, primes, and sieves to expose number structure.',
        mnemonic: 'Remainders shrink the gods.',
        accent: 'amber',
        classifier: {
          titleIncludes: ['gcd', 'lcm', 'prime', 'sieve', 'factor', 'divisor'],
          tags: ['number-theory', 'prime-numbers', 'euclidean-algorithm'],
        },
      },
      {
        id: 'exponent-observatory',
        title: 'Exponent Observatory',
        shortTitle: 'Powers',
        description: 'Square a base while halving an exponent or numeric search space.',
        mnemonic: 'Odd pays once; every round squares.',
        accent: 'violet',
        classifier: {
          titleIncludes: ['pow(', 'power', 'sqrt', 'square root', 'divide two integers'],
          tags: ['binary-exponentiation', 'powers', 'arithmetic'],
        },
      },
      {
        id: 'geometry-yard',
        title: 'Geometry Yard',
        shortTitle: 'Geometry',
        description: 'Represent slopes, areas, and distances without losing precision.',
        mnemonic: 'Normalize before comparing shapes.',
        accent: 'blue',
        classifier: {
          titleIncludes: ['points', 'line', 'rectangle', 'circle', 'angle', 'area'],
          tags: ['geometry', 'coordinates', 'computational-geometry'],
        },
      },
      {
        id: 'digit-casino',
        title: 'Digit Casino',
        shortTitle: 'Digits',
        description:
          'Manipulate representations, combinatorics, and digit cycles with explicit rules.',
        mnemonic: 'Digits are state, not decoration.',
        accent: 'pink',
        classifier: {
          titleIncludes: [
            'roman',
            'palindrome number',
            'happy number',
            'trailing zero',
            'integer',
            'combination',
          ],
          tags: ['math', 'combinatorics', 'digit-manipulation'],
        },
        fallback: true,
      },
    ],
  },
  {
    id: 'streams-io',
    title: 'Streams Endless River Port',
    shortTitle: 'Streams & I/O',
    summary: 'Process unbounded data by remembering only the cursor, buffer, and next contract.',
    theme: {
      name: 'Endless River Port',
      premise:
        'Data boats never stop arriving, so the harbor may unload only a bounded crate at a time.',
      accent: 'mint',
    },
    ritual: {
      rhythm: 'Open → pull → buffer → release',
      steps: [
        'Define who owns the cursor and resource.',
        'Pull only the next value or bounded chunk.',
        'Buffer the minimum needed to satisfy the contract.',
        'Release output, EOF, and errors explicitly.',
      ],
    },
    districts: [
      {
        id: 'iterator-dock',
        title: 'Iterator Dock',
        shortTitle: 'Iterate',
        description: 'Separate advancing the source from consuming the current value.',
        mnemonic: 'Has-next asks; next moves.',
        accent: 'mint',
        classifier: {
          titleIncludes: ['iterator', 'peeking', 'flatten', 'nested list', 'zigzag'],
          tags: ['iterators', 'lazy-iteration', 'generator'],
        },
      },
      {
        id: 'merge-confluence',
        title: 'Merge Confluence',
        shortTitle: 'Merge',
        description:
          'Merge sorted streams through one small frontier instead of materializing them.',
        mnemonic: 'Only each stream head competes.',
        accent: 'blue',
        classifier: {
          titleIncludes: [
            'merge k',
            'sorted stream',
            'median from data stream',
            'merge streams',
            'find kth largest in stream',
            'find median in stream',
          ],
          tags: ['stream-merge', 'k-way-merge', 'online-algorithm'],
        },
      },
      {
        id: 'sampler-buoy',
        title: 'Sampler Buoy',
        shortTitle: 'Sample',
        description: 'Keep a fair sample while the final stream length remains unknown.',
        mnemonic: 'The nth arrival earns a 1/n chance.',
        accent: 'amber',
        classifier: {
          titleIncludes: ['reservoir', 'random pick', 'sample', 'shuffle'],
          tags: ['reservoir-sampling', 'randomized', 'stream-sampling'],
        },
      },
      {
        id: 'buffer-lock',
        title: 'Buffer Lock',
        shortTitle: 'Buffer',
        description: 'Bridge file, network, or chunk boundaries without leaking memory or data.',
        mnemonic: 'EOF is a value; partial reads are normal.',
        accent: 'rose',
        classifier: {
          titleIncludes: [
            'file line',
            'read4',
            'buffer',
            'reader',
            'writer',
            'chunk',
            'io',
            'add spaces around parentheses',
            'check palindrome in stream',
            'clean directories recursively',
            'count words in file',
            'find files size larger than 5m',
            'reverse content of file in place',
          ],
          tags: ['streams-io', 'buffering', 'file-io'],
        },
        fallback: true,
      },
    ],
  },
] as const satisfies readonly AlgorithmMemoryFamily[];

const ALGORITHM_MEMORY_FAMILIES_BY_ID = new Map<AlgorithmMemoryFamilyId, AlgorithmMemoryFamily>(
  ALGORITHM_MEMORY_FAMILIES.map((family) => [family.id, family]),
);

function normalized(value: string): string {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function includesClassifierToken(value: string, token: string): boolean {
  const normalizedToken = normalized(token);
  return normalizedToken.length > 0 && value.includes(normalizedToken);
}

function districtMatchScore(
  item: AlgorithmMemoryCatalogItem,
  district: AlgorithmMemoryDistrict,
): number {
  const title = normalized(item.title);
  const titleScore = district.classifier.titleIncludes.reduce((best, token) => {
    const normalizedToken = normalized(token);
    if (!includesClassifierToken(title, normalizedToken)) return best;
    return Math.max(best, (title === normalizedToken ? 2_000 : 1_000) + normalizedToken.length);
  }, 0);

  const tags = item.tags.map(normalized);
  const tagScore = district.classifier.tags.reduce((best, token) => {
    const normalizedToken = normalized(token);
    const exact = tags.some((tag) => tag === normalizedToken);
    const partial = !exact && tags.some((tag) => tag.includes(normalizedToken));
    return Math.max(
      best,
      exact ? 500 + normalizedToken.length : partial ? 250 + normalizedToken.length : 0,
    );
  }, 0);
  return Math.max(titleScore, tagScore);
}

export function isAlgorithmMemoryFamilyId(value: string): value is AlgorithmMemoryFamilyId {
  return (MEMORY_HUB_ALGORITHM_IDS as readonly string[]).includes(value);
}

export function algorithmMemoryFamilyFor(
  id: string | null | undefined,
): AlgorithmMemoryFamily | undefined {
  return id && isAlgorithmMemoryFamilyId(id) ? ALGORITHM_MEMORY_FAMILIES_BY_ID.get(id) : undefined;
}

export function algorithmMemoryDistrictFor(
  item: AlgorithmMemoryCatalogItem,
  family: AlgorithmMemoryFamily,
): AlgorithmMemoryDistrict {
  return algorithmMemoryDistrictMatchFor(item, family).district;
}

export function algorithmMemoryDistrictMatchFor(
  item: AlgorithmMemoryCatalogItem,
  family: AlgorithmMemoryFamily,
): { district: AlgorithmMemoryDistrict; matched: boolean } {
  let best: AlgorithmMemoryDistrict | undefined;
  let bestScore = 0;
  for (const district of family.districts) {
    const score = districtMatchScore(item, district);
    if (score > bestScore) {
      best = district;
      bestScore = score;
    }
  }
  if (best) return { district: best, matched: true };
  return {
    district: family.districts.find((district) => district.fallback) ?? family.districts[0]!,
    matched: false,
  };
}
