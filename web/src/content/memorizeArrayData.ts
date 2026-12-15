import { UNSORTED_TWO_SUM_MEMORY } from '@/content/unsortedTwoSumMemory';
import { hasOwn } from '@/lib/runtime/hasOwn';

export const ARRAY_MEMORY_FAMILY_IDS = [
  'lookup-gate',
  'in-place-workshop',
  'windows-train',
  'greedy-station',
  'product-forge',
  'waterworks',
  'anomaly-lab',
  'sorting-observatory',
] as const;

export type ArrayMemoryFamilyId = (typeof ARRAY_MEMORY_FAMILY_IDS)[number];

export type ArrayMemoryFamily = {
  id: ArrayMemoryFamilyId;
  title: string;
  shortTitle: string;
  description: string;
  mnemonic: string;
  storyLocation: string;
};

type ArrayMemoryLandmark = {
  selfTestPrompt: string;
  encodingItems: readonly { object: string; concept: string }[];
  mechanismCast: readonly { name: string; job: string }[];
  mechanismSketch: string;
  pitfallMonster: { name: string; detail: string };
  edgeCaseDoors: readonly { name: string; detail: string }[];
  contrastProp: string;
  quiz: readonly { prompt: string; answer: string }[];
};

export const ARRAY_MEMORY_FAMILIES = [
  {
    id: 'lookup-gate',
    title: 'Lookup Gate',
    shortTitle: 'Lookup',
    description: 'Choose hash lookup or ordered pointers from the input guarantee.',
    mnemonic: 'U-S-I: Unsorted stores, Sorted squeezes, Intersection synchronizes.',
    storyLocation: 'The eastern gate of Array City',
  },
  {
    id: 'in-place-workshop',
    title: 'In-place Workshop',
    shortTitle: 'In place',
    description: 'Transform an array by protecting the unread region and the write boundary.',
    mnemonic: 'M-M-R-R-N: Merge, Move, Remove, Reverse, Rotate, Next.',
    storyLocation: 'A workshop whose benches are the array itself',
  },
  {
    id: 'windows-train',
    title: 'Windows Train',
    shortTitle: 'Windows',
    description: 'Maintain a contiguous range instead of recomputing it.',
    mnemonic: 'Seed, Slide, Shrink: build fixed windows, then contract invalid variable ones.',
    storyLocation: 'A glass train circling Array City',
  },
  {
    id: 'greedy-station',
    title: 'Greedy Station',
    shortTitle: 'Greedy',
    description: 'Keep only the best state needed to make the next safe local decision.',
    mnemonic: 'Price, Reach, Vote, Cooldown: one decisive state per platform.',
    storyLocation: 'The central station with four departure platforms',
  },
  {
    id: 'product-forge',
    title: 'Product Forge',
    shortTitle: 'Products',
    description: 'Remember both directions or both signs when multiplication hides information.',
    mnemonic: 'Around uses prefix/suffix; Along uses min/max.',
    storyLocation: 'A forge with two multiplying furnaces',
  },
  {
    id: 'waterworks',
    title: 'Waterworks',
    shortTitle: 'Water',
    description: 'Match the geometry to the limiting boundary: ends, walls, or bars.',
    mnemonic: 'C-R-H: Container closes, Rain remembers walls, Histogram holds a stack.',
    storyLocation: 'The canal, reservoir, and skyline district',
  },
  {
    id: 'anomaly-lab',
    title: 'Anomaly Lab',
    shortTitle: 'Anomalies',
    description: 'Exploit value-as-index structure without sorting or extra storage.',
    mnemonic: 'Pair anomaly: XOR splits two suspects; single duplicate: tortoise meets hare.',
    storyLocation: 'A forensic laboratory with numbered specimen doors',
  },
  {
    id: 'sorting-observatory',
    title: 'Sorting Observatory',
    shortTitle: 'Sorting',
    description: 'Name the growing sorted region or structural invariant before coding.',
    mnemonic: 'B-S-I-M-Q-H: Bubble, Select, Insert, Merge, Quick, Heap.',
    storyLocation: 'A six-dome observatory above Array City',
  },
] as const satisfies readonly ArrayMemoryFamily[];

export const ARRAY_MEMORY_PROBLEM_IDS = [
  'prep-arrays-two-sum',
  'two-sum-sorted',
  'prep-arrays-find-intersection-of-two-sorted',
  'prep-arrays-merge-two-sorted-arrays',
  'prep-arrays-move-all-zeros-to-end',
  'prep-arrays-remove-duplicates-in-place',
  'prep-arrays-reverse-array',
  'prep-arrays-rotate-array',
  'prep-arrays-next-permutation',
  'prep-arrays-max-sum-of-subarray-size-k',
  'max-subarray-sum-k',
  'longest-substring',
  'prep-arrays-max-profit-selling-stocks',
  'prep-arrays-jump-game',
  'prep-arrays-find-majority-element',
  'prep-arrays-task-scheduler',
  'prep-arrays-self-exclude-product',
  'prep-arrays-max-product-of-subarray',
  'prep-arrays-trap-most-water',
  'prep-arrays-trap-rain-water',
  'prep-arrays-max-rectangle-in-histogram',
  'prep-arrays-find-duplicate-and-missing',
  'prep-arrays-find-duplicate-number',
  'bubble-sort',
  'selection-sort',
  'insertion-sort',
  'merge-sort',
  'quick-sort',
  'heap-sort',
] as const;

export type ArrayMemoryProblemId = (typeof ARRAY_MEMORY_PROBLEM_IDS)[number];

export type ArrayMemoryProblem = {
  id: ArrayMemoryProblemId;
  family: ArrayMemoryFamilyId;
  title: string;
  recognitionCue: string;
  invariant: string;
  steps: readonly string[];
  mnemonic: string;
  storyBeat: string;
  storyEncoding: string;
  transition: string;
  timeComplexity: string;
  spaceComplexity: string;
  edgeCases: readonly string[];
  pitfall: string;
  /** One-line real use. Present only where authored (Sorting first). */
  applications?: string;
  contrastIds: readonly ArrayMemoryProblemId[];
  landmark?: ArrayMemoryLandmark;
};

export const ARRAY_MEMORY_PROBLEMS = [
  UNSORTED_TWO_SUM_MEMORY,
  {
    id: 'two-sum-sorted',
    family: 'lookup-gate',
    title: 'Sorted Two Sum',
    recognitionCue:
      'Given an array sorted in non-decreasing order and a target, return the 1-based positions [i, j] (i < j) of the two values that sum to it, or null if none — sorted order plus a pair sum signals opposing pointers.',
    invariant:
      'Any pair that uses an index outside [left, right] has already been ruled out, so if a pair exists it lies inside the window.',
    steps: [
      'Place left at the first value and right at the last.',
      'While left < right, compare their sum with the target; on a match return [left + 1, right + 1].',
      'Move left rightward when the sum is too small, right leftward when too large; return null once they meet.',
    ],
    mnemonic: 'Small sum lifts the left; large sum lowers the right.',
    storyBeat:
      'Two gatekeepers stand at opposite ends of sorted rails and squeeze toward the target bell.',
    storyEncoding:
      'The rail order makes each inward move eliminate an entire class of impossible pairs.',
    transition:
      'The rails split into two sorted arrival lines that must reveal their shared passengers.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      'Equal values at two positions can pair: [1, 3, 3, 7] with target 6 → [2, 3].',
      'No pair sums to the target → the pointers meet and the answer is null.',
      'Positions are 1-based: [2, 7, 11, 15] with target 9 → [1, 2], not [0, 1].',
    ],
    pitfall:
      'Looping while left <= right lets one value pair with itself: [1, 2, 3, 4] with target 2 returns [1, 1] instead of null.',
    contrastIds: ['prep-arrays-two-sum'],
  },
  {
    id: 'prep-arrays-find-intersection-of-two-sorted',
    family: 'lookup-gate',
    title: 'Intersection of Two Sorted Arrays',
    recognitionCue:
      'Given two ascending arrays, return the values they share in ascending order, each kept as many times as both arrays hold it — two sorted inputs signal one synchronized two-pointer scan.',
    invariant:
      'All elements before either pointer have been fully compared and cannot affect future matches.',
    steps: [
      'Start one pointer at the beginning of each array.',
      'Record a match and advance both pointers; otherwise advance the pointer at the smaller value.',
      'Stop as soon as either array runs out; one copy per equal pair keeps a repeated value min(count in a, count in b) times.',
    ],
    mnemonic: 'Match together; smaller moves alone.',
    storyBeat:
      'At twin turnstiles, only passengers with matching badges step through the shared gate.',
    storyEncoding:
      'Each turnstile is a pointer; advancing the smaller badge safely discards a value that can never catch up.',
    transition: 'The matched passengers carry spare crates into the neighboring in-place workshop.',
    timeComplexity: 'O(n + m)',
    spaceComplexity: 'O(1) auxiliary, excluding output',
    edgeCases: [
      'Repeats count: [1,2,2,4] ∩ [2,2,3] → [2,2], one copy per equal pair.',
      'No shared value: [1,3,5,7] ∩ [2,4,6,8] → [] once either side runs out.',
    ],
    pitfall:
      'Advancing both pointers after a mismatch skips valid matches: [1,2,4,5,6] ∩ [2,3,5,7] returns [] instead of [2,5].',
    contrastIds: ['prep-arrays-merge-two-sorted-arrays'],
  },
  {
    id: 'prep-arrays-merge-two-sorted-arrays',
    family: 'in-place-workshop',
    title: 'Merge Two Sorted Arrays',
    recognitionCue:
      'Given sorted array a holding m values plus n empty trailing slots and sorted array b holding n values, merge b into a in place so all m + n values end sorted — spare room at the back signals filling from the end.',
    invariant:
      'Every slot after the write index already holds its final value: the largest values overall, in sorted order.',
    steps: [
      'Point to the last real value in each input and the final capacity slot.',
      'Write the larger pointed value into the write slot and move that source pointer.',
      'Loop while b still has values; once a runs out every write takes from b, and leftover a values are already in place.',
    ],
    mnemonic: 'Fill the spare room from the back.',
    storyBeat: 'A crane fills the workshop’s empty rear shelves with the largest crate available.',
    storyEncoding:
      'Working backward protects unread values in the first array from being overwritten.',
    transition:
      'When the shelves are full, a conveyor starts pushing every zero-colored crate to the far wall.',
    timeComplexity: 'O(n + m)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      'm = 0: [_] + [1] → [1]; every write comes from b.',
      'n = 0: [1] + [] → [1]; the loop never runs.',
      '[4,5,6,_,_] + [1,2] → [1,2,4,5,6]; a empties first, so b fills the front.',
    ],
    pitfall:
      'Merging in place from the front overwrites unread values of a: [1,2,3,_,_,_] + [2,5,6] becomes [1,2,2,2,5,6].',
    contrastIds: ['prep-arrays-find-intersection-of-two-sorted'],
  },
  {
    id: 'prep-arrays-move-all-zeros-to-end',
    family: 'in-place-workshop',
    title: 'Move Zeroes',
    recognitionCue:
      'Given an integer array, move every 0 to the end in place while the non-zero values keep their original order — a stable in-place partition signals a read pointer and a write pointer.',
    invariant: 'Everything before write is the stable sequence of nonzero values seen so far.',
    steps: [
      'Scan every value with read; when it is non-zero, copy it to nums[write].',
      'Advance write only after placing a non-zero, so zeros never claim a seat.',
      'After the scan, overwrite every slot from write to the end with 0.',
    ],
    mnemonic: 'Read explores; write marks the next useful seat.',
    storyBeat: 'A foreman moves every solid crate forward while empty zero-crates drift behind.',
    storyEncoding:
      'The read pointer inspects every crate; the write pointer preserves stable nonzero order.',
    transition:
      'The cleared conveyor reaches a quality desk that stamps only the first copy of each sorted label.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      '[0,0,0] → [0,0,0]: write stays at 0 and the fill rewrites every slot.',
      '[1,2] → [1,2]: each value is copied onto itself and nothing is filled.',
      'Negatives are non-zero: [0,-1,2,0,-3] → [-1,2,-3,0,0].',
    ],
    pitfall:
      'Skipping the final zero-fill leaves stale copies behind: [0,1,0,3,12] would end as [1,3,12,3,12].',
    contrastIds: ['prep-arrays-remove-duplicates-in-place'],
  },
  {
    id: 'prep-arrays-remove-duplicates-in-place',
    family: 'in-place-workshop',
    title: 'Remove Duplicates in Place',
    recognitionCue:
      'Given an integer array sorted in non-decreasing order, remove the duplicates in place so each distinct value appears once at the front in order, and return that count k — sorted order puts every copy right after its twin.',
    invariant: 'Indices [0, write) contain exactly one copy of every distinct value encountered.',
    steps: [
      'Handle the empty array, then set write to one.',
      'Scan i from index 1 and compare nums[i] with nums[i-1]; in a sorted array a copy always sits right after its twin.',
      'Copy a new distinct value to write and increment write; return write.',
    ],
    mnemonic: 'Sorted neighbors expose copies; write only change.',
    storyBeat: 'A stamp clerk keeps one crate whenever the printed label changes.',
    storyEncoding: 'Sorted adjacency makes the last kept value sufficient to detect duplicates.',
    transition: 'The stamped row rolls onto a reversible workbench with hands at both ends.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      '[4,4,4,4] → 1: only nums[0] is kept and nothing is written.',
      '[1,2,3] → 3: every value is new, so each write copies a value onto itself.',
      '[7] → 1: write starts at 1 and the scan never runs; the empty-array guard is only a safety net.',
    ],
    pitfall:
      'Comparing nums[i] with nums[write] instead of the last kept nums[write-1]: on [-3,-1,-1,0,5] the first -1 is compared with itself, so it is dropped and 3 comes back instead of 4.',
    contrastIds: ['prep-arrays-move-all-zeros-to-end'],
  },
  {
    id: 'prep-arrays-reverse-array',
    family: 'in-place-workshop',
    title: 'Reverse Array',
    recognitionCue:
      'Given an integer array, reverse its order in place with O(1) extra space and return nothing — the first and last values trade places, then the next pair inward, and so on.',
    invariant: 'Values outside [left, right] are already in their final mirrored positions.',
    steps: [
      'Place pointers at the two ends.',
      'Swap their values.',
      'Move both pointers inward until they meet or cross.',
    ],
    mnemonic: 'Swap the mirrors, then close the frame.',
    storyBeat: 'Two mechanic gloves mirror-swap crates from the ends of a long bench.',
    storyEncoding: 'Each swap finalizes two symmetric positions, shrinking the unfinished middle.',
    transition: 'The reversible bench locks onto a turntable marked with a rotation count k.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      '[5] → [5]: left and right start on the same seat, so no swap happens.',
      'Odd length: [1,2,3,4,5] → [5,4,3,2,1]; the pointers meet on the 3, which never moves.',
      'Even length: [7,3,9,2] → [2,9,3,7]; the pointers cross right after swapping the middle pair.',
    ],
    pitfall:
      'Running the swap loop over every index (i < n) instead of stopping when i meets j swaps each pair twice, so [1,2,3,4,5] comes back unchanged.',
    contrastIds: ['prep-arrays-rotate-array', 'prep-arrays-next-permutation'],
  },
  {
    id: 'prep-arrays-rotate-array',
    family: 'in-place-workshop',
    title: 'Rotate Array',
    recognitionCue:
      'Given an integer array and k ≥ 0, rotate it right by k steps in place (the last k values move to the front, in order) with O(1) extra space — k may exceed n, so only k % n matters.',
    invariant:
      'After the full flip, [0, k) holds exactly the original last k values and [k, n) the first n − k; the two block flips only fix the order inside each block.',
    steps: [
      'Return early for an empty array, then normalize k with k %= n.',
      'Reverse the entire array.',
      'Reverse [0, k) and then [k, n).',
    ],
    mnemonic: 'All, head, tail: three reversals make a rotation.',
    storyBeat:
      'The whole workbench flips, then its k-seat head and remaining tail flip separately.',
    storyEncoding:
      'The first reversal moves the wrapped block forward; the next two restore both blocks.',
    transition:
      'The rotating table stops at a staircase of labels seeking its next lexicographic arrangement.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      '[10,20,30,40,50], k = 7 → 7 % 5 = 2 → [40,50,10,20,30].',
      'k = 0 or any multiple of n leaves the array unchanged: the tail flip undoes the full flip.',
      'A single value stays put for every k, since k % 1 = 0.',
    ],
    pitfall:
      'Skipping k %= n: when k > n, reverse(0, k − 1) runs past the end of the array ([10,20,30,40,50] with k = 7 crashes instead of giving [40,50,10,20,30]).',
    contrastIds: ['prep-arrays-reverse-array', 'prep-arrays-next-permutation'],
  },
  {
    id: 'prep-arrays-next-permutation',
    family: 'in-place-workshop',
    title: 'Next Permutation',
    recognitionCue:
      'Given an integer array, rearrange it in place into the next lexicographically greater permutation, or ascending order if it is already the largest — only the value at the rightmost rise and the tail after it change.',
    invariant:
      'The suffix after the pivot is nonincreasing and therefore the largest arrangement of those values.',
    steps: [
      'Scan from the right to find the first pivot with nums[pivot] < nums[pivot + 1].',
      'If a pivot exists, swap it with the rightmost value greater than it.',
      'Reverse the suffix after the pivot (the whole array when there is none) to make it the smallest possible continuation.',
    ],
    mnemonic: 'Pivot, successor, reverse the suffix.',
    storyBeat:
      'A staircase inspector finds the first ascent from the right, raises it minimally, then straightens the tail.',
    storyEncoding:
      'The pivot is where a larger permutation becomes possible; the rightmost successor is the smallest raise.',
    transition: 'The straightened staircase becomes the boarding ramp for the glass Windows Train.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      '[3,2,1] → [1,2,3]: no pivot exists, so the whole array is reversed (wrap to the smallest).',
      '[1,2,2,1] → [2,1,1,2]: the successor must be strictly greater than the pivot, so the equal 1 is skipped.',
      '[1,3,2] → [2,1,3]: swap with the rightmost larger value (2), not the neighbour 3.',
    ],
    pitfall:
      'Testing nums[i] > nums[i+1] instead of >= stops the pivot scan on equal neighbours: on [1,2,2,1] it picks a 2, nothing beats it, and the successor scan runs off the array.',
    contrastIds: ['prep-arrays-reverse-array', 'prep-arrays-rotate-array'],
  },
  {
    id: 'prep-arrays-max-sum-of-subarray-size-k',
    family: 'windows-train',
    title: 'Maximum Sum of Subarray Size K',
    recognitionCue:
      'Given an array and a length k, return the largest sum of any k consecutive elements — a fixed-length contiguous range signals a window that adds one value and drops one per slide.',
    invariant: 'windowSum equals the sum of exactly the current k-element window.',
    steps: [
      'Validate k, then sum the first k values.',
      'Slide one position by adding the entering value and subtracting the leaving value.',
      'Update the maximum after every complete window.',
    ],
    mnemonic: 'Seed once; add right, subtract left.',
    storyBeat: 'The first train car holds exactly k glowing parcels and a meter reads their total.',
    storyEncoding:
      'A fixed-size car replaces one departing parcel with one entering parcel, so the sum updates in O(1).',
    transition: 'A second k-seat car arrives to rehearse the same invariant without recomputation.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      'k = 1 asks for the maximum element.',
      'k = n leaves one window, so the seed is the answer: [-4,2,-3] with k = 3 → -5.',
      'The best window can be the last one: [-3,-1,-5,-2,-4,-1,-1] with k = 3 → -6.',
    ],
    pitfall:
      'Initializing best to 0 fails when every window sum is negative: [-3,-1,-5,-2,-4,-1,-1] with k = 3 would return 0 instead of -6.',
    contrastIds: ['max-subarray-sum-k', 'longest-substring'],
  },
  {
    id: 'max-subarray-sum-k',
    family: 'windows-train',
    title: 'Max Subarray Sum (Size K)',
    recognitionCue:
      'Given an integer array values and a window size k (1 ≤ k ≤ n), return the largest sum of any k consecutive elements — a fixed-length contiguous window signals a running window total.',
    invariant:
      'After each slide, the running total equals the sum of exactly the k values ending at right, and best is the largest such total seen so far.',
    steps: [
      'Build the first complete window and use its sum as the baseline answer.',
      'For each next index right, add values[right] and subtract values[right - k].',
      'Keep the larger of the baseline and every updated window sum.',
    ],
    mnemonic: 'Enter one, exit one, compare one.',
    storyBeat: 'In the next car, a conductor chants “enter, exit, compare” at every station.',
    storyEncoding:
      'The repeated drill reinforces that a fixed window changes by exactly two boundary values.',
    transition:
      'The fixed car unlocks into an accordion car that shrinks whenever a passenger repeats.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      'All negative: [-4, -2, -7, -1, -3] with k = 2 → −4, so seed best from the first window, not 0.',
      'k = n: the only window is the whole array, so return its total without sliding.',
      'k = 1: the answer is simply the largest single value.',
    ],
    pitfall: 'Re-summing every window turns a linear scan into O(nk).',
    contrastIds: ['prep-arrays-max-sum-of-subarray-size-k', 'longest-substring'],
  },
  {
    id: 'longest-substring',
    family: 'windows-train',
    title: 'Longest Substring Without Repeating Characters',
    recognitionCue:
      'Given a string s, return the length of its longest substring with no repeated character — a contiguous range that must stay duplicate-free signals a variable window with last-seen jumps.',
    invariant: 'The active window [left, right] contains no duplicate character.',
    steps: [
      'Advance right; if s[right] was last seen at an index ≥ left, jump left to that index + 1.',
      'Only then store right as the last-seen index of s[right].',
      'Record right − left + 1 as the best length when it is larger.',
    ],
    mnemonic: 'Repeat inside? Jump left beyond its last seat.',
    storyBeat:
      'An accordion train car stretches until a duplicate passenger badge forces its left wall forward.',
    storyEncoding: 'Last-seen indices let the wall jump directly while never moving backward.',
    transition:
      'The train stops at Greedy Station, where a ticker displays the cheapest price seen so far.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(min(n, |Σ|)) for the last-seen map',
    edgeCases: [
      'The empty string has answer 0.',
      '"abba" → 2: the last a was seen before left, so left must not move back.',
      'All one character ("bbbbb") → 1.',
    ],
    pitfall:
      'Jumping left to previous + 1 without checking previous ≥ left drags the wall backward: "abba" returns 3 instead of 2.',
    contrastIds: ['prep-arrays-max-sum-of-subarray-size-k', 'max-subarray-sum-k'],
  },
  {
    id: 'prep-arrays-max-profit-selling-stocks',
    family: 'greedy-station',
    title: 'Best Time to Buy and Sell Stock',
    recognitionCue:
      'Given daily prices, return the largest profit from buying on one day and selling on a later day, or 0 if no sale gains — one ordered buy-then-sell pair signals a running minimum.',
    invariant:
      'minPrice is the cheapest value before or at today, and best is the largest legal profit seen.',
    steps: [
      'Start minPrice at +∞ and best at 0.',
      'For each price, lower minPrice when today is cheaper than every earlier day.',
      'Set best = max(best, price − minPrice); a same-day pair adds only 0, so either update order is safe.',
    ],
    mnemonic: 'Cheapest past, best spread.',
    storyBeat:
      'A traveler watches a price board while clutching the cheapest ticket offered so far.',
    storyEncoding:
      'The cheapest earlier ticket is the only buy state needed to evaluate every possible sale day.',
    transition:
      'The traveler uses the profit to board a platform whose signs show maximum reachable distance.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      '[7,6,4,3,1] → 0: prices only fall, so no sale beats its buy.',
      '[5] → 0: a single day has no later day to sell on.',
      '[3,8,1,2] → 5: a later, lower price does not erase the earlier 3 → 8 gain.',
    ],
    pitfall:
      'Taking max(prices) − min(prices) ignores order: on [7,6,4,3,1] it gives 6, but the low comes after the high, so the answer is 0.',
    contrastIds: ['prep-arrays-jump-game'],
  },
  {
    id: 'prep-arrays-jump-game',
    family: 'greedy-station',
    title: 'Jump Game',
    recognitionCue:
      'Given nums where nums[i] is the longest jump allowed from index i, return whether index 0 can reach the last index — yes/no reachability over forward jumps signals one greedy farthest-reach scan.',
    invariant: 'Every index at or before reach is reachable from index 0.',
    steps: [
      'Start with reach = 0.',
      'Scan index i only while i ≤ reach (and i < n).',
      'Raise reach to i + nums[i] when that is larger; after the scan, return reach ≥ n − 1.',
    ],
    mnemonic: 'If you can stand here, extend the frontier.',
    storyBeat: 'A platform painter extends a bright reachable stripe as far as each tile permits.',
    storyEncoding:
      'The painted prefix is the reachable invariant; stepping beyond its edge proves failure.',
    transition: 'At the stripe’s end, a noisy crowd begins voting for a single majority conductor.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      '[0] → true: the start is already the last index.',
      '[3,2,1,0,4] → false: every jump stops by index 3, whose 0 leaves reach stuck at 3.',
      '[2,3,0,1,4] → true: the full jump lands on a 0, but the hop to index 1 reaches 4.',
    ],
    pitfall:
      'Dropping the i ≤ reach guard lets unreachable tiles extend reach: on [3,2,1,0,4] index 4 pushes it to 8 and wrongly returns true.',
    contrastIds: ['prep-arrays-max-profit-selling-stocks'],
  },
  {
    id: 'prep-arrays-find-majority-element',
    family: 'greedy-station',
    title: 'Majority Element',
    recognitionCue:
      'Given an array in which one value occurs more than n/2 times, return that value — a guaranteed more-than-half count signals Boyer–Moore voting with one candidate and one counter.',
    invariant:
      'The processed prefix splits into pairs of different values plus count unpaired copies of the candidate.',
    steps: [
      'When the count is zero, adopt the current value as candidate.',
      'Increment for the candidate and decrement for a different value.',
      'After the single pass, return the candidate: a value holding more than half the votes can never be fully cancelled.',
    ],
    mnemonic: 'Opposites cancel; a true majority survives.',
    storyBeat:
      'Pairs of opposing voters leave Greedy Station until one candidate’s supporters remain.',
    storyEncoding:
      'Boyer–Moore cancellation preserves a value occurring more than n/2 despite discarding pairs.',
    transition: 'The winning conductor arranges repeated departures around a giant cooling clock.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      'n = 1: [7] → 7; the lone value is adopted and never cancelled.',
      'A late winner: [1,1,5,5,2,5,5,5,3] → 5 after the candidate changes 1 → 2 → 5.',
      'Without the guarantee the survivor can be wrong: [1,2,3] leaves 3, so a counting pass would be needed.',
    ],
    pitfall:
      'Never re-adopting a candidate when the count returns to 0 keeps a cancelled leader: [1,1,5,5,2,5,5,5,3] would return 1 instead of 5.',
    contrastIds: ['prep-arrays-task-scheduler'],
  },
  {
    id: 'prep-arrays-task-scheduler',
    family: 'greedy-station',
    title: 'Task Scheduler',
    recognitionCue:
      'Given task letters and a cooldown n, return the fewest CPU intervals (idle ones included) that run every task with at least n other intervals between two runs of the same letter — the busiest letter sets the frame.',
    invariant:
      'The most frequent task creates the minimum frame, and equally frequent leaders occupy its final row.',
    steps: [
      'Count task frequencies and find maximum frequency fmax.',
      'Count how many task letters have frequency fmax; call it maxCount.',
      'Return max(task count, (fmax - 1) × (cooldown + 1) + maxCount).',
    ],
    mnemonic: 'Build the frame from the busiest task; others fill its gaps.',
    storyBeat:
      'A station clock separates copies of the busiest train while other trains fill the waiting slots.',
    storyEncoding:
      'The most frequent tasks define the frame’s rows; the last row needs only the tied leaders.',
    transition: 'Heat from the cooling clock flows into Product Forge’s two furnaces.',
    timeComplexity: 'O(len(tasks))',
    spaceComplexity: 'O(1)',
    edgeCases: [
      'A,A,A,B,B,B,C,C,D,D with n = 2: the frame is 8 but there are 10 tasks, so the answer is 10 with no idle slot.',
      'n = 0: nothing ever waits, so the answer is the task count (A,A,B → 3).',
      'A single task letter repeated f times needs (f − 1)·(n + 1) + 1 intervals (A,A,A with n = 2 → 7).',
    ],
    pitfall:
      'Adding 1 for the last row instead of the number of letters tied at fmax: A,A,A,B,B,B with n = 2 gives 7 instead of 8.',
    contrastIds: ['prep-arrays-find-majority-element'],
  },
  {
    id: 'prep-arrays-self-exclude-product',
    family: 'product-forge',
    title: 'Product of Array Except Self',
    recognitionCue:
      'Given an integer array nums, return an array whose i-th value is the product of every element except nums[i], in O(n) time without division — each answer is (product to its left) × (product to its right).',
    invariant:
      'After the forward pass out[i] is the product strictly left of i; in the backward pass, suffix is the product strictly right of i when out[i] is multiplied.',
    steps: [
      'Forward pass: set out[0] = 1, then out[i] = out[i−1] × nums[i−1], so out[i] is the product of everything left of i.',
      'Backward pass: start suffix = 1 and walk i from n−1 down to 0, doing out[i] *= suffix before suffix *= nums[i].',
      'Return out: every slot now holds (product left of i) × (product right of i), and nums[i] never enters its own slot.',
    ],
    mnemonic: 'Write left-before; multiply right-after.',
    storyBeat:
      'At the Product Forge, Twin Furnace Goats run clay molds along two soot-black belts. The east goat stamps each mold with glaze from every crate already passed, then feeds that mold’s own crate into his hopper only after stamping. The west goat walks backward, pressing ash from every crate beyond the mold before feeding that mold’s crate into his reverse hopper.',
    storyEncoding:
      'The two belts coat around a mold, never through it: update each running product only after that mold receives its output.',
    transition:
      'A negative spark flips the neighboring furnace from smallest flame to largest blaze.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1) auxiliary, excluding output',
    edgeCases: [
      '[4,2,0,3,6] → [0,0,144,0,0]: only the zero’s own slot avoids a zero factor.',
      '[0,-2,0,3] → [0,0,0,0]: with two zeros, every product still contains a zero.',
      '[-1,2,-3] → [-6,3,-2]: negatives only flip signs; the two passes stay the same.',
    ],
    pitfall:
      'Doing suffix *= nums[i] before out[i] *= suffix lets nums[i] into its own slot: [1,2,3,4] comes back as [24,24,24,24] instead of [24,12,8,6].',
    contrastIds: ['prep-arrays-max-product-of-subarray'],
    landmark: {
      selfTestPrompt:
        'No division + self-exclusion → before its own crate enters the east hopper, a mold receives _____.',
      encodingItems: [
        { object: 'Clay mold', concept: 'answer[i], the output slot for one index.' },
        {
          object: 'Ingredient crate at that mold',
          concept: 'nums[i], which must be excluded from its own output.',
        },
        {
          object: 'East goat and hopper',
          concept: 'forward cursor i with running prefix product.',
        },
        {
          object: 'East stamp before the crate',
          concept: 'answer[i] = prefix; then prefix *= nums[i].',
        },
        {
          object: 'West goat and ash hopper',
          concept: 'backward cursor j with running suffix product.',
        },
        {
          object: 'West press before the crate',
          concept: 'answer[j] *= suffix; then suffix *= nums[j].',
        },
        {
          object: 'White powder in an empty hopper',
          concept: 'initialize prefix and suffix to multiplicative identity 1.',
        },
        {
          object: 'Two coats around one mold',
          concept: 'all values except the current index, without division.',
        },
      ],
      mechanismCast: [
        {
          name: 'Twin Furnace Goats',
          job: 'Run the east and west belts; both refuse to consume a mold’s own crate too early.',
        },
        { name: 'Copper Cursor i', job: 'Moves left to right across the forward belt.' },
        { name: 'Ash Cursor j', job: 'Moves right to left across the reverse belt.' },
        { name: 'East Hopper prefix', job: 'Holds the product strictly left of Copper Cursor.' },
        { name: 'West Hopper suffix', job: 'Holds the product strictly right of Ash Cursor.' },
        {
          name: 'Clay Molds answer',
          job: 'Keep the left coat, then receive the right coat in place.',
        },
        {
          name: 'Ingredient Crates nums',
          job: 'Enter a hopper only after their own mold has been handled.',
        },
      ],
      mechanismSketch: `Ingredient crates:       [ 1 ] [ 2 ] [ 3 ] [ 4 ]
Clay molds / answer:     [   ] [   ] [   ] [   ]

EAST BELT — Copper Cursor i →
prefix = 1
  stamp answer[0] = 1      then swallow 1  → prefix = 1
  stamp answer[1] = 1      then swallow 2  → prefix = 2
  stamp answer[2] = 2      then swallow 3  → prefix = 6
  stamp answer[3] = 6      then swallow 4  → prefix = 24

After east belt:         [ 1 ] [ 1 ] [ 2 ] [ 6 ]

WEST BELT — ← Ash Cursor j
suffix = 1
  press answer[3] × 1 = 6   then swallow 4 → suffix = 4
  press answer[2] × 4 = 8   then swallow 3 → suffix = 12
  press answer[1] ×12 =12   then swallow 2 → suffix = 24
  press answer[0] ×24 =24   then swallow 1 → suffix = 24

Released molds:          [24 ] [12 ] [ 8 ] [ 6 ]`,
      pitfallMonster: {
        name: 'The Division Basilisk',
        detail:
          'It demands one total product and divides out each crate. A zero crate turns its teeth to stone, and the forge’s no-division rule expels it anyway.',
      },
      edgeCaseDoors: [
        {
          name: 'One Zero Door',
          detail:
            'One black zero crate makes every other mold zero; only the zero crate’s mold can receive the product of the nonzero crates.',
        },
        {
          name: 'Twin Zero Door',
          detail:
            'Two black zero crates make every outside product include a zero, so all molds release zero.',
        },
        {
          name: 'Negative Spark Door',
          detail: 'Signs flip, but both goats preserve the same two-pass order.',
        },
      ],
      contrastProp:
        'Carry the split apron with one hole around each mold. Maximum Product Subarray carries one unbroken contiguous streak-rope plus hottest and coldest flames; that rope cannot coat every index from both outside directions.',
      quiz: [
        {
          prompt: 'What is in East Hopper when it stamps mold i?',
          answer: 'The product of every value strictly left of i.',
        },
        {
          prompt: 'Which action must happen before nums[i] enters either hopper?',
          answer: 'Use the current running product on answer[i] first.',
        },
        {
          prompt: 'With exactly one zero crate, which mold can avoid zero?',
          answer: 'Only the mold at the zero crate’s own index.',
        },
        {
          prompt: 'Why does the Division Basilisk fail?',
          answer: 'Division is forbidden and a total-product approach breaks around zeroes.',
        },
        {
          prompt: 'What prop separates this landmark from Maximum Product Subarray?',
          answer:
            'The split apron around each index, not a contiguous streak-rope with min/max flames.',
        },
      ],
    },
  },
  {
    id: 'prep-arrays-max-product-of-subarray',
    family: 'product-forge',
    title: 'Maximum Product Subarray',
    recognitionCue:
      'Given an integer array, return the largest product of any non-empty contiguous subarray — negatives that flip signs and zeros that cut runs mean carrying both the largest and smallest product ending here.',
    invariant:
      'curMax and curMin are the largest and smallest products of subarrays ending exactly at the current index.',
    steps: [
      'Initialize the ending extrema and global answer from the first value.',
      'For each value, compute candidates from the value alone, value × previous max, and value × previous min.',
      'Assign the new min and max from those candidates and update the global maximum.',
    ],
    mnemonic: 'Negative swaps destinies, so carry both extremes.',
    storyBeat:
      'The second furnace keeps a blue minimum flame beside a red maximum flame because negative sparks swap them.',
    storyEncoding:
      'A very negative ending product can become the next maximum after multiplication by a negative value.',
    transition: 'Steam from the paired flames rolls downhill into the Waterworks canal.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      '[-2,0,-1] → 0: the zero itself is the best subarray.',
      '[-3] → -3: a lone negative is a valid answer, so seed the best with nums[0], not 0.',
      '[0,3,-1,-4,0] → 12: zeros cut the runs; the two negatives inside flip back to positive.',
    ],
    pitfall:
      'Tracking only the maximum ending product loses a negative that later flips positive: [-2,3,-4] would return 3 instead of 24.',
    contrastIds: ['prep-arrays-self-exclude-product'],
  },
  {
    id: 'prep-arrays-trap-most-water',
    family: 'waterworks',
    title: 'Container With Most Water',
    recognitionCue:
      'Given the heights of n vertical lines, return the most water a container made of two of them can hold, (j − i) × min(height[i], height[j]) — start at the widest pair, since width only shrinks from there.',
    invariant:
      'Every pair that uses a line outside [l, r] holds at most best, so the answer is best or a pair inside [l, r].',
    steps: [
      'Start pointers at the widest pair of lines.',
      'Compute area = width × min(leftHeight, rightHeight) and update the maximum.',
      'Move inward the pointer at the shorter line.',
    ],
    mnemonic: 'Width shrinks; only replace the short wall.',
    storyBeat:
      'Two canal walls close inward, and the shorter wall always steps aside seeking a taller replacement.',
    storyEncoding: 'The shorter boundary limits area; keeping it while reducing width cannot help.',
    transition: 'Water spills from the container into a reservoir between many elevation walls.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      'n = 2: the only container is the pair itself ([1,1] → 1).',
      'Equal walls: moving either pointer is safe, since every narrower pair keeping that wall holds less ([8,1,1,8] → 24).',
      'A zero-height line holds no water with any partner ([0,5] → 0).',
    ],
    pitfall:
      'Moving the taller pointer instead of the shorter one throws away the pair that matters: on [1,8,6,2,5,4,8,3] it returns 7 instead of 40.',
    contrastIds: ['prep-arrays-trap-rain-water', 'prep-arrays-max-rectangle-in-histogram'],
  },
  {
    id: 'prep-arrays-trap-rain-water',
    family: 'waterworks',
    title: 'Trapping Rain Water',
    recognitionCue:
      'Given non-negative bar heights (each bar 1 wide), return the total rain water trapped between them — each bar holds min(tallest bar at or left of it, tallest at or right of it) − its own height.',
    invariant:
      'On the side with the lower running maximum, that maximum fully determines water at the next processed bar.',
    steps: [
      'Place pointers at both ends and track leftMax and rightMax.',
      'Process the side with the smaller running maximum.',
      'Step that pointer inward: if its bar beats the side max, raise the max; otherwise add sideMax − height.',
    ],
    mnemonic: 'The lower trusted wall settles its side.',
    storyBeat:
      'Reservoir inspectors walk inward from both levees; the lower trusted levee certifies the next basin.',
    storyEncoding:
      'A taller wall is known on the opposite side, so the smaller side maximum fixes the local water level.',
    transition:
      'The drained reservoir reveals a skyline of histogram bars and a stack of building permits.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      '[1,2,3,5,6] → 0: a rising staircase never has a taller wall on its left.',
      '[3,0,2,0,4] → 7: the far walls 3 and 4 set the level, not the 2 in the middle.',
      '[2,2,2] → 0: a bar level with its side max adds 2 − 2 = 0.',
    ],
    pitfall:
      'Bounding each bar by its immediate neighbours instead of the tallest bars on each side misses water held by far walls: [4,2,0,3,2,5] gives 3 instead of 9.',
    contrastIds: ['prep-arrays-trap-most-water', 'prep-arrays-max-rectangle-in-histogram'],
  },
  {
    id: 'prep-arrays-max-rectangle-in-histogram',
    family: 'waterworks',
    title: 'Largest Rectangle in Histogram',
    recognitionCue:
      'Given bar heights of width 1, return the area of the largest rectangle inside the histogram — each bar can widen only until a shorter bar on either side, and a monotonic stack finds those bars.',
    invariant:
      'The stack holds indices with nondecreasing heights whose right boundary is not yet known.',
    steps: [
      'Scan bars plus a final sentinel height zero.',
      'While the current height is lower than the stack top, pop a bar and compute its maximal width.',
      'Measure the popped bar from just after the new stack top (or from index 0 if the stack is empty) to i − 1, update best, then push i.',
    ],
    mnemonic: 'A shorter bar closes every taller open rectangle.',
    storyBeat:
      'At the skyline, a shorter building revokes permits for every taller building waiting on a monotonic stack.',
    storyEncoding:
      'Popping discovers the first smaller bar on the right; the remaining top marks the first smaller on the left.',
    transition: 'A revoked permit carries two mismatched serial numbers into the Anomaly Lab.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
    edgeCases: [
      '[2,4] → 4: nothing pops until the sentinel flushes both bars.',
      '[3,1,3,2,2] → 6: the first tied 2 to pop measures width 1; the last one spans [3,2,2].',
    ],
    pitfall:
      'Using width = i − poppedIndex ignores bars popped earlier: on [2,1,2] the 1-bar measures 2 wide instead of 3, so the answer comes out 2, not 3.',
    contrastIds: ['prep-arrays-trap-most-water', 'prep-arrays-trap-rain-water'],
  },
  {
    id: 'prep-arrays-find-duplicate-and-missing',
    family: 'anomaly-lab',
    title: 'Find Duplicate and Missing',
    recognitionCue:
      'Given n integers that should be exactly 1..n, where one value appears twice and one is missing, return [duplicate, missing] — two anomalies in a 1..n range with O(1) space signal XOR buckets.',
    invariant:
      'XOR-ing 1..n with every array value cancels each matched pair, leaving duplicate ⊕ missing, which is nonzero because the two differ.',
    steps: [
      'XOR all array values with every expected value from 1 through n.',
      'Use a set bit of that XOR to partition and XOR both groups, yielding the two candidates.',
      'Scan the input to identify which candidate is duplicated; the other is missing.',
    ],
    mnemonic: 'XOR reveals two suspects; one scan names the repeat.',
    storyBeat:
      'Lab lights XOR expected and observed specimen tags, splitting two suspicious tags into separate rooms.',
    storyEncoding:
      'Equal tags cancel; a differing bit separates the duplicate and missing candidates for identification.',
    transition: 'The duplicate suspect escapes through numbered doors that form a hidden cycle.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      'n = 2: [2, 2] → [2, 1] and [1, 1] → [1, 2]; either anomaly may be 1 or n.',
      'The duplicate need not sit at its home index: [3, 5, 1, 3, 2] → [3, 4].',
    ],
    pitfall:
      'XOR leaves two candidates in unknown order. Deciding with nums[x − 1] == x assumes a sorted array: [3, 5, 1, 3, 2] returns [4, 3]. Scan for x instead.',
    contrastIds: ['prep-arrays-find-duplicate-number'],
  },
  {
    id: 'prep-arrays-find-duplicate-number',
    family: 'anomaly-lab',
    title: 'Find the Duplicate Number',
    recognitionCue:
      'Given a read-only array of n + 1 values in [1, n] where one value repeats, return that value — values as next-door pointers plus O(1) space signal a tortoise-and-hare race.',
    invariant:
      'Following nums[i] as the next door from index 0 must run into a cycle, and the door where it enters is the duplicate value (two or more doors point to it).',
    steps: [
      'Race the tortoise one door and the hare two doors until they meet inside the cycle.',
      'Reset the tortoise to the start; leave the hare at the meeting door.',
      'Step both one door at a time; their next meeting is the cycle entrance and duplicate.',
    ],
    mnemonic: 'Tortoise and hare meet, reset, meet at duplicate.',
    storyBeat:
      'A tortoise and hare chase through numbered specimen doors, meet, reset, and expose the looping door.',
    storyEncoding:
      'Repeated values create multiple incoming edges to the cycle entrance in the value-as-pointer graph.',
    transition: 'The looping door opens onto six domes of the Sorting Observatory.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      'A value may repeat more than twice: [3,1,4,4,5,6,4] → 4, so sum or XOR shortcuts fail.',
      'n = 1: [1,1] → 1; the runners meet at once and one reset step lands on 1.',
      'The value range guarantee is essential because every value is used as an index pointer.',
    ],
    pitfall:
      'Returning the phase-1 meeting door is wrong: in [1,3,4,2,2] the runners collide at 4, but the duplicate is 2 — only the reset walk reaches the entrance.',
    contrastIds: ['prep-arrays-find-duplicate-and-missing'],
  },
  {
    id: 'bubble-sort',
    family: 'sorting-observatory',
    title: 'Bubble Sort',
    recognitionCue:
      'Given an integer array, sort it in place in ascending order by swapping adjacent out-of-order neighbors — a sorted suffix that grows by one value per pass is the tell.',
    invariant: 'After pass p, the last p positions hold the p largest values in their final order.',
    steps: [
      'Scan adjacent pairs across the unsorted prefix.',
      'Swap each inverted pair.',
      'Shorten the next pass by one and stop early if no swap occurred.',
    ],
    mnemonic: 'Neighbors swap; the largest bubbles right.',
    storyBeat:
      'In the first dome, heavy stars swap with adjacent lighter stars until the heaviest reaches the right edge.',
    storyEncoding: 'Each full pass guarantees one final suffix position.',
    transition:
      'A telescope turns from the bubbling right edge to search the entire unsorted sky for its smallest star.',
    timeComplexity: 'O(n²) worst and average; O(n) best with early exit',
    spaceComplexity: 'O(1)',
    edgeCases: [
      'Already sorted input: pass 1 makes no swaps, so the sort stops after n − 1 comparisons.',
      'Swap only strict inversions (>) to keep equal values in their original order.',
      'One element: the outer loop runs zero times.',
    ],
    pitfall:
      'Letting j run while j < n − i (one step too far) reads nums[j + 1] past the end on the first pass and crashes.',
    applications:
      'A nearly sorted feed: swap neighbors and stop the moment a pass finds nothing out of order.',
    contrastIds: ['selection-sort', 'insertion-sort', 'merge-sort', 'quick-sort', 'heap-sort'],
  },
  {
    id: 'selection-sort',
    family: 'sorting-observatory',
    title: 'Selection Sort',
    recognitionCue:
      'Given an integer array, sort it in place in ascending order by repeatedly selecting the minimum of the unsorted suffix — one swap per round seals the next prefix slot.',
    invariant: 'Before index i, positions [0, i) contain the i smallest values in final order.',
    steps: [
      'Treat i as the next final position.',
      'Scan the remaining suffix to find its minimum index.',
      'Swap that minimum into position i.',
    ],
    mnemonic: 'Select the smallest; seal the next slot.',
    storyBeat:
      'In the second dome, an astronomer surveys every unsorted star and installs the smallest in the next left slot.',
    storyEncoding: 'The exhaustive selection makes each prefix position final after one swap.',
    transition:
      'The installed stars form a sorted hand into which the next loose star must be inserted.',
    timeComplexity: 'O(n²)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      'When i already holds the minimum, the swap is skipped.',
      'Not stable: [2a, 2b, 1] ends as [1, 2b, 2a] because the first swap jumps 2a past 2b.',
      'Sorted input still costs all n(n − 1)/2 comparisons; there is no early exit.',
    ],
    pitfall:
      'Comparing nums[j] with nums[i] instead of nums[minIdx] picks the last smaller value, not the minimum: [3, 1, 2] ends as [2, 1, 3].',
    applications: 'Fill each rank by pulling the smallest remaining item, one swap per slot.',
    contrastIds: ['bubble-sort', 'insertion-sort', 'merge-sort', 'quick-sort', 'heap-sort'],
  },
  {
    id: 'insertion-sort',
    family: 'sorting-observatory',
    title: 'Insertion Sort',
    recognitionCue:
      'Given an integer array, sort it in place in ascending order by inserting each next value into the sorted prefix before it — few shifts on nearly sorted input is the tell.',
    invariant:
      'Before processing i, positions [0, i) are sorted and contain the original prefix values.',
    steps: [
      'Save nums[i] as the key.',
      'Shift larger prefix values one position right.',
      'Place the key in the gap after the last value not greater than it.',
    ],
    mnemonic: 'Lift the key, shift the larger, drop in the gap.',
    storyBeat:
      'In the third dome, each new star card slides left into its place in an already sorted hand.',
    storyEncoding: 'Shifting opens one gap without losing the key and preserves the sorted prefix.',
    transition: 'The sorted hand tears into halves and descends toward a pair of merging mirrors.',
    timeComplexity: 'O(n²) worst and average; O(n) best',
    spaceComplexity: 'O(1)',
    edgeCases: [
      'Already sorted input: every key stops after one comparison, so the sort runs in O(n).',
      '[1, 2, 4, 3, 5] needs a single shift: 4 moves right for the key 3.',
      'Shift only values strictly greater than the key so equal values keep their order.',
    ],
    pitfall:
      'Comparing and placing nums[i] instead of a saved key reads a value the first shift already overwrote: [2, 1] becomes [2, 2].',
    applications: 'Slide each new score into a board that is already almost sorted.',
    contrastIds: ['bubble-sort', 'selection-sort', 'merge-sort', 'quick-sort', 'heap-sort'],
  },
  {
    id: 'merge-sort',
    family: 'sorting-observatory',
    title: 'Merge Sort',
    recognitionCue:
      'Given an integer array, sort it in place in ascending order in guaranteed O(n log n) time — merging sorted neighboring runs through a buffer, doubling their width each pass, keeps it stable.',
    invariant:
      'Before the pass with width w, the blocks of w values starting at 0, w, 2w, … are each sorted (the last may be shorter); each merge writes the smaller front first, the left one on ties.',
    steps: [
      'Treat every value as a sorted run of width 1.',
      'Merge each pair of neighboring runs [lo, lo + w) and [lo + w, min(lo + 2w, n)) into the buffer, then copy back.',
      'Double w and repeat until one run covers the whole array.',
    ],
    mnemonic: 'Singles first; zip neighbors; double the width.',
    storyBeat:
      'In the fourth dome, every star starts as its own one-star beam; mirrors zip neighboring beams together, doubling their width each pass.',
    storyEncoding:
      'Each pass hands the merge two sorted neighbors, so it only ever compares their front values.',
    transition: 'The merged beam strikes a pivot prism that partitions stars by size.',
    timeComplexity: 'O(n log n)',
    spaceComplexity: 'O(n)',
    edgeCases: [
      'n = 1: width 1 is not below n, so no pass runs.',
      'Odd length: [8, 7, 6, 5, 4, 3, 2] merges [4..5] with the lone [6..6]; the last run may be shorter.',
      'Take the left front on ties (<=) so equal values keep their order.',
    ],
    pitfall:
      'Skipping the leftover-tail copy loses values: merging [2] with [1] writes only 1, so [2, 1] becomes [1, 0].',
    applications:
      'Stably merge two sorted shipment logs, keeping equal items in their original order.',
    contrastIds: ['bubble-sort', 'selection-sort', 'insertion-sort', 'quick-sort', 'heap-sort'],
  },
  {
    id: 'quick-sort',
    family: 'sorting-observatory',
    title: 'Quick Sort',
    recognitionCue:
      'Given an integer array, sort it in place in ascending order with quicksort — partition each range around a pivot so the pivot lands in its final slot, then sort the two sides.',
    invariant:
      'While j scans, nums[lo..i−1] < pivot and nums[i..j−1] ≥ pivot; the final swap seats the pivot at i with every smaller value to its left.',
    steps: [
      'Take the last value of [lo, hi] as the pivot; scan j from lo to hi − 1, swapping each value below the pivot to the boundary i.',
      'Swap the pivot into index i — its final position.',
      'Sort [lo, i − 1] and [i + 1, hi] the same way (recursion or a range stack), never including i again.',
    ],
    mnemonic: 'Pivot, partition, recurse around the fixed point.',
    storyBeat:
      'In the fifth dome, a prism sends smaller stars left and larger stars right, fixing the pivot in place.',
    storyEncoding:
      'Partitioning finalizes one pivot position without requiring either side to be internally sorted yet.',
    transition: 'The pivot prism illuminates a final dome shaped like a binary heap.',
    timeComplexity: 'O(n log n) average; O(n²) worst',
    spaceComplexity: 'O(log n) average stack; O(n) worst',
    edgeCases: [
      'Sorted input with the last-value pivot splits n into n − 1 and 0 every time: O(n²) time, O(n) depth.',
      'All-equal input: nothing is below the pivot, so splits stay lopsided (O(n²)); three-way partitioning fixes it.',
      'A range with lo ≥ hi (empty or one value) is already sorted.',
    ],
    pitfall:
      'Recursing on [lo, i] instead of [lo, i − 1] keeps the pivot: when every other value is below it, i = hi and the same range repeats forever ([1, 2, 3] never finishes).',
    applications:
      'Rank prices in place by parking each pivot in its final slot, then sorting the two sides.',
    contrastIds: ['bubble-sort', 'selection-sort', 'insertion-sort', 'merge-sort', 'heap-sort'],
  },
  {
    id: 'heap-sort',
    family: 'sorting-observatory',
    title: 'Heap Sort',
    recognitionCue:
      'Given an integer array, sort it in place in ascending order in O(n log n) worst-case time with O(1) extra space — read the array as a max-heap and park its root at the shrinking end.',
    invariant:
      'Once the build ends, nums[0..end] is a valid max-heap and nums[end + 1..] holds the largest values, ascending and final.',
    steps: [
      'Heapify the array bottom-up into a max-heap.',
      'Swap the root maximum with the final element of the active heap.',
      'Shrink the heap and sift the new root down; repeat.',
    ],
    mnemonic: 'Heapify once; extract max, shrink, repair.',
    storyBeat:
      'In the sixth dome, the brightest star rises to the heap root, moves to the final open slot, and the dome repairs itself.',
    storyEncoding:
      'Each extraction fixes one suffix value while sift-down restores the max-heap prefix.',
    transition:
      'The observatory beacon traces all 29 landmarks back across Array City, ready for another recall lap.',
    timeComplexity: 'O(n log n)',
    spaceComplexity: 'O(1)',
    edgeCases: [
      'The build starts at the last parent, index n/2 − 1 (2 when n = 6), and walks back to 0.',
      'Reverse-sorted input is already a max-heap, so the build phase makes no swaps.',
      'Not stable: [2a, 2b, 1] comes out as [1, 2b, 2a].',
    ],
    pitfall:
      'Sifting with size n instead of the shrinking end drags parked maxima back into the heap: [1, 2] comes out as [2, 1].',
    applications:
      'Pull the next largest job from a fixed buffer in guaranteed time, with no extra array.',
    contrastIds: ['bubble-sort', 'selection-sort', 'insertion-sort', 'merge-sort', 'quick-sort'],
  },
] as const satisfies readonly ArrayMemoryProblem[];

export const ARRAY_MEMORY_PROBLEMS_BY_ID = Object.fromEntries(
  ARRAY_MEMORY_PROBLEMS.map((problem) => [problem.id, problem]),
) as unknown as Readonly<Record<ArrayMemoryProblemId, ArrayMemoryProblem>>;

export const ARRAY_MEMORY_FAMILIES_BY_ID = Object.fromEntries(
  ARRAY_MEMORY_FAMILIES.map((family) => [family.id, family]),
) as Readonly<Record<ArrayMemoryFamilyId, ArrayMemoryFamily>>;

export function isArrayMemoryProblemId(id: string): id is ArrayMemoryProblemId {
  return hasOwn(ARRAY_MEMORY_PROBLEMS_BY_ID, id);
}

export function getArrayMemoryProblem(id: string): ArrayMemoryProblem | undefined {
  return isArrayMemoryProblemId(id) ? ARRAY_MEMORY_PROBLEMS_BY_ID[id] : undefined;
}

export function getArrayMemoryProblemsByFamily(
  familyId: ArrayMemoryFamilyId,
): readonly ArrayMemoryProblem[] {
  return ARRAY_MEMORY_PROBLEMS.filter((problem) => problem.family === familyId);
}
