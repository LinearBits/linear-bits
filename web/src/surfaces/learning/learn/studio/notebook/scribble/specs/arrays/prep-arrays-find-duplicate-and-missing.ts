import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: nums = [3, 1, 3, 4, 6, 5] (n = 6) → 3 is doubled, 2 is missing → (3, 2). */

const shirts = [3, 1, 3, 4, 6, 5];
const oneToSix = [1, 2, 3, 4, 5, 6];

const rows: ArrayScene['rows'] = [
  { label: '1 to 6', values: oneToSix },
  { label: 'shirts', values: shirts },
];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-find-duplicate-and-missing',
  title: 'How Find duplicate and missing works',
  kicker: 'Six team shirts, one number printed twice, and a row of lamps',
  steps: [
    {
      id: 'story',
      label: 'The shirt glitch',
      title: 'One number twice, one never',
      tone: 'teal',
      body: [
        'Your team ordered [[teal|six shirts]] numbered 1 to 6. The printer glitched: one number came out on **two** shirts, and another number never got printed at all.',
        'The box holds shirts 3, 1, 3, 4, 6, 5. Which number is [[orange|doubled]], and which is [[blue|missing]]?',
      ],
      note: 'The catch: no tally sheet. You may only keep a few numbers in your head, however big the team.',
      scene: {
        kind: 'story',
        headline: 'One number twice, one number missing',
        props: [
          { icon: 'box', label: 'The delivery', sub: 'six shirts', tone: 'teal', badge: '6' },
          { icon: 'cards', label: 'Printed numbers', sub: '3 1 3 4 6 5', tone: 'orange' },
          { icon: 'magnifier', label: 'Find two', sub: 'double + missing', tone: 'blue' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'unpack', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Answer as (double, missing).',
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways',
      title: 'Sort, tally, or toggle?',
      tone: 'pink',
      body: [
        'Sorting works, but it is slower than one walk. A tally sheet (one box per number) is fast, but needs n extra boxes — a million shirts, a million boxes.',
        'The trick: a few [[yellow|lamps]] that we flip on and off, where matching numbers switch each other off.',
      ],
      note: 'We want a fast walk and almost no memory.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to catch the glitch',
        cards: [
          {
            title: 'Sort first',
            lines: ['1 3 3 4 5 6', 'spot 3 twice', 'and the gap at 2'],
            value: 'slower',
            tone: 'red',
            icon: 'shelf',
          },
          {
            title: 'Tally sheet',
            lines: ['a box per number', 'tick each shirt', 'n extra boxes'],
            value: 'n boxes',
            tone: 'orange',
            icon: 'book',
          },
          {
            title: 'Toggle lamps',
            lines: ['flip lamps on/off', 'twins switch off', 'no tally sheet'],
            value: 'tiny',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'lamps',
      label: 'Lamps that cancel',
      title: 'Lamps that cancel in pairs',
      tone: 'yellow',
      body: [
        'Write a number in binary as lamps: 5 = 4 + 1 lights the [[yellow|4s]] and [[yellow|1s]] lamps. To **toggle** a number in, flip each lamp it lights.',
        'Toggle the same number twice and its lamps flip back — even with other numbers in between. Coders call this toggle **XOR**, written ⊕.',
      ],
      note: 'a ⊕ a = 0, and the order never matters.',
      scene: {
        kind: 'grid',
        headline: 'Toggle in 3, then 5, then 3 again',
        rowLabels: ['lamp'],
        colLabels: ['4s', '2s', '1s'],
        cells: [[0, 0, 0]],
        frames: [
          {
            hint: 'All lamps off: the value is 0.',
            board: [{ label: 'value', value: '000 = 0', tone: 'yellow' }],
          },
          {
            hint: 'Toggle in 3 = 2 + 1: flip the 2s and 1s lamps → 011.',
            values: [[0, 1, 1]],
            marks: [{ r: 0, c: 1, c2: 2, tone: 'yellow', style: 'fill' }],
            board: [{ label: 'value', value: '011 = 3', tone: 'yellow' }],
          },
          {
            hint: 'Toggle in 5 = 4 + 1: flip the 4s and 1s lamps → 110.',
            values: [[1, 1, 0]],
            marks: [
              { r: 0, c: 0, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, tone: 'yellow', style: 'fill' },
            ],
            board: [{ label: 'value', value: '110 = 6', tone: 'yellow' }],
          },
          {
            hint: 'Toggle in 3 again: its lamps flip back. 101 = 5 — the 3 vanished!',
            values: [[1, 0, 1]],
            marks: [{ r: 0, c: 1, c2: 2, tone: 'yellow', style: 'fill' }],
            board: [{ label: 'value', value: '101 = 5', tone: 'yellow' }],
            say: { text: '3 ⊕ 5 ⊕ 3 = 5', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'toggle-one-to-six',
      label: 'Toggle 1 to 6',
      title: 'Toggle in every number 1 to 6',
      tone: 'teal',
      body: [
        'Start with all lamps off and toggle in every number that **should** be printed: 1, 2, 3, 4, 5, 6.',
        'The code calls the lamps [[yellow|xorAll]]. Watch them flicker.',
      ],
      note: 'The middle values look random — that is fine. Only the final lamps matter.',
      scene: {
        kind: 'array',
        headline: 'Toggle in what should be there',
        rows,
        showIndex: false,
        frames: [
          {
            hint: 'Toggle in 1: lamps 000 → 001.',
            pointers: [{ row: 0, at: 0, label: 'i', tone: 'teal' }],
            marks: [{ row: 0, from: 0, tone: 'teal', style: 'fill' }],
            board: [{ label: 'xorAll', value: '001 = 1', tone: 'yellow' }],
          },
          {
            hint: 'Toggle in 2: 001 → 011.',
            pointers: [{ row: 0, at: 1, label: 'i', tone: 'teal' }],
            marks: [{ row: 0, from: 0, to: 1, tone: 'teal', style: 'fill' }],
            board: [{ label: 'xorAll', value: '011 = 3', tone: 'yellow' }],
          },
          {
            hint: 'Toggle in 3 = 011: every lit lamp flips off → 000.',
            pointers: [{ row: 0, at: 2, label: 'i', tone: 'teal' }],
            marks: [{ row: 0, from: 0, to: 2, tone: 'teal', style: 'fill' }],
            board: [{ label: 'xorAll', value: '000 = 0', tone: 'yellow' }],
          },
          {
            hint: 'Toggle in 4: 000 → 100.',
            pointers: [{ row: 0, at: 3, label: 'i', tone: 'teal' }],
            marks: [{ row: 0, from: 0, to: 3, tone: 'teal', style: 'fill' }],
            board: [{ label: 'xorAll', value: '100 = 4', tone: 'yellow' }],
          },
          {
            hint: 'Toggle in 5 = 101: 100 → 001.',
            pointers: [{ row: 0, at: 4, label: 'i', tone: 'teal' }],
            marks: [{ row: 0, from: 0, to: 4, tone: 'teal', style: 'fill' }],
            board: [{ label: 'xorAll', value: '001 = 1', tone: 'yellow' }],
          },
          {
            hint: 'Toggle in 6 = 110: 001 → 111. All of 1 to 6 is in.',
            pointers: [{ row: 0, at: 5, label: 'i', tone: 'teal' }],
            marks: [{ row: 0, from: 0, to: 5, tone: 'teal', style: 'fill' }],
            board: [{ label: 'xorAll', value: '111 = 7', tone: 'yellow' }],
          },
        ],
      },
    },
    {
      id: 'toggle-shirts',
      label: 'Toggle the shirts',
      title: 'Now toggle in every shirt',
      tone: 'green',
      body: [
        'Keep the same lamps and toggle in every shirt in the box. Each shirt switches off its twin from the 1-to-6 row.',
        'Only two numbers end up with no partner: the [[orange|extra copy]] of the double, and the [[blue|missing]] number that was never printed.',
      ],
      note: 'Leftover lamps = double ⊕ missing.',
      scene: {
        kind: 'array',
        headline: 'Twins switch each other off',
        rows,
        showIndex: false,
        frames: [
          {
            hint: 'Shirt 3: 111 → 100. It switches off the 3 from the top row.',
            links: [{ from: [1, 0], to: [0, 2], tone: 'green', label: 'cancel' }],
            pointers: [{ row: 1, at: 0, label: 'v', tone: 'green' }],
            marks: [
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'xorAll', value: '100 = 4', tone: 'yellow' }],
          },
          {
            hint: 'Shirt 1: 100 → 101. The two 1s cancel.',
            links: [{ from: [1, 1], to: [0, 0], tone: 'green', label: 'cancel' }],
            pointers: [{ row: 1, at: 1, label: 'v', tone: 'green' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'xorAll', value: '101 = 5', tone: 'yellow' }],
          },
          {
            hint: 'Shirt 3 again: 101 → 110. Its twin is already used up — no partner!',
            pointers: [{ row: 1, at: 2, label: 'v', tone: 'green' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'xorAll', value: '110 = 6', tone: 'yellow' }],
          },
          {
            hint: 'Shirt 4: 110 → 010. The 4s cancel.',
            links: [{ from: [1, 3], to: [0, 3], tone: 'green', label: 'cancel' }],
            pointers: [{ row: 1, at: 3, label: 'v', tone: 'green' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, to: 3, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 3, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'xorAll', value: '010 = 2', tone: 'yellow' }],
          },
          {
            hint: 'Shirt 6: 010 → 100. The 6s cancel.',
            links: [{ from: [1, 4], to: [0, 5], tone: 'green', label: 'cancel' }],
            pointers: [{ row: 1, at: 4, label: 'v', tone: 'green' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, to: 3, tone: 'faint', style: 'cross' },
              { row: 0, from: 5, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 3, to: 4, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'xorAll', value: '100 = 4', tone: 'yellow' }],
          },
          {
            hint: 'Shirt 5: 100 → 001. The 5s cancel. Lamps left on: 001.',
            links: [{ from: [1, 5], to: [0, 4], tone: 'green', label: 'cancel' }],
            pointers: [{ row: 1, at: 5, label: 'v', tone: 'green' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, to: 5, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 3, to: 5, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'xorAll', value: '001 = 1', tone: 'yellow' }],
          },
          {
            hint: 'Two numbers never found a partner: the extra 3 and the lonely 2.',
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, to: 5, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 3, to: 5, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
              { row: 0, from: 1, tone: 'blue', style: 'ring' },
            ],
            board: [{ label: 'xorAll', value: '001 = 1', tone: 'yellow' }],
            say: { text: 'leftover 001 = 3 ⊕ 2', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'lowest-lamp',
      label: 'The lowest lamp',
      title: 'Where the two numbers differ',
      tone: 'purple',
      body: [
        'The lamps say 001. That is the double (3 = 011) toggled with the missing number (2 = 010) — so a lit lamp marks a place where those two numbers **disagree**.',
        'Grab the lowest lit lamp: [[purple|rightBit = 1]], the 1s lamp. Our two numbers disagree there: one has it on, one off. The 1s lamp is on for odd numbers, so here one is odd and one is even.',
      ],
      note: 'xorAll & −xorAll is a bit trick that keeps only the lowest lit lamp.',
      scene: {
        kind: 'grid',
        headline: '3 ⊕ 2 = 001',
        rowLabels: ['3', '2', '3⊕2'],
        colLabels: ['4s', '2s', '1s'],
        cells: [
          [0, 1, 1],
          [0, 1, 0],
          [0, 0, 1],
        ],
        frames: [
          {
            hint: 'The double 3 and the missing 2, toggled together, leave only the 1s lamp on.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'orange', style: 'fill' },
              { r: 1, c: 0, c2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 2, tone: 'yellow', style: 'fill' },
            ],
            board: [{ label: 'xorAll', value: '001 = 1', tone: 'yellow' }],
          },
          {
            hint: 'They differ in the 1s lamp: 3 has it on, 2 has it off. One odd, one even.',
            marks: [
              { r: 2, c: 2, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, r2: 2, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'rightBit', value: '001 = 1', tone: 'purple' }],
            say: { text: 'split everything into odd and even', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'buckets',
      label: 'Two buckets',
      title: 'Split into two buckets',
      tone: 'orange',
      body: [
        'Walk 1 to 6 and then the shirts again. Odd numbers get toggled into the [[orange|odd bucket x]], even ones into the [[blue|even bucket y]].',
        'Inside each bucket the twins cancel once more, and each bucket ends with exactly **one** lonely number.',
      ],
      note: 'The double lands in one bucket and the missing number in the other — they can never share.',
      scene: {
        kind: 'array',
        headline: 'Odd → bucket x, even → bucket y',
        rows,
        showIndex: false,
        frames: [
          {
            hint: '1 is odd: x = 0 ⊕ 1 = 1.',
            pointers: [{ row: 0, at: 0, label: 'i', tone: 'teal' }],
            marks: [{ row: 0, from: 0, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'odd x', value: '1', tone: 'orange' },
              { label: 'even y', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: '2 is even: y = 0 ⊕ 2 = 2.',
            pointers: [{ row: 0, at: 1, label: 'i', tone: 'teal' }],
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'fill' },
              { row: 0, from: 1, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'odd x', value: '1', tone: 'orange' },
              { label: 'even y', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: '3 is odd: x = 1 ⊕ 3 = 2.',
            pointers: [{ row: 0, at: 2, label: 'i', tone: 'teal' }],
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'fill' },
              { row: 0, from: 1, tone: 'blue', style: 'fill' },
              { row: 0, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'odd x', value: '2', tone: 'orange' },
              { label: 'even y', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: '4 is even: y = 2 ⊕ 4 = 6.',
            pointers: [{ row: 0, at: 3, label: 'i', tone: 'teal' }],
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'fill' },
              { row: 0, from: 1, tone: 'blue', style: 'fill' },
              { row: 0, from: 2, tone: 'orange', style: 'fill' },
              { row: 0, from: 3, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'odd x', value: '2', tone: 'orange' },
              { label: 'even y', value: '6', tone: 'blue' },
            ],
          },
          {
            hint: '5 is odd: x = 2 ⊕ 5 = 7.',
            pointers: [{ row: 0, at: 4, label: 'i', tone: 'teal' }],
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'fill' },
              { row: 0, from: 1, tone: 'blue', style: 'fill' },
              { row: 0, from: 2, tone: 'orange', style: 'fill' },
              { row: 0, from: 3, tone: 'blue', style: 'fill' },
              { row: 0, from: 4, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'odd x', value: '7', tone: 'orange' },
              { label: 'even y', value: '6', tone: 'blue' },
            ],
          },
          {
            hint: '6 is even: y = 6 ⊕ 6 = 0. Now the shirts.',
            pointers: [{ row: 0, at: 5, label: 'i', tone: 'teal' }],
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'fill' },
              { row: 0, from: 1, tone: 'blue', style: 'fill' },
              { row: 0, from: 2, tone: 'orange', style: 'fill' },
              { row: 0, from: 3, tone: 'blue', style: 'fill' },
              { row: 0, from: 4, tone: 'orange', style: 'fill' },
              { row: 0, from: 5, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'odd x', value: '7', tone: 'orange' },
              { label: 'even y', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'Shirt 3 is odd: x = 7 ⊕ 3 = 4.',
            pointers: [{ row: 1, at: 0, label: 'v', tone: 'green' }],
            marks: [{ row: 1, from: 0, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'odd x', value: '4', tone: 'orange' },
              { label: 'even y', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'Shirt 1 is odd: x = 4 ⊕ 1 = 5.',
            pointers: [{ row: 1, at: 1, label: 'v', tone: 'green' }],
            marks: [{ row: 1, from: 0, to: 1, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'odd x', value: '5', tone: 'orange' },
              { label: 'even y', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'Shirt 3 is odd: x = 5 ⊕ 3 = 6.',
            pointers: [{ row: 1, at: 2, label: 'v', tone: 'green' }],
            marks: [{ row: 1, from: 0, to: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'odd x', value: '6', tone: 'orange' },
              { label: 'even y', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'Shirt 4 is even: y = 0 ⊕ 4 = 4.',
            pointers: [{ row: 1, at: 3, label: 'v', tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'orange', style: 'fill' },
              { row: 1, from: 3, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'odd x', value: '6', tone: 'orange' },
              { label: 'even y', value: '4', tone: 'blue' },
            ],
          },
          {
            hint: 'Shirt 6 is even: y = 4 ⊕ 6 = 2.',
            pointers: [{ row: 1, at: 4, label: 'v', tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'orange', style: 'fill' },
              { row: 1, from: 3, to: 4, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'odd x', value: '6', tone: 'orange' },
              { label: 'even y', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Shirt 5 is odd: x = 6 ⊕ 5 = 3. Both buckets are done.',
            pointers: [{ row: 1, at: 5, label: 'v', tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'orange', style: 'fill' },
              { row: 1, from: 3, to: 4, tone: 'blue', style: 'fill' },
              { row: 1, from: 5, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'odd x', value: '3', tone: 'orange' },
              { label: 'even y', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Odd bucket: 1 3 5 | 3 1 3 5 → one 3 left. Even: 2 4 6 | 4 6 → the 2.',
            marks: [
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
              { row: 0, from: 1, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'odd x', value: '3', tone: 'orange' },
              { label: 'even y', value: '2', tone: 'blue' },
            ],
            say: { text: 'x = 3 and y = 2 — but which is the double?', tone: 'ink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Which one is the double?',
      tone: 'pink',
      body: [
        'The buckets hold 3 and 2, but which is which? Look for x = 3 on the shirts. If it is printed somewhere, x is the [[orange|double]] and y is the [[blue|missing]] one.',
        'The very first shirt says 3. So the answer is [[pink|3 doubled, 2 missing]].',
      ],
      note: 'Answer: (3, 2). A few walks, three numbers of memory, no tally sheet.',
      scene: {
        kind: 'array',
        headline: 'Is x = 3 on a shirt?',
        rows: [{ label: 'shirts', values: shirts }],
        showIndex: false,
        frames: [
          {
            hint: 'The first shirt says 3 = x. Found it: 3 is the double, 2 is missing.',
            pointers: [{ at: 0, label: 'v', tone: 'green' }],
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 0, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'double', value: '3', tone: 'orange' },
              { label: 'missing', value: '2', tone: 'blue' },
            ],
            say: { text: 'return 3, 2', tone: 'pink' },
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
        'The lamps are just an int: Go’s ^ is the toggle (XOR). Every coloured line is something you already drew.',
      ],
      note: 'Each loop is one walk, and only three numbers are ever kept.',
      scene: {
        kind: 'code',
        code: 'func findDuplicateAndMissing(nums []int) (int, int) {\n\tn := len(nums)\n\txorAll := 0\n\tfor i := 1; i <= n; i++ {\n\t\txorAll ^= i\n\t}\n\tfor _, v := range nums {\n\t\txorAll ^= v\n\t}\n\trightBit := xorAll & -xorAll\n\tx, y := 0, 0\n\tfor i := 1; i <= n; i++ {\n\t\tif i&rightBit != 0 {\n\t\t\tx ^= i\n\t\t} else {\n\t\t\ty ^= i\n\t\t}\n\t}\n\tfor _, v := range nums {\n\t\tif v&rightBit != 0 {\n\t\t\tx ^= v\n\t\t} else {\n\t\t\ty ^= v\n\t\t}\n\t}\n\tfor _, v := range nums {\n\t\tif v == x {\n\t\t\treturn x, y\n\t\t}\n\t}\n\treturn y, x\n}\n',
        notes: [
          {
            match: 'n := len(nums)',
            note: 'six shirts, numbers 1 to 6',
            tone: 'teal',
            role: 'setup',
            why: 'The box should hold exactly 1 to n, so n tells us which numbers to expect.',
          },
          {
            match: 'xorAll := 0',
            note: 'all lamps off',
            tone: 'yellow',
            role: 'setup',
            why: 'Lamps start dark so only toggled numbers can light them.',
          },
          {
            match: 'for i := 1; i <= n; i++ {',
            note: 'every number that should be printed',
            tone: 'teal',
            role: 'loop',
            why: 'Toggling in 1 to 6 gives each shirt a partner to cancel against.',
          },
          {
            match: 'xorAll ^= i',
            note: 'toggle in every number 1 to n',
            tone: 'teal',
            role: 'update',
            why: 'XOR flips the lamps a number lights; the same number twice flips them back.',
          },
          {
            match: 'for _, v := range nums {',
            note: 'now every shirt in the box',
            tone: 'green',
            role: 'loop',
            why: 'Each shirt cancels its twin from 1 to 6 — only the double’s extra copy and the missing number survive.',
          },
          {
            match: 'xorAll ^= v',
            note: 'toggle in every shirt: twins switch off',
            tone: 'green',
            role: 'update',
            why: 'After this loop the lamps read 001: 3 toggled with 2, the two numbers we want.',
          },
          {
            match: 'rightBit := xorAll & -xorAll',
            note: 'keep only the lowest lit lamp',
            tone: 'purple',
            role: 'setup',
            why: 'A lit lamp is a place where the double and the missing number disagree — here the 1s lamp.',
          },
          {
            match: 'x, y := 0, 0',
            note: 'two empty buckets',
            tone: 'orange',
            role: 'setup',
            why: 'Each bucket will end up holding just one lonely number.',
          },
          {
            match: 'for i := 1; i <= n; i++ {',
            note: 'walk 1 to n once more',
            tone: 'orange',
            role: 'loop',
            why: 'Splitting the expected numbers by that lamp puts the double and the missing number in different buckets.',
          },
          {
            match: 'if i&rightBit != 0',
            note: 'split 1 to n into two buckets',
            tone: 'orange',
            role: 'branch',
            why: 'Odd numbers (1s lamp on) go to x, even ones to y.',
          },
          {
            match: 'x ^= i',
            note: 'into the odd bucket',
            tone: 'orange',
            role: 'update',
            why: 'Toggle it into x.',
          },
          {
            match: 'y ^= i',
            note: 'into the even bucket',
            tone: 'blue',
            role: 'update',
            why: 'Toggle it into y.',
          },
          {
            match: 'for _, v := range nums {',
            note: 'walk the shirts once more',
            tone: 'orange',
            role: 'loop',
            why: 'The same split for the shirts makes every twin cancel inside its own bucket.',
          },
          {
            match: 'if v&rightBit != 0',
            note: 'split the shirts the same way',
            tone: 'orange',
            role: 'branch',
            why: 'Same lamp, same rule: the two copies of a number always land in the same bucket.',
          },
          {
            match: 'x ^= v',
            note: 'shirt into the odd bucket',
            tone: 'orange',
            role: 'update',
            why: 'The odd bucket ends at 3.',
          },
          {
            match: 'y ^= v',
            note: 'shirt into the even bucket',
            tone: 'blue',
            role: 'update',
            why: 'The even bucket ends at 2.',
          },
          {
            match: 'for _, v := range nums {',
            note: 'look for x on the shirts',
            tone: 'pink',
            role: 'loop',
            why: 'The buckets give 3 and 2 but not which is which, so one more walk checks the shirts.',
          },
          {
            match: 'if v == x',
            note: 'x printed on a shirt? then x is the double',
            tone: 'pink',
            role: 'compare',
            why: 'The missing number is on no shirt, so if x shows up it must be the double — the first shirt is 3.',
          },
          {
            match: 'return x, y',
            note: 'x doubled, y missing',
            tone: 'pink',
            role: 'result',
            why: 'Found x on a shirt: answer (3, 2).',
          },
          {
            match: 'return y, x',
            note: 'otherwise y is the double',
            tone: 'pink',
            role: 'result',
            why: 'x was on no shirt, so x is the missing one and y the double.',
          },
        ],
        cost: {
          time: 'a few walks over n numbers → O(n)',
          space: 'three numbers: xorAll, x and y → O(1)',
        },
      },
    },
  ],
};

export default spec;
