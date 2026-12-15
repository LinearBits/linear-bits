import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: n = 6 stairs → 13 climbs (1, 2, 3, 5, 8, 13). */

const empty = '';

const stairs: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  showIndex: false,
  rows: [
    { label: 'stair', values: [1, 2, 3, 4, 5, 6] },
    { label: 'ways', values: [1, 2, empty, empty, empty, empty] },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'climbing-stairs',
  title: 'How Climbing Stairs works',
  kicker: 'Six stairs up to your room, and strides of one or two',
  steps: [
    {
      id: 'story',
      label: 'The staircase',
      title: 'Six stairs to your room',
      tone: 'teal',
      body: [
        'Your bedroom is up [[teal|6 stairs]]. Every stride climbs [[orange|1 stair]] or [[orange|2 stairs]] — you pick, every single time.',
        'How many **different climbs** get you to the top?',
      ],
      note: 'Order matters: 1 then 2 is a different climb from 2 then 1.',
      scene: {
        kind: 'story',
        headline: 'How many ways up 6 stairs?',
        props: [
          { icon: 'person', label: 'You', sub: 'at the bottom', tone: 'teal' },
          { icon: 'stairs', label: '6 stairs', sub: 'stride 1 or 2', tone: 'orange', badge: '6' },
          { icon: 'door', label: 'Your room', sub: 'at the top', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Count the climbs — no need to walk them all.',
      },
    },
    {
      id: 'tiny',
      label: 'Tiny staircases',
      title: 'Try tiny staircases first',
      tone: 'blue',
      body: [
        'With 1 stair there is only one climb. With 2 stairs you can go [[blue|1 + 1]] or take one big [[blue|2]].',
        'With 3 stairs: 1 + 1 + 1, 1 + 2, or 2 + 1. That is 3 climbs.',
      ],
      note: 'These two tiny answers — 1 and 2 — are exactly where the code starts.',
      scene: {
        kind: 'cards',
        headline: 'List the climbs on tiny staircases',
        cards: [
          { title: '1 stair', lines: ['1'], value: '1 way', tone: 'green' },
          { title: '2 stairs', lines: ['1+1', '2'], value: '2 ways', tone: 'blue' },
          { title: '3 stairs', lines: ['1+1+1', '1+2', '2+1'], value: '3 ways', tone: 'orange' },
        ],
        footer: '4 stairs already has 5 climbs. Six stairs has 13.',
      },
    },
    {
      id: 'too-many',
      label: 'Listing them all',
      title: 'Writing every climb down?',
      tone: 'pink',
      body: [
        'Listing climbs works for tiny staircases. But every extra stair adds a lot more climbs to list.',
        'A 45-stair tower has over [[pink|1.8 billion]] climbs. Nobody is writing those out.',
      ],
      note: 'Count them, don’t list them.',
      scene: {
        kind: 'growth',
        headline: 'Climbs as the staircase grows',
        rows: [
          { left: '6 stairs', right: '13 climbs' },
          { left: '20 stairs', right: '10,946 climbs' },
          { left: '30 stairs', right: '1,346,269 climbs' },
          { left: '45 stairs', right: '1,836,311,903' },
        ],
        mood: 'dizzy',
      },
    },
    {
      id: 'last-stride',
      label: 'The last stride',
      title: 'Think about the last stride',
      tone: 'orange',
      body: [
        'Every climb to stair 6 ends with one last stride. Either a small stride from [[blue|stair 5]], or a big stride from [[green|stair 4]].',
        'So the climbs to stair 6 = the climbs to stair 5 **+** the climbs to stair 4.',
      ],
      note: 'ways(stair) = ways(one below) + ways(two below)',
      scene: {
        ...stairs,
        headline: 'Stair 6 is reached from 5 or from 4',
        frames: [
          {
            hint: 'A 1-stride arrives from stair 5; a 2-stride arrives from stair 4.',
            values: [
              [1, 2, 3, 4, 5, 6],
              [empty, empty, empty, empty, empty, '?'],
            ],
            marks: [{ row: 1, from: 5, tone: 'orange', style: 'fill' }],
            hops: [
              { row: 1, from: 4, to: 5, tone: 'blue', label: '+1' },
              { row: 1, from: 3, to: 5, tone: 'green', label: '+2' },
            ],
            say: { text: 'ways(6) = ways(5) + ways(4)', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Climb and count',
      title: 'Count stair by stair',
      tone: 'green',
      body: [
        'Start from the two facts you already know: stair 1 has 1 climb, stair 2 has 2.',
        'Then every new stair adds the two numbers just below it: [[green|prev]] (two below) **+** [[blue|cur]] (one below).',
      ],
      note: 'Each stair uses numbers already written down — nothing is counted twice.',
      scene: {
        ...stairs,
        headline: 'Each stair = the two stairs below it',
        frames: [
          {
            hint: 'Starting facts: stair 1 has 1 climb, stair 2 has 2 climbs.',
            pointers: [
              { row: 1, at: 0, label: 'prev', tone: 'green' },
              { row: 1, at: 1, label: 'cur', tone: 'blue' },
            ],
            marks: [{ row: 1, from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'prev', value: '1', tone: 'green' },
              { label: 'cur', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Stair 3: 1 climb (via stair 1) + 2 climbs (via stair 2) = 3.',
            values: [
              [1, 2, 3, 4, 5, 6],
              [1, 2, 3, empty, empty, empty],
            ],
            pointers: [
              { row: 1, at: 0, label: 'prev', tone: 'green' },
              { row: 1, at: 1, label: 'cur', tone: 'blue' },
            ],
            marks: [{ row: 1, from: 2, tone: 'orange', style: 'fill' }],
            hops: [
              { row: 1, from: 0, to: 2, tone: 'green' },
              { row: 1, from: 1, to: 2, tone: 'blue' },
            ],
            board: [{ label: 'prev + cur', value: '1 + 2 = 3', tone: 'orange' }],
          },
          {
            hint: 'Slide up one stair. Stair 4: 2 + 3 = 5.',
            values: [
              [1, 2, 3, 4, 5, 6],
              [1, 2, 3, 5, empty, empty],
            ],
            pointers: [
              { row: 1, at: 1, label: 'prev', tone: 'green' },
              { row: 1, at: 2, label: 'cur', tone: 'blue' },
            ],
            marks: [{ row: 1, from: 3, tone: 'orange', style: 'fill' }],
            hops: [
              { row: 1, from: 1, to: 3, tone: 'green' },
              { row: 1, from: 2, to: 3, tone: 'blue' },
            ],
            board: [{ label: 'prev + cur', value: '2 + 3 = 5', tone: 'orange' }],
          },
          {
            hint: 'Stair 5: 3 + 5 = 8.',
            values: [
              [1, 2, 3, 4, 5, 6],
              [1, 2, 3, 5, 8, empty],
            ],
            pointers: [
              { row: 1, at: 2, label: 'prev', tone: 'green' },
              { row: 1, at: 3, label: 'cur', tone: 'blue' },
            ],
            marks: [{ row: 1, from: 4, tone: 'orange', style: 'fill' }],
            hops: [
              { row: 1, from: 2, to: 4, tone: 'green' },
              { row: 1, from: 3, to: 4, tone: 'blue' },
            ],
            board: [{ label: 'prev + cur', value: '3 + 5 = 8', tone: 'orange' }],
          },
          {
            hint: 'Stair 6, your room: 5 + 8 = 13 climbs!',
            values: [
              [1, 2, 3, 4, 5, 6],
              [1, 2, 3, 5, 8, 13],
            ],
            pointers: [
              { row: 1, at: 3, label: 'prev', tone: 'green' },
              { row: 1, at: 4, label: 'cur', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 5, tone: 'pink', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { row: 1, from: 3, to: 5, tone: 'green' },
              { row: 1, from: 4, to: 5, tone: 'blue' },
            ],
            board: [{ label: 'prev + cur', value: '5 + 8 = 13', tone: 'pink' }],
            say: { text: '13 different climbs reach your room', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'two-numbers',
      label: 'Two numbers is enough',
      title: 'Keep just two numbers',
      tone: 'purple',
      body: [
        'Look back at the drawing: each new stair only ever needed the [[purple|two numbers just below it]]. Older stairs are never looked at again.',
        'So the code keeps only two boxes, **prev** and **cur**, and slides them up the stairs.',
      ],
      note: 'prev, cur = cur, prev + cur — both change at the same moment.',
      scene: {
        kind: 'array',
        headline: 'Two boxes slide up the stairs',
        showIndex: false,
        rows: [{ values: [1, 2] }],
        frames: [
          {
            hint: 'Start on stairs 1 and 2: prev = 1, cur = 2.',
            pointers: [
              { at: 0, label: 'prev', tone: 'green' },
              { at: 1, label: 'cur', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 3: prev takes the old cur (2); cur becomes 1 + 2 = 3.',
            values: [[2, 3]],
            pointers: [
              { at: 0, label: 'prev', tone: 'green' },
              { at: 1, label: 'cur', tone: 'blue' },
            ],
            hops: [{ from: 1, to: 0, tone: 'purple', label: 'slides' }],
          },
          {
            hint: 'i = 4: prev = 3, cur = 2 + 3 = 5.',
            values: [[3, 5]],
            pointers: [
              { at: 0, label: 'prev', tone: 'green' },
              { at: 1, label: 'cur', tone: 'blue' },
            ],
            hops: [{ from: 1, to: 0, tone: 'purple', label: 'slides' }],
          },
          {
            hint: 'i = 5: prev = 5, cur = 3 + 5 = 8.',
            values: [[5, 8]],
            pointers: [
              { at: 0, label: 'prev', tone: 'green' },
              { at: 1, label: 'cur', tone: 'blue' },
            ],
            hops: [{ from: 1, to: 0, tone: 'purple', label: 'slides' }],
          },
          {
            hint: 'i = 6: prev = 8, cur = 5 + 8 = 13. The loop ends; cur is the answer.',
            values: [[8, 13]],
            pointers: [
              { at: 0, label: 'prev', tone: 'green' },
              { at: 1, label: 'cur', tone: 'blue' },
            ],
            hops: [{ from: 1, to: 0, tone: 'purple', label: 'slides' }],
            marks: [{ from: 1, tone: 'pink', style: 'ring' }],
            say: { text: 'return cur → 13', tone: 'pink' },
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
        'The top stair says [[pink|13]]. There are 13 different climbs up 6 stairs.',
        'The row 1, 2, 3, 5, 8, 13 is famous: the **Fibonacci numbers**, where each one is the sum of the two before it.',
      ],
      note: 'Answer: 13 climbs. One of them: 2 + 2 + 2.',
      scene: {
        ...stairs,
        headline: 'The ways row is the Fibonacci numbers',
        frames: [
          {
            hint: '1, 2, 3, 5, 8, 13 — from 3 on, each number is the two before it added up.',
            values: [
              [1, 2, 3, 4, 5, 6],
              [1, 2, 3, 5, 8, 13],
            ],
            marks: [
              { row: 1, from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 5, tone: 'pink', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '13', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: ['The whole staircase shrinks to two numbers sliding up, one addition per stair.'],
      note: 'A 45-stair tower takes 43 additions, not 1.8 billion listings.',
      scene: {
        kind: 'code',
        code: 'func climbStairs(n int) int {\n\tif n <= 2 {\n\t\treturn n\n\t}\n\tprev, cur := 1, 2\n\tfor i := 3; i <= n; i++ {\n\t\tprev, cur = cur, prev+cur\n\t}\n\treturn cur\n}\n',
        notes: [
          {
            match: 'if n <= 2',
            note: 'tiny stairs: 1 stair → 1 way, 2 → 2 ways',
            tone: 'green',
            role: 'guard',
            why: 'Stairs 1 and 2 are the two starting facts — the slide below needs both of them before it can add anything.',
          },
          {
            match: 'return n',
            note: 'so the count is just n',
            tone: 'green',
            role: 'result',
            why: 'For 1 or 2 stairs the number of climbs happens to equal n, so there is nothing to slide.',
          },
          {
            match: 'prev, cur := 1, 2',
            note: 'the starting facts for stairs 1 and 2',
            tone: 'green',
            role: 'setup',
            why: '[[green|prev]] is stair 1 (1 climb) and [[blue|cur]] is stair 2 (2 climbs) — the two numbers every later stair builds on.',
          },
          {
            match: 'for i := 3',
            note: 'climb from stair 3 up to stair n',
            tone: 'blue',
            role: 'loop',
            why: 'Each stair needs the two below it already counted, so we go up in order: 3, 4, 5, 6.',
          },
          {
            match: 'prev, cur = cur, prev+cur',
            note: 'slide up: new = two below + one below',
            tone: 'purple',
            role: 'update',
            why: 'The last stride comes from one or two stairs below, so the new count is their sum — then both boxes slide up one stair.',
          },
          {
            match: 'return cur',
            note: 'the top stair’s count',
            tone: 'pink',
            role: 'result',
            why: 'After the loop [[blue|cur]] sits on stair n — for 6 stairs that is [[pink|13]] climbs.',
          },
        ],
        cost: { time: 'one addition per stair → O(n)', space: 'just two numbers → O(1)' },
      },
    },
  ],
};

export default spec;
