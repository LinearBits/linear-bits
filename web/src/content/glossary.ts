/**
 * Glossary of terms (#65) surfaced in the Glossary panel. `tags` link a term to
 * the patterns/structures it relates to so the panel can highlight the ones
 * relevant to the current problem. They are matched exactly against problem
 * tags, so they must be seeded tag ids (`dynamic-programming`, not `dp`);
 * glossary.test.ts checks them against backend/db/seeds/content_seed.sql.
 */
export interface GlossaryTerm {
  term: string;
  def: string;
  tags?: string[];
}

export const GLOSSARY: GlossaryTerm[] = [
  {
    term: 'Invariant',
    def: 'A condition the algorithm keeps true at every step; the proof of correctness usually shows the invariant holds, then what it implies when the loop ends.',
  },
  {
    term: 'Amortized cost',
    def: 'Average cost per operation over a worst-case sequence — e.g. dynamic-array push is O(1) amortized despite occasional O(n) resizes.',
  },
  {
    term: 'In-degree',
    def: 'The number of edges pointing INTO a node in a directed graph. A node with in-degree 0 has no remaining prerequisites.',
    tags: ['topological-sort', 'graph'],
  },
  {
    term: 'Back edge',
    def: 'In a DFS, an edge to an ancestor still on the recursion stack (a grey node). A back edge in a directed graph proves a cycle.',
    tags: ['dfs', 'topological-sort'],
  },
  {
    term: 'Bipartite',
    def: 'A graph whose nodes split into two sets with every edge crossing between them. Equivalent to "no odd-length cycle".',
    tags: ['coloring', 'graph', 'bfs'],
  },
  {
    term: 'Pivot',
    def: 'The element a partition step arranges others around (quicksort) — smaller to the left, larger to the right.',
    tags: ['sorting'],
  },
  {
    term: 'Partition',
    def: 'Rearranging a range so a pivot lands in its final sorted position with smaller/larger elements on each side.',
    tags: ['sorting'],
  },
  {
    term: 'Heap property',
    def: 'Every parent is ≤ (min-heap) or ≥ (max-heap) its children, so the extreme element is always at the root.',
    tags: ['heap', 'priority-queue'],
  },
  {
    term: 'Sift up / sift down',
    def: 'Restoring the heap property after an insert (bubble a value up) or an extract (push the new root down past its smaller child).',
    tags: ['heap'],
  },
  {
    term: 'Memoization',
    def: 'Caching subproblem results so each is computed once — top-down dynamic programming.',
    tags: ['dynamic-programming'],
  },
  {
    term: 'Optimal substructure',
    def: 'A problem whose optimal solution is built from optimal solutions of its subproblems — the precondition for DP and greedy.',
    tags: ['dynamic-programming', 'greedy'],
  },
  {
    term: 'Relaxation',
    def: 'Trying to improve a tentative distance via an edge: if dist[u] + w(u,v) < dist[v], update dist[v]. The core of shortest-path algorithms.',
    tags: ['dijkstra', 'floyd-warshall'],
  },
  {
    term: 'Spanning tree',
    def: 'A subset of edges connecting all nodes with no cycle. A minimum spanning tree minimizes total edge weight.',
    tags: ['mst', 'union-find'],
  },
  {
    term: 'DAG',
    def: 'Directed acyclic graph — a directed graph with no cycles. Exactly the graphs that have a topological ordering.',
    tags: ['topological-sort'],
  },
  {
    term: 'Two pointers',
    def: 'A technique using two indices that move through data in coordination, turning many O(n²) scans into O(n).',
    tags: ['two-pointers'],
  },
  {
    term: 'Sliding window',
    def: 'A contiguous range that expands and contracts over a sequence while maintaining a running summary.',
    tags: ['sliding-window'],
  },
  {
    term: 'Prefix tree (trie)',
    def: 'A tree where each path from the root spells a string; shared prefixes share nodes, making prefix queries fast.',
    tags: ['trie', 'tree'],
  },
  {
    term: 'FIFO / LIFO',
    def: 'Queue order (first-in-first-out) vs stack order (last-in-first-out) — BFS uses a queue, DFS a stack.',
    tags: ['queue', 'stack'],
  },
  {
    term: 'Articulation point (cut vertex)',
    def: 'A vertex whose removal increases the number of connected components in a graph; found in O(V + E) with Tarjan low-link values.',
    tags: ['tarjan', 'graph', 'dfs'],
  },
  {
    term: 'Bridge (cut edge)',
    def: 'An edge whose removal disconnects a graph component; an edge (u, v) in a DFS tree is a bridge when low[v] > disc[u].',
    tags: ['tarjan', 'graph', 'dfs'],
  },
  {
    term: 'Path compression & union by rank',
    def: 'Disjoint-set optimizations that flatten parent trees on find and attach shorter trees under taller roots, yielding near-O(1) inverse-Ackermann operations.',
    tags: ['union-find', 'mst', 'graph'],
  },
  {
    term: 'Monotonic stack / queue',
    def: 'A stack or deque that evicts elements violating sorted order on push, answering next-greater element or sliding-window extremum queries in O(n) total time.',
    tags: ['stack', 'queue', 'sliding-window'],
  },
  {
    term: 'Monotonic predicate (feasibility search)',
    def: 'A boolean test can(x) that flips from false to true (or true to false) at most once across an ordered range, enabling binary search on the answer.',
    tags: ['binary-search', 'divide-and-conquer'],
  },
  {
    term: 'Quickselect (Hoare selection)',
    def: 'Partitioning only the side that contains index k to find the k-th smallest or largest element in O(n) average time without a full O(n log n) sort.',
    tags: ['quickselect', 'sorting', 'divide-and-conquer'],
  },
  {
    term: 'Difference array',
    def: 'The inverse of a prefix sum: applying +v to range [L, R] updates diff[L] += v and diff[R + 1] -= v in O(1), then one prefix pass reconstructs all final values.',
    tags: ['prefix-sum', 'intervals', 'array'],
  },
  {
    term: 'Bitmask state compression',
    def: 'Encoding a subset of up to ~20 items as the bits of one integer so subset transitions and DP states use O(1) bitwise AND, OR, and XOR operations.',
    tags: ['bitmask', 'bit-manipulation', 'dynamic-programming'],
  },
  {
    term: 'Sentinel (dummy node)',
    def: 'A placeholder node prepended before a linked list head or tree boundary so head insertions and deletions use the exact same pointer rewiring as middle nodes.',
    tags: ['linked-list', 'tree'],
  },
  {
    term: 'Window frame (OVER / PARTITION BY)',
    def: 'A SQL clause that computes rankings, running totals, or lead/lag comparisons across peer rows in a partition without collapsing rows like GROUP BY.',
    tags: ['window-functions', 'sql', 'database'],
  },
  {
    term: 'Anti-join',
    def: 'A query pattern (LEFT JOIN … WHERE right.id IS NULL or NOT EXISTS) that returns rows from one table with no matching row in another.',
    tags: ['anti-join', 'joins', 'sql', 'database'],
  },
  {
    term: 'Backpressure & bounded buffer',
    def: 'Bounding in-memory queue capacity between a fast producer and slow consumer so memory stays O(B) instead of growing without bound.',
    tags: ['design', 'queue', 'simulation'],
  },
];

/** Filter glossary terms relevant to any of the provided problem tags. */
export function glossaryTermsForTags(tags: readonly string[]): GlossaryTerm[] {
  if (!tags.length) return [];
  const tagSet = new Set(tags);
  return GLOSSARY.filter((entry) => entry.tags?.some((tag) => tagSet.has(tag)));
}
