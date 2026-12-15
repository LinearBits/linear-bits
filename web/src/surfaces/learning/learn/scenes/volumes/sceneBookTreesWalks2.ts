import { requireTreeProblemA } from '../problems/sceneTreeProblemsA';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The royal court, part two: the column walks and the level sweeps.
 *
 * A tree here is a court — one root, children below, and a level that holds a
 * whole generation at once. Every scene in this file has to show the shape the
 * algorithm actually cares about, which for these eight problems is one of two
 * things: where a node lands sideways (its column, counted right minus left down
 * the root path), or where one generation ends and the next begins.
 *
 * So the pictures divide the same way. `binary-tree` draws the court itself and
 * pins each node's column or its visibility under it; `layers` draws the
 * generation line as a line, one level per lane; `queue` draws the level whose
 * size is read before it drains, with the children that arrive too late to be
 * counted sitting visibly behind it. The two vertical-order problems agree on
 * every tree until two nodes share a cell, so the sorted-ties volume is drawn on
 * a row-and-column plane where that collision is a single square.
 *
 * Tokens are borrowed only where the picture is honestly the same one: a column
 * shelf really does answer with everything sharing its key, a zigzag write really
 * does land on the mirror position, a row really does turn with the parity of its
 * level, and the next pointers of `populate-next` really are couplings.
 */

const VERTICAL_ORDER_MOTIFS = [
  'column-key',
  'generation-line',
  'group-answer',
] as const satisfies readonly SceneMotifId[];

const VERTICAL_SORTED_MOTIFS = [
  'column-key',
  'cell-tiebreak',
  'group-answer',
] as const satisfies readonly SceneMotifId[];

const SIDE_VIEW_MOTIFS = [
  'frozen-level',
  'visible-from-side',
  'queue-lane',
] as const satisfies readonly SceneMotifId[];

const LEVEL_ORDER_MOTIFS = [
  'frozen-level',
  'generation-line',
  'queue-lane',
] as const satisfies readonly SceneMotifId[];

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

/** Trees, walks two: columns counted sideways, and generations swept one at a time. */
export const TREE_SCENE_ENTRIES_WALKS2 = [
  {
    problem: requireTreeProblemA('prep-trees-binary-tree-vertical-order-traversal'),
    eyebrow: 'Columns, no sorting',
    method: 'Queue · number the columns, sweep in order',
    accent: 'ice',
    requiredMotifIds: VERTICAL_ORDER_MOTIFS,
    samples: [
      {
        id: 'prep-trees-binary-tree-vertical-order-traversal-path-arithmetic',
        title: 'Path Arithmetic',
        trigger: 'Left is −1, right is +1',
        story:
          'A node’s column key is right-steps minus left-steps along its root path, so each column shelf answers with every node carrying that key, and the shelf fills one generation at a time.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'right minus left',
          // 3 / (9, 20) / (15, 7) under 20: columns −1, 0, +1, +2.
          values: [3, 9, 20, 15, 7],
          labels: ['3', '9', '20', '15', '7'],
          secondary: [0, 0, 0, 2, 2],
          cursors: [
            { at: 1, label: '−1', tone: 'left' },
            { at: 2, label: '+1', tone: 'right' },
            { at: 3, label: '0', tone: 'pivot' },
            { at: 4, label: '+2', tone: 'read' },
          ],
          band: { label: 'the root sits at column 0' },
          note: 'the path, not the sibling',
        }),
        motifIds: [...VERTICAL_ORDER_MOTIFS, 'queue-lane'],
      },
      {
        id: 'prep-trees-binary-tree-vertical-order-traversal-row-before-row',
        title: 'Row Before Row',
        trigger: 'A whole row opens first',
        story:
          'One whole generation closes before the next opens, so each column shelf answers in top-to-bottom order without a sort, every node’s right-minus-left key unchanged by the sweep.',
        art: drawn({
          archetype: 'layers',
          caption: 'row by row',
          values: [3, 9, 20, 15, 7],
          secondary: [1, 2, 2],
          secondaryLabels: ['row 0', 'row 1', 'row 2'],
          marks: [0, 1, 2],
          focus: 3,
          band: { label: 'a row is opened whole before the next begins' },
          note: 'no sort needed',
        }),
        motifIds: [...VERTICAL_ORDER_MOTIFS, 'queue-lane'],
      },
      {
        id: 'prep-trees-binary-tree-vertical-order-traversal-sweep-the-shelves',
        title: 'Sweep The Shelves',
        trigger: 'Emit min column to max',
        story:
          'Sweeping from the smallest column key to the largest, each shelf answers with all its nodes in the order the generations produced them, and no column in that span is empty.',
        art: drawn({
          archetype: 'rail',
          caption: 'shelves in order',
          values: [1, 2, 3, 4],
          labels: ['9', '3 15', '20', '7'],
          marks: [0, 1, 2, 3],
          cursors: [
            { at: 0, label: 'min −1', tone: 'left' },
            { at: 3, label: 'max +2', tone: 'right' },
          ],
          band: { from: 0, to: 3, label: 'swept in column order' },
          note: 'map order is a bug',
        }),
        motifIds: [...VERTICAL_ORDER_MOTIFS, 'emitted-order'],
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-vertical-order-traversal-of-a-binary-tree'),
    eyebrow: 'Same cell, sorted',
    method: 'Triples · group by column, sort the ties',
    accent: 'amber',
    requiredMotifIds: VERTICAL_SORTED_MOTIFS,
    samples: [
      {
        id: 'prep-trees-vertical-order-traversal-of-a-binary-tree-cell-collision',
        title: 'Cell Collision',
        trigger: 'Two nodes, one row and column',
        story:
          'Six and five land in the same cell because their column keys agree at the same depth, so that shelf answers with five first — the smaller value, not the earlier visit.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'two nodes, one cell',
          // A perfect tree of seven: 6 (right child of 2) and 5 (left child of 3)
          // both sit at row 2, column 0 — and 6 is the one visited first, so the
          // tiebreak and the visit order genuinely disagree here.
          values: [1, 2, 3, 4, 6, 5, 7],
          labels: ['1', '2', '3', '4', '6', '5', '7'],
          secondary: [0, 0, 0, 1, 1, 2, 2],
          marks: [4, 5],
          focus: 4,
          cursors: [
            { at: 4, label: 'col 0', tone: 'pivot' },
            { at: 5, label: 'col 0', tone: 'pivot' },
          ],
          band: { label: 'same row, same column' },
          note: 'ties need a rule',
        }),
        motifIds: VERTICAL_SORTED_MOTIFS,
      },
      {
        id: 'prep-trees-vertical-order-traversal-of-a-binary-tree-column-sorted',
        title: 'Column Sorted',
        trigger: 'Sort by row, then by value',
        story:
          'Column zero’s shelf answers with one, five, then six: rows in order, and inside a shared cell the smaller value first, because the column key alone cannot separate a tie.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'column zero, in order',
          // The tree above in index order, the column-zero shelf below: the two
          // tied nodes cross on the way down, because 6 was reached first.
          values: [1, 2, 3, 4, 6, 5, 7],
          secondary: [1, 5, 6],
          marks: [0, 4, 5],
          secondaryMarks: [0, 2, 1],
          cursors: [{ at: 1, label: '5 before 6', tone: 'write', lane: 'bottom' }],
          band: { from: 0, to: 6 },
          note: 'row first, then value',
        }),
        motifIds: [...VERTICAL_SORTED_MOTIFS, 'emitted-order'],
      },
      {
        id: 'prep-trees-vertical-order-traversal-of-a-binary-tree-plane-of-cells',
        title: 'Plane Of Cells',
        trigger: 'Group the (row, column) triples',
        story:
          'Every node becomes a triple whose right-minus-left key picks its column, and each column shelf answers with its cells top down, the tie inside a shared cell broken by value.',
        art: drawn({
          archetype: 'grid',
          caption: 'row and column plane',
          // Columns −2 … +2 across, rows 0 … 2 down; index 12 is the shared cell,
          // holding 5 and 6 in sorted order rather than the order they were reached.
          values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
          labels: ['', '', '1', '', '', '', '2', '', '3', '', '4', '', '5,6', '', '7'],
          columns: 5,
          marks: [2, 6, 8, 10, 12, 14],
          focus: 12,
          band: { label: 'columns −2 … +2 across, rows downward' },
          note: 'one cell holds two',
        }),
        motifIds: [...VERTICAL_SORTED_MOTIFS, 'emitted-order'],
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-print-side-view'),
    eyebrow: 'Last one out',
    method: 'Queue · freeze the level, keep the last',
    accent: 'ice',
    requiredMotifIds: SIDE_VIEW_MOTIFS,
    samples: [
      {
        id: 'prep-trees-print-side-view-freeze-the-batch',
        title: 'Freeze The Batch',
        trigger: 'Snapshot the size, then pop',
        story:
          'The level’s size is read before a single node leaves, so children joining the back cannot swell the count while the front is served one by one — and the last one served is the one seen from the right.',
        art: drawn({
          archetype: 'queue',
          caption: 'the batch is frozen',
          values: [2, 3, 5],
          labels: ['2', '3', '5'],
          marks: [0, 1],
          cursors: [{ at: 2, label: 'joined after', tone: 'read' }],
          band: { from: 0, to: 1, label: 'frozen size = 2' },
          note: 'the last one speaks',
        }),
        motifIds: SIDE_VIEW_MOTIFS,
      },
      {
        id: 'prep-trees-print-side-view-only-the-last',
        title: 'Only The Last',
        trigger: 'Record the last node popped',
        story:
          'Because only the front leaves and the size was read before the level drained, the final node out of a level is that level’s rightmost — the one an observer on the right can see.',
        art: drawn({
          archetype: 'layers',
          caption: 'last out of each level',
          values: [1, 2, 3, 5, 4],
          secondary: [1, 2, 2],
          secondaryLabels: ['level 0', 'level 1', 'level 2'],
          marks: [0, 2, 4],
          focus: 4,
          band: { label: 'the last node out of each batch is the visible one' },
          note: 'left enqueued first',
        }),
        motifIds: [...SIDE_VIEW_MOTIFS, 'emitted-order'],
      },
      {
        id: 'prep-trees-print-side-view-left-link-visible',
        title: 'Left Link Visible',
        trigger: 'Rightmost need not hang off the right spine',
        story:
          'Level two lives entirely under the left child, so the last node out of that level — its size read before the drain began — is five, seen from the right even though the chain of right links from the root, 1 then 3, never reaches it.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'seen from the right',
          // 1 / (2, 3) with 4 and 5 under 2 only: level 2 hangs off the left child.
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          secondary: [0, 0, 0, 1, 1],
          marks: [0, 2, 4],
          focus: 4,
          cursors: [{ at: 4, label: 'visible', tone: 'write' }],
          band: { label: 'a left child’s child can be the rightmost' },
          note: 'reached through left child 2',
        }),
        motifIds: SIDE_VIEW_MOTIFS,
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-level-order'),
    eyebrow: 'Rows, not nodes',
    method: 'Queue · freeze the size, drain one row',
    accent: 'amber',
    requiredMotifIds: LEVEL_ORDER_MOTIFS,
    samples: [
      {
        id: 'prep-trees-level-order-frozen-count',
        title: 'Frozen Count',
        trigger: 'size = queue length, then drain',
        story:
          'Reading the level’s size before it drains and then serving exactly that many from the front builds one row, one whole generation closed before the next opens, its children waiting at the back.',
        art: drawn({
          archetype: 'queue',
          caption: 'pop exactly that many',
          values: [9, 20, 15, 7],
          labels: ['9', '20', '15', '7'],
          marks: [0, 1],
          cursors: [{ at: 2, label: 'next row', tone: 'read' }],
          band: { from: 0, to: 1, label: 'frozen size = 2' },
          note: 'children wait behind',
        }),
        motifIds: LEVEL_ORDER_MOTIFS,
      },
      {
        id: 'prep-trees-level-order-rows-fall-out',
        title: 'Rows Fall Out',
        trigger: 'One batch, one output row',
        story:
          'Each drained level becomes exactly one output row, so the generation line is never drawn by hand and the row ends where the size read beforehand said it would.',
        art: drawn({
          archetype: 'layers',
          caption: 'a row per batch',
          values: [3, 9, 20, 15, 7],
          secondary: [1, 2, 2],
          secondaryLabels: ['row 0', 'row 1', 'row 2'],
          marks: [0, 1, 2, 3, 4],
          band: { label: 'one drained batch, one output row' },
          note: 'a skew gives n rows',
        }),
        motifIds: [...LEVEL_ORDER_MOTIFS, 'emitted-order'],
      },
      {
        id: 'prep-trees-level-order-phantom-count',
        title: 'Phantom Count',
        trigger: 'Null children inflate the size',
        story:
          'Enqueuing absent children writes the gaps into the queue instead of skipping them, so the size read before the drain says four where the generation holds two, and a last level of pure phantoms closes an empty row.',
        art: drawn({
          archetype: 'rail',
          caption: 'phantoms in the count',
          // 9 and 20 are already out; the next batch is what they left behind —
          // 9's two nulls and 20's real children — so the frozen size reads four.
          values: [1, 2, 3, 4, 5, 6],
          labels: ['9', '20', '·', '·', '15', '7'],
          marks: [0, 1],
          hollowMarks: [2, 3],
          cursors: [{ at: 3, label: 'counted too', tone: 'pivot' }],
          band: { from: 2, to: 5, label: 'the size reads four, not two' },
          note: 'a phantom row appears',
        }),
        motifIds: [...LEVEL_ORDER_MOTIFS, 'written-gap'],
      },
    ],
  },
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
