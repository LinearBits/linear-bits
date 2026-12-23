import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-arrays-max-product-of-subarray/brute-force-subarray-productsPart2';
import {
  filled,
  below,
  table,
} from '../_parts/prep-arrays-max-product-of-subarray/brute-force-subarray-productsShared';

/*
 * Example: nums = [2, -5, 3, -2, 0, 4] → 60, same as the main way.
 * Every run, start by start (product of start..end, best after it):
 *   start 0: 2 (2), -10, -30, 60 (best 60), 0, 0
 *   start 1: -5, -15, 30, 0, 0
 *   start 2: 3, -6, 0, 0     start 3: -2, 0, 0     start 4: 0, 0     start 5: 4
 * 21 runs; best stays 60 after start 0, end 3.
 * Drawn as a table: row = the run's first card, column = its last card.
 */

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
    ...stepsPart2,
  ],
};

export default spec;
