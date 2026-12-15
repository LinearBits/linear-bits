import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: nums = [4, 1, 2, 1, 2] → 4.
 * Trace from the catalog solution (bag = numbers still waiting for a twin):
 *   v=4: acc 0 ^ 4 = 4 (100)  bag 4
 *   v=1: acc 4 ^ 1 = 5 (101)  bag 4 1
 *   v=2: acc 5 ^ 2 = 7 (111)  bag 4 1 2
 *   v=1: acc 7 ^ 1 = 6 (110)  bag 4 2
 *   v=2: acc 6 ^ 2 = 4 (100)  bag 4  → 4.
 * Bit columns: 4s column has one 1 → 1; 2s and 1s columns have two 1s each → 0 → 100 = 4.
 */

const nums = [4, 1, 2, 1, 2];
const bits: (number | string)[][] = [
  [1, 0, 0],
  [0, 0, 1],
  [0, 1, 0],
  [0, 0, 1],
  [0, 1, 0],
  ['', '', ''],
];
const withAcc = (acc: (number | string)[]) => [...bits.slice(0, 5), acc];

const spec: ScribbleSpec = {
  itemId: 'prep-math-find-single-number',
  title: 'How Find Single Number works',
  kicker: 'A drawer of socks, every one with a twin but one',
  steps: [
    {
      id: 'story',
      label: 'The sock drawer',
      title: 'Find the sock with no twin',
      tone: 'teal',
      body: [
        'A drawer holds five numbered socks: 4, 1, 2, 1, 2. Every number comes in a **pair**, except one lonely sock.',
        'Find the [[pink|lonely sock]]. Here it is 4. Can we find it while holding just one number in our head?',
      ],
      note: 'Every other number shows up exactly twice. The lonely one shows up exactly once.',
      scene: {
        kind: 'story',
        headline: 'Which sock has no partner?',
        props: [
          { icon: 'box', label: 'Sock drawer', sub: '4 1 2 1 2', tone: 'orange', badge: '5' },
          { icon: 'magnifier', label: 'Pair them up', sub: 'twins go away', tone: 'blue' },
          { icon: 'gift', label: 'Lonely sock', sub: 'no twin', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'There is always exactly one lonely sock.',
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways',
      title: 'Three ways to find the lonely sock',
      tone: 'pink',
      body: [
        'A tally sheet works: count every number, then pick the one with count 1. But it needs room for every number.',
        'Sorting puts twins side by side, but sorting is slow. **XOR** cancels twins as it goes and keeps just [[green|one number]].',
      ],
      scene: {
        kind: 'cards',
        headline: 'Find the number that appears once',
        cards: [
          {
            title: 'Tally sheet',
            lines: ['count each number', 'find count 1', 'needs a big sheet'],
            value: 'n room',
            tone: 'orange',
            icon: 'scroll',
          },
          {
            title: 'Sort first',
            lines: ['twins line up', 'scan for a single', 'sorting is slow'],
            value: 'slow',
            tone: 'red',
            icon: 'chart',
          },
          {
            title: 'XOR it all',
            lines: ['twins cancel', 'one pass', 'one number kept'],
            value: '4 ✓',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'xor',
      label: 'What XOR does',
      title: 'XOR: twins vanish',
      tone: 'purple',
      body: [
        'XOR (written **^**) compares two numbers switch by switch: the same gives 0, different gives 1.',
        'So a number XOR itself is [[purple|0]]: twins vanish. And a number XOR 0 stays the same.',
      ],
      scene: {
        kind: 'array',
        headline: 'XOR, one switch at a time',
        showIndex: false,
        rows: [
          { label: 'a', values: [0, 0, 1] },
          { label: 'b', values: [0, 0, 1] },
          { label: 'a ^ b', values: [0, 0, 0] },
        ],
        frames: [
          {
            hint: '1 ^ 1: every switch matches, so the answer is 0. Twins vanish.',
            marks: [{ row: 2, from: 0, to: 2, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'a', value: '1' },
              { label: 'b', value: '1' },
              { label: 'a ^ b', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: '4 ^ 0: 0 has no switches on, so 4 comes out unchanged.',
            fresh: true,
            values: [
              [1, 0, 0],
              [0, 0, 0],
              [1, 0, 0],
            ],
            marks: [{ row: 2, from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'a', value: '4' },
              { label: 'b', value: '0' },
              { label: 'a ^ b', value: '4', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'columns',
      label: 'Switch columns',
      title: 'Why order does not matter',
      tone: 'orange',
      body: [
        'Write every sock as switches, one row each. XOR of them all works **column by column**: an even number of 1s gives 0, an odd number gives 1.',
        'Twins always add two 1s to the same columns, so they never change the answer. Only the [[pink|lonely sock]] is left showing.',
      ],
      note: 'Columns are worth 4, 2 and 1. Swapping the rows around changes nothing, so the order of the socks does not matter.',
      scene: {
        kind: 'grid',
        headline: 'Count the 1s in each column',
        rowLabels: ['4', '1', '2', '1', '2', 'all'],
        colLabels: ['4s', '2s', '1s'],
        cells: bits,
        frames: [
          { hint: 'Five socks as switches. The bottom row will hold the XOR of them all.' },
          {
            hint: '1s column: two 1s (both socks numbered 1). Even, so 0.',
            values: withAcc(['', '', 0]),
            marks: [
              { r: 1, c: 2, tone: 'blue', style: 'fill' },
              { r: 3, c: 2, tone: 'blue', style: 'fill' },
              { r: 5, c: 2, tone: 'blue', style: 'ring' },
            ],
          },
          {
            hint: '2s column: two 1s (both socks numbered 2). Even, so 0.',
            values: withAcc(['', 0, 0]),
            marks: [
              { r: 2, c: 1, tone: 'blue', style: 'fill' },
              { r: 4, c: 1, tone: 'blue', style: 'fill' },
              { r: 5, c: 1, tone: 'blue', style: 'ring' },
            ],
          },
          {
            hint: '4s column: just one 1, from the lonely 4. Odd, so 1. The bottom row reads 100 = 4.',
            values: withAcc([1, 0, 0]),
            marks: [
              { r: 0, c: 0, tone: 'pink', style: 'fill' },
              { r: 5, c: 0, c2: 2, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'all XOR', value: '100 = 4', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'One pass',
      title: 'XOR the socks one by one',
      tone: 'blue',
      body: [
        '[[blue|acc]] starts at 0. Each sock is XORed into it. The bag strip shows the socks still waiting for their twin.',
      ],
      note: 'acc is always the XOR of what is in the bag: 4 ^ 1 ^ 2 = 7.',
      scene: {
        kind: 'array',
        headline: 'acc ^= v',
        rows: [{ label: 'socks', values: nums }],
        frames: [
          {
            hint: 'Start: acc = 0. The bag is empty.',
            board: [{ label: 'acc', value: '0' }],
          },
          {
            hint: 'Sock 4 goes in. acc = 0 ^ 4 = 4.',
            pointers: [{ at: 0, label: 'v', tone: 'blue' }],
            strip: { label: 'bag', items: ['4'] },
            board: [{ label: 'acc', value: '0 ^ 4 = 4', tone: 'blue' }],
          },
          {
            hint: 'Sock 1 goes in, no twin yet. acc = 4 ^ 1 = 5.',
            pointers: [{ at: 1, label: 'v', tone: 'blue' }],
            strip: { label: 'bag', items: ['4', '1'] },
            board: [{ label: 'acc', value: '4 ^ 1 = 5', tone: 'blue' }],
          },
          {
            hint: 'Sock 2 goes in, no twin yet. acc = 5 ^ 2 = 7.',
            pointers: [{ at: 2, label: 'v', tone: 'blue' }],
            strip: { label: 'bag', items: ['4', '1', '2'] },
            board: [{ label: 'acc', value: '5 ^ 2 = 7', tone: 'blue' }],
          },
          {
            hint: 'The second 1 meets its twin: both vanish. acc = 7 ^ 1 = 6.',
            pointers: [{ at: 3, label: 'v', tone: 'blue' }],
            marks: [
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'bag', items: ['4', '2'] },
            board: [{ label: 'acc', value: '7 ^ 1 = 6', tone: 'blue' }],
          },
          {
            hint: 'The second 2 meets its twin: both vanish. acc = 6 ^ 2 = 4.',
            pointers: [{ at: 4, label: 'v', tone: 'blue' }],
            marks: [
              { from: 1, to: 4, tone: 'faint', style: 'cross' },
              { from: 0, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'bag', items: ['4'] },
            board: [{ label: 'acc', value: '6 ^ 2 = 4', tone: 'green' }],
            say: { text: 'only the lonely 4 is left in the bag', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The lonely sock is 4',
      tone: 'green',
      body: [
        'Both 1s cancelled and both 2s cancelled. What is left in acc is the sock with no twin: [[green|4]].',
      ],
      scene: {
        kind: 'array',
        headline: 'Twins cancel, one sock stays',
        showIndex: false,
        rows: [{ label: 'socks', values: nums }],
        frames: [
          {
            hint: 'The pairs of 1s and 2s are crossed out. Only the 4 has no twin.',
            marks: [
              { from: 1, to: 4, tone: 'faint', style: 'cross' },
              { from: 0, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '4', tone: 'green' }],
            say: { text: 'one pass, one number held ✓', tone: 'green' },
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
        'acc is the magic bag. Every sock is XORed into it, twins cancel, and the lonely sock is what remains.',
      ],
      scene: {
        kind: 'code',
        code: 'func findSingleNumber(nums []int) int {\n\tacc := 0\n\tfor _, v := range nums {\n\t\tacc ^= v\n\t}\n\treturn acc\n}\n',
        notes: [
          {
            match: 'acc := 0',
            note: 'the bag starts empty',
            tone: 'blue',
            role: 'setup',
            why: 'A number XOR 0 is itself, so starting at 0 lets the first sock land in the bag unchanged.',
          },
          {
            match: 'for _, v := range nums',
            note: 'take each sock in turn',
            tone: 'orange',
            role: 'loop',
            why: 'One pass is enough because XOR does not care about order: twins cancel wherever they sit.',
          },
          {
            match: 'acc ^= v',
            note: 'XOR it in: twins vanish',
            tone: 'purple',
            role: 'update',
            why: 'The second 1 cancels the first 1 and the second 2 cancels the first 2, all with one number of memory.',
          },
          {
            match: 'return acc',
            note: 'only the lonely sock is left',
            tone: 'green',
            role: 'result',
            why: 'Every pair has cancelled, so acc holds the sock with no twin: [[green|4]].',
          },
        ],
        cost: {
          time: 'one pass over the socks → O(n)',
          space: 'one number, acc → O(1)',
        },
      },
    },
  ],
};

export default spec;
