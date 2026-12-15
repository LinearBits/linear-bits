import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: x = 1, y = 4 → 2.
 * x = 001, y = 100 (drawn as 3 bits; Go ints have 64, the rest are 0 for both).
 * Trace from the catalog solution:
 *   xor = 1 ^ 4 = 5 = 101, count = 0
 *   loop 1: xor - 1 = 100, xor = 101 & 100 = 100 (4), count = 1
 *   loop 2: xor - 1 = 011, xor = 100 & 011 = 000 (0), count = 2
 *   xor == 0 → return 2.
 * The middle 0 of 101 is jumped over: 2 loops for 3 bit places.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-hamming-distance',
  title: 'How Hamming Distance works',
  kicker: 'Two rows of lamps, a spot-the-difference trick, and a 1-eating machine',
  steps: [
    {
      id: 'story',
      label: 'Two lamp panels',
      title: 'How many lamps are different?',
      tone: 'teal',
      body: [
        'Every number can be shown as a row of lamps: on = 1, off = 0. That is binary. The number [[blue|1]] is **001** and the number [[orange|4]] is **100**.',
        'Put the two panels side by side. In how many places is one lamp on and the other off?',
      ],
      note: 'Places are read right to left: the 1s lamp, the 2s lamp, the 4s lamp.',
      scene: {
        kind: 'story',
        headline: 'Spot the differences between 1 and 4',
        props: [
          { icon: 'bulb', label: 'Panel x', sub: '1 = 0 0 1', tone: 'blue' },
          { icon: 'bulb', label: 'Panel y', sub: '4 = 1 0 0', tone: 'orange' },
          { icon: 'magnifier', label: 'Count', sub: 'lamps that differ', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'The answer is the Hamming distance.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to count',
      title: 'Lamp by lamp, or only the differences?',
      tone: 'red',
      body: [
        'The obvious way: walk along the lamps, one place at a time, and compare. That is one look for **every** place, even the ones that match.',
        'The smart way: first make a panel that lights **only** the differences, then count its lit lamps, one loop per lit lamp.',
      ],
      note: 'For 1 and 4 both are quick. With 64-lamp numbers that differ in one place, the trick loops once.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the differences',
        cards: [
          {
            title: 'Lamp by lamp',
            lines: ['compare place by place', 'matching places cost too', '1 and 4: 3 places'],
            value: '3 looks',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Light the diffs',
            lines: ['x ^ y lights the diffs', 'eat one lit lamp a loop', '1 and 4: 2 lit lamps'],
            value: '2 loops',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'xor',
      label: 'x ^ y',
      title: 'XOR lights up exactly the differences',
      tone: 'purple',
      body: [
        'XOR (written **^**) compares two lamps: [[purple|different → 1]], same → 0. Do it in every place at once and you get a panel of differences.',
        '1 ^ 4 = **101**, which is the number 5. Two lamps are lit, so two places differ.',
      ],
      scene: {
        kind: 'array',
        headline: 'x ^ y, place by place',
        showIndex: false,
        rows: [
          { label: 'x = 1', values: [0, 0, 1] },
          { label: 'y = 4', values: [1, 0, 0] },
          { label: 'x ^ y', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'x = 1 is 001, y = 4 is 100. Compare them column by column.',
          },
          {
            hint: '4s place: 0 and 1 are different → 1.',
            values: [
              [0, 0, 1],
              [1, 0, 0],
              [1, '', ''],
            ],
            marks: [
              { row: 0, from: 0, tone: 'purple', style: 'ring' },
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
              { row: 2, from: 0, tone: 'purple', style: 'fill' },
            ],
          },
          {
            hint: '2s place: 0 and 0 are the same → 0.',
            values: [
              [0, 0, 1],
              [1, 0, 0],
              [1, 0, ''],
            ],
            marks: [
              { row: 0, from: 1, tone: 'faint', style: 'ring' },
              { row: 1, from: 1, tone: 'faint', style: 'ring' },
              { row: 2, from: 0, tone: 'purple', style: 'fill' },
            ],
          },
          {
            hint: '1s place: 1 and 0 are different → 1. xor = 101 = 5.',
            values: [
              [0, 0, 1],
              [1, 0, 0],
              [1, 0, 1],
            ],
            marks: [
              { row: 0, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
              { row: 2, from: 0, tone: 'purple', style: 'fill' },
              { row: 2, from: 2, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'xor', value: '101 = 5', tone: 'purple' }],
            say: { text: 'two lit lamps = two differences', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'eat-one',
      label: 'The 1-eating trick',
      title: 'xor & (xor − 1) switches off the lowest 1',
      tone: 'orange',
      body: [
        'Subtracting 1 flips the **lowest** lit lamp off, and turns every lamp to its right on. 101 − 1 = 100.',
        'Now AND (**&**, 1 only where both are 1) the two panels. Everything from the lowest lit lamp rightwards becomes 0; the lamps to its left stay. One lit lamp is [[orange|eaten]].',
      ],
      note: 'This skips the unlit lamps completely: each loop eats one lit lamp, wherever it is.',
      scene: {
        kind: 'array',
        headline: 'One AND eats the lowest lit lamp',
        showIndex: false,
        rows: [
          { label: 'xor', values: [1, 0, 1] },
          { label: 'xor − 1', values: [1, 0, 0] },
          { label: 'AND', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'xor = 101 (5). xor − 1 = 100 (4): the lowest lit lamp went off.',
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: '101 & 100 = 100. The lowest lamp is gone; the top lamp stays lit.',
            values: [
              [1, 0, 1],
              [1, 0, 0],
              [1, 0, 0],
            ],
            marks: [
              { row: 2, from: 0, tone: 'purple', style: 'fill' },
              { row: 2, from: 2, tone: 'orange', style: 'cross' },
            ],
            board: [{ label: 'xor&(xor−1)', value: '100 = 4', tone: 'orange' }],
            say: { text: 'one lit lamp eaten', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Eat and count',
      title: 'Eat lit lamps until the panel is dark',
      tone: 'green',
      body: [
        'Keep eating the lowest lit lamp and add 1 to **count** each time. When the xor panel is all dark (0), every difference has been counted.',
      ],
      scene: {
        kind: 'array',
        headline: 'xor shrinks, count grows',
        showIndex: false,
        rows: [
          { label: 'xor', values: [1, 0, 1] },
          { label: 'xor − 1', values: [1, 0, 0] },
        ],
        frames: [
          {
            hint: 'Start: xor = 101 (5), not 0, so the loop runs. count = 0.',
            marks: [
              { row: 0, from: 0, tone: 'purple', style: 'fill' },
              { row: 0, from: 2, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'xor', value: '5', tone: 'purple' },
              { label: 'count', value: '0', tone: 'green' },
            ],
          },
          {
            hint: 'Loop 1: 101 & 100 = 100. The 1s lamp is eaten. count = 1.',
            values: [
              [1, 0, 0],
              [1, 0, 0],
            ],
            marks: [{ row: 0, from: 0, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'xor', value: '4', tone: 'purple' },
              { label: 'count', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'xor = 4 is not 0, so loop again. xor − 1 = 100 − 1 = 011 (3).',
            values: [
              [1, 0, 0],
              [0, 1, 1],
            ],
            marks: [
              { row: 0, from: 0, tone: 'purple', style: 'fill' },
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'xor', value: '4', tone: 'purple' },
              { label: 'count', value: '1', tone: 'green' },
              { label: 'xor − 1', value: '011 = 3', tone: 'orange' },
            ],
          },
          {
            hint: 'Loop 2: 100 & 011 = 000. The 4s lamp is eaten. count = 2.',
            values: [
              [0, 0, 0],
              [0, 1, 1],
            ],
            board: [
              { label: 'xor', value: '0', tone: 'purple' },
              { label: 'count', value: '2', tone: 'green' },
            ],
            say: { text: 'xor is 0: the loop stops', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two places differ',
      tone: 'pink',
      body: [
        'Back to the two panels: the [[purple|4s place]] and the [[purple|1s place]] differ, the 2s place matches. Hamming distance = **2**.',
        'The loop ran twice, once per difference. The matching middle lamp never cost a loop.',
      ],
      scene: {
        kind: 'array',
        headline: '1 vs 4: distance 2',
        showIndex: false,
        rows: [
          { label: 'x = 1', values: [0, 0, 1] },
          { label: 'y = 4', values: [1, 0, 0] },
        ],
        frames: [
          {
            hint: 'Two columns differ: the 4s place and the 1s place.',
            marks: [
              { row: 0, from: 0, tone: 'purple', style: 'ring' },
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
              { row: 0, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
              { row: 0, from: 1, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'answer', value: '2', tone: 'pink' },
              { label: 'loops', value: '2' },
            ],
            say: { text: 'hammingDistance(1, 4) = 2 ✓', tone: 'green' },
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
        'xor is the difference panel. The loop eats its lowest lit lamp with xor &= xor − 1 and counts, until the panel is dark.',
      ],
      note: 'Go also has bits.OnesCount, which counts lit lamps for you; this loop shows how.',
      scene: {
        kind: 'code',
        code: 'func hammingDistance(x int, y int) int {\n\txor := x ^ y\n\tcount := 0\n\tfor xor != 0 {\n\t\txor &= xor - 1\n\t\tcount++\n\t}\n\treturn count\n}\n',
        notes: [
          {
            match: 'xor := x ^ y',
            note: 'light only the differences',
            tone: 'purple',
            role: 'setup',
            why: 'XOR lights a lamp only where the two panels differ: 001 ^ 100 = 101.',
          },
          {
            match: 'count := 0',
            note: 'differences found so far',
            tone: 'green',
            role: 'setup',
            why: 'The count goes up once per lit lamp eaten, so it starts at 0.',
          },
          {
            match: 'for xor != 0',
            note: 'until the panel is dark',
            tone: 'green',
            role: 'loop',
            why: 'One turn per lit lamp means matching places cost nothing: 2 turns for 1 and 4.',
          },
          {
            match: 'xor &= xor - 1',
            note: 'eat the lowest lit lamp',
            tone: 'orange',
            role: 'update',
            why: 'Minus 1 flips the lowest lit lamp off; AND keeps every higher lamp: 101 → 100 → 0.',
          },
          {
            match: 'count++',
            note: 'one more difference',
            tone: 'green',
            role: 'update',
            why: 'Each eaten lamp was one place where x and y disagreed.',
          },
          {
            match: 'return count',
            note: 'the Hamming distance',
            tone: 'pink',
            role: 'result',
            why: 'The panel is dark, and count holds how many places differed: **2**.',
          },
        ],
        cost: {
          time: 'one loop per differing bit → O(bits), at most 64',
          space: 'two small counters → O(1)',
        },
      },
    },
  ],
};

export default spec;
