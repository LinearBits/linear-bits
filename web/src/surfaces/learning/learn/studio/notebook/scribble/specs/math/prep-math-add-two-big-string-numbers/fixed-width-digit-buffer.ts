import type { ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): a = "987", b = "45" → "1032".
 * The Go variant, run instrumented: width 3, digits has 4 boxes, write starts at 3.
 *   carry 0 + 7 + 5 = 12 → digits[3] = '2', carry 1
 *   carry 1 + 8 + 4 = 13 → digits[2] = '3', carry 1
 *   carry 1 + 9     = 10 → digits[1] = '0', carry 1   (b has run out)
 *   carry 1         = 1  → digits[0] = '1', carry 0   (both have run out)
 *   write = −1 → return digits[0:] = "1032"
 * Side example (why the slice matters): "123" + "45" fills boxes 3, 2, 1 with 8, 6, 1,
 * stops with write = 0 and returns digits[1:] = "168"; box 0 keeps its zero byte.
 */

const a = ['', '9', '8', '7'];
const b = ['', '', '4', '5'];
const fill = (...digits: SpecCell[]): SpecCell[][] => [
  a,
  b,
  [...Array<SpecCell>(4 - digits.length).fill(''), ...digits],
];

const spec: ScribbleSpec = {
  itemId: 'prep-math-add-two-big-string-numbers',
  solution: {
    approachId: 'fixed-width-digit-buffer',
    label: 'Fixed-width digit buffer',
    file: 'variants/fixed-width-digit-buffer.go',
  },
  title: 'Big string sum into a row of boxes',
  kicker: 'Make one box more than the longer number, then fill the boxes from the right',
  steps: [
    {
      id: 'story',
      label: 'Too long to fit',
      title: 'Add two numbers written as text',
      tone: 'teal',
      body: [
        'Two very long numbers arrive as **text**: a = "987" and b = "45" here, but real ones can have thousands of digits.',
        'A built-in number holds only about 19 digits, so we may not turn the whole text into a number. Return the sum as text too.',
      ],
      note: 'Each digit is a character: "7" is not yet the number 7.',
      scene: {
        kind: 'story',
        headline: 'What is "987" + "45"?',
        props: [
          { icon: 'scroll', label: 'Text a', sub: '"987"', tone: 'orange' },
          { icon: 'scroll', label: 'Text b', sub: '"45"', tone: 'blue' },
          { icon: 'magnifier', label: 'a + b', sub: 'as text', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'plus', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: write each digit straight into its own box.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Flip at the end, or fill in place?',
      tone: 'pink',
      body: [
        'The main way adds column by column and appends each digit, ones first. The digits come out backwards, so it flips them at the end.',
        'This way makes a row of empty [[green|boxes]] before adding and writes every digit straight into its own box, right to left. No flip, but the row size must be chosen up front.',
      ],
      note: 'Same columns, same carries, same O(n + m) time. Only where the digits land changes.',
      scene: {
        kind: 'cards',
        headline: 'Two places to put the digits',
        cards: [
          {
            title: 'Build and flip',
            lines: ['append ones digit first', 'flip the digits at the end', 'the main way'],
            value: 'flip',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Boxes from right',
            lines: ['longer length + 1 boxes', 'fill right to left', 'keep the boxes written'],
            value: 'no flip',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
        footer: 'Here we follow the boxes.',
      },
    },
    {
      id: 'room',
      label: 'How many boxes',
      title: 'One extra box is always enough',
      tone: 'orange',
      body: [
        'a has 3 digits and b has 2. Adding can make the answer at most **one** digit longer than the longer number, because a carry is only ever 0 or 1.',
        'So the code makes [[orange|3 + 1 = 4]] boxes: three for the columns, plus one on the left for a last carry.',
      ],
      note: 'Even the biggest 3-digit and 2-digit sum, 999 + 99 = 1098, fits in 4 boxes.',
      scene: {
        kind: 'array',
        headline: 'width = 3, so 4 boxes',
        rows: [{ label: 'digits', values: ['', '', '', ''] }],
        frames: [
          {
            hint: 'Boxes 1 to 3 match the three columns of 987. Box 0 is room for a carry.',
            marks: [
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'width', value: '3', tone: 'blue' },
              { label: 'boxes', value: '3 + 1 = 4', tone: 'orange' },
            ],
          },
          {
            hint: 'The worst case, 999 + 99 = 1098, still fits: its carry lands in box 0.',
            values: [['1', '0', '9', '8']],
            fresh: true,
            marks: [
              { from: 0, tone: 'orange', style: 'ring' },
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
            ],
            board: [{ label: 'worst case', value: '999 + 99 = 1098', tone: 'orange' }],
            say: { text: 'never more than one extra digit', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fill the boxes',
      title: 'Right to left, one box per column',
      tone: 'green',
      body: [
        'left walks a from the right, right walks b, and **write** walks the boxes. Each turn adds the carry plus any digits still there, puts the ones digit in box write, and steps left.',
        'The loop runs while either text has digits left **or** a carry is waiting.',
      ],
      note: 'Boxes are lined up by column: blank boxes in a and b are places a text has run out.',
      scene: {
        kind: 'array',
        headline: '987 + 45 into 4 boxes',
        showIndex: false,
        rows: [
          { label: 'a', values: a },
          { label: 'b', values: b },
          { label: 'digits', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: left on the 7, right on the 5, write on box 3, carry 0.',
            pointers: [
              { row: 0, at: 3, label: 'left', tone: 'orange' },
              { row: 1, at: 3, label: 'right', tone: 'blue' },
              { row: 2, at: 3, label: 'write', tone: 'pink' },
            ],
            board: [{ label: 'carry', value: '0', tone: 'orange' }],
          },
          {
            hint: '0 + 7 + 5 = 12: box 3 gets 2, carry 1.',
            values: fill('2'),
            pointers: [
              { row: 0, at: 3, label: 'left', tone: 'orange' },
              { row: 1, at: 3, label: 'right', tone: 'blue' },
              { row: 2, at: 3, label: 'write', tone: 'pink' },
            ],
            marks: [
              { row: 0, from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'sum', value: '0 + 7 + 5 = 12', tone: 'green' },
              { label: 'box 3', value: '2', tone: 'pink' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: '1 + 8 + 4 = 13: box 2 gets 3, carry 1.',
            values: fill('3', '2'),
            pointers: [
              { row: 0, at: 2, label: 'left', tone: 'orange' },
              { row: 1, at: 2, label: 'right', tone: 'blue' },
              { row: 2, at: 2, label: 'write', tone: 'pink' },
            ],
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
              { row: 0, from: 3, tone: 'faint', style: 'done' },
              { row: 1, from: 3, tone: 'faint', style: 'done' },
              { row: 2, from: 2, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'sum', value: '1 + 8 + 4 = 13', tone: 'green' },
              { label: 'box 2', value: '3', tone: 'pink' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'b has run out (right = −1). 1 + 9 = 10: box 1 gets 0, carry 1.',
            values: fill('0', '3', '2'),
            pointers: [
              { row: 0, at: 1, label: 'left', tone: 'orange' },
              { row: 1, at: 1, label: 'right', tone: 'blue' },
              { row: 2, at: 1, label: 'write', tone: 'pink' },
            ],
            marks: [
              { row: 0, from: 1, tone: 'green', style: 'ring' },
              { row: 0, from: 2, to: 3, tone: 'faint', style: 'done' },
              { row: 1, from: 2, to: 3, tone: 'faint', style: 'done' },
              { row: 2, from: 1, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'sum', value: '1 + 9 = 10', tone: 'green' },
              { label: 'box 1', value: '0', tone: 'pink' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Both texts have run out, but carry is 1: box 0 gets 1, carry 0. Stop.',
            values: fill('1', '0', '3', '2'),
            pointers: [{ row: 2, at: 0, label: 'write', tone: 'pink' }],
            marks: [
              { row: 0, from: 1, to: 3, tone: 'faint', style: 'done' },
              { row: 1, from: 2, to: 3, tone: 'faint', style: 'done' },
              { row: 2, from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'sum', value: '1', tone: 'green' },
              { label: 'box 0', value: '1', tone: 'pink' },
              { label: 'carry', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'write has moved to −1. digits[write+1:] is every box, 0 to 3: "1032".',
            pointers: [{ row: 2, at: -1, label: 'write', tone: 'pink' }],
            marks: [{ row: 2, from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [{ label: 'return', value: 'digits[0:]', tone: 'green' }],
            say: { text: 'no flip: the boxes already read 1032', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'no-carry',
      label: 'The spare box',
      title: 'When the extra box stays empty',
      tone: 'purple',
      body: [
        'Most sums do **not** grow a digit. Try "123" + "45": 3 + 5 = 8, 2 + 4 = 6, then 1 alone. No carry is left, so box 0 is never written.',
        'It still holds a zero byte, not even the character "0". That is why the code returns the slice from [[purple|write + 1]] on: only the boxes it wrote.',
      ],
      note: 'Run instrumented: write stops at 0, so it returns digits[1:] = "168".',
      scene: {
        kind: 'array',
        headline: '"123" + "45" in the same 4 boxes',
        showIndex: false,
        rows: [
          { label: 'a', values: ['', '1', '2', '3'] },
          { label: 'b', values: ['', '', '4', '5'] },
          { label: 'digits', values: ['', '1', '6', '8'] },
        ],
        frames: [
          {
            hint: 'Three turns filled boxes 3, 2 and 1 with 8, 6 and 1. Carry is 0, so the loop stops.',
            pointers: [{ row: 2, at: 0, label: 'write', tone: 'pink' }],
            marks: [{ row: 2, from: 1, to: 3, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'turns', value: '3', tone: 'green' },
              { label: 'carry', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'write stopped on box 0, which was never filled. Keep boxes 1 to 3: "168".',
            pointers: [{ row: 2, at: 0, label: 'write', tone: 'pink' }],
            marks: [
              { row: 2, from: 0, tone: 'red', style: 'cross' },
              { row: 2, from: 1, to: 3, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'return', value: 'digits[1:]', tone: 'purple' },
              { label: 'gives', value: '"168"', tone: 'pink' },
            ],
            say: { text: 'the spare box is cut off', tone: 'purple' },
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
        '"987" + "45" = [[pink|"1032"]]. This time the hundreds column carried, so all four boxes were used.',
        'Nothing bigger than 19 was ever stored, so the same steps work for numbers with a million digits.',
      ],
      note: 'Answer: "1032".',
      scene: {
        kind: 'array',
        headline: '987 + 45 = 1032',
        showIndex: false,
        rows: [
          { label: 'a', values: a },
          { label: 'b', values: b },
          { label: 'digits', values: ['1', '0', '3', '2'] },
        ],
        frames: [
          {
            hint: 'Each digit sits under its own column; box 0 holds the last carry.',
            marks: [
              { row: 2, from: 0, to: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '"1032"', tone: 'pink' },
              { label: 'boxes used', value: '4 of 4', tone: 'green' },
            ],
            say: { text: '987 + 45 = 1032 ✓', tone: 'green' },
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
        'width and make build the row of boxes. left, right and write walk from the right; the slice at the end drops the spare box when it was not needed.',
      ],
      note: "a[left] - '0' turns the character '7' into the number 7.",
      scene: {
        kind: 'code',
        code: "func addTwoBigStringNumbers(a string, b string) string {\n\twidth := len(a)\n\tif len(b) > width {\n\t\twidth = len(b)\n\t}\n\tdigits := make([]byte, width+1)\n\tleft, right, write := len(a)-1, len(b)-1, len(digits)-1\n\tcarry := 0\n\tfor left >= 0 || right >= 0 || carry > 0 {\n\t\tsum := carry\n\t\tif left >= 0 {\n\t\t\tsum += int(a[left] - '0')\n\t\t\tleft--\n\t\t}\n\t\tif right >= 0 {\n\t\t\tsum += int(b[right] - '0')\n\t\t\tright--\n\t\t}\n\t\tdigits[write] = byte('0' + sum%10)\n\t\twrite--\n\t\tcarry = sum / 10\n\t}\n\treturn string(digits[write+1:])\n}\n",
        notes: [
          {
            match: 'width := len(a)',
            note: 'the longer length: 3',
            tone: 'teal',
            role: 'setup',
            why: 'The answer is never shorter than the longer number, so its length sets the row of boxes.',
          },
          {
            match: 'if len(b) > width',
            note: 'is b the longer one?',
            tone: 'teal',
            role: 'compare',
            why: 'Either text may be longer; here "987" wins, so width stays 3.',
          },
          {
            match: 'width = len(b)',
            note: 'then b sets the width',
            tone: 'teal',
            role: 'update',
            why: 'When b is longer, its length decides how many columns the sum can need.',
          },
          {
            match: 'digits := make([]byte, width+1)',
            note: '3 + 1 = 4 boxes: room for a carry',
            tone: 'orange',
            role: 'setup',
            why: 'One extra box is always enough: even 999 + 99 = 1098 fits in 4, so nothing has to grow.',
          },
          {
            match: 'left, right, write := len(a)-1, len(b)-1, len(digits)-1',
            note: 'last digit of each, and the last box',
            tone: 'blue',
            role: 'setup',
            why: 'Adding starts at the ones column, and the answer is filled from its right end, so no flip is needed.',
          },
          {
            match: 'carry := 0',
            note: 'no carry before the first column',
            tone: 'orange',
            role: 'setup',
            why: 'The ones column has nothing coming in from its right.',
          },
          {
            match: 'for left >= 0 || right >= 0 || carry > 0',
            note: 'digits left, or a carry still waiting',
            tone: 'green',
            role: 'loop',
            why: 'The last carry 1 still needs a box after both texts run out, which makes the "1" of 1032.',
          },
          {
            match: 'sum := carry',
            note: 'the column starts with the carry',
            tone: 'orange',
            role: 'setup',
            why: 'Each column adds what the column to its right sent over.',
          },
          {
            match: 'if left >= 0',
            note: 'a still has a digit here?',
            tone: 'orange',
            role: 'guard',
            why: 'A shorter text runs out early; its blank columns simply add nothing.',
          },
          {
            match: "sum += int(a[left] - '0')",
            note: 'a’s digit, if a has one left',
            tone: 'orange',
            role: 'update',
            why: 'Subtracting \'0\' turns the character "7" into the number 7.',
          },
          {
            match: 'left--',
            note: 'step one digit left in a',
            tone: 'orange',
            role: 'move',
            why: 'The next column uses the next digit to the left.',
          },
          {
            match: 'if right >= 0',
            note: 'b still has a digit here?',
            tone: 'blue',
            role: 'guard',
            why: '"45" runs out after two columns, so the hundreds column skips b.',
          },
          {
            match: "sum += int(b[right] - '0')",
            note: 'b’s digit, if b has one left',
            tone: 'blue',
            role: 'update',
            why: 'b’s digit joins the column: 1 + 8 + 4 = 13 in the tens.',
          },
          {
            match: 'right--',
            note: 'step one digit left in b',
            tone: 'blue',
            role: 'move',
            why: 'Moves b’s reader to its next column to the left.',
          },
          {
            match: "digits[write] = byte('0' + sum%10)",
            note: 'ones digit straight into its box',
            tone: 'pink',
            role: 'store',
            why: 'Writing into the right box at once is what this method buys: no reversed build and no flip.',
          },
          {
            match: 'write--',
            note: 'next box to the left',
            tone: 'pink',
            role: 'move',
            why: 'The next column’s digit belongs one box further left.',
          },
          {
            match: 'carry = sum / 10',
            note: 'carry the tens digit left',
            tone: 'orange',
            role: 'update',
            why: '12 keeps 2 and sends 1 on to the next column.',
          },
          {
            match: 'return string(digits[write+1:])',
            note: 'only the boxes that were written',
            tone: 'green',
            role: 'result',
            why: 'If no final carry came, box 0 stays empty ("123" + "45" → "168"), so the slice skips it.',
          },
        ],
        cost: {
          time: 'one turn per column → O(n + m)',
          space: 'one box per digit, plus one → O(max(n, m))',
        },
      },
    },
  ],
};

export default spec;
