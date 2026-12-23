import type { SceneMotifId } from '../sceneMotifs';
import { requireTreeProblemA } from '../problems/sceneTreeProblemsA';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const ROOT_TO_LEAF_MOTIFS = [
  'path-backtrack',
  'snapshot-copy',
  'leaf-verdict',
] as const satisfies readonly SceneMotifId[];

const PRINT_LEAVES_MOTIFS = [
  'leaf-verdict',
  'walk-ends-at-null',
  'emitted-order',
] as const satisfies readonly SceneMotifId[];

const SUM_OF_NODES_MOTIFS = [
  'subtree-return',
  'post-order-visit',
  'walk-ends-at-null',
] as const satisfies readonly SceneMotifId[];

const PRINT_VERTICAL_MOTIFS = [
  'column-key',
  'queue-lane',
  'emitted-order',
] as const satisfies readonly SceneMotifId[];

export const TREE_SCENE_ENTRIES_WALKS1_PART_2 = [
  {
    problem: requireTreeProblemA('prep-trees-print-all-root-to-leaf-paths'),
    eyebrow: 'One buffer, many paths',
    method: 'Path buffer · push in, copy, pop out',
    accent: 'ice',
    requiredMotifIds: ROOT_TO_LEAF_MOTIFS,
    samples: [
      {
        id: 'prep-trees-print-all-root-to-leaf-paths-live-chain-only',
        title: 'Live Chain Only',
        trigger: 'Copy at the leaf, never the buffer',
        story:
          'Push on the way in and the buffer holds exactly the live chain one, two, four, standing on a node with both children absent; what is recorded there is a copy, not the buffer, so the later pops that rewrite the buffer cannot touch it.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the buffer is the live chain',
          // 1 over (2 → 4, 5) and 3; the walk is standing on leaf 4.
          values: [1, 2, 4, 5, 3],
          secondary: [0, 0, 1, 1, 0],
          marks: [0, 1, 2],
          focus: 2,
          cursors: [{ at: 2, label: 'leaf', tone: 'write' }],
          band: { label: 'the buffer is exactly the root-to-here chain' },
          note: '1 → 2 → 4',
        }),
        motifIds: ROOT_TO_LEAF_MOTIFS,
      },
      {
        id: 'prep-trees-print-all-root-to-leaf-paths-pop-before-returning',
        title: 'Pop Before Returning',
        trigger: 'Every return route pops',
        story:
          'Every return route pops, restoring the buffer to the live chain one, two, so the sibling five starts clean — and the copy already taken where both children were absent survives the rewrite, because it was never the buffer.',
        art: drawn({
          archetype: 'rail',
          caption: 'restored for the sibling',
          values: [1, 2, 5],
          labels: ['1', '2', '5'],
          marks: [0, 1],
          cursors: [{ at: 2, label: 'pop, then push', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'unchanged by the branch just finished' },
          note: '4 popped, 5 pushed',
        }),
        motifIds: ROOT_TO_LEAF_MOTIFS,
      },
      {
        id: 'prep-trees-print-all-root-to-leaf-paths-one-child-trap',
        title: 'One Child Trap',
        trigger: 'One child is not a leaf',
        story:
          'Node two has only a right child — one child still means not a leaf — so testing left alone copies the live chain one, two out of the buffer while the real path runs on to five, where both children really are absent.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'a half-path is not a path',
          // 1 over (2 → · , 5) and 3: node 2 has one child and is not a leaf.
          values: [1, 2, 5, 3],
          secondary: [0, 0, 1, 0],
          marks: [0, 1],
          focus: 1,
          cursors: [
            { at: 1, label: 'not a leaf', tone: 'pivot' },
            { at: 2, label: 'real leaf', tone: 'write' },
          ],
          band: { label: 'both children null, or it is not a leaf' },
          note: 'left null is not enough',
        }),
        motifIds: ROOT_TO_LEAF_MOTIFS,
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-print-leaves'),
    eyebrow: 'Childless nodes only',
    method: 'Binary tree · both children absent, in order',
    accent: 'amber',
    requiredMotifIds: PRINT_LEAVES_MOTIFS,
    samples: [
      {
        id: 'prep-trees-print-leaves-both-halves-empty',
        title: 'Both Children Absent',
        trigger: 'A leaf owns no child at all',
        story:
          'Only one and nine have both children absent, nothing ahead on either side, so the departure board reads one then nine — three and eight each still hold one child, and one child is enough to bar them.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'only the childless speak',
          // 5 over (3 → 1, ·) and (8 → ·, 9): two leaves, two one-child nodes.
          values: [5, 3, 1, 8, 9],
          secondary: [0, 0, 1, 0, 3],
          marks: [2, 4],
          focus: 2,
          cursors: [
            { at: 2, label: 'leaf', tone: 'write' },
            { at: 4, label: 'leaf', tone: 'write' },
          ],
          band: { label: '3 and 8 each still hold one child' },
          note: 'answer: 1, 9',
        }),
        motifIds: PRINT_LEAVES_MOTIFS,
      },
      {
        id: 'prep-trees-print-leaves-left-test-only',
        title: 'Left Test Only',
        trigger: 'Testing left alone admits imposters',
        story:
          'Testing only the left admits eight, which has nothing ahead on that side yet still owns a right child, so the departure board gains a node that is no leaf at all: both children have to be absent.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'one extra value slips in',
          values: [1, 9],
          labels: ['1', '9'],
          secondary: [1, 8, 9],
          secondaryLabels: ['1', '8', '9'],
          marks: [0, 1],
          secondaryMarks: [0, 2],
          cursors: [
            { at: 0, label: 'true leaves', tone: 'write' },
            { at: 1, label: '8 has a right child', tone: 'pivot', lane: 'bottom' },
          ],
          band: { from: 0, to: 1 },
          note: 'left === null only',
        }),
        motifIds: PRINT_LEAVES_MOTIFS,
      },
      {
        id: 'prep-trees-print-leaves-one-leaf-deep',
        title: 'One Leaf Deep',
        trigger: 'A skewed chain has one leaf',
        story:
          'A left spine of any length has exactly one leaf, at the bottom, where both children are finally absent with nothing ahead, so the departure board holds a single value however deep the tree runs.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'n nodes, one leaf',
          values: [7, 6, 5, 4],
          secondary: [0, 0, 1, 2],
          marks: [3],
          focus: 3,
          cursors: [{ at: 3, label: 'the only leaf', tone: 'write' }],
          band: { label: 'every node above still holds one child' },
          note: 'depth is not the answer',
        }),
        motifIds: [...PRINT_LEAVES_MOTIFS, 'left-spine'],
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-sum-of-nodes'),
    eyebrow: 'Answers travel upward',
    method: 'Subtree returns · null is zero, then add up',
    accent: 'ice',
    requiredMotifIds: SUM_OF_NODES_MOTIFS,
    samples: [
      {
        id: 'prep-trees-sum-of-nodes-answers-climb',
        title: 'Answers Climb',
        trigger: 'Each call returns its own subtree',
        story:
          'Each call hands one finished answer upward — fourteen from the left subtree, two from the right — and the node returns its own value plus those two answers, with a null child ending the descent at zero.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'totals return upward',
          // 1 over (7 → 3, 4) and 2: subtree totals 14 and 2 meet at the root.
          values: [1, 7, 3, 4, 2],
          secondary: [0, 0, 1, 1, 0],
          marks: [1, 2, 3],
          focus: 0,
          cursors: [
            { at: 1, label: '14', tone: 'write' },
            { at: 4, label: '2', tone: 'read' },
            { at: 0, label: '17', tone: 'pivot' },
          ],
          band: { label: 'no shared accumulator, only return values' },
          note: '1 + 14 + 2 = 17',
        }),
        motifIds: SUM_OF_NODES_MOTIFS,
      },
      {
        id: 'prep-trees-sum-of-nodes-zero-from-nothing',
        title: 'Zero From Nothing',
        trigger: 'Null returns the additive identity',
        story:
          'A null child ends the descent and returns zero, so a leaf’s subtree answer is just itself, and the root — scored only once both subtrees have reported — adds its own value to the two answers handed up.',
        art: drawn({
          archetype: 'tree',
          caption: 'whole equals root plus both subtree answers',
          // The two leaves are the subtree answers handed up, not the raw
          // node values: 14 comes back from 7 → (3, 4), and 2 from the leaf 2.
          values: [14, 2],
          labels: ['14', '2'],
          secondaryLabels: ['left returns 14', 'right returns 2'],
          marks: [0, 1],
          band: { label: 'root adds its own 1 → 17' },
          note: 'null → 0',
        }),
        motifIds: SUM_OF_NODES_MOTIFS,
      },
      {
        id: 'prep-trees-sum-of-nodes-discarded-return',
        title: 'Discarded Return',
        trigger: 'Recursing without using the result',
        story:
          'Calling sum on the right child but never adding what it returns drops that whole subtree: this tree comes back as 2 + 1 = 3 instead of 4, and on any tree only the chain of left children from the root is counted.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'one path, not one tree',
          values: [2, 1, 1],
          secondary: [0, 0, 0],
          marks: [0, 1],
          focus: 0,
          cursors: [{ at: 2, label: 'never added', tone: 'pivot' }],
          band: { label: 'the right total is computed, then thrown away' },
          note: 'reads 3, not 4',
        }),
        motifIds: SUM_OF_NODES_MOTIFS,
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-print-vertical'),
    eyebrow: 'Columns, left to right',
    method: 'BFS · right minus left, then sweep',
    accent: 'amber',
    requiredMotifIds: PRINT_VERTICAL_MOTIFS,
    samples: [
      {
        id: 'prep-trees-print-vertical-right-minus-left',
        title: 'Right Minus Left',
        trigger: 'Left is −1, right is +1',
        story:
          'A node’s column key is right-steps minus left-steps along its path from the root, not a depth, so the front-served, back-receiving queue reaches nine at minus one and seven at plus two before any departure board is swept.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the column is a net, not a depth',
          // 3 over (9 → 4, 6) and (8 → 1, 7): 6 and 1 both step back to column 0.
          values: [3, 9, 4, 6, 8, 1, 7],
          secondary: [0, 0, 1, 1, 0, 4, 4],
          marks: [0, 3, 5],
          cursors: [
            { at: 2, label: '−2', tone: 'left' },
            { at: 1, label: '−1', tone: 'left' },
            { at: 0, label: '0', tone: 'pivot' },
            { at: 4, label: '+1', tone: 'right' },
            { at: 6, label: '+2', tone: 'right' },
          ],
          band: { label: 'three nodes share column 0' },
          note: 'path, not siblings',
        }),
        motifIds: PRINT_VERTICAL_MOTIFS,
      },
      {
        id: 'prep-trees-print-vertical-sweep-the-buckets',
        title: 'Sweep The Buckets',
        trigger: 'Never emit in map order',
        story:
          'Emitting in map order shuffles the columns, so the departure board must sweep from minCol to maxCol — a contiguous run, because one more right step or left step moves a child’s key into a neighboring bucket as the front-served queue reaches it.',
        art: drawn({
          archetype: 'rail',
          caption: 'minCol to maxCol, in order',
          // Bucket sizes for 3 over (9 → 4, 6) and (8 → 1, 7): 4 | 9 | 3, 6, 1 | 8 | 7.
          values: [1, 1, 3, 1, 1],
          labels: ['col −2', 'col −1', 'col 0', 'col +1', 'col +2'],
          marks: [0, 1, 2, 3, 4],
          cursors: [
            { at: 0, label: 'minCol', tone: 'left' },
            { at: 4, label: 'maxCol', tone: 'right' },
          ],
          band: { from: 0, to: 4, label: 'no bucket in the range can be empty' },
          note: 'hash order is arbitrary',
        }),
        motifIds: [...PRINT_VERTICAL_MOTIFS, 'group-answer'],
      },
      {
        id: 'prep-trees-print-vertical-pairs-in-line',
        title: 'Pairs In Line',
        trigger: 'The queue carries (node, col)',
        story:
          'The queue carries pairs, not nodes: each entry joins the back already holding its parent’s key one right step up or one left step down, so the front-served order alone fills every bucket for the final departure board.',
        art: drawn({
          archetype: 'queue',
          caption: 'each entry brings its column',
          // The queue just after 8 is served: 3 and 9 have already left, 9's two
          // children wait at the front, and 8's two have just joined the back.
          values: [4, 6, 1, 7],
          labels: ['4 : −2', '6 : 0', '1 : 0', '7 : +2'],
          marks: [0],
          focus: 0,
          cursors: [
            { at: 0, label: 'served next', tone: 'write' },
            { at: 2, label: 'joins at 0', tone: 'read' },
          ],
          band: { from: 2, to: 3, label: '8’s children, columns already attached' },
          note: 'pairs, not nodes',
        }),
        motifIds: [...PRINT_VERTICAL_MOTIFS, 'shadow-structure'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
