import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): a = "1101" (13), b = "111" (7) → "10100" (20).
 * The Go variant, run instrumented:
 *   left.SetString("1101", 2) → 13 (1 word), right.SetString("111", 2) → 7 (1 word)
 *   Add → 20 (1 word), Text(2) → "10100"
 * What the library does inside (math/big natconv.go / arith), drawn as plain numbers:
 *   scan:   each digit does value = value × 2 + bit → "1101": 1, 3, 6, 13; "111": 1, 3, 7
 *   add:    word by word with a carry; 13 + 7 = 20 fits in one word, no carry out
 *   format: lowest bit written at the right end, then halve: 20:0 10:0 5:1 2:0 1:1 → "10100"
 * A 10,000-bulb strip needs ⌈10000 / 64⌉ = 157 words.
 */

const bits = ['1', '1', '0', '1'];

const spec: ScribbleSpec = {
  itemId: 'prep-math-add-binary',
  solution: {
    approachId: 'arbitrary-precision-sum',
    label: 'Arbitrary-precision sum',
    file: 'variants/arbitrary-precision-sum.go',
  },
  title: 'Add Binary with a big-number library',
  kicker: 'Turn both strips into numbers that never overflow, add, and print in base 2',
  steps: [
    {
      id: 'story',
      label: 'Two light strips',
      title: 'Add two numbers made of lights',
      tone: 'teal',
      body: [
        'Two strips of fairy lights spell numbers in binary: a lit bulb is [[orange|1]], a dark bulb is 0. Strip a reads **1101** and strip b reads **111**.',
        'Make a third strip that shows their sum, also in binary.',
      ],
      note: '1101 is 13 and 111 is 7, so the answer should be 20.',
      scene: {
        kind: 'story',
        headline: 'What is 1101 + 111 in binary?',
        props: [
          { icon: 'bulb', label: 'Strip a', sub: '1101', tone: 'orange' },
          { icon: 'bulb', label: 'Strip b', sub: '111', tone: 'blue' },
          { icon: 'magnifier', label: 'a + b', sub: 'in binary?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'plus', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: let a big-number library do the adding.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Add by hand, or let a library add?',
      tone: 'pink',
      body: [
        'The main way adds the strips column by column, right to left, passing a carry along.',
        'Turning the strips into ordinary numbers breaks past 64 bulbs. But Go’s **math/big** has [[green|big.Int]], a number with no size limit. So this way converts, adds and converts back.',
      ],
      note: 'Same O(n) speed. The code is three lines, but the bulbs are read in, added and written out.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to add the strips',
        cards: [
          {
            title: 'Column addition',
            lines: ['right to left, with a carry', 'one bulb pair at a time', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Big-number sum',
            lines: ['read both into big.Int', 'add the two numbers', 'write the sum in base 2'],
            value: 'O(n)',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
        footer: 'Here we follow the library. It does the carrying for us.',
      },
    },
    {
      id: 'plan',
      label: 'Read, add, write',
      title: 'A number that grows as big as it needs',
      tone: 'orange',
      body: [
        'A big.Int keeps its number in 64-bit **words**, as many as the number needs. A 10,000-bulb strip simply takes 157 words, so nothing ever overflows.',
        'The plan has three stations: [[orange|read]] each strip in base 2, [[green|add]] the two numbers, [[pink|write]] the sum out in base 2.',
      ],
      note: 'SetString reads, Add adds, Text(2) writes.',
      scene: {
        kind: 'story',
        headline: 'Read in, add, write out',
        props: [
          { icon: 'bulb', label: 'Strips', sub: '1101 and 111', tone: 'orange' },
          { icon: 'box', label: 'big.Ints', sub: '13 and 7', tone: 'blue' },
          { icon: 'robot', label: 'Add', sub: '13 + 7 = 20', tone: 'green' },
          { icon: 'bulb', label: 'New strip', sub: '10100', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'SetString', tone: 'orange' },
          { from: 1, to: 2, label: 'Add', tone: 'green' },
          { from: 2, to: 3, label: 'Text(2)', tone: 'pink' },
        ],
        footer: 'A big.Int never overflows: it just uses more words.',
      },
    },
    {
      id: 'read-in',
      label: 'Read the strips',
      title: 'Each bulb doubles the total, then adds',
      tone: 'blue',
      body: [
        'SetString(a, 2) reads the bulbs from the **left**. Every new bulb [[blue|doubles]] what it has so far and adds itself: 0 or 1.',
        'That is how a counter in base 2 works: shifting everything one place left is the same as times 2.',
      ],
      note: 'Inside, Go packs many bulbs into a word before it multiplies — the result is the same.',
      scene: {
        kind: 'array',
        headline: 'Reading "1101" in base 2',
        rows: [
          { label: 'bulbs', values: bits },
          { label: 'so far', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start reading "1101" from the left. The number so far is 0.',
            pointers: [{ row: 0, at: 0, label: 'read', tone: 'blue' }],
            board: [{ label: 'so far', value: '0', tone: 'blue' }],
          },
          {
            hint: 'Bulb 1: 0 × 2 + 1 = 1.',
            values: [bits, [1, '', '', '']],
            pointers: [{ row: 0, at: 0, label: 'read', tone: 'blue' }],
            marks: [{ row: 1, from: 0, tone: 'blue', style: 'fill' }],
            board: [{ label: 'so far', value: '0 × 2 + 1 = 1', tone: 'blue' }],
          },
          {
            hint: 'Bulb 1: 1 × 2 + 1 = 3.',
            values: [bits, [1, 3, '', '']],
            pointers: [{ row: 0, at: 1, label: 'read', tone: 'blue' }],
            marks: [{ row: 1, from: 1, tone: 'blue', style: 'fill' }],
            board: [{ label: 'so far', value: '1 × 2 + 1 = 3', tone: 'blue' }],
          },
          {
            hint: 'Bulb 0: 3 × 2 + 0 = 6. A dark bulb still doubles the total.',
            values: [bits, [1, 3, 6, '']],
            pointers: [{ row: 0, at: 2, label: 'read', tone: 'blue' }],
            marks: [{ row: 1, from: 2, tone: 'blue', style: 'fill' }],
            board: [{ label: 'so far', value: '3 × 2 + 0 = 6', tone: 'blue' }],
          },
          {
            hint: 'Bulb 1: 6 × 2 + 1 = 13. Strip a is the number 13.',
            values: [bits, [1, 3, 6, 13]],
            pointers: [{ row: 0, at: 3, label: 'read', tone: 'blue' }],
            marks: [{ row: 1, from: 3, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'so far', value: '6 × 2 + 1 = 13', tone: 'blue' },
              { label: 'a', value: '13', tone: 'orange' },
            ],
          },
          {
            hint: 'Strip b, "111", the same way: 1, then 3, then 7. Strip b is the number 7.',
            values: [
              ['1', '1', '1', ''],
              [1, 3, 7, ''],
            ],
            fresh: true,
            marks: [{ row: 1, from: 2, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'a', value: '13', tone: 'orange' },
              { label: 'b', value: '7', tone: 'blue' },
            ],
            say: { text: 'two numbers, each in one word', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'add',
      label: 'Add the numbers',
      title: 'Add goes word by word',
      tone: 'green',
      body: [
        'Add is column addition too, but each column is a whole [[green|64-bit word]], and the computer adds a word in one step. A carry out of one word goes into the next.',
        '13, 7 and 20 each fit in one word, so here the whole sum is a single add.',
      ],
      note: 'With 10,000 bulbs there would be 157 word columns instead of 10,000 bulb columns.',
      scene: {
        kind: 'array',
        headline: '13 + 7 in one word',
        showIndex: false,
        rows: [
          { label: 'a', values: [13] },
          { label: 'b', values: [7] },
          { label: 'a + b', values: ['?'] },
        ],
        frames: [
          {
            hint: 'a = 13 and b = 7, one word each.',
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 1, from: 0, tone: 'blue', style: 'ring' },
            ],
            board: [{ label: 'words', value: '1 each', tone: 'teal' }],
          },
          {
            hint: 'One word add: 13 + 7 = 20. Nothing carries out of the word.',
            values: [[13], [7], [20]],
            marks: [{ row: 2, from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'sum', value: '13 + 7 = 20', tone: 'green' },
              { label: 'carry out', value: '0', tone: 'orange' },
            ],
            say: { text: 'the library did the carrying', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'write-out',
      label: 'Write it out',
      title: 'Print 20 in base 2, lowest bit first',
      tone: 'purple',
      body: [
        'Text(2) peels off the lowest bit (is the number odd?) and writes it at the [[purple|right end]]. Then it halves the number and moves one box left.',
        'It stops when the number reaches 0.',
      ],
      note: 'Writing from the right means no flip is needed at the end.',
      scene: {
        kind: 'array',
        headline: 'Writing 20 as bulbs',
        rows: [{ label: 'out', values: ['', '', '', '', ''] }],
        frames: [
          {
            hint: 'Start with the number 20 and an empty strip.',
            board: [{ label: 'number', value: '20', tone: 'green' }],
          },
          {
            hint: '20 is even: the last bulb is 0. Halve: 10.',
            values: [['', '', '', '', '0']],
            pointers: [{ at: 4, label: 'write', tone: 'purple' }],
            board: [
              { label: 'bit', value: '0', tone: 'purple' },
              { label: 'number', value: '20 → 10', tone: 'green' },
            ],
          },
          {
            hint: '10 is even: 0. Halve: 5.',
            values: [['', '', '', '0', '0']],
            pointers: [{ at: 3, label: 'write', tone: 'purple' }],
            board: [
              { label: 'bit', value: '0', tone: 'purple' },
              { label: 'number', value: '10 → 5', tone: 'green' },
            ],
          },
          {
            hint: '5 is odd: 1. Halve: 2.',
            values: [['', '', '1', '0', '0']],
            pointers: [{ at: 2, label: 'write', tone: 'purple' }],
            board: [
              { label: 'bit', value: '1', tone: 'purple' },
              { label: 'number', value: '5 → 2', tone: 'green' },
            ],
          },
          {
            hint: '2 is even: 0. Halve: 1.',
            values: [['', '0', '1', '0', '0']],
            pointers: [{ at: 1, label: 'write', tone: 'purple' }],
            board: [
              { label: 'bit', value: '0', tone: 'purple' },
              { label: 'number', value: '2 → 1', tone: 'green' },
            ],
          },
          {
            hint: '1 is odd: 1. Halve: 0, so stop. The strip reads 10100.',
            values: [['1', '0', '1', '0', '0']],
            pointers: [{ at: 0, label: 'write', tone: 'purple' }],
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [
              { label: 'bit', value: '1', tone: 'purple' },
              { label: 'number', value: '1 → 0', tone: 'green' },
            ],
            say: { text: 'return "10100"', tone: 'pink' },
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
        '1101 + 111 = [[pink|10100]]. In ordinary numbers: 13 + 7 = 20, and 10100 is 16 + 4 = 20.',
        'The same three lines work for strips of 10,000 bulbs: the big.Ints just use more words.',
      ],
      note: 'Answer: "10100".',
      scene: {
        kind: 'array',
        headline: '1101 + 111 = 10100',
        showIndex: false,
        rows: [
          { label: 'a', values: ['', '1', '1', '0', '1'] },
          { label: 'b', values: ['', '', '1', '1', '1'] },
          { label: 'sum', values: ['1', '0', '1', '0', '0'] },
        ],
        frames: [
          {
            hint: 'The sum strip is one bulb longer than a: 20 needs five bulbs.',
            marks: [{ row: 2, from: 0, to: 4, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'a', value: '1101 = 13', tone: 'orange' },
              { label: 'b', value: '111 = 7', tone: 'blue' },
              { label: 'sum', value: '10100 = 20', tone: 'pink' },
            ],
            say: { text: '13 + 7 = 20 ✓', tone: 'green' },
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
        'Two empty big.Ints read the strips in base 2. One more big.Int holds the sum, and Text(2) writes it back out as bulbs.',
      ],
      note: 'SetString also reports whether the text was valid; this code trusts its input.',
      scene: {
        kind: 'code',
        code: 'import "math/big"\n\nfunc addBinary(a string, b string) string {\n\tleft := new(big.Int)\n\tright := new(big.Int)\n\tleft.SetString(a, 2)\n\tright.SetString(b, 2)\n\treturn new(big.Int).Add(left, right).Text(2)\n}\n',
        notes: [
          {
            match: 'import "math/big"',
            note: 'Go’s big-number library',
            tone: 'teal',
            role: 'setup',
            why: 'The library already knows column addition for numbers of any length, so this method writes none of it.',
          },
          {
            match: 'left := new(big.Int)',
            note: 'a big number for a, starting at 0',
            tone: 'orange',
            role: 'setup',
            why: 'A big.Int grows as many words as it needs, so even a 10,000-bulb strip fits.',
          },
          {
            match: 'right := new(big.Int)',
            note: 'and one for b',
            tone: 'blue',
            role: 'setup',
            why: 'b needs its own big number to be read into before the two can be added.',
          },
          {
            match: 'left.SetString(a, 2)',
            note: 'read "1101" in base 2 → 13',
            tone: 'orange',
            role: 'update',
            why: 'Base 2 tells it each bulb doubles the total, then adds: 1, 3, 6, [[orange|13]].',
          },
          {
            match: 'right.SetString(b, 2)',
            note: 'read "111" in base 2 → 7',
            tone: 'blue',
            role: 'update',
            why: 'Same reading for b: 1, 3, [[blue|7]]. This costs a pass over the text the hand method skips.',
          },
          {
            match: 'return new(big.Int).Add(left, right).Text(2)',
            note: '13 + 7 = 20, written as "10100"',
            tone: 'green',
            role: 'result',
            why: 'Add carries word by word, then Text(2) writes 20 back as bulbs: three short calls, same O(n).',
          },
        ],
        cost: {
          time: 'read, add and write: each pass is O(n)',
          space: 'two big numbers and their sum → O(n)',
        },
      },
    },
  ],
};

export default spec;
