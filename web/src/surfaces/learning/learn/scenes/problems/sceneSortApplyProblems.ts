import type { SceneProblem } from '../sceneBookTypes';

/**
 * Sorting used as the setup move rather than as the answer.
 *
 * These seven catalog items all live in the sorting course, but none of them is
 * a sorting algorithm: each one sorts (or tallies, or derives a key) so that the
 * real work collapses into a single left-to-right read. The array memory palace
 * only carries the sorting *algorithms*, so adapting its records here would
 * yield pages about merge and partition on problems whose whole lesson is what
 * the order buys you. They are authored by hand instead, and this file is the
 * canonical source for the three families below.
 *
 * Ids are catalog item ids; `studioItemId` carries the plugin id that "Open
 * problem" resolves when it differs from the record id.
 */
const SORT_APPLY_SCENE_PROBLEMS = [
  {
    id: 'three-sum-core',
    family: 'sort-then-scan',
    title: '3Sum',
    invariant:
      'The row is sorted, so for a fixed nums[i] the three-way sum moves only one way when a pointer moves — l rightwards never lowers it, r leftwards never raises it — which is what makes a single inward pass over the tail find every partner pair without revisiting one.',
    steps: [
      'Sort once, then fix nums[i] and hunt the remaining pair in the sorted tail with l = i + 1 and r = n − 1.',
      'Compare the three-way sum against 0: too small moves l right, too large moves r left, and only equality records a triplet and moves both ends.',
      'Skip i past any value equal to nums[i − 1], and after a hit skip l and r past their equal neighbors, so each distinct triplet is emitted exactly once.',
    ],
    mnemonic: 'Sort, pin one, squeeze the rest; step over the twins.',
    pitfall:
      'Skipping duplicates inside the pair hunt but not on the anchor — in the sorted [-4,-1,-1,0,1,2] the second -1 hunts for the same +1 pair again and emits [-1,0,1] a second time, so the count comes back as 3 triplets instead of 2.',
    edgeCases: [
      '[0,0,0,0] answers 1 triplet: the anchor skip must fire on the second zero, but the first hunt still has to run before any skipping is applied.',
      'Once nums[i] > 0 the whole sorted tail is positive as well, so no triplet can reach zero and the outer loop may stop there instead of scanning to n − 3.',
      'l and r must never share a cell: letting them meet in the sorted [-2,-1,1,2] counts -2 + 1 + 1 as a triplet, but the answer is [].',
      'Input with no triplet at all ([1,2,3,4]) walks l and r together on every anchor without a single equality, and must return an empty list rather than a null.',
    ],
    timeComplexity: 'O(n log n) for the sort plus O(n²) for the n inward passes',
    spaceComplexity: 'O(1) beyond the output list, or O(n) when the sort is not in place',
    studioItemId: 'prep-sorting-3sum',
  },
  {
    id: 'prep-sorting-the-number-of-weak-characters-in-the-game',
    family: 'sort-then-scan',
    title: 'The Number of Weak Characters in the Game',
    invariant:
      'Once the roster is ordered by attack descending, every character already swept attacks at least as hard as the one being judged, so the running maximum defence is exactly the best defence among strictly stronger attackers — provided equal attacks were ordered defence ascending so neither of a tied pair can judge the other.',
    steps: [
      'Sort by attack descending, and break attack ties by defence ascending so a tied pair never loads the larger defence first.',
      'Sweep left to right carrying maxDef, the largest defence seen so far in the prefix.',
      'Count the character as weak when its defence is strictly below maxDef, then fold its own defence into maxDef.',
    ],
    mnemonic: 'Attack down, defence up on ties; one running maximum decides.',
    pitfall:
      'Breaking attack ties by defence descending — the pair [3,3] then [3,1] loads maxDef 3 before [3,1] is read, so [3,1] is reported weak even though nothing strictly outguns it on both axes, and the count returns 1 instead of 0.',
    edgeCases: [
      '[[1,5],[10,4],[4,3]] answers 1: only [4,3] loses on both axes, while [1,5] survives because its defence 5 clears the running maximum 4.',
      'Identical characters ([[2,2],[2,2]]) are never weak — both comparisons are strict, so a tie can never eliminate.',
      'A roster with one character, or with a single distinct attack value, answers 0 because nothing is strictly stronger than anything.',
      'The maximum must be over the prefix, not the whole array: a global maximum defence of 5 would call [10,4] weak, and no character in [[1,5],[10,4],[4,3]] beats it on attack.',
    ],
    timeComplexity: 'O(n log n) for the two-key sort, then O(n) for the single sweep',
    spaceComplexity: 'O(1) beyond the sort’s own working memory',
  },
  {
    id: 'prep-sorting-max-chunks-to-make-sorted-ii',
    family: 'sort-then-scan',
    title: 'Max Chunks To Make Sorted II',
    invariant:
      'Every plate on the stack is the maximum of one finished chunk and the plates read bottom to top in non-decreasing order, so the stack’s height is always the number of chunks the prefix scanned so far can legally be cut into.',
    steps: [
      'Walk the array left to right, treating each value as a chunk of its own the moment it arrives.',
      'While the value is strictly below the top plate, pop: those chunks must merge, and the merged chunk inherits the largest maximum popped.',
      'Push that maximum back and answer with the stack’s final height.',
    ],
    mnemonic: 'A smaller value swallows every chunk taller than it.',
    pitfall:
      'Popping on `val <= top` instead of `val < top` — in [2,1,3,4,4] the trailing 4 pops its equal twin and merges two chunks that were already in order, answering 3 chunks instead of 4.',
    edgeCases: [
      '[5,4,3,2,1] answers 1: the 5 outranks everything to its right, so every push pops straight back into a single chunk.',
      'An already sorted array with duplicates ([1,2,2,3]) never pops and answers n — equal neighbors are separate chunks, not one.',
      'A single element answers 1 and an empty array answers 0; the stack height is the answer in both cases without a special branch.',
      'Values repeat and need not be a permutation of 0..n − 1, so the index trick from Max Chunks I (prefix max equals the index) is invalid here; the equivalent test is prefix maximum ≤ suffix minimum.',
    ],
    timeComplexity: 'O(n) — each value is pushed once and popped at most once',
    spaceComplexity: 'O(n) for the stack of chunk maxima',
  },
  {
    id: 'prep-sorting-minimum-deletions-to-make-character-frequencies-unique',
    family: 'sort-the-tally',
    title: 'Minimum Deletions to Make Character Frequencies Unique',
    invariant:
      'A deletion can only move a frequency downward, and with the counts walked largest first the claimed counts fall strictly, so the cheapest legal home for the current count is the highest free value at or below it — or 0, which deletes the letter.',
    steps: [
      'Count the 26 letter frequencies, drop the zeros, and sort what remains descending.',
      'Walk the sorted counts: while the current count is already claimed and still above zero, decrement it and charge one deletion.',
      'Claim the count that survives; a count driven to zero is the whole letter deleted and blocks nobody.',
    ],
    mnemonic: 'Tallest tally first; step down until the slot is free.',
    pitfall:
      'Stepping a colliding count down only once — in "aaabbbccc" the third 3 drops to 2, which the second letter already holds, so the counts end 3, 2, 2 and the answer comes back 2 deletions instead of 3.',
    edgeCases: [
      '"aab" answers 0: the frequencies 2 and 1 are already distinct, so the walk charges nothing at all.',
      '"aaabbbcc" answers 2 — b steps from 3 to 2 for one deletion, and that blocks c, which steps from 2 to 1 for one more.',
      'Zero is not a frequency and never collides: three letters appearing once each cost 2, because two of them are deleted entirely and both land on 0.',
      'Without the `count > 0` guard those same three single-appearance letters run 1, 0 and −1 and charge 3 deletions instead of 2; the walk stops at zero, never below it.',
    ],
    timeComplexity:
      'O(n) to count plus O(26 log 26) to sort, and the decrement walk takes one step per deleted character, so O(n) at most',
    spaceComplexity: 'O(1) — 26 counts and a claimed-set no larger than the alphabet',
  },
  {
    id: 'prep-sorting-top-k-frequent-elements',
    family: 'sort-the-tally',
    title: 'Top K Frequent Elements',
    invariant:
      'No frequency can exceed n, so a shelf indexed 0..n has a slot for every count that can occur, and reading those shelves from the top down visits elements in non-increasing frequency without ever comparing two counts to each other.',
    steps: [
      'Count every value into a map in one pass over the array.',
      'File each value into buckets[count] — the count is used as the shelf index, never as a sort key.',
      'Walk the shelves from index n down to 1, emitting the values on each until k of them have been taken.',
    ],
    mnemonic: 'The count is the shelf number; read the shelves from the top.',
    pitfall:
      'Walking the shelves upward from index 1 — on [1,1,1,2,2,3] with k = 2 that emits the rarest values first and answers [3,2] instead of [1,2].',
    edgeCases: [
      '[1,1,1,2,2,3] with k = 2 answers [1,2]; [4,1,4,2,2,2] with k = 1 answers [2], the lone value on shelf 3.',
      'Every element identical ([1,1,1]) puts a value on shelf n, so the bucket array must be sized n + 1 or the write runs off the end.',
      'All distinct values put every value on shelf 1; since the answer is guaranteed unique, k must then equal n, and the walk hands back every value.',
      'k as large as the number of distinct values drains every non-empty shelf, while k = 1 on [1,1,1,2,2,3] must stop after the value 1 instead of handing back 1, 2 and 3 — so the walk ends on k taken, not on reaching shelf 0.',
    ],
    timeComplexity: 'O(n) — one counting pass and one walk over the n + 1 shelves',
    spaceComplexity: 'O(n) for the count map and the shelf array',
  },
  {
    id: 'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations',
    family: 'sort-the-tally',
    title: 'Equal Sum Arrays with Minimum Number of Operations',
    invariant:
      'One operation sets one die to any face 1..6, so each element’s usable gain is fixed before anything moves — 6 − v on the side that must grow, v − 1 on the side that must shrink — and the gap only ever closes, which is why the largest gain is always safe to spend first.',
    steps: [
      'Reject immediately when one array’s minimum possible sum (its length) exceeds the other’s maximum (six times its length), and answer −1.',
      'Take the gap between the two sums and tally every element’s maximum gain into buckets 1..5, using 6 − v on the small-sum side and v − 1 on the large-sum side.',
      'Spend gains from bucket 5 downward, one operation each, until the gap reaches zero or below; the number spent is the answer.',
    ],
    mnemonic: 'Gate the impossible, then pull the biggest lever first.',
    pitfall:
      'Spending the gains in input order rather than largest first — closing the gap of 11 between [1,2,3,4,5,6] and [1,1,2,2,2,2] by walking the first array left to right consumes the gains 0,1,2,3,4,5 and reports 6 operations, when three gains of 5 close it in 3.',
    edgeCases: [
      '[1,1,1,1,1,1,1] against [6] is impossible: the seven-element array can never sum below 7 and one die can never exceed 6, so the answer is −1.',
      'Already equal sums answer 0 operations: with a gap of 0 the walk down the buckets spends nothing.',
      'A gain of 0 — a 1 on the shrinking side or a 6 on the growing side — is a wasted operation and must never be tallied; bucket only 1..5.',
      'Overshoot is fine: the last operation may push the sums past each other, because that die can be set to an intermediate face instead of its extreme.',
    ],
    timeComplexity:
      'O(n + m) — one pass per array into five gain buckets, then a fixed walk down them',
    spaceComplexity: 'O(1) — five gain buckets whatever the input size',
  },
  {
    id: 'prep-sorting-sort-integers-by-the-power-value',
    family: 'sort-by-key',
    title: 'Sort Integers by The Power Value',
    invariant:
      'Power is a property of the number alone and not of the range it was asked about, so the value computed for 10 is identical no matter which chain arrives there — which is exactly what makes one shared memo correct for every element of [lo..hi].',
    steps: [
      'Compute power(x) as the Collatz chain length to 1 — x / 2 when even, 3x + 1 when odd — memoizing every value the chain touches on the way.',
      'Sort the range [lo..hi] by power ascending and break every tie on the value itself, ascending.',
      'Return the k-th element of that order, counting k from 1.',
    ],
    mnemonic: 'Label each number once, cache the tail, sort by (power, value).',
    pitfall:
      'Sorting on power alone — 12 and 13 both have power 9, so an unstable sort is free to put 13 first and k = 2 then returns 12 rather than 13; the tie has to be broken on the value.',
    edgeCases: [
      'lo = 12, hi = 15, k = 2 gives 13: the powers are 9, 9, 17, 17, and the tie between 12 and 13 is settled by the smaller value leading.',
      'lo = 7, hi = 11, k = 4 gives 7: the powers 16, 3, 19, 6, 14 order the range as 8, 10, 11, 7, 9 with no tie anywhere.',
      'k is 1-based, so returning sorted[k] instead of sorted[k − 1] answers 14 for the first example.',
      'A chain climbs well above hi — 15 reaches 160 — so the memo cannot be a flat array of size hi + 1; use a map, or cap the array and fall through for larger values.',
    ],
    timeComplexity:
      'O(n log n) for the sort of the n = hi − lo + 1 keys, plus the amortized chain work once each visited value is memoized',
    spaceComplexity: 'O(n) for the keys, plus a memo holding every value the chains touch',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  SORT_APPLY_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireSortApplyProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book sort-apply problem is missing: ${id}`);
  return problem;
}
