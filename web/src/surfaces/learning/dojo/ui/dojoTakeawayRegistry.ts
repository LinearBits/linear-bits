import type { DojoInterviewTakeawayData } from './DojoInterviewTakeaway';
import { getDojoGame } from '@/content/dojo/dojoRegistry';

const DOJO_TAKEAWAY_BY_GAME_ID: Readonly<Record<string, DojoInterviewTakeawayData>> = {
  'design-lab': {
    patternTitle: 'Amount of New Area Painted Each Day',
    concept: 'Jump Array',
    invariant: 'A painted unit links to a later candidate, and only a fresh unit adds area today.',
    timeComplexity: 'O((n + C) log C)',
    spaceComplexity: 'O(C)',
    interviewScript:
      'I scan each half-open paint interval. A fresh unit gets painted and counted once; an old unit follows its jump link, which I compress toward the current right edge. The daily count includes only previously unpainted units.',
    pitfall: 'Counting an old painted unit again or jumping past a fresh unit.',
  },
  'binary-search': {
    patternTitle: 'Binary Search (Bisect)',
    concept: 'Divide & Conquer on Sorted Arrays',
    invariant:
      'The target element is guaranteed to lie in [lo, hi]. Every probe compares mid and halves the remaining candidate space.',
    timeComplexity: 'O(log N)',
    spaceComplexity: 'O(1)',
    interviewScript:
      'Because the array is sorted, comparing target with mid tells us unconditionally which half cannot contain the answer. I will keep a strict [lo, hi] invariant with mid = lo + (hi - lo) / 2 to prevent overflow.',
    pitfall:
      'Off-by-one errors on loop condition (lo <= hi vs lo < hi) and boundary updates (hi = mid - 1 vs hi = mid).',
  },
  'two-pointers': {
    patternTitle: 'Two Pointers (Pincer)',
    concept: 'Monotonic Inward Squeeze',
    invariant:
      'Elements outside [left, right] are already proven not to pair up for the target sum. Moving a pointer never eliminates a valid solution.',
    timeComplexity: 'O(N)',
    spaceComplexity: 'O(1)',
    interviewScript:
      'The array is sorted. If sum(left, right) is too small, no element can pair with left to reach the target, so left must advance. Conversely, if too large, right must retreat.',
    pitfall: 'Applying two-pointers to unsorted data without sorting first.',
  },
  'sliding-window': {
    patternTitle: 'Sliding Window (Window Shopper)',
    concept: 'Contiguous Subarray Optimization',
    invariant:
      'The window [left, right] expands rightwards until constraint is broken, then shrinks leftwards until validity is restored.',
    timeComplexity: 'O(N)',
    spaceComplexity: 'O(K) or O(1)',
    interviewScript:
      'Instead of recalculating every contiguous slice in O(N^2), each element enters the window once through right and leaves once through left, bounding total operations to 2N.',
    pitfall:
      'Shrinking the left pointer using an if-statement instead of a while-loop when multiple shrinks are required.',
  },
  'mono-stack': {
    patternTitle: 'Monotonic Stack (Skyline)',
    concept: 'Nearest Smaller / Greater Element',
    invariant:
      'Stack elements maintain strict monotonicity. Pushing an element pops everything that violates the order, instantly resolving their nearest bounds.',
    timeComplexity: 'O(N)',
    spaceComplexity: 'O(N)',
    interviewScript:
      'Every item is pushed onto the stack exactly once and popped at most once. The popped item has found its nearest smaller/greater neighbor on the right (the incoming item) and left (the new top).',
    pitfall:
      'Mismatching strict vs non-strict inequality (<= vs <) leading to duplicates or wrong bounds.',
  },
  toposort: {
    patternTitle: 'Topological Sort (Kahn’s Algorithm)',
    concept: 'DAG Dependency Resolution',
    invariant:
      'A node can only be scheduled once all prerequisite dependencies (in-degree == 0) have been satisfied.',
    timeComplexity: 'O(V + E)',
    spaceComplexity: 'O(V)',
    interviewScript:
      'We compute in-degrees for all vertices. Vertices with 0 in-degree are pushed into our processing queue. As each is popped, we decrement neighbor in-degrees, queuing new 0s. If the output length is less than V, a cycle exists.',
    pitfall:
      'Failing to detect directed cycles when the processed count is less than graph vertices.',
  },
  backtrack: {
    patternTitle: 'Backtracking (Queens Court)',
    concept: 'Depth-First State Space Search',
    invariant:
      'At each decision step, validate constraints. If invalid, prune the entire branch immediately and undo state (backtrack).',
    timeComplexity: 'O(N!) or O(K^N)',
    spaceComplexity: 'O(N) recursion stack',
    interviewScript:
      'We explore paths depth-first. Before recursing to row r+1, we place a queen and mark attacked columns/diagonals. Upon returning, we restore state to allow other candidate paths to be evaluated.',
    pitfall:
      'Forgetting to undo state changes (unmarking visited sets or pop from path array) after returning from recursive calls.',
  },
  'bfs-flood': {
    patternTitle: 'Breadth-First Search (Flood Gate)',
    concept: 'Shortest Path in Unweighted Grids/Graphs',
    invariant:
      'A FIFO queue explores states in concentric distance rings: all nodes at distance d are visited before any node at distance d+1.',
    timeComplexity: 'O(V + E) or O(R * C)',
    spaceComplexity: 'O(V)',
    interviewScript:
      'Because edge weights are uniform, the first time we pop a target node from the queue, we have reached it via the fewest possible moves. We mark visited immediately upon enqueueing to avoid redundant cycles.',
    pitfall:
      'Marking a node visited when it is popped from the queue rather than when it is pushed, causing exponential duplicate enqueues.',
  },
  heap: {
    patternTitle: 'Priority Queue / Heaps (Top of the Heap)',
    concept: 'Dynamic Extremum Tracking / Top-K',
    invariant:
      'A min-heap of size K holds the K largest elements seen so far; the root is always the boundary threshold.',
    timeComplexity: 'O(N log K)',
    spaceComplexity: 'O(K)',
    interviewScript:
      'To find the K-th largest stream elements, maintain a min-heap bounded at size K. When the heap exceeds K, pop the smallest. At the end, the root is the K-th largest, avoiding an expensive O(N log N) full sort.',
    pitfall:
      'Using a max-heap for finding the K largest (which takes O(N log N) space/time) instead of a min-heap of size K.',
  },
  'dp-coins': {
    patternTitle: 'Dynamic Programming (Coin Forge)',
    concept: 'Optimal Substructure & Overlapping Subproblems',
    invariant:
      'dp[amount] stores the minimum coins to make amount, built from dp[amount - coin] + 1.',
    timeComplexity: 'O(amount * coins)',
    spaceComplexity: 'O(amount)',
    interviewScript:
      'The optimal coin choice for amount X depends only on the optimal solutions to subproblems X - coin_i. We tabulate bottom-up from 0 to target, initializing with infinity.',
    pitfall:
      'Initializing the DP array with 0 instead of infinity (or amount + 1), causing false 0-cost paths.',
  },
  'union-find': {
    patternTitle: 'Disjoint Set Union (Bridge Builder)',
    concept: 'Dynamic Connectivity & Cycle Detection',
    invariant:
      'Two nodes belong to the same component if and only if their find(x) == find(y). Merging unions their root pointers.',
    timeComplexity: 'O(α(N)) amortized nearly O(1)',
    spaceComplexity: 'O(N)',
    interviewScript:
      'We track connected components using a parent array with path compression and union-by-rank. When processing an edge (u, v), if find(u) == find(v), this edge closes a cycle; otherwise we union them.',
    pitfall:
      'Omitting path compression in find(), which degrades runtime from nearly O(1) to O(N).',
  },
  'pulse-wave': {
    patternTitle: 'Kadane’s Algorithm (Pulse Wave)',
    concept: 'Maximum Subarray / Dynamic Programming Reset',
    invariant:
      'currMax = max(x, currMax + x). If the prefix sum drops below 0, it can never contribute positively to future elements; reset the subarray start at the current element.',
    timeComplexity: 'O(N)',
    spaceComplexity: 'O(1)',
    interviewScript:
      'We walk through the array once keeping running sum currMax. At each step, we decide whether to extend the current subarray or abandon it and start fresh at x. We track globalMax along the way in O(N) time and O(1) auxiliary space.',
    pitfall:
      'Initializing globalMax to 0 instead of -Infinity (or nums[0]), which breaks arrays consisting entirely of negative numbers.',
  },
  'orbit-chase': {
    patternTitle: 'Floyd’s Cycle Detection (Orbit Chase)',
    concept: 'Two Pointers (Tortoise & Hare)',
    invariant:
      'Fast pointer moves at 2x speed while slow moves at 1x. If a cycle exists, the distance between them decreases by 1 on every step inside the loop until they collide.',
    timeComplexity: 'O(N)',
    spaceComplexity: 'O(1)',
    interviewScript:
      'Phase 1: Slow steps 1 node, fast steps 2. If fast or fast.next reaches null, no cycle exists. If they meet, a cycle is proven. Phase 2 (Cycle Entry): Reset slow to head; advance both 1 step at a time. The mathematical meeting point is the exact cycle entry node.',
    pitfall:
      'Dereferencing fast.next.next without verifying that both fast and fast.next are non-null.',
  },
  'fenwick-loom': {
    patternTitle: 'Binary Indexed Tree / Fenwick Tree (Fenwick Loom)',
    concept: 'Point Update & Prefix Sum Queries via LSB (i & -i)',
    invariant:
      'Each index i in tree[] covers the range (i - LSB(i), i]. Queries accumulate by subtracting LSB (i -= i & -i); updates propagate upwards by adding LSB (i += i & -i).',
    timeComplexity: 'O(log N) per query and update',
    spaceComplexity: 'O(N)',
    interviewScript:
      'A Fenwick tree provides dynamic prefix sums and point updates in O(log N). Using two’s-complement lowbit extraction i & (-i), query moves down binary trees towards 0 while update ascends to N. Range sum [L, R] is simply query(R) - query(L - 1).',
    pitfall:
      'Index 0: Fenwick trees are 1-indexed because 0 & (-0) == 0 leads to an infinite loop.',
  },
  'hash-needle': {
    patternTitle: 'Rabin-Karp Rolling Hash (Hash Needle)',
    concept: 'Substring Matching via Rolling Polynomial Hash',
    invariant:
      'Sliding the window removes the leftmost character (scaled by base^(M-1)) and adds the incoming character in O(1) modular arithmetic: H_new = (H_old - lead * base^(M-1)) * base + trail mod MOD.',
    timeComplexity: 'O(N + M) average, O(N * M) worst-case on collisions',
    spaceComplexity: 'O(1)',
    interviewScript:
      'We compute the rolling polynomial hash of the needle and the first M characters of the haystack. At each step, if hash values match, we do a character-by-character check to avoid spurious collisions. Then we roll the hash in O(1).',
    pitfall:
      'Negative modulo results in languages like C++/JavaScript when subtracting the old leading character: remember to do (val % MOD + MOD) % MOD.',
  },
  'star-scout': {
    patternTitle: 'A* Heuristic Search (Star Scout)',
    concept: 'Informed Best-First Search with Admissible Heuristic',
    invariant:
      'Nodes are prioritized by total estimated cost f(n) = g(n) + h(n), where g is exact distance from start and h is an admissible (never overestimating) heuristic to goal.',
    timeComplexity: 'O((V + E) log V)',
    spaceComplexity: 'O(V)',
    interviewScript:
      'A* generalizes Dijkstra’s algorithm by adding an admissible heuristic h(n) (e.g. Manhattan distance on grids). Because h is admissible (never overestimates the true remaining distance), the first time the goal node is popped from the priority queue, its path is guaranteed to be optimal.',
    pitfall:
      'Using an inadmissible heuristic (overestimating true distance), which breaks the optimality guarantee.',
  },
};

export function getDojoTakeaway(gameId: string): DojoInterviewTakeawayData {
  if (DOJO_TAKEAWAY_BY_GAME_ID[gameId]) {
    return DOJO_TAKEAWAY_BY_GAME_ID[gameId]!;
  }
  const game = getDojoGame(gameId);
  return {
    patternTitle: game?.title ?? 'Algorithm Pattern',
    concept: game?.concept ?? 'Deliberate Practice',
    invariant: `Maintain the fundamental pattern invariant: ${game?.tagline ?? 'optimal transitions at every step'}.`,
    timeComplexity: 'O(N) to O(N log N)',
    spaceComplexity: 'O(1) to O(N)',
    interviewScript: `In an interview, clearly declare: "This problem exhibits the ${game?.concept ?? 'pattern'} structure. By preserving the key invariant at each step, we achieve optimal runtime without redundant recomputations."`,
    pitfall:
      'Violating boundary constraints or edge cases (empty input, single element, negative values).',
  };
}
