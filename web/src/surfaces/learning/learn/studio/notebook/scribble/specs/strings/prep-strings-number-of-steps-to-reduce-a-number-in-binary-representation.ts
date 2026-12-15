import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "1101" (13) → 6 steps.
 * Real moves: 13 → 14 → 7 → 8 → 4 → 2 → 1
 *   (1101 → 1110 → 111 → 1000 → 100 → 10 → 1).
 * Trace from the catalog solution (right to left, i > 0):
 *   i=3 digit 1 + carry 0 = 1, odd:  steps 2, carry 1
 *   i=2 digit 0 + carry 1 = 1, odd:  steps 4, carry 1
 *   i=1 digit 1 + carry 1 = 2, even: steps 5, carry 1
 *   return steps + carry = 5 + 1 = 6.
 * Go tests val%2 == 1, Python tests bit == 1; val is only ever 0, 1 or 2, so they agree.
 */

const bits = [1, 1, 0, 1];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation',
  title: 'How Binary Steps to One works',
  kicker: 'A light-bulb counter, two buttons, and a carry that ripples left',
  steps: [
    {
      id: 'story',
      label: 'The bulb counter',
      title: 'Shrink the number down to 1',
      tone: 'teal',
      body: [
        'A row of light bulbs shows a number in binary: [[teal|1 1 0 1]], which is 13.',
        'Two buttons: if the number is **even**, halve it. If it is **odd**, add 1. How many presses until the bulbs show just 1?',
      ],
      note: 'The rule picks the button for you. You only count the presses.',
      scene: {
        kind: 'story',
        headline: 'Presses until the number is 1?',
        props: [
          { icon: 'bulb', label: 'Bulbs', sub: '1101 = 13', tone: 'teal', badge: '4' },
          { icon: 'scale', label: 'Even: halve', sub: 'drop last bulb', tone: 'blue' },
          { icon: 'coin', label: 'Odd: add 1', sub: 'carry ripples', tone: 'orange' },
          { icon: 'flag', label: 'Goal: 1', sub: 'count presses', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 2, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'The string can be hundreds of bulbs long.',
      },
    },
    {
      id: 'just-press',
      label: 'Just press?',
      title: 'Turn it into a number and press?',
      tone: 'red',
      body: [
        'The obvious plan: read the bulbs as a normal number and press buttons until it is 1. For 13 that is easy.',
        'But the bulb row can be **500 bulbs** long. That number is far too big for a computer integer. We need to count presses [[green|straight from the bulbs]].',
      ],
      note: 'A Go int holds 64 bulbs at most.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count presses',
        cards: [
          {
            title: 'Make a number',
            lines: ['parse 1101 → 13', 'press until 1', '500 bulbs: overflow'],
            value: 'too big ✗',
            tone: 'red',
            icon: 'chart',
          },
          {
            title: 'Read the bulbs',
            lines: ['look at bulbs right to left', 'carry a 1 when needed', 'any length works'],
            value: 'safe ✓',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
        footer: 'First, see what each button does to the bulbs.',
      },
    },
    {
      id: 'press-it',
      label: 'Press it out',
      title: 'What the buttons do to the bulbs',
      tone: 'orange',
      body: [
        'Halving an even number just [[blue|drops its last bulb]] (a 0). Adding 1 to an odd number turns trailing 1s into 0s and **carries** a 1 to the left.',
        'Watch 13 shrink: six presses in all.',
      ],
      note: 'An odd last bulb always costs two presses: add 1, then the new 0 gets dropped.',
      scene: {
        kind: 'array',
        headline: 'The bulbs after each press',
        showIndex: false,
        rows: [{ label: 'bulbs', values: bits }],
        frames: [
          {
            hint: 'Start: 1101 is 13, odd.',
            board: [
              { label: 'number', value: '13' },
              { label: 'presses', value: '0' },
            ],
          },
          {
            hint: '13 is odd: add 1. 1101 + 1 = 1110, which is 14.',
            values: [[1, 1, 1, 0]],
            marks: [{ from: 2, to: 3, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'number', value: '14' },
              { label: 'presses', value: '1' },
            ],
          },
          {
            hint: '14 is even: halve it. The last 0 drops off: 111 is 7.',
            values: [['', 1, 1, 1]],
            board: [
              { label: 'number', value: '7' },
              { label: 'presses', value: '2' },
            ],
          },
          {
            hint: '7 is odd: add 1. All three 1s turn to 0 and the carry makes 1000, which is 8.',
            values: [[1, 0, 0, 0]],
            marks: [{ from: 0, to: 3, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'number', value: '8' },
              { label: 'presses', value: '3' },
            ],
          },
          {
            hint: '8 is even: halve. 100 is 4.',
            values: [['', 1, 0, 0]],
            board: [
              { label: 'number', value: '4' },
              { label: 'presses', value: '4' },
            ],
          },
          {
            hint: '4 is even: halve. 10 is 2.',
            values: [['', '', 1, 0]],
            board: [
              { label: 'number', value: '2' },
              { label: 'presses', value: '5' },
            ],
          },
          {
            hint: '2 is even: halve. Just 1 is left. Six presses.',
            values: [['', '', '', 1]],
            marks: [{ from: 3, tone: 'green', style: 'done' }],
            board: [
              { label: 'number', value: '1' },
              { label: 'presses', value: '6', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'bit-costs',
      label: 'Price per bulb',
      title: 'Each bulb has a price',
      tone: 'purple',
      body: [
        'Look at each bulb from the right, adding any **carry** that rippled in. A [[blue|0]] costs one press: drop it.',
        'A [[orange|1]] costs two presses (add 1, drop the 0) and sends a carry left. A 1 plus a carry is 2: even, one press, and the carry keeps going.',
      ],
      note: 'Once a carry starts, it never stops: 1 + carry is 2, and 0 + carry is 1, which makes a new carry.',
      scene: {
        kind: 'cards',
        headline: 'Bulb value = bulb + carry',
        cards: [
          {
            title: 'Value 0 or 2',
            lines: ['even', 'halve once', 'carry stays'],
            value: '+1',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Value 1',
            lines: ['odd', 'add 1, then halve', 'carry = 1'],
            value: '+2',
            tone: 'orange',
            icon: 'coin',
          },
          {
            title: 'Front bulb',
            lines: ['always a 1', 'with a carry: 10', 'one more halving'],
            value: '+carry',
            tone: 'purple',
            icon: 'flag',
          },
        ],
        footer: 'Sum the prices from right to left. Never build the number.',
      },
    },
    {
      id: 'walk',
      label: 'Walk right to left',
      title: 'Price the bulbs with a carry',
      tone: 'blue',
      body: [
        'Finger [[blue|i]] starts on the last bulb and walks left, stopping **before** the front bulb.',
        'At each bulb: val = bulb + carry. Odd: steps += 2, carry = 1. Even: steps += 1.',
      ],
      note: 'The front bulb (i = 0) is handled after the loop.',
      scene: {
        kind: 'array',
        headline: 's = 1101',
        rows: [{ label: 's', values: bits }],
        frames: [
          {
            hint: 'Start: no steps yet, no carry. i starts at the last bulb, index 3.',
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            board: [
              { label: 'steps', value: '0' },
              { label: 'carry', value: '0' },
            ],
          },
          {
            hint: 'i = 3: val = 1 + 0 = 1, odd. steps = 2, carry = 1.',
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [{ from: 3, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'val', value: '1 + 0 = 1' },
              { label: 'steps', value: '2', tone: 'orange' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 2: val = 0 + 1 = 1, odd. steps = 4, carry = 1.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [
              { from: 3, tone: 'faint', style: 'done' },
              { from: 2, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 3, to: 2, tone: 'orange', label: 'carry' }],
            board: [
              { label: 'val', value: '0 + 1 = 1' },
              { label: 'steps', value: '4', tone: 'orange' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 1: val = 1 + 1 = 2, even. One halving: steps = 5. carry stays 1.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [
              { from: 2, to: 3, tone: 'faint', style: 'done' },
              { from: 1, tone: 'blue', style: 'fill' },
            ],
            hops: [{ from: 2, to: 1, tone: 'orange', label: 'carry' }],
            board: [
              { label: 'val', value: '1 + 1 = 2' },
              { label: 'steps', value: '5', tone: 'blue' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 0 is the front bulb: loop over. carry = 1 makes it 10: one more halving.',
            pointers: [{ at: 0, label: 'front', tone: 'purple' }],
            marks: [
              { from: 1, to: 3, tone: 'faint', style: 'done' },
              { from: 0, tone: 'purple', style: 'ring' },
            ],
            hops: [{ from: 1, to: 0, tone: 'orange', label: 'carry' }],
            board: [
              { label: 'steps', value: '5' },
              { label: 'carry', value: '1' },
              { label: 'return', value: '5 + 1 = 6', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Six presses, both ways',
      tone: 'pink',
      body: [
        'Pressing the buttons for real took **6** presses: 13 → 14 → 7 → 8 → 4 → 2 → 1.',
        'Pricing the bulbs gave 2 + 2 + 1, plus the final carry: [[pink|6]]. Same answer, and no big number was ever built.',
      ],
      note: 'Answer: 6.',
      scene: {
        kind: 'array',
        headline: 'Price of each bulb',
        showIndex: false,
        rows: [
          { label: 's', values: bits },
          { label: 'presses', values: ['+1', 1, 2, 2] },
        ],
        frames: [
          {
            hint: 'Front: +1 (the carry). Then 1, 2, 2 from the loop. Total 6.',
            marks: [
              { row: 1, from: 0, tone: 'purple', style: 'fill' },
              { row: 1, from: 1, tone: 'blue', style: 'fill' },
              { row: 1, from: 2, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '6', tone: 'pink' }],
            say: { text: 'matches the six real presses ✓', tone: 'green' },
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
        'The loop is finger i walking left and stopping before the front bulb. val is bulb + carry. The return line pays for the front bulb’s carry.',
      ],
      note: 'If no carry ever started (s = "1000"), the front bulb costs nothing: carry is 0.',
      scene: {
        kind: 'code',
        code: "func numSteps(s string) int {\n\tsteps, carry := 0, 0\n\tfor i := len(s) - 1; i > 0; i-- {\n\t\tval := int(s[i]-'0') + carry\n\t\tif val%2 == 1 {\n\t\t\tsteps += 2\n\t\t\tcarry = 1\n\t\t} else {\n\t\t\tsteps++\n\t\t}\n\t}\n\treturn steps + carry\n}\n",
        notes: [
          {
            match: 'steps, carry := 0, 0',
            note: 'no presses yet, no carry',
            tone: 'blue',
            role: 'setup',
            why: 'We price bulbs one by one instead of building the number, which could be 500 bulbs long.',
          },
          {
            match: 'for i := len(s) - 1; i > 0; i-- {',
            note: 'right to left, stop before the front',
            tone: 'blue',
            role: 'loop',
            why: 'Presses work on the last bulb first, and the front bulb is priced after the loop.',
          },
          {
            match: "val := int(s[i]-'0') + carry",
            note: 'this bulb plus the carry',
            tone: 'blue',
            role: 'setup',
            why: 'A carry from the right changes this bulb: 0 becomes 1, 1 becomes 2.',
          },
          {
            match: 'if val%2 == 1 {',
            note: 'is this bulb odd now?',
            tone: 'orange',
            role: 'branch',
            why: 'An odd bulb needs +1 before it can be dropped; val is only 0, 1 or 2.',
          },
          {
            match: 'steps += 2',
            note: 'odd: add 1, then halve',
            tone: 'orange',
            role: 'update',
            why: 'Bulbs 3 and 2 are odd (1, then 0 + carry), costing 2 presses each.',
          },
          {
            match: 'carry = 1',
            note: 'the +1 ripples to the left',
            tone: 'orange',
            role: 'update',
            why: 'Adding 1 to an odd bulb turns it to 0 and pushes a 1 left; once started it never stops.',
          },
          {
            match: 'steps++',
            note: 'even: just halve',
            tone: 'blue',
            role: 'update',
            why: 'Bulb 1 is 1 + carry = 2, even, so one press drops it: steps reach 5.',
          },
          {
            match: 'return steps + carry',
            note: 'front bulb: 10 needs one more halving',
            tone: 'purple',
            role: 'result',
            why: 'The carry makes the front bulb 10, one more halving: 5 + 1 = **6** presses.',
          },
        ],
        cost: {
          time: 'one look at each bulb → O(n)',
          space: 'just steps and carry → O(1)',
        },
      },
    },
  ],
};

export default spec;
