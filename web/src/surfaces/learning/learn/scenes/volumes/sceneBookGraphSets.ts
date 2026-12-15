import { requireGraphSetsProblem } from '../problems/sceneGraphSetsProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The graphs that are really bookkeeping. Five of these never traverse anything:
 * they hang roots under roots and read one slot. Two peel an order off a board,
 * and two are arithmetic on the row lengths of an adjacency list. What every
 * spread here teaches is where the answer is *stored* — on a root, on a counter,
 * on a row — and what it costs to read it from the wrong place.
 */

const MERGING_COMMUNITIES_MOTIFS = [
  'set-representative',
  'union-by-size',
  'parent-chain',
] as const satisfies readonly SceneMotifId[];

const SIMILAR_STRINGS_MOTIFS = [
  'implicit-node',
  'generated-neighbour',
  'set-representative',
] as const satisfies readonly SceneMotifId[];

const EARLIEST_MOMENT_MOTIFS = [
  'time-ordered-edges',
  'component-count',
  'set-representative',
] as const satisfies readonly SceneMotifId[];

const GOOD_PATHS_MOTIFS = [
  'time-ordered-edges',
  'bottleneck-cost',
  'set-representative',
] as const satisfies readonly SceneMotifId[];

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

/** Roots, counters and row lengths: the graphs you answer without walking them. */
export const GRAPH_SETS_SCENE_ENTRIES = [
  {
    problem: requireGraphSetsProblem('imp-8-merging-communities'),
    eyebrow: 'The tally lives on the root',
    method: 'Union by size · Q reads size[root]',
    accent: 'amber',
    requiredMotifIds: MERGING_COMMUNITIES_MOTIFS,
    samples: [
      {
        id: 'merging-communities-smaller-hangs-under',
        title: 'Smaller Hangs Under',
        trigger: 'Two roots? Pour one tally into the other',
        story:
          'M 2 4 finds root 1 holding two members and root 3 holding two members, hangs one of them under the other, and pours its tally into the survivor, so a single slot now reads 4 while persons 2 and 4 keep the stale 1 they were seeded with.',
        art: drawn({
          archetype: 'forest',
          caption: 'two tallies become one',
          // Each person's stored size; only the four roots hold a number worth reading.
          values: [2, 1, 2, 1, 1, 1],
          labels: ['1', '2', '3', '4', '5', '6'],
          // Parent of each person, zero-indexed; a root is its own parent.
          secondary: [0, 0, 2, 2, 4, 5],
          // Indexed by root order — roots 1, 3, 5 and 6 in that order.
          secondaryLabels: ['size 2', 'size 2', 'size 1', 'size 1'],
          marks: [0, 2],
          focus: 0,
          band: { label: 'M 2 4 joins these two roots' },
          note: 'size 2 + size 2 = 4',
        }),
        motifIds: [...MERGING_COMMUNITIES_MOTIFS, 'multi-source-sum'],
      },
      {
        id: 'merging-communities-climb-then-read',
        title: 'Climb Then Read',
        trigger: 'Q x is one climb and one read',
        story:
          'Once M 4 5 closes the last gap, a query Q 6 climbs from person 6 through 5 to the root at person 1, repoints 6 straight at that root, and reads the one slot holding 6 without ever looking at the other five members.',
        art: drawn({
          archetype: 'forest',
          caption: 'one root, six members',
          // Stored sizes; persons 3 and 5 keep the stale 2 from their own merges,
          // and only root 1's 6 is ever read.
          values: [6, 1, 2, 1, 2, 1],
          labels: ['1', '2', '3', '4', '5', '6'],
          // After Q 6 flattens the last chain, everyone points straight at person 1,
          // the root union by size kept at every merge.
          secondary: [0, 0, 0, 0, 0, 0],
          secondaryLabels: ['size 6'],
          marks: [0],
          focus: 0,
          band: { label: 'Q 6 reads size[root] = 6' },
          note: 'the climb flattens the chain',
        }),
        motifIds: [...MERGING_COMMUNITIES_MOTIFS, 'path-compression', 'group-answer'],
      },
      {
        id: 'merging-communities-stale-tally',
        title: 'Stale Tally',
        trigger: 'size[a], not size[find(a)] — wrong slot',
        story:
          'M 2 4 hangs root 3 under root 1, but size[2] = size[1] + size[3] parks the merged 4 on person 2, who is not a root, while root 1 still reads 2, so the very next Q 3 climbs to 1 and answers 2 for a community of four.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'tally on the wrong slot',
          // Top lane: the size array as the buggy line leaves it — root 1 keeps
          // the stale 2 it earned from M 1 2, and the 4 lands on person 2.
          values: [2, 4, 2, 1, 1, 1],
          labels: ['1', '2', '3', '4', '5', '6'],
          // Bottom lane: the same array once the surviving root 1 is the one written to.
          secondary: [4, 1, 2, 1, 1, 1],
          secondaryLabels: ['1', '2', '3', '4', '5', '6'],
          marks: [1],
          secondaryMarks: [0],
          cursors: [{ at: 0, label: 'Q 3 reads here', tone: 'read', step: 0 }],
          band: { from: 0, to: 3 },
          note: 'answers 2, not 4',
        }),
        motifIds: [...MERGING_COMMUNITIES_MOTIFS, 'frequency-ledger'],
      },
    ],
  },
  {
    problem: requireGraphSetsProblem('imp-9-similar-string-groups'),
    eyebrow: 'One swap apart',
    method: 'Pair test · union, then count roots',
    accent: 'ice',
    requiredMotifIds: SIMILAR_STRINGS_MOTIFS,
    samples: [
      {
        id: 'similar-strings-two-slots-differ',
        title: 'Two Slots Differ',
        trigger: 'Count mismatches · abort at the third',
        story:
          'Laying tars over rats lights position 0, where t faces r, and position 2, where r faces t, and nothing else, so exactly two slots differ, one swap explains the pair, and the edge exists without anybody having stored it.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'exactly two mismatches',
          // 1 where the two strings disagree at that position.
          values: [1, 0, 1, 0],
          labels: ['t', 'a', 'r', 's'],
          secondary: [1, 0, 1, 0],
          secondaryLabels: ['r', 'a', 't', 's'],
          marks: [0, 2],
          secondaryMarks: [0, 2],
          cursors: [
            { at: 0, label: 't vs r', tone: 'read', step: 0 },
            { at: 2, label: 'r vs t', tone: 'read', step: 0 },
          ],
          band: { from: 0, to: 3 },
          note: 'similar: union them',
        }),
        motifIds: [...SIMILAR_STRINGS_MOTIFS, 'parallel-scan'],
      },
      {
        id: 'similar-strings-roots-not-edges',
        title: 'Roots Not Edges',
        trigger: 'Answer is roots left, not edges found',
        story:
          'Two edges survive the pair scan, tars–rats and rats–arts, and they pull three strings under one root while star, differing at all four positions from every other word, keeps its own, so four strings and two edges leave two roots.',
        art: drawn({
          archetype: 'graph',
          caption: 'count roots, not edges',
          values: [0, 1, 2, 3],
          labels: ['tars', 'rats', 'arts', 'star'],
          // Flat edge pairs: the two pairs that passed the similarity test.
          secondary: [0, 1, 1, 2],
          secondaryMarks: [0, 1],
          marks: [0, 1, 2],
          focus: 1,
          band: { label: '2 roots → 2 groups' },
          note: '4 strings, 2 edges',
        }),
        motifIds: [...SIMILAR_STRINGS_MOTIFS, 'component-count', 'group-answer'],
      },
      {
        id: 'similar-strings-three-apart',
        title: 'Three Apart',
        trigger: 'Not similar can still mean same group',
        story:
          'tars against arts differs at positions 0, 1 and 2, so the compare aborts at the third mismatch and no edge is ever drawn between them, yet rats is similar to both and drags all three under one root regardless.',
        art: drawn({
          archetype: 'rail',
          caption: 'no direct edge here',
          // 1 where tars and arts disagree; the fourth slot is the only match.
          values: [1, 1, 1, 0],
          labels: ['t/a', 'a/r', 'r/t', 's/s'],
          marks: [0, 1, 2],
          cursors: [{ at: 2, label: 'third mismatch', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 2, label: 'no edge — same group anyway' },
          note: 'rats bridges them',
        }),
        motifIds: [...SIMILAR_STRINGS_MOTIFS, 'all-pairs-relax', 'component-count'],
      },
    ],
  },
  {
    problem: requireGraphSetsProblem('imp-14-the-earliest-moment-when-everyone-become-friends'),
    eyebrow: 'Count down to one',
    method: 'Timestamp order · only real merges count',
    accent: 'amber',
    requiredMotifIds: EARLIEST_MOMENT_MOTIFS,
    samples: [
      {
        id: 'earliest-moment-two-roots-left',
        title: 'Two Roots Left',
        trigger: 'Sort first · then merge in time order',
        story:
          'By 20190224 the six people stand under exactly two roots, 0 carrying 1 and 5 beneath it and 3 carrying 2 and 4, so every log still unread either joins those two roots or changes nothing at all.',
        art: drawn({
          archetype: 'forest',
          caption: 'two roots, one merge left',
          // Component size stored on each person; only roots 0 and 3 matter.
          values: [3, 1, 1, 3, 1, 1],
          labels: ['0', '1', '2', '3', '4', '5'],
          secondary: [0, 0, 3, 3, 3, 0],
          secondaryLabels: ['3 people', '3 people'],
          marks: [0, 3],
          focus: 0,
          band: { label: '20190301 is the log that joins them' },
          note: 'count = 2',
        }),
        motifIds: [...EARLIEST_MOMENT_MOTIFS, 'union-by-size', 'bottleneck-cost'],
      },
      {
        id: 'earliest-moment-counter-hits-one',
        title: 'Counter Hits One',
        trigger: 'Read the answer where the count is 1',
        story:
          'The counter falls 5, 4, 3, 2 across the first four logs, refuses to move for 20190224, and drops to 1 at 20190301, which is the answer even though 20190312 and 20190322 still sit unread on the pile.',
        art: drawn({
          archetype: 'rail',
          caption: 'the counter never rises',
          // Component count after each log, in timestamp order.
          values: [5, 4, 3, 2, 2, 1, 1, 1],
          labels: ['0101', '0104', '0107', '0211', '0224', '0301', '0312', '0322'],
          marks: [5],
          // Logs that merged nothing: the idle one and the two after the answer.
          hollowMarks: [4, 6, 7],
          cursors: [{ at: 5, label: 'count 1', tone: 'write', step: 0 }],
          band: { from: 0, to: 5, label: 'the logs read before returning' },
          note: 'answer 20190301',
        }),
        motifIds: [...EARLIEST_MOMENT_MOTIFS, 'reach-count-gate', 'sort-then-scan'],
      },
      {
        id: 'earliest-moment-the-idle-log',
        title: 'The Idle Log',
        trigger: 'Same root? The counter must not move',
        story:
          '20190224 links 2 and 4, who already sit under one root by way of 3, so the union finds one representative and returns, and a counter that fell for this log anyway would name 20190224 as the earliest moment instead of 20190301.',
        art: drawn({
          archetype: 'graph',
          caption: 'the edge that changes nothing',
          values: [0, 1, 2, 3, 4, 5],
          labels: ['0', '1', '2', '3', '4', '5'],
          // Flat edge pairs in timestamp order; the last pair is 20190224.
          secondary: [0, 1, 3, 4, 2, 3, 1, 5, 2, 4],
          secondaryMarks: [4],
          marks: [2, 3, 4],
          focus: 4,
          band: { label: 'same root: nothing merges' },
          note: 'count stays 2',
        }),
        motifIds: [...EARLIEST_MOMENT_MOTIFS, 'same-root-skip'],
      },
    ],
  },
  {
    problem: requireGraphSetsProblem('imp-18-number-of-good-paths'),
    eyebrow: 'Ascending ceilings',
    method: 'Value rounds · equal peaks pair up',
    accent: 'ice',
    requiredMotifIds: GOOD_PATHS_MOTIFS,
    samples: [
      {
        id: 'good-paths-rounds-by-value',
        title: 'Rounds By Value',
        trigger: 'Sort nodes by value · one round each',
        story:
          'The five nodes of vals = [1, 3, 2, 1, 3] queue up as 1, 1, 2, 3, 3, and the round for 3 runs last, so when nodes 1 and 4 take their turn every node worth 2 or less has already had its round and is merged in beneath them.',
        art: drawn({
          archetype: 'rail',
          caption: 'ascending rounds',
          // Node values in processing order; ties share a round.
          values: [1, 1, 2, 3, 3],
          labels: ['n0=1', 'n3=1', 'n2=2', 'n1=3', 'n4=3'],
          marks: [3, 4],
          cursors: [
            { at: 3, label: 'round v=3', tone: 'left', step: 0 },
            { at: 4, label: 'same root', tone: 'right', step: 0 },
          ],
          band: { from: 3, to: 4, label: 'both peaks are 3' },
          note: 'ties share a round',
        }),
        motifIds: [...GOOD_PATHS_MOTIFS, 'sort-then-scan'],
      },
      {
        id: 'good-paths-peaks-pair-up',
        title: 'Peaks Pair Up',
        trigger: 'Two ceiling nodes, one root: add a pair',
        story:
          'Node 1 and node 4 both carry 3 and, once the 2 sitting between them has been merged in, share a root holding exactly two ceiling nodes, so one pair joins the five single-node paths and the answer is 6.',
        art: drawn({
          archetype: 'graph',
          caption: 'the only good pair',
          values: [1, 3, 2, 1, 3],
          labels: ['1', '3', '2', '1', '3'],
          // Tree edges 0–1, 1–2, 2–3, 2–4 as flat pairs.
          secondary: [0, 1, 1, 2, 2, 3, 2, 4],
          secondaryMarks: [1, 3],
          marks: [1, 4],
          focus: 2,
          band: { label: '5 singles + 1 pair = 6' },
          note: 'the root holds c = 2',
        }),
        motifIds: [...GOOD_PATHS_MOTIFS, 'state-tuple', 'union-by-size'],
      },
      {
        id: 'good-paths-the-ridge',
        title: 'The Ridge',
        trigger: 'Equal ends alone do not make it good',
        story:
          'Node 0 and node 3 both carry 1 and do end up sharing a root, but the walk between them climbs over node 1’s value of 3, so that path’s maximum is 3 rather than 1 and pairing them would answer 7.',
        art: drawn({
          archetype: 'chain',
          caption: 'the ridge blocks it',
          // The walk 0 → 1 → 2 → 3 with each node's value.
          values: [1, 3, 2, 1],
          labels: ['1', '3', '2', '1'],
          marks: [0, 3],
          focus: 1,
          cursors: [{ at: 1, label: 'ridge 3 > 1', tone: 'pivot', step: 0 }],
          band: { label: '0 and 3 are not a good path' },
          note: 'answers 7, not 6',
        }),
        motifIds: [...GOOD_PATHS_MOTIFS, 'trusted-max'],
      },
    ],
  },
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
