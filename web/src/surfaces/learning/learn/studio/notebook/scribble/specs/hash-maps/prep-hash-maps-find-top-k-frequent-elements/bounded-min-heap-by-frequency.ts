import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: votes a = [1, 1, 1, 2, 2, 3], k = 2 → [1, 2] (the reference example).
 * Heap entries are drawn flavour:votes. Trace from the Go variant, instrumented
 * (heap array after every append/swap), reading the map in the order 1, 2, 3:
 *   frequencies {1: 3, 2: 2, 3: 1}
 *   push 1:3 → [1:3]
 *   push 2:2 → [1:3 2:2] → climbs, swap 0↔1 → [2:2 1:3]
 *   push 3:1 → [2:2 1:3 3:1] → climbs, swap 0↔2 → [3:1 1:3 2:2]
 *   size 3 > 2 → pop: swap 0↔2 → [2:2 1:3 3:1] → 2:2 does not sink → cut → [2:2 1:3]
 *   selected sorted by votes, most first → [1:3 2:2] → result [1 2]
 * Go ranges over a map from a random start: 3000 runs gave the orders 1,2,3 (2250),
 * 2,3,1 (360) and 3,1,2 (390). Every one ends with the heap [2:2 1:3] and [1 2].
 * The drawing uses 1, 2, 3, the order the flavours first appear.
 */

const votes = [1, 1, 1, 2, 2, 3];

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
  itemId: 'prep-hash-maps-find-top-k-frequent-elements',
  solution: {
    approachId: 'bounded-min-heap-by-frequency',
    label: 'Bounded min-heap by frequency',
    file: 'variants/bounded-frequency-heap.go',
  },
  title: 'Top K Frequent with a small heap',
  kicker: 'Count the votes, then keep only the 2 strongest flavours, weakest on top',
  steps: [
    {
      id: 'story',
      label: 'The flavour vote',
      title: 'Which flavours got the most votes?',
      tone: 'teal',
      body: [
        'The class votes for ice-cream flavours by number. The ballot box holds 1, 1, 1, 2, 2, 3.',
        'The shop will stock the **k = 2** flavours with the most votes. Which two?',
      ],
      note: 'Any order is fine. If two flavours tied at the cut-off, either one could be picked.',
      scene: {
        kind: 'story',
        headline: 'Stock the top 2 flavours',
        props: [
          { icon: 'ticket', label: 'Ballot box', sub: '1 1 1 2 2 3', tone: 'orange', badge: '6' },
          { icon: 'scroll', label: 'Tally sheet', sub: 'flavour → votes', tone: 'blue' },
          { icon: 'trophy', label: 'Top 2', sub: 'most votes', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'count', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'pick 2', tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep the 2 strongest flavours in a small heap.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Jars by votes, or a top-2 heap?',
      tone: 'pink',
      body: [
        'The main way counts the votes, drops each flavour into a [[purple|jar]] numbered by its votes, then picks from the fullest jar down.',
        'This way also counts first. Then it keeps only the [[green|k strongest]] flavours in a small heap, weakest on top, and throws that one out whenever the heap holds too many.',
      ],
      note: 'The heap adds about u × log k steps after the counting, so the jars are faster. But the heap needs no jar for every possible count.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pick the top flavours',
        cards: [
          {
            title: 'Jars by count',
            lines: ['one jar per vote count', 'drop each flavour in', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'shelf',
          },
          {
            title: 'Top-k heap',
            lines: ['count the votes', 'keep the k strongest', 'the weakest one on top'],
            value: 'O(n+u log k)',
            tone: 'green',
            icon: 'trophy',
            wins: true,
          },
        ],
        footer: 'Here we follow the heap. u = how many different flavours.',
      },
    },
    {
      id: 'tally',
      label: 'Tally the votes',
      title: 'Count every ballot once',
      tone: 'blue',
      body: [
        'Open the box and read each ballot. Add one to that flavour on the [[blue|tally sheet]].',
      ],
      note: 'The tally sheet is a map: flavour → votes. A map keeps no order.',
      scene: {
        kind: 'array',
        headline: 'Ballots onto the tally sheet',
        rows: [
          { label: 'ballots', values: votes, showIndex: false },
          { label: 'flavour', values: ['', '', ''], showIndex: false },
          { label: 'votes', values: ['', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'Six ballots. The tally sheet is empty.',
          },
          {
            hint: 'The first three ballots all say 1: flavour 1 has 3 votes.',
            values: [votes, [1, '', ''], [3, '', '']],
            marks: [{ row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' }],
            pointers: [{ at: 2, label: 'here', tone: 'blue' }],
          },
          {
            hint: 'Two ballots say 2: flavour 2 has 2 votes.',
            values: [votes, [1, 2, ''], [3, 2, '']],
            marks: [{ row: 0, from: 3, to: 4, tone: 'blue', style: 'bracket' }],
            pointers: [{ at: 4, label: 'here', tone: 'blue' }],
          },
          {
            hint: 'The last ballot says 3: flavour 3 has 1 vote. All six read.',
            values: [votes, [1, 2, 3], [3, 2, 1]],
            marks: [
              { row: 0, from: 0, to: 5, tone: 'blue', style: 'bracket' },
              { row: 2, from: 0, to: 2, tone: 'blue', style: 'fill' },
            ],
            pointers: [{ at: 5, label: 'here', tone: 'blue' }],
            say: { text: '3 + 2 + 1 = 6 ballots', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'Weakest on top',
      title: 'Keep the strongest, weakest on top',
      tone: 'purple',
      body: [
        'Keep only the k strongest flavours seen so far. When one too many joins, the **weakest** must leave, so keep it on top, where it is quick to find.',
        'Each heap entry is a [[purple|flavour:votes]] pair: 1:3 means flavour 1 with 3 votes.',
      ],
      note: 'On equal votes, the code counts the bigger flavour number as weaker, so it leaves first.',
      scene: {
        kind: 'cards',
        headline: 'Which flavour should sit on top?',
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
            lines: ['the weakest kept flavour', 'first out when too many', 'a min heap by votes'],
            value: 'min heap',
            tone: 'green',
            icon: 'trophy',
            wins: true,
          },
        ],
        footer: 'Push each flavour. More than k in the heap? Pop the top.',
      },
    },
    {
      id: 'heap',
      label: 'Fill the heap',
      title: 'Each flavour tries for a top spot',
      tone: 'orange',
      body: [
        'Go reads the tally one flavour at a time. Each entry goes into the free slot at the bottom and [[blue|climbs]] while it has fewer votes than the slot above.',
        'When the heap holds more than k = 2, the top pops off: it swaps with the last slot, which is then cut off.',
      ],
      note: 'Go reads a map from a random start: 2 or 3 could come first. Every start ends with 2:2 on top of 1:3 (checked by running it).',
      scene: {
        ...tree,
        headline: 'The heap of flavour:votes, k = 2',
        frames: [
          {
            hint: 'Flavour 1 comes first: 3 votes. Alone in the heap, 1:3 sits on top.',
            labels: { '0': '1:3' },
            tags: { '0': 'top' },
            hide: ['1', '2'],
            nodes: { '0': 'current' },
            strip: { label: 'heap', items: ['1:3'] },
            board: [{ label: 'push', value: '1:3', tone: 'blue' }],
          },
          {
            hint: 'Flavour 2, with 2 votes, goes into the free slot under it.',
            labels: { '0': '1:3', '1': '2:2' },
            tags: { '0': 'top' },
            hide: ['2'],
            nodes: { '1': 'current' },
            edges: [{ from: '0', to: '1', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['1:3', '2:2'] },
            board: [{ label: 'push', value: '2:2', tone: 'blue' }],
          },
          {
            hint: '2 votes < 3 votes, so 2:2 climbs: the two swap. The weaker one is on top.',
            labels: { '0': '2:2', '1': '1:3' },
            tags: { '0': 'top' },
            hide: ['2'],
            nodes: { '0': 'current' },
            edges: [{ from: '0', to: '1', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['2:2', '1:3'] },
            board: [{ label: 'climb', value: '2 < 3 votes', tone: 'blue' }],
          },
          {
            hint: 'Flavour 3, with 1 vote, goes into slot 2.',
            labels: { '0': '2:2', '1': '1:3', '2': '3:1' },
            tags: { '0': 'top' },
            nodes: { '2': 'current' },
            edges: [{ from: '0', to: '2', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['2:2', '1:3', '3:1'] },
            board: [{ label: 'push', value: '3:1', tone: 'blue' }],
          },
          {
            hint: '1 vote < 2 votes: 3:1 climbs to the top. Three entries, one too many.',
            labels: { '0': '3:1', '1': '1:3', '2': '2:2' },
            tags: { '0': 'top' },
            nodes: { '0': 'current' },
            edges: [{ from: '0', to: '2', tone: 'blue', style: 'bold' }],
            strip: { label: 'heap', items: ['3:1', '1:3', '2:2'] },
            board: [
              { label: 'climb', value: '1 < 2 votes', tone: 'blue' },
              { label: 'size', value: '3 > k = 2', tone: 'red' },
            ],
          },
          {
            hint: 'Pop the top: 3:1 swaps places with the last slot, 2:2.',
            labels: { '0': '2:2', '1': '1:3', '2': '3:1' },
            tags: { '0': 'top' },
            nodes: { '2': 'current' },
            tones: { '2': 'red' },
            edges: [{ from: '0', to: '2', tone: 'red', style: 'bold' }],
            strip: { label: 'heap', items: ['2:2', '1:3', '3:1'] },
            board: [{ label: 'pop', value: '3:1', tone: 'red' }],
          },
          {
            hint: '3:1 is cut off. 2:2 has fewer votes than the 1:3 below it, so it stays on top.',
            labels: { '0': '2:2', '1': '1:3' },
            tags: { '0': 'top' },
            hide: ['2'],
            nodes: { '0': 'done', '1': 'done' },
            strip: { label: 'heap', items: ['2:2', '1:3'] },
            board: [{ label: 'kept', value: 'flavours 2 and 1', tone: 'green' }],
            say: { text: 'flavour 3 is out: two flavours beat it', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'sort-out',
      label: 'Sort the two',
      title: 'Line the two up, most votes first',
      tone: 'green',
      body: [
        'The heap holds its entries in heap order, weakest first. Copy them out and **sort** the copy by votes, most first.',
        'Only [[green|k]] entries get sorted, not every flavour. Then keep just the flavour numbers.',
      ],
      note: 'If two kept flavours had equal votes, the smaller number would go first.',
      scene: {
        kind: 'array',
        headline: 'The k kept entries',
        rows: [
          { label: 'flavour', values: [2, 1] },
          { label: 'votes', values: [2, 3] },
        ],
        frames: [
          {
            hint: 'Copied out of the heap: 2:2 first, because it was on top.',
            marks: [{ row: 0, from: 0, tone: 'orange', style: 'ring' }],
          },
          {
            hint: 'Sorted by votes, most first: flavour 1 with 3, then flavour 2 with 2.',
            fresh: true,
            values: [
              [1, 2],
              [3, 2],
            ],
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [{ label: 'result', value: '[1, 2]', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Stock flavours 1 and 2',
      tone: 'pink',
      body: [
        'Flavour 1 got three votes and flavour 2 got two. Flavour 3 got only one, so it was popped out of the heap.',
      ],
      note: 'Answer: [1, 2], the same flavours the jars pick.',
      scene: {
        kind: 'array',
        headline: 'The two flavours with the most votes',
        showIndex: false,
        rows: [
          { label: 'top 2', values: [1, 2] },
          { label: 'votes', values: [3, 2] },
        ],
        frames: [
          {
            hint: '3 votes and 2 votes. No other flavour has more than 1.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'k', value: '2' },
              { label: 'answer', value: '[1, 2]', tone: 'green' },
            ],
            say: { text: 'most votes wins ✓', tone: 'green' },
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
        'frequencies is the tally sheet. frequencyMinHeap is the heap: Less puts fewer votes on top. The loop pushes each flavour and pops the top whenever the heap holds more than k.',
      ],
      note: 'heap.Push does the climbing; heap.Pop does the swap and any sinking. The Push and Pop methods only add or cut the last slot.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"container/heap"\n\t"sort"\n)\n\ntype frequencyItem struct {\n\tvalue int\n\tcount int\n}\n\ntype frequencyMinHeap []frequencyItem\n\nfunc (items frequencyMinHeap) Len() int {\n\treturn len(items)\n}\n\nfunc (items frequencyMinHeap) Less(left, right int) bool {\n\tif items[left].count == items[right].count {\n\t\treturn items[left].value > items[right].value\n\t}\n\treturn items[left].count < items[right].count\n}\n\nfunc (items frequencyMinHeap) Swap(left, right int) {\n\titems[left], items[right] = items[right], items[left]\n}\n\nfunc (items *frequencyMinHeap) Push(value interface{}) {\n\t*items = append(*items, value.(frequencyItem))\n}\n\nfunc (items *frequencyMinHeap) Pop() interface{} {\n\told := *items\n\tlast := len(old) - 1\n\tvalue := old[last]\n\t*items = old[:last]\n\treturn value\n}\n\nfunc findTopKFrequentElements(a []int, k int) []int {\n\tif k <= 0 {\n\t\treturn nil\n\t}\n\tfrequencies := make(map[int]int)\n\tfor _, value := range a {\n\t\tfrequencies[value]++\n\t}\n\titems := frequencyMinHeap{}\n\theap.Init(&items)\n\tfor value, count := range frequencies {\n\t\theap.Push(&items, frequencyItem{value: value, count: count})\n\t\tif items.Len() > k {\n\t\t\theap.Pop(&items)\n\t\t}\n\t}\n\tselected := make([]frequencyItem, len(items))\n\tcopy(selected, items)\n\tsort.Slice(selected, func(left, right int) bool {\n\t\tif selected[left].count == selected[right].count {\n\t\t\treturn selected[left].value < selected[right].value\n\t\t}\n\t\treturn selected[left].count > selected[right].count\n\t})\n\tresult := make([]int, len(selected))\n\tfor index, item := range selected {\n\t\tresult[index] = item.value\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'type frequencyItem struct',
            note: 'one entry: flavour and votes',
            tone: 'purple',
            role: 'setup',
            why: 'The heap must rank by votes but hand back flavours, so each entry carries both.',
          },
          {
            match: 'return len(items)',
            note: 'how many entries are kept',
            tone: 'purple',
            role: 'result',
            why: 'container/heap asks for the size to know where the heap ends.',
          },
          {
            match: 'if items[left].count == items[right].count {',
            note: 'same votes?',
            tone: 'purple',
            role: 'compare',
            why: 'Ties need a rule, or which flavour is thrown out would depend on luck.',
          },
          {
            match: 'return items[left].value > items[right].value',
            note: 'tie: the bigger number is weaker',
            tone: 'purple',
            role: 'compare',
            why: 'Making the bigger flavour weaker means on a tie the smaller flavour survives.',
          },
          {
            match: 'return items[left].count < items[right].count',
            note: 'fewer votes on top: a min heap',
            tone: 'purple',
            role: 'compare',
            why: 'The weakest kept flavour sits on top, so it is the one to throw out when there are too many.',
          },
          {
            match: 'items[left], items[right] = items[right], items[left]',
            note: 'swap two entries',
            tone: 'purple',
            role: 'move',
            why: 'Entries climb or sink by swapping, like 3:1 climbing to the top.',
          },
          {
            match: '*items = append(*items, value.(frequencyItem))',
            note: 'a new last slot',
            tone: 'purple',
            role: 'push',
            why: 'heap.Push adds at the bottom first, then lets it climb.',
          },
          {
            match: 'old := *items',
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
            why: 'The entry leaving now sits at the end.',
          },
          {
            match: 'value := old[last]',
            note: 'the entry leaving',
            tone: 'purple',
            role: 'lookup',
            why: 'This is the old top: the weakest kept flavour.',
          },
          {
            match: '*items = old[:last]',
            note: 'cut off the last slot',
            tone: 'purple',
            role: 'pop',
            why: 'Shrinking the row removes the weakest flavour for good.',
          },
          {
            match: 'return value',
            note: 'hand the weak entry back',
            tone: 'purple',
            role: 'pop',
            why: 'heap.Pop returns the flavour thrown out; on the example that is 3:1, the only flavour with one vote.',
          },
          {
            match: 'if k <= 0',
            note: 'asked for none?',
            tone: 'red',
            role: 'guard',
            why: 'A heap of size 0 keeps nothing, so there is no answer to build.',
          },
          {
            match: 'frequencies := make(map[int]int)',
            note: 'the tally sheet',
            tone: 'green',
            role: 'setup',
            why: 'Votes must be counted before anything can be ranked, same as the main way.',
          },
          {
            match: 'for _, value := range a',
            note: 'each vote once',
            tone: 'blue',
            role: 'loop',
            why: 'One pass over the votes fills the tally: {1: 3, 2: 2, 3: 1}.',
          },
          {
            match: 'frequencies[value]++',
            note: 'the tally: one more vote',
            tone: 'green',
            role: 'update',
            why: 'A missing flavour starts at 0, so ++ works on the first vote too.',
          },
          {
            match: 'items := frequencyMinHeap{}',
            note: 'the kept flavours, at most k',
            tone: 'purple',
            role: 'setup',
            why: 'This method keeps only k flavours instead of bucketing or sorting every one.',
          },
          {
            match: 'heap.Init(&items)',
            note: 'an empty heap',
            tone: 'purple',
            role: 'setup',
            why: 'An empty heap is already in order; Init makes it ready for Push and Pop.',
          },
          {
            match: 'for value, count := range frequencies',
            note: 'read the tally, one flavour at a time',
            tone: 'blue',
            role: 'loop',
            why: 'Map order is random, but the heap ends as [2:2 1:3] whatever the order.',
          },
          {
            match: 'heap.Push(&items',
            note: 'push it in; weak ones climb',
            tone: 'green',
            role: 'push',
            why: 'Each flavour gets a turn; a weak one will be popped straight back out.',
          },
          {
            match: 'if items.Len() > k',
            note: 'more than k kept?',
            tone: 'red',
            role: 'guard',
            why: 'With k+1 entries, one of them cannot be in the top k.',
          },
          {
            match: 'heap.Pop(&items)',
            note: 'throw out the weakest',
            tone: 'red',
            role: 'pop',
            why: '3:1 leaves, so the heap holds the top k so far at O(log k) per flavour.',
          },
          {
            match: 'selected := make([]frequencyItem, len(items))',
            note: 'room for the kept entries',
            tone: 'blue',
            role: 'setup',
            why: 'The heap row is in heap order, so it is copied out to be sorted.',
          },
          {
            match: 'copy(selected, items)',
            note: 'copy them out',
            tone: 'blue',
            role: 'store',
            why: 'Sorting the copy leaves the heap row untouched.',
          },
          {
            match: 'sort.Slice(selected',
            note: 'sort the kept: most votes first',
            tone: 'blue',
            role: 'sort',
            why: 'Only k entries are sorted, so this costs O(k log k), not O(m log m).',
          },
          {
            match: 'if selected[left].count == selected[right].count',
            note: 'same votes?',
            tone: 'blue',
            role: 'compare',
            why: 'A fixed tie rule keeps the answer the same on every run.',
          },
          {
            match: 'return selected[left].value < selected[right].value',
            note: 'tie: smaller flavour first',
            tone: 'blue',
            role: 'compare',
            why: 'Matches the heap’s tie rule, where the smaller flavour was the stronger one.',
          },
          {
            match: 'return selected[left].count > selected[right].count',
            note: 'more votes first',
            tone: 'blue',
            role: 'compare',
            why: '1:3 comes before 2:2.',
          },
          {
            match: 'result := make([]int, len(selected))',
            note: 'the answer row',
            tone: 'green',
            role: 'setup',
            why: 'Only flavours are asked for, so a plain int row is made.',
          },
          {
            match: 'for index, item := range selected',
            note: 'walk the sorted entries',
            tone: 'green',
            role: 'loop',
            why: 'Each kept entry gives one flavour, in vote order.',
          },
          {
            match: 'result[index] = item.value',
            note: 'keep just the flavours',
            tone: 'green',
            role: 'store',
            why: 'The votes did their job; the answer is [1, 2].',
          },
          {
            match: 'return nil',
            note: 'no flavours',
            tone: 'red',
            role: 'result',
            why: 'The top 0 is an empty list, and a nil slice is a valid empty list in Go.',
          },
          {
            match: 'return result',
            note: 'flavours 1 and 2',
            tone: 'green',
            role: 'result',
            why: 'Most votes first: flavour 1 with 3, then flavour 2 with 2 — the same as the bucket way.',
          },
        ],
        cost: {
          time: 'count n votes, push u flavours → O(n + u log k)',
          space: 'the tally plus a heap of k → O(u + k)',
        },
      },
    },
  ],
};

export default spec;
