import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical prefix-sum memory records.
 *
 * The arrays memory palace stores prefix sums as one line inside larger
 * problems, and the prep catalog only carries the generated brief ("During
 * Prefix Sum Map, preserve this rule…"). Neither states the one fact the whole
 * topic turns on: a range sum is a subtraction of two odometer readings, and
 * the reading taken before the first element is a reading like any other. These
 * records are authored here so the Scene Book has an invariant worth drawing
 * rather than a restatement of the pattern name.
 *
 * Ids are the catalog item ids; `studioItemId` carries the plugin id that "Open
 * problem" resolves when it differs from the record id.
 */
const PREFIX_SUM_SCENE_PROBLEMS = [
  {
    id: 'subarray-sum-k-core',
    family: 'running-total',
    title: 'Subarray Sum Equals K',
    invariant:
      'Every subarray [i+1..j] is the difference of two odometer readings, so counting subarrays that sum to k is counting how many earlier readings equal prefix[j] − k — and the empty prefix 0, taken before the walk starts, is one of those readings.',
    steps: [
      'Walk once carrying a running total, and before filing the current reading ask the ledger how many times prefix − k has already been recorded.',
      'Add that count, not one, to the answer: a reading that occurred twice supplies two distinct start positions for the same ending index.',
      'File the current reading last, incrementing its count, so no subarray is ever built by pairing a reading with itself.',
    ],
    mnemonic: 'Ask for prefix − k, then file prefix.',
    pitfall:
      'Starting the ledger empty instead of with {0: 1} — on [1,1,1] with k = 2 the reading 2 looks for an earlier 0, finds nothing, and the subarray [1,1] that starts at index 0 is never counted, so the answer comes back 1 instead of 2.',
    edgeCases: [
      'Negative values make the running total fall, so no sliding window is valid: [1,-1,0] with k = 0 answers 3 — [1,-1], [1,-1,0] and [0] — and a shrink-on-overflow scan cannot reach them, because dropping a negative off the left raises the window sum instead of lowering it.',
      'A single element equal to k counts: [7] with k = 7 answers 1, and it only does so because the seeded 0 is already in the ledger when the first reading arrives.',
      'A seen-set is not a ledger: [1,-1,1,-1] with k = 0 answers 4, but storing membership instead of counts answers 3, because the reading 0 occurs twice and a set pays for it once.',
      'Order inside the loop is load-bearing: file before you ask and, when k = 0, every reading matches itself, so [1,2,3] with k = 0 reports 3 empty subarrays instead of the correct 0.',
    ],
    timeComplexity: 'O(n) — one pass, one hash lookup and one hash write per element',
    spaceComplexity: 'O(n) — the ledger holds at most n + 1 distinct running totals',
    studioItemId: 'prep-prefix-sum-subarray-sum-equals-k',
  },
  {
    id: 'prep-prefix-sum-continuous-subarray-sum',
    family: 'running-total',
    title: 'Continuous Subarray Sum',
    invariant:
      'Two readings that leave the same remainder mod k bound a span the odometer crossed in a whole number of laps, so only the remainder of a reading is worth keying on and only its earliest index is worth keeping.',
    steps: [
      'Seed the map with remainder 0 at index −1, then walk reducing the running total to prefix % k after every element.',
      'When the remainder is already in the map, answer true only if the current index is at least two past the stored one — a one-cell span is not a subarray here.',
      'Otherwise store the remainder against this index, and never overwrite an entry: the earliest index gives every later match the longest span it can have.',
    ],
    mnemonic: 'File each remainder once, at its first index.',
    pitfall:
      'Overwriting the stored index whenever a remainder recurs — on [5,0,0] with k = 3 the remainder 2 is born at index 0, and refiling it at index 1 leaves the gap 2 − 1 = 1, so the valid subarray [0,0] is rejected and the answer flips to false.',
    edgeCases: [
      'Two zeros always work: [0,0] answers true for every k, because the seeded remainder 0 sits at index −1 and index 1 is two steps past it.',
      'One element is never enough: [6] with k = 6 answers false — its remainder 0 does match the seed at index −1, but that gap of 1 is a length-1 span, which the length gate rejects.',
      'Nothing has to repeat: [23,2,6,4,7] with k = 13 walks the remainders 0, 10, 12, 5, 9, 3, all distinct, so it answers false with six entries in the map.',
      'Remainders must be normalized into 0…k−1: [-4,3,3] with k = 6 answers true because −4 and 2 are the same remainder, but a language where −4 % 6 is −4 files them apart and answers false.',
    ],
    timeComplexity: 'O(n) — one pass with a single map probe and at most one insert per element',
    spaceComplexity: 'O(min(n, k)) — at most one entry per distinct remainder',
  },
  {
    id: 'prep-prefix-sum-array-manipulation',
    family: 'difference-array',
    title: 'Array Manipulation',
    invariant:
      'Each cell of the difference array holds a net change rather than a total, and its running total at index i always equals the value index i would hold if every query had been filled cell by cell.',
    steps: [
      'Keep one array of n + 2 zeros and answer each query [a,b,k] with diff[a] += k and diff[b+1] -= k — two writes, however wide the range.',
      'After all m queries, sweep left to right accumulating the running total; that sweep is what turns net changes back into values.',
      'Carry the largest running total seen during the sweep and return it, so the rebuilt row never has to be stored at all.',
    ],
    mnemonic: 'Add at a, cancel just past b, then sweep.',
    pitfall:
      'Returning max(diff) instead of the maximum of the running total — with n = 5 and the queries [1,2,100], [2,5,100], [3,4,100] the largest cell of the difference array is 100, while the sweep peaks at 200 across indices 2, 3 and 4.',
    edgeCases: [
      'A query ending at n still cancels at b + 1 = n + 1, so the array needs n + 2 slots: [2,5,100] on n = 5 writes diff[6], which never affects the answer but does index out of bounds on an n + 1 array.',
      'Overlaps simply add: with n = 8 and the queries [1,5,3], [4,8,7], [6,8,1] the peak is 10 at indices 4 and 5, where the first two ranges overlap and the third has not begun.',
      'A single-cell query is the ordinary case, not a special one: [3,3,5] writes diff[3] += 5 and diff[4] -= 5, and the sweep lifts index 3 alone.',
      'The running total overflows 32 bits long before any single k does: 10⁵ queries adding 10⁹ each reach 10¹⁴, so the accumulator must be 64-bit even though every k fits in an int.',
    ],
    timeComplexity: 'O(n + m) — two writes per query, then one sweep across n cells',
    spaceComplexity: 'O(n) — one difference array of n + 2 wide integers and nothing else',
  },
] as const satisfies readonly SceneProblem[];

type PrefixSumSceneProblemId = (typeof PREFIX_SUM_SCENE_PROBLEMS)[number]['id'];

const BY_ID = new Map<string, SceneProblem>(
  PREFIX_SUM_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

/**
 * The catalog also reaches the counting problem by its plugin id, so both names
 * resolve to the one record rather than to two copies of the same invariant.
 */
const ID_ALIASES: Readonly<Record<string, PrefixSumSceneProblemId>> = {
  'prep-prefix-sum-subarray-sum-equals-k': 'subarray-sum-k-core',
};

export function requirePrefixSumProblem(id: string): SceneProblem {
  const problem = BY_ID.get(ID_ALIASES[id] ?? id);
  if (!problem) throw new Error(`Scene Book prefix-sum problem is missing: ${id}`);
  return problem;
}
