import { requireGraphSetsProblem } from '../problems/sceneGraphSetsProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const GRAPH_SETS_SCENE_ENTRIES_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
