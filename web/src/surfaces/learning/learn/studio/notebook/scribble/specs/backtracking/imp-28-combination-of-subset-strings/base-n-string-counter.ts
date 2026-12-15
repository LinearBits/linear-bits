import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: chars = "abc", k = 2 → [aa ab ac ba bb bc ca cb cc] (Go output, same order).
 * Instrumented trace: total = 3 × 3 = 9. Each code 0..8 is read as a 2-digit base-3
 * number, right dial first (digit = value % 3, then value /= 3):
 *   code 5: 5 % 3 = 2 → dial 2 = c, value 1; 1 % 3 = 1 → dial 1 = b → "bc"
 *   code 7: 7 % 3 = 1 → dial 2 = b, value 2; 2 % 3 = 2 → dial 1 = c → "cb"
 *   codes 0..8 → aa ab ac ba bb bc ca cb cc
 */

const _ = '';
const letters = ['a', 'b', 'c'];

type Mark = NonNullable<ArrayFrame['marks']>[number];
const ringLetters = (d1: number, d0: number): Mark[] =>
  [...new Set([d1, d0])].map((d) => ({ row: 0, from: d, tone: 'orange', style: 'ring' }));

/** One turn of the counter: code = 3 × d1 + d0 → letters[d1] letters[d0]. */
const count = (code: number, hint: string): ArrayFrame => {
  const d1 = Math.floor(code / 3);
  const d0 = code % 3;
  return {
    hint,
    values: [letters, [letters[d1] ?? _, letters[d0] ?? _]],
    marks: [...ringLetters(d1, d0), { row: 1, from: 0, to: 1, tone: 'green', style: 'done' }],
    board: [
      { label: 'code', value: String(code), tone: 'purple' },
      { label: 'digits', value: `${d1} ${d0}`, tone: 'blue' },
      { label: 'saved', value: String(code + 1), tone: 'green' },
    ],
  };
};

/** The key-idea counter: digits row on top of the lock it spells. */
const tick = (code: number, hint: string, say?: ArrayFrame['say']): ArrayFrame => {
  const d1 = Math.floor(code / 3);
  const d0 = code % 3;
  return {
    hint,
    values: [letters, [d1, d0], [letters[d1] ?? _, letters[d0] ?? _]],
    links: [
      { from: [1, 0], to: [0, d1], tone: 'blue' },
      { from: [1, 1], to: [0, d0], tone: 'orange' },
    ],
    board: [{ label: 'code', value: String(code), tone: 'purple' }],
    ...(say ? { say } : {}),
  };
};

const spec: ScribbleSpec = {
  itemId: 'imp-28-combination-of-subset-strings',
  solution: {
    approachId: 'base-n-string-counter',
    label: 'Base-N string counter',
    file: 'variants/base-n-string-counter.go',
  },
  title: 'All Length-K Strings by counting',
  kicker: 'Number every lock code from 0 to 8, then turn each number into letters',
  steps: [
    {
      id: 'story',
      label: 'The bike lock',
      title: 'Every code the lock can show',
      tone: 'teal',
      body: [
        'A bike lock has **2** dials. Each dial can show the letter **a**, **b** or **c**.',
        'List every code the lock can show. Letters may repeat (**aa** is a code), and order matters (**ab** and **ba** are different codes).',
      ],
      note: 'In general: every string of length k made from the given letters. Here the letters are “abc” and k = 2.',
      scene: {
        kind: 'story',
        headline: 'List every code',
        props: [
          { icon: 'lock', label: 'Bike lock', sub: '2 dials', tone: 'teal', badge: 'k=2' },
          { icon: 'letters', label: 'Letters', sub: 'a, b, c', tone: 'orange', badge: '3' },
          { icon: 'book', label: 'Every code', sub: 'repeats allowed', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'any on each', tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: number the codes 0 to 8, then read each one.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A tree of dials, or a counter?',
      tone: 'pink',
      body: [
        'The main way sets dial 1, then tries every letter on dial 2: a tree of calls that goes one dial deeper each time.',
        'This way has no tree. There are 3 × 3 = 9 codes, so [[green|number them 0 to 8]] and count, like a car’s mileage counter. Each number spells one code. Same nine codes, same order, one flat loop.',
      ],
      note: 'Neither way can be faster: both must write all nine codes. The counter just needs no recursion.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to list every code',
        cards: [
          {
            title: 'Dial by dial',
            lines: ['set dial 1, then dial 2', 'a tree of calls', 'the main way'],
            value: 'O(k·mᵏ)',
            tone: 'blue',
            icon: 'lock',
          },
          {
            title: 'Count in base 3',
            lines: ['number the codes 0 to 8', 'digits pick the letters', 'one flat loop'],
            value: 'O(k·mᵏ)',
            tone: 'green',
            icon: 'car',
            wins: true,
          },
        ],
        footer: 'Here we follow the counter.',
      },
    },
    {
      id: 'key-idea',
      label: 'Letters as digits',
      title: 'Each letter is a digit',
      tone: 'orange',
      body: [
        'Give every letter a digit: [[orange|a = 0, b = 1, c = 2]]. Now a code like **ba** is just the two digits 1 0.',
        'Counting with only the digits 0, 1 and 2 is called counting in **base 3**. The right digit spins fastest; when it passes 2 it wraps to 0 and the left digit ticks up.',
      ],
      note: 'Like 09 → 10 on a normal counter, only the wrap comes after 2 instead of after 9.',
      scene: {
        kind: 'array',
        headline: 'A counter that only knows 0, 1, 2',
        rows: [
          { label: 'letters', values: letters },
          { label: 'digits', values: [0, 0], showIndex: false },
          { label: 'lock', values: ['a', 'a'], showIndex: false },
        ],
        frames: [
          tick(
            0,
            'The numbers under the letters are their digits. Code 0 is the digits 0 0, so: aa.',
          ),
          tick(1, 'Count up by one: 0 1. The right digit turns, so the lock reads ab.'),
          tick(2, 'Up again: 0 2 → ac. The right digit is at its biggest, 2.'),
          tick(3, 'One more: the right digit wraps to 0 and the left one ticks up: 1 0 → ba.', {
            text: 'wrap after 2, like 09 → 10',
            tone: 'orange',
          }),
        ],
      },
    },
    {
      id: 'decode',
      label: 'Number → letters',
      title: 'Turn code 7 into letters',
      tone: 'blue',
      body: [
        'The code does not keep a counter of digits. It takes the plain number and pulls the digits out, [[orange|right dial first]].',
        '**value % 3** is the remainder after dividing by 3: that is the right digit. **value / 3** throws that digit away, leaving the digits still to read.',
      ],
      note: '/ on whole numbers drops the remainder: 7 / 3 = 2, and 2 / 3 = 0.',
      scene: {
        kind: 'array',
        headline: 'Reading code 7',
        rows: [
          { label: 'letters', values: letters },
          { label: 'lock', values: [_, _] },
        ],
        frames: [
          {
            hint: 'Code 7: value starts at 7. The lock is filled from the right-hand dial.',
            pointers: [{ row: 1, at: 1, label: 'index', tone: 'orange' }],
            board: [
              { label: 'code', value: '7', tone: 'purple' },
              { label: 'value', value: '7', tone: 'blue' },
            ],
          },
          {
            hint: '7 % 3 = 1, so the right dial gets letter 1: b. Then value = 7 / 3 = 2.',
            values: [letters, [_, 'b']],
            pointers: [{ row: 1, at: 1, label: 'index', tone: 'orange' }],
            marks: [{ row: 0, from: 1, tone: 'orange', style: 'ring' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'orange', label: '7 % 3' }],
            board: [
              { label: 'digit', value: '7 % 3 = 1 → b', tone: 'orange' },
              { label: 'value', value: '7 / 3 = 2', tone: 'blue' },
            ],
          },
          {
            hint: '2 % 3 = 2, so the left dial gets letter 2: c. Then value = 2 / 3 = 0.',
            values: [letters, ['c', 'b']],
            pointers: [{ row: 1, at: 0, label: 'index', tone: 'orange' }],
            marks: [{ row: 0, from: 2, tone: 'orange', style: 'ring' }],
            links: [{ from: [0, 2], to: [1, 0], tone: 'orange', label: '2 % 3' }],
            board: [
              { label: 'digit', value: '2 % 3 = 2 → c', tone: 'orange' },
              { label: 'value', value: '2 / 3 = 0', tone: 'blue' },
            ],
          },
          {
            hint: 'Both dials are set: code 7 spells cb. Check: 7 = 2 × 3 + 1, the digits 2 1.',
            marks: [{ row: 1, from: 0, to: 1, tone: 'green', style: 'done' }],
            board: [
              { label: 'code', value: '7', tone: 'purple' },
              { label: 'spells', value: 'cb', tone: 'green' },
            ],
            say: { text: '7 = 2 × 3 + 1 → c b', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Count 0 to 8',
      title: 'Count from 0 to 8',
      tone: 'green',
      body: [
        'Now the loop runs code = 0, 1, 2 … 8 and spells each number, exactly like code 7. Every number makes a fresh lock, saved straight away.',
        'Watch the right dial turn on every count and the left dial only on every third one.',
      ],
      note: 'A crossed-out letter is a dial that changed since the last count.',
      scene: {
        kind: 'array',
        headline: 'One number, one code',
        rows: [
          { label: 'letters', values: letters },
          { label: 'lock', values: [_, _] },
        ],
        frames: [
          {
            hint: 'total = 3 × 3 = 9, so code will count 0, 1, 2 … 8.',
            board: [
              { label: 'total', value: '9', tone: 'purple' },
              { label: 'saved', value: '0', tone: 'green' },
            ],
          },
          count(0, 'code 0 = digits 0 0 → aa. Save it.'),
          count(1, 'code 1 = 0 1 → ab. Only the right dial moved.'),
          count(2, 'code 2 = 0 2 → ac.'),
          count(3, 'code 3 = 1 0 → ba. The right digit wrapped to 0; the left one ticked up.'),
          count(4, 'code 4 = 1 1 → bb. Repeats come out all by themselves.'),
          count(5, 'code 5 = 1 2 → bc.'),
          count(6, 'code 6 = 2 0 → ca. Another wrap.'),
          count(7, 'code 7 = 2 1 → cb, the one we read by hand.'),
          {
            ...count(8, 'code 8 = 2 2 → cc. The next count would be 9 = total, so the loop stops.'),
            say: { text: '9 numbers → 9 codes', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Nine numbers, nine codes',
      tone: 'pink',
      body: [
        'Lay the numbers 0 to 8 out in rows of three: the row is the left digit, the column is the right digit.',
        'Swap every number for its letters and you get every code, saved in the same row-by-row order.',
      ],
      note: 'Answer: aa ab ac ba bb bc ca cb cc. Any order is allowed.',
      scene: {
        kind: 'grid',
        headline: 'Row = left dial, column = right dial',
        rowLabels: ['a', 'b', 'c'],
        colLabels: ['a', 'b', 'c'],
        cells: [
          [0, 1, 2],
          [3, 4, 5],
          [6, 7, 8],
        ],
        frames: [
          {
            hint: 'Code number = 3 × row + column. Code 7 sits in row c, column b.',
            marks: [{ r: 2, c: 1, tone: 'orange', style: 'ring' }],
            board: [{ label: 'code', value: '3 × row + col', tone: 'purple' }],
          },
          {
            hint: 'Each number swapped for its letters: 7 is cb. Every square is one code.',
            fresh: true,
            values: [
              ['aa', 'ab', 'ac'],
              ['ba', 'bb', 'bc'],
              ['ca', 'cb', 'cc'],
            ],
            marks: [{ r: 2, c: 1, tone: 'orange', style: 'ring' }],
            board: [{ label: 'codes', value: '9 = 3²', tone: 'pink' }],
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
        'total is how many codes there are. The outer loop is the counter; the inner loop spells one number with % and /, right dial first.',
      ],
      note: 'word is new for every code, so saving it never mixes two codes up.',
      scene: {
        kind: 'code',
        code: 'func combinationSubsetStr(str string, k int) []string {\n\tchars := []byte(str)\n\tif k == 0 {\n\t\treturn []string{""}\n\t}\n\tif len(chars) == 0 {\n\t\treturn []string{}\n\t}\n\ttotal := 1\n\tfor count := 0; count < k; count++ {\n\t\ttotal *= len(chars)\n\t}\n\tcombinations := make([]string, 0, total)\n\tfor code := 0; code < total; code++ {\n\t\tvalue := code\n\t\tword := make([]byte, k)\n\t\tfor index := k - 1; index >= 0; index-- {\n\t\t\tword[index] = chars[value%len(chars)]\n\t\t\tvalue /= len(chars)\n\t\t}\n\t\tcombinations = append(combinations, string(word))\n\t}\n\treturn combinations\n}\n',
        notes: [
          {
            match: 'chars := []byte(str)',
            note: 'the letters by number: a b c',
            tone: 'orange',
            role: 'setup',
            why: 'Bytes can be picked by position, so a digit turns straight into a letter: chars[2] is c.',
          },
          {
            match: 'if k == 0',
            note: 'no dials: one empty code',
            tone: 'purple',
            role: 'guard',
            why: 'A lock with no dials has exactly one code: the empty one.',
          },
          {
            match: 'return []string{""}',
            note: 'just the one empty code',
            tone: 'purple',
            role: 'result',
            why: 'One empty word, not an empty list, keeps the count right: 3⁰ = 1 code.',
          },
          {
            match: 'if len(chars) == 0',
            note: 'no letters: no codes',
            tone: 'red',
            role: 'guard',
            why: 'With no letters there is nothing to put on a dial, and % 0 below would crash.',
          },
          {
            match: 'return []string{}',
            note: 'an empty list',
            tone: 'red',
            role: 'result',
            why: '"abc" has letters, so this is skipped here; with no letters not even one code can be written.',
          },
          {
            match: 'total := 1',
            note: 'start the count at 1',
            tone: 'purple',
            role: 'setup',
            why: 'Multiplying starts from 1, so k rounds of × 3 give 3ᵏ.',
          },
          {
            match: 'for count := 0; count < k',
            note: 'once per dial',
            tone: 'purple',
            role: 'loop',
            why: 'Each dial multiplies the number of codes by the number of letters.',
          },
          {
            match: 'total *= len(chars)',
            note: 'total = 3 × 3 = 9 codes',
            tone: 'purple',
            role: 'update',
            why: 'Two dials of 3 letters make 3 × 3 = 9 codes, numbered 0 to 8.',
          },
          {
            match: 'combinations := make([]string, 0, total)',
            note: 'room for all 9 codes',
            tone: 'pink',
            role: 'setup',
            why: 'The answer has exactly total codes, so the list is sized once and never regrows.',
          },
          {
            match: 'for code := 0',
            note: 'count 0, 1, 2 … 8',
            tone: 'green',
            role: 'loop',
            why: 'Every number from 0 to 8 is a different code, so counting visits each code exactly once, with no recursion.',
          },
          {
            match: 'value := code',
            note: 'a copy to chip digits off',
            tone: 'blue',
            role: 'setup',
            why: 'value is cut down digit by digit, so code itself stays safe for the loop.',
          },
          {
            match: 'word := make([]byte, k)',
            note: 'one blank spot per dial',
            tone: 'orange',
            role: 'setup',
            why: 'Filling from the right needs any spot at any time, so a fixed-size slice beats appending.',
          },
          {
            match: 'for index := k - 1',
            note: 'fill the lock from the right dial',
            tone: 'orange',
            role: 'loop',
            why: 'value % 3 gives the LAST base-3 digit first, so the right dial is filled first.',
          },
          {
            match: 'word[index] = chars[value%len(chars)]',
            note: 'the remainder picks the letter',
            tone: 'orange',
            role: 'lookup',
            why: 'Code 5: 5 % 3 = 2, so the right dial shows chars[2] = c.',
          },
          {
            match: 'value /= len(chars)',
            note: 'throw that digit away',
            tone: 'blue',
            role: 'update',
            why: 'Dividing by 3 drops the digit just used: 5 → 1, so the next dial reads 1 → b.',
          },
          {
            match: 'combinations = append(combinations, string(word))',
            note: 'save the code',
            tone: 'pink',
            role: 'push',
            why: 'Code 5 becomes "bc". Counting in order makes the codes come out aa, ab … cc.',
          },
          {
            match: 'return combinations',
            note: 'all 9 codes, in order',
            tone: 'green',
            role: 'result',
            why: 'aa ab ac ba bb bc ca cb cc: code number order is the same as dictionary order.',
          },
        ],
        cost: {
          time: 'mᵏ numbers (m letters), k digits each → O(k · mᵏ)',
          space: 'the answer holds mᵏ codes of k letters → O(k · mᵏ)',
        },
      },
    },
  ],
};

export default spec;
