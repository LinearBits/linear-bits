import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical records for the applied half of binary search.
 *
 * The catalog ships these six as run-harness items whose prose is generated
 * from `problemBriefs.ts` — templated lines like "During <Pattern>, preserve
 * this rule…" that name the pattern without ever saying what stays true. A
 * memory palace built on that would be a vivid picture wrapped around
 * unmemorable text, so the invariants, traps and edge cases below are authored
 * by hand and are the Scene Book’s source for these problems.
 *
 * The volume splits in three, and only the first two families actually halve.
 * `broken-order` holds the problems where the input is not a plain ascending run
 * and the probe has to earn the right to discard a half — a rotation seam, a
 * slope. `search-the-answer` is the one problem where the array is not the search
 * space at all and the candidate values are what gets halved.
 *
 * `retire-a-side` is the rest, and it is deliberately not called a search. A
 * top-right staircase walk, a quickselect partition and a twin-ended squares
 * merge share the volume's promise — every read permanently retires something —
 * but none of them halves, and their costs say so: O(m + n), O(n) average, O(n).
 * Filing them as binary search taught the halving intuition for walks that never
 * halve.
 *
 * Ids are the catalog item ids, so `studioItemId` is never needed here.
 */
const BINARY_SEARCH_APPLY_SCENE_PROBLEMS = [
  {
    id: 'imp-46-search-in-rotated-sorted-array',
    family: 'broken-order',
    title: 'Search in Rotated Sorted Array',
    invariant:
      'A rotated run holds at most one seam, a spot where the values drop, so any window lo..hi contains at most one — which means comparing nums[lo] with nums[mid] always names one half that is genuinely sorted, and that half’s two endpoints decide the target’s fate on their own.',
    steps: [
      'Take mid = lo + (hi − lo) / 2 and return immediately when nums[mid] equals the target.',
      'Ask which half reads straight: nums[lo] <= nums[mid] means the left half is the sorted one, otherwise the seam is on the left and the right half is sorted.',
      'Keep the sorted half only when the target lies between its two endpoints; otherwise cross into the half that carries the seam.',
    ],
    mnemonic: 'One half always reads straight — ask that half first.',
    pitfall:
      'Deciding with nums[mid] alone the way an ordinary binary search does — `if (target < nums[mid]) hi = mid - 1`. On [4,5,6,7,0,1,2] the first probe reads 7, and since 0 < 7 the search walks into 4,5,6 and answers −1 for a target that sits at index 4.',
    edgeCases: [
      'A rotation of zero is not a special case: [0,1,2,4,5,6,7] satisfies nums[lo] <= nums[mid] at every probe, so the seam branch never fires and the code degrades into plain binary search.',
      'The sortedness test must be <=, not <: with lo and hi adjacent mid equals lo, so on [3,1] searching 1 a strict < declares the right half sorted, finds 1 outside (3, 1], discards the only half holding it and returns −1.',
      'An absent target still costs only log n reads: [4,5,6,7,0,1,2] with target 3 halves every time and ends with lo past hi, returning −1 rather than scanning.',
      'The distinct-values promise is load-bearing. With duplicates like [1,1,1,0,1] the nums[lo] == nums[mid] case names no sorted half, and the only repair — nudging lo forward by one — degrades the worst case to O(n).',
    ],
    timeComplexity: 'O(log n) — one probe per halving, and exactly one half survives each probe',
    spaceComplexity: 'O(1) — two bounds and a midpoint, no recursion',
  },
  {
    id: 'imp-54-find-peak-element',
    family: 'broken-order',
    title: 'Find Peak Element',
    invariant:
      'With imaginary −∞ walls beyond both ends, every window the loop keeps is entered by a rise and left by a fall, so a peak is guaranteed inside it — the search never has to prove one exists, only shrink until lo and hi agree.',
    steps: [
      'Bracket the whole array with lo = 0, hi = n − 1, and loop while lo < hi so mid + 1 is always a real index.',
      'Compare nums[mid] with its right neighbor nums[mid + 1] — there is no target here, only a slope.',
      'A fall means a peak sits at mid or left of it, so hi = mid and mid itself survives; a rise means climb with lo = mid + 1. Return lo when the bounds meet.',
    ],
    mnemonic: 'Walk uphill; the halving window never lets the hill escape.',
    pitfall:
      'Deciding with the left neighbor instead — `if (nums[mid] > nums[mid - 1]) lo = mid + 1` — because a rise looks like a reason to keep going right. On [1,2,1,3,5,6,4] the probes at index 3 and index 5 both read a rise, so lo walks 0, 4, 6 and returns index 6, whose value 4 sits below its neighbor 6, so the reported answer is not a peak at all.',
    edgeCases: [
      'Several peaks are all correct answers: [1,2,1,3,5,6,4] peaks at index 1 and index 5, and the halving happens to land on 5 — the checker accepts either.',
      'A strictly rising array peaks at its last index: [1,2,3,4] rises at every probe, lo climbs to 3, and the −∞ wall past the end is what makes 3 legal.',
      'A strictly falling array peaks at index 0: [4,3,2,1] falls at every probe, hi collapses leftward, and lo never leaves 0.',
      'n = 1 returns 0 with no comparison at all, and n = 2 makes exactly one: [1,2] answers 1. Neighbors are promised unequal, so `>` never has to read a plateau.',
    ],
    timeComplexity: 'O(log n) — every probe discards about half the window',
    spaceComplexity: 'O(1) — two bounds, iterative',
  },
  {
    id: 'imp-55-leftmost-column-with-at-least-a-one',
    family: 'retire-a-side',
    title: 'Leftmost Column with at Least a One',
    invariant:
      'Rows are sorted, so a 0 at (r, c) proves the whole prefix grid[r][0..c] is 0 and a 1 at (r, c) proves the whole suffix grid[r][c..] is 1 — every step therefore retires a full row or a full column, and the recorded best column only ever moves left.',
    steps: [
      'Stand at the top-right corner (0, cols − 1) with best = −1.',
      'On a 1, record best = c and step left: everything right of c in this row is also 1 and can add nothing.',
      'On a 0, step down: the sorted row has no 1 at or left of c, so the row is finished. Stop when r reaches rows or c falls below 0, and return best.',
    ],
    mnemonic: 'Enter at the top right; a 1 walks left, a 0 walks down.',
    pitfall:
      'Returning the column the walk stopped on instead of the last column where a 1 was actually seen. On rows 0111 / 0011 / 0001 the walk slides left to column 0, reads 0 all the way down it, and reports column 0 — a column containing no 1 anywhere. The answer is the recorded best, column 1.',
    edgeCases: [
      'An all-zero grid records nothing: a 3×3 of zeros walks straight down column 2 and returns −1, having read three cells.',
      'An all-ones grid drives the walk hard left along row 0 and answers column 0 after cols steps, never touching rows 1 and 2.',
      'A single row is one leftward slide — [[0,0,1,1]] answers 2 — and a single column is one downward slide that answers 0 only if some row holds a 1.',
      'The loop guard needs both `r < rows` and `c >= 0`: after the last left step from column 0 the walk would otherwise read grid[r][−1], which on a get(row, col) interface is an out-of-range call, not a wrap.',
    ],
    timeComplexity: 'O(m + n) — each step retires a row or a column, so at most rows + cols reads',
    spaceComplexity: 'O(1) — a row index, a column index, and one best',
  },
  {
    id: 'imp-47-maximum-length-of-ribbon-cut',
    family: 'search-the-answer',
    title: 'Maximum Length of Ribbon Cut',
    invariant:
      'pieces(L) = Σ floor(r / L) never rises when L rises, so the lengths that yield at least k pieces form one unbroken block starting at 1 — every length below lo is known to work and every length above hi is known to fail, so the block ends at hi once the window empties.',
    steps: [
      'Bound the answer instead of the array: lo = 1, hi = max(ribbons), because no piece can outgrow the longest ribbon and 0 is not a length.',
      'Score a candidate L by counting Σ floor(r / L) over every ribbon — that sum is the feasibility test, and it is monotone in L.',
      'Count >= k means L works: record it and push lo = mid + 1 for something longer. Count < k means hi = mid − 1. Return the last recorded L, or 0.',
    ],
    mnemonic: 'Search the length, not the ribbons; the piece count only falls.',
    pitfall:
      'Returning `lo` the way a first-true search does. This is a last-true search: on ribbons [9,7,5] with k = 3 the loop ends with lo = 6, and a 6-unit cut yields only 2 pieces. The answer is what the loop left in hi — and in the recorded best — namely 5.',
    edgeCases: [
      'No length can work: ribbons [1,1] with k = 5 already fails at L = 1 with 2 pieces, so nothing is ever recorded and the answer is 0, not 1.',
      'k = 1 is satisfied by the longest ribbon itself, so hi must start at max(ribbons): [5,7,9] answers 9, and an hi of 8 puts the true answer outside the bracket.',
      'Leftovers are scrap, never spliced: [5,7,9] with k = 4 answers 4, and the remainders 1, 3 and 1 do not combine into a fifth piece.',
      'The count outgrows 32 bits: 10⁵ ribbons of length 29999 give about 3·10⁹ pieces at L = 1, which wraps a 32-bit int negative — accumulate in 64 bits, or stop counting once the total reaches k.',
    ],
    timeComplexity: 'O(n · log max(ribbons)) — one full n-ribbon count per probe',
    spaceComplexity: 'O(1) — the two bounds, the candidate, and a running count',
  },
  {
    id: 'imp-49-kth-largest-element-in-an-array',
    family: 'retire-a-side',
    title: 'Kth Largest Element in an Array',
    invariant:
      'A partition moves its pivot to the exact index it would occupy in the fully sorted array and never moves it again, so the moment that index equals n − k the value standing there is the answer — and the far side can be abandoned permanently unsorted.',
    steps: [
      'Translate the rank once: the kth largest is whatever would sit at index n − k ascending, so [3,2,1,5,6,4] with k = 2 is asking for index 4.',
      'Partition the live range around a pivot so smaller values end left and larger end right; the pivot settles on its final sorted index p.',
      'Compare p with n − k: equal returns nums[p], p < n − k recurses right only, p > n − k recurses left only. Never both.',
    ],
    mnemonic: 'Partition, read the pivot’s slot, throw the other side away.',
    pitfall:
      'Indexing with k − 1 instead of n − k: the partition machinery is perfect but it selects the kth *smallest*, so [3,2,1,5,6,4] with k = 2 answers 2 where the answer is 5. The companion slip is recursing into both partitions, which turns an O(n) select back into a full O(n log n) sort.',
    edgeCases: [
      'Duplicates hold ranks of their own: [3,2,3,1,2,4,5,5,6] with k = 4 answers 4, because the two 5s occupy ranks 2 and 3 separately — this is not the 4th distinct value.',
      'k = 1 wants the maximum at index n − 1 and k = n wants the minimum at index 0; one n − k expression covers both ends.',
      'An already-sorted array defeats the first-element pivot: on [1,2,3,4,5] with k = 1 every partition settles only its first cell and the next call is one element shorter, O(n²) in all, so a random or median-of-three pivot is what buys the O(n) average.',
      'The live range must strictly shrink. A partition that leaves the pivot inside the next call’s bounds recurses on the same range forever, so slot p is excluded from both sides.',
    ],
    timeComplexity:
      'O(n) average — n + n/2 + n/4 … as each partition halves the live range; O(n²) worst case on an adversarial pivot',
    spaceComplexity:
      'O(n) for the copy the reference partitions; the recursion adds O(log n) depth on average and O(n) in the worst case',
  },
  {
    id: 'imp-56-squares-of-a-sorted-array',
    family: 'retire-a-side',
    title: 'Squares of a Sorted Array',
    invariant:
      'Sorted by value is not sorted by magnitude, but it does guarantee that the largest magnitude sits at one of the two ends — a middle value can tie it but never beat it — so reading both ends inward always yields the next-largest square, and only the maximum has that guarantee.',
    steps: [
      'Point left at 0, right at n − 1, and a write cursor at n − 1 of a fresh output array of the same length.',
      'Compare the two ends by absolute value, |a[left]| > |a[right]| — the larger magnitude has the larger square, and a tie goes to the right end.',
      'Write that end’s square at the write cursor and step that end inward; the write cursor walks from n − 1 down to 0, one write per element.',
    ],
    mnemonic: 'The biggest square lives at an end; fill the answer back to front.',
    pitfall:
      'Filling the output forward from index 0 by taking the smaller end each time. The minimum square is not guaranteed at an end — in [-4,-1,0,3,10] it is the 0 sitting in the middle — so the forward fill writes 16 first and produces [16,1,0,9,100], which is not sorted at all.',
    edgeCases: [
      'All non-negative input is already in square order: [0,3,10] lets the right end win every comparison, and the crane copies it backwards into [0,9,100].',
      'All-negative input is effectively reversed: [-7,-3,-1] has the left end win every comparison until the ends meet, and squares to [1,9,49].',
      'Ties are harmless: [-7,-3,2,3,11] has |−3| = |3|, and whichever end the comparison breaks toward, the output is the same [4,9,9,49,121].',
      'Exactly n writes are needed (k from n − 1 down to 0, or while left <= right): a `while left < right` loop skips the last element, so [5] returns [0] instead of [25].',
    ],
    timeComplexity: 'O(n) — every write advances exactly one of the two read ends',
    spaceComplexity:
      'O(n) for the output array; writing in place would need the sort the two pointers exist to avoid',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  BINARY_SEARCH_APPLY_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireBinarySearchApplyProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book binary-search-apply problem is missing: ${id}`);
  return problem;
}
