import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 534976 → 536479. Overflow case: n = 2147483486 → −1.
 * Instrumented run of variants/digit-count-rebuild.go:
 *   534976: pivot=4 (7>=6) left, pivot=3 (9>=7) left, pivot=2 (4<9) stop.
 *           tally of the tail 9 7 6 → box 6: 1, box 7: 1, box 9: 1.
 *           original 4: try 5 (empty), try 6 (1) → replacement 6.
 *           box 6 → 0, box 4 → 1; digits → 536976.
 *           write 4 at 3 → 536476, 7 at 4 → 536476, 9 at 5 → 536479.
 *           value 5, 53, 536, 5364, 53647, 536479, never above 2147483647 → 536479.
 *   2147483486: pivot=8 (8>=6) left, pivot=7 (4<8) stop. tally of 8 6 → box 6: 1, box 8: 1.
 *           try 5 (empty), 6 (1) → replacement 6; tally → box 4: 1, box 8: 1.
 *           write 4, 8 → 2147483648. value 2, 21, … 214748364, then 2147483648 > 2147483647 → −1.
 *   4321: pivot 2, 1, 0 all falling → pivot = −1 → −1.
 */

const tiles = [5, 3, 4, 9, 7, 6];
const empty = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const tally = [0, 0, 0, 0, 0, 0, 1, 1, 0, 1];
const afterSwap = [0, 0, 0, 0, 1, 0, 0, 1, 0, 1];
const big = [2, 1, 4, 7, 4, 8, 3, 4, 8, 6];
const maxInt = [2, 1, 4, 7, 4, 8, 3, 6, 4, 7];

const spec: ScribbleSpec = {
  itemId: 'prep-math-next-greater-element-iii',
  solution: {
    approachId: 'digit-count-rebuild',
    label: 'Digit-count rebuild',
    file: 'variants/digit-count-rebuild.go',
  },
  title: 'Next Greater III by tally and rebuild',
  kicker: 'Find the dip, tally the tail’s digits, then write them back smallest first',
  steps: [
    {
      id: 'story',
      label: 'The number tiles',
      title: 'The next number with the same tiles',
      tone: 'teal',
      body: [
        'Six number tiles read [[teal|534976]]. Shuffle the **same** tiles into the smallest number that is still bigger than 534976.',
        'If no shuffle is bigger, or the answer is too big for a 32-bit number, answer [[red|−1]].',
      ],
      note: 'A 32-bit signed number stops at 2147483647.',
      scene: {
        kind: 'story',
        headline: 'Smallest shuffle bigger than 534976?',
        props: [
          {
            icon: 'letters',
            label: 'Six tiles',
            sub: '5 3 4 9 7 6',
            tone: 'teal',
            badge: '534976',
          },
          { icon: 'stairs', label: 'One step up', sub: 'smallest bigger', tone: 'orange' },
          { icon: 'lock', label: '32-bit limit', sub: '2147483647', tone: 'red' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'shuffle', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'fits?', tone: 'faint', dashed: true },
        ],
        footer: 'This time: tally the tail’s digits, then rebuild it.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Swap and flip, or tally and rebuild?',
      tone: 'pink',
      body: [
        'The main way finds the dip, swaps it with a tail tile that beats it, then flips the tail so it rises.',
        'This way finds the same dip, then [[green|tallies]] the tail’s digits like a score sheet. It gives the dip the next bigger digit from the tally and writes the rest back in counting order, 0 to 9.',
      ],
      note: 'Both take O(d) time and O(d) space for d digits. The tally is just ten small boxes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to the next shuffle',
        cards: [
          {
            title: 'Dip, swap, flip',
            lines: ['find the dip', 'swap it with the tail', 'flip the tail'],
            value: 'O(d)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Tally, rebuild',
            lines: ['find the dip', 'tally the tail digits', 'write them back sorted'],
            value: 'O(d)',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Here we follow the tally.',
      },
    },
    {
      id: 'idea',
      label: 'A bag of digits',
      title: 'The tail is just a bag of digits',
      tone: 'orange',
      body: [
        'After the dip, the tail’s order does not matter: we will rewrite it anyway. All we need is **how many** of each digit it holds.',
        'Ten tally boxes, one for each digit 0 to 9, keep that count. Reading them from 0 upwards writes the [[purple|smallest]] order those digits can make.',
      ],
      note: 'The tally row’s box numbers are the digits 0 to 9.',
      scene: {
        kind: 'array',
        headline: 'Tiles on top, a tally below',
        rows: [
          { label: 'tiles', values: tiles },
          { label: 'tally', values: empty },
        ],
        frames: [
          {
            hint: 'The dip is the 4. Its tail is 9 7 6.',
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 0, from: 3, to: 5, tone: 'purple', style: 'bracket' },
            ],
          },
          {
            hint: 'Tally it: one 6, one 7, one 9. Read from 0 up, that is 6 7 9, the smallest order.',
            values: [tiles, tally],
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 0, from: 3, to: 5, tone: 'purple', style: 'bracket' },
              { row: 1, from: 6, to: 7, tone: 'purple', style: 'fill' },
              { row: 1, from: 9, tone: 'purple', style: 'fill' },
            ],
            say: { text: 'order forgotten, counts kept', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'dip',
      label: 'Find the dip',
      title: 'Find the dip from the right',
      tone: 'green',
      body: [
        'Same first move as the main way. **pivot** starts one tile in from the right and moves left while each tile is at least as big as its right neighbour.',
        'It stops at the first tile that is [[orange|smaller]] than the one after it: the dip.',
      ],
      note: 'No dip at all, like 4321? Then pivot falls off to −1 and the answer is −1 straight away.',
      scene: {
        kind: 'array',
        headline: '534976: where does the tail stop falling?',
        rows: [{ label: 'tiles', values: tiles }],
        frames: [
          {
            hint: 'Start: pivot begins one tile in from the right.',
            pointers: [{ at: 4, label: 'pivot', tone: 'orange' }],
          },
          {
            hint: 'pivot = 4: is 7 ≥ 6? Yes, still falling. Move left.',
            pointers: [{ at: 4, label: 'pivot', tone: 'orange' }],
            marks: [{ from: 4, to: 5, tone: 'purple', style: 'fill' }],
            board: [{ label: 'pivot', value: '4', tone: 'orange' }],
          },
          {
            hint: 'pivot = 3: is 9 ≥ 7? Yes, still falling. Move left.',
            pointers: [{ at: 3, label: 'pivot', tone: 'orange' }],
            marks: [{ from: 3, to: 5, tone: 'purple', style: 'fill' }],
            board: [{ label: 'pivot', value: '3', tone: 'orange' }],
          },
          {
            hint: 'pivot = 2: is 4 ≥ 9? No! The 4 is the dip, so pivot stops here.',
            pointers: [{ at: 2, label: 'pivot', tone: 'orange' }],
            marks: [
              { from: 3, to: 5, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'pivot', value: '2', tone: 'orange' }],
            say: { text: 'the dip: 4', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'tally',
      label: 'Tally, pick a digit',
      title: 'Tally the tail, pick the next digit',
      tone: 'purple',
      body: [
        'Count each tail tile into its tally box. Then look for the dip’s new digit: start at **4 + 1** and climb until a tally box is not empty.',
        'That digit takes the dip’s place, so it leaves the tally, and the old dip digit [[orange|4]] joins the tally instead.',
      ],
      note: 'The first non-empty box above 4 is the smallest tail digit bigger than the dip.',
      scene: {
        kind: 'array',
        headline: 'Tiles on top, tally boxes 0 to 9 below',
        rows: [
          { label: 'tiles', values: tiles },
          { label: 'tally', values: empty },
        ],
        frames: [
          {
            hint: 'Every tally box starts at 0. The tail is tiles 3 to 5.',
            pointers: [{ at: 2, label: 'pivot', tone: 'orange' }],
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 0, from: 3, to: 5, tone: 'purple', style: 'bracket' },
            ],
          },
          {
            hint: 'Tile 3 is a 9: tally box 9 goes up to 1.',
            values: [tiles, [0, 0, 0, 0, 0, 0, 0, 0, 0, 1]],
            pointers: [{ at: 3, label: 'index', tone: 'purple' }],
            links: [{ from: [0, 3], to: [1, 9], tone: 'purple' }],
          },
          {
            hint: 'Tile 4 is a 7: tally box 7 goes up to 1.',
            values: [tiles, [0, 0, 0, 0, 0, 0, 0, 1, 0, 1]],
            pointers: [{ at: 4, label: 'index', tone: 'purple' }],
            links: [{ from: [0, 4], to: [1, 7], tone: 'purple' }],
          },
          {
            hint: 'Tile 5 is a 6: tally box 6 goes up to 1. The tail is counted.',
            values: [tiles, tally],
            pointers: [{ at: 5, label: 'index', tone: 'purple' }],
            links: [{ from: [0, 5], to: [1, 6], tone: 'purple' }],
          },
          {
            hint: 'The dip is a 4. Try 5 as its new digit: tally box 5 is empty.',
            pointers: [
              { row: 0, at: 2, label: 'pivot', tone: 'orange' },
              { row: 1, at: 5, label: 'try', tone: 'red' },
            ],
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 1, from: 5, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'original', value: '4', tone: 'orange' },
              { label: 'try 5', value: 'empty', tone: 'red' },
            ],
          },
          {
            hint: 'Try 6: tally box 6 holds one. The new digit is 6.',
            pointers: [
              { row: 0, at: 2, label: 'pivot', tone: 'orange' },
              { row: 1, at: 6, label: 'try', tone: 'green' },
            ],
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 1, from: 6, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'original', value: '4', tone: 'orange' },
              { label: 'replacement', value: '6', tone: 'green' },
            ],
          },
          {
            hint: 'The 6 leaves the tally and the 4 joins it. The dip tile becomes 6.',
            values: [[5, 3, 6, 9, 7, 6], afterSwap],
            pointers: [{ row: 0, at: 2, label: 'pivot', tone: 'green' }],
            links: [
              { from: [1, 6], to: [0, 2], tone: 'green', label: '6 up' },
              { from: [0, 2], to: [1, 4], tone: 'orange', label: '4 in' },
            ],
            board: [
              { label: 'tiles', value: '536976' },
              { label: 'tally', value: 'one 4, 7, 9', tone: 'purple' },
            ],
            say: { text: 'the old tail tiles get written over next', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'rebuild',
      label: 'Write it back',
      title: 'Write the tally back, smallest first',
      tone: 'blue',
      body: [
        '**write** starts at the tile just after the dip. Read the tally boxes from 0 to 9: each digit still counted is written into the next tile, and its box goes down by one.',
        'Empty boxes write nothing. The tail comes out [[purple|rising]]: 4 7 9.',
      ],
      note: 'Writing a 7 over a 7 changes nothing, but the code still writes it.',
      scene: {
        kind: 'array',
        headline: 'Tally boxes 0 → 9 fill tiles 3 → 5',
        rows: [
          { label: 'tiles', values: [5, 3, 6, 9, 7, 6] },
          { label: 'tally', values: afterSwap },
        ],
        frames: [
          {
            hint: 'The old tail 9 7 6 will be written over. write starts at tile 3.',
            pointers: [{ row: 0, at: 3, label: 'write', tone: 'blue' }],
            marks: [{ row: 0, from: 3, to: 5, tone: 'purple', style: 'bracket' }],
          },
          {
            hint: 'Boxes 0 to 3 are empty. Box 4 has one: write a 4 at tile 3.',
            values: [
              [5, 3, 6, 4, 7, 6],
              [0, 0, 0, 0, 0, 0, 0, 1, 0, 1],
            ],
            pointers: [{ row: 1, at: 4, label: 'digit', tone: 'blue' }],
            links: [{ from: [1, 4], to: [0, 3], tone: 'blue' }],
            board: [{ label: 'write', value: '3 → 4', tone: 'blue' }],
          },
          {
            hint: 'Boxes 5 and 6 are empty. Box 7 has one: write a 7 at tile 4.',
            values: [
              [5, 3, 6, 4, 7, 6],
              [0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
            ],
            pointers: [{ row: 1, at: 7, label: 'digit', tone: 'blue' }],
            links: [{ from: [1, 7], to: [0, 4], tone: 'blue' }],
            board: [{ label: 'write', value: '4 → 5', tone: 'blue' }],
          },
          {
            hint: 'Box 8 is empty. Box 9 has one: write a 9 at tile 5. Every box is empty now.',
            values: [[5, 3, 6, 4, 7, 9], empty],
            pointers: [{ row: 1, at: 9, label: 'digit', tone: 'blue' }],
            links: [{ from: [1, 9], to: [0, 5], tone: 'blue' }],
            marks: [{ row: 0, from: 3, to: 5, tone: 'purple', style: 'fill' }],
            board: [{ label: 'write', value: '5 → 6', tone: 'blue' }],
            say: { text: '534976 → 536479', tone: 'pink' },
          },
        ],
      },
    },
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
  ],
};

export default spec;
