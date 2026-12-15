import type { GridFrame, GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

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
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'height, left and right are the h, L and R rows. Each sheet row gets three loops: left-to-right, right-to-left, then measure every column.',
      ],
      note: 'currentLeft and currentRight mark where this row’s run of full bubbles starts and ends.',
      scene: {
        kind: 'code',
        code: "func maxRectangleSumInMatrix(matrix [][]byte) int {\n\tif len(matrix) == 0 {\n\t\treturn 0\n\t}\n\tcolumns := len(matrix[0])\n\theight := make([]int, columns)\n\tleft := make([]int, columns)\n\tright := make([]int, columns)\n\tfor column := range right {\n\t\tright[column] = columns\n\t}\n\tbest := 0\n\tfor row := range matrix {\n\t\tcurrentLeft := 0\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tif matrix[row][column] == '1' {\n\t\t\t\theight[column]++\n\t\t\t\tif left[column] < currentLeft {\n\t\t\t\t\tleft[column] = currentLeft\n\t\t\t\t}\n\t\t\t} else {\n\t\t\t\theight[column] = 0\n\t\t\t\tleft[column] = 0\n\t\t\t\tcurrentLeft = column + 1\n\t\t\t}\n\t\t}\n\t\tcurrentRight := columns\n\t\tfor column := columns - 1; column >= 0; column-- {\n\t\t\tif matrix[row][column] == '1' {\n\t\t\t\tif right[column] > currentRight {\n\t\t\t\t\tright[column] = currentRight\n\t\t\t\t}\n\t\t\t} else {\n\t\t\t\tright[column] = columns\n\t\t\t\tcurrentRight = column\n\t\t\t}\n\t\t}\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tarea := (right[column] - left[column]) * height[column]\n\t\t\tif area > best {\n\t\t\t\tbest = area\n\t\t\t}\n\t\t}\n\t}\n\treturn best\n}\n",
        notes: [
          {
            match: 'if len(matrix) == 0',
            note: 'no rows: no rectangle',
            tone: 'red',
            role: 'guard',
            why: 'matrix[0] is read next, which would crash on an empty sheet.',
          },
          {
            match: 'return 0',
            note: 'empty sheet: area 0',
            tone: 'red',
            role: 'result',
            why: 'No rows means no bubbles, so area 0 — returned before matrix[0] is ever read.',
          },
          {
            match: 'columns := len(matrix[0])',
            note: 'how wide the sheet is',
            tone: 'blue',
            role: 'setup',
            why: 'All three rows of facts have one box per column.',
          },
          {
            match: 'height := make([]int, columns)',
            note: 'h: the tower in each column',
            tone: 'blue',
            role: 'setup',
            why: 'Each row is treated as the floor; h counts full bubbles stacked straight up from it.',
          },
          {
            match: 'left := make([]int, columns)',
            note: 'L: each tower’s left wall',
            tone: 'orange',
            role: 'setup',
            why: 'Instead of the reference’s stack per row, each column keeps how far left its full tower can stretch.',
          },
          {
            match: 'right := make([]int, columns)',
            note: 'R: right wall, one past the end',
            tone: 'purple',
            role: 'setup',
            why: 'The matching right limit; with L it gives the rectangle’s width.',
          },
          {
            match: 'for column := range right',
            note: 'every right wall…',
            tone: 'purple',
            role: 'loop',
            why: 'Walls are squeezed inward with min, so they must start as far out as possible.',
          },
          {
            match: 'right[column] = columns',
            note: 'no wall yet: the sheet’s edge',
            tone: 'purple',
            role: 'store',
            why: 'One past the last column means "nothing blocks on the right yet".',
          },
          {
            match: 'best := 0',
            note: 'biggest area so far',
            tone: 'pink',
            role: 'setup',
            why: 'An all-popped sheet has area 0, so 0 is a safe start.',
          },
          {
            match: 'for row := range matrix',
            note: 'each row becomes the floor',
            tone: 'blue',
            role: 'loop',
            why: 'Every rectangle has a bottom row; trying each row as the floor covers them all.',
          },
          {
            match: 'currentLeft := 0',
            note: 'where this row’s run starts',
            tone: 'orange',
            role: 'setup',
            why: 'The first full bubble after the last pop in this row — no tower here can reach past it.',
          },
          {
            match: 'for column := 0; column < columns; column++',
            note: 'sweep left → right',
            tone: 'orange',
            role: 'loop',
            why: 'Left walls depend on pops to the left, so they are found walking rightward.',
          },
          {
            match: "if matrix[row][column] == '1'",
            note: 'a full bubble here?',
            tone: 'blue',
            role: 'compare',
            why: 'Full bubbles grow towers; popped ones knock them down.',
          },
          {
            match: 'height[column]++',
            note: 'full bubble: the tower grows',
            tone: 'blue',
            role: 'update',
            why: 'One more full bubble on top of the tower from the row above — column 3 goes 0, 1, 2, 3.',
          },
          {
            match: 'if left[column] < currentLeft',
            note: 'squeeze the left wall right',
            tone: 'orange',
            role: 'compare',
            why: 'The tower must be full in every row it covers, so its wall is the tightest of all its rows.',
          },
          {
            match: 'left[column] = currentLeft',
            note: 'the wall moves in',
            tone: 'orange',
            role: 'update',
            why: 'Row 1’s run starts at column 2, so towers there can’t stretch past it.',
          },
          {
            match: 'height[column] = 0',
            note: 'popped: the tower falls to 0',
            tone: 'red',
            role: 'update',
            why: 'A popped bubble breaks every tower through it, so the count restarts.',
          },
          {
            match: 'left[column] = 0',
            note: 'clear the left wall',
            tone: 'red',
            role: 'update',
            why: 'With height 0 the wall is unused; resetting it lets a new tower start fresh later.',
          },
          {
            match: 'currentLeft = column + 1',
            note: 'the next run starts after the pop',
            tone: 'orange',
            role: 'update',
            why: 'Full bubbles to the right can only stretch back to just past this pop.',
          },
          {
            match: 'currentRight := columns',
            note: 'no pop seen from the right yet',
            tone: 'purple',
            role: 'setup',
            why: 'The right sweep mirrors the left one, starting at the sheet’s edge.',
          },
          {
            match: 'for column := columns - 1; column >= 0; column--',
            note: 'sweep right → left',
            tone: 'purple',
            role: 'loop',
            why: 'Right walls depend on pops to the right, so they are found walking leftward.',
          },
          {
            match: "if matrix[row][column] == '1'",
            note: 'a full bubble here?',
            tone: 'purple',
            role: 'compare',
            why: 'Only full bubbles have a right wall to squeeze.',
          },
          {
            match: 'if right[column] > currentRight',
            note: 'squeeze the right wall left',
            tone: 'purple',
            role: 'compare',
            why: 'As with L, the tower’s right reach is the tightest over all its rows.',
          },
          {
            match: 'right[column] = currentRight',
            note: 'the wall moves in',
            tone: 'purple',
            role: 'update',
            why: 'Row 3’s pop at column 4 pulls column 3’s right wall in to 4.',
          },
          {
            match: 'right[column] = columns',
            note: 'popped: clear the right wall',
            tone: 'red',
            role: 'update',
            why: 'No tower stands here, so the wall resets to the edge for any future tower.',
          },
          {
            match: 'currentRight = column',
            note: 'runs to the left stop here',
            tone: 'red',
            role: 'update',
            why: 'Full bubbles further left can reach at most up to this pop.',
          },
          {
            match: 'for column := 0; column < columns; column++',
            note: 'measure every column’s rectangle',
            tone: 'pink',
            role: 'loop',
            why: 'Each column’s tower, stretched between its walls, is one candidate rectangle.',
          },
          {
            match: 'area := (right[column] - left[column]) * height[column]',
            note: 'area = (R − L) × h',
            tone: 'pink',
            role: 'setup',
            why: 'Row 2, column 3: walls 2 and 5, height 2 → 3 × 2 = 6.',
          },
          {
            match: 'if area > best',
            note: 'bigger than the best?',
            tone: 'pink',
            role: 'compare',
            why: 'Keep only the largest rectangle seen.',
          },
          {
            match: 'best = area',
            note: 'keep the biggest',
            tone: 'pink',
            role: 'update',
            why: 'Row 2 gives 6 and nothing beats it, so the answer is [[pink|6]].',
          },
          {
            match: 'return best',
            note: 'the biggest rectangle',
            tone: 'pink',
            role: 'result',
            why: 'Every row took a turn as the floor and best kept the largest area — rows 1–2, columns 2–4 give [[pink|6]].',
          },
        ],
        cost: {
          time: 'three sweeps of the columns per row → O(R·C)',
          space: 'three rows of numbers: h, L, R → O(C)',
        },
      },
    },
  ],
};

export default spec;
