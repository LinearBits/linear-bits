import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Examples: n = 8 → true, n = 12 → false (also n = 1 → true, n = 0 → false).
 * Run of the catalog solution, bits shown 4 wide:
 *   8:  n = 1000, n−1 = 0111, n & (n−1) = 0000 → n > 0 and 0 → true
 *   12: n = 1100, n−1 = 1011, n & (n−1) = 1000 (8) → false
 *   1:  n = 0001, n−1 = 0000, and = 0000 → true (2^0)
 *   0:  0 & −1 = 0, but n > 0 fails first → false
 * Binary of 1, 2, 4, 8, 16, 12 (5 wide): 00001 00010 00100 01000 10000 01100.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-power-two',
  title: 'How Power of two works',
  kicker: 'A doubling piggy bank, rows of light switches, and one clever minus one',
  steps: [
    {
      id: 'story',
      label: 'The doubling bank',
      title: 'Is this number a doubling number?',
      tone: 'teal',
      body: [
        'A magic piggy bank starts with 1 coin and **doubles** every night: 1, 2, 4, 8, 16, 32 … These are the powers of two.',
        'Someone shows you a number of coins. Could the bank ever hold exactly that many? Is [[green|8]] one? Is [[red|12]]?',
      ],
      note: '1 counts too: it is 2 to the power 0, the bank before any night has passed.',
      scene: {
        kind: 'story',
        headline: 'Is n one of 1, 2, 4, 8, 16 …?',
        props: [
          { icon: 'coin', label: 'Start', sub: '1 coin', tone: 'orange', badge: '1' },
          { icon: 'clock', label: 'Every night', sub: 'coins × 2', tone: 'blue' },
          { icon: 'magnifier', label: 'n coins', sub: '8? 12?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'double', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'ever n?', tone: 'faint', dashed: true },
        ],
        footer: 'Answer true or false.',
      },
    },
    {
      id: 'two-ways',
      label: 'Halve or one trick?',
      title: 'Halving works, but one trick is quicker',
      tone: 'pink',
      body: [
        'One way: keep halving n while it is even. You land on 1 only if n was a power of two. 12 → 6 → 3, odd but not 1: **no**.',
        'A big number can take dozens of halvings. A bit trick answers in [[green|one step]].',
      ],
      note: 'Both ways give the same answers. The trick is just shorter.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to test 12',
        cards: [
          {
            title: 'Keep halving',
            lines: ['12 → 6 → 3', '3 is odd, not 1', 'one step per halving'],
            value: 'many',
            tone: 'orange',
            icon: 'stairs',
          },
          {
            title: 'Bit trick',
            lines: ['n & (n − 1)', 'zero means yes', 'always one step'],
            value: 'one',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
        footer: 'To see the trick, write the numbers in binary.',
      },
    },
    {
      id: 'binary',
      label: 'Light switches',
      title: 'Powers of two have exactly one light on',
      tone: 'orange',
      body: [
        'Write numbers in binary, like a row of light switches worth 16, 8, 4, 2 and 1.',
        'Every power of two is [[green|one single switch]] on, with all the others off. 12 needs two switches, 8 and 4, so it is not a power of two.',
      ],
      note: 'So the question becomes: is exactly one switch on?',
      scene: {
        kind: 'grid',
        headline: 'Numbers as switches',
        rowLabels: ['1', '2', '4', '8', '16', '12'],
        colLabels: ['16', '8', '4', '2', '1'],
        cells: [
          [0, 0, 0, 0, 1],
          [0, 0, 0, 1, 0],
          [0, 0, 1, 0, 0],
          [0, 1, 0, 0, 0],
          [1, 0, 0, 0, 0],
          [0, 1, 1, 0, 0],
        ],
        frames: [
          {
            hint: 'Each row is a number; each 1 is a switch turned on.',
          },
          {
            hint: '1, 2, 4, 8, 16: one switch on each. 12: two switches on.',
            marks: [
              { r: 0, c: 4, tone: 'green', style: 'ring' },
              { r: 1, c: 3, tone: 'green', style: 'ring' },
              { r: 2, c: 2, tone: 'green', style: 'ring' },
              { r: 3, c: 1, tone: 'green', style: 'ring' },
              { r: 4, c: 0, tone: 'green', style: 'ring' },
              { r: 5, c: 1, c2: 2, tone: 'red', style: 'fill' },
            ],
            say: { text: '12 = 8 + 4: two lights, so no', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'minus-one',
      label: 'What minus 1 does',
      title: 'Minus one flips the lowest light',
      tone: 'purple',
      body: [
        'Take one away from a binary number. The [[purple|lowest switch that is on]] turns off, and every switch to its right turns on.',
        'For 8 = 1000, that leaves 0111 = 7. For 12 = 1100, the lowest on switch is the 4, so 12 − 1 = 1011 = 11.',
      ],
      note: 'It is like 1000 − 1 = 999 in normal numbers: the borrow ripples through the zeros.',
      scene: {
        kind: 'array',
        headline: 'n and n − 1, as switches',
        rows: [
          { label: 'n = 8', values: [1, 0, 0, 0] },
          { label: 'n − 1 = 7', values: ['', '', '', ''] },
        ],
        showIndex: false,
        frames: [
          {
            hint: '8 in binary is 1000: only the 8 switch is on.',
            marks: [{ row: 0, from: 0, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'Minus 1: the 8 turns off, the three switches to its right turn on.',
            values: [
              [1, 0, 0, 0],
              [0, 1, 1, 1],
            ],
            marks: [
              { row: 0, from: 0, tone: 'purple', style: 'ring' },
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
              { row: 1, from: 1, to: 3, tone: 'purple', style: 'fill' },
            ],
            say: { text: '1000 − 1 = 0111', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'and-8',
      label: 'Test 8',
      title: 'Test 8: n AND n − 1',
      tone: 'green',
      body: [
        'AND keeps a switch on only where **both** rows have it on. For a power of two, minus one turned off the only switch that was on.',
        'So 1000 AND 0111 has no switch on in both rows: the result is [[green|0]]. 8 is a power of two.',
      ],
      note: 'The code also checks n > 0 first. 8 passes.',
      scene: {
        kind: 'array',
        headline: '8 & 7',
        showIndex: false,
        rows: [
          { label: 'n = 8', values: [1, 0, 0, 0] },
          { label: 'n − 1 = 7', values: [0, 1, 1, 1] },
          { label: 'AND', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Line the two rows up, switch by switch.',
          },
          {
            hint: 'No column has a 1 in both rows, so every AND switch is off.',
            values: [
              [1, 0, 0, 0],
              [0, 1, 1, 1],
              [0, 0, 0, 0],
            ],
            marks: [{ row: 2, from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [
              { label: 'n & (n − 1)', value: '0', tone: 'green' },
              { label: 'n > 0', value: 'yes' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'and-12',
      label: 'Test 12',
      title: 'Test 12: a light survives',
      tone: 'red',
      body: [
        '12 = 1100 has two switches on. Minus one only touches the **lowest** one, the 4: 12 − 1 = 1011.',
        'The 8 switch is still on in both rows, so the AND is 1000 = 8, [[red|not zero]]. 12 is not a power of two.',
      ],
      note: 'Any second switch that is on survives the AND. Only a lone switch vanishes.',
      scene: {
        kind: 'array',
        headline: '12 & 11',
        showIndex: false,
        rows: [
          { label: 'n = 12', values: [1, 1, 0, 0] },
          { label: 'n − 1 = 11', values: [1, 0, 1, 1] },
          { label: 'AND', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: '12 − 1 turned off the 4 switch and turned on the 2 and the 1.',
            marks: [
              { row: 0, from: 1, tone: 'purple', style: 'ring' },
              { row: 1, from: 2, to: 3, tone: 'purple', style: 'fill' },
            ],
          },
          {
            hint: 'The 8 column has a 1 in both rows, so the AND keeps it: 1000.',
            values: [
              [1, 1, 0, 0],
              [1, 0, 1, 1],
              [1, 0, 0, 0],
            ],
            marks: [
              { row: 0, from: 0, tone: 'red', style: 'ring' },
              { row: 1, from: 0, tone: 'red', style: 'ring' },
              { row: 2, from: 0, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'n & (n − 1)', value: '8', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'One and zero',
      title: 'Watch out for zero',
      tone: 'orange',
      body: [
        '**n = 1** is 2 to the power 0: 1 & 0 = 0, so true. Correct.',
        '**n = 0** is a trap: 0 & −1 is also 0, yet no number of doublings gives 0 coins. That is why the code checks [[orange|n > 0]] first. Negative numbers fail that check too.',
      ],
      note: 'Without n > 0, the code would wrongly call 0 a power of two.',
      scene: {
        kind: 'cards',
        headline: 'The two smallest cases',
        cards: [
          {
            title: 'n = 1',
            lines: ['0001 & 0000 = 0', 'it is 2 to the 0', 'n > 0 holds'],
            value: 'true',
            tone: 'green',
            icon: 'coin',
          },
          {
            title: 'n = 0',
            lines: ['0 & −1 = 0 as well!', 'but n > 0 fails', 'checked first'],
            value: 'false',
            tone: 'red',
            icon: 'bomb',
          },
        ],
        footer: 'n > 0 comes first, then the bit trick.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answers',
      tone: 'pink',
      body: [
        'The bank can hold [[green|8]] coins (after 3 nights), but never [[red|12]].',
        'One AND tells them apart: a lone switch disappears, a second switch survives.',
      ],
      note: 'Answers: 8 → true, 12 → false.',
      scene: {
        kind: 'array',
        headline: 'n & (n − 1) for both numbers',
        showIndex: false,
        rows: [
          { label: '8 & 7', values: [0, 0, 0, 0] },
          { label: '12 & 11', values: [1, 0, 0, 0] },
        ],
        frames: [
          {
            hint: 'All zero means one lone switch: a power of two.',
            marks: [
              { row: 0, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: '8', value: 'true', tone: 'green' },
              { label: '12', value: 'false', tone: 'red' },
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
        'The whole doodle fits in one line: first n > 0, then n & (n − 1), the minus-one-and-AND trick.',
      ],
      note: 'The && stops early: for n ≤ 0 the bit trick never even runs.',
      scene: {
        kind: 'code',
        code: 'func powerTwo(n int) bool {\n\treturn n > 0 && (n&(n-1)) == 0\n}\n',
        notes: [
          {
            match: 'func powerTwo(n int) bool',
            note: 'n coins in, true or false out',
            tone: 'teal',
            role: 'setup',
            why: 'The question is yes or no about one number, so the function hands back a bool.',
          },
          {
            match: 'return n > 0 && (n&(n-1)) == 0',
            note: 'n > 0, and the lowest switch was the only one',
            tone: 'green',
            role: 'result',
            why: 'n > 0 stops the 0 trap first; then n & (n − 1) is 0 only when one switch is on, as for 8 but not 12.',
          },
        ],
        cost: {
          time: 'one subtraction and one AND → O(1)',
          space: 'nothing extra → O(1)',
        },
      },
    },
  ],
};

export default spec;
