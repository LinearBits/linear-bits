import type { SceneProblem } from '../sceneBookTypes';

/**
 * Reference-table DP records for the *stateful* half of the volume, authored
 * here rather than adapted.
 *
 * The DP memory palace in `memorizeArrayData` teaches tables whose state is a
 * position — climbing stairs, coin change, edit distance — and the Scene Book
 * adapts those directly. The nine problems below are the ones where the state
 * stops being an index: a pair of counters, a base-3 occupancy word, a
 * (position, speed) tuple, two suffix cursors, a stack of indices, a padded
 * corner table. None of them has a palace entry, and the catalog carries only a
 * one-line recipe ("DP with 6 states [2A][3L]"), which names the shape and not
 * the fact. Each record here states what stays true while that state moves, so
 * the scene beside it is a picture of an invariant rather than of a slogan.
 *
 * Ids are catalog item ids; none of them needs a `studioItemId` override.
 */
const DP_REF_STATE_SCENE_PROBLEMS = [
  {
    id: 'imp-84-student-attendance-record-ii',
    family: 'named-states',
    title: 'Student Attendance Record II',
    invariant:
      'A prefix that is still awardable is fully described by two numbers — absences used (0 or 1) and the length of the late run at its tail (0, 1 or 2) — so six booths hold counts of prefixes, and two prefixes in the same booth have exactly the same set of legal futures.',
    steps: [
      'Seed length 0 with a single 1 in booth (A=0, L=0): the empty record is one awardable prefix, and every other booth starts empty.',
      'Append P from every booth into (a, 0); append L from (a, l) into (a, l+1), which leaves l = 2 with nowhere to go; append A from every a = 0 booth into (1, 0).',
      'Roll one length forward at a time keeping only the six numbers, taking the mod as each booth is summed, and read the answer as the total across all six.',
    ],
    mnemonic: 'Late run across, absences down; P resets, L climbs, A crosses.',
    pitfall:
      'Reading the answer out of the l = 0 booths only — return (dp[0][0] + dp[1][0]) % MOD — which quietly drops every record whose last character is a late, so n = 2 collects 2 and 3 and answers 5 instead of 8.',
    edgeCases: [
      'n = 1 answers 3: P and L stay in the a = 0 row while A lands in booth (A=1, L=0) with an empty late run.',
      'Booth (A=1, L=2) is still 0 at n = 2 because the shortest record it can hold is ALL, three characters long; a booth being empty is a fact, not a bug.',
      'The absence rule is a lifetime total and the late rule is a run: APA is barred at n = 3 even though the two absences are apart, while LLPLL is awardable because P resets the run to zero.',
      'n reaches 100000, so the mod 1000000007 is applied as each booth is summed rather than once at the end, and only two length rows are ever alive.',
    ],
    timeComplexity: 'O(n) — six booth sums per character',
    spaceComplexity: 'O(1) — six numbers rolled forward, two rows at a time',
  },
  {
    id: 'imp-72-maximum-and-sum-of-array',
    family: 'named-states',
    title: 'Maximum AND Sum of Array',
    invariant:
      'A state records only how many of each slot’s two seats are used — one count of 0, 1 or 2 per slot — so who sits where is forgotten, and the counts sum to exactly how many numbers have been placed.',
    steps: [
      'Pack each slot’s seat count into two bits of one integer (slot j at bits 2(j − 1)); only count combinations with digits 0–2 occur, at most 3^numSlots of them.',
      'Place nums in array order: the counts sum to how many are placed, so the number in hand is nums[that sum] and a memo keyed by the state alone is safe.',
      'Try every slot whose count is below 2: best(state) = max of (nums[k] AND slot) + best(state with that count + 1), and 0 once every number is placed.',
    ],
    mnemonic: 'Digits count seats; the digit sum names the next number.',
    pitfall:
      'In the forward, layer-by-layer version, reading the answer out of the all-full state — with nums = [1, 2] and numSlots = 3 four seats stay empty, that state is never written, and the return is 0 instead of 3. The answer is the best state whose counts sum to nums.length.',
    edgeCases: [
      'nums = [1, 2, 3, 4, 5, 6] with 3 slots answers 9 — {1,4} in slot 1, {2,6} in slot 2, {3,5} in slot 3 — and 4 pays nothing from any seat because 4 AND 1, 4 AND 2 and 4 AND 3 are all 0.',
      'Fewer numbers than seats is legal: with nums = [1, 2] and 3 slots two of the six seats stay empty, and whole slots may go unused.',
      'A mask whose digit sum has already reached nums.length has no number left to place, so it is skipped rather than relaxed — nums[digitSum] is off the end of the array there.',
      'Slot 1 scores num AND 1, which is the low bit alone, so every even number parked there contributes exactly 0 and the slot is still worth using as storage.',
    ],
    timeComplexity: 'O(3^numSlots × numSlots) — each reachable state tries every slot once',
    spaceComplexity: 'O(3^numSlots) for the memo of reachable states',
  },
  {
    id: 'imp-80-race-car',
    family: 'named-states',
    title: 'Race Car',
    invariant:
      'The node is the pair (position, speed) and nothing else: two different instruction strings that end on the same pair have identical futures, so the first time the frontier touches a pair it has already reached it in the fewest instructions.',
    steps: [
      'Start the queue at (0, 1); expand A to (pos + speed, speed × 2) and R to (pos, speed > 0 ? −1 : 1), which moves nothing but the speed.',
      'Stamp a pair as seen when it is pushed, never when it is popped, so a longer path can never re-enter the queue behind a shorter one.',
      'Bound the search — positions past about 2 × target can never return cheaper — and answer with the level number of the first pair whose position equals target.',
    ],
    mnemonic: 'Position and speed, nothing else; A doubles, R flips.',
    pitfall:
      'Keeping only positions in the visited set — R never moves the car, so (7, 8) and (7, −1) collapse into one node, every reverse is discarded as already seen, the car can only accelerate through 1, 3, 7, 15, and target = 6 is never reached at all.',
    edgeCases: [
      'target = 3 answers 2: AA lands exactly on 3 with no reverse anywhere in the string.',
      'target = 6 answers 5 and the shortest string AAARA overshoots to 7 first, so a search that refuses any position past the target misses it and answers 6 (AARRAA).',
      'The start speed is 1, not 0, so the first A always moves exactly one step and target = 1 answers 1; targets start at 1, and the BFS never tests the start pair itself.',
      'RR spends two instructions to reset the speed to +1 without moving, and it can still be optimal: target = 4 answers 5 with AARRA, which beats overshooting to 7 (6 instructions).',
    ],
    timeComplexity: 'O(T log T) — about 2T positions paired with the log T reachable speeds',
    spaceComplexity: 'O(T log T) for the visited pairs and the queue',
  },
  {
    id: 'imp-82-regular-expression-matching',
    family: 'memo-search',
    title: 'Regular Expression Matching',
    invariant:
      'match(i, j) answers one closed question — does s[i:] match p[j:] in full — and that answer depends on nothing outside the two suffix indices, so a cell is final the moment it is computed and every later visit is a table read.',
    steps: [
      'Compute first = i < s.length && (p[j] == s[i] || p[j] == "."), before any star is considered.',
      'If p[j+1] is "*", the cell is match(i, j+2) — skip the pair, taking zero copies — OR first && match(i+1, j), which eats one character and leaves the pattern index alone.',
      'Otherwise the cell is first && match(i+1, j+1); the base case is j at the end of the pattern, which is true only when i is at the end of s too.',
    ],
    mnemonic: 'The star owns the letter behind it: skip the pair, or eat one and stay.',
    pitfall:
      'Reading "a*" as one-or-more — writing only first && match(i + 1, j) and dropping the skip-the-pair branch — so s = "b" against p = "a*b" answers false instead of true, because zero copies is the only reading that ever reaches the b.',
    edgeCases: [
      's = "" against p = "a*b*" is true: every star takes zero copies and the pattern is skipped two characters at a time down to the base case.',
      's = "aa" against p = "a" is false — the pattern runs out with one character of s left, and the whole string must match, never a prefix.',
      '"." matches any single character but never the empty one, so s = "" against p = "." is false while s = "" against p = ".*" is true.',
      'Without the memo a failing match branches exponentially: "aaaaaaaaaaaaaaaaaaaa" against "a*a*a*a*a*a*a*a*a*b" makes about 24 million calls, while the memo solves each of its 210 reachable (i, j) cells once.',
    ],
    timeComplexity: 'O(m·n) — one visit per (i, j) suffix pair',
    spaceComplexity: 'O(m·n) memo cells plus O(m+n) recursion depth',
  },
  {
    id: 'imp-83-sentence-screen-fitting',
    family: 'memo-search',
    title: 'Sentence Screen Fitting',
    invariant:
      'One running counter is the whole state: how many characters of the infinitely repeated sentence have been consumed, so start mod L names the next character to place and start / L counts the completed repetitions — no row is ever reassembled to be counted.',
    steps: [
      'Build the sentence once as "word1 word2 … wordk " with a trailing space, length L; the screen is that string repeated forever.',
      'Per row add cols to start, then repair the cut: if the character now under start is a space, step forward one; otherwise walk back while the character before start is not a space.',
      'After all rows, return start / L — integer division counts complete passes, and start % L is the half-drawn sentence left at the bottom.',
    ],
    mnemonic: 'One counter: mod for the word, divide for the count.',
    pitfall:
      'Joining the words without a trailing space — "hello world" instead of "hello world " — glues world to the next hello across the seam, so the repair walks back past the wrap, start ends at 6 rather than 12, and a 2 × 8 screen answers 0 instead of 1.',
    edgeCases: [
      'A word longer than cols never fits: ["abcdef"] on a 3 × 4 screen answers 0, and the back-up loop needs its start > 0 guard: without it Go and Java read s[−1] and crash.',
      'Rows may be wasted: ["a","bcd","e"] on a 3 × 6 screen fits only "e a" on the second row, leaving three columns blank, and still answers 2.',
      'Counting is by complete sentences, never by words — a screen that ends after hello but before world counts only the finished repetitions, because start / L truncates.',
      'rows can reach 20000 while L stays small, so no row is ever built as text; the state that actually repeats is start % L, and memoizing per remainder collapses the rows into at most L distinct ones.',
    ],
    timeComplexity: 'O(rows × maxWordLen) — each repair walks back at most one word',
    spaceComplexity: 'O(total sentence length) for the joined string',
  },
  {
    id: 'imp-79-partition-array-into-two-arrays-to-minimize-sum-',
    family: 'memo-search',
    title: 'Partition Array Into Two Arrays to Minimize Sum Difference',
    invariant:
      'Every legal split takes exactly n of the 2n numbers, so a chosen set of size k from the first half must be completed by a set of size exactly n − k from the second — the two halves are enumerated apart and only ever paired size against size.',
    steps: [
      'Split the 2n numbers down the middle and enumerate all 2^n subset sums of each half, filing every sum in the bucket named by its popcount.',
      'Sort each right-hand bucket once so a left-hand sum can be answered by binary search rather than another scan.',
      'For a left sum L of size k, the ideal partner is (total − 2L) / 2; probe bucket n − k there and at its neighbor, keeping the smallest |total − 2(L + R)|.',
    ],
    mnemonic: 'Halve it, bucket by count, binary search the partner.',
    pitfall:
      'Solving it as "the subset sum closest to total / 2" and dropping the equal-size rule — on nums = [1, 1, 1, 5] that picks {1, 1, 1} against {5} and answers 2, while the only legal splits are two against two and the true answer is 4.',
    edgeCases: [
      'nums = [3, 9, 7, 3] answers 2: {3, 9} at 12 against {7, 3} at 10, and no other two-against-two split narrows it.',
      'An odd total can never reach 0: the two sums always differ in parity, so every gap is odd and 1 is the floor.',
      'The ideal partner can fall past either end of a bucket (11 against the bucket [10] on [3, 9, 7, 3]), so probe only the neighbours that exist; negative values such as [2, −1, 0, 4, −2, −9] → 0 need nothing more.',
      'n reaches 15, so 2^15 subsets per half is cheap while 2^30 over the whole array is not — the split is what makes the enumeration possible at all.',
    ],
    timeComplexity: 'O(n · 2^n) — enumerate, sort the buckets, then binary search each left sum',
    spaceComplexity: 'O(2^n) holding the popcount buckets of both halves',
  },
  {
    id: 'imp-69-longest-valid-parentheses',
    family: 'stack-and-table',
    title: 'Longest Valid Parentheses',
    invariant:
      'The stack holds, from the bottom up, the index of the last character that can never sit inside a valid span followed by the indices of the openers still unmatched — so after any pop the new top is exactly the boundary left of the current run, and i − top is its length.',
    steps: [
      'Push −1 before the scan begins; it is a boundary marker, not an opener.',
      'On "(" push i. On ")" pop first, then look: an empty stack means this ")" is itself the new boundary, so push i and measure nothing.',
      'Otherwise measure i − stack.top() and keep the running maximum of those spans — never a count of matched pairs.',
    ],
    mnemonic: 'Seed −1; pop first, then measure to the new top.',
    pitfall:
      'Starting from an empty stack instead of the −1 anchor — over "()()" the first ")" pops to nothing and index 1 becomes the boundary, so the second pair measures 3 − 1 = 2 and the answer is 2 where the whole string is valid at 4.',
    edgeCases: [
      '")()())" answers 4: the leading ")" becomes the boundary at index 0 and the span 1..4 measures 4 from it.',
      '"(()" answers 2: the unmatched "(" at index 0 never leaves the stack and is itself the boundary the winning measurement runs from.',
      'Counting matched pairs is a different measurement: "()(()" holds two pairs but its longest contiguous valid substring is 2, not 4.',
      '"(((" never pops so the best stays 0, and ")))" replaces the boundary three times and also stays 0 — both need the maximum seeded at 0, not at the first span.',
    ],
    timeComplexity: 'O(n) — every index is pushed once and popped at most once',
    spaceComplexity: 'O(n) for the index stack in the all-openers case',
  },
  {
    id: 'imp-70-maximal-rectangle',
    family: 'stack-and-table',
    title: 'Maximal Rectangle',
    invariant:
      'After row r the height array holds, per column, the number of consecutive 1s ending at that row — so the largest all-ones rectangle whose bottom edge lies on row r is exactly the largest rectangle in that histogram, and the answer is the best over all m histograms.',
    steps: [
      'Roll the heights down the matrix: height[c] = matrix[r][c] == "1" ? height[c] + 1 : 0, so a single 0 resets that column.',
      'Run one monotonic stack across each row: while the incoming bar is shorter than the stack top, pop it and measure width = i − stack.top() − 1 (or i once the stack is empty) against the popped height.',
      'Append a sentinel bar of height 0 so the row ends by draining the stack, and keep the maximum area seen across every row.',
    ],
    mnemonic: 'Each row is a histogram of the rows stacked above it.',
    pitfall:
      'Ending a row without draining the stack — no sentinel 0 bar — leaves every bar that is never undercut unmeasured, and the winning 3-wide, 2-tall block on the right of the example is exactly such a run, so the answer comes back 4 instead of 6.',
    edgeCases: [
      '[["1","1","0"],["1","1","1"]] answers 4: the bottom histogram is 2, 2, 1 and the 2-wide, 2-tall block beats the 3-wide, 1-tall one.',
      'A row of all zeros cannot be skipped — it is the reset that stops a rectangle from spanning a hole: [["1"],["0"],["1"]] answers 1, but carrying the heights over the zero row answers 2.',
      'A single "1" answers 1 and an all-zero matrix answers 0, so the running maximum starts at 0 rather than at the first measurement.',
      'The matrix holds the characters "1" and "0": comparing against the number 1 leaves every height at 0 and the answer at 0.',
    ],
    timeComplexity: 'O(m·n) — each column is pushed and popped once per row',
    spaceComplexity: 'O(n) for one height array and one stack of column indices',
  },
  {
    id: 'imp-81-range-sum-query-2d-immutable',
    family: 'stack-and-table',
    title: 'Range Sum Query 2D - Immutable',
    invariant:
      'P[r][c] is the sum of every cell strictly above row r and strictly left of column c, so row 0 and column 0 of the table are always zero and any rectangle, however large, is four reads of that one table.',
    steps: [
      'Allocate P with one extra row and one extra column of zeros, then fill P[r+1][c+1] = matrix[r][c] + P[r][c+1] + P[r+1][c] − P[r][c].',
      'Note that the overlap is subtracted once while building and added back once while querying — the same inclusion–exclusion run in opposite directions.',
      'Answer sumRegion(r1, c1, r2, c2) as P[r2+1][c2+1] − P[r1][c2+1] − P[r2+1][c1] + P[r1][c1], with nothing recomputed per query.',
    ],
    mnemonic: 'Big corner, minus the strip above, minus the strip left, plus the corner back.',
    pitfall:
      'Dropping the final term and returning P[r2+1][c2+1] − P[r1][c2+1] − P[r2+1][c1] removes the block above-and-left of the rectangle twice, once inside each strip, so rows 1–2 by columns 1–2 of the example answers 8 instead of 11.',
    edgeCases: [
      'A single cell is still four reads: (1,1)–(1,1) gives 14 − 3 − 8 + 3 = 6, which is matrix[1][1].',
      'A query touching row 0 or column 0 reads the padded zeros, which is precisely why the padding exists — without it every such query needs its own branch.',
      'The whole matrix is one read of the far corner: (0,0)–(2,3) is P[3][4] = 28.',
      'Negative entries are fine because nothing here assumes rising prefixes, but the matrix must stay immutable — one cell update invalidates every P cell below and right of it, an O(m·n) repair.',
    ],
    timeComplexity: 'O(m·n) to build, O(1) per query',
    spaceComplexity: 'O(m·n) for the padded prefix table',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  DP_REF_STATE_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireDpRefStateProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book dp reference-state problem is missing: ${id}`);
  return problem;
}
