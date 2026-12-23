import { requireGraphGridProblem } from '../problems/sceneGraphGridProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const FLOYD_MOTIFS = [
  'all-pairs-relax',
  'edge-relaxation',
  'tentative-distance',
] as const satisfies readonly SceneMotifId[];

const DETONATE_MOTIFS = [
  'generated-neighbour',
  'implicit-node',
  'squared-distance',
] as const satisfies readonly SceneMotifId[];

const NODE_SEQUENCE_MOTIFS = [
  'degree-tally',
  'shared-edge-discount',
  'prune-gate',
] as const satisfies readonly SceneMotifId[];

const BRIDGE_MOTIFS = [
  'discovery-clock',
  'low-link',
  'bridge-edge',
] as const satisfies readonly SceneMotifId[];

export const GRAPH_GRID_SCENE_ENTRIES_PART_2 = [
  {
    problem: requireGraphGridProblem('imp-4-floyd-city-of-blinding-lights'),
    eyebrow: 'One more legal middleman',
    method: 'Floyd–Warshall · k outermost, then i, then j',
    accent: 'ice',
    requiredMotifIds: FLOYD_MOTIFS,
    samples: [
      {
        id: 'floyd-city-third-town',
        title: 'A Third Town',
        trigger: 'Is i → k → j cheaper than i → j?',
        story:
          'With city 2 allowed as a middleman, the route from 0 to 3 is repriced from 15, the 0 → 1 → 3 route found a round earlier, down to dist[0][2] + dist[2][3] = 5 + 4 = 9, and the road 1 → 3 that cost 12 is left unused.',
        art: drawn({
          archetype: 'graph',
          caption: 'a third town in the middle',
          // The four cities.
          values: [0, 1, 2, 3],
          labels: ['0', '1', '2', '3'],
          // Flat edge pairs: 0→1, 1→2, 2→3, 0→2, 1→3, 3→0.
          secondary: [0, 1, 1, 2, 2, 3, 0, 2, 1, 3, 3, 0],
          // The three roads the winning 0 → 3 route actually uses.
          secondaryMarks: [0, 1, 2],
          marks: [0, 1, 2, 3],
          focus: 2,
          cursors: [
            { at: 0, label: 'i', tone: 'left' },
            { at: 2, label: 'k', tone: 'pivot' },
            { at: 3, label: 'j', tone: 'right' },
          ],
          band: { label: '5 + 4 beats 15' },
          note: 'dist[0][3] = 9',
        }),
        motifIds: [...FLOYD_MOTIFS, 'settled-distance'],
      },
      {
        id: 'floyd-city-whole-table',
        title: 'The Whole Table',
        trigger: 'Every pair, read off, no re-run',
        story:
          'The finished table answers all sixteen pairs at once: row 0 reads 0, 3, 5, 9 and row 3 reads 5, 8, 10, 0, so 3 → 2 costs 10 by going the long way round through 0 and 1 rather than any direct road.',
        art: drawn({
          archetype: 'loom',
          caption: 'all pairs, one table',
          // dist[i][j] after the last round, row-major.
          values: [0, 3, 5, 9, 11, 0, 2, 6, 9, 12, 0, 4, 5, 8, 10, 0],
          labels: [
            'to 0',
            'to 1',
            'to 2',
            'to 3',
            'to 0',
            'to 1',
            'to 2',
            'to 3',
            'to 0',
            'to 1',
            'to 2',
            'to 3',
            'to 0',
            'to 1',
            'to 2',
            'to 3',
          ],
          secondaryLabels: ['from 0', 'from 1', 'from 2', 'from 3'],
          columns: 4,
          marks: [3],
          // The two halves the winning entry was built from.
          secondaryMarks: [2, 11],
          focus: 3,
          band: { label: 'dist[0][2] = 5, dist[2][3] = 4' },
          note: '16 answers',
        }),
        motifIds: [...FLOYD_MOTIFS, 'nonnegative-tracks'],
      },
      {
        id: 'floyd-city-mirrored-road',
        title: 'The Mirrored Road',
        trigger: 'One triple, one cell — not two',
        story:
          'The triple [3, 0, 5] is a one-way road into city 0, but seeding dist[0][3] as well as dist[3][0] hands city 0 a five-cost shortcut it does not own, and the table settles on 5 where the truth is 9.',
        art: drawn({
          archetype: 'grid',
          caption: 'a one-way road copied back',
          // The seed table; 40 stands in for ∞ so the picture keeps its shape.
          values: [0, 3, 8, 5, 40, 0, 2, 12, 40, 40, 0, 4, 5, 40, 40, 0],
          labels: ['0', '3', '8', '5', '∞', '0', '2', '12', '∞', '∞', '0', '4', '5', '∞', '∞', '0'],
          columns: 4,
          marks: [3, 12],
          // The real entry the mirror was copied from.
          secondaryMarks: [12],
          focus: 3,
          band: { label: '[3, 0, 5] only ever goes 3 → 0' },
          note: 'answers 5, truth 9',
        }),
        motifIds: [...FLOYD_MOTIFS, 'settled-distance'],
      },
    ],
  },
  {
    problem: requireGraphGridProblem('imp-16-detonate-the-maximum-bombs'),
    eyebrow: 'Radius makes the arrow',
    method: 'Squared distance edges · one flood per start',
    accent: 'amber',
    requiredMotifIds: DETONATE_MOTIFS,
    samples: [
      {
        id: 'detonate-rule-makes-edges',
        title: 'The Rule Makes Edges',
        trigger: 'd² ≤ r² — square it, never root it',
        story:
          'Bombs at (10,10), (13,13), (16,16) and (19,19) all carry radius 5, and since each neighboring pair is 18 apart squared against a reach of 25, arrows run both ways between neighbors, 0 ⇄ 1 ⇄ 2 ⇄ 3, while the pair 0, 2 at 72 gets none.',
        art: drawn({
          archetype: 'graph',
          caption: 'the rule makes the edges',
          // The five bombs.
          values: [0, 1, 2, 3, 4],
          labels: ['b0 r5', 'b1 r5', 'b2 r5', 'b3 r5', 'b4 r1'],
          // Flat edge pairs: only the neighbouring bombs reach one another.
          secondary: [0, 1, 1, 2, 2, 3],
          secondaryMarks: [0, 1, 2],
          marks: [0, 1, 2, 3],
          focus: 0,
          band: { label: '18 ≤ 25, but 72 > 25' },
          note: 'b4 is alone',
        }),
        motifIds: [...DETONATE_MOTIFS, 'seen-set'],
      },
      {
        id: 'detonate-count-per-start',
        title: 'Count Per Start',
        trigger: 'Flood from every bomb, keep the max',
        story:
          'In [[0,0,6],[4,0,1],[0,4,1],[20,20,1]] triggering b0 sets off b1 and b2 for three, but b1 and b2, with radius 1, set off only themselves, as does the far-off b3, so the four floods hand back 3.',
        art: drawn({
          archetype: 'tally',
          caption: 'one flood per bomb',
          // How many bombs each start detonates, including itself.
          values: [3, 1, 1, 1],
          labels: ['b0', 'b1', 'b2', 'b3'],
          marks: [0],
          band: { from: 0, to: 2 },
          note: 'max 3',
        }),
        motifIds: [...DETONATE_MOTIFS, 'component-count', 'flood-sink'],
      },
      {
        id: 'detonate-arrows-point-in',
        title: 'Arrows Point In',
        trigger: 'Both reach it — it reaches neither',
        story:
          'With bombs [[0,0,6],[5,0,1],[10,0,6]] the outer two each cover the little middle bomb at 25 against 36, but the middle bomb’s own reach of 1 covers nobody, so no chain ever crosses it and the largest blast is two.',
        art: drawn({
          archetype: 'graph',
          caption: 'arrows only point in',
          // Three bombs on a line: big, tiny, big.
          values: [0, 1, 2],
          labels: ['A r6', 'B r1', 'C r6'],
          // A → B and C → B; nothing leaves B, and A and C never reach each other.
          secondary: [0, 1, 2, 1],
          secondaryMarks: [0, 1],
          marks: [0, 1],
          focus: 0,
          band: { label: 'a component count answers 3' },
          note: 'true max 2',
        }),
        motifIds: [...DETONATE_MOTIFS, 'flood-sink', 'station-stamp'],
      },
    ],
  },
  {
    problem: requireGraphGridProblem('imp-19-maximum-score-of-a-node-sequence'),
    eyebrow: 'Enumerate the middle edge',
    method: 'Top-three shelves · nine pairs per edge',
    accent: 'ice',
    requiredMotifIds: NODE_SEQUENCE_MOTIFS,
    samples: [
      {
        id: 'node-seq-edge-in-the-middle',
        title: 'Edge In The Middle',
        trigger: 'Hang the chain off an edge',
        story:
          'Taking the edge (1, 2) as the middle of the chain, node 1 lends its neighbor 3 for the front and node 2 lends its neighbor 0 for the back, so the sequence 3–1–2–0 scores 8 + 2 + 9 + 5 = 24.',
        art: drawn({
          archetype: 'graph',
          caption: 'the edge is the middle',
          // The five nodes of scores [5,2,9,8,4].
          values: [5, 2, 9, 8, 4],
          labels: ['0·5', '1·2', '2·9', '3·8', '4·4'],
          // Flat edge pairs, in the order the input lists them.
          secondary: [0, 1, 1, 2, 2, 3, 0, 2, 1, 3, 2, 4],
          // The middle edge (1,2), plus the two spokes the chain borrows.
          secondaryMarks: [1, 3, 4],
          marks: [1, 2],
          focus: 1,
          cursors: [
            { at: 3, label: 'a', tone: 'left' },
            { at: 0, label: 'd', tone: 'right' },
          ],
          band: { label: '8 + 2 + 9 + 5' },
          note: 'score 24',
        }),
        motifIds: [...NODE_SEQUENCE_MOTIFS, 'largest-first'],
      },
      {
        id: 'node-seq-two-shelves',
        title: 'Two Shelves',
        trigger: 'Third-best is always still free',
        story:
          'Node 1’s shelf holds 2·9, 3·8, 0·5 and node 2’s holds 3·8, 0·5, 4·4 — the partner 1·2 ranked fourth and never made it on — so with 2 struck off the front takes 3, the back must skip 3 too and takes 0, and neither side ever needs a fourth candidate.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two shelves, spoke struck off',
          // Node 1's neighbours, by score, highest first.
          values: [9, 8, 5],
          labels: ['2·9', '3·8', '0·5'],
          // Node 2's three-slot shelf (its fourth spoke, node 1 at score 2, was dropped).
          secondary: [8, 5, 4],
          secondaryLabels: ['3·8', '0·5', '4·4'],
          marks: [1],
          secondaryMarks: [1],
          cursors: [{ at: 0, label: 'c — skip', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 2 },
          note: 'a = 3, d = 0',
        }),
        motifIds: [...NODE_SEQUENCE_MOTIFS, 'sort-then-scan'],
      },
      {
        id: 'node-seq-same-city-twice',
        title: 'Same City Twice',
        trigger: 'Four nodes means four different nodes',
        story:
          'Node 3 is the best free spoke on both sides of the middle edge (1, 2), so without the all-distinct check the chain 3–1–2–3 is scored at 8 + 2 + 9 + 8 = 27 and quietly outranks the real best of 24.',
        art: drawn({
          archetype: 'chain',
          caption: 'one city counted twice',
          // The scores the illegal chain adds up.
          values: [8, 2, 9, 8],
          labels: ['a = 3', 'b = 1', 'c = 2', 'd = 3'],
          marks: [0, 3],
          // The middle edge, still doing its job under an illegal chain.
          secondaryMarks: [1],
          focus: 3,
          cursors: [{ at: 3, label: 'node 3 again', tone: 'pivot' }],
          band: { label: 'a and d are the same node' },
          note: '27, and illegal',
        }),
        motifIds: [...NODE_SEQUENCE_MOTIFS, 'seen-set'],
      },
    ],
  },
  {
    problem: requireGraphGridProblem('imp-25-critical-connections-in-a-network'),
    eyebrow: 'The plank with no rope',
    method: 'Tarjan DFS · low[child] > disc[parent]',
    accent: 'amber',
    requiredMotifIds: BRIDGE_MOTIFS,
    samples: [
      {
        id: 'bridges-numbered-arrivals',
        title: 'Numbered Arrivals',
        trigger: 'Stamp on arrival, compare on return',
        story:
          'The DFS stamps 0, 1, 2, 3, 4 onto the five routers in the order it meets them, and node 2’s back edge to node 0 pulls its low down to 0 while node 3’s subtree finds nothing older than its own stamp of 3.',
        art: drawn({
          archetype: 'graph',
          caption: 'numbered arrival stamps',
          // Discovery stamp of each router.
          values: [0, 1, 2, 3, 4],
          labels: ['0·d0', '1·d1', '2·d2', '3·d3', '4·d4'],
          // Flat edge pairs: 0-1, 0-2, 1-2, 2-3, 3-4.
          secondary: [0, 1, 0, 2, 1, 2, 2, 3, 3, 4],
          // The two edges the test flags.
          secondaryMarks: [3, 4],
          marks: [0, 1, 2],
          focus: 3,
          cursors: [{ at: 2, label: 'low 0', tone: 'read' }],
          band: { label: 'the triangle has a rope back' },
          note: '2 bridges',
        }),
        motifIds: [...BRIDGE_MOTIFS, 'path-stack'],
      },
      {
        id: 'bridges-low-over-disc',
        title: 'Low Over Disc',
        trigger: 'low[child] strictly above disc[parent]',
        story:
          'Laying low under disc shows the verdict at a glance: low is 0, 0, 0, 3, 4 against disc 0, 1, 2, 3, 4, so only 3 over 2 and 4 over 3 come out strictly greater, and only those two cables are critical.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'low over disc',
          // Discovery stamps.
          values: [0, 1, 2, 3, 4],
          labels: ['d0', 'd1', 'd2', 'd3', 'd4'],
          // Low-links after the DFS unwinds.
          secondary: [0, 0, 0, 3, 4],
          secondaryLabels: ['0', '0', '0', '3', '4'],
          // Each parent stamp gated against the child low beneath it.
          marks: [2, 3],
          secondaryMarks: [3, 4],
          cursors: [
            { at: 3, label: '3 > 2', tone: 'write', lane: 'bottom', step: 0 },
            { at: 4, label: '4 > 3', tone: 'write', lane: 'bottom', step: 0 },
          ],
          band: { from: 2, to: 4 },
          note: 'strictly greater',
        }),
        motifIds: [...BRIDGE_MOTIFS, 'station-stamp'],
      },
      {
        id: 'bridges-two-cables',
        title: 'Two Cables',
        trigger: 'Skip the edge you came in on',
        story:
          'Two separate cables run between routers 0 and 1, so cutting either one changes nothing, yet a DFS that skips every neighbor whose id equals the parent throws the second cable away and reports 0–1 as critical alongside the genuine 1–2.',
        art: drawn({
          archetype: 'graph',
          caption: 'the parent is an edge',
          // Three routers.
          values: [0, 1, 2],
          labels: ['0', '1', '2'],
          // Two parallel cables 0-1, then the single cable 1-2.
          secondary: [0, 1, 0, 1, 1, 2],
          // Only the third cable is genuinely critical.
          secondaryMarks: [2],
          marks: [0, 1],
          focus: 1,
          band: { label: 'the second cable is never looked at' },
          note: 'reports 2, truth 1',
        }),
        motifIds: [...BRIDGE_MOTIFS, 'index-not-value'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
