import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical design-store memory records.
 *
 * Design problems have no memory palace to adapt: the catalog carries a
 * one-line recipe ("update stamp or choke the spam demon") and nothing that
 * states what stays true while the two structures move. Every record below is
 * therefore authored here rather than generated, because the whole topic is one
 * idea repeated — a design keeps two structures whose agreement is the
 * invariant, and every bug in the topic is the moment one of them is updated
 * and the other is not.
 *
 * Ids are catalog item ids; `studioItemId` carries the plugin id that "Open
 * problem" resolves when it differs.
 */
const DESIGN_STORE_SCENE_PROBLEMS = [
  {
    id: 'lru-cache-core',
    family: 'paired-structures',
    title: 'LRU Cache',
    invariant:
      'The map and the list always hold exactly the same key set, and the list’s front-to-back order is exactly most-recently-used to least — so the node just inside the tail is always the legal victim, without any scan or timestamp.',
    steps: [
      'get(k): a miss returns −1 and changes nothing; a hit unlinks its node from wherever it sits and relinks it directly behind the head sentinel.',
      'put(k, v) on an existing key overwrites its node’s value and moves that node to the front; the size does not change, so nothing is evicted.',
      'put(k, v) on a new key: if the map already holds capacity keys, unlink tail.prev and delete its key from the map in the same breath, then link a fresh node at the front and file it in the map.',
    ],
    mnemonic: 'Touch it and it jumps to the front; overflow bites the tail.',
    pitfall:
      'Unlinking the evicted node but leaving its key in the map — after put(3,3) evicts key 2 at capacity 2, a map that still holds 2 hands get(2) a node that no longer sits in the list, so it answers 2 instead of −1 and the map grows without bound.',
    edgeCases: [
      'put on a key already present must not grow the size: put(1,1) then put(1,9) at capacity 2 leaves one node holding 9, moved to the front, and evicts nothing.',
      'Capacity 1: every put of a new key evicts the one key already held, while a put on that same key only overwrites it — the cache always holds the most recently put key.',
      'get on a miss creates nothing — get(4) returns −1 and leaves the recency order exactly as it was.',
      'The victim is tail.prev, not tail: with head and tail sentinels the real LRU sits one step inside, and unlinking the tail sentinel itself follows its nil next pointer and crashes.',
    ],
    timeComplexity:
      'O(1) per get and put — the map finds the node, the list relinks it without a walk',
    spaceComplexity: 'O(capacity) — one node and one map entry per stored key',
    studioItemId: 'prep-design-lru-cache',
  },
  {
    id: 'prep-design-insert-delete-getrandom-o1',
    family: 'paired-structures',
    title: 'Insert Delete GetRandom O(1)',
    invariant:
      'The array holds every live value exactly once with no holes, and the map says where: pos[array[i]] === i for every index i, so drawing a uniform index is the same thing as drawing a uniform member.',
    steps: [
      'insert(v): return false when the map already knows v; otherwise append v to the array and record pos[v] = array.length − 1.',
      'remove(v): read i = pos[v], copy the last value into slot i and set pos of that moved value to i, then pop the array and delete pos[v].',
      'getRandom(): draw one index uniformly from 0 to n − 1 and return array[index] — no rejection loop, because the array is hole-free.',
    ],
    mnemonic: 'Delete by hauling the tail into the hole.',
    pitfall:
      'Moving the last value into the hole but never repairing its index — removing 2 from [1,2,3] slides 3 into slot 1, and a map still saying pos[3] = 2 points one slot past the end, so the next remove(3) writes into a slot that no longer exists.',
    edgeCases: [
      'Removing the last element is the degenerate swap: pos[v] already equals array.length − 1, so the copy is a self-assignment and only the pop and the map delete matter.',
      'insert of a value already present returns false and changes nothing — the map is the only membership test, never a scan of the array.',
      'Removing down to empty leaves array.length 0; getRandom is only called on a non-empty set, because drawing an index from an empty range fails (Go rand.Intn(0) panics).',
      'One index per value means duplicates are unsupported: this design answers a set, and a multiset needs a set of indices per value plus a rule for which one the swap repairs.',
    ],
    timeComplexity: 'O(1) average per insert, remove and getRandom — the array never shifts',
    spaceComplexity: 'O(n) — the array of live values plus one map entry each',
  },
  {
    id: 'prep-design-snapshot-array',
    family: 'versioned-store',
    title: 'Snapshot Array',
    invariant:
      'Each index owns a private list of (snapId, value) pairs in strictly increasing snapId order, so get(i, s) is the rightmost pair whose snapId is ≤ s — history is stored per index, never as a copy of the whole array.',
    steps: [
      'set(i, v): if the last pair on index i already carries the current snapId, overwrite its value in place; otherwise append a fresh (snapId, v) pair.',
      'snap(): return the current snapId and then increment it — no index is touched and nothing is copied.',
      'get(i, s): binary-search index i’s pair list for the rightmost snapId ≤ s and return that value — the (0, 0) pair every list starts with guarantees one exists.',
    ],
    mnemonic: 'Stamp the write, then hunt the last stamp that is not too new.',
    pitfall:
      'Searching for an exact snapId — after set(0,5), snap(), snap(), index 0 holds only the pair stamped 0, so get(0,1) finds no pair stamped 1 and misses the answer 5; take the rightmost pair stamped ≤ s instead.',
    edgeCases: [
      'An index never written still holds only its seed pair (0, 0), so get on it answers 0 for every snapId.',
      'A snapId older than every write on that index also answers 0 — get(0,0) is 0 when index 0 was first written after snap 3.',
      'Two snap calls with no set between them cost nothing and store nothing; ids 0 and 1 simply resolve to the same pair.',
      'The search wants the rightmost pair with snapId ≤ s, not an exact match: with stamps 0 and 5 on index 0, get(0,7) answers the value stamped 5.',
    ],
    timeComplexity: 'O(1) per set and snap · O(log u) per get, u = writes recorded on that index',
    spaceComplexity:
      'O(n + total writes) — one list per index, one pair per distinct (index, snap)',
  },
  {
    id: 'prep-design-version-control-snapshot',
    family: 'versioned-store',
    title: 'Version control snapshot',
    invariant:
      'history[v] is a complete map — every key as it stood after the v-th set, with history[0] the empty start — and once appended it is never mutated again, so a get names one version and reads one page without consulting any other.',
    steps: [
      'Start history as [{}], so version 0 is the empty map and the k-th set creates version k.',
      'set(k, v): copy the newest map, write k into the copy, and append the copy — the previous layer is left byte for byte as it was.',
      'get(k, version): reject a version outside 0 … latest, then read k in history[version], answering (value, true), or (0, false) when that sealed page never held it.',
    ],
    mnemonic: 'Copy the top page, write on the copy, staple it on.',
    pitfall:
      'Appending the same map object instead of a copy — history[0] and history[1] then reference one page, so set(b,2) makes get(b, 0) answer 2 and every past version silently gains keys it never had.',
    edgeCases: [
      'A version past the last write is out of range, not "the latest": after two sets (versions 0–2), get(a, 5) must answer (0, false) rather than fall back to history[2].',
      'Overwriting a key still costs a whole layer — set(a,1) then set(a,9) appends two maps, and get(a, 1) must still answer 1.',
      'A miss means "not on this page", never "not in the store": after set(a,1) then set(b,2), get(b, 1) answers (0, false) because version 1 was sealed before b arrived.',
      'Copying every layer costs O(keys) per set, so m writes over k keys hold O(m·k) entries — structural sharing, or the per-key pair lists of Snapshot Array, is the fix when that bites.',
    ],
    timeComplexity: 'O(keys) per set to copy the layer · O(1) per get once the version is indexed',
    spaceComplexity: 'O(versions × keys) with full copies; O(changes) with structural sharing',
  },
  {
    id: 'prep-design-range-module',
    family: 'span-store',
    title: 'Range Module',
    invariant:
      'The registry is a sorted list of half-open [start, end) segments that are disjoint and never even touch, so a range is tracked exactly when one single segment contains all of it.',
    steps: [
      'add(l, r): copy the segments that end before l, absorb every following segment that starts ≤ r into one span from min(start, l) to max(end, r), then copy the rest after it.',
      'query(l, r): binary-search the first segment whose end > l and answer true only when it starts ≤ l and ends ≥ r — one segment must cover the whole request.',
      'remove(l, r): clip each overlapping segment, keeping the left piece [start, l) and the right piece [r, end) whenever they are non-empty.',
    ],
    mnemonic: 'Absorb on add, clip on remove, never let two segments touch.',
    pitfall:
      'Answering query(12, 18) true because 12 and 18 are each covered by something — after remove(14,16) the segments are [10,14) and [16,25), both endpoints land inside a segment, and the hole between them makes the true answer false.',
    edgeCases: [
      'Touching ranges merge: add(10,20) then add(20,30) leaves the single segment [10,30), because half-open ends make 20 the same boundary.',
      'Before any add the registry is empty, so every query(l, r) is false — the search finds no segment at all.',
      'remove(14,16) inside [10,25) splits one segment into two, so a remove can raise the segment count rather than only lowering it.',
      'add(15,25) over [10,20) has to absorb rather than append — [10,20) and [15,25) would overlap, and query(12,22) would then read [10,20) alone and wrongly answer false.',
    ],
    timeComplexity:
      'O(n) per add and remove — one pass rebuilds the segment list — and O(log n) per query',
    spaceComplexity: 'O(n) — one segment per disjoint tracked span',
  },
  {
    id: 'prep-design-my-calendar-i',
    family: 'span-store',
    title: 'My Calendar I',
    invariant:
      'Every accepted booking is disjoint from every other, so a new booking is legal exactly when the strict test start < otherEnd && otherStart < end fails against every stored booking.',
    steps: [
      'Keep every accepted booking in a list, and for a new [start, end) walk the whole list.',
      'Test each stored booking with the strict pair start < otherEnd && otherStart < end; the first hit is a clash.',
      'Reject and change nothing on a clash; otherwise append the interval and return true.',
    ],
    mnemonic: 'Share a middle, lose the booking; touch an end, keep it.',
    pitfall:
      'Writing the overlap test with ≤ — start <= otherEnd && otherStart <= end fires on 20 ≤ 20 and rejects [20,30) against [10,20), so the example returns true, false, false instead of true, false, true.',
    edgeCases: [
      'Touching is not overlapping: [10,20) then [20,30) both succeed, because the strict test asks 10 < 30 and 20 < 20, and the second is false.',
      'A booking strictly inside an existing one, [12,15) against [10,20), overlaps and is rejected — containment is a form of overlap, not a separate case.',
      'A booking that swallows an existing one, [5,25) against [10,20), overlaps too; the test is symmetric, so neither side has to be the shorter interval.',
      'The first booking on an empty calendar always succeeds: the scan finds nothing to clash with.',
    ],
    timeComplexity:
      'O(n) per booking, O(n²) over n calls; keeping bookings sorted cuts the search to O(log n)',
    spaceComplexity: 'O(n) — one interval per accepted booking',
  },
  {
    id: 'prep-design-logger-rate-limiter',
    family: 'span-store',
    title: 'Logger Rate Limiter',
    invariant:
      'The map holds, for each message, the timestamp of the last call that was actually printed — never the last call attempted — so a message prints exactly when now − stored ≥ 10.',
    steps: [
      'Look the message up: a message with no stamp at all has never printed and prints immediately.',
      'Compare timestamp − stored against 10 and return false when it is smaller, leaving the map untouched.',
      'Only on an accepted print, write the new timestamp over the old one and return true.',
    ],
    mnemonic: 'Stamp only what you print.',
    pitfall:
      'Rewriting the stamp on a refused call — "foo" at 1 prints, at 8 is refused but drags the stamp to 8, so the call at 11 measures 3 and is refused too, and a message repeating every nine seconds is silenced forever.',
    edgeCases: [
      'The far boundary is inclusive: printed at 1, "foo" prints again at exactly 11, because 11 − 1 = 10 is not less than 10.',
      'Messages never interact — "bar" at 5 prints while "foo" is still suppressed, because the clock is stored per key rather than globally.',
      'The first sighting of a message must print, and a map defaulting to 0 gets that wrong: "foo" at t=1 measures 1 − 0 = 1, under ten, and is refused, so with last-printed stamps absence needs its own test (storing the next allowed time, timestamp + 10, makes a 0 default safe).',
      'Timestamps arrive non-decreasing, so nothing needs reordering; the real cost is that the map never shrinks — m distinct messages means m stamps kept unless old ones are swept.',
    ],
    timeComplexity: 'O(1) average per message — one map read and at most one map write',
    spaceComplexity: 'O(m) — one timestamp per distinct message ever accepted',
  },
  {
    id: 'prep-design-design-parking-system',
    family: 'counter-store',
    title: 'Design Parking System',
    invariant:
      'Three counters hold exactly the free spaces left of each size, so slots[type] is never negative and never rises above the capacity it started at — no plate, car or slot number is remembered.',
    steps: [
      'Seed a three-slot counter indexed by carType 1, 2 and 3 from the constructor’s big, medium and small.',
      'addCar(t): read slots[t] and return false without touching anything when it is already 0.',
      'Otherwise decrement slots[t] and return true — a car never spills into a space of another size.',
    ],
    mnemonic: 'Read the one counter, then spend it or refuse.',
    pitfall:
      'Guarding with slots[t] >= 0 instead of slots[t] > 0 — the small counter starts at 0, so 0 ≥ 0 passes, the type-3 car is waved through and answered true where the example needs false, and the counter is left at −1 holding a car in a space that never existed.',
    edgeCases: [
      'A size that starts at 0 refuses every car of that type: with small 0, car type 3 answers false and the counters stay 1/1/0, because a refusal spends nothing.',
      'Types never substitute: a big car is refused once big is spent, even while medium or small spaces are still free.',
      'All three capacities may be 0, so the lot refuses from the very first call and the counters never move at all.',
      'There is no removeCar here, so counters only fall; add one and the cap starts to matter — an increment must never push a counter past its starting capacity.',
    ],
    timeComplexity: 'O(1) per addCar — one array read and at most one decrement',
    spaceComplexity: 'O(1) — three counters, whatever the traffic',
  },
  {
    id: 'prep-design-design-tic-tac-toe',
    family: 'counter-store',
    title: 'Design Tic-Tac-Toe',
    invariant:
      'Each of the 2n + 2 lines carries one signed running total — +1 per player-1 mark, −1 per player-2 mark — so a line is won exactly when its total reaches +n or −n, and no cell is ever read back.',
    steps: [
      'Turn the player into delta = +1 or −1 and add it to rows[row] and cols[col].',
      'Add it to diag when row == col, and to anti when row + col == n − 1 — the center of an odd board takes both.',
      'Compare |rows[row]|, |cols[col]| and both diagonal totals with n: any match means this move completed a line, so return player; otherwise return 0.',
    ],
    mnemonic: 'One move, at most four counters; ±n crowns.',
    pitfall:
      'Writing the anti-diagonal test as col == n − row — on a 3×3 board that names (0,3), which is off the board entirely, so the real anti-diagonal (0,2), (1,1), (2,0) never accumulates and an anti-diagonal win is never reported.',
    edgeCases: [
      'The center of an odd board sits on both diagonals: (1,1) on 3×3 updates diag and anti, so one move changes four counters.',
      'The two players share one signed total per line, so a line holding one mark from each rests at 0 — correct, because neither can ever win it.',
      'On a 2×2 board the anti-diagonal is row + col = 1: player 1 at (0,1) and (1,0) drives it to +2 and wins on the third move of [(0,1) P1, (0,0) P2, (1,0) P1].',
      'In the example the last move (0,2) lifts row 0 to +3 and returns 1, while column 2 sits at +1 and the anti-diagonal at 0 after player 2 took the center.',
    ],
    timeComplexity: 'O(1) per move — at most four counter updates and four comparisons',
    spaceComplexity: 'O(n) — 2n + 2 line totals, never the n² board',
  },
  {
    id: 'prep-design-detect-squares',
    family: 'counter-store',
    title: 'Detect Squares',
    invariant:
      'Every added point lives in a frequency map keyed by (x, y), so a square through the query point is decided by counting three named partners — pairs of points are never enumerated against each other.',
    steps: [
      'add(p): increment count[(x, y)], so a repeated point raises its count instead of being discarded.',
      'count(qx, qy): walk the stored points and keep only those with px != qx and |py − qy| == |px − qx| — each survivor is a diagonal corner.',
      'Add count[(px, py)] × count[(qx, py)] × count[(px, qy)] to the running total; the query point’s own count never enters the product.',
    ],
    mnemonic: 'Pick the diagonal corner; the other two are forced.',
    pitfall:
      'Skipping the px != qx guard — the query point passes its own side test with length 0, so once (1,1) has been added beside (0,0), (0,1) and (1,0), count(1,1) counts that flat square too and answers 2 where the one real square makes it 1.',
    edgeCases: [
      'Duplicates multiply: adding (0,0) a second time makes count(1,1) answer 2, because each corner contributes its own multiplicity.',
      'A candidate sharing a row or column is rejected — with (0,0), (0,1), (1,0) stored, only (0,0) differs from (1,1) in both coordinates.',
      'The query point need not have been added: count(1,1) answers 1 even though (1,1) was never inserted, and its own frequency must stay out of the product.',
      'Axis-aligned only — (1,0), (2,1) and (0,1) with query (1,2) form a tilted square and answer 0, because the corners the rule demands, such as (1,1), were never added.',
    ],
    timeComplexity: 'O(1) per add · O(p) per count over the p distinct stored points',
    spaceComplexity: 'O(p) — one frequency entry per distinct point',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  DESIGN_STORE_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireDesignStoreProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book design-store problem is missing: ${id}`);
  return problem;
}
