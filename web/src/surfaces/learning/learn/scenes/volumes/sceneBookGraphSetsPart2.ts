import { requireGraphSetsProblem } from '../problems/sceneGraphSetsProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const SUBSET_COMPONENT_MOTIFS = [
  'implicit-node',
  'set-representative',
  'component-count',
] as const satisfies readonly SceneMotifId[];

const RECIPES_MOTIFS = [
  'in-degree-board',
  'open-frontier',
  'emitted-order',
] as const satisfies readonly SceneMotifId[];

const DETECT_CYCLE_MOTIFS = [
  'path-stack',
  'cycle-verdict',
  'discovery-clock',
] as const satisfies readonly SceneMotifId[];

const DEGREE_MOTIFS = [
  'degree-tally',
  'frequency-ledger',
  'group-answer',
] as const satisfies readonly SceneMotifId[];

const NETWORK_RANK_MOTIFS = [
  'degree-tally',
  'shared-edge-discount',
  'seen-set',
] as const satisfies readonly SceneMotifId[];

export const GRAPH_SETS_SCENE_ENTRIES_PART_2 = [
  {
    problem: requireGraphSetsProblem('imp-1-subset-component'),
    eyebrow: 'Bits are the nodes',
    method: 'Skip or take · a bit DSU per subset',
    accent: 'amber',
    requiredMotifIds: SUBSET_COMPONENT_MOTIFS,
    samples: [
      {
        id: 'subset-component-bits-hold-hands',
        title: 'Bits Hold Hands',
        trigger: 'Union a number’s own set bits together',
        story:
          'Taking 3, 6, 5, 8, 24, 32 and 96 in one subset, 3 ties bits 0 and 1, 6 ties bits 1 and 2, 5 finds 0 and 2 already joined, 24 ties 3 and 4, 96 ties 5 and 6, and the single-bit 8 and 32 tie nothing — four merges, so this subset counts 64 − 4 = 60.',
        art: drawn({
          archetype: 'forest',
          caption: 'union the set bits',
          // Set size stored at each bit; only the three roots are read.
          values: [1, 1, 3, 1, 2, 1, 2],
          labels: ['b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6'],
          // Each lit bit under the root find() returns; root(first) hangs under root(other).
          secondary: [2, 2, 2, 4, 4, 6, 6],
          secondaryLabels: ['from 3, 6, 5', 'from 8, 24', 'from 32, 96'],
          marks: [2, 4, 6],
          focus: 2,
          band: { label: 'the DSU holds bits, never numbers' },
          note: '4 merges: 64 − 4 = 60',
        }),
        motifIds: [...SUBSET_COMPONENT_MOTIFS, 'bit-lamps', 'union-by-size'],
      },
      {
        id: 'subset-component-numbers-point-home',
        title: 'Numbers Point Home',
        trigger: 'Read a number through any one of its bits',
        story:
          '3, 6 and 5 all resolve through bit 0’s root, 8 and 24 both resolve through bit 3’s root, and 32 with 96 resolve through bit 5’s, so the seven numbers between them name three distinct roots and the count is 3.',
        art: drawn({
          archetype: 'graph',
          caption: 'the numbers, not the bits',
          values: [3, 6, 5, 8, 24, 32, 96],
          labels: ['3', '6', '5', '8', '24', '32', '96'],
          // A pair is drawn wherever two numbers share a set bit.
          secondary: [0, 1, 0, 2, 1, 2, 3, 4, 5, 6],
          secondaryMarks: [0, 1, 2, 3, 4],
          marks: [0, 3, 5],
          focus: 0,
          band: { label: '3 distinct roots → 3 components' },
          note: '7 numbers, 3 roots',
        }),
        motifIds: [...SUBSET_COMPONENT_MOTIFS, 'group-answer'],
      },
      {
        id: 'subset-component-untouched-slots',
        title: 'Untouched Slots',
        trigger: 'Never count roots in the DSU array',
        story:
          'Only bits 0 through 6 are ever lit by 3, 6, 5, 8, 24, 32 and 96, so the 64-slot structure still holds 57 bits that are their own root, and scanning it for roots answers 60 where the numbers name 3.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'untouched bits still count',
          // 1 where some number lit the bit; the last cubby stands for bits 7..63.
          values: [1, 1, 1, 1, 1, 1, 1, 0],
          labels: ['b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7…b63'],
          marks: [0, 1, 2, 3, 4, 5, 6],
          secondary: [3],
          secondaryLabels: ['real answer'],
          focus: 7,
          band: { label: '57 slots nobody ever set' },
          note: 'array scan says 60',
        }),
        motifIds: [...SUBSET_COMPONENT_MOTIFS, 'bit-lamps', 'frequency-ledger'],
      },
    ],
  },
  {
    problem: requireGraphSetsProblem('imp-15-find-all-possible-recipes-from-given-supplies'),
    eyebrow: 'The shelf only grows',
    method: 'Kahn’s peel · push when the count hits zero',
    accent: 'ice',
    requiredMotifIds: RECIPES_MOTIFS,
    samples: [
      {
        id: 'recipes-count-hits-zero',
        title: 'Count Hits Zero',
        trigger: 'Ingredient delivered? Drop one tick',
        story:
          'yeast, flour and meat stand on the board with no ticks against them, bread waits on two ticks and sandwich on two, and clearing bread’s pair turns bread itself into the delivery that clears one of sandwich’s.',
        art: drawn({
          archetype: 'tally',
          caption: 'two ticks each',
          // Indegree of every name: supplies owe nothing, recipes owe their ingredients.
          values: [0, 0, 0, 2, 2],
          labels: ['yeast', 'flour', 'meat', 'bread', 'sandwich'],
          marks: [3],
          band: { from: 3, to: 4 },
          note: 'supplies start at zero',
        }),
        motifIds: [...RECIPES_MOTIFS, 'implicit-node', 'clone-mirror'],
      },
      {
        id: 'recipes-shelf-then-board',
        title: 'Shelf Then Board',
        trigger: 'Peel a round, then peel the next',
        story:
          'Round zero hands over yeast, flour and meat, round one emits bread the moment its second tick clears, and round two emits sandwich, whose bread and meat have both landed, so the queue empties with 2 made.',
        art: drawn({
          archetype: 'layers',
          caption: 'one round per peel',
          values: [0, 1, 2, 3, 4],
          labels: ['yeast', 'flour', 'meat', 'bread', 'sandwich'],
          // Frontier sizes: three supplies, then bread, then sandwich.
          secondary: [3, 1, 1],
          secondaryLabels: ['supplies', 'round 1', 'round 2'],
          marks: [0, 1, 2, 3, 4],
          focus: 4,
          band: { label: 'made 2' },
          note: 'the shelf never shrinks',
        }),
        motifIds: [...RECIPES_MOTIFS, 'level-count', 'visited-on-push'],
      },
      {
        id: 'recipes-tested-too-early',
        title: 'Tested Too Early',
        trigger: 'One sweep asks before bread lands',
        story:
          'A single sweep that measures every recipe against the supply list alone checks sandwich while the shelf holds only yeast, flour and meat, finds bread missing, and writes sandwich off for good, so it reports 1 made where the queue reports 2.',
        art: drawn({
          archetype: 'queue',
          caption: 'the shelf is still short',
          values: [0, 1, 2],
          labels: ['yeast', 'flour', 'meat'],
          marks: [0, 1, 2],
          cursors: [{ at: 2, label: 'sandwich tested here', tone: 'read', step: 0 }],
          band: { from: 0, to: 2, label: 'bread has not been made yet' },
          note: 'answers 1, not 2',
        }),
        motifIds: [...RECIPES_MOTIFS, 'one-pass-only', 'seen-set'],
      },
    ],
  },
  {
    problem: requireGraphSetsProblem('imp-23-detect-cycle'),
    eyebrow: 'Grey is the path you stand on',
    method: 'Three states · an edge into grey',
    accent: 'amber',
    requiredMotifIds: DETECT_CYCLE_MOTIFS,
    samples: [
      {
        id: 'detect-cycle-three-states',
        title: 'Three States',
        trigger: 'Unseen, on stack, finished',
        story:
          'The walk down 0, 1 and 3 has just returned from node 4 and stamped it black, so three rooms stand grey on the current path, one stands black and finished, node 2 has not been entered at all, and a single visited flag would blur black against grey.',
        art: drawn({
          archetype: 'modes',
          caption: 'one flag is not enough',
          // How many of the five nodes of adj = [[1,2],[3],[3],[4],[]] sit in each
          // state the instant node 4 returns: node 2 unseen, 0/1/3 grey, 4 black.
          values: [1, 3, 1],
          labels: ['unseen', 'on stack', 'finished'],
          secondaryLabels: ['enter', 'return'],
          marks: [1],
          focus: 1,
          band: { label: 'one visited flag cannot say which' },
          note: 'grey = the current path',
        }),
        motifIds: [...DETECT_CYCLE_MOTIFS, 'named-modes', 'station-stamp'],
      },
      {
        id: 'detect-cycle-edge-into-grey',
        title: 'Edge Into Grey',
        trigger: 'Neighbor still on the stack? True',
        story:
          'The walk stamps 0, then 1, then 2, and the edge 2 → 0 lands on a node still on the stack rather than a finished one, so the rope reaches straight back to an ancestor and the verdict is true before 2 → 3, the only plank onward, is even read.',
        art: drawn({
          archetype: 'graph',
          caption: 'the edge back to grey',
          values: [0, 1, 2, 3, 4],
          labels: ['0', '1', '2', '3', '4'],
          // Flat edge pairs of adj = [[1], [2], [0, 3], [4], []].
          secondary: [0, 1, 1, 2, 2, 0, 2, 3, 3, 4],
          secondaryMarks: [2],
          marks: [0, 1, 2],
          focus: 2,
          band: { label: 'cycle: true' },
          note: '0, 1, 2 still grey',
        }),
        motifIds: [...DETECT_CYCLE_MOTIFS, 'low-link', 'bridge-edge', 'finish-stack'],
      },
      {
        id: 'detect-cycle-diamond-not-loop',
        title: 'Diamond Not Loop',
        trigger: 'Visited is not the same as on stack',
        story:
          '0 sends the walk down 1 to node 3 and then down 2 to node 3 again, and the second arrival finds 3 finished rather than on the stack, so the directed verdict is false even though those same five rows read as undirected do close 0–1–3–2–0.',
        art: drawn({
          archetype: 'layers',
          caption: 'two paths, one node',
          values: [0, 1, 2, 3, 4],
          labels: ['0', '1', '2', '3', '4'],
          // Arrival order in frontiers: 0, then 1 and 2, then 3, then 4.
          secondary: [1, 2, 1, 1],
          secondaryLabels: ['start', 'from 0', 'from both', 'then'],
          marks: [3],
          focus: 3,
          band: { label: 'node 3 arrived at twice, still no cycle' },
          note: 'cycle: false',
        }),
        motifIds: [...DETECT_CYCLE_MOTIFS, 'station-stamp', 'named-modes'],
      },
    ],
  },
  {
    problem: requireGraphSetsProblem('imp-22-find-degree-of-vertex'),
    eyebrow: 'Read the row',
    method: 'Row length · in plus out when directed',
    accent: 'ice',
    requiredMotifIds: DEGREE_MOTIFS,
    samples: [
      {
        id: 'degree-vertex-row-length',
        title: 'Row Length',
        trigger: 'Undirected degree is just the row length',
        story:
          'The six rows hold 3, 2, 4, 2, 2 and 1 neighbors, row 2 tallest at four ticks, and the six counts add to 14, exactly twice the seven roads — an adjacency list that fails that check was built wrong.',
        art: drawn({
          archetype: 'tally',
          caption: 'six rows, fourteen ticks',
          // Row lengths of adj = [[1,2,3],[0,2],[0,1,3,4],[0,2],[2,5],[4]].
          values: [3, 2, 4, 2, 2, 1],
          labels: ['0', '1', '2', '3', '4', '5'],
          marks: [2],
          band: { from: 0, to: 5 },
          note: 'deg(2) = 4',
        }),
        motifIds: [...DEGREE_MOTIFS, 'running-total'],
      },
      {
        id: 'degree-vertex-four-spokes',
        title: 'Four Spokes',
        trigger: 'Count the spokes standing at the hub',
        story:
          'Vertex 2 is touched by the road to 0, the road to 1, the road to 3 and the road to 4, and each of those roads also writes a 2 into the other vertex’s row, so deg(2) reads 4 with no road counted from both ends.',
        art: drawn({
          archetype: 'graph',
          caption: 'spokes at the hub',
          values: [0, 1, 2, 3, 4, 5],
          labels: ['0', '1', '2', '3', '4', '5'],
          // Seven roads as flat pairs.
          secondary: [0, 1, 0, 2, 0, 3, 1, 2, 2, 3, 2, 4, 4, 5],
          secondaryMarks: [1, 3, 4, 5],
          marks: [0, 1, 3, 4],
          focus: 2,
          band: { label: 'deg(2) = 4' },
          note: '7 roads, 14 row slots',
        }),
        motifIds: [...DEGREE_MOTIFS, 'seen-set'],
      },
      {
        id: 'degree-vertex-half-the-story',
        title: 'Half The Story',
        trigger: 'Directed? The row is out-degree only',
        story:
          'Read as directed, row 2 still lists 0, 1, 3 and 4 as out-edges, while the four in-edges arriving from those same vertices live in their rows instead, so len(adj[2]) answers 4 where in plus out is 8.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the row is only half',
          // Top lane: out-degree per vertex. Bottom lane: in-degree per vertex.
          values: [3, 2, 4, 2, 2, 1],
          labels: ['0', '1', '2', '3', '4', '5'],
          secondary: [3, 2, 4, 2, 2, 1],
          secondaryLabels: ['0', '1', '2', '3', '4', '5'],
          marks: [2],
          secondaryMarks: [2],
          cursors: [
            { at: 2, label: 'out 4', tone: 'read', step: 0 },
            { at: 2, label: 'in 4', tone: 'write', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 5 },
          note: 'in + out = 8',
        }),
        motifIds: [...DEGREE_MOTIFS, 'in-degree-board', 'parallel-scan'],
      },
    ],
  },
  {
    problem: requireGraphSetsProblem('imp-17-maximal-network-rank'),
    eyebrow: 'Give back the shared road',
    method: 'Degree pairs · minus one when joined',
    accent: 'amber',
    requiredMotifIds: NETWORK_RANK_MOTIFS,
    samples: [
      {
        id: 'network-rank-the-shared-road',
        title: 'The Shared Road',
        trigger: 'Pair joined by a road? Subtract one',
        story:
          'City 1 has three roads and city 2 has two, but the road 1–2 is one road sitting inside both of those counts, so the pair is worth 3 plus 2 minus 1, and only the road set can force that 4.',
        art: drawn({
          archetype: 'graph',
          caption: 'one road, counted twice',
          values: [0, 1, 2, 3, 4],
          labels: ['0', '1', '2', '3', '4'],
          // Five roads of adj = [[1,2],[0,2,3],[0,1],[1,4],[3]] as flat pairs.
          secondary: [0, 1, 0, 2, 1, 2, 1, 3, 3, 4],
          secondaryMarks: [2],
          marks: [1, 2],
          focus: 1,
          band: { label: '3 + 2 − 1 = 4' },
          note: 'the discount is exactly 1',
        }),
        motifIds: [...NETWORK_RANK_MOTIFS, 'frequency-ledger'],
      },
      {
        id: 'network-rank-best-pair-wins',
        title: 'Best Pair Wins',
        trigger: 'Scan every pair · keep the best seen',
        story:
          'In the six-city run the joined hubs 0·2, 0·3 and 2·3 each sum to 6 and hand one back, while 0·4 and 2·4 have no road between them and keep their 5 whole, so the running best settles on 5 from either side.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'raw sum, then the discount',
          // Top lane: deg[i] + deg[j]. Bottom lane: the rank after the discount.
          values: [6, 6, 6, 5, 5],
          labels: ['0·2', '0·3', '2·3', '0·4', '2·4'],
          secondary: [5, 5, 5, 5, 5],
          secondaryLabels: ['5', '5', '5', '5', '5'],
          marks: [3, 4],
          secondaryMarks: [0, 1, 2],
          cursors: [{ at: 3, label: 'no road: keeps 5', tone: 'write', step: 0 }],
          band: { from: 0, to: 2 },
          note: 'max rank 5',
        }),
        motifIds: [...NETWORK_RANK_MOTIFS, 'running-best', 'group-answer'],
      },
      {
        id: 'network-rank-five-is-wrong',
        title: 'Five Is Wrong',
        trigger: 'No road set? Every joined pair lies',
        story:
          'Without the road set, six of the five-city run’s ten pairs read 5, 4, 5, 5, 4 and 4, and the four joined ones among them each keep a road they have already counted twice, so the reported maximum is 5 where every real rank caps at 4.',
        art: drawn({
          archetype: 'rail',
          caption: 'five is the wrong answer',
          // deg[i] + deg[j] before any discount, for six of the ten pairs.
          values: [5, 4, 5, 5, 4, 4],
          labels: ['0·1', '0·2', '1·2', '1·3', '1·4', '2·3'],
          marks: [0, 1, 2, 3],
          hollowMarks: [4, 5],
          cursors: [{ at: 2, label: 'road 1–2 counted twice', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 3, label: 'each of these owes one back' },
          note: 'true max is 4',
        }),
        motifIds: [...NETWORK_RANK_MOTIFS, 'frequency-ledger', 'running-best'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
