import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [4, 10, 3, 5, 1, 8] → [1, 3, 4, 5, 8, 10].
 * Copy → heap [4 10 3 5 1 8]. Build a min-heap, parents 2, 1, 0:
 *   parent 2 (3) ≤ kid 8: stays · parent 1 (10) ↔ 1 · parent 0 (4) ↔ 1, then 4 ≤ 5, 10: stops
 *   → heap [1 4 3 5 10 8] (2 swaps)
 * Extract, index 0..5 (write top, last leaf to the top, shrink, sift):
 *   0: write 1, heap [8 4 3 5 10] → 8 ↔ 3 → [3 4 8 5 10]
 *   1: write 3, heap [10 4 8 5] → 10 ↔ 4, 10 ↔ 5 → [4 5 8 10]
 *   2: write 4, heap [10 5 8] → 10 ↔ 5 → [5 10 8]
 *   3: write 5, heap [8 10] → stays · 4: write 8, heap [10] · 5: write 10, heap []
 * nums as Go overwrites it: [1 10 3 5 1 8] → [1 3 3 5 1 8] → [1 3 4 5 1 8] → [1 3 4 5 1 8]
 *   → [1 3 4 5 8 8] → [1 3 4 5 8 10]. 2 build swaps + 4 sink swaps = 6.
 */

const start = [4, 10, 3, 5, 1, 8];
const built = [1, 4, 3, 5, 10, 8];
const sorted = [1, 3, 4, 5, 8, 10];

/* The tree is the separate heap, drawn by slot (ids 0–5); `labels` write each slot's value. */
const SLOTS = [0, 1, 2, 3, 4, 5];

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 50, y: 14 },
    { id: '1', x: 25, y: 53 },
    { id: '2', x: 75, y: 53 },
    { id: '3', x: 12, y: 92 },
    { id: '4', x: 38, y: 92 },
    { id: '5', x: 62, y: 92 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '1', to: '3' },
    { from: '1', to: '4' },
    { from: '2', to: '5' },
  ],
};

/** The heap's values in the circles (slots past its end leave the page) and nums as the strip. */
const show = (
  heap: number[],
  nums: number[],
): Pick<GraphFrame, 'labels' | 'tags' | 'hide' | 'strip'> => {
  const live = SLOTS.slice(0, heap.length);
  const gone = SLOTS.slice(heap.length).map(String);
  return {
    labels: Object.fromEntries(live.map((slot) => [String(slot), String(heap[slot])])),
    tags: Object.fromEntries(live.map((slot) => [String(slot), `#${slot}`])),
    ...(gone.length > 0 ? { hide: gone } : {}),
    strip: { label: 'nums', items: nums.map(String) },
  };
};

const heapChip = (size: number) => [
  { label: 'heap', value: size === 1 ? '1 slot' : `${size} slots`, tone: 'blue' as const },
];

const spec: ScribbleSpec = {
  itemId: 'heap-sort',
  solution: {
    approachId: 'auxiliary-min-heap-extraction',
    label: 'Auxiliary min-heap extraction',
    file: 'variants/auxiliary-min-heap-extraction.go',
  },
  title: 'Heap sort with a second, min heap',
  kicker: 'Copy the numbers into a tree, smallest on top, then write them out in order',
  steps: [
    {
      id: 'story',
      label: 'King of the hill',
      title: 'Crown one number, take it off',
      tone: 'teal',
      body: [
        'Sort six numbers, smallest first: [[teal|4, 10, 3, 5, 1, 8]]. Heap sort uses a special tree called a **heap**, which always keeps one number wearing the [[orange|crown]] at the top.',
        'Take the crowned number off, let the tree fix itself, and repeat until every number has had its turn.',
      ],
      note: 'A heap only promises who is on top. That is enough to sort.',
      scene: {
        kind: 'story',
        headline: 'Crown one, take it off, repeat',
        props: [
          { icon: 'cards', label: 'Six numbers', sub: '4 10 3 5 1 8', tone: 'teal' },
          { icon: 'crown', label: 'Crown on top', sub: 'the heap’s rule', tone: 'orange' },
          { icon: 'trophy', label: 'Take the crown', sub: 'then repeat', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: a separate heap, with the smallest on top.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Inside the row, or a second heap?',
      tone: 'pink',
      body: [
        'The main way turns the row itself into a heap with the [[blue|biggest]] on top, then retires that king to the back, again and again. No extra space.',
        'This way copies the numbers into a [[green|second heap]] with the **smallest** on top, then writes the top into the next spot of the row, front to back.',
      ],
      note: 'Both take about n × log₂ n steps. The copy costs a whole second row of memory.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to use a heap',
        cards: [
          {
            title: 'In-place heap',
            lines: ['biggest on top, in the row', 'swap it to the back', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'crown',
          },
          {
            title: 'Second heap',
            lines: ['copy into a min-heap', 'smallest on top', 'write it to the next spot'],
            value: 'O(n) space',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
        footer: 'Here we follow the second heap.',
      },
    },
    {
      id: 'tree',
      label: 'The copied tree',
      title: 'A copy, read as a tree',
      tone: 'blue',
      body: [
        'First the code makes a [[purple|copy]] of the row, called heap. Read the copy as a tree, level by level: slot 0 on top, then slots 1–2, then slots 3–5.',
        'The kids of slot i sit at slots [[blue|2i + 1]] and [[blue|2i + 2]]. In a **min-heap**, every parent is at most as big as its kids.',
      ],
      note: 'Circles are the copy, with slot tags; the strip underneath is the real row, nums.',
      scene: {
        ...tree,
        headline: 'The copy, drawn as a tree',
        frames: [
          {
            hint: 'heap is a copy of nums. Slot 0 is the top; slots 1 and 2 are its kids.',
            ...show(start, start),
          },
          {
            hint: 'Slot 1 (the 10) has kids at slots 2·1 + 1 = 3 and 2·1 + 2 = 4: the 5 and the 1.',
            ...show(start, start),
            nodes: { '1': 'current', '3': 'frontier', '4': 'frontier' },
            edges: [
              { from: '1', to: '3', tone: 'blue' },
              { from: '1', to: '4', tone: 'blue' },
            ],
          },
          {
            hint: 'Not a min-heap yet: parent 10 is bigger than its kid 1. That has to be fixed.',
            ...show(start, start),
            nodes: { '1': 'current' },
            tones: { '1': 'red' },
            edges: [{ from: '1', to: '4', tone: 'red' }],
            say: { text: 'a parent bigger than a kid breaks a min-heap', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Build the heap',
      title: 'Build the min-heap: parents sink',
      tone: 'purple',
      body: [
        'Visit every parent from the **last one back to the top**. If a kid is smaller, swap with the [[purple|smaller kid]] and keep sinking from there.',
        'Only the copy changes. The real row, nums, waits untouched.',
      ],
      note: 'Sinking is siftMinDown in the code. It stops when the parent is the smallest of the three.',
      scene: {
        ...tree,
        headline: 'Parents 2, 1, 0 sink in turn',
        frames: [
          {
            hint: 'The last parent is slot 6 ÷ 2 − 1 = 2. Fix parents from there back to slot 0.',
            ...show(start, start),
            nodes: { '2': 'current' },
          },
          {
            hint: 'Slot 2 (3) vs its kid 8: 3 is already smaller. Nothing to do.',
            ...show(start, start),
            nodes: { '2': 'current' },
            tones: { '2': 'green' },
            edges: [{ from: '2', to: '5', tone: 'green', style: 'dashed' }],
          },
          {
            hint: 'Slot 1 (10) vs its kids 5 and 1: 1 is the smallest → swap. Slot 4 has no kids: stop.',
            ...show([4, 1, 3, 5, 10, 8], start),
            nodes: { '4': 'current' },
            edges: [{ from: '1', to: '4', tone: 'purple' }],
          },
          {
            hint: 'Slot 0 (4) vs its kids 1 and 3: 1 is the smallest → swap. The 4 keeps sinking…',
            ...show(built, start),
            nodes: { '1': 'current' },
            edges: [{ from: '0', to: '1', tone: 'purple' }],
          },
          {
            hint: '…now in slot 1, the 4 vs its kids 5 and 10: 4 is smallest, so it stops. Built!',
            ...show(built, start),
            nodes: { '1': 'current' },
            tones: { '0': 'orange', '1': 'green' },
            edges: [
              { from: '1', to: '3', tone: 'green', style: 'dashed' },
              { from: '1', to: '4', tone: 'green', style: 'dashed' },
            ],
            say: { text: 'every parent ≤ its kids ✓ — 2 swaps', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'extract',
      label: 'Write out the tops',
      title: 'Write the top, refill it, sink',
      tone: 'green',
      body: [
        'Each round: write the top of the heap into the [[orange|next spot of nums]]. The last leaf jumps to the top, the heap shrinks by one, and that leaf [[purple|sinks]] to its place.',
        'The smallest left is always on top, so nums fills up in order, front to back.',
      ],
      note: 'Spots of nums not written yet still show old numbers. The copy holds them all, so they just get written over.',
      scene: {
        ...tree,
        headline: 'Top → nums, last leaf → top, sink',
        frames: [
          {
            hint: 'Write the top, 1, into nums[0]. The last leaf, 8, jumps to the top; the heap shrinks to 5.',
            ...show([8, 4, 3, 5, 10], [1, 10, 3, 5, 1, 8]),
            nodes: { '0': 'current' },
            tones: { '0': 'orange' },
            board: heapChip(5),
          },
          {
            hint: '8 sinks: kids 4 and 3 → swap with 3. Slot 2 has no kids left in the heap.',
            ...show([3, 4, 8, 5, 10], [1, 10, 3, 5, 1, 8]),
            nodes: { '2': 'current' },
            tones: { '2': 'purple' },
            edges: [{ from: '0', to: '2', tone: 'purple' }],
            board: heapChip(5),
          },
          {
            hint: 'Write the top, 3, into nums[1]. The last leaf, 10, jumps to the top; 4 slots left.',
            ...show([10, 4, 8, 5], [1, 3, 3, 5, 1, 8]),
            nodes: { '0': 'current' },
            tones: { '0': 'orange' },
            board: heapChip(4),
          },
          {
            hint: '10 sinks: kids 4 and 8 → swap with 4.',
            ...show([4, 10, 8, 5], [1, 3, 3, 5, 1, 8]),
            nodes: { '1': 'current' },
            tones: { '1': 'purple' },
            edges: [{ from: '0', to: '1', tone: 'purple' }],
            board: heapChip(4),
          },
          {
            hint: '10 sinks again: its only kid in the heap is 5 (slot 3) → swap.',
            ...show([4, 5, 8, 10], [1, 3, 3, 5, 1, 8]),
            nodes: { '3': 'current' },
            tones: { '3': 'purple' },
            edges: [{ from: '1', to: '3', tone: 'purple' }],
            board: heapChip(4),
          },
          {
            hint: 'Write the top, 4, into nums[2]. The last leaf, 10, jumps to the top; 3 slots left.',
            ...show([10, 5, 8], [1, 3, 4, 5, 1, 8]),
            nodes: { '0': 'current' },
            tones: { '0': 'orange' },
            board: heapChip(3),
          },
          {
            hint: '10 sinks: kids 5 and 8 → swap with 5.',
            ...show([5, 10, 8], [1, 3, 4, 5, 1, 8]),
            nodes: { '1': 'current' },
            tones: { '1': 'purple' },
            edges: [{ from: '0', to: '1', tone: 'purple' }],
            board: heapChip(3),
          },
          {
            hint: 'Write 5 into nums[3] (over an old 5). 8 jumps to the top and is smaller than 10: stays.',
            ...show([8, 10], [1, 3, 4, 5, 1, 8]),
            nodes: { '0': 'current' },
            tones: { '0': 'orange' },
            edges: [{ from: '0', to: '1', tone: 'green', style: 'dashed' }],
            board: heapChip(2),
          },
          {
            hint: 'Write 8 into nums[4]. The last leaf, 10, jumps to the top: a heap of one slot.',
            ...show([10], [1, 3, 4, 5, 8, 8]),
            nodes: { '0': 'current' },
            tones: { '0': 'orange' },
            board: heapChip(1),
          },
          {
            hint: 'Write the last top, 10, into nums[5]. Its slot fades: the heap is empty. Sorted!',
            ...show([10], sorted),
            nodes: { '0': 'dim' },
            say: { text: 'tops written: 1, 3, 4, 5, 8, 10', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The row reads [[pink|1 3 4 5 8 10]]. Every number came off the top of the second heap, smallest first, and was written straight into its spot.',
        'Building the heap took 2 swaps and the sinking took 4 more — plus a second row of 6 slots for the copy.',
      ],
      note: 'Answer: 1 3 4 5 8 10, written back into nums.',
      scene: {
        kind: 'array',
        headline: 'Filled from the front',
        rows: [{ values: sorted }],
        frames: [
          {
            hint: 'Front to back: each spot got the smallest number still left in the heap.',
            marks: [{ from: 0, to: 5, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'build swaps', value: '2', tone: 'purple' },
              { label: 'sink swaps', value: '4', tone: 'orange' },
              { label: 'extra row', value: '6 slots', tone: 'blue' },
            ],
            say: { text: 'sorted ✓', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'heapSort copies the row, builds the min-heap, then writes one top per round. siftMinDown is the sinking you watched.',
      ],
      note: 'heap = heap[:last] is the shrink: the slot past the end leaves the tree.',
      scene: {
        kind: 'code',
        code: 'func heapSort(nums []int) {\n\theap := append([]int(nil), nums...)\n\tfor parent := len(heap)/2 - 1; parent >= 0; parent-- {\n\t\tsiftMinDown(heap, parent)\n\t}\n\tfor index := range nums {\n\t\tnums[index] = heap[0]\n\t\tlast := len(heap) - 1\n\t\theap[0] = heap[last]\n\t\theap = heap[:last]\n\t\tif len(heap) > 0 {\n\t\t\tsiftMinDown(heap, 0)\n\t\t}\n\t}\n}\n\nfunc siftMinDown(heap []int, root int) {\n\tfor {\n\t\tleft := 2*root + 1\n\t\tright := left + 1\n\t\tsmallest := root\n\t\tif left < len(heap) && heap[left] < heap[smallest] {\n\t\t\tsmallest = left\n\t\t}\n\t\tif right < len(heap) && heap[right] < heap[smallest] {\n\t\t\tsmallest = right\n\t\t}\n\t\tif smallest == root {\n\t\t\treturn\n\t\t}\n\t\theap[root], heap[smallest] = heap[smallest], heap[root]\n\t\troot = smallest\n\t}\n}\n',
        notes: [
          {
            match: 'heap := append(',
            note: 'a separate copy of the row',
            tone: 'purple',
            role: 'setup',
            why: 'This method works on a [[green|second heap]], so nums can be overwritten front to back — at the cost of n extra slots.',
          },
          {
            match: 'parent := len(heap)/2 - 1',
            note: 'every parent, last to top',
            tone: 'purple',
            role: 'loop',
            why: 'Slots past len/2 are leaves with no kids, so building only has to sink the parents, bottom up.',
          },
          {
            match: 'siftMinDown(heap, parent)',
            note: 'let it sink: builds the min-heap',
            tone: 'purple',
            role: 'recurse',
            why: 'Sinking each parent below its kids leaves the smallest number, 1, wearing the crown.',
          },
          {
            match: 'for index := range nums',
            note: 'one round per spot of nums',
            tone: 'green',
            role: 'loop',
            why: 'Each round fills the next spot of nums, front to back, with the smallest number still in the heap.',
          },
          {
            match: 'nums[index] = heap[0]',
            note: 'write the smallest into the next spot',
            tone: 'orange',
            role: 'store',
            why: 'A min-heap keeps the smallest on top, so writing the top gives the sorted order directly — no king to retire to the back.',
          },
          {
            match: 'last := len(heap) - 1',
            note: 'find the last leaf',
            tone: 'orange',
            role: 'setup',
            why: 'The last leaf is the only slot that can leave without breaking the tree shape.',
          },
          {
            match: 'heap[0] = heap[last]',
            note: 'the last leaf jumps to the top',
            tone: 'orange',
            role: 'move',
            why: 'Filling the empty crown with the last leaf keeps the tree whole; sinking will fix the order.',
          },
          {
            match: 'heap = heap[:last]',
            note: 'the heap shrinks by one',
            tone: 'blue',
            role: 'pop',
            why: 'Dropping the last slot removes the number that was already written into nums.',
          },
          {
            match: 'if len(heap) > 0',
            note: 'anyone left to sink?',
            tone: 'blue',
            role: 'guard',
            why: 'After the last number is written the heap is empty, and there is no top to sink.',
          },
          {
            match: 'siftMinDown(heap, 0)',
            note: 'the new top sinks',
            tone: 'purple',
            role: 'recurse',
            why: 'The leaf on top is usually too big, so it sinks until the smallest left is back on top.',
          },
          {
            match: 'for {',
            note: 'sink until it settles',
            tone: 'blue',
            role: 'loop',
            why: 'No condition: how far a number sinks is not known ahead, so the loop only ends at the return when the parent beats both kids (a leaf always does).',
          },
          {
            match: 'left := 2*root + 1',
            note: 'the left kid lives at 2i + 1',
            tone: 'blue',
            role: 'lookup',
            why: 'Reading the row as a tree means a parent finds its kids by arithmetic — no pointers needed.',
          },
          {
            match: 'right := left + 1',
            note: 'the right kid sits next door',
            tone: 'blue',
            role: 'lookup',
            why: 'The right kid always sits one slot after the left kid.',
          },
          {
            match: 'smallest := root',
            note: 'assume the parent is the smallest',
            tone: 'blue',
            role: 'setup',
            why: 'Start by trusting the parent; a kid only takes over if it is truly smaller.',
          },
          {
            match: 'if left < len(heap) && heap[left]',
            note: 'left kid smaller?',
            tone: 'purple',
            role: 'compare',
            why: 'The length check skips kids past the end of the shrinking heap; then we ask who is smaller.',
          },
          {
            match: 'smallest = left',
            note: 'left kid wins so far',
            tone: 'purple',
            role: 'update',
            why: 'Remember the left kid as the smallest so far, so the right kid has to beat it.',
          },
          {
            match: 'if right < len(heap) && heap[right]',
            note: 'right kid even smaller?',
            tone: 'purple',
            role: 'compare',
            why: 'The parent must swap with the **smaller** kid, or the bigger kid would end up above a smaller one.',
          },
          {
            match: 'smallest = right',
            note: 'right kid wins',
            tone: 'purple',
            role: 'update',
            why: 'The right kid is the smallest of the three, so it is the one to rise.',
          },
          {
            match: 'if smallest == root',
            note: 'parent beats both kids: stop',
            tone: 'green',
            role: 'branch',
            why: 'When no kid is smaller, this spot is a valid min-heap and sinking is done.',
          },
          {
            match: 'return',
            note: 'settled: stop sinking',
            tone: 'green',
            role: 'guard',
            why: 'Below a settled parent the heap was already in order, so there is nothing more to fix.',
          },
          {
            match: 'heap[root], heap[smallest] = ',
            note: 'swap with the smaller kid',
            tone: 'purple',
            role: 'move',
            why: 'The smaller kid rises one level and the sinking number drops one level.',
          },
          {
            match: 'root = smallest',
            note: 'keep sinking from the new spot',
            tone: 'purple',
            role: 'move',
            why: 'The sinking number may still be bigger than its new kids, so the loop goes again from there.',
          },
        ],
        cost: {
          time: 'n tops × at most log₂ n sinks each → O(n log n)',
          space: 'the copied heap holds all n numbers → O(n)',
        },
      },
    },
  ],
};

export default spec;
