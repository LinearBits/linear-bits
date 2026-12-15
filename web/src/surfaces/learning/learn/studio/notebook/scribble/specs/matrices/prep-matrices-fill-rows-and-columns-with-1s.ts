import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 4 × 4
 *   0 0 0 0          1 0 1 0
 *   0 0 1 0    →     1 1 1 1
 *   1 0 0 0          1 1 1 1
 *   0 0 0 0          1 0 1 0
 * (rows 1, 2 and columns 0, 2 had a 1)
 *
 * Instrumented trace (pythonSolution, same as the Go):
 *   row0 = false (no 1 in row 0), col0 = true ((2,0) is 1)
 *   mark: (1,2) is 1 → mat[1][0] = 1, mat[0][2] = 1   (the only inside 1)
 *     → [[0,0,1,0],[1,0,1,0],[1,0,0,0],[0,0,0,0]]
 *   inside: set (1,1) (1,3) (2,1) (2,2) (2,3) (3,2)
 *     → [[0,0,1,0],[1,1,1,1],[1,1,1,1],[0,0,1,0]]
 *   row0 false → row 0 untouched
 *   col0 true  → column 0 all 1
 *     → [[1,0,1,0],[1,1,1,1],[1,1,1,1],[1,0,1,0]]
 * Painting as you go instead (naive in-place) turns all 16 cells into 1.
 */

const start = [
  [0, 0, 0, 0],
  [0, 0, 1, 0],
  [1, 0, 0, 0],
  [0, 0, 0, 0],
];

const marked = [
  [0, 0, 1, 0],
  [1, 0, 1, 0],
  [1, 0, 0, 0],
  [0, 0, 0, 0],
];

const inside = [
  [0, 0, 1, 0],
  [1, 1, 1, 1],
  [1, 1, 1, 1],
  [0, 0, 1, 0],
];

const final = [
  [1, 0, 1, 0],
  [1, 1, 1, 1],
  [1, 1, 1, 1],
  [1, 0, 1, 0],
];

const labels: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3'],
};

/** Row 0 and column 0: the two notepads. */
const pads = [
  { r: 0, c: 1, c2: 3, tone: 'blue' as const, style: 'fill' as const },
  { r: 1, c: 0, r2: 3, tone: 'purple' as const, style: 'fill' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-fill-rows-and-columns-with-1s',
  title: 'How Fill Rows and Columns with 1s works',
  kicker: 'Paint drops on a tiled floor, and two edges of the floor used as a notepad',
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
        footer: 'Only the drops that were there at the start spread.',
      },
    },
    {
      id: 'board',
      label: 'The floor',
      title: 'Two drops, two crosses',
      tone: 'blue',
      body: [
        'Our floor has drops at (1, 2) and (2, 0). So rows [[orange|1 and 2]] and columns [[orange|0 and 2]] must end up all 1s.',
      ],
      note: 'A tile is written (row, column), counting from 0.',
      scene: {
        ...labels,
        headline: 'Where should the paint go?',
        cells: start,
        frames: [
          {
            hint: 'The two drops are circled.',
            marks: [
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
              { r: 2, c: 0, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: 'Shaded: every tile that must become 1 — rows 1, 2 and columns 0, 2.',
            marks: [
              { r: 1, c: 0, r2: 2, c2: 3, tone: 'yellow', style: 'fill' },
              { r: 0, c: 0, r2: 3, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, r2: 3, c2: 2, tone: 'yellow', style: 'fill' },
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
              { r: 2, c: 0, tone: 'orange', style: 'ring' },
            ],
            say: { text: '12 tiles flooded, 4 stay clean', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'three-ways',
      label: 'Three plans',
      title: 'Paint right away?',
      tone: 'pink',
      body: [
        'Painting the moment you see a 1 goes wrong: the fresh paint looks like new drops, which spread again. On our floor [[red|all 16 tiles]] end up as 1.',
        'Writing down which rows and columns to paint works, but needs extra lists. The trick: use the floor’s own [[blue|top row]] and [[purple|left column]] as the notepad.',
      ],
      note: 'The notepad is free — those tiles get painted anyway if their row or column has a drop.',
      scene: {
        kind: 'cards',
        headline: 'Remember first, paint later',
        cards: [
          {
            title: 'Paint at once',
            lines: ['new paint looks', 'like a new drop', 'it all spreads'],
            value: '16 ✗',
            tone: 'red',
            icon: 'roller',
          },
          {
            title: 'Extra lists',
            lines: ['note rows + cols', 'paint at the end', 'costs m + n room'],
            value: 'm + n',
            tone: 'orange',
            icon: 'book',
          },
          {
            title: 'Edge notepad',
            lines: ['notes in row 0', 'and in column 0', 'no extra room'],
            value: 'O(1)',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'notepad',
      label: 'The notepad',
      title: 'Row 0 and column 0 take notes',
      tone: 'orange',
      body: [
        'A 1 written at the top of a column (in [[blue|row 0]]) means "paint this column". A 1 written at the start of a row (in [[purple|column 0]]) means "paint this row".',
        'But the notepad tiles hold real values too! So **before** taking notes, remember in two flags whether row 0 or column 0 had a real drop of its own.',
      ],
      note: 'row0 = "row 0 had a drop", col0 = "column 0 had a drop".',
      scene: {
        ...labels,
        headline: 'Blue: column notes · purple: row notes',
        cells: start,
        frames: [
          {
            hint: 'Blue tiles hold notes for columns 1–3, purple tiles for rows 1–3. Ringed: the inside.',
            marks: [...pads, { r: 1, c: 1, r2: 3, c2: 3, tone: 'faint', style: 'ring' }],
          },
        ],
      },
    },
    {
      id: 'flags',
      label: 'Check the edges',
      title: 'First: did the edges have drops?',
      tone: 'purple',
      body: [
        'Scan row 0: all clean, so [[blue|row0 = false]]. Scan column 0: (2, 0) is a drop, so [[purple|col0 = true]].',
      ],
      note: 'These two flags are the only extra memory the whole method uses.',
      scene: {
        ...labels,
        headline: 'Two flags, saved before any notes',
        cells: start,
        frames: [
          {
            hint: 'Row 0: 0, 0, 0, 0. No drop. row0 = false.',
            marks: [{ r: 0, c: 0, c2: 3, tone: 'blue', style: 'ring' }],
            board: [{ label: 'row0', value: 'false', tone: 'blue' }],
          },
          {
            hint: 'Column 0: 0, 0, 1, 0. A drop at (2, 0)! col0 = true.',
            marks: [
              { r: 0, c: 0, r2: 3, tone: 'purple', style: 'ring' },
              { r: 2, c: 0, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'row0', value: 'false', tone: 'blue' },
              { label: 'col0', value: 'true', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'notes',
      label: 'Take notes',
      title: 'Each inside drop writes two notes',
      tone: 'green',
      body: [
        'Now scan the inside tiles (rows 1–3, columns 1–3). The only drop there is (1, 2). It writes a 1 at the start of its row, (1, 0), and at the top of its column, (0, 2).',
      ],
      note: 'The drop at (2, 0) is already sitting in the notepad — it already says "paint row 2".',
      scene: {
        ...labels,
        headline: 'Drop at (1, 2) → notes at (1, 0) and (0, 2)',
        cells: start,
        frames: [
          {
            hint: 'Scanning the inside, row by row. (1, 1) is clean, (1, 2) is a drop!',
            marks: [...pads, { r: 1, c: 2, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'row0', value: 'false', tone: 'blue' },
              { label: 'col0', value: 'true', tone: 'purple' },
            ],
          },
          {
            hint: 'Write the notes: (1, 0) = 1 "paint row 1", (0, 2) = 1 "paint column 2".',
            values: marked,
            marks: [...pads, { r: 1, c: 2, tone: 'orange', style: 'ring' }],
            arrows: [
              { from: [1, 2], to: [1, 0], tone: 'purple', label: 'row note' },
              { from: [1, 2], to: [0, 2], tone: 'blue', label: 'col note' },
            ],
            board: [
              { label: 'row0', value: 'false', tone: 'blue' },
              { label: 'col0', value: 'true', tone: 'purple' },
            ],
            say: { text: 'the rest of the inside is clean', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'paint-inside',
      label: 'Paint the inside',
      title: 'Paint the inside from the notes',
      tone: 'orange',
      body: [
        'Scan the inside again. A tile becomes 1 if its row has a note in [[purple|column 0]] **or** its column has a note in [[blue|row 0]].',
      ],
      note: 'The notepad itself is not painted yet — it is still needed.',
      scene: {
        ...labels,
        headline: 'Row note or column note → paint',
        cells: marked,
        frames: [
          {
            hint: 'Notes say: rows 1 and 2, column 2. Now paint the inside.',
            marks: [
              ...pads,
              { r: 1, c: 0, r2: 2, tone: 'purple', style: 'ring' },
              { r: 0, c: 2, tone: 'blue', style: 'ring' },
            ],
          },
          {
            hint: 'Row 1: (1, 0) says paint. (1, 1) and (1, 3) become 1.',
            values: [
              [0, 0, 1, 0],
              [1, 1, 1, 1],
              [1, 0, 0, 0],
              [0, 0, 0, 0],
            ],
            marks: [...pads, { r: 1, c: 1, c2: 3, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [1, 0], to: [1, 1], tone: 'purple' }],
          },
          {
            hint: 'Row 2: (2, 0) says paint. (2, 1), (2, 2), (2, 3) become 1.',
            values: inside.map((row, r) => (r === 3 ? [0, 0, 0, 0] : row)),
            marks: [...pads, { r: 2, c: 1, c2: 3, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [2, 0], to: [2, 1], tone: 'purple' }],
          },
          {
            hint: 'Row 3 has no row note, but (0, 2) says paint column 2: (3, 2) becomes 1.',
            values: inside,
            marks: [...pads, { r: 3, c: 2, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [0, 2], to: [3, 2], tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Paint the edges',
      title: 'Last: the notepad itself',
      tone: 'purple',
      body: [
        'Row 0 now shows a 1 at (0, 2) — but that is only a **note**. The saved flag says [[blue|row0 = false]]: row 0 never had a real drop, so it is left alone.',
        'The flag [[purple|col0 = true]], so the whole of column 0 is painted.',
      ],
      note: 'This is why the flags were saved first: after the notes, row 0 looks like it had a drop.',
      scene: {
        ...labels,
        headline: 'Use the saved flags',
        cells: inside,
        frames: [
          {
            hint: 'row0 = false: skip row 0. The 1 at (0, 2) stays — column 2 is painted anyway.',
            marks: [{ r: 0, c: 0, c2: 3, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'row0', value: 'false → skip', tone: 'blue' },
              { label: 'col0', value: 'true', tone: 'purple' },
            ],
          },
          {
            hint: 'col0 = true: paint all of column 0. (0, 0) and (3, 0) become 1.',
            values: final,
            marks: [{ r: 0, c: 0, r2: 3, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'row0', value: 'false → skip', tone: 'blue' },
              { label: 'col0', value: 'true → paint', tone: 'purple' },
            ],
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
        'Rows 1 and 2 and columns 0 and 2 are all 1s. The four tiles (0, 1), (0, 3), (3, 1), (3, 3) stay clean: no starting drop shared their row or column.',
      ],
      note: 'Answer, row by row: 1 0 1 0 · 1 1 1 1 · 1 1 1 1 · 1 0 1 0.',
      scene: {
        ...labels,
        headline: 'Two crosses of paint',
        cells: final,
        frames: [
          {
            hint: 'Shaded: the 12 painted tiles. The other 4 tiles stay 0.',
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Six small passes: check the two edges, take notes from the inside, paint the inside, then paint row 0 and column 0 only if their flags say so.',
      ],
      note: 'The inside loops start at 1, so they never touch the notepad.',
      scene: {
        kind: 'code',
        code: 'func fillRowsAndColumnsWith1s(mat [][]int) {\n\tif len(mat) == 0 {\n\t\treturn\n\t}\n\tm, n := len(mat), len(mat[0])\n\trow0, col0 := false, false\n\tfor j := 0; j < n; j++ {\n\t\tif mat[0][j] == 1 {\n\t\t\trow0 = true\n\t\t}\n\t}\n\tfor i := 0; i < m; i++ {\n\t\tif mat[i][0] == 1 {\n\t\t\tcol0 = true\n\t\t}\n\t}\n\tfor i := 1; i < m; i++ {\n\t\tfor j := 1; j < n; j++ {\n\t\t\tif mat[i][j] == 1 {\n\t\t\t\tmat[i][0] = 1\n\t\t\t\tmat[0][j] = 1\n\t\t\t}\n\t\t}\n\t}\n\tfor i := 1; i < m; i++ {\n\t\tfor j := 1; j < n; j++ {\n\t\t\tif mat[i][0] == 1 || mat[0][j] == 1 {\n\t\t\t\tmat[i][j] = 1\n\t\t\t}\n\t\t}\n\t}\n\tif row0 {\n\t\tfor j := 0; j < n; j++ {\n\t\t\tmat[0][j] = 1\n\t\t}\n\t}\n\tif col0 {\n\t\tfor i := 0; i < m; i++ {\n\t\t\tmat[i][0] = 1\n\t\t}\n\t}\n}\n',
        notes: [
          {
            match: 'if len(mat) == 0',
            note: 'no floor at all?',
            tone: 'red',
            role: 'guard',
            why: 'An empty floor has no row 0 to use as a notepad, so there is nothing to paint.',
          },
          {
            match: 'return',
            note: 'nothing to paint: stop',
            tone: 'red',
            role: 'guard',
            why: 'Leaving early keeps len(mat[0]) on the next line from crashing.',
          },
          {
            match: 'm, n := len(mat)',
            note: 'floor size: 4 rows, 4 columns',
            tone: 'teal',
            role: 'setup',
            why: 'Every pass below walks rows up to m and columns up to n.',
          },
          {
            match: 'row0, col0 := false, false',
            note: 'two flags: did the edges have drops?',
            tone: 'purple',
            role: 'setup',
            why: 'Row 0 and column 0 are about to be scribbled on, so their real drops must be saved first.',
          },
          {
            match: 'for j := 0; j < n',
            note: 'look along row 0',
            tone: 'blue',
            role: 'loop',
            why: 'Check every tile of the top row for a starting drop.',
          },
          {
            match: 'if mat[0][j] == 1',
            note: 'a real drop in row 0?',
            tone: 'blue',
            role: 'compare',
            why: 'Only drops that were there at the start count — row 0 is all clean here.',
          },
          {
            match: 'row0 = true',
            note: 'row 0 had a real drop',
            tone: 'blue',
            role: 'update',
            why: 'Remembered now, because later notes in row 0 will look exactly like drops.',
          },
          {
            match: 'for i := 0; i < m',
            note: 'look down column 0',
            tone: 'purple',
            role: 'loop',
            why: 'Check every tile of the left column for a starting drop.',
          },
          {
            match: 'if mat[i][0] == 1',
            note: 'a real drop in column 0?',
            tone: 'purple',
            role: 'compare',
            why: '(2, 0) is a drop, so column 0 must be painted at the end.',
          },
          {
            match: 'col0 = true',
            note: 'column 0 had a real drop',
            tone: 'purple',
            role: 'update',
            why: 'Saved before (1, 0) gets a note written on it.',
          },
          {
            match: 'for i := 1; i < m',
            note: 'inside rows 1–3…',
            tone: 'green',
            role: 'loop',
            why: 'The notepad edges are skipped; only inside tiles write notes.',
          },
          {
            match: 'for j := 1; j < n',
            note: '…inside columns 1–3',
            tone: 'green',
            role: 'loop',
            why: 'Every inside tile gets one look.',
          },
          {
            match: 'if mat[i][j] == 1',
            note: 'an inside drop?',
            tone: 'green',
            role: 'compare',
            why: 'Only (1, 2) is a drop inside, so it writes the only two notes.',
          },
          {
            match: 'mat[i][0] = 1',
            note: 'note: paint this row',
            tone: 'purple',
            role: 'store',
            why: 'A 1 at the start of row 1 says "paint row 1" without any extra list.',
          },
          {
            match: 'mat[0][j] = 1',
            note: 'note: paint this column',
            tone: 'blue',
            role: 'store',
            why: 'A 1 at the top of column 2 says "paint column 2".',
          },
          {
            match: 'for i := 1; i < m',
            note: 'inside rows again…',
            tone: 'orange',
            role: 'loop',
            why: 'Notes are all written now, so painting cannot create fake drops.',
          },
          {
            match: 'for j := 1; j < n',
            note: '…inside columns again',
            tone: 'orange',
            role: 'loop',
            why: 'Each inside tile checks its two notes.',
          },
          {
            match: 'if mat[i][0] == 1 || mat[0][j] == 1',
            note: 'row note or column note?',
            tone: 'orange',
            role: 'lookup',
            why: 'A tile is flooded if its row **or** its column has a note — rows 1, 2 and column 2.',
          },
          {
            match: 'mat[i][j] = 1',
            note: 'paint the inside tile',
            tone: 'orange',
            role: 'store',
            why: 'Paint goes on the inside only; the notepad edges wait for their flags.',
          },
          {
            match: 'if row0',
            note: 'paint row 0 only if it had a drop',
            tone: 'blue',
            role: 'branch',
            why: 'Row 0 shows a note at (0, 2), but row0 is false, so the row stays clean.',
          },
          {
            match: 'for j := 0; j < n',
            note: 'every tile of row 0',
            tone: 'blue',
            role: 'loop',
            why: 'Runs only when row 0 had a real drop of its own.',
          },
          {
            match: 'mat[0][j] = 1',
            note: 'paint it',
            tone: 'blue',
            role: 'store',
            why: 'Floods the whole top row.',
          },
          {
            match: 'if col0',
            note: 'paint column 0 only if it had a drop',
            tone: 'purple',
            role: 'branch',
            why: 'col0 is true because of (2, 0), so the whole left column is painted.',
          },
          {
            match: 'for i := 0; i < m',
            note: 'every tile of column 0',
            tone: 'purple',
            role: 'loop',
            why: 'Done last, after the column was no longer needed as a notepad.',
          },
          {
            match: 'mat[i][0] = 1',
            note: 'paint it',
            tone: 'purple',
            role: 'store',
            why: 'Floods column 0 — (0, 0) and (3, 0) become 1.',
          },
        ],
        cost: {
          time: 'a few passes over the floor → O(m × n)',
          space: 'two flags; notes live in row 0 and col 0 → O(1)',
        },
      },
    },
  ],
};

export default spec;
