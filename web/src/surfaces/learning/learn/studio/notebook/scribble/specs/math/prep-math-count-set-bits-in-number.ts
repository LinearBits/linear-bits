import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 44 (binary 101100) → 3.
 * Trace from the catalog solution:
 *   n=44 101100, n−1=43 101011, n&(n−1)=40 101000 → count 1
 *   n=40 101000, n−1=39 100111, n&(n−1)=32 100000 → count 2
 *   n=32 100000, n−1=31 011111, n&(n−1)=0  000000 → count 3, n = 0 stops.
 * Edge cases run: n = 0 → 0 (loop never runs), n = −1 → 64 (all 64 bits on in Go's int).
 */

const b44 = [1, 0, 1, 1, 0, 0];
const b43 = [1, 0, 1, 0, 1, 1];
const b40 = [1, 0, 1, 0, 0, 0];
const b39 = [1, 0, 0, 1, 1, 1];
const b32 = [1, 0, 0, 0, 0, 0];
const b31 = [0, 1, 1, 1, 1, 1];
const b0 = [0, 0, 0, 0, 0, 0];
const blank = ['', '', '', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-math-count-set-bits-in-number',
  title: 'How Count Set Bits works',
  kicker: 'A panel of light switches, and a trick that turns off one light per move',
  steps: [
    {
      id: 'story',
      label: 'The switch panel',
      title: 'How many lights are on?',
      tone: 'teal',
      body: [
        'Every number is stored as a row of tiny [[yellow|light switches]]: 1 means on, 0 means off. The number 44 is stored as **101100**.',
        'Count the switches that are on. For 44 the answer is 3. Can we count them without checking every switch?',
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
        footer: 'A real int has 64 switches. Most of them are off.',
      },
    },
    {
      id: 'two-ways',
      label: 'Every switch?',
      title: 'Check every switch, or only the lit ones?',
      tone: 'pink',
      body: [
        'The obvious way: look at all **64** switches one by one and count the lit ones.',
        'The smart way jumps straight from one lit switch to the next. It turns one light [[green|off]] each move, so it takes only as many moves as there are lights. For 44 that is 3 moves.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the lights',
        cards: [
          {
            title: 'Every switch',
            lines: ['look at switch 1, 2, 3 …', 'all 64 of them', 'even the dark ones'],
            value: '64 looks',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Lit ones only',
            lines: ['turn off the lowest light', 'count one move', 'stop when all are dark'],
            value: '3 moves',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'The n − 1 trick',
      title: 'Minus one flips the lowest light',
      tone: 'purple',
      body: [
        'Take 1 away from 44. The [[purple|lowest lit switch]] turns off, and every dark switch below it turns on: 101100 becomes 101011.',
        'Now keep only the switches that are on in **both** rows (that is **&**, AND). The lowest light is gone, and nothing else changed.',
      ],
      note: 'n & (n − 1) is n with its lowest 1 switched off.',
      scene: {
        kind: 'array',
        headline: 'n, n − 1, and both together',
        showIndex: false,
        rows: [
          { label: 'n = 44', values: b44 },
          { label: 'n − 1', values: b43 },
          { label: 'n & (n−1)', values: blank },
        ],
        frames: [
          {
            hint: '44 is 101100. Its lowest light is the fourth switch from the left.',
            marks: [{ row: 0, from: 3, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'Minus 1: that light turns off, the two 0s below it turn on.',
            marks: [
              { row: 0, from: 3, tone: 'purple', style: 'ring' },
              { row: 1, from: 3, to: 5, tone: 'purple', style: 'fill' },
            ],
          },
          {
            hint: 'AND keeps a 1 only where both rows have a 1: 101000. One light fewer.',
            values: [b44, b43, b40],
            marks: [
              { row: 2, from: 0, tone: 'green', style: 'fill' },
              { row: 2, from: 2, tone: 'green', style: 'fill' },
              { row: 2, from: 3, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'n & (n−1)', value: '40', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Lights out',
      title: 'Turn off one light per move',
      tone: 'blue',
      body: [
        'Repeat the trick: n becomes n & (n − 1), and [[blue|count]] goes up by one.',
        'When n is 0, every light is off. count is the number of lights there were.',
      ],
      scene: {
        kind: 'array',
        headline: 'n = n & (n − 1) until n is 0',
        showIndex: false,
        rows: [
          { label: 'n', values: b44 },
          { label: 'n − 1', values: blank },
          { label: 'n & (n−1)', values: blank },
        ],
        frames: [
          {
            hint: 'Start: n = 44 = 101100, count = 0.',
            board: [
              { label: 'n', value: '44' },
              { label: 'count', value: '0' },
            ],
          },
          {
            hint: 'Move 1: 44 & 43 = 40. The ringed light, 4th from the left, goes off.',
            values: [b44, b43, b40],
            marks: [{ row: 0, from: 3, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'n', value: '44 & 43 = 40' },
              { label: 'count', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'Move 2: n is 40 now. 40 & 39 = 32. The 3rd switch from the left goes off.',
            values: [b40, b39, b32],
            marks: [{ row: 0, from: 2, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'n', value: '40 & 39 = 32' },
              { label: 'count', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Move 3: n is 32. 32 & 31 = 0. The last light goes off.',
            values: [b32, b31, b0],
            marks: [{ row: 0, from: 0, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'n', value: '32 & 31 = 0' },
              { label: 'count', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'n is 0: every switch is dark. Stop. Three moves, three lights.',
            values: [b0, blank, blank],
            marks: [{ row: 0, from: 0, to: 5, tone: 'green', style: 'done' }],
            board: [
              { label: 'n', value: '0' },
              { label: 'count', value: '3', tone: 'green' },
            ],
            say: { text: 'one move per light, never a wasted look', tone: 'green' },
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
        'If n is 0 there are no lights, so the loop never runs: answer **0**.',
        'A negative number is stored in [[orange|two’s complement]]. −1 has all 64 switches on, so the trick runs 64 times and answers **64**.',
      ],
      note: 'In Go, int has 64 switches on a 64-bit computer, so −1 really gives 64.',
      scene: {
        kind: 'cards',
        headline: 'The two extremes',
        cards: [
          {
            title: 'n = 0',
            lines: ['000 … 000', 'loop never starts', 'nothing to count'],
            value: '0',
            tone: 'yellow',
            icon: 'bulb',
          },
          {
            title: 'n = −1',
            lines: ['111 … 111', 'all 64 switches on', '64 moves to go dark'],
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
        '101100 has a 1 in the 32s, the 8s and the 4s place. The trick switched them off one at a time and counted [[green|3]].',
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
            board: [{ label: 'answer', value: '3', tone: 'green' }],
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
        'The whole idea fits in one loop: switch off the lowest light, count it, repeat until every light is dark.',
      ],
      scene: {
        kind: 'code',
        code: 'func countSetBitsInNumber(n int) int {\n\tcount := 0\n\tfor n != 0 {\n\t\tn &= n - 1\n\t\tcount++\n\t}\n\treturn count\n}\n',
        notes: [
          {
            match: 'count := 0',
            note: 'no lights counted yet',
            tone: 'blue',
            role: 'setup',
            why: 'The count goes up once per light switched off, so it starts at nothing.',
          },
          {
            match: 'for n != 0',
            note: 'still a light on somewhere',
            tone: 'blue',
            role: 'loop',
            why: 'Each turn switches one light off, so the loop runs once per light: 3 times for 44, not 64.',
          },
          {
            match: 'n &= n - 1',
            note: 'switch off the lowest light',
            tone: 'purple',
            role: 'update',
            why: 'n − 1 flips the lowest 1 and the 0s below it; AND keeps the rest: 101100 → 101000 → 100000 → 0.',
          },
          {
            match: 'count++',
            note: 'one more light counted',
            tone: 'green',
            role: 'update',
            why: 'Every switched-off light is one that was on, so counting the moves counts the lights.',
          },
          {
            match: 'return count',
            note: '3 lights for 44',
            tone: 'green',
            role: 'result',
            why: 'When n is 0 all lights are dark, and count holds how many there were: [[green|3]].',
          },
        ],
        cost: {
          time: 'one move per 1 bit → O(number of 1s), at most 64',
          space: 'just count → O(1)',
        },
      },
    },
  ],
};

export default spec;
