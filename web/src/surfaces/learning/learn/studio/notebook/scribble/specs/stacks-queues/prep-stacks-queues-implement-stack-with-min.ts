import type { ArrayScene, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: push(5) push(3) push(7) min() push(2) min() pop() min() pop() pop() min()
 * → 3, 2, 2, 3, 7, 3, 5.
 * Instrumented catalog solution, stack bottom → top as (val, min):
 *   push(5) [(5,5)]
 *   push(3) [(5,5) (3,3)]
 *   push(7) [(5,5) (3,3) (7,3)]
 *   min() → 3
 *   push(2) [(5,5) (3,3) (7,3) (2,2)]
 *   min() → 2
 *   pop() → 2   [(5,5) (3,3) (7,3)]
 *   min() → 3
 *   pop() → 7   [(5,5) (3,3)]
 *   pop() → 3   [(5,5)]
 *   min() → 5
 * The array rows draw the stack lying down: bottom on the left, top on the right.
 */

const _ = '';

const pileRows: ArrayScene['rows'] = [
  { label: 'pancake', values: [_, _, _, _] },
  { label: 'note', values: [_, _, _, _] },
];

const top = (at: number): NonNullable<ArrayScene['frames'][number]['pointers']> => [
  { row: 1, at, label: 'top', tone: 'purple' },
];

const nodes: GraphScene = {
  kind: 'graph',
  headline: 'Each node points to the one below',
  directed: true,
  nodes: [
    { id: 'top', x: 12, y: 10 },
    { id: '2:2', x: 60, y: 10 },
    { id: '7:3', x: 60, y: 34 },
    { id: '3:3', x: 60, y: 58 },
    { id: '5:5', x: 60, y: 82 },
  ],
  edges: [
    { from: 'top', to: '2:2', hidden: true },
    { from: 'top', to: '7:3' },
    { from: '2:2', to: '7:3' },
    { from: '7:3', to: '3:3' },
    { from: '3:3', to: '5:5' },
  ],
  frames: [
    {
      hint: 'Three nodes, each written value:note. top points at 7:3; each node points down.',
      hide: ['2:2'],
      nodes: { '7:3': 'current' },
      edges: [
        { from: 'top', to: '7:3', tone: 'purple', style: 'bold' },
        { from: '7:3', to: '3:3', tone: 'ink' },
        { from: '3:3', to: '5:5', tone: 'ink' },
      ],
      board: [{ label: 'min()', value: 'top note = 3', tone: 'pink' }],
    },
    {
      hint: 'push(2): a new node 2:2 points at the old top. top moves up to it.',
      nodes: { '2:2': 'current' },
      edges: [
        { from: 'top', to: '7:3', tone: 'red', style: 'cross' },
        { from: 'top', to: '2:2', tone: 'purple', style: 'bold' },
        { from: '2:2', to: '7:3', tone: 'green' },
        { from: '7:3', to: '3:3', tone: 'ink' },
        { from: '3:3', to: '5:5', tone: 'ink' },
      ],
      board: [
        { label: 'call', value: 'push(2)', tone: 'green' },
        { label: 'note', value: 'min(2, 3) = 2', tone: 'pink' },
      ],
    },
    {
      hint: 'pop(): top just steps back to 7:3. Its note, 3, is still true — nothing to fix.',
      hide: ['2:2'],
      nodes: { '7:3': 'current' },
      edges: [
        { from: 'top', to: '7:3', tone: 'purple', style: 'bold' },
        { from: '7:3', to: '3:3', tone: 'ink' },
        { from: '3:3', to: '5:5', tone: 'ink' },
      ],
      board: [
        { label: 'call', value: 'pop()', tone: 'blue' },
        { label: 'gives', value: '2', tone: 'pink' },
        { label: 'min()', value: '3', tone: 'pink' },
      ],
      say: { text: 'notes only look down, so popping never breaks them', tone: 'green' },
    },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-implement-stack-with-min',
  title: 'How Stack with Min works',
  kicker: 'A pancake tower where every pancake remembers the smallest one under it',
  steps: [
    {
      id: 'story',
      label: 'The pancake tower',
      title: 'What is the smallest pancake?',
      tone: 'teal',
      body: [
        'A chef stacks pancakes on a plate, each with its size written on it. New pancakes go on **top**, and you can only take from the top.',
        'Every now and then someone asks: [[pink|what is the smallest pancake in the tower?]] The answer must be instant, even for a tall tower.',
      ],
      note: 'Three buttons: push(size), pop() and min(). An empty plate answers 0.',
      scene: {
        kind: 'story',
        headline: 'Push, pop, and ask for the smallest',
        props: [
          { icon: 'person', label: 'Chef', sub: 'push and pop', tone: 'orange' },
          { icon: 'plates', label: 'Pancake tower', sub: 'top only', tone: 'blue' },
          { icon: 'magnifier', label: 'min()', sub: 'smallest in tower', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'stack', tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Last on, first off: a stack.',
      },
    },
    {
      id: 'ideas',
      label: 'Obvious ideas',
      title: 'Look at every pancake, or remember one?',
      tone: 'pink',
      body: [
        'Idea 1: on every min(), look at every pancake. Correct, but slow for a tall tower.',
        'Idea 2: remember one smallest number. But pop the smallest pancake off, and who is smallest now? Back to looking at all of them.',
        'Idea 3: give **every** pancake a [[green|sticky note]] with the smallest size from it down to the plate.',
      ],
      note: 'A note only depends on pancakes below it — and those never change while it sits there.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to answer min()',
        cards: [
          {
            title: 'Look at all',
            lines: ['check every', 'pancake each time', 'tall tower → slow'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'One number',
            lines: ['remember the min', 'pop it → lost', 'look at all again'],
            value: 'broken',
            tone: 'orange',
            icon: 'plates',
          },
          {
            title: 'A note each',
            lines: ['each pancake has', 'the min from it', 'down to the plate'],
            value: 'instant',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'the-note',
      label: 'Writing the note',
      title: 'The note: me or the note below',
      tone: 'blue',
      body: [
        'When a pancake is pushed, its note is the smaller of **its own size** and [[blue|the note on the pancake below]]. The note below already knows everything further down.',
        'So min() just reads the top pancake’s note.',
      ],
      note: 'The tower is drawn lying on its side: plate on the left, top on the right.',
      scene: {
        kind: 'array',
        headline: 'note = min(my size, note below)',
        showIndex: false,
        rows: [
          { label: 'pancake', values: [5, 3, _] },
          { label: 'note', values: [5, 3, _] },
        ],
        frames: [
          {
            hint: '5 is first: nothing below, so its note is 5. Then 3: min(3, 5) = 3.',
            pointers: [{ row: 1, at: 1, label: 'top', tone: 'purple' }],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'fill' },
              { row: 1, from: 1, tone: 'blue', style: 'ring' },
            ],
            hops: [{ row: 1, from: 0, to: 1, tone: 'blue', label: 'min(3, 5)' }],
            board: [{ label: 'note on 3', value: 'min(3, 5) = 3', tone: 'blue' }],
          },
          {
            hint: '7 goes on: min(7, 3) = 3. A big pancake copies the smaller note below it.',
            values: [
              [5, 3, 7],
              [5, 3, 3],
            ],
            pointers: [{ row: 1, at: 2, label: 'top', tone: 'purple' }],
            marks: [{ row: 1, from: 2, tone: 'blue', style: 'ring' }],
            hops: [{ row: 1, from: 1, to: 2, tone: 'blue', label: 'min(7, 3)' }],
            board: [{ label: 'note on 7', value: 'min(7, 3) = 3', tone: 'blue' }],
            say: { text: 'min() = the top note = 3', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Press the buttons',
      title: 'Eleven button presses',
      tone: 'green',
      body: [
        'Top row: the pancakes. Bottom row: each pancake’s [[blue|note]]. The [[purple|top]] arrow marks the top of the tower.',
        'A crossed-out number is a pancake that was just popped off.',
      ],
      note: 'Each push writes one note. Each pop and min reads only the top.',
      scene: {
        kind: 'array',
        headline: 'Plate on the left, top on the right',
        showIndex: false,
        rows: pileRows,
        frames: [
          {
            hint: 'push(5): the first pancake. Nothing below it, so its note is 5.',
            values: [
              [5, _, _, _],
              [5, _, _, _],
            ],
            pointers: top(0),
            board: [
              { label: 'call', value: 'push(5)', tone: 'green' },
              { label: 'note', value: '5', tone: 'blue' },
            ],
          },
          {
            hint: 'push(3): 3 is smaller than the note below (5), so its note is 3.',
            values: [
              [5, 3, _, _],
              [5, 3, _, _],
            ],
            pointers: top(1),
            board: [
              { label: 'call', value: 'push(3)', tone: 'green' },
              { label: 'note', value: 'min(3, 5) = 3', tone: 'blue' },
            ],
          },
          {
            hint: 'push(7): the note below (3) is smaller, so 7 gets the note 3.',
            values: [
              [5, 3, 7, _],
              [5, 3, 3, _],
            ],
            pointers: top(2),
            board: [
              { label: 'call', value: 'push(7)', tone: 'green' },
              { label: 'note', value: 'min(7, 3) = 3', tone: 'blue' },
            ],
          },
          {
            hint: 'min(): read the top note. 3.',
            pointers: top(2),
            marks: [{ row: 1, from: 2, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'min()', tone: 'blue' },
              { label: 'gives', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'push(2): a new smallest! min(2, 3) = 2.',
            values: [
              [5, 3, 7, 2],
              [5, 3, 3, 2],
            ],
            pointers: top(3),
            board: [
              { label: 'call', value: 'push(2)', tone: 'green' },
              { label: 'note', value: 'min(2, 3) = 2', tone: 'blue' },
            ],
          },
          {
            hint: 'min(): the top note is 2.',
            pointers: top(3),
            marks: [{ row: 1, from: 3, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'min()', tone: 'blue' },
              { label: 'gives', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'pop(): the 2 comes off, note and all. Answer 2.',
            values: [
              [5, 3, 7, _],
              [5, 3, 3, _],
            ],
            pointers: top(2),
            board: [
              { label: 'call', value: 'pop()', tone: 'blue' },
              { label: 'gives', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'min(): the top note is 3 again — it was waiting under the 2 all along.',
            pointers: top(2),
            marks: [{ row: 1, from: 2, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'min()', tone: 'blue' },
              { label: 'gives', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'pop(): the 7 comes off. Answer 7.',
            values: [
              [5, 3, _, _],
              [5, 3, _, _],
            ],
            pointers: top(1),
            board: [
              { label: 'call', value: 'pop()', tone: 'blue' },
              { label: 'gives', value: '7', tone: 'pink' },
            ],
          },
          {
            hint: 'pop(): the 3 comes off. Answer 3. Only the 5 is left.',
            values: [
              [5, _, _, _],
              [5, _, _, _],
            ],
            pointers: top(0),
            board: [
              { label: 'call', value: 'pop()', tone: 'blue' },
              { label: 'gives', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'min(): the top note is 5. The 3 is gone, and the note knew it.',
            pointers: top(0),
            marks: [{ row: 1, from: 0, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'min()', tone: 'blue' },
              { label: 'gives', value: '5', tone: 'pink' },
            ],
            say: { text: 'answers: 3, 2, 2, 3, 7, 3, 5', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'nodes',
      label: 'Nodes in Go',
      title: 'Each pancake is a little node',
      tone: 'purple',
      body: [
        'In the Go code each pancake is a **node** holding its value, its note (min) and a link to the node below. The stack only remembers [[purple|top]].',
        'Push makes a new node pointing at the old top. Pop just moves top one node down.',
      ],
      note: 'Node names here are value:note, so 7:3 is the pancake 7 with the note 3.',
      scene: nodes,
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What the buttons said',
      tone: 'pink',
      body: [
        'Seven calls gave answers: min 3, min 2, pop 2, min 3, pop 7, pop 3, min 5.',
        'Every min() was one look at the top note — never a walk down the tower.',
      ],
      note: 'Answers: 3, 2, 2, 3, 7, 3, 5.',
      scene: {
        kind: 'array',
        headline: 'Each call that answers',
        showIndex: false,
        rows: [
          { label: 'call', values: ['min', 'min', 'pop', 'min', 'pop', 'pop', 'min'] },
          { label: 'gives', values: [3, 2, 2, 3, 7, 3, 5] },
        ],
        frames: [
          {
            hint: 'Pink: min() answers, read off the top note. Blue: pancakes popped.',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 4, to: 5, tone: 'blue', style: 'fill' },
              { row: 1, from: 6, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'min()', value: '4 calls', tone: 'pink' },
              { label: 'pop()', value: '3 calls', tone: 'blue' },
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
        'minStackNode is one pancake: val, its note min, and next, the node below. MinStack keeps only top.',
      ],
      note: 'm starts as the new value and drops to the note below if that is smaller.',
      scene: {
        kind: 'code',
        code: 'type minStackNode struct {\n\tval  int\n\tmin  int\n\tnext *minStackNode\n}\n\ntype MinStack struct {\n\ttop *minStackNode\n}\n\nfunc (s *MinStack) Push(val int) {\n\tm := val\n\tif s.top != nil && s.top.min < m {\n\t\tm = s.top.min\n\t}\n\ts.top = &minStackNode{val: val, min: m, next: s.top}\n}\n\nfunc (s *MinStack) Pop() int {\n\tif s.top == nil {\n\t\treturn 0\n\t}\n\tv := s.top.val\n\ts.top = s.top.next\n\treturn v\n}\n\nfunc (s *MinStack) Min() int {\n\tif s.top == nil {\n\t\treturn 0\n\t}\n\treturn s.top.min\n}\n\nfunc implementStackWithMin() *MinStack {\n\treturn &MinStack{}\n}\n',
        notes: [
          {
            match: 'min  int',
            note: 'the sticky note',
            tone: 'blue',
            role: 'setup',
            why: 'Smallest size from this pancake down to the plate.',
          },
          {
            match: 'next *minStackNode',
            note: 'link to the pancake below',
            tone: 'purple',
            role: 'setup',
            why: 'Each node points down, so popping just follows the link.',
          },
          {
            match: 'top *minStackNode',
            note: 'the stack only knows its top',
            tone: 'purple',
            role: 'setup',
            why: 'Push and pop only ever touch the top.',
          },
          {
            match: 'm := val',
            note: 'start with my own size',
            tone: 'blue',
            role: 'setup',
            why: 'The note is my size unless something below is smaller.',
          },
          {
            match: 'if s.top != nil && s.top.min < m',
            note: 'note below smaller? copy it',
            tone: 'blue',
            role: 'compare',
            why: 'The note below already knows everything further down — push(7) copies 3.',
          },
          {
            match: 'm = s.top.min',
            note: 'take the note below',
            tone: 'blue',
            role: 'update',
            why: "So 7's note says 3.",
          },
          {
            match: 's.top = &minStackNode{val: val, min: m, next: s.top}',
            note: 'new node on top, pointing down',
            tone: 'green',
            role: 'push',
            why: 'The new pancake links to the old top and becomes the top.',
          },
          {
            match: 'if s.top == nil',
            note: 'an empty plate?',
            tone: 'red',
            role: 'guard',
            why: 'Nothing to pop.',
          },
          {
            match: 'return 0',
            note: 'empty plate answers 0',
            tone: 'red',
            role: 'result',
            why: 'A safe answer instead of crashing.',
          },
          {
            match: 'v := s.top.val',
            note: "the top pancake's size",
            tone: 'orange',
            role: 'lookup',
            why: 'Saved before the top moves away.',
          },
          {
            match: 's.top = s.top.next',
            note: 'pop: top steps one node down',
            tone: 'orange',
            role: 'pop',
            why: "Notes only look down, so the new top's note is still true — nothing to fix.",
          },
          {
            match: 'return v',
            note: 'hand back the popped size',
            tone: 'orange',
            role: 'result',
            why: 'pop() answers 2, 7, then 3.',
          },
          {
            match: 'if s.top == nil',
            note: 'an empty plate?',
            tone: 'red',
            role: 'guard',
            why: 'No pancakes means no smallest one.',
          },
          {
            match: 'return 0',
            note: 'no min: answer 0',
            tone: 'red',
            role: 'result',
            why: 'Same safe answer as an empty pop.',
          },
          {
            match: 'return s.top.min',
            note: 'min = the top note',
            tone: 'pink',
            role: 'result',
            why: 'One look, never a walk: 3, 2, 3, 5.',
          },
          {
            match: 'return &MinStack{}',
            note: 'an empty plate',
            tone: 'teal',
            role: 'result',
            why: 'top starts as nil.',
          },
        ],
        cost: {
          time: 'push, pop and min each do a few steps → O(1)',
          space: 'one extra note per pancake → O(n)',
        },
      },
    },
  ],
};

export default spec;
