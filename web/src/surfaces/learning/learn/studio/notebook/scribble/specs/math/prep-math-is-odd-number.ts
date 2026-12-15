import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 13 → true, n = 10 → false, n = -3 → true.
 * Trace from the catalog Go solution (and a Go run of the % idea):
 *   13 = 1101:  13 & 1 = 1 → true      (13 % 2 = 1)
 *   10 = 1010:  10 & 1 = 0 → false     (10 % 2 = 0)
 *   -3 = ...11111101 (two's complement): -3 & 1 = 1 → true
 *       but in Go -3 % 2 = -1, so "n % 2 == 1" would say false.
 * Go's & binds tighter than ==, so n&1 == 1 means (n&1) == 1.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-is-odd-number',
  title: 'How Is Odd Number works',
  kicker: 'Deal cards in pairs, peek at one lamp, and dodge a negative-number trap',
  steps: [
    {
      id: 'story',
      label: 'Deal in pairs',
      title: 'Is one card left over?',
      tone: 'teal',
      body: [
        'Two friends share a pile of [[teal|13]] cards: one for you, one for me, again and again.',
        'If one card is left over at the end, the pile was **odd**. If nothing is left, it was **even**. Can we tell without dealing the whole pile?',
      ],
      note: 'n can also be negative, like −3. Odd and even still make sense there.',
      scene: {
        kind: 'story',
        headline: 'Odd pile or even pile?',
        props: [
          { icon: 'cards', label: 'A pile of 13', sub: 'n = 13', tone: 'teal', badge: '13' },
          { icon: 'person', label: 'Deal in pairs', sub: 'one each', tone: 'blue' },
          { icon: 'magnifier', label: 'One left over?', sub: 'odd: true', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Answer true if n is odd, false if it is even.',
      },
    },
    {
      id: 'remainder',
      label: 'n % 2 == 1?',
      title: 'The remainder idea has a trap',
      tone: 'red',
      body: [
        'The obvious test: the remainder after dividing by 2, n % 2. For 13 it is 1, so odd. Good.',
        'But in Go, a negative number keeps its minus sign: [[red|−3 % 2 = −1]], not 1. So "n % 2 == 1" calls −3 even. Wrong! The lowest binary lamp has [[green|no such trap]].',
      ],
      note: 'n % 2 != 0 would also work. The bit test is the one the code uses.',
      scene: {
        kind: 'cards',
        headline: 'Testing n = −3',
        cards: [
          {
            title: 'n % 2 == 1',
            lines: ['13 % 2 = 1 → odd ✓', '−3 % 2 = −1 in Go', '−1 ≠ 1 → "even" ✗'],
            value: 'wrong',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'n & 1 == 1',
            lines: ['13 & 1 = 1 → odd ✓', '−3 & 1 = 1', '→ odd ✓'],
            value: 'right',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'places',
      label: 'Only the 1s lamp',
      title: 'Every lamp but the last is even',
      tone: 'purple',
      body: [
        'In binary, 13 = 8 + 4 + 1: lamps for the 8s, 4s, 2s and 1s. The 8s, 4s and 2s are all [[blue|even]] heaps: they always deal out in perfect pairs.',
        'So only the [[orange|1s lamp]] can leave a card over. Lit → odd. Off → even.',
      ],
      scene: {
        kind: 'array',
        headline: '13 = 8 + 4 + 1',
        showIndex: false,
        rows: [
          { label: 'place', values: [8, 4, 2, 1] },
          { label: '13', values: [1, 1, 0, 1] },
        ],
        frames: [
          {
            hint: '13 in binary is 1101: the 8s, 4s and 1s lamps are lit.',
            board: [{ label: 'n', value: '13 = 8 + 4 + 1' }],
          },
          {
            hint: '8s, 4s, 2s places: 8 and 4 are even, they split into pairs exactly.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: '8 + 4', value: '12, even', tone: 'blue' }],
          },
          {
            hint: 'The 1s lamp is lit: that is the one card left over. 13 is odd.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 0, from: 3, tone: 'orange', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: '8 + 4', value: '12, even', tone: 'blue' },
              { label: '1s lamp', value: 'lit → odd', tone: 'orange' },
            ],
            say: { text: 'only the last lamp decides', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'mask',
      label: 'n & 1',
      title: 'n & 1 keeps only the last lamp',
      tone: 'orange',
      body: [
        '1 in binary is **0001**. AND (**&**) keeps a lamp lit only where **both** rows are lit, so n & 1 switches off every lamp except the 1s lamp.',
        'The result is 1 for odd numbers and 0 for even ones.',
      ],
      note: 'This looks at a single bit, so it costs the same for 13 or for 13 billion.',
      scene: {
        kind: 'array',
        headline: 'n & 1, place by place',
        showIndex: false,
        rows: [
          { label: 'n', values: [1, 1, 0, 1] },
          { label: '1', values: [0, 0, 0, 1] },
          { label: 'n & 1', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Line 13 (1101) up over the mask 1 (0001).',
            marks: [{ row: 1, from: 3, tone: 'orange', style: 'fill' }],
            board: [{ label: 'n', value: '13', tone: 'teal' }],
          },
          {
            hint: '1101 & 0001 = 0001. Only the 1s lamp survives, and it is lit: 13 is odd.',
            values: [
              [1, 1, 0, 1],
              [0, 0, 0, 1],
              [0, 0, 0, 1],
            ],
            marks: [
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
              { row: 2, from: 0, to: 2, tone: 'faint', style: 'cross' },
              { row: 2, from: 3, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'n', value: '13', tone: 'teal' },
              { label: '13 & 1', value: '1', tone: 'green' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'Now n = 10 = 1010. 1010 & 0001 = 0000: the 1s lamp is off, so 10 is even.',
            fresh: true,
            values: [
              [1, 0, 1, 0],
              [0, 0, 0, 1],
              [0, 0, 0, 0],
            ],
            marks: [
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
              { row: 2, from: 0, to: 2, tone: 'faint', style: 'cross' },
              { row: 2, from: 3, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'n', value: '10', tone: 'teal' },
              { label: '10 & 1', value: '0', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'negative',
      label: 'Negative −3',
      title: 'Negative numbers keep the rule',
      tone: 'blue',
      body: [
        'A computer stores −3 as **…11111101** (two’s complement: flip the lamps of 3, then add 1). Its last lamp is lit.',
        '−3 & 1 = [[green|1]], so −3 is odd. That is right: −3 cards would still leave one over. No minus sign to trip on.',
      ],
      note: 'Go ints have 64 lamps; only the last 8 are drawn. All the hidden ones are lit too.',
      scene: {
        kind: 'array',
        headline: 'n = −3, last 8 lamps',
        showIndex: false,
        rows: [
          { label: 'n = −3', values: [1, 1, 1, 1, 1, 1, 0, 1] },
          { label: '1', values: [0, 0, 0, 0, 0, 0, 0, 1] },
          { label: 'n & 1', values: ['', '', '', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: '−3 in binary ends …11111101. Its 1s lamp is lit.',
            marks: [{ row: 0, from: 7, tone: 'orange', style: 'ring' }],
            board: [{ label: '−3 % 2', value: '−1 in Go', tone: 'red' }],
          },
          {
            hint: 'AND with 1 switches off all lamps but the last: the result is 1. −3 is odd.',
            values: [
              [1, 1, 1, 1, 1, 1, 0, 1],
              [0, 0, 0, 0, 0, 0, 0, 1],
              [0, 0, 0, 0, 0, 0, 0, 1],
            ],
            marks: [
              { row: 2, from: 0, to: 6, tone: 'faint', style: 'cross' },
              { row: 2, from: 7, tone: 'green', style: 'done' },
            ],
            board: [
              { label: '−3 & 1', value: '1', tone: 'green' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
            say: { text: 'the bit test never sees the minus sign', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the last lamp',
      tone: 'pink',
      body: [
        'n & 1 is 1 for [[green|13]] and [[green|−3]], so both are odd. It is 0 for [[red|10]], so 10 is even.',
      ],
      scene: {
        kind: 'array',
        headline: 'n & 1 == 1?',
        showIndex: false,
        rows: [
          { label: 'n', values: [13, 10, -3] },
          { label: 'n & 1', values: [1, 0, 1] },
          { label: 'odd?', values: ['yes', 'no', 'yes'] },
        ],
        frames: [
          {
            hint: '13 → 1, odd. 10 → 0, even. −3 → 1, odd.',
            marks: [
              { row: 2, from: 0, tone: 'green', style: 'done' },
              { row: 2, from: 1, tone: 'red', style: 'cross' },
              { row: 2, from: 2, tone: 'green', style: 'done' },
            ],
            board: [
              { label: '13', value: 'true', tone: 'green' },
              { label: '10', value: 'false', tone: 'red' },
              { label: '−3', value: 'true', tone: 'green' },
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
      body: ['One line: AND with 1 keeps only the 1s lamp, then check whether it is lit.'],
      note: 'In Go, & binds tighter than ==, so n&1 == 1 reads as (n & 1) == 1.',
      scene: {
        kind: 'code',
        code: 'func isOddNumber(n int) bool {\n\treturn n&1 == 1\n}\n',
        notes: [
          {
            match: 'func isOddNumber',
            note: 'one card left over?',
            tone: 'teal',
            role: 'setup',
            why: 'The question is yes or no about the pile, so the function hands back a bool.',
          },
          {
            match: 'return n&1 == 1',
            note: 'keep the 1s lamp: lit means odd',
            tone: 'orange',
            role: 'result',
            why: 'Only the 1s lamp can leave a card over, and unlike n % 2 it is 1 for −3 too, so negatives are judged right.',
          },
        ],
        cost: {
          time: 'one AND, one compare → O(1)',
          space: 'nothing extra → O(1)',
        },
      },
    },
  ],
};

export default spec;
