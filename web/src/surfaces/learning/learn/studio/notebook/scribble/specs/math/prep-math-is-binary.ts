import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 8 → true; second check n = 12 → false; trap n = 0 → false.
 * Trace from the catalog solution (bits drawn 4 wide; Go ints have 64):
 *   n = 8:  1000, n-1 = 7  = 0111, n & (n-1) = 0000 = 0 → n > 0 && 0 == 0 → true
 *   n = 12: 1100, n-1 = 11 = 1011, n & (n-1) = 1000 = 8 → false
 *   n = 0:  0000, n-1 = -1 = all ones, n & (n-1) = 0, but n > 0 fails → false
 *   (n = 1: 0001 & 0000 = 0 → true, 1 = 2^0.)
 * Halving check for the cards: 8 → 4 → 2 → 1 (3 halvings, yes); 12 → 6 → 3 (odd, no).
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-is-binary',
  title: 'How Power of Two works',
  kicker: 'A magic coin pile that doubles every night, and one AND that spots it',
  steps: [
    {
      id: 'story',
      label: 'The doubling pile',
      title: 'Could the pile have grown to this?',
      tone: 'teal',
      body: [
        'A magic coin starts alone. Every night the pile **doubles**: 1, 2, 4, 8, 16… These are the powers of two.',
        'One morning you count [[teal|8]] coins. Could that be a doubling pile? What about [[orange|12]]?',
      ],
      note: '0 coins and negative piles never count: the pile starts at 1 and only grows.',
      scene: {
        kind: 'story',
        headline: 'Is n one of 1, 2, 4, 8, 16, …?',
        props: [
          { icon: 'coin', label: 'Doubling pile', sub: '1 2 4 8 16 …', tone: 'yellow' },
          { icon: 'magnifier', label: 'Is 8 one?', sub: 'n = 8', tone: 'teal' },
          { icon: 'magnifier', label: 'Is 12 one?', sub: 'n = 12', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Answer true or false.',
      },
    },
    {
      id: 'halving',
      label: 'Keep halving?',
      title: 'Undo the doubling, night by night?',
      tone: 'red',
      body: [
        'The obvious way: run the nights backwards. Halve while the pile is even. 8 → 4 → 2 → 1: back to one coin, so **yes**.',
        '12 → 6 → 3: stuck on an odd pile that is not 1, so **no**. It works, but takes one step per night. Binary can answer in [[green|one step]].',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to test a pile',
        cards: [
          {
            title: 'Halve and halve',
            lines: ['8 → 4 → 2 → 1: yes', '12 → 6 → 3: no', 'one step per doubling'],
            value: '3 steps',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'One bit test',
            lines: ['look at the binary', 'n & (n − 1) == 0?', 'same cost for any n'],
            value: '1 step',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'one-lamp',
      label: 'One lit lamp',
      title: 'In binary, a power of two has one 1',
      tone: 'purple',
      body: [
        'Write numbers in binary, a row of lamps for the 8s, 4s, 2s and 1s. Doubling slides every lamp one place left.',
        'So a doubling pile always has **exactly one** lamp lit. 12 = 8 + 4 has [[orange|two]] lit, so it can never be a doubling pile.',
      ],
      scene: {
        kind: 'grid',
        headline: 'Lamps for 8s, 4s, 2s, 1s',
        rowLabels: ['1', '2', '4', '8', '12'],
        colLabels: ['8s', '4s', '2s', '1s'],
        cells: [
          [0, 0, 0, 1],
          [0, 0, 1, 0],
          [0, 1, 0, 0],
          [1, 0, 0, 0],
          [1, 1, 0, 0],
        ],
        frames: [
          {
            hint: 'Each row is one number written in binary.',
          },
          {
            hint: '1, 2, 4, 8: one lit lamp each, sliding left as the pile doubles.',
            marks: [
              { r: 0, c: 3, tone: 'purple', style: 'fill' },
              { r: 1, c: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 1, tone: 'purple', style: 'fill' },
              { r: 3, c: 0, tone: 'purple', style: 'fill' },
            ],
            path: {
              cells: [
                [0, 3],
                [1, 2],
                [2, 1],
                [3, 0],
              ],
              tone: 'purple',
            },
            board: [{ label: 'lit lamps', value: '1 each', tone: 'purple' }],
          },
          {
            hint: '12 = 8 + 4: two lit lamps. Not a power of two.',
            marks: [
              { r: 0, c: 3, tone: 'purple', style: 'fill' },
              { r: 1, c: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 1, tone: 'purple', style: 'fill' },
              { r: 3, c: 0, tone: 'purple', style: 'fill' },
              { r: 4, c: 0, c2: 1, tone: 'orange', style: 'fill' },
              { r: 4, c: 0, c2: 3, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: '12', value: '2 lit lamps', tone: 'orange' }],
            say: { text: 'power of two = exactly one lit lamp', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'eight',
      label: 'Test 8',
      title: 'n − 1 flips the lone lamp off',
      tone: 'green',
      body: [
        'How do we check "exactly one lamp" in one step? Subtract 1. The lowest lit lamp goes off and every lamp to its right comes on: 8 − 1 = 7 is **0111**.',
        'For a power of two, n and n − 1 now share **no** lit lamp, so n & (n − 1) is [[green|0]].',
      ],
      note: '& (AND) lights a lamp only where both rows have it lit.',
      scene: {
        kind: 'array',
        headline: 'n = 8',
        showIndex: false,
        rows: [
          { label: 'n = 8', values: [1, 0, 0, 0] },
          { label: 'n − 1 = 7', values: ['', '', '', ''] },
          { label: 'n & (n−1)', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: '8 in binary is 1000: one lit lamp, in the 8s place.',
            marks: [{ row: 0, from: 0, tone: 'purple', style: 'fill' }],
            board: [{ label: 'n', value: '8' }],
          },
          {
            hint: '8 − 1 = 7 = 0111. The lone lamp went off; the lamps to its right came on.',
            values: [
              [1, 0, 0, 0],
              [0, 1, 1, 1],
              ['', '', '', ''],
            ],
            marks: [
              { row: 0, from: 0, tone: 'purple', style: 'fill' },
              { row: 1, from: 1, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'n', value: '8' },
              { label: 'n − 1', value: '7', tone: 'orange' },
            ],
          },
          {
            hint: 'AND, place by place: no place is lit in both rows. 1000 & 0111 = 0000.',
            values: [
              [1, 0, 0, 0],
              [0, 1, 1, 1],
              [0, 0, 0, 0],
            ],
            marks: [
              { row: 0, from: 0, tone: 'purple', style: 'fill' },
              { row: 1, from: 1, to: 3, tone: 'orange', style: 'fill' },
              { row: 2, from: 0, to: 3, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'n & (n−1)', value: '0', tone: 'green' },
              { label: 'n > 0', value: 'yes' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
            say: { text: '8 is a power of two', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'twelve',
      label: 'Test 12',
      title: 'With two lamps, one survives',
      tone: 'orange',
      body: [
        'Now 12 = **1100**. Subtracting 1 only changes the lowest lit lamp and the ones to its right: 11 = **1011**.',
        'The [[orange|higher lamp]] in the 8s place is untouched, so it is lit in both rows and the AND is not 0.',
      ],
      scene: {
        kind: 'array',
        headline: 'n = 12',
        showIndex: false,
        rows: [
          { label: 'n = 12', values: [1, 1, 0, 0] },
          { label: 'n − 1 = 11', values: ['', '', '', ''] },
          { label: 'n & (n−1)', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: '12 in binary is 1100: two lit lamps, the 8s and the 4s.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'orange', style: 'fill' }],
            board: [{ label: 'n', value: '12' }],
          },
          {
            hint: '12 − 1 = 11 = 1011. The 4s lamp went off, the 8s lamp stayed lit.',
            values: [
              [1, 1, 0, 0],
              [1, 0, 1, 1],
              ['', '', '', ''],
            ],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'orange', style: 'fill' },
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
              { row: 1, from: 2, to: 3, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'n', value: '12' },
              { label: 'n − 1', value: '11' },
            ],
          },
          {
            hint: 'AND: the 8s place is lit in both. 1100 & 1011 = 1000 = 8, not 0.',
            values: [
              [1, 1, 0, 0],
              [1, 0, 1, 1],
              [1, 0, 0, 0],
            ],
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'n & (n−1)', value: '8', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
            say: { text: '12 is not a power of two', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'zero',
      label: 'The zero trap',
      title: 'Why n > 0 is checked first',
      tone: 'red',
      body: [
        'n = 0 has **no** lit lamps. 0 − 1 = −1, which in binary is every lamp lit. 0 & −1 = 0, so the AND test alone would wrongly say "yes".',
        'That is why the code first asks [[red|n > 0]]. Negative numbers fail it too: no pile has fewer than zero coins.',
      ],
      note: 'In Go, −1 has all 64 lamps lit; four are drawn here.',
      scene: {
        kind: 'array',
        headline: 'n = 0',
        showIndex: false,
        rows: [
          { label: 'n = 0', values: [0, 0, 0, 0] },
          { label: 'n − 1 = −1', values: [1, 1, 1, 1] },
          { label: 'n & (n−1)', values: [0, 0, 0, 0] },
        ],
        frames: [
          {
            hint: '0 & −1 = 0000. The AND test passes, even though 0 is not a power of two.',
            marks: [
              { row: 1, from: 0, to: 3, tone: 'orange', style: 'fill' },
              { row: 2, from: 0, to: 3, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'n & (n−1)', value: '0' },
              { label: 'n > 0', value: 'no', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
            say: { text: 'n > 0 fails first, so the answer is false', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the three answers',
      tone: 'pink',
      body: [
        '[[green|8]]: one lit lamp, the AND is 0 → **true**. [[orange|12]]: the 8s lamp survives the AND → **false**. [[red|0]]: stopped by n > 0 → **false**.',
      ],
      scene: {
        kind: 'array',
        headline: 'n > 0 && n & (n − 1) == 0',
        showIndex: false,
        rows: [
          { label: 'n', values: [8, 12, 0] },
          { label: 'n & (n−1)', values: [0, 8, 0] },
          { label: 'answer', values: ['yes', 'no', 'no'] },
        ],
        frames: [
          {
            hint: 'Only 8 passes both checks: n > 0, and n & (n − 1) == 0.',
            marks: [
              { row: 2, from: 0, tone: 'green', style: 'done' },
              { row: 2, from: 1, tone: 'red', style: 'cross' },
              { row: 2, from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: '8', value: 'true', tone: 'green' },
              { label: '12', value: 'false', tone: 'red' },
              { label: '0', value: 'false', tone: 'red' },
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
        'The whole test is one line: the pile must exist (n > 0), and n & (n − 1) must switch off its only lit lamp, leaving 0.',
      ],
      note: 'Go evaluates && left to right and stops early, so 0 and negatives never reach the AND.',
      scene: {
        kind: 'code',
        code: 'func isBinary(n int) bool {\n\treturn n > 0 && (n&(n-1)) == 0\n}\n',
        notes: [
          {
            match: 'func isBinary',
            note: 'is n one of 1, 2, 4, 8, …?',
            tone: 'teal',
            role: 'setup',
            why: 'The whole answer is a yes/no about the pile, so the function hands back a bool.',
          },
          {
            match: 'return n > 0',
            note: 'n > 0 blocks 0; the AND checks one lit lamp',
            tone: 'green',
            role: 'result',
            why: 'n > 0 runs first and stops 0 (0 & −1 = 0 would fool the AND); then n & (n − 1) is 0 only when one lamp is lit.',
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
