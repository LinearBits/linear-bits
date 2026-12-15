import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical intervals memory records.
 *
 * The intervals catalog items carry a recipe line and a worked example but no
 * memory-palace card, so there is nothing here to adapt: the generated prose
 * would say "During Sort + Greedy Merge, preserve this rule…" and a scene built
 * on that is a strong picture wrapped around a sentence nobody can recall. The
 * records below are authored by hand and are the canonical source for the
 * intervals topic — every invariant names what stays true on the timeline
 * (which span can still stretch, which endpoint is still unmatched, which axis
 * has already vetoed the answer) rather than restating the move.
 *
 * Ids are the catalog item ids; `studioItemId` carries the plugin id that
 * "Open problem" resolves when it differs.
 */
const INTERVAL_SCENE_PROBLEMS = [
  {
    id: 'merge-intervals-core',
    family: 'merge',
    title: 'Merge Intervals',
    invariant:
      'Once the list is sorted by start, every unread interval begins at or after the one being held, so the last interval written to the output is the only one a newcomer can possibly touch — and its left edge is already final.',
    steps: [
      'Sort by start so the only span a newcomer can reach is the last one written.',
      'If curr[0] <= last[1] the two touch: leave last[0] alone and raise last[1] to max(last[1], curr[1]).',
      'Otherwise there is daylight — push curr as a new open span and never revisit what is behind it.',
    ],
    mnemonic: 'Sorted by start, only the last tape can still stretch.',
    pitfall:
      'Writing last[1] = curr[1] instead of max(last[1], curr[1]) — merging [1,9] with the nested [2,3] then reports [1,3] and silently drops every unit from 4 to 9.',
    edgeCases: [
      'Closed intervals that merely touch still merge: [1,4] and [4,5] become [1,5], so the test must be curr[0] <= last[1] and not a strict <.',
      'A fully contained span changes nothing: [2,3] inside [1,9] leaves [1,9] alone because max keeps the 9.',
      'Sorting by end instead of start breaks the greedy: [1,9] [2,3] ordered by end holds [2,3] first, and 1 <= 3 still fires the merge, so the output reads [2,9] and the left edge 1 is lost.',
      'A single interval comes back unchanged. An empty list would crash the seed res = [intervals[0]], so guard it if n can be 0; if you sort into a new list, seed from that sorted list, not the original.',
    ],
    timeComplexity: 'O(n log n) for the sort, then one O(n) pass',
    spaceComplexity: 'O(n) for the output list, plus whatever auxiliary space the sort itself uses',
    studioItemId: 'prep-intervals-merge-intervals',
  },
  {
    id: 'prep-intervals-insert-interval',
    family: 'merge',
    title: 'Insert interval',
    invariant:
      'The list arrives already sorted and disjoint, so the spans ending before x begins and the spans beginning after x ends are untouchable; only the contiguous block between them can reach x, and that whole block leaves as exactly one interval.',
    steps: [
      'Copy every interval whose end < x.start straight through — no comparison can ever bring them back.',
      'While the next interval starts at or before x.end, absorb it into x with min on the start and max on the end.',
      'Push the widened x once, then copy the untouched tail; the cursor never moves backwards.',
    ],
    mnemonic: 'Before, absorb, after — the middle collapses to one.',
    pitfall:
      'Pushing x before absorbing the run it overlaps — slotting [4,8] into [1,2] [3,5] [6,7] [8,10] [12,16] by its start alone emits [3,5], [4,8], [6,7] and [8,10] as four overlapping rows instead of the single [3,10].',
    edgeCases: [
      'x can land in a gap and absorb nothing: inserting [4,5] into [1,2] [8,9] copies both and drops [4,5] between them.',
      'x can swallow the whole list: inserting [0,20] into [1,3] [6,9] absorbs both and returns just [0,20].',
      'Touching counts as overlapping: inserting [3,5] into [1,3] [6,9] absorbs [1,3] because its end 3 is not below 3, giving [1,5] [6,9], while [6,9] survives because 6 > 5.',
      'An empty list returns [x], and a zero-width x like [4,4] still merges normally with any interval covering 4.',
    ],
    timeComplexity: 'O(n) — one pass, with no sort, because the input is already ordered',
    spaceComplexity: 'O(n) for the output list',
  },
  {
    id: 'prep-intervals-count-intervals-range',
    family: 'merge',
    title: 'Count intervals range',
    invariant:
      'Every integer on the timeline is paid for exactly once, because a group is only closed when the next start clears the running end by more than one — so the groups that get summed are disjoint and separated by at least one uncovered integer.',
    steps: [
      'Sort by start, then carry one open group as a (groupStart, groupEnd) pair.',
      'While the next start <= groupEnd + 1 the group is still growing: raise groupEnd to max(groupEnd, next end).',
      'When a start clears groupEnd + 1, add groupEnd − groupStart + 1 to the total and reopen the group on the newcomer.',
    ],
    mnemonic: 'Count integers, not intervals — each group is end − start + 1 wide.',
    pitfall:
      'Summing each interval’s own width — [1,3] [2,6] [8,10] [9,11] gives 3 + 5 + 3 + 3 = 14, while only 10 integers are really covered, because 2, 3, 9 and 10 each sit under two spans and get paid for twice.',
    edgeCases: [
      '[1,2] and [3,4] leave no uncovered integer between them, so start <= end + 1 fuses them into [1,4]; a plain start <= end keeps two groups of 2 and still totals 4 — the +1 only tidies the grouping.',
      'A nested span adds nothing: [2,3] inside [1,6] leaves groupEnd at 6 thanks to the max.',
      'A single point [5,5] covers one integer, so the width must be end − start + 1 and never end − start.',
      'For real-valued spans both +1s go: merge on start <= end and measure end − start, because a single touching point adds no length.',
    ],
    timeComplexity: 'O(n log n) for the sort, then one O(n) pass',
    spaceComplexity:
      'O(n) for the sorted copy of the input; the sweep itself keeps only the open group and the running total',
  },
  {
    id: 'interval-scheduling',
    family: 'select',
    title: 'Interval scheduling (activity selection)',
    invariant:
      'Among the intervals still compatible with what is already chosen, the one that finishes first (ties to the smaller start) leaves the largest possible remainder of the timeline, so some optimal schedule continues with it — which is why a greedy accept never has to be undone.',
    steps: [
      'Sort by end time and break ties by the smaller start, so a zero-length [e,e] comes after the longer intervals that end at e and can still follow one of them.',
      "Carry one number, lastEnd, seeded with the first sorted interval's own start so that interval always qualifies.",
      'Accept an interval only when its start >= lastEnd, then move lastEnd to its end; otherwise skip it and never reconsider.',
    ],
    mnemonic: 'Whoever leaves first frees the most room.',
    pitfall:
      'Sorting by start (or by shortest duration) instead of by end — with [1,4] [3,5] [0,6] [5,7] [3,8] [8,9] a start-order greedy takes [0,6] first, which blocks four intervals at once, leaves only [8,9], and answers 2 where end order answers 3.',
    edgeCases: [
      'Touching intervals are compatible: [1,4] then [4,7] passes start >= lastEnd, so a shared endpoint costs nothing.',
      'A container is exactly what end order rejects: with [1,4] [0,6] [5,7] the wide [0,6] finishes after [1,4] and is skipped, leaving room for [5,7] and an answer of 2.',
      'An empty list returns an empty list, and a single interval is always returned, however wide it is.',
      'A zero-length [3,3] fits after [1,3] because 3 >= 3 — but only when the tie on end 3 puts [1,3] first; taking [3,3] first moves lastEnd to 3 and shuts [1,3] out.',
    ],
    timeComplexity: 'O(n log n) for the sort, then one O(n) scan',
    spaceComplexity: 'O(n) to hold the sorted order, O(1) for the greedy state itself',
  },
  {
    id: 'prep-intervals-schedule-meetings',
    family: 'select',
    title: 'Schedule meetings',
    invariant:
      'Once the meetings are sorted by start, a pair that clears the neighbor test drags the end times up in the same order as the starts, so a meeting that clears its predecessor clears everything behind it too — which is why a single pass over neighboring pairs settles the whole calendar.',
    steps: [
      'Sort the meetings by start time; without that order no local comparison means anything.',
      'Walk i from 1 and compare only sorted[i].start against sorted[i − 1].end.',
      'Return false the instant sorted[i].start < sorted[i − 1].end; surviving every pair returns true.',
    ],
    mnemonic: 'Sort by start; a clash is always with your neighbor.',
    pitfall:
      'Skipping the sort and testing the input in the order given — [7,10] [2,4] then compares 2 against 10, reports a clash, and answers false for two meetings that never touch.',
    edgeCases: [
      'Back-to-back meetings do not clash: [1,5] and [5,8] pass because the test is the strict start < prevEnd.',
      'Zero or one meeting always answers true — the loop body never runs.',
      'A containing meeting is caught by the same test: sorted, [0,30] precedes [5,10] and 5 < 30 fails on the first pair.',
      'Two identical meetings [1,4] and [1,4] clash because 1 < 4 — meetings with equal starts always clash, whichever one the sort puts first.',
    ],
    timeComplexity: 'O(n log n) for the sort, then one O(n) pass',
    spaceComplexity:
      'O(n) for the sorted copy; sorting the input in place still leaves the sort’s own auxiliary space',
  },
  {
    id: 'prep-intervals-weighted-job-scheduler',
    family: 'select',
    title: 'Weighted job scheduler',
    invariant:
      'With the jobs sorted by end time, dp[i] is the best profit reachable using only the first i + 1 jobs, and every job that can run before job i (ending by its start) sits strictly earlier in that order — so the take branch only ever reads a cell that is already final.',
    steps: [
      'Sort the jobs by end time so each job’s compatible predecessors form a prefix of the array.',
      'Binary-search that prefix for p, the last index whose end <= this job’s start.',
      'Fill dp[i] = max(dp[i − 1], profit[i] + (p exists ? dp[p] : 0)); the answer is dp[n − 1].',
    ],
    mnemonic: 'Sort by end; take pays profit plus the best that already finished.',
    pitfall:
      'Adding dp[i − 1] to the take branch instead of dp[p] — job [2,100,200] starts at 2, so nothing may precede it, yet dp[i − 1] = 170 already pays for [1,3,50], [3,5,20] and [6,19,100], all of which overlap 2 to 100, and the answer comes out 370 instead of 200.',
    edgeCases: [
      'Touching jobs are compatible, so the search looks for end <= start: a job starting at 3 may follow one ending at 3.',
      'One fat job can beat every combination — [2,100,200] alone scores 200 while [1,3,50] + [3,5,20] + [6,19,100] reaches only 170.',
      'When no compatible predecessor exists the search returns −1 and the take branch is the bare profit, so guard that case instead of reading dp[−1].',
      'Equal end times need the search to return the last index with end <= start, not the first, or one of two jobs ending at 5 becomes invisible.',
    ],
    timeComplexity: 'O(n log n) — the sort plus one binary search per job',
    spaceComplexity: 'O(n) for the dp array and the sorted job order',
  },
  {
    id: 'prep-intervals-meeting-rooms-ii',
    family: 'sweep',
    title: 'Meeting Rooms II',
    invariant:
      'The answer is the largest number of meetings alive at any single instant, and that peak can only occur at a start, so a counter that rises only while the earliest unmatched end is still in the future holds that peak from the moment it is reached and never gives it back.',
    steps: [
      'Split the meetings into a starts array and an ends array, then sort each one on its own — the pairing between them is deliberately destroyed.',
      'Walk the starts carrying an endIdx into the ends: starts[i] < ends[endIdx] means nobody has left yet, so open another room.',
      'Otherwise a room has freed up — advance endIdx and reuse it, which leaves the count where it is; the count standing after the last start is the answer.',
    ],
    mnemonic: 'Starts and ends unpaired; the peak is the answer.',
    pitfall:
      'Charging a room per overlapping neighbor instead of sweeping the endpoints — with [0,30] [5,10] [15,20] the span [0,30] overlaps both of the others, so one room for it plus one each reports 3, missing that [5,10] has vacated by 10 and [15,20] simply moves into the room it left.',
    edgeCases: [
      'A meeting ending exactly when the next begins shares a room: with [1,5] and [5,9] the test reads 5 < 5 as false, so one room serves both.',
      'Nesting still costs rooms: [0,30] holding [5,10] needs 2, because both are alive at time 5.',
      'All-disjoint meetings answer 1 however many there are, and n identical meetings answer n.',
      'Because endIdx advances at most one place per start, the count never falls back once it has risen, so no separate maximum has to be tracked — the value after the last start is already the peak.',
    ],
    timeComplexity: 'O(n log n) for the two sorts, then one O(n) sweep',
    spaceComplexity: 'O(n) for the two endpoint arrays',
  },
  {
    id: 'prep-intervals-draw-skyline',
    family: 'sweep',
    title: 'Draw skyline',
    invariant:
      'A key point exists only where the maximum of the currently active heights actually moves, so consecutive output points always carry different heights and the final point is always a drop to 0.',
    steps: [
      'Turn each building into two events, (left, −h) and (right, +h), and sort by (x, signed height): at one x every entry comes before any exit, taller entries first and lower exits first.',
      'Sweep the events keeping a multiset of active heights: add on entry, remove on exit.',
      'After each event compare the multiset’s maximum against the last emitted height and record (x, max) only when the two differ.',
    ],
    mnemonic: 'Enter negative, leave positive; print only when the roofline moves.',
    pitfall:
      'Emitting a point at every event rather than only on a change — with [2,9,10] [3,7,15] [5,12,12] the entry at x = 5 leaves the maximum at 15 and the exit at x = 9 leaves it at 12, so a per-event sweep prints six points including the duplicates (5,15) and (9,12) where only four are correct.',
    edgeCases: [
      'At a shared left edge the taller start must go first, and at a shared right edge the lower end must leave first — the (x, signed height) sort gives both; otherwise two key points land on one x, e.g. (1,2) then (1,3).',
      'A building entering under a taller one records nothing: [5,12,12] arrives at x = 5 while 15 is still active, so the roofline holds.',
      'At a shared x an entry must be handled before an exit, or two adjacent buildings show a false one-point drop to 0 between them.',
      'The sweep has to close: after the last exit only the ground height 0 remains, and (12,0) ends example 1 — omit it and the skyline never comes back down.',
    ],
    timeComplexity:
      'O(n log n) with a heap or balanced multiset over the 2n events; O(n²) when the active set is rescanned linearly',
    spaceComplexity: 'O(n) for the event list and the active-height multiset',
  },
  {
    id: 'prep-intervals-is-overlapped',
    family: 'geometry',
    title: 'Is overlapped',
    invariant:
      'Two axis-aligned rectangles share area exactly when their shadows overlap on the x axis and on the y axis independently, so the 2-D question is two 1-D interval questions joined by AND — and one failing axis already settles it.',
    steps: [
      'Read each rectangle as two shadows, x from p1.x to p2.x and y from p1.y to p2.y — p1 and q1 are the bottom-left corners, p2 and q2 the top-right ones.',
      'Test the x shadows with min(p2.x, q2.x) > max(p1.x, q1.x).',
      'Test the y shadows the same way and AND the verdicts; either one failing means no overlap.',
    ],
    mnemonic: 'Two shadows, and both of them must overlap.',
    pitfall:
      'Testing whether any corner of one rectangle lies inside the other — a tall thin rectangle crossing a wide flat one makes a plus sign whose eight corners all lie outside, so the corner test answers no overlap for two rectangles that plainly share a square of area.',
    edgeCases: [
      'Rectangles touching along an edge share zero area: x shadows [1,6] and [6,9] give min 6 > max 6 as false, so the strict > answers no; only swap to >= if touching is meant to count.',
      'One rectangle entirely inside another overlaps, and the shadow test says so on both axes without any corner comparison.',
      'Agreeing on one axis proves nothing: [1,1]–[3,8] against [5,2]–[9,6] shares y from 2 to 6, but its x shadows [1,3] and [5,9] are disjoint, so the answer is no.',
      'Rectangles that meet only at a corner, like (0,0)–(2,2) and (2,2)–(4,4), fail the strict test on both axes (2 > 2 is false), so the answer is no.',
    ],
    timeComplexity: 'O(1) — two min/max pairs and two comparisons, whatever the coordinates',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-intervals-is-square',
    family: 'geometry',
    title: 'Is square',
    invariant:
      'With integer coordinates, four points form a square exactly when their six pairwise squared distances take only two values — the smaller appearing four times, the larger twice, and the smaller nonzero — and that census is the same whatever order the points arrive in.',
    steps: [
      'Compute all six pairwise squared distances and tally them, keeping squares so no floating point ever enters.',
      'Take side as the smallest and diag as the largest of p1’s three distances — a corner is two sides and one diagonal away from the others, in any order — and reject when side is 0.',
      'Accept only when side is counted 4 times, diag is counted 2 times, and side differs from diag.',
    ],
    mnemonic: 'Six distances, two values: four sides and two diagonals.',
    pitfall:
      'Assuming the points arrive in cyclic order and measuring consecutive pairs — given (0,0), (2,2), (0,2), (2,0) the consecutive links read 8, 4, 8, 4, so a "four equal sides" test rejects a perfectly real square.',
    edgeCases: [
      'A 3 by 1 rectangle yields three keys — 1, 9 and 10, each twice — so side = 1 is counted only twice and the answer is false.',
      'Four identical points give six zeros, so side = min(0, 0, 0) = 0 and the answer is false before anything is tallied.',
      'The rhombus (0,1), (2,2), (4,1), (2,0) has four sides of 5 but diagonals 16 and 4, so diag = 16 is counted once and the answer is false.',
      'Real square roots invite 2.0000000001 != 2.0, while the six squared integers compare exactly — never take the root.',
    ],
    timeComplexity: 'O(1) — six distances and a tally of at most six keys',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-intervals-distance-of-nearest-stores',
    family: 'geometry',
    title: 'Distance of nearest stores',
    invariant:
      'Squared distance ranks points in exactly the same order as real distance, so the nearest store is found without a single square root, and each customer’s answer depends only on its own scan of the stores.',
    steps: [
      'For each customer open a fresh best — ∞, or the reference’s −1 meaning “nothing measured yet” — never 0 and never carried in from the previous customer.',
      'For every store compute dx*dx + dy*dy and keep the smaller of it and best.',
      'Emit one best per customer; the customers are independent, so nothing at all survives between them.',
    ],
    mnemonic: 'Compare squares; the root never changes the order.',
    pitfall:
      'Declaring best once outside the customer loop — the 2 that customer (1,1) earns at store (0,0) survives into customer (3,2)’s scan, where 13 and 5 are both larger and neither replaces it, so the output reads [2, 2] instead of [2, 5].',
    edgeCases: [
      'A customer standing on a store measures dx = dy = 0 and answers 0; starting best at 0 instead of ∞ (or the −1 marker) would make every customer answer 0.',
      'Ties are harmless: stores at (0,0) and (2,0) both measure 1 from a customer at (1,0), and only the distance is returned, so either store yields 1.',
      'Squared distances grow fast — coordinates near 10^5 square to 10^10 — so the accumulator needs 64 bits even when the inputs fit in 32.',
      'With no stores at all best never leaves its −1 sentinel and the reference returns −1 for every customer, so the input must hold at least one store.',
    ],
    timeComplexity: 'O(s · c) — every customer measured against every store',
    spaceComplexity: 'O(1) beyond the output list of one distance per customer',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  INTERVAL_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireIntervalProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book interval problem is missing: ${id}`);
  return problem;
}
