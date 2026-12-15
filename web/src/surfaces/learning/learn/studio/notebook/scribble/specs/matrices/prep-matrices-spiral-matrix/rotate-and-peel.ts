import type { GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: matrix = [[1,2,3,4],[5,6,7,8],[9,10,11,12]] → [1,2,3,4,8,12,11,10,9,5,6,7].
 *
 * Instrumented trace of variants/rotate-and-peel.go (the sheet at the start of each round):
 *   round 1  [1 2 3 4 / 5 6 7 8 / 9 10 11 12]  peel 1 2 3 4   rest 2×4 → turn → [8 12 / 7 11 / 6 10 / 5 9]
 *   round 2  [8 12 / 7 11 / 6 10 / 5 9]        peel 8 12      rest 3×2 → turn → [11 10 9 / 7 6 5]
 *   round 3  [11 10 9 / 7 6 5]                 peel 11 10 9   rest 1×3 → turn → [5 / 6 / 7]
 *   round 4  [5 / 6 / 7]                       peel 5         rest 2×1 → turn → [6 7]
 *   round 5  [6 7]                             peel 6 7       nothing left: no turn, the loop stops.
 * The four turns copy 8 + 6 + 3 + 2 = 19 stamps (on top of the first copy of all 12).
 * Turn copies for bigger sheets (same loop, sizes only): 10×10 → 615, 100×100 → 661,650,
 * 1000×1000 → 666,166,500.
 */

const sheet = (cells: number[][]): Pick<GridScene, 'kind' | 'cells'> => ({ kind: 'grid', cells });

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-spiral-matrix',
  solution: {
    approachId: 'rotate-and-peel',
    label: 'Rotate and peel rows',
    file: 'variants/rotate-and-peel.go',
  },
  title: 'Spiral Matrix by tear and turn',
  kicker: 'Tear off the top row, turn the sheet a quarter left, and tear again',
  steps: [
    {
      id: 'story',
      label: 'The stamp sheet',
      title: 'Tear the stamps in a spiral',
      tone: 'teal',
      body: [
        'A sheet of 12 stamps has 3 rows and 4 columns, numbered 1 to 12. You may only tear off a stamp that is on the **outside edge**.',
        'Start at the top-left and go clockwise: [[pink|right]], [[blue|down]], [[orange|left]], [[teal|up]] — and keep circling inward. In what order do the stamps come off?',
      ],
      note: 'The sheet is wider than it is tall, so the middle is a strip, not a single stamp.',
      scene: {
        kind: 'story',
        headline: 'Which order do the stamps come off?',
        props: [
          {
            icon: 'ticket',
            label: 'Stamp sheet',
            sub: '3 rows × 4 cols',
            tone: 'orange',
            badge: '12',
          },
          { icon: 'person', label: 'You', sub: 'tear clockwise', tone: 'teal' },
          { icon: 'envelope', label: 'The album', sub: 'stamps in order', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: tear the top row, then turn the sheet.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Move the edges, or turn the sheet?',
      tone: 'pink',
      body: [
        'The main way keeps the sheet still and four edge numbers — top, bot, left, right. It tears along one edge, then moves that edge inward.',
        'This way only ever tears the [[pink|top row]]. Then it [[blue|turns what is left a quarter to the left]], so the next side of the spiral is on top. Easy to say, but every turn copies all the stamps that are left.',
      ],
      note: 'Same sheet, same album order — only the way of reaching each side changes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to reach every side',
        cards: [
          {
            title: 'Four edges',
            lines: ['four edge numbers', 'tear one, move it in', 'the main way'],
            value: 'O(R·C)',
            tone: 'blue',
            icon: 'ticket',
          },
          {
            title: 'Tear and turn',
            lines: ['tear the top row', 'turn the rest left', 'repeat until empty'],
            value: 'O(R·C·min)',
            tone: 'green',
            icon: 'roller',
            wins: true,
          },
        ],
        footer: 'min means the shorter side: each turn copies what is left.',
      },
    },
    {
      id: 'round-one',
      label: 'Round 1',
      title: 'Tear the top row, turn the rest',
      tone: 'orange',
      body: [
        'The top row is easy: it reads left to right, just as the spiral wants. The trouble is the next side, the [[blue|right column]], which runs downward.',
        'The trick: turn what is left a quarter to the **left** (counterclockwise). The right column swings up and becomes the new top row, still in the right order: 8 then 12.',
      ],
      note: 'A ticked stamp is already in the album.',
      scene: {
        ...sheet([
          [1, 2, 3, 4],
          [5, 6, 7, 8],
          [9, 10, 11, 12],
        ]),
        headline: 'Round 1: the full sheet, 3 × 4',
        frames: [
          {
            hint: 'The sheet is 3 rows × 4 columns. Its top row, 1 2 3 4, is the side we tear.',
            marks: [{ r: 0, c: 0, c2: 3, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'sheet', value: '3 × 4' },
              { label: 'album', value: 'empty' },
            ],
          },
          {
            hint: 'Tear the whole top row into the album, left to right: 1 2 3 4.',
            marks: [{ r: 0, c: 0, c2: 3, tone: 'pink', style: 'fill' }],
            path: {
              cells: [
                [0, 0],
                [0, 3],
              ],
              tone: 'pink',
            },
            board: [
              { label: 'adds', value: '1 2 3 4', tone: 'pink' },
              { label: 'album', value: '4 stamps' },
              { label: 'rest', value: '2 × 4' },
            ],
          },
          {
            hint: 'Turn the rest a quarter left: its right column, 8 then 12, swings up to the top.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'done' },
              { r: 1, c: 3, r2: 2, tone: 'blue', style: 'ring' },
            ],
            path: {
              cells: [
                [1, 3],
                [2, 3],
              ],
              tone: 'blue',
            },
            board: [
              { label: 'turn', value: '2 × 4 → 4 × 2', tone: 'blue' },
              { label: 'album', value: '4 stamps' },
            ],
            say: { text: 'after the turn, 8 12 is the new top row', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'round-two',
      label: 'Round 2',
      title: 'Round 2: the right column is on top',
      tone: 'blue',
      body: [
        'After the turn the sheet stands 4 rows tall and 2 columns wide. Its top row is [[blue|8 12]] — the old right column, read top to bottom.',
        'Tear it, then turn again. This time the old **bottom row** comes up, and it reads right to left: 11 10 9.',
      ],
      note: 'This turn copies every stamp that is left: 6 of them.',
      scene: {
        ...sheet([
          [8, 12],
          [7, 11],
          [6, 10],
          [5, 9],
        ]),
        headline: 'Round 2: the turned sheet, 4 × 2',
        frames: [
          {
            hint: 'The turned sheet: 4 rows × 2 columns. Its top row is 8 12.',
            marks: [{ r: 0, c: 0, c2: 1, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'sheet', value: '4 × 2' },
              { label: 'album', value: '4 stamps' },
            ],
          },
          {
            hint: 'Tear the top row: 8 12. The album now holds 6 stamps.',
            marks: [{ r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
              ],
              tone: 'blue',
            },
            board: [
              { label: 'adds', value: '8 12', tone: 'blue' },
              { label: 'album', value: '6 stamps' },
              { label: 'rest', value: '3 × 2' },
            ],
          },
          {
            hint: 'Turn the rest left: its right column, 11 10 9, comes up as the new top row.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'green', style: 'done' },
              { r: 1, c: 1, r2: 3, tone: 'orange', style: 'ring' },
            ],
            path: {
              cells: [
                [1, 1],
                [3, 1],
              ],
              tone: 'orange',
            },
            board: [
              { label: 'turn', value: '3 × 2 → 2 × 3', tone: 'orange' },
              { label: 'album', value: '6 stamps' },
            ],
            say: { text: 'the old bottom row, now facing the spiral’s way', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'round-three',
      label: 'Round 3',
      title: 'Round 3: the bottom row, backwards',
      tone: 'orange',
      body: [
        'Now the sheet is 2 rows × 3 columns, and its top row is [[orange|11 10 9]]: the bottom edge of the first sheet, read right to left.',
        'After tearing it, only one row is left: 7 6 5. Turning a single row stands it up as a column, with its right end, 5, on top.',
      ],
      note: 'This turn copies the 3 stamps that are left.',
      scene: {
        ...sheet([
          [11, 10, 9],
          [7, 6, 5],
        ]),
        headline: 'Round 3: the turned sheet, 2 × 3',
        frames: [
          {
            hint: 'The turned sheet: 2 rows × 3 columns. Its top row is 11 10 9.',
            marks: [{ r: 0, c: 0, c2: 2, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'sheet', value: '2 × 3' },
              { label: 'album', value: '6 stamps' },
            ],
          },
          {
            hint: 'Tear the top row: 11 10 9. The album now holds 9 stamps.',
            marks: [{ r: 0, c: 0, c2: 2, tone: 'orange', style: 'fill' }],
            path: {
              cells: [
                [0, 0],
                [0, 2],
              ],
              tone: 'orange',
            },
            board: [
              { label: 'adds', value: '11 10 9', tone: 'orange' },
              { label: 'album', value: '9 stamps' },
              { label: 'rest', value: '1 × 3' },
            ],
          },
          {
            hint: 'Turn the rest left: the single row 7 6 5 stands up. Its right end, 5, goes on top.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'green', style: 'done' },
              { r: 1, c: 2, tone: 'teal', style: 'ring' },
            ],
            board: [
              { label: 'turn', value: '1 × 3 → 3 × 1', tone: 'teal' },
              { label: 'album', value: '9 stamps' },
            ],
            say: { text: '7 6 5 becomes a column: 5, 6, 7', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'round-four',
      label: 'Round 4',
      title: 'Round 4: a column one stamp wide',
      tone: 'teal',
      body: [
        'The sheet is now a thin column: 5, 6, 7 from top to bottom. Its top row is a single stamp, [[teal|5]] — the left edge, going up.',
        'Tear it. The two stamps left, 6 and 7, turn into one row lying down.',
      ],
      note: 'This turn copies the last 2 stamps.',
      scene: {
        ...sheet([[5], [6], [7]]),
        headline: 'Round 4: the turned sheet, 3 × 1',
        frames: [
          {
            hint: 'The turned sheet: 3 rows × 1 column. Its top row is just 5.',
            marks: [{ r: 0, c: 0, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'sheet', value: '3 × 1' },
              { label: 'album', value: '9 stamps' },
            ],
          },
          {
            hint: 'Tear the top row: just 5. The album now holds 10 stamps.',
            marks: [{ r: 0, c: 0, tone: 'teal', style: 'fill' }],
            board: [
              { label: 'adds', value: '5', tone: 'teal' },
              { label: 'album', value: '10 stamps' },
              { label: 'rest', value: '2 × 1' },
            ],
          },
          {
            hint: 'Turn the rest left: the column 6, 7 lies down as one row, 6 7.',
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'done' },
              { r: 1, c: 0, r2: 2, tone: 'purple', style: 'ring' },
            ],
            path: {
              cells: [
                [1, 0],
                [2, 0],
              ],
              tone: 'purple',
            },
            board: [
              { label: 'turn', value: '2 × 1 → 1 × 2', tone: 'purple' },
              { label: 'album', value: '10 stamps' },
            ],
          },
        ],
      },
    },
    {
      id: 'round-five',
      label: 'Round 5',
      title: 'Round 5: the last strip',
      tone: 'purple',
      body: [
        'One row is left: [[purple|6 7]], the middle strip of the first sheet. Tear it, and the sheet is empty.',
        'With no rows left there is nothing to turn, so the code skips the turn and the loop stops.',
      ],
      note: 'Every round tears exactly one top row — five rounds for this sheet.',
      scene: {
        ...sheet([[6, 7]]),
        headline: 'Round 5: the last sheet, 1 × 2',
        frames: [
          {
            hint: 'The turned sheet: 1 row × 2 columns. Its top row is 6 7.',
            marks: [{ r: 0, c: 0, c2: 1, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'sheet', value: '1 × 2' },
              { label: 'album', value: '10 stamps' },
            ],
          },
          {
            hint: 'Tear 6 7. No rows are left, so there is no turn, and the loop stops.',
            marks: [{ r: 0, c: 0, c2: 1, tone: 'purple', style: 'fill' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
              ],
              tone: 'purple',
            },
            board: [
              { label: 'adds', value: '6 7', tone: 'purple' },
              { label: 'album', value: '12 stamps', tone: 'green' },
              { label: 'rest', value: 'nothing' },
            ],
            say: { text: 'sheet empty: every stamp torn exactly once', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Open the album',
      tone: 'pink',
      body: [
        'The stamps in the order they came off: [[pink|1 2 3 4]] [[blue|8 12]] [[orange|11 10 9]] [[teal|5]] [[purple|6 7]] — one colour per round.',
        'It is the same spiral the edge way gives: each top row we tore was the next side of the spiral.',
      ],
      note: 'Answer: [1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7].',
      scene: {
        kind: 'array',
        headline: 'The spiral, laid out flat',
        rows: [{ label: 'order', values: [1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7] }],
        frames: [
          {
            hint: 'Five rounds, five top rows: 4 + 2 + 3 + 1 + 2 = 12 stamps.',
            marks: [
              { from: 0, to: 3, tone: 'pink', style: 'fill' },
              { from: 4, to: 5, tone: 'blue', style: 'fill' },
              { from: 6, to: 8, tone: 'orange', style: 'fill' },
              { from: 9, tone: 'teal', style: 'fill' },
              { from: 10, to: 11, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'stamps', value: '12 of 12', tone: 'green' },
              { label: 'rounds', value: '5' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'All that turning',
      title: 'Every turn copies the rest',
      tone: 'red',
      body: [
        'Our 3 × 4 sheet needed 4 turns, and they copied 8 + 6 + 3 + 2 = [[red|19]] stamps — more than the 12 stamps on the sheet.',
        'On a big square sheet the turns copy far more stamps than the sheet holds. The edge way copies nothing: it just moves four numbers.',
      ],
      note: 'The code also copies the whole sheet once at the start, so the matrix it was given is never changed.',
      scene: {
        kind: 'growth',
        headline: 'Stamps copied by all the turns',
        rows: [
          { left: '3 × 4', right: '19 copied' },
          { left: '10 × 10', right: '615 copied' },
          { left: '100 × 100', right: '661,650 copied' },
          { left: '1000 × 1000', right: '~666 million' },
        ],
        mood: 'worried',
        footer: 'The edge way: no copies, just four moving edges.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'remaining is the sheet still on the table. Each round appends its top row to order, drops that row, and turns the rest with rotateCounterclockwise.',
      ],
      note: 'The turn writes stamp (row, column) to (columns − 1 − column, row): the right column lands on top.',
      scene: {
        kind: 'code',
        code: 'func spiralOrder(matrix [][]int) []int {\n\tif len(matrix) == 0 || len(matrix[0]) == 0 {\n\t\treturn []int{}\n\t}\n\tremaining := make([][]int, len(matrix))\n\tfor row := range matrix {\n\t\tremaining[row] = append([]int(nil), matrix[row]...)\n\t}\n\trotateCounterclockwise := func(grid [][]int) [][]int {\n\t\trows, columns := len(grid), len(grid[0])\n\t\trotated := make([][]int, columns)\n\t\tfor row := range rotated {\n\t\t\trotated[row] = make([]int, rows)\n\t\t}\n\t\tfor row := 0; row < rows; row++ {\n\t\t\tfor column := 0; column < columns; column++ {\n\t\t\t\trotated[columns-1-column][row] = grid[row][column]\n\t\t\t}\n\t\t}\n\t\treturn rotated\n\t}\n\torder := make([]int, 0, len(matrix)*len(matrix[0]))\n\tfor len(remaining) > 0 && len(remaining[0]) > 0 {\n\t\torder = append(order, remaining[0]...)\n\t\tremaining = remaining[1:]\n\t\tif len(remaining) > 0 {\n\t\t\tremaining = rotateCounterclockwise(remaining)\n\t\t}\n\t}\n\treturn order\n}\n',
        notes: [
          {
            match: 'if len(matrix) == 0',
            note: 'no stamps: an empty album',
            tone: 'red',
            role: 'guard',
            why: 'An empty sheet has no matrix[0] to measure, so stop first.',
          },
          {
            match: 'return []int{}',
            note: 'nothing to tear',
            tone: 'red',
            role: 'result',
            why: 'An empty album is the whole answer.',
          },
          {
            match: 'remaining := make',
            note: 'room for a copy of the sheet',
            tone: 'teal',
            role: 'setup',
            why: 'We tear rows off as we go, so we work on a copy and leave the caller’s matrix alone.',
          },
          {
            match: 'for row := range matrix',
            note: 'copy row by row',
            tone: 'teal',
            role: 'loop',
            why: 'Each row must be copied on its own, or tearing would change the original.',
          },
          {
            match: 'remaining[row] = append',
            note: 'copy the sheet: we tear the copy',
            tone: 'teal',
            role: 'store',
            why: 'append onto nil makes a fresh slice holding the row’s stamps.',
          },
          {
            match: 'rotateCounterclockwise := func',
            note: 'turn a sheet a quarter left',
            tone: 'blue',
            role: 'setup',
            why: 'Turning left brings the next side of the spiral to the top, so we only ever tear the top row.',
          },
          {
            match: 'rows, columns := len(grid)',
            note: 'the sheet’s current size',
            tone: 'blue',
            role: 'setup',
            why: 'The sheet shrinks every round, so it is measured fresh on every turn.',
          },
          {
            match: 'rotated := make',
            note: 'columns become rows',
            tone: 'blue',
            role: 'setup',
            why: 'A 2 × 4 sheet turns into 4 × 2, so the new sheet has one row per old column.',
          },
          {
            match: 'for row := range rotated',
            note: 'make each new row',
            tone: 'blue',
            role: 'loop',
            why: 'Go needs each row of the new grid made before it can be filled.',
          },
          {
            match: 'rotated[row] = make',
            note: 'one slot per old row',
            tone: 'blue',
            role: 'setup',
            why: 'Old rows become new columns.',
          },
          {
            match: 'for row := 0',
            note: 'every stamp, row by row…',
            tone: 'blue',
            role: 'loop',
            why: 'Every stamp is moved on each turn, which is the cost of this method.',
          },
          {
            match: 'for column := 0',
            note: '…left to right',
            tone: 'blue',
            role: 'loop',
            why: 'Together the loops copy the whole remaining sheet.',
          },
          {
            match: 'rotated[columns-1-column][row]',
            note: 'every stamp moves: right column → top',
            tone: 'blue',
            role: 'store',
            why: 'The last column lands on top, so 8 12 is next to tear after round 1.',
          },
          {
            match: 'return rotated',
            note: 'the turned sheet',
            tone: 'blue',
            role: 'result',
            why: 'A new sheet is handed back; the turns copy 19 stamps on this example.',
          },
          {
            match: 'order := make',
            note: 'the album, empty for now',
            tone: 'pink',
            role: 'setup',
            why: 'Room for all 12 stamps is reserved up front.',
          },
          {
            match: 'for len(remaining) > 0',
            note: 'stamps left? another round',
            tone: 'purple',
            role: 'loop',
            why: 'Each round tears one side; the sheet ends empty after 5 rounds.',
          },
          {
            match: 'order = append(order, remaining[0]...)',
            note: 'tear the top row into the album',
            tone: 'pink',
            role: 'push',
            why: 'The top row is always the next side of the spiral, read left to right.',
          },
          {
            match: 'remaining = remaining[1:]',
            note: 'drop that row from the sheet',
            tone: 'pink',
            role: 'pop',
            why: 'The torn row is gone, leaving a smaller sheet to turn.',
          },
          {
            match: 'if len(remaining) > 0',
            note: 'rows left? then turn',
            tone: 'orange',
            role: 'guard',
            why: 'Turning an empty sheet would read grid[0], which does not exist.',
          },
          {
            match: 'remaining = rotateCounterclockwise',
            note: 'the next side is now on top',
            tone: 'orange',
            role: 'recurse',
            why: 'After the turn, the right side of the old sheet is the new top row.',
          },
          {
            match: 'return order',
            note: 'the album, in spiral order',
            tone: 'green',
            role: 'result',
            why: 'Tearing and turning gives 1 2 3 4 8 12 11 10 9 5 6 7 with no boundary bookkeeping.',
          },
        ],
        cost: {
          time: 'many turns, each copying the rest → O(R·C·min(R, C))',
          space: 'the copied sheet and the album → O(R·C)',
        },
      },
    },
  ],
};

export default spec;
