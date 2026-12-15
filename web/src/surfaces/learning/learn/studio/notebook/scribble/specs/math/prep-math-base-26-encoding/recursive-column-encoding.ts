import type { ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): n = 728 → "AAZ".
 * The Go variant, run instrumented (each call asks for the front letters before it writes):
 *   down: enc(728): n−1 = 727 → asks enc(27); enc(27): n−1 = 26 → asks enc(1);
 *         enc(1): n−1 = 0 → asks enc(0); enc(0) → ""
 *   up:   enc(1):   "" + 'A' (0 % 26 = 0)    = "A"
 *         enc(27):  "A" + 'A' (26 % 26 = 0)  = "AA"
 *         enc(728): "AA" + 'Z' (727 % 26 = 25) = "AAZ"
 * Glues build labels of length 1, 2, 3 → about 1 + 2 + 3 = 6 letters written.
 * The longest label a Go int can need is 14 letters (math.MaxInt64 → "CRPXNLSKVLJFHG").
 */

const ns = [728, 27, 1, 0];
const gives = (...known: SpecCell[]): SpecCell[][] => [
  ns,
  [...Array<SpecCell>(4 - known.length).fill('?'), ...known],
];

const spec: ScribbleSpec = {
  itemId: 'prep-math-base-26-encoding',
  solution: {
    approachId: 'recursive-column-encoding',
    label: 'Recursive column encoding',
    file: 'variants/recursive-column-encoding.go',
  },
  title: 'Base 26 by asking for the front',
  kicker: 'A helper writes the front letters, then the last letter is glued on the end',
  steps: [
    {
      id: 'story',
      label: 'Column labels',
      title: 'Which label sits on column 728?',
      tone: 'teal',
      body: [
        'A spreadsheet names its columns with letters: A, B, …, Z, then AA, AB, …, AZ, BA, and so on.',
        'Given a column **number** n, return its **label**. Column 1 is A, column 26 is Z, column 27 is AA. What is column [[teal|728]]?',
      ],
      note: 'n is always 1 or more.',
      scene: {
        kind: 'story',
        headline: 'Number in, letters out',
        props: [
          { icon: 'chart', label: 'Spreadsheet', sub: 'A … Z, AA, AB …', tone: 'green' },
          { icon: 'ticket', label: 'Column 728', sub: 'a number', tone: 'orange' },
          { icon: 'letters', label: 'Its label', sub: 'which letters?', tone: 'pink' },
        ],
        arrows: [{ from: 1, to: 2, label: 'encode', tone: 'faint', dashed: true }],
        footer: 'This time: a helper writes the front letters first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Peel and flip, or ask for the front?',
      tone: 'pink',
      body: [
        'The main way is a loop: subtract 1, peel off the last letter with % 26, divide by 26, and repeat. The letters come out last one first, so it flips them at the end.',
        'This way asks a [[green|helper]] for all the letters in front, then glues the last letter on. They come out in order, but every glue builds a new string.',
      ],
      note: 'd is the number of letters. Labels are short, so both are quick here.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to spell column 728',
        cards: [
          {
            title: 'Peel and flip',
            lines: ['peel the last letter', 'letters come out backwards', 'the main way'],
            value: 'O(d)',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Helper first',
            lines: [
              'helper writes the front',
              'then glue the last letter',
              'each glue copies the front',
            ],
            value: 'O(d²)',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'Here we follow the helpers.',
      },
    },
    {
      id: 'front-and-last',
      label: 'Front + last',
      title: 'A label is its front, plus one letter',
      tone: 'orange',
      body: [
        'There is no zero letter, so first subtract 1: then A…Z line up with the remainders [[orange|0…25]]. (n − 1) % 26 names the **last** letter.',
        '(n − 1) / 26 is the column number of everything **in front** of it: a smaller job of exactly the same kind.',
      ],
      note: 'label(728) = label(27) + "Z", and label(27) = label(1) + "A".',
      scene: {
        kind: 'array',
        headline: 'label(728) = label(27) + Z',
        rows: [{ label: 'label', values: ['A', 'A', 'Z'] }],
        frames: [
          {
            hint: '728 − 1 = 727, and 727 % 26 = 25 → Z. That is the last letter.',
            marks: [{ from: 2, tone: 'green', style: 'ring' }],
            board: [
              { label: 'n − 1', value: '727', tone: 'blue' },
              { label: 'last', value: '25 → Z', tone: 'green' },
            ],
          },
          {
            hint: 'The front is the label of 727 / 26 = 27. Hand that to a helper.',
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'front', value: 'label(27)', tone: 'blue' },
              { label: 'last', value: 'Z', tone: 'green' },
            ],
            say: { text: 'front first, then glue the Z on', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk-down',
      label: 'Calls go down',
      title: 'Each call asks for its front first',
      tone: 'green',
      body: [
        'enc(728) (short for base26Encoding) cannot write Z yet: the front must come first. So it calls enc(27) and **waits**. enc(27) waits for enc(1), which waits for enc(0).',
        'The waiting calls pile up on a [[green|stack]] until n reaches 0.',
      ],
      note: 'Each call does n−1 first and keeps that n for its own letter.',
      scene: {
        kind: 'array',
        headline: 'Column numbers: 728, 27, 1, 0',
        showIndex: false,
        rows: [
          { label: 'n', values: ns },
          { label: 'gives', values: ['?', '?', '?', '?'] },
        ],
        frames: [
          {
            hint: 'enc(728): 728 − 1 = 727. It asks for the front, 727 / 26 = 27.',
            pointers: [{ row: 0, at: 0, label: 'call', tone: 'blue' }],
            strip: { label: 'stack', items: ['728'] },
            board: [
              { label: 'n − 1', value: '727', tone: 'blue' },
              { label: 'asks for', value: '727 / 26 = 27', tone: 'green' },
            ],
          },
          {
            hint: 'enc(27): 27 − 1 = 26. It asks for 26 / 26 = 1.',
            pointers: [{ row: 0, at: 1, label: 'call', tone: 'blue' }],
            hops: [{ row: 0, from: 0, to: 1, tone: 'green', label: '− 1, ÷ 26' }],
            strip: { label: 'stack', items: ['728', '27'] },
            board: [
              { label: 'n − 1', value: '26', tone: 'blue' },
              { label: 'asks for', value: '26 / 26 = 1', tone: 'green' },
            ],
          },
          {
            hint: 'enc(1): 1 − 1 = 0. It asks for 0 / 26 = 0.',
            pointers: [{ row: 0, at: 2, label: 'call', tone: 'blue' }],
            hops: [{ row: 0, from: 1, to: 2, tone: 'green', label: '− 1, ÷ 26' }],
            strip: { label: 'stack', items: ['728', '27', '1'] },
            board: [
              { label: 'n − 1', value: '0', tone: 'blue' },
              { label: 'asks for', value: '0 / 26 = 0', tone: 'green' },
            ],
          },
          {
            hint: 'enc(0): no column is left, so it hands back the empty label "".',
            values: gives('""'),
            pointers: [{ row: 0, at: 3, label: 'call', tone: 'blue' }],
            hops: [{ row: 0, from: 2, to: 3, tone: 'green', label: '− 1, ÷ 26' }],
            marks: [{ row: 1, from: 3, tone: 'green', style: 'ring' }],
            strip: { label: 'stack', items: ['728', '27', '1', '0'] },
            board: [{ label: 'gives', value: '"" (empty)', tone: 'green' }],
            say: { text: 'four calls deep, not one letter yet', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'walk-up',
      label: 'Letters come up',
      title: 'Glue one letter on the way back',
      tone: 'blue',
      body: [
        'Now the waiting calls finish, top first. Each one takes the front it got back and glues its own letter, [[pink|’A’ + (n − 1) % 26]], on the end.',
        'The letters come out in reading order, so nothing needs flipping.',
      ],
      note: 'Every glue makes a brand-new string: "A", then "AA", then "AAZ".',
      scene: {
        kind: 'array',
        headline: 'Labels climb back: A, AA, AAZ',
        showIndex: false,
        rows: [
          { label: 'n', values: ns },
          { label: 'gives', values: gives('""')[1]! },
        ],
        frames: [
          {
            hint: 'enc(0) gave "" and left the stack. enc(1) is on top again, with n − 1 = 0.',
            pointers: [{ row: 0, at: 2, label: 'call', tone: 'blue' }],
            marks: [{ row: 1, from: 3, tone: 'green', style: 'done' }],
            strip: { label: 'stack', items: ['728', '27', '1'] },
            board: [{ label: 'front', value: '""', tone: 'blue' }],
          },
          {
            hint: 'enc(1): "" + letter 0 % 26 = 0 → A. It gives "A".',
            values: gives('A', '""'),
            pointers: [{ row: 0, at: 2, label: 'call', tone: 'blue' }],
            marks: [
              { row: 1, from: 2, tone: 'pink', style: 'fill' },
              { row: 1, from: 3, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['728', '27', '1'] },
            board: [
              { label: 'front', value: '""', tone: 'blue' },
              { label: 'last', value: '0 → A', tone: 'pink' },
            ],
          },
          {
            hint: 'enc(27): "A" + letter 26 % 26 = 0 → A. It gives "AA".',
            values: gives('AA', 'A', '""'),
            pointers: [{ row: 0, at: 1, label: 'call', tone: 'blue' }],
            marks: [
              { row: 1, from: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, to: 3, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['728', '27'] },
            board: [
              { label: 'front', value: '"A"', tone: 'blue' },
              { label: 'last', value: '0 → A', tone: 'pink' },
            ],
          },
          {
            hint: 'enc(728): "AA" + letter 727 % 26 = 25 → Z. It gives "AAZ".',
            values: gives('AAZ', 'AA', 'A', '""'),
            pointers: [{ row: 0, at: 0, label: 'call', tone: 'blue' }],
            marks: [
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
              { row: 1, from: 1, to: 3, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['728'] },
            board: [
              { label: 'front', value: '"AA"', tone: 'blue' },
              { label: 'last', value: '25 → Z', tone: 'pink' },
            ],
            say: { text: 'already in order: no flip needed', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer, then check it',
      tone: 'pink',
      body: [
        'The first call hands back [[pink|AAZ]]. Check with letters as 1 to 26: A × 676 + A × 26 + Z × 1 = 676 + 26 + 26 = **728**.',
      ],
      note: 'Answer: "AAZ". Four calls, three letters glued.',
      scene: {
        kind: 'array',
        headline: 'AAZ = 676 + 26 + 26',
        showIndex: false,
        rows: [
          { label: 'letter', values: ['A', 'A', 'Z'] },
          { label: 'stands for', values: [1, 1, 26] },
          { label: 'place', values: [676, 26, 1] },
        ],
        frames: [
          {
            hint: 'Multiply each letter by its place and add: 676 + 26 + 26 = 728.',
            marks: [{ row: 0, from: 0, to: 2, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'sum', value: '676 + 26 + 26', tone: 'blue' },
              { label: 'column', value: '728', tone: 'pink' },
            ],
            say: { text: 'AAZ is column 728 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The glue cost',
      title: 'Every glue rewrites the front',
      tone: 'purple',
      body: [
        'front + letter builds a brand-new string, copying the front each time. The labels built are 1, 2, 3 … d letters long, so about d × d ÷ 2 letters get written: that is the [[purple|O(d²)]].',
        'But a Go int needs at most 14 letters, so even the worst case is tiny.',
      ],
      note: 'The loop way writes each letter once and flips once: O(d).',
      scene: {
        kind: 'growth',
        headline: 'Letters written by all the glues',
        rows: [
          { left: '3 letters', right: '1 + 2 + 3 = 6' },
          { left: '7 letters', right: '28 letters written' },
          { left: '14 letters', right: '105 letters written' },
        ],
        mood: 'happy',
        footer: '14 letters is the longest label a Go int can need.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'n-- is the shift by one. The call on n/26 writes the front letters, and n%26 picks the letter glued on the end.',
      ],
      note: 'No loop and no flip: the call stack does the waiting.',
      scene: {
        kind: 'code',
        code: 'func base26Encoding(n int) string {\n\tif n <= 0 {\n\t\treturn ""\n\t}\n\tn--\n\treturn base26Encoding(n/26) + string(rune(\'A\'+n%26))\n}\n',
        notes: [
          {
            match: 'if n <= 0',
            note: 'enc(0): no column left',
            tone: 'red',
            role: 'guard',
            why: 'Every call shrinks n, so it reaches 0; that is where the asking stops.',
          },
          {
            match: 'return ""',
            note: 'the empty label',
            tone: 'teal',
            role: 'result',
            why: 'Nothing is left to write, so the front of the shortest label is empty.',
          },
          {
            match: 'n--',
            note: 'shift: letters become 0…25',
            tone: 'orange',
            role: 'update',
            why: 'There is no zero letter: shifting 1…26 down to 0…25 lets % 26 pick A…Z, so 727 % 26 = 25 is Z.',
          },
          {
            match: "return base26Encoding(n/26) + string(rune('A'+n%26))",
            note: 'ask for the front, then glue on the last letter',
            tone: 'green',
            role: 'recurse',
            why: 'The call stack keeps the letters in order, so no flip is needed, but each glue copies the front: O(d²).',
          },
        ],
        cost: {
          time: 'each glue copies the front → O(d²) for d letters',
          space: 'd waiting calls and the label → O(d)',
        },
      },
    },
  ],
};

export default spec;
