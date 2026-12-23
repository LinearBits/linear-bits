/**
 * Reusable pattern cards (#64), keyed by tag id. Each problem surfaces the cards
 * for its tags in the Pattern panel, folding in real-world uses (#69) and an
 * interview communication tip (#70). Add a card here and any problem tagged with
 * its id picks it up automatically.
 */
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { getLivePatternsById } from './patternsLive';

export interface PatternCard {
  id: string;
  title: string;
  /** The core intuition — the one idea that makes the pattern click. */
  idea: string;
  whenToUse: string;
  complexity: string;
  /** Where this shows up in real systems (#69). */
  realWorld: string;
  /** How to communicate it in an interview (#70). */
  interviewTip: string;
  /** The classic mistake to avoid (#67). */
  pitfall?: string;
  /** Brute force vs this approach (#68). */
  tradeoff?: string;
}

const PATTERNS: Readonly<Record<string, Readonly<PatternCard>>> = {
  bfs: {
    id: 'bfs',
    title: 'Breadth-first search',
    idea: 'Explore in rings: a FIFO queue visits everything at distance d before distance d+1, so the first time you reach a node is via a shortest (fewest-edges) path.',
    whenToUse:
      'Shortest path in an unweighted graph/grid, level-order processing, or any "nearest first" sweep.',
    complexity: 'O(V + E) time, O(V) space for the queue + visited set.',
    realWorld:
      'Web crawlers by link-depth, social "degrees of separation", flood fill, GPS on unweighted maps.',
    interviewTip:
      'Say "BFS gives shortest paths in unweighted graphs because the queue processes nodes in non-decreasing distance order." Mention the visited set to avoid reprocessing.',
  },
  dfs: {
    id: 'dfs',
    title: 'Depth-first search',
    idea: 'Go as deep as possible, then backtrack. A stack (often the call stack) remembers where to resume.',
    whenToUse:
      'Connectivity, cycle detection, topological order, exhausting all paths, tree/grid traversal.',
    complexity: 'O(V + E) time, O(V) space (recursion/stack depth).',
    realWorld:
      'Dependency resolution, maze solving, expression-tree evaluation, garbage-collection mark phase.',
    interviewTip:
      'State whether you recurse or use an explicit stack, and how you mark visited (colors: white/grey/black) — grey = on the current path = back edge = cycle.',
  },
  '2-coloring': {
    id: '2-coloring',
    title: '2-coloring / bipartite check',
    idea: "Walk the graph painting each node the opposite color of its parent; a same-color edge means it can't be split into two independent sets.",
    whenToUse:
      'Bipartite testing, conflict-free scheduling, "can these be split into two groups" problems.',
    complexity: 'O(V + E) time, O(V) space.',
    realWorld:
      'Matching jobs to machines, detecting scheduling conflicts, register interference checks.',
    interviewTip:
      'Note that a graph is bipartite iff it has no odd-length cycle — the color clash is exactly that odd cycle closing.',
  },
  'binary-search': {
    id: 'binary-search',
    title: 'Binary search',
    idea: 'Halve a sorted search space each step by comparing the middle and discarding the side that cannot contain the answer.',
    whenToUse: 'Sorted arrays, or any monotonic predicate ("binary search on the answer").',
    complexity: 'O(log n) time, O(1) space.',
    realWorld:
      'Database B-tree lookups, version bisection (git bisect), rate-limit/threshold tuning.',
    interviewTip:
      'Guard the loop invariant: state exactly what [lo, hi] means and whether it is inclusive. Off-by-one bugs live in mid and the lo/hi updates.',
    pitfall:
      'Computing mid as (lo+hi)/2 can overflow in fixed-width languages — use lo + (hi-lo)/2. And mismatching lo<=hi vs lo<hi loops infinitely or skips the last element.',
    tradeoff:
      'Brute force is a linear O(n) scan. Binary search needs the data sorted first (O(n log n) once), then every query is O(log n).',
  },
  'two-pointers': {
    id: 'two-pointers',
    title: 'Two pointers',
    idea: 'Two indices move toward or with each other so each element is touched O(1) times, collapsing an O(n²) scan to O(n).',
    whenToUse:
      'Sorted-array pair/triplet sums, partitioning, in-place dedup, fast/slow cycle detection.',
    complexity: 'O(n) time, O(1) space.',
    realWorld: 'Merge steps, streaming dedup, read/write heads compacting a buffer.',
    interviewTip:
      "Justify why moving a pointer never skips a valid answer (the monotonicity argument) — that's the crux interviewers probe.",
    pitfall:
      'Two pointers needs the array sorted (or some monotonic property). Applying it to unsorted data silently returns wrong answers.',
    tradeoff:
      'Brute force checks all O(n²) pairs. Two pointers exploits sortedness to touch each element once → O(n) time, O(1) space.',
  },
  'sliding-window': {
    id: 'sliding-window',
    title: 'Sliding window',
    idea: 'Maintain a contiguous window and a running summary; expand the right edge and shrink the left to keep the window valid, instead of recomputing each subarray.',
    whenToUse: 'Longest/shortest/optimal contiguous subarray or substring under a constraint.',
    complexity: 'O(n) time (each index enters and leaves once), O(k) space.',
    realWorld: 'Rate limiting over a time window, moving averages, network throughput sampling.',
    interviewTip:
      'Distinguish fixed-size (slide by one) from variable-size (grow/shrink to maintain validity). State the invariant the window preserves.',
    pitfall:
      'Forgetting to shrink from the left when the window becomes invalid — or recomputing the window summary from scratch each step, which silently restores the O(n·k) cost.',
    tradeoff:
      'Brute force re-scans every subarray: O(n·k) or O(n²). The window reuses the previous computation, dropping it to O(n).',
  },
  sorting: {
    id: 'sorting',
    title: 'Sorting',
    idea: 'Impose order so later steps can assume it (binary search, two pointers, greedy). Comparison sorts bottom out at O(n log n).',
    whenToUse: 'As a preprocessing step, or when the problem is really "what order".',
    complexity: 'O(n log n) comparison sorts; O(n+k) for counting/radix on bounded keys.',
    realWorld: 'Leaderboards, query planners, deduplication, almost every "top-k" pipeline.',
    interviewTip:
      'Mention stability and in-place vs extra-space trade-offs; know that quicksort is in-place avg O(n log n) but O(n²) worst, mergesort is stable O(n log n) with O(n) space.',
  },
  dp: {
    id: 'dp',
    title: 'Dynamic programming',
    idea: 'Break into overlapping subproblems with optimal substructure; solve each once and reuse (memoize / fill a table) instead of re-deriving.',
    whenToUse:
      'Counting paths, optimal value over choices, edit/alignment, knapsack-style constraints.',
    complexity:
      'Usually O(states × transitions) time and O(states) space (often reducible by rolling rows).',
    realWorld:
      'Diff/merge tools, spell-check, sequence alignment in bioinformatics, resource allocation.',
    interviewTip:
      'Lead with the recurrence and base cases, then say "bottom-up fills the table in dependency order." Call out the rolling-array space optimization.',
    pitfall:
      "Wrong base cases or filling the table in an order where a cell's dependencies aren't ready yet. Also: applying DP without confirming overlapping subproblems (else it's just recursion).",
    tradeoff:
      'Naive recursion recomputes subproblems exponentially. DP memoizes each once: exponential → polynomial, trading time for O(states) memory.',
  },
  greedy: {
    id: 'greedy',
    title: 'Greedy',
    idea: 'Make the locally optimal choice at each step and never reconsider — correct only when a local optimum provably extends to a global one.',
    whenToUse: 'Interval scheduling, Huffman coding, MST, "exchange argument" problems.',
    complexity: 'Usually dominated by an initial sort: O(n log n).',
    realWorld:
      'CPU/job scheduling, network packet routing, file compression, change-making in real currencies.',
    interviewTip:
      'You must justify greed with an exchange argument ("swapping to the greedy choice never makes it worse"). Without that proof, interviewers assume it\'s wrong.',
    pitfall:
      'Assuming greedy is correct without proof — many problems look greedy but need DP (e.g. coin change with arbitrary denominations). Sorting by the wrong key is the other classic miss.',
    tradeoff:
      "Greedy is one pass after sorting (O(n log n)) vs DP's O(n·W) table — far cheaper, but only valid when a local optimum provably extends to global.",
  },
  backtracking: {
    id: 'backtracking',
    title: 'Backtracking',
    idea: "Build a candidate incrementally; the moment it can't lead to a solution, undo the last choice and try the next — pruning whole branches.",
    whenToUse:
      'Permutations/combinations/subsets, constraint placement (N-Queens, Sudoku), path enumeration.',
    complexity: 'Exponential in the worst case; pruning is what makes it tractable.',
    realWorld: 'Constraint solvers, regex engines, puzzle solvers, configuration search.',
    interviewTip:
      'Describe the choose → explore → un-choose skeleton and your pruning condition. The pruning is the interesting part, not the recursion.',
    pitfall:
      'Forgetting to undo the choice on the way back (mutating shared state), or pushing a reference to a mutable partial instead of a copy when recording a solution.',
    tradeoff:
      'Generating all candidates is exponential regardless; pruning dead branches early is what makes backtracking beat naive brute-force enumeration in practice.',
  },
  'union-find': {
    id: 'union-find',
    title: 'Union-Find (DSU)',
    idea: 'Track disjoint sets by parent pointers; union merges roots, find follows pointers to a root. Path compression + union by rank make it nearly O(1).',
    whenToUse:
      "Connectivity queries, Kruskal's MST, grouping/clustering, cycle detection in undirected graphs.",
    complexity: 'Near O(α(n)) per op — effectively constant.',
    realWorld:
      'Network connectivity, image segmentation, "are these accounts the same person" merges.',
    interviewTip:
      'Mention both optimizations together: path compression flattens trees, union by rank/size keeps them shallow.',
  },
  mst: {
    id: 'mst',
    title: 'Minimum spanning tree',
    idea: 'Connect every vertex at minimum total edge cost by repeatedly taking a safe light edge: Kruskal grows a forest, while Prim grows one connected frontier.',
    whenToUse:
      'Minimum-cost connectivity in undirected weighted graphs, network design, clustering, and infrastructure planning.',
    complexity: 'Kruskal O(E log E); Prim O((V + E) log V) with a binary heap.',
    realWorld:
      'Designing cable, road, power, and network backbones; approximating clusters by removing expensive tree edges.',
    interviewTip:
      'Name the cut property that makes the greedy choice safe, then choose Kruskal for an edge list or Prim for an adjacency graph.',
    pitfall:
      'A disconnected graph produces a minimum spanning forest, not one tree; verify that exactly V-1 edges were selected or every vertex was reached.',
    tradeoff:
      'Enumerating spanning trees is exponential. The cut property turns the search into a provably safe greedy sweep dominated by sorting or heap work.',
  },
  dijkstra: {
    id: 'dijkstra',
    title: "Dijkstra's shortest path",
    idea: 'Greedily settle the closest unsettled node, then relax its edges. A min-priority-queue always hands you the next-closest node.',
    whenToUse: 'Single-source shortest paths with non-negative weights.',
    complexity: 'O((V + E) log V) with a binary heap.',
    realWorld:
      'GPS routing, network latency routing (OSPF), game pathfinding (with A* as a heuristic extension).',
    interviewTip:
      'Stress the non-negative-weights requirement (use Bellman-Ford for negatives) and that a node is final once popped from the heap.',
  },
  'topological-sort': {
    id: 'topological-sort',
    title: 'Topological sort',
    idea: "Order a DAG so every edge points forward. Kahn's algorithm repeatedly outputs an in-degree-0 node; leftover nodes reveal a cycle.",
    whenToUse: 'Build/dependency ordering, course prerequisites, task scheduling.',
    complexity: 'O(V + E) time, O(V) space.',
    realWorld: 'Build systems (make/bazel), spreadsheet recalculation, package managers.',
    interviewTip:
      'Say a valid order exists iff the graph is a DAG; if fewer than V nodes come out, the remainder form a cycle.',
  },
  'cycle-detection': {
    id: 'cycle-detection',
    title: 'Cycle detection',
    idea: "In a directed graph, a back edge to a node still on the recursion stack (grey) is a cycle. In a list, fast/slow pointers meet iff there's a loop.",
    whenToUse: 'Deadlock detection, schedule validation, linked-list loops.',
    complexity: 'O(V + E) graph; O(n) time / O(1) space for Floyd on a list.',
    realWorld:
      'Detecting circular dependencies, deadlocks in lock graphs, corrupted linked structures.',
    interviewTip:
      "For lists, Floyd's tortoise-and-hare uses O(1) space — contrast it with a hash set of seen nodes (O(n) space).",
  },
  array: {
    id: 'array',
    title: 'Arrays',
    idea: 'An array is contiguous memory: indexing is O(1), but inserting or deleting in the middle shifts everything after it. Most array problems are about finding the single pass that replaces a nested scan.',
    whenToUse:
      'Order matters and you address elements by position — running totals, in-place rewrites, or scanning while remembering something.',
    complexity:
      'O(n) per sweep; O(1) indexed read/write; O(n) to insert or delete anywhere but the end.',
    realWorld: 'Ring buffers, image pixel rows, columnar database pages, audio sample frames.',
    interviewTip:
      'Ask two questions before coding: may I mutate the input, and is extra space allowed. Those answers pick the approach for you.',
    pitfall:
      'Removing elements while iterating forward skips entries — iterate backwards, or compact with a separate write index.',
    tradeoff:
      'The nested-loop version is O(n²). Almost every array problem collapses to O(n) by carrying state as you go: a running total, a seen-map, or a second pointer.',
  },
  string: {
    id: 'string',
    title: 'Strings',
    idea: 'A string is an array of characters with one twist: in most languages it is immutable, so every "edit" allocates. Build with a buffer, compare with indexes.',
    whenToUse:
      'Anagrams, palindromes, parsing, substring search, encoding/decoding, character-frequency questions.',
    complexity:
      'O(n) per scan; O(n) space for a builder, or O(1) for a fixed 26/128-slot count array.',
    realWorld: 'Log parsing, tokenizers and compilers, search indexing, URL and protocol encoders.',
    interviewTip:
      'Pin the alphabet up front — "lowercase ASCII" turns the frequency map into a fixed 26-slot array and the space from O(k) into O(1).',
    pitfall:
      'Concatenating inside a loop is O(n²) in immutable-string languages. And code points are not bytes: length and reversal are not character operations for Unicode.',
    tradeoff:
      'Comparing every substring is O(n²) or worse. A frequency map, a rolling hash, or two pointers usually gets it to O(n).',
  },
  math: {
    id: 'math',
    title: 'Math and number tricks',
    idea: 'Replace iteration with an identity. Digit peeling (n % 10, n / 10), parity, GCD, modular arithmetic and closed-form sums turn a loop into a formula.',
    whenToUse:
      'Digit manipulation, base conversion, primality, combinatorics, overflow-safe arithmetic, "solve it without converting to a string".',
    complexity: 'Often O(log n) in the value — one step per digit or bit — and sometimes O(1).',
    realWorld:
      'Checksums and hashing, cryptography, financial rounding, random sampling, coordinate geometry.',
    interviewTip:
      'State the overflow bound before you multiply ("compare against MAX/10 first"). Interviewers grade the edge cases here, not the algebra.',
    pitfall:
      'Integer division truncates toward zero in some languages and toward negative infinity in others, and % can return a negative result — normalize before using it as an index.',
  },
  design: {
    id: 'design',
    title: 'Data-structure design',
    idea: 'Pick structures per operation: every required call gets a structure that makes it O(1), and the real work is keeping those structures in sync on every mutation.',
    whenToUse:
      '"Implement X" problems — caches, rate limiters, iterators, leaderboards, versioned stores, tokenizers.',
    complexity: 'Aim for O(1) amortized per operation; state the memory you spend to buy it.',
    realWorld:
      'LRU/LFU caches in databases and CDNs, session stores, feature-flag registries, message queues.',
    interviewTip:
      'Recite the API and its target complexity first, then justify each field of your struct by the operation it serves. Combining two structures (hash map + doubly linked list, two heaps) is usually the answer.',
    pitfall:
      'Letting the structures drift apart — every insert, touch and delete must update all of them. Deletion is where these interviews are lost.',
    tradeoff:
      'One list or one map makes a single operation O(1) and the other O(n). Paying for a second index buys O(1) on both.',
  },
  graph: {
    id: 'graph',
    title: 'Graphs',
    idea: 'Model the problem as nodes and edges, then reach for a standard traversal. Half the work is the representation: adjacency list, edge list, or an implicit graph whose neighbors are computed on demand.',
    whenToUse:
      'Connectivity, reachability, shortest paths, dependency order, clustering, "can I get from here to there".',
    complexity: 'O(V + E) for traversals on an adjacency list; O(V²) on an adjacency matrix.',
    realWorld:
      'Social networks, package dependency resolvers, routing tables, knowledge graphs, build systems.',
    interviewTip:
      'Answer three questions out loud — directed or undirected, weighted or unweighted, cyclic or acyclic. They pick BFS, Dijkstra or topological sort for you.',
    pitfall:
      'Omitting the visited set (infinite loops on cycles), or marking visited on pop instead of on push, which lets the same node enter the queue many times.',
  },
  grid: {
    id: 'grid',
    title: 'Grids and matrices',
    idea: 'A grid is an implicit graph: each cell is a node whose neighbors are the in-bounds cells one step away, so BFS, DFS and DP all work without building an adjacency list.',
    whenToUse:
      'Islands and regions, flood fill, shortest path through a maze, path counting, in-place matrix rewrites.',
    complexity: 'O(rows × cols) for a full sweep, and the same for space in the worst case.',
    realWorld:
      'Image segmentation and paint-bucket tools, game maps and pathfinding, spreadsheet ranges, terrain analysis.',
    interviewTip:
      'Declare the four direction vectors once and one in-bounds helper, then say whether diagonals count. Clean neighbor iteration is most of the grade.',
    pitfall:
      'Bounds-checking after indexing instead of before, and mixing (row, col) with (x, y) — pick one convention and name the variables for it.',
    tradeoff:
      "A separate visited matrix costs O(rows × cols) space; marking the input in place is free but destroys the caller's data. Say which you chose and why.",
  },
  stack: {
    id: 'stack',
    title: 'Stack and monotonic stack',
    idea: 'Last in, first out: a stack remembers the most recent unresolved thing. A monotonic stack goes further, keeping its contents ordered so every pop answers "the next greater/smaller element".',
    whenToUse:
      'Bracket matching, expression evaluation, undo, iterative DFS, next-greater-element and histogram span problems.',
    complexity:
      'O(n) total for a monotonic sweep, because each element is pushed and popped at most once; O(1) push/pop.',
    realWorld:
      'Language parsers and calculators, the call stack itself, editor undo, browser back navigation.',
    interviewTip:
      'For a monotonic stack, say the invariant ("the stack holds indexes with strictly decreasing values") and what a pop means. That sentence is the whole solution.',
    pitfall:
      'Popping an empty stack, and forgetting to drain what remains after the loop — the leftovers are the unmatched or unbounded cases.',
    tradeoff:
      'Re-scanning left or right for every element is O(n²). A monotonic stack amortizes it to O(n) by touching each element twice.',
  },
  queue: {
    id: 'queue',
    title: 'Queue and deque',
    idea: 'First in, first out: a queue processes work in arrival order. A deque adds O(1) removal from both ends, which is what makes sliding-window maxima possible.',
    whenToUse:
      'BFS frontiers, level-order traversal, streaming windows, producer/consumer buffering, fair scheduling.',
    complexity: 'O(n) for a sweep that enqueues each element once; O(1) enqueue and dequeue.',
    realWorld: 'Job and message queues, request buffering, print spoolers, network packet queues.',
    interviewTip:
      'For level-order work, snapshot the queue length at the start of each round — that single line is what separates "this level" from "everything queued".',
    pitfall:
      'Using a plain array and shifting from the front is O(n) per dequeue in most languages, quietly turning an O(n) sweep into O(n²).',
  },
  'linked-list': {
    id: 'linked-list',
    title: 'Linked lists',
    idea: 'Nodes only know their successor, so everything is pointer surgery: a dummy head removes the special case for the front, and fast/slow pointers find the middle or a cycle in one pass.',
    whenToUse:
      'Reversal, merging, cycle detection, removing the k-th node from the end, in-place reordering with O(1) space.',
    complexity: 'O(n) to traverse; O(1) extra space when you rewire instead of copying.',
    realWorld: 'LRU cache recency chains, free-list allocators, undo chains, adjacency lists.',
    interviewTip:
      'Draw three nodes and the pointers before and after the operation, and say "dummy head" out loud — it is the standard way to avoid branching on the head.',
    pitfall:
      'Losing the tail by overwriting next before saving it, and off-by-one fast/slow advancement — `fast && fast.next` is the loop guard you want.',
    tradeoff:
      'Copying into an array makes indexing trivial at O(n) extra space. Pointer rewiring stays O(1), and that is usually what is being asked.',
  },
  tree: {
    id: 'tree',
    title: 'Trees',
    idea: 'A tree is an acyclic graph with one parent per node, so recursion is the natural loop: solve the children, then combine. Choosing the traversal order (pre/in/post/level) is the whole design decision.',
    whenToUse:
      'Any hierarchy — BST search, subtree aggregates, depth and diameter, ancestors, serialization.',
    complexity:
      'O(n) to visit every node; O(h) space for recursion, where h is O(log n) balanced and O(n) skewed.',
    realWorld:
      'Filesystem directories, the DOM and UI trees, database B-trees, JSON and AST parsing, org charts.',
    interviewTip:
      'Say the traversal and what each recursive call returns before writing code ("post-order, returns the height of this subtree"). The return value is the algorithm.',
    pitfall:
      'Assuming the tree is balanced — recursion depth is O(n) on a skewed tree — or that in-order on a non-BST comes out sorted.',
    tradeoff:
      'Recursion is short but spends the call stack; an explicit stack or a level-order queue costs the same O(n) while giving you control over memory and early exit.',
  },
  'hash-map': {
    id: 'hash-map',
    title: 'Hash map',
    idea: 'Trade memory for time: store what you have already seen, keyed by the thing you will later look up, so "have I seen this?" becomes O(1) instead of a rescan.',
    whenToUse:
      'Complements and pair sums, frequency counts, grouping by a signature, dedup, index lookup, memo tables.',
    complexity:
      'O(n) for a single pass that remembers what it has seen; O(1) average insert and lookup (O(n) worst case under adversarial collisions), O(n) space.',
    realWorld:
      'Database indexes, DNS and route caches, compiler symbol tables, deduplication pipelines.',
    interviewTip:
      'Say in one sentence what the key and the value mean ("value → its index"). Choosing the key is the insight; everything after it is bookkeeping.',
    pitfall:
      'Inserting before you check, when an element may not pair with itself — the classic two-sum bug. Also: mutable objects make unstable keys.',
    tradeoff:
      'The nested-loop version is O(n²) time and O(1) space. The map makes it O(n) time and O(n) space — name the swap out loud.',
  },
  heap: {
    id: 'heap',
    title: 'Heap / priority queue',
    idea: 'A binary heap maintains only a partial order — the extreme element is always at the root — so you get the min or max in O(1) and restore the invariant in O(log n), far cheaper than a full sort.',
    whenToUse:
      'Top-k, streaming medians, k-way merges, scheduling by priority, Dijkstra and Prim frontiers.',
    complexity:
      'O(n log k) to keep the best k of n items; O(log n) push/pop, O(1) peek, O(n) to heapify an existing array.',
    realWorld: 'OS run queues, event-loop timers, router priority queues, leaderboard top-N.',
    interviewTip:
      'For top-k, keep a min-heap of size k rather than a max-heap of size n: O(n log k) time and O(k) space. Saying why earns the point.',
    pitfall:
      'A heap is not sorted — iterating its backing array does not yield sorted order, and only the root is guaranteed to be extreme.',
    tradeoff:
      'Sorting everything is O(n log n) time and O(n) space. A size-k heap answers top-k in O(n log k) and never holds more than k items.',
  },
  trie: {
    id: 'trie',
    title: 'Trie (prefix tree)',
    idea: 'Push the shared prefix into the structure: each edge is one character, so a lookup costs the length of the word rather than the size of the dictionary.',
    whenToUse:
      'Autocomplete, prefix counting, dictionary-guided word search, longest common prefix, IP routing tables.',
    complexity:
      'O(L) insert/search/prefix-check for a word of length L; O(total characters × alphabet) space.',
    realWorld:
      'Search suggestions, spell checkers, router longest-prefix matching, contact and command lookup.',
    interviewTip:
      'Distinguish "a node exists here" from "a word ends here" — the terminal flag is exactly what makes search different from startsWith.',
    pitfall:
      'Omitting the end-of-word flag, so "app" matches when only "apple" was inserted; and hard-coding 26 children when the alphabet is not lowercase-only.',
    tradeoff:
      'A hash set also answers exact lookups in O(L), but cannot answer prefix queries without scanning every key. That is what the trie buys.',
  },
  intervals: {
    id: 'intervals',
    title: 'Intervals',
    idea: 'Sort by start — or sweep the endpoints as +1/-1 events — and one left-to-right pass is enough, because once sorted only the previous interval can overlap the next.',
    whenToUse:
      'Merging, inserting, counting overlaps, meeting-room capacity, free/busy calendars, coverage.',
    complexity: 'O(n log n) for the sort, then O(n) for the sweep; O(n) output space.',
    realWorld:
      'Calendar scheduling, resource booking, CPU and VM allocation, genome range annotation, log time-window queries.',
    interviewTip:
      'Ask whether touching endpoints ([1,2] and [2,3]) count as overlapping, then encode the answer as `<` vs `<=` in exactly one comparison.',
    pitfall:
      'Sorting by the wrong endpoint: merging wants start order, while "maximum non-overlapping" wants end order.',
    tradeoff:
      'Comparing all pairs is O(n²). Sorting first makes overlap a purely local property, so a single pass decides it.',
  },
  'prefix-sum': {
    id: 'prefix-sum',
    title: 'Prefix sums',
    idea: 'Precompute cumulative totals once so any range sum becomes a single subtraction: sum(i..j) = prefix[j+1] - prefix[i].',
    whenToUse:
      'Repeated range queries, subarrays summing to k, 2D submatrix sums, difference arrays for range updates.',
    complexity:
      'O(n) preprocessing, O(1) per query, O(n) extra space (O(1) if you rewrite in place).',
    realWorld:
      'Time-series rollups, analytics dashboards, integral images in vision, billing-period totals.',
    interviewTip:
      'Pair prefix sums with a map of "prefix value → earliest index" to answer "subarray summing to k" in one pass — that combination is the point of most of these problems.',
    pitfall:
      'Off-by-one on the leading zero: define prefix[0] = 0 so ranges that start at index 0 need no special case.',
    tradeoff:
      'Recomputing each range is O(n) per query. One O(n) precomputation makes every later query O(1).',
  },
  'bit-manipulation': {
    id: 'bit-manipulation',
    title: 'Bit manipulation',
    idea: 'Treat an integer as a fixed-width array of flags: AND masks, OR sets, XOR toggles and cancels duplicates, and x & (x-1) clears the lowest set bit.',
    whenToUse:
      'Subset enumeration, dedup by XOR, membership sets over a small alphabet, bitmask DP, parity and power-of-two checks.',
    complexity:
      'O(1) per operation; O(2^n) to enumerate all subsets of n items, but with an O(1) state instead of a set.',
    realWorld:
      'Permission and feature flags, network masks, Bloom filters, chess and game engines, compression.',
    interviewTip:
      'Name the trick — "XOR cancels pairs", "x & -x isolates the lowest set bit" — and state the word width you are assuming.',
    pitfall:
      'Shifting by at least the word width is undefined or wraps, and right shift on a negative number is arithmetic (sign-extending) in most languages.',
  },
  recursion: {
    id: 'recursion',
    title: 'Recursion',
    idea: 'Solve a strictly smaller instance and assume it works. A base case stops the descent; the correctness argument is induction, not tracing the stack by hand.',
    whenToUse:
      'Trees and nested structures, divide and conquer, backtracking, anything defined in terms of itself.',
    complexity:
      'Time follows the recurrence — draw the call tree; space is O(depth) for the stack.',
    realWorld: 'Directory walks, JSON and AST traversal, parsers, layout and fractal algorithms.',
    interviewTip:
      'State the function contract in one sentence ("returns the height of the subtree rooted here") before writing it. Then the body is three lines.',
    pitfall:
      'A base case that never triggers (stack overflow), or recomputing the same subproblem exponentially — the second is your cue to memoize and call it DP.',
  },
  'divide-and-conquer': {
    id: 'divide-and-conquer',
    title: 'Divide and conquer',
    idea: 'Split into independent halves, solve each recursively, and spend linear work merging. The merge step is where the algorithm actually lives.',
    whenToUse:
      'Merge sort and quicksort, closest pair, counting inversions, majority element, "combine two halves" tree problems.',
    complexity:
      'O(n log n) for the classic T(n) = 2T(n/2) + O(n) recurrence; O(log n) stack plus whatever the merge needs.',
    realWorld:
      'Parallel and MapReduce pipelines, FFT, large-integer multiplication, distributed aggregation.',
    interviewTip:
      'Write the recurrence down and apply the master theorem out loud — interviewers want the complexity justified, not guessed.',
    pitfall:
      'Assuming the halves are independent when they are not: any answer that straddles the split has to be handled explicitly in the merge.',
    tradeoff:
      'Brute force is O(n²) because it compares across the whole input. Splitting makes most of those comparisons unnecessary; only the boundary needs linear work.',
  },
  simulation: {
    id: 'simulation',
    title: 'Simulation',
    idea: 'There is no trick — model the state exactly as described and step it forward. The skill is choosing a representation that makes each step cheap and the edge cases obvious.',
    whenToUse:
      'Robot and cursor movement, life-style cell updates, spiral traversal, protocol parsing, "follow these rules" problems.',
    complexity:
      'O(steps × cost per step) — usually O(n) or O(rows × cols); space is the state itself.',
    realWorld:
      'Game loops, hardware and network emulators, order-matching engines, physics stepping.',
    interviewTip:
      'List the rules and the termination condition before coding, then map each rule to one branch. Restating the spec back is part of the grade.',
    pitfall:
      'Mutating the state while reading it in the same pass — snapshot, or write into a second buffer, whenever a step depends on the previous state.',
  },
  database: {
    id: 'database',
    title: 'Relational queries',
    idea: 'Think in sets, not loops: filter, then group, then join. You express intent and the engine picks the execution order, so the leverage is in the indexes and the join type.',
    whenToUse:
      'Reporting and aggregation questions, deduplication, top-N-per-group, joining related entities.',
    complexity:
      'Index lookup O(log n); full scan O(n); hash join O(n + m). Grouping costs a sort or a hash pass.',
    realWorld: 'Analytics dashboards, billing and reconciliation reports, admin search screens.',
    interviewTip:
      'Say which column you would index and why, and be explicit about the join type — an inner join silently dropping rows is the bug interviewers look for.',
    pitfall:
      'NULL is not equal to anything, including itself, so a where clause and an aggregate can disagree about the same rows. Use `is null` and choose count(column) vs count(*) deliberately.',
  },
};

/**
 * Tag vocabulary → card id. The catalog's tag ids (backend/db/seeds/content_seed.sql `public.tags`)
 * were authored independently of the card ids, so an exact-match lookup left most of
 * the library with no pattern card, no cheat sheet and a one-line hint ladder.
 */
const PATTERN_TAG_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  'dynamic-programming': 'dp',
  memoization: 'dp',
  'breadth-first-search': 'bfs',
  'depth-first-search': 'dfs',
  coloring: '2-coloring',
  bipartite: '2-coloring',
  'hash-table': 'hash-map',
  hashmap: 'hash-map',
  'priority-queue': 'heap',
  'min-heap': 'heap',
  'max-heap': 'heap',
  bitmask: 'bit-manipulation',
  bits: 'bit-manipulation',
  quickselect: 'sorting',
  // All-pairs shortest paths still reads as "shortest path" to a stuck learner.
  'floyd-warshall': 'dijkstra',
  'shortest-path': 'dijkstra',
  // Tarjan's SCC/bridge algorithms are DFS with low-link bookkeeping.
  tarjan: 'dfs',
  'disjoint-set': 'union-find',
  dsu: 'union-find',
  matrix: 'grid',
  interval: 'intervals',
  graphs: 'graph',
  strings: 'string',
  arrays: 'array',
  trees: 'tree',
  'binary-tree': 'tree',
  bst: 'tree',
  'linked-lists': 'linked-list',
  linkedlist: 'linked-list',
  'two-pointer': 'two-pointers',
  'topological-order': 'topological-sort',
  deque: 'queue',
  'monotonic-stack': 'stack',
  'prefix-sums': 'prefix-sum',
  'divide-conquer': 'divide-and-conquer',
  // The SQL problems tag the clause they drill; one relational card covers all.
  sql: 'database',
  joins: 'database',
  'anti-join': 'database',
  aggregation: 'database',
  subquery: 'database',
  cte: 'database',
  'recursive-cte': 'database',
  'window-functions': 'database',
});

/**
 * Topic cards say where a problem lives; technique cards say how to crack it. Both
 * are worth showing, but the technique is the better lead everywhere a single card
 * is picked — the header chip, the complexity answer and the design board's guide
 * all read index 0 — so topic cards sort to the back of `patternsForTags`.
 */
const TOPIC_CARD_IDS: ReadonlySet<string> = new Set([
  'array',
  'string',
  'math',
  'design',
  'graph',
  'grid',
  'stack',
  'queue',
  'linked-list',
  'tree',
  'hash-map',
  'heap',
  'trie',
  'simulation',
  'database',
]);

export const ALL_PATTERN_CARDS: readonly Readonly<PatternCard>[] = Object.freeze(
  Object.values(PATTERNS),
);

function normalizePatternTag(tag: string): string {
  return tag.trim().toLowerCase();
}

// Keyed by a Map so a tag that collides with an Object prototype member
// ("constructor", "toString") resolves to nothing rather than to a function.
const ALIAS_TARGET_BY_TAG = new Map(Object.entries(PATTERN_TAG_ALIASES));

/** Normalize, then fold synonyms onto the card id that actually exists. */
function resolvePatternTag(tag: string): string {
  const key = normalizePatternTag(tag);
  return ALIAS_TARGET_BY_TAG.get(key) ?? key;
}

const ALL_PATTERNS_BY_ID = new Map(
  Object.entries(PATTERNS).map(([id, card]) => [normalizePatternTag(id), card]),
);

function patternLookup(
  runtime: AppRuntime = currentAppRuntime(),
): ReadonlyMap<string, PatternCard> {
  return getLivePatternsById(runtime) ?? ALL_PATTERNS_BY_ID;
}

export function patternsForTags(
  tags: readonly string[],
  runtime: AppRuntime = currentAppRuntime(),
): PatternCard[] {
  const seen = new Set<string>();
  const techniques: PatternCard[] = [];
  const topics: PatternCard[] = [];
  const lookup = patternLookup(runtime);
  for (const t of tags) {
    const key = resolvePatternTag(t);
    const card = lookup.get(key);
    if (!card || seen.has(card.id)) continue;
    seen.add(card.id);
    (TOPIC_CARD_IDS.has(card.id) ? topics : techniques).push(card);
  }
  return [...techniques, ...topics];
}

export function getPatternCard(
  patternId: string | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): PatternCard | undefined {
  if (!patternId) return undefined;
  const key = resolvePatternTag(patternId);
  return patternLookup(runtime).get(key);
}
