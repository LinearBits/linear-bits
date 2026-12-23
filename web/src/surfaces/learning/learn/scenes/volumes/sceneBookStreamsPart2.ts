import { requireStreamProblem } from '../problems/sceneStreamProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const RATE_LIMITER_MOTIFS = [
  'token-bucket',
  'charged-elapsed-time',
  'one-pass-only',
] as const satisfies readonly SceneMotifId[];

const KTH_LARGEST_MOTIFS = [
  'bounded-keep',
  'kth-guard',
  'bounded-heap',
] as const satisfies readonly SceneMotifId[];

const MEDIAN_STREAM_MOTIFS = [
  'two-heaps',
  'two-pan-split',
  'cross-then-balance',
] as const satisfies readonly SceneMotifId[];

const MERGE_STREAMS_MOTIFS = [
  'k-way-merge',
  'one-head-per-list',
  'refill-same-lane',
] as const satisfies readonly SceneMotifId[];

const CLEAN_DIRS_MOTIFS = [
  'recursive-descent',
  'post-order-visit',
  'directory-listing',
] as const satisfies readonly SceneMotifId[];

const BIG_FILES_MOTIFS = [
  'size-filter',
  'recursive-descent',
  'one-pass-only',
] as const satisfies readonly SceneMotifId[];

export const STREAM_SCENE_ENTRIES_PART_2 = [
  {
    problem: requireStreamProblem('prep-streams-io-rate-limiter-iterator'),
    eyebrow: 'Coins accrue, items spend',
    method: 'Token bucket · refill by clock, spend by item',
    accent: 'amber',
    requiredMotifIds: RATE_LIMITER_MOTIFS,
    samples: [
      {
        id: 'rate-limit-refilling-jar',
        title: 'Refilling Jar',
        trigger: 'Refill by the clock, cap at burst',
        story:
          'The jar starts full with two coins at burst two, gains one coin per second of measured elapsed time, and refuses to hold a third, so item one leaves at once against a coin that was in the jar from the start.',
        art: drawn({
          archetype: 'capacity',
          caption: 'coins accrue, capped at two',
          // The two slots the bucket may hold at burst = 2.
          values: [1, 1],
          labels: ['coin', 'coin'],
          marks: [0],
          focus: 1,
          // The items queued behind, each wanting one coin.
          secondary: [1, 2, 3],
          secondaryLabels: ['wants a coin', 'wants a coin', 'wants a coin'],
          band: { label: 'burst = 2, rate = 1/s' },
          note: 'min() clamps the total',
        }),
        motifIds: [...RATE_LIMITER_MOTIFS, 'spare-capacity'],
      },
      {
        id: 'rate-limit-burst-then-rate',
        title: 'Burst Then Rate',
        trigger: 'Burst first, then one per rate',
        story:
          'With burst two and rate one, items 1 and 2 leave without waiting on coins already banked, item 3 spends the last one at 1.0 s, and item 4 sleeps half a second waiting for the jar to climb back to a single coin.',
        art: drawn({
          archetype: 'interval',
          caption: 'two free, then one per second',
          // The five released items laid on the clock, offered 0.5 s apart.
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          marks: [0, 1],
          cursors: [{ at: 3, label: 'sleeps 0.5 s', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 1, label: 'burst leaves without waiting' },
          note: 'step = 0.5 s',
        }),
        motifIds: [...RATE_LIMITER_MOTIFS, 'cooldown-frame'],
      },
      {
        id: 'rate-limit-uncapped-backlog',
        title: 'Uncapped Backlog',
        trigger: 'Cap the total at burst',
        story:
          'After its burst is spent and the iterator idles ten seconds, a jar with no cap counts ten coins and fires the next five items in one instant, while min(burst, tokens + elapsed × rate) holds the same jar to two, so only two leave before the clock has to catch up.',
        art: drawn({
          archetype: 'tally',
          caption: 'ten seconds idle',
          // Coins the two versions hold after the same idle stretch.
          values: [10, 2],
          labels: ['no cap', 'capped at burst'],
          marks: [1],
          band: { from: 0, to: 1 },
          note: 'idle buys no backlog',
        }),
        motifIds: [...RATE_LIMITER_MOTIFS, 'bounded-counter'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-find-kth-largest-in-stream'),
    eyebrow: 'Keep k, forget the rest',
    method: 'Min-heap of size k · the root is the answer',
    accent: 'ice',
    requiredMotifIds: KTH_LARGEST_MOTIFS,
    samples: [
      {
        id: 'kth-stream-shelf-of-three',
        title: 'Shelf Of Three',
        trigger: 'Push, then pop if size beats k',
        story:
          'After 4, 5, 8, 2 and 9 have streamed past with k three, the dome holds 5, 8 and 9 with 5 at its root, while 4 and 2 lie outside it, each already beaten by three larger values.',
        art: drawn({
          archetype: 'heap',
          caption: 'keep three, drop the rest',
          // The min-heap of the k largest; index 0 is the root.
          values: [5, 8, 9],
          labels: ['5', '8', '9'],
          marks: [0],
          // What was evicted on the way here.
          secondary: [4, 2],
          secondaryLabels: ['4 out', '2 out'],
          cursors: [{ at: 0, label: 'kth largest', tone: 'read' }],
          band: { label: 'evicted, beaten by three' },
          note: 'root = 5',
        }),
        motifIds: [...KTH_LARGEST_MOTIFS, 'root-crate', 'discard-one-side'],
      },
      {
        id: 'kth-stream-root-reads-answer',
        title: 'Root Reads Answer',
        trigger: 'The root is the kth largest',
        story:
          'The five values 4, 5, 8, 2, 9 arrive one at a time and only three stay resident between adds, so when 9 lands it pushes 4 out and the answer to “third largest” moves from 4 to 5.',
        art: drawn({
          archetype: 'rail',
          caption: 'three resident of five',
          // The arrival order of the stream; hollow cells were evicted.
          values: [4, 5, 8, 2, 9],
          labels: ['4', '5', '8', '2', '9'],
          marks: [1, 2, 4],
          hollowMarks: [0, 3],
          cursors: [{ at: 4, label: '9 evicts 4', tone: 'write', step: 0 }],
          band: { from: 0, to: 4, label: 'five seen, three kept' },
          note: 'kth: 4 → 5',
        }),
        motifIds: [...KTH_LARGEST_MOTIFS, 'one-pass-only'],
      },
      {
        id: 'kth-stream-short-shelf',
        title: 'Short Shelf',
        trigger: 'Shelf not full? File anything',
        story:
          'With k three and only 4 and 5 filed, the shelf still has an empty slot, so add(2) must file the 2 even though it is below the root 4, and the third largest of 4, 5 and 2 is 2.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'a shelf still short of k',
          // Three slots for k = 3; the third is still empty when 2 arrives.
          values: [4, 5, 0],
          labels: ['4', '5', ''],
          marks: [0, 1],
          focus: 2,
          secondary: [2],
          secondaryLabels: ['2 goes in'],
          cursors: [{ at: 2, label: 'empty slot', tone: 'write' }],
          band: { label: 'size 2 < k = 3, nothing to beat yet' },
          note: 'add(2) returns 2',
        }),
        motifIds: [...KTH_LARGEST_MOTIFS, 'root-crate'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-find-median-in-stream'),
    eyebrow: 'Two piles, one crown each',
    method: 'Two heaps · cross over, then even up',
    accent: 'amber',
    requiredMotifIds: MEDIAN_STREAM_MOTIFS,
    samples: [
      {
        id: 'stream-median-two-pans',
        title: 'Two Pans',
        trigger: 'Every low ≤ every high',
        story:
          'After 1, 2, 3, 4 and 5 the low pan carries 1, 2 and 3, one item more than the high pan’s 4 and 5, and every value on the left is smaller than every value on the right.',
        art: drawn({
          archetype: 'scale',
          caption: 'two pans, one apart',
          // Sizes of the two halves after five values.
          values: [3, 2],
          labels: ['low max-heap', 'high min-heap'],
          band: { label: 'sizes differ by at most one' },
          note: 'low carries the extra',
        }),
        motifIds: [...MEDIAN_STREAM_MOTIFS, 'root-crate'],
      },
      {
        id: 'median-stream-read-both-crowns',
        title: 'Read Both Crowns',
        trigger: 'Odd count? Read the low crown',
        story:
          'The low max-heap crowns itself with 3 and the high min-heap with 4, so with five values seen the odd count reads the median straight off the low crown as 3 and nothing beneath either root is touched.',
        art: drawn({
          archetype: 'heap',
          caption: 'read the two crowns',
          // The low max-heap: root 3, children 1 and 2.
          values: [3, 1, 2],
          labels: ['3', '1', '2'],
          marks: [0],
          // The high min-heap, standing beside it.
          secondary: [4, 5],
          secondaryLabels: ['4', '5'],
          cursors: [{ at: 0, label: 'median', tone: 'read' }],
          band: { label: 'high min-heap' },
          note: 'median = 3',
        }),
        motifIds: [...MEDIAN_STREAM_MOTIFS, 'root-crate', 'one-pass-only'],
      },
      {
        id: 'median-stream-crossed-halves',
        title: 'Crossed Halves',
        trigger: 'Never push by size alone',
        story:
          'Sending each new value to whichever heap is shorter leaves low holding 1, 3, 5 and high holding 2 and 4, so the low crown is 5 while the high crown is 2 and the median reads 5 instead of 3.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the halves are out of order',
          // Top lane: the low half. Bottom lane: the high half.
          values: [1, 3, 5],
          labels: ['1', '3', '5'],
          secondary: [2, 4],
          secondaryLabels: ['2', '4'],
          marks: [2],
          // The two crowns the median is read off: low’s 5 and high’s 2.
          secondaryMarks: [0],
          cursors: [
            { at: 2, label: 'low crown 5', tone: 'pivot', step: 0 },
            { at: 0, label: 'high crown 2', tone: 'read', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 2 },
          note: 'reads 5, not 3',
        }),
        motifIds: [...MEDIAN_STREAM_MOTIFS, 'root-crate'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-merge-k-sorted-streams-in-one'),
    eyebrow: 'K taps, one glass',
    method: 'Min-heap of heads · refill the drained lane',
    accent: 'ice',
    requiredMotifIds: MERGE_STREAMS_MOTIFS,
    samples: [
      {
        id: 'merge-k-three-taps',
        title: 'Three Taps',
        trigger: 'One head per stream, heap the rest',
        story:
          'The heads 1, 2 and 3 of the three sorted streams sit in one dome, its root 1 is the smallest item anywhere among all nine values, and no stream ever needs more than that one item resident.',
        art: drawn({
          archetype: 'heap',
          caption: 'three taps, one glass',
          // One head per live stream.
          values: [1, 2, 3],
          labels: ['1', '2', '3'],
          marks: [0],
          secondary: [1],
          secondaryLabels: ['1 out'],
          cursors: [{ at: 0, label: 'global min', tone: 'read' }],
          band: { label: 'heap size = k, not total' },
          note: 'k = 3',
        }),
        motifIds: [...MERGE_STREAMS_MOTIFS, 'root-crate', 'sorted-rails'],
      },
      {
        id: 'merge-k-refill-the-lane',
        title: 'Refill The Lane',
        trigger: 'Pop, then refill the same lane',
        story:
          'Popping 1 from the row [1,4,7] pushes 4 from that same row straight back into the dome, so the tap that was drained is the tap that refills and the heap is back to exactly one head per stream.',
        art: drawn({
          archetype: 'grid',
          caption: 'refill the lane you drained',
          // One row per stream, read left to right.
          values: [1, 4, 7, 2, 5, 8, 3, 6, 9],
          labels: ['1', '4', '7', '2', '5', '8', '3', '6', '9'],
          columns: 3,
          marks: [0, 3, 6],
          focus: 0,
          // The successor that replaces the popped head, in its own row.
          secondaryMarks: [1],
          band: { label: 'pop row 0, push row 0' },
          note: 'output so far: 1',
        }),
        motifIds: [...MERGE_STREAMS_MOTIFS, 'sorted-rails'],
      },
      {
        id: 'merge-k-drained-dome',
        title: 'Drained Dome',
        trigger: 'No refill? The heap dies at k',
        story:
          'Popping without refilling drains the dome after exactly three pops, so the merged output stops at 1, 2, 3 and the six values 4 through 9 are never emitted even though every stream still holds items.',
        art: drawn({
          archetype: 'rail',
          caption: 'three pops, then silence',
          // The output slot by slot: three filled, six never written.
          values: [1, 2, 3, 0, 0, 0, 0, 0, 0],
          labels: ['1', '2', '3', '', '', '', '', '', ''],
          marks: [0, 1, 2],
          hollowMarks: [3, 4, 5, 6, 7, 8],
          cursors: [{ at: 3, label: 'heap empty', tone: 'pivot', step: 0 }],
          band: { from: 3, to: 8, label: '4 through 9 never emitted' },
          note: 'k pops, not total',
        }),
        motifIds: [...MERGE_STREAMS_MOTIFS, 'drain-at-end'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-clean-directories-recursively'),
    eyebrow: 'Deepest drawer first',
    method: 'Post-order walk · remove on the way out',
    accent: 'amber',
    requiredMotifIds: CLEAN_DIRS_MOTIFS,
    samples: [
      {
        id: 'clean-dirs-deepest-drawer-first',
        title: 'Deepest Drawer First',
        trigger: 'Recurse first, decide on the way out',
        story:
          'The walk descends root, then a, then b, and only at b — the deepest drawer, holding no files and no children — does it make its first decision, because a cannot be judged until b is gone.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'deepest drawer first',
          // Depth of each entry, as a directory tree read by parent index.
          values: [0, 1, 1, 2, 2],
          labels: ['root', 'a', 'keep', 'b', 'data.txt'],
          secondary: [0, 0, 0, 1, 2],
          marks: [3],
          focus: 3,
          cursors: [{ at: 3, label: 'empty → remove', tone: 'write' }],
          band: { label: 'a is judged only after b' },
          note: 'no decision above yet',
        }),
        motifIds: [...CLEAN_DIRS_MOTIFS, 'call-stack-frames'],
      },
      {
        id: 'clean-dirs-emptiness-climbs',
        title: 'Emptiness Climbs',
        trigger: 'Empty child empties the parent',
        story:
          'Removing b empties a, and removing a would empty root too were root not still holding keep and its data.txt, so exactly two directories go and the walk stops one level short of the top.',
        art: drawn({
          archetype: 'chain',
          caption: 'emptiness climbs the chain',
          // The root-to-b chain, deepest last.
          values: [1, 2, 3],
          labels: ['root', 'a', 'b'],
          marks: [1, 2],
          focus: 2,
          secondaryMarks: [1],
          cursors: [
            { at: 2, label: 'removed first', tone: 'write', step: 0 },
            { at: 1, label: 'now empty too', tone: 'pivot', step: 0 },
          ],
          band: { label: '2 removed, root survives on keep' },
          note: 'emptiness bubbles up',
        }),
        motifIds: [...CLEAN_DIRS_MOTIFS, 'subtree-return'],
      },
      {
        id: 'clean-dirs-judged-going-in',
        title: 'Judged Going In',
        trigger: 'Never judge a dir on the way in',
        story:
          'Checking emptiness before recursing looks at a while b is still sitting inside it, spares a on the strength of a child that is about to be deleted, and removes one directory where two were due.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'a survives its own child',
          // The same tree, judged pre-order: b goes, a is spared by a stale read.
          values: [1, 1, 1, 1],
          labels: ['root', 'a', 'b', 'keep'],
          secondary: [0, 0, 1, 0],
          marks: [2],
          focus: 1,
          cursors: [{ at: 1, label: 'still holds b', tone: 'pivot' }],
          band: { label: 'checked on the way in' },
          note: '1 removed, not 2',
        }),
        motifIds: [...CLEAN_DIRS_MOTIFS, 'subtree-return'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-find-files-size-larger-than-5m'),
    eyebrow: 'Sieve at the door',
    method: 'filepath.Walk · skip dirs, sieve by size, sort',
    accent: 'ice',
    requiredMotifIds: BIG_FILES_MOTIFS,
    samples: [
      {
        id: 'big-files-weigh-the-leaves',
        title: 'Weigh The Leaves',
        trigger: 'Directory? Skip. File? Weigh it',
        story:
          'The walk enters root and then logs/ without weighing either directory, weighs exact.bin, app.log, old.log and video.mp4 against 5 242 880 bytes, and keeps only app.log, one byte over, and video.mp4 at 7 MiB.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'weigh only the leaves',
          values: [1, 1, 1, 1, 1, 1],
          labels: ['root', 'exact.bin', 'logs/', 'app.log', 'old.log', 'video.mp4'],
          // Parent index of each entry; root points at itself.
          secondary: [0, 0, 0, 2, 2, 0],
          marks: [3, 5],
          focus: 3,
          cursors: [{ at: 1, label: '= 5 MiB, dropped', tone: 'pivot' }],
          band: { label: 'directories are entered, never weighed' },
          note: '2 matches',
        }),
        motifIds: [...BIG_FILES_MOTIFS, 'directory-listing'],
      },
      {
        id: 'big-files-only-paths-kept',
        title: 'Only Paths Kept',
        trigger: 'Keep the path, not the file',
        story:
          'Of the five entries walked, only two paths survive into the result slice, big.bin at 6 MiB and huge.zip at 10 MiB, and their 16 MiB of bytes are never read, while root, small.txt and medium.dat leave nothing behind.',
        art: drawn({
          archetype: 'rail',
          caption: 'walked five, kept two',
          // Size of each entry in MiB, rounded; 0 is the directory or the 1 KB file.
          values: [0, 0, 6, 3, 10],
          labels: ['root/', 'small.txt', 'big.bin', 'medium.dat', 'huge.zip'],
          marks: [2, 4],
          hollowMarks: [0, 1, 3],
          cursors: [
            { at: 0, label: 'dir, skipped', tone: 'pivot', step: 0 },
            { at: 3, label: '3 MiB, dropped', tone: 'read', step: 0 },
          ],
          note: '16 MiB never read',
        }),
        motifIds: [...BIG_FILES_MOTIFS, 'bounded-keep'],
      },
      {
        id: 'big-files-mb-versus-mib',
        title: 'MB Versus MiB',
        trigger: 'MB or MiB? Pick 1024',
        story:
          'A 5 200 000-byte log clears a threshold written as 5_000_000 but fails the real 5*1024*1024 = 5 242 880, so the two spellings of five megabytes disagree on it while both still keep the 6 MiB binary.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the two thresholds disagree',
          // Top lane: verdicts under the decimal threshold. Bottom: under the binary one.
          values: [1, 1, 1],
          labels: ['4 900 000', '5 200 000', '6 291 456'],
          secondary: [1, 1, 1],
          secondaryLabels: ['4 900 000', '5 200 000', '6 291 456'],
          marks: [2, 1],
          secondaryMarks: [2],
          cursors: [
            { at: 1, label: 'decimal: yes', tone: 'pivot', step: 0 },
            { at: 1, label: 'binary: no', tone: 'read', lane: 'bottom', step: 0 },
          ],
          band: { from: 1, to: 2 },
          note: '5 242 880 is the line',
        }),
        motifIds: [...BIG_FILES_MOTIFS, 'feasibility-test'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
