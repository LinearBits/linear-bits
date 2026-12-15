import type { ArrayScene, GraphScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): nums = [7, 2, 4, 3, 1, 5], k = 3 → [7, 4, 4, 5].
 * Instrumented trace of variants/max-heap.go (heap slots in array order, height@position):
 *   i=0 push 7@0 → [7@0]
 *   i=1 push 2@1 → [7@0 2@1]
 *   i=2 push 4@2 → [7@0 2@1 4@2]; top 7@0 in view → res [7]
 *   i=3 push 3@3 → [7@0 3@3 4@2 2@1] (3 climbs past 2); top 7@0: 0 ≤ 3−3 → pop
 *       → [4@2 3@3 2@1]; top 4@2 in view → res [7, 4]
 *   i=4 push 1@4 → [4@2 3@3 2@1 1@4]; top 4@2 in view → res [7, 4, 4]
 *       (2@1 is out of view, 1 ≤ 4−3, but buried — never checked)
 *   i=5 push 5@5 → [5@5 4@2 2@1 1@4 3@3] (5 climbs to the top) → res [7, 4, 4, 5]
 *       (4@2 and 2@1 are out of view, still in the heap)
 */

const hills = [7, 2, 4, 3, 1, 5];
const res = (...values: SpecCell[]): SpecCell[] => [...values, '', '', '', ''].slice(0, 4);

const twoRows = (answers: SpecCell[]): Omit<ArrayScene, 'frames' | 'headline'> => ({
  kind: 'array',
  rows: [
    { label: 'nums', values: hills },
    { label: 'res', values: answers, showIndex: false },
  ],
});

const tree = (headline: string, frames: GraphScene['frames']): GraphScene => ({
  kind: 'graph',
  headline,
  nodes: [
    { id: 's0', x: 50, y: 12 },
    { id: 's1', x: 28, y: 48 },
    { id: 's2', x: 72, y: 48 },
    { id: 's3', x: 14, y: 86 },
    { id: 's4', x: 42, y: 86 },
  ],
  edges: [
    { from: 's0', to: 's1' },
    { from: 's0', to: 's2' },
    { from: 's1', to: 's3' },
    { from: 's1', to: 's4' },
  ],
  frames,
});

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-find-max-in-sliding-window',
  solution: {
    approachId: 'lazy-max-heap',
    label: 'Lazy max-heap',
    file: 'variants/max-heap.go',
  },
  title: 'Sliding Window Max with a lazy heap',
  kicker: 'Pile every hill up with the tallest on top; toss the top once it is out of view',
  steps: [
    {
      id: 'story',
      label: 'The train window',
      title: 'The tallest hill in the window',
      tone: 'teal',
      body: [
        'You ride a train past six hills with heights 7, 2, 4, 3, 1, 5. The window shows [[teal|3 hills]] at a time and slides one hill to the right at each stop.',
        'At every stop, write down the **tallest** hill you can see.',
      ],
      note: 'k = 3 hills per window, so there are 6 − 3 + 1 = 4 stops.',
      scene: {
        kind: 'story',
        headline: 'Tallest of every 3 hills in a row?',
        props: [
          { icon: 'mountain', label: 'Hill heights', sub: '7 2 4 3 1 5', tone: 'green' },
          { icon: 'camera', label: 'Window of 3', sub: 'slides right', tone: 'blue' },
          { icon: 'trophy', label: 'Tallest in view', sub: 'at each stop', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'max', tone: 'faint', dashed: true },
        ],
        footer: 'This time: a pile that keeps the tallest hill on top.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Keep contenders, or keep a pile?',
      tone: 'pink',
      body: [
        'The main way keeps a short line of [[purple|contenders]]: smaller hills behind a new one are thrown out, so the front is always the tallest in view.',
        'This way throws every hill onto a [[green|max-heap]], a pile that always has the tallest on top. Before reading the top, toss it if it has slid out of the window. Old hills deeper down just wait.',
      ],
      note: 'A simpler rule — but the pile can hold all n hills, and each push or pop costs about log n moves.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find each window’s max',
        cards: [
          {
            title: 'Contenders',
            lines: ['drop smaller ones behind', 'drop the one that left', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'camera',
          },
          {
            title: 'Lazy max-heap',
            lines: ['push every hill', 'the tallest sits on top', 'old top? toss it'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'mountain',
            wins: true,
          },
        ],
        footer: 'Here we follow the heap. It may keep n hills, not just k.',
      },
    },
    {
      id: 'the-heap',
      label: 'The heap',
      title: 'A pile with the tallest on top',
      tone: 'green',
      body: [
        'A [[green|max-heap]] is a tree of slots where every parent is at least as tall as its children. So the tallest hill always sits in the top slot.',
        'Each slot holds a height and that hill’s **position**. A new hill joins at the bottom and climbs past any shorter parent.',
      ],
      note: 'Tags say where each hill stands: “at 3” is position 3. Equal heights? The later position counts as taller.',
      scene: tree('Pushing the first four hills', [
        {
          hint: 'i = 0: hill 7, at position 0, is alone. It is the top.',
          hide: ['s1', 's2', 's3', 's4'],
          nodes: { s0: 'current' },
          labels: { s0: '7' },
          tags: { s0: 'at 0' },
        },
        {
          hint: 'i = 1: the 2 joins below the 7. It is shorter, so it stays down there.',
          hide: ['s2', 's3', 's4'],
          nodes: { s1: 'current' },
          labels: { s0: '7', s1: '2' },
          tags: { s0: 'at 0', s1: 'at 1' },
          edges: [{ from: 's0', to: 's1', tone: 'ink' }],
        },
        {
          hint: 'i = 2: the 4 joins in the next slot. Still shorter than 7, so 7 stays on top.',
          hide: ['s3', 's4'],
          nodes: { s2: 'current' },
          labels: { s0: '7', s1: '2', s2: '4' },
          tags: { s0: 'at 0', s1: 'at 1', s2: 'at 2' },
          edges: [
            { from: 's0', to: 's1', tone: 'ink' },
            { from: 's0', to: 's2', tone: 'ink' },
          ],
          board: [{ label: 'top', value: '7', tone: 'pink' }],
        },
        {
          hint: 'i = 3: the 3 joins at the bottom, under the 2. It is taller than 2.',
          hide: ['s4'],
          nodes: { s3: 'current' },
          labels: { s0: '7', s1: '2', s2: '4', s3: '3' },
          tags: { s0: 'at 0', s1: 'at 1', s2: 'at 2', s3: 'at 3' },
          edges: [
            { from: 's0', to: 's1', tone: 'ink' },
            { from: 's0', to: 's2', tone: 'ink' },
            { from: 's1', to: 's3', tone: 'orange', style: 'bold' },
          ],
          board: [{ label: 'compare', value: '3 > 2: swap', tone: 'orange' }],
        },
        {
          hint: 'So they swap: 3 climbs up a slot. It is shorter than 7, so it stops there.',
          hide: ['s4'],
          nodes: { s1: 'current' },
          labels: { s0: '7', s1: '3', s2: '4', s3: '2' },
          tags: { s0: 'at 0', s1: 'at 3', s2: 'at 2', s3: 'at 1' },
          edges: [
            { from: 's0', to: 's1', tone: 'ink' },
            { from: 's0', to: 's2', tone: 'ink' },
            { from: 's1', to: 's3', tone: 'ink' },
          ],
          board: [{ label: 'top', value: '7', tone: 'pink' }],
          say: { text: 'every parent is taller than its children', tone: 'green' },
        },
      ]),
    },
    {
      id: 'lazy',
      label: 'Only the top',
      title: 'Only the top has to be in view',
      tone: 'orange',
      body: [
        'Now the window shows positions 1 to 3. The top, 7, stands at position 0: it has [[red|slid out of view]] (0 ≤ 3 − 3). Toss it, and the heap brings the next tallest up.',
        'A hill out of view that is **not** on top can stay. It is not the answer, so nobody needs to check it yet. That is what “lazy” means.',
      ],
      note: 'Out of view means position ≤ i − k: the hill is behind the window.',
      scene: tree('Window 1–3, then window 2–4', [
        {
          hint: 'i = 3, window 1–3. The top, 7, is at position 0: out of view.',
          hide: ['s4'],
          nodes: { s0: 'current' },
          tones: { s0: 'red' },
          labels: { s0: '7', s1: '3', s2: '4', s3: '2' },
          tags: { s0: 'at 0', s1: 'at 3', s2: 'at 2', s3: 'at 1' },
          board: [{ label: 'top', value: 'at 0 ≤ 3 − 3: out', tone: 'red' }],
        },
        {
          hint: 'Pop it. The new top is 4, at position 2: in view. Write down 4.',
          hide: ['s3', 's4'],
          nodes: { s0: 'current' },
          labels: { s0: '4', s1: '3', s2: '2' },
          tags: { s0: 'at 2', s1: 'at 3', s2: 'at 1' },
          board: [
            { label: 'top', value: 'at 2: in view', tone: 'green' },
            { label: 'record', value: '4', tone: 'pink' },
          ],
        },
        {
          hint: 'i = 4, window 2–4: push 1. The 2 at position 1 is out of view now.',
          hide: ['s4'],
          nodes: { s3: 'current' },
          tones: { s2: 'red' },
          labels: { s0: '4', s1: '3', s2: '2', s3: '1' },
          tags: { s0: 'at 2', s1: 'at 3', s2: 'at 1', s3: 'at 4' },
          board: [{ label: 'the 2', value: 'at 1 ≤ 4 − 3: out', tone: 'red' }],
        },
        {
          hint: 'But the 2 is not on top. The top, 4 at position 2, is in view: write down 4.',
          hide: ['s4'],
          nodes: { s0: 'current' },
          tones: { s2: 'red' },
          labels: { s0: '4', s1: '3', s2: '2', s3: '1' },
          tags: { s0: 'at 2', s1: 'at 3', s2: 'at 1', s3: 'at 4' },
          board: [
            { label: 'top', value: 'at 2: in view', tone: 'green' },
            { label: 'record', value: '4', tone: 'pink' },
          ],
          say: { text: 'the old 2 just waits down there', tone: 'orange' },
        },
      ]),
    },
    {
      id: 'walk',
      label: 'Ride the train',
      title: 'Ride the train with the heap',
      tone: 'blue',
      body: [
        'For each new hill: push it. While the top has slid out of the window, pop it. Once the window is full, the top is its max.',
        'The strip lists the heap’s slots in order; the shaded first one is the top. 7@0 means height 7 at position 0.',
      ],
      note: 'The bracket is the window. Pink ring: the hill on top of the heap.',
      scene: {
        ...twoRows(res()),
        headline: 'Push, toss old tops, read the top',
        frames: [
          {
            hint: 'Start: the heap is empty and no window is full yet.',
            strip: { label: 'heap', items: [] },
          },
          {
            hint: 'i = 0: push 7@0. The window is not full yet.',
            pointers: [{ at: 0, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, tone: 'blue', style: 'bracket' }],
            strip: { label: 'heap', items: ['7@0'] },
          },
          {
            hint: 'i = 1: push 2@1. It stays below the 7.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'bracket' }],
            strip: { label: 'heap', items: ['7@0', '2@1'] },
          },
          {
            hint: 'i = 2: push 4@2. The window 0–2 is full. The top, 7@0, is in view: write 7.',
            values: [hills, res(7)],
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'heap', items: ['7@0', '2@1', '4@2'] },
            board: [{ label: 'top', value: '7@0: in view', tone: 'pink' }],
          },
          {
            hint: 'i = 3: push 3@3; it climbs past the 2. But the top, 7@0, is out of view.',
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'heap', items: ['7@0', '3@3', '4@2', '2@1'] },
            board: [{ label: 'top', value: '0 ≤ 3 − 3: out', tone: 'orange' }],
          },
          {
            hint: 'Pop the 7. The new top, 4@2, is in view: write 4.',
            values: [hills, res(7, 4)],
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'red', style: 'cross' },
              { from: 2, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'heap', items: ['4@2', '3@3', '2@1'] },
            board: [{ label: 'top', value: '4@2: in view', tone: 'pink' }],
          },
          {
            hint: 'i = 4: push 1@4. The top, 4@2, is in view: write 4. The 2@1 is out, but buried.',
            values: [hills, res(7, 4, 4)],
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [
              { from: 2, to: 4, tone: 'blue', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'heap', items: ['4@2', '3@3', '2@1', '1@4'] },
            board: [{ label: 'top', value: '4@2: in view', tone: 'pink' }],
          },
          {
            hint: 'i = 5: push 5@5. It climbs all the way to the top, and it is in view: write 5.',
            values: [hills, res(7, 4, 4, 5)],
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [
              { from: 3, to: 5, tone: 'blue', style: 'bracket' },
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 5, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'heap', items: ['5@5', '4@2', '2@1', '1@4', '3@3'] },
            board: [{ label: 'top', value: '5@5: in view', tone: 'pink' }],
            say: { text: 'only one pop in the whole ride', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'leftovers',
      label: 'What the heap keeps',
      title: 'The pile keeps old hills',
      tone: 'purple',
      body: [
        'At the end the heap still holds [[purple|5 hills]], though the window shows only 3. The 4 at position 2 and the 2 at position 1 are out of view, buried below the top.',
        'That is the price of being lazy: the heap can grow to all n hills, while the main way’s line never holds more than k.',
      ],
      note: 'Every push or pop climbs at most the height of the tree: about log n slots.',
      scene: tree('The heap after the last hill', [
        {
          hint: 'After i = 5 the heap has 5 slots filled. The top, 5, is the last answer.',
          nodes: { s0: 'current' },
          labels: { s0: '5', s1: '4', s2: '2', s3: '1', s4: '3' },
          tags: { s0: 'at 5', s1: 'at 2', s2: 'at 1', s3: 'at 4', s4: 'at 3' },
          board: [
            { label: 'window', value: 'positions 3–5', tone: 'blue' },
            { label: 'in heap', value: '5 hills', tone: 'purple' },
          ],
        },
        {
          hint: 'Red: out of view but never removed, because they never reached the top.',
          nodes: { s0: 'current' },
          tones: { s1: 'red', s2: 'red' },
          labels: { s0: '5', s1: '4', s2: '2', s3: '1', s4: '3' },
          tags: { s0: 'at 5', s1: 'at 2', s2: 'at 1', s3: 'at 4', s4: 'at 3' },
          board: [
            { label: 'out of view', value: '2 of the 5', tone: 'red' },
            { label: 'in heap', value: '5 hills', tone: 'purple' },
          ],
          say: { text: 'lazy: old hills leave only from the top', tone: 'purple' },
        },
      ]),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The four stops give [[pink|7, 4, 4, 5]] — the same as the main way.',
        'Each answer was simply the heap’s top, once any old top had been tossed.',
      ],
      note: 'Answer: [7, 4, 4, 5].',
      scene: {
        ...twoRows(res(7, 4, 4, 5)),
        headline: 'Each answer came from the top of the heap',
        frames: [
          {
            hint: 'res[0] is hill 0, res[1] and res[2] are hill 2, res[3] is hill 5.',
            marks: [
              { from: 0, tone: 'pink', style: 'ring' },
              { from: 2, tone: 'pink', style: 'ring' },
              { from: 5, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'done' },
            ],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'pink' },
              { from: [0, 2], to: [1, 1], tone: 'pink' },
              { from: [0, 2], to: [1, 2], tone: 'pink' },
              { from: [0, 5], to: [1, 3], tone: 'pink' },
            ],
            board: [{ label: 'answer', value: '[7, 4, 4, 5]', tone: 'pink' }],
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
        'Less decides who sits higher: the taller hill, or on a tie the later one. The loop pushes each hill, pops tops that have slid out, and reads the top once the window is full.',
      ],
      note: 'container/heap does the climbing; Len, Less, Swap, Push and Pop tell it how.',
      scene: {
        kind: 'code',
        code: 'import "container/heap"\n\ntype slidingWindowItem struct {\n\tvalue int\n\tindex int\n}\n\ntype slidingWindowMaxHeap []slidingWindowItem\n\nfunc (items slidingWindowMaxHeap) Len() int {\n\treturn len(items)\n}\n\nfunc (items slidingWindowMaxHeap) Less(left, right int) bool {\n\tif items[left].value == items[right].value {\n\t\treturn items[left].index > items[right].index\n\t}\n\treturn items[left].value > items[right].value\n}\n\nfunc (items slidingWindowMaxHeap) Swap(left, right int) {\n\titems[left], items[right] = items[right], items[left]\n}\n\nfunc (items *slidingWindowMaxHeap) Push(value any) {\n\t*items = append(*items, value.(slidingWindowItem))\n}\n\nfunc (items *slidingWindowMaxHeap) Pop() any {\n\told := *items\n\tlast := len(old) - 1\n\tvalue := old[last]\n\t*items = old[:last]\n\treturn value\n}\n\nfunc findMaxInSlidingWindow(nums []int, k int) []int {\n\tif k == 0 || len(nums) == 0 {\n\t\treturn nil\n\t}\n\titems := &slidingWindowMaxHeap{}\n\theap.Init(items)\n\tvar result []int\n\tfor index, value := range nums {\n\t\theap.Push(items, slidingWindowItem{value: value, index: index})\n\t\tfor items.Len() > 0 && (*items)[0].index <= index-k {\n\t\t\theap.Pop(items)\n\t\t}\n\t\tif index >= k-1 {\n\t\t\tresult = append(result, (*items)[0].value)\n\t\t}\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'return len(items)',
            note: 'how many hills are piled',
            tone: 'purple',
            role: 'result',
            why: 'container/heap needs Len to know the pile size.',
          },
          {
            match: 'if items[left].value == items[right].value',
            note: 'same height?',
            tone: 'teal',
            role: 'compare',
            why: 'Ties need a rule so the order is always the same.',
          },
          {
            match: 'return items[left].index > items[right].index',
            note: 'same height: the later hill sits higher',
            tone: 'teal',
            role: 'result',
            why: 'A later hill stays in view longer, so it is the better one to keep on top.',
          },
          {
            match: 'return items[left].value > items[right].value',
            note: 'the taller hill sits higher',
            tone: 'green',
            role: 'result',
            why: 'Saying "greater is less" turns Go’s min-heap into a max-heap: the tallest hill on top.',
          },
          {
            match: 'items[left], items[right] =',
            note: 'swap two hills',
            tone: 'purple',
            role: 'move',
            why: 'The heap calls Swap to move hills up and down the pile.',
          },
          {
            match: '*items = append(*items',
            note: 'add a hill at the bottom',
            tone: 'purple',
            role: 'push',
            why: 'heap.Push appends here, then lets the hill climb to its place.',
          },
          {
            match: 'old := *items',
            note: 'the pile as it is',
            tone: 'red',
            role: 'setup',
            why: 'heap.Pop has already swapped the top to the end, so we take the last slot.',
          },
          {
            match: 'last := len(old) - 1',
            note: 'the last slot',
            tone: 'red',
            role: 'setup',
            why: 'That is where the old top now sits.',
          },
          {
            match: 'value := old[last]',
            note: 'take the old top',
            tone: 'red',
            role: 'lookup',
            why: 'This is the hill being tossed.',
          },
          {
            match: '*items = old[:last]',
            note: 'shrink the pile',
            tone: 'red',
            role: 'pop',
            why: 'Cutting the slice removes the hill from the heap.',
          },
          {
            match: 'return value',
            note: 'hand the tossed hill back',
            tone: 'red',
            role: 'result',
            why: 'heap.Pop returns whatever this method gives back.',
          },
          {
            match: 'if k == 0',
            note: 'nothing to slide over',
            tone: 'teal',
            role: 'guard',
            why: 'A window of 0 or an empty list has no maximum to report.',
          },
          {
            match: 'return nil',
            note: 'no answers',
            tone: 'teal',
            role: 'result',
            why: 'Nothing to read, so the answer list is empty.',
          },
          {
            match: 'items := &slidingWindowMaxHeap{}',
            note: 'an empty pile of hills',
            tone: 'purple',
            role: 'setup',
            why: 'Each item keeps its height and position, so we can tell when it leaves the window.',
          },
          {
            match: 'heap.Init(items)',
            note: 'make it a heap',
            tone: 'purple',
            role: 'setup',
            why: 'An empty slice is already a heap; Init makes the contract explicit.',
          },
          {
            match: 'var result []int',
            note: 'the window maxima',
            tone: 'pink',
            role: 'setup',
            why: 'One max per full window: 4 answers for 6 numbers and k = 3.',
          },
          {
            match: 'for index, value := range nums',
            note: 'slide the window one step',
            tone: 'blue',
            role: 'loop',
            why: 'Each step brings one new hill into view.',
          },
          {
            match: 'heap.Push(items',
            note: 'every hill joins the heap',
            tone: 'purple',
            role: 'push',
            why: 'Every hill is pushed once, at O(log n), and climbs above shorter ones.',
          },
          {
            match: 'for items.Len() > 0 &&',
            note: 'top slid out of the window?',
            tone: 'orange',
            role: 'loop',
            why: 'Only the top must be in view; old hills buried below are left alone until they surface.',
          },
          {
            match: 'heap.Pop(items)',
            note: 'toss the old top',
            tone: 'red',
            role: 'pop',
            why: 'At i = 3 the 7 from position 0 is out of view, so it is tossed and 4 rises.',
          },
          {
            match: 'if index >= k-1',
            note: 'window full: read the top',
            tone: 'pink',
            role: 'guard',
            why: 'The first answer comes only once 3 hills are in view, at index 2.',
          },
          {
            match: 'result = append(result',
            note: 'write down the top’s height',
            tone: 'pink',
            role: 'push',
            why: 'The top is the tallest hill still in view: 7, 4, 4, 5.',
          },
          {
            match: 'return result',
            note: '[7, 4, 4, 5]',
            tone: 'pink',
            role: 'result',
            why: 'Lazy deletion costs O(n log n) and may keep stale hills, against the deque’s O(n).',
          },
        ],
        cost: {
          time: 'each push or pop climbs about log n slots → O(n log n)',
          space: 'old hills can stay in the heap → O(n), plus the answer',
        },
      },
    },
  ],
};

export default spec;
