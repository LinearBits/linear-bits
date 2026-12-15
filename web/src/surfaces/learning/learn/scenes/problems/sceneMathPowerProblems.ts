import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical records for the powers, points and sampling half of the math
 * volume.
 *
 * These nine catalog items ship as one-line recipes ("exp odd -> res*=base",
 * "returns k closest points to origin") and nothing else: no invariant, no
 * edge cases, no named trap. A scene hung on that would be a memorable picture
 * wrapped around unmemorable prose, so the facts below are authored by hand
 * from the reference solutions and the worked examples, and this file is the
 * canonical source for the topic.
 *
 * Ids are the catalog item ids; `studioItemId` carries the plugin id that
 * "Open problem" resolves when it differs from the record id.
 */
const MATH_POWER_SCENE_PROBLEMS = [
  {
    id: 'powx-n-core',
    family: 'halving-power',
    title: 'Pow(x, n)',
    invariant:
      'result × base^exp equals x^n at the top of every turn (base starts at 1/x when n < 0), so the loop only ever moves value from the exponent into the result — when exp reaches 0 the result already is the answer.',
    steps: [
      'Fold a negative exponent first: x^n is (1/x)^(−n), so flip the base to 1/x and hold −n in a 64-bit value so the negation cannot overflow.',
      'Multiply the running result by the base only on the turns where the exponent is odd — an odd power owes exactly one spare factor.',
      'Square the base and halve the exponent every turn, so the base climbs 2, 4, 16, 256 while the exponent falls 10, 5, 2, 1.',
    ],
    mnemonic: 'Odd pays one factor, then everything squares.',
    pitfall:
      'Negating the exponent in place with a 32-bit n = −n: for n = −2147483648 the flip lands back on −2147483648, the "while exp > 0" loop never runs once, and x = 2 comes back as 1 instead of 0 (2^−2147483648 underflows a double). Widen to int64 before flipping the sign.',
    edgeCases: [
      'n = 0 answers 1 for every base, so the result must be seeded at 1 and never at x — the loop body is allowed to run zero times.',
      'n = −3 with x = 2 answers 0.125: flip the base to 0.5 once before the walk (0.5 × 0.25), or invert 2^3 = 8 once after it — never once per turn.',
      "x = 0 with a negative n is 1 / 0, which the constraints rule out: Go and Java would return +Inf, while Python's 1 / 0.0 raises ZeroDivisionError.",
      'x = 2, n = 10 takes four turns (base 2, 4, 16, 256) and two multiplies; a recursion on n − 1 gives the same 1024 in ten multiplies and overflows the stack on a large n.',
    ],
    timeComplexity:
      'O(log n) — one squaring per bit of |n|, at most 32 turns since |n| can reach 2^31',
    spaceComplexity: 'O(1) iteratively; O(log n) call stack if you recurse on n / 2',
    studioItemId: 'prep-math-powx-n',
  },
  {
    id: 'prep-math-power-x-of-y',
    family: 'halving-power',
    title: 'Power X of Y',
    invariant:
      'The base after k squarings is exactly x^(2^k), so the product of the squares whose exponent bit is 1 is x^exp and nothing else — 3^5 is 3^1 × 3^4, two multiplies for a fifth power.',
    steps: [
      'Seed res at 1 and base at x; res is the product of the squares already claimed, base is the next one on offer.',
      'Read the low bit each turn: exp odd means this square is claimed, so res *= base.',
      'Square the base, shift the exponent right, and keep looping while exp > 0 — the highest set bit is the last one seen.',
    ],
    mnemonic: 'Odd claims the square; every turn the base squares.',
    pitfall:
      'Looping while exp > 1 instead of exp > 0: with base 3 and exp 5 the loop exits holding res = 3 and base = 81, never claims the top bit, and 3^5 returns 3. The exit test is exp == 0, always.',
    edgeCases: [
      'exp = 0 returns 1 even when base is 0, because res starts at 1 and the loop body never runs.',
      'exp = 1 runs a single turn: res becomes base and the final squaring is wasted work rather than a wrong answer.',
      'base = 0 with exp = 5 answers 0 and base = 1 answers 1 for any exp — no early exit is required, only cheaper.',
      'Fixed-width overflow is silent: 2^63 wraps negative, so when the statement asks for a modulus apply it inside both the multiply and the square, not once at the end.',
    ],
    timeComplexity: 'O(log exp) — one squaring and at most one multiply per exponent bit',
    spaceComplexity: 'O(1) — two running values, no recursion',
  },
  {
    id: 'prep-math-square-root',
    family: 'halving-power',
    title: 'Square root',
    invariant:
      'ans always names a candidate already proven to satisfy ans² ≤ x, and everything above hi has already been proven to fail, so the last value written into ans is the floor of √x.',
    steps: [
      'Answer x < 2 straight away — 0 and 1 are their own roots — then search lo = 1, hi = x / 2, since ⌊√x⌋ ≤ x / 2 for every x ≥ 2.',
      'Probe the midpoint and test mid ≤ x / mid rather than mid * mid ≤ x; the division cannot overflow.',
      'On a pass record ans = mid and push lo = mid + 1 to hunt for something bigger; on a fail pull hi = mid − 1 and keep the ans already banked.',
    ],
    mnemonic: 'Two stakes, and keep the last one that fits.',
    pitfall:
      'Searching [1, x / 2] without the x < 2 guard: for x = 0 that is lo = 1 against hi = 0, the loop body never runs, and the seed ans = 1 comes back as √0 — x = 1 escapes only because its root equals the seed.',
    edgeCases: [
      'x = 0 answers 0 and x = 1 answers 1, both from the guard rather than from the search.',
      'x = 8 answers 2, because 3² = 9 overshoots — the answer is the floor of the root, never the nearest integer to it.',
      'x = 16 lands on an exact square: the probe at 4 passes, ans records 4 and lo moves to 5, then the failing probes at 6 and 5 pull hi down to 4, below lo.',
      'x = 2147395599 answers 46339, and mid * mid overflows a 32-bit int on the way there while mid ≤ x / mid does not.',
    ],
    timeComplexity: 'O(log x) — every probe discards half the candidate range',
    spaceComplexity: 'O(1) — three integers, lo, hi and ans',
  },
  {
    id: 'prep-math-k-closest-points-to-origin',
    family: 'geometry',
    title: 'K Closest Points to Origin',
    invariant:
      'Ordering by x² + y² is the same ordering as by √(x² + y²) because the square root rises monotonically, so the k smallest squared scores name exactly the k closest points and the root is never needed.',
    steps: [
      'Score each point with x*x + y*y — the comparator can compute it on the fly, as the primary does, or read a score cached with the point.',
      'Either sort by the score, or push into a max-heap capped at k and evict its root whenever a smaller score arrives.',
      'Return the first k points in any order; the input guarantees no tie between the kth and (k+1)th scores, so that set is unique.',
    ],
    mnemonic: 'Drop the root — the square ranks the same.',
    pitfall:
      'Ranking by |x| + |y| instead of x² + y²: for [[3,3],[5,-1],[-2,4]] the Manhattan scores are 6, 6 and 6, so a stable sort leaves the input untouched and k = 2 answers (3,3) and (5,-1) — while the squared scores 18, 26, 20 correctly pick (3,3) and (-2,4).',
    edgeCases: [
      'k = n returns every point, so no ordering work is needed at all — answer before you sort.',
      'The origin itself may be in the list: (0,0) scores 0 and always ranks first.',
      '[[1,3],[-2,2]] with k = 1 answers (-2,2), because 8 < 10 — the smaller score wins even though it carries the negative coordinate.',
      'Coordinates near 10⁴ push x² + y² to 2 × 10⁸, which still fits in 32 bits; the same code on 10⁹ coordinates needs a 64-bit score.',
    ],
    timeComplexity: 'O(n log n) sorting by score, or O(n log k) with a max-heap capped at k',
    spaceComplexity:
      'O(n) worst case for the sort (Go’s in-place sort needs only an O(log n) stack), O(k) for the capped heap',
  },
  {
    id: 'prep-math-maximum-number-of-visible-points',
    family: 'geometry',
    title: 'Maximum Number of Visible Points',
    invariant:
      'Only the angle of each point about the location matters, and once those angles are sorted every set of points inside one wedge is a contiguous run around the circle — so the answer is the widest run spanning at most `angle` degrees, plus the points standing on the location itself.',
    steps: [
      'Split off every point equal to the location: those are visible from any rotation and are counted separately, never given an angle.',
      'Take atan2(y − ly, x − lx) in degrees for the rest, sort, then append every angle + 360 so a wedge may cross the seam.',
      'For each original angle as the left edge, stretch the right edge while angles[right] − angles[left] ≤ angle (never past n cells), and keep the widest count.',
    ],
    mnemonic: 'Sort the dial, then slide a wedge across the seam.',
    pitfall:
      'Sorting the angles but never appending the +360 copies: two points at 179° and −179° are 2° apart, yet the raw sorted list reports a gap of 358°, so a 13° field of view answers 1 where 2 is correct.',
    edgeCases: [
      'A point equal to the location — [1,1] seen from [1,1] — is visible for every rotation and must be added after the window runs, not sorted in as 0°.',
      'angle = 0 still sees a whole group of identical angles: (2,2) and (3,3) from [1,1] both sit at 45°, so a zero-width window holds 2.',
      'Points exactly on the edge count: from [0,0], (2,1) and (1,3) are exactly 45° apart, so a 45° field holds both — compare with a tiny slack so rounding cannot drop one.',
      '[[2,1],[2,2],[3,3]] from [1,1] with a 90° field answers 3 because the angles 0°, 45° and 45° fit in one wedge; the same points with a 13° field answer 2.',
    ],
    timeComplexity: 'O(n log n) for the angle sort; the window is one O(n) pass over 2n angles',
    spaceComplexity: 'O(n) for the sorted angles and their second lap',
  },
  {
    id: 'prep-math-random-number',
    family: 'sampling',
    title: 'Random number',
    invariant:
      'Every value from min to max inclusive is min plus exactly one offset in [0, span), so shifting a uniform offset by min is a bijection and no value is favored over another.',
    steps: [
      'Normalize the ends before measuring anything — [10, 4] is the range [4, 10], and the swap must happen first.',
      'Measure span = max − min + 1; that +1 is the only thing that makes max itself reachable.',
      'Return min + rng.Intn(span); Intn itself throws away the rare 31-bit draws above the last whole block of span, which a bare Int31() % span would not.',
    ],
    mnemonic: 'The span counts both ends; the offset does the rest.',
    pitfall:
      'Writing min + rng.Intn(max − min): on [3, 8] that draws over five faces, so 8 is unreachable and the top of the range never appears; the same expression on the unswapped input [10, 4] asks for Intn(−6) and panics instead of returning 9 from [4, 10].',
    edgeCases: [
      'min == max gives span 1, the draw is always 0, and the answer is min — no branch and no loop needed.',
      'min = 10 with max = 4 must normalize to [4, 10]; seed 42 then returns 9 (Intn(7) = 5), which is inside the swapped range.',
      'A range wider than 2^63 − 1 makes max − min + 1 overflow (the full int64 range wraps to 0) and Intn panics, so bound the width first.',
      'Reproducible tests need an explicitly seeded generator: seed 7 on [3, 8] returns 5 (Intn(6) = 2) on every run, so never reach for a shared unseeded source.',
    ],
    timeComplexity:
      'O(1) expected — seeding fills a fixed 607-slot table, and Intn redraws only when a 31-bit value lands above the last whole block of span',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-math-random-number-not-in-array',
    family: 'sampling',
    title: 'Random number not in array',
    invariant:
      'The free values keep their increasing order, so "the kth free value" names one slot and only one: available = max + 1 − (distinct blocked values inside [0, max]) of them exist, and walking 0…max while skipping blocked slots lands on the same value every time.',
    steps: [
      'Compute what is genuinely available: max + 1 slots, minus the distinct blocked values that actually fall inside [0, max].',
      'Draw k = rng.Intn(available), then walk 0…max counting free slots and stop at the free slot that has exactly k free slots before it.',
      'Return that slot, or −1 when available is 0 — when blocked is tiny against max, drawing in [0, max] and redrawing blocked values also works.',
    ],
    mnemonic: 'Renumber the seats without the gaps.',
    pitfall:
      'Counting k from one instead of zero: with max = 6 and blocked [1,3,5] the free seats are 0, 2, 4, 6, and a walk whose counter opens at 1 hands back 2 for k = 2 where the answer is 4 — one seat early for every k ≥ 1, while k = 0 never matches at all and the walk falls off the end.',
    edgeCases: [
      'k = 0 answers the first free slot: max = 4 with blocked [0,2] answers 1.',
      'Duplicates in blocked must not be counted twice: max = 6 with blocked [1,1,3] leaves five free slots, not four.',
      'Blocked values outside [0, max] are noise and have to be filtered before available is computed, or the count runs short.',
      'Everything blocked (max = 1, blocked [0,1]) makes available 0: return −1 before drawing, because Intn(0) panics and a rejection loop would spin forever.',
    ],
    timeComplexity:
      'O(max + b): one pass builds the set of the b blocked values, and the walk touches each slot up to the answer',
    spaceComplexity: 'O(b) holding the blocked set',
  },
  {
    id: 'prep-math-maximum-split-of-positive-even-integers',
    family: 'greedy-split',
    title: 'Maximum Split of Positive Even Integers',
    invariant:
      'Taking 2, 4, 6 … in order buys each new part as cheaply as it can be bought, so after t parts the remaining sum is the largest any t distinct even numbers could leave — which is exactly what makes room for a (t+1)th.',
    steps: [
      'Reject an odd finalSum on sight: every sum of even numbers is even, so 7 answers the empty list.',
      'Take i = 2, 4, 6 … while i ≤ remaining, subtracting each from remaining as it is taken.',
      'Fold whatever is left into the largest part already taken: the leftover is even but too small to buy the next unused even, and growing the largest part keeps every part distinct.',
    ],
    mnemonic: 'Rising evens, and the leftover rides the largest.',
    pitfall:
      'Appending the leftover as its own part instead of folding it: finalSum 14 takes 2, 4, 6 and still holds 2, so appending gives [2,4,6,2] — a repeated 2, which is not a split into distinct integers. Fold it and answer [2,4,8].',
    edgeCases: [
      'finalSum = 7, or any odd sum however large, answers the empty list — decided before a single part is taken.',
      'finalSum = 12 drains exactly to 0 across 2 + 4 + 6, so the largest part stays 6 and nothing is folded.',
      'finalSum = 2 answers [2]: the first take already finishes the sum.',
      'finalSum = 14 leaves 2 after 2 + 4 + 6 and folds it into the largest part for [2,4,8] — three parts, never four.',
    ],
    timeComplexity: 'O(√finalSum) — the parts sum like 2 + 4 + … ≈ t², so t grows as √finalSum',
    spaceComplexity: 'O(√finalSum) for the parts returned',
  },
  {
    id: 'prep-math-minimum-cost-to-set-cooking-time',
    family: 'greedy-split',
    title: 'Minimum Cost to Set Cooking Time',
    invariant:
      'Only two minute/second pairs can spell the target: (t / 60, t % 60), legal while the minutes stay under 100, and (t / 60 − 1, t % 60 + 60), legal when those minutes are not negative and those seconds stay under 100 — so the answer is the cheaper of at most two walks.',
    steps: [
      'Build both candidates and drop any whose minutes leave 0…99 or whose seconds leave 0…99.',
      'Spell each surviving candidate as mmss with the leading zeros stripped — a digit never typed costs nothing.',
      'Walk each spelling with the finger starting on startAt, paying moveCost only when the next digit differs from the digit under the finger and pushCost for every digit typed, and keep the smaller total.',
    ],
    mnemonic: 'Two spellings only; pay for moves, never for leading zeros.',
    pitfall:
      'Padding the spelling to four digits: target 76 with startAt 0, moveCost 1 and pushCost 2 types 76 for 3 + 3 = 6, while 0076 buys two pushes that change nothing on the display and reports 10.',
    edgeCases: [
      'targetSeconds = 600 has both spellings legal — 1000 costs 6 and 960 costs 9 with startAt 1, moveCost 2 and pushCost 1 — so the answer is 6.',
      'targetSeconds = 100 kills the second candidate: (1,40) spells 140, while (0,100) needs three digits of seconds and is illegal.',
      'targetSeconds = 30 has one spelling only, 30, because minutes of −1 do not exist.',
      'Repeating a digit is free of moves: 1000 from startAt 1 pays exactly one move, 1 → 0, and four pushes.',
    ],
    timeComplexity: 'O(1) — at most two candidates of at most four digits each',
    spaceComplexity: 'O(1)',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  MATH_POWER_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireMathPowerProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book math power problem is missing: ${id}`);
  return problem;
}
