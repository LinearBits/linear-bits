import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): buildings [[1,4,3], [2,6,5], [6,8,5], [7,10,2]]
 *   → [[1,3], [2,5], [8,2], [10,0]].
 * Instrumented Go run of the max-heap method (heap entries are [height, right]):
 *   sorted by left: same order
 *   x=1  (next start; heap empty)       push [3 4]          heap [3 4]        0 → 3 write [1,3]
 *   x=2  (next start 2 ≤ top end 4)     push [5 6]          heap [5 6] [3 4]  3 → 5 write [2,5]
 *   x=6  (next start 6 ≤ top end 6)     pop [5 6], pop [3 4] (stale since 4), push [5 8]
 *                                                           heap [5 8]        stays 5
 *   x=7  (next start 7 ≤ top end 8)     push [2 10]         heap [5 8] [2 10] stays 5
 *   x=8  (no starts left: top end)      pop [5 8]           heap [2 10]       5 → 2 write [8,2]
 *   x=10 (top end)                      pop [2 10]          heap empty        2 → 0 write [10,0]
 * The loop never stops at x = 4: building 1 ends there hidden, and leaves the heap at x = 6.
 * Strip items "h→r" are a heap entry: h tall, standing until x = r.
 * Bar i is the outline height from x = i to x = i + 1.
 */

const outline = [0, 3, 5, 5, 5, 5, 5, 5, 2, 2, 0, 0];

type Marks = NonNullable<ArrayFrame['marks']>;

/** A building's block drawn inside the outline: x from..to, `level` tall. */
const block = (from: number, to: number, level: number, tone: Marks[number]['tone']) =>
  ({ from, to, level, tone, style: 'fill' }) as Marks[number];

const b1 = (tone: Marks[number]['tone'] = 'blue') => block(1, 3, 3, tone);
const b2 = (tone: Marks[number]['tone'] = 'orange') => block(2, 5, 5, tone);
const b3 = (tone: Marks[number]['tone'] = 'green') => block(6, 7, 5, tone);
const b4 = (tone: Marks[number]['tone'] = 'purple') => block(7, 9, 2, tone);

const xAt = (x: number): NonNullable<ArrayFrame['pointers']> => [
  { at: x, label: 'x', tone: 'pink' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-draw-skyline',
  solution: {
    approachId: 'active-building-max-heap',
    label: 'Active-building max heap',
    file: 'variants/active-building-heap.go',
  },
  title: 'Draw Skyline with a tallest-first heap',
  kicker: 'Keep the standing buildings in a heap and only stop where the outline can change',
  steps: [
    {
      id: 'story',
      label: 'The city',
      title: 'Trace the city’s outline',
      tone: 'teal',
      body: [
        'Four buildings stand in a row. Each is written [left, right, height]: **[1, 4, 3]**, **[2, 6, 5]**, **[6, 8, 5]** and **[7, 10, 2]**. Some stand in front of others.',
        'At sunset you only see their outline against the sky. List the [[pink|key points]] [x, height] where the outline changes height, ending with a drop to 0.',
      ],
      note: 'A key point says: from this x on, the outline is this tall.',
      scene: {
        kind: 'story',
        headline: 'Where does the outline change height?',
        props: [
          {
            icon: 'building',
            label: 'Four buildings',
            sub: 'left right height',
            tone: 'orange',
            badge: '4',
          },
          { icon: 'mountain', label: 'The outline', sub: 'against the sky', tone: 'purple' },
          { icon: 'flag', label: 'Key points', sub: '[x, height]', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep the standing buildings in a heap.',
      },
    },
    {
      id: 'buildings',
      label: 'The buildings',
      title: 'Four buildings, one outline',
      tone: 'blue',
      body: [
        'The bars are the outline: bar x is how tall the city looks between x and x + 1. Each frame shades one building inside it.',
        'Building 1 hides behind building 2 after x = 2. Building 4 hides behind building 3 until x = 8.',
      ],
      note: 'Buildings 2 and 3 are both 5 tall and meet at x = 6: the roof runs straight on.',
      scene: {
        kind: 'array',
        headline: 'The outline, x = 0 to 12',
        display: 'bars',
        rows: [{ values: outline }],
        frames: [
          {
            hint: 'The outline the sky sees: 3 tall, then 5 tall, then 2, then nothing.',
          },
          {
            hint: 'Building [1, 4, 3]: x 1 to 4, 3 tall. Only its first block, x 1 to 2, peeks out.',
            marks: [b1()],
          },
          {
            hint: 'Building [2, 6, 5]: x 2 to 6, 5 tall. It covers the rest of building 1.',
            marks: [b2()],
          },
          {
            hint: 'Building [6, 8, 5]: x 6 to 8, also 5 tall. It starts just where building 2 ends.',
            marks: [b3()],
          },
          {
            hint: 'Building [7, 10, 2]: x 7 to 10, 2 tall. It shows only after building 3 ends at 8.',
            marks: [b4()],
          },
        ],
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A bag of heights, or a heap?',
      tone: 'pink',
      body: [
        'The main way turns each building into a start event (−height) and an end event (+height), sorts all of them, and keeps a bag of standing heights, looking through it for the tallest after every event.',
        'This way keeps the started buildings in a [[green|max heap]]: the tallest is always on top. It only stops where something can change: the [[orange|next left edge]], or the [[orange|top building’s right edge]].',
      ],
      note: 'The main way’s Go scans its whole bag at every event; the heap keeps the tallest ready.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to know the tallest',
        cards: [
          {
            title: 'Height events',
            lines: ['start −h, end +h', 'sort all 2n events', 'scan the bag for the max'],
            value: 'bag scan',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'Tallest on top',
            lines: [
              'max heap of started ones',
              'stop at a start or top end',
              'drop ended tops later',
            ],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'building',
            wins: true,
          },
        ],
        footer: 'Here we follow the heap.',
      },
    },
    {
      id: 'idea',
      label: 'Only the top matters',
      title: 'Only the top of the heap matters',
      tone: 'purple',
      body: [
        'Each heap entry is a building’s [[purple|height → right edge]]. The top entry is the tallest standing building, so its height **is** the outline’s height.',
        'A building that ends while buried under a taller one is not taken out at once. It waits in the heap, harmless, until it reaches the top.',
      ],
      note: '“5→6” in the heap means: 5 tall, standing until x = 6.',
      scene: {
        kind: 'array',
        headline: 'Two buildings standing at x = 2',
        display: 'bars',
        rows: [{ values: outline }],
        frames: [
          {
            hint: 'At x = 2 buildings 1 and 2 stand. The tallest, 5→6, sits on top: outline 5.',
            pointers: xAt(2),
            marks: [b1(), b2()],
            strip: { label: 'heap', items: ['5→6', '3→4'] },
            board: [{ label: 'top', value: '5 tall', tone: 'orange' }],
          },
          {
            hint: 'Building 1 ends at x = 4, but it is buried under the 5. It just waits in the heap.',
            pointers: xAt(4),
            marks: [b2(), b1('faint')],
            strip: { label: 'heap', items: ['5→6', '3→4'] },
            board: [
              { label: 'top', value: '5 tall', tone: 'orange' },
              { label: 'stale', value: '3→4', tone: 'blue' },
            ],
            say: { text: 'ended, but buried: nobody looks at it', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'The sweep',
      title: 'Jump, pop, push, compare',
      tone: 'green',
      body: [
        'Each turn: jump x to the next left edge or the top’s right edge, whichever comes first (a tie goes to the left edge). [[red|Pop]] every top that has ended by x. [[green|Push]] the buildings that start at x.',
        'Then read the top. If the height changed, write a [[pink|key point]]: [x, new height].',
      ],
      note: 'The shaded block is the building on top of the heap.',
      scene: {
        kind: 'array',
        headline: 'Only six stops',
        display: 'bars',
        rows: [{ values: outline }],
        frames: [
          {
            hint: 'Buildings sorted by left edge: 1, 2, 6, 7. The heap is empty, height 0.',
            board: [
              { label: 'heap', value: 'empty' },
              { label: 'height', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'Heap empty, so jump to the next start: x = 1. Push 3→4. Height 0 → 3: write [1, 3].',
            pointers: xAt(1),
            marks: [b1()],
            strip: { label: 'heap', items: ['3→4'] },
            board: [
              { label: 'push', value: '3→4', tone: 'green' },
              { label: 'height', value: '0 → 3', tone: 'blue' },
              { label: 'write', value: '[1, 3]', tone: 'pink' },
            ],
          },
          {
            hint: 'Next start 2 comes before the top’s edge 4: x = 2. Push 5→6, the new top. Write [2, 5].',
            pointers: xAt(2),
            marks: [b2()],
            strip: { label: 'heap', items: ['5→6', '3→4'] },
            board: [
              { label: 'push', value: '5→6', tone: 'green' },
              { label: 'height', value: '3 → 5', tone: 'blue' },
              { label: 'write', value: '[2, 5]', tone: 'pink' },
            ],
          },
          {
            hint: 'Next start 6, top’s edge 6: a tie, so x = 6. The sweep never stopped at x = 4!',
            pointers: xAt(6),
            marks: [b2()],
            strip: { label: 'heap', items: ['5→6', '3→4'] },
            board: [
              { label: 'next start', value: '6' },
              { label: 'top edge', value: '6' },
            ],
            say: { text: 'x = 4 skipped: building 1 was buried', tone: 'purple' },
          },
          {
            hint: 'Pop 5→6, then the stale 3→4. Push building 3 as 5→8. Height is still 5: no point.',
            pointers: xAt(6),
            marks: [b3()],
            strip: { label: 'heap', items: ['5→8'] },
            board: [
              { label: 'pop', value: '5→6, 3→4', tone: 'red' },
              { label: 'push', value: '5→8', tone: 'green' },
              { label: 'height', value: '5 → 5', tone: 'blue' },
            ],
            say: { text: 'height checked after pop and push: no dip', tone: 'green' },
          },
          {
            hint: 'Next start 7 comes before the top’s edge 8: x = 7. Push 2→10, below 5→8. Still 5.',
            pointers: xAt(7),
            marks: [b3()],
            strip: { label: 'heap', items: ['5→8', '2→10'] },
            board: [
              { label: 'push', value: '2→10', tone: 'green' },
              { label: 'height', value: '5 → 5', tone: 'blue' },
              { label: 'write', value: '—', tone: 'pink' },
            ],
          },
          {
            hint: 'No starts left: jump to the top’s edge, x = 8. Pop 5→8. The top is 2→10: write [8, 2].',
            pointers: xAt(8),
            marks: [b4()],
            strip: { label: 'heap', items: ['2→10'] },
            board: [
              { label: 'pop', value: '5→8', tone: 'red' },
              { label: 'height', value: '5 → 2', tone: 'blue' },
              { label: 'write', value: '[8, 2]', tone: 'pink' },
            ],
          },
          {
            hint: 'Jump to the top’s edge, x = 10. Pop 2→10. The heap is empty: write [10, 0].',
            pointers: xAt(10),
            board: [
              { label: 'pop', value: '2→10', tone: 'red' },
              { label: 'heap', value: 'empty' },
              { label: 'height', value: '2 → 0', tone: 'blue' },
              { label: 'write', value: '[10, 0]', tone: 'pink' },
            ],
            say: { text: 'no buildings, empty heap: done', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Four key points draw the outline',
      tone: 'pink',
      body: [
        'Six stops, but only four changed the height: **[1, 3], [2, 5], [8, 2], [10, 0]**.',
        'Join them up: up to 3 at x = 1, up to 5 at x = 2, down to 2 at x = 8, down to the ground at x = 10.',
      ],
      note: 'Answer: [1, 3], [2, 5], [8, 2], [10, 0]. Same as the event sweep.',
      scene: {
        kind: 'array',
        headline: '[1, 3] [2, 5] [8, 2] [10, 0]',
        display: 'bars',
        rows: [{ values: outline }],
        frames: [
          {
            hint: 'At x = 1 the outline rises to 3, at 2 to 5, at 8 it drops to 2, at 10 to 0.',
            pointers: [
              { at: 1, label: '1,3', tone: 'pink' },
              { at: 2, label: '2,5', tone: 'pink' },
              { at: 8, label: '8,2', tone: 'pink' },
              { at: 10, label: '10,0', tone: 'pink' },
            ],
            marks: [
              { from: 1, tone: 'pink', style: 'fill' },
              { from: 2, tone: 'pink', style: 'fill' },
              { from: 8, tone: 'pink', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '4 key points', tone: 'pink' }],
            say: { text: 'every point is a change in height ✓', tone: 'green' },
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
        'activeBuildings is a max heap of [height, right edge] pairs, so active[0] is the tallest standing building. Each turn picks x, pops the tops that have ended, pushes the buildings starting at x, then compares heights.',
      ],
      note: 'Every building is pushed once and popped once, so the loop runs at most 2n times.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"container/heap"\n\t"sort"\n)\n\ntype activeBuildings [][2]int\n\nfunc (buildings activeBuildings) Len() int {\n\treturn len(buildings)\n}\n\nfunc (buildings activeBuildings) Less(left, right int) bool {\n\treturn buildings[left][0] > buildings[right][0]\n}\n\nfunc (buildings activeBuildings) Swap(left, right int) {\n\tbuildings[left], buildings[right] = buildings[right], buildings[left]\n}\n\nfunc (buildings *activeBuildings) Push(value interface{}) {\n\t*buildings = append(*buildings, value.([2]int))\n}\n\nfunc (buildings *activeBuildings) Pop() interface{} {\n\told := *buildings\n\tlast := len(old) - 1\n\tvalue := old[last]\n\t*buildings = old[:last]\n\treturn value\n}\n\nfunc drawSkyline(buildings [][]int) [][]int {\n\tordered := append([][]int(nil), buildings...)\n\tsort.Slice(ordered, func(left, right int) bool {\n\t\treturn ordered[left][0] < ordered[right][0]\n\t})\n\tactive := activeBuildings{}\n\theap.Init(&active)\n\tresult := make([][]int, 0)\n\tindex := 0\n\tpreviousHeight := 0\n\tfor index < len(ordered) || active.Len() > 0 {\n\t\tx := 0\n\t\tif active.Len() == 0 || (index < len(ordered) && ordered[index][0] <= active[0][1]) {\n\t\t\tx = ordered[index][0]\n\t\t} else {\n\t\t\tx = active[0][1]\n\t\t}\n\t\tfor active.Len() > 0 && active[0][1] <= x {\n\t\t\theap.Pop(&active)\n\t\t}\n\t\tfor index < len(ordered) && ordered[index][0] == x {\n\t\t\theap.Push(&active, [2]int{ordered[index][2], ordered[index][1]})\n\t\t\tindex++\n\t\t}\n\t\tcurrentHeight := 0\n\t\tif active.Len() > 0 {\n\t\t\tcurrentHeight = active[0][0]\n\t\t}\n\t\tif currentHeight != previousHeight {\n\t\t\tresult = append(result, []int{x, currentHeight})\n\t\t\tpreviousHeight = currentHeight\n\t\t}\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'type activeBuildings [][2]int',
            note: 'the heap: [height, right edge] pairs',
            tone: 'green',
            role: 'setup',
            why: 'Each standing building is kept as its height and where it ends — enough to know the tallest and when it falls.',
          },
          {
            match: 'return len(buildings)',
            note: 'how many are standing',
            tone: 'green',
            role: 'result',
            why: 'Go’s heap package needs Len, Less, Swap, Push and Pop; this is the first.',
          },
          {
            match: 'return buildings[left][0] > buildings[right][0]',
            note: 'taller first: a max heap',
            tone: 'purple',
            role: 'compare',
            why: 'With ">" the tallest building sits on top, so the outline height is always active[0].',
          },
          {
            match: 'buildings[left], buildings[right] = buildings[right], buildings[left]',
            note: 'swap two entries',
            tone: 'purple',
            role: 'move',
            why: 'The heap package swaps entries while it keeps the tallest on top.',
          },
          {
            match: '*buildings = append(*buildings, value.([2]int))',
            note: 'add an entry at the end',
            tone: 'green',
            role: 'push',
            why: 'heap.Push puts it at the end and then floats it up into place.',
          },
          {
            match: 'old := *buildings',
            note: 'the slice before popping',
            tone: 'red',
            role: 'setup',
            why: 'heap.Pop has already moved the top to the end, so we just cut it off.',
          },
          {
            match: 'last := len(old) - 1',
            note: 'the last slot',
            tone: 'red',
            role: 'lookup',
            why: 'That is where the old top now sits.',
          },
          {
            match: 'value := old[last]',
            note: 'take that entry',
            tone: 'red',
            role: 'pop',
            why: 'Returned so heap.Pop can hand it back.',
          },
          {
            match: '*buildings = old[:last]',
            note: 'shrink the slice by one',
            tone: 'red',
            role: 'pop',
            why: 'The building is no longer standing in the heap.',
          },
          {
            match: 'return value',
            note: 'hand the old top back',
            tone: 'red',
            role: 'pop',
            why: 'heap.Pop passes this on; at x = 6 it hands back [5 6], then the stale [3 4].',
          },
          {
            match: 'ordered := append([][]int(nil), buildings...)',
            note: 'a copy to sort',
            tone: 'blue',
            role: 'setup',
            why: 'Sorting a copy leaves the caller’s list alone.',
          },
          {
            match: 'sort.Slice(ordered, func(left, right int) bool',
            note: 'line the buildings up',
            tone: 'blue',
            role: 'sort',
            why: 'Buildings are walked left to right, instead of the reference’s split into start and end events.',
          },
          {
            match: 'return ordered[left][0] < ordered[right][0]',
            note: 'sort buildings by left edge',
            tone: 'blue',
            role: 'compare',
            why: 'The next building to start is always ordered[index].',
          },
          {
            match: 'active := activeBuildings{}',
            note: 'nothing standing yet',
            tone: 'green',
            role: 'setup',
            why: 'The heap starts empty before x = 1.',
          },
          {
            match: 'heap.Init(&active)',
            note: 'make it a heap',
            tone: 'green',
            role: 'setup',
            why: 'Init sets up the heap order (trivial when empty).',
          },
          {
            match: 'result := make([][]int, 0)',
            note: 'the key points of the outline',
            tone: 'pink',
            role: 'setup',
            why: 'Points are written left to right as the height changes.',
          },
          {
            match: 'index := 0',
            note: 'next building to start',
            tone: 'blue',
            role: 'setup',
            why: 'A finger over the sorted buildings.',
          },
          {
            match: 'previousHeight := 0',
            note: 'the ground: height 0',
            tone: 'pink',
            role: 'setup',
            why: 'The outline starts on the ground, so the first building is a change.',
          },
          {
            match: 'for index < len(ordered) || active.Len() > 0',
            note: 'until all start and all end',
            tone: 'orange',
            role: 'loop',
            why: 'Something can still happen while a building waits to start or one is still standing.',
          },
          {
            match: 'x := 0',
            note: 'where to stop next',
            tone: 'orange',
            role: 'setup',
            why: 'Each turn jumps to the next x where the outline might change.',
          },
          {
            match:
              'if active.Len() == 0 || (index < len(ordered) && ordered[index][0] <= active[0][1])',
            note: 'next start first? (ties too)',
            tone: 'orange',
            role: 'compare',
            why: 'At x = 6 the next start ties the top’s end; stopping there handles both at once.',
          },
          {
            match: 'x = ordered[index][0]',
            note: 'stop at the next left edge',
            tone: 'orange',
            role: 'update',
            why: 'A new building may raise the outline here.',
          },
          {
            match: 'x = active[0][1]',
            note: 'or at the top’s right edge',
            tone: 'orange',
            role: 'update',
            why: 'Only the tallest ending can lower the outline; x = 4 is never visited because building 1 is hidden.',
          },
          {
            match: 'for active.Len() > 0 && active[0][1] <= x',
            note: 'pop tops that have ended',
            tone: 'red',
            role: 'loop',
            why: 'Ended buildings are only removed when they reach the top — [3 4] waits, stale, until x = 6.',
          },
          {
            match: 'heap.Pop(&active)',
            note: 'it no longer stands',
            tone: 'red',
            role: 'pop',
            why: 'Lazy removal: no searching the heap for a building, just drop dead tops.',
          },
          {
            match: 'for index < len(ordered) && ordered[index][0] == x',
            note: 'every building starting here',
            tone: 'green',
            role: 'loop',
            why: 'Several buildings can start at the same x.',
          },
          {
            match: 'heap.Push(&active, [2]int{ordered[index][2], ordered[index][1]})',
            note: 'push [height, right edge]',
            tone: 'green',
            role: 'push',
            why: 'At x = 2, [5 6] goes on top of [3 4].',
          },
          {
            match: 'index++',
            note: 'next building',
            tone: 'green',
            role: 'move',
            why: 'This one is now standing.',
          },
          {
            match: 'currentHeight := 0',
            note: 'ground, unless something stands',
            tone: 'blue',
            role: 'setup',
            why: 'An empty heap means the outline drops to 0.',
          },
          {
            match: 'if active.Len() > 0',
            note: 'anything standing?',
            tone: 'blue',
            role: 'guard',
            why: 'Only read the top when there is one.',
          },
          {
            match: 'currentHeight = active[0][0]',
            note: 'the tallest standing building',
            tone: 'blue',
            role: 'lookup',
            why: 'The outline is always as high as the tallest building still up.',
          },
          {
            match: 'if currentHeight != previousHeight',
            note: 'changed? write a key point',
            tone: 'pink',
            role: 'compare',
            why: 'At x = 6 and 7 the height stays 5, so no point is written.',
          },
          {
            match: 'result = append(result, []int{x, currentHeight})',
            note: 'the outline turns here',
            tone: 'pink',
            role: 'push',
            why: 'Gives [1,3], [2,5], [8,2], [10,0].',
          },
          {
            match: 'previousHeight = currentHeight',
            note: 'remember the new height',
            tone: 'pink',
            role: 'update',
            why: 'The next stop compares against it.',
          },
          {
            match: 'return result',
            note: 'the whole outline',
            tone: 'pink',
            role: 'result',
            why: 'One key point per height change, left to right: [1,3], [2,5], [8,2], [10,0].',
          },
        ],
        cost: {
          time: 'each building pushed and popped once → O(n log n)',
          space: 'the heap and the key points → O(n)',
        },
      },
    },
  ],
};

export default spec;
