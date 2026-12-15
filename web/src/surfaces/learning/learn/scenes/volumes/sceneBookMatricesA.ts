import { requireMatrixProblem } from '../problems/sceneMatrixProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The walled city block, first half.
 *
 * A matrix here is a block of cells in rows and columns: a sweep walks them in a
 * fixed order, a live rectangle narrows as bands are sealed off, four bounds
 * retire the moment their leg is walked, and slots run between walls. Every
 * scene is a moment one of these algorithms genuinely reaches, on one small
 * worked example per problem, traced by hand.
 *
 * Tokens are borrowed from other volumes only where the mechanism really is
 * theirs — `grid-scan` for a row-major sweep, `component-count` for a tally that
 * increments once per ship, `two-pan-split` for the median that leaves equal
 * halves, `reverse-scan` for a word read right to left. Everything genuinely
 * matrix-shaped now has its own word: the splitting corner, the sealed band, the
 * live rectangle, the city-block walk, the four walls and the wall retired the
 * moment its leg is walked, the mid-lap re-check, the cell count, the parity
 * turn, the bow, the exact-length slot and the blank that accepts anything.
 */

const SORTED_MATRIX_SEARCH_MOTIFS = [
  'sorted-rails',
  'staircase-corner',
  'band-eliminated',
  'live-rectangle',
] as const satisfies readonly SceneMotifId[];

const MEETING_POINT_MOTIFS = [
  'grid-scan',
  'manhattan-steps',
  'two-pan-split',
  'inward-squeeze',
] as const satisfies readonly SceneMotifId[];

const NEAREST_BIKES_MOTIFS = [
  'grid-scan',
  'manhattan-steps',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const SEARCH_2D_II_MOTIFS = [
  'sorted-rails',
  'staircase-corner',
  'band-eliminated',
  'live-rectangle',
] as const satisfies readonly SceneMotifId[];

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

/** Matrices, first half: the staircase, the Manhattan field, the single pass, the spiral. */
export const MATRIX_SCENE_ENTRIES_A = [
  {
    problem: requireMatrixProblem('sorted-matrix-search-core'),
    eyebrow: 'Both axes sorted',
    method: 'Staircase walk · rule out a band',
    accent: 'amber',
    requiredMotifIds: SORTED_MATRIX_SEARCH_MOTIFS,
    samples: [
      {
        id: 'sorted-matrix-search-core-corner-that-splits',
        title: 'Corner That Splits',
        trigger: 'Start where the neighbors disagree',
        story:
          'Rows and columns both climb in order, so the top-right corner is the one cell that is the largest in its row and the smallest in its column: a single comparison there seals off a whole row or column, and the live rectangle only ever narrows.',
        art: drawn({
          archetype: 'grid',
          caption: 'start at the top-right',
          // Rows and columns each ascend; the walk opens on mat[0][3] = 11.
          values: [1, 4, 7, 11, 2, 5, 8, 12, 3, 6, 9, 16, 10, 13, 14, 17],
          columns: 4,
          focus: 3,
          band: { label: 'left falls, down rises' },
          note: 'key 5',
        }),
        motifIds: SORTED_MATRIX_SEARCH_MOTIFS,
      },
      {
        id: 'sorted-matrix-search-core-two-columns-sealed',
        title: 'Two Columns Sealed',
        trigger: 'Cell bigger than the key? Step left',
        story:
          'Eleven and seven both outrank the key 5, so columns 3 and 2 are sealed away without reading the cells below them; the live rectangle narrows to the two left columns, and four is now the splitting corner of what is left.',
        art: drawn({
          archetype: 'islands',
          caption: 'two columns ruled out',
          // 11 > 5 then 7 > 5: columns 2 and 3 are gone, the pointer rests on mat[0][1] = 4.
          values: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
          labels: [
            '1',
            '4',
            '7',
            '11',
            '2',
            '5',
            '8',
            '12',
            '3',
            '6',
            '9',
            '16',
            '10',
            '13',
            '14',
            '17',
          ],
          columns: 4,
          secondaryMarks: [2, 3, 6, 7, 10, 11, 14, 15],
          focus: 1,
          band: { label: 'the sealed band is never read again' },
          note: 'key 5',
        }),
        motifIds: SORTED_MATRIX_SEARCH_MOTIFS,
      },
      {
        id: 'sorted-matrix-search-core-walk-falls-off',
        title: 'Walk Falls Off',
        trigger: 'Row index past the last row',
        story:
          'Every step off the splitting corner seals one ordered row or column away for good, so the live rectangle narrows at most rows plus columns times before the walk falls off the bottom edge.',
        art: drawn({
          archetype: 'rail',
          caption: 'the staircase runs out',
          // Key 15: 11 → 12 → 16 → 9 → 14, then row becomes 4 and the guard fires.
          values: [11, 12, 16, 9, 14, 0],
          labels: ['11', '12', '16', '9', '14', '—'],
          marks: [0, 1, 2, 3, 4],
          hollowMarks: [5],
          cursors: [{ at: 5, label: 'row 4', tone: 'pivot' }],
          band: { from: 0, to: 4, label: 'at most rows + columns steps' },
          note: 'key 15 exits',
        }),
        motifIds: SORTED_MATRIX_SEARCH_MOTIFS,
      },
    ],
  },
  {
    problem: requireMatrixProblem('prep-matrices-min-distance-of-meeting-point'),
    eyebrow: 'Median on each axis',
    method: 'Two coordinate lists · close from the ends',
    accent: 'ice',
    requiredMotifIds: MEETING_POINT_MOTIFS,
    samples: [
      {
        id: 'prep-matrices-min-distance-of-meeting-point-four-lit-homes',
        title: 'Four Lit Homes',
        trigger: 'One sweep collects the coordinates',
        story:
          'The row-major sweep files each home’s row and its column into separate lists, because a city-block walk costs |Δrow| + |Δcolumn| and the axes never interfere; the rows land already sorted, so the two ends of each list can close inward on a middle that splits them evenly.',
        art: drawn({
          archetype: 'islands',
          caption: 'sweep the block once',
          // Homes at (0,1), (1,1), (3,0) and (3,3): rows 0,1,3,3 and columns 1,1,0,3.
          values: [0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
          labels: ['', 'P', '', '', '', 'P', '', '', '', '', '', '', 'P', '', '', 'P'],
          columns: 4,
          marks: [1, 5, 12, 15],
          band: { label: 'rows arrive sorted; columns do not' },
          note: 'four homes',
        }),
        motifIds: MEETING_POINT_MOTIFS,
      },
      {
        id: 'prep-matrices-min-distance-of-meeting-point-ends-close-inward',
        title: 'Ends Close Inward',
        trigger: 'Add high minus low, then step in',
        story:
          'Each list holds one axis the row-major sweep gathered, and the ends close inward adding high minus low, which totals the city blocks owed to any point splitting the list evenly.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'rows above, columns below',
          // Rows 0,1,3,3 come out of the scan sorted; the columns must be sorted to 0,1,1,3.
          values: [0, 1, 3, 3],
          secondary: [0, 1, 1, 3],
          marks: [0, 3],
          cursors: [
            { at: 0, label: 'low', tone: 'left' },
            { at: 3, label: 'high', tone: 'right' },
            { at: 0, label: 'low', tone: 'left', lane: 'bottom' },
            { at: 3, label: 'high', tone: 'right', lane: 'bottom' },
          ],
          band: { from: 0, to: 3 },
          note: 'sorted columns',
        }),
        motifIds: MEETING_POINT_MOTIFS,
      },
      {
        id: 'prep-matrices-min-distance-of-meeting-point-middles-face-off',
        title: 'Middles Face Off',
        trigger: 'Even count? A range of medians',
        story:
          'Closing inward from the ends, the axis lists the row-major sweep collected leave the two middle rows facing each other, and every line between them splits the homes evenly and costs the same city blocks.',
        art: drawn({
          archetype: 'rail',
          caption: 'the middle is a range',
          // Row list 0,1,3,3: the outer pair adds 3, then the inner pair adds 2.
          values: [0, 1, 3, 3],
          labels: ['row 0', 'row 1', 'row 3', 'row 3'],
          marks: [1, 2],
          cursors: [
            { at: 1, label: 'low', tone: 'left' },
            { at: 2, label: 'high', tone: 'right' },
          ],
          band: { from: 1, to: 2, label: 'any line between them is optimal' },
          note: 'rows cost 5',
        }),
        motifIds: MEETING_POINT_MOTIFS,
      },
    ],
  },
  {
    problem: requireMatrixProblem('prep-matrices-nearest-bikes'),
    eyebrow: 'City-block distance',
    method: 'Two coordinate lists · minimum over pairs',
    accent: 'amber',
    requiredMotifIds: NEAREST_BIKES_MOTIFS,
    samples: [
      {
        id: 'prep-matrices-nearest-bikes-workers-and-bikes',
        title: 'Workers And Bikes',
        trigger: 'Sweep once, keep two lists',
        story:
          'One row-major sweep files every worker and bike as a row-and-column pair rather than a character, so the running best has both lists in hand before a single city-block distance is measured.',
        art: drawn({
          archetype: 'islands',
          caption: 'file every coordinate',
          // Workers at (0,0) and (2,3); bikes at (1,2) and (3,0).
          values: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0],
          labels: ['W', '', '', '', '', '', 'B', '', '', '', '', 'W', 'B', '', '', ''],
          columns: 4,
          marks: [0, 6, 11, 12],
          band: { label: 'two workers and two bikes make four pairs' },
          note: 'one sweep',
        }),
        motifIds: NEAREST_BIKES_MOTIFS,
      },
      {
        id: 'prep-matrices-nearest-bikes-best-only-falls',
        title: 'Best Only Falls',
        trigger: 'Every worker against every bike',
        story:
          'Three pairs from the lists the single row-major sweep filed are scored in city blocks, |Δrow| + |Δcolumn| apiece, and the running best falls from three to two and can never rise again.',
        art: drawn({
          archetype: 'rail',
          caption: 'the best only falls',
          // Pair costs in order: 3, 3, 2, 4; the fourth pair is still untried.
          values: [3, 3, 2, 4],
          labels: ['3', '3', '2', '4'],
          marks: [0, 1, 2],
          hollowMarks: [3],
          cursors: [{ at: 2, label: 'best 2', tone: 'left' }],
          band: { from: 0, to: 2, label: 'pairs scored so far' },
          note: 'W × B pairs',
        }),
        motifIds: NEAREST_BIKES_MOTIFS,
      },
      {
        id: 'prep-matrices-nearest-bikes-up-then-across',
        title: 'Up Then Across',
        trigger: 'City blocks, never the crow flight',
        story:
          'The two lists the sweep filed decide it without reading the board again: the nearest bike is one row up and one column across, two city blocks, and the running best settles there.',
        art: drawn({
          archetype: 'islands',
          caption: 'the L-shaped walk',
          // The winning pair: worker (2,3) to bike (1,2) via (1,3), for 1 + 1 = 2.
          values: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
          labels: ['W', '', '', '', '', '', 'B', '', '', '', '', 'W', 'B', '', '', ''],
          columns: 4,
          marks: [6, 7, 11],
          focus: 11,
          band: { label: 'one row up, one column across' },
          note: 'cost 2',
        }),
        motifIds: NEAREST_BIKES_MOTIFS,
      },
    ],
  },
  {
    problem: requireMatrixProblem('prep-matrices-search-a-2d-matrix-ii'),
    eyebrow: 'One comparison, one band',
    method: 'Staircase walk · delete a row or column',
    accent: 'ice',
    requiredMotifIds: SEARCH_2D_II_MOTIFS,
    samples: [
      {
        id: 'prep-matrices-search-a-2d-matrix-ii-column-falls-away',
        title: 'Column Falls Away',
        trigger: 'Too big? The column below is too',
        story:
          'The walk opens on the splitting corner, the largest cell in its row and the smallest in its column: fifteen tops the target, every cell under it in that ordered column is larger still, so the whole column is sealed away and the live rectangle narrows by one.',
        art: drawn({
          archetype: 'rail',
          caption: 'step left along row 0',
          // Row 0 of the 5 × 5 board; the walk opens on 15 and steps left.
          values: [1, 4, 7, 11, 15],
          labels: ['1', '4', '7', '11', '15'],
          marks: [4],
          cursors: [{ at: 4, label: '15 > 5', tone: 'right' }],
          band: { from: 0, to: 4, label: 'row 0 climbs to the right' },
          note: 'target 5',
        }),
        motifIds: SEARCH_2D_II_MOTIFS,
      },
      {
        id: 'prep-matrices-search-a-2d-matrix-ii-eight-cells-live',
        title: 'Eight Cells Live',
        trigger: 'Too small? The row to the left goes',
        story:
          'Three ordered columns and one ordered row are sealed away after reading only 15, 11, 7 and 4, the live rectangle has narrowed to eight cells, and the step down from the corner at four lands exactly on the five.',
        art: drawn({
          archetype: 'islands',
          caption: 'three columns and a row',
          // After 15, 11 and 7 all exceed 5, then 4 < 5 sends the walk down onto mat[1][1].
          values: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
          labels: [
            '1',
            '4',
            '7',
            '11',
            '15',
            '2',
            '5',
            '8',
            '12',
            '19',
            '3',
            '6',
            '9',
            '16',
            '22',
            '10',
            '13',
            '14',
            '17',
            '24',
            '18',
            '21',
            '23',
            '26',
            '30',
          ],
          columns: 5,
          secondaryMarks: [0, 1, 2, 3, 4, 7, 8, 9, 12, 13, 14, 17, 18, 19, 22, 23, 24],
          focus: 6,
          band: { label: 'eight cells live, and five is one' },
          note: 'found at row 1',
        }),
        motifIds: SEARCH_2D_II_MOTIFS,
      },
      {
        id: 'prep-matrices-search-a-2d-matrix-ii-seam-drops-down',
        title: 'Seam Drops Down',
        trigger: 'Flattened rows are not one list',
        story:
          'Each row ascends on its own, yet the seam drops from fifteen to two, so the rows cannot be binary-searched as one sorted list; the walk starts at the splitting corner instead, sealing a whole band per step as the live rectangle narrows.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the seam drops, not climbs',
          // Row 0 ends at 15 and row 1 opens at 2, so the flattened order is not sorted.
          values: [1, 4, 7, 11, 15],
          secondary: [2, 5, 8, 12, 19],
          marks: [4],
          secondaryMarks: [0],
          cursors: [
            { at: 4, label: 'ends 15', tone: 'read', step: 0 },
            { at: 0, label: 'starts 2', tone: 'read', lane: 'bottom', step: 0 },
          ],
          note: 'no flat sort',
        }),
        motifIds: SEARCH_2D_II_MOTIFS,
      },
    ],
  },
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
