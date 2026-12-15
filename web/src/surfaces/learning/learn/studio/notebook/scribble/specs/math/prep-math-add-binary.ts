import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: a = "1101" (13), b = "111" (7) → "10100" (20).
 *
 * Instrumented trace of the catalog solution (one line per loop turn):
 *   i=3 j=2  carry 0 + 1 + 1 = 2 → bit 0, carry 1   out "0"
 *   i=2 j=1  carry 1 + 0 + 1 = 2 → bit 0, carry 1   out "00"
 *   i=1 j=0  carry 1 + 1 + 1 = 3 → bit 1, carry 1   out "001"
 *   i=0 j=−1 carry 1 + 1     = 2 → bit 0, carry 1   out "0010"
 *   i=−1 j=−1 carry 1        = 1 → bit 1, carry 0   out "00101"
 *   reverse: swap 0↔4 → "10100", swap 1↔3 (0 and 0), l meets r → "10100"
 * Boxes are right-aligned by column: blank boxes are places a string has run out.
 */

const a = ['', '1', '1', '0', '1'];
const b = ['', '', '1', '1', '1'];

const spec: ScribbleSpec = {
  itemId: 'prep-math-add-binary',
  title: 'How Add Binary works',
  kicker: 'School column addition, but every column only knows 0 and 1',
  steps: [
    {
      id: 'story',
      label: 'Two light strips',
      title: 'Add two numbers made of lights',
      tone: 'teal',
      body: [
        'Two strips of fairy lights spell numbers in binary: a lit bulb is [[orange|1]], a dark bulb is 0. Strip a reads **1101** and strip b reads **111**.',
        'Make a third strip that shows their sum, also in binary.',
      ],
      note: '1101 is 13 and 111 is 7, so the answer should be 20.',
      scene: {
        kind: 'story',
        headline: 'What is 1101 + 111 in binary?',
        props: [
          { icon: 'bulb', label: 'Strip a', sub: '1101', tone: 'orange' },
          { icon: 'bulb', label: 'Strip b', sub: '111', tone: 'blue' },
          { icon: 'magnifier', label: 'a + b', sub: 'in binary?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'plus', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'The strings can be thousands of bulbs long.',
      },
    },
    {
      id: 'two-ways',
      label: 'Convert or column?',
      title: 'Why not turn them into numbers?',
      tone: 'pink',
      body: [
        'The obvious idea: turn both strings into numbers, add, and turn the sum back. But a strip can be **10,000** bulbs long, far bigger than any built-in number can hold.',
        'So add the way you learned at school: [[green|column by column]] from the right, with a carry.',
      ],
      note: 'A 64-bit number holds only 64 bulbs.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to add the strips',
        cards: [
          {
            title: 'Convert first',
            lines: ['string → number → add', 'fine for 13 + 7', 'breaks past 64 bulbs'],
            value: 'overflow',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Column addition',
            lines: ['right to left', 'one column at a time', 'pass the carry along'],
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
      title: 'One column: write sum % 2, carry sum / 2',
      tone: 'orange',
      body: [
        'A column adds the bit from a, the bit from b and the carry, so its sum is 0, 1, 2 or 3.',
        'Write [[blue|sum % 2]] (the remainder) and carry [[orange|sum / 2]] to the next column on the left. It is base 10 school addition with 2 in place of 10.',
      ],
      note: '1 + 1 = 2 is written "10" in binary: put down 0, carry 1.',
      scene: {
        kind: 'array',
        headline: 'Every possible column sum',
        showIndex: false,
        rows: [
          { label: 'sum', values: [0, 1, 2, 3] },
          { label: 'write', values: [0, 1, 0, 1] },
          { label: 'carry', values: [0, 0, 1, 1] },
        ],
        frames: [
          {
            hint: 'Sums 2 and 3 overflow the column: they write 0 or 1 and carry a 1 left.',
            marks: [
              { row: 0, from: 2, to: 3, tone: 'orange', style: 'ring' },
              { row: 2, from: 2, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'write', value: 'sum % 2', tone: 'blue' },
              { label: 'carry', value: 'sum / 2', tone: 'orange' },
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
        'i points at the last bulb of a, j at the last bulb of b. Each turn adds the carry plus whatever bulbs are still there, writes one bit to **out**, and moves left.',
        'The loop keeps going while either string has bulbs left **or** a carry is still waiting.',
      ],
      note: 'out collects bits in the order they are made: lowest column first.',
      scene: {
        kind: 'array',
        headline: '1101 + 111, one column per turn',
        showIndex: false,
        rows: [
          { label: 'a', values: a },
          { label: 'b', values: b },
        ],
        frames: [
          {
            hint: 'Start: i on a’s last bulb, j on b’s last bulb, carry 0, out empty.',
            pointers: [
              { row: 0, at: 4, label: 'i', tone: 'orange' },
              { row: 1, at: 4, label: 'j', tone: 'blue' },
            ],
            board: [
              { label: 'carry', value: '0', tone: 'orange' },
              { label: 'out', value: 'empty', tone: 'teal' },
            ],
          },
          {
            hint: 'Column 1: 0 + 1 + 1 = 2. Write 0, carry 1.',
            pointers: [
              { row: 0, at: 4, label: 'i', tone: 'orange' },
              { row: 1, at: 4, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 4, tone: 'green', style: 'ring' },
              { row: 1, from: 4, tone: 'green', style: 'ring' },
            ],
            hops: [{ row: 0, from: 4, to: 3, tone: 'orange', label: 'carry 1' }],
            strip: { label: 'out', items: ['0'] },
            board: [
              { label: 'sum', value: '0 + 1 + 1 = 2', tone: 'green' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Column 2: carry 1 + 0 + 1 = 2. Write 0, carry 1 again.',
            pointers: [
              { row: 0, at: 3, label: 'i', tone: 'orange' },
              { row: 1, at: 3, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
              { row: 0, from: 4, tone: 'faint', style: 'done' },
              { row: 1, from: 4, tone: 'faint', style: 'done' },
            ],
            hops: [{ row: 0, from: 3, to: 2, tone: 'orange', label: 'carry 1' }],
            strip: { label: 'out', items: ['0', '0'] },
            board: [
              { label: 'sum', value: '1 + 0 + 1 = 2', tone: 'green' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Column 3: carry 1 + 1 + 1 = 3. Write 1, carry 1.',
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'orange' },
              { row: 1, at: 2, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
              { row: 0, from: 3, to: 4, tone: 'faint', style: 'done' },
              { row: 1, from: 3, to: 4, tone: 'faint', style: 'done' },
            ],
            hops: [{ row: 0, from: 2, to: 1, tone: 'orange', label: 'carry 1' }],
            strip: { label: 'out', items: ['0', '0', '1'] },
            board: [
              { label: 'sum', value: '1 + 1 + 1 = 3', tone: 'green' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Column 4: b has run out (j = −1). carry 1 + a’s 1 = 2. Write 0, carry 1.',
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'orange' },
              { row: 1, at: 1, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 1, tone: 'green', style: 'ring' },
              { row: 0, from: 2, to: 4, tone: 'faint', style: 'done' },
              { row: 1, from: 2, to: 4, tone: 'faint', style: 'done' },
            ],
            hops: [{ row: 0, from: 1, to: 0, tone: 'orange', label: 'carry 1' }],
            strip: { label: 'out', items: ['0', '0', '1', '0'] },
            board: [
              { label: 'sum', value: '1 + 1 = 2', tone: 'green' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'i and j are both −1 now, but carry is 1: one more turn writes 1, carry 0. Stop.',
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 0, from: 1, to: 4, tone: 'faint', style: 'done' },
              { row: 1, from: 2, to: 4, tone: 'faint', style: 'done' },
            ],
            strip: { label: 'out', items: ['0', '0', '1', '0', '1'] },
            board: [
              { label: 'sum', value: '1', tone: 'green' },
              { label: 'carry', value: '0', tone: 'orange' },
            ],
            say: { text: 'out holds 00101: lowest bit first', tone: 'teal' },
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
        'out was built lowest column first, so it reads **00101**, backwards. Two pointers l and r start at the ends and [[purple|swap]] their way to the middle.',
      ],
      note: 'Building backwards and flipping once is cheaper than inserting at the front each turn.',
      scene: {
        kind: 'array',
        headline: 'Swap the ends, move inward',
        rows: [{ label: 'out', values: ['0', '0', '1', '0', '1'] }],
        frames: [
          {
            hint: 'out as built: 0 0 1 0 1. l = 0, r = 4.',
            pointers: [
              { at: 0, label: 'l', tone: 'purple' },
              { at: 4, label: 'r', tone: 'purple' },
            ],
          },
          {
            hint: 'Swap out[0] and out[4]: the 1 moves to the front.',
            values: [['1', '0', '1', '0', '0']],
            pointers: [
              { at: 0, label: 'l', tone: 'purple' },
              { at: 4, label: 'r', tone: 'purple' },
            ],
            hops: [{ from: 0, to: 4, tone: 'purple', both: true }],
          },
          {
            hint: 'Swap out[1] and out[3]: both are 0, so nothing looks different.',
            pointers: [
              { at: 1, label: 'l', tone: 'purple' },
              { at: 3, label: 'r', tone: 'purple' },
            ],
            hops: [{ from: 1, to: 3, tone: 'purple', both: true }],
          },
          {
            hint: 'l and r meet at the middle box: stop. out now reads 10100.',
            pointers: [
              { at: 2, label: 'l', tone: 'purple' },
              { at: 2, label: 'r', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            say: { text: 'return "10100"', tone: 'pink' },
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
        '1101 + 111 = [[pink|10100]]. Check it in ordinary numbers: 13 + 7 = 20, and 10100 is 16 + 4 = 20.',
        'The answer is one bulb longer than a, because of the last carry.',
      ],
      note: 'Answer: "10100".',
      scene: {
        kind: 'array',
        headline: '1101 + 111 = 10100',
        showIndex: false,
        rows: [
          { label: 'a', values: a },
          { label: 'b', values: b },
          { label: 'sum', values: ['1', '0', '1', '0', '0'] },
        ],
        frames: [
          {
            hint: 'Each sum bulb sits under its own column. The extra 1 on the left came from the carry.',
            marks: [
              { row: 2, from: 0, to: 4, tone: 'pink', style: 'fill' },
              { row: 2, from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'a', value: '1101 = 13', tone: 'orange' },
              { label: 'b', value: '111 = 7', tone: 'blue' },
              { label: 'sum', value: '10100 = 20', tone: 'pink' },
            ],
            say: { text: '13 + 7 = 20 ✓', tone: 'green' },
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
        'i and j walk a and b from the right, carry passes between columns, and out collects bits backwards until the last loop flips it.',
      ],
      note: "a[i] - '0' turns the character '1' into the number 1.",
      scene: {
        kind: 'code',
        code: "func addBinary(a string, b string) string {\n\ti, j := len(a)-1, len(b)-1\n\tcarry := 0\n\tvar out []byte\n\tfor i >= 0 || j >= 0 || carry > 0 {\n\t\tsum := carry\n\t\tif i >= 0 {\n\t\t\tsum += int(a[i] - '0')\n\t\t\ti--\n\t\t}\n\t\tif j >= 0 {\n\t\t\tsum += int(b[j] - '0')\n\t\t\tj--\n\t\t}\n\t\tout = append(out, byte('0'+sum%2))\n\t\tcarry = sum / 2\n\t}\n\tfor l, r := 0, len(out)-1; l < r; l, r = l+1, r-1 {\n\t\tout[l], out[r] = out[r], out[l]\n\t}\n\treturn string(out)\n}\n",
        notes: [
          {
            match: 'i, j := len(a)-1',
            note: 'start at the last bulb of each',
            tone: 'teal',
            role: 'setup',
            why: 'School addition starts at the rightmost column, so both pointers begin on the last bulb.',
          },
          {
            match: 'carry := 0',
            note: 'no carry before the first column',
            tone: 'orange',
            role: 'setup',
            why: 'The rightmost column has nothing coming in from its right, so the carry starts at 0.',
          },
          {
            match: 'var out []byte',
            note: 'the answer strip, built backwards',
            tone: 'purple',
            role: 'setup',
            why: 'Bits come out lowest column first; collecting them in a byte slice lets us flip them once at the end.',
          },
          {
            match: 'for i >= 0 || j >= 0 || carry > 0',
            note: 'bulbs left, or a carry still waiting',
            tone: 'green',
            role: 'loop',
            why: 'The strips can differ in length, and a last carry adds one more bulb: 1101 + 111 grows to 5 bulbs.',
          },
          {
            match: 'sum := carry',
            note: 'the column starts with the carry',
            tone: 'orange',
            role: 'setup',
            why: 'Each column adds the carry from the column to its right before its own bulbs.',
          },
          {
            match: 'if i >= 0',
            note: 'does a still have a bulb here?',
            tone: 'orange',
            role: 'guard',
            why: 'The shorter strip runs out first; checking i stops us reading before the start of a.',
          },
          {
            match: "sum += int(a[i] - '0')",
            note: "a's bulb, if a has one left",
            tone: 'orange',
            role: 'update',
            why: "Subtracting '0' turns the character '1' into the number 1 so it can be added.",
          },
          {
            match: 'i--',
            note: 'step left along a',
            tone: 'orange',
            role: 'move',
            why: 'The next column is one bulb to the left, so i moves left after its bulb is used.',
          },
          {
            match: 'if j >= 0',
            note: 'does b still have a bulb here?',
            tone: 'blue',
            role: 'guard',
            why: 'b = 111 is shorter than a, so after three columns j runs out and only a and the carry count.',
          },
          {
            match: "sum += int(b[j] - '0')",
            note: "b's bulb, if b has one left",
            tone: 'blue',
            role: 'update',
            why: "Same trick as for a: the character becomes a number, then joins the column's sum.",
          },
          {
            match: 'j--',
            note: 'step left along b',
            tone: 'blue',
            role: 'move',
            why: 'Moves b to its next column on the left, in step with i.',
          },
          {
            match: "byte('0'+sum%2)",
            note: 'write sum % 2 into out',
            tone: 'blue',
            role: 'push',
            why: 'A column sum of 0–3 keeps only its remainder in binary: 2 writes 0, 3 writes 1.',
          },
          {
            match: 'carry = sum / 2',
            note: 'carry sum / 2 to the left',
            tone: 'orange',
            role: 'update',
            why: 'Whatever does not fit in one bulb moves to the next column, exactly like carrying a ten at school.',
          },
          {
            match: 'for l, r := 0, len(out)-1; l < r',
            note: 'two ends walk to the middle',
            tone: 'purple',
            role: 'loop',
            why: 'out was built lowest bit first, so it must be reversed; meeting in the middle swaps each pair once.',
          },
          {
            match: 'out[l], out[r] = out[r], out[l]',
            note: '00101 → 10100',
            tone: 'purple',
            role: 'move',
            why: 'Swapping the two ends puts the highest bit first, the way numbers are written.',
          },
          {
            match: 'return string(out)',
            note: 'the strip 10100',
            tone: 'pink',
            role: 'result',
            why: 'The flipped bytes read [[pink|10100]], which is 20 = 13 + 7.',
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
