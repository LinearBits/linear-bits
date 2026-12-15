import { requireMatrixProblem } from '../problems/sceneMatrixProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The walled city block, second half: the transform workshop where the border
 * lanes are borrowed and the rings turn a quarter lap, the flood field where a
 * walk stamps cells and pops them again, and the path greenhouse where each cell
 * answers one question about how far it can climb.
 *
 * Vocabulary is claimed, not borrowed: `grid-scan` and `flood-sink` appear only
 * where the mechanism really is a row-major scan or a flood fill, and the DP
 * table tokens (`parent-cells`, `diagonal-parent`, `table-maximum`,
 * `named-state`, `sealed-cell`) only where a cell really does read sealed
 * neighbours out of a table. The matrix tokens now carry the pictures that used
 * to be stood in for: `marker-lane` and `saved-border-verdict` for the borrowed
 * border, `ring-lap` and `transpose-flip` for the quarter turn, `row-relation`
 * for same-or-opposite, `eight-neighbours` for the corner-joined flood,
 * `path-backtrack` and `board-restore` for push-branch-pop, `strict-uphill` for
 * the acyclic climb, and `four-direction-counters` with `anti-diagonal-parent`
 * for the four runs meeting at a cell.
 */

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

const MAX_REGION_MOTIFS = [
  'grid-scan',
  'flood-sink',
  'eight-neighbours',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const WORD_SEARCH_MOTIFS = [
  'letter-trail',
  'mark-on-push',
  'mismatch-stop',
  'board-restore',
] as const satisfies readonly SceneMotifId[];

const LONGEST_PATH_MOTIFS = [
  'named-state',
  'sealed-cell',
  'table-maximum',
] as const satisfies readonly SceneMotifId[];

const LONGEST_PATH_DAG_MOTIFS = [
  'strict-uphill',
  'sealed-cell',
  'amortized-once',
] as const satisfies readonly SceneMotifId[];

const LONGEST_LINE_MOTIFS = [
  'four-direction-counters',
  'parent-cells',
  'diagonal-parent',
  'anti-diagonal-parent',
  'table-maximum',
] as const satisfies readonly SceneMotifId[];

/** Matrices, part two: the transform workshop, the flood field, the path greenhouse. */
export const MATRIX_SCENE_ENTRIES_B = [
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
  {
    problem: requireMatrixProblem('prep-matrices-max-region'),
    eyebrow: 'Biggest blob of ones',
    method: 'Eight-way flood · keep the largest area',
    accent: 'ice',
    requiredMotifIds: MAX_REGION_MOTIFS,
    samples: [
      {
        id: 'max-region-first-land',
        title: 'First Land',
        trigger: 'Unvisited 1? A new region opens',
        story:
          'The row-major scout halts on the first unstamped one, the eight-way spill begins sinking that island cell by cell, stamping each one at the gate, and the best-so-far lantern still reads zero.',
        art: drawn({
          archetype: 'islands',
          caption: 'a new region opens',
          // Ones at (0,1), (1,2), (1,3), (2,0), (2,3), (3,0), (3,1).
          values: [0, 1, 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0],
          columns: 4,
          marks: [1],
          focus: 1,
          band: { label: 'the scan stops at the first unvisited 1' },
          note: 'area starts at 1',
        }),
        motifIds: [...MAX_REGION_MOTIFS, 'mark-on-push'],
      },
      {
        id: 'max-region-diagonals-count',
        title: 'Diagonals Count',
        trigger: 'Four neighbors would split this region',
        story:
          'The eight-way spill joins the lone one through a corner to the cluster below, so the row-major scout’s flood leaves one sunken island of four and the best-so-far lantern reads four.',
        art: drawn({
          archetype: 'islands',
          caption: 'the diagonal joins them',
          values: [0, 1, 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0],
          columns: 4,
          marks: [1, 6, 7, 11],
          focus: 6,
          band: { label: '(0,1) and (1,2) touch only at a corner' },
          note: 'area 4, not 3',
        }),
        motifIds: MAX_REGION_MOTIFS,
      },
      {
        id: 'max-region-largest-stands',
        title: 'Largest Stands',
        trigger: 'Second region smaller? Keep the max',
        story:
          'The row-major scout finds a second region, its own sunken island of three cells spilled the same eight ways, and the best-so-far lantern keeps four because the maximum only ever rises.',
        art: drawn({
          archetype: 'tally',
          caption: 'the running maximum holds',
          values: [4, 3],
          labels: ['region A', 'region B'],
          marks: [0],
          note: 'answer 4',
        }),
        motifIds: MAX_REGION_MOTIFS,
      },
    ],
  },
  {
    problem: requireMatrixProblem('prep-matrices-word-search-on-board'),
    eyebrow: 'Letters on a board',
    method: 'Backtracking DFS · mark, branch, unmark',
    accent: 'amber',
    requiredMotifIds: WORD_SEARCH_MOTIFS,
    samples: [
      {
        id: 'word-search-board-laid-prefix',
        title: 'Laid Prefix',
        trigger: 'Marked cells spell the prefix',
        story:
          'Each cell is stamped at the gate as the walk enters it, so the path spells ABCC; the fifth letter, E, can only go below — the right neighbor holds S, the left holds F and the C above is already stamped — and a stamp is lifted only if its branch fails.',
        art: drawn({
          archetype: 'grid',
          caption: 'the marks spell the prefix',
          // Board ABCE / SFCS / ADEE, searching ABCCED.
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
          labels: ['A', 'B', 'C', 'E', 'S', 'F', 'C', 'S', 'A', 'D', 'E', 'E'],
          columns: 4,
          marks: [0, 1, 2, 6],
          focus: 10,
          band: { label: 'one cell per letter of word[0..3]' },
          note: 'next letter: E',
        }),
        motifIds: WORD_SEARCH_MOTIFS,
      },
      {
        id: 'word-search-board-wrong-letter-out',
        title: 'Wrong Letter Out',
        trigger: 'Cell is not word[i]? Fail here',
        story:
          'The neighbor to the right holds E while the word wants C, so it is no such door: the letter test fails before anything is stamped, this branch never grows the path spelling past ABC, and there is no mark to lift — the walk just tries the next neighbor.',
        art: drawn({
          archetype: 'grid',
          caption: 'wrong letter, dead branch',
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
          labels: ['A', 'B', 'C', 'E', 'S', 'F', 'C', 'S', 'A', 'D', 'E', 'E'],
          columns: 4,
          marks: [0, 1, 2],
          secondaryMarks: [2],
          focus: 3,
          band: { label: 'word[3] is C, the cell is E' },
          note: 'try the next neighbor',
        }),
        motifIds: WORD_SEARCH_MOTIFS,
      },
      {
        id: 'word-search-board-marks-lift-out',
        title: 'Marks Lift Out',
        trigger: 'Branch fails? Lift its mark',
        story:
          'ABCB dies because the board’s only B is already stamped at the gate on this path spelling, leaving no such door; each stamp is lifted as its branch fails, so the visited grid is clean again for the next start.',
        art: drawn({
          archetype: 'rail',
          caption: 'one cell per path',
          values: [1, 2, 3, 4],
          labels: ['A', 'B', 'C', 'B'],
          marks: [0, 1, 2],
          hollowMarks: [3],
          cursors: [{ at: 3, label: 'no free B', tone: 'pivot' }],
          band: { from: 0, to: 2, label: 'three cells stamped' },
          note: 'marks all lifted',
        }),
        motifIds: WORD_SEARCH_MOTIFS,
      },
    ],
  },
  {
    problem: requireMatrixProblem('prep-matrices-longest-increasing-path'),
    eyebrow: 'Climb from every cell',
    method: 'Memo per cell · four uphill neighbors',
    accent: 'ice',
    requiredMotifIds: LONGEST_PATH_MOTIFS,
    samples: [
      {
        id: 'longest-increasing-path-one-question-each',
        title: 'One Question Each',
        trigger: 'How far can I climb from here?',
        story:
          'Each cell answers one question, how far can I climb from here, so the middle 1 on the bottom row reads its two larger neighbors, 6 (climbs 2) and 2 (climbs 3), and seals four, and the biggest cell wins.',
        art: drawn({
          archetype: 'grid',
          caption: 'one question per cell',
          // 9 9 4 / 6 6 8 / 2 1 1; the 1 at (2,1) may climb to 6 or to 2.
          values: [9, 9, 4, 6, 6, 8, 2, 1, 1],
          columns: 3,
          secondaryMarks: [4, 6],
          focus: 7,
          band: { label: 'the equal 1 to its right is not an edge' },
          note: '1 + max(2, 3)',
        }),
        motifIds: LONGEST_PATH_MOTIFS,
      },
      {
        id: 'longest-increasing-path-cached-forever',
        title: 'Cached Forever',
        trigger: 'Cached value, not a route length',
        story:
          'The memo now holds every cell’s own answer, each sealed on its first return because the question depends on the cell alone, never the route, and the biggest cell wins at four.',
        art: drawn({
          archetype: 'grid',
          caption: 'the memo, fully sealed',
          // Longest increasing path starting at each cell of 9 9 4 / 6 6 8 / 2 1 1.
          values: [1, 1, 2, 2, 2, 1, 3, 4, 2],
          columns: 3,
          marks: [0, 1, 2, 3, 4, 5, 6, 7, 8],
          focus: 7,
          band: { label: 'no visited flag: strict increase cannot revisit' },
          note: 'each cell once',
        }),
        motifIds: LONGEST_PATH_MOTIFS,
      },
      {
        id: 'longest-increasing-path-read-the-maximum',
        title: 'Read The Maximum',
        trigger: 'Answer is the max, not the last',
        story:
          'Nine sealed answers stand side by side, each the one question its cell answers, and the biggest cell wins with four, while the last cell filled says nothing at all.',
        art: drawn({
          archetype: 'tally',
          caption: 'the tallest memo cell',
          values: [1, 1, 2, 2, 2, 1, 3, 4, 2],
          marks: [7],
          note: 'answer 4',
        }),
        motifIds: LONGEST_PATH_MOTIFS,
      },
    ],
  },
  {
    problem: requireMatrixProblem('prep-matrices-longest-increasing-path-in-a-matrix'),
    eyebrow: 'Strictly uphill is acyclic',
    method: 'DAG memo · cache on the first return',
    accent: 'amber',
    requiredMotifIds: LONGEST_PATH_DAG_MOTIFS,
    samples: [
      {
        id: 'longest-increasing-path-in-matrix-strictly-uphill',
        title: 'Strictly Uphill',
        trigger: 'Equal neighbor? Not an edge',
        story:
          'Only a strictly greater neighbor is an edge — an equal one is not — so nothing can climb back to itself, each cell expands once in and once out, and its value is sealed the first time the recursion returns.',
        art: drawn({
          archetype: 'grid',
          caption: 'three edges, one refusal',
          // 3 4 5 / 3 2 6 / 2 2 1; the centre 2 may climb to 4, 3 and 6 but not to the 2 below.
          values: [3, 4, 5, 3, 2, 6, 2, 2, 1],
          columns: 3,
          secondaryMarks: [1, 3, 5],
          focus: 4,
          band: { label: 'the 2 directly below is equal, so no edge' },
          note: '≥ would loop',
        }),
        motifIds: LONGEST_PATH_DAG_MOTIFS,
      },
      {
        id: 'longest-increasing-path-in-matrix-no-loops-here',
        title: 'No Loops Here',
        trigger: 'Uphill edges make a DAG',
        story:
          'Drawn as stations, three, four, five and six form one strictly uphill chain, and no looping track exists to forbid an order, so each cell is sealed on its first return and each track is walked once in, once out.',
        art: drawn({
          archetype: 'graph',
          caption: 'a map that cannot loop',
          // Stations: (0,0)=3, (0,1)=4, (0,2)=5, (1,2)=6, (1,1)=2, (2,1)=2.
          values: [3, 4, 5, 6, 2, 2],
          labels: ['3', '4', '5', '6', '2', '2'],
          // Tracks 3→4, 4→5, 5→6, 2→4, 2→6, all strictly uphill.
          secondary: [0, 1, 1, 2, 2, 3, 4, 1, 4, 3],
          // Edge indices, not station indices: the three on the winning chain.
          secondaryMarks: [0, 1, 2],
          marks: [0, 1, 2, 3],
          focus: 4,
          cursors: [{ at: 5, label: 'no track out', tone: 'pivot' }],
          band: { label: 'every track runs strictly uphill' },
          note: 'longest = 4',
        }),
        motifIds: [...LONGEST_PATH_DAG_MOTIFS, 'cycle-verdict'],
      },
      {
        id: 'longest-increasing-path-in-matrix-inked-on-return',
        title: 'Sealed On Return',
        trigger: 'Cache hit? Hand it straight back',
        story:
          'Nine cells carry sealed lengths now, each written the first time its recursion returns and never rewritten, each expanded once in and once out, because every step is strictly uphill.',
        art: drawn({
          archetype: 'grid',
          caption: 'every cell sealed once',
          // Longest increasing path starting at each cell of 3 4 5 / 3 2 6 / 2 2 1.
          values: [4, 3, 2, 1, 4, 1, 2, 1, 2],
          columns: 3,
          marks: [0, 1, 2, 3, 4, 5, 6, 7, 8],
          focus: 0,
          band: { label: 'two cells tie at four; the answer is the length, 4' },
          note: 'answer 4',
        }),
        motifIds: LONGEST_PATH_DAG_MOTIFS,
      },
    ],
  },
  {
    problem: requireMatrixProblem('prep-matrices-longest-line-of-consecutive-one-in-matrix'),
    eyebrow: 'Four runs per cell',
    method: 'Four counters · left, up, both diagonals',
    accent: 'ice',
    requiredMotifIds: LONGEST_LINE_MOTIFS,
    samples: [
      {
        id: 'longest-line-ones-four-predecessors',
        title: 'Four Predecessors',
        trigger: 'Left, up, up-left, up-right',
        story:
          'This corner one keeps four arrows and reads three parent cells — left, up and the diagonal corner up-left — while its up-right predecessor falls off the grid, and the biggest cell wins across all four counters.',
        art: drawn({
          archetype: 'grid',
          caption: 'four counters, one cell',
          // 1 0 0 0 / 0 1 0 1 / 0 0 1 1 / 1 0 0 1.
          values: [1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1],
          labels: ['1', '·', '·', '·', '·', '1', '·', '1', '·', '·', '1', '1', '1', '·', '·', '1'],
          columns: 4,
          secondaryMarks: [10, 11, 14],
          focus: 15,
          band: { label: 'border cells start their missing directions at 1' },
          note: 'up-right is off-grid',
        }),
        motifIds: LONGEST_LINE_MOTIFS,
      },
      {
        id: 'longest-line-ones-up-right-parent',
        title: 'Up-Right Parent',
        trigger: 'Anti-diagonal parent is (r−1, c+1)',
        story:
          'The up-right predecessor sits at (r−1, c+1), the mirror of the diagonal corner, so this arrow reads a parent cell in the previous row’s next column, and the biggest cell wins only once all four arrows are counted.',
        art: drawn({
          archetype: 'grid',
          caption: 'the up-right predecessor',
          values: [1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1],
          labels: ['1', '·', '·', '·', '·', '1', '·', '1', '·', '·', '1', '1', '1', '·', '·', '1'],
          columns: 4,
          secondaryMarks: [5, 7],
          focus: 10,
          band: { label: 'one rolling row: (r−1, c+1) is still intact, (r−1, c−1) is not' },
          note: 'anti-diagonal 2',
        }),
        motifIds: [...LONGEST_LINE_MOTIFS, 'rolling-row'],
      },
      {
        id: 'longest-line-ones-the-longest-line',
        title: 'The Longest Line',
        trigger: 'Longest run ends at some cell',
        story:
          'Four ones sit on one diagonal, each taking one plus its diagonal corner parent cell, so that arrow reaches four; the vertical run stops at three and no up-right predecessor chain passes two, so the biggest cell wins with four.',
        art: drawn({
          archetype: 'islands',
          caption: 'the winning diagonal',
          values: [1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1],
          labels: ['1', '', '', '', '', '1', '', '1', '', '', '1', '1', '1', '', '', '1'],
          columns: 4,
          marks: [0, 5, 10, 15],
          focus: 15,
          band: { label: 'the vertical run in column 3 reaches only three' },
          note: 'answer 4',
        }),
        motifIds: LONGEST_LINE_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
