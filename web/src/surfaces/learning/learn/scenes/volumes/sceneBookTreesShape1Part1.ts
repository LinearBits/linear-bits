import type { SceneMotifId } from '../sceneMotifs';
import { requireTreeProblemC } from '../problems/sceneTreeProblemsC';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const MAX_PATH_SUM_MOTIFS = [
  'post-order-visit',
  'subtree-return',
  'bend-node',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const FIND_LEAVES_MOTIFS = [
  'post-order-visit',
  'height-from-leaves',
  'subtree-return',
  'group-answer',
] as const satisfies readonly SceneMotifId[];

const FLIP_TREE_MOTIFS = [
  'post-order-visit',
  'crossed-pair',
  'subtree-return',
  'saved-successor',
] as const satisfies readonly SceneMotifId[];

const GET_DIAMETER_MOTIFS = [
  'post-order-visit',
  'height-from-leaves',
  'bend-node',
  'running-best',
] as const satisfies readonly SceneMotifId[];

export const TREE_SCENE_ENTRIES_SHAPE1_PART_1 = [
  {
    problem: requireTreeProblemC('prep-trees-binary-tree-maximum-path-sum'),
    eyebrow: 'One bend, one branch',
    method: 'Post-order · score two, return one',
    accent: 'amber',
    requiredMotifIds: MAX_PATH_SUM_MOTIFS,
    samples: [
      {
        id: 'prep-trees-binary-tree-maximum-path-sum-gains-come-home',
        title: 'Gains Come Home',
        trigger: 'Both child gains known? Score the node',
        story:
          'Node twenty is scored in the slot after both child calls return, where a negative gain contributes nothing, the running best keeps the two-branch bend, and exactly one branch is handed upward.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'children first, then the node',
          // [-10,9,20,null,null,15,7]: both gains reach 20 before 20 is scored.
          values: [-10, 9, 20, 15, 7],
          secondary: [0, 0, 0, 2, 2],
          marks: [3, 4],
          focus: 2,
          cursors: [
            { at: 3, label: 'gain 15', tone: 'read' },
            { at: 4, label: 'gain 7', tone: 'read' },
          ],
          band: { label: 'a node is scored after both children, never before' },
          note: 'clamp at 0',
        }),
        motifIds: [...MAX_PATH_SUM_MOTIFS, 'visit-slot'],
      },
      {
        id: 'prep-trees-binary-tree-maximum-path-sum-bend-at-twenty',
        title: 'Bend At Twenty',
        trigger: 'The path bends at exactly one node',
        story:
          'Both gains arrive before twenty scores, so the running best takes fifteen plus twenty plus seven: two downward legs added at the one node where the path turns, with only the larger leg handed to the parent.',
        art: drawn({
          archetype: 'chain',
          caption: 'the path that bends here',
          values: [15, 20, 7],
          labels: ['15', '20', '7'],
          marks: [0, 1, 2],
          focus: 1,
          cursors: [{ at: 1, label: 'bends here', tone: 'pivot' }],
          band: { label: 'the answer path visits twenty exactly once' },
          note: '15 + 20 + 7 = 42',
        }),
        motifIds: [...MAX_PATH_SUM_MOTIFS, 'fork-legs-sum'],
      },
      {
        id: 'prep-trees-binary-tree-maximum-path-sum-one-branch-leaves',
        title: 'One Branch Leaves',
        trigger: 'Never return the two-branch sum',
        story:
          'Twenty scores forty-two across both branches once its children finish, yet hands up only thirty-five, its larger side alone: a tree path runs parent to child, so the bend can never climb, and the running best, not the return, holds the answer.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'score two, return one',
          values: [15, 20, 7],
          labels: ['15', '20', '7'],
          secondary: [20, 15],
          secondaryLabels: ['node', 'one branch'],
          // marks pair with secondaryMarks in order, so 20 gates to `node` and 15 to
          // `one branch`; 7 is marked last and deliberately has no partner below.
          marks: [1, 0, 2],
          secondaryMarks: [0, 1],
          cursors: [
            { at: 1, label: 'scores 42', tone: 'write' },
            { at: 1, label: 'returns 35', tone: 'left', lane: 'bottom' },
          ],
          band: { from: 0, to: 2 },
          note: 'a fork cannot climb',
        }),
        motifIds: [...MAX_PATH_SUM_MOTIFS, 'downward-only-path'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-find-leaves-of-binary-tree'),
    eyebrow: 'Peeled from the bottom',
    method: 'Post-order · bucket a node by its height',
    accent: 'ice',
    requiredMotifIds: FIND_LEAVES_MOTIFS,
    samples: [
      {
        id: 'prep-trees-find-leaves-of-binary-tree-ground-floor-zero',
        title: 'Ground Floor Zero',
        trigger: 'Leaves fall in round zero, any depth',
        story:
          'An absent child answers minus one, so a node with both children absent finishes at zero and hands that zero up however deep it sits, and every node standing that far above the leaves shares one shelf: the whole first harvest.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'height zero, whatever the depth',
          // [1,2,3,4,5]: leaf 3 sits a level above leaves 4 and 5, and still falls first.
          values: [1, 2, 3, 4, 5],
          secondary: [0, 0, 0, 1, 1],
          marks: [2, 3, 4],
          focus: 2,
          cursors: [
            { at: 2, label: 'round 0', tone: 'write' },
            { at: 4, label: 'round 0', tone: 'write' },
          ],
          band: { label: 'measured from the leaves upward, never from the root' },
          note: 'depth is not height',
        }),
        motifIds: [...FIND_LEAVES_MOTIFS, 'leaf-verdict'],
      },
      {
        id: 'prep-trees-find-leaves-of-binary-tree-buckets-by-height',
        title: 'Buckets By Height',
        trigger: 'Height is the bucket index',
        story:
          'A node is filed only after both children have reported, and the height it hands back — measured up from the farthest leaf below it — is the shelf number whose whole bucket is one harvested round.',
        art: drawn({
          archetype: 'layers',
          caption: 'one bucket per round',
          values: [4, 5, 3, 2, 1],
          secondary: [3, 1, 1],
          secondaryLabels: ['round 0', 'round 1', 'round 2'],
          marks: [0, 1, 2],
          focus: 3,
          band: { label: 'the buckets read in index order are the harvests' },
          note: 'append, never sort',
        }),
        motifIds: [...FIND_LEAVES_MOTIFS, 'count-as-index'],
      },
      {
        id: 'prep-trees-find-leaves-of-binary-tree-chain-peels-slowly',
        title: 'Chain Peels Slowly',
        trigger: 'A chain gives every node its own round',
        story:
          'A left spine of only-children finishes bottom-up, each node handing up a height one above its child, so every node stands a different distance above the leaf and each shelf answers with the single node that shares it.',
        art: drawn({
          archetype: 'chain',
          caption: 'a chain peels slowly',
          values: [1, 2, 3, 4],
          labels: ['1', '2', '3', '4'],
          marks: [3],
          cursors: [
            { at: 3, label: 'round 0', tone: 'write' },
            { at: 0, label: 'round 3', tone: 'read' },
          ],
          band: { label: 'n nodes, n rounds, one node each' },
          note: 'the slow case',
        }),
        motifIds: [...FIND_LEAVES_MOTIFS, 'left-spine'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-flip-tree'),
    eyebrow: 'Cross the two sides',
    method: 'Post-order · flip both sides, then cross',
    accent: 'amber',
    requiredMotifIds: FLIP_TREE_MOTIFS,
    samples: [
      {
        id: 'prep-trees-flip-tree-both-sides-sealed',
        title: 'Both Sides Sealed',
        trigger: 'Flip both sides, then cross them',
        story:
          'Each side hands back a subtree already mirrored down to the nil that returns itself, so in the slot after both child calls node four crosses left against right, banking the old left pointer before it is overwritten.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'sides return already flipped',
          // [4,2,7,1,3,6,9] after both child calls: 2 and 7 already hold mirrored
          // children (3,1 and 9,6), while 4 has not crossed its own two sides yet.
          values: [4, 2, 7, 3, 1, 9, 6],
          secondary: [0, 0, 0, 1, 1, 2, 2],
          marks: [3, 4, 5, 6],
          focus: 0,
          cursors: [
            { at: 1, label: 'flipped', tone: 'left' },
            { at: 2, label: 'flipped', tone: 'right' },
          ],
          band: { label: 'a node only crosses two subtrees that are already done' },
          note: 'nil returns nil',
        }),
        motifIds: [...FLIP_TREE_MOTIFS, 'visit-slot'],
      },
      {
        id: 'prep-trees-flip-tree-one-line-late',
        title: 'One Line Late',
        trigger: 'Overwrite left and the right is lost',
        story:
          'Writing the left side first destroys the pointer the next line reads, so the old left is banked before the two are crossed; each side must come back finished on its own, and nil still returns nil.',
        art: drawn({
          archetype: 'rail',
          caption: 'one line too early',
          values: [1, 2],
          labels: ['left ← old right', 'right ← old left'],
          marks: [0],
          cursors: [
            { at: 0, label: 'overwrites left', tone: 'pivot' },
            { at: 1, label: 'reads it back', tone: 'read' },
          ],
          band: { from: 0, to: 1, label: 'bank one side first' },
          note: 'one subtree lost',
        }),
        motifIds: [...FLIP_TREE_MOTIFS],
      },
      {
        id: 'prep-trees-flip-tree-symmetric-proves-nothing',
        title: 'Symmetric Proves Nothing',
        trigger: 'Symmetric input can hide the bug',
        story:
          'Read one whole generation before the next, the flipped tree reverses every row once each side comes back finished and left is crossed against right, yet a symmetric tree returns identical and never catches a pointer overwritten before it was banked.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'same nodes, mirrored order',
          values: [4, 2, 7, 1, 3, 6, 9],
          secondary: [4, 7, 2, 9, 6, 3, 1],
          marks: [1, 2],
          secondaryMarks: [1, 2],
          cursors: [{ at: 0, label: 'root holds still', tone: 'pivot' }],
          band: { from: 0, to: 6 },
          note: 'each generation reverses',
        }),
        motifIds: [...FLIP_TREE_MOTIFS, 'mirror-swap', 'generation-line'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-get-diameter'),
    eyebrow: 'Two heights meet',
    method: 'Height recursion · add both at the bend',
    accent: 'ice',
    requiredMotifIds: GET_DIAMETER_MOTIFS,
    samples: [
      {
        id: 'prep-trees-get-diameter-bend-below-root',
        title: 'Bend Below Root',
        trigger: 'The diameter can miss the root',
        story:
          'Both child heights, counted up from the leaves, finish before node two adds them into four edges, so the path turns at exactly one node; the running best keeps a diameter the root never sees while each node hands up one number only, its taller side plus one.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the bend below the root',
          // Root 1 has one child; the longest path 6-4-2-5-7 bends at 2, not at 1.
          values: [1, 2, 4, 5, 6, 7],
          secondary: [0, 0, 1, 1, 2, 3],
          marks: [1, 2, 3, 4, 5],
          focus: 1,
          cursors: [
            { at: 1, label: 'bend here', tone: 'pivot' },
            { at: 0, label: 'root misses it', tone: 'read' },
          ],
          band: { label: 'the answer is global because the bend can be anywhere' },
          note: '4 edges',
        }),
        motifIds: [...GET_DIAMETER_MOTIFS, 'subtree-return'],
      },
      {
        id: 'prep-trees-get-diameter-two-numbers-leave',
        title: 'Two Numbers Leave',
        trigger: 'Return the height, not the diameter',
        story:
          'Two different numbers leave one node: the running best takes both finished child heights added together at the single node where the path turns, while only one more than the taller child climbs to the parent as a height above the leaves.',
        art: drawn({
          archetype: 'rail',
          caption: 'two numbers, one node',
          values: [4, 3],
          labels: ['best 2 + 2 = 4', 'height 1 + 2 = 3'],
          marks: [0],
          cursors: [
            { at: 0, label: 'stays global', tone: 'write' },
            { at: 1, label: 'climbs upward', tone: 'left' },
          ],
          band: { from: 0, to: 1, label: 'return the height only' },
          note: 'never the diameter',
        }),
        motifIds: [...GET_DIAMETER_MOTIFS, 'subtree-return'],
      },
      {
        id: 'prep-trees-get-diameter-chain-bends-once',
        title: 'Chain Bends Once',
        trigger: 'Skewed tree bends at its head',
        story:
          'A skewed chain leaves every node at least one empty side, so the two legs added at the turn are a finished height counted up from the last node and a zero, and the running best takes that single bend at the head.',
        art: drawn({
          archetype: 'chain',
          caption: 'a chain bends once',
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          marks: [0, 1, 2, 3, 4],
          cursors: [{ at: 0, label: 'bend here', tone: 'pivot' }],
          band: { label: 'one arm of the bend has no partner' },
          note: 'n − 1 edges',
        }),
        motifIds: [...GET_DIAMETER_MOTIFS, 'fork-legs-sum'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
