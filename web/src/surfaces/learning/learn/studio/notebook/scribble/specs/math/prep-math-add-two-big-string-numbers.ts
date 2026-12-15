import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: a = "987", b = "45" → "1032".
 *
 * Instrumented trace of the catalog solution (one line per loop turn):
 *   i=2 j=1   carry 0 + 7 + 5 = 12 → digit 2, carry 1   out "2"
 *   i=1 j=0   carry 1 + 8 + 4 = 13 → digit 3, carry 1   out "23"
 *   i=0 j=−1  carry 1 + 9     = 10 → digit 0, carry 1   out "230"
 *   i=−1 j=−1 carry 1         = 1  → digit 1, carry 0   out "2301"
 *   reverse: swap 0↔3 → "1302", swap 1↔2 → "1032", l > r → "1032"
 * Boxes are right-aligned by column: blank boxes are places a string has run out.
 */

const a = ['', '9', '8', '7'];
const b = ['', '', '4', '5'];

const spec: ScribbleSpec = {
  itemId: 'prep-math-add-two-big-string-numbers',
  title: 'How Add Big String Numbers works',
  kicker: 'Numbers too long for any calculator, added the way you learned at school',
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
        footer: 'No turning the whole text into a number.',
      },
    },
    {
      id: 'two-ways',
      label: 'Convert or column?',
      title: 'Converting breaks on big numbers',
      tone: 'pink',
      body: [
        'Turning each text into a built-in number works for 987 + 45, but a 64-bit number tops out near **9 quintillion**, just 19 digits. A thousand-digit number simply does not fit.',
        'Column addition only ever looks at [[green|one digit pair]] and a carry, so the length never matters.',
      ],
      note: 'This is the same trick as Add Binary, with 10 in place of 2.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to add the texts',
        cards: [
          {
            title: 'Convert first',
            lines: ['text → number → add', 'fine for 987 + 45', 'breaks past 19 digits'],
            value: 'overflow',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Column addition',
            lines: ['right to left', 'one digit pair at a time', 'pass the carry along'],
            value: 'any size',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'column-rule',
      label: 'The column rule',
      title: 'One column: write sum % 10, carry sum / 10',
      tone: 'orange',
      body: [
        'A column adds a digit from a, a digit from b and the carry. The biggest it can be is 9 + 9 + 1 = 19.',
        'Write the ones digit, [[blue|sum % 10]], and carry the tens digit, [[orange|sum / 10]], which is always 0 or 1.',
      ],
      note: 'sum % 10 is the remainder after dividing by 10: the last digit of sum.',
      scene: {
        kind: 'array',
        headline: 'Split each column sum into two digits',
        showIndex: false,
        rows: [
          { label: 'sum', values: [5, 10, 12, 19] },
          { label: 'write', values: [5, 0, 2, 9] },
          { label: 'carry', values: [0, 1, 1, 1] },
        ],
        frames: [
          {
            hint: 'Any sum of 10 or more writes its last digit and carries a 1 to the left.',
            marks: [
              { row: 0, from: 1, to: 3, tone: 'orange', style: 'ring' },
              { row: 2, from: 1, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'write', value: 'sum % 10', tone: 'blue' },
              { label: 'carry', value: 'sum / 10', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Add the columns',
      title: 'Right to left, carry passing along',
      tone: 'green',
      body: [
        'i points at a’s last digit, j at b’s. Each turn adds the carry plus any digits still there, writes one digit to **out**, and moves both pointers left.',
        'The loop runs while either text has digits left **or** a carry is waiting.',
      ],
      note: 'out collects digits ones first, tens next: backwards.',
      scene: {
        kind: 'array',
        headline: '987 + 45, one column per turn',
        showIndex: false,
        rows: [
          { label: 'a', values: a },
          { label: 'b', values: b },
        ],
        frames: [
          {
            hint: 'Start: i on the 7, j on the 5, carry 0, out empty.',
            pointers: [
              { row: 0, at: 3, label: 'i', tone: 'orange' },
              { row: 1, at: 3, label: 'j', tone: 'blue' },
            ],
            board: [
              { label: 'carry', value: '0', tone: 'orange' },
              { label: 'out', value: 'empty', tone: 'teal' },
            ],
          },
          {
            hint: 'Ones column: 0 + 7 + 5 = 12. Write 2, carry 1.',
            pointers: [
              { row: 0, at: 3, label: 'i', tone: 'orange' },
              { row: 1, at: 3, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
            ],
            hops: [{ row: 0, from: 3, to: 2, tone: 'orange', label: 'carry 1' }],
            strip: { label: 'out', items: ['2'] },
            board: [
              { label: 'sum', value: '0 + 7 + 5 = 12', tone: 'green' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Tens column: carry 1 + 8 + 4 = 13. Write 3, carry 1.',
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'orange' },
              { row: 1, at: 2, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
              { row: 0, from: 3, tone: 'faint', style: 'done' },
              { row: 1, from: 3, tone: 'faint', style: 'done' },
            ],
            hops: [{ row: 0, from: 2, to: 1, tone: 'orange', label: 'carry 1' }],
            strip: { label: 'out', items: ['2', '3'] },
            board: [
              { label: 'sum', value: '1 + 8 + 4 = 13', tone: 'green' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Hundreds: b has run out (j = −1). carry 1 + 9 = 10. Write 0, carry 1.',
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'orange' },
              { row: 1, at: 1, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 1, tone: 'green', style: 'ring' },
              { row: 0, from: 2, to: 3, tone: 'faint', style: 'done' },
              { row: 1, from: 2, to: 3, tone: 'faint', style: 'done' },
            ],
            hops: [{ row: 0, from: 1, to: 0, tone: 'orange', label: 'carry 1' }],
            strip: { label: 'out', items: ['2', '3', '0'] },
            board: [
              { label: 'sum', value: '1 + 9 = 10', tone: 'green' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'i and j are both −1 now, but carry is 1: one more turn writes 1, carry 0. Stop.',
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 0, from: 1, to: 3, tone: 'faint', style: 'done' },
              { row: 1, from: 2, to: 3, tone: 'faint', style: 'done' },
            ],
            strip: { label: 'out', items: ['2', '3', '0', '1'] },
            board: [
              { label: 'sum', value: '1', tone: 'green' },
              { label: 'carry', value: '0', tone: 'orange' },
            ],
            say: { text: 'out holds 2301: ones digit first', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'reverse',
      label: 'Flip it around',
      title: 'out is backwards: flip it',
      tone: 'purple',
      body: [
        'out reads **2301**, ones digit first. Two pointers l and r start at the ends and [[purple|swap]] inward until they meet or cross.',
      ],
      note: 'Building backwards and flipping once is cheaper than inserting at the front each turn.',
      scene: {
        kind: 'array',
        headline: 'Swap the ends, move inward',
        rows: [{ label: 'out', values: ['2', '3', '0', '1'] }],
        frames: [
          {
            hint: 'out as built: 2 3 0 1. l = 0, r = 3.',
            pointers: [
              { at: 0, label: 'l', tone: 'purple' },
              { at: 3, label: 'r', tone: 'purple' },
            ],
          },
          {
            hint: 'Swap out[0] and out[3]: now 1 3 0 2.',
            values: [['1', '3', '0', '2']],
            pointers: [
              { at: 0, label: 'l', tone: 'purple' },
              { at: 3, label: 'r', tone: 'purple' },
            ],
            hops: [{ from: 0, to: 3, tone: 'purple', both: true }],
          },
          {
            hint: 'Swap out[1] and out[2]: now 1 0 3 2.',
            values: [['1', '0', '3', '2']],
            pointers: [
              { at: 1, label: 'l', tone: 'purple' },
              { at: 2, label: 'r', tone: 'purple' },
            ],
            hops: [{ from: 1, to: 2, tone: 'purple', both: true }],
          },
          {
            hint: 'l = 2 has passed r = 1: stop. out reads 1032.',
            pointers: [
              { at: 2, label: 'l', tone: 'purple' },
              { at: 1, label: 'r', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            say: { text: 'return "1032"', tone: 'pink' },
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
        '"987" + "45" = [[pink|"1032"]]. The answer is one digit longer than a, because the hundreds column carried.',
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
          { label: 'sum', values: ['1', '0', '3', '2'] },
        ],
        frames: [
          {
            hint: 'Each sum digit sits under its own column; the leading 1 is the last carry.',
            marks: [
              { row: 2, from: 0, to: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '"1032"', tone: 'pink' },
              { label: 'biggest sum', value: '13', tone: 'green' },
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
        'i and j walk the two texts from the right, carry passes between columns, and out collects digits backwards until the last loop flips it.',
      ],
      note: "a[i] - '0' turns the character '7' into the number 7.",
      scene: {
        kind: 'code',
        code: "func addTwoBigStringNumbers(a string, b string) string {\n\ti, j := len(a)-1, len(b)-1\n\tcarry := 0\n\tvar out []byte\n\tfor i >= 0 || j >= 0 || carry > 0 {\n\t\tsum := carry\n\t\tif i >= 0 {\n\t\t\tsum += int(a[i] - '0')\n\t\t\ti--\n\t\t}\n\t\tif j >= 0 {\n\t\t\tsum += int(b[j] - '0')\n\t\t\tj--\n\t\t}\n\t\tout = append(out, byte('0'+sum%10))\n\t\tcarry = sum / 10\n\t}\n\tfor l, r := 0, len(out)-1; l < r; l, r = l+1, r-1 {\n\t\tout[l], out[r] = out[r], out[l]\n\t}\n\treturn string(out)\n}\n",
        notes: [
          {
            match: 'i, j := len(a)-1',
            note: 'start at the last digit of each',
            tone: 'teal',
            role: 'setup',
            why: 'Column addition starts with the ones digits, which sit at the end of each text.',
          },
          {
            match: 'carry := 0',
            note: 'no carry before the ones column',
            tone: 'orange',
            role: 'setup',
            why: 'Nothing comes into the ones column from the right, so the carry starts at 0.',
          },
          {
            match: 'var out []byte',
            note: 'the answer digits, built backwards',
            tone: 'purple',
            role: 'setup',
            why: 'Digits come out ones first; a byte slice lets us flip them once at the end.',
          },
          {
            match: 'for i >= 0 || j >= 0 || carry > 0',
            note: 'digits left, or a carry still waiting',
            tone: 'green',
            role: 'loop',
            why: '"45" runs out before "987", and the last carry makes a fourth digit, so all three reasons keep the loop going.',
          },
          {
            match: 'sum := carry',
            note: 'the column starts with the carry',
            tone: 'orange',
            role: 'setup',
            why: 'Each column first takes in the carry from the column on its right.',
          },
          {
            match: 'if i >= 0',
            note: 'does a still have a digit here?',
            tone: 'orange',
            role: 'guard',
            why: 'Checking i keeps us from reading before the first digit of a.',
          },
          {
            match: "sum += int(a[i] - '0')",
            note: "a's digit, if a has one left",
            tone: 'orange',
            role: 'update',
            why: "Subtracting '0' turns the character '7' into the number 7 so it can be added.",
          },
          {
            match: 'i--',
            note: 'step left along a',
            tone: 'orange',
            role: 'move',
            why: 'The next column is one digit to the left.',
          },
          {
            match: 'if j >= 0',
            note: 'does b still have a digit here?',
            tone: 'blue',
            role: 'guard',
            why: '"45" has only two digits, so in the hundreds column only a and the carry count.',
          },
          {
            match: "sum += int(b[j] - '0')",
            note: "b's digit, if b has one left",
            tone: 'blue',
            role: 'update',
            why: "The character becomes a number and joins the column's sum.",
          },
          {
            match: 'j--',
            note: 'step left along b',
            tone: 'blue',
            role: 'move',
            why: 'Moves b to its next column on the left, in step with i.',
          },
          {
            match: "byte('0'+sum%10)",
            note: 'write the ones digit into out',
            tone: 'blue',
            role: 'push',
            why: 'A column sum is at most 19; only its ones digit belongs in this column, e.g. 7 + 5 = 12 writes 2.',
          },
          {
            match: 'carry = sum / 10',
            note: 'carry the tens digit left',
            tone: 'orange',
            role: 'update',
            why: 'The tens digit (0 or 1) moves to the next column, so no number bigger than 19 is ever stored.',
          },
          {
            match: 'for l, r := 0, len(out)-1; l < r',
            note: 'two ends walk to the middle',
            tone: 'purple',
            role: 'loop',
            why: 'out holds the ones digit first, so it must be reversed; meeting in the middle swaps each pair once.',
          },
          {
            match: 'out[l], out[r] = out[r], out[l]',
            note: '2301 → 1032',
            tone: 'purple',
            role: 'move',
            why: 'Swapping the ends puts the biggest place value first, the way numbers are written.',
          },
          {
            match: 'return string(out)',
            note: '"1032"',
            tone: 'pink',
            role: 'result',
            why: 'The flipped digits read [[pink|"1032"]] = 987 + 45, still as text.',
          },
        ],
        cost: {
          time: 'one turn per column, one flip → O(max(len a, len b))',
          space: 'out holds the answer → O(max(len a, len b))',
        },
      },
    },
  ],
};

export default spec;
