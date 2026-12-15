import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical binary-search core memory records.
 *
 * The catalog ships these seven items with one-line recipes ("First index >=
 * key vs first index > key; gap is count") that are true but unmemorable, and
 * the array memory palace has no cards for the boundary variants at all. A
 * scene hung on a templated recipe is a strong picture wrapped around weak
 * text, so the records below are authored by hand and are the canonical source
 * for the halving window: what the closed window guarantees, which half is
 * provably dead, and where the recorded candidate lives while the window
 * shrinks around it.
 *
 * Ids are the catalog item ids; no `studioItemId` overrides are needed here
 * because "Open problem" resolves each one directly.
 */
const BINARY_SEARCH_CORE_SCENE_PROBLEMS = [
  {
    id: 'binary-search',
    family: 'halving',
    title: 'Binary search',
    invariant:
      'If the target is present at all, its index lies inside the closed window [lo, hi] — every cell outside was proved impossible by one comparison against a sorted value, so no discarded cell is ever worth a second read.',
    steps: [
      'Open the window at lo = 0, hi = n − 1 and probe mid = lo + (hi − lo) / 2, which cannot overflow the way (lo + hi) / 2 can.',
      'Compare a[mid] with the target: equal returns mid, a[mid] < target moves lo to mid + 1, a[mid] > target moves hi to mid − 1.',
      'Loop while lo <= hi; if no probe hits, the loop ends with the window empty at lo = hi + 1, and that emptiness is the −1 answer.',
    ],
    mnemonic: 'Read the middle, seal the impossible half, never look at it again.',
    pitfall:
      'Writing lo = mid instead of lo = mid + 1: on the two-cell window [1, 3] searching 3, mid is 0, a[0] = 1 < 3 sets lo back to 0, and the loop spins forever on the same probe — with mid + 1 the same window answers index 1 on the next read.',
    edgeCases: [
      'Target below everything: searching 0 in [1, 3, 4, 6, 8, 9, 11, 14, 17] drives hi down to −1 in three probes and returns −1.',
      'Target above everything: searching 20 in the same array walks lo to 9, one past the last index — lo, not hi, is the pointer that runs off the end.',
      'Duplicates: plain binary search returns whichever copy the probe happens to land on, so [8, 8, 8] answers 1; a first or last occurrence needs a bound search instead.',
      'Empty array: hi = −1 before the first test, so the condition lo <= hi is already false and the answer is −1 without a single read.',
    ],
    timeComplexity: 'O(log n) — the window falls from n to 0 in at most ⌈log₂(n + 1)⌉ probes',
    spaceComplexity: 'O(1) — two indices and a midpoint, nothing allocated',
  },
  {
    id: 'binary-search-recursive',
    family: 'halving',
    title: 'Binary search (recursive)',
    invariant:
      'Every frame owns one window and answers for that window alone: no parent does work after its child returns, so whatever the deepest frame produces is exactly what the first call hands back — if it is returned.',
    steps: [
      'Test the base case before anything else: lo > hi means the window is empty, so return −1 without computing a midpoint.',
      'Probe mid = lo + (hi − lo) / 2 and return mid the moment a[mid] equals the target.',
      'Recurse into exactly one side — search(mid + 1, hi) when a[mid] < target, search(lo, mid − 1) otherwise — and return that call’s value unchanged.',
    ],
    mnemonic: 'One frame, one window; the answer rides back up untouched.',
    pitfall:
      'Making the recursive call without returning it — `search(a, t, mid + 1, hi);` followed by a fall-through `return -1` — lets the deepest frame find 9 at index 5, pass it up through search(5, 8), and then search(0, 8) — whose call search(5, 8) has no return in front — throw it away, so an array that plainly contains the target reports −1.',
    edgeCases: [
      'Depth is the log, not the length: nine elements probe in at most four frames, with one more empty frame closing an absent search, because the recursion is single-branch and never fans out.',
      'Absent target: searching 7 in [1, 3, 4, 6, 8, 9, 11, 14, 17] recurses down to lo = 4, hi = 3, where the base case fires on an empty window and returns −1.',
      'Slicing instead of passing indices — recursing on a[mid + 1:] in Python — copies half the array per frame, turning the search into O(n) time and space, and the index it returns is relative to the slice.',
      'The ± 1 is mandatory: recursing on a window that still holds mid lets a one- or two-cell window re-create itself, so the calls repeat until the stack overflows — the recursive form of the infinite loop.',
    ],
    timeComplexity: 'O(log n) — one comparison per frame, one frame per halving',
    spaceComplexity:
      'O(log n) call frames; the array is passed by reference, and only a compiler with tail-call elimination brings it back to O(1)',
  },
  {
    id: 'imp-53-find-first-and-last-position-of-element-in-sorte',
    family: 'boundary',
    title: 'Find First and Last Position of Element in Sorted Array',
    invariant:
      'The first index whose value is >= t and the first index whose value is > t both exist for every t, present or absent, and the half-open span between them is exactly the block of copies — so its width is the count, and it is empty exactly when t is absent.',
    steps: [
      'Run a bound search that never returns early: on a[mid] >= 8 pull hi down to mid, otherwise push lo to mid + 1, and stop at the first index that is not smaller.',
      'If that index is n or holds something other than 8, return [−1, −1] at once; otherwise run the same search over [0, n) with the test a[mid] > 8 to find the first index strictly greater.',
      'Report [lower, upper − 1]: every copy sits between the two chalk lines, and the last one is just left of the upper line.',
    ],
    mnemonic: 'First not-smaller, first greater; the gap between the chalk lines is the block.',
    pitfall:
      'Returning [lower, upper] instead of [lower, upper − 1]: on [5, 7, 7, 8, 8, 10] with target 8 the bounds are 3 and 5, so the answer reads [3, 5] and its second index points at 10 — a value that is not the target at all.',
    edgeCases: [
      'Absent target 6: the lower bound lands on index 1, which holds 7, so the answer is [−1, −1] before any second search — a bound is a position, never a promise that the value is there.',
      'Target past the end (11 in the same array): the lower bound runs to n = 6, a legal bound but an illegal index, so test lower == n before reading a[lower].',
      'Every element equal ([8, 8, 8, 8]): the bounds are 0 and 4 and the answer is [0, 3] in O(log n) — a block the size of the array costs no extra probes.',
      'A single copy ([5, 8, 10] with target 8): the bounds are 1 and 2, first equals last, and the answer is [1, 1].',
    ],
    timeComplexity: 'O(log n) — two independent bound searches of about log₂ n probes each',
    spaceComplexity: 'O(1) — the two bounds and nothing else',
  },
  {
    id: 'imp-48-find-smallest-letter-greater-than-target',
    family: 'boundary',
    title: 'Find Smallest Letter Greater Than Target',
    invariant:
      'The recorded index always names the smallest letter strictly greater than the target found so far, and the surviving window holds every letter that could still beat it — so an empty window with no record means no letter is greater and the list is read as a circle.',
    steps: [
      'Compare letters[mid] with the target using strict >, so a letter equal to the target counts as too small.',
      'On letters[mid] > target record mid and pull hi to mid − 1 to hunt for a smaller winner; otherwise push lo to mid + 1.',
      'Return letters[record] when a record was written, and letters[0] when none was — the wrap is a branch, not an afterthought.',
    ],
    mnemonic: 'Strictly greater, write it down, keep going left; nothing found wraps to the front.',
    pitfall:
      'Testing letters[mid] >= target: with [c, f, j] and target c the probe reads f, records index 1 and drops hi to 0, where c >= c overwrites the record with index 0, so the answer comes back c — the target itself — instead of f.',
    edgeCases: [
      'Target before everything (a): every letter qualifies, the record slides left to index 0, and the answer is c.',
      'Target at or past the last letter (j, or z): no letter is greater, no record is ever written, and the wrap returns letters[0] = c.',
      'Repeated letters ([c, c, f] with target c): strict > steps over both copies as a block and answers f.',
      'A target missing from the list needs no special case: d with [c, f, j] records f at the first probe, then c ≤ d moves lo past index 0, and the answer is f.',
    ],
    timeComplexity: 'O(log n) — one bound search over the letters',
    spaceComplexity: 'O(1) — one recorded index',
  },
  {
    id: 'imp-50-find-right-interval',
    family: 'boundary',
    title: 'Find Right Interval',
    invariant:
      'Starts are unique, so once they are sorted the right interval of a span is the single first start that is not smaller than that span’s end — and the sorted position is only a lookup slot, so the answer must be the original index riding beside it.',
    steps: [
      'Pair every start with its original index and sort the pairs by start; the ends stay exactly where they were.',
      'For each interval, binary-search the sorted starts for the last one still below its end: on starts[mid] < end record mid and push lo = mid + 1, otherwise pull hi to mid − 1.',
      'The right interval starts one slot after the record (slot 0 when nothing was recorded): answer with that slot’s original index, or −1 when the record is the last slot.',
    ],
    mnemonic: 'Sort the starts, carry the tickets; the first start at or after the end wins.',
    pitfall:
      'Answering with the sorted slot instead of the stored original index: on [[3, 4], [2, 3], [1, 2]] the starts sort to 1, 2, 3, so [2, 3] finds its match in slot 2 and the output prints [−1, 2, 1] where the truth is [−1, 0, 1].',
    edgeCases: [
      'Touching spans match: [1, 2] takes [2, 3] because the test is >= and not >, so an end equal to a start is a hit.',
      'No start reaches the end: [3, 4] in [[3, 4], [2, 3], [1, 2]] ends past every start, lo walks off the sorted list, and its answer is −1.',
      'Equal ends are fine even though equal starts are not: two intervals ending at 4 bound-search to the same slot and report the same original index.',
      'A single interval ([[1, 2]]) answers [−1]: its own start 1 is below its own end 2, so the one candidate fails the >= test.',
    ],
    timeComplexity: 'O(n log n) — one sort of the starts, then n bound searches',
    spaceComplexity: 'O(n) — the sorted (start, original index) pairs',
  },
  {
    id: 'imp-51-missing-number-in-arithmetic-progression',
    family: 'boundary',
    title: 'Missing Number in Arithmetic Progression',
    invariant:
      'One term removed from an n + 1 term progression leaves the ends untouched, so d = (last − first) / n is still exact, and a[i] equals first + i·d on every index before the gap and, when d ≠ 0, on none after it — false, false, …, true, a boundary and never a scatter.',
    steps: [
      'Recover d from the ends, d = (a[n − 1] − a[0]) / n, counting the missing term in n rather than trusting a[1] − a[0].',
      'Bound-search the first index where a[mid] != a[0] + mid·d: a match means the gap is further right so lo = mid + 1, a mismatch means the gap is at or left of mid so hi = mid − 1; when the window empties, lo is the first mismatching index.',
      'Return a[0] + lo·d — the value the ladder reserved for the index the search stopped on.',
    ],
    mnemonic: 'Take the difference from the ends, then find where the ladder first slips.',
    pitfall:
      'Taking d = a[1] − a[0] when the gap sits in the first pair: [15, 13, 12] gives d = −2, the ladder becomes 15, 13, 11, 9, the first mismatch lands at index 2, and the answer prints 11 instead of 14.',
    edgeCases: [
      'Gap right after the start ([5, 9, 11, 13], d = 2): the first probe (index 1) already mismatches, hi drops to 0, index 0 matches, lo stops at 1, and the answer is 7.',
      'Descending progressions need no special case: [15, 13, 12] has d = −1, the ladder is 15, 14, 13, 12, and the first mismatch at index 1 gives 15 + 1·(−1) = 14.',
      'd = 0 ([4, 4, 4]): nothing ever mismatches, lo runs past the last index to 3, and a[0] + 3·0 is still 4 — a flat progression needs no special case.',
      'The guarantee that the first and last terms are present is what makes d recoverable at all; drop it and no formula on the array can distinguish a missing end from a shorter progression.',
    ],
    timeComplexity: 'O(log n) — one bound search on the mismatch flag',
    spaceComplexity: 'O(1) — d and the two bounds',
  },
  {
    id: 'imp-52-missing-number',
    family: 'boundary',
    title: 'Missing Number',
    invariant:
      'After the first k values are subtracted from n(n + 1)/2, the running total equals the missing number plus the values not yet read — so once every value is gone, only the missing number is left.',
    steps: [
      'Start the total at n(n + 1)/2, the sum of all n + 1 numbers 0…n, held in a 64-bit integer.',
      'Walk the array once and subtract every value from the total; the order of the values never matters, so nothing is sorted.',
      'Return what is left — each present number removed its own share, so the remainder is the one number that never arrived.',
    ],
    mnemonic: 'Whole total minus the parts is the part that never came.',
    pitfall:
      'Totaling 0…n − 1 because the array has n cells: n(n − 1)/2 turns [3, 0, 1] into 3 − 4 = −1 instead of 2 — the range 0…n holds n + 1 numbers.',
    edgeCases: [
      'Missing at the end ([0, 1]): the total 3 minus 1 leaves 2 — n itself can be the answer.',
      'Missing at the front ([1]): the total 1 minus 1 leaves 0, a real answer rather than a failure value.',
      'Order is irrelevant: [9, 6, 4, 2, 3, 5, 7, 0, 1] leaves 45 − 37 = 8 without any sorting.',
      'The XOR fold (seed n, then fold in i ^ nums[i]) reaches the same answer in the same single pass without building a large total.',
    ],
    timeComplexity: 'O(n) — one pass subtracting each value',
    spaceComplexity: 'O(1) — a single running total',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  BINARY_SEARCH_CORE_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireBinarySearchCoreProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book binary search problem is missing: ${id}`);
  return problem;
}
