import {
  ALG_IDS,
  CATEGORIES,
  DESIGN_IDS,
  DS_IDS,
  type BrowseCategory,
} from '@/content/taxonomy.data';

export const MIND_MAP_ATLAS_TAB_IDS = [...DS_IDS, ...ALG_IDS, ...DESIGN_IDS] as const;

export type MindMapAtlasTabId = (typeof MIND_MAP_ATLAS_TAB_IDS)[number];
export type MindMapAtlasGroupId = 'data-structures' | 'algorithms' | 'design';
export type MindMapAtlasTone =
  | 'cyan'
  | 'blue'
  | 'violet'
  | 'pink'
  | 'amber'
  | 'orange'
  | 'mint'
  | 'lime';

export type MindMapAtlasBranch = {
  id: string;
  hook: string;
  title: string;
  signal: string;
  move: string;
  examples: readonly string[];
};

type MindMapAtlasSeed = {
  shortTitle?: string;
  tone: MindMapAtlasTone;
  core: string;
  mnemonic: string;
  cost: string;
  branches: readonly [
    MindMapAtlasBranch,
    MindMapAtlasBranch,
    MindMapAtlasBranch,
    MindMapAtlasBranch,
  ];
};

export type MindMapAtlasTab = MindMapAtlasSeed & {
  id: MindMapAtlasTabId;
  title: string;
  icon: string | undefined;
  summary: string;
  groupId: MindMapAtlasGroupId;
};

export type MindMapAtlasGroup = {
  id: MindMapAtlasGroupId;
  label: string;
  eyebrow: string;
  tabIds: readonly MindMapAtlasTabId[];
};

export const MIND_MAP_ATLAS_GROUPS: readonly MindMapAtlasGroup[] = [
  {
    id: 'data-structures',
    label: 'Data Structures',
    eyebrow: 'How information is shaped',
    tabIds: DS_IDS,
  },
  {
    id: 'algorithms',
    label: 'Algorithms',
    eyebrow: 'How information is transformed',
    tabIds: ALG_IDS,
  },
  {
    id: 'design',
    label: 'Design',
    eyebrow: 'How behavior survives scale',
    tabIds: DESIGN_IDS,
  },
];

const SEEDS = {
  arrays: {
    tone: 'cyan',
    core: 'Indices are state; exploit order, adjacency, and in-place writes.',
    mnemonic: 'Scan → partition → write',
    cost: 'O(1) access · O(n) sweep',
    branches: [
      {
        id: 'sweep',
        hook: 'Sweep',
        title: 'Running state & read/write',
        signal: 'One pass can carry the best prefix or compact survivors.',
        move: 'Read every value; update the summary or advance write only when it survives.',
        examples: ['Maximum Subarray', 'Best Time to Buy Stock', 'Move Zeroes'],
      },
      {
        id: 'meet',
        hook: 'Meet',
        title: 'Two pointers',
        signal: 'Sorted input, opposing ends, or an in-place partition.',
        move: 'Move the pointer whose side cannot improve without changing.',
        examples: ['Two Sum II', 'Container With Most Water', 'Remove Duplicates'],
      },
      {
        id: 'accumulate',
        hook: 'Accumulate',
        title: 'Prefix & suffix',
        signal: 'Many range questions or “everything except here.”',
        move: 'Store one direction once, then answer by difference or combine both sides.',
        examples: ['Range Sum Query', 'Product Except Self', 'Pivot Index'],
      },
      {
        id: 'place',
        hook: 'Place',
        title: 'Index & cycle math',
        signal: 'Values belong to a bounded index range or the array must rotate.',
        move: 'Mark, swap, or preserve the displaced value until each item reaches its home.',
        examples: ['First Missing Positive', 'Rotate Array', 'Next Permutation'],
      },
    ],
  },
  strings: {
    tone: 'violet',
    core: 'Choose the unit—character, token, or prefix—then treat text as a structured sequence.',
    mnemonic: 'Normalize → bound → parse',
    cost: 'O(n) scan · alphabet state',
    branches: [
      {
        id: 'normalize',
        hook: 'Normalize',
        title: 'Canonical comparison',
        signal: 'Formatting differs, but identity should not.',
        move: 'Fold case and spacing, or compare a frequency signature instead of raw text.',
        examples: ['Valid Palindrome', 'Valid Anagram', 'Group Anagrams'],
      },
      {
        id: 'cover',
        hook: 'Cover',
        title: 'Character window',
        signal: 'A longest or shortest valid substring must stay contiguous.',
        move: 'Grow counts, then shrink from the left while the constraint still holds.',
        examples: ['Minimum Window Substring', 'Longest Unique Substring', 'Find Anagrams'],
      },
      {
        id: 'parse',
        hook: 'Parse',
        title: 'Stack & state machine',
        signal: 'Nested syntax, operators, escapes, or unfinished frames.',
        move: 'Let each token update explicit state; push context that must resume later.',
        examples: ['Decode String', 'Basic Calculator', 'Simplify Path'],
      },
      {
        id: 'segment',
        hook: 'Segment',
        title: 'Prefix choices',
        signal: 'The string must be split into legal words or palindromes.',
        move: 'Choose a valid prefix, then solve or memoize the remaining suffix.',
        examples: ['Word Break', 'Palindrome Partitioning', 'Text Justification'],
      },
    ],
  },
  'hash-maps': {
    shortTitle: 'Hash Maps',
    tone: 'blue',
    core: 'Trade memory for an O(1) question: what must I know about what I have already seen?',
    mnemonic: 'Key → ask → remember',
    cost: 'O(n) space · O(1) average lookup',
    branches: [
      {
        id: 'count',
        hook: 'Count',
        title: 'Frequency & signature',
        signal: 'Identity depends on occurrences rather than position.',
        move: 'Map each key to a count; sort or serialize counts when equivalent groups need one key.',
        examples: ['Ransom Note', 'Top K Frequent', 'Group Anagrams'],
      },
      {
        id: 'match',
        hook: 'Match',
        title: 'Complement lookup',
        signal: 'A future value can complete the answer with something already seen.',
        move: 'Ask for the complement before storing the current value and its useful metadata.',
        examples: ['Two Sum', 'Pair Difference', 'Isomorphic Strings'],
      },
      {
        id: 'remember',
        hook: 'Remember',
        title: 'Identity & latest position',
        signal: 'Objects must be cloned, deduplicated, or tracked across time.',
        move: 'Store original → copy, or value → most useful index, then wire or bound from the map.',
        examples: ['Copy Random List', 'Longest Unique Substring', 'LRU Cache'],
      },
      {
        id: 'balance',
        hook: 'Balance',
        title: 'Prefix lookup',
        signal: 'A subarray is defined by a target sum or equalized counts.',
        move: 'Look for the earlier prefix that makes the current prefix complete the target.',
        examples: ['Subarray Sum Equals K', 'Contiguous Array', 'Divisible Subarrays'],
      },
    ],
  },
  'linked-lists': {
    shortTitle: 'Linked Lists',
    tone: 'mint',
    core: 'Node identity matters; save next before changing any arrow.',
    mnemonic: 'Save → rewire → advance',
    cost: 'O(n) time · O(1) pointer space',
    branches: [
      {
        id: 'guard',
        hook: 'Guard',
        title: 'Dummy head',
        signal: 'The head might be inserted, removed, or replaced.',
        move: 'Put a stable sentinel before the real list so every mutation has a predecessor.',
        examples: ['Merge Two Lists', 'Remove Nth Node', 'Partition List'],
      },
      {
        id: 'flip',
        hook: 'Flip',
        title: 'Pointer reversal',
        signal: 'Links must reverse wholly, in a range, or in fixed groups.',
        move: 'Carry prev, curr, next; reconnect the reversed region to both untouched boundaries.',
        examples: ['Reverse List', 'Reverse Between', 'Reverse K Group'],
      },
      {
        id: 'race',
        hook: 'Race',
        title: 'Fast & slow',
        signal: 'You need a midpoint, cycle, or repeated state without extra memory.',
        move: 'Let speed difference reveal the meeting; reset one pointer when locating cycle entry.',
        examples: ['Middle of List', 'Linked List Cycle II', 'Find Duplicate'],
      },
      {
        id: 'align',
        hook: 'Align',
        title: 'Merge, identity & cloning',
        signal: 'Lists converge, interleave, or carry non-next references.',
        move: 'Equalize remaining distance, merge frontiers, or map originals before wiring copies.',
        examples: ['Intersection of Lists', 'Merge K Lists', 'Copy Random List'],
      },
    ],
  },
  'stacks-queues': {
    shortTitle: 'Stacks & Queues',
    tone: 'orange',
    core: 'Ask who must wait: newest unfinished work uses a stack; oldest ready work uses a queue.',
    mnemonic: 'Push → resolve → process',
    cost: 'O(n) amortized · ordered waiting',
    branches: [
      {
        id: 'frame',
        hook: 'Frame',
        title: 'Syntax & evaluation',
        signal: 'A token must close or resume the newest unfinished context.',
        move: 'Push opens, operands, or frames; a closing token resolves the top context.',
        examples: ['Valid Parentheses', 'Calculator', 'Decode String'],
      },
      {
        id: 'resolve',
        hook: 'Resolve',
        title: 'Monotonic stack',
        signal: 'Each item asks for its next greater, smaller, or blocking boundary.',
        move: 'Pop weaker items; the current index becomes the answer or boundary for each popped index.',
        examples: ['Daily Temperatures', 'Largest Rectangle', 'Next Greater Element'],
      },
      {
        id: 'expire',
        hook: 'Expire',
        title: 'Monotonic deque',
        signal: 'A moving window repeatedly needs its maximum or minimum.',
        move: 'Remove stale indices at the front and weaker candidates at the back.',
        examples: ['Sliding Window Maximum', 'Shortest Subarray', 'Max Queue'],
      },
      {
        id: 'process',
        hook: 'Process',
        title: 'FIFO layers',
        signal: 'Arrival order or unweighted distance must be preserved.',
        move: 'Enqueue newly ready states once; process the current breadth before the next.',
        examples: ['Tree Level Order', 'Rotting Oranges', 'Queue Using Stacks'],
      },
    ],
  },
  trees: {
    tone: 'lime',
    core: 'Define what one subtree returns; traversal order follows from when that answer is needed.',
    mnemonic: 'Define return → order → combine',
    cost: 'O(n) nodes · O(h) call stack',
    branches: [
      {
        id: 'return',
        hook: 'Return',
        title: 'Traversal & subtree summary',
        signal: 'The parent answer depends on height, path, validity, or child state.',
        move: 'Choose pre/in/postorder, then make one recursive call contract combine both children.',
        examples: ['Tree Traversals', 'Diameter', 'Maximum Path Sum'],
      },
      {
        id: 'layer',
        hook: 'Layer',
        title: 'Breadth-first search',
        signal: 'The answer is grouped by depth or needs the nearest level first.',
        move: 'Snapshot queue size, process one level, and enqueue children for the next.',
        examples: ['Level Order', 'Right Side View', 'Complete Tree'],
      },
      {
        id: 'order',
        hook: 'Order',
        title: 'BST invariant',
        signal: 'Left < node < right lets one comparison discard a subtree.',
        move: 'Carry bounds or exploit sorted inorder order instead of searching both sides.',
        examples: ['Validate BST', 'Kth Smallest', 'BST Successor'],
      },
      {
        id: 'relate',
        hook: 'Relate',
        title: 'Paths, ancestry & encoding',
        signal: 'Two targets meet, a path must be reconstructed, or shape must persist.',
        move: 'Bubble target evidence upward or record values with explicit null markers.',
        examples: ['Lowest Common Ancestor', 'Tree Directions', 'Serialize Tree'],
      },
    ],
  },
  tries: {
    tone: 'violet',
    core: 'When many strings share prefixes, store the prefix once as a path.',
    mnemonic: 'Share prefix → descend → mark',
    cost: 'O(L) per word · prefix memory',
    branches: [
      {
        id: 'build',
        hook: 'Build',
        title: 'Insert & exact lookup',
        signal: 'Many repeated word and prefix queries share starting characters.',
        move: 'Descend or create one child per character; a terminal flag separates word from prefix.',
        examples: ['Implement Trie', 'Prefix Search', 'Replace Words'],
      },
      {
        id: 'branch',
        hook: 'Branch',
        title: 'Wildcard search',
        signal: 'One query character can match several stored edges.',
        move: 'Follow one child for literals; fan out only at the wildcard and stop dead prefixes early.',
        examples: ['Word Dictionary', 'Regex Prefix Match', 'Magic Dictionary'],
      },
      {
        id: 'walk',
        hook: 'Walk',
        title: 'Grid + trie',
        signal: 'A board contains many target words with shared prefixes.',
        move: 'Advance board DFS and trie state together; prune once no live prefix remains.',
        examples: ['Word Search II', 'Boggle', 'Prefix Pruning'],
      },
      {
        id: 'augment',
        hook: 'Augment',
        title: 'Prefix metadata',
        signal: 'Queries need counts, scores, or best suggestions at every prefix.',
        move: 'Aggregate metadata while inserting so lookup answers directly at the final prefix node.',
        examples: ['Prefix Scores', 'Autocomplete', 'Search Suggestions'],
      },
    ],
  },
  heaps: {
    tone: 'amber',
    core: 'Use a heap when you need the best next item repeatedly, not a fully sorted collection.',
    mnemonic: 'Push frontier → pop best → repair',
    cost: 'O(log k) update · O(1) best',
    branches: [
      {
        id: 'limit',
        hook: 'Limit',
        title: 'Top K',
        signal: 'Only the k strongest items matter out of a much larger stream.',
        move: 'Keep a size-k heap and eject the least useful item whenever the limit is exceeded.',
        examples: ['Kth Largest', 'Top K Frequent', 'K Closest Points'],
      },
      {
        id: 'merge',
        hook: 'Merge',
        title: 'K sorted frontiers',
        signal: 'Several ordered sources expose one next candidate each.',
        move: 'Heap one head per source; pop globally smallest and replace it from the same source.',
        examples: ['Merge K Lists', 'Smallest Range', 'K-Way Merge'],
      },
      {
        id: 'balance',
        hook: 'Balance',
        title: 'Two heaps',
        signal: 'An online stream needs its middle or rank boundary after every update.',
        move: 'Max-heap the lower half, min-heap the upper half, and rebalance sizes.',
        examples: ['Median From Stream', 'Sliding Median', 'Rank Tracker'],
      },
      {
        id: 'frontier',
        hook: 'Frontier',
        title: 'Scheduling & cheapest path',
        signal: 'The next resource, event, or route is whichever has the smallest key.',
        move: 'Pop the earliest or cheapest live state, update it, then reinsert if it remains active.',
        examples: ['Meeting Rooms III', 'Task Scheduler', 'Dijkstra'],
      },
    ],
  },
  matrices: {
    tone: 'blue',
    core: 'Make coordinates explicit: bounds, neighbors, visited state, and direction.',
    mnemonic: 'Coordinate → bound → visit',
    cost: 'O(rows × cols) typical',
    branches: [
      {
        id: 'walk',
        hook: 'Walk',
        title: 'Direction & boundaries',
        signal: 'Traversal follows layers, diagonals, or turns at an edge.',
        move: 'Encode direction deltas and shrink boundaries or rotate direction when blocked.',
        examples: ['Spiral Matrix', 'Diagonal Traverse', 'Robot Simulation'],
      },
      {
        id: 'connect',
        hook: 'Connect',
        title: 'Flood fill',
        signal: 'Cells form components through allowed neighbor moves.',
        move: 'Start at each unseen cell, mark on entry, and explore every valid neighbor once.',
        examples: ['Number of Islands', 'Max Area of Island', 'Flood Fill'],
      },
      {
        id: 'transform',
        hook: 'Transform',
        title: 'Markers, order & index math',
        signal: 'The matrix changes in place or sorted rows/columns can discard search space.',
        move: 'Reuse boundary markers, transpose + reverse, or start at a corner that eliminates a line.',
        examples: ['Set Matrix Zeroes', 'Rotate Image', 'Search 2D Matrix'],
      },
      {
        id: 'explore',
        hook: 'Explore',
        title: 'Path state',
        signal: 'The answer depends on moves through the grid and possibly prior choices.',
        move: 'Use DP for acyclic moves; use memoized DFS or backtracking when choices branch.',
        examples: ['Unique Paths', 'Longest Increasing Path', 'Word Search'],
      },
    ],
  },
  database: {
    tone: 'cyan',
    core: 'Shape rows in this order: filter → relate → aggregate → rank.',
    mnemonic: 'Filter → join → group → rank',
    cost: 'Index the query path',
    branches: [
      {
        id: 'shape',
        hook: 'Shape',
        title: 'Filter & join',
        signal: 'The answer needs selected rows plus related data from another key space.',
        move: 'Filter early; choose inner or left join by whether unmatched rows must survive.',
        examples: ['Customers Without Orders', 'Employees & Managers', 'Invalid Records'],
      },
      {
        id: 'summarize',
        hook: 'Summarize',
        title: 'Group & having',
        signal: 'Many rows must collapse into one answer per key.',
        move: 'Group by the result grain, aggregate values, then filter groups with HAVING.',
        examples: ['Duplicate Emails', 'Department Counts', 'Daily Totals'],
      },
      {
        id: 'rank',
        hook: 'Rank',
        title: 'Window functions',
        signal: 'Rows keep their identity but need rank, neighbor, or running state.',
        move: 'Partition, order, and compute over the frame without collapsing the source rows.',
        examples: ['Nth Salary', 'Top Per Department', 'Running Total'],
      },
      {
        id: 'protect',
        hook: 'Protect',
        title: 'Keys, indexes & transactions',
        signal: 'Reads must stay fast and multi-step writes must preserve invariants.',
        move: 'Enforce identity, index selective predicates, and commit dependent mutations atomically.',
        examples: ['Delete Duplicates', 'Pagination Index', 'Inventory Transfer'],
      },
    ],
  },
  backtracking: {
    tone: 'pink',
    core: 'Model a decision tree: choose → explore → unchoose; prune as soon as the partial answer cannot win.',
    mnemonic: 'Choose → recurse → undo',
    cost: 'Search tree · prune early',
    branches: [
      {
        id: 'enumerate',
        hook: 'Enumerate',
        title: 'Take, skip, or choose',
        signal: 'The output is every subset or combination.',
        move: 'Branch on the next legal choice and advance the start index to prevent reuse.',
        examples: ['Subsets', 'Combinations', 'Combination Sum'],
      },
      {
        id: 'arrange',
        hook: 'Arrange',
        title: 'Fix one position',
        signal: 'Order matters and every item may occupy the current slot.',
        move: 'Swap or mark used, recurse to the next position, then restore the choice.',
        examples: ['Permutations', 'Letter Case Permutation', 'Phone Combinations'],
      },
      {
        id: 'partition',
        hook: 'Partition',
        title: 'Valid prefix',
        signal: 'A sequence must split into pieces that each satisfy a rule.',
        move: 'Try each valid next prefix; recurse on the suffix and memoize repeated suffixes if needed.',
        examples: ['Palindrome Partitioning', 'Restore IP Addresses', 'Word Break II'],
      },
      {
        id: 'navigate',
        hook: 'Navigate',
        title: 'Constraint search',
        signal: 'Choices interact across a board, graph, or shared constraint set.',
        move: 'Mark the current choice, prune conflicts before descending, and restore on return.',
        examples: ['Word Search', 'N-Queens', 'Sudoku Solver'],
      },
    ],
  },
  graphs: {
    tone: 'mint',
    core: 'Name the nodes and edges; then ask reachability, order, connectivity, or cheapest path.',
    mnemonic: 'Model → mark → traverse',
    cost: 'O(V + E) traversal',
    branches: [
      {
        id: 'reach',
        hook: 'Reach',
        title: 'BFS layers',
        signal: 'Edges are unweighted and the nearest state or fewest moves wins.',
        move: 'Mark on enqueue, process one distance layer at a time, and stop at the first target.',
        examples: ['Word Ladder', 'Shortest Grid Path', 'Open the Lock'],
      },
      {
        id: 'explore',
        hook: 'Explore',
        title: 'DFS structure',
        signal: 'You need components, cycles, coloring, or exhaustive reachability.',
        move: 'Mark each node once; track parent, recursion state, or color when the property needs it.',
        examples: ['Number of Islands', 'Clone Graph', 'Bipartite Graph'],
      },
      {
        id: 'organize',
        hook: 'Organize',
        title: 'Dependencies & connectivity',
        signal: 'Edges mean prerequisite order or undirected membership.',
        move: 'Use indegrees for a topological order; union roots for evolving components.',
        examples: ['Course Schedule', 'Alien Dictionary', 'Redundant Connection'],
      },
      {
        id: 'weigh',
        hook: 'Weigh',
        title: 'Cheapest frontier',
        signal: 'Edges carry cost and the answer is a minimum route or spanning connection.',
        move: 'Pop the cheapest unsettled frontier; relax neighbors, or join the cheapest safe component edge.',
        examples: ['Network Delay', 'Cheapest Flights', 'Minimum Spanning Tree'],
      },
    ],
  },
  'binary-search': {
    shortTitle: 'Binary Search',
    tone: 'blue',
    core: 'Find a monotonic yes/no boundary while preserving which side can still contain the answer.',
    mnemonic: 'Invariant → mid → discard',
    cost: 'O(log n) decisions',
    branches: [
      {
        id: 'locate',
        hook: 'Locate',
        title: 'Exact match',
        signal: 'A sorted domain can discard half after one comparison.',
        move: 'Choose a closed or half-open interval and keep its membership invariant consistent.',
        examples: ['Binary Search', 'Search Insert Position', 'Guess Number'],
      },
      {
        id: 'bound',
        hook: 'Bound',
        title: 'First true / last false',
        signal: 'Many answers satisfy a monotonic predicate, but one boundary matters.',
        move: 'Keep the possible boundary inside the interval and bias mid when progress requires it.',
        examples: ['First and Last Position', 'Lower Bound', 'First Bad Version'],
      },
      {
        id: 'decode',
        hook: 'Decode',
        title: 'Hidden order',
        signal: 'The array is rotated, mountain-shaped, or partitioned.',
        move: 'Identify the ordered half or local slope, then retain only the side compatible with the target.',
        examples: ['Search Rotated Array', 'Find Minimum', 'Find Peak'],
      },
      {
        id: 'answer',
        hook: 'Answer',
        title: 'Search the answer space',
        signal: 'A candidate value has a cheap monotonic feasibility check.',
        move: 'Binary-search the value; let one linear pass prove whether the candidate is possible.',
        examples: ['Koko Eating Bananas', 'Ship Capacity', 'Split Array Largest Sum'],
      },
    ],
  },
  'dynamic-programming': {
    shortTitle: 'Dynamic Programming',
    tone: 'violet',
    core: 'State is the smallest reusable question; transition is the last choice.',
    mnemonic: 'State → transition → order',
    cost: 'States × transitions',
    branches: [
      {
        id: 'line',
        hook: 'Line',
        title: 'Previous-state recurrence',
        signal: 'Position i depends on a few earlier positions or modes.',
        move: 'Name dp[i] precisely, seed the smallest states, and compress history when only neighbors matter.',
        examples: ['Climbing Stairs', 'House Robber', 'Stock Cooldown'],
      },
      {
        id: 'choose',
        hook: 'Choose',
        title: 'Budget & take/skip',
        signal: 'Items consume capacity, form a target, or may be reused.',
        move: 'Transition from skipping or taking; loop capacity backward for 0/1 and forward for reuse.',
        examples: ['Coin Change', 'Partition Equal Subset', 'Target Sum'],
      },
      {
        id: 'move',
        hook: 'Move',
        title: 'Grid, DAG & tree',
        signal: 'A state receives answers from directional predecessors or children.',
        move: 'Topologically order dependencies, then combine every legal predecessor exactly once.',
        examples: ['Unique Paths', 'Minimum Path Sum', 'Tree Robber'],
      },
      {
        id: 'align',
        hook: 'Align',
        title: 'Sequences & intervals',
        signal: 'Two prefixes or a shrinking interval define the reusable question.',
        move: 'Use 2D prefix states, or solve shorter intervals before longer ones.',
        examples: ['Longest Common Subsequence', 'Edit Distance', 'Longest Palindrome'],
      },
    ],
  },
  greedy: {
    tone: 'lime',
    core: 'Take a local move only when an exchange or stay-ahead argument says an optimum can include it.',
    mnemonic: 'Prove safe → commit → never revisit',
    cost: 'Usually sort O(n log n)',
    branches: [
      {
        id: 'order',
        hook: 'Order',
        title: 'Sort into safety',
        signal: 'One ordering exposes a choice that leaves maximum room for the future.',
        move: 'Sort by finish, deadline, or another proof-bearing key, then accept compatible choices.',
        examples: ['Non-overlapping Intervals', 'Activity Selection', 'Queue Reconstruction'],
      },
      {
        id: 'extend',
        hook: 'Extend',
        title: 'Best reachable frontier',
        signal: 'Only the furthest or cheapest reachable state matters so far.',
        move: 'Scan while maintaining the strongest frontier; fail when the scan outruns it.',
        examples: ['Jump Game', 'Gas Station', 'Partition Labels'],
      },
      {
        id: 'pair',
        hook: 'Pair',
        title: 'Commit one side',
        signal: 'Sorted extremes can be matched and one side cannot benefit from waiting.',
        move: 'Pair when possible; always advance the endpoint whose fate is already determined.',
        examples: ['Boats to Save People', 'Assign Cookies', 'Two City Scheduling'],
      },
      {
        id: 'schedule',
        hook: 'Schedule',
        title: 'Best available resource',
        signal: 'Jobs arrive over time and a heap can choose among currently legal options.',
        move: 'Sort releases, add available work, then pop the locally safest job or resource.',
        examples: ['Task Scheduler', 'Single-Threaded CPU', 'Meeting Rooms'],
      },
    ],
  },
  'sliding-window': {
    shortTitle: 'Sliding Window',
    tone: 'cyan',
    core: 'Contiguous range + incremental add/remove + repairable validity equals a window.',
    mnemonic: 'Expand → repair → record',
    cost: 'O(n) · each endpoint moves once',
    branches: [
      {
        id: 'fix',
        hook: 'Fix',
        title: 'Constant width',
        signal: 'Every candidate range has the same known length.',
        move: 'Add the entering value, remove the leaving value, and record after the window reaches size k.',
        examples: ['Maximum Average', 'Moving Average', 'Anagram Indices'],
      },
      {
        id: 'satisfy',
        hook: 'Satisfy',
        title: 'Minimum valid window',
        signal: 'The range must cover a required set or reach a threshold.',
        move: 'Expand until valid, then shrink while validity survives to expose the minimum.',
        examples: ['Minimum Window Substring', 'Minimum Size Subarray', 'Fruit Baskets'],
      },
      {
        id: 'limit',
        hook: 'Limit',
        title: 'Longest valid window',
        signal: 'A budget, distinct count, or replacement rule can be repaired from the left.',
        move: 'Shrink only while over budget; record the largest valid width after repair.',
        examples: ['Longest Unique Substring', 'Character Replacement', 'At Most K Distinct'],
      },
      {
        id: 'extreme',
        hook: 'Extreme',
        title: 'Window maximum/minimum',
        signal: 'Each window asks for an extreme but recomputing it would be too slow.',
        move: 'Keep a monotonic deque of useful indices; expire the front as the window moves.',
        examples: ['Sliding Window Maximum', 'Shortest Subarray', 'Constrained Subsequence'],
      },
    ],
  },
  sorting: {
    tone: 'orange',
    core: 'Sort when order turns distant relationships into neighbors or enables a one-pass invariant.',
    mnemonic: 'Choose key → order → sweep',
    cost: 'O(n log n) comparison bound',
    branches: [
      {
        id: 'merge',
        hook: 'Merge',
        title: 'Stable divide & combine',
        signal: 'Stable order, external data, or cross-half counting matters.',
        move: 'Solve both halves, then merge with two pointers while preserving equal-key order.',
        examples: ['Merge Sort', 'Count Inversions', 'Merge Intervals'],
      },
      {
        id: 'partition',
        hook: 'Partition',
        title: 'Pivot regions',
        signal: 'In-place average speed or only one rank is needed.',
        move: 'Partition around a pivot; recurse both sides for sort or only the target side for selection.',
        examples: ['Quick Sort', 'Quickselect', 'Kth Largest'],
      },
      {
        id: 'prioritize',
        hook: 'Prioritize',
        title: 'Heap order',
        signal: 'Repeated extremes matter more than stable full ordering.',
        move: 'Heapify once, then repeatedly move the extreme and repair the remaining heap.',
        examples: ['Heap Sort', 'Top K', 'Sort a Nearly Sorted Array'],
      },
      {
        id: 'distribute',
        hook: 'Distribute',
        title: 'Keys & buckets',
        signal: 'Keys are bounded digits, frequencies, or a custom sortable feature.',
        move: 'Count or bucket by key; use stable digit passes when the range itself is too large.',
        examples: ['Counting Sort', 'Radix Sort', 'Sort Characters by Frequency'],
      },
    ],
  },
  intervals: {
    tone: 'pink',
    core: 'Normalize endpoints and sort; every relationship becomes gap, touch, or overlap.',
    mnemonic: 'Sort → compare endpoints → fold',
    cost: 'O(n log n) sort · O(n) sweep',
    branches: [
      {
        id: 'fold',
        hook: 'Fold',
        title: 'Merge & insert',
        signal: 'Overlapping ranges should collapse into their union.',
        move: 'Carry one active interval; extend it on overlap or emit it when a real gap begins.',
        examples: ['Merge Intervals', 'Insert Interval', 'Summary Ranges'],
      },
      {
        id: 'choose',
        hook: 'Choose',
        title: 'Maximum compatibility',
        signal: 'The goal is to keep the most non-overlapping work.',
        move: 'Sort by earliest finish and accept the next interval that starts after the chosen end.',
        examples: ['Erase Overlap', 'Meeting Selection', 'Minimum Arrows'],
      },
      {
        id: 'sweep',
        hook: 'Sweep',
        title: 'Endpoint events',
        signal: 'You need maximum concurrency or state at every boundary.',
        move: 'Encode start and end deltas, sort events with correct tie rules, then scan active count.',
        examples: ['Meeting Rooms II', 'Skyline', 'Maximum Population'],
      },
      {
        id: 'index',
        hook: 'Index',
        title: 'Ordered boundaries',
        signal: 'Ranges arrive online and must be queried, booked, or removed.',
        move: 'Maintain searchable endpoints; state open/closed boundary semantics before updating.',
        examples: ['My Calendar', 'Range Module', 'Employee Free Time'],
      },
    ],
  },
  'prefix-sum': {
    shortTitle: 'Prefix Sum',
    tone: 'amber',
    core: 'Store the aggregate before each position so a range becomes the difference of two histories.',
    mnemonic: 'Accumulate → subtract → answer',
    cost: 'O(n) build · O(1) range query',
    branches: [
      {
        id: 'query',
        hook: 'Query',
        title: 'Range difference',
        signal: 'Many immutable sum queries target arbitrary subarrays.',
        move: 'Store prefix before each index; answer [l, r] with prefix[r + 1] − prefix[l].',
        examples: ['Range Sum Query', 'Pivot Index', 'Running Sum'],
      },
      {
        id: 'match',
        hook: 'Match',
        title: 'Earlier prefix map',
        signal: 'A subarray must hit a target sum, remainder, or balance.',
        move: 'At each prefix, count or locate the earlier prefix that would complete the condition.',
        examples: ['Subarray Sum K', 'Divisible Subarrays', 'Contiguous Array'],
      },
      {
        id: 'update',
        hook: 'Update',
        title: 'Difference array',
        signal: 'Many range updates happen before final values are read.',
        move: 'Write only boundary deltas, then accumulate once to materialize every update.',
        examples: ['Range Addition', 'Car Pooling', 'Corporate Flight Bookings'],
      },
      {
        id: 'expand',
        hook: 'Expand',
        title: 'Suffix & 2D inclusion',
        signal: 'The range extends around one index or across a rectangular region.',
        move: 'Combine left/right products, or add and subtract overlapping 2D prefix rectangles.',
        examples: ['Product Except Self', 'Matrix Region Sum', 'Largest Balanced Region'],
      },
    ],
  },
  math: {
    tone: 'violet',
    core: 'Replace simulation with an invariant, identity, or cycle.',
    mnemonic: 'Model → reduce → prove',
    cost: 'Shrink work with structure',
    branches: [
      {
        id: 'reduce',
        hook: 'Reduce',
        title: 'GCD, primes & factors',
        signal: 'The property is divisibility or repeated common structure.',
        move: 'Use Euclid, sieve candidates once, or enumerate factors only through the square root.',
        examples: ['Greatest Common Divisor', 'Count Primes', 'Fraction Addition'],
      },
      {
        id: 'cycle',
        hook: 'Cycle',
        title: 'Modular arithmetic',
        signal: 'Numbers grow huge or states repeat on a fixed clock.',
        move: 'Reduce after each operation; exponentiate by squaring and detect repeated remainders.',
        examples: ['Pow(x,n)', 'Super Pow', 'Clock Cycles'],
      },
      {
        id: 'bits',
        hook: 'Bits',
        title: 'XOR & masks',
        signal: 'Boolean membership, cancellation, or a compact subset state fits in bits.',
        move: 'Use XOR for paired cancellation and masks for set, test, and enumerate operations.',
        examples: ['Single Number', 'Missing Number', 'Subset Masks'],
      },
      {
        id: 'digits',
        hook: 'Digits',
        title: 'Base & combinatorics',
        signal: 'The answer follows carry, digit extraction, or direct counting.',
        move: 'Use divmod for representation; count arrangements instead of generating them when possible.',
        examples: ['Add Strings', 'Happy Number', 'Pascal Triangle'],
      },
    ],
  },
  'streams-io': {
    shortTitle: 'Streams & I/O',
    tone: 'cyan',
    core: 'Data arrives once; keep only the summary or frontier future items require.',
    mnemonic: 'Consume → retain minimum state → resume',
    cost: 'One pass · bounded memory',
    branches: [
      {
        id: 'summarize',
        hook: 'Summarize',
        title: 'Running state',
        signal: 'The stream cannot be replayed, but only an aggregate is needed.',
        move: 'Update counters, checksum, or numerically stable statistics as each item arrives.',
        examples: ['Moving Average', 'Running Variance', 'Stream Checksum'],
      },
      {
        id: 'prioritize',
        hook: 'Prioritize',
        title: 'Live candidates',
        signal: 'The stream repeatedly asks for top-k, median, or smallest next source.',
        move: 'Retain only heap frontiers or balanced halves instead of all historical values.',
        examples: ['Online Kth Largest', 'Median Stream', 'Merge K Streams'],
      },
      {
        id: 'buffer',
        hook: 'Buffer',
        title: 'Resumable iterator',
        signal: 'Reads are partial and the next call must continue exactly where this one stopped.',
        move: 'Preserve leftovers plus cursor state behind a small iterator or reader contract.',
        examples: ['Read N With Read4', 'Peeking Iterator', 'RLE Iterator'],
      },
      {
        id: 'govern',
        hook: 'Govern',
        title: 'Time & version state',
        signal: 'Events must be limited, replayed, or queried as of a timestamp.',
        move: 'Key state by identity and time; evict expired history and make retry semantics explicit.',
        examples: ['Rate Limiter', 'Snapshot Array', 'Time Map'],
      },
    ],
  },
  design: {
    shortTitle: 'System Design',
    tone: 'orange',
    core: 'Turn requirements into operations, then choose state and indexes that meet their cost.',
    mnemonic: 'Contract → state → policy → scale',
    cost: 'Complexity is an API promise',
    branches: [
      {
        id: 'contract',
        hook: 'Contract',
        title: 'Operations & guarantees',
        signal:
          'Before choosing structures, reads, writes, scale, and failure behavior must be explicit.',
        move: 'Name the API and workload; state latency, consistency, capacity, and edge-case guarantees.',
        examples: ['TinyURL', 'File System', 'Phone Directory'],
      },
      {
        id: 'index',
        hook: 'Index',
        title: 'Source of truth & views',
        signal: 'One write model must support several fast lookup paths.',
        move: 'Keep canonical state plus derived indexes; define how every mutation keeps them synchronized.',
        examples: ['Twitter Feed', 'Calendar', 'Range Module'],
      },
      {
        id: 'policy',
        hook: 'Policy',
        title: 'Ordering, eviction & time',
        signal: 'Correctness depends on which item leaves, wins, or expires.',
        move: 'Encode the policy directly with linked order, heaps, counters, and an explicit clock.',
        examples: ['LRU / LFU Cache', 'Logger Limiter', 'Median Tracker'],
      },
      {
        id: 'scale',
        hook: 'Scale',
        title: 'Partition, replicate & queue',
        signal: 'One machine or synchronous write path no longer meets the workload.',
        move: 'Split ownership, copy for reads, queue slow work, and protect writes with idempotency.',
        examples: ['Task Servers', 'Distributed Counter', 'Snapshot Service'],
      },
    ],
  },
} satisfies Record<MindMapAtlasTabId, MindMapAtlasSeed>;

const CATEGORY_BY_ID = new Map<string, BrowseCategory>(
  CATEGORIES.map((category) => [category.id, category]),
);

function groupForTab(id: MindMapAtlasTabId): MindMapAtlasGroupId {
  if ((DS_IDS as readonly string[]).includes(id)) return 'data-structures';
  if ((ALG_IDS as readonly string[]).includes(id)) return 'algorithms';
  return 'design';
}

export const MIND_MAP_ATLAS_TABS: readonly MindMapAtlasTab[] = MIND_MAP_ATLAS_TAB_IDS.map((id) => {
  const category = CATEGORY_BY_ID.get(id);
  if (!category) throw new Error(`Mind Map Atlas category is missing: ${id}`);
  return {
    id,
    title: category.title,
    icon: category.icon,
    summary: category.summary ?? category.description ?? '',
    groupId: groupForTab(id),
    ...SEEDS[id],
  };
});

export const DEFAULT_MIND_MAP_ATLAS_TAB_ID: MindMapAtlasTabId = MIND_MAP_ATLAS_TAB_IDS[0];

export function isMindMapAtlasTabId(value: string | undefined): value is MindMapAtlasTabId {
  return value !== undefined && (MIND_MAP_ATLAS_TAB_IDS as readonly string[]).includes(value);
}

export function mindMapAtlasTab(id: MindMapAtlasTabId): MindMapAtlasTab {
  return MIND_MAP_ATLAS_TABS.find((tab) => tab.id === id) ?? MIND_MAP_ATLAS_TABS[0]!;
}

export function mindMapAtlasGroup(id: MindMapAtlasGroupId): MindMapAtlasGroup {
  return MIND_MAP_ATLAS_GROUPS.find((group) => group.id === id) ?? MIND_MAP_ATLAS_GROUPS[0]!;
}
