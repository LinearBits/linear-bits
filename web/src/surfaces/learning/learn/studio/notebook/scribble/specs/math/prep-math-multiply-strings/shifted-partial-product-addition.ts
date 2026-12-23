import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-math-multiply-strings/shifted-partial-product-additionPart2';

/*
 * Example: num1 = "123", num2 = "456" → "56088".
 * Instrumented trace of the row-by-row variant (partial digits are appended ones first):
 *   digit 6: 3×6+0 = 18 → 8 c1 · 2×6+1 = 13 → 3 c1 · 1×6+1 = 7 → 7 c0 → stored 837 → flip 738
 *            add "0" + "738" = "738"
 *   digit 5: 3×5 = 15 → 5 c1 · 2×5+1 = 11 → 1 c1 · 1×5+1 = 6 → stored 516 → flip 615 → "6150"
 *            add "738" + "6150": 8+0, 3+5, 7+1, 6 → "6888" (no carries)
 *   digit 4: 3×4 = 12 → 2 c1 · 2×4+1 = 9 → 9 c0 · 1×4 = 4 → stored 294 → flip 492 → "49200"
 *            add "6888" + "49200": 8+0 = 8, 8+0 = 8, 8+2 = 10 → 0 c1, 6+9+1 = 16 → 6 c1, 4+1 = 5
 *            → "56088"
 *   Work: 9 digit products + 12 addition columns (the main way: 9 slot steps).
 */

const num1 = [1, 2, 3];

const spec: ScribbleSpec = {
  itemId: 'prep-math-multiply-strings',
  solution: {
    approachId: 'shifted-partial-product-addition',
    label: 'Shifted partial-product addition',
    file: 'variants/shifted-partial-product-addition.go',
  },
  title: 'Multiply Strings row by row',
  kicker: 'Long multiplication as on paper: one row per digit, shifted, then added up',
  steps: [
    {
      id: 'story',
      label: 'Two paper numbers',
      title: 'Multiply two numbers written as text',
      tone: 'teal',
      body: [
        'Two numbers arrive written on paper strips, as text: [[orange|"123"]] and [[blue|"456"]]. Write their product, also as text.',
        'The catch: you may not turn the whole strips into numbers. Real strips can be **200 digits** long.',
      ],
      note: 'No leading zeros come in, and none may go out (except the answer "0" itself).',
      scene: {
        kind: 'story',
        headline: 'What is "123" × "456"?',
        props: [
          { icon: 'scroll', label: 'num1', sub: '"123"', tone: 'orange' },
          { icon: 'scroll', label: 'num2', sub: '"456"', tone: 'blue' },
          { icon: 'magnifier', label: 'Product', sub: 'as text?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'times', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: multiply row by row, just like on paper.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One row of slots, or rows to add?',
      tone: 'pink',
      body: [
        'The main way drops every digit pair straight into one row of place-value slots and carries as it goes.',
        'This way is the long multiplication you write on paper: 123 times [[blue|one digit]] of 456 makes a row, the row is shifted with zeros, and it is [[green|added]] to a running total. Adding the growing total again each round costs extra work.',
      ],
      note: 'Same strips, same answer. The paper way is the one you already know.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to multiply the strips',
        cards: [
          {
            title: 'Slot by slot',
            lines: ['every digit pair', 'into one row of slots', 'the main way'],
            value: 'O(m × n)',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Row by row',
            lines: ['123 × one digit of 456', 'shift it with zeros', 'add to a running total'],
            value: 'O(m(n+m))',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow row by row.',
      },
    },
    {
      id: 'paper',
      label: 'On paper',
      title: 'One shifted row for each digit',
      tone: 'orange',
      body: [
        'Take the digits of 456 from the right. Each one times 123 makes a row.',
        'The 5 really means **50** and the 4 means **400**, so their rows get [[orange|zeros]] on the end. Add the rows and you have the product.',
      ],
      note: 'The code keeps a running total and adds each row in as soon as it is made.',
      scene: {
        kind: 'grid',
        headline: '"123" × "456" on paper',
        rowLabels: ['×6', '×50', '×400', 'sum'],
        cells: [
          ['', '', '', '', ''],
          ['', '', '', '', ''],
          ['', '', '', '', ''],
          ['', '', '', '', ''],
        ],
        frames: [
          {
            hint: 'One row per digit of 456, starting from its right end.',
          },
          {
            hint: '123 × 6 = 738.',
            values: [
              ['', '', 7, 3, 8],
              ['', '', '', '', ''],
              ['', '', '', '', ''],
              ['', '', '', '', ''],
            ],
            marks: [{ r: 0, c: 2, c2: 4, tone: 'blue', style: 'fill' }],
          },
          {
            hint: '123 × 5 = 615. The 5 means 50, so add one zero: 6150.',
            values: [
              ['', '', 7, 3, 8],
              ['', 6, 1, 5, 0],
              ['', '', '', '', ''],
              ['', '', '', '', ''],
            ],
            marks: [
              { r: 1, c: 1, c2: 3, tone: 'blue', style: 'fill' },
              { r: 1, c: 4, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: '123 × 4 = 492. The 4 means 400, so add two zeros: 49200.',
            values: [
              ['', '', 7, 3, 8],
              ['', 6, 1, 5, 0],
              [4, 9, 2, 0, 0],
              ['', '', '', '', ''],
            ],
            marks: [
              { r: 2, c: 0, c2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 3, c2: 4, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: 'Add the three rows: 738 + 6150 + 49200 = 56088.',
            values: [
              ['', '', 7, 3, 8],
              ['', 6, 1, 5, 0],
              [4, 9, 2, 0, 0],
              [5, 6, 0, 8, 8],
            ],
            marks: [{ r: 3, c: 0, c2: 4, tone: 'green', style: 'fill' }],
            say: { text: 'shift, then add: school long multiplication', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'row-6',
      label: 'Row for the 6',
      title: '123 × 6, one digit at a time',
      tone: 'blue',
      body: [
        'Finger [[orange|left]] walks 123 from the right. Each digit times 6, plus the carry, gives one digit of the row and a new carry.',
        'The row comes out **backwards**, ones digit first, so the code flips it at the end.',
      ],
      note: 'total starts as "0", so the first row is simply added to nothing.',
      scene: {
        kind: 'array',
        headline: 'digit = 6, no zeros on the end',
        rows: [
          { label: 'num1', values: num1 },
          { label: 'partial', values: ['', '', ''] },
          { label: 'total', values: ['', '', 0] },
        ],
        frames: [
          {
            hint: 'digit = 6 and carry = 0. partial is empty; total is "0".',
            pointers: [{ row: 0, at: 2, label: 'left', tone: 'orange' }],
            board: [
              { label: 'digit', value: '6', tone: 'blue' },
              { label: 'carry', value: '0' },
            ],
          },
          {
            hint: '3 × 6 + 0 = 18: write 8, carry 1.',
            values: [num1, [8, '', ''], ['', '', 0]],
            pointers: [{ row: 0, at: 2, label: 'left', tone: 'orange' }],
            board: [
              { label: 'multiply', value: '3 × 6 + 0 = 18' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: '2 × 6 + 1 = 13: write 3, carry 1.',
            values: [num1, [8, 3, ''], ['', '', 0]],
            pointers: [{ row: 0, at: 1, label: 'left', tone: 'orange' }],
            board: [
              { label: 'multiply', value: '2 × 6 + 1 = 13' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: '1 × 6 + 1 = 7: write 7, carry 0. No last carry to add.',
            values: [num1, [8, 3, 7], ['', '', 0]],
            pointers: [{ row: 0, at: 0, label: 'left', tone: 'orange' }],
            board: [
              { label: 'multiply', value: '1 × 6 + 1 = 7' },
              { label: 'carry', value: '0' },
            ],
            say: { text: 'written backwards: 8, 3, 7', tone: 'faint' },
          },
          {
            hint: 'Flip partial the right way round: 738.',
            values: [num1, [7, 3, 8], ['', '', 0]],
            fresh: true,
            hops: [{ row: 1, from: 0, to: 2, tone: 'purple', both: true }],
            marks: [{ row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' }],
            board: [{ label: 'partial', value: '738', tone: 'blue' }],
          },
          {
            hint: 'No zeros for the ones digit. total = "0" + "738" = "738".',
            values: [num1, [7, 3, 8], [7, 3, 8]],
            marks: [{ row: 2, from: 0, to: 2, tone: 'green', style: 'fill' }],
            board: [{ label: 'total', value: '0 + 738 = 738', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'row-5',
      label: 'Row for the 5',
      title: '123 × 5, shifted by one zero',
      tone: 'purple',
      body: [
        'The next digit of 456 is the 5. Its row is built the same way, backwards and then flipped: **615**.',
        'Then one [[orange|zero]] goes on the end, because this 5 is worth 50. The row is added to the total column by column.',
      ],
      scene: {
        kind: 'array',
        headline: 'digit = 5, one zero on the end',
        rows: [
          { label: 'num1', values: num1 },
          { label: 'partial', values: ['', '', '', ''] },
          { label: 'total', values: ['', 7, 3, 8] },
        ],
        frames: [
          {
            hint: 'digit = 5 and carry = 0. total is 738 from the last row.',
            pointers: [{ row: 0, at: 2, label: 'left', tone: 'orange' }],
            board: [
              { label: 'digit', value: '5', tone: 'purple' },
              { label: 'zeros', value: '"0"', tone: 'orange' },
            ],
          },
          {
            hint: '3 × 5 = 15: write 5, carry 1.',
            values: [num1, [5, '', '', ''], ['', 7, 3, 8]],
            pointers: [{ row: 0, at: 2, label: 'left', tone: 'orange' }],
            board: [{ label: 'carry', value: '1', tone: 'orange' }],
          },
          {
            hint: '2 × 5 + 1 = 11: write 1, carry 1.',
            values: [num1, [5, 1, '', ''], ['', 7, 3, 8]],
            pointers: [{ row: 0, at: 1, label: 'left', tone: 'orange' }],
            board: [{ label: 'carry', value: '1', tone: 'orange' }],
          },
          {
            hint: '1 × 5 + 1 = 6: write 6, carry 0.',
            values: [num1, [5, 1, 6, ''], ['', 7, 3, 8]],
            pointers: [{ row: 0, at: 0, label: 'left', tone: 'orange' }],
            board: [{ label: 'carry', value: '0' }],
          },
          {
            hint: 'Flip to 615, then add one zero on the end: 6150.',
            values: [num1, [6, 1, 5, 0], ['', 7, 3, 8]],
            fresh: true,
            marks: [
              { row: 1, from: 0, to: 2, tone: 'purple', style: 'fill' },
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'row', value: '615 + "0" = 6150', tone: 'purple' }],
          },
          {
            hint: 'Add from the right: 8 + 0, 3 + 5, 7 + 1, then the 6. total = 6888.',
            values: [num1, [6, 1, 5, 0], [6, 8, 8, 8]],
            marks: [{ row: 2, from: 0, to: 3, tone: 'green', style: 'fill' }],
            board: [
              { label: 'add', value: '738 + 6150', tone: 'purple' },
              { label: 'total', value: '6888', tone: 'green' },
            ],
            say: { text: 'no column passed 9, so no carries', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'row-4',
      label: 'Row for the 4',
      title: '123 × 4, shifted by two zeros',
      tone: 'orange',
      body: [
        'The last digit of 456 is the 4, worth **400**. Build its row backwards, flip it, and put [[orange|two zeros]] on the end.',
      ],
      note: 'zeros grows by one "0" after every row: "", then "0", then "00".',
      scene: {
        kind: 'array',
        headline: 'digit = 4, two zeros on the end',
        rows: [
          { label: 'num1', values: num1 },
          { label: 'partial', values: ['', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'digit = 4 and carry = 0. zeros is now "00".',
            pointers: [{ row: 0, at: 2, label: 'left', tone: 'orange' }],
            board: [
              { label: 'digit', value: '4', tone: 'orange' },
              { label: 'zeros', value: '"00"', tone: 'orange' },
            ],
          },
          {
            hint: '3 × 4 = 12: write 2, carry 1.',
            values: [num1, [2, '', '', '', '']],
            pointers: [{ row: 0, at: 2, label: 'left', tone: 'orange' }],
            board: [{ label: 'carry', value: '1', tone: 'orange' }],
          },
          {
            hint: '2 × 4 + 1 = 9: write 9, carry 0.',
            values: [num1, [2, 9, '', '', '']],
            pointers: [{ row: 0, at: 1, label: 'left', tone: 'orange' }],
            board: [{ label: 'carry', value: '0' }],
          },
          {
            hint: '1 × 4 + 0 = 4: write 4. Backwards, the row reads 2, 9, 4.',
            values: [num1, [2, 9, 4, '', '']],
            pointers: [{ row: 0, at: 0, label: 'left', tone: 'orange' }],
            board: [{ label: 'carry', value: '0' }],
          },
          {
            hint: 'Flip to 492, then add two zeros: 49200.',
            values: [num1, [4, 9, 2, 0, 0]],
            fresh: true,
            marks: [
              { row: 1, from: 0, to: 2, tone: 'orange', style: 'fill' },
              { row: 1, from: 3, to: 4, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'row', value: '492 + "00" = 49200', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'add-4',
      label: 'Add the last row',
      title: '6888 + 49200, column by column',
      tone: 'green',
      body: [
        'addDecimal adds two texts the way you do by hand: start at the **right**, add the two digits and the carry, write the ones digit, carry the rest.',
        'This time two columns pass 9, so [[orange|carries]] appear.',
      ],
      note: 'The code writes these digits backwards too and flips them once at the end. Here they are drawn in place.',
      scene: {
        kind: 'array',
        headline: 'total + row = new total',
        rows: [
          { label: 'total', values: ['', 6, 8, 8, 8] },
          { label: 'row', values: [4, 9, 2, 0, 0] },
          { label: 'new', values: ['', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Line the numbers up on the right. Carry starts at 0.',
            board: [{ label: 'carry', value: '0' }],
          },
          {
            hint: 'Ones: 8 + 0 = 8. Write 8, carry 0.',
            values: [
              ['', 6, 8, 8, 8],
              [4, 9, 2, 0, 0],
              ['', '', '', '', 8],
            ],
            pointers: [{ row: 2, at: 4, label: 'col', tone: 'green' }],
            board: [
              { label: 'column', value: '8 + 0 = 8' },
              { label: 'carry', value: '0' },
            ],
          },
          {
            hint: 'Tens: 8 + 0 = 8. Write 8, carry 0.',
            values: [
              ['', 6, 8, 8, 8],
              [4, 9, 2, 0, 0],
              ['', '', '', 8, 8],
            ],
            pointers: [{ row: 2, at: 3, label: 'col', tone: 'green' }],
            board: [
              { label: 'column', value: '8 + 0 = 8' },
              { label: 'carry', value: '0' },
            ],
          },
          {
            hint: 'Hundreds: 8 + 2 = 10. Write 0, carry 1.',
            values: [
              ['', 6, 8, 8, 8],
              [4, 9, 2, 0, 0],
              ['', '', 0, 8, 8],
            ],
            pointers: [{ row: 2, at: 2, label: 'col', tone: 'green' }],
            marks: [{ row: 2, from: 2, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'column', value: '8 + 2 = 10' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Thousands: 6 + 9 + 1 = 16. Write 6, carry 1.',
            values: [
              ['', 6, 8, 8, 8],
              [4, 9, 2, 0, 0],
              ['', 6, 0, 8, 8],
            ],
            pointers: [{ row: 2, at: 1, label: 'col', tone: 'green' }],
            marks: [{ row: 2, from: 1, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'column', value: '6 + 9 + 1 = 16' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Ten-thousands: total has no digit left, so 4 + 1 = 5. Write 5. Done: 56088.',
            values: [
              ['', 6, 8, 8, 8],
              [4, 9, 2, 0, 0],
              [5, 6, 0, 8, 8],
            ],
            pointers: [{ row: 2, at: 0, label: 'col', tone: 'green' }],
            marks: [{ row: 2, from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [
              { label: 'column', value: '4 + 1 = 5' },
              { label: 'carry', value: '0' },
            ],
            say: { text: 'new total: 56088', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
