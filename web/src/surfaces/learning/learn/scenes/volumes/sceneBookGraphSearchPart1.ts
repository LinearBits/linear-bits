import { requireGraphSearchProblem } from '../problems/sceneGraphSearchProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const GRAPH_SEARCH_SCENE_ENTRIES_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
