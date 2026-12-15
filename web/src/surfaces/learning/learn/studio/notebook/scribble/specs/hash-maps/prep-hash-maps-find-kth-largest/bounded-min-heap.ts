import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: a = [7, 2, 9, 4, 1, 5], k = 2 → 7 (the reference example).
 * Trace from the Go variant, instrumented (heap array after every append/swap):
 *   push 7: [7]
 *   push 2: [7 2] → climbs, swap 0↔1 → [2 7]
 *   push 9: [2 7 9] (no climb) · size 3 > 2 → pop: swap 0↔2 [9 7 2] → sink, swap 0↔1
 *           [7 9 2] → cut the last → [7 9]
 *   push 4: [7 9 4] → climbs, swap 0↔2 [4 9 7] · pop: swap 0↔2 [7 9 4] → no sink → [7 9]
 *   push 1: [7 9 1] → [1 9 7] · pop → [7 9 1] → [7 9]
 *   push 5: [7 9 5] → [5 9 7] · pop → [7 9 5] → [7 9]
 *   return (*values)[0] = 7
 * Node ids are heap slots 0–2; slot 2 only exists between a push and its pop.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 50, y: 14 },
    { id: '1', x: 28, y: 62 },
    { id: '2', x: 72, y: 62 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-find-kth-largest',
  solution: {
    approachId: 'bounded-min-heap',
    label: 'Bounded min-heap',
    file: 'variants/min-heap.go',
  },
  title: 'Kth Largest with a bounded min-heap',
  kicker: 'Keep only the 2 tallest towers seen so far, the shorter one on top',
  steps: [
    {
      id: 'story',
      label: 'The towers',
      title: 'Which tower is the 2nd tallest?',
      tone: 'teal',
      body: [
        'Six block towers stand in a row, heights 7, 2, 9, 4, 1 and 5.',
        'Find the 2nd tallest (**k = 2**). The tallest is 9, so we want the one just below it.',
      ],
      note: 'Equal heights count separately: two towers of 9 would be 1st and 2nd.',
      scene: {
        kind: 'story',
        headline: 'Find the 2nd tallest tower',
        props: [
          { icon: 'building', label: 'Six towers', sub: '7 2 9 4 1 5', tone: 'orange', badge: '6' },
          { icon: 'trophy', label: '2nd tallest', sub: 'k = 2', tone: 'pink' },
        ],
        arrows: [{ from: 0, to: 1, label: 'which one?', tone: 'faint', dashed: true }],
        footer: 'This time: keep only the 2 tallest, the shorter on top.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Split the row, or keep a top 2?',
      tone: 'pink',
      body: [
        'The main way splits the row around a [[pink|pivot]] again and again, throwing away the side that cannot hold the answer.',
        'This way walks the towers **once** and keeps only the [[green|2 tallest]] seen so far in a small heap. It never moves the row, and it would work even if towers arrived one at a time.',
      ],
      note: 'The price: every tower costs a trip through the heap, about log k steps. Quickselect is faster on average, but it shuffles the row.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find one tower',
        cards: [
          {
            title: 'Quickselect',
            lines: ['split around a pivot', 'keep only one side', 'the main way'],
            value: 'O(n) avg',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Bounded min-heap',
            lines: [
              'keep the 2 tallest so far',
              'the shorter one on top',
              'one walk, row untouched',
            ],
            value: 'O(n log k)',
            tone: 'green',
            icon: 'trophy',
            wins: true,
          },
        ],
        footer: 'Here we follow the bounded min-heap.',
      },
    },
    {
      id: 'key-idea',
      label: 'Shortest of the top',
      title: 'The 2nd tallest: shorter of the top 2',
      tone: 'purple',
      body: [
        'Ask a different question: which are the [[green|2 tallest]] towers? Then the 2nd tallest is simply the **shorter** of those two.',
        'So keep the 2 tallest in a **min heap**, smallest on top. The top is the answer, and it is the first to go when a taller tower turns up.',
      ],
      note: 'In a min heap every spot is no bigger than the spots below it, so the smallest is always on top.',
      scene: {
        kind: 'array',
        headline: 'The six towers',
        display: 'bars',
        rows: [{ values: [7, 2, 9, 4, 1, 5] }],
        frames: [
          {
            hint: 'The 2 tallest towers are 9 and 7.',
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'The shorter of those two is 7: that is the 2nd tallest.',
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 0, tone: 'purple', style: 'ring' },
            ],
            pointers: [{ at: 0, label: 'top', tone: 'purple' }],
            say: { text: 'k-th tallest = shortest of the k tallest', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the heap',
      title: 'Towers 7, 2 and 9 go in',
      tone: 'blue',
      body: [
        'Each tower goes into the next free slot at the bottom, then [[blue|climbs]] while it is smaller than the slot above it.',
        'If the heap now holds more than 2, the top pops off: it swaps with the last slot, the new top [[orange|sinks]] below anything smaller, and the last slot is cut off.',
      ],
      note: 'The strip is the same heap as a row: slot 0 is the top, slots 1 and 2 hang under it.',
      scene: {
        ...tree,
        headline: 'The heap after each move, k = 2',
        frames: [
          {
            hint: '7 goes in first. Alone in the heap, it sits on top.',
            labels: { '0': '7' },
            tags: { '0': 'top' },
            hide: ['1', '2'],
            nodes: { '0': 'current' },
            strip: { label: 'heap', items: ['7'] },
            board: [{ label: 'push', value: '7', tone: 'blue' }],
          },
          {
            hint: '2 goes into the free slot under the 7.',
            labels: { '0': '7', '1': '2' },
            tags: { '0': 'top' },
            hide: ['2'],
            nodes: { '1': 'current' },
            edges: [{ from: '0', to: '1', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['7', '2'] },
            board: [{ label: 'push', value: '2', tone: 'blue' }],
          },
          {
            hint: '2 < 7, so it climbs: the two swap. The smaller one is on top.',
            labels: { '0': '2', '1': '7' },
            tags: { '0': 'top' },
            hide: ['2'],
            nodes: { '0': 'current' },
            edges: [{ from: '0', to: '1', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['2', '7'] },
            board: [{ label: 'climb', value: '2 < 7', tone: 'blue' }],
          },
          {
            hint: '9 goes into slot 2. 9 > 2, so it stays put. Three towers: one too many.',
            labels: { '0': '2', '1': '7', '2': '9' },
            tags: { '0': 'top' },
            nodes: { '2': 'current' },
            strip: { label: 'heap', items: ['2', '7', '9'] },
            board: [
              { label: 'push', value: '9', tone: 'blue' },
              { label: 'size', value: '3 > k = 2', tone: 'red' },
            ],
          },
          {
            hint: 'Pop the top. First the 2 swaps places with the last slot, the 9.',
            labels: { '0': '9', '1': '7', '2': '2' },
            tags: { '0': 'top' },
            nodes: { '2': 'current' },
            tones: { '2': 'red' },
            edges: [{ from: '0', to: '2', tone: 'red', style: 'bold' }],
            strip: { label: 'heap', items: ['9', '7', '2'] },
            board: [{ label: 'pop', value: 'the 2', tone: 'red' }],
          },
          {
            hint: '9 is bigger than the 7 below it, so it sinks: they swap.',
            labels: { '0': '7', '1': '9', '2': '2' },
            tags: { '0': 'top' },
            nodes: { '0': 'current' },
            tones: { '2': 'red' },
            edges: [{ from: '0', to: '1', tone: 'orange', style: 'bold' }],
            strip: { label: 'heap', items: ['7', '9', '2'] },
            board: [{ label: 'sink', value: '9 > 7', tone: 'orange' }],
          },
          {
            hint: 'The 2 in the last slot is cut off. The heap holds the 2 tallest so far: 7 and 9.',
            labels: { '0': '7', '1': '9' },
            tags: { '0': 'top' },
            hide: ['2'],
            nodes: { '0': 'done', '1': 'done' },
            strip: { label: 'heap', items: ['7', '9'] },
            board: [{ label: 'top', value: '7', tone: 'green' }],
            say: { text: '2 is out: two taller towers beat it', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'bounce',
      label: 'In and straight out',
      title: 'Towers 4, 1 and 5 bounce off',
      tone: 'orange',
      body: [
        'Every tower is pushed in, even a short one. The heap swells to 3, so the top pops off again.',
        'Towers shorter than 7 [[blue|climb]] to the top, only to be thrown straight back out: they can never be among the 2 tallest.',
      ],
      note: 'This code never checks first. It always pushes, then pops whenever the heap holds more than k.',
      scene: {
        ...tree,
        headline: 'Heap 7, 9 meets towers 4, 1, 5',
        frames: [
          {
            hint: 'The heap holds 7 and 9. Three towers are left: 4, 1 and 5.',
            labels: { '0': '7', '1': '9' },
            tags: { '0': 'top' },
            hide: ['2'],
            strip: { label: 'heap', items: ['7', '9'] },
            board: [{ label: 'left', value: '4, 1, 5' }],
          },
          {
            hint: '4 goes into slot 2, then climbs: 4 < 7, so it swaps to the top.',
            labels: { '0': '4', '1': '9', '2': '7' },
            tags: { '0': 'top' },
            nodes: { '0': 'current' },
            edges: [{ from: '0', to: '2', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['4', '9', '7'] },
            board: [
              { label: 'push', value: '4', tone: 'blue' },
              { label: 'size', value: '3 > k = 2', tone: 'red' },
            ],
          },
          {
            hint: 'Pop: 4 swaps back to the last slot and is cut off. 7 is on top again.',
            labels: { '0': '7', '1': '9' },
            tags: { '0': 'top' },
            hide: ['2'],
            nodes: { '0': 'done', '1': 'done' },
            strip: { label: 'heap', items: ['7', '9'] },
            board: [{ label: 'pop', value: 'the 4', tone: 'red' }],
            say: { text: '4 in, 4 out', tone: 'red' },
          },
          {
            hint: '1 goes into slot 2 and climbs to the top: 1 < 7.',
            labels: { '0': '1', '1': '9', '2': '7' },
            tags: { '0': 'top' },
            nodes: { '0': 'current' },
            edges: [{ from: '0', to: '2', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['1', '9', '7'] },
            board: [
              { label: 'push', value: '1', tone: 'blue' },
              { label: 'size', value: '3 > k = 2', tone: 'red' },
            ],
          },
          {
            hint: 'Pop: the 1 goes straight back out. 7 is on top again.',
            labels: { '0': '7', '1': '9' },
            tags: { '0': 'top' },
            hide: ['2'],
            nodes: { '0': 'done', '1': 'done' },
            strip: { label: 'heap', items: ['7', '9'] },
            board: [{ label: 'pop', value: 'the 1', tone: 'red' }],
          },
          {
            hint: '5 goes into slot 2 and climbs to the top: 5 < 7.',
            labels: { '0': '5', '1': '9', '2': '7' },
            tags: { '0': 'top' },
            nodes: { '0': 'current' },
            edges: [{ from: '0', to: '2', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['5', '9', '7'] },
            board: [
              { label: 'push', value: '5', tone: 'blue' },
              { label: 'size', value: '3 > k = 2', tone: 'red' },
            ],
          },
          {
            hint: 'Pop: the 5 goes back out too. Every tower is done, and 7 is on top.',
            labels: { '0': '7', '1': '9' },
            tags: { '0': 'top' },
            hide: ['2'],
            nodes: { '0': 'done', '1': 'done' },
            strip: { label: 'heap', items: ['7', '9'] },
            board: [{ label: 'top', value: '7', tone: 'green' }],
            say: { text: 'the heap still holds the 2 tallest: 7 and 9', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The 2nd tallest tower is 7',
      tone: 'green',
      body: [
        'The top of the heap is **7**, the shorter of the 2 tallest towers. Only 9 is taller.',
        'The row of towers was never moved: 7, 2, 9, 4, 1, 5, just as it started.',
      ],
      note: 'Answer: 7, the same tower quickselect finds.',
      scene: {
        kind: 'array',
        headline: 'The row, untouched',
        display: 'bars',
        rows: [{ values: [7, 2, 9, 4, 1, 5] }],
        frames: [
          {
            hint: 'The heap kept 7 and 9. Its top, 7, is the 2nd tallest.',
            pointers: [{ at: 0, label: 'k = 2', tone: 'green' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 3, to: 5, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '7', tone: 'green' }],
            say: { text: 'every crossed tower was popped out of the heap', tone: 'faint' },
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
        'kthLargestMinHeap is the heap: Less says the smaller value goes on top. The loop pushes every tower and pops the top whenever the heap holds more than k.',
      ],
      note: 'heap.Push does the climbing; heap.Pop does the swap and the sinking. The Push and Pop methods only add or cut the last slot.',
      scene: {
        kind: 'code',
        code: 'import "container/heap"\n\ntype kthLargestMinHeap []int\n\nfunc (values kthLargestMinHeap) Len() int {\n\treturn len(values)\n}\n\nfunc (values kthLargestMinHeap) Less(left, right int) bool {\n\treturn values[left] < values[right]\n}\n\nfunc (values kthLargestMinHeap) Swap(left, right int) {\n\tvalues[left], values[right] = values[right], values[left]\n}\n\nfunc (values *kthLargestMinHeap) Push(value any) {\n\t*values = append(*values, value.(int))\n}\n\nfunc (values *kthLargestMinHeap) Pop() any {\n\told := *values\n\tlast := len(old) - 1\n\tvalue := old[last]\n\t*values = old[:last]\n\treturn value\n}\n\nfunc findKthLargest(a []int, k int) int {\n\tvalues := &kthLargestMinHeap{}\n\theap.Init(values)\n\tfor _, value := range a {\n\t\theap.Push(values, value)\n\t\tif values.Len() > k {\n\t\t\theap.Pop(values)\n\t\t}\n\t}\n\treturn (*values)[0]\n}\n',
        notes: [
          {
            match: 'return len(values)',
            note: 'how many towers are kept',
            tone: 'purple',
            role: 'result',
            why: 'container/heap asks for the size to know where the heap ends.',
          },
          {
            match: 'return values[left] < values[right]',
            note: 'smaller on top: a min heap',
            tone: 'purple',
            role: 'compare',
            why: 'The shortest of the kept towers sits on top, so it is the one thrown out when the heap is over k.',
          },
          {
            match: 'values[left], values[right] = values[right], values[left]',
            note: 'swap two slots',
            tone: 'purple',
            role: 'move',
            why: 'A tower climbs or sinks by swapping, like 2 climbing over 7.',
          },
          {
            match: '*values = append(*values',
            note: 'a new last slot',
            tone: 'purple',
            role: 'push',
            why: 'heap.Push adds at the bottom first, then lets it climb.',
          },
          {
            match: 'old := *values',
            note: 'look at the heap row',
            tone: 'purple',
            role: 'setup',
            why: 'heap.Pop has already swapped the top into the last slot.',
          },
          {
            match: 'last := len(old) - 1',
            note: 'the last slot',
            tone: 'purple',
            role: 'setup',
            why: 'The tower leaving now sits at the end of the row.',
          },
          {
            match: 'value := old[last]',
            note: 'the tower leaving',
            tone: 'purple',
            role: 'lookup',
            why: 'This is the old top: the shortest kept tower.',
          },
          {
            match: '*values = old[:last]',
            note: 'cut off the last slot',
            tone: 'purple',
            role: 'pop',
            why: 'Shrinking the row removes the shortest tower for good.',
          },
          {
            match: 'return value',
            note: 'hand the short tower back',
            tone: 'purple',
            role: 'pop',
            why: 'heap.Pop returns the tower thrown out; the first one out is 2, when 9 makes the heap three tall.',
          },
          {
            match: 'values := &kthLargestMinHeap{}',
            note: 'the kept towers, at most k',
            tone: 'purple',
            role: 'setup',
            why: 'This method keeps only k towers (2 here) instead of sorting all six.',
          },
          {
            match: 'heap.Init(values)',
            note: 'an empty heap',
            tone: 'purple',
            role: 'setup',
            why: 'An empty heap is already in order; Init makes it ready for Push and Pop.',
          },
          {
            match: 'for _, value := range a',
            note: 'each tower once, left to right',
            tone: 'blue',
            role: 'loop',
            why: 'One pass, each tower costing O(log k): O(n log k) time and only O(k) memory.',
          },
          {
            match: 'heap.Push(values, value)',
            note: 'push it in; small ones climb',
            tone: 'green',
            role: 'push',
            why: 'Every tower gets a turn; if it is too short it will be popped right back out.',
          },
          {
            match: 'if values.Len() > k',
            note: 'more than k towers kept?',
            tone: 'red',
            role: 'guard',
            why: 'Holding k+1 towers means one of them cannot be among the k tallest.',
          },
          {
            match: 'heap.Pop(values)',
            note: 'throw out the shortest',
            tone: 'red',
            role: 'pop',
            why: 'The top is the shortest kept, so popping it keeps the k tallest so far — [7 9] after 9 arrives.',
          },
          {
            match: 'return (*values)[0]',
            note: 'the top: shortest of the k tallest',
            tone: 'green',
            role: 'result',
            why: 'The smallest of the 2 tallest towers is the 2nd largest overall: 7.',
          },
        ],
        cost: {
          time: 'each tower: one push, maybe one pop → O(n log k)',
          space: 'a heap of at most k + 1 towers → O(k)',
        },
      },
    },
  ],
};

export default spec;
