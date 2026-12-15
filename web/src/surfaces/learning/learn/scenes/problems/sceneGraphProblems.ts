import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical graph memory records.
 *
 * Arrays and DP each already own a memory palace (`memorizeArrayData.ts`,
 * `memorizeDpData.ts`) with its own record shape, so the Scene Book adapts them
 * (see `sceneDpProblems.ts`). Graphs have no palace, so there is nothing to
 * adapt: these records are authored directly in Scene Book shape and are the
 * canonical source for the six cataloged graph problems. If a `memorize-graph`
 * palace is ever built, it should import from here rather than restate the
 * invariants — two copies of an invariant is one copy too many.
 *
 * Ids are catalog item ids from `src/content/courses.ts` (course `graphs`);
 * `studioItemId` carries the plugin id that the "Open problem" link resolves.
 */
const GRAPH_SCENE_PROBLEMS = [
  {
    id: 'is-bipartite',
    family: 'traversal',
    title: 'Is Graph Bipartite?',
    invariant:
      'Every painted node carries the opposite color of the node that discovered it, and every edge checked so far joins two different colors.',
    steps: [
      'Loop over all nodes; when one is still uncolored (0), paint it color 1 and push it — that starts a new component.',
      'Pop a node and paint each uncolored neighbor the opposite color, pushing it onto the frontier.',
      'Reject the instant an edge joins two nodes that already carry the same color.',
    ],
    mnemonic: 'Paint neighbors opposite; a same-color edge is an odd cycle.',
    pitfall:
      'Seeding the traversal only from node 0 — any component not reachable from it is never colored, so a conflict living there is reported as bipartite.',
    edgeCases: [
      'Disconnected graph: seed every component separately; the graph is bipartite only if every component is.',
      'A self-loop forces one node into both colors, so the graph is never bipartite.',
      'An empty graph and a graph of isolated nodes are both bipartite.',
      'Even cycles are fine; it is specifically an odd cycle that fails.',
    ],
    timeComplexity: 'O(V + E)',
    spaceComplexity: 'O(V)',
    studioItemId: 'imp-7-is-graph-bipartite',
  },
  {
    id: 'number-of-islands',
    family: 'traversal',
    title: 'Number of Islands',
    invariant:
      'Every cell already marked visited belongs to an island that has already been counted, so any unvisited land cell the scan meets must open a brand-new island.',
    steps: [
      'Scan the grid cell by cell until an unvisited land cell appears.',
      'Increment the count once, then flood that cell — BFS or DFS over the four neighbors — marking every reachable land cell visited.',
      'Resume the scan where it left off; the flood guarantees the rest of that island is skipped.',
    ],
    mnemonic: 'Count once at the door, then sink the whole island.',
    pitfall:
      'Marking a cell visited only when it is popped, with no skip-if-seen check: its neighbors keep re-queueing it, so the count stays right but the work explodes — an all-land 12 × 12 grid makes about 2.7 million pushes.',
    edgeCases: [
      'A grid of all water answers 0; a grid of all land answers 1.',
      'A single cell: [["1"]] answers 1 and [["0"]] answers 0 — the bounds guarantee at least one row and one column.',
      'Land on the border: bounds-check a neighbor before reading it.',
      'Diagonal adjacency does not join islands unless the statement says it does.',
    ],
    timeComplexity: 'O(R × C)',
    spaceComplexity: 'O(R × C)',
    studioItemId: 'imp-24-number-of-islands',
  },
  {
    id: 'topological-sort',
    family: 'ordering',
    title: 'Topological sort (DFS post-order)',
    invariant:
      'A node is pushed onto the finish stack only after every node reachable from it is already on it, so reversing the stack places every edge’s source before its target.',
    steps: [
      'For each still-unvisited node, start a DFS there and mark the node visited.',
      'Recurse into every unvisited neighbor first; a neighbor that is already visited has already finished, because the input is a DAG.',
      'Push the node when its recursion returns, then reverse the finished stack to get the order.',
    ],
    mnemonic: 'Children finish first; reverse the finish order.',
    pitfall:
      'Pushing a node when it is first visited instead of when its recursion finishes — that produces a pre-order, which is not a topological order.',
    edgeCases: [
      'Disconnected DAG: the outer loop must restart at every unvisited node or whole components vanish from the order.',
      'A cycle means no order exists, and a plain visited flag cannot see one (a 3-cycle comes back as [0, 1, 2]); this problem guarantees a DAG.',
      'A node reached twice (node 4 in the 6-node example, via 2 and via 3) is pushed once; the visited check skips it the second time.',
      'Several valid orders usually exist, so verify the output is a valid order rather than one fixed sequence.',
    ],
    timeComplexity: 'O(V + E)',
    spaceComplexity: 'O(V)',
    studioItemId: 'imp-0-08-topological-sort-with-dfs',
  },
  {
    id: 'course-schedule',
    family: 'ordering',
    title: 'Course Schedule',
    invariant:
      'A course enters the queue only once its remaining prerequisite count reaches zero, so every course popped so far had all of its prerequisites popped before it.',
    steps: [
      'Build the adjacency list prerequisite → course and count each course’s in-degree.',
      'Queue every in-degree-zero course; pop one, record it, and decrement the in-degree of each course that depends on it.',
      'Enqueue any dependent whose in-degree hits zero; return the popped order only when it holds every course, otherwise null.',
    ],
    mnemonic: 'Peel the zero-prerequisite layer; whatever is left is stuck behind a cycle.',
    pitfall:
      'Returning the popped order just because the queue drained — a cycle never enters the queue, so for 0→1→2→0 plus 3→4 you would return [3, 4] instead of null. Check that the order holds every course.',
    edgeCases: [
      'No prerequisites at all: every course starts at in-degree zero and the order is simply 0, 1, …, n − 1.',
      'A cycle disjoint from every zero-in-degree course never enters the queue and is caught only by popped === n.',
      'Duplicate prerequisite pairs inflate in-degree, so store each edge once or decrement once per stored edge.',
      'A course listed as its own prerequisite is a one-node cycle whose in-degree never reaches zero.',
    ],
    timeComplexity: 'O(V + E)',
    spaceComplexity: 'O(V + E)',
    studioItemId: 'imp-20-course-schedule',
  },
  {
    id: 'dijkstra',
    family: 'weighted',
    title: "Find Shortest Path with Dijkstra's",
    invariant:
      'Every node already popped from the heap is settled — its recorded distance is final, because any alternative route must leave the settled set through a nonnegative edge at a distance already at least as large.',
    steps: [
      'Set dist[source] = 0 and every other distance to infinity, then push (0, source).',
      'Pop the smallest (d, u); discard it as stale when d > dist[u], otherwise settle u.',
      'Relax each edge u → v: when dist[u] + w < dist[v], overwrite dist[v] and push (dist[v], v).',
    ],
    mnemonic: 'Pop the nearest, settle it, relax its edges.',
    pitfall:
      'Marking a node done when it is first pushed rather than when it is popped freezes the first distance discovered instead of the smallest — settling happens at the pop, never at the push.',
    edgeCases: [
      'Unreachable nodes keep the infinity sentinel (here the largest 64-bit integer); that is the answer, not a failure.',
      'Zero-weight edges are legal — the invariant needs nonnegative weights, not strictly positive ones.',
      'A negative edge breaks the settled invariant: a directed graph then needs Bellman-Ford, and in an undirected graph like this one it is a negative cycle, so no shortest path exists.',
      'Parallel edges and self-loops need no special case: relaxation keeps the smaller and never improves on a loop.',
    ],
    timeComplexity: 'O((V + E) log V)',
    spaceComplexity: 'O(V + E)',
    studioItemId: 'imp-6-find-shortest-path-with-dijkstra-s',
  },
  {
    id: 'union-find',
    family: 'sets',
    title: 'Union-Find · Kruskal MST',
    invariant:
      'Every node’s parent chain ends at the single representative of its component, so two nodes are connected exactly when find returns the same root.',
    steps: [
      'Make every node its own representative with rank 0.',
      'find(x): climb to the root, pointing each node you pass at its grandparent (path halving), so later climbs get shorter.',
      'union(a, b): compare roots and, when they differ, hang the lower-rank root under the higher one (a tie bumps the rank) — for Kruskal, walk the edges in weight order and keep exactly those whose endpoints have different roots.',
    ],
    mnemonic: 'Same root, same set; a union only ever joins two roots.',
    pitfall:
      'Linking the nodes instead of their roots — parent[a] = b rather than parent[find(a)] = find(b) — strands the old tree: on the 6-node example (0, 1) is later accepted although 0 and 1 are already joined, and node 5 is left out.',
    edgeCases: [
      'An edge whose endpoints already share a root closes a cycle and must be skipped, not merged.',
      'A self-loop unions a node with itself: the roots match, so it is a no-op.',
      'A disconnected graph never accepts V − 1 edges — the result is a spanning forest, and there is no MST.',
      'Equal weights can allow several minimum spanning trees with the same total; a stable sort keeps ties in input order, which fixes the tree and edge order this problem expects.',
    ],
    timeComplexity: 'O(E log E) to sort, then near-O(1) amortized per find/union',
    spaceComplexity: 'O(V)',
    studioItemId: 'union-find',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  GRAPH_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireGraphProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book graph problem is missing: ${id}`);
  return problem;
}
