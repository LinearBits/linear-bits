import { requireTreeProblemA } from '../problems/sceneTreeProblemsA';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const TREE_SCENE_ENTRIES_WALKS2_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
