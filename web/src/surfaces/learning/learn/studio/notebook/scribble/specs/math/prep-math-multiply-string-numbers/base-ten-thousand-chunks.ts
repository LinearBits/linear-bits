import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-math-multiply-string-numbers/base-ten-thousand-chunksPart2';

/*
 * Example: num1 = "10025", num2 = "10500" → "105262500".
 * Why not the main explainer's "25" × "34": both are a single chunk there, so the cutting,
 * the carry past 9999 and the zero padding would never show. Five digits is the smallest
 * size with two chunks.
 * Instrumented trace of the base-10,000 variant:
 *   cut: "10025" → "0025" = 25, "1" = 1 → left [25, 1];  "10500" → "0500" = 500, "1" → right [500, 1]
 *   pairs: 25×500 = 12500 → slot 0 [12500,0,0,0] · 25×1 = 25 → slot 1 [12500,25,0,0]
 *          1×500 = 500 → slot 1 [12500,525,0,0] · 1×1 = 1 → slot 2 [12500,525,1,0]
 *   carry: slot 0: 12500 → keep 2500, +1 to slot 1 → [2500,526,1,0]; slots 1, 2: no carry
 *   write: highest 3 → 2 (slot 3 is 0); "1", then "526" padded "0526", then "2500" → "105262500"
 */

const product = [2500, 526, 1, 0];

const spec: ScribbleSpec = {
  itemId: 'prep-math-multiply-string-numbers',
  solution: {
    approachId: 'base-ten-thousand-chunks',
    label: 'Base-10,000 chunks',
    file: 'variants/base-ten-thousand-chunks.go',
  },
  title: 'Multiply strings in 4-digit chunks',
  kicker: 'Bundle the digits four at a time, then multiply bundles the school way',
  steps: [
    {
      id: 'story',
      label: 'The order sheet',
      title: 'Multiply numbers that are only text',
      tone: 'teal',
      body: [
        'A toy shop orders [[blue|"10500"]] crates with [[orange|"10025"]] marbles in each. The order sheet stores every number as **text**.',
        'How many marbles is that? Answer as text too, and never turn a whole strip of text into one built-in number.',
      ],
      note: 'The rule matters because real strips can be hundreds of digits long.',
      scene: {
        kind: 'story',
        headline: 'What is "10025" × "10500"?',
        props: [
          { icon: 'box', label: 'Per crate', sub: '"10025" marbles', tone: 'orange' },
          { icon: 'shelf', label: 'Crates', sub: '"10500"', tone: 'blue' },
          { icon: 'scroll', label: 'Total', sub: 'as text?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'times', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: count the digits in bundles of four.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One digit at a time, or four?',
      tone: 'pink',
      body: [
        'The main way multiplies [[blue|one digit by one digit]], like at school: 5 × 5 = 25 pairs for these strips.',
        'This way bundles the digits into [[green|chunks of four]] and multiplies chunk by chunk: only 2 × 2 = 4 pairs. It is still school multiplication, just in base 10,000, so the cost grows the same way; each step simply does more.',
      ],
      note: 'A chunk pair is at most 9999 × 9999 = 99,980,001. That still fits easily in an int.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to multiply the strips',
        cards: [
          {
            title: 'Digit by digit',
            lines: ['one digit × one digit', 'carry past 9', 'the main way'],
            value: '25 pairs',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: '4-digit chunks',
            lines: ['cut into 4-digit chunks', 'one chunk × one chunk', 'carry past 9999'],
            value: '4 pairs',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
        footer: 'Here we follow the chunks.',
      },
    },
    {
      id: 'cut',
      label: 'Cut into chunks',
      title: 'Cut each strip into chunks of four',
      tone: 'orange',
      body: [
        'Start at the **right** end of each strip and cut off four digits at a time. Whatever is left at the front makes a shorter chunk.',
        'Each chunk is small enough to turn into a real number. The chunks are stored [[orange|smallest first]], so chunk 0 holds the ones, tens, hundreds and thousands.',
      ],
      note: 'The front zeros of "0025" vanish when it becomes 25. Padding brings them back at the end.',
      scene: {
        kind: 'array',
        headline: 'Chunks are cut from the right',
        rows: [
          { label: 'num1', values: [1, 0, 0, 2, 5] },
          { label: 'num2', values: [1, 0, 5, 0, 0] },
        ],
        frames: [
          {
            hint: 'Two 5-digit strips. Cutting starts at the right end.',
          },
          {
            hint: 'Last four digits: "0025" becomes 25, "0500" becomes 500. That is chunk 0.',
            marks: [
              { row: 0, from: 1, to: 4, tone: 'orange', style: 'bracket' },
              { row: 1, from: 1, to: 4, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'left[0]', value: '"0025" → 25', tone: 'orange' },
              { label: 'right[0]', value: '"0500" → 500', tone: 'blue' },
            ],
          },
          {
            hint: 'What is left, "1" and "1", becomes chunk 1 of each.',
            marks: [
              { row: 0, from: 1, to: 4, tone: 'faint', style: 'bracket' },
              { row: 1, from: 1, to: 4, tone: 'faint', style: 'bracket' },
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 1, from: 0, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'left', value: '[25, 1]', tone: 'orange' },
              { label: 'right', value: '[500, 1]', tone: 'blue' },
            ],
            say: { text: 'smallest chunk first, like reading backwards', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'pairs',
      label: 'Chunk pairs',
      title: 'Every chunk pair lands in slot i + j',
      tone: 'purple',
      body: [
        'Multiply every left chunk by every right chunk. Left chunk i times right chunk j belongs in product slot [[purple|i + j]].',
        'Two pairs can share a slot. Then their products simply add up there.',
      ],
      note: 'Rows are the left chunks 25 and 1. Columns are the right chunks 500 and 1.',
      scene: {
        kind: 'grid',
        headline: 'Left chunks × right chunks',
        rowLabels: ['25', '1'],
        colLabels: ['500', '1'],
        cells: [
          [12500, 25],
          [500, 1],
        ],
        frames: [
          {
            hint: '2 × 2 = 4 chunk pairs: 25 × 500, 25 × 1, 1 × 500 and 1 × 1.',
            board: [{ label: 'pairs', value: '4' }],
          },
          {
            hint: 'Top left is i = 0, j = 0: slot 0. Bottom right is i = 1, j = 1: slot 2.',
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 1, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: '12500', value: 'slot 0', tone: 'orange' },
              { label: '1', value: 'slot 2', tone: 'purple' },
            ],
          },
          {
            hint: 'The other two both have i + j = 1, so 25 and 500 share slot 1.',
            marks: [
              { r: 0, c: 0, tone: 'faint', style: 'fill' },
              { r: 1, c: 1, tone: 'faint', style: 'fill' },
              { r: 0, c: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'blue', style: 'fill' },
            ],
            arrows: [{ from: [0, 1], to: [1, 0], tone: 'blue', label: 'add' }],
            board: [{ label: 'slot 1', value: '25 + 500 = 525', tone: 'blue' }],
            say: { text: 'same i + j, same slot', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the slots',
      title: 'Four chunk pairs into four slots',
      tone: 'green',
      body: [
        'The product needs 2 + 2 = **4 slots**, all starting at 0. Slot 0 is the lowest four digits, slot 3 the highest.',
        'Each pair adds its product into its slot. No carrying yet: that comes after all pairs are in.',
      ],
      note: 'A crossed-out number is what the slot held before this pair.',
      scene: {
        kind: 'array',
        headline: 'product slots, lowest first',
        rows: [{ label: 'product', values: [0, 0, 0, 0] }],
        frames: [
          {
            hint: 'Four empty slots: 2 chunks times 2 chunks never needs more than 4.',
            board: [{ label: 'slots', value: '2 + 2 = 4' }],
          },
          {
            hint: '25 × 500 = 12500 goes into slot 0 + 0 = 0.',
            values: [[12500, 0, 0, 0]],
            pointers: [{ at: 0, label: 'slot', tone: 'orange' }],
            board: [
              { label: 'pair', value: '25 × 500', tone: 'orange' },
              { label: 'adds', value: '12500' },
            ],
          },
          {
            hint: '25 × 1 = 25 goes into slot 0 + 1 = 1.',
            values: [[12500, 25, 0, 0]],
            pointers: [{ at: 1, label: 'slot', tone: 'blue' }],
            board: [
              { label: 'pair', value: '25 × 1', tone: 'blue' },
              { label: 'adds', value: '25' },
            ],
          },
          {
            hint: '1 × 500 = 500 goes into slot 1 + 0 = 1 as well: 25 + 500 = 525.',
            values: [[12500, 525, 0, 0]],
            pointers: [{ at: 1, label: 'slot', tone: 'blue' }],
            board: [
              { label: 'pair', value: '1 × 500', tone: 'blue' },
              { label: 'adds', value: '500 → 525' },
            ],
          },
          {
            hint: '1 × 1 = 1 goes into slot 1 + 1 = 2. All four pairs are in.',
            values: [[12500, 525, 1, 0]],
            pointers: [{ at: 2, label: 'slot', tone: 'purple' }],
            marks: [{ from: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'pair', value: '1 × 1', tone: 'purple' },
              { label: 'adds', value: '1' },
            ],
            say: { text: '12500 is too big for one slot: carry next', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'carry',
      label: 'Carry past 9999',
      title: 'Carry the ten-thousands up a slot',
      tone: 'orange',
      body: [
        'A slot may only hold 0 to 9999, just as a school column only holds 0 to 9.',
        'Walk from slot 0 upward. Every full [[orange|10,000]] in a slot moves up as a 1 into the next slot; the rest stays.',
      ],
      scene: {
        kind: 'array',
        headline: 'Carrying in base 10,000',
        rows: [{ label: 'product', values: [12500, 525, 1, 0] }],
        frames: [
          {
            hint: 'Start at slot 0. The loop stops before the last slot, which has nowhere to carry.',
            pointers: [{ at: 0, label: 'index', tone: 'orange' }],
          },
          {
            hint: 'Slot 0: 12500 = 1 × 10000 + 2500. Keep 2500 and add 1 to slot 1: 526.',
            values: [product],
            pointers: [{ at: 0, label: 'index', tone: 'orange' }],
            hops: [{ from: 0, to: 1, tone: 'orange', label: '+1' }],
            board: [
              { label: 'keep', value: '12500 % 10000 = 2500', tone: 'green' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Slot 1: 526 is below 10000. It carries 0, nothing changes.',
            pointers: [{ at: 1, label: 'index', tone: 'orange' }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
            board: [{ label: 'carry', value: '526 / 10000 = 0' }],
          },
          {
            hint: 'Slot 2: 1 carries 0 too. Every slot is now 0 to 9999.',
            pointers: [{ at: 2, label: 'index', tone: 'orange' }],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [{ label: 'carry', value: '1 / 10000 = 0' }],
            say: { text: 'slots read 2500, 526, 1, 0', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'write',
      label: 'Write the text',
      title: 'Read the slots from the top down',
      tone: 'purple',
      body: [
        'The answer is written from the [[purple|highest]] slot down. First, highest skips any top slot that is 0.',
        'The top chunk is written as it is. Every lower chunk is **padded** to four digits, or its place values would slide.',
      ],
      note: 'Without padding, 526 would be written as "526" and the answer would lose a zero.',
      scene: {
        kind: 'array',
        headline: 'Slots → answer text',
        rows: [
          { label: 'product', values: product },
          { label: 'text', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'highest starts at slot 3, the top slot.',
            pointers: [{ at: 3, label: 'high', tone: 'purple' }],
          },
          {
            hint: 'Slot 3 holds 0: nothing to write. highest steps down to slot 2.',
            pointers: [{ at: 2, label: 'high', tone: 'purple' }],
            marks: [{ from: 3, tone: 'faint', style: 'cross' }],
          },
          {
            hint: 'Slot 2 is the top chunk: write it as it is, "1".',
            values: [product, ['1', '', '']],
            pointers: [{ at: 2, label: 'high', tone: 'purple' }],
            marks: [
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'purple', style: 'ring' },
            ],
            links: [{ from: [0, 2], to: [1, 0], tone: 'purple' }],
          },
          {
            hint: 'Slot 1 holds 526: pad it with one zero to "0526".',
            values: [product, ['1', '0526', '']],
            pointers: [{ at: 1, label: 'index', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'orange' }],
          },
          {
            hint: 'Slot 0 holds 2500, already four digits. The text is "105262500".',
            values: [product, ['1', '0526', '2500']],
            pointers: [{ at: 0, label: 'index', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 0, to: 2, tone: 'purple', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'done' },
            ],
            links: [{ from: [0, 0], to: [1, 2], tone: 'purple' }],
            say: { text: '"1" + "0526" + "2500"', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
