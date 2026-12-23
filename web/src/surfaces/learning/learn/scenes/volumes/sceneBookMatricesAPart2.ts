import { requireMatrixProblem } from '../problems/sceneMatrixProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const BATTLESHIPS_MOTIFS = [
  'grid-scan',
  'component-count',
  'bow-cell',
  'padded-ends',
] as const satisfies readonly SceneMotifId[];

const CROSSWORD_MOTIFS = [
  'exact-length-slot',
  'blank-wildcard',
  'padded-ends',
  'reverse-scan',
] as const satisfies readonly SceneMotifId[];

const DIAGONAL_TRAVERSE_MOTIFS = [
  'group-answer',
  'parity-flip',
  'reverse-scan',
] as const satisfies readonly SceneMotifId[];

const PRINT_SPIRAL_MOTIFS = [
  'four-borders',
  'retire-the-wall',
  'live-rectangle',
] as const satisfies readonly SceneMotifId[];

const PRINT_SPIRAL_GUARD_MOTIFS = [
  ...PRINT_SPIRAL_MOTIFS,
  'mid-lap-guard',
] as const satisfies readonly SceneMotifId[];

const SPIRAL_MATRIX_MOTIFS = [
  'four-borders',
  'retire-the-wall',
  'cell-count-stop',
] as const satisfies readonly SceneMotifId[];

const SPIRAL_MATRIX_GUARD_MOTIFS = [
  ...SPIRAL_MATRIX_MOTIFS,
  'mid-lap-guard',
] as const satisfies readonly SceneMotifId[];

export const MATRIX_SCENE_ENTRIES_A_PART_2 = [
  {
    problem: requireMatrixProblem('prep-matrices-battleships-in-a-board'),
    eyebrow: 'Count without marking',
    method: 'One row-major pass · count each bow',
    accent: 'amber',
    requiredMotifIds: BATTLESHIPS_MOTIFS,
    samples: [
      {
        id: 'prep-matrices-battleships-in-a-board-bow-gets-counted',
        title: 'Bow Gets Counted',
        trigger: 'No X above, no X to the left',
        story:
          'The row-major scout meets the first X with only imagined water above and to its left, so this cell is the ship’s one top-left bow, and the tally clicks to one.',
        art: drawn({
          archetype: 'islands',
          caption: 'count only the bow',
          // Board "X..X" / "...X" / "...X": a one-cell ship and a vertical three-cell ship.
          values: [1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
          labels: ['X', '', '', 'X', '', '', '', 'X', '', '', '', 'X'],
          columns: 4,
          marks: [0],
          focus: 0,
          band: { label: 'no X above, no X to the left' },
          note: 'count 1',
        }),
        motifIds: BATTLESHIPS_MOTIFS,
      },
      {
        id: 'prep-matrices-battleships-in-a-board-board-handed-back',
        title: 'Board Handed Back',
        trigger: 'Pass ends with nothing written',
        story:
          'The row-major scout ends with two bows tallied, one per ship, every missing neighbor having read as imagined water, and the board handed back exactly as the caller wrote it.',
        art: drawn({
          archetype: 'rail',
          caption: 'one pass, two bows',
          // The twelve cells in scan order; only cells 0 and 3 were ever counted.
          values: [1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
          labels: ['X', '·', '·', 'X', '·', '·', '·', 'X', '·', '·', '·', 'X'],
          marks: [0, 3],
          hollowMarks: [1, 2, 4, 5, 6, 8, 9, 10],
          cursors: [{ at: 11, label: 'scan ends', tone: 'read', step: 0 }],
          band: { from: 0, to: 11, label: 'one row-major pass, count 2' },
          note: 'O(1) space',
        }),
        motifIds: BATTLESHIPS_MOTIFS,
      },
    ],
  },
  {
    problem: requireMatrixProblem('prep-matrices-check-if-word-can-be-placed-in-crossword'),
    eyebrow: 'Exact-length slots',
    method: 'Row and column runs · match both ways',
    accent: 'ice',
    requiredMotifIds: CROSSWORD_MOTIFS,
    samples: [
      {
        id: 'prep-matrices-check-if-word-can-be-placed-in-crossword-walls-fix-length',
        title: 'Walls Fix Length',
        trigger: 'A run between two blocked cells',
        story:
          'Blocked cells guard both ends, so the slot between them is exactly three cells long and only a three-letter word may try it — forwards or backwards — with the two empty cells free to accept any letter.',
        art: drawn({
          archetype: 'rail',
          caption: 'the walls fix the slot',
          // Row "# · · c #": one maximal run of three, with a pre-filled c at its far end.
          values: [0, 1, 1, 1, 0],
          labels: ['#', '·', '·', 'c', '#'],
          marks: [1, 2, 3],
          cursors: [
            { at: 0, label: 'wall', tone: 'pivot' },
            { at: 4, label: 'wall', tone: 'pivot' },
          ],
          band: { from: 1, to: 3, label: 'exactly three cells' },
          note: 'word cat',
        }),
        motifIds: CROSSWORD_MOTIFS,
      },
      {
        id: 'prep-matrices-check-if-word-can-be-placed-in-crossword-threads-cross-back',
        title: 'Threads Cross Back',
        trigger: 'Forward fails, so read it reversed',
        story:
          'The threads cross because the guarded slot is read right to left, where the blank cells accept anything and the pre-filled c meets the word’s first letter inside a slot whose length matches the word exactly.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the threads cross backwards',
          // "cat" laid into "· · c": forward needs t at the end, reversed needs c — which fits.
          values: [1, 2, 3],
          labels: ['c', 'a', 't'],
          secondary: [1, 2, 3],
          secondaryLabels: ['·', '·', 'c'],
          marks: [0, 1, 2],
          secondaryMarks: [2, 1, 0],
          note: 'reversed fits',
        }),
        motifIds: CROSSWORD_MOTIFS,
      },
      {
        id: 'prep-matrices-check-if-word-can-be-placed-in-crossword-five-rejects-three',
        title: 'Five Rejects Three',
        trigger: 'A prefix fit is not a fit',
        story:
          'No blocking cell guards the middle here, so the row’s own edges bound a single five-cell slot, and a three-letter word fails it in both directions however freely the blanks would have accepted its letters.',
        art: drawn({
          archetype: 'rail',
          caption: 'five cells reject three',
          // An unblocked row is a single segment of five; length five never hosts a word of three.
          values: [1, 1, 1, 1, 1],
          labels: ['·', '·', '·', '·', '·'],
          marks: [0, 1, 2],
          hollowMarks: [3, 4],
          cursors: [{ at: 2, label: 'word ends', tone: 'pivot' }],
          band: { from: 0, to: 4, label: 'one run of five, no walls' },
          note: 'no wall to stop',
        }),
        motifIds: CROSSWORD_MOTIFS,
      },
    ],
  },
  {
    problem: requireMatrixProblem('prep-matrices-diagonal-traverse'),
    eyebrow: 'Anti-diagonal groups',
    method: 'Diagonal runs · reverse on even sums',
    accent: 'amber',
    requiredMotifIds: DIAGONAL_TRAVERSE_MOTIFS,
    samples: [
      {
        id: 'prep-matrices-diagonal-traverse-same-sum-group',
        title: 'Same Sum Group',
        trigger: 'Cells whose i + j equals two',
        story:
          'Three cells answer to the same key here, i plus j equal to two, and the parity of that key alone decides whether the whole group leaves in the order it was gathered or is read back the other way.',
        art: drawn({
          archetype: 'grid',
          caption: 'group by the sum',
          // The 3 × 3 board; diagonal d = 2 holds (0,2), (1,1) and (2,0).
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9],
          columns: 3,
          marks: [2, 4, 6],
          focus: 2,
          band: { label: 'i + j = 2 on all three' },
          note: 'd = 2',
        }),
        motifIds: DIAGONAL_TRAVERSE_MOTIFS,
      },
      {
        id: 'prep-matrices-diagonal-traverse-even-runs-climb',
        title: 'Even Runs Climb',
        trigger: 'Even sum? Hand the run back reversed',
        story:
          'The whole group sharing the sum two is gathered top-right first, so its even parity turns the run around and hands it back climbing from the bottom-left, the reverse of the order it was collected in.',
        art: drawn({
          archetype: 'rail',
          caption: 'even diagonals get reversed',
          // Generated as (0,2), (1,1), (2,0); d is even, so 7 leaves first and 3 last.
          values: [3, 5, 7],
          labels: ['(0,2) 3', '(1,1) 5', '(2,0) 7'],
          marks: [0, 1, 2],
          cursors: [
            { at: 2, label: 'emitted first', tone: 'right' },
            { at: 0, label: 'emitted last', tone: 'pivot' },
          ],
          band: { from: 0, to: 2, label: 'even d: hand back 7 · 5 · 3' },
          note: 'd = 2 is even',
        }),
        motifIds: DIAGONAL_TRAVERSE_MOTIFS,
      },
      {
        id: 'prep-matrices-diagonal-traverse-runs-in-order',
        title: 'Runs In Order',
        trigger: 'Concatenate by rising sum',
        story:
          'Each key’s group empties before the next begins, and parity alone settles its direction: even runs are turned around and read backwards, odd runs leave exactly as they were gathered.',
        art: drawn({
          archetype: 'layers',
          caption: 'the runs in rising order',
          // Output so far: [1], [2,4], [7,5,3], [6,8]; d = 4 still holds the lone 9.
          values: [1, 2, 4, 7, 5, 3, 6, 8],
          secondary: [1, 2, 3, 2],
          secondaryLabels: ['d = 0', 'd = 1', 'd = 2', 'd = 3'],
          marks: [0, 1, 2, 3, 4, 5, 6, 7],
          focus: 3,
          band: { label: 'd = 4 still holds the last cell' },
          note: 'output order',
        }),
        motifIds: DIAGONAL_TRAVERSE_MOTIFS,
      },
    ],
  },
  {
    problem: requireMatrixProblem('prep-matrices-print-matrix-in-spiral-order'),
    eyebrow: 'Four shrinking walls',
    method: 'Four bounds · retire each wall you walk',
    accent: 'ice',
    requiredMotifIds: PRINT_SPIRAL_MOTIFS,
    samples: [
      {
        id: 'prep-matrices-print-matrix-in-spiral-order-top-row-retires',
        title: 'Top Row Retires',
        trigger: 'Walk a wall, then retire it',
        story:
          'Top, bottom, left and right fence the live cells: the top row prints 1 2 3 4 left to right and retires its wall the instant that leg is walked, so the right column starts one row lower, at 8, and never prints the corner 4 twice.',
        art: drawn({
          archetype: 'islands',
          caption: 'walk it, then retire it',
          // The 3 × 4 board after the first leg: 1 2 3 4 are out and top has moved down.
          values: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
          labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
          columns: 4,
          secondaryMarks: [0, 1, 2, 3],
          focus: 7,
          band: { label: 'top retires the moment it is walked' },
          note: 'printed 1 2 3 4',
        }),
        motifIds: PRINT_SPIRAL_MOTIFS,
      },
      {
        id: 'prep-matrices-print-matrix-in-spiral-order-bottom-runs-back',
        title: 'Bottom Runs Back',
        trigger: 'Right column done, turn left',
        story:
          'The right wall retired as the walk turned, so the bottom row runs right to left between the surviving left and right bounds and then retires the bottom wall behind it, narrowing the live rectangle again.',
        art: drawn({
          archetype: 'rail',
          caption: 'the bottom row runs back',
          // After 8 and 12 leave down the right column, the bottom leg emits 11, 10, 9.
          values: [9, 10, 11],
          labels: ['9', '10', '11'],
          marks: [0, 1, 2],
          cursors: [{ at: 2, label: 'starts right', tone: 'right' }],
          band: { from: 0, to: 2, label: 'bottom row, right to left' },
          note: 'bottom moves up',
        }),
        motifIds: PRINT_SPIRAL_MOTIFS,
      },
      {
        id: 'prep-matrices-print-matrix-in-spiral-order-last-rectangle',
        title: 'Last Rectangle',
        trigger: 'Two cells and one guard left',
        story:
          'Each walked leg retired its wall until the four bounds pen the live rectangle into a single row, and the mid-lap re-check fires before the right-to-left leg, refusing to print that row a second time.',
        art: drawn({
          archetype: 'grid',
          caption: 'ten out, two to go',
          // Printed 1 2 3 4 8 12 11 10 9 5; the live rectangle is the single row 6, 7.
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
          columns: 4,
          marks: [0, 1, 2, 3, 4, 7, 8, 9, 10, 11],
          focus: 5,
          band: { label: 'the last rectangle is one row' },
          note: '10 of 12',
        }),
        motifIds: PRINT_SPIRAL_GUARD_MOTIFS,
      },
    ],
  },
  {
    problem: requireMatrixProblem('prep-matrices-spiral-matrix'),
    eyebrow: 'Counted in cells',
    method: 'Four bounds · done when every cell is out',
    accent: 'amber',
    requiredMotifIds: SPIRAL_MATRIX_MOTIFS,
    samples: [
      {
        id: 'prep-matrices-spiral-matrix-centre-cell-last',
        title: 'Center Cell Last',
        trigger: 'Output length reaches rows × columns',
        story:
          'Eight cells are counted out while each walked leg retired its wall and the four walls closed in on the center; the next lap’s top leg emits 5 as a one-cell row, the walls cross, and the ninth cell ends the walk mid-lap.',
        art: drawn({
          archetype: 'islands',
          caption: 'count cells, not laps',
          // 1 2 3 6 9 8 7 4 are out of the 3 × 3 board; only the centre 5 remains.
          values: [1, 1, 1, 1, 1, 1, 1, 1, 1],
          labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
          columns: 3,
          secondaryMarks: [0, 1, 2, 3, 5, 6, 7, 8],
          focus: 4,
          band: { label: 'the ninth cell ends it, mid-lap' },
          note: '8 of 9 out',
        }),
        motifIds: SPIRAL_MATRIX_MOTIFS,
      },
      {
        id: 'prep-matrices-spiral-matrix-single-row-lap',
        title: 'Single Row Lap',
        trigger: 'One row, and the re-check stops it',
        story:
          'One leg empties this single row and retires the top wall, five of five cells counted out, and the mid-lap re-check — top now past bottom — refuses the return leg before the walls can be walked again.',
        art: drawn({
          archetype: 'rail',
          caption: 'a single row, one leg',
          // A 1 × 5 matrix: after the top leg, top = 1 > bottom = 0, so no bottom leg runs.
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          marks: [0, 1, 2, 3, 4],
          cursors: [{ at: 4, label: 'top > bottom', tone: 'pivot' }],
          band: { from: 0, to: 4, label: 'one leg empties the row' },
          note: 'no return leg',
        }),
        motifIds: SPIRAL_MATRIX_GUARD_MOTIFS,
      },
      {
        id: 'prep-matrices-spiral-matrix-finish-mid-lap',
        title: 'Finish Mid-Lap',
        trigger: 'Rectangle empties before the lap ends',
        story:
          'Three legs hand back all eight cells, each retiring the wall it walked; bottom has now risen above top, so the fourth leg’s climb from row 0 to row 1 is empty, and top ≤ bottom fails with all 2 × 4 cells counted out.',
        art: drawn({
          archetype: 'layers',
          caption: 'three legs empty the block',
          // A 2 × 4 matrix: right leg 1 2 3 4, down leg 8, left leg 7 6 5, then nothing is left.
          values: [1, 2, 3, 4, 8, 7, 6, 5],
          secondary: [4, 1, 3],
          secondaryLabels: ['right', 'down', 'left'],
          marks: [0, 1, 2, 3, 4, 5, 6, 7],
          focus: 7,
          band: { label: 'eight cells out, the lap unfinished' },
          note: '2 × 4 = 8',
        }),
        motifIds: SPIRAL_MATRIX_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
