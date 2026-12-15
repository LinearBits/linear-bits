import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: [1, [4, [6]]] → 1×1 + 4×2 + 6×3 = 27 (a plain sum would give 11).
 * Trace from the catalog solution:
 *   btDepthSum(outer, 1): 1 → 1×1, total 1
 *     btDepthSum([4, [6]], 2): 4 → 4×2, total 8
 *       btDepthSum([6], 3): 6 → 6×3, total 18; return 18
 *     total 8 + 18 = 26; return 26
 *   total 1 + 26 = 27; return 27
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

type Board = NonNullable<GraphFrame['board']>;
const chips = (depth: number, sum: string, total?: string): Board => [
  { label: 'depth', value: `${depth}`, tone: 'purple' },
  { label: 'this box', value: sum, tone: 'orange' },
  ...(total ? [{ label: 'answer', value: total, tone: 'green' as const }] : []),
];
const stack = (...items: string[]) => ({ label: 'stack', items });

const spec: ScribbleSpec = {
  itemId: 'imp-38-nested-list-weight-sum',
  title: 'How Nested List Weight Sum works',
  kicker: 'Coins hidden in boxes inside boxes, worth more the deeper they sit',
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
        footer: 'The list: [1, [4, [6]]]',
      },
    },
    {
      id: 'trap',
      label: 'Plain sum?',
      title: 'Adding the coins is not enough',
      tone: 'red',
      body: [
        'Just adding the numbers gives 1 + 4 + 6 = **11**. That forgets the boxes.',
        'Each coin must be multiplied by its depth first: 1×1 + 4×2 + 6×3 = **27**. So while we walk we must always know **how deep** we are.',
      ],
      note: 'The depth goes up by one each time we open a box inside a box.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to add the coins',
        cards: [
          {
            title: 'Plain sum',
            lines: ['1 + 4 + 6', 'ignores the boxes'],
            value: '11 ✗',
            tone: 'red',
          },
          {
            title: 'Times depth',
            lines: ['1×1 + 4×2 + 6×3', 'deeper coins count more'],
            value: '27 ✓',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'We need each coin’s depth.',
      },
    },
    {
      id: 'tree',
      label: 'Draw the boxes',
      title: 'The boxes form a tree',
      tone: 'blue',
      body: [
        'Draw each box as a node with arrows to what it holds. Coins are leaves; boxes can hold more boxes.',
        'A coin’s depth is how many boxes are above it, its own box included.',
      ],
      note: 'The tags say what each coin is worth: number × depth.',
      scene: {
        ...boxes,
        headline: 'box1 = [1, box2], box2 = [4, box3], box3 = [6]',
        frames: [
          {
            hint: 'The big box holds 1 and box2. box2 holds 4 and box3. box3 holds 6.',
            tones: { box1: 'blue', box2: 'orange', box3: 'pink' },
          },
          {
            hint: 'Coin 1 is in box1 (depth 1), 4 in box2 (depth 2), 6 in box3 (depth 3).',
            tones: {
              box1: 'blue',
              box2: 'orange',
              box3: 'pink',
              '1': 'yellow',
              '4': 'yellow',
              '6': 'yellow',
            },
            tags: { '1': '1×1', '4': '4×2', '6': '6×3' },
            board: [{ label: 'worth', value: '1, 8, 18', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'down',
      label: 'Open the boxes',
      title: 'Open each box one level deeper',
      tone: 'orange',
      body: [
        'Look inside a box item by item. A [[yellow|coin]] adds number × depth to this box’s total. A [[orange|box]] gets opened with depth + 1, by the very same steps.',
        'The stack shows the boxes open right now, the newest on top.',
      ],
      note: 'Each open box keeps its own total. box1 has to wait while box2 is being counted.',
      scene: {
        ...boxes,
        headline: 'Coins add number × depth',
        frames: [
          {
            hint: 'Open box1 at depth 1. Its total starts at 0.',
            nodes: { box1: 'current' },
            tags: { box1: '=0' },
            strip: stack('box1'),
            board: chips(1, '0'),
          },
          {
            hint: 'First item: coin 1. Add 1 × 1 = 1. box1’s total is 1.',
            nodes: { box1: 'current', '1': 'done' },
            tags: { box1: '=1', '1': '1×1' },
            edges: [{ from: 'box1', to: '1', tone: 'orange', style: 'bold' }],
            strip: stack('box1'),
            board: chips(1, '1'),
          },
          {
            hint: 'Next item is a box. Open box2 at depth 2. Its own total starts at 0.',
            nodes: { box1: 'visited', '1': 'done', box2: 'current' },
            tags: { box1: '=1', '1': '1×1', box2: '=0' },
            edges: [{ from: 'box1', to: 'box2', tone: 'orange', style: 'bold' }],
            strip: stack('box1', 'box2'),
            board: chips(2, '0'),
          },
          {
            hint: 'Coin 4 at depth 2: add 4 × 2 = 8. box2’s total is 8.',
            nodes: { box1: 'visited', '1': 'done', box2: 'current', '4': 'done' },
            tags: { box1: '=1', '1': '1×1', box2: '=8', '4': '4×2' },
            edges: [{ from: 'box2', to: '4', tone: 'orange', style: 'bold' }],
            strip: stack('box1', 'box2'),
            board: chips(2, '8'),
          },
          {
            hint: 'Another box: open box3 at depth 3. Total 0.',
            nodes: { box1: 'visited', '1': 'done', box2: 'visited', '4': 'done', box3: 'current' },
            tags: { box1: '=1', '1': '1×1', box2: '=8', '4': '4×2', box3: '=0' },
            edges: [{ from: 'box2', to: 'box3', tone: 'orange', style: 'bold' }],
            strip: stack('box1', 'box2', 'box3'),
            board: chips(3, '0'),
          },
          {
            hint: 'Coin 6 at depth 3: add 6 × 3 = 18. box3’s total is 18.',
            nodes: {
              box1: 'visited',
              '1': 'done',
              box2: 'visited',
              '4': 'done',
              box3: 'current',
              '6': 'done',
            },
            tags: { box1: '=1', '1': '1×1', box2: '=8', '4': '4×2', box3: '=18', '6': '6×3' },
            edges: [{ from: 'box3', to: '6', tone: 'orange', style: 'bold' }],
            strip: stack('box1', 'box2', 'box3'),
            board: chips(3, '18'),
          },
        ],
      },
    },
    {
      id: 'up',
      label: 'Totals climb up',
      title: 'Each box hands its total up',
      tone: 'green',
      body: [
        'When a box has no more items, it is done: it closes and hands its total to the box that holds it.',
        'That box adds it to its own total and carries on with its next item.',
      ],
      note: 'This hand-back is the return value of each call.',
      scene: {
        ...boxes,
        headline: 'Totals flow back to the big box',
        frames: [
          {
            hint: 'box3 has no more items: it returns 18. box2 adds it: 8 + 18 = 26.',
            nodes: {
              box1: 'visited',
              '1': 'done',
              box2: 'current',
              '4': 'done',
              box3: 'done',
              '6': 'done',
            },
            tags: { box1: '=1', '1': '1×1', box2: '=26', '4': '4×2', box3: '=18', '6': '6×3' },
            edges: [{ from: 'box2', to: 'box3', tone: 'green', style: 'bold' }],
            strip: stack('box1', 'box2'),
            board: chips(2, '8 + 18 = 26'),
          },
          {
            hint: 'box2 is done too: it returns 26. box1 adds it: 1 + 26 = 27.',
            nodes: {
              box1: 'current',
              '1': 'done',
              box2: 'done',
              '4': 'done',
              box3: 'done',
              '6': 'done',
            },
            tags: { box1: '=27', '1': '1×1', box2: '=26', '4': '4×2', box3: '=18', '6': '6×3' },
            edges: [{ from: 'box1', to: 'box2', tone: 'green', style: 'bold' }],
            strip: stack('box1'),
            board: chips(1, '1 + 26 = 27'),
          },
          {
            hint: 'box1 has no more items. It returns 27: the answer.',
            nodes: {
              box1: 'done',
              '1': 'done',
              box2: 'done',
              '4': 'done',
              box3: 'done',
              '6': 'done',
            },
            tags: { box1: '=27', '1': '1×1', box2: '=26', '4': '4×2', box3: '=18', '6': '6×3' },
            strip: stack(),
            board: [{ label: 'answer', value: '27', tone: 'green' }],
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
        'Every coin, its depth, and what it is worth: 1 × 1 = 1, 4 × 2 = 8, 6 × 3 = 18. Together: [[pink|27]].',
      ],
      note: 'Answer for [1, [4, [6] ] ]: 27.',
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
            hint: 'Each coin times its depth. The deepest coin is worth the most.',
            marks: [{ row: 2, from: 2, tone: 'orange', style: 'ring' }],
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'btDepthSum is one box: it walks the items, adds number × depth for each coin, and opens each inner box one level deeper. Its return value is the box’s total.',
      ],
      note: 'The open boxes are the Go call stack: each call has its own sum.',
      scene: {
        kind: 'code',
        code: 'type NestedInteger struct {\n\tInteger bool\n\tVal     int\n\tList    []*NestedInteger\n}\n\nfunc depthSum(list []*NestedInteger) int {\n\treturn btDepthSum(list, 1)\n}\n\nfunc btDepthSum(list []*NestedInteger, depth int) int {\n\tsum := 0\n\tfor _, item := range list {\n\t\tif item.Integer {\n\t\t\tsum += item.Val * depth\n\t\t} else {\n\t\t\tsum += btDepthSum(item.List, depth+1)\n\t\t}\n\t}\n\treturn sum\n}\n',
        notes: [
          {
            match: 'type NestedInteger struct {',
            note: 'a coin (Integer) or a box (List)',
            tone: 'teal',
            role: 'setup',
            why: 'One item type for both: if Integer is true it is a coin with Val, else a box holding List.',
          },
          {
            match: 'return btDepthSum(list, 1)',
            note: 'the big box is depth 1',
            tone: 'blue',
            role: 'recurse',
            why: 'Depth counts boxes from the outside, so coins in the big box are worth their number × 1.',
          },
          {
            match: 'sum := 0',
            note: 'this box’s own total',
            tone: 'orange',
            role: 'setup',
            why: 'Each box keeps its own total; when it is done, it hands that total up to the box holding it.',
          },
          {
            match: 'for _, item := range list {',
            note: 'look at each item in order',
            tone: 'purple',
            role: 'loop',
            why: 'A box may hold coins and boxes mixed, so each item is checked one by one.',
          },
          {
            match: 'if item.Integer {',
            note: 'is it a coin?',
            tone: 'yellow',
            role: 'branch',
            why: 'Coins are added right away; boxes must be opened first, one level deeper.',
          },
          {
            match: 'sum += item.Val * depth',
            note: 'coin: number × depth',
            tone: 'yellow',
            role: 'update',
            why: 'This is what plain adding forgot: 4 sits 2 boxes deep, so it adds 8, not 4.',
          },
          {
            match: 'sum += btDepthSum(item.List, depth+1)',
            note: 'box: open it one level deeper',
            tone: 'orange',
            role: 'recurse',
            why: 'The inner box runs the same steps with depth + 1 and hands back its total: the box holding 4 gives 26.',
          },
          {
            match: 'return sum',
            note: 'hand the total up',
            tone: 'green',
            role: 'result',
            why: 'The tiny box hands up 18, the middle box 26, and the big box 27: the answer.',
          },
        ],
        cost: {
          time: 'every item is looked at once → O(N) for N items',
          space: 'O(D) call stack for the deepest box depth D',
        },
      },
    },
  ],
};

export default spec;
