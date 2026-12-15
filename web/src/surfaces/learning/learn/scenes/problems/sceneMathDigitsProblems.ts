import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical math-digit memory records.
 *
 * The maths catalog items carry a one-line recipe and two worked examples, and
 * the memory hub templates the rest ("During Digit sum, preserve this rule…"),
 * which is exactly the prose a scene cannot hang a picture on. These ten records
 * are therefore written by hand: each states what stays true between two turns
 * of the loop, not what the loop does, because every problem in this volume is
 * the same shape — a number taken apart one column at a time, or a counter
 * walked once — and only the invariant tells the ten of them apart.
 *
 * Ids are the catalog plugin ids, so no `studioItemId` override is needed.
 */
const MATH_DIGITS_SCENE_PROBLEMS = [
  {
    id: 'prep-math-sum-of-digits',
    family: 'digit-peel',
    title: 'Sum of digits',
    invariant:
      'At every turn the digits already peeled are exactly the ones missing from n, so sum plus the digit sum of what is still inside n equals the digit sum of the original — the loop moves digits between two accounts and never creates or loses one.',
    steps: [
      'Take the absolute value first, so %10 can only ever hand back 0 through 9.',
      'Add n % 10 to the accumulator, then floor-divide n by 10 to delete the digit just read.',
      'Stop when n reaches 0 — the accumulator now holds every column, each counted once.',
    ],
    mnemonic: '%10 reads the last digit; /10 throws it away.',
    pitfall:
      'Guarding the loop with `while (n > 0)` on a negative input — −908 never enters the body and the answer is 0 instead of 17. Switching to `n != 0` is no better in C, Java or Go, where −908 % 10 is −8 and the total comes back as −17.',
    edgeCases: [
      'n = 0: the body never runs and the answer is 0, which is right — a do/while would add one harmless 0 and still return 0.',
      'n = −908 answers 17, exactly as 908 does, because the sign is stripped before the first peel.',
      'Interior and trailing zeros contribute nothing but must not end the loop early: 1005 peels 5, 0, 0, 1 and answers 6.',
      'n = −2147483648 defeats abs() in 32-bit arithmetic, since negating it wraps back to itself; widen n to 64 bits before negating (Go’s int and Java’s long here already are), or sum the negative remainders and negate at the end, to reach 47.',
    ],
    timeComplexity: 'O(log₁₀ n) — one turn per decimal digit, so at most 10 for a 32-bit int',
    spaceComplexity: 'O(1) — one accumulator and the shrinking n',
  },
  {
    id: 'prep-math-reverse-number',
    family: 'digit-peel',
    title: 'Reverse number',
    invariant:
      'rev always holds the reversal of the digits already removed and n holds exactly the digits not yet removed, so no digit is ever in both and the two together always account for the whole original number.',
    steps: [
      'Remember the sign, then peel |n| so each %10 hands back a plain 0–9 digit.',
      'Push with rev = rev * 10 + n % 10: the multiply shoves everything rev holds one column left, and the add drops the new digit into the vacated ones column.',
      'Drop the peeled digit with n /= 10 and repeat until n is 0, then reattach the sign — rev is a 64-bit integer, because the reversal of a ten-digit n can pass 2 147 483 647.',
    ],
    mnemonic: 'A digit leaves the ones column of n and lands in the ones column of rev.',
    pitfall:
      'Keeping rev in a 32-bit int — on 1534236469 the last push should give 9646324351, but a 32-bit rev wraps it to an innocent-looking 1 056 389 759; this problem returns the full reversal and never clamps it to 0.',
    edgeCases: [
      'n = 1234 → 4321 and n = −507 → −705: the sign rides outside the loop, which only ever sees 507.',
      'Reversal stops being invertible the moment a number ends in zero: 1200 reverses to 21, and reversing 21 gives 12.',
      'n = 0 → 0, and any single digit returns itself after exactly one turn.',
      '1534236469 reverses to 9646324351, past the 2 147 483 647 ceiling, and that 64-bit value is the answer — neither wrapped nor replaced by 0.',
    ],
    timeComplexity: 'O(log₁₀ n) — one turn per decimal digit',
    spaceComplexity: 'O(1) — rev, n and the remembered sign',
  },
  {
    id: 'prep-math-is-palindromic-number',
    family: 'digit-peel',
    title: 'Is palindromic number',
    invariant:
      'While the loop runs, n still holds the untouched front of the number and rev holds the back of it reversed, and the loop halts the moment rev catches up — so rev never takes more than one digit past the halfway point (121 moves 1 and 2, 1234 moves 4 and 3) and no digit is ever read twice.',
    steps: [
      'Reject every negative n, and every positive n that ends in 0 except 0 itself.',
      'While n > rev, move one digit across with rev = rev * 10 + n % 10 and n /= 10.',
      'Answer n == rev for an even digit count, or n == rev / 10 for an odd one — the middle digit ended up inside rev and has to be dropped.',
    ],
    mnemonic: 'Stop when the back half overtakes the front.',
    pitfall:
      'Skipping the `n % 10 == 0 && n != 0` guard — 10 peels down to n = 0 with rev = 1, the odd-length test 0 == 1 / 10 holds, and the function reports 10 as a palindrome.',
    edgeCases: [
      'n = 121 halts with n = 1 and rev = 12, so the odd branch 1 == 12 / 10 is what answers true.',
      'n = 1221 halts with n = 12 and rev = 12, so the even branch answers it; the loop never counts digits, the two branches do.',
      'n = 1234 halts with n = 12 and rev = 43, and neither 12 == 43 nor 12 == 4 holds, so it is false.',
      'Negatives are never palindromes (−121 reads 121− backwards) and neither is any positive multiple of ten; 0 is the one number ending in zero that passes.',
    ],
    timeComplexity: 'O(log₁₀ n) — the loop moves only about half of the digits',
    spaceComplexity: 'O(1) — n and rev only, with no string built',
  },
  {
    id: 'prep-math-is-strobogrammatic-number',
    family: 'digit-peel',
    title: 'Is strobogrammatic number',
    invariant:
      'The string survives a 180° turn exactly when, for every i, the digit at i rotates into the digit at len − 1 − i — a pairing condition, so each digit must both be rotatable and be its partner’s rotation.',
    steps: [
      'Fix the rotation table 0→0, 1→1, 8→8, 6→9, 9→6; a digit missing from it fails the whole string on sight.',
      'Walk left and right pointers inward, demanding table[s[left]] == s[right] at every stop.',
      'An odd length leaves one center digit paired with itself, so it must be 0, 1 or 8 — 6 and 9 are rejected there.',
    ],
    mnemonic: '6 and 9 trade places; 2, 3, 4, 5 and 7 never survive the turn.',
    pitfall:
      'Testing `table.has(s[left]) && table.has(s[right])` — that only asks whether both digits rotate, not whether they rotate into each other, so "66" passes even though the turn makes it read 99.',
    edgeCases: [
      '"69" is true and "962" is false — the left 9 rotates to 6, not to the 2 on the right (and 2 has no rotation at all).',
      '"818" is true because the center 1 maps to itself, while "868" is false because the center 6 turns into a 9.',
      '"1961" is true: the outer 1s pair with each other and the inner 9 pairs with the 6.',
      'Leading zeros only make sense on a string: "00" is strobogrammatic as text but is not a number literal, so decide up front whether the input is a string or an int.',
    ],
    timeComplexity: 'O(L) — one inward pass over the L digits, reading two per step',
    spaceComplexity: 'O(1) — a fixed five-entry table and two pointers',
  },
  {
    id: 'prep-math-maximum-swap',
    family: 'digit-order',
    title: 'Maximum Swap',
    invariant:
      'Column weight beats digit value: the leftmost position whose digit is beaten by anything to its right is the only position worth changing, and the digit to bring in is the largest such digit taken at its rightmost occurrence.',
    steps: [
      'Record, for each digit 0–9, the last index at which it occurs.',
      'Walk the number left to right; at position i, try digits 9 down to num[i] + 1 and take the first whose last index is greater than i.',
      'Swap that pair and return at once — the budget is a single swap, so the first improvement found this way is the whole answer.',
    ],
    mnemonic: 'The biggest digit from the far right, into the first place it beats.',
    pitfall:
      'Swapping with the first occurrence of the biggest digit — on 1993 the two 9s tie, and taking the left one gives 9193, stranding the 1 in the hundreds column, while the rightmost 9 gives 9913. Walking the digit table upward from num[i] + 1 and stopping at the first hit is the same mistake in the other loop: on 2736 it swaps in the 3 and returns 3726 rather than 7236.',
    edgeCases: [
      'num = 2736 → 7236: the 7 is both larger than the leading 2 and the largest digit to its right.',
      'num = 9973 → 9973: the digits already descend, so return the input unchanged, never −1.',
      'num = 1993 → 9913: with a tied maximum only the rightmost copy may move, or the other 9 leaves the front.',
      'A single digit has no position to compare, and 0 returns 0 — the scan simply ends without ever finding a beaten place.',
    ],
    timeComplexity:
      'O(d) over the digits — a fixed 10-slot table and at most 10 probes per position',
    spaceComplexity: 'O(d) for the digit buffer plus a constant 10-slot last-index table',
  },
  {
    id: 'prep-math-next-greater-element-iii',
    family: 'digit-order',
    title: 'Next Greater Element III',
    invariant:
      'Everything to the right of the pivot is non-increasing at the moment the pivot is found, so no rearrangement of the tail alone can grow the number — the smallest step up has to raise the pivot itself and then make its tail as small as that tail can be.',
    steps: [
      'Scan right to left for the first index i with d[i] < d[i + 1]; if there is none the number is already the largest permutation of its own digits, so return −1.',
      'Scan the tail from the right for the smallest digit still greater than d[i], and swap the two.',
      'Reverse the tail after i — it is still non-increasing after the swap, so reversing makes it the smallest arrangement — then reject the result if it passes 2 147 483 647.',
    ],
    mnemonic: 'Find the last rise, swap its successor in, flip the tail.',
    pitfall:
      'Swapping and then returning — on 12443322 the swap alone gives 13443222, which is larger than the input but not the smallest larger; only reversing the tail 443222 into 222344 produces the answer 13222344.',
    edgeCases: [
      'n = 12443322 → 13222344: the digit swapped in is the 3 at index 5, the rightmost 3 greater than the pivot 2, not the first 3 met scanning left to right.',
      'n = 21 → −1, and so does any single digit or any number whose digits already descend, such as 54321.',
      'Duplicates are handled by making the pivot test strict: 11 has no index with d[i] < d[i + 1], so it answers −1.',
      'n = 2147483486 does have a larger permutation, 2147483648, but it will not fit a signed 32-bit int, so the answer is still −1.',
    ],
    timeComplexity: 'O(d) — three passes over the digits, and no sort anywhere',
    spaceComplexity: 'O(d) for the digit buffer the swap and the reverse work on',
  },
  {
    id: 'prep-math-fizzbuzz',
    family: 'counted-loop',
    title: 'Fizzbuzz',
    invariant:
      'Because 3 and 5 are coprime, "divisible by 3 and by 5" is exactly "divisible by 15", so the four outcomes partition 1..n and every i produces one string and one only.',
    steps: [
      'Loop i from 1 to n inclusive and test i % 15 first, since that case satisfies both of the later tests too.',
      'Otherwise test i % 3 for Fizz, then i % 5 for Buzz.',
      'Otherwise append the number itself as a string, so the returned list has one element type throughout.',
    ],
    mnemonic: 'Most specific first: 15, then 3, then 5.',
    pitfall:
      'Testing i % 3 == 0 first — 15 enters the Fizz branch and never reaches the FizzBuzz test, so the list for n = 15 ends "13", "14", "Fizz" instead of "13", "14", "FizzBuzz".',
    edgeCases: [
      'n = 5 → [1, 2, Fizz, 4, Buzz]: the first FizzBuzz sits at 15, so any test stopping below 15 never exercises the branch that matters.',
      'n = 8 → [1, 2, Fizz, 4, Buzz, Fizz, 7, 8]: 6 is a second Fizz, and nothing between 5 and 10 is a Buzz.',
      'n = 0 returns an empty list; the loop has to start at 1, because 0 % 15 == 0 would print FizzBuzz for a number nobody asked about.',
      'The list holds strings, not numbers, so the plain values need converting too — mixing "Fizz" with the integer 4 does not type-check in a statically typed language.',
    ],
    timeComplexity: 'O(n) — one constant-time test chain per number',
    spaceComplexity: 'O(n) for the returned list, or O(1) when the strings are printed instead',
  },
  {
    id: 'prep-math-factorial-number',
    family: 'counted-loop',
    title: 'Factorial number',
    invariant:
      'After the multiply for i the accumulator holds exactly i!, the product of every integer from 1 to i and nothing else — which is why the seed has to be 1, the empty product, and never 0.',
    steps: [
      'Seed result = 1; that value is already the answer for n = 0 and n = 1.',
      'Multiply result by each i from 2 up to n in turn.',
      'Return result in a type wide enough to hold it — the value passes 32 bits at 13! and 64 bits at 21!.',
    ],
    mnemonic: 'Start at one: the empty product, not zero.',
    pitfall:
      'Seeding result = 0, or letting the loop start at i = 0 — either way a single multiply by zero annihilates everything after it, and 5! comes back as 0 instead of 120.',
    edgeCases: [
      'n = 0 → 1 and n = 1 → 1: the loop from 2 never runs, so the seed itself is the answer.',
      'n = 5 → 120 in four multiplies, because multiplying by 1 would change nothing.',
      '12! = 479 001 600 is the last factorial that fits a signed 32-bit int; 13! = 6 227 020 800 does not, and 21! passes 64 bits.',
      'Negative n has no factorial — reject it, or the loop never runs and the seed 1 comes back as though 0 had been asked for.',
    ],
    timeComplexity:
      'O(n) multiplies, ignoring the cost of big-integer arithmetic once the value outgrows a machine word',
    spaceComplexity: 'O(1) — one accumulator',
  },
  {
    id: 'prep-math-fibonacci-number',
    family: 'counted-loop',
    title: 'Fibonacci number',
    invariant:
      'Before the turn that produces F(i) the pair (prev, cur) is exactly (F(i − 2), F(i − 1)), so the whole history collapses into two numbers and nothing further back than two steps is ever read.',
    steps: [
      'Return n directly when n ≤ 1 — F(0) = 0 and F(1) = 1 are seeds, not loop results.',
      'Hold prev = 0 and cur = 1, and repeat n − 1 times: the pair becomes (cur, prev + cur).',
      'Return cur once the loop has finished; it is F(n).',
    ],
    mnemonic: 'Two numbers slide right; the table behind them is never read.',
    pitfall:
      'Returning cur without the n ≤ 1 guard — with prev and cur seeded at 0 and 1 the loop for n = 0 runs zero times, cur is still 1, and F(0) comes back as 1 instead of 0.',
    edgeCases: [
      'n = 0 → 0 and n = 1 → 1 come only from the guard; the loop cannot produce either.',
      'n = 7 → 13 after six slides through 1, 1, 2, 3, 5, 8, 13.',
      'F(47) = 2 971 215 073 passes the signed 32-bit limit; F(46) = 1 836 311 903 is the last that fits.',
      'Plain recursion recomputes F(n − 2) on both branches and costs exponential time; the sliding pair costs O(n) with two variables and no memo table.',
    ],
    timeComplexity: 'O(n) additions',
    spaceComplexity: 'O(1) — the two rolling values',
  },
  {
    id: 'prep-math-prime-number',
    family: 'counted-loop',
    title: 'Prime number',
    invariant:
      'Divisors come in pairs d × (n / d), and the smaller member of every pair is at most √n — so if no number from 2 up to √n divides n, no number strictly between 1 and n does.',
    steps: [
      'Answer false for n < 2, true for n == 2, and false for every other even n, all before the loop starts.',
      'Test odd i from 3 upward while i * i ≤ n, keeping the bound in integers instead of taking a float square root.',
      'Any i that divides n exactly proves compositeness immediately; surviving the whole loop proves primality.',
    ],
    mnemonic: 'Divisors come in pairs; the small one hides below the root.',
    pitfall:
      'Writing the bound as `i * i < n` — on 49 the loop stops just short of i = 7, its only divisor is never tried, and 49 comes back prime; the comparison has to be `i * i <= n` so a perfect square still tests its own root.',
    edgeCases: [
      'n = 29 is prime after testing only 3 and 5, because 7 × 7 = 49 already exceeds 29.',
      'n = 91 is not prime: 91 = 7 × 13, and 7 sits below √91 ≈ 9.54, so the small side is the one found.',
      'n = 1 is not prime, and neither is 0 nor any negative; without the n < 2 guard, 1 and odd negatives such as −3 would come back prime.',
      'n = 2 is prime and is the only even prime, so it needs its own answer ahead of the even-number rejection.',
    ],
    timeComplexity: 'O(√n) divisions — about 15 800 odd ones for a nine-digit n',
    spaceComplexity: 'O(1)',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  MATH_DIGITS_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireMathDigitsProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book math-digits problem is missing: ${id}`);
  return problem;
}
