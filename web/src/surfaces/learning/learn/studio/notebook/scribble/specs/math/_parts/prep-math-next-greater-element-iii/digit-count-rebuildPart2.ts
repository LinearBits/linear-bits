import type { SpecStep } from '../../../../spec/scribbleSpec';

const big = [2, 1, 4, 7, 4, 8, 3, 4, 8, 6];

const maxInt = [2, 1, 4, 7, 4, 8, 3, 6, 4, 7];

export const stepsPart2: SpecStep[] = [
  {
    id: 'fits',
    label: 'Does it fit?',
    title: 'Glue the digits, watch the ceiling',
    tone: 'teal',
    body: [
      'Now glue the tiles into a number one digit at a time: **value × 10 + digit**. After every digit the code checks the 32-bit ceiling, 2147483647.',
      '536479 never comes close, so it is the answer.',
    ],
    note: 'value is a 64-bit number, so even a 10-digit value can be compared safely.',
    scene: {
      kind: 'array',
      headline: '536479 against the ceiling',
      rows: [{ label: 'tiles', values: [5, 3, 6, 4, 7, 9] }],
      frames: [
        {
          hint: 'value starts at 0. First digit: 0 × 10 + 5 = 5.',
          pointers: [{ at: 0, label: 'digit', tone: 'teal' }],
          board: [{ label: 'value', value: '5' }],
        },
        {
          hint: 'Three digits in: 536. Far below the ceiling, keep going.',
          pointers: [{ at: 2, label: 'digit', tone: 'teal' }],
          marks: [{ from: 0, to: 2, tone: 'teal', style: 'fill' }],
          board: [{ label: 'value', value: '536' }],
        },
        {
          hint: 'All six digits: 536479. It never passed 2147483647, so return it.',
          marks: [{ from: 0, to: 5, tone: 'green', style: 'done' }],
          board: [
            { label: 'value', value: '536479' },
            { label: 'ceiling', value: '2147483647' },
            { label: 'fits?', value: 'yes', tone: 'green' },
          ],
        },
      ],
    },
  },
  {
    id: 'overflow',
    label: 'Too big to fit',
    title: 'When the rebuilt number overflows',
    tone: 'red',
    body: [
      'Try **2147483486**. The dip is the 4 at pivot 7, and the tail 8 6 tallies to one 6 and one 8. The next digit above 4 is 6.',
      'The dip becomes 6 and the tally, now one 4 and one 8, writes 4 8. The rebuilt number is 2147483648: one more than the ceiling, so the answer is [[red|−1]].',
    ],
    note: 'The glue check only trips on the 10th digit: 214748364 still fits, 2147483648 does not.',
    scene: {
      kind: 'array',
      headline: '2147483486: rebuilt vs the ceiling',
      rows: [
        { label: 'tiles', values: big },
        { label: 'ceiling', values: maxInt },
      ],
      frames: [
        {
          hint: 'Ten tiles, the most a 32-bit number has. The ceiling sits below.',
        },
        {
          hint: 'pivot = 8: 8 ≥ 6, falling. pivot = 7: 4 < 8, so the 4 is the dip.',
          pointers: [{ at: 7, label: 'pivot', tone: 'orange' }],
          marks: [
            { from: 8, to: 9, tone: 'purple', style: 'fill' },
            { from: 7, tone: 'orange', style: 'ring' },
          ],
        },
        {
          hint: 'Tally the tail 8 6: one 6, one 8. Box 5 is empty, box 6 is not: new digit 6.',
          pointers: [{ at: 7, label: 'pivot', tone: 'orange' }],
          marks: [
            { from: 8, to: 9, tone: 'purple', style: 'bracket' },
            { from: 7, tone: 'orange', style: 'ring' },
          ],
          board: [
            { label: 'tally', value: 'one 6, one 8', tone: 'purple' },
            { label: 'replacement', value: '6', tone: 'green' },
          ],
        },
        {
          hint: 'The dip becomes 6. The tally (one 4, one 8) writes 4 8: 2147483648.',
          values: [[2, 1, 4, 7, 4, 8, 3, 6, 4, 8], maxInt],
          pointers: [{ at: 7, label: 'pivot', tone: 'green' }],
          marks: [
            { from: 7, tone: 'green', style: 'ring' },
            { from: 8, to: 9, tone: 'purple', style: 'fill' },
          ],
        },
        {
          hint: 'Glue it: the same as the ceiling up to the last digit, then 8 > 7. Too big!',
          marks: [
            { row: 0, from: 0, to: 8, tone: 'faint', style: 'fill' },
            { row: 1, from: 0, to: 8, tone: 'faint', style: 'fill' },
            { row: 0, from: 9, tone: 'red', style: 'ring' },
            { row: 1, from: 9, tone: 'green', style: 'ring' },
          ],
          board: [
            { label: 'value', value: '2147483648', tone: 'red' },
            { label: 'ceiling', value: '2147483647' },
            { label: 'answer', value: '−1', tone: 'red' },
          ],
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
      'The tiles now read [[pink|536479]]. The dip went up from 4 to 6, the next digit the tally had above it, and the tally wrote the tail as 4 7 9.',
      'Same answer as the main way: a tally written from 0 up is exactly a flipped falling tail.',
    ],
    note: 'Answer: 536479. (2147483486 → −1 and 4321 → −1.)',
    scene: {
      kind: 'array',
      headline: '534976 → 536479',
      rows: [{ label: 'tiles', values: [5, 3, 6, 4, 7, 9] }],
      frames: [
        {
          hint: 'The 6 sits where the dip was; 4 7 9 is the rebuilt tail, rising.',
          marks: [
            { from: 2, tone: 'orange', style: 'ring' },
            { from: 3, to: 5, tone: 'purple', style: 'fill' },
            { from: 3, to: 5, tone: 'purple', style: 'bracket' },
          ],
          board: [{ label: 'answer', value: '536479', tone: 'pink' }],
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
      'Find the dip as before, tally the tail in counts, pick the first non-empty box above the dip, then write the tally back from 0 up. Last, glue the digits and watch the ceiling.',
    ],
    note: "digit - '0' turns a digit character into its number, so it can pick a tally box.",
    scene: {
      kind: 'code',
      code: "package main\n\nimport (\n\t\"math\"\n\t\"strconv\"\n)\n\nfunc nextGreaterElement(n int) int {\n\tdigits := []byte(strconv.Itoa(n))\n\tpivot := len(digits) - 2\n\tfor pivot >= 0 && digits[pivot] >= digits[pivot+1] {\n\t\tpivot--\n\t}\n\tif pivot < 0 {\n\t\treturn -1\n\t}\n\tcounts := [10]int{}\n\tfor index := pivot + 1; index < len(digits); index++ {\n\t\tcounts[digits[index]-'0']++\n\t}\n\toriginal := digits[pivot] - '0'\n\treplacement := original + 1\n\tfor replacement < 10 && counts[replacement] == 0 {\n\t\treplacement++\n\t}\n\tcounts[replacement]--\n\tcounts[original]++\n\tdigits[pivot] = replacement + '0'\n\twrite := pivot + 1\n\tfor digit := byte(0); digit < 10; digit++ {\n\t\tfor counts[digit] > 0 {\n\t\t\tdigits[write] = digit + '0'\n\t\t\tcounts[digit]--\n\t\t\twrite++\n\t\t}\n\t}\n\tvalue := int64(0)\n\tfor _, digit := range digits {\n\t\tvalue = value*10 + int64(digit-'0')\n\t\tif value > math.MaxInt32 {\n\t\t\treturn -1\n\t\t}\n\t}\n\treturn int(value)\n}",
      notes: [
        {
          match: 'digits := []byte(strconv.Itoa(n))',
          note: 'the number as a row of digit tiles',
          tone: 'teal',
          role: 'setup',
          why: 'Tiles can be read and rewritten one by one, which a plain int does not allow.',
        },
        {
          match: 'pivot := len(digits) - 2',
          note: 'start one tile in from the right',
          tone: 'orange',
          role: 'setup',
          why: 'Each tile is compared with its right neighbour, so the walk starts at the second-last one.',
        },
        {
          match: 'for pivot >= 0 && digits[pivot] >= digits[pivot+1]',
          note: 'still falling? move left to the dip',
          tone: 'orange',
          role: 'loop',
          why: 'The falling tail 9 7 6 is already as big as it can be; only a dip to its left can grow.',
        },
        {
          match: 'pivot--',
          note: 'one tile further left',
          tone: 'orange',
          role: 'move',
          why: '7 ≥ 6 and 9 ≥ 7, so the walk stops at the 4.',
        },
        {
          match: 'if pivot < 0',
          note: 'no dip: already the biggest → −1',
          tone: 'red',
          role: 'guard',
          why: '4321 falls all the way, so no bigger number uses the same tiles.',
        },
        {
          match: 'return -1',
          note: 'no next greater number',
          tone: 'red',
          role: 'result',
          why: 'The problem’s answer when no bigger arrangement exists.',
        },
        {
          match: 'counts := [10]int{}',
          note: 'ten tally boxes, one per digit',
          tone: 'purple',
          role: 'setup',
          why: 'The tail’s order does not matter, only which digits it holds, so ten counters replace the swap and flip.',
        },
        {
          match: 'for index := pivot + 1; index < len(digits); index++',
          note: 'every tile in the tail',
          tone: 'purple',
          role: 'loop',
          why: 'Every tile right of the dip goes into the bag.',
        },
        {
          match: "counts[digits[index]-'0']++",
          note: 'tally each tail digit',
          tone: 'purple',
          role: 'update',
          why: '9, 7, 6 each put one mark in their box.',
        },
        {
          match: "original := digits[pivot] - '0'",
          note: 'the dip digit: 4',
          tone: 'blue',
          role: 'lookup',
          why: 'The dip must be replaced by the smallest tail digit bigger than it.',
        },
        {
          match: 'replacement := original + 1',
          note: 'try 5 first',
          tone: 'blue',
          role: 'setup',
          why: 'The next digit up is the smallest possible increase.',
        },
        {
          match: 'for replacement < 10 && counts[replacement] == 0',
          note: 'climb past empty tally boxes',
          tone: 'blue',
          role: 'loop',
          why: 'Box 5 is empty, box 6 holds one, so 6 replaces the 4. At most 9 steps.',
        },
        {
          match: 'replacement++',
          note: 'next box up',
          tone: 'blue',
          role: 'update',
          why: 'Moves from 5 to 6.',
        },
        {
          match: 'counts[replacement]--',
          note: 'the new digit leaves the tally',
          tone: 'green',
          role: 'update',
          why: 'The 6 moves into the dip, so the bag no longer holds it.',
        },
        {
          match: 'counts[original]++',
          note: 'the old dip digit joins it',
          tone: 'orange',
          role: 'update',
          why: 'The 4 drops into the bag to be rewritten in the tail.',
        },
        {
          match: "digits[pivot] = replacement + '0'",
          note: '534976 → 536976',
          tone: 'green',
          role: 'store',
          why: 'The dip now holds 6; the tail is about to be rewritten.',
        },
        {
          match: 'write := pivot + 1',
          note: 'the tail starts right after it',
          tone: 'blue',
          role: 'setup',
          why: 'Tail tiles are written left to right from here.',
        },
        {
          match: 'for digit := byte(0); digit < 10; digit++',
          note: 'read the tally from 0 up',
          tone: 'purple',
          role: 'loop',
          why: 'Reading boxes smallest first writes the smallest tail, with no sort or flip.',
        },
        {
          match: 'for counts[digit] > 0',
          note: 'any of this digit left?',
          tone: 'purple',
          role: 'loop',
          why: 'A box may hold several tiles of the same digit.',
        },
        {
          match: "digits[write] = digit + '0'",
          note: 'write the tail in rising order',
          tone: 'blue',
          role: 'store',
          why: '4, then 7, then 9: the tail 479 is the smallest the bag can make.',
        },
        {
          match: 'counts[digit]--',
          note: 'used one from the box',
          tone: 'purple',
          role: 'update',
          why: 'Each tile is written exactly once.',
        },
        {
          match: 'write++',
          note: 'next tail slot',
          tone: 'blue',
          role: 'move',
          why: 'Moves one tile right.',
        },
        {
          match: 'value := int64(0)',
          note: 'glue the tiles into a number',
          tone: 'pink',
          role: 'setup',
          why: '64 bits so a 10-digit value can be compared with the ceiling without wrapping.',
        },
        {
          match: 'for _, digit := range digits',
          note: 'each tile, left to right',
          tone: 'pink',
          role: 'loop',
          why: 'Gluing tile by tile lets the ceiling be checked at every step.',
        },
        {
          match: "value = value*10 + int64(digit-'0')",
          note: '5, 53, 536 … 536479',
          tone: 'pink',
          role: 'update',
          why: 'Shift left one place and add the next digit.',
        },
        {
          match: 'if value > math.MaxInt32',
          note: 'over the 32-bit ceiling → −1',
          tone: 'red',
          role: 'compare',
          why: '2147483486 rebuilds to 2147483648, one past the 32-bit limit, so the answer is −1.',
        },
        {
          match: 'return -1',
          note: 'too big to fit',
          tone: 'red',
          role: 'result',
          why: 'The next arrangement exists but does not fit in 32 bits.',
        },
        {
          match: 'return int(value)',
          note: '536479',
          tone: 'green',
          role: 'result',
          why: 'The smallest number bigger than 534976 made of the same tiles.',
        },
      ],
      cost: {
        time: 'a few walks over at most 10 digits → O(d)',
        space: 'the digit tiles plus a 10-box tally → O(d)',
      },
    },
  },
];
