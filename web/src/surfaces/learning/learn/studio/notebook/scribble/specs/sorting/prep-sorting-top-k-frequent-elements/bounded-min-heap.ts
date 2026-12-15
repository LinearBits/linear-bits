import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: stickers [5, 3, 5, 1, 3, 5, 7, 3, 5], k = 2 → [5, 3] (the reference example).
 * Heap entries are drawn number:copies. Trace from the Go variant, instrumented
 * (heap array after every append / swap / cut), reading the tally in the order 5, 3, 1, 7:
 *   tally {5: 4, 3: 3, 1: 1, 7: 1}
 *   push 5:4 → [5:4]
 *   push 3:3 → [5:4 3:3] → climbs, swap 0↔1 → [3:3 5:4]
 *   push 1:1 → [3:3 5:4 1:1] → climbs, swap 0↔2 → [1:1 5:4 3:3]
 *     size 3 > 2 → pop: swap 0↔2 → [3:3 5:4 1:1] → cut 1:1 → [3:3 5:4] (3:3 stays on top)
 *   push 7:1 → [3:3 5:4 7:1] → climbs, swap 0↔2 → [7:1 5:4 3:3]
 *     size 3 > 2 → pop: swap 0↔2 → [3:3 5:4 7:1] → cut 7:1 → [3:3 5:4]
 *   result starts [0 0]; result[1] = pop → 3:3 → [0 3]; result[0] = pop → 5:4 → [5 3]
 * Go reads a map from a random start: 5000 runs gave the orders 5,3,1,7 (3135),
 * 1,7,5,3, 3,1,7,5 and 7,5,3,1. Every one ends with the heap [3:3 5:4] and [5 3].
 */

const stickers = [5, 3, 5, 1, 3, 5, 7, 3, 5];
const numbers = [5, 3, 1, 7];
const counts = [4, 3, 1, 1];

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
  itemId: 'prep-sorting-top-k-frequent-elements',
  solution: {
    approachId: 'bounded-min-heap',
    label: 'Bounded min-heap',
    file: 'variants/bounded-min-heap.go',
  },
  title: 'Top K Frequent with a tiny min-heap',
  kicker: 'Count the stickers, then keep only the 2 strongest, weakest on top',
  steps: [
    {
      id: 'story',
      label: 'The sticker box',
      title: 'Which stickers do you have most of?',
      tone: 'teal',
      body: [
        'You have a box of numbered stickers: 5, 3, 5, 1, 3, 5, 7, 3, 5. Some numbers show up many times.',
        'Find the **k = 2** numbers you have the most copies of. Any order is fine.',
      ],
      note: 'The puzzle promises one clear answer: no tie at the cut-off point.',
      scene: {
        kind: 'story',
        headline: 'Top 2 by number of copies?',
        props: [
          {
            icon: 'box',
            label: 'Sticker box',
            sub: '5 3 5 1 3 5 7 3 5',
            tone: 'orange',
            badge: '9',
          },
          { icon: 'scroll', label: 'Tally sheet', sub: 'copies of each', tone: 'blue' },
          { icon: 'trophy', label: 'Top 2', sub: 'most copies', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'count', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'pick 2', tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep the 2 strongest in a tiny heap.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A shelf of buckets, or a tiny heap?',
      tone: 'pink',
      body: [
        'The main way counts the copies, drops each number into the [[purple|bucket]] for its count, then walks the shelf from the fullest end.',
        'This way also counts first. Then it keeps only the [[green|k strongest]] numbers in a tiny heap, the weakest on top, and throws the weakest out whenever the heap holds too many.',
      ],
      note: 'The heap adds about u × log k steps after counting, so buckets are a little faster. But the heap never needs more than k + 1 seats.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pick the top numbers',
        cards: [
          {
            title: 'Buckets',
            lines: ['one bucket per count', 'drop each number in', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'shelf',
          },
          {
            title: 'Tiny heap',
            lines: ['count the copies', 'keep the k strongest', 'the weakest one on top'],
            value: 'O(n+u log k)',
            tone: 'green',
            icon: 'trophy',
            wins: true,
          },
        ],
        footer: 'Here we follow the heap. u = how many different numbers.',
      },
    },
    {
      id: 'tally',
      label: 'Tally the copies',
      title: 'Count every sticker once',
      tone: 'blue',
      body: [
        'Walk through the box. For each sticker, add one to its number on the [[blue|tally sheet]].',
        'Nine stickers, nine quick ticks. Four different numbers, so **u = 4**.',
      ],
      note: 'The tally sheet is a map: number → how many copies. A map keeps no order.',
      scene: {
        kind: 'array',
        headline: 'Stickers onto the tally sheet',
        rows: [
          { label: 'stickers', values: stickers, showIndex: false },
          { label: 'number', values: numbers, showIndex: false },
          { label: 'copies', values: [0, 0, 0, 0], showIndex: false },
        ],
        frames: [
          {
            hint: 'Nine stickers. The tally sheet starts at zero.',
          },
          {
            hint: 'After five stickers: two 5s, two 3s, one 1.',
            values: [stickers, numbers, [2, 2, 1, 0]],
            marks: [{ row: 0, from: 0, to: 4, tone: 'blue', style: 'bracket' }],
            pointers: [{ row: 0, at: 4, label: 'here', tone: 'blue' }],
          },
          {
            hint: 'All nine counted: 5 four times, 3 three times, 1 once, 7 once.',
            values: [stickers, numbers, counts],
            marks: [
              { row: 0, from: 0, to: 8, tone: 'blue', style: 'bracket' },
              { row: 2, from: 0, to: 3, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'stickers', value: '9' },
              { label: 'u', value: '4 different', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'Weakest on top',
      title: 'Keep the strong ones, weakest on top',
      tone: 'purple',
      body: [
        'Keep only the k strongest numbers seen so far. When one too many joins, the **weakest** must leave, so keep it on top, where it is one look away.',
        'Each heap entry is a [[purple|number:copies]] pair: 5:4 means the number 5, with 4 copies.',
      ],
      note: 'Go’s container/heap keeps the smallest entry on top. Here “smallest” means fewest copies.',
      scene: {
        kind: 'cards',
        headline: 'Which entry should sit on top?',
        cards: [
          {
            title: 'Most on top',
            lines: [
              'the winner is easy to see',
              'the one to drop is buried',
              'who leaves? unclear',
            ],
            tone: 'red',
            icon: 'crown',
          },
          {
            title: 'Fewest on top',
            lines: ['the weakest one kept', 'first out when too many', 'a min-heap by copies'],
            value: 'min-heap',
            tone: 'green',
            icon: 'trophy',
            wins: true,
          },
        ],
        footer: 'Push each number. More than k in the heap? Pop the top.',
      },
    },
    {
      id: 'heap',
      label: 'Fill the heap',
      title: 'Each number tries for a top spot',
      tone: 'orange',
      body: [
        'Go reads the tally one number at a time. Each entry goes into the free slot at the bottom and [[blue|climbs]] while it has fewer copies than the slot above it.',
        'When the heap holds more than k = 2, the top pops off: it swaps with the last slot, and that slot is cut off.',
      ],
      note: 'Go reads a map from a random start, so 3, 1 or 7 could come first too. Every order ends with 3:3 on top of 5:4 (checked by running it).',
      scene: {
        ...tree,
        headline: 'The heap of number:copies, k = 2',
        frames: [
          {
            hint: 'Say 5 comes first: 4 copies. Alone in the heap, 5:4 sits on top.',
            labels: { '0': '5:4' },
            tags: { '0': 'top' },
            hide: ['1', '2'],
            nodes: { '0': 'current' },
            strip: { label: 'heap', items: ['5:4'] },
            board: [{ label: 'push', value: '5:4', tone: 'blue' }],
          },
          {
            hint: 'Next, 3 with 3 copies goes into the free slot under it.',
            labels: { '0': '5:4', '1': '3:3' },
            tags: { '0': 'top' },
            hide: ['2'],
            nodes: { '1': 'current' },
            edges: [{ from: '0', to: '1', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['5:4', '3:3'] },
            board: [{ label: 'push', value: '3:3', tone: 'blue' }],
          },
          {
            hint: '3 copies < 4 copies, so 3:3 climbs: the two swap. The weaker one is on top.',
            labels: { '0': '3:3', '1': '5:4' },
            tags: { '0': 'top' },
            hide: ['2'],
            nodes: { '0': 'current' },
            edges: [{ from: '0', to: '1', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['3:3', '5:4'] },
            board: [{ label: 'climb', value: '3 < 4 copies', tone: 'blue' }],
          },
          {
            hint: 'Next, 1 with 1 copy goes into slot 2.',
            labels: { '0': '3:3', '1': '5:4', '2': '1:1' },
            tags: { '0': 'top' },
            nodes: { '2': 'current' },
            edges: [{ from: '0', to: '2', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['3:3', '5:4', '1:1'] },
            board: [{ label: 'push', value: '1:1', tone: 'blue' }],
          },
          {
            hint: '1 copy < 3 copies: 1:1 climbs to the top. Three entries: one too many.',
            labels: { '0': '1:1', '1': '5:4', '2': '3:3' },
            tags: { '0': 'top' },
            nodes: { '0': 'current' },
            edges: [{ from: '0', to: '2', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['1:1', '5:4', '3:3'] },
            board: [
              { label: 'climb', value: '1 < 3 copies', tone: 'blue' },
              { label: 'size', value: '3 > k = 2', tone: 'red' },
            ],
          },
          {
            hint: 'Pop the top: 1:1 swaps places with the last slot, 3:3.',
            labels: { '0': '3:3', '1': '5:4', '2': '1:1' },
            tags: { '0': 'top' },
            nodes: { '2': 'current' },
            tones: { '2': 'red' },
            edges: [{ from: '0', to: '2', tone: 'red', style: 'bold' }],
            strip: { label: 'heap', items: ['3:3', '5:4', '1:1'] },
            board: [{ label: 'pop', value: '1:1', tone: 'red' }],
          },
          {
            hint: '1:1 is cut off. 3:3 has fewer copies than the 5:4 below it, so it stays on top.',
            labels: { '0': '3:3', '1': '5:4' },
            tags: { '0': 'top' },
            hide: ['2'],
            nodes: { '0': 'done', '1': 'done' },
            strip: { label: 'heap', items: ['3:3', '5:4'] },
            board: [{ label: 'kept', value: 'numbers 3 and 5', tone: 'green' }],
            say: { text: '1 is out: two numbers beat it', tone: 'red' },
          },
          {
            hint: 'Last, 7 with 1 copy goes into slot 2.',
            labels: { '0': '3:3', '1': '5:4', '2': '7:1' },
            tags: { '0': 'top' },
            nodes: { '2': 'current' },
            edges: [{ from: '0', to: '2', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['3:3', '5:4', '7:1'] },
            board: [{ label: 'push', value: '7:1', tone: 'blue' }],
          },
          {
            hint: '1 copy < 3 copies: 7:1 climbs to the top. One too many again.',
            labels: { '0': '7:1', '1': '5:4', '2': '3:3' },
            tags: { '0': 'top' },
            nodes: { '0': 'current' },
            edges: [{ from: '0', to: '2', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['7:1', '5:4', '3:3'] },
            board: [
              { label: 'climb', value: '1 < 3 copies', tone: 'blue' },
              { label: 'size', value: '3 > k = 2', tone: 'red' },
            ],
          },
          {
            hint: 'Pop the top: 7:1 swaps places with the last slot, 3:3.',
            labels: { '0': '3:3', '1': '5:4', '2': '7:1' },
            tags: { '0': 'top' },
            nodes: { '2': 'current' },
            tones: { '2': 'red' },
            edges: [{ from: '0', to: '2', tone: 'red', style: 'bold' }],
            strip: { label: 'heap', items: ['3:3', '5:4', '7:1'] },
            board: [{ label: 'pop', value: '7:1', tone: 'red' }],
          },
          {
            hint: '7:1 is cut off. 3:3 stays on top of 5:4. The tally is used up.',
            labels: { '0': '3:3', '1': '5:4' },
            tags: { '0': 'top' },
            hide: ['2'],
            nodes: { '0': 'done', '1': 'done' },
            strip: { label: 'heap', items: ['3:3', '5:4'] },
            board: [{ label: 'kept', value: 'numbers 3 and 5', tone: 'green' }],
            say: { text: 'the 2 strongest are left in the heap', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'read-out',
      label: 'Empty the heap',
      title: 'Pop the heap into the answer, back first',
      tone: 'green',
      body: [
        'The answer gets k boxes, and Go fills new boxes with 0. Each pop hands back the **weakest** entry left, so it goes into the [[green|last empty box]].',
        'Filling from the back puts the number with the most copies first.',
      ],
      note: 'Only the k kept entries are popped here, not every number.',
      scene: {
        kind: 'array',
        headline: 'result, filled from the back',
        rows: [{ label: 'result', values: [0, 0] }],
        frames: [
          {
            hint: 'Two boxes, both 0 for now. The heap holds 3:3 on top, then 5:4.',
            pointers: [{ at: 1, label: 'index', tone: 'green' }],
            strip: { label: 'heap', items: ['3:3', '5:4'] },
          },
          {
            hint: 'Pop the top, 3:3, the weaker one. Its number 3 goes into the last box.',
            values: [[0, 3]],
            pointers: [{ at: 1, label: 'index', tone: 'green' }],
            marks: [{ from: 1, tone: 'green', style: 'ring' }],
            strip: { label: 'heap', items: ['5:4'] },
            board: [{ label: 'pop', value: '3:3', tone: 'green' }],
          },
          {
            hint: 'Pop 5:4, the last one. Its number 5 goes into box 0. The heap is empty.',
            values: [[5, 3]],
            pointers: [{ at: 0, label: 'index', tone: 'green' }],
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
            strip: { label: 'heap', items: [] },
            board: [
              { label: 'pop', value: '5:4', tone: 'green' },
              { label: 'result', value: '[5, 3]', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Your top two stickers',
      tone: 'pink',
      body: [
        'You have four 5s and three 3s. The numbers 1 and 7 had only one copy each, so each was popped out of the heap.',
        'So the answer is **5 and 3**, the same numbers the buckets pick.',
      ],
      note: 'Answer: [5, 3] (any order is fine).',
      scene: {
        kind: 'array',
        headline: 'The two numbers with the most copies',
        showIndex: false,
        rows: [
          { label: 'top 2', values: [5, 3] },
          { label: 'copies', values: [4, 3] },
        ],
        frames: [
          {
            hint: '5 has 4 copies, 3 has 3 copies. No other number has more than 1.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'k', value: '2' },
              { label: 'answer', value: '[5, 3]', tone: 'green' },
            ],
            say: { text: 'most copies wins ✓', tone: 'green' },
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
        'frequencies is the tally sheet. frequencyHeap is the heap: Less puts fewer copies on top. The first loop pushes each number and pops the top whenever the heap holds more than k; the last loop empties it into result from the back.',
      ],
      note: 'heap.Push does the climbing; heap.Pop does the swap and any sinking. The Push and Pop methods only add or cut the last slot.',
      scene: {
        kind: 'code',
        code: 'import "container/heap"\n\ntype frequencyEntry struct {\n\tvalue int\n\tcount int\n}\n\ntype frequencyHeap []frequencyEntry\n\nfunc (entries frequencyHeap) Len() int {\n\treturn len(entries)\n}\n\nfunc (entries frequencyHeap) Less(left, right int) bool {\n\treturn entries[left].count < entries[right].count\n}\n\nfunc (entries frequencyHeap) Swap(left, right int) {\n\tentries[left], entries[right] = entries[right], entries[left]\n}\n\nfunc (entries *frequencyHeap) Push(value interface{}) {\n\t*entries = append(*entries, value.(frequencyEntry))\n}\n\nfunc (entries *frequencyHeap) Pop() interface{} {\n\told := *entries\n\tlast := len(old) - 1\n\tvalue := old[last]\n\t*entries = old[:last]\n\treturn value\n}\n\nfunc topKFrequent(nums []int, k int) []int {\n\tif k <= 0 {\n\t\treturn []int{}\n\t}\n\tfrequencies := map[int]int{}\n\tfor _, value := range nums {\n\t\tfrequencies[value]++\n\t}\n\ttop := frequencyHeap{}\n\theap.Init(&top)\n\tfor value, count := range frequencies {\n\t\theap.Push(&top, frequencyEntry{value: value, count: count})\n\t\tif top.Len() > k {\n\t\t\theap.Pop(&top)\n\t\t}\n\t}\n\tresult := make([]int, top.Len())\n\tfor index := len(result) - 1; index >= 0; index-- {\n\t\tresult[index] = heap.Pop(&top).(frequencyEntry).value\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'import "container/heap"',
            note: 'Go’s heap helpers',
            tone: 'purple',
            role: 'setup',
            why: 'Go’s heap package does the climbing and sinking once our type answers its five questions.',
          },
          {
            match: 'type frequencyEntry struct',
            note: 'one entry: a number and its copies',
            tone: 'purple',
            role: 'setup',
            why: 'The heap orders by copies but must hand back the number, so each entry carries both.',
          },
          {
            match: 'return len(entries)',
            note: 'how many entries are kept',
            tone: 'purple',
            role: 'result',
            why: 'The heap package asks for the size to know where the heap ends.',
          },
          {
            match: 'return entries[left].count < entries[right].count',
            note: 'fewer copies on top: a min-heap',
            tone: 'purple',
            role: 'compare',
            why: 'The weakest number sits on top, one look away, because it is the one to throw out when the heap is too full.',
          },
          {
            match: 'entries[left], entries[right] = ',
            note: 'swap two entries',
            tone: 'purple',
            role: 'move',
            why: 'The heap package moves entries up and down by swapping them.',
          },
          {
            match: '*entries = append(*entries, value.(frequencyEntry))',
            note: 'add an entry at the bottom',
            tone: 'blue',
            role: 'push',
            why: 'heap.Push appends here, then lets the new entry climb past stronger ones.',
          },
          {
            match: 'old := *entries',
            note: 'look at the heap',
            tone: 'red',
            role: 'setup',
            why: 'Pop works on a copy of the slice header so it can shrink the real one.',
          },
          {
            match: 'last := len(old) - 1',
            note: 'the last slot',
            tone: 'red',
            role: 'lookup',
            why: 'heap.Pop has already swapped the top entry into the last slot before calling this.',
          },
          {
            match: 'value := old[last]',
            note: 'take the weakest entry',
            tone: 'red',
            role: 'pop',
            why: 'That is the entry with the fewest copies, like 1:1.',
          },
          {
            match: '*entries = old[:last]',
            note: 'the heap shrinks by one',
            tone: 'red',
            role: 'pop',
            why: 'Cutting the last slot removes the taken entry from the heap.',
          },
          {
            match: 'return value',
            note: 'hand the entry back',
            tone: 'red',
            role: 'result',
            why: 'heap.Pop returns it as interface{}, so the caller converts it back.',
          },
          {
            match: 'if k <= 0',
            note: 'asked for none?',
            tone: 'red',
            role: 'guard',
            why: 'A heap kept to size 0 would throw everything out, so answer straight away.',
          },
          {
            match: 'return []int{}',
            note: 'an empty answer',
            tone: 'red',
            role: 'result',
            why: 'Zero numbers were asked for, so the answer has none.',
          },
          {
            match: 'frequencies := map[int]int{}',
            note: 'the tally sheet',
            tone: 'blue',
            role: 'setup',
            why: 'Both ways count copies first; only how many of each number matters.',
          },
          {
            match: 'for _, value := range nums',
            note: 'read every sticker once',
            tone: 'blue',
            role: 'loop',
            why: 'Every sticker must be counted before any number can be judged strong or weak.',
          },
          {
            match: 'frequencies[value]++',
            note: 'the tally: one more copy',
            tone: 'blue',
            role: 'update',
            why: 'After nine ticks the tally reads 5: 4, 3: 3, 1: 1, 7: 1.',
          },
          {
            match: 'top := frequencyHeap{}',
            note: 'the tiny heap, empty',
            tone: 'orange',
            role: 'setup',
            why: 'It never holds more than k + 1 entries, so it stays tiny however many numbers there are.',
          },
          {
            match: 'heap.Init(&top)',
            note: 'make it a heap',
            tone: 'orange',
            role: 'setup',
            why: 'An empty slice is already a heap; Init just makes that official before the pushes.',
          },
          {
            match: 'for value, count := range frequencies',
            note: 'read the tally, one number at a time',
            tone: 'orange',
            role: 'loop',
            why: 'Go reads a map in a random order, but the strongest k end up kept whatever the order.',
          },
          {
            match: 'heap.Push(&top, frequencyEntry{',
            note: 'push it in; weaker ones climb',
            tone: 'blue',
            role: 'push',
            why: 'Each push costs about log k climbs, instead of a slot on a shelf of n buckets.',
          },
          {
            match: 'if top.Len() > k',
            note: 'more than k kept?',
            tone: 'red',
            role: 'compare',
            why: 'Only k numbers are wanted, so one too many means the weakest must go.',
          },
          {
            match: 'heap.Pop(&top)',
            note: 'throw out the weakest',
            tone: 'red',
            role: 'pop',
            why: 'The top has the fewest copies: 1:1 and later 7:1 are thrown out here.',
          },
          {
            match: 'result := make([]int, top.Len())',
            note: 'k boxes, all 0 to start',
            tone: 'green',
            role: 'setup',
            why: 'One box per kept number; Go fills new boxes with 0 until the pops arrive.',
          },
          {
            match: 'index := len(result) - 1; index >= 0',
            note: 'fill from the back',
            tone: 'green',
            role: 'loop',
            why: 'Pops come out weakest first, so filling from the back puts the most copies first.',
          },
          {
            match: 'result[index] = heap.Pop(&top).(frequencyEntry).value',
            note: 'the weakest left goes in this box',
            tone: 'green',
            role: 'pop',
            why: '3:3 pops first into the last box, then 5:4 into box 0.',
          },
          {
            match: 'return result',
            note: 'the top k numbers',
            tone: 'pink',
            role: 'result',
            why: 'The answer is [5, 3] — the same numbers the buckets pick.',
          },
        ],
        cost: {
          time: 'count n stickers, push u numbers → O(n + u log k)',
          space: 'the tally plus a heap of k → O(u + k)',
        },
      },
    },
  ],
};

export default spec;
