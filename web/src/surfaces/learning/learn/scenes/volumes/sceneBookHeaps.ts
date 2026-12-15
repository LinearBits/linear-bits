import { requireHeapProblem } from '../problems/sceneHeapProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The priority dock: the root holds the most urgent load, every repair walks one
 * ancestor line rather than the whole array, and the dock is never globally
 * sorted — only its root is trustworthy. The array palace already owns the dome
 * and the sift-down repair, so those tokens are reused here rather than
 * restated; the dock supplies the rest of its own vocabulary.
 */

const HEAP_OPERATIONS_MOTIFS = [
  'heap-dome',
  'root-crate',
  'sift-path',
] as const satisfies readonly SceneMotifId[];

// Merge k lists sits in this volume, but its primary answer pairs lists up in
// rounds of two-pointer zips rather than keeping a heap of heads.
const MERGE_K_LISTS_MOTIFS = [
  'sorted-rails',
  'zip-merge',
  'frontier-swap',
] as const satisfies readonly SceneMotifId[];

const MEDIAN_STREAM_MOTIFS = [
  'heap-dome',
  'root-crate',
  'two-pan-split',
] as const satisfies readonly SceneMotifId[];

/** Push, pop and split with one repaired edge, plus the k-list merge done in pairwise rounds. */
export const HEAP_SCENE_ENTRIES = [
  {
    problem: requireHeapProblem('heap-operations'),
    eyebrow: 'Insert, extract-min',
    method: 'Priority dock · repair one edge',
    accent: 'amber',
    requiredMotifIds: HEAP_OPERATIONS_MOTIFS,
    samples: [
      {
        id: 'heap-operations-climbing-load',
        title: 'Climbing Load',
        trigger: 'New value smaller than its parent? Swap up',
        story:
          'Appended at the last slot, the newcomer walks a single sift path — one ancestor line, parent by parent — swapping until the heap dome holds again; the root crate changes only if that climb reaches index zero.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'climb to the parent',
          // Mid-insert into the min-heap [3, 5, 4, 9, 6, 10]: 2 was appended at index 6
          // and has already traded with 4; its parent is now the root 3.
          values: [3, 5, 2, 9, 6, 10, 4],
          // Parent index per node; the root points at itself.
          secondary: [0, 0, 0, 1, 1, 2, 2],
          marks: [0, 2, 6],
          focus: 2,
          cursors: [
            { at: 2, label: '2 climbs', tone: 'write', step: 0 },
            { at: 0, label: 'parent 3', tone: 'pivot' },
          ],
          band: { label: 'one ancestor line: (i − 1) >> 1' },
          note: 'append, then rise',
        }),
        motifIds: HEAP_OPERATIONS_MOTIFS,
      },
      {
        id: 'heap-operations-root-handover',
        title: 'Root Handover',
        trigger: 'Pop moves the last slot to the root',
        story:
          'The root crate leaves the dock, the last slot’s value takes index zero, and one sift-down repair sinks it along a single sift path, trading each step with the smaller of two children until the heap dome holds; what stays behind is not a sorted array — only its root is sure to be the minimum.',
        art: drawn({
          archetype: 'heap',
          caption: 'sink toward the smaller child',
          // 2 popped from the min-heap [2,5,3,9,6,10,4]: the tail 4 sits at the root,
          // length now 6, and 3 is the smaller of the two children it must trade with.
          values: [4, 5, 3, 9, 6, 10],
          secondary: [2],
          secondaryLabels: ['2 out'],
          marks: [0, 1, 2],
          cursors: [
            { at: 0, label: '4 sinks', tone: 'pivot' },
            { at: 2, label: '3 smaller', tone: 'write' },
          ],
          band: { label: 'popped, not sorted' },
          note: 'shrink before sifting',
        }),
        motifIds: [...HEAP_OPERATIONS_MOTIFS, 'sift-repair', 'better-child', 'unsorted-dock'],
      },
      {
        id: 'heap-operations-last-parent',
        title: 'Last Parent',
        trigger: 'Build bottom-up from (n >> 1) − 1',
        story:
          'Heapify takes the last-parent start at (n >> 1) − 1 and walks one sift path per index back to zero, so every subtree already forms a heap dome before the root crate is asked for.',
        art: drawn({
          archetype: 'rail',
          caption: 'walk parents backward',
          // The raw seven-slot array before heapify: last parent is (7 >> 1) − 1 = 2.
          values: [3, 9, 2, 10, 6, 8, 7],
          // Only the parents are marked; the leaves are ordinary filled slots, because
          // `hollowMarks` means an empty slot, not a slot that needs no sifting.
          marks: [0, 1, 2],
          cursors: [
            { at: 2, label: 'last parent', tone: 'read', step: -1 },
            { at: 0, label: 'stop', tone: 'pivot' },
          ],
          band: { from: 0, to: 2, label: 'parents only' },
          note: 'leaves need no work',
        }),
        motifIds: [...HEAP_OPERATIONS_MOTIFS, 'last-parent-start'],
      },
    ],
  },
  {
    problem: requireHeapProblem('prep-linked-lists-merge-k-sorted-lists'),
    eyebrow: 'K ordered lists',
    method: 'Pairwise rounds · zip pairs, halve k',
    accent: 'ice',
    requiredMotifIds: MERGE_K_LISTS_MOTIFS,
    samples: [
      {
        id: 'merge-k-lists-pair-up',
        title: 'Pair Up',
        trigger: 'Zip lists i and i + 1; an odd last list meets nil',
        story:
          'Round one walks the pool two at a time: at i = 0 a zipper beam takes ordered paths A and B, and at i = 2 path C has no partner, so it is zipped with nil and comes back whole; both results fill a new array, and a two-list swap makes it the pool of two.',
        art: drawn({
          archetype: 'tree',
          caption: 'pair lists two by two',
          // Round 1 over A = 1→4→5, B = 1→3→4, C = 2→6: i = 0 zips A with B, and i = 2
          // has no lists[3], so C is zipped with nil. Values are the list lengths.
          values: [3, 3, 2],
          labels: ['A 1→4→5', 'B 1→3→4', 'C 2→6'],
          secondaryLabels: ['i = 0: A + B', 'i = 2: C + nil'],
          marks: [2],
          band: { label: 'round 1 · k = 3' },
          note: '3 lists → 2',
        }),
        motifIds: MERGE_K_LISTS_MOTIFS,
      },
      {
        id: 'merge-k-lists-zip-behind-dummy',
        title: 'Zip Behind A Dummy',
        trigger: 'Attach the smaller head, splice the rest',
        story:
          'Inside one zipper beam a dummy carriage fronts the output while ordered paths A and B are relinked, not copied: the 1s tie and B’s goes first, then A’s 1, B’s 3 and B’s 4, which wins a second tie; B is now empty, so A’s 4→5 is spliced on whole — one list for the two-list swap to carry into round two.',
        art: drawn({
          archetype: 'chain',
          caption: 'zip behind a dummy',
          // mergeTwo(A, B) when its loop ends: the dummy is &ListNode{}, so its Val is 0; a is
          // taken only when a.Val < b.Val, so both ties took B's node, and B's 4 was B's last.
          values: [0, 1, 1, 3, 4],
          labels: ['dummy', '1·B', '1·A', '3·B', '4·B'],
          marks: [4],
          focus: 0,
          cursors: [{ at: 4, label: 'cur', tone: 'write', step: 0 }],
          band: { label: 'B is empty: cur.Next = a splices A’s 4→5' },
          note: 'ties take b',
        }),
        motifIds: [...MERGE_K_LISTS_MOTIFS, 'dummy-head', 'relinked-not-copied'],
      },
      {
        id: 'merge-k-lists-halving-rounds',
        title: 'Halving Rounds',
        trigger: 'Repeat while more than one list is left',
        story:
          'The pool shrinks from three lists to two to one: round one zips ordered paths A and B while C rides along untouched, round two’s zipper beam joins AB with C in seven comparisons, and each round is built apart, then takes over in a two-list swap — no node is ever copied.',
        art: drawn({
          archetype: 'layers',
          caption: 'pool halves each round',
          // Node count of each list in the pool, round by round; `secondary` is the pool size.
          values: [3, 3, 2, 6, 2, 8],
          labels: ['A', 'B', 'C', 'AB', 'C', 'ABC'],
          secondary: [3, 2, 1],
          secondaryLabels: ['start', 'round 1', 'round 2'],
          marks: [4],
          focus: 5,
          band: { label: 'ABC = 1 1 2 3 4 4 5 6' },
          note: 'k = 3: 2 rounds',
        }),
        motifIds: [...MERGE_K_LISTS_MOTIFS, 'relinked-not-copied'],
      },
    ],
  },
  {
    problem: requireHeapProblem('prep-design-find-median-from-data-stream'),
    eyebrow: 'Streaming middle value',
    method: 'Two heaps · low max-heap, high min-heap',
    accent: 'amber',
    requiredMotifIds: MEDIAN_STREAM_MOTIFS,
    samples: [
      {
        id: 'median-stream-two-pans',
        title: 'Two Pans',
        trigger: 'Equal sizes? Average the two tops',
        story:
          'A two-pan split holds two heap domes whose sizes differ by at most one: low’s root crate is the smaller half’s largest, high’s root crate the larger half’s smallest, and when the pans hold equal counts the median is the average of the two.',
        art: drawn({
          archetype: 'scale',
          caption: 'even the two halves',
          // Pan loads, not values: low holds 5, 3, 1 and high holds 8, 9, 12.
          values: [3, 3],
          labels: ['low · max-heap', 'high · min-heap'],
          band: { label: 'sizes differ by at most one' },
          note: 'median = 6.5',
        }),
        motifIds: MEDIAN_STREAM_MOTIFS,
      },
      {
        id: 'median-stream-facing-domes',
        title: 'Facing Domes',
        trigger: 'Every low value ≤ every high value',
        story:
          'Two heap domes face each other across the two-pan split: low’s root crate, five, never exceeds high’s eight, and every push or pop repairs just one sift path inside its own dome.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'two domes, two tops',
          // Two rooted heaps side by side: max-heap 5,3,1 and min-heap 8,9,12.
          values: [5, 3, 1, 8, 9, 12],
          secondary: [0, 0, 0, 3, 3, 3],
          marks: [0, 3],
          focus: 0,
          cursors: [
            { at: 0, label: 'low top 5', tone: 'left', step: 0 },
            { at: 3, label: 'high top 8', tone: 'right', step: 0 },
          ],
          band: { label: 'low ≤ high across the split' },
          note: 'sizes 3 and 3',
        }),
        motifIds: [...MEDIAN_STREAM_MOTIFS, 'sift-path'],
      },
      {
        id: 'median-stream-door-crossing',
        title: 'Door Crossing',
        trigger: 'Push low, move its top across',
        story:
          'Seven enters low and its root crate crosses into high — in one door, out the other; high is now the heavier pan, so it hands seven straight back, and each move costs one sift path, leaving the two heap domes topped by seven and eight with the two-pan split intact.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'push, cross, rebalance',
          // addNum(7) settles as low = [7,5,1,3] over high = [8,9,12]; low is one larger.
          values: [7, 5, 1, 3],
          secondary: [8, 9, 12],
          marks: [0],
          secondaryMarks: [0],
          cursors: [
            { at: 0, label: 'low top 7', tone: 'left', step: 0 },
            { at: 0, lane: 'bottom', label: 'high top 8', tone: 'right', step: 0 },
          ],
          note: 'median = 7',
        }),
        motifIds: [...MEDIAN_STREAM_MOTIFS, 'cross-then-balance', 'sift-path'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
