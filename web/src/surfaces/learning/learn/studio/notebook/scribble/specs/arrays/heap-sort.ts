import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: [4, 10, 3, 5, 1, 8] → heap [10, 5, 8, 4, 1, 3] (3 swaps) → [1, 3, 4, 5, 8, 10] (9 more swaps). */

const start = [4, 10, 3, 5, 1, 8];
const heap = [10, 5, 8, 4, 1, 3];
const sorted = [1, 3, 4, 5, 8, 10];

/*
 * The tree is drawn by slot: node ids are slot numbers 0–5, and each frame's
 * `labels` write the value that slot holds, so values sink through the tree in
 * step with the row underneath (the strip).
 */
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

/** The values in the circles and the same numbers as a row under the tree. */
const show = (row: number[]) => ({
  labels: Object.fromEntries(row.map((value, slot) => [String(slot), String(value)])),
  strip: { label: 'row', items: row.map(String) },
});

/** Slot-number tags for the slots still in the heap. */
const slotTags = (size = SLOTS.length) =>
  Object.fromEntries(SLOTS.slice(0, size).map((slot) => [String(slot), `#${slot}`]));

/** Retired slots (from `size` to the end) get a tick. */
const retired = (size: number) =>
  Object.fromEntries(SLOTS.slice(size).map((slot) => [String(slot), 'done' as const]));

const heapChip = (size: number) => [
  { label: 'heap', value: `slots 0–${size - 1}`, tone: 'blue' as const },
];

const spec: ScribbleSpec = {
  itemId: 'heap-sort',
  title: 'How Heap Sort works',
  kicker: 'A family tree of numbers, a crown on top, and a king who keeps retiring',
  steps: [
    {
      id: 'story',
      label: 'King of the hill',
      title: 'Crown the biggest, retire it',
      tone: 'teal',
      body: [
        'Sort six numbers: [[teal|4, 10, 3, 5, 1, 8]]. The trick is a special tree called a **max-heap**: every parent is at least as big as its two kids. So the biggest number wears the [[orange|crown]] at the top.',
        'Take the king off the top, put it at the back of the row, let the tree fix itself, and repeat.',
      ],
      note: 'The tree isn’t built separately — it hides inside the array itself.',
      scene: {
        kind: 'story',
        headline: 'Crown the biggest, retire it, repeat',
        props: [
          { icon: 'cards', label: 'Six numbers', sub: '4 10 3 5 1 8', tone: 'teal' },
          { icon: 'crown', label: 'Biggest on top', sub: 'parent ≥ kids', tone: 'orange' },
          { icon: 'trophy', label: 'Retire the king', sub: 'move to the back', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'No extra array: everything happens inside the row.',
      },
    },
    {
      id: 'two-ways',
      label: 'Scan or heap',
      title: 'Hunt for the biggest, or keep it on top?',
      tone: 'pink',
      body: [
        'Finding the biggest number by looking at all of them, round after round, takes about n × n ÷ 2 looks — that is selection sort.',
        'A heap keeps the biggest on top all the time. After removing it, the tree is fixed with a few swaps — at most the tree’s height, about [[green|log₂ n]].',
      ],
      note: 'A tree holding a million numbers is only 20 levels tall.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the biggest each round',
        cards: [
          {
            title: 'Scan for the max',
            lines: ['look at every number', 'to find the biggest', 'again every round'],
            value: 'O(n²)',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Keep a heap',
            lines: [
              'the biggest is always on top',
              'fix the tree in a few swaps',
              'after each round',
            ],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'crown',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'tree',
      label: 'The hidden tree',
      title: 'The row is secretly a tree',
      tone: 'blue',
      body: [
        'Read the row as a tree, level by level: slot 0 on top, then slots 1–2, then slots 3–6, and so on. Nothing moves — it is just a way of looking.',
        'The kids of slot i are always at slots [[blue|2i + 1]] and [[blue|2i + 2]].',
      ],
      note: 'Circles hold the values, the little tags are slot numbers, and the row underneath is the same six numbers.',
      scene: {
        ...tree,
        headline: 'The same row, drawn as a tree',
        frames: [
          {
            hint: 'Slot 0 is the top. Slots 1 and 2 are its kids; slots 3, 4 and 5 are the next level.',
            ...show(start),
            tags: slotTags(),
          },
          {
            hint: 'Slot 1 (the 10) has kids at slots 2·1 + 1 = 3 and 2·1 + 2 = 4: the 5 and the 1.',
            ...show(start),
            nodes: { '1': 'current', '3': 'frontier', '4': 'frontier' },
            edges: [
              { from: '1', to: '3', tone: 'blue' },
              { from: '1', to: '4', tone: 'blue' },
            ],
            tags: slotTags(),
          },
          {
            hint: 'Not a heap yet: the top, 4, is smaller than its kid 10. That has to be fixed.',
            ...show(start),
            nodes: { '0': 'current' },
            tones: { '0': 'red' },
            edges: [{ from: '0', to: '1', tone: 'red' }],
            tags: slotTags(),
            say: { text: 'a parent smaller than a kid breaks the heap', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Build the heap',
      title: 'Build the heap: parents sink',
      tone: 'purple',
      body: [
        'Visit every parent from the **last one back to the top**, and let it [[purple|sink]]. If a kid is bigger, swap with the bigger kid, and keep sinking from there.',
        'Slots with no kids are tiny heaps already, so they are skipped.',
      ],
      note: 'Sinking is called siftDown in the code. The ring follows the number that is sinking.',
      scene: {
        ...tree,
        headline: 'Parents 2, 1, 0 sink in turn',
        frames: [
          {
            hint: 'The last parent is slot 6 ÷ 2 − 1 = 2. Fix parents from there back to slot 0.',
            ...show(start),
            nodes: { '2': 'current' },
            tags: slotTags(),
          },
          {
            hint: 'Slot 2 (3) has one kid, slot 5 (8). 8 is bigger → swap. Slot 5 has no kids: stop.',
            ...show([4, 10, 8, 5, 1, 3]),
            nodes: { '5': 'current' },
            edges: [{ from: '2', to: '5', tone: 'purple' }],
            tags: slotTags(),
          },
          {
            hint: 'Slot 1 (10) vs its kids 5 and 1: 10 is already the biggest. Nothing to do.',
            ...show([4, 10, 8, 5, 1, 3]),
            nodes: { '1': 'current' },
            tones: { '1': 'green' },
            edges: [
              { from: '1', to: '3', tone: 'green', style: 'dashed' },
              { from: '1', to: '4', tone: 'green', style: 'dashed' },
            ],
            tags: slotTags(),
          },
          {
            hint: 'Slot 0 (4) vs its kids 10 and 8: 10 is the biggest → swap. The 4 keeps sinking…',
            ...show([10, 4, 8, 5, 1, 3]),
            nodes: { '1': 'current' },
            edges: [{ from: '0', to: '1', tone: 'purple' }],
            tags: slotTags(),
          },
          {
            hint: '…now in slot 1, the 4 vs its kids 5 and 1: 5 is bigger → swap. Heap built!',
            ...show(heap),
            nodes: { '3': 'current' },
            tones: { '0': 'orange' },
            edges: [{ from: '1', to: '3', tone: 'purple' }],
            tags: slotTags(),
            say: { text: 'every parent ≥ its kids ✓ — 3 swaps', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'heap',
      label: 'The heap',
      title: 'The biggest is on top',
      tone: 'orange',
      body: [
        'The row now reads 10 5 8 4 1 3. As a tree, every parent is at least as big as its kids, so the [[orange|biggest, 10]], sits on top.',
        'A heap is **not sorted** — it only promises one thing: the biggest is on top. That is all we need.',
      ],
      note: 'King of the hill: the top spot always holds the biggest number left.',
      scene: {
        ...tree,
        headline: 'After building: 10 5 8 4 1 3',
        frames: [
          {
            hint: 'Every parent beats its kids: 10 ≥ 5 and 8, 5 ≥ 4 and 1, 8 ≥ 3.',
            ...show(heap),
            nodes: { '0': 'current' },
            tones: { '0': 'orange' },
            tags: slotTags(),
            say: { text: 'the king, 10, sits in slot 0', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'sort-down',
      label: 'Retire the kings',
      title: 'Retire the king, shrink, sink',
      tone: 'green',
      body: [
        'Each round: swap the king in slot 0 with the [[orange|last slot of the heap]]. That number is now home for good, and the heap shrinks by one.',
        'The number that landed on top is probably small, so it [[purple|sinks]] back down. Repeat until the heap is one slot.',
      ],
      note: 'Orange = the two slots that just swapped. Green ticks = retired kings, filling the row from the back.',
      scene: {
        ...tree,
        headline: 'Ticks are home; the rest is still a heap',
        frames: [
          {
            hint: 'Swap the king (10) with slot 5. 10 is home; the heap shrinks to slots 0–4.',
            ...show([3, 5, 8, 4, 1, 10]),
            nodes: retired(5),
            tones: { '0': 'orange', '5': 'orange' },
            tags: slotTags(5),
            board: heapChip(5),
          },
          {
            hint: 'The new top, 3, sinks: kids 5 and 8 → swap with 8. Slot 2 has no kids in the heap.',
            ...show([8, 5, 3, 4, 1, 10]),
            nodes: { ...retired(5), '2': 'current' },
            tones: { '2': 'purple' },
            edges: [{ from: '0', to: '2', tone: 'purple' }],
            tags: slotTags(5),
            board: heapChip(5),
          },
          {
            hint: 'Retire 8: swap it with slot 4. The heap is now slots 0–3.',
            ...show([1, 5, 3, 4, 8, 10]),
            nodes: retired(4),
            tones: { '0': 'orange', '4': 'orange' },
            tags: slotTags(4),
            board: heapChip(4),
          },
          {
            hint: '1 sinks: kids 5 and 3 → swap with 5.',
            ...show([5, 1, 3, 4, 8, 10]),
            nodes: { ...retired(4), '1': 'current' },
            tones: { '1': 'purple' },
            edges: [{ from: '0', to: '1', tone: 'purple' }],
            tags: slotTags(4),
            board: heapChip(4),
          },
          {
            hint: '1 sinks again: its only kid inside the heap is 4 (slot 3) → swap.',
            ...show([5, 4, 3, 1, 8, 10]),
            nodes: { ...retired(4), '3': 'current' },
            tones: { '3': 'purple' },
            edges: [{ from: '1', to: '3', tone: 'purple' }],
            tags: slotTags(4),
            board: heapChip(4),
          },
          {
            hint: 'Retire 5: swap it with slot 3. The heap is now slots 0–2.',
            ...show([1, 4, 3, 5, 8, 10]),
            nodes: retired(3),
            tones: { '0': 'orange', '3': 'orange' },
            tags: slotTags(3),
            board: heapChip(3),
          },
          {
            hint: '1 sinks: kids 4 and 3 → swap with 4.',
            ...show([4, 1, 3, 5, 8, 10]),
            nodes: { ...retired(3), '1': 'current' },
            tones: { '1': 'purple' },
            edges: [{ from: '0', to: '1', tone: 'purple' }],
            tags: slotTags(3),
            board: heapChip(3),
          },
          {
            hint: 'Retire 4: swap it with slot 2. The new top, 3, beats its kid 1 — no sinking.',
            ...show([3, 1, 4, 5, 8, 10]),
            nodes: retired(2),
            tones: { '0': 'orange', '2': 'orange' },
            edges: [{ from: '0', to: '1', tone: 'green', style: 'dashed' }],
            tags: slotTags(2),
            board: heapChip(2),
          },
          {
            hint: 'Retire 3: swap it with slot 1. A heap of one slot is done. Sorted!',
            ...show(sorted),
            nodes: retired(0),
            tones: { '0': 'orange', '1': 'orange' },
            say: { text: 'kings retired: 10, 8, 5, 4, 3', tone: 'green' },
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
        'The row reads [[pink|1 3 4 5 8 10]]. Five kings retired — 10, 8, 5, 4, 3 — biggest first, filling the row from the back.',
        'Building the heap took 3 swaps and the rounds took 9 more. No second array was ever needed.',
      ],
      note: 'Answer: 1 3 4 5 8 10, sorted in place.',
      scene: {
        kind: 'array',
        headline: 'Sorted from the back forward',
        rows: [{ values: sorted }],
        frames: [
          {
            hint: 'The last slot left, holding 1, is the smallest — it never had to be retired.',
            marks: [{ from: 0, to: 5, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'build swaps', value: '3', tone: 'purple' },
              { label: 'round swaps', value: '9', tone: 'orange' },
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
        'heapSort builds the heap, then retires one king per round. siftDown is the sinking you watched. Each coloured line is something you just played.',
      ],
      note: 'siftDown gets a size, so retired kings at the back are never touched again.',
      scene: {
        kind: 'code',
        code: 'func heapSort(nums []int) {\n\tn := len(nums)\n\tfor i := n/2 - 1; i >= 0; i-- {\n\t\tsiftDown(nums, i, n)\n\t}\n\tfor end := n - 1; end > 0; end-- {\n\t\tnums[0], nums[end] = nums[end], nums[0]\n\t\tsiftDown(nums, 0, end)\n\t}\n}\n\nfunc siftDown(nums []int, root, size int) {\n\tfor {\n\t\tlargest := root\n\t\tleft, right := 2*root+1, 2*root+2\n\t\tif left < size && nums[left] > nums[largest] {\n\t\t\tlargest = left\n\t\t}\n\t\tif right < size && nums[right] > nums[largest] {\n\t\t\tlargest = right\n\t\t}\n\t\tif largest == root {\n\t\t\treturn\n\t\t}\n\t\tnums[root], nums[largest] = nums[largest], nums[root]\n\t\troot = largest\n\t}\n}\n',
        notes: [
          {
            match: 'n := len(nums)',
            note: 'six numbers in the row',
            tone: 'teal',
            role: 'setup',
            why: 'The heap starts as the whole row; n is also where the first parent is found.',
          },
          {
            match: 'for i := n/2 - 1',
            note: 'every parent, from the last back to the top',
            tone: 'purple',
            role: 'loop',
            why: 'Slots after n/2 − 1 have no kids, so they are tiny heaps already — the build starts at slot 2.',
          },
          {
            match: 'siftDown(nums, i, n)',
            note: 'let it sink: this builds the heap',
            tone: 'purple',
            role: 'recurse',
            why: 'Going bottom-up means both kids are already heaps when a parent sinks, so one sink fixes its whole branch.',
          },
          {
            match: 'for end := n - 1',
            note: 'one round per king',
            tone: 'green',
            role: 'loop',
            why: 'Each round retires one king into slot end, so the sorted part grows from the back.',
          },
          {
            match: 'nums[0], nums[end] = ',
            note: 'retire the king to the back',
            tone: 'orange',
            role: 'move',
            why: 'The biggest number left belongs in the last unsorted slot — 10 goes to slot 5 first, then 8 to slot 4.',
          },
          {
            match: 'siftDown(nums, 0, end)',
            note: 'the new top sinks inside the smaller heap',
            tone: 'purple',
            role: 'recurse',
            why: 'Passing end as the size keeps the retired kings out, while the small number now on top sinks back down.',
          },
          {
            match: 'for {',
            note: 'sink until it settles',
            tone: 'purple',
            role: 'loop',
            why: 'A small number may need to sink several levels, so the loop runs until it finds its spot.',
          },
          {
            match: 'largest := root',
            note: 'assume the parent is the biggest',
            tone: 'blue',
            role: 'setup',
            why: 'Trust the parent first; a kid only takes over if it is truly bigger.',
          },
          {
            match: 'left, right := ',
            note: 'kids live at 2i + 1 and 2i + 2',
            tone: 'blue',
            role: 'lookup',
            why: 'The tree is never built — slot arithmetic finds the kids inside the row itself.',
          },
          {
            match: 'if left < size && nums[left] > nums[largest]',
            note: 'left kid there, and bigger?',
            tone: 'blue',
            role: 'compare',
            why: 'The size check skips kids that do not exist and the retired kings at the back.',
          },
          {
            match: 'largest = left',
            note: 'the left kid leads so far',
            tone: 'blue',
            role: 'update',
            why: 'Remember the left kid as the biggest of the three so far.',
          },
          {
            match: 'if right < size && nums[right] > nums[largest]',
            note: 'right kid there, and even bigger?',
            tone: 'blue',
            role: 'compare',
            why: 'Comparing with largest, not root, picks the **bigger** of the two kids.',
          },
          {
            match: 'largest = right',
            note: 'the right kid wins',
            tone: 'blue',
            role: 'update',
            why: 'Now largest points at the biggest of parent, left kid and right kid.',
          },
          {
            match: 'if largest == root',
            note: 'parent beats both kids: stop',
            tone: 'green',
            role: 'branch',
            why: 'If no kid is bigger, the heap rule holds here and everywhere below, so sinking is done.',
          },
          {
            match: 'return',
            note: 'settled: stop sinking',
            tone: 'green',
            role: 'guard',
            why: 'Leaving early saves work — the branch below was already a heap.',
          },
          {
            match: 'nums[root], nums[largest] = ',
            note: 'swap with the bigger kid',
            tone: 'purple',
            role: 'move',
            why: 'Swapping with the **bigger** kid makes sure the new parent is at least as big as its other kid.',
          },
          {
            match: 'root = largest',
            note: 'keep sinking from the kid’s slot',
            tone: 'purple',
            role: 'move',
            why: 'The small number now sits one level down and may still be smaller than its new kids.',
          },
        ],
        cost: {
          time: 'n rounds × at most log₂ n sinks each → O(n log n)',
          space: 'the heap lives inside the row → O(1)',
        },
      },
    },
  ],
};

export default spec;
