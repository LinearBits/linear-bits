import { requireDpRefStateProblem } from '../problems/sceneDpRefStateProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The half of the reference-table volume where the state stops being an index.
 * A booth pair, a base-3 occupancy word, a (position, speed) tuple, two suffix
 * cursors, a stack of indices, a padded corner table: each one is a table whose
 * row heading has to be invented before a single cell can be filled.
 */

const ATTENDANCE_MOTIFS = [
  'named-states',
  'mode-carry',
  'forbidden-transition',
  'count-not-best',
] as const satisfies readonly SceneMotifId[];

const AND_SUM_MOTIFS = [
  'bitmask-slot',
  'named-states',
  'count-as-index',
] as const satisfies readonly SceneMotifId[];

const RACE_CAR_MOTIFS = [
  'state-tuple',
  'implicit-node',
  'visited-on-push',
] as const satisfies readonly SceneMotifId[];

const REGEX_MOTIFS = [
  'memo-cache',
  'skip-or-take-char',
  'named-state',
] as const satisfies readonly SceneMotifId[];

const SCREEN_FIT_MOTIFS = [
  'resumable-cursor',
  'wrap-seam',
  'shelf-break',
] as const satisfies readonly SceneMotifId[];

const MIN_DIFF_MOTIFS = [
  'meet-in-middle',
  'bitmask-slot',
  'count-as-index',
] as const satisfies readonly SceneMotifId[];

const VALID_PARENS_MOTIFS = [
  'sentinel-anchor',
  'index-not-value',
  'span-width',
] as const satisfies readonly SceneMotifId[];

const MAX_RECT_MOTIFS = [
  'histogram-row',
  'monotonic-stack',
  'span-width',
] as const satisfies readonly SceneMotifId[];

const RANGE_2D_MOTIFS = [
  'rect-corner-sum',
  'running-total',
  'padded-ends',
] as const satisfies readonly SceneMotifId[];

/** Reference tables whose state is a booth, a mask, a pair or a corner. */
export const DP_REF_STATE_SCENE_ENTRIES = [
  {
    problem: requireDpRefStateProblem('imp-84-student-attendance-record-ii'),
    eyebrow: 'Two counters, six booths',
    method: 'Six booths · P resets, L climbs, A crosses',
    accent: 'amber',
    requiredMotifIds: ATTENDANCE_MOTIFS,
    samples: [
      {
        id: 'attendance-late-run-climbs',
        title: 'The Late Booths',
        trigger: 'Late run across, absences down',
        story:
          'At length two the three no-absence booths hold 2, 1 and 1, and appending L pours each booth into the booth on its right, which is exactly why the L=2 booth has nowhere left to pour and a third late is barred.',
        art: drawn({
          archetype: 'modes',
          caption: 'the late run climbs right',
          // Counts in the a = 0 row at length 2, one per late-run length.
          values: [2, 1, 1],
          labels: ['A0 · L0', 'A0 · L1', 'A0 · L2'],
          // Arrow captions between consecutive booths: appending one late.
          secondaryLabels: ['append L', 'append L'],
          marks: [0, 1, 2],
          focus: 2,
          band: { label: 'a third late has no booth to enter' },
          note: 'P sends every booth back to L0',
        }),
        motifIds: [...ATTENDANCE_MOTIFS, 'named-modes'],
      },
      {
        id: 'attendance-six-booth-total',
        title: 'Sum Of Six',
        trigger: 'The answer is every booth added up',
        story:
          'The six booths at length two hold 2, 1, 1 across the no-absence row and 3, 1, 0 across the one-absence row, and the answer 8 is their total — booth (A=1, L=2) is still empty because ALL needs three characters.',
        art: drawn({
          archetype: 'loom',
          caption: 'absences by late run',
          // Row-major: row 0 is a = 0, row 1 is a = 1; columns are the late run.
          values: [2, 1, 1, 3, 1, 0],
          labels: ['L=0', 'L=1', 'L=2', '', '', ''],
          secondaryLabels: ['A=0', 'A=1'],
          marks: [0, 1, 2, 3, 4],
          band: { label: 'six booths sum to 8' },
          note: 'n = 2',
        }),
        motifIds: [...ATTENDANCE_MOTIFS, 'rolling-cells', 'dead-cell'],
      },
      {
        id: 'attendance-half-the-ledger',
        title: 'Half The Ledger',
        trigger: 'Ending on L is still awardable',
        story:
          'Reading only the two booths whose late run is zero collects 2 and 3 and returns 5, silently dropping PL, LL and AL — the three length-two records that happen to end on a late and are awardable all the same.',
        art: drawn({
          archetype: 'rail',
          caption: 'summing the wrong booths',
          // The l = 0 booths first, then everything the buggy read leaves behind.
          values: [2, 3, 1, 1, 1, 0],
          labels: ['A0·L0', 'A1·L0', 'A0·L1', 'A0·L2', 'A1·L1', 'A1·L2'],
          marks: [0, 1],
          cursors: [{ at: 1, label: 'stops here', tone: 'read', step: 0 }],
          band: { from: 2, to: 5, label: 'these three records end on a late' },
          note: 'answers 5, not 8',
        }),
        motifIds: [...ATTENDANCE_MOTIFS, 'table-maximum'],
      },
    ],
  },
  {
    problem: requireDpRefStateProblem('imp-72-maximum-and-sum-of-array'),
    eyebrow: 'Two seats per slot',
    method: 'Seat-count mask · the digit sum names the number',
    accent: 'ice',
    requiredMotifIds: AND_SUM_MOTIFS,
    samples: [
      {
        id: 'andsum-digits-count-seats',
        title: 'Seats As Digits',
        trigger: 'Digit sum names the next number',
        story:
          'Five numbers are already seated — 1 and 4 in slot one, 2 in slot two, 3 and 5 in slot three — so the seat-count digits read 2, 1, 2, their sum is five, and the number now in hand is nums[5] = 6.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'two seats per slot',
          // Top row is each slot's first seat, bottom row its second.
          values: [1, 2, 3, 4, 0, 5],
          labels: ['1', '2', '3', '4', '', '5'],
          marks: [0, 1, 2, 3, 5],
          focus: 4,
          secondary: [6],
          secondaryLabels: ['nums[5] = 6'],
          band: { label: 'mask digits 2 · 1 · 2, five seats taken' },
          note: 'slot 2 has one seat left',
        }),
        motifIds: [...AND_SUM_MOTIFS, 'take-or-skip'],
      },
      {
        id: 'andsum-six-ands',
        title: 'Six ANDs',
        trigger: 'Score is num AND its slot number',
        story:
          'Slot one pays 1 AND 1 = 1 and 4 AND 1 = 0, slot two pays 2 and 2, slot three pays 3 and 1, so the six ANDs total 9 while the 4 contributes nothing from any seat it could possibly take.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'six ANDs make nine',
          // Top lane: the numbers in placement order within their slots.
          values: [1, 4, 2, 6, 3, 5],
          labels: ['1', '4', '2', '6', '3', '5'],
          // Bottom lane: what each seat actually pays.
          secondary: [1, 0, 2, 2, 3, 1],
          secondaryLabels: ['1&1', '4&1', '2&2', '6&2', '3&3', '5&3'],
          marks: [0, 2, 3, 4, 5],
          secondaryMarks: [0, 2, 3, 4, 5],
          cursors: [{ at: 1, label: '4 pays nothing', tone: 'read', step: 0 }],
          band: { from: 0, to: 5 },
          note: 'total 9',
        }),
        motifIds: [...AND_SUM_MOTIFS, 'named-state'],
      },
      {
        id: 'andsum-empty-seats',
        title: 'Seats Never Filled',
        trigger: 'Read the best cell, not the last',
        story:
          'With nums = [1, 2] and three slots only two of the six seats ever fill, so the all-full mask 222 is never written, and reading the answer out of it returns 0 rather than the 3 sitting in a cell whose digits sum to two.',
        art: drawn({
          archetype: 'rail',
          caption: 'the full mask is unreachable',
          values: [1, 2, 0, 0, 0, 0],
          labels: ['1', '2', '·', '·', '·', '·'],
          marks: [0, 1],
          hollowMarks: [2, 3, 4, 5],
          cursors: [{ at: 5, label: 'mask 222', tone: 'read', step: 0 }],
          band: { from: 2, to: 5, label: 'four seats stay empty forever' },
          note: 'answers 0, not 3',
        }),
        motifIds: [...AND_SUM_MOTIFS, 'table-maximum', 'dead-cell'],
      },
    ],
  },
  {
    problem: requireDpRefStateProblem('imp-80-race-car'),
    eyebrow: 'Position and speed',
    method: 'BFS on (pos, speed) · A doubles, R flips',
    accent: 'amber',
    requiredMotifIds: RACE_CAR_MOTIFS,
    samples: [
      {
        id: 'racecar-pair-on-the-plate',
        title: 'Overshoot And Flip',
        trigger: 'Overshoot, flip, coast back',
        story:
          'The car leaves (0, 1) and rides A three times to (7, 8), overshooting the target 6, then one R holds the position and flips the speed to −1, and a final A lands exactly on (6, −2) after five instructions.',
        art: drawn({
          archetype: 'graph',
          caption: 'each node is a pair',
          // Node ids along the shortest instruction string for target 6.
          values: [0, 1, 2, 3, 4, 5],
          labels: ['0,1', '1,2', '3,4', '7,8', '7,-1', '6,-2'],
          // Flat edge pairs: A, A, A, R, A.
          secondary: [0, 1, 1, 2, 2, 3, 3, 4, 4, 5],
          // Edge index 3 is the single reverse.
          secondaryMarks: [3],
          marks: [5],
          focus: 5,
          cursors: [{ at: 3, label: 'past the target', tone: 'pivot' }],
          band: { label: 'A doubles the speed, R only flips it' },
          note: 'AAARA',
        }),
        motifIds: [...RACE_CAR_MOTIFS, 'generated-neighbour', 'level-count'],
      },
      {
        id: 'racecar-level-is-the-answer',
        title: 'Two Levels Down',
        trigger: 'The level number is the answer',
        story:
          'Target 3 settles two levels down: (0, 1) fans into (1, 2) and (0, −1), those fan into (3, 4), (1, −1) and (−1, −2) — a position the 0 < pos bound prunes — and the first state whose position is 3 carries its instruction count in the level it sits on.',
        art: drawn({
          archetype: 'layers',
          caption: 'the level is the answer',
          // Every state reached, layer by layer.
          values: [0, 1, 2, 3, 4, 5],
          labels: ['0,1', '1,2', '0,-1', '3,4', '1,-1', '-1,-2'],
          // How many states sit on each BFS level.
          secondary: [1, 2, 3],
          secondaryLabels: ['0 moves', '1 move', '2 moves'],
          marks: [3],
          focus: 3,
          band: { label: 'target 3 appears on level 2' },
          note: 'AA',
        }),
        motifIds: [...RACE_CAR_MOTIFS, 'level-count'],
      },
      {
        id: 'racecar-position-only',
        title: 'Speed Forgotten',
        trigger: 'R changes nothing but the speed',
        story:
          'Dropping the speed from the state leaves a visited set of bare positions, and since R never moves the car every reverse looks already seen, so the search only accelerates through 1, 3, 7 and 15 and target 6 is never reached at all.',
        art: drawn({
          archetype: 'rail',
          caption: 'positions only, no speed',
          values: [0, 1, 2, 3, 4, 5, 6, 7],
          labels: ['0', '1', '2', '3', '4', '5', '6', '7'],
          marks: [0, 1, 3, 7],
          hollowMarks: [2, 4, 5, 6],
          cursors: [{ at: 6, label: 'never reached', tone: 'read', step: 0 }],
          band: { from: 0, to: 7, label: 'every reverse looks already seen' },
          note: 'A only: 1, 3, 7, 15',
        }),
        motifIds: [...RACE_CAR_MOTIFS, 'seen-set'],
      },
    ],
  },
  {
    problem: requireDpRefStateProblem('imp-82-regular-expression-matching'),
    eyebrow: 'The star owns a letter',
    method: 'Memo on (i, j) · skip the pair or eat one',
    accent: 'ice',
    requiredMotifIds: REGEX_MOTIFS,
    samples: [
      {
        id: 'regexm-two-doors-of-a-star',
        title: 'Two Doors',
        trigger: 'Skip the pair or eat one letter',
        story:
          'Matching aa against a* asks one cell, match(0, 0), and the star hands it two parents: skip the whole pair down to match(0, 2), which is false, or eat one a and stay on the same pattern index at match(1, 0), which is true.',
        art: drawn({
          archetype: 'loom',
          caption: 'suffix meets suffix',
          // Rows are suffixes of "aa", columns are suffixes of "a*".
          values: [1, 0, 0, 1, 0, 0, 1, 0, 1],
          labels: ['a*', '*', 'end', '', '', '', '', '', ''],
          secondaryLabels: ['aa', 'a', 'end'],
          marks: [0, 3, 6, 8],
          // The two parents of the answer cell.
          secondaryMarks: [2, 3],
          focus: 0,
          band: { label: 'the * column is never entered on its own' },
          note: 'answer: true',
        }),
        motifIds: [...REGEX_MOTIFS, 'take-or-skip', 'dead-cell'],
      },
      {
        id: 'regexm-pattern-runs-out',
        title: 'Both Must End',
        trigger: 'Pattern done but s is not',
        story:
          'Matching aa against the pattern a leaves the second a with no pattern left to consume, and because the base case is true only when both indices finish together, the cell answers false instead of reporting a matched prefix.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the pattern runs out first',
          values: [1, 1],
          labels: ['a', 'a'],
          secondary: [1],
          secondaryLabels: ['a'],
          marks: [0],
          secondaryMarks: [0],
          cursors: [
            { at: 1, label: 's not empty', tone: 'read', step: 0 },
            { at: 0, label: 'p exhausted', tone: 'pivot', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 1 },
          note: 'false',
        }),
        motifIds: [...REGEX_MOTIFS, 'length-gate'],
      },
      {
        id: 'regexm-zero-copies',
        title: 'Zero Copies',
        trigger: 'a* may take no a at all',
        story:
          'Matching b against a*b takes the a* pair zero times, jumping the pattern index straight past a and * onto b, so a solver that reads a* as at least one a never reaches that b and answers false where the truth is true.',
        art: drawn({
          archetype: 'rail',
          caption: 'a star can take nothing',
          values: [0, 0, 1],
          labels: ['a', '*', 'b'],
          marks: [2],
          hollowMarks: [0, 1],
          cursors: [
            { at: 0, label: 'zero copies', tone: 'left', step: 1 },
            { at: 2, label: 'must match b', tone: 'write', step: 0 },
          ],
          band: { from: 0, to: 1, label: 'skip the pair without eating anything' },
          note: 's = "b" → true',
        }),
        motifIds: [...REGEX_MOTIFS, 'blank-wildcard'],
      },
    ],
  },
  {
    problem: requireDpRefStateProblem('imp-83-sentence-screen-fitting'),
    eyebrow: 'One counter, no rows',
    method: 'Character counter · mod names, divide counts',
    accent: 'amber',
    requiredMotifIds: SCREEN_FIT_MOTIFS,
    samples: [
      {
        id: 'screenfit-row-break',
        title: 'Three Blank Columns',
        trigger: 'A word never straddles the break',
        story:
          'On a two-by-eight screen hello fills five columns and world will not fit in the three that remain, so the row breaks early, three columns stay blank, and the second row begins cleanly at w rather than mid-word.',
        art: drawn({
          archetype: 'grid',
          caption: 'two rows, eight columns',
          values: [1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0],
          labels: ['h', 'e', 'l', 'l', 'o', '', '', '', 'w', 'o', 'r', 'l', 'd', '', '', ''],
          columns: 8,
          marks: [0, 1, 2, 3, 4, 8, 9, 10, 11, 12],
          focus: 5,
          band: { label: 'world needs five columns; only three are left' },
          note: 'start: 0 → 6 → 12',
        }),
        motifIds: [...SCREEN_FIT_MOTIFS, 'no-progress-guard'],
      },
      {
        id: 'screenfit-one-lap',
        title: 'One Lap',
        trigger: 'Mod for the word, divide for count',
        story:
          'The sentence rides a twelve-character ring, hello·world·, and the counter start climbs 0 to 6 to 12, so start mod 12 names the next character to place while start divided by 12 counts the one complete repetition on the screen.',
        art: drawn({
          archetype: 'ring',
          caption: 'start mod twelve',
          values: [1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0],
          labels: ['h', 'e', 'l', 'l', 'o', '·', 'w', 'o', 'r', 'l', 'd', '·'],
          marks: [5, 11],
          cursors: [
            { at: 6, label: 'row 2 starts', tone: 'read' },
            { at: 0, label: 'start 12 wraps', tone: 'left' },
          ],
          // A band that wraps past the seam: one full lap of the sentence.
          band: { from: 6, to: 5, label: 'one lap is one repetition' },
          note: 'answer: 1',
        }),
        motifIds: [...SCREEN_FIT_MOTIFS, 'memo-cache', 'one-pass-only'],
      },
      {
        id: 'screenfit-glued-seam',
        title: 'Glued Seam',
        trigger: 'Trailing space, or the words glue',
        story:
          'Building the sentence as hello world with no trailing space glues d to the next h, so the repair walks back across the seam all the way to w, start ends at 6 instead of 12, and the screen reports 0 repetitions.',
        art: drawn({
          archetype: 'rail',
          caption: 'no space at the seam',
          values: [1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1],
          labels: ['h', 'e', 'l', 'l', 'o', '·', 'w', 'o', 'r', 'l', 'd'],
          marks: [5],
          cursors: [
            { at: 3, label: 'cut lands here', tone: 'read', step: 0 },
            { at: 6, label: 'walks back to w', tone: 'left', step: -1 },
          ],
          band: { from: 6, to: 10, label: 'world is glued to the next hello' },
          note: 'answers 0, not 1',
        }),
        motifIds: [...SCREEN_FIT_MOTIFS, 'no-progress-guard'],
      },
    ],
  },
  {
    problem: requireDpRefStateProblem('imp-79-partition-array-into-two-arrays-to-minimize-sum-'),
    eyebrow: 'Halve it, then pair',
    method: 'Two halves · bucket by size, then search',
    accent: 'ice',
    requiredMotifIds: MIN_DIFF_MOTIFS,
    samples: [
      {
        id: 'mindiff-both-halves',
        title: 'Buckets By Size',
        trigger: 'Size k left needs size n−k right',
        story:
          'The four numbers split into halves [3, 9] and [7, 3], each half lists all four of its subset sums filed under how many numbers went into them, and a size-two pick of 12 on the left can only be completed by a size-zero pick on the right.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'every subset of each half',
          // Left half [3, 9]: the four subset sums.
          values: [0, 3, 9, 12],
          labels: ['{} · 0', '{3} · 1', '{9} · 1', '{3,9} · 2'],
          // Right half [7, 3]: the four subset sums.
          secondary: [0, 7, 3, 10],
          secondaryLabels: ['{} · 0', '{7} · 1', '{3} · 1', '{7,3} · 2'],
          marks: [3],
          secondaryMarks: [0],
          cursors: [
            { at: 3, label: 'size 2', tone: 'read', step: 0 },
            { at: 0, label: 'needs size 0', tone: 'pivot', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 3 },
          note: 'total 22',
        }),
        motifIds: [...MIN_DIFF_MOTIFS, 'divide-halves', 'sorted-rails'],
      },
      {
        id: 'mindiff-two-pans',
        title: 'Twelve Against Ten',
        trigger: 'Gap is |total − 2 × one side|',
        story:
          'With a total of 22, the pair {3, 9} weighing 12 against {7, 3} weighing 10 leaves a gap of 2, and since no two-against-two split of these four numbers reaches 11 on each pan, 2 is the smallest gap available.',
        art: drawn({
          archetype: 'scale',
          caption: 'twelve against ten',
          values: [12, 10],
          labels: ['{3, 9} = 12', '{7, 3} = 10'],
          band: { label: 'gap 2, and 11 apiece is unreachable' },
          note: '|22 − 2 × 12| = 2',
        }),
        motifIds: [...MIN_DIFF_MOTIFS, 'midpoint-probe'],
      },
      {
        id: 'mindiff-equal-sizes',
        title: 'Three Against One',
        trigger: 'Closest to half is not enough',
        story:
          'On [1, 1, 1, 5] the subset nearest half the total is {1, 1, 1} at 3 against {5}, a gap of 2, but three against one is not a split of four numbers into halves, and the legal best is {1, 5} against {1, 1}, a gap of 4.',
        art: drawn({
          archetype: 'rail',
          caption: 'sizes must match',
          values: [1, 1, 1, 5],
          labels: ['1', '1', '1', '5'],
          marks: [0, 1, 2],
          hollowMarks: [3],
          cursors: [{ at: 2, label: 'three taken', tone: 'read', step: 0 }],
          band: { from: 0, to: 2, label: 'three against one is not a legal split' },
          note: 'answers 2, truth is 4',
        }),
        motifIds: [...MIN_DIFF_MOTIFS, 'length-gate'],
      },
    ],
  },
  {
    problem: requireDpRefStateProblem('imp-69-longest-valid-parentheses'),
    eyebrow: 'A boundary under the pile',
    method: 'Index stack · measure from the new top',
    accent: 'amber',
    requiredMotifIds: VALID_PARENS_MOTIFS,
    samples: [
      {
        id: 'lvp-anchor-at-the-bottom',
        title: 'Anchor First',
        trigger: 'Seed −1 before the scan starts',
        story:
          'Scanning )()()) the pile starts holding −1, the leading ) replaces it with index 0, and from then on the pile rises to two and falls back onto that boundary index until the final ) pops it away and becomes the boundary itself.',
        art: drawn({
          archetype: 'stack',
          caption: 'the boundary at the bottom',
          // Pile height after each character of ")()())".
          values: [1, 2, 1, 2, 1, 1],
          // What the pile actually holds at i = 4, bottom first.
          secondary: [0, 3],
          secondaryLabels: ['stack at i = 4'],
          marks: [2, 4],
          cursors: [{ at: 4, label: 'pop, then measure', tone: 'read' }],
          note: 'index 0 is no opener',
        }),
        motifIds: [...VALID_PARENS_MOTIFS, 'pending-openers', 'empty-stack-guard'],
      },
      {
        id: 'lvp-measure-to-the-top',
        title: 'Measure To Top',
        trigger: 'Pop first, then measure to the top',
        story:
          'At index 4 the closing bracket pops index 3 off the pile, the new top is the boundary 0, and the span is read as 4 − 0 = 4, which is exactly the run ()() lying between that boundary and the read head.',
        art: drawn({
          archetype: 'sweep',
          caption: 'measure to the new top',
          values: [0, 1, 2, 3, 4, 5],
          labels: [')', '(', ')', '(', ')', ')'],
          marks: [1, 2, 3, 4],
          hollowMarks: [0, 5],
          cursors: [
            { at: 0, label: 'boundary', tone: 'pivot', step: 0 },
            { at: 4, label: 'i = 4', tone: 'read', step: 1 },
          ],
          band: { from: 1, to: 4, label: 'i − top = 4' },
          note: 'best = 4',
        }),
        motifIds: [...VALID_PARENS_MOTIFS, 'pop-closes'],
      },
      {
        id: 'lvp-no-anchor',
        title: 'Nothing Underneath',
        trigger: 'Empty pile? Something must anchor it',
        story:
          'Starting from an empty pile, the first ) of ()() pops onto nothing and index 1 is pushed as the boundary, so the second pair measures only 3 − 1 = 2 and the answer comes back 2 where the whole string is valid at 4.',
        art: drawn({
          archetype: 'rail',
          caption: 'no anchor under the pile',
          values: [0, 1, 2, 3],
          labels: ['(', ')', '(', ')'],
          marks: [2, 3],
          hollowMarks: [0, 1],
          cursors: [
            { at: 1, label: 'becomes the boundary', tone: 'pivot', step: 0 },
            { at: 3, label: 'i = 3', tone: 'read', step: 0 },
          ],
          band: { from: 2, to: 3, label: '3 − 1 = 2, and the first pair is lost' },
          note: 'answers 2, not 4',
        }),
        motifIds: [...VALID_PARENS_MOTIFS, 'empty-stack-guard'],
      },
    ],
  },
  {
    problem: requireDpRefStateProblem('imp-70-maximal-rectangle'),
    eyebrow: 'Rows become bars',
    method: 'Row histograms · one monotonic stack each',
    accent: 'ice',
    requiredMotifIds: MAX_RECT_MOTIFS,
    samples: [
      {
        id: 'maxrect-row-of-bars',
        title: 'Heights Roll Down',
        trigger: 'Each row is bars over the rows above',
        story:
          'Rolling down the example matrix, column 0 counts 1, 2, 3, 4 consecutive ones while column 1 is knocked back to zero in three of its four rows, so row 2 hands the histogram 3, 1, 3, 2, 2 to the stack and every rectangle ending on that row is a span of bars inside it.',
        art: drawn({
          archetype: 'grid',
          caption: 'each row is a histogram',
          // height[r][c]: consecutive ones ending at that cell.
          values: [1, 0, 1, 0, 0, 2, 0, 2, 1, 1, 3, 1, 3, 2, 2, 4, 0, 0, 3, 0],
          labels: [
            '1',
            '0',
            '1',
            '0',
            '0',
            '2',
            '0',
            '2',
            '1',
            '1',
            '3',
            '1',
            '3',
            '2',
            '2',
            '4',
            '0',
            '0',
            '3',
            '0',
          ],
          columns: 5,
          marks: [10, 11, 12, 13, 14],
          // The two cells stacked above the focus, which is why it reads 3.
          secondaryMarks: [2, 7],
          focus: 12,
          band: { label: 'a single 0 resets that column to nothing' },
          note: 'row 2 → 3, 1, 3, 2, 2',
        }),
        motifIds: [...MAX_RECT_MOTIFS, 'rolling-cells'],
      },
      {
        id: 'maxrect-widest-cheap-span',
        title: 'Held By The Short Wall',
        trigger: 'Width times the shortest bar inside',
        story:
          'In the histogram 3, 1, 3, 2, 2 the lone 1 at column 1 cuts every wide span, and the winner is columns 2 to 4 pressed down to height 2 by the shortest bar standing inside that span: three wide, two tall, area 6.',
        art: drawn({
          archetype: 'skyline',
          caption: 'the winning rectangle',
          values: [3, 1, 3, 2, 2],
          labels: ['3', '1', '3', '2', '2'],
          marks: [2, 3, 4],
          bandFit: 'rectangle',
          cursors: [{ at: 1, label: 'the 1 cuts here', tone: 'pivot', step: 0 }],
          band: { from: 2, to: 4, label: '3 wide × 2 tall = 6' },
          note: 'area 6',
        }),
        motifIds: [...MAX_RECT_MOTIFS, 'pop-closes', 'live-rectangle'],
      },
      {
        id: 'maxrect-never-drained',
        title: 'Left Standing',
        trigger: 'Drain the stack at the row end',
        story:
          'Ending the row without a sentinel bar leaves columns 1, 3 and 4 standing on the stack un-popped, so the three-wide block on the right is never measured and the best area over the whole matrix comes back 4 instead of 6.',
        art: drawn({
          archetype: 'stack',
          caption: 'nothing drains the stack',
          values: [3, 1, 3, 2, 2],
          // Column indices still on the stack when the row ends.
          secondary: [1, 3, 4],
          secondaryLabels: ['stack at row end'],
          marks: [1, 3, 4],
          cursors: [{ at: 4, label: 'never undercut', tone: 'read' }],
          note: 'answers 4, not 6',
        }),
        motifIds: [...MAX_RECT_MOTIFS, 'table-maximum'],
      },
    ],
  },
  {
    problem: requireDpRefStateProblem('imp-81-range-sum-query-2d-immutable'),
    eyebrow: 'Four reads, any rectangle',
    method: 'Padded prefix table · four corner reads',
    accent: 'amber',
    requiredMotifIds: RANGE_2D_MOTIFS,
    samples: [
      {
        id: 'rsq2d-corner-recurrence',
        title: 'Build The Corner',
        trigger: 'Add above and left, drop the overlap',
        story:
          'The prefix table gets a zero row and a zero column before anything else, and the cell holding 14 is written as matrix[1][1] = 6 plus the 3 above it plus the 8 to its left minus the 3 that both of those already counted.',
        art: drawn({
          archetype: 'grid',
          caption: 'padded, then cumulative',
          values: [0, 0, 0, 0, 0, 0, 3, 3, 4, 8, 0, 8, 14, 18, 24, 0, 9, 17, 21, 28],
          labels: [
            '0',
            '0',
            '0',
            '0',
            '0',
            '0',
            '3',
            '3',
            '4',
            '8',
            '0',
            '8',
            '14',
            '18',
            '24',
            '0',
            '9',
            '17',
            '21',
            '28',
          ],
          columns: 5,
          marks: [0, 1, 2, 3, 4, 5, 10, 15],
          // Above, left, and the corner both of them contain.
          secondaryMarks: [6, 7, 11],
          focus: 12,
          band: { label: '6 + 3 + 8 − 3 = 14' },
          note: 'row 0 and column 0 stay zero',
        }),
        motifIds: [...RANGE_2D_MOTIFS, 'seed-cells', 'prefix-pair'],
      },
      {
        id: 'rsq2d-four-corners',
        title: 'Four Corners',
        trigger: 'Big corner, two strips, corner back',
        story:
          'The query rows 1–2 by columns 1–2 reads exactly four cells of the table — 21 at the far corner, 4 above it, 9 to its left and 3 back at the shared corner — and 21 − 4 − 9 + 3 answers 11 without touching the matrix again.',
        art: drawn({
          archetype: 'loom',
          caption: 'four corners, one answer',
          values: [0, 0, 0, 0, 0, 0, 3, 3, 4, 8, 0, 8, 14, 18, 24, 0, 9, 17, 21, 28],
          labels: [
            'c0',
            'c1',
            'c2',
            'c3',
            'c4',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
          ],
          secondaryLabels: ['r0', 'r1', 'r2', 'r3'],
          columns: 5,
          marks: [6, 8, 16, 18],
          secondaryMarks: [6, 8, 16],
          focus: 18,
          band: { label: '21 − 4 − 9 + 3 = 11' },
          note: 'rows 1–2, columns 1–2',
        }),
        motifIds: [...RANGE_2D_MOTIFS, 'range-by-difference'],
      },
      {
        id: 'rsq2d-overlap-twice',
        title: 'Overlap Twice',
        trigger: 'Subtract twice, add back once',
        story:
          'Dropping the last term and returning 21 − 4 − 9 removes the block above and left of the rectangle twice, once inside each strip, so the same query answers 8 instead of 11 and the error is exactly the 3 sitting in that corner.',
        art: drawn({
          archetype: 'rail',
          caption: 'three terms answer eight',
          values: [21, 4, 9, 3],
          labels: ['+21', '−4', '−9', '+3'],
          marks: [0, 1, 2],
          hollowMarks: [3],
          cursors: [{ at: 3, label: 'dropped', tone: 'pivot', step: 0 }],
          band: { from: 1, to: 2, label: 'the shared corner leaves twice' },
          note: '21 − 4 − 9 = 8',
        }),
        motifIds: [...RANGE_2D_MOTIFS, 'range-by-difference'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
