export interface FlowchartChoice {
  readonly label: string;
  readonly hint: string;
  readonly nextId: string;
}

export interface FlowchartQuestionNode {
  readonly kind: 'question';
  readonly id: string;
  readonly prompt: string;
  readonly subprompt: string;
  readonly choices: readonly FlowchartChoice[];
}

export interface FlowchartPatternResult {
  readonly kind: 'result';
  readonly id: string;
  readonly pattern: string;
  readonly categoryId: string;
  readonly complexity: string;
  readonly summary: string;
  readonly signals: readonly string[];
  readonly template: string;
  readonly pitfall: string;
  readonly sampleProblemIds: readonly string[];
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

  // ── Pattern Result Cards ──────────────────────────────────────────────────
  'res-binary-search': {
    kind: 'result',
    id: 'res-binary-search',
    pattern: 'Binary Search & Search on Answer',
    categoryId: 'binary-search',
    complexity: 'O(log n) time · O(1) space',
    summary:
      'Eliminate half the search space every iteration using a monotonic boundary predicate.',
    signals: [
      'Sorted or rotated array',
      'Ask for "minimum maximum" or "maximum minimum"',
      'Constraint n up to 10⁹',
    ],
    template: `let lo = minVal, hi = maxVal;
while (lo < hi) {
  const mid = lo + Math.floor((hi - lo) / 2);
  if (feasible(mid)) hi = mid;
  else lo = mid + 1;
}
return lo;`,
    pitfall:
      'Infinite loop when lo = mid without biasing mid upward (lo + Math.ceil((hi - lo) / 2)).',
    sampleProblemIds: [
      'binary-search',
      'imp-46-search-in-rotated-sorted-array',
      'imp-53-find-first-and-last-position-of-element-in-sorte',
      'imp-47-maximum-length-of-ribbon-cut',
    ],
  },
  'res-sliding-window': {
    kind: 'result',
    id: 'res-sliding-window',
    pattern: 'Sliding Window',
    categoryId: 'sliding-window',
    complexity: 'O(n) time · O(k) space',
    summary:
      'Expand the right pointer to satisfy a window invariant and shrink the left pointer to restore optimality.',
    signals: [
      'Contiguous subarray or substring',
      'Longest / shortest window satisfying a frequency or sum rule',
      'All positive elements or character counts',
    ],
    template: `let left = 0, best = 0;
for (let right = 0; right < s.length; right++) {
  add(s[right]);
  while (!valid()) { remove(s[left++]); }
  best = Math.max(best, right - left + 1);
}`,
    pitfall:
      'Using sliding window when negative numbers break monotonicity (switch to Prefix Sum + Hash Map instead).',
    sampleProblemIds: [
      'longest-substring',
      'prep-strings-shortest-subarray-contains-all',
      'minimum-window-substring-core',
      'prep-stacks-queues-find-max-in-sliding-window',
    ],
  },
  'res-prefix-sum': {
    kind: 'result',
    id: 'res-prefix-sum',
    pattern: 'Prefix Sum + Hash Map',
    categoryId: 'prefix-sum',
    complexity: 'O(n) time · O(n) space',
    summary:
      'Convert subarray sums sum(l..r) into prefix[r] - prefix[l - 1] and look up needed complements in O(1).',
    signals: [
      'Subarray sum equals K (with negative numbers)',
      'Multiple immutable range sum queries',
      'Divisible subarray / modulo prefix',
    ],
    template: `const seen = new Map([[0, 1]]);
let prefix = 0, count = 0;
for (const x of nums) {
  prefix += x;
  count += seen.get(prefix - k) ?? 0;
  seen.set(prefix, (seen.get(prefix) ?? 0) + 1);
}`,
    pitfall: 'Forgetting to seed seen with { 0: 1 } so subarrays starting at index 0 are counted.',
    sampleProblemIds: [
      'subarray-sum-k-core',
      'prep-prefix-sum-continuous-subarray-sum',
      'prep-arrays-self-exclude-product',
    ],
  },
  'res-two-pointers': {
    kind: 'result',
    id: 'res-two-pointers',
    pattern: 'Two Pointers',
    categoryId: 'arrays',
    complexity: 'O(n) time · O(1) space',
    summary:
      'Converge opposite-end pointers or race read/write pointers to avoid nested loops and extra memory.',
    signals: [
      'Sorted array pair/triplet sums',
      'Palindrome check or in-place deduplication',
      'Container / rain water boundaries',
    ],
    template: `let l = 0, r = nums.length - 1;
while (l < r) {
  const sum = nums[l] + nums[r];
  if (sum === target) return [l, r];
  if (sum < target) l++; else r--;
}`,
    pitfall: 'Not skipping duplicate values after recording a match in 3Sum / k-Sum.',
    sampleProblemIds: [
      'valid-palindrome-core',
      'two-sum-sorted',
      'three-sum-core',
      'prep-arrays-trap-most-water',
    ],
  },
  'res-monotonic-stack': {
    kind: 'result',
    id: 'res-monotonic-stack',
    pattern: 'Monotonic Stack',
    categoryId: 'stacks-queues',
    complexity: 'O(n) time · O(n) space',
    summary:
      'Maintain an increasing or decreasing stack of indices so each element is pushed and popped at most once.',
    signals: [
      'Next greater / smaller element',
      'Largest rectangle in histogram / ocean view',
      'Nested expressions & parentheses matching',
    ],
    template: `const stack = [];
for (let i = 0; i < nums.length; i++) {
  while (stack.length && nums[stack.at(-1)] < nums[i]) {
    const idx = stack.pop();
    answer[idx] = i - idx;
  }
  stack.push(i);
}`,
    pitfall: 'Storing values instead of indices when width or distance calculations are needed.',
    sampleProblemIds: [
      'validate-parentheses-core',
      'prep-stacks-queues-implement-stack-with-min',
      'prep-arrays-max-rectangle-in-histogram',
      'prep-arrays-trap-rain-water',
    ],
  },
  'res-hash-map': {
    kind: 'result',
    id: 'res-hash-map',
    pattern: 'Hash Map & Frequency Counting',
    categoryId: 'hash-maps',
    complexity: 'O(n) time · O(n) space',
    summary:
      'Trade O(n) memory for O(1) lookup of seen elements, complements, canonical signatures, or counts.',
    signals: [
      'Find pair/complement in unsorted array',
      'Anagrams, isomorphic strings, or grouping',
      'Duplicate detection or Top-K frequency',
    ],
    template: `const map = new Map();
for (let i = 0; i < nums.length; i++) {
  if (map.has(target - nums[i])) return [map.get(target - nums[i]), i];
  map.set(nums[i], i);
}`,
    pitfall:
      'Using an element with itself before checking the map; always lookup before inserting.',
    sampleProblemIds: [
      'prep-arrays-two-sum',
      'prep-strings-is-anagram',
      'prep-strings-group-anagrams',
      'prep-hash-maps-find-top-k-frequent-elements',
    ],
  },
  'res-linked-list': {
    kind: 'result',
    id: 'res-linked-list',
    pattern: 'Fast/Slow Pointers & Dummy Head Rewiring',
    categoryId: 'linked-lists',
    complexity: 'O(n) time · O(1) space',
    summary:
      'Use a sentinel dummy node to eliminate head edge cases and tortoise/hare pointers to detect cycles or midpoints.',
    signals: [
      'In-place pointer reversal or K-group rewiring',
      'Cycle detection or loop entry',
      'Merging sorted lists',
    ],
    template: `let prev = null, curr = head;
while (curr) {
  const next = curr.next;
  curr.next = prev;
  prev = curr;
  curr = next;
}
return prev;`,
    pitfall: 'Losing curr.next before mutating pointers or leaving a cycle tail attached.',
    sampleProblemIds: [
      'reverse-linked-list',
      'prep-linked-lists-merge-two-sorted-lists',
      'linked-list-cycle',
      'prep-linked-lists-merge-k-sorted-lists',
    ],
  },
  'res-tree-bfs': {
    kind: 'result',
    id: 'res-tree-bfs',
    pattern: 'Tree Level-Order BFS',
    categoryId: 'trees',
    complexity: 'O(n) time · O(w) space',
    summary: 'Snapshot queue.length each iteration to process one full tree level cleanly.',
    signals: [
      'Level order / zigzag / right-side view',
      'Minimum depth to leaf',
      'Vertical order traversal',
    ],
    template: `const q = root ? [root] : [];
while (q.length) {
  const size = q.length;
  for (let i = 0; i < size; i++) {
    const node = q.shift();
    if (node.left) q.push(node.left);
    if (node.right) q.push(node.right);
  }
}`,
    pitfall: 'Reading q.length inside the loop condition instead of caching level size beforehand.',
    sampleProblemIds: [
      'prep-trees-level-order',
      'prep-trees-binary-tree-right-side-view',
      'prep-trees-binary-tree-zigzag-level-order-traversal',
    ],
  },
  'res-tree-dfs': {
    kind: 'result',
    id: 'res-tree-dfs',
    pattern: 'Tree DFS (Post-order & Bounds)',
    categoryId: 'trees',
    complexity: 'O(n) time · O(h) space',
    summary:
      'Pass constraints top-down (BST bounds) or return subtree aggregates bottom-up (height, diameter, max path).',
    signals: [
      'Validate BST',
      'Lowest common ancestor',
      'Diameter or max path sum through any node',
    ],
    template: `function dfs(node) {
  if (!node) return 0;
  const left = Math.max(0, dfs(node.left));
  const right = Math.max(0, dfs(node.right));
  best = Math.max(best, node.val + left + right);
  return node.val + Math.max(left, right);
}`,
    pitfall:
      'Confusing what dfs returns to its parent (single branch) vs what updates the global best (split path).',
    sampleProblemIds: [
      'prep-trees-get-diameter',
      'prep-trees-is-bst',
      'prep-trees-lowest-common-ancestor-of-a-binary-tree',
      'prep-trees-binary-tree-maximum-path-sum',
    ],
  },
  'res-trie': {
    kind: 'result',
    id: 'res-trie',
    pattern: 'Trie (Prefix Tree)',
    categoryId: 'tries',
    complexity: 'O(L) per query · O(Σ·N) space',
    summary:
      'Share character paths across a dictionary so prefix lookups and board pruning run in word length.',
    signals: [
      'Autocomplete / startsWith queries',
      'Word Search II on a grid',
      'Prefix scoring or wildcard dictionary',
    ],
    template: `let node = root;
for (const ch of word) {
  node.children[ch] ??= new TrieNode();
  node = node.children[ch];
}
node.isWord = true;`,
    pitfall:
      'Forgetting to mark visited grid cells and prune dead trie branches during Word Search II.',
    sampleProblemIds: [
      'trie-methods-core',
      'imp-45-word-search-ii',
      'prep-design-dictionary-and-spell',
    ],
  },
  'res-graph-bfs': {
    kind: 'result',
    id: 'res-graph-bfs',
    pattern: 'Graph / Grid BFS & DFS',
    categoryId: 'graphs',
    complexity: 'O(V + E) time · O(V) space',
    summary:
      'Mark nodes visited on enqueue so BFS explores concentric distance rings without revisiting states.',
    signals: [
      'Number of islands / connected regions',
      'Shortest path in unweighted graph or binary matrix',
      'Bipartite 2-coloring',
    ],
    template: `const q = [[start, 0]], seen = new Set([start]);
while (q.length) {
  const [u, dist] = q.shift();
  if (u === target) return dist;
  for (const v of adj[u]) if (!seen.has(v)) { seen.add(v); q.push([v, dist + 1]); }
}`,
    pitfall:
      'Marking visited on dequeue instead of enqueue, causing exponential duplicate pushes on grids.',
    sampleProblemIds: [
      'number-of-islands',
      'imp-0-02-clone-graph',
      'imp-10-word-ladder',
      'imp-12-shortest-path-in-binary-matrix',
    ],
  },
  'res-dijkstra': {
    kind: 'result',
    id: 'res-dijkstra',
    pattern: 'Dijkstra Shortest Path',
    categoryId: 'graphs',
    complexity: 'O((V + E) log V) time · O(V) space',
    summary:
      'Always relax the lowest-cost frontier node from a min-heap when edge weights are non-negative.',
    signals: [
      'Weighted graph shortest path',
      'Minimax path cost (Swim in Rising Water)',
      'Non-negative edge or cell costs',
    ],
    template: `heap.push([0, start]);
while (heap.size()) {
  const [d, u] = heap.pop();
  if (d > dist[u]) continue;
  for (const [v, w] of adj[u])
    if (d + w < dist[v]) { dist[v] = d + w; heap.push([d + w, v]); }
}`,
    pitfall:
      'Skipping stale heap entries (d > dist[u]) or applying Dijkstra when negative edges exist.',
    sampleProblemIds: [
      'dijkstra',
      'imp-5-swim-in-rising-water',
      'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati',
    ],
  },
  'res-toposort': {
    kind: 'result',
    id: 'res-toposort',
    pattern: 'Topological Sort (Kahn BFS)',
    categoryId: 'graphs',
    complexity: 'O(V + E) time · O(V + E) space',
    summary:
      'Peel zero-indegree nodes repeatedly; if fewer than V nodes peel, a dependency cycle exists.',
    signals: [
      'Course prerequisites / task ordering',
      'Alien dictionary character precedence',
      'Cycle detection in directed graph',
    ],
    template: `const q = nodes.filter((u) => indegree[u] === 0);
while (q.length) {
  const u = q.shift();
  order.push(u);
  for (const v of adj[u]) if (--indegree[v] === 0) q.push(v);
}`,
    pitfall: 'Not checking order.length === V to detect cycles.',
    sampleProblemIds: [
      'course-schedule',
      'topological-sort',
      'imp-2-alien-dictionary',
      'imp-15-find-all-possible-recipes-from-given-supplies',
    ],
  },
  'res-union-find': {
    kind: 'result',
    id: 'res-union-find',
    pattern: 'Union-Find (Disjoint Set Union)',
    categoryId: 'graphs',
    complexity: 'O(α(n)) amortized per op',
    summary: 'Maintain dynamic connected components with path compression and union by rank/size.',
    signals: [
      'Merging groups / earliest moment everyone connected',
      'Detect cycle in undirected graph',
      'Dynamic equivalence classes',
    ],
    template: `function find(x) {
  return parent[x] === x ? x : (parent[x] = find(parent[x]));
}
function union(a, b) {
  const ra = find(a), rb = find(b);
  if (ra !== rb) { parent[ra] = rb; components--; }
}`,
    pitfall:
      'Omitting path compression or forgetting to decrement component count only when ra !== rb.',
    sampleProblemIds: [
      'union-find',
      'imp-14-the-earliest-moment-when-everyone-become-friends',
      'imp-9-similar-string-groups',
    ],
  },
  'res-intervals': {
    kind: 'result',
    id: 'res-intervals',
    pattern: 'Interval Sorting & Sweep Line',
    categoryId: 'intervals',
    complexity: 'O(n log n) time · O(n) space',
    summary:
      'Sort intervals by start (merge) or end (max non-overlapping), or sweep start/end events for concurrency.',
    signals: [
      'Merge or insert overlapping ranges',
      'Minimum meeting rooms / skyline',
      'Non-overlapping activity selection',
    ],
    template: `intervals.sort((a, b) => a[0] - b[0]);
const merged = [intervals[0]];
for (const [s, e] of intervals.slice(1)) {
  const last = merged.at(-1);
  if (s <= last[1]) last[1] = Math.max(last[1], e);
  else merged.push([s, e]);
}`,
    pitfall:
      'Sorting by start when greedy non-overlapping selection requires sorting by earliest end time.',
    sampleProblemIds: [
      'merge-intervals-core',
      'prep-intervals-insert-interval',
      'prep-intervals-meeting-rooms-ii',
      'prep-intervals-draw-skyline',
    ],
  },
  'res-heap': {
    kind: 'result',
    id: 'res-heap',
    pattern: 'Heaps & Two-Heap Median',
    categoryId: 'heaps',
    complexity: 'O(n log k) time · O(k) space',
    summary:
      'Maintain a bounded size-K heap for Top-K, or balance a max-heap + min-heap for streaming medians.',
    signals: [
      'Kth largest / Top-K frequent / K closest',
      'Merge K sorted lists or streams',
      'Running median from data stream',
    ],
    template: `for (const x of nums) {
  minHeap.push(x);
  if (minHeap.size() > k) minHeap.pop();
}
return minHeap.peek();`,
    pitfall:
      'Using a max-heap of size n when a min-heap of size k cuts space and time to O(n log k).',
    sampleProblemIds: [
      'imp-49-kth-largest-element-in-an-array',
      'prep-design-find-median-from-data-stream',
      'prep-math-k-closest-points-to-origin',
      'prep-design-meeting-rooms-iii',
    ],
  },
  'res-design': {
    kind: 'result',
    id: 'res-design',
    pattern: 'Composite Data Structure Design',
    categoryId: 'design',
    complexity: 'O(1) – O(log n) per API op',
    summary:
      'Pair a Hash Map with a Doubly Linked List, dynamic array, or balanced index to hit strict API latencies.',
    signals: [
      'LRU / LFU cache',
      'Insert, Delete, GetRandom in O(1)',
      'Rate limiter, Snapshot Array, Calendar',
    ],
    template: `// Pair O(1) lookup with O(1) order mutation:
// Map<Key, Node> + DoublyLinkedList (LRU)
// Map<Val, Index> + Array swap-with-last (GetRandom)`,
    pitfall:
      'Forgetting to update the map index when swapping the removed element with the array tail.',
    sampleProblemIds: [
      'lru-cache-core',
      'prep-design-insert-delete-getrandom-o1',
      'prep-design-snapshot-array',
      'prep-design-logger-rate-limiter',
    ],
  },
  'res-backtracking': {
    kind: 'result',
    id: 'res-backtracking',
    pattern: 'Backtracking (Choose · Explore · Unchoose)',
    categoryId: 'backtracking',
    complexity: 'O(2^n) or O(n!) · O(n) stack',
    summary:
      'Walk a decision tree depth-first, prune illegal branches early, and restore mutable state on return.',
    signals: [
      'Return ALL subsets, permutations, or combinations',
      'Constraint satisfaction (N-Queens, Sudoku, Word Search)',
      'Small input bound (n ≤ 20)',
    ],
    template: `function backtrack(start, path) {
  if (isComplete(path)) { out.push([...path]); return; }
  for (let i = start; i < choices.length; i++) {
    path.push(choices[i]);
    backtrack(i + 1, path);
    path.pop();
  }
}`,
    pitfall:
      'Pushing a reference to `path` instead of a copy (`[...path]`), or missing duplicate skips after sorting.',
    sampleProblemIds: ['subsets', 'imp-41-permutations', 'imp-29-combination-sum-ii', 'n-queens'],
  },
  'res-dp': {
    kind: 'result',
    id: 'res-dp',
    pattern: 'Dynamic Programming (1D / 2D State)',
    categoryId: 'dynamic-programming',
    complexity: 'O(states × transitions)',
    summary:
      'Define the minimal state that makes future choices independent of history, then memoize or tabulate.',
    signals: [
      'Minimum/maximum cost or total number of ways',
      'Optimal substructure + overlapping subproblems',
      'Choices at index i depend on i-1 or (i, j)',
    ],
    template: `const dp = Array(amount + 1).fill(Infinity);
dp[0] = 0;
for (let a = 1; a <= amount; a++) {
  for (const c of coins) if (a >= c) dp[a] = Math.min(dp[a], dp[a - c] + 1);
}`,
    pitfall:
      'Iterating coin-outer vs amount-outer in the wrong order (combinations vs permutations).',
    sampleProblemIds: [
      'climbing-stairs',
      'imp-59-coin-change',
      'imp-66-longest-increasing-subsequence',
      'edit-distance',
    ],
  },
  'res-greedy': {
    kind: 'result',
    id: 'res-greedy',
    pattern: 'Greedy',
    categoryId: 'greedy',
    complexity: 'O(n) or O(n log n) time · O(1) space',
    summary:
      'Track a single running frontier (farthest reach, earliest finish) when an exchange argument proves optimality.',
    signals: [
      'Reachability / minimum jumps',
      'Maximum non-overlapping intervals',
      'Minimize operations by fixing worst element first',
    ],
    template: `let farthest = 0;
for (let i = 0; i < nums.length; i++) {
  if (i > farthest) return false;
  farthest = Math.max(farthest, i + nums[i]);
}
return true;`,
    pitfall:
      'Assuming greedy works on Coin Change or 0/1 Knapsack without proving the exchange property.',
    sampleProblemIds: [
      'prep-arrays-jump-game',
      'interval-scheduling',
      'prep-arrays-task-scheduler',
    ],
  },
};
