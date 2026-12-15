import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: num1 = "25", num2 = "34" → "850".
 * Instrumented trace of the catalog solution (result after each digit pair):
 *   i=1 j=1  5×4=20, sum 20 → result[3]=0, result[2]+=2   [0,0,2,0]
 *   i=1 j=0  5×3=15, sum 17 → result[2]=7, result[1]+=1   [0,1,7,0]
 *   i=0 j=1  2×4=8,  sum 15 → result[2]=5, result[1]+=1   [0,2,5,0]
 *   i=0 j=0  2×3=6,  sum 8  → result[1]=8, result[0]+=0   [0,8,5,0]
 *   trim: start 0 → 1 (result[0] is 0), result[1] = 8 stops it → "850"
 */

const num1 = [2, 5];
const num2 = [3, 4];
const slots = [0, 8, 5, 0];

const spec: ScribbleSpec = {
  itemId: 'prep-math-multiply-string-numbers',
  title: 'How Multiply string numbers works',
  kicker: 'Crates of marbles, an order sheet in text, and four place-value slots',
  steps: [
    {
      id: 'story',
      label: 'The order sheet',
      title: 'Multiply numbers that are only text',
      tone: 'teal',
      body: [
        'A toy shop orders [[blue|"34"]] crates with [[orange|"25"]] marbles in each. The order sheet stores every number as **text**.',
        'How many marbles is that? Answer as text too, and never turn a whole strip of text into one built-in number.',
      ],
      note: 'The rule matters because real strips can be hundreds of digits long.',
      scene: {
        kind: 'story',
        headline: 'What is "25" × "34"?',
        props: [
          { icon: 'box', label: 'Per crate', sub: '"25" marbles', tone: 'orange' },
          { icon: 'shelf', label: 'Crates', sub: '"34"', tone: 'blue' },
          { icon: 'scroll', label: 'Total', sub: 'as text?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'times', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Digits in, digits out: text all the way.',
      },
    },
    {
      id: 'too-big',
      label: 'Just convert?',
      title: 'Built-in numbers run out of room',
      tone: 'pink',
      body: [
        'Turning "25" into 25 works here. But a 64-bit number only holds about **19 digits**, and these strips may be far longer.',
        'So we multiply the school way, [[green|one digit pair at a time]]. A digit pair is at most 9 × 9 = 81, which always fits.',
      ],
      note: 'Why below 100? A home slot holds at most 9, plus one fresh carry of at most 9. So a sum is at most 81 + 18 = 99.',
      scene: {
        kind: 'growth',
        headline: 'Digits in a strip vs a 64-bit number',
        rows: [
          { left: '2 digits', right: 'fits easily' },
          { left: '19 digits', right: 'just about fits' },
          { left: '20 digits', right: 'overflow!' },
          { left: '200 digits', right: 'hopeless' },
        ],
        mood: 'worried',
        footer: 'Digit by digit has no size limit.',
      },
    },
    {
      id: 'idea',
      label: 'Home slots',
      title: 'Every digit pair has a home slot',
      tone: 'orange',
      body: [
        'A 2-digit number times a 2-digit number has at most **4 digits**. Line up 4 slots for the thousands, hundreds, tens and ones.',
        'The digit at i times the digit at j belongs in slot [[green|i + j + 1]]. Its tens spill into slot [[orange|i + j]], one place to the left.',
      ],
      note: 'Slot 0 never gets a product of its own. It only catches carries.',
      scene: {
        kind: 'array',
        headline: 'Slot i + j + 1 is the right place value',
        rows: [
          { label: 'num1', values: num1 },
          { label: 'num2', values: num2 },
          { label: 'slots', values: ['1000', '100', '10', '1'] },
        ],
        frames: [
          {
            hint: 'Four slots: thousands, hundreds, tens, ones.',
          },
          {
            hint: '5 × 4: i = 1, j = 1 → slot 3, the ones. Ones times ones is ones.',
            links: [
              { from: [0, 1], to: [2, 3], tone: 'green', label: '5' },
              { from: [1, 1], to: [2, 3], tone: 'green', label: '4' },
            ],
            marks: [{ row: 2, from: 3, tone: 'green', style: 'ring' }],
          },
          {
            hint: '2 × 3: i = 0, j = 0 → slot 1, the hundreds. 20 × 30 = 600.',
            links: [
              { from: [0, 0], to: [2, 1], tone: 'green', label: '2' },
              { from: [1, 0], to: [2, 1], tone: 'green', label: '3' },
            ],
            marks: [
              { row: 2, from: 1, tone: 'green', style: 'ring' },
              { row: 2, from: 0, tone: 'orange', style: 'fill' },
            ],
            say: { text: 'slot 0 waits for a carry', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fill the slots',
      title: 'Four digit pairs into four slots',
      tone: 'green',
      body: [
        'Finger [[orange|i]] walks "25" from the right. For each i, finger [[blue|j]] walks all of "34" from the right.',
        'Each pair: multiply, add what the home slot already holds, keep the ones digit there and push the tens one slot left.',
      ],
      note: 'Crossed-out numbers are what a slot held before this pair.',
      scene: {
        kind: 'array',
        headline: '"25" × "34" into four slots',
        rows: [
          { label: 'num1', values: num1 },
          { label: 'num2', values: num2 },
          { label: 'result', values: [0, 0, 0, 0] },
        ],
        frames: [
          {
            hint: 'Four slots, all 0: 2 digits times 2 digits needs at most 4.',
            board: [{ label: 'slots', value: '2 + 2 = 4' }],
          },
          {
            hint: '5 × 4 = 20. Keep 0 in slot 3, carry 2 into slot 2.',
            values: [num1, num2, [0, 0, 2, 0]],
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'orange' },
              { row: 1, at: 1, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 2, from: 3, tone: 'green', style: 'ring' },
              { row: 2, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'multiply', value: '5 × 4 = 20' },
              { label: 'sum', value: '20 + 0 = 20' },
              { label: 'keep', value: '0, carry 2', tone: 'green' },
            ],
          },
          {
            hint: '5 × 3 = 15, plus the 2 in slot 2 = 17. Keep 7, carry 1 into slot 1.',
            values: [num1, num2, [0, 1, 7, 0]],
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'orange' },
              { row: 1, at: 0, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 2, from: 2, tone: 'green', style: 'ring' },
              { row: 2, from: 1, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'multiply', value: '5 × 3 = 15' },
              { label: 'sum', value: '15 + 2 = 17' },
              { label: 'keep', value: '7, carry 1', tone: 'green' },
            ],
            say: { text: 'digit 5 done: 5 × 34 = 170 so far', tone: 'faint' },
          },
          {
            hint: 'i moves to the 2. 2 × 4 = 8, plus the 7 in slot 2 = 15. Keep 5, carry 1.',
            values: [num1, num2, [0, 2, 5, 0]],
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'orange' },
              { row: 1, at: 1, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 2, from: 2, tone: 'green', style: 'ring' },
              { row: 2, from: 1, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'multiply', value: '2 × 4 = 8' },
              { label: 'sum', value: '8 + 7 = 15' },
              { label: 'keep', value: '5, carry 1', tone: 'green' },
            ],
          },
          {
            hint: '2 × 3 = 6, plus the 2 in slot 1 = 8. Keep 8, nothing to carry.',
            values: [num1, num2, slots],
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'orange' },
              { row: 1, at: 0, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 2, from: 1, tone: 'green', style: 'ring' },
              { row: 2, from: 0, to: 3, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'multiply', value: '2 × 3 = 6' },
              { label: 'sum', value: '6 + 2 = 8' },
              { label: 'keep', value: '8, carry 0', tone: 'green' },
            ],
            say: { text: 'slots read 0 8 5 0', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'trim',
      label: 'Slide past zeros',
      title: 'Slide start past the front zeros',
      tone: 'purple',
      body: [
        'The carry into slot 0 never came, so it still holds 0. A finger called [[purple|start]] slides right while it sits on a 0.',
        'It stops at the first real digit, and everything from there on is copied out: **trailing zeros stay**.',
      ],
      note: 'start never passes the last slot, so the answer always keeps at least one digit.',
      scene: {
        kind: 'array',
        headline: 'Slots → answer text',
        rows: [
          { label: 'result', values: slots },
          { label: 'out', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'start begins at slot 0.',
            pointers: [{ at: 0, label: 'start', tone: 'purple' }],
          },
          {
            hint: 'Slot 0 is 0: slide start to slot 1. Slot 1 is 8, so it stops.',
            pointers: [{ at: 1, label: 'start', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'purple', style: 'ring' },
            ],
          },
          {
            hint: 'Copy slots 1 to 3: 8, 5 and the trailing 0.',
            values: [slots, [8, 5, 0]],
            pointers: [{ at: 1, label: 'start', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, to: 3, tone: 'purple', style: 'fill' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
            say: { text: 'the end 0 is a real ones digit: keep it', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'How many marbles?',
      tone: 'pink',
      body: [
        'Four digit pairs, three carries, one front zero skipped: [[pink|"25" × "34" = "850"]] marbles.',
        'Check it: 25 × 30 = 750 and 25 × 4 = 100, which make 850.',
      ],
      note: 'Answer: "850".',
      scene: {
        kind: 'array',
        headline: '"25" × "34"',
        showIndex: false,
        rows: [{ label: 'answer', values: [8, 5, 0] }],
        frames: [
          {
            hint: 'Three digits: slot 0 was dropped, the end 0 was kept.',
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: '25 × 34', value: '"850"', tone: 'pink' },
              { label: 'start', value: '1' },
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
        'result is the row of slots and the two loops are fingers i and j. The start loop slides past front zeros, and the builder copies the rest as text.',
      ],
      note: "num1[i]-'0' turns the character '5' into the number 5.",
      scene: {
        kind: 'code',
        code: 'import (\n\t"strings"\n)\n\nfunc multiplyStringNumbers(num1 string, num2 string) string {\n\tif num1 == "0" || num2 == "0" {\n\t\treturn "0"\n\t}\n\tm, n := len(num1), len(num2)\n\tresult := make([]int, m+n)\n\tfor i := m - 1; i >= 0; i-- {\n\t\tfor j := n - 1; j >= 0; j-- {\n\t\t\tmul := int(num1[i]-\'0\') * int(num2[j]-\'0\')\n\t\t\tsum := mul + result[i+j+1]\n\t\t\tresult[i+j+1] = sum % 10\n\t\t\tresult[i+j] += sum / 10\n\t\t}\n\t}\n\tstart := 0\n\tfor start < len(result)-1 && result[start] == 0 {\n\t\tstart++\n\t}\n\tvar out strings.Builder\n\tfor ; start < len(result); start++ {\n\t\tout.WriteByte(byte(\'0\' + result[start]))\n\t}\n\treturn out.String()\n}\n',
        notes: [
          {
            match: 'if num1 == "0" || num2 == "0"',
            note: 'a zero strip: answer "0" at once',
            tone: 'red',
            role: 'guard',
            why: 'Anything times 0 is 0, so the answer is known at once and the whole m × n slot loop is skipped.',
          },
          {
            match: 'return "0"',
            note: 'the product is zero',
            tone: 'red',
            role: 'result',
            why: 'One character answers the whole multiplication.',
          },
          {
            match: 'm, n := len(num1), len(num2)',
            note: 'how many digits each',
            tone: 'teal',
            role: 'setup',
            why: 'The digit counts decide how many slots the product can need.',
          },
          {
            match: 'result := make([]int, m+n)',
            note: 'm + n slots, all 0',
            tone: 'green',
            role: 'setup',
            why: 'A 2-digit times a 2-digit number has at most 4 digits, so 4 slots always have room.',
          },
          {
            match: 'for i := m - 1; i >= 0; i--',
            note: 'finger i: num1 from the right',
            tone: 'orange',
            role: 'loop',
            why: 'Like school multiplication, start from the ones digit of the first number.',
          },
          {
            match: 'for j := n - 1; j >= 0; j--',
            note: 'finger j: num2 from the right',
            tone: 'blue',
            role: 'loop',
            why: 'Every digit of one number meets every digit of the other: 2 × 2 = 4 pairs here.',
          },
          {
            match: "mul := int(num1[i]-'0') * int(num2[j]-'0')",
            note: 'one digit times one digit',
            tone: 'green',
            role: 'setup',
            why: 'One pair is at most 9 × 9 = 81, so it always fits, however long the strips are.',
          },
          {
            match: 'sum := mul + result[i+j+1]',
            note: 'plus what the home slot holds',
            tone: 'green',
            role: 'update',
            why: 'Digit i times digit j belongs in place i + j + 1, which may already hold part of the total.',
          },
          {
            match: 'result[i+j+1] = sum % 10',
            note: 'keep the ones digit there',
            tone: 'green',
            role: 'store',
            why: 'A slot holds one digit, so only the ones part stays home.',
          },
          {
            match: 'result[i+j] += sum / 10',
            note: 'carry the tens one slot left',
            tone: 'orange',
            role: 'store',
            why: 'The tens belong one place to the left; later pairs will settle that slot too.',
          },
          {
            match: 'start := 0',
            note: 'finger at the first slot',
            tone: 'purple',
            role: 'setup',
            why: 'The first slot may hold a 0 that no carry ever reached, so we look for the first real digit.',
          },
          {
            match: 'for start < len(result)-1 && result[start] == 0',
            note: 'slide start past front zeros',
            tone: 'purple',
            role: 'loop',
            why: 'Slot 0 is still 0 for 850; stopping one short of the end keeps at least one digit.',
          },
          {
            match: 'start++',
            note: 'skip one front zero',
            tone: 'purple',
            role: 'move',
            why: 'A leading 0 would make "0850", so it is stepped over.',
          },
          {
            match: 'var out strings.Builder',
            note: 'the answer text',
            tone: 'pink',
            role: 'setup',
            why: 'The product is handed back as text, built digit by digit.',
          },
          {
            match: 'for ; start < len(result); start++',
            note: 'copy the slots from start on',
            tone: 'purple',
            role: 'loop',
            why: 'Everything after the first real digit counts, including the trailing 0 of 850.',
          },
          {
            match: "out.WriteByte(byte('0' + result[start]))",
            note: 'copy each digit as text',
            tone: 'purple',
            role: 'push',
            why: "Adding '0' turns the number 8 back into the character '8'.",
          },
          {
            match: 'return out.String()',
            note: '"850"',
            tone: 'pink',
            role: 'result',
            why: '25 × 34 = [[pink|"850"]], built without ever holding a big number.',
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
