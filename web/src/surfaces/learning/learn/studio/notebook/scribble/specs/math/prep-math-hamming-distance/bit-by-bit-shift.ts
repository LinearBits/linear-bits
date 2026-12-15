import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: x = 1, y = 4 → 2.
 * x = 001, y = 100 (drawn as 3 bits; Go's uint has 64, the rest are 0 here).
 * Trace of the bit-shift variant (run instrumented):
 *   xor = uint(1 ^ 4) = 101 (5), count = 0
 *   loop 1: xor & 1 = 1 → count 1, xor >>= 1 → 10 (2)
 *   loop 2: xor & 1 = 0 → count 1, xor >>= 1 → 1 (1)
 *   loop 3: xor & 1 = 1 → count 2, xor >>= 1 → 0
 *   xor == 0 → return 2. Three loops (the main way's x &= x − 1 takes two).
 * Loop counts (run): 0 vs 1024 → 11 (main 1); 0 vs 2^62 → 63 (main 1); 0 vs −1 → 64 (main 64).
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-hamming-distance',
  solution: {
    approachId: 'bit-by-bit-shift',
    label: 'Bit-by-bit shift',
    file: 'variants/bit-shift.go',
  },
  title: 'Hamming Distance by shifting',
  kicker: 'Light up the differences, then slide the lamps right and read the last one',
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
        footer: 'This time: read the lamps one at a time, from the right.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Eat the 1s, or read every lamp?',
      tone: 'pink',
      body: [
        'Both ways start the same: x ^ y lights only the lamps that differ. The main way then **eats** one lit lamp per loop, jumping over dark ones.',
        'This way reads the panel the plain way: look at the [[green|last lamp]], count it if lit, slide every lamp one place right, and repeat until the panel is dark. Dark lamps cost a loop too.',
      ],
      note: 'Loops here = places up to the highest lit lamp, never more than 64. Loops in the main way = lit lamps only.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the lit lamps',
        cards: [
          {
            title: 'Eat the 1s',
            lines: ['xor &= xor − 1', 'eats one lit lamp a loop', 'the main way'],
            value: '2 loops',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Shift and read',
            lines: ['read the last lamp', 'slide every lamp right', 'until the panel is dark'],
            value: '3 loops',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow shift and read.',
      },
    },
    {
      id: 'xor',
      label: 'x ^ y',
      title: 'XOR lights up exactly the differences',
      tone: 'purple',
      body: [
        'XOR (written **^**) compares two lamps: [[purple|different → 1]], same → 0. Do it in every place at once and you get a panel of differences.',
        '1 ^ 4 = **101**, which is the number 5. Now we only need to count its lit lamps.',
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
            hint: '4s place: 0 and 1 differ → 1. 2s place: 0 and 0 match → 0.',
            values: [
              [0, 0, 1],
              [1, 0, 0],
              [1, 0, ''],
            ],
            marks: [
              { row: 0, from: 0, tone: 'purple', style: 'ring' },
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
              { row: 2, from: 0, tone: 'purple', style: 'fill' },
            ],
          },
          {
            hint: '1s place: 1 and 0 differ → 1. xor = 101 = 5.',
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
            say: { text: 'lit lamp = a place that differs', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'read-and-slide',
      label: 'Read, then slide',
      title: 'Read the last lamp, then slide right',
      tone: 'orange',
      body: [
        '**xor & 1** keeps only the last lamp: 1 if it is lit, 0 if it is dark. Add that to count.',
        '**xor >>= 1** slides every lamp one place to the [[orange|right]]. The last lamp drops off the end and the next one takes its place.',
      ],
      note: 'xor is a uint, so the slide always brings in 0s from the left. Even a negative x ^ y goes dark after 64 slides.',
      scene: {
        kind: 'array',
        headline: 'xor & 1, then xor >>= 1',
        showIndex: false,
        rows: [{ label: 'xor', values: [1, 0, 1] }],
        frames: [
          {
            hint: 'xor & 1 looks only at the last lamp. 101 & 001 = 1: it is lit.',
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'fill' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'xor & 1', value: '1', tone: 'orange' }],
          },
          {
            hint: 'xor >>= 1: every lamp slides one place right, and the last one falls off.',
            fresh: true,
            values: [[0, 1, 0]],
            pointers: [{ at: 3, label: 'gone', tone: 'red' }],
            hops: [
              { from: 0, to: 1, tone: 'orange' },
              { from: 1, to: 2, tone: 'orange' },
            ],
            board: [{ label: 'xor', value: '101 → 010', tone: 'orange' }],
            say: { text: 'a 0 slides in on the left', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Read and slide',
      title: 'Read, count, slide, until it is dark',
      tone: 'green',
      body: [
        'Each loop reads the last lamp into **count**, then slides. When the whole panel is dark (xor is 0) the loop stops.',
        'Watch the middle lamp: it is dark, but it still takes a [[orange|loop]] of its own.',
      ],
      scene: {
        kind: 'array',
        headline: 'count += xor & 1; xor >>= 1',
        showIndex: false,
        rows: [{ label: 'xor', values: [1, 0, 1] }],
        frames: [
          {
            hint: 'Start: xor = 101 (5), not 0, so the loop runs. count = 0.',
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'xor', value: '101 = 5', tone: 'purple' },
              { label: 'count', value: '0', tone: 'green' },
            ],
          },
          {
            hint: 'Loop 1: the last lamp is lit. xor & 1 = 1, so count = 1.',
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'xor', value: '101 = 5', tone: 'purple' },
              { label: 'xor & 1', value: '1', tone: 'orange' },
              { label: 'count', value: '0 + 1 = 1', tone: 'green' },
            ],
          },
          {
            hint: 'Slide right: 101 → 010, which is 2. The counted lamp has fallen off.',
            fresh: true,
            values: [[0, 1, 0]],
            hops: [
              { from: 0, to: 1, tone: 'orange' },
              { from: 1, to: 2, tone: 'orange' },
            ],
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'xor', value: '010 = 2', tone: 'purple' },
              { label: 'count', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Loop 2: the last lamp is dark. xor & 1 = 0, so count stays 1.',
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'faint', style: 'ring' },
            ],
            board: [
              { label: 'xor', value: '010 = 2', tone: 'purple' },
              { label: 'xor & 1', value: '0' },
              { label: 'count', value: '1 + 0 = 1', tone: 'green' },
            ],
            say: { text: 'a dark lamp still costs a loop', tone: 'orange' },
          },
          {
            hint: 'Slide right: 010 → 001, which is 1.',
            fresh: true,
            values: [[0, 0, 1]],
            hops: [
              { from: 0, to: 1, tone: 'orange' },
              { from: 1, to: 2, tone: 'orange' },
            ],
            marks: [{ from: 2, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'xor', value: '001 = 1', tone: 'purple' },
              { label: 'count', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Loop 3: the last lamp is lit. xor & 1 = 1, so count = 2.',
            marks: [
              { from: 2, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'xor', value: '001 = 1', tone: 'purple' },
              { label: 'xor & 1', value: '1', tone: 'orange' },
              { label: 'count', value: '1 + 1 = 2', tone: 'green' },
            ],
          },
          {
            hint: 'Slide right: 001 → 000. The panel is dark, so the loop stops.',
            fresh: true,
            values: [[0, 0, 0]],
            pointers: [{ at: 3, label: 'gone', tone: 'red' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'xor', value: '0', tone: 'purple' },
              { label: 'count', value: '2', tone: 'green' },
              { label: 'loops', value: '3' },
            ],
            say: { text: 'xor is 0: stop with count = 2', tone: 'green' },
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
        'This way took 3 loops, one per place up to the top lit lamp. The main way took 2, one per lit lamp.',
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
              { label: 'loops', value: '3' },
            ],
            say: { text: 'hammingDistance(1, 4) = 2 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many loops',
      title: 'Loops go up to the top lit lamp',
      tone: 'purple',
      body: [
        'This loop runs once per place, up to the **highest** lit lamp. One far-away difference costs many loops; the main way would eat it in one.',
        'But a Go uint has only 64 places, so the loop never runs more than [[purple|64]] times. Still fast.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Loops: shift and read (eat the 1s)',
        rows: [
          { left: '1 vs 4', right: '3 loops (main: 2)' },
          { left: '0 vs 1024', right: '11 loops (main: 1)' },
          { left: '0 vs 2^62', right: '63 loops (main: 1)' },
          { left: '0 vs −1', right: '64 loops (main: 64)' },
        ],
        mood: 'happy',
        footer: 'Never more than 64 loops: the panel has 64 lamps.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'xor is the difference panel, as a uint. Each loop reads the last lamp with xor & 1 into count, then slides with xor >>= 1, until the panel is dark.',
      ],
      note: 'int(...) turns the 0 or 1 back into an int so it can be added to count.',
      scene: {
        kind: 'code',
        code: 'func hammingDistance(x int, y int) int {\n\txor := uint(x ^ y)\n\tcount := 0\n\tfor xor != 0 {\n\t\tcount += int(xor & 1)\n\t\txor >>= 1\n\t}\n\treturn count\n}',
        notes: [
          {
            match: 'xor := uint(x ^ y)',
            note: 'light the differences, unsigned',
            tone: 'purple',
            role: 'setup',
            why: 'XOR lights a lamp only where x and y disagree; as a uint, the slide always brings in dark lamps.',
          },
          {
            match: 'count := 0',
            note: 'differences found so far',
            tone: 'green',
            role: 'setup',
            why: 'Each lit lamp read off the end adds one difference.',
          },
          {
            match: 'for xor != 0',
            note: 'until every lit lamp slid off',
            tone: 'teal',
            role: 'loop',
            why: 'Runs once per place up to the top lit lamp: 3 loops for 101, where eating 1s takes only 2.',
          },
          {
            match: 'count += int(xor & 1)',
            note: 'read the last lamp: 1 or 0',
            tone: 'orange',
            role: 'update',
            why: 'Adding the bit counts a lit lamp without an if; a dark lamp still costs a loop.',
          },
          {
            match: 'xor >>= 1',
            note: 'slide every lamp one place right',
            tone: 'blue',
            role: 'move',
            why: 'The next lamp moves into the last place, 101 → 10 → 1 → 0.',
          },
          {
            match: 'return count',
            note: 'the Hamming distance',
            tone: 'pink',
            role: 'result',
            why: 'Two lamps were lit in 101, so 1 and 4 differ in 2 places.',
          },
        ],
        cost: {
          time: 'one loop per place up to the top lit bit → O(w)',
          space: 'two small numbers, xor and count → O(1)',
        },
      },
    },
  ],
};

export default spec;
