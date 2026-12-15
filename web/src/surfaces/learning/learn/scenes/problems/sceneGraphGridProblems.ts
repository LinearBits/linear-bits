import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical records for the graphs whose edges are never written down.
 *
 * The six cataloged graph problems in `sceneGraphProblems.ts` all arrive with an
 * adjacency list in hand. These nine do not: a grid cell, a (row, column, budget)
 * triple, a robot that can only turn and try, a bomb’s squared radius and a
 * DFS clock all *generate* their edges from a rule. The catalog gives them a
 * one-line recipe ("BFS with state (row, col, remainingEliminations)") and the
 * data-structure memory hub has no card for them at all, so an adapted record
 * would be a picture wrapped around a summary. These are authored by hand and
 * are the canonical source for the implicit-graph half of the graphs volume.
 *
 * Ids are catalog item ids; none of them differ from the plugin id, so no record
 * here carries a `studioItemId`.
 */
const GRAPH_GRID_SCENE_PROBLEMS = [
  {
    id: 'imp-12-shortest-path-in-binary-matrix',
    family: 'grid-search',
    title: 'Shortest Path in Binary Matrix',
    invariant:
      'Every cell is stamped the instant it enters the queue, so the depth it entered at is already the fewest cells any route could spend on it — no route discovered later can ever improve a stamped cell.',
    steps: [
      'Refuse before you search: if grid[0][0] or the bottom-right cell is already 1 there is no clear path at all, so return −1 without seeding anything.',
      'Seed the queue with (0, 0) at length 1 — the statement counts visited cells, so the start is already worth one.',
      'Pop a cell and return its length if it is the bottom-right; otherwise generate all eight offsets, diagonals included, and write 1 into each clear neighbor as you push it so no cell is queued twice.',
    ],
    mnemonic: 'Eight ways out, stamped at the gate, counted in cells.',
    pitfall:
      'Seeding the start at length 0 and returning the hop count — the route (0,0) → (0,1) → (1,2) → (2,2) through [[0,0,0],[1,1,0],[1,1,0]] then answers 3 instead of 4, because the answer measures cells stood on, not moves made.',
    edgeCases: [
      'grid = [[0]] answers 1: the start cell is also the exit, and it still counts as one visited cell.',
      'grid = [[1,0],[0,0]] answers −1 — a blocked start fails before the queue is even seeded, and so does a blocked bottom-right.',
      'grid = [[0,1],[1,0]] answers 2: the diagonal step is a real edge here even though both orthogonal neighbors are blocked.',
      'A fully clear n × n grid answers n, not 2n − 1 — with eight-way movement the cell count is max(|Δrow|, |Δcol|) + 1, not the Manhattan sum plus one.',
    ],
    timeComplexity: 'O(n²) — each cell is enqueued at most once and generates eight neighbors',
    spaceComplexity:
      'O(n²) for the queue in the worst case; writing visited into the grid itself saves a separate n × n array',
  },
  {
    id: 'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati',
    family: 'grid-search',
    title: 'Shortest Path in a Grid with Obstacles Elimination',
    invariant:
      'The node is the triple (row, column, budget left) rather than the cell, so a stamp blocks only that exact triple; every edge still costs one move, which is why plain BFS depth is still the exact answer.',
    steps: [
      'Push (0, 0, k) and stamp seen[0][0][k]; the same square with a different budget is a different node, so the stamp board is a cube, not a grid.',
      'For each of the four neighbors, spend one from the budget when the cell holds an obstacle and drop the move entirely when the budget is already zero.',
      'Stamp each child triple as you push it, and return depth + 1 the moment a child lands on the bottom-right corner.',
    ],
    mnemonic: 'Three dials on the lock: row, column, and walls still owed.',
    pitfall:
      'Keeping one boolean per cell instead of one per triple — on grid = [[0,0],[1,0],[0,0],[1,1],[0,1],[0,0]] with k = 1 the route that breaks (1,0) stamps (2,0) two moves in, the clean route needs four moves to reach that same cell and is thrown away there, and the wall at (3,0), the only crossing one elimination can pay for, is left with nothing to spend: the search answers −1 instead of 8.',
    edgeCases: [
      'k ≥ m + n − 3 already makes every obstacle irrelevant — a Manhattan route crosses only m + n − 3 cells between the two open corners — so m + n − 2 can be returned before any BFS runs.',
      'The 3 × 3 grid [[0,1,1],[1,1,1],[1,0,0]] answers −1 at k = 1 and first becomes reachable at k = 2, breaking (1,0) and (2,0) for a four-move route down the left edge and along the bottom.',
      'A 1 × 1 grid answers 0 moves — the start is already the exit, whatever k is.',
      'The single row [[0,1,1,0]] answers −1 at k = 1, because both walls sit on the only route, and 3 at k = 2.',
    ],
    timeComplexity: 'O(m · n · k) — one visit per (row, column, budget) state',
    spaceComplexity: 'O(m · n · k) for the stamp cube and the queue',
  },
  {
    id: 'imp-13-robot-room-cleaner',
    family: 'grid-search',
    title: 'Robot Room Cleaner',
    invariant:
      'Every recursive call hands the robot back on the cell and in the facing it was called on, so the offsets the caller has already measured from the start cell stay correct for the whole walk.',
    steps: [
      'Clean the current cell, record its (row, column) offset from the start in the visited set, and try the four headings in one fixed order.',
      'Skip a heading whose neighbor offset is already visited; otherwise call move() — a false return means a wall and the robot never left the cell, so nothing has to be undone. Either way, one right turn faces the next heading.',
      'After a child call returns, undo the step exactly: turn 180°, move once, turn 180° again, restoring both the cell and the facing before trying the next heading.',
    ],
    mnemonic: 'Offsets from home, and every call gives the robot back exactly as it took it.',
    pitfall:
      'Stepping back with turn, turn, move and skipping the two turns that follow it — the robot lands on the parent cell facing the way it came, so every heading the parent reaches for next runs the exact opposite way, and [[1,1,0,1],[1,0,0,1],[1,1,1,1]] from [2,0] stops with 4 of its 9 cells cleaned.',
    edgeCases: [
      'The blocked center of [[1,1,1],[1,0,1],[1,1,1]] is never entered — move() simply returns false there — so the ring of 8 cells is the entire answer.',
      'A cell walled in on all four sides is cleaned by the first clean() call and the DFS returns immediately: one cell, zero moves.',
      'Every open cell of [[1,1,0,1],[1,0,0,1],[1,1,1,1]] from start [2,0] is reachable around the three blocked cells, so all 9 are cleaned even though (0,3) sits behind them.',
      'Offsets go negative: starting at [1,0] the robot reaches the top row as (−1, 0), so the visited set must be keyed by a pair or a string and never by an array index.',
    ],
    timeComplexity:
      'O(cells) — each open cell is entered once, and each entry costs at most four turns and one backtrack',
    spaceComplexity: 'O(cells) for the visited offsets and the recursion depth',
  },
  {
    id: 'imp-0-07-shortest-distance-from-all-buildings',
    family: 'grid-search',
    title: 'Shortest Distance from All Buildings',
    invariant:
      'Each empty cell carries two running numbers — the summed hops from the buildings that have found it, and how many buildings those are — so once every flood has run, a cell is a legal answer only if its reach counter equals the total building count.',
    steps: [
      'Sweep the grid once and launch a BFS from every building, never from an empty cell; there are usually far fewer buildings than empties.',
      'Inside each BFS add the hop count into total[r][c] and bump reach[r][c] by one, using a stamp board that is fresh for that building rather than shared across all of them.',
      'After the last BFS, answer the smallest total among empty cells whose reach equals the building count, and −1 when no cell qualifies.',
    ],
    mnemonic: 'One flood per building; sum the boards, then keep only what every flood touched.',
    pitfall:
      'Taking min(total) without the reach test — in [[1,0,2],[2,2,2],[2,0,1]] the empty cell (0,1) is one hop from the first building and sealed off from the second, so the wall of 2s is ignored and the answer comes back 1 instead of −1.',
    edgeCases: [
      'Buildings and obstacles are never candidates themselves; a grid with no empty cell at all, like [[1,2],[2,1]], answers −1.',
      'One building reduces the whole thing to a single BFS: [[1,0,0],[0,0,0]] answers 1 at the nearest empty neighbor.',
      '[[1,0,0],[0,0,0],[0,0,1]] answers 4, and with nothing in the way every one of its seven empty cells ties at 4 — only the total is asked for, not the cell.',
      'The in-place variant re-marks reached empty cells 0 → −1 → −2 as each flood passes, which enforces the reach test for free: a cell the k-th flood never stamped is never entered by the (k+1)-th.',
    ],
    timeComplexity: 'O(B · m · n) — one full BFS per building',
    spaceComplexity: 'O(m · n) for the total board, the reach board and one queue',
  },
  {
    id: 'imp-5-swim-in-rising-water',
    family: 'weighted-grid',
    title: 'Swim in Rising Water',
    invariant:
      'A route costs the highest tile standing on it and never the sum, so a frontier ordered by tile elevation pops cells in exactly the order the rising water frees them.',
    steps: [
      'Push (elevation[0][0], 0, 0) onto a min-heap keyed by the cell’s own elevation and stamp the start.',
      'Pop the lowest cell, raise the running answer to max(answer, its elevation), and stop the moment that popped cell is the bottom-right one.',
      'Push every unstamped four-way neighbor keyed by its own height — never by the running maximum plus a step cost, which would turn a bottleneck into a sum.',
    ],
    mnemonic: 'A swim costs its highest tile; pop by height and watch the waterline rise.',
    pitfall:
      'Folding in the maximum over the cells you leave rather than the cell you arrive at — returning the running max at the moment the bottom-right is *pushed* skips that cell’s own elevation, so [[0,2],[1,3]] answers 1 along 0 → 1 → 3 instead of 3.',
    edgeCases: [
      'A 1 × 1 grid answers grid[0][0]: the swimmer already stands on the destination, and the start tile is part of the cost.',
      'The answer is never below max(grid[0][0], grid[n−1][n−1]) — both endpoints lie on every route, so [[0,2],[1,3]] can never beat 3.',
      'Elevations are a permutation of 0 … n²−1, so nothing ties and the heap order is total; ties would change nothing about the algorithm.',
      'Binary searching the answer t and flood-filling cells ≤ t reaches the same answer from the other side — also O(n² log n), and also 16 on the 5 × 5 spiral.',
    ],
    timeComplexity:
      'O(n² log n) — each cell is pushed once and the heap costs log n² per operation',
    spaceComplexity: 'O(n²) for the heap and the stamp board',
  },
  {
    id: 'imp-4-floyd-city-of-blinding-lights',
    family: 'weighted-grid',
    title: 'Floyd City of Blinding Lights',
    invariant:
      'After round k every dist[i][j] is the cheapest i → j route whose intermediate stops all come from cities 0 … k, so the table is a finished answer for a growing set of allowed middlemen rather than a half-filled one.',
    steps: [
      'Seed dist with 0 on the diagonal and every given edge weight elsewhere, keeping the minimum when the input repeats a pair, and leave the rest at ∞.',
      'Loop k outermost, then i, then j, and relax dist[i][j] against dist[i][k] + dist[k][j] — the outer loop is the set of legal middlemen, not a pass counter.',
      'Read any pair straight out of the finished table: dist[0][3] is 9 by way of 0 → 1 → 2 → 3, and an ∞ still sitting in a cell means unreachable.',
    ],
    mnemonic: 'k outermost: one more city becomes a legal middleman each round.',
    pitfall:
      'Seeding both dist[u][v] and dist[v][u] from every triple — the one-way road [3, 0, 5] becomes two-way, dist[0][3] collapses to 5, and the table quietly answers 5 where the real cheapest route 0 → 1 → 2 → 3 costs 9.',
    edgeCases: [
      'Parallel edges: seed with min(existing, w), or a later duplicate carrying a bigger weight silently overwrites the cheaper one.',
      'A query from a city to itself answers 0: dist[i][i] starts at 0, and a self-loop road (weights are at least 1) can never lower it.',
      'Road weights are at least 1 here. A negative road would let INF + w dip below the INF sentinel and report a route between cities that are not connected.',
      'Unreachable pairs keep the sentinel and answer -1: pick one like 2³⁰ whose double still fits, or guard the relax — a 2³¹−1 sentinel overflows 32-bit ints into a negative "distance".',
    ],
    timeComplexity: 'O(n³) for the three nested loops, then O(1) per query',
    spaceComplexity: 'O(n²) for the single table, rewritten in place',
  },
  {
    id: 'imp-16-detonate-the-maximum-bombs',
    family: 'derived-edges',
    title: 'Detonate the Maximum Bombs',
    invariant:
      'The arrow i → j exists exactly when (xi − xj)² + (yi − yj)² ≤ ri², a test that reads only bomb i’s radius, so what a bomb sets off is its one-way reachable set, which can be smaller than its connected component.',
    steps: [
      'Build the directed adjacency with squared distances only — no sqrt, so integer coordinates stay exact and the ≤ boundary stays decidable.',
      'Run a fresh traversal from every bomb, each with its own visited set, and count how many bombs that one start reaches.',
      'Answer the largest of those n counts: bomb 0 in [[10,10,5],[13,13,5],[16,16,5],[19,19,5],[40,40,1]] chains through 1, 2 and 3 for 4, while bomb 4 reaches only itself.',
    ],
    mnemonic: 'Squared distance, one-way arrows, one flood per start.',
    pitfall:
      'Making the graph undirected because "if my blast touches you, yours touches me" — with bombs [[0,0,6],[5,0,1],[10,0,6]] the two outer bombs each reach the tiny middle one but neither reaches the other, so a component count answers 3 while the largest real chain is 2.',
    edgeCases: [
      'Touching counts, since the test is ≤: bombs at (0,0) and (6,0) with r = 6 do chain.',
      'A bomb always detonates itself, so the answer is never below 1 — [[40,40,1]] alone answers 1.',
      'Coordinates reach 10⁵, so squared distances reach 2 × 10¹⁰: use 64-bit integers, and never sqrt, which turns the ≤ boundary into a floating-point coin flip.',
      'Two bombs can reach each other, which is a 2-cycle, so the traversal must carry a visited set or it loops forever.',
    ],
    timeComplexity: 'O(n³) — n starts, each a traversal over the O(n²) derived edges',
    spaceComplexity: 'O(n²) for the adjacency lists',
  },
  {
    id: 'imp-19-maximum-score-of-a-node-sequence',
    family: 'derived-edges',
    title: 'Maximum Score of a Node Sequence',
    invariant:
      'Every legal four-node sequence has exactly one middle edge and that edge is in the edge list, so walking the list as middles and choosing the two ends from the endpoints’ neighbor lists reaches every sequence there is.',
    steps: [
      'Keep only each node’s three highest-scoring neighbors: at most two picks are ever blocked, so the third-best is always still available.',
      'Take every edge (b, c) as the middle and try all nine (a, d) pairs from b’s shelf and c’s shelf, skipping the partner wherever it made the shelf — c may sit on b’s shelf and b on c’s, though on the sample edge (1, 2) node 1 fell off node 2’s.',
      'Score a pair only once a, b, c and d are four different nodes, at scores[a] + scores[b] + scores[c] + scores[d], and keep the running best.',
    ],
    mnemonic: 'Every four-chain has a middle edge; three neighbors a side is always enough.',
    pitfall:
      'Dropping the all-distinct check — with the middle edge (1, 2) node 3 is the best free neighbor on both sides, so 3–1–2–3 scores 8 + 2 + 9 + 8 = 27 and beats the true answer of 24 with a node visited twice — and over all edges the unchecked search returns 28, from 2–1–3–2.',
    edgeCases: [
      'No four-chain exists at all in a triangle or in a three-leaf star, and the answer is −1 rather than 0.',
      'On the 4-cycle of scores [5,2,9,1] the middle edge (1, 2) forces a = 0 and d = 3, so the answer is 17 and uses every node.',
      'Two neighbors per node is not enough: a and d can each be blocked twice, which is exactly why the shelf holds three.',
      'The middle edge is unordered — trying (b, c) and (c, b) yields the same four nodes reversed, so one pass over the edge list is enough.',
    ],
    timeComplexity:
      'O(V + E) — one three-slot shelf per node, then at most nine (a, d) pairs per edge',
    spaceComplexity:
      'O(V) for the three-neighbor shelves; the full adjacency lists are never stored',
  },
  {
    id: 'imp-25-critical-connections-in-a-network',
    family: 'derived-edges',
    title: 'Critical Connections in a Network',
    invariant:
      'low[v] is the smallest discovery stamp anything in v’s subtree can touch using tree edges plus at most one back edge, so low[child] > disc[parent] says that subtree has no rope back to the parent or above it.',
    steps: [
      'DFS from any node, stamping disc[v] from a global clock that only ever increases, and seeding low[v] = disc[v].',
      'Fold low[v] = min(low[v], low[child]) after each child returns, and low[v] = min(low[v], disc[w]) for an already-visited non-parent w — that back edge is a rope straight up to w.',
      'Report the tree edge (v, child) whenever low[child] > disc[v]; a non-tree edge is a back edge and can never be critical.',
    ],
    mnemonic:
      'Stamp the arrival, keep the highest rope, and a subtree with no rope hangs on one plank.',
    pitfall:
      'Testing low[child] ≥ disc[parent], the articulation-point test, instead of > — in [[1,2],[0,2],[1,0,3],[2,4],[3]] the root edge 0–1 has low[1] = 0 = disc[0] and gets reported too, so the answer comes out as three bridges instead of two.',
    edgeCases: [
      'In [[1,2],[0,2],[1,0,3],[2,4],[3]] the triangle 0–1–2 yields nothing and the tail 2–3, 3–4 yields both bridges: 2 in total.',
      'Two triangles joined by the single edge 1–3 answer exactly 1 — the joining edge, and nothing inside either triangle.',
      'A tree on n nodes has n − 1 bridges: every one of its edges is critical.',
      'Recursion depth reaches n on a path graph: Go copes with 10⁵ nodes, but a default-size Java thread stack overflows well before that, so run Tarjan on an explicit stack or a larger-stack thread there.',
    ],
    timeComplexity: 'O(V + E) — one DFS, each edge inspected from both ends',
    spaceComplexity: 'O(V + E) for the adjacency lists, disc, low and the stack',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  GRAPH_GRID_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireGraphGridProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book graph-grid problem is missing: ${id}`);
  return problem;
}
