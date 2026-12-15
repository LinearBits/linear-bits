import { requireGraphSearchProblem } from '../problems/sceneGraphSearchProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * Search on graphs that may not exist yet. The frontier problems all turn on
 * one hinge — the visited stamp goes on at the gate, not at the counter — the
 * path-record pair keeps a second structure alive beside the search (a path
 * list, a map of twins), and the implicit-graph trio never stores an adjacency
 * list at all: a word, a bracket string and a letter are nodes whose
 * neighbours are spelled on demand.
 */

const TRAVERSAL_MOTIFS = [
  'station-stamp',
  'open-frontier',
  'visited-on-push',
] as const satisfies readonly SceneMotifId[];

const SHORTEST_REACH_MOTIFS = [
  'level-count',
  'open-frontier',
  'visited-on-push',
  'unreachable-sentinel',
] as const satisfies readonly SceneMotifId[];

const SHORTEST_PATH_MOTIFS = [
  'level-count',
  'path-stack',
  'station-stamp',
  'open-frontier',
] as const satisfies readonly SceneMotifId[];

const HAS_PATH_MOTIFS = [
  'open-frontier',
  'station-stamp',
  'visited-on-push',
  'seen-set',
] as const satisfies readonly SceneMotifId[];

const ALL_PATHS_MOTIFS = [
  'path-stack',
  'partial-path',
  'undo-step',
  'record-at-leaf',
] as const satisfies readonly SceneMotifId[];

const CLONE_MOTIFS = [
  'clone-mirror',
  'hash-brown-map',
  'memo-cache',
  'station-stamp',
] as const satisfies readonly SceneMotifId[];

const WORD_LADDER_MOTIFS = [
  'implicit-node',
  'generated-neighbour',
  'level-count',
  'visited-on-push',
] as const satisfies readonly SceneMotifId[];

const REMOVE_PARENS_MOTIFS = [
  'implicit-node',
  'generated-neighbour',
  'level-count',
  'seen-set',
] as const satisfies readonly SceneMotifId[];

const ALIEN_DICT_MOTIFS = [
  'implicit-node',
  'in-degree-board',
  'emitted-order',
  'degree-tally',
] as const satisfies readonly SceneMotifId[];

/** Frontiers, path records and graphs nobody ever wrote down. */
export const GRAPH_SEARCH_SCENE_ENTRIES = [
  {
    problem: requireGraphSearchProblem('imp-0-04-graph-traversal'),
    eyebrow: 'Stamp at the gate',
    method: 'Visited set · DFS recurses, BFS drains',
    accent: 'amber',
    requiredMotifIds: TRAVERSAL_MOTIFS,
    samples: [
      {
        id: 'graph-traversal-stamp-at-the-gate',
        title: 'Stamp On Push',
        trigger: 'Stamp it as it enters, not as it leaves',
        story:
          'Popping node 1 reads its row 0, 3, 4 once, skips the already-stamped 0, and stamps 3 and 4 on the way into the frontier, so when node 2 later reads its own row and finds 4 there, 4 is already spoken for.',
        art: drawn({
          archetype: 'graph',
          caption: 'stamp on the way in',
          // The six nodes of adj = [[1,2],[0,3,4],[0,4],[1,5],[1,2,5],[3,4]].
          values: [0, 1, 2, 3, 4, 5],
          labels: ['0', '1', '2', '3', '4', '5'],
          // Flat edge pairs: 0-1, 0-2, 1-3, 1-4, 2-4, 3-5, 4-5.
          secondary: [0, 1, 0, 2, 1, 3, 1, 4, 2, 4, 3, 5, 4, 5],
          // The two edges this pop is walking right now.
          secondaryMarks: [2, 3],
          marks: [0, 1, 2, 3, 4],
          focus: 1,
          cursors: [{ at: 1, label: 'popped', tone: 'read' }],
          band: { label: '3 and 4 stamped before the push' },
          note: 'node 5 still unstamped',
        }),
        motifIds: [...TRAVERSAL_MOTIFS, 'seen-set', 'mark-on-push'],
      },
      {
        id: 'graph-traversal-two-drain-orders',
        title: 'Two Drain Orders',
        trigger: 'Same stamps, different pop order',
        story:
          'The DFS pop order 0, 1, 3, 5, 4, 2 and the BFS pop order 0, 1, 2, 3, 4, 5 part ways at the third stop, yet each node collects exactly one stamp in both, so both visit all 6 nodes.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'one set, two orders',
          // Top lane: the order DFS pops nodes off the call stack.
          values: [0, 1, 3, 5, 4, 2],
          labels: ['0', '1', '3', '5', '4', '2'],
          // Bottom lane: the order BFS pops them off the queue.
          secondary: [0, 1, 2, 3, 4, 5],
          secondaryLabels: ['0', '1', '2', '3', '4', '5'],
          marks: [0, 1, 2, 3, 4, 5],
          // Gate i joins DFS slot i to the BFS slot of the same node, so the gates cross where the orders part.
          secondaryMarks: [0, 1, 3, 5, 4, 2],
          cursors: [
            { at: 5, label: 'DFS ends on 2', tone: 'left', step: 0 },
            { at: 5, label: 'BFS ends on 5', tone: 'right', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 5 },
          note: 'all 6 visited either way',
        }),
        motifIds: [...TRAVERSAL_MOTIFS, 'discovery-clock', 'level-count'],
      },
      {
        id: 'graph-traversal-popped-twice',
        title: 'Eight For Six',
        trigger: 'Queue longer than V? You stamped late',
        story:
          'Stamping only at the counter lets node 1 and node 2 each push node 4, while node 5 is pushed by 3 and again by each of node 4’s two pops, so the frontier logs 1, 2, 3, 4, 4, 5, 5, 5 — eight pushes for six nodes — and the visit log comes back 9.',
        art: drawn({
          archetype: 'queue',
          caption: 'eight pushes, six nodes',
          // Everything pushed after the seed, in push order.
          values: [1, 2, 3, 4, 4, 5, 5, 5],
          labels: ['1', '2', '3', '4', '4', '5', '5', '5'],
          marks: [4, 6, 7],
          focus: 4,
          cursors: [
            { at: 4, label: '4 again', tone: 'pivot' },
            { at: 7, label: '5 a third time', tone: 'pivot' },
          ],
          band: { from: 3, to: 7, label: 'stamp on pop lets them back in' },
          note: 'reports visited 9',
        }),
        motifIds: [...TRAVERSAL_MOTIFS, 'mark-on-push', 'queue-lane'],
      },
    ],
  },
  {
    problem: requireGraphSearchProblem('imp-0-01-bfs-shortest-reach'),
    eyebrow: 'Levels are the distance',
    method: 'BFS from start · dist = level × 6',
    accent: 'ice',
    requiredMotifIds: SHORTEST_REACH_MOTIFS,
    samples: [
      {
        id: 'bfs-reach-rope-of-knots',
        title: 'Knots In The Rope',
        trigger: 'Whole level settles before the next',
        story:
          'Node 1 stands alone at level 0, nodes 2 and 3 fill level 1 at distance 6, node 4 holds level 2 at 12 and node 5 level 3 at 18, while node 6 with its empty row never joins a knot at all.',
        art: drawn({
          archetype: 'layers',
          caption: 'one knot per level',
          // The nodes BFS reaches, laid out in the order they settle.
          values: [0, 1, 2, 3, 4],
          labels: ['1', '2', '3', '4', '5'],
          // How many nodes sit on each level: 1, then 2, then 1, then 1.
          secondary: [1, 2, 1, 1],
          // The level label is the distance BFS writes there.
          secondaryLabels: ['0', '6', '12', '18'],
          marks: [1, 2, 3, 4],
          focus: 4,
          band: { label: 'node 6 never joins a knot' },
          note: 'reached 4',
        }),
        motifIds: [...SHORTEST_REACH_MOTIFS, 'frozen-level', 'station-stamp'],
      },
      {
        id: 'bfs-reach-minus-one-tail',
        title: 'The Minus-One',
        trigger: 'Unreached stays −1, never 0',
        story:
          'The finished array reads 0, 6, 6, 12, 18, −1, and the printout drops the start’s own 0 and keeps node 6’s −1, so it prints 6 6 12 18 −1 and the reached count is four.',
        art: drawn({
          archetype: 'rail',
          caption: 'the tail that stays −1',
          // dist[] after the queue drains, one cell per node.
          values: [0, 6, 6, 12, 18, -1],
          labels: ['0', '6', '6', '12', '18', '−1'],
          marks: [1, 2, 3, 4],
          // Node 6 was allocated a slot but never written.
          hollowMarks: [5],
          cursors: [{ at: 5, label: 'never touched', tone: 'pivot' }],
          band: { from: 1, to: 4, label: 'reached 4' },
          note: 'start’s 0 is not printed',
        }),
        motifIds: [...SHORTEST_REACH_MOTIFS, 'seen-set', 'index-not-value'],
      },
      {
        id: 'bfs-reach-zero-seed-lies',
        title: 'Zeros Lie',
        trigger: 'Seed −1, or unseen looks like start',
        story:
          'Seeding dist with zeros — even with a separate visited set — leaves node 6, the node with an empty adjacency row, reading 0 at the end, exactly like the start node, so an unreachable node is reported as free while the −1 seed keeps them apart.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'zero seed hides node 6',
          // Top lane: dist[] seeded with 0 and never corrected.
          values: [0, 6, 6, 12, 18, 0],
          labels: ['0', '6', '6', '12', '18', '0'],
          // Bottom lane: the same run seeded with −1.
          secondary: [0, 6, 6, 12, 18, -1],
          secondaryLabels: ['0', '6', '6', '12', '18', '−1'],
          marks: [5],
          secondaryMarks: [5],
          cursors: [
            { at: 5, label: 'reads 0', tone: 'pivot', step: 0 },
            { at: 5, label: 'reads −1', tone: 'write', lane: 'bottom', step: 0 },
          ],
          band: { from: 4, to: 5 },
          note: 'node 6 has no edges',
        }),
        motifIds: [...SHORTEST_REACH_MOTIFS, 'seen-set', 'station-stamp'],
      },
    ],
  },
  {
    problem: requireGraphSearchProblem('imp-0-03-find-shortest-path-with-bfs'),
    eyebrow: 'Parents written once',
    method: 'BFS fills dist and pred · walk back',
    accent: 'amber',
    requiredMotifIds: SHORTEST_PATH_MOTIFS,
    samples: [
      {
        id: 'bfs-path-two-arrays-one-pass',
        title: 'Two Arrays, One Pass',
        trigger: 'Write pred where you write dist',
        story:
          'One pass fills dist 0, 1, 1, 2, 3, 3, 2 and pred −1, 0, 0, 1, 3, 6, 2 side by side, and pred[5] = 6 is written in the same instant as dist[5] = 3, so node 4 popping later and seeing 5 changes nothing.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'dist above, pred below',
          // Top lane: dist[node] for nodes 0 through 6.
          values: [0, 1, 1, 2, 3, 3, 2],
          labels: ['0', '1', '1', '2', '3', '3', '2'],
          // Bottom lane: pred[node]; the source owns the −1 sentinel.
          secondary: [-1, 0, 0, 1, 3, 6, 2],
          secondaryLabels: ['−1', '0', '0', '1', '3', '6', '2'],
          // The four nodes the answer path runs through.
          // Gate i joins node marks[i] to the pred slot that names it: pred[2] = 0, pred[6] = 2, pred[5] = 6.
          marks: [0, 2, 6, 5],
          secondaryMarks: [2, 6, 5],
          cursors: [{ at: 5, label: 'dest', tone: 'read', step: 0 }],
          note: 'dist[5] = 3',
        }),
        motifIds: [...SHORTEST_PATH_MOTIFS, 'mark-on-push', 'seen-set'],
      },
      {
        id: 'bfs-path-walk-it-backwards',
        title: 'Walk It Backwards',
        trigger: 'Hop pred until it hands you −1',
        story:
          'Starting at node 5 the rebuild hops pred to 6, then to 2, then to 0, where the −1 sentinel stops it, so reversing gives 0, 2, 6, 5 — four nodes strung on three links.',
        art: drawn({
          archetype: 'chain',
          caption: 'pred hops home',
          // The rebuild walks dest → src, so the chain reads backwards.
          values: [5, 6, 2, 0],
          labels: ['5', '6', '2', '0'],
          marks: [0],
          // Each link is one pred pointer; the last one is pred[0] = −1.
          focus: 3,
          cursors: [{ at: 0, label: 'dest', tone: 'read' }],
          band: { label: 'stops at pred[0] = −1' },
          note: 'reverse to 0, 2, 6, 5',
        }),
        motifIds: [...SHORTEST_PATH_MOTIFS, 'walk-ends-at-null', 'unreachable-sentinel'],
      },
      {
        id: 'bfs-path-nodes-are-not-edges',
        title: 'Nodes Aren’t Edges',
        trigger: 'Count the hops, not the cells',
        story:
          'The rebuilt path lays out as 0, 2, 6, 5 with three hops between four cells, so returning its length prints 4 while the graph only charges 3 — and dist[5] already held that 3 before the rebuild started.',
        art: drawn({
          archetype: 'rail',
          caption: 'four cells, three hops',
          // The answer path, front to back.
          values: [0, 2, 6, 5],
          labels: ['0', '2', '6', '5'],
          marks: [0, 3],
          cursors: [
            { at: 1, label: 'hop 1', tone: 'write', step: 1 },
            { at: 2, label: 'hop 2', tone: 'write', step: 1 },
            { at: 3, label: 'hop 3', tone: 'write', step: 1 },
          ],
          band: { from: 0, to: 3, label: 'len(path) = 4, answer = 3' },
          note: 'answer: 3 edges',
        }),
        motifIds: [...SHORTEST_PATH_MOTIFS, 'index-not-value', 'unreachable-sentinel'],
      },
    ],
  },
  {
    problem: requireGraphSearchProblem('imp-0-05-has-path-from-source-to-destination'),
    eyebrow: 'Yes early, no at the drain',
    method: 'BFS reachability · test dst on push',
    accent: 'ice',
    requiredMotifIds: HAS_PATH_MOTIFS,
    samples: [
      {
        id: 'has-path-test-at-the-gate',
        title: 'Test At The Gate',
        trigger: 'Check dst before you enqueue it',
        story:
          'Popping node 4 reads its row 2, 5 and recognizes 5 as dst while still at the push test, so the answer lands a whole level early and node 5 is never dequeued at all.',
        art: drawn({
          archetype: 'graph',
          caption: 'true at the push test',
          // adj = [[1,2],[0,3],[0,4],[1],[2,5],[4]], src 0, dst 5.
          values: [0, 1, 2, 3, 4, 5],
          labels: ['0', '1', '2', '3', '4', '5'],
          // Edge pairs: 0-1, 0-2, 1-3, 2-4, 4-5.
          secondary: [0, 1, 0, 2, 1, 3, 2, 4, 4, 5],
          // The route that carried the search: 0-2, 2-4, 4-5.
          secondaryMarks: [1, 3, 4],
          marks: [0, 1, 2, 3, 4],
          focus: 5,
          cursors: [{ at: 5, label: 'dst', tone: 'write' }],
          band: { label: 'answered before 5 is queued' },
          note: 'path exists',
        }),
        motifIds: [...HAS_PATH_MOTIFS, 'mark-on-push', 'level-count'],
      },
      {
        id: 'has-path-drain-to-say-no',
        title: 'Drain To Say No',
        trigger: 'False needs an empty queue, not a miss',
        story:
          'In the two-triangle graph the queue drains after 0, 1, 2 with every one of their rows already stamped, and node 5 sits untouched in the far triangle, so it is the empty frontier — not any single failed test — that proves no path.',
        art: drawn({
          archetype: 'graph',
          caption: 'the far triangle',
          // adj = [[1,2],[0,2],[0,1],[4,5],[3,5],[3,4]]: two disjoint triangles.
          values: [0, 1, 2, 3, 4, 5],
          labels: ['0', '1', '2', '3', '4', '5'],
          secondary: [0, 1, 0, 2, 1, 2, 3, 4, 3, 5, 4, 5],
          // Only the three edges inside the source's own triangle are walked.
          secondaryMarks: [0, 1, 2],
          marks: [0, 1, 2],
          cursors: [{ at: 5, label: 'unstamped', tone: 'pivot' }],
          band: { label: 'queue empty ⇒ no path' },
          note: 'three pops, then nothing',
        }),
        motifIds: [...HAS_PATH_MOTIFS, 'component-count', 'drain-at-end'],
      },
      {
        id: 'has-path-quit-too-early',
        title: 'Quit Too Early',
        trigger: 'One non-dst neighbor proves nothing',
        story:
          'The pop order runs 0, 1, 2, 3, 4, and quitting the moment a neighbor is not 5 stops on node 0’s first neighbor 1, while the real answer arrives four pops later when node 4 reads 5 out of its own row.',
        art: drawn({
          archetype: 'queue',
          caption: 'the answer is four pops on',
          // Every node the queue actually serves before dst is found.
          values: [0, 1, 2, 3, 4],
          labels: ['0', '1', '2', '3', '4'],
          marks: [4],
          focus: 1,
          cursors: [{ at: 1, label: 'not 5 → false?', tone: 'pivot' }],
          band: { from: 1, to: 4, label: 'node 4 is the one that finds 5' },
          note: 'early quit: false',
        }),
        motifIds: [...HAS_PATH_MOTIFS, 'queue-lane', 'drain-at-end'],
      },
    ],
  },
  {
    problem: requireGraphSearchProblem('imp-0-06-print-all-paths-from-source-to-destination'),
    eyebrow: 'Snapshot, then undo',
    method: 'DFS backtracking · the path is the state',
    accent: 'amber',
    requiredMotifIds: ALL_PATHS_MOTIFS,
    samples: [
      {
        id: 'all-paths-push-before-you-look',
        title: 'Push Before Looking',
        trigger: 'Push, read the row, then pop it back',
        story:
          'Descending 0, 1, 3 the path list grows by one node per open call, and stepping onto 5 makes it read 0, 1, 3, 5, so the snapshot is taken before a single pop happens and the first of three paths is banked.',
        art: drawn({
          archetype: 'rail',
          caption: 'the open calls, in order',
          // adj = [[1,2],[3],[3,4],[5],[5],[]]: the path list on the first arrival at dest 5.
          values: [0, 1, 3, 5],
          labels: ['0', '1', '3', '5'],
          marks: [0, 1, 2],
          cursors: [{ at: 3, label: 'snapshot', tone: 'write', step: 0 }],
          band: { from: 0, to: 3, label: 'path = [0, 1, 3, 5]' },
          note: 'then pop 5, pop 3, pop 1',
        }),
        motifIds: [...ALL_PATHS_MOTIFS, 'choice-fork', 'snapshot-copy'],
      },
      {
        id: 'all-paths-three-snapshots',
        title: 'Three Snapshots',
        trigger: 'Copy at dest, or they all alias',
        story:
          'The three answers 0-1-3-5, 0-2-3-5 and 0-2-4-5 are three separate copies of one list taken at three different arrivals at node 5, and node 3 appears in two of them because nothing outside the current path is ever marked.',
        art: drawn({
          archetype: 'layers',
          caption: 'three copies of one list',
          // The three emitted paths, stacked one row each.
          values: [0, 1, 3, 5, 0, 2, 3, 5, 0, 2, 4, 5],
          labels: ['0', '1', '3', '5', '0', '2', '3', '5', '0', '2', '4', '5'],
          secondary: [4, 4, 4],
          secondaryLabels: ['1st', '2nd', '3rd'],
          // The arrival at dest that triggered each copy.
          marks: [3, 7, 11],
          focus: 11,
          band: { label: 'node 3 is reused by two of them' },
          note: '3 paths',
        }),
        motifIds: [...ALL_PATHS_MOTIFS, 'snapshot-copy', 'record-every-node'],
      },
      {
        id: 'all-paths-one-visited-set',
        title: 'One Visited Set',
        trigger: 'Global stamps make this reachability',
        story:
          'Node 3 lies on both 0, 1, 3, 5 and 0, 2, 3, 5, so a global visited set that stamps 3 during the first descent locks the second one out and the printout stops at 2 paths where 3 exist.',
        art: drawn({
          archetype: 'graph',
          caption: 'a global stamp eats a path',
          // adj = [[1,2],[3],[3,4],[5],[5],[]], src 0, dest 5.
          values: [0, 1, 2, 3, 4, 5],
          labels: ['0', '1', '2', '3', '4', '5'],
          // Edge pairs: 0→1, 0→2, 1→3, 2→3, 2→4, 3→5, 4→5.
          secondary: [0, 1, 0, 2, 1, 3, 2, 3, 2, 4, 3, 5, 4, 5],
          // The first descent: 0→1, 1→3, 3→5.
          secondaryMarks: [0, 2, 5],
          // Stamped on the first descent; dest 5 is not stamped, or even 0, 2, 4, 5 would be lost.
          marks: [0, 1, 3],
          focus: 3,
          cursors: [{ at: 3, label: 'stamped forever', tone: 'pivot' }],
          band: { label: '0, 2, 3, 5 never printed' },
          note: 'answers 2 paths',
        }),
        motifIds: [...ALL_PATHS_MOTIFS, 'seen-set', 'station-stamp'],
      },
    ],
  },
  {
    problem: requireGraphSearchProblem('imp-0-02-clone-graph'),
    eyebrow: 'Twin before the walk',
    method: 'DFS · memo the shell, then wire the spokes',
    accent: 'ice',
    requiredMotifIds: CLONE_MOTIFS,
    samples: [
      {
        id: 'clone-graph-file-the-twin',
        title: 'File The Twin',
        trigger: 'Map it empty, then walk its spokes',
        story:
          'Cloning node 2 files an empty-listed 2′ into the cubby beside 0′ and 1′ before a single one of node 2’s neighbors 0, 1 and 4 is followed, so the map already holds 2′ while its neighbor list is still empty.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'shell filed, then recurse',
          // One cubby per original node; a filled cubby holds its copy.
          values: [0, 1, 2, 3, 4],
          labels: ['0′', '1′', '2′', '', ''],
          marks: [0, 1],
          focus: 2,
          // What the recursion is holding at this instant.
          secondary: [2],
          secondaryLabels: ['shell of 2'],
          band: { label: '2′ exists before 2’s spokes are read' },
          note: 'nodes 3 and 4 unfiled',
        }),
        motifIds: [...CLONE_MOTIFS, 'check-before-store', 'shadow-structure'],
      },
      {
        id: 'clone-graph-cycle-finds-shell',
        title: 'The Triangle Closes',
        trigger: 'Neighbor already mapped? Return the copy',
        story:
          'Cloning 0 descends into 1 and then into 2, whose row lists 0 again, and because 0′ is already in the map that lookup hands back 0′ instead of building a second copy of 0, so the count settles at 5 cloned.',
        art: drawn({
          archetype: 'graph',
          caption: 'the triangle closes',
          // adj = [[1,2],[0,2,3],[0,1,4],[1,4],[2,3]].
          values: [0, 1, 2, 3, 4],
          labels: ['0', '1', '2', '3', '4'],
          // Edge pairs: 0-1, 0-2, 1-2, 1-3, 2-4, 3-4.
          secondary: [0, 1, 0, 2, 1, 2, 1, 3, 2, 4, 3, 4],
          // The descent 0→1, 1→2 and the back edge 2→0 that closes it.
          secondaryMarks: [0, 2, 1],
          marks: [0, 1, 2],
          focus: 2,
          cursors: [{ at: 0, label: 'map hit', tone: 'read' }],
          band: { label: '5 cloned, never 6' },
          note: '2′ appends 0′',
        }),
        motifIds: [...CLONE_MOTIFS, 'seen-set', 'cycle-loop'],
      },
      {
        id: 'clone-graph-memo-too-late',
        title: 'Memo Too Late',
        trigger: 'Map after recursing? No base case',
        story:
          'With the map written only after the recursion returns, clone(0) calls clone(1), whose row opens with 0 again, so clone(0) is entered a second time with the map still empty and the chain 0, 1, 0, 1 never bottoms out.',
        art: drawn({
          archetype: 'rail',
          caption: 'memo after = no base case',
          // The calls in order, bouncing across edge 0–1; the open last slot never closes.
          values: [0, 1, 0, 1, 0, 1],
          labels: ['0', '1', '0', '1', '0', '…'],
          marks: [0, 1],
          hollowMarks: [5],
          cursors: [{ at: 2, label: 'map still empty', tone: 'pivot' }],
          band: { from: 2, to: 5, label: 'one undirected edge is cycle enough' },
          note: 'stack overflow, not 5',
        }),
        motifIds: [...CLONE_MOTIFS, 'call-stack-frames', 'cycle-loop'],
      },
    ],
  },
  {
    problem: requireGraphSearchProblem('imp-10-word-ladder'),
    eyebrow: 'Neighbors nobody stored',
    method: 'BFS levels · 26 × L candidates per word',
    accent: 'amber',
    requiredMotifIds: WORD_LADDER_MOTIFS,
    samples: [
      {
        id: 'word-ladder-three-dials',
        title: 'Three Dials',
        trigger: 'Spin each slot a–z, keep the set hits',
        story:
          'Standing on hit the search turns each of the three dials through a to z in turn, and of the seventy-five strings it spells — each dial skips its own letter — only hot appears in the word set, so hot is the entire neighbor list of hit.',
        art: drawn({
          archetype: 'rail',
          caption: 'seventy-five tries, one hit',
          // The three character slots of "hit".
          values: [0, 1, 2],
          labels: ['h', 'i', 't'],
          // The slot whose swap lands inside the word set.
          marks: [1],
          cursors: [
            { at: 0, label: 'a–z', tone: 'read', step: 0 },
            { at: 1, label: 'i → o', tone: 'write', step: 0 },
            { at: 2, label: 'a–z', tone: 'read', step: 0 },
          ],
          band: { from: 0, to: 2, label: 'only hot is in the set' },
          note: 'no adjacency list exists',
        }),
        motifIds: [...WORD_LADDER_MOTIFS, 'state-tuple', 'seen-set'],
      },
      {
        id: 'word-ladder-five-rungs',
        title: 'Five Rungs',
        trigger: 'The rung is the level, level is the answer',
        story:
          'Each word’s rung is the level it first appears on — hit 1, hot 2, dot and lot 3, dog and log 4, cog 5 — and both dog and log offer cog, so cog is generated twice and queued once.',
        art: drawn({
          archetype: 'ladder',
          caption: 'the rung is the level',
          // Level at which BFS first reaches each word.
          values: [1, 2, 3, 3, 4, 4, 5],
          labels: ['hit', 'hot', 'dot', 'lot', 'dog', 'log', 'cog'],
          // One shortest ladder: hit, hot, dot, dog, cog.
          marks: [0, 1, 2, 4, 6],
          // Both level-4 words generate cog.
          secondaryMarks: [4, 5],
          focus: 6,
          cursors: [{ at: 6, label: 'level 5', tone: 'write' }],
          band: { label: 'ladder 5' },
          note: 'lot and log are the twin route',
        }),
        motifIds: [...WORD_LADDER_MOTIFS, 'frozen-level', 'open-frontier'],
      },
      {
        id: 'word-ladder-counted-the-changes',
        title: 'Counted The Changes',
        trigger: 'Answer is plates, not the dial turns',
        story:
          'The ladder hit, hot, dot, dog, cog hangs four single-letter changes between five door plates, so a level counter that starts hit at 0 hands back 4 while the statement asks for the plate count 5.',
        art: drawn({
          archetype: 'chain',
          caption: 'four links, five plates',
          // The winning ladder as a chain of door plates.
          values: [0, 1, 2, 3, 4],
          labels: ['hit', 'hot', 'dot', 'dog', 'cog'],
          marks: [0, 4],
          // Every link is one letter changed.
          secondaryMarks: [0, 1, 2, 3],
          focus: 4,
          cursors: [{ at: 0, label: 'seed at 1', tone: 'pivot' }],
          band: { label: '4 changes, 5 words' },
          note: 'off by one prints 4',
        }),
        motifIds: [...WORD_LADDER_MOTIFS, 'index-not-value', 'state-tuple'],
      },
    ],
  },
  {
    problem: requireGraphSearchProblem('imp-3-remove-invalid-parentheses'),
    eyebrow: 'One deletion per level',
    method: 'BFS over strings · finish the level',
    accent: 'ice',
    requiredMotifIds: REMOVE_PARENS_MOTIFS,
    samples: [
      {
        id: 'remove-parens-peel-one-char',
        title: 'Peel One Char',
        trigger: 'Every index is one child, letters aside',
        story:
          'Cutting one character at each of the seven indices of ()())() spells seven children, and cuts 3 and 4 both spell ()()() because the two closers are interchangeable, so the level holds six distinct strings.',
        art: drawn({
          archetype: 'rail',
          caption: 'one cut per child',
          // The seven indices of "()())()".
          values: [0, 1, 2, 3, 4, 5, 6],
          labels: ['(', ')', '(', ')', ')', '(', ')'],
          // The two cuts that spell the same child.
          marks: [3, 4],
          cursors: [
            { at: 3, label: 'cut 3', tone: 'write', step: 0 },
            { at: 4, label: 'cut 4', tone: 'write', step: 0 },
          ],
          band: { from: 0, to: 6, label: '7 cuts, 6 distinct children' },
          note: 'both spell ()()()',
        }),
        motifIds: [...REMOVE_PARENS_MOTIFS, 'choice-fork', 'duplicate-skip'],
      },
      {
        id: 'remove-parens-finish-the-level',
        title: 'Finish The Level',
        trigger: 'One validates? Sweep the whole row',
        story:
          'Level 1 holds the six distinct single-cut children of ()())() — cut 4 repeats cut 3 and the seen-set never queues it — and cut 1 spells (())() while cut 3 spells ()()(), so sweeping the whole row returns exactly the two answers.',
        art: drawn({
          archetype: 'layers',
          caption: 'the level is the answer',
          // Level 0 is the input; level 1 is one distinct child per deleted index (cut 4 = cut 3).
          values: [0, 1, 2, 3, 4, 5, 6],
          labels: ['s', '−0', '−1', '−2', '−3', '−5', '−6'],
          secondary: [1, 6],
          secondaryLabels: ['0 cuts', '1 cut'],
          // The children that pass the balance test.
          marks: [2, 4],
          focus: 2,
          band: { label: 'cuts 1 and 3 validate; cut 4 was a repeat' },
          note: 'two distinct answers',
        }),
        motifIds: [...REMOVE_PARENS_MOTIFS, 'frozen-level', 'record-at-leaf'],
      },
      {
        id: 'remove-parens-first-hit-quits',
        title: 'First Hit Quits',
        trigger: 'Returning on the first valid loses siblings',
        story:
          'Scanning level 1 the search validates cut 1, the string (())(), before it ever reaches cut 3, so returning on the spot abandons ()()() and prints one answer where the problem asks for two.',
        art: drawn({
          archetype: 'queue',
          caption: 'returning at the first valid',
          // The level-1 queue, in the order the cuts were generated (cut 4 repeats cut 3, never queued).
          values: [0, 1, 2, 3, 4, 5],
          labels: ['−0', '−1', '−2', '−3', '−5', '−6'],
          marks: [1, 3],
          focus: 1,
          cursors: [{ at: 1, label: 'valid → return?', tone: 'pivot' }],
          band: { from: 1, to: 3, label: '()()() is still behind it' },
          note: 'prints 1 of 2',
        }),
        motifIds: [...REMOVE_PARENS_MOTIFS, 'drain-at-end', 'duplicate-skip'],
      },
    ],
  },
  {
    problem: requireGraphSearchProblem('imp-2-alien-dictionary'),
    eyebrow: 'Order hides in the mismatch',
    method: 'First-mismatch edges · Kahn’s queue',
    accent: 'amber',
    requiredMotifIds: ALIEN_DICT_MOTIFS,
    samples: [
      {
        id: 'alien-dict-first-mismatch-only',
        title: 'First Mismatch Only',
        trigger: 'Stop at the split; the rest says nothing',
        story:
          'The pair wrt and wrf agrees on w and r and splits at index 2, so it proves t → f and nothing more, and the four adjacent pairs of the five words yield exactly four edges: t → f, w → e, r → t and e → r.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'one edge per pair',
          // Top lane: the sorted words, in the order they were given.
          values: [0, 1, 2, 3, 4],
          labels: ['wrt', 'wrf', 'er', 'ett', 'rftt'],
          // Bottom lane: the single edge each adjacent pair proves.
          secondary: [0, 1, 2, 3],
          secondaryLabels: ['t→f', 'w→e', 'r→t', 'e→r'],
          marks: [0, 1],
          secondaryMarks: [0],
          cursors: [{ at: 0, label: 'split at index 2', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 1 },
          note: '5 words, 4 edges',
        }),
        motifIds: [...ALIEN_DICT_MOTIFS, 'generated-neighbour', 'sorted-rails'],
      },
      {
        id: 'alien-dict-zero-in-degree',
        title: 'Zero In-Degree',
        trigger: 'Emit whatever nothing points at',
        story:
          'Only w has an empty in-degree column, so Kahn seeds the queue with w alone; emitting w drops e to zero, e drops r, r drops t and t drops f, and the departure board spells wertf.',
        art: drawn({
          archetype: 'graph',
          caption: 'the board empties in a line',
          // The five letters of the alien alphabet.
          values: [0, 1, 2, 3, 4],
          labels: ['w', 'e', 'r', 't', 'f'],
          // Edge pairs: w→e, e→r, r→t, t→f.
          secondary: [0, 1, 1, 2, 2, 3, 3, 4],
          secondaryMarks: [0, 1, 2, 3],
          marks: [0, 1, 2, 3, 4],
          focus: 0,
          cursors: [{ at: 0, label: 'in-degree 0', tone: 'read' }],
          band: { label: 'emits w e r t f' },
          note: 'a single chain, one order',
        }),
        motifIds: [...ALIEN_DICT_MOTIFS, 'open-frontier', 'cycle-verdict'],
      },
      {
        id: 'alien-dict-prefix-impossible',
        title: 'Prefix Impossible',
        trigger: 'Words ran out? That is not “no edge”',
        story:
          'In the list abc then ab the comparison matches a and then b and the shorter word simply ends, so a loop hunting only for a mismatch records no edge and Kahn emits abc, when a longer word sorting before its own prefix has no alphabet at all.',
        art: drawn({
          archetype: 'rail',
          caption: 'the shorter word runs out',
          // The three positions of "abc" against the two of "ab".
          values: [0, 1, 2],
          labels: ['a', 'b', 'c'],
          marks: [0, 1],
          cursors: [{ at: 2, label: 'ab ended here', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'match, match, then nothing' },
          note: 'answer must be ""',
        }),
        motifIds: [...ALIEN_DICT_MOTIFS, 'cycle-verdict', 'length-gate'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
