import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): n = 44 (binary 101100) → 3.
 * The Go variant, run instrumented (value = uint(n)):
 *   look 1: value 44 = 101100, last 0, count 0 → value 22
 *   look 2: value 22 = 010110, last 0, count 0 → value 11
 *   look 3: value 11 = 001011, last 1, count 1 → value 5
 *   look 4: value  5 = 000101, last 1, count 2 → value 2
 *   look 5: value  2 = 000010, last 0, count 2 → value 1
 *   look 6: value  1 = 000001, last 1, count 3 → value 0 → stop. 6 looks, answer 3.
 * Edge runs: n = 0 → 0 looks, 0; n = −1 → 64 looks, 64; n = 2^40 → 41 looks, 1.
 * The main way (n &= n − 1) on the same inputs: 3, 1 and 64 moves.
 */

const b44 = [1, 0, 1, 1, 0, 0];
const b22 = [0, 1, 0, 1, 1, 0];
const b11 = [0, 0, 1, 0, 1, 1];
const b5 = [0, 0, 0, 1, 0, 1];
const b2 = [0, 0, 0, 0, 1, 0];
const b1 = [0, 0, 0, 0, 0, 1];
const b0 = [0, 0, 0, 0, 0, 0];
const _ = '';
const blank = [_, _, _, _, _, _];

const spec: ScribbleSpec = {
  itemId: 'prep-math-count-set-bits-in-number',
  solution: {
    approachId: 'bit-by-bit-shift',
    label: 'Bit-by-bit shift',
    file: 'variants/bit-shift.go',
  },
  title: 'Count Set Bits, one switch at a time',
  kicker: 'Read the last switch, slide the row along, and repeat until it is dark',
  steps: [
    {
      id: 'story',
      label: 'The switch panel',
      title: 'How many lights are on?',
      tone: 'teal',
      body: [
        'Every number is stored as a row of tiny [[yellow|light switches]]: 1 means on, 0 means off. The number 44 is stored as **101100**.',
        'Count the switches that are on. For 44 the answer is 3.',
      ],
      note: 'Reading binary: the switches are worth 32, 16, 8, 4, 2, 1. 32 + 8 + 4 = 44.',
      scene: {
        kind: 'story',
        headline: 'Count the 1s in 101100',
        props: [
          { icon: 'coin', label: 'Number', sub: 'n = 44', tone: 'orange', badge: '44' },
          { icon: 'bulb', label: 'Switch panel', sub: '1 0 1 1 0 0', tone: 'yellow' },
          { icon: 'magnifier', label: 'Lights on?', sub: 'count the 1s', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'in binary', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'count', tone: 'faint', dashed: true },
        ],
        footer: 'This time: look at every switch, one by one.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Only lit switches, or every switch?',
      tone: 'pink',
      body: [
        'The main way uses a trick, n & (n − 1), that switches off the lowest light in one move: one move per light, so 3 moves for 44.',
        'This way is plainer: look at the [[green|last switch]], add it to the count, then slide the whole row one place right so the next switch becomes last. It needs one look per switch up to the highest light: [[orange|6 looks]] for 44.',
      ],
      note: 'Simpler to read, but it looks at the dark switches too.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the lights',
        cards: [
          {
            title: 'Lit ones only',
            lines: ['n & (n − 1)', 'turns off the lowest light', 'one move per light'],
            value: '3 moves',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Every switch',
            lines: ['look at the last switch', 'add it to count', 'slide the row right'],
            value: '6 looks',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the switch-by-switch walk.',
      },
    },
    {
      id: 'two-tools',
      label: 'Look and slide',
      title: 'Two tools: & 1 looks, >> 1 slides',
      tone: 'purple',
      body: [
        '**value & 1** keeps only the last switch: it is 1 if that light is on, 0 if not. That is exactly what to add to the count.',
        '**value >> 1** slides every switch one place to the right. The last switch [[red|falls off]] the end and a 0 slides in at the front, so 44 becomes 22.',
      ],
      note: 'Sliding right is halving and dropping the remainder: 44 → 22 → 11.',
      scene: {
        kind: 'array',
        headline: 'value, and value slid right',
        showIndex: false,
        rows: [
          { label: 'value', values: b44 },
          { label: '>> 1', values: blank },
        ],
        frames: [
          {
            hint: 'value = 44 = 101100. value & 1 looks at the last switch only: it is 0.',
            marks: [{ row: 0, from: 5, tone: 'purple', style: 'ring' }],
            board: [{ label: 'value & 1', value: '0', tone: 'purple' }],
          },
          {
            hint: 'value >> 1 slides every switch right: 010110 = 22. The last 0 fell off.',
            values: [b44, b22],
            marks: [
              { row: 0, from: 5, tone: 'red', style: 'cross' },
              { row: 1, from: 0, tone: 'faint', style: 'fill' },
            ],
            board: [{ label: 'value >> 1', value: '22 = 010110', tone: 'purple' }],
            say: { text: 'halved: 44 → 22', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Look, count, slide',
      title: 'Look, count, slide, until the row is dark',
      tone: 'blue',
      body: [
        'Each turn: add the last switch to [[blue|count]], then slide the row. The lit switches reach the end one by one.',
        'The loop stops as soon as value is 0, so it never looks past the highest lit switch: 6 looks for 44.',
      ],
      note: 'The bottom row collects each switch as it falls off: it rebuilds 101100 from the right.',
      scene: {
        kind: 'array',
        headline: 'count += value & 1, then value >>= 1',
        showIndex: false,
        rows: [
          { label: 'value', values: b44 },
          { label: 'looked at', values: blank },
        ],
        frames: [
          {
            hint: 'Start: value = 44 = 101100 and count = 0.',
            board: [
              { label: 'value', value: '44' },
              { label: 'count', value: '0' },
            ],
          },
          {
            hint: 'Look 1: the last switch is 0, so count stays 0. Then slide: 44 >> 1 = 22.',
            values: [b44, [_, _, _, _, _, 0]],
            marks: [
              { row: 0, from: 5, tone: 'orange', style: 'ring' },
              { row: 1, from: 5, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'value', value: '44 → 22' },
              { label: 'last', value: '0' },
              { label: 'count', value: '0' },
            ],
          },
          {
            hint: 'Look 2: value is 22 = 010110. The last switch is 0 again. Slide to 11.',
            values: [b22, [_, _, _, _, 0, 0]],
            fresh: true,
            marks: [
              { row: 0, from: 5, tone: 'orange', style: 'ring' },
              { row: 1, from: 4, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'value', value: '22 → 11' },
              { label: 'last', value: '0' },
              { label: 'count', value: '0' },
            ],
          },
          {
            hint: 'Look 3: value is 11 = 001011. The last switch is 1: count = 1. Slide to 5.',
            values: [b11, [_, _, _, 1, 0, 0]],
            fresh: true,
            marks: [
              { row: 0, from: 5, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'value', value: '11 → 5' },
              { label: 'last', value: '1', tone: 'green' },
              { label: 'count', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'Look 4: value is 5 = 000101. The last switch is 1: count = 2. Slide to 2.',
            values: [b5, [_, _, 1, 1, 0, 0]],
            fresh: true,
            marks: [
              { row: 0, from: 5, tone: 'green', style: 'ring' },
              { row: 1, from: 2, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'value', value: '5 → 2' },
              { label: 'last', value: '1', tone: 'green' },
              { label: 'count', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Look 5: value is 2 = 000010. The last switch is 0: count stays 2. Slide to 1.',
            values: [b2, [_, 0, 1, 1, 0, 0]],
            fresh: true,
            marks: [
              { row: 0, from: 5, tone: 'orange', style: 'ring' },
              { row: 1, from: 2, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'value', value: '2 → 1' },
              { label: 'last', value: '0' },
              { label: 'count', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Look 6: value is 1 = 000001. The last switch is 1: count = 3. Slide to 0.',
            values: [b1, b44],
            fresh: true,
            marks: [
              { row: 0, from: 5, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 2, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'value', value: '1 → 0' },
              { label: 'last', value: '1', tone: 'green' },
              { label: 'count', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'value is 0: every switch is dark, so the loop stops. 6 looks, count = 3.',
            values: [b0, b44],
            fresh: true,
            marks: [
              { row: 0, from: 0, to: 5, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 2, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'value', value: '0' },
              { label: 'count', value: '3', tone: 'green' },
            ],
            say: { text: 'six looks, three lights', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Zero and minus one',
      title: 'All dark, all lit',
      tone: 'yellow',
      body: [
        'If n is 0 the loop never runs: zero looks, answer **0**.',
        '−1 is stored with all 64 switches on. uint(n) reads it as those 64 plain switches, so >> slides in 0s and the loop ends after 64 looks: answer **64**. On a plain int, −1 >> 1 stays [[red|−1]] and the loop would never end.',
      ],
      note: 'In Go, int has 64 switches on a 64-bit computer, so −1 really gives 64.',
      scene: {
        kind: 'cards',
        headline: 'The two extremes',
        cards: [
          {
            title: 'n = 0',
            lines: ['000 … 000', 'loop never starts', 'zero looks'],
            value: '0',
            tone: 'yellow',
            icon: 'bulb',
          },
          {
            title: 'n = −1',
            lines: ['111 … 111', 'uint: all 64 switches on', '64 looks, 64 lights'],
            value: '64',
            tone: 'orange',
            icon: 'bulb',
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: '44 has three lights on',
      tone: 'green',
      body: [
        '101100 has a 1 in the 32s, the 8s and the 4s place. Six looks, and three of them found a light: [[green|3]].',
      ],
      scene: {
        kind: 'array',
        headline: '44 = 32 + 8 + 4',
        showIndex: false,
        rows: [
          { label: 'worth', values: [32, 16, 8, 4, 2, 1] },
          { label: 'n = 44', values: b44 },
        ],
        frames: [
          {
            hint: 'Three lit switches: worth 32, 8 and 4. They add up to 44.',
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 2, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'answer', value: '3', tone: 'green' },
              { label: 'looks', value: '6' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Looks vs moves',
      title: 'When the looks add up',
      tone: 'orange',
      body: [
        'This way pays one look per switch up to the highest light, lit or dark. A number with one light far up, like 2⁴⁰, costs [[orange|41 looks]]; the trick needs just 1 move.',
        'When every switch is lit, as in −1, both need 64.',
      ],
      note: 'At most 64 looks for a 64-bit int, so it is never slow, only sometimes wasteful.',
      scene: {
        kind: 'growth',
        headline: 'Switch-by-switch looks vs lit-only moves',
        rows: [
          { left: 'n = 44', right: '6 looks vs 3 moves' },
          { left: 'n = 2⁴⁰', right: '41 looks vs 1 move' },
          { left: 'n = −1', right: '64 looks vs 64 moves' },
        ],
        mood: 'worried',
        footer: 'Few lights, high up: the trick wins by far.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'uint(n) turns the number into plain switches. The loop adds the last switch to count, then slides the row right, until value is 0.',
      ],
      scene: {
        kind: 'code',
        code: 'func countSetBitsInNumber(n int) int {\n\tvalue := uint(n)\n\tcount := 0\n\tfor value != 0 {\n\t\tcount += int(value & 1)\n\t\tvalue >>= 1\n\t}\n\treturn count\n}',
        notes: [
          {
            match: 'value := uint(n)',
            note: 'plain switches: −1 is 64 lit ones',
            tone: 'orange',
            role: 'setup',
            why: 'Sliding a negative int would copy the sign bit in forever; as uint, −1 slides to 0 after 64 looks.',
          },
          {
            match: 'count := 0',
            note: 'no lights counted yet',
            tone: 'blue',
            role: 'setup',
            why: 'The tally grows by one for each lit switch that falls off.',
          },
          {
            match: 'for value != 0',
            note: 'a light is still on somewhere',
            tone: 'blue',
            role: 'loop',
            why: 'Once every light has slid off the row is dark; 44 takes 6 looks, one per switch up to the top lit one.',
          },
          {
            match: 'count += int(value & 1)',
            note: 'look at the last switch',
            tone: 'green',
            role: 'update',
            why: 'Adding the last bit counts it without an if: dark adds 0, lit adds 1. Dark ones cost a look too.',
          },
          {
            match: 'value >>= 1',
            note: 'slide right: the last one falls off',
            tone: 'purple',
            role: 'move',
            why: 'Sliding right halves the number, 44 → 22 → 11, so the next switch becomes the last one.',
          },
          {
            match: 'return count',
            note: '44 → 3',
            tone: 'green',
            role: 'result',
            why: 'Three lit switches fell off the end: 101100 has three 1s.',
          },
        ],
        cost: {
          time: 'one look per switch up to the top light → O(w)',
          space: 'value and count → O(1)',
        },
      },
    },
  ],
};

export default spec;
