import type { GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): num = 3749 → "MMMDCCXLIX".
 * The Go variant, run instrumented:
 *   num/1000 = 3 → "MMM"; num%1000/100 = 749/100 = 7 → hundreds[7] = "DCC";
 *   num%100/10 = 49/10 = 4 → tens[4] = "XL"; num%10 = 9 → ones[9] = "IX".
 *   "MMM" + "DCC" + "XL" + "IX" = "MMMDCCXLIX".
 * Edge runs: 40 → "" + "" + "XL" + "" = "XL"; 3999 → "MMM" + "CM" + "XC" + "IX" = "MMMCMXCIX".
 */

const hundreds = ['', 'C', 'CC', 'CCC', 'CD', 'D', 'DC', 'DCC', 'DCCC', 'CM'];
const tens = ['', 'X', 'XX', 'XXX', 'XL', 'L', 'LX', 'LXX', 'LXXX', 'XC'];
const ones = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];

const tables: Omit<GridScene, 'frames' | 'headline'> = {
  kind: 'grid',
  rowLabels: ['100s', '10s', '1s'],
  colLabels: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
  cells: [hundreds, tens, ones],
};

const spec: ScribbleSpec = {
  itemId: 'prep-math-convert-integer-to-roman-numeral',
  solution: {
    approachId: 'place-value-lookup-table',
    label: 'Place-value lookup table',
    file: 'variants/place-value-lookup-table.go',
  },
  title: 'Integer to Roman by look-up tables',
  kicker: 'Split 3749 into thousands, hundreds, tens and ones, then look each one up',
  steps: [
    {
      id: 'story',
      label: 'The stone tablet',
      title: 'Carve 3749 in Roman letters',
      tone: 'teal',
      body: [
        'A stonemason must carve the number **3749** on a tablet. But the Romans had no digits, only letters: I = 1, V = 5, X = 10, L = 50, C = 100, D = 500, M = 1000.',
        'Which letters, in which order, spell 3749? The answer is [[green|MMMDCCXLIX]].',
      ],
      note: 'Numbers go from 1 to 3999. 4000 would need four Ms in a row, which Roman numerals do not allow.',
      scene: {
        kind: 'story',
        headline: '3749 → letters',
        props: [
          { icon: 'calendar', label: 'Number', sub: '3749', tone: 'orange' },
          { icon: 'person', label: 'Stonemason', sub: 'carves letters', tone: 'blue' },
          { icon: 'building', label: 'Stone tablet', sub: 'MMMDCCXLIX', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'carve', tone: 'faint', dashed: true },
        ],
        footer: 'This time: look up each digit of 3749 in a table.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Hand out coins, or look it up?',
      tone: 'pink',
      body: [
        'The main way keeps a purse of 13 coins (M, CM, D … IV, I) and keeps handing out the **biggest coin that still fits**, again and again.',
        'This way has no loop of its own. It splits 3749 into its digits, 3 | 7 | 4 | 9, and [[green|looks each digit up]] in a small table for its place. Each table holds 10 ready-made answers, take-away pairs like XL included.',
      ],
      note: 'Both are O(1) for 1 to 3999. The tables just write out every case ahead of time.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to carve 3749',
        cards: [
          {
            title: 'Biggest coin',
            lines: [
              '13 coins, biggest first',
              'take the biggest that fits',
              'repeat until 0 is left',
            ],
            value: 'loops',
            tone: 'blue',
            icon: 'coin',
          },
          {
            title: 'Look it up',
            lines: ['split into 3 | 7 | 4 | 9', 'Ms for the thousands', 'look up the other three'],
            value: 'look-ups',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the look-up tables.',
      },
    },
    {
      id: 'split',
      label: 'Split the digits',
      title: 'Pull out one digit per place',
      tone: 'blue',
      body: [
        'Two tools split a number. **/** chops digits off the right: 3749 / 1000 = 3. **%** keeps only the right part: 3749 % 1000 = 749.',
        'Use them together and every place gives up its own digit: [[blue|3]] thousands, [[orange|7]] hundreds, [[green|4]] tens and [[pink|9]] ones.',
      ],
      note: 'Integer division drops the fraction: 749 / 100 = 7, not 7.49.',
      scene: {
        kind: 'array',
        headline: 'Which digit sits in each place?',
        showIndex: false,
        rows: [
          { label: 'place', values: ['1000', '100', '10', '1'] },
          { label: 'digit', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'num = 3749. Four places: thousands, hundreds, tens, ones.',
            board: [{ label: 'num', value: '3749' }],
          },
          {
            hint: 'Thousands: 3749 / 1000 = 3.',
            values: [
              ['1000', '100', '10', '1'],
              [3, '', '', ''],
            ],
            marks: [{ row: 1, from: 0, tone: 'blue', style: 'fill' }],
            board: [{ label: 'num / 1000', value: '3', tone: 'blue' }],
          },
          {
            hint: 'Hundreds: 3749 % 1000 = 749, then 749 / 100 = 7.',
            values: [
              ['1000', '100', '10', '1'],
              [3, 7, '', ''],
            ],
            marks: [{ row: 1, from: 1, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'num % 1000', value: '749' },
              { label: '749 / 100', value: '7', tone: 'orange' },
            ],
          },
          {
            hint: 'Tens: 3749 % 100 = 49, then 49 / 10 = 4.',
            values: [
              ['1000', '100', '10', '1'],
              [3, 7, 4, ''],
            ],
            marks: [{ row: 1, from: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'num % 100', value: '49' },
              { label: '49 / 10', value: '4', tone: 'green' },
            ],
          },
          {
            hint: 'Ones: 3749 % 10 = 9. Every place has its digit now.',
            values: [
              ['1000', '100', '10', '1'],
              [3, 7, 4, 9],
            ],
            marks: [{ row: 1, from: 3, tone: 'pink', style: 'fill' }],
            board: [{ label: 'num % 10', value: '9', tone: 'pink' }],
            say: { text: '3749 → 3 | 7 | 4 | 9', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'tables',
      label: 'Three tables',
      title: 'One table per place, ten words each',
      tone: 'purple',
      body: [
        'Each row is a place and each column a digit from 0 to 9. Hundreds use C, D and M; tens use X, L and C; ones use I, V and X.',
        'The take-away pairs are already written in: [[purple|4]] is CD, XL or IV, and [[purple|9]] is CM, XC or IX. Digit 0 is the empty word: nothing to carve.',
      ],
      note: 'Same pattern in every row. Only the three letters change.',
      scene: {
        ...tables,
        headline: 'hundreds, tens and ones',
        frames: [
          { hint: 'Three rows, one per place. The column is the digit at that place.' },
          {
            hint: 'Column 4 is one before five: CD = 400, XL = 40, IV = 4.',
            marks: [{ r: 0, c: 4, r2: 2, c2: 4, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'Column 9 is one before ten: CM = 900, XC = 90, IX = 9.',
            marks: [{ r: 0, c: 9, r2: 2, c2: 9, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'Column 0 is empty: a 0 digit adds no letters at all.',
            marks: [{ r: 0, c: 0, r2: 2, c2: 0, tone: 'faint', style: 'fill' }],
          },
        ],
      },
    },
    {
      id: 'look-up',
      label: 'Look them up',
      title: 'Four pieces carve the tablet',
      tone: 'green',
      body: [
        'Thousands have no table: the code just writes [[blue|M]] once per thousand with strings.Repeat. Each other digit picks one word from its row.',
        'Then the four pieces are glued together, biggest place first.',
      ],
      scene: {
        ...tables,
        headline: 'Looking up 3 | 7 | 4 | 9',
        frames: [
          {
            hint: 'Thousands: 3749 / 1000 = 3, so write M three times.',
            strip: { label: 'carved', items: ['MMM'] },
            board: [{ label: 'thousands', value: '3 → MMM', tone: 'blue' }],
          },
          {
            hint: 'Hundreds digit 7: row 100s, column 7 → DCC.',
            marks: [{ r: 0, c: 7, tone: 'orange', style: 'ring' }],
            strip: { label: 'carved', items: ['MMM', 'DCC'] },
            board: [{ label: 'hundreds', value: '7 → DCC', tone: 'orange' }],
          },
          {
            hint: 'Tens digit 4: row 10s, column 4 → XL.',
            marks: [
              { r: 0, c: 7, tone: 'green', style: 'done' },
              { r: 1, c: 4, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'carved', items: ['MMM', 'DCC', 'XL'] },
            board: [{ label: 'tens', value: '4 → XL', tone: 'green' }],
          },
          {
            hint: 'Ones digit 9: row 1s, column 9 → IX.',
            marks: [
              { r: 0, c: 7, tone: 'green', style: 'done' },
              { r: 1, c: 4, tone: 'green', style: 'done' },
              { r: 2, c: 9, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'carved', items: ['MMM', 'DCC', 'XL', 'IX'] },
            board: [{ label: 'ones', value: '9 → IX', tone: 'pink' }],
          },
          {
            hint: 'Glue the pieces in order: MMM + DCC + XL + IX = MMMDCCXLIX.',
            marks: [
              { r: 0, c: 7, tone: 'green', style: 'done' },
              { r: 1, c: 4, tone: 'green', style: 'done' },
              { r: 2, c: 9, tone: 'green', style: 'done' },
            ],
            strip: { label: 'carved', items: ['MMM', 'DCC', 'XL', 'IX'] },
            board: [{ label: 'answer', value: 'MMMDCCXLIX', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Zeros and nines',
      title: 'Empty places and the biggest number',
      tone: 'yellow',
      body: [
        'A 0 digit looks up the empty word, so 40 is just "" + "" + XL + "", which is **XL**.',
        'The biggest allowed number, 3999, takes the last word of every row: [[orange|MMM + CM + XC + IX]].',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two more numbers, same four pieces',
        cards: [
          {
            title: 'num = 40',
            lines: ['0 thousands, 0 hundreds', '4 tens → XL', '0 ones → ""'],
            value: 'XL',
            tone: 'yellow',
          },
          {
            title: 'num = 3999',
            lines: ['3 → MMM, 9 → CM', '9 → XC, 9 → IX', 'column 9 in every row'],
            value: 'MMMCMXCIX',
            tone: 'orange',
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: '3749 is MMMDCCXLIX',
      tone: 'green',
      body: [
        'Read the tablet back in its four pieces: MMM = 3000, DCC = 700, XL = 40, IX = 9.',
        '3000 + 700 + 40 + 9 = **3749**. The tablet says [[green|MMMDCCXLIX]], the same as the coin purse gives.',
      ],
      scene: {
        kind: 'array',
        headline: 'The finished tablet',
        showIndex: false,
        rows: [{ label: 'tablet', values: ['M', 'M', 'M', 'D', 'C', 'C', 'X', 'L', 'I', 'X'] }],
        frames: [
          {
            hint: 'Four pieces: 3000, 700, 40 and 9. Together: 3749.',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, to: 5, tone: 'orange', style: 'bracket' },
              { from: 6, to: 7, tone: 'green', style: 'bracket' },
              { from: 8, to: 9, tone: 'pink', style: 'bracket' },
            ],
            board: [{ label: 'answer', value: 'MMMDCCXLIX', tone: 'green' }],
            say: { text: 'four pieces, glued in order ✓', tone: 'green' },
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
        'The three slices are the three rows of the table. num/1000 counts the Ms, and each % then / pair digs out one digit to look up.',
      ],
      note: 'Four pieces for every number from 1 to 3999, so the work never grows.',
      scene: {
        kind: 'code',
        code: 'import "strings"\n\nfunc convertIntegerToRomanNumeral(num int) string {\n\thundreds := []string{"", "C", "CC", "CCC", "CD", "D", "DC", "DCC", "DCCC", "CM"}\n\ttens := []string{"", "X", "XX", "XXX", "XL", "L", "LX", "LXX", "LXXX", "XC"}\n\tones := []string{"", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"}\n\treturn strings.Repeat("M", num/1000) +\n\t\thundreds[num%1000/100] +\n\t\ttens[num%100/10] +\n\t\tones[num%10]\n}\n',
        notes: [
          {
            match: 'hundreds := []string{',
            note: 'the 100s row: digit → word',
            tone: 'purple',
            role: 'setup',
            why: 'Every hundreds digit 0–9 has its word written out ahead, so no coin-by-coin subtracting is needed.',
          },
          {
            match: 'tens := []string{',
            note: 'the 10s row',
            tone: 'purple',
            role: 'setup',
            why: 'Same pattern as the hundreds, only with X, L and C, so 4 is XL and 9 is XC.',
          },
          {
            match: 'ones := []string{',
            note: 'the 1s row',
            tone: 'purple',
            role: 'setup',
            why: 'Index 0 is the empty word, so a 0 digit like the tens of 3709 adds nothing.',
          },
          {
            match: 'return strings.Repeat("M", num/1000) +',
            note: '3 thousands → MMM',
            tone: 'blue',
            role: 'result',
            why: 'Thousands go only up to 3, so they are just that many Ms; the four pieces glue into the answer.',
          },
          {
            match: 'hundreds[num%1000/100] +',
            note: '749 / 100 = 7 → DCC',
            tone: 'orange',
            role: 'lookup',
            why: '% 1000 drops the thousands, / 100 keeps the hundreds digit, and the table turns 7 into DCC.',
          },
          {
            match: 'tens[num%100/10] +',
            note: '49 / 10 = 4 → XL',
            tone: 'green',
            role: 'lookup',
            why: 'One lookup handles the tricky 4 without any special case: the table already says XL.',
          },
          {
            match: 'ones[num%10]',
            note: '9 → IX',
            tone: 'pink',
            role: 'lookup',
            why: 'The last digit picks its word straight away; four lookups for any number, so O(1).',
          },
        ],
        cost: {
          time: 'three look-ups + at most 3 Ms → O(1)',
          space: 'three 10-word tables, ≤ 15 letters → O(1)',
        },
      },
    },
  ],
};

export default spec;
