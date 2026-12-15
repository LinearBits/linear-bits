import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical math-and-bits memory records.
 *
 * The maths track in the catalog ships one-line recipes ("return n&1 == 1",
 * "acc=0; acc^=each num") and a templated summary generated from the pattern
 * name. That is enough to run a test and far too little to remember: nothing in
 * it says *why* the borrow in `n - 1` runs through the whole tail, why the XOR
 * fold must be seeded at 0 rather than at `nums[0]`, or why a cinema row is
 * worth two families before a single reservation is read. The records below are
 * authored by hand and are the canonical source for the ten lamp-and-bit
 * problems; the Scene Book renders them directly rather than adapting a card.
 *
 * Ids are the catalog item ids, so `studioItemId` is never needed here — every
 * "Open problem" link resolves on `id` alone.
 */
const MATH_BITS_SCENE_PROBLEMS = [
  {
    id: 'prep-math-is-odd-number',
    family: 'one-bit',
    title: 'Is odd number',
    invariant:
      'Every bit above position 0 is worth an even amount, so the whole parity question collapses onto the right-hand lamp: n & 1 is the answer no matter how wide n is or which sign it carries.',
    steps: [
      'Mask the row with & 1, which keeps bit 0 and discards every higher position at once.',
      'Compare the mask against 1 rather than treating it as a boolean — in Go and Java the expression n & 1 is an integer that cannot stand in for a condition, so the test reads n&1 == 1.',
      'Prefer & over % whenever the sign of n is unknown: & 1 answers 1 for -7 in every language, while -7 % 2 answers -1 in Go and Java.',
    ],
    mnemonic: 'Only the right-hand lamp votes.',
    pitfall:
      'Writing n % 2 == 1 in Go, Java, C or Rust — the remainder of -7 is -1, not 1, so the comparison fails and every negative odd number is reported even.',
    edgeCases: [
      'n = 0: bit 0 is dark, so 0 & 1 is 0 and zero counts as even.',
      'n = -7: two’s complement ends the row in 1, so -7 & 1 is 1 and the verdict is odd, where -7 % 2 in Go or Java would have handed back -1.',
      'n = 12: the row 1100 has two lit lamps but a dark bit 0, so 12 & 1 is 0 and the answer is even.',
      'n = 2147483647 with all 31 lamps lit: still one AND and one compare, and the answer is odd — the width of n never enters the cost.',
    ],
    timeComplexity: 'O(1) — one AND and one comparison, independent of the size of n',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-math-is-binary',
    family: 'one-bit',
    title: 'Is binary',
    invariant:
      'Subtracting one turns the lowest lit lamp off and lights every darker lamp below it, so n & (n − 1) always erases exactly that lamp and leaves the higher ones untouched — the result is empty only when there were no higher ones.',
    steps: [
      'Read n − 1 as a borrow: the lowest 1 becomes 0 and every 0 to its right becomes 1.',
      'AND the two rows together — they now disagree at every position from the lowest set bit downward, so only lamps above it can survive.',
      'Answer true when nothing survives and n is positive; anything that survives is a second lit lamp.',
    ],
    mnemonic: 'n − 1 borrows through the tail; the AND keeps only what stood above it.',
    pitfall:
      'Dropping the explicit n > 0 guard — 0 & (0 − 1) is 0 & -1, which is 0, so zero is reported as a one-lamp number, and the most negative integer slips through on the same hole, since its only lit lamp is the sign lamp and it too clears to 0.',
    edgeCases: [
      'n = 8: the row is 1000 and 7 is 0111, the two share no lit position, the AND is 0 and the answer is true.',
      'n = 6: the row is 110 and 5 is 101, the lamp worth 4 survives, so 6 & 5 is 4 and the answer is false.',
      'n = 0: the AND expression is 0 but the answer is false — only the n > 0 test supplies that verdict.',
      'n = 1: 0 is an empty row, the AND is 0, and one really is a single lit lamp, so the answer is true.',
    ],
    timeComplexity: 'O(1) — one subtraction, one AND and two comparisons',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-math-power-two',
    family: 'one-bit',
    title: 'Power two',
    invariant:
      'The powers of two are exactly the positive numbers whose row holds one lit lamp, and that lamp’s index is the exponent — 16 is the lamp at index 4 — so the test never needs a loop, a division or a logarithm.',
    steps: [
      'Reject n <= 0 up front: 0 has no lit lamp, and the most negative integer’s lone sign lamp is not a power of two.',
      'Clear the lowest lit lamp with n & (n − 1); for a genuine power of two that lamp was the only one burning.',
      'Return true when the cleared row is empty — anything left names the extra lamps that disqualify n.',
    ],
    mnemonic: 'One lamp lit, and its index is the exponent.',
    pitfall:
      'Testing evenness instead — n % 2 == 0 waves through 12, whose row 1100 burns two lamps, and it also rejects 1, whose single lamp at index 0 makes it 2^0.',
    edgeCases: [
      'n = 16: the row 10000 burns one lamp at index 4, so 16 & 15 is 0 and the answer is true.',
      'n = 6: clearing the lowest lamp of 110 leaves 100, so 6 & 5 is 4 and the answer is false.',
      'n = 1: 2^0 counts, so the answer is true — a guard written n > 1 wrongly excludes it.',
      'n = 0: 0 & -1 is 0, so without the n > 0 guard the test would wrongly answer true — and with 32-bit ints -2^31 slips through the same way.',
    ],
    timeComplexity: 'O(1) — one subtraction, one AND and two comparisons',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-math-log-two',
    family: 'one-bit',
    title: 'Log two',
    invariant:
      'floor(log2 n) is the index of the highest lit lamp, and each right shift slides the whole row down one position, so after k shifts the value is n >> k with its top lamp at index floor(log2 n) − k, and the loop stops when that index reaches 0.',
    steps: [
      'Return −1 when n ≤ 0; otherwise start the counter at 0 and loop while n > 1, so the walk halts the moment the top lamp stands alone at position 0.',
      'Shift right once per pass and add one to the counter — one shift is one halving is one exponent.',
      'Return the counter unchanged: the final shift already landed the top lamp at index 0, so no +1 correction is owed.',
    ],
    mnemonic: 'Shift until 1; the shifts paid are the exponent.',
    pitfall:
      'Writing the loop as while n > 0 — 16 then shifts five times down to 0 and returns 5 instead of 4, and 37 returns 6 instead of 5.',
    edgeCases: [
      'n = 37: the walk 37, 18, 9, 4, 2, 1 pays five shifts, so the answer is 5 and the fractional 0.209 of the real logarithm is discarded.',
      'n = 16: an exact power pays four shifts and the answer 4 is also the index of its single lit lamp.',
      'n = 1: the loop body never runs and the answer is 0, matching log2(1) = 0.',
      'n = 0 or negative has no logarithm, so the guard returns −1 — without it, while n > 1 never runs and the function would answer 0 as if n were 1.',
    ],
    timeComplexity: 'O(log n) — one shift per lamp below the top one',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-math-count-set-bits-in-number',
    family: 'lamp-count',
    title: 'Count set bits in number',
    invariant:
      'n &= n − 1 removes exactly one lit lamp per pass and can never light a new one, so the loop runs precisely as many times as there are 1 bits and the row reaching 0 is the proof the count is complete.',
    steps: [
      'Set the count to 0 and loop while n is non-zero, so an already dark row costs nothing.',
      'Assign n &= n − 1 — the borrow snuffs the lowest lit lamp and leaves every higher lamp exactly as it was.',
      'Add one per pass; when the row goes dark the count is the popcount.',
    ],
    mnemonic: 'Snuff the lowest lamp, add one, repeat until dark.',
    pitfall:
      'Falling back on while n != 0 { count += n & 1; n >>= 1 } with a signed integer — for n = -1 the arithmetic shift keeps refilling the sign lamp, so n stays -1 and the loop never terminates.',
    edgeCases: [
      'n = 13: three passes, 13 & 12 = 12, then 12 & 11 = 8, then 8 & 7 = 0, so the answer is 3.',
      'n = 23: four passes strip the lamps at indices 0, 1, 2 and 4 in that order, so the answer is 4.',
      'n = 0: the loop body never runs, so the count must be initialized before the test and the answer is 0.',
      'n = 2147483647 has 31 set bits, so Kernighan needs 31 passes, as many as a shift loop that stops at 0; it only saves work on sparse rows — 2^30 takes 1 pass instead of 31.',
    ],
    timeComplexity: 'O(number of set bits) — one pass per lit lamp, at most the word width',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-math-hamming-distance',
    family: 'lamp-count',
    title: 'Hamming distance',
    invariant:
      'x ^ y lights a lamp exactly where the two numbers disagree and darkens every position where they match, so a question about two rows becomes a popcount on one.',
    steps: [
      'XOR the two numbers into a single row of disagreement lamps.',
      'Count that row with the same clearing loop, xor &= xor − 1, one pass per lit lamp.',
      'Return the count — agreeing positions are already dark and never cost a pass.',
    ],
    mnemonic: 'XOR paints the disagreements; count what stays lit.',
    pitfall:
      'Reaching for x & y or |x − y| — for x = 1 and y = 4 the AND is 0 and the difference is 3, while the true distance is the two lamps that x ^ y = 5 leaves burning.',
    edgeCases: [
      'x = 1, y = 4: the rows 001 and 100 XOR to 101, two lamps, so the distance is 2.',
      'x = 3, y = 1: the rows 011 and 001 XOR to 010, one lamp, so the distance is 1.',
      'x = y: the XOR is 0, no lamp is lit and the distance is 0 — the loop never runs.',
      'x = 0, y = 2147483647: every one of the 31 lamps disagrees, so the answer is 31 and the popcount loop is at its worst case.',
    ],
    timeComplexity: 'O(1) for fixed-width integers — one XOR, then at most 32 clearing passes',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-math-find-single-number',
    family: 'cancelling-pairs',
    title: 'Find single number',
    invariant:
      'XOR is commutative, associative and self-canceling, so folding the array collapses to the XOR of every value appearing an odd number of times — and when all but one value is paired, that is the lonely value itself.',
    steps: [
      'Seed the accumulator at 0, the identity for XOR, rather than at nums[0].',
      'Fold every element in one pass with acc ^= num; the order the pairs arrive in is irrelevant.',
      'Return acc — each duplicated value has canceled itself and only the loner is still carried.',
    ],
    mnemonic: 'Zero starts it, pairs cancel, the loner survives.',
    pitfall:
      'Seeding acc = nums[0] and then still looping from index 0 — nums[0] is folded twice, so [4,1,2,1,2] cancels everything and returns 0 instead of 4.',
    edgeCases: [
      '[4,1,2,1,2]: the two 1s and the two 2s cancel and the fold returns 4.',
      '[7,3,5,3,7]: the pairs are not adjacent, which changes nothing, and the answer is 5.',
      'A single-element array [9] answers 9 straight out of the seed, since 0 ^ 9 is 9.',
      '0 may itself be the lonely value: [0,4,4] returns 0, so treating a zero accumulator as "not found" is wrong.',
    ],
    timeComplexity: 'O(n) — one pass, one XOR per element',
    spaceComplexity: 'O(1) — a single accumulator, no hash set',
  },
  {
    id: 'prep-math-find-missing-number',
    family: 'cancelling-pairs',
    title: 'Find missing number',
    invariant:
      'The n indices, the n values and the label n together hold every number in 0..n exactly twice except one, so XORing all of them pairs everything off and leaves the gap standing alone.',
    steps: [
      'Seed the accumulator with n itself — there are n values but n + 1 labels, and n is the label no index can ever emit.',
      'Fold each element in one pass with acc ^= i ^ nums[i], folding label and value together.',
      'Return acc; every value present has met its index twin and canceled.',
    ],
    mnemonic: 'Fold index and value together; the gap never finds a partner.',
    pitfall:
      'Forgetting the seed and starting the accumulator at 0 — for [3,0,1] the fold gives 0^0^3 ^ 1^0 ^ 2^1 = 1, so the answer comes back 1, a number that is not even missing.',
    edgeCases: [
      '[3,0,1]: seeding at 3 and folding the three pairs returns 2, the label with no value.',
      '[0,1,3,4]: n is 4, so the seed is 4 and the fold returns 2 without ever building a total that could overflow, unlike n(n + 1)/2 − sum.',
      'The missing number can be n itself: [0,1,2] answers 3, which the seed alone supplies once every other pair cancels.',
      'The missing number can be 0: [1,2,3] answers 0, so an accumulator ending at 0 is a real answer rather than a failure signal.',
    ],
    timeComplexity: 'O(n) — one pass, two XORs per element',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-math-minimum-moves-to-equal-array-elements',
    family: 'closed-form',
    title: 'Minimum Moves to Equal Array Elements',
    invariant:
      'Raising n − 1 elements by one is the same as lowering the remaining one by one plus a shift of the whole array, and a shift never changes whether the elements are equal — so every element must walk down to the original minimum, one move per unit.',
    steps: [
      'Reframe the move: incrementing all but one equals decrementing that one, because equality only ever depends on the gaps.',
      'Scan once for the minimum and the total, since the target every element must reach is that original minimum.',
      'Return sum − n × min, the total height standing above the floor.',
    ],
    mnemonic: 'Raising the rest is lowering one; pay the distance down to the floor.',
    pitfall:
      'Aiming every element at the maximum instead of the minimum — for [1,1,2,4] that charges 3 + 3 + 2 + 0 = 8 moves, exactly double the true answer of 8 − 4 × 1 = 4.',
    edgeCases: [
      '[1,2,3]: sum 6, n 3, min 1, so the answer is 6 − 3 = 3 moves.',
      '[1,1,2,4]: sum 8, min 1, so the answer is 8 − 4 = 4, and the two 1s cost nothing at all.',
      'All elements already equal, [5,5,5]: 15 − 3 × 5 = 0, so no move happens.',
      'A long array of large values overflows a 32-bit sum long before the answer overflows; accumulate in 64 bits, or add (v − min) element by element.',
    ],
    timeComplexity: 'O(n) — one pass for the minimum and the sum',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-math-cinema-seat-allocation',
    family: 'closed-form',
    title: 'Cinema Seat Allocation',
    invariant:
      'A family of four fits a ten-seat row only at 2–5, 4–7 or 6–9, and left and right are the only two of those that can be used together, so every row is worth 2, 1 or 0 and an untouched row is always worth exactly 2.',
    steps: [
      'Start from the closed form 2 × n and correct only the rows that actually appear in the reservation list.',
      'Group the reservations by row into one ten-bit mask each, so a row costs one examination however many seats it holds.',
      'Per reserved row test the three slots: left and right both free scores 2, any single free slot scores 1, otherwise 0 — subtract the shortfall from 2.',
    ],
    mnemonic: 'Two per row by default; only the reserved rows pay.',
    pitfall:
      'Counting the three free slots independently — an untouched row then scores 3, because the middle slot 4–7 shares seats 4 and 5 with the left slot and 6 and 7 with the right and can never be seated beside either.',
    edgeCases: [
      'Seats 1 and 10 sit outside every slot, so a row reserving only seat 1 still contributes 2 families.',
      'n = 3 with seats 2, 3 and 8 taken in row 1, seat 6 in row 2 and seats 1 and 10 in row 3 gives 1 + 1 + 2 = 4 families.',
      'Two dead-center seats kill a row: with 5 and 6 taken all three slots break and that row scores 0, so n = 2 with only that row reserved answers 2.',
      'n can reach 10^9 while the reservation list stays short — never allocate n rows; a map keyed by the reserved row numbers is the entire state.',
    ],
    timeComplexity: 'O(r) over the r reservations once they are grouped by row, independent of n',
    spaceComplexity: 'O(distinct reserved rows)',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  MATH_BITS_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireMathBitsProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book math problem is missing: ${id}`);
  return problem;
}
