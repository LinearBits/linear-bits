import type {
  ArrayFrame,
  ArrayScene,
  GridFrame,
  GridScene,
  ScribbleSpec,
  SpecCell,
} from '../../../spec/scribbleSpec';

/*
 * Example: matrix
 *   0 1 1 1
 *   1 1 1 1
 *   0 1 1 1
 *   1 0 0 1
 * → side 3, area 9. dp is ONE row of 5 boxes (dp[0] is the 0 border).
 * dp after each field row:  0 0 1 1 1 → 0 1 1 2 2 → 0 0 1 2 3 → 0 1 0 0 1
 * Per box (above = old dp[col], left = new dp[col-1], diagonal = saved corner):
 *   row 1: col1 0,0,0 → 1 · col2 1,1,0 → 1 · col3 1,1,1 → 2 · col4 1,2,1 → 2
 *   row 2: col1 tree · col2 1,0,1 → 1 · col3 2,1,1 → 2 · col4 2,2,2 → 3 (best)
 *   row 3: col1 0,0,0 → 1 · col2 tree · col3 tree · col4 3,0,2 → 1
 */

type Marks = NonNullable<GridFrame['marks']>;

const empty = '';

const field = [
  [0, 1, 1, 1],
  [1, 1, 1, 1],
  [0, 1, 1, 1],
  [1, 0, 0, 1],
];

const trees: Marks = [
  { r: 0, c: 0, tone: 'green', style: 'fill' },
  { r: 2, c: 0, tone: 'green', style: 'fill' },
  { r: 3, c: 1, tone: 'green', style: 'fill' },
  { r: 3, c: 2, tone: 'green', style: 'fill' },
];

const fieldLabels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3'],
};

/* ---- two panels: field | sides (the main way's full table) ---- */

const S = 4;

const panels: Pick<GridScene, 'rowLabels' | 'colLabels' | 'gaps'> = {
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '0', '1', '2', '3'],
  gaps: { cols: [S - 1] },
};

const sides = [
  [0, 1, 1, 1],
  [1, 1, 2, 2],
  [0, 1, 2, 3],
  [1, 0, 0, 1],
];

const both = (table: SpecCell[][]): SpecCell[][] =>
  field.map((row, r) => [...row, ...(table[r] ?? [])]);

const treesBoth: Marks = [...trees, ...trees.map((mark) => ({ ...mark, c: mark.c + S }))];

/* ---- the rolling row: the field row on top, dp underneath ---- */

/** One field row, shifted one box right to line up with dp[1..4]. */
const fieldRow = (r: number): SpecCell[] => [empty, ...(field[r] ?? [])];

const roller = (r: number, dp: number[]): Omit<ArrayScene, 'frames' | 'headline'> => ({
  kind: 'array',
  rows: [
    { label: 'field row', values: fieldRow(r), showIndex: false },
    { label: 'dp', values: dp },
  ],
});

/** Marks for writing dp[col]: the field box, the box being written, its left. */
const writing = (col: number): NonNullable<ArrayFrame['marks']> => [
  { row: 0, from: col, tone: 'orange', style: 'ring' },
  { row: 1, from: col, tone: 'yellow', style: 'fill' },
  { row: 1, from: col - 1, tone: 'orange', style: 'ring' },
];

const at = (col: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 1, at: col, label: 'col', tone: 'purple' },
  { row: 1, at: col - 1, label: 'left', tone: 'orange' },
];

const spec: ScribbleSpec = {
  itemId: 'imp-71-maximal-square',
  solution: {
    approachId: 'rolling-row-dynamic-programming',
    label: 'Rolling-row dynamic programming',
    file: 'variants/rolling-row.go',
  },
  title: 'Maximal Square with one rolling row',
  kicker: 'Keep one row of square sides, and save the corner before you write over it',
  steps: [
    {
      id: 'story',
      label: 'The field',
      title: 'Room for a square stage',
      tone: 'teal',
      body: [
        'A festival field is cut into a 4 × 4 grid. Some squares have a [[green|tree]] on them; the rest are [[orange|open grass]].',
        'The band needs a **square** stage that sits only on grass. How big can it be? Answer with its **area**: how many grass squares it covers.',
      ],
      note: 'A 2 × 2 stage covers 4 squares, so its area is 4.',
      scene: {
        kind: 'story',
        headline: 'Biggest square stage on the grass?',
        props: [
          { icon: 'map', label: 'Festival field', sub: '4 × 4 squares', tone: 'orange' },
          { icon: 'tree', label: 'Trees', sub: 'can’t build here', tone: 'green' },
          { icon: 'flag', label: 'Square stage', sub: 'as big as it gets', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: remember only one row of the sweep.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A full table, or one rolling row?',
      tone: 'pink',
      body: [
        'Both ways sweep the field row by row, and a grass box gets **the smallest of its three neighbours + 1** — above, left and up-left.',
        'The main way keeps a sides number for [[blue|every box]] of the field. This way keeps [[green|one row]] and writes each new row over the old one. Same speed, much less memory.',
      ],
      note: 'The catch: writing over the row erases the up-left value just before it is needed, so the code saves it first.',
      scene: {
        kind: 'cards',
        headline: 'Same sweep, less memory',
        cards: [
          {
            title: 'Full table',
            lines: ['a side for every box', 'all R × C numbers kept', 'the main way'],
            value: 'O(R·C)',
            tone: 'blue',
            icon: 'map',
          },
          {
            title: 'Rolling row',
            lines: ['keep only one row', 'write new sides over it', 'save the up-left corner'],
            value: 'O(C)',
            tone: 'green',
            icon: 'roller',
            wins: true,
          },
        ],
        footer: 'Here we follow the rolling row.',
      },
    },
    {
      id: 'one-row',
      label: 'One row is enough',
      title: 'A box only looks one row up',
      tone: 'orange',
      body: [
        'Look at the main way’s sides table. A box asks [[blue|above]], [[orange|left]] and [[purple|up-left]] — all in its own row or the row just above.',
        'So once row 2 is being filled, row 0 is never needed again. One row of numbers is enough.',
      ],
      note: 'The field is on the left; the sides it leads to are on the right.',
      scene: {
        kind: 'grid',
        headline: 'Field on the left, sides on the right',
        ...panels,
        cells: both(sides),
        frames: [
          {
            hint: 'Box (2, 3) asks above 2, left 2, up-left 2 → side 3. All in rows 1 and 2.',
            marks: [
              ...treesBoth,
              { r: 2, c: 3, tone: 'yellow', style: 'fill' },
              { r: 2, c: S + 3, tone: 'yellow', style: 'fill' },
            ],
            arrows: [
              { from: [1, S + 3], to: [2, S + 3], tone: 'blue', label: '2' },
              { from: [2, S + 2], to: [2, S + 3], tone: 'orange', label: '2' },
              { from: [1, S + 2], to: [2, S + 3], tone: 'purple', label: '2' },
            ],
          },
          {
            hint: 'While row 2 is filled, row 0 of the sides is dead weight.',
            marks: [
              ...treesBoth,
              { r: 0, c: S, c2: S + 3, tone: 'faint', style: 'cross' },
              { r: 1, c: S, c2: S + 3, tone: 'blue', style: 'ring' },
            ],
            say: { text: 'keep one row, roll it down the field', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'saved-corner',
      label: 'The saved corner',
      title: 'Save the corner before you write',
      tone: 'purple',
      body: [
        'The row is written left to right, so when a box is filled, its [[blue|above]] is the old number still in its own spot, and its [[orange|left]] is the new number next door.',
        'But its [[purple|up-left]] was the old number next door — already written over! So before each write, the code saves the old number in **diagonal** for the next box.',
      ],
      note: 'dp[0] is a border that always stays 0, so column 0 of the field has a left and an up-left too.',
      scene: {
        ...roller(1, [0, 0, 1, 1, 1]),
        headline: 'Field row 1, dp still holds row 0',
        frames: [
          {
            hint: 'Box 1: above is the old dp[1] = 0, left is the border 0, diagonal 0 → side 1.',
            pointers: at(1),
            marks: writing(1),
            board: [
              { label: 'above', value: '0', tone: 'blue' },
              { label: 'left', value: '0', tone: 'orange' },
              { label: 'diagonal', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: 'Write dp[1] = 1 over the old 0 — but first the 0 is saved: diagonal = 0.',
            values: [fieldRow(1), [0, 1, 1, 1, 1]],
            pointers: at(1),
            marks: [{ row: 1, from: 1, tone: 'purple', style: 'fill' }],
            board: [{ label: 'diagonal', value: '0 (saved)', tone: 'purple' }],
            say: { text: 'the old 0 is gone from the row, but saved', tone: 'purple' },
          },
          {
            hint: 'Box 2: above 1, left 1, and up-left is the saved 0 (a tree), not the new 1 → 1.',
            pointers: at(2),
            marks: writing(2),
            board: [
              { label: 'above', value: '1', tone: 'blue' },
              { label: 'left', value: '1', tone: 'orange' },
              { label: 'diagonal', value: '0', tone: 'purple' },
              { label: 'side', value: '0 + 1 = 1', tone: 'green' },
            ],
            say: { text: 'using the new 1 would wrongly give 2', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'rows-0-1',
      label: 'Rows 0 and 1',
      title: 'Roll the row through rows 0 and 1',
      tone: 'green',
      body: [
        'For each field row, sweep dp from left to right. A [[green|tree]] writes 0. A grass box writes the smallest of above, left and diagonal, + 1 — and we remember the [[pink|best side]].',
      ],
      note: 'A crossed-out number is the row above, just written over.',
      scene: {
        ...roller(0, [0, 0, 0, 0, 0]),
        headline: 'One row of sides, rolling down',
        frames: [
          {
            hint: 'Start: dp is all 0. Field row 0 is tree, grass, grass, grass.',
            marks: [{ row: 1, from: 0, tone: 'faint', style: 'fill' }],
            board: [{ label: 'best side', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Box 1: a tree. dp[1] = 0.',
            pointers: at(1),
            marks: writing(1),
            board: [
              { label: 'field', value: 'tree → 0', tone: 'green' },
              { label: 'best side', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Box 2: above 0, left 0, diagonal 0 → side 1.',
            values: [fieldRow(0), [0, 0, 1, 0, 0]],
            pointers: at(2),
            marks: writing(2),
            board: [
              { label: 'above', value: '0', tone: 'blue' },
              { label: 'left', value: '0', tone: 'orange' },
              { label: 'diagonal', value: '0', tone: 'purple' },
              { label: 'best side', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Box 3: above 0, left 1, diagonal 0 → side 1.',
            values: [fieldRow(0), [0, 0, 1, 1, 0]],
            pointers: at(3),
            marks: writing(3),
            board: [
              { label: 'above', value: '0', tone: 'blue' },
              { label: 'left', value: '1', tone: 'orange' },
              { label: 'diagonal', value: '0', tone: 'purple' },
              { label: 'best side', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Box 4: above 0, left 1, diagonal 0 → side 1. Row 0 done: 0 0 1 1 1.',
            values: [fieldRow(0), [0, 0, 1, 1, 1]],
            pointers: at(4),
            marks: writing(4),
            board: [
              { label: 'above', value: '0', tone: 'blue' },
              { label: 'left', value: '1', tone: 'orange' },
              { label: 'diagonal', value: '0', tone: 'purple' },
              { label: 'best side', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Field row 1, all grass. dp still holds row 0’s sides; diagonal starts at 0.',
            values: [fieldRow(1), [0, 0, 1, 1, 1]],
            fresh: true,
            marks: [{ row: 0, from: 1, to: 4, tone: 'orange', style: 'fill' }],
            board: [{ label: 'best side', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Box 1: above 0, left 0 (the border), diagonal 0 → side 1. The old 0 is saved.',
            values: [fieldRow(1), [0, 1, 1, 1, 1]],
            pointers: at(1),
            marks: writing(1),
            board: [
              { label: 'above', value: '0', tone: 'blue' },
              { label: 'left', value: '0', tone: 'orange' },
              { label: 'diagonal', value: '0', tone: 'purple' },
              { label: 'best side', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Box 2: above 1, left 1, diagonal 0 (row 0’s tree) → side 1 again.',
            pointers: at(2),
            marks: writing(2),
            board: [
              { label: 'above', value: '1', tone: 'blue' },
              { label: 'left', value: '1', tone: 'orange' },
              { label: 'diagonal', value: '0', tone: 'purple' },
              { label: 'best side', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Box 3: above 1, left 1, diagonal 1 → side 2. A 2 × 2 stage!',
            values: [fieldRow(1), [0, 1, 1, 2, 1]],
            pointers: at(3),
            marks: writing(3),
            board: [
              { label: 'above', value: '1', tone: 'blue' },
              { label: 'left', value: '1', tone: 'orange' },
              { label: 'diagonal', value: '1', tone: 'purple' },
              { label: 'best side', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Box 4: above 1, left 2, diagonal 1 → side 2. Row 1 done: 0 1 1 2 2.',
            values: [fieldRow(1), [0, 1, 1, 2, 2]],
            pointers: at(4),
            marks: writing(4),
            board: [
              { label: 'above', value: '1', tone: 'blue' },
              { label: 'left', value: '2', tone: 'orange' },
              { label: 'diagonal', value: '1', tone: 'purple' },
              { label: 'best side', value: '2', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'rows-2-3',
      label: 'Rows 2 and 3',
      title: 'Roll on through rows 2 and 3',
      tone: 'green',
      body: [
        'Row 2 starts with a tree that writes 0 over a 1 — exactly the case the saved corner is for. Then the biggest stage turns up at the end of row 2.',
      ],
      note: 'The row only ever holds the latest sides, yet the best side is never lost.',
      scene: {
        ...roller(2, [0, 1, 1, 2, 2]),
        headline: 'One row of sides, rolling down',
        frames: [
          {
            hint: 'Field row 2: tree, grass, grass, grass. dp holds row 1’s sides: 0 1 1 2 2.',
            marks: [{ row: 0, from: 1, tone: 'green', style: 'fill' }],
            board: [{ label: 'best side', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Box 1: a tree, so dp[1] = 0. Its old 1 is saved as the next diagonal.',
            values: [fieldRow(2), [0, 0, 1, 2, 2]],
            pointers: at(1),
            marks: writing(1),
            board: [
              { label: 'field', value: 'tree → 0', tone: 'green' },
              { label: 'best side', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Box 2: above 1, left 0, diagonal 1 — the saved 1, not the new 0 → side 1.',
            pointers: at(2),
            marks: writing(2),
            board: [
              { label: 'above', value: '1', tone: 'blue' },
              { label: 'left', value: '0', tone: 'orange' },
              { label: 'diagonal', value: '1', tone: 'purple' },
              { label: 'best side', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Box 3: above 2, left 1, diagonal 1 → side 2.',
            pointers: at(3),
            marks: writing(3),
            board: [
              { label: 'above', value: '2', tone: 'blue' },
              { label: 'left', value: '1', tone: 'orange' },
              { label: 'diagonal', value: '1', tone: 'purple' },
              { label: 'best side', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Box 4: above 2, left 2, diagonal 2 → side 3. New best!',
            values: [fieldRow(2), [0, 0, 1, 2, 3]],
            pointers: at(4),
            marks: [...writing(4), { row: 1, from: 4, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'above', value: '2', tone: 'blue' },
              { label: 'left', value: '2', tone: 'orange' },
              { label: 'diagonal', value: '2', tone: 'purple' },
              { label: 'best side', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Field row 3: grass, tree, tree, grass. dp holds row 2’s sides: 0 0 1 2 3.',
            values: [fieldRow(3), [0, 0, 1, 2, 3]],
            fresh: true,
            marks: [{ row: 0, from: 2, to: 3, tone: 'green', style: 'fill' }],
            board: [{ label: 'best side', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Box 1: above 0, left 0, diagonal 0 → side 1.',
            values: [fieldRow(3), [0, 1, 1, 2, 3]],
            pointers: at(1),
            marks: writing(1),
            board: [
              { label: 'above', value: '0', tone: 'blue' },
              { label: 'left', value: '0', tone: 'orange' },
              { label: 'diagonal', value: '0', tone: 'purple' },
              { label: 'best side', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Box 2: a tree. dp[2] = 0.',
            values: [fieldRow(3), [0, 1, 0, 2, 3]],
            pointers: at(2),
            marks: writing(2),
            board: [
              { label: 'field', value: 'tree → 0', tone: 'green' },
              { label: 'best side', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Box 3: a tree. dp[3] = 0.',
            values: [fieldRow(3), [0, 1, 0, 0, 3]],
            pointers: at(3),
            marks: writing(3),
            board: [
              { label: 'field', value: 'tree → 0', tone: 'green' },
              { label: 'best side', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Box 4: above 3, left 0, diagonal 2 → side 1. The sweep is done: best side 3.',
            values: [fieldRow(3), [0, 1, 0, 0, 1]],
            pointers: at(4),
            marks: writing(4),
            board: [
              { label: 'above', value: '3', tone: 'blue' },
              { label: 'left', value: '0', tone: 'orange' },
              { label: 'diagonal', value: '2', tone: 'purple' },
              { label: 'best side', value: '3', tone: 'pink' },
            ],
            say: { text: 'the 3 is written over, but best kept it', tone: 'pink' },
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
        'The best side was [[pink|3]], written in box 4 while sweeping field row 2. So a 3 × 3 stage has its bottom-right corner at (2, 3).',
        'The question asks for the area: 3 × 3 = [[pink|9]] grass squares.',
      ],
      note: 'Answer: 9.',
      scene: {
        kind: 'grid',
        headline: 'A 3 × 3 stage, corner at (2, 3)',
        ...fieldLabels,
        cells: field,
        frames: [
          {
            hint: 'Rows 0–2, columns 1–3: nine 1s, no trees. Area 3 × 3 = 9.',
            marks: [
              ...trees,
              { r: 0, c: 1, r2: 2, c2: 3, tone: 'pink', style: 'fill' },
              { r: 0, c: 1, r2: 2, c2: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'side', value: '3', tone: 'pink' },
              { label: 'area', value: '3 × 3 = 9', tone: 'pink' },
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
        'dp is the one rolling row, with dp[0] as the 0 border. above is read before the write; diagonal carries it to the next box.',
      ],
      note: 'One sweep, and only columns + 1 numbers ever kept.',
      scene: {
        kind: 'code',
        code: "func maxSquareArea(matrix [][]byte) int {\n\tif len(matrix) == 0 {\n\t\treturn 0\n\t}\n\tcolumns := len(matrix[0])\n\tdp := make([]int, columns+1)\n\tbest := 0\n\tfor row := range matrix {\n\t\tdiagonal := 0\n\t\tfor column := 1; column <= columns; column++ {\n\t\t\tabove := dp[column]\n\t\t\tif matrix[row][column-1] == '1' {\n\t\t\t\tsmallest := dp[column]\n\t\t\t\tif dp[column-1] < smallest {\n\t\t\t\t\tsmallest = dp[column-1]\n\t\t\t\t}\n\t\t\t\tif diagonal < smallest {\n\t\t\t\t\tsmallest = diagonal\n\t\t\t\t}\n\t\t\t\tdp[column] = smallest + 1\n\t\t\t\tif dp[column] > best {\n\t\t\t\t\tbest = dp[column]\n\t\t\t\t}\n\t\t\t} else {\n\t\t\t\tdp[column] = 0\n\t\t\t}\n\t\t\tdiagonal = above\n\t\t}\n\t}\n\treturn best * best\n}\n",
        notes: [
          {
            match: 'if len(matrix) == 0',
            note: 'no field: no square',
            tone: 'red',
            role: 'guard',
            why: 'matrix[0] is read next, which would crash on an empty field.',
          },
          {
            match: 'return 0',
            note: 'empty field: area 0',
            tone: 'red',
            role: 'result',
            why: 'No rows means no grass and no square — area 0, returned before matrix[0] is ever read.',
          },
          {
            match: 'columns := len(matrix[0])',
            note: 'how wide the field is',
            tone: 'teal',
            role: 'setup',
            why: 'The one dp row needs a box per column.',
          },
          {
            match: 'dp := make([]int, columns+1)',
            note: 'one row of sides, plus a 0 border',
            tone: 'teal',
            role: 'setup',
            why: 'The reference keeps the whole grid; a box only ever looks one row up, so one reused row is enough — O(n) space.',
          },
          {
            match: 'best := 0',
            note: 'biggest side so far',
            tone: 'pink',
            role: 'setup',
            why: 'A field of only trees has no square, so 0 is the safe start.',
          },
          {
            match: 'for row := range matrix',
            note: 'each field row, top to bottom',
            tone: 'blue',
            role: 'loop',
            why: 'Each pass rewrites the dp row from "the row above" into "this row".',
          },
          {
            match: 'diagonal := 0',
            note: 'no up-left at the start of a row',
            tone: 'purple',
            role: 'setup',
            why: 'Left of column 1 is the 0 border, so the first box’s up-left corner is 0.',
          },
          {
            match: 'for column := 1; column <= columns; column++',
            note: 'each box, left to right',
            tone: 'blue',
            role: 'loop',
            why: 'Left to right means dp[column−1] already holds this row’s new value when we need it.',
          },
          {
            match: 'above := dp[column]',
            note: 'old value here = the box above',
            tone: 'blue',
            role: 'lookup',
            why: 'Before we overwrite it, this box still holds the row above — save it to become the next box’s up-left.',
          },
          {
            match: "if matrix[row][column-1] == '1'",
            note: 'grass? (a tree writes 0)',
            tone: 'green',
            role: 'compare',
            why: 'Only grass can be the bottom-right corner of a square.',
          },
          {
            match: 'smallest := dp[column]',
            note: 'start with the box above',
            tone: 'blue',
            role: 'setup',
            why: 'The square is limited by the smallest of three neighbours; begin with above and shrink.',
          },
          {
            match: 'if dp[column-1] < smallest',
            note: 'left: this row’s new value',
            tone: 'orange',
            role: 'compare',
            why: 'The box to the left was already rewritten this row, so it is the left neighbour.',
          },
          {
            match: 'smallest = dp[column-1]',
            note: 'left is tighter',
            tone: 'orange',
            role: 'update',
            why: 'A smaller square to the left caps how big this one can be.',
          },
          {
            match: 'if diagonal < smallest',
            note: 'up-left: the saved corner',
            tone: 'purple',
            role: 'compare',
            why: 'The up-left value was overwritten already, so it comes from the saved copy.',
          },
          {
            match: 'smallest = diagonal',
            note: 'the corner is tighter',
            tone: 'purple',
            role: 'update',
            why: 'A small up-left square leaves a gap in the corner, capping this square too.',
          },
          {
            match: 'dp[column] = smallest + 1',
            note: 'smallest + 1, written over above',
            tone: 'orange',
            role: 'store',
            why: 'Row 2, column 4: above 2, left 2, corner 2 → side 3. The old value is no longer needed.',
          },
          {
            match: 'if dp[column] > best',
            note: 'biggest side so far?',
            tone: 'pink',
            role: 'compare',
            why: 'The best square can end anywhere, so check every new box.',
          },
          {
            match: 'best = dp[column]',
            note: 'remember the best side',
            tone: 'pink',
            role: 'update',
            why: 'Side 3 at row 2, column 4 is the biggest the field holds.',
          },
          {
            match: 'dp[column] = 0',
            note: 'tree: no square ends here',
            tone: 'green',
            role: 'store',
            why: 'A tree breaks every square through it, so the next row starts from 0 here.',
          },
          {
            match: 'diagonal = above',
            note: 'save the old value for the next box',
            tone: 'purple',
            role: 'update',
            why: 'The box above this one is the up-left of the next box to the right.',
          },
          {
            match: 'return best * best',
            note: 'area = side × side',
            tone: 'pink',
            role: 'result',
            why: 'The question asks for area, so side 3 becomes [[pink|9]].',
          },
        ],
        cost: {
          time: 'every box of the field once → O(R·C)',
          space: 'one row of C + 1 sides → O(C)',
        },
      },
    },
  ],
};

export default spec;
