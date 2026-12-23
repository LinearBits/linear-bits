import { requireDpRefStateProblem } from '../problems/sceneDpRefStateProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const DP_REF_STATE_SCENE_ENTRIES_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
