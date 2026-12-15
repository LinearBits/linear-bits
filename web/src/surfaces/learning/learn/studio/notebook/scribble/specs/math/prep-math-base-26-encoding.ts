import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 728 → "AAZ".
 *
 * Instrumented trace of the catalog solution (one line per loop turn):
 *   n=728 → n−1 = 727, 727 % 26 = 25 → 'Z', n = 727 / 26 = 27   out "Z"
 *   n=27  → n−1 = 26,  26 % 26 = 0   → 'A', n = 26 / 26 = 1     out "ZA"
 *   n=1   → n−1 = 0,   0 % 26 = 0    → 'A', n = 0 / 26 = 0      out "ZAA"
 *   reverse: swap 0↔2 → "AAZ"
 * Check: A·676 + A·26 + Z·1 = 676 + 26 + 26 = 728.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-base-26-encoding',
  title: 'How Base 26 Encoding works',
  kicker: 'Spreadsheet column names count A to Z, then AA, but there is no zero letter',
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
        footer: 'Like counting, but with letters as digits.',
      },
    },
    {
      id: 'pattern',
      label: 'The counting pattern',
      title: 'Labels count like an odometer',
      tone: 'blue',
      body: [
        'Labels grow like a car’s mileage counter: the last letter ticks A → Z, then rolls over and the letter before it ticks up.',
        'One letter covers 26 columns, two letters cover 26 × 26 = 676 more, and three letters start at column 703.',
      ],
      note: 'So 728 needs three letters: it is past 702 (ZZ).',
      scene: {
        kind: 'growth',
        headline: 'Column number → label',
        mood: 'happy',
        rows: [
          { left: '1', right: 'A' },
          { left: '26', right: 'Z' },
          { left: '27', right: 'AA' },
          { left: '702', right: 'ZZ' },
          { left: '703', right: 'AAA' },
        ],
        footer: 'Letters act as digits 1 to 26. There is no zero.',
      },
    },
    {
      id: 'trap',
      label: 'No zero letter',
      title: 'Plain base 26 hits a gap',
      tone: 'red',
      body: [
        'Normal base conversion divides by 26 and writes each remainder as a digit. But a remainder can be **0**, and no letter means 0: A is 1 and Z is 26.',
        'The fix: subtract 1 first. Then the letters A…Z line up with remainders [[green|0…25]], and the 0 problem disappears.',
      ],
      note: '728 % 26 = 0: plain base 26 would need a letter for 0 right away.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to peel off the last letter',
        cards: [
          {
            title: 'Plain base 26',
            lines: ['728 % 26 = 0', 'no letter for 0', 'stuck'],
            value: '? ✗',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Subtract 1 first',
            lines: ['727 % 26 = 25', 'remainder 25 → Z', 'A…Z = 0…25'],
            value: 'Z ✓',
            tone: 'green',
            icon: 'key',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'shift',
      label: 'Shift by one',
      title: 'After n − 1, A is 0 and Z is 25',
      tone: 'orange',
      body: [
        'Each letter stands for 1 to 26. Take 1 away and it stands for 0 to 25: exactly the remainders % 26 can give.',
        'Then [[orange|’A’ + remainder]] is the letter: ’A’ + 0 = A, ’A’ + 25 = Z.',
      ],
      note: 'The loop subtracts 1 again before every letter, since every letter has the same shift.',
      scene: {
        kind: 'array',
        headline: 'Letters line up with 0 … 25',
        showIndex: false,
        rows: [
          { label: 'letter', values: ['A', 'B', 'C', '…', 'Y', 'Z'] },
          { label: 'stands for', values: [1, 2, 3, '…', 25, 26] },
          { label: 'minus 1', values: [0, 1, 2, '…', 24, 25] },
        ],
        frames: [
          {
            hint: 'After subtracting 1, Z is remainder 25 and A is remainder 0. No gap.',
            marks: [
              { row: 2, from: 0, tone: 'green', style: 'ring' },
              { row: 2, from: 5, tone: 'green', style: 'ring' },
              { row: 0, from: 0, tone: 'orange', style: 'fill' },
              { row: 0, from: 5, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'letter', value: "'A' + (n−1) % 26", tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Peel the letters',
      title: 'Peel off the last letter, again and again',
      tone: 'green',
      body: [
        'Each turn: subtract 1, the remainder % 26 gives the **last** letter, and dividing by 26 drops that letter so the rest can be peeled next.',
        'Letters come out last one first, so out fills up backwards.',
      ],
      note: 'Stop when n reaches 0.',
      scene: {
        kind: 'array',
        headline: 'Column 728, one letter per turn',
        rows: [{ label: 'out', values: ['', '', ''] }],
        frames: [
          {
            hint: 'Start: n = 728, out is empty.',
            board: [{ label: 'n', value: '728', tone: 'blue' }],
          },
          {
            hint: '728 − 1 = 727. 727 % 26 = 25 → Z. Then 727 / 26 = 27.',
            values: [['Z', '', '']],
            pointers: [{ at: 0, label: 'add', tone: 'green' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'n − 1', value: '727', tone: 'blue' },
              { label: '% 26', value: '25 → Z', tone: 'green' },
              { label: 'next n', value: '27', tone: 'orange' },
            ],
          },
          {
            hint: '27 − 1 = 26. 26 % 26 = 0 → A. Then 26 / 26 = 1.',
            values: [['Z', 'A', '']],
            pointers: [{ at: 1, label: 'add', tone: 'green' }],
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'n − 1', value: '26', tone: 'blue' },
              { label: '% 26', value: '0 → A', tone: 'green' },
              { label: 'next n', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: '1 − 1 = 0. 0 % 26 = 0 → A. Then 0 / 26 = 0, so the loop stops.',
            values: [['Z', 'A', 'A']],
            pointers: [{ at: 2, label: 'add', tone: 'green' }],
            marks: [{ from: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'n − 1', value: '0', tone: 'blue' },
              { label: '% 26', value: '0 → A', tone: 'green' },
              { label: 'next n', value: '0', tone: 'orange' },
            ],
            say: { text: 'out reads ZAA: last letter first', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'reverse',
      label: 'Flip it around',
      title: 'Flip ZAA into AAZ',
      tone: 'purple',
      body: [
        'The last letter was peeled first, so out is backwards. Swap from both ends toward the middle: one swap here, Z with the far A.',
      ],
      note: 'l = 0, r = 2 swap; then l = r = 1 and the loop stops.',
      scene: {
        kind: 'array',
        headline: 'Swap the ends',
        rows: [{ label: 'out', values: ['Z', 'A', 'A'] }],
        frames: [
          {
            hint: 'out as built: Z A A. l = 0, r = 2.',
            pointers: [
              { at: 0, label: 'l', tone: 'purple' },
              { at: 2, label: 'r', tone: 'purple' },
            ],
          },
          {
            hint: 'Swap out[0] and out[2]. l and r meet in the middle: stop. AAZ.',
            values: [['A', 'A', 'Z']],
            pointers: [
              { at: 1, label: 'l', tone: 'purple' },
              { at: 1, label: 'r', tone: 'purple' },
            ],
            hops: [{ from: 0, to: 2, tone: 'purple', both: true }],
            say: { text: 'return "AAZ"', tone: 'pink' },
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
        'Column 728 is [[pink|AAZ]]. Check with letters as 1 to 26: A × 676 + A × 26 + Z × 1 = 676 + 26 + 26 = **728**.',
      ],
      note: 'Answer: "AAZ".',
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'n-- is the shift by one, n%26 picks the last letter, n /= 26 drops it, and the final loop flips out the right way round.',
      ],
      scene: {
        kind: 'code',
        code: 'func base26Encoding(n int) string {\n\tif n <= 0 {\n\t\treturn ""\n\t}\n\tvar out []byte\n\tfor n > 0 {\n\t\tn--\n\t\tout = append(out, byte(\'A\'+n%26))\n\t\tn /= 26\n\t}\n\tfor l, r := 0, len(out)-1; l < r; l, r = l+1, r-1 {\n\t\tout[l], out[r] = out[r], out[l]\n\t}\n\treturn string(out)\n}\n',
        notes: [
          {
            match: 'if n <= 0',
            note: 'no column 0: empty label',
            tone: 'red',
            role: 'guard',
            why: 'Columns start at 1 (A); a zero or negative number has no label at all.',
          },
          {
            match: 'return ""',
            note: 'nothing to write',
            tone: 'red',
            role: 'result',
            why: 'An empty string is the honest answer for a column that does not exist.',
          },
          {
            match: 'var out []byte',
            note: 'letters, peeled last one first',
            tone: 'purple',
            role: 'setup',
            why: 'Letters come out from the right end of the label, so they are collected and flipped later.',
          },
          {
            match: 'for n > 0',
            note: 'letters left to peel',
            tone: 'blue',
            role: 'loop',
            why: 'Each turn peels one letter; 728 needs three turns because it has a three-letter label.',
          },
          {
            match: 'n--',
            note: 'shift: letters become 0…25',
            tone: 'orange',
            role: 'update',
            why: 'Letters mean 1–26 but remainders are 0–25; taking 1 away first closes that gap so Z is not lost.',
          },
          {
            match: "byte('A'+n%26)",
            note: '727 % 26 = 25 → Z, then A, A',
            tone: 'green',
            role: 'push',
            why: "The remainder picks the last letter: 'A' + 0 is A, 'A' + 25 is Z.",
          },
          {
            match: 'n /= 26',
            note: 'drop that letter: 728 → 27 → 1 → 0',
            tone: 'blue',
            role: 'update',
            why: 'Dividing by 26 throws away the letter just written, like dropping the last digit of a number.',
          },
          {
            match: 'for l, r := 0, len(out)-1; l < r',
            note: 'two ends walk to the middle',
            tone: 'purple',
            role: 'loop',
            why: 'The last letter was peeled first, so out reads backwards and must be reversed.',
          },
          {
            match: 'out[l], out[r] = out[r], out[l]',
            note: 'ZAA → AAZ',
            tone: 'purple',
            role: 'move',
            why: 'One swap here trades Z with the far A, so the label reads front to back.',
          },
          {
            match: 'return string(out)',
            note: 'AAZ',
            tone: 'pink',
            role: 'result',
            why: '[[pink|AAZ]] checks out: 676 + 26 + 26 = 728.',
          },
        ],
        cost: {
          time: 'one turn per letter → O(log₂₆ n)',
          space: 'out holds the letters → O(log₂₆ n)',
        },
      },
    },
  ],
};

export default spec;
