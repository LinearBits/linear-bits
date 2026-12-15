import { requireMathDigitsProblem } from '../problems/sceneMathDigitsProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The decimal workshop: a number is a stack of weighted columns, %10 lifts the
 * rightmost one off and /10 throws its weight away, and every problem here is a
 * decision about what to do with the digit in hand — bank it, push it onto a
 * growing twin, mirror it, or trade it with a heavier column. The counted-loop
 * half of the volume is the same discipline with the digits removed: one pass,
 * one accumulator, and a guard that answers before the loop ever runs.
 */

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

const NEXT_GREATER_MOTIFS = [
  'suffix-pivot',
  'descending-tail',
  'successor-swap',
] as const satisfies readonly SceneMotifId[];

const FIZZBUZZ_MOTIFS = [
  'named-modes',
  'cycle-loop',
  'one-pass-only',
] as const satisfies readonly SceneMotifId[];

const FACTORIAL_MOTIFS = [
  'seed-cells',
  'greedy-single-state',
  'one-pass-only',
] as const satisfies readonly SceneMotifId[];

const FIBONACCI_MOTIFS = [
  'rolling-cells',
  'seed-cells',
  'bounded-lookback',
] as const satisfies readonly SceneMotifId[];

const PRIME_MOTIFS = [
  'integer-root-window',
  'feasibility-test',
  'one-pass-only',
] as const satisfies readonly SceneMotifId[];

/** Digits and counters: peel a column, mirror it, trade it, or just count once. */
export const MATH_DIGITS_SCENE_ENTRIES = [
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
  {
    problem: requireMathDigitsProblem('prep-math-next-greater-element-iii'),
    eyebrow: 'The smallest step up',
    method: 'Next permutation · pivot, swap, reverse',
    accent: 'ice',
    requiredMotifIds: NEXT_GREATER_MOTIFS,
    samples: [
      {
        id: 'next-perm-last-rise',
        title: 'The Last Rise',
        trigger: 'Walk left until a digit sits under a bigger one',
        story:
          'Walking 12443322 from the right, every neighbor falls or ties until index 1, where the 2 sits under a 4, so that 2 is the pivot and the six digits behind it are already arranged as large as those six digits can be.',
        art: drawn({
          archetype: 'rail',
          caption: 'the last rise from the right',
          // 12443322: the tail from index 2 onward never rises.
          values: [1, 2, 4, 4, 3, 3, 2, 2],
          labels: ['1', '2', '4', '4', '3', '3', '2', '2'],
          marks: [1],
          cursors: [{ at: 1, label: '2 < 4, pivot', tone: 'pivot', step: 0 }],
          band: { from: 2, to: 7, label: 'non-increasing: nothing here can grow' },
          note: 'n = 12443322',
        }),
        motifIds: [...NEXT_GREATER_MOTIFS, 'right-to-left'],
      },
      {
        id: 'next-perm-flip-not-sort',
        title: 'Flip, Never Sort',
        trigger: 'Tail still descends? Reverse it',
        story:
          'After the 3 at index 5 trades places with the pivot 2, the tail reads 443222 and is still non-increasing, so reversing it in place produces 222344 and the answer 13222344 — a sort would spend O(d log d) to reach exactly the same digits.',
        art: drawn({
          archetype: 'sweep',
          returnSweep: 'reversed',
          caption: 'reverse the tail, never sort',
          // 12443322 after the pivot swap, before the tail is reversed.
          values: [1, 3, 4, 4, 3, 2, 2, 2],
          labels: ['1', '3', '4', '4', '3', '2', '2', '2'],
          marks: [1],
          cursors: [
            { at: 1, label: '3 swapped in', tone: 'write' },
            { at: 5, label: 'the pivot 2 landed', tone: 'read' },
          ],
          band: { from: 2, to: 7, label: 'still descending → flip it' },
          note: '→ 13222344',
        }),
        motifIds: [...NEXT_GREATER_MOTIFS, 'mirror-swap', 'sorted-suffix'],
      },
      {
        id: 'next-perm-no-rise-at-all',
        title: 'No Rise At All',
        trigger: 'Scan ran out? Answer minus one',
        story:
          'The right-to-left scan of 21 finds the 2 sitting above the 1 and then runs out of digits, so no pivot exists, 21 is already the largest arrangement of one 2 and one 1, and the answer is −1 rather than a wrap-around to the smallest arrangement, 12.',
        art: drawn({
          archetype: 'rail',
          caption: 'nothing rises, return minus one',
          // 21: the whole number is its own descending tail.
          values: [2, 1],
          labels: ['2', '1'],
          marks: [0, 1],
          cursors: [
            { at: 1, label: 'scan starts', tone: 'read', step: -1 },
            { at: 0, label: '2 ≥ 1, no pivot', tone: 'pivot', step: 0 },
          ],
          band: { from: 0, to: 1, label: 'already the largest arrangement' },
          note: 'return −1',
        }),
        motifIds: [...NEXT_GREATER_MOTIFS, 'overflow-guard'],
      },
    ],
  },
  {
    problem: requireMathDigitsProblem('prep-math-fizzbuzz'),
    eyebrow: 'Fifteen, then three, then five',
    method: 'Counted loop · most specific test first',
    accent: 'amber',
    requiredMotifIds: FIZZBUZZ_MOTIFS,
    samples: [
      {
        id: 'fizzbuzz-fifteen-dial',
        title: 'Fifteen Dial',
        trigger: 'The whole pattern fits on one lap',
        story:
          'Fifteen slots carry the entire pattern: Fizz lands on 3, 6, 9 and 12, Buzz on 5 and 10, and only slot 15 carries both, after which the dial laps and 16 behaves exactly as 1 did.',
        art: drawn({
          archetype: 'ring',
          caption: 'the pattern is a fifteen dial',
          // 1 through 15; F is Fizz, B is Buzz, FB is FizzBuzz.
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
          labels: ['1', '2', 'F', '4', 'B', 'F', '7', '8', 'F', 'B', '11', 'F', '13', '14', 'FB'],
          marks: [2, 5, 8, 11, 14],
          cursors: [{ at: 14, label: 'FizzBuzz', tone: 'write' }],
          // A band that wraps the seam: 15 rolls straight back onto 1.
          band: { from: 14, to: 0, label: 'the dial laps' },
          note: 'F Fizz · B Buzz',
        }),
        motifIds: [...FIZZBUZZ_MOTIFS, 'wrap-seam'],
      },
      {
        id: 'fizzbuzz-one-string-each',
        title: 'One String Each',
        trigger: 'Every i leaves with exactly one label',
        story:
          'For n = 5 the row reads 1, 2, Fizz, 4, Buzz, each slot holding exactly one string, and no slot holds FizzBuzz because the first number divisible by both 3 and 5 is 15, ten steps past the end of this row.',
        art: drawn({
          archetype: 'rail',
          caption: 'one string per number',
          // The output for n = 5.
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', 'Fizz', '4', 'Buzz'],
          marks: [2, 4],
          cursors: [
            { at: 2, label: '3 % 3', tone: 'read', step: 0 },
            { at: 4, label: '5 % 5', tone: 'write', step: 0 },
          ],
          band: { from: 0, to: 4, label: 'no FizzBuzz before 15' },
          note: 'n = 5',
        }),
        motifIds: [...FIZZBUZZ_MOTIFS, 'named-state'],
      },
      {
        id: 'fizzbuzz-three-first-trap',
        title: 'Three First',
        trigger: 'Ask the narrowest question first',
        story:
          'Only one room has a fixed place: 15 must be asked first, because a chain that tests i % 3 first sends 15 into the Fizz room and n = 15 ends 13, 14, Fizz instead of 13, 14, FizzBuzz; the 3 and 5 rooms may swap.',
        art: drawn({
          archetype: 'modes',
          caption: 'most specific room first',
          // The three divisibility rooms: 15 must lead; 3 and 5 may swap.
          values: [15, 3, 5],
          labels: ['i % 15', 'i % 3', 'i % 5'],
          secondaryLabels: ['else', 'else'],
          marks: [0],
          focus: 0,
          band: { label: '15 first, or 15 prints Fizz' },
          note: 'i = 15',
        }),
        motifIds: [...FIZZBUZZ_MOTIFS, 'order-locked-loop'],
      },
    ],
  },
  {
    problem: requireMathDigitsProblem('prep-math-factorial-number'),
    eyebrow: 'The empty product',
    method: 'Counted loop · one accumulator, seeded at 1',
    accent: 'ice',
    requiredMotifIds: FACTORIAL_MOTIFS,
    samples: [
      {
        id: 'factorial-accumulator-pile',
        title: 'Accumulator Pile',
        trigger: 'Multiply the pile by the next i',
        story:
          'Each bar is the next multiplier and the plates beside them are the accumulator right after that multiply lands — 1, 2, 6, 24, 120 — so the entire history of the product collapses into the single number sitting on top.',
        art: drawn({
          archetype: 'stack',
          caption: 'multiply the pile by i',
          // Bar heights are the multipliers 1..5.
          values: [1, 2, 3, 4, 5],
          marks: [4],
          // Plates are the accumulator after each multiply.
          secondary: [1, 2, 6, 24, 120],
          secondaryLabels: ['result'],
          cursors: [{ at: 4, label: 'i = 5', tone: 'read', step: 0 }],
          note: '5! = 120',
        }),
        motifIds: [...FACTORIAL_MOTIFS, 'running-total'],
      },
      {
        id: 'factorial-empty-product',
        title: 'Empty Product',
        trigger: 'Loop never runs? The seed is the answer',
        story:
          'The rail reads 0! through 5! as 1, 1, 2, 6, 24, 120, and for n = 0 the loop from 2 never runs at all, so the seed is returned untouched — which is precisely why seeding with 0 would turn every one of these into 0.',
        art: drawn({
          archetype: 'rail',
          caption: 'one is the empty product',
          // 0! through 5!.
          values: [1, 1, 2, 6, 24, 120],
          labels: ['1', '1', '2', '6', '24', '120'],
          marks: [0, 1],
          cursors: [{ at: 0, label: '0! = 1', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 1, label: 'the seed already is the answer' },
          note: 'loop starts at 2',
        }),
        motifIds: FACTORIAL_MOTIFS,
      },
      {
        id: 'factorial-pan-tips-at-thirteen',
        title: 'Pan Tips At 13',
        trigger: 'Pick the width before the first multiply',
        story:
          'Twelve factorial is 479 001 600 and still fits a signed 32-bit int, but multiplying in 13 lifts the product to 6 227 020 800 and the pan drops, so the accumulator has to be 64 bits wide before the loop ever starts.',
        art: drawn({
          archetype: 'scale',
          caption: 'the pan tips at thirteen',
          // Two pans: the value on the left, the type ceiling on the right.
          values: [4, 2],
          labels: ['13! ≈ 6.2 × 10⁹', 'int32 cap 2.1 × 10⁹'],
          band: { label: '12! = 479 001 600 is the last that fits' },
          note: 'use 64 bits',
        }),
        motifIds: [...FACTORIAL_MOTIFS, 'overflow-guard'],
      },
    ],
  },
  {
    problem: requireMathDigitsProblem('prep-math-fibonacci-number'),
    eyebrow: 'Two numbers, no table',
    method: 'Counted loop · (a, b) becomes (b, a + b)',
    accent: 'amber',
    requiredMotifIds: FIBONACCI_MOTIFS,
    samples: [
      {
        id: 'fib-two-rungs-behind',
        title: 'Two Rungs Behind',
        trigger: 'Nothing older than two steps matters',
        story:
          'The rungs climb 0, 1, 1, 2, 3, 5, 8 and the top one is 8 + 5 = 13, so F(7) never reaches further back than two steps and every rung below index 5 could be thrown away the moment it is passed.',
        art: drawn({
          archetype: 'ladder',
          caption: 'each rung reads two back',
          // F(0) through F(7).
          values: [0, 1, 1, 2, 3, 5, 8, 13],
          labels: ['0', '1', '1', '2', '3', '5', '8', '13'],
          marks: [0, 1, 2, 3, 4, 5, 6],
          // The only two rungs the top one actually reads.
          secondaryMarks: [5, 6],
          focus: 7,
          cursors: [{ at: 7, label: 'F(7) = 13', tone: 'write', step: 0 }],
          band: { label: 'every rung reads exactly the two behind it' },
          note: 'n = 7',
        }),
        motifIds: [...FIBONACCI_MOTIFS, 'fill-order'],
      },
      {
        id: 'fib-the-pair-slides',
        title: 'The Pair Slides',
        trigger: 'Overwrite the pair, keep no history',
        story:
          'The top lane is prev and the bottom is cur, and one turn replaces the pair (3, 5) with (5, 8), so the whole row of Fibonacci numbers shrinks to two variables that step right together and never look at what they left behind.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the pair slides right',
          // prev at each turn.
          values: [0, 1, 1, 2, 3, 5],
          labels: ['0', '1', '1', '2', '3', '5'],
          // cur at the same turn: always one Fibonacci step ahead of prev.
          secondary: [1, 1, 2, 3, 5, 8],
          secondaryLabels: ['1', '1', '2', '3', '5', '8'],
          marks: [4],
          secondaryMarks: [4],
          cursors: [
            { at: 4, label: 'prev = 3', tone: 'left', step: 1 },
            { at: 4, label: 'cur 5 → 8', tone: 'write', lane: 'bottom', step: 1 },
          ],
          band: { from: 0, to: 5 },
          note: 'two variables, no array',
        }),
        motifIds: [...FIBONACCI_MOTIFS, 'greedy-single-state'],
      },
      {
        id: 'fib-guard-returns-n',
        title: 'Guard Returns N',
        trigger: 'n ≤ 1? Return n, never cur',
        story:
          'With prev and cur seeded at 0 and 1, asking for F(0) runs the loop zero times and leaves cur holding 1, so returning cur answers 1 for a number whose value is 0 — the n ≤ 1 branch has to hand back n itself.',
        art: drawn({
          archetype: 'rail',
          caption: 'the guard returns n itself',
          // F(0) through F(3): the two seeds and the first two computed values.
          values: [0, 1, 1, 2],
          labels: ['0', '1', '1', '2'],
          marks: [0, 1],
          cursors: [{ at: 0, label: 'n = 0 → 0', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 1, label: 'return n, not cur' },
          note: 'cur starts at 1',
        }),
        motifIds: FIBONACCI_MOTIFS,
      },
    ],
  },
  {
    problem: requireMathDigitsProblem('prep-math-prime-number'),
    eyebrow: 'Stop at the root',
    method: 'Trial division · i × i ≤ n, odds only',
    accent: 'ice',
    requiredMotifIds: PRIME_MOTIFS,
    samples: [
      {
        id: 'prime-stakes-at-the-root',
        title: 'Stakes At The Root',
        trigger: 'i × i passed n? Nothing is left to try',
        story:
          'Testing 29 divides by 3 and then by 5 and stops, because 7 × 7 is 49 and already past 29, so the four larger candidates drawn hollow are never divided at all and 29 comes back prime after two divisions.',
        art: drawn({
          archetype: 'rail',
          caption: 'two stakes around the root',
          // Candidate divisors of 29; 2 is settled by the even guard.
          values: [2, 3, 5, 7, 9, 11, 13],
          labels: ['2', '3', '5', '7', '9', '11', '13'],
          marks: [1, 2],
          hollowMarks: [3, 4, 5, 6],
          cursors: [
            { at: 2, label: '5 × 5 = 25 ≤ 29', tone: 'read', step: 1 },
            { at: 3, label: '7 × 7 = 49 > 29', tone: 'pivot', step: 0 },
          ],
          band: { from: 0, to: 2, label: 'i × i ≤ 29 holds only through 5' },
          note: '29 is prime',
        }),
        motifIds: [...PRIME_MOTIFS, 'monotone-measure'],
      },
      {
        id: 'prime-pairs-straddle',
        title: 'Pairs Straddle',
        trigger: 'Found the small side? The pair is proven',
        story:
          'The factor pairs of 91 are 1 × 91 and 7 × 13, and in each pair one side sits at or below √91 ≈ 9.54 while its partner sits above it, so finding the 7 settles the question and the 13 never has to be tried.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'every pair straddles the root',
          // Small side of each factor pair of 91.
          values: [1, 7],
          labels: ['1', '7'],
          // The partner each one multiplies with.
          secondary: [91, 13],
          secondaryLabels: ['91', '13'],
          marks: [1],
          secondaryMarks: [1],
          cursors: [
            { at: 1, label: '7 ≤ 9.54', tone: 'read', step: 0 },
            { at: 1, label: '13 > 9.54', tone: 'pivot', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 1 },
          note: '91 = 7 × 13',
        }),
        motifIds: [...PRIME_MOTIFS, 'twin-extremes'],
      },
      {
        id: 'prime-three-guards',
        title: 'Three Guards',
        trigger: 'Answer the small cases before looping',
        story:
          'Three rooms stand in front of the divisor loop: 1 and everything below it answers false, 2 answers true as the one even prime, and any other even number such as 4 is rejected before a single division runs.',
        art: drawn({
          archetype: 'modes',
          caption: 'guards before the loop',
          // One example number per guard.
          values: [1, 2, 4],
          labels: ['n < 2', 'n = 2', 'n even'],
          secondaryLabels: ['then', 'then'],
          marks: [1],
          focus: 0,
          band: { label: 'the loop only ever sees odd n ≥ 3' },
          note: '1 is not prime',
        }),
        motifIds: [...PRIME_MOTIFS, 'named-modes'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
