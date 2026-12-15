import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [3, 1, 3, 4, 6, 5] (n = 6) → (3, 2), same as the main way.
 * Tally: counts has 7 boxes (0..6), box 0 unused.
 *   tick 3 → [0 0 0 1 0 0 0], 1 → [0 1 0 1 0 0 0], 3 → [0 1 0 2 0 0 0],
 *   4 → [0 1 0 2 1 0 0], 6 → [0 1 0 2 1 0 1], 5 → [0 1 0 2 1 1 1]
 * Read boxes 1..6: 1 → 1, 2 → 0 (missing = 2), 3 → 2 (duplicate = 3), 4, 5, 6 → 1.
 * Returns (3, 2).
 */

const shirts = [3, 1, 3, 4, 6, 5];
const empty = [0, 0, 0, 0, 0, 0, 0];
const done = [0, 1, 0, 2, 1, 1, 1];

const tallyRows: ArrayScene['rows'] = [
  { label: 'shirts', values: shirts, showIndex: false },
  { label: 'tally', values: empty, showIndex: true },
];

const unused = { row: 1, from: 0, tone: 'faint', style: 'cross' } as const;

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-find-duplicate-and-missing',
  solution: {
    approachId: 'frequency-counting',
    label: 'Frequency counting',
    file: 'variants/frequency-counting.go',
  },
  title: 'Duplicate and missing with a tally',
  kicker: 'Six team shirts, a tally box for every number, and two odd boxes',
  steps: [
    {
      id: 'story',
      label: 'The shirt glitch',
      title: 'One number twice, one never',
      tone: 'teal',
      body: [
        'Your team ordered [[teal|six shirts]] numbered 1 to 6. The printer glitched: one number came out on **two** shirts, and another number never got printed at all.',
        'The box holds shirts 3, 1, 3, 4, 6, 5. Which number is [[orange|doubled]], and which is [[blue|missing]]?',
      ],
      note: 'The main way keeps only a few numbers in its head. This time we allow ourselves a tally sheet.',
      scene: {
        kind: 'story',
        headline: 'One number twice, one number missing',
        props: [
          { icon: 'box', label: 'The delivery', sub: 'six shirts', tone: 'teal', badge: '6' },
          { icon: 'cards', label: 'Printed numbers', sub: '3 1 3 4 6 5', tone: 'orange' },
          { icon: 'magnifier', label: 'Find two', sub: 'double + missing', tone: 'blue' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'unpack', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Answer as (double, missing) — using a tally sheet.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Toggle lamps, or keep a tally?',
      tone: 'pink',
      body: [
        'The main way toggles every number into a few lamps (XOR), so twins switch each other off — clever, and it needs almost no memory.',
        'This way is plainer: give every number its own [[green|tally box]], tick a box for each shirt, then read the boxes. Both take O(n) time, but the tally needs [[orange|n + 1 boxes]] of memory. The shirts are never changed.',
      ],
      note: 'Same shirts, same answer — just a different way to look.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to catch the glitch',
        cards: [
          {
            title: 'Toggle lamps',
            lines: ['XOR every number in', 'twins switch off', 'the main way'],
            value: 'O(1) room',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Tally sheet',
            lines: ['a box per number', 'tick a box per shirt', 'read the 2 and the 0'],
            value: 'O(n) room',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the tally sheet.',
      },
    },
    {
      id: 'box-per-number',
      label: 'A box per number',
      title: 'The shirt number picks the box',
      tone: 'orange',
      body: [
        'Line up [[orange|seven boxes]], numbered 0 to 6, each starting at 0. A shirt that says 3 adds one tick to **box 3** — no searching, the number tells you where to go.',
        'Box 0 is never used, because no shirt says 0. That is why there are n + 1 boxes, not n.',
      ],
      note: 'When every shirt is ticked: 2 ticks = the double, 0 ticks = the missing one.',
      scene: {
        kind: 'array',
        headline: 'Box k counts the shirts that say k',
        rows: tallyRows,
        frames: [
          {
            hint: 'Seven tally boxes, all 0. Box 0 is crossed out: no shirt says 0.',
            marks: [unused],
            board: [{ label: 'boxes', value: 'n + 1 = 7', tone: 'orange' }],
          },
          {
            hint: 'The first shirt says 3, so it goes straight to box 3.',
            pointers: [{ row: 0, at: 0, label: 'value', tone: 'green' }],
            links: [{ from: [0, 0], to: [1, 3], tone: 'green', label: 'box 3' }],
            marks: [unused, { row: 1, from: 3, tone: 'green', style: 'ring' }],
            say: { text: 'shirt 3 → tick box 3', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'tick',
      label: 'Tick the boxes',
      title: 'One tick for every shirt',
      tone: 'green',
      body: [
        'Take the shirts one at a time and add 1 to the box with that number.',
        'Watch [[orange|box 3]]: the second 3 lands on a box that already has a tick. And [[blue|box 2]] never gets one.',
      ],
      note: 'The code calls the boxes counts: counts[value]++ is one tick.',
      scene: {
        kind: 'array',
        headline: 'Tick box k for a shirt that says k',
        rows: tallyRows,
        frames: [
          {
            hint: 'Every box starts at 0.',
            marks: [unused],
            board: [{ label: 'ticked', value: '0 of 6 shirts', tone: 'green' }],
          },
          {
            hint: 'Shirt 3: box 3 goes 0 → 1.',
            values: [shirts, [0, 0, 0, 1, 0, 0, 0]],
            pointers: [{ row: 0, at: 0, label: 'value', tone: 'green' }],
            links: [{ from: [0, 0], to: [1, 3], tone: 'green' }],
            marks: [unused, { row: 1, from: 3, tone: 'green', style: 'fill' }],
            board: [{ label: 'box 3', value: '0 → 1', tone: 'green' }],
          },
          {
            hint: 'Shirt 1: box 1 goes 0 → 1.',
            values: [shirts, [0, 1, 0, 1, 0, 0, 0]],
            pointers: [{ row: 0, at: 1, label: 'value', tone: 'green' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'green' }],
            marks: [
              unused,
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'box 1', value: '0 → 1', tone: 'green' }],
          },
          {
            hint: 'Shirt 3 again: box 3 already had a tick, and now it says 2!',
            values: [shirts, [0, 1, 0, 2, 0, 0, 0]],
            pointers: [{ row: 0, at: 2, label: 'value', tone: 'green' }],
            links: [{ from: [0, 2], to: [1, 3], tone: 'orange' }],
            marks: [
              unused,
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'box 3', value: '1 → 2', tone: 'orange' }],
          },
          {
            hint: 'Shirt 4: box 4 goes 0 → 1.',
            values: [shirts, [0, 1, 0, 2, 1, 0, 0]],
            pointers: [{ row: 0, at: 3, label: 'value', tone: 'green' }],
            links: [{ from: [0, 3], to: [1, 4], tone: 'green' }],
            marks: [
              unused,
              { row: 0, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 4, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'box 4', value: '0 → 1', tone: 'green' }],
          },
          {
            hint: 'Shirt 6: box 6 goes 0 → 1.',
            values: [shirts, [0, 1, 0, 2, 1, 0, 1]],
            pointers: [{ row: 0, at: 4, label: 'value', tone: 'green' }],
            links: [{ from: [0, 4], to: [1, 6], tone: 'green' }],
            marks: [
              unused,
              { row: 0, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 1, from: 6, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'box 6', value: '0 → 1', tone: 'green' }],
          },
          {
            hint: 'Shirt 5: box 5 goes 0 → 1. All six shirts ticked — box 2 still says 0.',
            values: [shirts, done],
            pointers: [{ row: 0, at: 5, label: 'value', tone: 'green' }],
            links: [{ from: [0, 5], to: [1, 5], tone: 'green' }],
            marks: [
              unused,
              { row: 0, from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 5, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'box 5', value: '0 → 1', tone: 'green' },
              { label: 'ticked', value: '6 of 6 shirts', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'read',
      label: 'Read the boxes',
      title: 'Read boxes 1 to 6',
      tone: 'purple',
      body: [
        'Now walk the boxes from 1 to 6. A box with [[orange|2]] ticks is the double. A box with [[blue|0]] ticks is the missing number. A 1 means that number was printed just once — fine.',
        'The walk does not stop early: it reads every box.',
      ],
      note: 'Box 0 is skipped: the loop starts at value 1.',
      scene: {
        kind: 'array',
        headline: '2 ticks = double, 0 ticks = missing',
        rows: [{ label: 'tally', values: done }],
        frames: [
          {
            hint: 'Box 1 says 1: printed once. Nothing to note.',
            pointers: [{ at: 1, label: 'value', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'duplicate', value: '0', tone: 'orange' },
              { label: 'missing', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'Box 2 says 0: nobody printed a 2. missing = 2.',
            pointers: [{ at: 2, label: 'value', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'duplicate', value: '0', tone: 'orange' },
              { label: 'missing', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Box 3 says 2: printed twice. duplicate = 3.',
            pointers: [{ at: 3, label: 'value', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'blue', style: 'ring' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'duplicate', value: '3', tone: 'orange' },
              { label: 'missing', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Box 4 says 1: fine.',
            pointers: [{ at: 4, label: 'value', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'blue', style: 'ring' },
              { from: 3, tone: 'orange', style: 'ring' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'duplicate', value: '3', tone: 'orange' },
              { label: 'missing', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Box 5 says 1: fine.',
            pointers: [{ at: 5, label: 'value', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'blue', style: 'ring' },
              { from: 3, tone: 'orange', style: 'ring' },
              { from: 4, to: 5, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'duplicate', value: '3', tone: 'orange' },
              { label: 'missing', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Box 6 says 1: fine. Every box is read.',
            pointers: [{ at: 6, label: 'value', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'blue', style: 'ring' },
              { from: 3, tone: 'orange', style: 'ring' },
              { from: 4, to: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'duplicate', value: '3', tone: 'orange' },
              { label: 'missing', value: '2', tone: 'blue' },
            ],
            say: { text: 'return 3, 2', tone: 'pink' },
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
        'Box 3 holds two ticks, so [[orange|3]] is the double. Box 2 holds none, so [[blue|2]] is missing. The answer is [[pink|(3, 2)]] — the same as the lamps found.',
      ],
      note: 'Answer: (3, 2). One walk to tick, one walk to read.',
      scene: {
        kind: 'array',
        headline: 'The two odd boxes',
        rows: [{ label: 'tally', values: done }],
        frames: [
          {
            hint: 'Box 3 = 2 ticks (the double). Box 2 = 0 ticks (missing).',
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 3, tone: 'orange', style: 'ring' },
              { from: 2, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'double', value: '3', tone: 'orange' },
              { label: 'missing', value: '2', tone: 'blue' },
            ],
            say: { text: 'return 3, 2', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How big a tally',
      title: 'A box for every number',
      tone: 'orange',
      body: [
        'Ticking and reading are each one walk, so the time is fine: O(n). The price is memory — the tally needs one box per number, plus the unused box 0.',
        'The lamps way gets the same answer while keeping just a few numbers, however many shirts.',
      ],
      note: 'Simple to write and easy to check — at the cost of n + 1 boxes.',
      scene: {
        kind: 'growth',
        headline: 'Tally boxes needed',
        rows: [
          { left: '6 shirts', right: '7 boxes' },
          { left: '1,000 shirts', right: '1,001 boxes' },
          { left: '1 million', right: '1,000,001 boxes' },
        ],
        mood: 'worried',
        footer: 'Toggle lamps: always just three numbers.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'counts is the tally sheet. The first loop ticks a box per shirt; the second reads boxes 1 to n and remembers the 2 and the 0.',
      ],
      note: 'The shirts (nums) are only read, never changed.',
      scene: {
        kind: 'code',
        code: 'func findDuplicateAndMissing(nums []int) (int, int) {\n\tcounts := make([]int, len(nums)+1)\n\tfor _, value := range nums {\n\t\tcounts[value]++\n\t}\n\tduplicate, missing := 0, 0\n\tfor value := 1; value <= len(nums); value++ {\n\t\tif counts[value] == 2 {\n\t\t\tduplicate = value\n\t\t} else if counts[value] == 0 {\n\t\t\tmissing = value\n\t\t}\n\t}\n\treturn duplicate, missing\n}\n',
        notes: [
          {
            match: 'counts := make([]int, len(nums)+1)',
            note: 'n + 1 tally boxes, all 0',
            tone: 'orange',
            role: 'setup',
            why: 'The shirt number is the box number, so boxes 0..n are needed; box 0 just goes unused. This costs O(n) memory.',
          },
          {
            match: 'for _, value := range nums',
            note: 'take each shirt',
            tone: 'green',
            role: 'loop',
            why: 'Every shirt must be ticked once before any box can be trusted.',
          },
          {
            match: 'counts[value]++',
            note: 'tick the box with its number',
            tone: 'green',
            role: 'store',
            why: 'The number points straight at its box, so ticking needs no searching — and the second 3 makes box 3 hold 2.',
          },
          {
            match: 'duplicate, missing := 0, 0',
            note: 'nothing found yet',
            tone: 'teal',
            role: 'setup',
            why: 'Both answers start empty and get filled in while the boxes are read.',
          },
          {
            match: 'value := 1; value <= len(nums)',
            note: 'read boxes 1 to n',
            tone: 'purple',
            role: 'loop',
            why: 'Only shirt numbers 1..n matter, so box 0 is skipped and every real box is read.',
          },
          {
            match: 'if counts[value] == 2',
            note: 'two ticks: the double',
            tone: 'orange',
            role: 'compare',
            why: 'Exactly one number was printed twice, so the box with two ticks names it.',
          },
          {
            match: 'duplicate = value',
            note: 'remember the double: 3',
            tone: 'orange',
            role: 'update',
            why: 'Box 3 has two ticks, so 3 is kept as the double and the walk keeps going to find the missing one.',
          },
          {
            match: '} else if counts[value] == 0',
            note: 'no ticks: the missing one',
            tone: 'blue',
            role: 'compare',
            why: 'A box that never got a tick is a number no shirt carries.',
          },
          {
            match: 'missing = value',
            note: 'remember the missing one: 2',
            tone: 'blue',
            role: 'update',
            why: 'Box 2 stayed empty, so 2 is the number the printer skipped.',
          },
          {
            match: 'return duplicate, missing',
            note: 'answer as (double, missing)',
            tone: 'pink',
            role: 'result',
            why: 'After every box is read both answers are known: (3, 2), the same as the XOR lamps give.',
          },
        ],
        cost: {
          time: 'one walk to tick, one to read → O(n)',
          space: 'a tally of n + 1 boxes → O(n)',
        },
      },
    },
  ],
};

export default spec;
