import { requireMathDigitsProblem } from '../problems/sceneMathDigitsProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const SUM_OF_DIGITS_MOTIFS = [
  'digit-peel',
  'right-to-left',
  'running-total',
] as const satisfies readonly SceneMotifId[];

const REVERSE_NUMBER_MOTIFS = [
  'digit-peel',
  'digit-grow',
  'right-to-left',
] as const satisfies readonly SceneMotifId[];

const PALINDROME_NUMBER_MOTIFS = [
  'mirror-digits',
  'digit-peel',
  'digit-grow',
] as const satisfies readonly SceneMotifId[];

const STROBOGRAMMATIC_MOTIFS = [
  'flipped-pairs',
  'mirror-pair-read',
  'pointer-penguins',
] as const satisfies readonly SceneMotifId[];

const MAXIMUM_SWAP_MOTIFS = [
  'last-occurrence-table',
  'largest-first',
  'radix-place',
] as const satisfies readonly SceneMotifId[];

export const MATH_DIGITS_SCENE_ENTRIES_PART_1 = [
  {
    problem: requireMathDigitsProblem('prep-math-sum-of-digits'),
    eyebrow: 'Weight thrown away',
    method: 'Digit peel · %10 banks, /10 deletes',
    accent: 'amber',
    requiredMotifIds: SUM_OF_DIGITS_MOTIFS,
    samples: [
      {
        id: 'sum-digits-peel-and-add',
        title: 'Peel And Add',
        trigger: 'Read the ones column, then delete it',
        story:
          'Peeling 12345 hands its ones digit 5 to the accumulator, and the divide leaves n reading 1234, sliding the 4 into the ones column so it too is read as a bare digit — place value never reaches the sum.',
        art: drawn({
          archetype: 'rail',
          caption: 'peel the last column',
          // The decimal columns of 12345, most significant on the left.
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          marks: [4],
          cursors: [{ at: 4, label: 'n % 10 = 5', tone: 'read', step: -1 }],
          band: { from: 0, to: 3, label: 'n / 10 keeps 1234' },
          note: 'sum = 5',
        }),
        motifIds: [...SUM_OF_DIGITS_MOTIFS, 'radix-place'],
      },
      {
        id: 'sum-digits-odometer-stops',
        title: 'Odometer Stops',
        trigger: 'n hits zero? The total is done',
        story:
          'The odometer climbs 5, 9, 12, 14, 15 as 12345 loses one digit per turn, and the loop ends the instant n reaches 0 rather than 1, which is why the leading digit is already inside the total when the rung stops rising.',
        art: drawn({
          archetype: 'ladder',
          caption: 'one rung per peeled digit',
          // The accumulator after each turn: 5, 5+4, 9+3, 12+2, 14+1.
          values: [5, 9, 12, 14, 15],
          labels: ['5', '9', '12', '14', '15'],
          marks: [0, 1, 2, 3],
          // The rung the final one is built from.
          secondaryMarks: [3],
          focus: 4,
          cursors: [{ at: 4, label: 'n = 0, stop', tone: 'write', step: 0 }],
          band: { label: 'sum += n % 10, once per column' },
          note: 'answer 15',
        }),
        motifIds: [...SUM_OF_DIGITS_MOTIFS, 'one-pass-only'],
      },
      {
        id: 'sum-digits-signed-remainder',
        title: 'Signed Remainder',
        trigger: 'Negative n? Strip the sign first',
        story:
          'Peeling −908 without stripping the sign first yields −8, then 0, then −9, so the total settles on −17, while the lane below takes the absolute value once and peels the plain 8, 0 and 9 that add to the wanted 17.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the sign leaks into the digits',
          // Top lane: what −908 % 10 actually returns in C, Java, Go and JS.
          values: [-8, 0, -9],
          labels: ['−8', '0', '−9'],
          // Bottom lane: the same peel after abs(), which is what the answer wants.
          secondary: [8, 0, 9],
          secondaryLabels: ['8', '0', '9'],
          marks: [0, 2],
          secondaryMarks: [0, 2],
          cursors: [
            { at: 0, label: 'total −17', tone: 'read', step: 0 },
            { at: 0, label: 'total 17', tone: 'write', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 2 },
          note: 'abs before the loop',
        }),
        motifIds: [...SUM_OF_DIGITS_MOTIFS, 'sign-flip'],
      },
    ],
  },
  {
    problem: requireMathDigitsProblem('prep-math-reverse-number'),
    eyebrow: 'A digit changes ends',
    method: 'Digit peel · rev = rev × 10 + digit',
    accent: 'ice',
    requiredMotifIds: REVERSE_NUMBER_MOTIFS,
    samples: [
      {
        id: 'rev-num-digit-crane',
        title: 'Digit Crane',
        trigger: 'Off n’s back, onto rev’s front',
        story:
          'Two turns into reversing 1234, the crane has carried 4 and then 3 across to rev while 1 and 2 are still sitting inside n, so rev reads 43, n reads 12, and not one digit is in both places at once.',
        art: drawn({
          archetype: 'crane',
          caption: 'the digit changes ends',
          // Destination: rev so far, with the slots its remaining digits will fill.
          values: [4, 3, 0, 0],
          labels: ['4', '3', '', ''],
          marks: [0, 1],
          hollowMarks: [2, 3],
          // Source: the original digits of 1234.
          secondary: [1, 2, 3, 4],
          secondaryLabels: ['1', '2', '3', '4'],
          // The two already lifted off the back of n.
          secondaryMarks: [2, 3],
          cursors: [{ at: 1, label: 'rev = 43', tone: 'write', step: 1 }],
          note: 'n = 12 left',
        }),
        motifIds: [...REVERSE_NUMBER_MOTIFS, 'rear-write-crane'],
      },
      {
        id: 'rev-num-shove-then-fill',
        title: 'Shove Then Fill',
        trigger: 'Times ten opens the ones column',
        story:
          'Each rung is rev after one more turn — 0, 4, 43, 432, 4321 — because multiplying by ten shoves every digit rev already holds one column to the left and leaves the ones column empty for the digit just peeled off 1234.',
        art: drawn({
          archetype: 'ladder',
          caption: 'multiply, then fill the ones',
          // rev after 0, 1, 2, 3 and 4 turns.
          values: [0, 4, 43, 432, 4321],
          labels: ['0', '4', '43', '432', '4321'],
          marks: [0, 1, 2, 3],
          secondaryMarks: [3],
          focus: 4,
          cursors: [{ at: 4, label: 'n = 0', tone: 'write', step: 0 }],
          band: { label: 'rev × 10 vacates the ones column' },
          note: 'rev = 4321',
        }),
        motifIds: [...REVERSE_NUMBER_MOTIFS, 'radix-place'],
      },
      {
        id: 'rev-num-guard-before-multiply',
        title: 'Guard The Multiply',
        trigger: 'Test rev before it times ten',
        story:
          'Reversing 1534236469 builds rev to 964632435 with one digit still owed, and 964632435 × 10 + 1 would be 9646324351, well past the 2 147 483 647 ceiling, so the guard has to fire before the multiply rather than inspect the wrapped result after it.',
        art: drawn({
          archetype: 'rail',
          caption: 'check before the multiply',
          // 1534236469: its reversal is 9646324351, which no 32-bit int holds.
          values: [1, 5, 3, 4, 2, 3, 6, 4, 6, 9],
          labels: ['1', '5', '3', '4', '2', '3', '6', '4', '6', '9'],
          marks: [0],
          cursors: [{ at: 0, label: 'the last 1 owed', tone: 'read', step: 0 }],
          band: { from: 1, to: 9, label: 'rev already reads 964632435' },
          note: 'return 0',
        }),
        motifIds: [...REVERSE_NUMBER_MOTIFS, 'overflow-guard'],
      },
    ],
  },
  {
    problem: requireMathDigitsProblem('prep-math-is-palindromic-number'),
    eyebrow: 'Only half the digits',
    method: 'Half reversal · stop when rev catches n',
    accent: 'amber',
    requiredMotifIds: PALINDROME_NUMBER_MOTIFS,
    samples: [
      {
        id: 'pal-num-halves-meet',
        title: 'Halves Meet',
        trigger: 'Build rev only while n beats it',
        story:
          'Reversing only the back of 121 leaves n at 1 and rev at 12, the loop halts because n no longer beats rev, and the middle 2 has ended up inside rev where the odd-length test n == rev / 10 still answers true.',
        art: drawn({
          archetype: 'window',
          caption: 'halves meet in the middle',
          // The digits of 121: the front stays in n, the back migrates to rev.
          values: [1, 2, 1],
          labels: ['1', '2', '1'],
          marks: [1],
          motion: 'inward',
          cursors: [
            { at: 0, label: 'n = 1', tone: 'left' },
            { at: 2, label: 'rev = 12', tone: 'right' },
          ],
          band: { from: 0, to: 2, label: 'loop while n > rev' },
          note: 'n = 121',
        }),
        motifIds: [...PALINDROME_NUMBER_MOTIFS, 'inward-squeeze'],
      },
      {
        id: 'pal-num-drop-the-middle',
        title: 'Drop The Middle',
        trigger: 'Odd count? Compare n with rev / 10',
        story:
          'The top lane is n falling 121, 12, 1 while the bottom is rev rising 0, 1, 12, and at the halt the two are compared as 1 against 12 / 10, so the odd middle digit is discarded from rev alone and never from n.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'odd length drops one',
          // n after each turn.
          values: [121, 12, 1],
          labels: ['121', '12', '1'],
          // rev after the matching turn.
          secondary: [0, 1, 12],
          secondaryLabels: ['0', '1', '12'],
          marks: [2],
          secondaryMarks: [2],
          cursors: [
            { at: 2, label: 'n = 1', tone: 'left', step: 0 },
            { at: 2, label: 'rev = 12', tone: 'right', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 2 },
          note: '1 == 12 / 10',
        }),
        motifIds: [...PALINDROME_NUMBER_MOTIFS, 'mirror-pair-read'],
      },
      {
        id: 'pal-num-trailing-zero',
        title: 'Trailing Zero',
        trigger: 'Ends in 0 and is not 0? Reject now',
        story:
          'Without the trailing-zero guard, 10 peels down to n = 0 with rev = 1, the odd-length test 0 == 1 / 10 holds, and 10 is reported as a palindrome; only 0 itself may end in a zero and still pass.',
        art: drawn({
          archetype: 'rail',
          caption: 'a trailing zero lies',
          // The two columns of 10; the zero is the one that fools the test.
          values: [1, 0],
          labels: ['1', '0'],
          marks: [1],
          cursors: [{ at: 1, label: 'ends in 0', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 1, label: '01 is not 10' },
          note: 'guard, or true',
        }),
        motifIds: [...PALINDROME_NUMBER_MOTIFS, 'zero-tail'],
      },
    ],
  },
  {
    problem: requireMathDigitsProblem('prep-math-is-strobogrammatic-number'),
    eyebrow: 'Five digits survive',
    method: 'Two pointers · table[left] must equal right',
    accent: 'ice',
    requiredMotifIds: STROBOGRAMMATIC_MOTIFS,
    samples: [
      {
        id: 'strobo-rotation-table',
        title: 'Rotation Table',
        trigger: 'Digit not in the table? Fail on sight',
        story:
          'The left pointer holds a 6 and the table answers 9, because only the cubbies for 0, 1, 6, 8 and 9 hold anything at all, and a 2, 3, 4, 5 or 7 under either pointer can never be half of a rotated pair, so it sinks the whole string.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'five digits survive the turn',
          // Cubby i holds what digit i becomes after a 180° turn; empty means it does not.
          values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
          labels: ['0→0', '1→1', '', '', '', '', '6→9', '', '8→8', '9→6'],
          marks: [0, 1, 6, 8, 9],
          focus: 6,
          secondary: [6],
          secondaryLabels: ['left digit'],
          cursors: [{ at: 9, label: '9 → 6', tone: 'read', step: 0 }],
          band: { label: '2, 3, 4, 5 and 7 sit empty' },
          note: '6 ↔ 9',
        }),
        motifIds: [...STROBOGRAMMATIC_MOTIFS, 'hash-brown-map'],
      },
      {
        id: 'strobo-pairs-close-in',
        title: 'Pairs Close In',
        trigger: 'Left rotates onto right, or fail',
        story:
          'On 1961 the outer 1s rotate onto each other, the pointers then close in on the 9 and the 6, and because the table sends 9 to 6 that inner pair holds too, so the whole string reads 1961 again after the half turn.',
        art: drawn({
          archetype: 'rail',
          caption: 'each pair rotates into its partner',
          // 1961 read left to right; the inner pair is the interesting one.
          values: [1, 9, 6, 1],
          labels: ['1', '9', '6', '1'],
          marks: [1, 2],
          cursors: [
            { at: 0, label: 'left 1', tone: 'left', step: 1 },
            { at: 3, label: 'right 1', tone: 'right', step: -1 },
          ],
          band: { from: 1, to: 2, label: '9 must land on 6' },
          note: '1961 → true',
        }),
        motifIds: [...STROBOGRAMMATIC_MOTIFS, 'inward-squeeze'],
      },
      {
        id: 'strobo-both-rotate-trap',
        title: 'Both Rotate',
        trigger: 'Rotatable is not the same as paired',
        story:
          'Asking only whether both digits rotate lets 66 through, but the turn sends each 6 to a 9 and the crossed lines below spell 99, so the test has to ask whether the left digit rotates onto the right one rather than merely onto something.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'both rotate is not enough',
          // Top: the string as written. Bottom: what the 180° turn makes it read.
          values: [6, 6],
          labels: ['6', '6'],
          secondary: [9, 9],
          secondaryLabels: ['9', '9'],
          // Crossed gates: position 0 turns into position 1 and back again.
          marks: [0, 1],
          secondaryMarks: [1, 0],
          cursors: [
            { at: 0, label: 'both map', tone: 'read', step: 0 },
            { at: 0, label: 'reads 99', tone: 'pivot', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 1 },
          note: '66 → false',
        }),
        motifIds: [...STROBOGRAMMATIC_MOTIFS, 'shared-match-gate'],
      },
    ],
  },
  {
    problem: requireMathDigitsProblem('prep-math-maximum-swap'),
    eyebrow: 'One swap, best column',
    method: 'Last-index table · first beaten place wins',
    accent: 'amber',
    requiredMotifIds: MAXIMUM_SWAP_MOTIFS,
    samples: [
      {
        id: 'max-swap-leftmost-beaten',
        title: 'Leftmost Beaten',
        trigger: 'First place anything right of it beats',
        story:
          'In 2736 the leading 2 is the first digit that anything to its right beats, and the largest of those is the 7, so the one permitted swap lifts 7 into the thousands column and drops 2 into the hundreds, giving 7236.',
        art: drawn({
          archetype: 'rail',
          caption: 'trade the heaviest column',
          // The digits of 2736; index 0 carries a thousand times the weight of index 3.
          values: [2, 7, 3, 6],
          labels: ['2', '7', '3', '6'],
          marks: [0, 1],
          cursors: [
            { at: 0, label: '2 is beaten', tone: 'left', step: 1 },
            { at: 1, label: '7 is the max right', tone: 'pivot', step: 0 },
          ],
          band: { from: 0, to: 3, label: 'the leftmost place is worth the most' },
          note: '2736 → 7236',
        }),
        motifIds: [...MAXIMUM_SWAP_MOTIFS, 'greedy-contribution'],
      },
      {
        id: 'max-swap-rightmost-sighting',
        title: 'Rightmost Sighting',
        trigger: 'Ten cubbies hold every last index',
        story:
          'One pass over 1993 files the last index of each digit into ten cubbies — 1 at index 0, 3 at index 3, 9 at index 2 — so asking whether some digit larger than 1 still lies to the right of position 0 becomes a single table read.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'rightmost sighting of each digit',
          // Cubby d holds the last index at which digit d appears in 1993.
          values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
          labels: ['', '0', '', '3', '', '', '', '', '', '2'],
          marks: [9],
          focus: 9,
          secondary: [9],
          secondaryLabels: ['want a 9'],
          cursors: [{ at: 1, label: 'digit 1 last at 0', tone: 'read', step: 0 }],
          band: { label: '1993: the 9 was last seen at index 2' },
          note: 'ten slots, one pass',
        }),
        motifIds: [...MAXIMUM_SWAP_MOTIFS, 'frequency-ledger'],
      },
      {
        id: 'max-swap-first-nine-loses',
        title: 'First Nine Loses',
        trigger: 'Tied maximum? Move the rightmost copy',
        story:
          'Swapping the leading 1 of 1993 with the first 9 gives 9193 and strands that 1 in the hundreds column, while trading with the rightmost 9 leaves the other 9 exactly where it already stood and lands on 9913.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the first nine loses',
          // Top: swapping with the leftmost 9. Bottom: swapping with the rightmost 9.
          values: [9, 1, 9, 3],
          labels: ['9', '1', '9', '3'],
          secondary: [9, 9, 1, 3],
          secondaryLabels: ['9', '9', '1', '3'],
          marks: [1],
          secondaryMarks: [2],
          cursors: [
            { at: 1, label: '1 stuck at hundreds', tone: 'pivot', step: 0 },
            { at: 0, label: '9913 wins', tone: 'write', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 3 },
          note: '9193 < 9913',
        }),
        motifIds: [...MAXIMUM_SWAP_MOTIFS, 'running-best'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
