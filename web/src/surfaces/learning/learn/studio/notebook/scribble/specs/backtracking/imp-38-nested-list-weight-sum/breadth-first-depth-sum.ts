import type { ArrayFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: [1, [4, [6]]] → 1×1 + 4×2 + 6×3 = 27 (a plain sum would give 11).
 * Instrumented trace of the breadth-first walk:
 *   queue [1, box2]
 *   depth 1, layer 2: take 1 → total 1 · take box2 → queue [4, box3]
 *   depth 2, layer 2: take 4 → total 9 · take box3 → queue [6]
 *   depth 3, layer 1: take 6 → total 27 · queue empty → return 27
 * Biggest queue: 2 here; 6 for the flat [1, 2, 3, 4, 5, 6]; 2 for [1, [2, [3, [4]]]].
 */

const boxes: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'box1', x: 35, y: 0 },
    { id: '1', x: 12, y: 33 },
    { id: 'box2', x: 60, y: 33 },
    { id: '4', x: 40, y: 66 },
    { id: 'box3', x: 80, y: 66 },
    { id: '6', x: 80, y: 100 },
  ],
  edges: [
    { from: 'box1', to: '1' },
    { from: 'box1', to: 'box2' },
    { from: 'box2', to: '4' },
    { from: 'box2', to: 'box3' },
    { from: 'box3', to: '6' },
  ],
};

type Board = NonNullable<ArrayFrame['board']>;
const chips = (depth: string, layer: string, total: string): Board => [
  { label: 'depth', value: depth, tone: 'purple' },
  { label: 'layer', value: layer, tone: 'orange' },
  { label: 'total', value: total, tone: 'green' },
];

const queued = ['1', 'box2', '4', 'box3', '6'];
const upTo = (k: number) => queued.map((item, i) => (i < k ? item : ''));

const spec: ScribbleSpec = {
  itemId: 'imp-38-nested-list-weight-sum',
  solution: {
    approachId: 'breadth-first-depth-sum',
    label: 'Breadth-first depth sum',
    file: 'variants/breadth-first-depth-sum.go',
  },
  title: 'Nested List Weight Sum layer by layer',
  kicker: 'Open every box of one layer, then go one layer deeper',
  steps: [
    {
      id: 'story',
      label: 'Boxes in boxes',
      title: 'Deeper coins are worth more',
      tone: 'teal',
      body: [
        'A big box holds a [[yellow|1]] coin and a smaller box. That box holds a [[yellow|4]] coin and a tiny box. The tiny box holds a [[yellow|6]] coin.',
        'Each coin is worth its number **times how many boxes deep** it sits. What are all the coins worth together?',
      ],
      note: 'Written as a list: [1, [4, [6] ] ]. A box is a list; a coin is a number. The outer box is depth 1.',
      scene: {
        kind: 'story',
        headline: 'Number × depth, added up',
        props: [
          { icon: 'box', label: 'Big box', sub: 'coin 1 · depth 1', tone: 'blue' },
          { icon: 'box', label: 'Smaller box', sub: 'coin 4 · depth 2', tone: 'orange' },
          { icon: 'gift', label: 'Tiny box', sub: 'coin 6 · depth 3', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'holds', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'holds', tone: 'faint', dashed: true },
        ],
        footer: 'This time: open every box of one layer, then the next.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Dive in, or go layer by layer?',
      tone: 'pink',
      body: [
        'The main way dives into each box the moment it meets one, and adds up totals on the way back out.',
        'This way works in [[green|layers]]: first every item at depth 1, then every item at depth 2, and so on. Each coin adds number × depth straight into one running total.',
      ],
      note: 'No box has to wait for an inner box to hand its total back.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to visit every coin',
        cards: [
          {
            title: 'Dive in',
            lines: ['open a box, finish it', 'hand its total up', 'the main way'],
            value: 'O(D) stack',
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'Layer by layer',
            lines: ['a queue of waiting items', 'one depth at a time', 'coin: add number × depth'],
            value: 'O(N) queue',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Same 27. Here we follow the layers.',
      },
    },
    {
      id: 'layers',
      label: 'Layers',
      title: 'One layer, one depth',
      tone: 'blue',
      body: [
        'Draw each box as a node with arrows to what it holds. The big box’s items sit one row down: that row is **depth 1**.',
        'What box2 holds sits one row lower, depth 2. What box3 holds, depth 3. Every item in one row has the **same** depth.',
      ],
      note: 'So we can finish a whole row with one depth number, then add 1 and move to the next row.',
      scene: {
        ...boxes,
        headline: 'Each row of items is one depth',
        frames: [
          {
            hint: 'The big box is the list we are given. Its items, 1 and box2, are depth 1.',
            tones: { '1': 'blue', box2: 'blue' },
            tags: { '1': 'd1', box2: 'd1' },
          },
          {
            hint: 'Inside box2: 4 and box3, depth 2. Inside box3: 6, depth 3.',
            tones: { '1': 'blue', box2: 'blue', '4': 'orange', box3: 'orange', '6': 'pink' },
            tags: { '1': 'd1', box2: 'd1', '4': 'd2', box3: 'd2', '6': 'd3' },
            board: [
              { label: 'depth 1', value: '1, box2', tone: 'blue' },
              { label: 'depth 2', value: '4, box3', tone: 'orange' },
              { label: 'depth 3', value: '6', tone: 'pink' },
            ],
            say: { text: 'one row = one depth', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'The queue',
      title: 'Take a layer, queue the next one',
      tone: 'green',
      body: [
        'Items wait in a [[orange|queue]]: take from the front, add to the back. Before each layer, **count** the queue. That count is the layer: take exactly that many.',
        'A coin adds number × depth to the total. A box puts its items at the back, for the next layer.',
      ],
      note: 'The row is every item that ever entered the queue, in order. Taken items are ticked or crossed.',
      scene: {
        kind: 'array',
        headline: 'Everything that goes through the queue',
        rows: [{ label: 'queue', values: upTo(2) }],
        frames: [
          {
            hint: 'Start: the big box’s items, 1 and box2, go in the queue.',
            pointers: [{ at: 0, label: 'front', tone: 'purple' }],
            board: chips('–', '–', '0'),
          },
          {
            hint: 'depth = 1. Count the queue: 2 items. This layer is exactly those 2.',
            pointers: [{ at: 0, label: 'front', tone: 'purple' }],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'bracket' }],
            board: chips('1', '2 items', '0'),
          },
          {
            hint: 'Take 1 from the front: a coin. total += 1 × 1 → 1.',
            pointers: [{ at: 1, label: 'front', tone: 'purple' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'green', style: 'done' },
            ],
            board: chips('1', '2 items', '1'),
          },
          {
            hint: 'Take box2: a box. Its items, 4 and box3, join the back of the queue.',
            values: [upTo(4)],
            pointers: [{ at: 2, label: 'front', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 2, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: chips('1', '2 items', '1'),
          },
          {
            hint: 'depth = 2. Count the queue: 2 items, 4 and box3. That is the next layer.',
            pointers: [{ at: 2, label: 'front', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 2, to: 3, tone: 'orange', style: 'bracket' },
            ],
            board: chips('2', '2 items', '1'),
          },
          {
            hint: 'Take 4: a coin at depth 2. total += 4 × 2 → 9.',
            pointers: [{ at: 3, label: 'front', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 2, to: 3, tone: 'orange', style: 'bracket' },
              { from: 2, tone: 'green', style: 'done' },
            ],
            board: chips('2', '2 items', '9'),
          },
          {
            hint: 'Take box3: a box. Its item, 6, joins the back.',
            values: [upTo(5)],
            pointers: [{ at: 4, label: 'front', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'pink', style: 'fill' },
            ],
            board: chips('2', '2 items', '9'),
          },
          {
            hint: 'depth = 3. Count: 1 item. Take 6: a coin. total += 6 × 3 → 27.',
            pointers: [{ at: 5, label: 'front', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'pink', style: 'bracket' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: chips('3', '1 item', '27'),
          },
          {
            hint: 'The queue is empty, so the loop stops. The total is 27.',
            pointers: [{ at: 5, label: 'front', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'total', value: '27', tone: 'green' }],
            say: { text: '1 + 8 + 18 = 27', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Add up number × depth',
      tone: 'pink',
      body: [
        'Layer 1 added 1 × 1 = 1, layer 2 added 4 × 2 = 8, layer 3 added 6 × 3 = 18. Together: [[pink|27]].',
      ],
      note: 'Answer for [1, [4, [6] ] ]: 27, the same as diving in.',
      scene: {
        kind: 'array',
        headline: 'Coin × depth = worth',
        showIndex: false,
        rows: [
          { label: 'coin', values: [1, 4, 6] },
          { label: 'depth', values: [1, 2, 3] },
          { label: 'worth', values: [1, 8, 18] },
        ],
        frames: [
          {
            hint: 'One coin per layer here. Each coin times its layer’s depth.',
            marks: [
              { row: 1, from: 0, tone: 'blue', style: 'ring' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 2, tone: 'pink', style: 'ring' },
            ],
          },
          {
            hint: 'Add the worth row: 1 + 8 + 18 = 27.',
            marks: [{ row: 2, from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'answer', value: '27', tone: 'pink' },
              { label: 'plain sum', value: '11', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Queue or stack?',
      title: 'Wide lists fill the queue',
      tone: 'purple',
      body: [
        'The main way keeps one open box per depth on its call stack. This way keeps a whole layer waiting in its queue.',
        'So a wide, flat list makes the queue big, and a deep, thin list makes the stack big.',
      ],
      note: 'Measured by running both ways on these two lists.',
      scene: {
        kind: 'cards',
        headline: 'Which pile gets bigger?',
        cards: [
          {
            title: 'Flat list',
            lines: ['[1, 2, 3, 4, 5, 6]', 'queue: all 6 at once', 'stack: 1 box open'],
            value: 'queue 6',
            tone: 'orange',
            icon: 'shelf',
          },
          {
            title: 'Deep list',
            lines: ['[1, [2, [3, [4] ] ] ]', 'queue: at most 2', 'stack: 4 boxes open'],
            value: 'stack 4',
            tone: 'purple',
            icon: 'stairs',
          },
        ],
        footer: 'Both look at every item once: O(N) time.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Each pass of the outer loop is one layer: levelSize counts it first, and the inner loop takes exactly that many items from the front. depth goes up by one per pass.',
      ],
      note: 'queue = queue[1:] drops the front item; append adds a box’s items at the back.',
      scene: {
        kind: 'code',
        code: 'type NestedInteger struct {\n\tInteger bool\n\tVal     int\n\tList    []*NestedInteger\n}\n\nfunc depthSum(list []*NestedInteger) int {\n\tqueue := append([]*NestedInteger(nil), list...)\n\ttotal := 0\n\tfor depth := 1; len(queue) > 0; depth++ {\n\t\tlevelSize := len(queue)\n\t\tfor index := 0; index < levelSize; index++ {\n\t\t\titem := queue[0]\n\t\t\tqueue = queue[1:]\n\t\t\tif item.Integer {\n\t\t\t\ttotal += item.Val * depth\n\t\t\t} else {\n\t\t\t\tqueue = append(queue, item.List...)\n\t\t\t}\n\t\t}\n\t}\n\treturn total\n}',
        notes: [
          {
            match: 'type NestedInteger struct',
            note: 'a coin (Integer) or a box (List)',
            tone: 'teal',
            role: 'setup',
            why: 'Each item is either a number or a box of more items, so a walk has to open boxes.',
          },
          {
            match: 'queue := append([]*NestedInteger(nil), list...)',
            note: 'the big box’s items go in the queue',
            tone: 'blue',
            role: 'setup',
            why: 'Copying the items into a queue means the walk never touches the caller’s list.',
          },
          {
            match: 'total := 0',
            note: 'one running total',
            tone: 'green',
            role: 'setup',
            why: 'A single total collects number × depth from every layer.',
          },
          {
            match: 'for depth := 1; len(queue) > 0; depth++',
            note: 'one layer per pass, depth + 1',
            tone: 'purple',
            role: 'loop',
            why: 'Each pass handles one whole layer, so depth goes up by exactly one per pass.',
          },
          {
            match: 'levelSize := len(queue)',
            note: 'count this layer before taking any',
            tone: 'orange',
            role: 'setup',
            why: 'Items added during this layer belong to the next one, so count first: layer 1 has 2 items.',
          },
          {
            match: 'for index := 0; index < levelSize',
            note: 'take just this layer’s items',
            tone: 'orange',
            role: 'loop',
            why: 'Stops after levelSize items, even though new ones are joining the back.',
          },
          {
            match: 'item := queue[0]',
            note: 'take from the front',
            tone: 'purple',
            role: 'pop',
            why: 'The front item is always the oldest, so a layer is finished before the next begins.',
          },
          {
            match: 'queue = queue[1:]',
            note: '…and drop it from the queue',
            tone: 'purple',
            role: 'pop',
            why: 'Slicing off the front shrinks the queue without copying anything.',
          },
          {
            match: 'if item.Integer',
            note: 'a coin or a box?',
            tone: 'yellow',
            role: 'branch',
            why: 'Numbers count now; boxes are opened for the next layer.',
          },
          {
            match: 'total += item.Val * depth',
            note: 'coin: number × depth',
            tone: 'yellow',
            role: 'update',
            why: '4 sits at depth 2, so it adds 4 × 2 = 8. The depth comes from the pass, not from recursion.',
          },
          {
            match: 'queue = append(queue, item.List...)',
            note: 'box: its items join the back',
            tone: 'orange',
            role: 'push',
            why: 'Opening box2 puts 4 and box3 at the back: they are one layer deeper.',
          },
          {
            match: 'return total',
            note: 'every layer done: the answer',
            tone: 'green',
            role: 'result',
            why: '1 × 1 + 4 × 2 + 6 × 3 = 27.',
          },
        ],
        cost: {
          time: 'every item is taken from the queue once → O(N)',
          space: 'a whole layer can wait in the queue → O(N)',
        },
      },
    },
  ],
};

export default spec;
