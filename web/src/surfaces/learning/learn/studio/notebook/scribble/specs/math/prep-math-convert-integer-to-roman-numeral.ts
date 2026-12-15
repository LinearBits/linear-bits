import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: num = 3749 → "MMMDCCXLIX".
 * Trace from the catalog solution (i = index into values):
 *   i=0 1000: M 2749, M 1749, M 749 | i=1 900 skip | i=2 500: D 249 | i=3 400 skip
 *   i=4 100: C 149, C 49 | i=5 90 skip | i=6 50 skip | i=7 40: XL 9 | i=8 10 skip
 *   i=9 9: IX 0 | i=10..12 (5, 4, 1) skip → "MMMDCCXLIX".
 */

const values = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
const symbols = ['M', 'CM', 'D', 'CD', 'C', 'XC', 'L', 'XL', 'X', 'IX', 'V', 'IV', 'I'];

const spec: ScribbleSpec = {
  itemId: 'prep-math-convert-integer-to-roman-numeral',
  title: 'How Integer to Roman works',
  kicker: 'A stonemason, a year to carve, and a purse of thirteen letter coins',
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
        footer: 'Letters are read left to right, biggest first.',
      },
    },
    {
      id: 'trap',
      label: 'IIII is wrong',
      title: 'Seven letters are not enough',
      tone: 'red',
      body: [
        'Just adding letters goes wrong. 4 is not IIII and 9 is not VIIII. Romans wrote a small letter **before** a bigger one to mean “take away”: IV = 4, IX = 9.',
        'There are six of these [[purple|pairs]]: IV, IX, XL, XC, CD and CM.',
      ],
      scene: {
        kind: 'cards',
        headline: 'How do you write 49?',
        cards: [
          {
            title: 'Only add',
            lines: ['40 = XXXX, 9 = VIIII', 'never takes away', 'not real Roman'],
            value: 'XXXXVIIII',
            tone: 'red',
            icon: 'letters',
          },
          {
            title: 'Pairs subtract',
            lines: ['40 = XL (50 − 10)', '9 = IX (10 − 1)', 'the Roman way'],
            value: 'XLIX ✓',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'coins',
      label: 'Thirteen coins',
      title: 'Treat the pairs as coins too',
      tone: 'purple',
      body: [
        'Here is the trick: put the six pairs in the purse **next to** the seven letters. Now there are 13 [[purple|coins]], sorted from biggest to smallest.',
        'To pay 3749, always take the biggest coin that still fits, like a shopkeeper giving change.',
      ],
      note: 'With the pairs in the purse, we never have to think about subtracting. Greedy just works.',
      scene: {
        kind: 'array',
        headline: 'The purse, biggest coin first',
        rows: [{ label: 'coin', values: symbols }],
        frames: [
          { hint: 'Thirteen coins: M is worth 1000, CM 900, D 500 … I is worth 1.' },
          {
            hint: 'The six ringed coins are the pairs that take away: CM, CD, XC, XL, IX, IV.',
            marks: [
              { from: 1, tone: 'purple', style: 'ring' },
              { from: 3, tone: 'purple', style: 'ring' },
              { from: 5, tone: 'purple', style: 'ring' },
              { from: 7, tone: 'purple', style: 'ring' },
              { from: 9, tone: 'purple', style: 'ring' },
              { from: 11, tone: 'purple', style: 'ring' },
            ],
          },
        ],
      },
    },
    {
      id: 'big-coins',
      label: 'Thousands, hundreds',
      title: 'Pay the big part first',
      tone: 'blue',
      body: [
        'Finger [[blue|i]] starts at the 1000 coin. While the coin fits in what is left, carve its letters and take its value away. When it no longer fits, move to the next coin.',
      ],
      note: 'A coin can be used again and again: that is the inner loop.',
      scene: {
        kind: 'array',
        headline: 'Paying 3749, coin by coin',
        rows: [{ label: 'value', values }],
        frames: [
          {
            hint: 'Left to pay: 3749. Nothing carved yet.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            board: [{ label: 'left', value: '3749' }],
          },
          {
            hint: '1000 fits in 3749: carve M. 3749 − 1000 = 2749.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
            strip: { label: 'carved', items: ['M'] },
            board: [{ label: 'left', value: '2749' }],
          },
          {
            hint: '1000 still fits: another M. 2749 − 1000 = 1749.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
            strip: { label: 'carved', items: ['M', 'M'] },
            board: [{ label: 'left', value: '1749' }],
          },
          {
            hint: 'And a third M. 1749 − 1000 = 749.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
            strip: { label: 'carved', items: ['M', 'M', 'M'] },
            board: [{ label: 'left', value: '749' }],
          },
          {
            hint: '1000 is too big for 749, and so is 900. Skip both.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'carved', items: ['M', 'M', 'M'] },
            board: [{ label: 'left', value: '749' }],
          },
          {
            hint: '500 fits in 749: carve D. 749 − 500 = 249.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'carved', items: ['M', 'M', 'M', 'D'] },
            board: [{ label: 'left', value: '249' }],
          },
          {
            hint: '500 does not fit in 249 any more, and 400 does not either. Skip.',
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'carved', items: ['M', 'M', 'M', 'D'] },
            board: [{ label: 'left', value: '249' }],
          },
          {
            hint: '100 fits: carve C. 249 − 100 = 149.',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'carved', items: ['M', 'M', 'M', 'D', 'C'] },
            board: [{ label: 'left', value: '149' }],
          },
          {
            hint: '100 still fits: another C. 149 − 100 = 49.',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'carved', items: ['M', 'M', 'M', 'D', 'C', 'C'] },
            board: [{ label: 'left', value: '49' }],
          },
        ],
      },
    },
    {
      id: 'small-coins',
      label: 'Tens and ones',
      title: 'Now the pairs earn their place',
      tone: 'orange',
      body: [
        '49 is left. The coins worth 100 or more are behind us. Here the [[purple|pair coins]] XL and IX do the work that would otherwise take nine letters.',
      ],
      scene: {
        kind: 'array',
        headline: 'Paying the last 49',
        rows: [{ label: 'value', values }],
        frames: [
          {
            hint: 'Left to pay: 49. i has moved on to the 90 coin.',
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 2, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            strip: { label: 'carved', items: ['M', 'M', 'M', 'D', 'C', 'C'] },
            board: [{ label: 'left', value: '49' }],
          },
          {
            hint: '90 and 50 are both too big for 49. Skip.',
            pointers: [{ at: 6, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 2, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
              { from: 5, to: 6, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'carved', items: ['M', 'M', 'M', 'D', 'C', 'C'] },
            board: [{ label: 'left', value: '49' }],
          },
          {
            hint: '40 fits: carve the pair XL. 49 − 40 = 9.',
            pointers: [{ at: 7, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 2, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
              { from: 5, to: 6, tone: 'faint', style: 'cross' },
              { from: 7, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'carved', items: ['M', 'M', 'M', 'D', 'C', 'C', 'XL'] },
            board: [{ label: 'left', value: '9' }],
          },
          {
            hint: '40 no longer fits in 9, and 10 does not either. Skip.',
            pointers: [{ at: 8, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 2, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
              { from: 5, to: 6, tone: 'faint', style: 'cross' },
              { from: 7, tone: 'green', style: 'done' },
              { from: 8, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'carved', items: ['M', 'M', 'M', 'D', 'C', 'C', 'XL'] },
            board: [{ label: 'left', value: '9' }],
          },
          {
            hint: '9 fits exactly: carve the pair IX. 9 − 9 = 0.',
            pointers: [{ at: 9, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 2, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
              { from: 5, to: 6, tone: 'faint', style: 'cross' },
              { from: 7, tone: 'green', style: 'done' },
              { from: 8, tone: 'faint', style: 'cross' },
              { from: 9, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'carved', items: ['M', 'M', 'M', 'D', 'C', 'C', 'XL', 'IX'] },
            board: [{ label: 'left', value: '0' }],
          },
          {
            hint: 'Nothing left: 5, 4 and 1 are all too big for 0. The loop ends.',
            pointers: [{ at: 12, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 2, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
              { from: 7, tone: 'green', style: 'done' },
              { from: 9, tone: 'green', style: 'done' },
              { from: 10, to: 12, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'carved', items: ['M', 'M', 'M', 'D', 'C', 'C', 'XL', 'IX'] },
            board: [{ label: 'left', value: '0', tone: 'green' }],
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
        'Read the carving back in groups: MMM = 3000, D = 500, CC = 200, XL = 40, IX = 9.',
        '3000 + 500 + 200 + 40 + 9 = **3749**. The tablet says [[green|MMMDCCXLIX]].',
      ],
      scene: {
        kind: 'array',
        headline: 'The finished tablet',
        showIndex: false,
        rows: [{ label: 'tablet', values: ['M', 'M', 'M', 'D', 'C', 'C', 'X', 'L', 'I', 'X'] }],
        frames: [
          {
            hint: 'Five groups: 3000, 500, 200, 40 and 9. Together: 3749.',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'orange', style: 'bracket' },
              { from: 4, to: 5, tone: 'blue', style: 'bracket' },
              { from: 6, to: 7, tone: 'purple', style: 'bracket' },
              { from: 8, to: 9, tone: 'purple', style: 'bracket' },
            ],
            board: [{ label: 'answer', value: 'MMMDCCXLIX', tone: 'green' }],
            say: { text: 'biggest coin that fits, every time ✓', tone: 'green' },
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
        'values and symbols are the purse of 13 coins. The outer loop is finger i. The inner loop keeps using the same coin while it fits.',
      ],
      note: 'There are always 13 coins and no coin is used more than 3 times, so the work never grows.',
      scene: {
        kind: 'code',
        code: '// Pattern: Greedy roman numeral | Time: O(1) | Space: O(1)\nimport (\n\t"strings"\n)\n\nfunc convertIntegerToRomanNumeral(num int) string {\n\tvalues := []int{1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1}\n\tsymbols := []string{"M", "CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I"}\n\tvar out strings.Builder\n\tfor i, v := range values {\n\t\tfor num >= v {\n\t\t\tout.WriteString(symbols[i])\n\t\t\tnum -= v\n\t\t}\n\t}\n\treturn out.String()\n}\n',
        notes: [
          {
            match: 'values := []int{',
            note: 'coin values, biggest first',
            tone: 'purple',
            role: 'setup',
            why: 'Biggest first is what makes greedy work: the pairs 900, 400, 90, 40, 9, 4 sit between the letters as extra coins.',
          },
          {
            match: 'symbols := []string{',
            note: 'the letters on each coin',
            tone: 'purple',
            role: 'setup',
            why: 'symbols[i] is the carving for values[i], so one index reads both the value and its letters.',
          },
          {
            match: 'var out strings.Builder',
            note: 'the tablet, blank so far',
            tone: 'green',
            role: 'setup',
            why: 'A Builder grows the answer text letter group by letter group without copying it each time.',
          },
          {
            match: 'for i, v := range values',
            note: 'finger i walks the purse',
            tone: 'blue',
            role: 'loop',
            why: 'Each coin is tried once in order from 1000 down to 1; a passed coin can never fit again.',
          },
          {
            match: 'for num >= v',
            note: 'this coin still fits',
            tone: 'green',
            role: 'loop',
            why: 'A coin can be used more than once: 1000 fits three times in 3749, giving MMM.',
          },
          {
            match: 'out.WriteString(symbols[i])',
            note: 'carve its letters',
            tone: 'green',
            role: 'push',
            why: 'Letters are carved left to right, biggest first, which is exactly how Roman numbers read.',
          },
          {
            match: 'num -= v',
            note: 'take its value away',
            tone: 'orange',
            role: 'update',
            why: 'What is left still has to be paid: 3749 → 2749 → … → 49 → 9 → 0.',
          },
          {
            match: 'return out.String()',
            note: 'MMMDCCXLIX',
            tone: 'green',
            role: 'result',
            why: 'When num reaches 0 every bit of 3749 is carved: [[green|MMMDCCXLIX]].',
          },
        ],
        cost: {
          time: '13 coins, each used ≤ 3 times → O(1)',
          space: 'at most 15 letters carved → O(1)',
        },
      },
    },
  ],
};

export default spec;
