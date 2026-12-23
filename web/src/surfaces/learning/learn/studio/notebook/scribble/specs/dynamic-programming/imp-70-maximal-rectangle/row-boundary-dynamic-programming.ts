import type { GridFrame, GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-70-maximal-rectangle/row-boundary-dynamic-programmingPart2';

/*
 * Example: matrix
 *   1 0 1 0 0
 *   1 0 1 1 1
 *   1 1 1 1 1
 *   1 0 0 1 0
 * → 6 (rows 1–2, columns 2–4). After each row (h = height, L = left, R = right):
 *   row 0: h 1 0 1 0 0 · L 0 0 2 0 0 · R 1 5 3 5 5 · areas 1 0 1 0 0 → best 1
 *   row 1: h 2 0 2 1 1 · L 0 0 2 2 2 · R 1 5 3 5 5 · areas 2 0 2 3 3 → best 3
 *   row 2: h 3 1 3 2 2 · L 0 0 2 2 2 · R 1 5 3 5 5 · areas 3 5 3 6 6 → best 6
 *   row 3: h 4 0 0 3 0 · L 0 0 0 3 0 · R 1 5 5 4 5 · areas 4 0 0 3 0 → best 6
 */

const sheet = [
  [1, 0, 1, 0, 0],
  [1, 0, 1, 1, 1],
  [1, 1, 1, 1, 1],
  [1, 0, 0, 1, 0],
];

const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '4'],
};

const popped: NonNullable<GridFrame['marks']> = [
  { r: 0, c: 1, tone: 'red', style: 'cross' },
  { r: 0, c: 3, c2: 4, tone: 'red', style: 'cross' },
  { r: 1, c: 1, tone: 'red', style: 'cross' },
  { r: 3, c: 1, c2: 2, tone: 'red', style: 'cross' },
  { r: 3, c: 4, tone: 'red', style: 'cross' },
];

/* ---- the walk: the sheet on top, then the h / L / R rows ---- */

const table: Pick<GridScene, 'rowLabels' | 'colLabels' | 'gaps'> = {
  rowLabels: ['0', '1', '2', '3', 'h', 'L', 'R'],
  colLabels: ['0', '1', '2', '3', '4'],
  gaps: { rows: [3] },
};

const H = 4;
const LEFT = 5;
const RIGHT = 6;

const state = (h: number[], left: number[], right: number[]): SpecCell[][] => [
  ...sheet,
  h,
  left,
  right,
];

/** The sheet row being read, shaded. */
const reading = (row: number): NonNullable<GridFrame['marks']> => [
  ...popped,
  { r: row, c: 0, c2: 4, tone: 'yellow', style: 'fill' },
];

const spec: ScribbleSpec = {
  itemId: 'imp-70-maximal-rectangle',
  solution: {
    approachId: 'row-boundary-dynamic-programming',
    label: 'Row-boundary dynamic programming',
    file: 'variants/row-boundaries.go',
  },
  title: 'Maximal Rectangle with tower walls',
  kicker: 'Every tower of full bubbles carries its own left and right walls down the sheet',
  steps: [
    {
      id: 'story',
      label: 'Bubble wrap',
      title: 'The biggest unpopped patch',
      tone: 'teal',
      body: [
        'Someone has been popping a sheet of [[blue|bubble wrap]]: 4 rows of 5 bubbles. A **1** is a bubble that is still full; a **0** has been [[red|popped]].',
        'You want to cut out the biggest **rectangle** with no popped bubbles, to wrap a present. How many bubbles can it hold?',
      ],
      note: 'Any rectangle shape counts: tall, wide or square.',
      scene: {
        kind: 'story',
        headline: 'Biggest rectangle of full bubbles?',
        props: [
          { icon: 'map', label: 'Bubble sheet', sub: '4 × 5 bubbles', tone: 'blue' },
          { icon: 'bomb', label: 'Popped = 0', sub: 'can’t use these', tone: 'red' },
          { icon: 'gift', label: 'Rectangle', sub: 'as big as it gets', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: every tower keeps track of its own walls.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A stack, or walls that travel down?',
      tone: 'pink',
      body: [
        'Both ways stand on one row at a time and look at the [[blue|towers]] of full bubbles above it.',
        'The main way runs a **stack** over each row’s towers to find where each one bumps into a shorter one. This way needs no stack: every column carries a [[orange|left wall]] and a [[purple|right wall]] down the sheet, squeezing them in row by row.',
      ],
      note: 'Both are O(R·C) time and O(C) memory. This way keeps three rows of numbers (h, L, R) instead of one row plus a stack.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find each tower’s walls',
        cards: [
          {
            title: 'Towers + stack',
            lines: ['towers of full bubbles', 'a stack finds the walls', 'the main way'],
            value: 'O(R·C)',
            tone: 'blue',
            icon: 'building',
          },
          {
            title: 'Towers + walls',
            lines: ['towers of full bubbles', 'each keeps two walls', 'squeezed row by row'],
            value: 'O(R·C)',
            tone: 'green',
            icon: 'door',
            wins: true,
          },
        ],
        footer: 'Here we follow the walls.',
      },
    },
    {
      id: 'walls',
      label: 'Two walls',
      title: 'A tower is as wide as its tightest row',
      tone: 'orange',
      body: [
        'Stand on row 2 and look at the [[blue|tower]] in column 3: two full bubbles, rows 1 and 2.',
        'Each row of that tower sits in a run of full bubbles. A rectangle as tall as the tower must fit inside **every** one of those runs — so it gets the tightest [[orange|left wall]] and the tightest [[purple|right wall]].',
      ],
      note: 'R is one past the last column the rectangle may use, so its width is R − L.',
      scene: {
        kind: 'grid',
        headline: 'Column 3, standing on row 2',
        ...labels,
        cells: sheet,
        frames: [
          {
            hint: 'The tower in column 3: full bubbles in rows 1 and 2, height 2.',
            marks: [...popped, { r: 1, c: 3, r2: 2, tone: 'blue', style: 'fill' }],
            board: [{ label: 'height', value: '2', tone: 'blue' }],
          },
          {
            hint: 'Row 1’s run is columns 2–4 (a pop at column 1). Row 2’s run is all of 0–4.',
            marks: [
              ...popped,
              { r: 1, c: 3, r2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, c2: 4, tone: 'orange', style: 'ring' },
              { r: 2, c: 0, c2: 4, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'row 1 run', value: 'columns 2–4', tone: 'orange' },
              { label: 'row 2 run', value: 'columns 0–4', tone: 'purple' },
            ],
          },
          {
            hint: 'Tightest walls: L = 2 (from row 1) and R = 5. Width 5 − 2 = 3, so 3 × 2 = 6.',
            marks: [
              ...popped,
              { r: 1, c: 2, r2: 2, c2: 4, tone: 'pink', style: 'fill' },
              { r: 1, c: 2, r2: 2, c2: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'L', value: '2', tone: 'orange' },
              { label: 'R', value: '5', tone: 'purple' },
              { label: 'area', value: '(5 − 2) × 2 = 6', tone: 'pink' },
            ],
            say: { text: 'the narrow row decides the width', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'rows-0-1',
      label: 'Rows 0 and 1',
      title: 'Three sweeps for every row',
      tone: 'green',
      body: [
        'For each row: sweep [[orange|left to right]] to grow the towers (h) and push left walls (L) right; sweep [[purple|right to left]] to pull right walls (R) left; then measure every tower: **(R − L) × h**.',
        'A popped bubble knocks its tower to 0 and clears its walls, so the next row starts fresh.',
      ],
      note: 'R = 5 means no wall yet: the edge of the sheet.',
      scene: {
        kind: 'grid',
        headline: 'The sheet, then h, L and R for each column',
        ...table,
        cells: state([0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [5, 5, 5, 5, 5]),
        frames: [
          {
            hint: 'Before any row: every tower is 0, left walls at 0, right walls at the edge, 5.',
            marks: popped,
            board: [{ label: 'best', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Row 0 →: towers 1 0 1 0 0. Column 2’s run starts after the pop at 1, so its L = 2.',
            values: state([1, 0, 1, 0, 0], [0, 0, 2, 0, 0], [5, 5, 5, 5, 5]),
            marks: [
              ...reading(0),
              { r: H, c: 0, c2: 4, tone: 'blue', style: 'fill' },
              { r: LEFT, c: 2, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'best', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Row 0 ←: column 2’s run ends at the pop in 3, so R = 3. Column 0’s ends at 1.',
            values: state([1, 0, 1, 0, 0], [0, 0, 2, 0, 0], [1, 5, 3, 5, 5]),
            marks: [
              ...reading(0),
              { r: RIGHT, c: 0, tone: 'purple', style: 'fill' },
              { r: RIGHT, c: 2, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'best', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Measure: column 0 is (1 − 0) × 1 = 1, column 2 is (3 − 2) × 1 = 1. Best 1.',
            marks: [
              ...reading(0),
              { r: 0, c: 0, tone: 'pink', style: 'ring' },
              { r: 0, c: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'areas', value: '1 0 1 0 0', tone: 'orange' },
              { label: 'best', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 1 →: towers 2 0 2 1 1. Its run on the right starts at 2, so L = 2 for 2, 3, 4.',
            values: state([2, 0, 2, 1, 1], [0, 0, 2, 2, 2], [1, 5, 3, 5, 5]),
            marks: [
              ...reading(1),
              { r: H, c: 0, c2: 4, tone: 'blue', style: 'fill' },
              { r: LEFT, c: 2, c2: 4, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'best', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Row 1 ←: the run reaches the edge, but column 2 keeps R = 3 from row 0.',
            marks: [
              ...reading(1),
              { r: RIGHT, c: 2, tone: 'purple', style: 'fill' },
              { r: RIGHT, c: 2, tone: 'purple', style: 'ring' },
              { r: 0, c: 3, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'best', value: '1', tone: 'pink' }],
            say: { text: 'a wall from a row above is never forgotten', tone: 'purple' },
          },
          {
            hint: 'Measure: columns 3 and 4 give (5 − 2) × 1 = 3. Best 3.',
            marks: [...reading(1), { r: 1, c: 2, c2: 4, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'areas', value: '2 0 2 3 3', tone: 'orange' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'rows-2-3',
      label: 'Rows 2 and 3',
      title: 'Walls carried down to rows 2 and 3',
      tone: 'green',
      body: [
        'Row 2 is all full bubbles, so every tower grows. But the towers in columns 2–4 still remember row 1’s left wall, and column 0 still remembers row 0’s right wall.',
      ],
      note: 'L only ever moves right and R only ever moves left — until a pop clears them.',
      scene: {
        kind: 'grid',
        headline: 'The sheet, then h, L and R for each column',
        ...table,
        cells: state([2, 0, 2, 1, 1], [0, 0, 2, 2, 2], [1, 5, 3, 5, 5]),
        frames: [
          {
            hint: 'Where row 1 left off: towers 2 0 2 1 1, best 3.',
            marks: popped,
            board: [{ label: 'best', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Row 2 →: towers 3 1 3 2 2. Its run starts at 0, but L keeps the 2s from row 1.',
            values: state([3, 1, 3, 2, 2], [0, 0, 2, 2, 2], [1, 5, 3, 5, 5]),
            marks: [
              ...reading(2),
              { r: H, c: 0, c2: 4, tone: 'blue', style: 'fill' },
              { r: LEFT, c: 2, c2: 4, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'best', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Row 2 ←: its run reaches the edge, so every R stays as it was.',
            marks: [...reading(2), { r: RIGHT, c: 0, c2: 4, tone: 'purple', style: 'ring' }],
            board: [{ label: 'best', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Measure: column 3 gives (5 − 2) × 2 = 6, and so does column 4. New best!',
            marks: [
              ...reading(2),
              { r: 1, c: 2, r2: 2, c2: 4, tone: 'pink', style: 'fill' },
              { r: 1, c: 2, r2: 2, c2: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'areas', value: '3 5 3 6 6', tone: 'orange' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 3 →: pops at 1, 2, 4 knock those towers to 0. Column 3’s run starts at 3: L = 3.',
            values: state([4, 0, 0, 3, 0], [0, 0, 0, 3, 0], [1, 5, 3, 5, 5]),
            marks: [
              ...reading(3),
              { r: H, c: 0, c2: 4, tone: 'blue', style: 'fill' },
              { r: LEFT, c: 2, c2: 4, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'best', value: '6', tone: 'pink' }],
          },
          {
            hint: 'Row 3 ←: column 3’s run ends at the pop in 4, so R = 4. Column 2 is cleared to 5.',
            values: state([4, 0, 0, 3, 0], [0, 0, 0, 3, 0], [1, 5, 5, 4, 5]),
            marks: [...reading(3), { r: RIGHT, c: 2, c2: 3, tone: 'purple', style: 'fill' }],
            board: [{ label: 'best', value: '6', tone: 'pink' }],
          },
          {
            hint: 'Measure: column 0 gives (1 − 0) × 4 = 4, column 3 gives 3. Best stays 6.',
            marks: [...reading(3), { r: 0, c: 0, r2: 3, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'areas', value: '4 0 0 3 0', tone: 'orange' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
            say: { text: 'all rows done: best is 6', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'row-2-close-up',
      label: 'Row 2 up close',
      title: 'Each tower measures its own rectangle',
      tone: 'orange',
      body: [
        'Here are row 2’s towers with their walls. Each column measures the rectangle **exactly as tall** as its tower, from L up to R.',
        'Two columns can find the same rectangle — columns 3 and 4 both find the 6.',
      ],
      note: 'area = (R − L) × h, worked out for every column of every row.',
      scene: {
        kind: 'array',
        headline: 'Row 2: towers 3 1 3 2 2',
        display: 'bars',
        rows: [{ values: [3, 1, 3, 2, 2] }],
        frames: [
          {
            hint: 'Column 0: h = 3, L = 0, R = 1. Area (1 − 0) × 3 = 3.',
            pointers: [
              { at: 0, label: 'L', tone: 'orange' },
              { at: 1, label: 'R', tone: 'purple' },
            ],
            marks: [{ from: 0, tone: 'orange', style: 'fill', level: 3 }],
            board: [{ label: 'area', value: '1 × 3 = 3', tone: 'orange' }],
          },
          {
            hint: 'Column 1: h = 1, L = 0, R = 5 — the whole row. Area 5 × 1 = 5.',
            pointers: [
              { at: 0, label: 'L', tone: 'orange' },
              { at: 5, label: 'R', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 4, tone: 'orange', style: 'fill', level: 1 }],
            board: [{ label: 'area', value: '5 × 1 = 5', tone: 'orange' }],
          },
          {
            hint: 'Column 2: h = 3, L = 2, R = 3. Area 1 × 3 = 3.',
            pointers: [
              { at: 2, label: 'L', tone: 'orange' },
              { at: 3, label: 'R', tone: 'purple' },
            ],
            marks: [{ from: 2, tone: 'orange', style: 'fill', level: 3 }],
            board: [{ label: 'area', value: '1 × 3 = 3', tone: 'orange' }],
          },
          {
            hint: 'Column 3: h = 2, L = 2, R = 5. Area 3 × 2 = 6 — the best.',
            pointers: [
              { at: 2, label: 'L', tone: 'orange' },
              { at: 5, label: 'R', tone: 'purple' },
            ],
            marks: [{ from: 2, to: 4, tone: 'pink', style: 'fill', level: 2 }],
            board: [{ label: 'area', value: '3 × 2 = 6', tone: 'pink' }],
          },
          {
            hint: 'Column 4: the same walls and height, so the same 6.',
            pointers: [
              { at: 2, label: 'L', tone: 'orange' },
              { at: 5, label: 'R', tone: 'purple' },
            ],
            marks: [{ from: 2, to: 4, tone: 'pink', style: 'fill', level: 2 }],
            board: [{ label: 'area', value: '3 × 2 = 6', tone: 'pink' }],
            say: { text: 'best of row 2: 6', tone: 'pink' },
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
        'The best of all four rows was [[pink|6]], found on row 2 by the towers in columns 3 and 4: height 2, walls at 2 and 5.',
        'On the sheet, that is rows 1–2 and columns 2–4: six full bubbles, no pops.',
      ],
      note: 'Answer: 6.',
      scene: {
        kind: 'grid',
        headline: 'A 2 × 3 patch of full bubbles',
        ...labels,
        cells: sheet,
        frames: [
          {
            hint: 'Rows 1–2, columns 2–4: 2 tall × 3 wide = 6 bubbles.',
            marks: [
              ...popped,
              { r: 1, c: 2, r2: 2, c2: 4, tone: 'pink', style: 'fill' },
              { r: 1, c: 2, r2: 2, c2: 4, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '2 × 3 = 6', tone: 'pink' }],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
