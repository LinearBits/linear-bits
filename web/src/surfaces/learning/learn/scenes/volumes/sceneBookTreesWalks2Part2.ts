import { requireTreeProblemA } from '../problems/sceneTreeProblemsA';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const NARY_LEVEL_ORDER_MOTIFS = [
  'sibling-order',
  'frontier-swap',
  'generation-line',
] as const satisfies readonly SceneMotifId[];

const RIGHT_SIDE_VIEW_MOTIFS = [
  'right-before-left',
  'depth-watermark',
  'visit-slot',
] as const satisfies readonly SceneMotifId[];

const ZIGZAG_MOTIFS = [
  'frozen-level',
  'parity-flip',
  'mirror-swap',
] as const satisfies readonly SceneMotifId[];

const NEXT_POINTER_MOTIFS = [
  'linked-level-above',
  'cross-parent-link',
  'next-coupling',
  'walk-ends-at-null',
] as const satisfies readonly SceneMotifId[];

export const TREE_SCENE_ENTRIES_WALKS2_PART_2 = [
  {
    problem: requireTreeProblemA('prep-trees-nary-tree-level-order'),
    eyebrow: 'Children, in order',
    method: 'Frontier list · flatten children in order',
    accent: 'ice',
    requiredMotifIds: NARY_LEVEL_ORDER_MOTIFS,
    samples: [
      {
        id: 'prep-trees-nary-tree-level-order-many-at-once',
        title: 'Many At Once',
        trigger: 'One node can add many children',
        story:
          'One node hands its whole child list to the next level at once, so a single generation can be nearly the whole tree, and the child list’s order is the order that generation reports.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'no left and right',
          // 1 with children 3, 2, 4; 3 owns 5 and 6.
          values: [1, 3, 2, 4, 5, 6],
          labels: ['1', '3', '2', '4', '5', '6'],
          secondary: [0, 0, 0, 0, 1, 1],
          marks: [1, 2, 3],
          focus: 0,
          cursors: [{ at: 0, label: 'one node', tone: 'pivot' }],
          band: { label: 'three children join the next frontier together' },
          note: 'arity is not two',
        }),
        motifIds: NARY_LEVEL_ORDER_MOTIFS,
      },
      {
        id: 'prep-trees-nary-tree-level-order-swap-the-lists',
        title: 'Swap The Lists',
        trigger: 'Build the next list, then swap',
        story:
          'The current level is read as one list while the next is built apart from every child in list order, and swapping the two closes one generation exactly where the child lists ran out.',
        art: drawn({
          archetype: 'layers',
          caption: 'one list per level',
          values: [1, 3, 2, 4, 5, 6],
          secondary: [1, 3, 2],
          secondaryLabels: ['frontier 0', 'frontier 1', 'frontier 2'],
          marks: [0, 1, 2, 3],
          focus: 4,
          band: { label: 'each frontier flattens into the next' },
          note: 'build apart, then swap',
        }),
        motifIds: NARY_LEVEL_ORDER_MOTIFS,
      },
      {
        id: 'prep-trees-nary-tree-level-order-ragged-rows',
        title: 'Ragged Rows',
        trigger: 'One shared queue needs a frozen end',
        story:
          'One shared queue is safe only when the level’s end is read before draining: 3’s children, 5 and 6, join behind that mark, so this row stops at 3, 2, 4 — test against the live length instead and they slip into the same row.',
        art: drawn({
          archetype: 'queue',
          caption: 'the end is read first',
          values: [3, 2, 4, 5, 6],
          labels: ['3', '2', '4', '5', '6'],
          marks: [0, 1, 2],
          cursors: [{ at: 3, label: '3’s children', tone: 'read' }],
          band: { from: 0, to: 2, label: 'this level ends here' },
          note: 'freeze the end',
        }),
        motifIds: [...NARY_LEVEL_ORDER_MOTIFS, 'queue-lane'],
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-binary-tree-right-side-view'),
    eyebrow: 'First arrival wins',
    method: 'DFS · right child first, depth watermark',
    accent: 'amber',
    requiredMotifIds: RIGHT_SIDE_VIEW_MOTIFS,
    samples: [
      {
        id: 'prep-trees-binary-tree-right-side-view-first-arrival',
        title: 'First Arrival',
        trigger: 'Depth equals the answer length',
        story:
          'Walking right before left, the first node to reach a new depth answers for it — recorded on arrival, before either child call — and no later node at that depth can, because the answer’s length is the watermark of how deep the walk has already answered.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'right child first',
          // 1 / (2, 3) with 4 and 5 under 2: the visible depth-2 node is 5.
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          secondary: [0, 0, 0, 1, 1],
          marks: [0, 2, 4],
          focus: 4,
          cursors: [
            { at: 2, label: 'answers depth 1', tone: 'write' },
            { at: 4, label: 'first at depth 2', tone: 'pivot' },
          ],
          band: { label: 'visible from the right' },
          note: 'depth 2 is deep left',
        }),
        motifIds: RIGHT_SIDE_VIEW_MOTIFS,
      },
      {
        id: 'prep-trees-binary-tree-right-side-view-one-per-depth',
        title: 'One Per Depth',
        trigger: 'Every depth contributes once',
        story:
          'Each depth is answered by exactly one node — the first arrival of a right-before-left walk, recorded before its own children are called — and the watermark rises one depth at a time, so the answer holds one entry per level.',
        art: drawn({
          archetype: 'layers',
          caption: 'one answer per depth',
          values: [1, 3, 5],
          secondary: [1, 1, 1],
          secondaryLabels: ['depth 0', 'depth 1', 'depth 2'],
          marks: [0, 1, 2],
          focus: 2,
          band: { label: 'the watermark rises one depth at a time' },
          note: 'length equals depth',
        }),
        motifIds: [...RIGHT_SIDE_VIEW_MOTIFS, 'emitted-order'],
      },
      {
        id: 'prep-trees-binary-tree-right-side-view-mirror-rule',
        title: 'Mirror Rule',
        trigger: 'Left first gives the left view',
        story:
          'Calling left before right instead makes the first arrival at each depth the opposite node, while the visit still happens before both child calls and the watermark rises identically, so a right-leaning test tree cannot tell the two answers apart.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'same rule, mirrored',
          values: [1, 3, 5],
          secondary: [1, 2, 4],
          marks: [0, 1, 2],
          secondaryMarks: [0, 1, 2],
          cursors: [
            { at: 0, label: 'right first', tone: 'left' },
            { at: 0, label: 'left first', tone: 'pivot', lane: 'bottom' },
          ],
          band: { from: 0, to: 2 },
          note: 'one line apart',
        }),
        motifIds: RIGHT_SIDE_VIEW_MOTIFS,
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-binary-tree-zigzag-level-order-traversal'),
    eyebrow: 'Same walk, flipped rows',
    method: 'Queue · drain forward, write mirrored',
    accent: 'ice',
    requiredMotifIds: ZIGZAG_MOTIFS,
    samples: [
      {
        id: 'prep-trees-binary-tree-zigzag-level-order-traversal-mirrored-write',
        title: 'Mirrored Write',
        trigger: 'Write to size − 1 − j',
        story:
          'The level’s size is read before it drains and the nodes still leave the front left to right; only the write lands at the mirror position, size minus one minus j, and the parity of the level decides which rows turn.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'walk forward, write back',
          // Four nodes on an odd level — level three of a partly filled tree, not
          // the four-wide level two of the next scene, which is even and is not flipped.
          values: [8, 9, 10, 11],
          secondary: [11, 10, 9, 8],
          marks: [0, 1, 2, 3],
          secondaryMarks: [3, 2, 1, 0],
          cursors: [
            { at: 0, label: 'j = 0', tone: 'read' },
            { at: 3, label: 'lands here', tone: 'write', lane: 'bottom' },
          ],
          band: { from: 0, to: 3 },
          note: 'an odd level',
        }),
        motifIds: [...ZIGZAG_MOTIFS, 'queue-lane'],
      },
      {
        id: 'prep-trees-binary-tree-zigzag-level-order-traversal-alternate-rows',
        title: 'Alternate Rows',
        trigger: 'Flip after every finished level',
        story:
          'One drained level is one row — its size read before the drain — and the parity of its index decides whether values keep their places or take the mirror ones, the turn coming only once the generation is closed.',
        art: drawn({
          archetype: 'layers',
          caption: 'rows turn by parity',
          values: [1, 2, 3, 4, 5, 6, 7],
          secondary: [1, 2, 4],
          secondaryLabels: ['row 0 →', 'row 1 ←', 'row 2 →'],
          marks: [1, 2],
          focus: 2,
          band: { label: 'only the odd rows are written backwards' },
          note: 'the walk never turns',
        }),
        motifIds: [...ZIGZAG_MOTIFS, 'generation-line'],
      },
      {
        id: 'prep-trees-binary-tree-zigzag-level-order-traversal-first-evidence',
        title: 'First Evidence',
        trigger: 'Level zero cannot show a flip',
        story:
          'Level zero’s size reads one before it drains, so its single node’s mirror position is itself and the parity turn stays invisible until level one, the shortest row that can prove the toggle works.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'one node proves nothing',
          values: [3, 9, 20, 15, 7],
          labels: ['3', '9', '20', '15', '7'],
          secondary: [0, 0, 0, 2, 2],
          marks: [1, 2],
          focus: 0,
          cursors: [{ at: 0, label: 'flip invisible', tone: 'pivot' }],
          band: { label: 'level one is the first honest row' },
          note: 'row 0 is symmetric',
        }),
        motifIds: ZIGZAG_MOTIFS,
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-populate-next-pointers-to-right'),
    eyebrow: 'Wire from above',
    method: 'Perfect tree · wire the row below, drop',
    accent: 'amber',
    requiredMotifIds: NEXT_POINTER_MOTIFS,
    samples: [
      {
        id: 'prep-trees-populate-next-pointers-to-right-cross-the-seam',
        title: 'Cross The Seam',
        trigger: 'Join five to six, not just pairs',
        story:
          'Working along a parent row that was already wired before this one, each parent sets one coupling inside its own pair and a second across the seam, from its right child to the next parent’s left, until nothing lies ahead.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'wire the row below',
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['1', '2', '3', '4', '5', '6', '7'],
          secondary: [0, 0, 0, 1, 1, 2, 2],
          marks: [3, 4, 5, 6],
          focus: 1,
          cursors: [
            { at: 1, label: 'cur', tone: 'read' },
            { at: 2, label: 'cur.next', tone: 'right' },
          ],
          band: { label: 'the seam from 5 to 6 crosses two parents' },
          note: 'pairs are not enough',
        }),
        motifIds: NEXT_POINTER_MOTIFS,
      },
      {
        id: 'prep-trees-populate-next-pointers-to-right-row-ends-null',
        title: 'Row Ends Null',
        trigger: 'The rightmost keeps next null',
        story:
          'A finished row reads four, five, six, seven along its couplings, seams included, and the rightmost node keeps nothing ahead — exactly the guard that let the already-wired row above finish this one.',
        art: drawn({
          archetype: 'chain',
          caption: 'one finished row',
          values: [4, 5, 6, 7],
          marks: [0, 1, 2, 3],
          cursors: [{ at: 1, label: 'crosses parents', tone: 'pivot' }],
          band: { label: 'the row above was already linked' },
          note: 'next stays null',
        }),
        motifIds: NEXT_POINTER_MOTIFS,
      },
      {
        id: 'prep-trees-populate-next-pointers-to-right-drop-and-repeat',
        title: 'Drop And Repeat',
        trigger: 'leftmost = leftmost.left',
        story:
          'Once a level’s couplings are complete, pairs and cross-parent seams alike, that linked row wires the one below and the walk drops to its leftmost child, ending where nothing lies below at all.',
        art: drawn({
          archetype: 'layers',
          caption: 'fall to the leftmost',
          values: [1, 2, 3, 4, 5, 6, 7],
          secondary: [1, 2, 4],
          secondaryLabels: ['linked', 'linked', 'wiring now'],
          marks: [0, 1, 2],
          focus: 3,
          band: { label: 'drop to leftmost.left and wire again' },
          note: 'no queue at all',
        }),
        motifIds: NEXT_POINTER_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
