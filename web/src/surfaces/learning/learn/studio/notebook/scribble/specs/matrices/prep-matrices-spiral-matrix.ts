import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: matrix = [[1,2,3,4],[5,6,7,8],[9,10,11,12]] → [1,2,3,4,8,12,11,10,9,5,6,7].
 *
 * Instrumented trace of the reference solution:
 *   lap 1 (top 0, bot 2, left 0, right 3)
 *     top row    (0,0)..(0,3) → 1 2 3 4     top → 1
 *     right col  (1,3)(2,3)   → 8 12        right → 2
 *     bottom row (2,2)..(2,0) → 11 10 9     bot → 1   (1 ≤ 2)
 *     left col   (1,0)        → 5           left → 1  (0 ≤ 2)
 *   lap 2 (top 1, bot 1, left 1, right 2)
 *     top row    (1,1)(1,2)   → 6 7         top → 2
 *     right col  rows 2..1    → nothing     right → 1
 *     bottom: top 2 > bot 1 → skipped
 *     left:   left 1 ≤ right 1 → rows 1 down to 2 = nothing, left → 2
 *   loop stops (top 2 > bot 1). 12 numbers.
 * Without the `if top <= bot` guard, lap 2 would read row 1 again from
 * column 1 to 1 and add a second 6 (13 numbers) — checked by running it.
 */

const sheet: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '3'],
  cells: [
    [1, 2, 3, 4],
    [5, 6, 7, 8],
    [9, 10, 11, 12],
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-spiral-matrix',
  title: 'How Spiral Matrix works',
  kicker: 'Tear stamps off a sheet, always from the outside edge, round and round',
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
        footer: 'Outside edge first, then one ring further in.',
      },
    },
    {
      id: 'two-ways',
      label: 'Rows or edges',
      title: 'Why not just read row by row?',
      tone: 'pink',
      body: [
        'Row by row gives 1 2 3 4 5 6 7 8… but 5 is not on the top edge. You would be tearing a stamp out of the middle of the sheet.',
        'Instead keep four [[green|edges]]: **top**, **bot**, **left**, **right**. Tear along one edge, then move that edge inward by one.',
      ],
      note: 'The four edges are just four numbers — no extra sheet needed.',
      scene: {
        kind: 'cards',
        headline: 'Rows are easy, edges are right',
        cards: [
          {
            title: 'Row by row',
            lines: ['1 2 3 4 5 6 7 8…', 'tears from the middle', 'wrong order'],
            value: '✗',
            tone: 'red',
            icon: 'book',
          },
          {
            title: 'Four edges',
            lines: ['tear one edge', 'move that edge inward', 'repeat until crossed'],
            value: '✓',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Four edges',
      title: 'One lap = top, right, bottom, left',
      tone: 'orange',
      body: [
        'The outside ring of the sheet is four edges: the [[pink|top row]], the [[blue|right column]], the [[orange|bottom row]] and the [[teal|left column]].',
        'Each edge starts where the last one stopped, so no corner stamp is torn twice. What is left — [[purple|6 7]] — is lap 2.',
      ],
      note: 'top = 0, bot = 2, left = 0, right = 3 at the start.',
      scene: {
        ...sheet,
        headline: 'The outer ring in four pieces',
        frames: [
          {
            hint: 'Top 1–4 (pink), right 8 12 (blue), bottom 11–9 (orange), left 5 (teal). 6 7 are left.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'pink', style: 'fill' },
              { r: 1, c: 3, r2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 0, c2: 2, tone: 'orange', style: 'fill' },
              { r: 1, c: 0, tone: 'teal', style: 'fill' },
              { r: 1, c: 1, c2: 2, tone: 'purple', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 3],
                [2, 3],
                [2, 0],
                [1, 0],
              ],
              tone: 'purple',
            },
          },
        ],
      },
    },
    {
      id: 'lap-one',
      label: 'Lap 1',
      title: 'Lap 1: the outside ring',
      tone: 'green',
      body: [
        'Watch the four edge numbers. Each side tears its stamps, then its edge moves one step inward.',
      ],
      note: 'A ticked stamp is already in the album.',
      scene: {
        ...sheet,
        headline: 'Tear an edge, move it in',
        frames: [
          {
            hint: 'Start: rows 0 to 2 and columns 0 to 3 are still on the sheet.',
            marks: [{ r: 0, c: 0, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'top/bot', value: '0 / 2' },
              { label: 'left/right', value: '0 / 3' },
              { label: 'total', value: '0 torn' },
            ],
          },
          {
            hint: 'Top row, left to right: 1 2 3 4. Then top moves down to 1.',
            marks: [{ r: 0, c: 0, c2: 3, tone: 'pink', style: 'fill' }],
            path: {
              cells: [
                [0, 0],
                [0, 3],
              ],
              tone: 'pink',
            },
            board: [
              { label: 'top/bot', value: '1 / 2', tone: 'pink' },
              { label: 'left/right', value: '0 / 3' },
              { label: 'adds', value: '1 2 3 4' },
              { label: 'total', value: '4' },
            ],
          },
          {
            hint: 'Right column, rows 1 to 2: 8 12. Then right moves left to 2.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'done' },
              { r: 1, c: 3, r2: 2, tone: 'blue', style: 'fill' },
            ],
            path: {
              cells: [
                [1, 3],
                [2, 3],
              ],
              tone: 'blue',
            },
            board: [
              { label: 'top/bot', value: '1 / 2' },
              { label: 'left/right', value: '0 / 2', tone: 'blue' },
              { label: 'adds', value: '8 12' },
              { label: 'total', value: '6' },
            ],
          },
          {
            hint: 'top 1 ≤ bot 2, so tear the bottom row right to left: 11 10 9. bot moves up to 1.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'done' },
              { r: 1, c: 3, r2: 2, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 2, tone: 'orange', style: 'fill' },
            ],
            path: {
              cells: [
                [2, 2],
                [2, 0],
              ],
              tone: 'orange',
            },
            board: [
              { label: 'top/bot', value: '1 / 1', tone: 'orange' },
              { label: 'left/right', value: '0 / 2' },
              { label: 'adds', value: '11 10 9' },
              { label: 'total', value: '9' },
            ],
          },
          {
            hint: 'left 0 ≤ right 2, so tear the left column upward: just 5. left moves to 1.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'done' },
              { r: 1, c: 3, r2: 2, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 2, tone: 'green', style: 'done' },
              { r: 1, c: 0, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'top/bot', value: '1 / 1' },
              { label: 'left/right', value: '1 / 2', tone: 'teal' },
              { label: 'adds', value: '5' },
              { label: 'total', value: '10' },
            ],
            say: { text: 'outside ring done: 10 stamps, 6 7 left', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'lap-two',
      label: 'Lap 2',
      title: 'Lap 2: a thin strip',
      tone: 'purple',
      body: [
        'Only row 1, columns 1 to 2 are left: a strip one stamp tall. The top edge tears it all at once.',
        'Then the edges have **crossed**: top is 2 but bot is 1. The `if top <= bot` check sees that and skips the bottom side.',
      ],
      note: 'The left side still runs (1 ≤ 1), but its loop covers rows 1 down to 2 — none.',
      scene: {
        ...sheet,
        headline: 'Lap 2: top and bottom are the same row',
        frames: [
          {
            hint: 'Lap 2: top 1 ≤ bot 1 and left 1 ≤ right 2, so go round again.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'done' },
              { r: 1, c: 3, r2: 2, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 2, tone: 'green', style: 'done' },
              { r: 1, c: 0, tone: 'green', style: 'done' },
              { r: 1, c: 1, c2: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'top/bot', value: '1 / 1' },
              { label: 'left/right', value: '1 / 2' },
              { label: 'total', value: '10' },
            ],
          },
          {
            hint: 'Top row, columns 1 to 2: 6 7. top moves down to 2.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'done' },
              { r: 1, c: 3, r2: 2, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 2, tone: 'green', style: 'done' },
              { r: 1, c: 0, tone: 'green', style: 'done' },
              { r: 1, c: 1, c2: 2, tone: 'pink', style: 'fill' },
            ],
            path: {
              cells: [
                [1, 1],
                [1, 2],
              ],
              tone: 'pink',
            },
            board: [
              { label: 'top/bot', value: '2 / 1', tone: 'pink' },
              { label: 'left/right', value: '1 / 2' },
              { label: 'adds', value: '6 7' },
              { label: 'total', value: '12' },
            ],
          },
          {
            hint: 'Right column, rows 2 to 1: nothing. right moves to 1. top 2 > bot 1: skip the bottom.',
            marks: [{ r: 0, c: 0, r2: 2, c2: 3, tone: 'green', style: 'done' }],
            board: [
              { label: 'top/bot', value: '2 / 1', tone: 'red' },
              { label: 'left/right', value: '1 / 1', tone: 'blue' },
              { label: 'total', value: '12' },
            ],
          },
          {
            hint: 'left 1 ≤ right 1, but rows 1 down to 2 is empty. left moves to 2. The loop stops.',
            marks: [{ r: 0, c: 0, r2: 2, c2: 3, tone: 'green', style: 'done' }],
            board: [
              { label: 'top/bot', value: '2 / 1' },
              { label: 'left/right', value: '2 / 1', tone: 'teal' },
              { label: 'total', value: '12' },
            ],
            say: { text: 'edges crossed: every stamp torn once', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'guard',
      label: 'Why the if?',
      title: 'Without the check, 6 comes off twice',
      tone: 'red',
      body: [
        'Pretend the bottom side had no `if`. In lap 2, bot is still 1 — the very row we just tore — so it would walk row 1 from column 1 back to column 1 and add [[red|6]] a second time.',
        'Running the code without the checks gives 13 numbers, not 12. The `if` stops a one-row strip from being read twice.',
      ],
      note: 'The left side has the same kind of check, for a one-column strip.',
      scene: {
        ...sheet,
        headline: 'A strip one row tall',
        frames: [
          {
            hint: 'After 6 7, top = 2 and bot = 1. Reading “bottom row” 1 would grab 6 again.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'done' },
              { r: 1, c: 3, r2: 2, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 2, tone: 'green', style: 'done' },
              { r: 1, c: 0, tone: 'green', style: 'done' },
              { r: 1, c: 1, c2: 2, tone: 'green', style: 'done' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'top/bot', value: '2 / 1', tone: 'red' },
              { label: 'no if', value: '13 numbers', tone: 'red' },
              { label: 'with if', value: '12 numbers', tone: 'green' },
            ],
            say: { text: 'top > bot means the rows are used up', tone: 'red' },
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
        'The stamps in the order they came off: [[pink|1 2 3 4]] [[blue|8 12]] [[orange|11 10 9]] [[teal|5]] and then lap 2’s top edge [[purple|6 7]].',
      ],
      note: 'Answer: [1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7].',
      scene: {
        kind: 'array',
        headline: 'The spiral, laid out flat',
        rows: [{ label: 'res', values: [1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7] }],
        frames: [
          {
            hint: 'Lap 1: top, right, bottom, left. Lap 2: just its top edge.',
            marks: [
              { from: 0, to: 3, tone: 'pink', style: 'fill' },
              { from: 4, to: 5, tone: 'blue', style: 'fill' },
              { from: 6, to: 8, tone: 'orange', style: 'fill' },
              { from: 9, tone: 'teal', style: 'fill' },
              { from: 10, to: 11, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'stamps', value: '12 of 12', tone: 'green' }],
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
        'Four numbers are the edges. Each lap is four short loops, and after each loop its edge moves inward. Two `if`s skip a side once the edges have crossed.',
      ],
      note: 'Every stamp is added exactly once.',
      scene: {
        kind: 'code',
        code: 'func spiralOrder(matrix [][]int) []int {\n\tvar res []int\n\ttop, bot, left, right := 0, len(matrix)-1, 0, len(matrix[0])-1\n\tfor top <= bot && left <= right {\n\t\tfor c := left; c <= right; c++ {\n\t\t\tres = append(res, matrix[top][c])\n\t\t}\n\t\ttop++\n\t\tfor r := top; r <= bot; r++ {\n\t\t\tres = append(res, matrix[r][right])\n\t\t}\n\t\tright--\n\t\tif top <= bot {\n\t\t\tfor c := right; c >= left; c-- {\n\t\t\t\tres = append(res, matrix[bot][c])\n\t\t\t}\n\t\t\tbot--\n\t\t}\n\t\tif left <= right {\n\t\t\tfor r := bot; r >= top; r-- {\n\t\t\t\tres = append(res, matrix[r][left])\n\t\t\t}\n\t\t\tleft++\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'var res []int',
            note: 'the album: stamps in tear order',
            tone: 'green',
            role: 'setup',
            why: 'Stamps are added in the exact order they come off.',
          },
          {
            match: 'top, bot, left, right :=',
            note: 'the four edges of the sheet',
            tone: 'purple',
            role: 'setup',
            why: 'Four numbers say what is still on the sheet, so no "torn" marks are needed.',
          },
          {
            match: 'for top <= bot && left <= right',
            note: 'edges not crossed: another lap',
            tone: 'purple',
            role: 'loop',
            why: 'Lap 2 still runs for the strip 6 7; after it top (2) passes bot (1).',
          },
          {
            match: 'for c := left; c <= right; c++',
            note: 'tear along the top edge',
            tone: 'pink',
            role: 'loop',
            why: 'Lap 1 tears 1 2 3 4; lap 2 tears 6 7.',
          },
          {
            match: 'res = append(res, matrix[top][c])',
            note: 'top row, left → right',
            tone: 'pink',
            role: 'push',
            why: 'The whole top row comes off, corners included.',
          },
          {
            match: 'top++',
            note: 'top edge moves down',
            tone: 'pink',
            role: 'move',
            why: 'So the right side starts below the corner 4.',
          },
          {
            match: 'for r := top; r <= bot; r++',
            note: 'tear down the right edge',
            tone: 'blue',
            role: 'loop',
            why: 'Lap 1 tears 8 12; in lap 2 there are no rows left, so nothing.',
          },
          {
            match: 'res = append(res, matrix[r][right])',
            note: 'right column, top → bottom',
            tone: 'blue',
            role: 'push',
            why: "Reads down the right edge's column.",
          },
          {
            match: 'right--',
            note: 'right edge moves left',
            tone: 'blue',
            role: 'move',
            why: 'The corner 12 now belongs to no other side.',
          },
          {
            match: 'if top <= bot',
            note: 'rows left? else skip (no second 6)',
            tone: 'red',
            role: 'guard',
            why: 'Without it, lap 2 would read row 1 again and add a second 6 — 13 stamps, not 12.',
          },
          {
            match: 'for c := right; c >= left; c--',
            note: 'tear along the bottom edge',
            tone: 'orange',
            role: 'loop',
            why: 'Lap 1 tears 11 10 9.',
          },
          {
            match: 'res = append(res, matrix[bot][c])',
            note: 'bottom row, right → left',
            tone: 'orange',
            role: 'push',
            why: 'Read backwards to keep going clockwise.',
          },
          {
            match: 'bot--',
            note: 'bottom edge moves up',
            tone: 'orange',
            role: 'move',
            why: 'So the left side stops above the corner 9.',
          },
          {
            match: 'if left <= right',
            note: 'columns left? else skip',
            tone: 'red',
            role: 'guard',
            why: 'Stops a one-column strip from being read twice on the way up.',
          },
          {
            match: 'for r := bot; r >= top; r--',
            note: 'tear up the left edge',
            tone: 'teal',
            role: 'loop',
            why: 'Lap 1 tears just 5; in lap 2 rows 1 down to 2 is empty.',
          },
          {
            match: 'res = append(res, matrix[r][left])',
            note: 'left column, bottom → top',
            tone: 'teal',
            role: 'push',
            why: 'Read upwards to close the ring.',
          },
          {
            match: 'left++',
            note: 'left edge moves right',
            tone: 'teal',
            role: 'move',
            why: 'The next lap starts one ring further in.',
          },
          {
            match: 'return res',
            note: '1 2 3 4 8 12 11 10 9 5 6 7',
            tone: 'green',
            role: 'result',
            why: 'All 12 stamps, each torn exactly once.',
          },
        ],
        cost: {
          time: 'every stamp is added once → O(m × n)',
          space: 'four edge numbers, plus the m × n answer list',
        },
      },
    },
  ],
};

export default spec;
