import { requireMatrixProblem } from '../problems/sceneMatrixProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const FILL_ROWS_COLUMNS_MOTIFS = [
  'marker-lane',
  'saved-border-verdict',
  'fill-order',
] as const satisfies readonly SceneMotifId[];

const REMOVE_ONES_FLIPS_MOTIFS = [
  'row-relation',
  'parallel-scan',
  'xor-cancel',
] as const satisfies readonly SceneMotifId[];

const ROTATE_MATRIX_MOTIFS = [
  'lifted-key',
  'ring-lap',
  'sealed-cell',
] as const satisfies readonly SceneMotifId[];

const FIND_PATH_MOTIFS = [
  'station-stamp',
  'absent-door',
  'path-backtrack',
] as const satisfies readonly SceneMotifId[];

export const MATRIX_SCENE_ENTRIES_B_PART_1 = [
  {
    problem: requireMatrixProblem('prep-matrices-fill-rows-and-columns-with-1s'),
    eyebrow: 'Borrowed border lanes',
    method: 'Border markers · mark, then fill',
    accent: 'ice',
    requiredMotifIds: FILL_ROWS_COLUMNS_MOTIFS,
    samples: [
      {
        id: 'fill-rows-columns-borrowed-lanes',
        title: 'Borrowed Lanes',
        trigger: 'Inner 1? Mark its row and column',
        story:
          'The two border verdicts are banked first, before a single cell is overwritten, and only then does the first pass of the fill order turn the border into a marker lane: the inner one at row two writes its two marks there, not into any new array.',
        art: drawn({
          archetype: 'grid',
          caption: 'borrow the borders',
          // 4x4 with ones at (0,2) and (2,1); the marking pass has just handled (2,1),
          // setting the row marker (2,0) and the column marker (0,1).
          values: [0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0],
          labels: ['·', '1', '1', '·', '·', '·', '·', '·', '1', '1', '·', '·', '·', '·', '·', '·'],
          columns: 4,
          marks: [1, 8],
          focus: 9,
          band: { label: 'the 1 at (0,2) is already its own column marker' },
          note: 'two markers set',
        }),
        motifIds: FILL_ROWS_COLUMNS_MOTIFS,
      },
      {
        id: 'fill-rows-columns-filling-inward',
        title: 'Filling Inward',
        trigger: 'Row mark or column mark? Fill it',
        story:
          'Every inner cell now reads only its two marks in the marker lane, so the borrowed border steers the fill, and the fill order keeps this pass strictly inside the border while the two banked verdicts wait their turn.',
        art: drawn({
          archetype: 'islands',
          caption: 'the markers steer the fill',
          // Inner cells (i >= 1, j >= 1) filled from the markers; the borders still hold marks.
          values: [0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 0],
          labels: ['', '1', '1', '', '', '1', '1', '', '1', '1', '1', '1', '', '1', '1', ''],
          columns: 4,
          marks: [5, 6, 9, 10, 11, 13, 14],
          focus: 8,
          band: { label: 'row 2 marked, columns 1 and 2 marked' },
          note: 'borders untouched',
        }),
        motifIds: FILL_ROWS_COLUMNS_MOTIFS,
      },
      {
        id: 'fill-rows-columns-border-comes-last',
        title: 'Border Comes Last',
        trigger: 'Flags fill row 0 and column 0 last',
        story:
          'Row zero held a one all along, so its banked verdict fills that whole lane last: the fill order ends at the border, only once every inner cell has finished reading the marker lane.',
        art: drawn({
          archetype: 'grid',
          caption: 'the border pass runs last',
          // Final state: the row-0 flag fills row 0; the column-0 flag was false, so
          // column 0 keeps only the marker it earned at (2,0).
          values: [1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 0],
          labels: ['1', '1', '1', '1', '·', '1', '1', '·', '1', '1', '1', '1', '·', '1', '1', '·'],
          columns: 4,
          marks: [0, 1, 2, 3],
          focus: 0,
          band: { label: 'row flag true, column flag false' },
          note: 'markers die last',
        }),
        motifIds: FILL_ROWS_COLUMNS_MOTIFS,
      },
    ],
  },
  {
    problem: requireMatrixProblem('prep-matrices-remove-all-ones-with-row-and-column-flips'),
    eyebrow: 'Same row or opposite',
    method: 'Row 0 reference · same or opposite',
    accent: 'amber',
    requiredMotifIds: REMOVE_ONES_FLIPS_MOTIFS,
    samples: [
      {
        id: 'remove-ones-flips-row-zero-rules',
        title: 'Row Zero Rules',
        trigger: 'First cell decides same or opposite',
        story:
          'Twin lanes hold row zero against row one, whose first cell fixes the relation for the whole row — opposite — and every later column must honor that same relation, so the column flip and the row flip cancel each tag between them.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'row 0 against row 1',
          // Row 0 is 0 1 1 0; row 1 is its exact complement, so all four columns pair.
          values: [0, 1, 1, 0],
          labels: ['0', '1', '1', '0'],
          secondary: [1, 0, 0, 1],
          secondaryLabels: ['1', '0', '0', '1'],
          marks: [0, 1, 2, 3],
          secondaryMarks: [0, 1, 2, 3],
          cursors: [{ at: 0, label: 'first cell', tone: 'pivot' }],
          band: { from: 0, to: 3 },
          note: 'opposite everywhere',
        }),
        motifIds: REMOVE_ONES_FLIPS_MOTIFS,
      },
      {
        id: 'remove-ones-flips-partly-both',
        title: 'Partly Both',
        trigger: 'Agrees here, inverts there? Unclearable',
        story:
          'Row two is the same as row zero in two columns then opposite in the third, so it holds neither relation, the twin lanes disagree, and no set of flips can cancel its tags to zero.',
        art: drawn({
          archetype: 'grid',
          caption: 'neither same nor opposite',
          // 3x4: row 1 is the complement of row 0, row 2 breaks at column 2.
          values: [0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
          labels: ['0', '1', '1', '0', '1', '0', '0', '1', '0', '1', '0', '0'],
          columns: 4,
          marks: [0, 1, 2, 3],
          secondaryMarks: [2],
          focus: 10,
          band: { label: 'row 2 chose “same” at column 0' },
          note: 'answer false',
        }),
        motifIds: REMOVE_ONES_FLIPS_MOTIFS,
      },
      {
        id: 'remove-ones-flips-columns-then-rows',
        title: 'Columns Then Rows',
        trigger: 'Clear row 0, then flip the opposites',
        story:
          'Two column flips zero row zero, the twin lanes’ opposite row then takes one row flip, and every tag cancels because each row declared its relation — same or opposite — before a single flip was made.',
        art: drawn({
          archetype: 'rail',
          caption: 'flip the columns holding 1',
          values: [0, 1, 1, 0],
          labels: ['0', '1', '1', '0'],
          marks: [1, 2],
          cursors: [{ at: 1, label: 'flip', tone: 'write' }],
          band: { from: 1, to: 2, label: 'these two columns flip' },
          note: 'then one row flip',
        }),
        motifIds: REMOVE_ONES_FLIPS_MOTIFS,
      },
    ],
  },
  {
    problem: requireMatrixProblem('prep-matrices-rotate-matrix-by-90-degrees'),
    eyebrow: 'Quarter turn in place',
    method: 'Rings · four-cell cycles, one temp each',
    accent: 'ice',
    requiredMotifIds: ROTATE_MATRIX_MOTIFS,
    samples: [
      {
        id: 'rotate-matrix-90-four-corners-move',
        title: 'Four Corners Move',
        trigger: 'Rotate four cells with one temp',
        story:
          'One lifted card holds the top-left value while its three partners slide round in a single ring lap, and each of the four lands sealed in its final seat, written once and never rewritten.',
        art: drawn({
          archetype: 'grid',
          caption: 'the outer ring, offset 0',
          // 4x4 of 1..16; the outer ring is the only ring this offset touches, and
          // (3,0) = 13 is the value that becomes the new (0,0).
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
          columns: 4,
          marks: [0, 1, 2, 3, 4, 7, 8, 11, 12, 13, 14, 15],
          secondaryMarks: [12],
          focus: 0,
          band: { label: 'the inner ring never trades with the outer' },
          note: 'top ← left',
        }),
        motifIds: ROTATE_MATRIX_MOTIFS,
      },
      {
        id: 'rotate-matrix-90-one-lap-only',
        title: 'One Lap Only',
        trigger: 'Offset runs to last − 1, never last',
        story:
          'The four seats of one ring lap take turns clockwise and the lifted card drops into the last seat left empty; running the offset one step too far starts a second lap over the same four corners and unseals every one of them.',
        art: drawn({
          archetype: 'ring',
          caption: 'four seats, one temp',
          // The quadruple at offset 0: (0,0)=1, (0,3)=4, (3,3)=16, (3,0)=13, clockwise.
          values: [1, 4, 16, 13],
          marks: [0, 1, 2, 3],
          cursors: [{ at: 0, label: 'temp', tone: 'pivot' }],
          band: { from: 0, to: 3, label: 'one lap' },
          note: '13 → (0,0)',
        }),
        motifIds: ROTATE_MATRIX_MOTIFS,
      },
      {
        id: 'rotate-matrix-90-centre-stays-home',
        title: 'Center Stays Home',
        trigger: 'Odd n? The middle never moves',
        story:
          'An odd square leaves a center cell that no ring lap reaches and that the diagonal flip route leaves sitting on the diagonal, so it stays sealed while every ring around it still needs its lifted card.',
        art: drawn({
          archetype: 'grid',
          caption: 'the odd center is already home',
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9],
          columns: 3,
          marks: [0, 1, 2, 3, 5, 6, 7, 8],
          focus: 4,
          band: { label: 'n = 3 has one ring and one fixed point' },
          note: 'n = 1 does nothing',
        }),
        motifIds: [...ROTATE_MATRIX_MOTIFS, 'transpose-flip'],
      },
    ],
  },
  {
    problem: requireMatrixProblem('prep-matrices-find-path-between-cells'),
    eyebrow: 'Any path will do',
    method: 'Grid DFS · push, branch, pop',
    accent: 'amber',
    requiredMotifIds: FIND_PATH_MOTIFS,
    samples: [
      {
        id: 'find-path-cells-push-then-branch',
        title: 'Push Then Branch',
        trigger: 'Stamp it, push it, try four ways',
        story:
          'The walk stamps each open cell, pushes it, then tries its neighbors right, down, left, up; a wall or an edge is simply skipped, and the list holds only the live chain, never a branch already abandoned.',
        art: drawn({
          archetype: 'islands',
          caption: 'the list is the path',
          // 1 is open, 0 is wall (the fp3 board). Source (0,0), destination (3,3). Trying right
          // first, the walk runs along the top row into the spur (0,2), (0,3), (1,3).
          values: [1, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1],
          columns: 4,
          marks: [0, 1, 2, 3, 7],
          focus: 7,
          band: { label: 'five cells on the path, all four-adjacent' },
          note: 'stamp on entry',
        }),
        motifIds: FIND_PATH_MOTIFS,
      },
      {
        id: 'find-path-cells-dead-end-pops',
        title: 'Dead End Pops',
        trigger: 'Every branch fails? Pop and return false',
        story:
          'The spur ends at (1,3), where every side is a wall, an edge or a stamped cell, so (1,3), (0,3) and (0,2) pop back off the live chain in turn — once in, once out — while their stamps stay put and keep the walk from re-entering.',
        art: drawn({
          archetype: 'islands',
          caption: 'the spur pops back off',
          // After the pops the live chain is (0,0), (0,1); the walk resumes downward from (0,1).
          values: [1, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1],
          columns: 4,
          marks: [0, 1],
          secondaryMarks: [2, 3, 7],
          focus: 7,
          band: { label: 'popped from the path, still stamped visited' },
          note: 'the mark stays',
        }),
        motifIds: [...FIND_PATH_MOTIFS, 'amortized-once'],
      },
      {
        id: 'find-path-cells-the-chain-itself',
        title: 'The Chain Itself',
        trigger: 'Destination reached? The list is the path',
        story:
          'When the destination is pushed, the recursion unwinds with true and pops nothing more, so the seven cells left on the list — source to destination, four-adjacent all the way — are the answer itself.',
        art: drawn({
          archetype: 'rail',
          caption: 'source to destination',
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['(0,0)', '(0,1)', '(1,1)', '(2,1)', '(2,2)', '(3,2)', '(3,3)'],
          marks: [0, 1, 2, 3, 4, 5, 6],
          cursors: [{ at: 6, label: 'dest', tone: 'pivot' }],
          band: { from: 0, to: 6, label: 'a valid path, not guaranteed shortest' },
          note: 'BFS for shortest',
        }),
        motifIds: FIND_PATH_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
