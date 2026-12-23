import { requireMatrixProblem } from '../problems/sceneMatrixProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const MATRIX_SCENE_ENTRIES_A_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
