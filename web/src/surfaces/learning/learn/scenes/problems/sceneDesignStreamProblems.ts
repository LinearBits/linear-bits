import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical records for the streaming half of the design topic.
 *
 * The catalog carries these ten as design exercises whose briefs are generated
 * from a one-line recipe ("pop ghosts until map confirms live price crowns the
 * top"), which is a slogan rather than an invariant. A design problem is judged
 * on what its two structures promise each other between calls, so the records
 * below are authored by hand: each invariant names the state that survives a
 * return, and each pitfall names the line that breaks it and the wrong answer
 * that follows. Families group facing pages — three resumable cursors, two
 * weighted picks, four lazy heaps and one swept timeline.
 */
const DESIGN_STREAM_SCENE_PROBLEMS = [
  {
    id: 'prep-design-rle-iterator',
    family: 'resumable-cursor',
    title: 'RLE Iterator',
    invariant:
      'The pair sitting under idx still owns encoding[idx] unconsumed copies of encoding[idx + 1], so the entire exhausted prefix of the stream is recorded in nothing but that one index and that one decremented count.',
    steps: [
      'While n is strictly greater than the count left at idx, spend the whole pair: subtract encoding[idx] from n and slide idx forward by two.',
      'The pair that survives that loop covers the rest, so subtract n from encoding[idx] in place and return encoding[idx + 1] without moving idx at all.',
      'If idx runs off the end while n is still owed, the stream is exhausted: return −1 and leave idx parked past the end so every later call agrees.',
    ],
    mnemonic: 'Spend whole pairs, bite into one; the bitten pair stays put.',
    pitfall:
      'Sliding idx forward by two on the pair that only partly covers the request — next(4) on [3,0,2,2,1,1] then eats the three 0s and both 2s, throwing away the leftover 2, so the following next(2) finds only the single 1 and answers −1 instead of 1.',
    edgeCases: [
      'The spend guard must be strict (n > count): next(3) on [3,0,2,2,1,1] stops on the 3 × 0 pair and answers 0, while an n ≥ count guard spends that pair too and answers 2; a zero-count pair such as [0,5,3,7] is spent by every next(n) with n ≥ 1 and never answers one.',
      'A pair drained to exactly 0 stays under idx rather than being removed; the next call steps over it on its first guard test, so no copy is ever counted twice.',
      'next(0) consumes nothing and returns the value of the pair currently under idx — 0 for [3,0,2,2,1,1] — and only reports −1 once idx has already run off the end.',
      'Counts reach 10⁹, so the loop must subtract whole counts rather than stepping one element at a time; after the two calls in the example a third next(1) returns −1 forever, because the reel never rewinds.',
    ],
    timeComplexity:
      'O(r) index movement in total across every call for r pairs, plus O(1) work per next beyond that',
    spaceComplexity: 'O(1) extra — the counts are decremented inside the encoding array itself',
  },
  {
    id: 'prep-design-read-n-characters-given-read4-ii-call-multiple-times',
    family: 'resumable-cursor',
    title: 'Read N Characters Given Read4 II - Call Multiple Times',
    invariant:
      'Between calls the object owns a four-slot tin plus two numbers — how many characters read4 last delivered and how many of those have already been handed out — so every character read4 ever produced sits either in a caller’s buffer or still in that tin, never both and never neither.',
    steps: [
      'Serve from the tin first: while the request is unfilled and the tin still holds unread characters, copy one out and advance the read offset.',
      'Refill only once the tin is empty: call read4, store how many characters came back, reset the offset to zero, and stop the whole Read when that count is 0.',
      'Stop at n even in the middle of a tin, leaving the unread suffix and both numbers exactly where they stand for the next call to find.',
    ],
    mnemonic: 'Drain the tin before refilling it; whatever is left stays in the tin.',
    pitfall:
      'Calling read4 at the top of every Read — the second Read(3) over the chunk "abc" overwrites the tin still holding b and c with read4’s empty result, so those two characters vanish and the call answers 0 instead of 2.',
    edgeCases: [
      'Reads of 1, 3 and 1 over the single chunk "abc" answer 1, 2 and 0: the second call is short because the file ended, not because the tin was empty.',
      'Read(3) over the file "abcd" takes one read4 call and stops mid-tin, so d stays behind and the following Read(2) serves it from the tin before read4 reports 0 and ends that call at 1.',
      'read4 returns fewer than four characters only at the end of the file, and the next call returns 0 — stopping only on 0 costs at most one extra read4 call and never ends a Read early.',
      'Read(0) returns 0 without calling read4: the copy loop never runs, so the tin and its offset stay exactly as the previous call left them.',
    ],
    timeComplexity: 'O(n) per Read — each character is copied out of the tin exactly once',
    spaceComplexity: 'O(1) — a fixed four-character tin plus a fill count and a read offset',
  },
  {
    id: 'prep-design-dot-product-of-two-sparse-vectors',
    family: 'resumable-cursor',
    title: 'Dot Product of Two Sparse Vectors',
    invariant:
      'Each vector is stored as its nonzero (index, value) pairs in strictly increasing index order, so a product term can only come from an index listed by both — an index listed by only one vector is stepped past alone and adds 0, and the zeros are never visited at all.',
    steps: [
      'Compress on construction: keep (index, value) for every nonzero entry, so [1,0,0,2,3] becomes three pairs and [0,3,0,4,0] becomes two.',
      'Walk both lists with one cursor each; when the two stored indices are equal, add the product of the values and advance both cursors.',
      'When the indices differ, advance only the cursor on the smaller index — the larger one may still find its partner further along.',
    ],
    mnemonic: 'Equal indices multiply; the smaller index walks alone.',
    pitfall:
      'Zipping the two compressed lists position by position instead of by stored index — pairing 0:1 with 1:3 and 3:2 with 3:4 totals 3 + 8 = 11, when index 3 is the only one both vectors list and the answer is 8.',
    edgeCases: [
      'Disjoint supports ([1,0] against [0,3]) never let the two cursors meet, so the walk ends with a sum of 0 without a single multiplication.',
      'An all-zero vector compresses to an empty list, so the loop condition must test both lists non-empty before reading either cursor.',
      'When one pair list is far longer than the other (a ≫ b), binary-search each of the short list’s b indices inside the long one: O(b log a) instead of the merge’s O(a + b).',
      'The pairs must be built by one left-to-right pass so the index lists stay strictly increasing; duplicate or out-of-order indices silently break the merge and drop terms.',
    ],
    timeComplexity:
      'O(a + b) per dot product for a and b nonzero entries, after one O(n) compression',
    spaceComplexity: 'O(a + b) holding only the nonzero pairs, never the zeros',
  },
  {
    id: 'prep-design-random-pick-index',
    family: 'weighted-pick',
    title: 'Random Pick Index',
    invariant:
      'After the scan has met k occurrences of the target, the index currently held is uniformly distributed over exactly those k occurrences — a property that is already true before the array has been finished, which is why the k-th arrival takes the seat with probability 1/k.',
    steps: [
      'Scan left to right counting only the positions where nums[i] equals the target; every other position stays out of the draw entirely.',
      'On the k-th match, replace the held index with i with probability 1/k, and keep whatever is held otherwise.',
      'Return the index held when the scan ends — no second pass, no stored list, and no rejection loop.',
    ],
    mnemonic: 'The k-th match wins the seat one time in k.',
    pitfall:
      'Replacing on a coin flip instead of with probability 1/k — even with the first match always seated, on [1,2,3,3,3] the matches at 2, 3 and 4 then come back with probabilities 1/4, 1/4 and 1/2, so index 4 alone is as likely as the other two together (flip for the first match too and −1 survives one time in eight).',
    edgeCases: [
      'A target occurring once ([1,2,3,3,3] with target 1) drives k to 1 and returns index 0 every time, because a draw from 0..0 can only be 0.',
      'A target occurring at every position makes all n indices eligible, and the reservoir still runs in O(1) space where a precomputed bucket would store n integers.',
      'The statement guarantees the target exists; without it the scan ends with k = 0 and returns the initial −1, never a real-looking index such as 0.',
      'Repeated picks must be independent draws — caching the last answer, or reseeding the generator with the same seed on every call, turns a uniform sampler into a constant.',
    ],
    timeComplexity:
      'O(n) per pick with the reservoir scan; O(1) per pick if a value → indices map is built once in O(n)',
    spaceComplexity: 'O(1) for the reservoir scan, O(n) if the index buckets are materialized',
  },
  {
    id: 'prep-design-random-pick-with-weight',
    family: 'weighted-pick',
    title: 'Random Pick with Weight',
    invariant:
      'The prefix array cuts 1..total into disjoint ticket ranges that tile it exactly once, index i owning prefix[i − 1] + 1 through prefix[i], so a uniform ticket lands on index i with probability w[i]/total by construction rather than by rejection.',
    steps: [
      'Build the prefix sums once in the constructor: [1,3] becomes [1,4], and the last entry is the total.',
      'Draw a uniform integer ticket in 1..total rather than 0..total − 1, because the ranges start at 1 exactly where prefix sums do.',
      'Binary-search the first prefix entry that is at least the ticket and return its index — a lower-bound search, never an exact-match one.',
    ],
    mnemonic: 'Stack the weights into a ruler, then take the first mark the ticket cannot pass.',
    pitfall:
      'Drawing the ticket from 0..total − 1 while keeping the prefix[mid] ≥ ticket test — on weights [1,3] the tickets 0 and 1 both resolve to index 0, so index 0 comes back half the time instead of a quarter.',
    edgeCases: [
      'A single weight ([5]) makes the prefix [5], every ticket in 1..5 resolves to index 0, and the search must terminate at lo = 0 without ever narrowing.',
      'A zero weight repeats its neighbor’s prefix entry and owns no tickets; only a first-match search skips it, while a search settling on the last equal entry would return the zero-weight index, which must never be drawn.',
      'Weights summing past 2³¹ overflow a 32-bit prefix, so keep the running total wide and compute mid as lo + (hi − lo) / 2.',
      'The prefix array belongs to the constructor: rebuilding it inside pickIndex turns an O(log n) query back into O(n) and throws away the whole point of the design.',
    ],
    timeComplexity: 'O(n) once to build the prefix array, then O(log n) per pickIndex',
    spaceComplexity: 'O(n) for the prefix array, O(1) per pick',
  },
  {
    id: 'prep-design-stock-price-fluctuation',
    family: 'lazy-heap',
    title: 'Stock Price Fluctuation',
    invariant:
      'The timestamp → price map is the only truth; both heaps may hold any number of stale slips, and a slip on top is live exactly when map[timestamp] still equals the price written on it, so no correction ever has to reach inside a heap.',
    steps: [
      'update(t, p): write map[t] = p, push the slip (p, t) onto both the max-heap and the min-heap, and keep the largest timestamp seen so current answers in O(1).',
      'maximum: peek the max-heap and pop while map[top.timestamp] differs from top.price; the first slip the map agrees with is the answer.',
      'minimum mirrors that on the min-heap — a corrected price leaves its ghost behind, and the ghost is only discarded once it surfaces at the top.',
    ],
    mnemonic: 'The map is the truth; the heaps hold slips until the map disowns them.',
    pitfall:
      'Returning the heap top without checking it against the map — after update(1,10), update(2,5) and a correction update(1,3), the max-heap still shows 10 on top, so maximum answers 10 forever instead of 5.',
    edgeCases: [
      'A correction that lowers the maximum must not move current: update(1,3) after update(1,10) leaves the largest timestamp at 2, so current stays 5.',
      'A correction to the largest timestamp does move current, so current must read map[maxTimestamp] rather than a price cached at update time.',
      'Two timestamps may legitimately hold the same price, so the liveness test compares a slip against map[timestamp] and never against a set of prices already seen.',
      'Each update pushes two slips and each slip is popped at most once, so cleaning a long run of ghosts in one maximum call is still amortized O(log n).',
    ],
    timeComplexity:
      'O(log n) per update, O(log n) amortized per maximum or minimum, O(1) for current',
    spaceComplexity: 'O(n) — the map plus one slip per update in each of the two heaps',
  },
  {
    id: 'prep-design-sequentially-ordinal-rank-tracker',
    family: 'lazy-heap',
    title: 'Sequentially Ordinal Rank Tracker',
    invariant:
      'After i gets the worst-first left pile holds exactly the best i + 1 locations (all of them while fewer exist) and the best-first right pile holds the rest, every item on the left outranking every item on the right — so the next get is always the left pile’s root.',
    steps: [
      'Rank by score descending with the name ascending as the tiebreak, so alameda beats branta when both score 3.',
      'add: if the left pile holds fewer than i + 1 locations, push the newcomer there; else if it outranks the left root, swap it in and push the displaced root onto the right pile; otherwise push it onto the right pile.',
      'get: return the left root — the (i + 1)-th best — then move the top of the right pile across, so the left pile again holds one more location than the number of gets.',
    ],
    mnemonic: 'The left root is the next answer, and every get moves the border one place right.',
    pitfall:
      'Ordering by score alone and letting insertion order settle ties — branta and alameda both score 3, so the first get returns branta and the two calls come back as branta, alameda instead of alameda, branta.',
    edgeCases: [
      'Names break score ties ascending, so branta and alameda both at 3 put alameda first; comparing names descending, or by length, inverts the pair.',
      'An add between two gets can outrank locations already returned: after the first get, add(aardvark, 5) pushes branta back to the right pile, and the second get returns alameda again — it is now the second best.',
      'get is specified against everything added so far, so an array sorted once at the first get is wrong the moment a later add belongs ahead of the cursor.',
      'The constraints never ask for more gets than adds, but get must skip the promotion when the right pile is empty — right after a single add, for instance.',
    ],
    timeComplexity:
      'O(log n) per add and per get with the two heaps; a sorted list with binary insertion is O(n) per add and O(1) per get',
    spaceComplexity: 'O(n) split across the two piles, one entry per location',
  },
  {
    id: 'prep-design-meeting-rooms-iii',
    family: 'lazy-heap',
    title: 'Meeting Rooms III',
    invariant:
      'When a meeting is considered, every room whose booking ended at or before its start has already been returned to the free set, so that set is exactly the rooms genuinely idle at that instant — and a delayed meeting always keeps its original duration, never its original end.',
    steps: [
      'Sort the meetings by start time and keep two structures: the free room numbers in ascending order, and the busy rooms in a heap keyed by the time they come free.',
      'Before each meeting, pop every busy room whose end time is at most this start and hand its number back to the free set.',
      'Take the smallest free room number when one exists; otherwise pop the earliest-ending busy room, breaking release-time ties by room number, and book it for the full duration from that release.',
    ],
    mnemonic:
      'Free rooms go by number, busy rooms go by clock, and a delay never shortens a meeting.',
    pitfall:
      'Booking a delayed meeting until its original end instead of for its original duration — [2,7] pushed to 5 would then free room 1 at 7 rather than 10, so [3,4] also takes room 1 and the answer comes back as room 1 with three meetings instead of room 0 with two.',
    edgeCases: [
      'Ties on the meeting count go to the lowest room number: rooms 0 and 1 each host two of the four meetings, so the answer is 0.',
      'Ties on release time go to the lowest room number too — both rooms free at 10, so [3,4] must take room 0, and that single choice is what makes the counts 2 and 2 rather than 1 and 3.',
      'A room whose booking ends exactly at a start is free for it (end ≤ start): with meetings [0,5], [1,3], [5,6] on two rooms, both rooms are free at 5, so [5,6] takes room 0 and the answer is 0 — a strict end < start test keeps room 0 busy and answers 1.',
      'Starts and durations both reach 5·10⁵ and delays stack across 10⁵ meetings, so the release clock outgrows 32 bits and must be held wide.',
    ],
    timeComplexity:
      'O(m log m) to sort plus O(m log n) over the two heaps, for m meetings and n rooms',
    spaceComplexity: 'O(n) for the free set, the busy heap and the per-room counters',
  },
  {
    id: 'prep-design-find-servers-that-handled-most-number-of-requests',
    family: 'lazy-heap',
    title: 'Find Servers That Handled Most Number of Requests',
    invariant:
      'Request i is offered servers starting at i mod k and walking forward with a single wrap, so the first free server at or after that point always takes it — and a request is dropped only when all k servers are still busy at its arrival time.',
    steps: [
      'Keep the busy servers in a heap keyed by release time and the free ids in an ordered set; before each request, release every server whose end time is at most this arrival.',
      'Look up the first free id at or after i mod k, and if that search finds nothing, wrap once and take the smallest free id overall.',
      'An empty free set means the request is dropped and no counter moves; otherwise remove the id, push it back as busy until arrival + load, and bump its counter.',
    ],
    mnemonic: 'Start at i mod k, walk forward, wrap once; nothing free means nothing counted.',
    pitfall:
      'Releasing only servers whose end time is strictly before the arrival: with k = 3, arrivals 1–6 and loads 4, 4, 3, 1, 2, 1, server 0 ends at 5 as request 4 arrives, so request 4 is dropped and the answer becomes [0] instead of [0,2].',
    edgeCases: [
      'A release time equal to the arrival frees the server: a server busy until 5 can take a request that arrives at 5, so the release test is end ≤ arrival.',
      'Request 4 arrives at 5 with the three servers busy until 6, 7 and 7, so it is dropped — a dropped request increments nothing and is never retried later.',
      'The wrap is one lap only: search the free ids at or after i mod k, then fall back to the smallest free id; scanning all k servers per request is O(nk) and times out at k = 10⁵.',
      'The answer is every server tied at the maximum, not one of them: counts 1, 2, 1 give [1], while counts 2, 2, 1 would give [0,1].',
    ],
    timeComplexity:
      'O(k + n log k) — O(k) to build the free-id tree and scan the counters, then one heap release pass and one Fenwick search per request',
    spaceComplexity: 'O(k) for the busy heap, the free set and the k counters',
  },
  {
    id: 'prep-design-amount-of-new-area-painted-each-day',
    family: 'swept-timeline',
    title: 'Amount of New Area Painted Each Day',
    invariant:
      'A cell is bare exactly when jump[i] = 0, and between days every cell in [i, jump[i]) is painted — so a hop never skips a bare cell, and each cell is counted once, by the first day that reaches it.',
    steps: [
      'Size jump[] by the largest end: cell i is the unit [i, i + 1), jump[i] = 0 means it is bare, and a day [s, e] owns cells s through e − 1.',
      'Walk i from s while i < e: a bare cell is painted, counted for this day, given jump[i] = i + 1, and i steps to i + 1.',
      'A painted cell is hopped: save nxt = jump[i], set jump[i] = e — all of [i, e) is painted by the end of the day — and continue from nxt.',
    ],
    mnemonic: 'Unpainted cells eat paint and hop; painted cells teleport past the block.',
    pitfall:
      'Looping s through e inclusive and painting cell e as well — day [1,4] then claims cells 1, 2, 3 and 4 and reports 4, so the touching day [4,7] finds cell 4 already painted and [[1,4],[4,7]] answers 4, 3 instead of 3, 3.',
    edgeCases: [
      'Touching but non-overlapping ranges share no cell: [[1,4],[4,7]] answers 3 and 3, because [1,4] owns cells 1 to 3 and [4,7] owns cells 4 to 6.',
      'Overlap is charged to the first day only: [[1,4],[2,5]] answers 3 and 1, since day 2 hops over cells 2 and 3 and paints only cell 4.',
      'A day entirely inside painted ground adds 0 — after [1,4] and [2,5] a third day [2,4] jumps from 2 to 5 in one hop and paints nothing at all.',
      'The jump array is sized by the largest coordinate, so coordinates beyond about 10⁵ or sparsely scattered ones want a sorted map of painted intervals rather than one slot per cell.',
    ],
    timeComplexity:
      'O((n + C) log C) worst case for n days and largest end C, near-linear in practice — each cell is painted once, and every hop repoints its cell to the day’s end',
    spaceComplexity: 'O(C) for the jump array, C = the largest end',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  DESIGN_STREAM_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireDesignStreamProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book design stream problem is missing: ${id}`);
  return problem;
}
