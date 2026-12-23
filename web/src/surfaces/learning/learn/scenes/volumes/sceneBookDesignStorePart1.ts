import { requireDesignStoreProblem } from '../problems/sceneDesignStoreProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const LRU_MOTIFS = [
  'recency-order',
  'evict-tail',
  'hash-brown-map',
  'back-coupling',
] as const satisfies readonly SceneMotifId[];

const GETRANDOM_MOTIFS = [
  'paired-index',
  'swap-with-last',
  'uniform-draw',
  'hash-brown-map',
] as const satisfies readonly SceneMotifId[];

const SNAPSHOT_MOTIFS = [
  'version-stamp',
  'sparse-pairs',
  'sorted-rails',
  'shadow-structure',
] as const satisfies readonly SceneMotifId[];

const VERSION_LOG_MOTIFS = [
  'copy-on-write',
  'version-stamp',
  'sealed-cell',
  'hash-brown-map',
] as const satisfies readonly SceneMotifId[];

const RANGE_MODULE_MOTIFS = [
  'span-registry',
  'sorted-rails',
  'merge-extend',
] as const satisfies readonly SceneMotifId[];

export const DESIGN_STORE_SCENE_ENTRIES_PART_1 = [
  {
    problem: requireDesignStoreProblem('lru-cache-core'),
    eyebrow: 'Freshest at the front',
    method: 'Map plus list · touch moves to head',
    accent: 'amber',
    requiredMotifIds: LRU_MOTIFS,
    samples: [
      {
        id: 'lru-touched-hops-front',
        title: 'Touched Hops Front',
        trigger: 'Touched? Unlink it, relink at head',
        story:
          'Keys 2 and 1 already hang behind the head when get(1) returns 1, and the node for key 1 is unlinked from the back of the row and relinked directly behind the head, leaving the order 1 then 2 with key 2 now the node one step inside the tail.',
        art: drawn({
          archetype: 'chain',
          // Two sentinels bracket the two live nodes, so the victim is always
          // the node one step inside the tail rather than the tail itself.
          caption: 'the touched node jumps',
          values: [0, 1, 2, 0],
          labels: ['head', 'key 1', 'key 2', 'tail'],
          // The relinked coupling: head now points straight at key 1.
          secondaryMarks: [0],
          marks: [2],
          focus: 1,
          cursors: [
            { at: 1, label: 'just used', tone: 'write', step: 0 },
            { at: 2, label: 'next victim', tone: 'read', step: 0 },
          ],
          band: { label: 'get(1) unlinks, then relinks behind head' },
          note: 'order: 1, 2',
        }),
        motifIds: [...LRU_MOTIFS, 'relinked-not-copied', 'dummy-head'],
      },
      {
        id: 'lru-map-holds-handle',
        title: 'Map Holds Handle',
        trigger: 'Need the node fast? Ask the map',
        story:
          'The map hands get(1) its node in a single lookup instead of walking the row, and that node’s backward pointer is what lets the unlink happen without ever hunting for the predecessor, which is the whole reason the list is doubly linked.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'one lookup, no walk',
          values: [1, 2, 0, 0, 0, 0],
          labels: ['key 1', 'key 2', '', '', '', ''],
          marks: [0],
          focus: 0,
          secondary: [1],
          secondaryLabels: ['get(1) → node'],
          cursors: [{ at: 1, label: 'key 2 untouched', tone: 'read', step: 0 }],
          band: { label: 'the map finds it; the list ranks it' },
          note: 'map: key → node',
        }),
        motifIds: [...LRU_MOTIFS, 'held-handle', 'shadow-structure'],
      },
      {
        id: 'lru-ghost-key',
        title: 'The Ghost Key',
        trigger: 'Evicted the node — did the key go too?',
        story:
          'put(3,3) finds capacity 2 full and unlinks key 2’s node from just inside the tail, but a delete that drops the node and forgets map[2] leaves a ghost entry pointing at a node outside the list, so get(2) answers 2 where the cache must answer −1.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'a key with no node',
          // Top lane: the list after the eviction. Bottom lane: the map, still
          // holding three keys for two nodes.
          values: [3, 1],
          labels: ['3 · MRU', '1 · LRU'],
          secondary: [1, 2, 3],
          secondaryLabels: ['key 1', 'key 2', 'key 3'],
          // The one honest coupling left: map key 3 still reaches the MRU node.
          // Key 2 is deliberately joined to nothing — that is the whole bug.
          marks: [0],
          secondaryMarks: [2],
          cursors: [{ at: 1, label: 'ghost', tone: 'pivot', lane: 'bottom', step: 0 }],
          band: { from: 0, to: 1 },
          note: 'get(2) must be −1',
        }),
        motifIds: [...LRU_MOTIFS, 'paired-index'],
      },
    ],
  },
  {
    problem: requireDesignStoreProblem('prep-design-insert-delete-getrandom-o1'),
    eyebrow: 'No holes, fair dice',
    method: 'Array plus map · delete by swapping the tail in',
    accent: 'ice',
    requiredMotifIds: GETRANDOM_MOTIFS,
    samples: [
      {
        id: 'getrandom-tail-fills-hole',
        title: 'Tail Fills Hole',
        trigger: 'Hole in the middle? Haul the tail in',
        story:
          'Removing 2 from the row 1, 2, 3 leaves a hole at slot 1, so the last value 3 is copied over it and the row is popped down to 1, 3 — nothing after the hole ever shifts, which is what buys the constant time.',
        art: drawn({
          archetype: 'rail',
          caption: 'the tail plugs the gap',
          values: [1, 2, 3],
          labels: ['1', '2', '3'],
          marks: [2],
          hollowMarks: [1],
          cursors: [
            { at: 1, label: 'hole at pos[2]', tone: 'write', step: 0 },
            { at: 2, label: 'last value', tone: 'right', step: -1 },
          ],
          band: { from: 1, to: 2, label: '3 slides into slot 1, then pop' },
          note: 'row becomes 1, 3',
        }),
        motifIds: [...GETRANDOM_MOTIFS, 'zero-tail'],
      },
      {
        id: 'getrandom-every-slot-equal',
        title: 'Every Slot Equal',
        trigger: 'No holes, so any index is fair',
        story:
          'With 1 and 3 the only survivors, getRandom draws index 0 or 1 with equal odds, so it returns 1 or 3 half the time each (this draw is 0, giving 1), and because the row carries no holes and no tombstones, a uniform index is already a uniform member.',
        art: drawn({
          archetype: 'rail',
          caption: 'two slots, equal odds',
          values: [1, 3],
          labels: ['1', '3'],
          marks: [0],
          cursors: [{ at: 0, label: 'randomIdx 0', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 1, label: 'every live value is 1 in 2' },
          note: 'size 2',
        }),
        motifIds: [...GETRANDOM_MOTIFS, 'rejection-redraw'],
      },
      {
        id: 'getrandom-index-left-stale',
        title: 'Index Left Stale',
        trigger: 'Moved a value — repair its index',
        story:
          'The row reads 1, 3 after the swap, but a map still saying pos[3] = 2 points one slot past the end, so the next remove(3) aims at a slot that no longer exists instead of slot 1, and over longer runs the row and the map drift apart until getRandom hands back values the set no longer holds.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the map points past the end',
          values: [1, 3],
          labels: ['slot 0 · 1', 'slot 1 · 3'],
          secondary: [0, 2],
          secondaryLabels: ['pos[1] = 0', 'pos[3] = 2'],
          marks: [1],
          secondaryMarks: [1],
          cursors: [{ at: 1, label: 'really at 1', tone: 'write', step: 0 }],
          band: { from: 0, to: 1 },
          note: 'row length is 2',
        }),
        motifIds: [...GETRANDOM_MOTIFS, 'index-not-value'],
      },
    ],
  },
  {
    problem: requireDesignStoreProblem('prep-design-snapshot-array'),
    eyebrow: 'History per index',
    method: 'Per-index pair list · binary-search the stamp',
    accent: 'amber',
    requiredMotifIds: SNAPSHOT_MOTIFS,
    samples: [
      {
        id: 'snapshot-stamp-the-write',
        title: 'Stamp The Write',
        trigger: 'Stamp the write, never copy the row',
        story:
          'set(0,5) files the pair snap 0 · 5 on index 0’s own list, snap() bumps the id to 1 without touching a single index, and set(0,6) appends snap 1 · 6 behind it so the list stays in rising snap order.',
        art: drawn({
          archetype: 'rail',
          caption: 'writes stamped, not copied',
          values: [5, 6],
          labels: ['snap 0 · 5', 'snap 1 · 6'],
          marks: [1],
          cursors: [{ at: 1, label: 'appended', tone: 'write', step: 0 }],
          band: { from: 0, to: 1, label: 'index 0 keeps its own history' },
          note: 'indexes 1 and 2 keep only (0, 0)',
        }),
        motifIds: [...SNAPSHOT_MOTIFS, 'sealed-cell'],
      },
      {
        id: 'snapshot-hunt-the-stamp',
        title: 'Hunt The Stamp',
        trigger: 'Want snap s? Take the last stamp ≤ s',
        story:
          'Index 0 carries pairs stamped 0, 2, 5 and 7, and get(0, 6) binary-searches for the rightmost stamp that is not newer than 6, landing on snap 5 and answering its value 8 rather than the newer 9 sitting beside it.',
        art: drawn({
          archetype: 'rail',
          caption: 'rightmost stamp not too new',
          values: [5, 6, 8, 9],
          labels: ['s0 → 5', 's2 → 6', 's5 → 8', 's7 → 9'],
          marks: [2],
          cursors: [
            { at: 1, label: 'mid', tone: 'pivot', step: 1 },
            { at: 2, label: 'last ≤ 6', tone: 'read', step: 0 },
          ],
          band: { from: 0, to: 2, label: 'stamps not newer than 6' },
          note: 'get(0, 6) = 8',
        }),
        motifIds: [...SNAPSHOT_MOTIFS, 'midpoint-probe', 'first-true-boundary', 'halving-window'],
      },
      {
        id: 'snapshot-one-stamp-twice',
        title: 'One Stamp Twice',
        trigger: 'Same snap on top? Overwrite it',
        story:
          'Two set calls land on index 0 between snaps, and appending a second pair leaves 5 and 9 both stamped snap 0, so a binary search for snapId 0 may settle on either pair and get(0, 0) stops being a fact at all.',
        art: drawn({
          archetype: 'stack',
          caption: 'two pairs, one stamp',
          values: [5, 9],
          secondary: [5, 9],
          secondaryLabels: ['both stamped 0'],
          marks: [1],
          cursors: [{ at: 1, label: 'should overwrite', tone: 'write', step: 0 }],
          note: 'get(0, 0) is ambiguous',
        }),
        motifIds: [...SNAPSHOT_MOTIFS, 'sealed-cell'],
      },
    ],
  },
  {
    problem: requireDesignStoreProblem('prep-design-version-control-snapshot'),
    eyebrow: 'A page per write',
    method: 'Stack of maps · copy before writing',
    accent: 'ice',
    requiredMotifIds: VERSION_LOG_MOTIFS,
    samples: [
      {
        id: 'versionlog-copy-the-page',
        title: 'Copy The Page',
        trigger: 'Copy the top page, then write on it',
        story:
          'set(a,1) copies the empty version 0 and staples it on as version 1 holding a:1, and set(b,2) copies that whole page, writes b:2 into the copy and staples it on as version 2, so the layers hold one and two entries and neither can disturb the other.',
        art: drawn({
          archetype: 'layers',
          caption: 'each version, a whole page',
          // Flat cells across the layers; `secondary` gives each layer's width.
          values: [1, 1, 2],
          labels: ['a: 1', 'a: 1', 'b: 2'],
          secondary: [0, 1, 2],
          secondaryLabels: ['v0', 'v1', 'v2'],
          marks: [0, 1],
          focus: 2,
          band: { label: 'v2 is v1 copied, plus b' },
        }),
        motifIds: [...VERSION_LOG_MOTIFS, 'snapshot-copy'],
      },
      {
        id: 'versionlog-one-version-read',
        title: 'One Version Read',
        trigger: 'Name the version, read one map',
        story:
          'get(a, 1) indexes straight to version 1’s page and reads a: 1 there without consulting version 2 at all, and asking that same page for b misses with (0, false), because the page was sealed before b was ever written.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'one version, one map',
          values: [1, 0, 0, 0],
          labels: ['a: 1', '', '', ''],
          marks: [0],
          focus: 0,
          secondary: [1],
          secondaryLabels: ['get(a, 1) → 1'],
          band: { label: 'version 1 never learned b' },
          note: 'get(b, 1) → (0, false)',
        }),
        motifIds: [...VERSION_LOG_MOTIFS, 'shadow-structure'],
      },
      {
        id: 'versionlog-shared-page',
        title: 'The Shared Page',
        trigger: 'Pushed the same object? The past moved',
        story:
          'Appending the same map object rather than a copy makes every row share one page, so writing b:2 for version 2 shows up inside version 1 as well and get(b, 1) answers (2, true) where a sealed layer must miss.',
        art: drawn({
          archetype: 'grid',
          caption: 'the past gains a key',
          // Row 0 is version 1, row 1 is version 2 — one page behind both.
          values: [1, 2, 1, 2],
          labels: ['a = 1', 'b = 2', 'a = 1', 'b = 2'],
          columns: 2,
          marks: [1, 3],
          secondaryMarks: [3],
          focus: 1,
          band: { label: 'one map object behind both rows' },
        }),
        motifIds: [...VERSION_LOG_MOTIFS, 'shadow-structure'],
      },
    ],
  },
  {
    problem: requireDesignStoreProblem('prep-design-range-module'),
    eyebrow: 'Sorted, disjoint, stitched',
    method: 'Disjoint segments · absorb, then clip',
    accent: 'amber',
    requiredMotifIds: RANGE_MODULE_MOTIFS,
    samples: [
      {
        id: 'rangemodule-absorb-the-overlap',
        title: 'Absorb The Overlap',
        trigger: 'Tapes touch? Absorb into one span',
        story:
          'add(10,20) lays one tape and add(15,25) overlaps it, so the two are absorbed into the single span 10 to 25 rather than filed side by side, and the registry still holds exactly one segment afterwards.',
        art: drawn({
          archetype: 'interval',
          caption: 'two tapes become one',
          values: [10, 15, 20, 25],
          labels: ['10', '15', '20', '25'],
          marks: [0, 3],
          cursors: [
            { at: 1, label: 'new start', tone: 'left', step: 0 },
            { at: 2, label: 'old end', tone: 'right', step: 0 },
          ],
          band: { from: 0, to: 3, label: '[10,25) after the absorb' },
          note: 'one segment, not two',
        }),
        motifIds: [...RANGE_MODULE_MOTIFS, 'overlap-test'],
      },
      {
        id: 'rangemodule-one-tape-covers',
        title: 'One Tape Covers',
        trigger: 'One segment must cover both ends',
        story:
          'query(12,18) is answered by the single segment starting at or before 12, and it says yes only because that segment’s end 25 reaches past 18 — coverage has to come from one tape, never from two that happen to catch the ends.',
        art: drawn({
          archetype: 'interval',
          caption: 'inside one tape',
          values: [10, 12, 18, 25],
          labels: ['10', '12', '18', '25'],
          marks: [0, 3],
          cursors: [
            { at: 1, label: 'l', tone: 'left', step: 0 },
            { at: 2, label: 'r', tone: 'right', step: 0 },
          ],
          band: { from: 1, to: 2, label: '12..18 sits inside [10,25)' },
          note: 'query → true',
        }),
        motifIds: [...RANGE_MODULE_MOTIFS, 'first-true-boundary', 'midpoint-probe'],
      },
      {
        id: 'rangemodule-hole-between',
        title: 'The Hole Between',
        trigger: 'Ends covered is not range covered',
        story:
          'remove(14,16) clips the span into 10 to 14 and 16 to 25, and now a check that merely finds 12 covered and 18 covered says yes, while the hole between 14 and 16 makes the honest answer no.',
        art: drawn({
          archetype: 'rail',
          caption: 'both ends lie',
          values: [10, 12, 14, 16, 18, 25],
          labels: ['10', '12', '14', '16', '18', '25'],
          marks: [0, 1, 4, 5],
          hollowMarks: [2, 3],
          cursors: [
            { at: 1, label: '12 covered', tone: 'read', step: 0 },
            { at: 4, label: '18 covered', tone: 'read', step: 0 },
          ],
          band: { from: 2, to: 3, label: '14..16 was clipped away' },
          note: 'query(12,18) = false',
        }),
        motifIds: [...RANGE_MODULE_MOTIFS, 'three-segments', 'gap-test'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
