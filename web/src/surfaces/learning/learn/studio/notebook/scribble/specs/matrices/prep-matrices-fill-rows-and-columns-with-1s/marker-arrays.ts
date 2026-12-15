import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same floor as the main explainer): 4 × 4
 *   0 0 0 0          1 0 1 0
 *   0 0 1 0    →     1 1 1 1
 *   1 0 0 0          1 1 1 1
 *   0 0 0 0          1 0 1 0
 *
 * Instrumented trace (the Go):
 *   pass 1: 1 at (1,2) → markedRows {1}, markedColumns {2}
 *           1 at (2,0) → markedRows {1,2}, markedColumns {0,2}
 *   pass 2, row by row:
 *     row 0: (0,0) (0,2) set to 1 (columns 0 and 2 ticked)
 *     row 1: all four set (row 1 ticked; (1,2) was already 1)
 *     row 2: all four set (row 2 ticked; (2,0) was already 1)
 *     row 3: (3,0) (3,2) set to 1
 *   → [[1,0,1,0],[1,1,1,1],[1,1,1,1],[1,0,1,0]]
 * Drawing: column 4 is markedRows (row?), row 4 is markedColumns (col?);
 * ✓ = true, · = false.
 */

const start = [
  [0, 0, 0, 0],
  [0, 0, 1, 0],
  [1, 0, 0, 0],
  [0, 0, 0, 0],
];

const final = [
  [1, 0, 1, 0],
  [1, 1, 1, 1],
  [1, 1, 1, 1],
  [1, 0, 1, 0],
];

const tick = (on: boolean): string => (on ? '✓' : '·');

/** The floor plus its two tick lists: column 4 = row?, row 4 = col?. */
const sheet = (floor: number[][], rows: number[], cols: number[]): SpecCell[][] => [
  ...floor.map((line, r) => [...line, tick(rows.includes(r))]),
  [0, 1, 2, 3].map((c) => tick(cols.includes(c))).concat(['']),
];

const noTicks = sheet(start, [], []);
const ticked = sheet(start, [1, 2], [0, 2]);

const layout: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'gaps'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3', 'col?'],
  colLabels: ['0', '1', '2', '3', 'row?'],
  gaps: { cols: [3], rows: [3] },
};

/** The two lists, lightly shaded. */
const lists = [
  { r: 0, c: 4, r2: 3, tone: 'purple' as const, style: 'fill' as const },
  { r: 4, c: 0, c2: 3, tone: 'blue' as const, style: 'fill' as const },
];

/** The four ticks, ringed. */
const tickRings = [
  { r: 1, c: 4, r2: 2, tone: 'purple' as const, style: 'ring' as const },
  { r: 4, c: 0, tone: 'blue' as const, style: 'ring' as const },
  { r: 4, c: 2, tone: 'blue' as const, style: 'ring' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-fill-rows-and-columns-with-1s',
  solution: {
    approachId: 'marker-arrays',
    label: 'Marker arrays',
    file: 'variants/marker-arrays.go',
  },
  title: 'Fill Rows and Columns with tick lists',
  kicker: 'Paint drops on a tiled floor, and two tick lists kept beside it',
  steps: [
    {
      id: 'story',
      label: 'Paint drops',
      title: 'Every drop floods a cross',
      tone: 'teal',
      body: [
        'A floor of 4 × 4 tiles has a few [[orange|paint drops]] on it, written as 1. Clean tiles are 0.',
        'Each drop floods its **whole row** and its **whole column**. Change the floor itself so every flooded tile becomes 1 — and only drops that were there **at the start** count.',
      ],
      note: 'The function changes the grid in place and returns nothing.',
      scene: {
        kind: 'story',
        headline: 'A 1 paints its row and its column',
        props: [
          {
            icon: 'roller',
            label: 'Paint drop',
            sub: 'a 1 on the floor',
            tone: 'orange',
            badge: '1',
          },
          { icon: 'map', label: 'Clean tile', sub: 'a 0 on the floor', tone: 'blue', badge: '0' },
          { icon: 'house', label: 'Same floor', sub: 'no second copy', tone: 'pink' },
        ],
        footer: 'This time: tick two lists first, paint afterwards.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Notes on the floor, or lists beside it?',
      tone: 'pink',
      body: [
        'The main way borrows the floor’s own [[blue|top row]] and [[purple|left column]] as a notepad, plus two flags so its notes never get mixed up with real drops.',
        'This way keeps the notes **off the floor**: one [[green|tick list]] for the rows and one for the columns. Pass 1 only ticks, pass 2 only paints. Simpler to get right — but the lists cost R + C extra boxes.',
      ],
      note: 'Same floor, same answer — the only change is where the notes live.',
      scene: {
        kind: 'cards',
        headline: 'Where do the notes go?',
        cards: [
          {
            title: 'Edge notepad',
            lines: ['notes in row 0 and col 0', 'two flags for the edges', 'the main way'],
            value: 'O(1) room',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Tick lists',
            lines: ['a tick per row and column', 'pass 1 ticks, pass 2 paints', 'no flags needed'],
            value: 'O(R + C)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the tick lists.',
      },
    },
    {
      id: 'lists',
      label: 'Two tick lists',
      title: 'Find first, paint later',
      tone: 'orange',
      body: [
        'Beside the floor sit two lists. The [[purple|row?]] list has one box per row, the [[blue|col?]] list one box per column. A ✓ means “this row (or column) had a starting drop”.',
        'Pass 1 reads the floor and writes **only ticks** — it never paints. So a tile painted later can never be mistaken for a starting drop.',
      ],
      note: '· means “no tick”. The corner box belongs to neither list.',
      scene: {
        ...layout,
        headline: 'The floor, with a list for rows and columns',
        cells: noTicks,
        frames: [
          {
            hint: 'Purple: one box per row. Blue: one box per column. Nothing is ticked yet.',
            marks: lists,
            board: [
              { label: 'rows', value: 'none ticked', tone: 'purple' },
              { label: 'columns', value: 'none ticked', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'tick',
      label: 'Pass 1: tick',
      title: 'Pass 1: tick the rows and columns',
      tone: 'purple',
      body: [
        'Read the floor row by row, left to right. Each 1 ticks **its row** and **its column**. The floor itself is not touched at all.',
      ],
      note: 'If a row is ticked twice, nothing changes: a tick is just yes or no.',
      scene: {
        ...layout,
        headline: 'Each drop ticks its row and its column',
        cells: noTicks,
        frames: [
          {
            hint: 'Start: no ticks. The scan reads (0, 0), (0, 1), … looking for 1s.',
            marks: lists,
            board: [
              { label: 'rows', value: 'none ticked', tone: 'purple' },
              { label: 'columns', value: 'none ticked', tone: 'blue' },
            ],
          },
          {
            hint: 'Row 0 is clean. (1, 2) is a 1: tick row 1 and column 2.',
            values: sheet(start, [1], [2]),
            marks: [
              ...lists,
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 4, tone: 'purple', style: 'ring' },
              { r: 4, c: 2, tone: 'blue', style: 'ring' },
            ],
            arrows: [
              { from: [1, 2], to: [1, 4], tone: 'purple', label: 'row 1' },
              { from: [1, 2], to: [4, 2], tone: 'blue', label: 'col 2' },
            ],
            board: [
              { label: 'rows', value: '1', tone: 'purple' },
              { label: 'columns', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: '(2, 0) is a 1: tick row 2 and column 0.',
            values: ticked,
            marks: [
              ...lists,
              { r: 2, c: 0, tone: 'orange', style: 'ring' },
              { r: 2, c: 4, tone: 'purple', style: 'ring' },
              { r: 4, c: 0, tone: 'blue', style: 'ring' },
            ],
            arrows: [
              { from: [2, 0], to: [2, 4], tone: 'purple', label: 'row 2' },
              { from: [2, 0], to: [4, 0], tone: 'blue' },
            ],
            board: [
              { label: 'rows', value: '1, 2', tone: 'purple' },
              { label: 'columns', value: '0, 2', tone: 'blue' },
            ],
          },
          {
            hint: 'Row 3 is clean. Pass 1 is done — and the floor still looks exactly as it started.',
            marks: [...lists, ...tickRings],
            board: [
              { label: 'rows', value: '1, 2', tone: 'purple' },
              { label: 'columns', value: '0, 2', tone: 'blue' },
            ],
            say: { text: 'two drops → 2 rows and 2 columns ticked', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'paint',
      label: 'Pass 2: paint',
      title: 'Pass 2: paint from the ticks',
      tone: 'green',
      body: [
        'Now read the floor again, row by row. A tile becomes 1 if its **row** is ticked **or** its **column** is ticked. The lists never change in this pass.',
      ],
      note: 'Painting a tile that is already 1 just writes 1 again.',
      scene: {
        ...layout,
        headline: 'Row ticked or column ticked → paint',
        cells: ticked,
        frames: [
          {
            hint: 'Ticks: rows 1 and 2, columns 0 and 2. Start painting at row 0.',
            marks: [...lists, ...tickRings],
          },
          {
            hint: 'Row 0 is not ticked, but columns 0 and 2 are: (0, 0) and (0, 2) become 1.',
            values: sheet([[1, 0, 1, 0], ...start.slice(1)], [1, 2], [0, 2]),
            marks: [
              ...lists,
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
            ],
            arrows: [
              { from: [4, 0], to: [0, 0], tone: 'blue' },
              { from: [4, 2], to: [0, 2], tone: 'blue' },
            ],
          },
          {
            hint: 'Row 1 is ticked: all four tiles become 1. (1, 2) was a 1 already.',
            values: sheet([[1, 0, 1, 0], [1, 1, 1, 1], ...start.slice(2)], [1, 2], [0, 2]),
            marks: [...lists, { r: 1, c: 0, c2: 3, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [1, 4], to: [1, 3], tone: 'purple', label: 'row 1' }],
          },
          {
            hint: 'Row 2 is ticked too: (2, 1), (2, 2) and (2, 3) become 1.',
            values: sheet([...final.slice(0, 3), start[3]!], [1, 2], [0, 2]),
            marks: [...lists, { r: 2, c: 0, c2: 3, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [2, 4], to: [2, 3], tone: 'purple', label: 'row 2' }],
          },
          {
            hint: 'Row 3 is not ticked. Columns 0 and 2 are: (3, 0) and (3, 2) become 1.',
            values: sheet(final, [1, 2], [0, 2]),
            marks: [
              ...lists,
              { r: 3, c: 0, tone: 'orange', style: 'ring' },
              { r: 3, c: 2, tone: 'orange', style: 'ring' },
            ],
            arrows: [
              { from: [4, 0], to: [3, 0], tone: 'blue' },
              { from: [4, 2], to: [3, 2], tone: 'blue' },
            ],
            say: { text: 'pass 2 done: 12 tiles are 1', tone: 'green' },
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
        'Rows 1 and 2 and columns 0 and 2 are all 1s — exactly the ticked ones. The four tiles whose row **and** column were both unticked stay clean.',
      ],
      note: 'Answer, row by row: 1 0 1 0 · 1 1 1 1 · 1 1 1 1 · 1 0 1 0 — the same as the main way.',
      scene: {
        kind: 'grid',
        rowLabels: ['0', '1', '2', '3'],
        colLabels: ['0', '1', '2', '3'],
        headline: 'Two crosses of paint',
        cells: final,
        frames: [
          {
            hint: 'Shaded: the 12 painted tiles. (0, 1), (0, 3), (3, 1) and (3, 3) stay 0.',
            marks: [
              { r: 1, c: 0, r2: 2, c2: 3, tone: 'orange', style: 'fill' },
              { r: 0, c: 0, r2: 3, tone: 'orange', style: 'fill' },
              { r: 0, c: 2, r2: 3, c2: 2, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'painted', value: '12 tiles', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The price',
      title: 'The lists grow with the floor',
      tone: 'purple',
      body: [
        'The tick lists need one box per row and one per column: **R + C** boxes. That is tiny next to the floor itself, which has R × C tiles.',
        'The main way’s notepad needs only its two flags, whatever the size — that is the trade.',
      ],
      note: 'Both ways read every tile twice, so both take O(R × C) time.',
      scene: {
        kind: 'growth',
        headline: 'Extra boxes the tick lists need',
        rows: [
          { left: '4 × 4 floor', right: '4 + 4 = 8 boxes' },
          { left: '100 × 100', right: '200 boxes' },
          { left: '1000 × 1000', right: '2,000 boxes' },
        ],
        mood: 'happy',
        footer: 'The edge notepad: 2 flags at any size.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'markedRows and markedColumns are the two tick lists. The first double loop only ticks; the second only paints, reading the ticks.',
      ],
      note: 'Pass 1 never writes to mat, so every 1 it sees is a starting drop.',
      scene: {
        kind: 'code',
        code: 'func fillRowsAndColumnsWith1s(mat [][]int) {\n\tif len(mat) == 0 || len(mat[0]) == 0 {\n\t\treturn\n\t}\n\trows, columns := len(mat), len(mat[0])\n\tmarkedRows := make([]bool, rows)\n\tmarkedColumns := make([]bool, columns)\n\tfor row := 0; row < rows; row++ {\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tif mat[row][column] == 1 {\n\t\t\t\tmarkedRows[row] = true\n\t\t\t\tmarkedColumns[column] = true\n\t\t\t}\n\t\t}\n\t}\n\tfor row := 0; row < rows; row++ {\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tif markedRows[row] || markedColumns[column] {\n\t\t\t\tmat[row][column] = 1\n\t\t\t}\n\t\t}\n\t}\n}\n',
        notes: [
          {
            match: 'if len(mat) == 0',
            note: 'no floor: nothing to paint',
            tone: 'red',
            role: 'guard',
            why: 'An empty floor has no row 0 to measure, so leave before reading mat[0].',
          },
          {
            match: 'return',
            note: 'leave the floor as it is',
            tone: 'red',
            role: 'result',
            why: 'The function paints in place and returns nothing, so an empty floor just ends here.',
          },
          {
            match: 'rows, columns :=',
            note: 'floor size: 4 × 4',
            tone: 'blue',
            role: 'setup',
            why: 'Both passes and both tick lists are sized by the floor, so measure it once.',
          },
          {
            match: 'markedRows := make',
            note: 'the row? list, no ticks',
            tone: 'purple',
            role: 'setup',
            why: 'Ticks live in their own list, so painting cannot be confused with the starting drops. Cost: extra room for R ticks.',
          },
          {
            match: 'markedColumns := make',
            note: 'the col? list, no ticks',
            tone: 'blue',
            role: 'setup',
            why: 'A second list remembers which columns hold a starting drop, one tick per column.',
          },
          {
            match: 'for row := 0',
            note: 'pass 1: every row…',
            tone: 'blue',
            role: 'loop',
            why: 'Pass 1 only reads the floor, so every drop it sees is an original one, never fresh paint.',
          },
          {
            match: 'for column := 0',
            note: '…every tile in it',
            tone: 'blue',
            role: 'loop',
            why: 'All 16 tiles are checked once for a starting drop.',
          },
          {
            match: 'if mat[row][column] == 1',
            note: 'pass 1: a starting drop?',
            tone: 'orange',
            role: 'branch',
            why: 'Only the original 1s, at (1,2) and (2,0) here, decide which rows and columns get painted.',
          },
          {
            match: 'markedRows[row] = true',
            note: 'tick its row',
            tone: 'purple',
            role: 'store',
            why: 'Row 1 and row 2 get ticks, so pass 2 will paint them whole.',
          },
          {
            match: 'markedColumns[column] = true',
            note: 'tick its column',
            tone: 'blue',
            role: 'store',
            why: 'Columns 2 and 0 get ticks, so pass 2 will paint them whole.',
          },
          {
            match: 'for row := 0',
            note: 'pass 2: every row again…',
            tone: 'green',
            role: 'loop',
            why: 'Painting waits for a second pass so that new paint never spreads ticks of its own.',
          },
          {
            match: 'for column := 0',
            note: '…every tile in it',
            tone: 'green',
            role: 'loop',
            why: 'Each tile asks the two lists whether it must be painted.',
          },
          {
            match: 'if markedRows[row] || markedColumns[column]',
            note: 'pass 2: row or column ticked?',
            tone: 'green',
            role: 'lookup',
            why: 'One tick on either list is enough: (0,0) sits in ticked column 0, so it gets paint.',
          },
          {
            match: 'mat[row][column] = 1',
            note: 'paint the tile',
            tone: 'orange',
            role: 'store',
            why: 'The floor is painted in place; tiles already 1, like (1,2), simply stay 1.',
          },
        ],
        cost: {
          time: 'two passes over every tile → O(R × C)',
          space: 'one tick per row + one per column → O(R + C)',
        },
      },
    },
  ],
};

export default spec;
