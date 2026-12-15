import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: num1 = "123", num2 = "456" → "56088".
 * Instrumented trace of the catalog solution (pos after each digit pair):
 *   i=2 j=2  3×6=18, sum 18 → pos[5]=8, pos[4]+=1   [0,0,0,0,1,8]
 *   i=2 j=1  3×5=15, sum 16 → pos[4]=6, pos[3]+=1   [0,0,0,1,6,8]
 *   i=2 j=0  3×4=12, sum 13 → pos[3]=3, pos[2]+=1   [0,0,1,3,6,8]
 *   i=1 j=2  2×6=12, sum 18 → pos[4]=8, pos[3]+=1   [0,0,1,4,8,8]
 *   i=1 j=1  2×5=10, sum 14 → pos[3]=4, pos[2]+=1   [0,0,2,4,8,8]
 *   i=1 j=0  2×4=8,  sum 10 → pos[2]=0, pos[1]+=1   [0,1,0,4,8,8]
 *   i=0 j=2  1×6=6,  sum 10 → pos[3]=0, pos[2]+=1   [0,1,1,0,8,8]
 *   i=0 j=1  1×5=5,  sum 6  → pos[2]=6, pos[1]+=0   [0,1,6,0,8,8]
 *   i=0 j=0  1×4=4,  sum 5  → pos[1]=5, pos[0]+=0   [0,5,6,0,8,8]
 *   trim: skip pos[0]=0, then 5 6 0 8 8 → "56088"
 * Without the "0" guard, "0" × "45" leaves pos [0,0,0] and the trim keeps nothing: "".
 */

const num1 = [1, 2, 3];
const num2 = [4, 5, 6];
const slots = [0, 5, 6, 0, 8, 8];

const spec: ScribbleSpec = {
  itemId: 'prep-math-multiply-strings',
  title: 'How Multiply Strings works',
  kicker: 'School long multiplication, squeezed into one row of slots',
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
        footer: 'Up to 200 digits each: far too big for any built-in number.',
      },
    },
    {
      id: 'two-ways',
      label: 'Convert or by hand?',
      title: 'Why not just convert them?',
      tone: 'pink',
      body: [
        'The quick idea is to turn both strips into numbers and multiply. A 64-bit number holds only about **19 digits**, so 200-digit strips overflow at once.',
        'So multiply the way you do on paper: [[green|one digit times one digit]], keeping track of place values yourself.',
      ],
      note: 'One digit times one digit is at most 9 × 9 = 81. That always fits.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to multiply the strips',
        cards: [
          {
            title: 'Convert first',
            lines: ['text → number → ×', 'fine for 123 × 456', 'breaks past 19 digits'],
            value: 'overflow',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Digit by digit',
            lines: ['every digit pair', 'into place slots', 'carry like at school'],
            value: 'any size',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Where products land',
      title: 'Each digit pair has a home slot',
      tone: 'orange',
      body: [
        'A 3-digit number times a 3-digit number has at most **6 digits**. So line up 6 slots, one per place value, from 100k down to 1.',
        'Digit i of num1 times digit j of num2 lands in slot [[green|i + j + 1]]. Its tens spill one slot left, into [[orange|i + j]].',
      ],
      note: 'Example: 2 (tens) × 6 (ones) = tens. i = 1, j = 2, so slot 1 + 2 + 1 = 4 is the tens slot.',
      scene: {
        kind: 'array',
        headline: 'Slot i + j + 1 is the right place value',
        rows: [
          { label: 'num1', values: num1 },
          { label: 'num2', values: num2 },
          { label: 'slots', values: ['100k', '10k', '1k', '100', '10', '1'] },
        ],
        frames: [
          {
            hint: 'Six slots, one per place value: 100k, 10k, 1k, 100, 10, 1.',
          },
          {
            hint: '3 × 6: i = 2, j = 2 → slot 5, the ones. Ones times ones is ones.',
            links: [
              { from: [0, 2], to: [2, 5], tone: 'green', label: '3' },
              { from: [1, 2], to: [2, 5], tone: 'green', label: '6' },
            ],
            marks: [{ row: 2, from: 5, tone: 'green', style: 'ring' }],
          },
          {
            hint: '2 × 6: i = 1, j = 2 → slot 4, the tens. Tens times ones is tens.',
            links: [
              { from: [0, 1], to: [2, 4], tone: 'green', label: '2' },
              { from: [1, 2], to: [2, 4], tone: 'green', label: '6' },
            ],
            marks: [{ row: 2, from: 4, tone: 'green', style: 'ring' }],
          },
          {
            hint: '1 × 4: i = 0, j = 0 → slot 1, the 10k. Hundreds times hundreds.',
            links: [
              { from: [0, 0], to: [2, 1], tone: 'green', label: '1' },
              { from: [1, 0], to: [2, 1], tone: 'green', label: '4' },
            ],
            marks: [
              { row: 2, from: 1, tone: 'green', style: 'ring' },
              { row: 2, from: 0, tone: 'orange', style: 'fill' },
            ],
            say: { text: 'slot 0 only ever catches carries', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fill the slots',
      title: 'Nine digit pairs, nine small sums',
      tone: 'green',
      body: [
        'Finger [[orange|i]] walks num1 from the right; for each i, finger [[blue|j]] walks all of num2 from the right.',
        'Each pair: multiply, add what the [[green|home slot]] already holds, keep the ones digit there and add the tens to the slot on its left.',
      ],
      note: 'A slot can be written several times. Old numbers are crossed out as they change.',
      scene: {
        kind: 'array',
        headline: '"123" × "456" into six slots',
        rows: [
          { label: 'num1', values: num1 },
          { label: 'num2', values: num2 },
          { label: 'pos', values: [0, 0, 0, 0, 0, 0] },
        ],
        frames: [
          {
            hint: 'Six empty slots: 3 digits times 3 digits never needs more than 6.',
            board: [{ label: 'slots', value: '3 + 3 = 6' }],
          },
          {
            hint: '3 × 6 = 18. Keep 8 in slot 5, carry 1 into slot 4.',
            values: [num1, num2, [0, 0, 0, 0, 1, 8]],
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'orange' },
              { row: 1, at: 2, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 2, from: 5, tone: 'green', style: 'ring' },
              { row: 2, from: 4, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'multiply', value: '3 × 6 = 18' },
              { label: 'sum', value: '18 + 0 = 18' },
              { label: 'keep', value: '8, carry 1', tone: 'green' },
            ],
          },
          {
            hint: '3 × 5 = 15, plus the 1 in slot 4 = 16. Keep 6, carry 1 into slot 3.',
            values: [num1, num2, [0, 0, 0, 1, 6, 8]],
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'orange' },
              { row: 1, at: 1, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 2, from: 4, tone: 'green', style: 'ring' },
              { row: 2, from: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'multiply', value: '3 × 5 = 15' },
              { label: 'sum', value: '15 + 1 = 16' },
              { label: 'keep', value: '6, carry 1', tone: 'green' },
            ],
          },
          {
            hint: '3 × 4 = 12, plus 1 = 13. Keep 3 in slot 3, carry 1 into slot 2.',
            values: [num1, num2, [0, 0, 1, 3, 6, 8]],
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'orange' },
              { row: 1, at: 0, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 2, from: 3, tone: 'green', style: 'ring' },
              { row: 2, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'multiply', value: '3 × 4 = 12' },
              { label: 'sum', value: '12 + 1 = 13' },
              { label: 'keep', value: '3, carry 1', tone: 'green' },
            ],
            say: { text: 'digit 3 done: 3 × 456 = 1368 so far', tone: 'faint' },
          },
          {
            hint: 'i moves to the 2. 2 × 6 = 12, plus the 6 in slot 4 = 18. Keep 8, carry 1.',
            values: [num1, num2, [0, 0, 1, 4, 8, 8]],
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'orange' },
              { row: 1, at: 2, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 2, from: 4, tone: 'green', style: 'ring' },
              { row: 2, from: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'multiply', value: '2 × 6 = 12' },
              { label: 'sum', value: '12 + 6 = 18' },
              { label: 'keep', value: '8, carry 1', tone: 'green' },
            ],
          },
          {
            hint: '2 × 5 = 10, plus the 4 in slot 3 = 14. Keep 4, carry 1 into slot 2.',
            values: [num1, num2, [0, 0, 2, 4, 8, 8]],
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'orange' },
              { row: 1, at: 1, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 2, from: 3, tone: 'green', style: 'ring' },
              { row: 2, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'multiply', value: '2 × 5 = 10' },
              { label: 'sum', value: '10 + 4 = 14' },
              { label: 'keep', value: '4, carry 1', tone: 'green' },
            ],
          },
          {
            hint: '2 × 4 = 8, plus the 2 in slot 2 = 10. Keep 0, carry 1 into slot 1.',
            values: [num1, num2, [0, 1, 0, 4, 8, 8]],
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'orange' },
              { row: 1, at: 0, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 2, from: 2, tone: 'green', style: 'ring' },
              { row: 2, from: 1, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'multiply', value: '2 × 4 = 8' },
              { label: 'sum', value: '8 + 2 = 10' },
              { label: 'keep', value: '0, carry 1', tone: 'green' },
            ],
          },
          {
            hint: 'i moves to the 1. 1 × 6 = 6, plus the 4 in slot 3 = 10. Keep 0, carry 1.',
            values: [num1, num2, [0, 1, 1, 0, 8, 8]],
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'orange' },
              { row: 1, at: 2, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 2, from: 3, tone: 'green', style: 'ring' },
              { row: 2, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'multiply', value: '1 × 6 = 6' },
              { label: 'sum', value: '6 + 4 = 10' },
              { label: 'keep', value: '0, carry 1', tone: 'green' },
            ],
          },
          {
            hint: '1 × 5 = 5, plus the 1 in slot 2 = 6. Keep 6, nothing to carry.',
            values: [num1, num2, [0, 1, 6, 0, 8, 8]],
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'orange' },
              { row: 1, at: 1, label: 'j', tone: 'blue' },
            ],
            marks: [{ row: 2, from: 2, tone: 'green', style: 'ring' }],
            board: [
              { label: 'multiply', value: '1 × 5 = 5' },
              { label: 'sum', value: '5 + 1 = 6' },
              { label: 'keep', value: '6, carry 0', tone: 'green' },
            ],
          },
          {
            hint: '1 × 4 = 4, plus the 1 in slot 1 = 5. Keep 5. All nine pairs done.',
            values: [num1, num2, slots],
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'orange' },
              { row: 1, at: 0, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 2, from: 1, tone: 'green', style: 'ring' },
              { row: 2, from: 0, to: 5, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'multiply', value: '1 × 4 = 4' },
              { label: 'sum', value: '4 + 1 = 5' },
              { label: 'keep', value: '5, carry 0', tone: 'green' },
            ],
            say: { text: 'slots read 0 5 6 0 8 8', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'trim',
      label: 'Skip front zeros',
      title: 'Copy the slots, skipping front zeros',
      tone: 'purple',
      body: [
        'Slot 0 was saved for a carry that never came, so it still holds 0. The answer must not start with it.',
        'Read the slots left to right. Skip a 0 only while the answer is still [[purple|empty]]. Once a digit is written, every 0 counts.',
      ],
      note: 'The 0 in slot 3 stays: it is a real hundreds digit inside 56088.',
      scene: {
        kind: 'array',
        headline: 'Slots → answer text',
        rows: [
          { label: 'pos', values: slots },
          { label: 'res', values: ['', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start with an empty answer and read slot 0.',
            pointers: [{ at: 0, label: 'p', tone: 'purple' }],
          },
          {
            hint: 'Slot 0 is 0 and the answer is empty: a front zero. Skip it.',
            pointers: [{ at: 0, label: 'p', tone: 'purple' }],
            marks: [{ from: 0, tone: 'faint', style: 'cross' }],
          },
          {
            hint: '5 and 6 are not zero: write them down.',
            values: [slots, [5, 6, '', '', '']],
            pointers: [{ at: 2, label: 'p', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, to: 2, tone: 'purple', style: 'fill' },
            ],
          },
          {
            hint: 'Slot 3 is 0, but the answer is not empty: keep this zero.',
            values: [slots, [5, 6, 0, '', '']],
            pointers: [{ at: 3, label: 'p', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, to: 3, tone: 'purple', style: 'fill' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
            say: { text: 'a zero in the middle is a real digit', tone: 'orange' },
          },
          {
            hint: '8 and 8 go on the end. The answer reads 56088.',
            values: [slots, [5, 6, 0, 8, 8]],
            pointers: [{ at: 5, label: 'p', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, to: 5, tone: 'purple', style: 'fill' },
              { row: 1, from: 0, to: 4, tone: 'green', style: 'done' },
            ],
          },
        ],
      },
    },
    {
      id: 'zero',
      label: 'Why check for "0"?',
      title: 'The "0" check comes first',
      tone: 'red',
      body: [
        'Try "0" × "45" without the first check. Every product is 0, so all three slots stay 0.',
        'Then the trim skips **every** slot as a front zero, and the answer comes out as empty text, not "0". So the code answers "0" straight away.',
      ],
      note: 'This is why the very first lines return "0" when either strip is "0".',
      scene: {
        kind: 'array',
        headline: '"0" × "45" without the check',
        rows: [
          { label: 'pos', values: [0, 0, 0] },
          { label: 'res', values: [''] },
        ],
        frames: [
          {
            hint: 'All slots are 0 and the answer is still empty, so each one is skipped.',
            marks: [{ from: 0, to: 2, tone: 'red', style: 'cross' }],
            board: [
              { label: 'without', value: '""', tone: 'red' },
              { label: 'with check', value: '"0"', tone: 'green' },
            ],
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
        'Nine digit pairs, a few carries, one front zero skipped: [[pink|"123" × "456" = "56088"]].',
        'Check it the school way: 123 × 6 = 738, 123 × 50 = 6150, 123 × 400 = 49200, and they add up to 56088.',
      ],
      note: 'Answer: "56088".',
      scene: {
        kind: 'array',
        headline: '"123" × "456"',
        showIndex: false,
        rows: [{ label: 'answer', values: [5, 6, 0, 8, 8] }],
        frames: [
          {
            hint: 'Five digits: slot 0 was dropped, the inner 0 was kept.',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [
              { label: '123 × 456', value: '"56088"', tone: 'pink' },
              { label: 'slots used', value: '6, one trimmed' },
            ],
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
        'pos is the row of slots. The two loops are fingers i and j. The last loop copies the slots into text, skipping front zeros.',
      ],
      note: "num1[i]-'0' turns the character '3' into the number 3.",
      scene: {
        kind: 'code',
        code: 'func multiply(num1 string, num2 string) string {\n\tif num1 == "0" || num2 == "0" {\n\t\treturn "0"\n\t}\n\tm, n := len(num1), len(num2)\n\tpos := make([]int, m+n)\n\tfor i := m - 1; i >= 0; i-- {\n\t\tfor j := n - 1; j >= 0; j-- {\n\t\t\tmul := int(num1[i]-\'0\') * int(num2[j]-\'0\')\n\t\t\tsum := mul + pos[i+j+1]\n\t\t\tpos[i+j+1] = sum % 10\n\t\t\tpos[i+j] += sum / 10\n\t\t}\n\t}\n\tvar res []byte\n\tfor _, p := range pos {\n\t\tif len(res) > 0 || p != 0 {\n\t\t\tres = append(res, byte(\'0\'+p))\n\t\t}\n\t}\n\treturn string(res)\n}\n',
        notes: [
          {
            match: 'if num1 == "0" || num2 == "0"',
            note: 'a zero strip: answer "0" at once',
            tone: 'red',
            role: 'guard',
            why: 'With a 0 every slot stays 0 and the trim skips them all, giving "" instead of "0".',
          },
          {
            match: 'return "0"',
            note: 'the product is zero',
            tone: 'red',
            role: 'result',
            why: 'Anything times 0 is 0, so no slots are needed.',
          },
          {
            match: 'm, n := len(num1), len(num2)',
            note: 'how many digits each',
            tone: 'teal',
            role: 'setup',
            why: 'The digit counts decide how many slots the product can need.',
          },
          {
            match: 'pos := make([]int, m+n)',
            note: 'm + n empty slots',
            tone: 'green',
            role: 'setup',
            why: 'A 3-digit times a 3-digit number has at most 6 digits, so 6 slots always have room.',
          },
          {
            match: 'for i := m - 1; i >= 0; i--',
            note: 'finger i: num1 from the right',
            tone: 'orange',
            role: 'loop',
            why: 'Like paper multiplication, start with the ones digit of num1.',
          },
          {
            match: 'for j := n - 1; j >= 0; j--',
            note: 'finger j: num2 from the right',
            tone: 'blue',
            role: 'loop',
            why: 'Every digit of 123 meets every digit of 456: nine small products.',
          },
          {
            match: "mul := int(num1[i]-'0') * int(num2[j]-'0')",
            note: 'one digit times one digit',
            tone: 'green',
            role: 'setup',
            why: 'One pair is at most 81, so nothing ever overflows, even for 200-digit strips.',
          },
          {
            match: 'sum := mul + pos[i+j+1]',
            note: 'plus what the home slot holds',
            tone: 'green',
            role: 'update',
            why: 'Digit i times digit j lands in place i + j + 1, which may already hold part of the total.',
          },
          {
            match: 'pos[i+j+1] = sum % 10',
            note: 'keep the ones digit there',
            tone: 'green',
            role: 'store',
            why: 'Each slot keeps a single digit.',
          },
          {
            match: 'pos[i+j] += sum / 10',
            note: 'carry the tens one slot left',
            tone: 'orange',
            role: 'store',
            why: 'The tens move one place left; later pairs keep settling that slot.',
          },
          {
            match: 'var res []byte',
            note: 'the answer text, empty',
            tone: 'purple',
            role: 'setup',
            why: 'Digits are copied in here, left to right.',
          },
          {
            match: 'for _, p := range pos',
            note: 'read the slots left to right',
            tone: 'purple',
            role: 'loop',
            why: 'The slots already hold the digits in order, biggest place first.',
          },
          {
            match: 'if len(res) > 0 || p != 0',
            note: 'skip only the front zeros',
            tone: 'purple',
            role: 'branch',
            why: 'Slot 0 holds an unused 0; once a digit is written, every later 0 is a real digit.',
          },
          {
            match: "res = append(res, byte('0'+p))",
            note: 'copy the digit as text',
            tone: 'purple',
            role: 'push',
            why: "Adding '0' turns the number 5 into the character '5'.",
          },
          {
            match: 'return string(res)',
            note: '"56088"',
            tone: 'pink',
            role: 'result',
            why: '123 × 456 = [[pink|"56088"]], still as text.',
          },
        ],
        cost: {
          time: 'every digit pair once → O(m × n)',
          space: 'm + n slots → O(m + n)',
        },
      },
    },
  ],
};

export default spec;
