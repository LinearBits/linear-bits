import type { GridFrame, GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [2, -5, 3, -2, 0, 4] → 60, same as the main way.
 * Every run, start by start (product of start..end, best after it):
 *   start 0: 2 (2), -10, -30, 60 (best 60), 0, 0
 *   start 1: -5, -15, 30, 0, 0
 *   start 2: 3, -6, 0, 0     start 3: -2, 0, 0     start 4: 0, 0     start 5: 4
 * 21 runs; best stays 60 after start 0, end 3.
 * Drawn as a table: row = the run's first card, column = its last card.
 */

const _ = '';
const labels = ['2', '−5', '3', '−2', '0', '4'];

/** Product of the run from row (first card) to column (last card), from the Go trace. */
const products: SpecCell[][] = [
  [2, -10, -30, 60, 0, 0],
  [_, -5, -15, 30, 0, 0],
  [_, _, 3, -6, 0, 0],
  [_, _, _, -2, 0, 0],
  [_, _, _, _, 0, 0],
  [_, _, _, _, _, 4],
];

/** Runs in the order the loops visit them: start-major, end ascending. */
const order: [number, number][] = products.flatMap((row, r) =>
  row.flatMap((_cell, c) => (c >= r ? [[r, c] as [number, number]] : [])),
);

/** The table with the first `k` runs filled in. */
function filled(k: number): SpecCell[][] {
  const seen = new Set(order.slice(0, k).map(([r, c]) => `${r},${c}`));
  return products.map((row, r) => row.map((cell, c) => (seen.has(`${r},${c}`) ? cell : _)));
}

/** Boxes below the diagonal: a run can't end before it starts. */
const below: NonNullable<GridFrame['marks']> = [1, 2, 3, 4, 5].map((r) => ({
  r,
  c: 0,
  c2: r - 1,
  tone: 'faint' as const,
  style: 'fill' as const,
}));

const table: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: labels,
  colLabels: labels,
};

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-max-product-of-subarray',
  solution: {
    approachId: 'brute-force-subarray-products',
    label: 'Brute-force subarray products',
    file: 'variants/brute-force.go',
  },
  title: 'Max product by trying every run',
  kicker: 'Six multiplier cards and a table with a box for every run you could pick',
  steps: [
    {
      id: 'story',
      label: 'The card game',
      title: 'Multiply a run of cards',
      tone: 'teal',
      body: [
        'A game show deals six [[teal|multiplier cards]] face up: 2, −5, 3, −2, 0, 4. You pick a run of cards **side by side** (no gaps), and your score is all of them multiplied together.',
        'Minus cards flip your score’s sign, and a 0 wipes it out. What is the [[pink|best score]] you can get?',
      ],
      note: 'A run can be a single card, or all six.',
      scene: {
        kind: 'story',
        headline: 'Pick neighbours, multiply them',
        props: [
          { icon: 'cards', label: 'Six cards', sub: '2 −5 3 −2 0 4', tone: 'teal', badge: '6' },
          { icon: 'puzzle', label: 'A run', sub: 'side by side', tone: 'orange' },
          { icon: 'trophy', label: 'Best score', sub: 'biggest product', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pick', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'multiply', tone: 'faint', dashed: true },
        ],
        footer: 'This time: try every run, one first card at a time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Be clever, or try them all?',
      tone: 'pink',
      body: [
        'The main way walks once, carrying the biggest and smallest product of a run ending here, and swaps them at every minus card.',
        'This way skips the cleverness and [[green|tries every run]]. Minus cards and zeros need no special care — the products just come out right. But it repeats work: 6 cards already make 21 runs, and the count grows like n × n.',
      ],
      note: 'Same cards, same best score — found by brute force.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the best run',
        cards: [
          {
            title: 'Max and min',
            lines: ['carry best and worst', 'a minus card swaps them', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Every run',
            lines: ['pick a first card', 'stretch it to the right', 'keep the biggest product'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow every run.',
      },
    },
    {
      id: 'table',
      label: 'A box per run',
      title: 'Every run has a box',
      tone: 'orange',
      body: [
        'Make a table: each [[orange|row]] is the run’s first card, each column its last card. So every box is one run — 21 boxes for 6 cards.',
        'One box to the right is the same run, **one card longer**. Its product is just the box before it times that one new card — no need to multiply the whole run again.',
      ],
      note: 'Grey boxes stay empty: a run can’t end before it starts.',
      scene: {
        ...table,
        headline: 'Row = first card, column = last card',
        cells: filled(0),
        frames: [
          {
            hint: 'The box in row ‘2’, column ‘−2’ is the run 2, −5, 3, −2.',
            marks: [
              ...below,
              { r: 0, c: 0, c2: 3, tone: 'orange', style: 'fill' },
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'this box', value: '2 × −5 × 3 × −2', tone: 'orange' }],
          },
          {
            hint: 'One box right adds one card: the run 2, −5, 3 times −2 gives the run 2, −5, 3, −2.',
            marks: [...below, { r: 0, c: 2, c2: 3, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [0, 2], to: [0, 3], tone: 'green', label: '× −2' }],
            say: { text: 'one box right = multiply once more', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'start-2',
      label: 'Start at 2',
      title: 'Start at the first card',
      tone: 'green',
      body: [
        'First row: start at card 2 and stretch the run one card at a time. **product** starts at 1 (no cards yet), and **best** starts as the first card alone.',
        'Watch the two minus cards: −30 × −2 jumps to [[pink|60]]. Then the 0 wipes the run out.',
      ],
      note: 'best only changes when a product beats it.',
      scene: {
        ...table,
        headline: 'Row ‘2’: runs that start at card 2',
        cells: filled(0),
        frames: [
          {
            hint: 'Start card 2. product = 1, best = 2 (the first card).',
            marks: [...below, { r: 0, c: 0, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'start', value: '2', tone: 'blue' },
              { label: 'product', value: '1', tone: 'orange' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Run 2: 1 × 2 = 2. Not more than best 2.',
            values: filled(1),
            marks: [...below, { r: 0, c: 0, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'start', value: '2', tone: 'blue' },
              { label: 'product', value: '2', tone: 'orange' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Stretch to −5: 2 × −5 = −10.',
            values: filled(2),
            marks: [...below, { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' }],
            arrows: [{ from: [0, 0], to: [0, 1], tone: 'orange', label: '× −5' }],
            board: [
              { label: 'start', value: '2', tone: 'blue' },
              { label: 'product', value: '−10', tone: 'orange' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Stretch to 3: −10 × 3 = −30.',
            values: filled(3),
            marks: [...below, { r: 0, c: 0, c2: 2, tone: 'blue', style: 'fill' }],
            arrows: [{ from: [0, 1], to: [0, 2], tone: 'orange', label: '× 3' }],
            board: [
              { label: 'start', value: '2', tone: 'blue' },
              { label: 'product', value: '−30', tone: 'orange' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Stretch to −2: −30 × −2 = 60. More than 2 — a new best!',
            values: filled(4),
            marks: [
              ...below,
              { r: 0, c: 0, c2: 3, tone: 'blue', style: 'fill' },
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
            ],
            arrows: [{ from: [0, 2], to: [0, 3], tone: 'orange', label: '× −2' }],
            board: [
              { label: 'start', value: '2', tone: 'blue' },
              { label: 'product', value: '60', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
            say: { text: 'two minus cards cancel: 60', tone: 'pink' },
          },
          {
            hint: 'Stretch to 0: 60 × 0 = 0. The 0 wipes the run out.',
            values: filled(5),
            marks: [
              ...below,
              { r: 0, c: 0, c2: 4, tone: 'blue', style: 'fill' },
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
            ],
            arrows: [{ from: [0, 3], to: [0, 4], tone: 'orange', label: '× 0' }],
            board: [
              { label: 'start', value: '2', tone: 'blue' },
              { label: 'product', value: '0', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Stretch to 4: 0 × 4 = 0. Every run starting at card 2 is done.',
            values: filled(6),
            marks: [
              ...below,
              { r: 0, c: 0, c2: 5, tone: 'blue', style: 'fill' },
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
            ],
            arrows: [{ from: [0, 4], to: [0, 5], tone: 'orange', label: '× 4' }],
            board: [
              { label: 'start', value: '2', tone: 'blue' },
              { label: 'product', value: '0', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'start-minus-5',
      label: 'Start at −5',
      title: 'Start one card later',
      tone: 'purple',
      body: [
        'Second row: start fresh at card −5, with product back to 1. Each box is again the box before it times one new card.',
        'This row reaches [[purple|30]] — good, but not more than the 60 we already have.',
      ],
      note: 'Every row starts over from product 1 — that is the repeated work.',
      scene: {
        ...table,
        headline: 'Row ‘−5’: runs that start at card −5',
        cells: filled(6),
        frames: [
          {
            hint: 'Start card −5. product = 1 again. best is still 60.',
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 1, c: 1, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'start', value: '−5', tone: 'blue' },
              { label: 'product', value: '1', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Run −5: 1 × −5 = −5.',
            values: filled(7),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 1, c: 1, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '−5', tone: 'blue' },
              { label: 'product', value: '−5', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Stretch to 3: −5 × 3 = −15.',
            values: filled(8),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 1, c: 1, c2: 2, tone: 'purple', style: 'fill' },
            ],
            arrows: [{ from: [1, 1], to: [1, 2], tone: 'orange', label: '× 3' }],
            board: [
              { label: 'start', value: '−5', tone: 'blue' },
              { label: 'product', value: '−15', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Stretch to −2: −15 × −2 = 30. Not more than 60.',
            values: filled(9),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 1, c: 1, c2: 3, tone: 'purple', style: 'fill' },
              { r: 1, c: 3, tone: 'purple', style: 'ring' },
            ],
            arrows: [{ from: [1, 2], to: [1, 3], tone: 'orange', label: '× −2' }],
            board: [
              { label: 'start', value: '−5', tone: 'blue' },
              { label: 'product', value: '30', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Stretch to 0: 30 × 0 = 0.',
            values: filled(10),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 1, c: 1, c2: 4, tone: 'purple', style: 'fill' },
            ],
            arrows: [{ from: [1, 3], to: [1, 4], tone: 'orange', label: '× 0' }],
            board: [
              { label: 'start', value: '−5', tone: 'blue' },
              { label: 'product', value: '0', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Stretch to 4: 0 × 4 = 0. Done with start card −5.',
            values: filled(11),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 1, c: 1, c2: 5, tone: 'purple', style: 'fill' },
            ],
            arrows: [{ from: [1, 4], to: [1, 5], tone: 'orange', label: '× 4' }],
            board: [
              { label: 'start', value: '−5', tone: 'blue' },
              { label: 'product', value: '0', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'the-rest',
      label: 'The other rows',
      title: 'Four more first cards',
      tone: 'teal',
      body: [
        'The last four rows start at 3, −2, 0 and 4. Each row is shorter than the one above — fewer cards are left to stretch over.',
        'None of them gets past [[pink|60]]. The best a later row manages is the lonely 4 at the end.',
      ],
      note: '6 + 5 + 4 + 3 + 2 + 1 = 21 runs in all.',
      scene: {
        ...table,
        headline: 'Rows ‘3’, ‘−2’, ‘0’ and ‘4’',
        cells: filled(11),
        frames: [
          {
            hint: 'Two rows done, 10 runs to go. best is 60.',
            marks: [...below, { r: 0, c: 3, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'runs done', value: '11 of 21', tone: 'teal' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Start card 3: run 3 = 3.',
            values: filled(12),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 2, c: 2, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '3', tone: 'blue' },
              { label: 'product', value: '3', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Stretch to −2: 3 × −2 = −6.',
            values: filled(13),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 2, c: 2, c2: 3, tone: 'teal', style: 'fill' },
            ],
            arrows: [{ from: [2, 2], to: [2, 3], tone: 'orange', label: '× −2' }],
            board: [
              { label: 'start', value: '3', tone: 'blue' },
              { label: 'product', value: '−6', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Stretch to 0: −6 × 0 = 0.',
            values: filled(14),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 2, c: 2, c2: 4, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '3', tone: 'blue' },
              { label: 'product', value: '0', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Stretch to 4: 0 × 4 = 0. Done with start card 3.',
            values: filled(15),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 2, c: 2, c2: 5, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '3', tone: 'blue' },
              { label: 'product', value: '0', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Start card −2: run −2 = −2.',
            values: filled(16),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 3, c: 3, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '−2', tone: 'blue' },
              { label: 'product', value: '−2', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Stretch to 0: −2 × 0 = 0.',
            values: filled(17),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 3, c: 3, c2: 4, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '−2', tone: 'blue' },
              { label: 'product', value: '0', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Stretch to 4: 0 × 4 = 0. Done with start card −2.',
            values: filled(18),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 3, c: 3, c2: 5, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '−2', tone: 'blue' },
              { label: 'product', value: '0', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Start card 0: run 0 = 0.',
            values: filled(19),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 4, c: 4, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'product', value: '0', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Stretch to 4: 0 × 4 = 0. Done with start card 0.',
            values: filled(20),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 4, c: 4, c2: 5, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'product', value: '0', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
          },
          {
            hint: 'Start card 4: run 4 = 4. Not more than 60. All 21 runs tried.',
            values: filled(21),
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 5, c: 5, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '4', tone: 'blue' },
              { label: 'product', value: '4', tone: 'orange' },
              { label: 'best', value: '60', tone: 'pink' },
            ],
            say: { text: 'return 60', tone: 'pink' },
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
        'The biggest box in the whole table is [[pink|60]]: row ‘2’, column ‘−2’ — the run 2 × −5 × 3 × −2. It is the same best score the max-and-min walk finds.',
      ],
      note: 'Answer: 60. 21 boxes filled, one multiplication each.',
      scene: {
        ...table,
        headline: 'The biggest box in the table',
        cells: products,
        frames: [
          {
            hint: '60 in row ‘2’, column ‘−2’: the first four cards. No other box beats it.',
            marks: [
              ...below,
              { r: 0, c: 3, tone: 'pink', style: 'fill' },
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '60', tone: 'pink' }],
            say: { text: '2 × −5 × 3 × −2 = 60 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many runs',
      title: 'The table grows fast',
      tone: 'red',
      body: [
        'Each box costs one multiplication, but the number of boxes is about n × n ÷ 2. Six cards is easy; ten thousand is not.',
        'The memory stays tiny, though: just product and best.',
      ],
      note: 'The max-and-min walk does one step per card instead.',
      scene: {
        kind: 'growth',
        headline: 'Runs to try',
        rows: [
          { left: '6 cards', right: '21 runs' },
          { left: '100 cards', right: '5,050 runs' },
          { left: '10,000 cards', right: '~50 million' },
        ],
        mood: 'worried',
        footer: 'Max and min: one walk along the cards.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop picks a row (the first card); the inner loop walks right along it, multiplying in one card per box.',
      ],
      note: 'No table is stored: each box’s product lives in one number and is gone after.',
      scene: {
        kind: 'code',
        code: 'func maxProductOfSubarray(nums []int) int {\n\tif len(nums) == 0 {\n\t\treturn 0\n\t}\n\tbest := nums[0]\n\tfor start := 0; start < len(nums); start++ {\n\t\tproduct := 1\n\t\tfor end := start; end < len(nums); end++ {\n\t\t\tproduct *= nums[end]\n\t\t\tif product > best {\n\t\t\t\tbest = product\n\t\t\t}\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'if len(nums) == 0',
            note: 'no cards: score 0',
            tone: 'teal',
            role: 'guard',
            why: 'best starts from the first card, so an empty deal must be handled before reading it.',
          },
          {
            match: 'return 0',
            note: 'no run to pick',
            tone: 'teal',
            role: 'result',
            why: 'With no cards there is no run, so the score is 0.',
          },
          {
            match: 'best := nums[0]',
            note: 'best so far: the first card alone',
            tone: 'pink',
            role: 'setup',
            why: 'Starting from a real run (not 0) keeps the answer right even when every product is negative.',
          },
          {
            match: 'start := 0; start < len(nums)',
            note: 'each row: pick the first card',
            tone: 'blue',
            role: 'loop',
            why: 'Every card gets a turn as the start of a run, so no run can be missed — no max/min swapping needed.',
          },
          {
            match: 'product := 1',
            note: 'no cards yet: product 1',
            tone: 'orange',
            role: 'setup',
            why: '1 is the "do nothing" number for multiplying, so a fresh row starts from it.',
          },
          {
            match: 'end := start; end < len(nums)',
            note: 'stretch right, one card at a time',
            tone: 'green',
            role: 'loop',
            why: 'Each step makes the run one card longer, so the row visits every run starting here.',
          },
          {
            match: 'product *= nums[end]',
            note: 'one more card: multiply once',
            tone: 'orange',
            role: 'update',
            why: 'The longer run is the shorter run times one new card, so each box costs just one multiplication.',
          },
          {
            match: 'if product > best',
            note: 'a new record?',
            tone: 'pink',
            role: 'compare',
            why: 'Minus cards and zeros need no special care: the product is just compared like any number.',
          },
          {
            match: 'best = product',
            note: 'keep the record: 60',
            tone: 'pink',
            role: 'update',
            why: 'In row ‘2’ (the first row) the run 2 × −5 × 3 × −2 makes 60, and no later box beats it.',
          },
          {
            match: 'return best',
            note: 'the biggest box in the table',
            tone: 'pink',
            role: 'result',
            why: 'All 21 runs were tried, so best is the biggest product of any run: 60.',
          },
        ],
        cost: {
          time: 'about n × n ÷ 2 runs, one multiply each → O(n²)',
          space: 'just product and best → O(1)',
        },
      },
    },
  ],
};

export default spec;
