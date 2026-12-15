import type { ScribbleSpec } from '../../../spec/scribbleSpec';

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
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the product',
      tone: 'pink',
      body: [
        'Three rows, 738, 6150 and 49200, added into one total: [[pink|"123" × "456" = "56088"]].',
        'The last round was the last digit of 456, so the running total is the answer.',
      ],
      note: 'Answer: "56088", the same as the main way.',
      scene: {
        kind: 'array',
        headline: '"123" × "456"',
        showIndex: false,
        rows: [{ label: 'answer', values: [5, 6, 0, 8, 8] }],
        frames: [
          {
            hint: '738 + 6150 + 49200 = 56088. No front zeros to trim.',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [
              { label: '123 × 456', value: '"56088"', tone: 'pink' },
              { label: 'rows added', value: '3' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Re-adding costs',
      title: 'The growing total is added again',
      tone: 'red',
      body: [
        'Every round multiplies 123 by one digit, and then walks the **whole** running total again to add the new row. That total keeps getting longer.',
        'For 123 × 456: 9 digit products plus 12 addition columns, [[red|21 steps]]. The main way needs just 9.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Steps for two n-digit strips',
        rows: [
          { left: '3 digits each', right: '21 steps (vs 9)' },
          { left: '20 digits', right: '~1,000 (vs 400)' },
          { left: '200 digits', right: '~100,000 (vs 40,000)' },
        ],
        mood: 'worried',
        footer: 'In brackets: the main way, one step per digit pair.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'result is the running total and zeros is the shift. Each round builds partial backwards, flips it, adds the zeros and calls addDecimal.',
      ],
      note: "num1[left]-'0' turns the character '3' into the number 3.",
      scene: {
        kind: 'code',
        code: "package main\n\nfunc multiply(num1 string, num2 string) string {\n\tif decimalIsZero(num1) || decimalIsZero(num2) {\n\t\treturn \"0\"\n\t}\n\tresult := \"0\"\n\tzeros := \"\"\n\tfor right := len(num2) - 1; right >= 0; right-- {\n\t\tdigit := int(num2[right] - '0')\n\t\tcarry := 0\n\t\tpartial := make([]byte, 0, len(num1)+1)\n\t\tfor left := len(num1) - 1; left >= 0; left-- {\n\t\t\ttotal := int(num1[left]-'0')*digit + carry\n\t\t\tpartial = append(partial, byte('0'+total%10))\n\t\t\tcarry = total / 10\n\t\t}\n\t\tif carry > 0 {\n\t\t\tpartial = append(partial, byte('0'+carry))\n\t\t}\n\t\tfor start, end := 0, len(partial)-1; start < end; start, end = start+1, end-1 {\n\t\t\tpartial[start], partial[end] = partial[end], partial[start]\n\t\t}\n\t\tresult = addDecimal(result, string(partial)+zeros)\n\t\tzeros += \"0\"\n\t}\n\treturn result\n}\n\nfunc decimalIsZero(number string) bool {\n\tfor index := range number {\n\t\tif number[index] != '0' {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n\nfunc addDecimal(left string, right string) string {\n\tdigits := make([]byte, 0, maxLength(left, right)+1)\n\tleftIndex, rightIndex, carry := len(left)-1, len(right)-1, 0\n\tfor leftIndex >= 0 || rightIndex >= 0 || carry > 0 {\n\t\ttotal := carry\n\t\tif leftIndex >= 0 {\n\t\t\ttotal += int(left[leftIndex] - '0')\n\t\t\tleftIndex--\n\t\t}\n\t\tif rightIndex >= 0 {\n\t\t\ttotal += int(right[rightIndex] - '0')\n\t\t\trightIndex--\n\t\t}\n\t\tdigits = append(digits, byte('0'+total%10))\n\t\tcarry = total / 10\n\t}\n\tfor start, end := 0, len(digits)-1; start < end; start, end = start+1, end-1 {\n\t\tdigits[start], digits[end] = digits[end], digits[start]\n\t}\n\treturn string(digits)\n}\n\nfunc maxLength(left string, right string) int {\n\tif len(left) > len(right) {\n\t\treturn len(left)\n\t}\n\treturn len(right)\n}",
        notes: [
          {
            match: 'if decimalIsZero(num1) || decimalIsZero(num2)',
            note: 'a zero strip: answer "0" at once',
            tone: 'red',
            role: 'guard',
            why: 'Anything times 0 is 0, and this avoids building rows like "000".',
          },
          {
            match: 'return "0"',
            note: 'the one answer that is a zero',
            tone: 'red',
            role: 'result',
            why: 'The answer may not have front zeros, except "0" itself.',
          },
          {
            match: 'result := "0"',
            note: 'the running total starts at 0',
            tone: 'green',
            role: 'setup',
            why: 'Each row is added in as soon as it is made, so the first row is added to nothing.',
          },
          {
            match: 'zeros := ""',
            note: 'no shift for the ones digit',
            tone: 'orange',
            role: 'setup',
            why: 'The row for 6 is not shifted; the row for 5 gets one zero, for 4 two.',
          },
          {
            match: 'for right := len(num2) - 1; right >= 0; right--',
            note: 'each digit of num2, from the right',
            tone: 'blue',
            role: 'loop',
            why: 'One row per digit of 456, the way multiplication is done on paper.',
          },
          {
            match: "digit := int(num2[right] - '0')",
            note: 'this row’s digit: 6, then 5, then 4',
            tone: 'blue',
            role: 'lookup',
            why: "Subtracting '0' turns the character into its number.",
          },
          {
            match: 'carry := 0',
            note: 'no carry at the start of a row',
            tone: 'orange',
            role: 'setup',
            why: 'Each row is its own small multiplication.',
          },
          {
            match: 'partial := make([]byte, 0, len(num1)+1)',
            note: 'room for the row’s digits',
            tone: 'blue',
            role: 'setup',
            why: '123 × a digit has at most one more digit than 123.',
          },
          {
            match: 'for left := len(num1) - 1; left >= 0; left--',
            note: 'each digit of num1, from the right',
            tone: 'orange',
            role: 'loop',
            why: 'Multiplying from the ones digit lets each carry move left.',
          },
          {
            match: "total := int(num1[left]-'0')*digit + carry",
            note: 'digit × digit, plus the carry',
            tone: 'orange',
            role: 'update',
            why: '3 × 6 = 18, then 2 × 6 + 1 = 13.',
          },
          {
            match: "partial = append(partial, byte('0'+total%10))",
            note: 'write the ones digit (backwards)',
            tone: 'blue',
            role: 'push',
            why: 'Appending is cheap, but it stores the row backwards: 837 for 738.',
          },
          {
            match: 'carry = total / 10',
            note: 'carry the tens digit left',
            tone: 'orange',
            role: 'update',
            why: '18 keeps 8 and carries 1.',
          },
          {
            match: 'if carry > 0',
            note: 'a last carry becomes a new digit',
            tone: 'orange',
            role: 'guard',
            why: 'A carry left after the front digit makes the row one digit longer.',
          },
          {
            match: "partial = append(partial, byte('0'+carry))",
            note: 'add it at the front (the end, here)',
            tone: 'orange',
            role: 'push',
            why: 'The row is stored backwards, so the front digit goes on last.',
          },
          {
            match: 'for start, end := 0, len(partial)-1; start < end;',
            note: 'flip the row the right way round',
            tone: 'purple',
            role: 'loop',
            why: 'Rows are added as normal text, so the backwards row must be flipped first: 837 → 738.',
          },
          {
            match: 'partial[start], partial[end] = partial[end], partial[start]',
            note: 'swap the ends, step inwards',
            tone: 'purple',
            role: 'move',
            why: 'Swapping pairs from both ends reverses the row in place.',
          },
          {
            match: 'result = addDecimal(result, string(partial)+zeros)',
            note: 'shift with zeros, add to the total',
            tone: 'green',
            role: 'recurse',
            why: 'The total is re-added for every row, so it costs more work than the one-row-of-slots way.',
          },
          {
            match: 'zeros += "0"',
            note: 'the next digit is worth ten times more',
            tone: 'orange',
            role: 'update',
            why: 'The 5 in 456 means 50, so its row ends in one zero: "6150".',
          },
          {
            match: 'return result',
            note: '"56088"',
            tone: 'green',
            role: 'result',
            why: 'All three shifted rows have been added: 738 + 6150 + 49200.',
          },
          {
            match: 'for index := range number',
            note: 'look at every digit',
            tone: 'red',
            role: 'loop',
            why: 'A number is zero only if every digit is a 0.',
          },
          {
            match: "if number[index] != '0'",
            note: 'any digit not 0?',
            tone: 'red',
            role: 'compare',
            why: 'One non-zero digit is enough to say it is not zero.',
          },
          {
            match: 'return false',
            note: 'not a zero strip',
            tone: 'red',
            role: 'result',
            why: 'Found a digit that is not 0.',
          },
          {
            match: 'return true',
            note: 'every digit was 0',
            tone: 'red',
            role: 'result',
            why: 'The whole strip is zero.',
          },
          {
            match: 'digits := make([]byte, 0, maxLength(left, right)+1)',
            note: 'room for the sum',
            tone: 'green',
            role: 'setup',
            why: 'A sum is at most one digit longer than its longer number.',
          },
          {
            match: 'leftIndex, rightIndex, carry := len(left)-1, len(right)-1, 0',
            note: 'start at both ones digits',
            tone: 'green',
            role: 'setup',
            why: 'Columns are added from the right, like on paper.',
          },
          {
            match: 'for leftIndex >= 0 || rightIndex >= 0 || carry > 0',
            note: 'add column by column from the right',
            tone: 'green',
            role: 'loop',
            why: 'Keeps going while either number has digits or a carry is left: 6 + 9 + 1 = 16.',
          },
          {
            match: 'total := carry',
            note: 'the column starts with the carry',
            tone: 'green',
            role: 'setup',
            why: 'Each column adds what the column to its right sent over.',
          },
          {
            match: 'if leftIndex >= 0',
            note: 'left still has a digit?',
            tone: 'green',
            role: 'guard',
            why: '"6888" is shorter than "49200", so it runs out first.',
          },
          {
            match: "total += int(left[leftIndex] - '0')",
            note: 'add its digit',
            tone: 'green',
            role: 'update',
            why: 'The total’s digit joins the column.',
          },
          {
            match: 'leftIndex--',
            note: 'one column left',
            tone: 'green',
            role: 'move',
            why: 'Moves to the next digit to the left.',
          },
          {
            match: 'if rightIndex >= 0',
            note: 'right still has a digit?',
            tone: 'green',
            role: 'guard',
            why: 'The shifted row may be longer than the total.',
          },
          {
            match: "total += int(right[rightIndex] - '0')",
            note: 'add its digit',
            tone: 'green',
            role: 'update',
            why: 'The new row’s digit joins the column.',
          },
          {
            match: 'rightIndex--',
            note: 'one column left',
            tone: 'green',
            role: 'move',
            why: 'Moves to the next digit to the left.',
          },
          {
            match: "digits = append(digits, byte('0'+total%10))",
            note: 'keep the ones digit (backwards)',
            tone: 'green',
            role: 'push',
            why: '8 + 2 = 10 keeps 0 and carries 1; digits are stored backwards again.',
          },
          {
            match: 'carry = total / 10',
            note: 'carry the tens digit',
            tone: 'green',
            role: 'update',
            why: 'The tens digit moves on to the next column.',
          },
          {
            match: 'for start, end := 0, len(digits)-1; start < end;',
            note: 'flip the sum the right way round',
            tone: 'purple',
            role: 'loop',
            why: 'Another flip: each addition pays one, on top of the row flips.',
          },
          {
            match: 'digits[start], digits[end] = digits[end], digits[start]',
            note: 'swap the ends',
            tone: 'purple',
            role: 'move',
            why: 'Swapping pairs from both ends reverses the sum in place.',
          },
          {
            match: 'return string(digits)',
            note: 'the new running total',
            tone: 'green',
            role: 'result',
            why: '6888 + 49200 = 56088.',
          },
          {
            match: 'if len(left) > len(right)',
            note: 'which is longer?',
            tone: 'teal',
            role: 'compare',
            why: 'Only used to size the sum’s buffer.',
          },
          {
            match: 'return len(left)',
            note: 'left is longer',
            tone: 'teal',
            role: 'result',
            why: 'Its length bounds the sum.',
          },
          {
            match: 'return len(right)',
            note: 'otherwise right',
            tone: 'teal',
            role: 'result',
            why: 'Ties land here too; either length works.',
          },
        ],
        cost: {
          time: 'm rows, each added to a growing total → O(m(n + m))',
          space: 'the partial row and the total → O(n + m)',
        },
      },
    },
  ],
};

export default spec;
