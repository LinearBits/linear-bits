import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: matrix [[3,0,1],[5,6,3],[1,2,0]], query (row1, col1, row2, col2) = (1, 1, 2, 2) → 11,
 * as in the main explainer. Row totals (one box wider, starting at 0):
 *   prefix = [[0,3,3,4],[0,5,11,14],[0,1,3,3]]
 * Query: row 1: prefix[1][3] − prefix[1][1] = 14 − 5 = 9 → sum 9
 *        row 2: prefix[2][3] − prefix[2][1] = 3 − 1 = 2  → sum 11
 */

const e = '';

const mine: SpecCell[][] = [
  [3, 0, 1],
  [5, 6, 3],
  [1, 2, 0],
];
const totals: SpecCell[][] = [
  [0, 3, 3, 4],
  [0, 5, 11, 14],
  [0, 1, 3, 3],
];
const blankTotals: SpecCell[] = [e, e, e, e];

/** The mine on the left, its row totals on the right (grid columns 3–6 = totals boxes 0–3). */
const sideBySide = (rows: SpecCell[][]): SpecCell[][] =>
  mine.map((row, r) => [...row, ...(rows[r] ?? blankTotals)]);

const pair: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '0', '1', '2', '3'],
  gaps: { cols: [2] },
};

const spec: ScribbleSpec = {
  itemId: 'imp-81-range-sum-query-2d-immutable',
  solution: {
    approachId: 'row-prefix-sums',
    label: 'Row prefix sums',
    file: 'variants/row-prefix-sums.go',
  },
  title: 'Range Sum 2D with row totals',
  kicker: 'A running total along every row of the mine, and one subtraction per row',
  steps: [
    {
      id: 'story',
      label: 'The mine',
      title: 'Gems in a rectangle',
      tone: 'teal',
      body: [
        'Your crew mapped a mine as a 3 × 3 grid. Each square holds some [[purple|gems]].',
        'All day, someone asks: “How many gems are in **this rectangle**?” The map never changes, but the questions never stop. How quick can each answer be?',
      ],
      note: 'Rows and columns are numbered from 0, like in code.',
      scene: {
        kind: 'story',
        headline: 'Gems inside any rectangle — fast?',
        props: [
          { icon: 'map', label: 'Mine map', sub: '3 × 3 squares', tone: 'teal' },
          { icon: 'gem', label: 'Gems', sub: 'a count per square', tone: 'purple' },
          { icon: 'magnifier', label: 'Questions', sub: 'gems in here?', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: a running total along each row.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Corner totals, or row totals?',
      tone: 'pink',
      body: [
        'The main way builds one table of [[blue|corner totals]]: any rectangle, however big, is then just 4 lookups.',
        'This way is simpler: keep a [[green|running total along each row]], on its own. A question costs 2 lookups **per row** it covers — quick for short rectangles, slower for tall ones.',
      ],
      note: 'Both build in one pass over the map and keep about one number per square.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to prepare the map',
        cards: [
          {
            title: 'Corner totals',
            lines: ['one table for the map', 'any rectangle: 4 boxes', 'the main way'],
            value: 'O(1) query',
            tone: 'blue',
            icon: 'map',
          },
          {
            title: 'Row totals',
            lines: ['a running total per row', '2 boxes for each row', 'of the rectangle'],
            value: 'O(H) query',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'H = how many rows the rectangle covers.',
      },
    },
    {
      id: 'running-total',
      label: 'One row’s totals',
      title: 'A running total along one row',
      tone: 'orange',
      body: [
        'Walk along one row of the mine, keeping a [[blue|running total]]: box c holds all the gems in the **first c squares**. It starts with a 0 — no squares yet.',
        'Then any stretch of that row is one subtraction: the total up to its end, minus the total before its start.',
      ],
      note: 'total[c + 1] = total[c] + the gems in square c. Each gem count sits over the box it creates.',
      scene: {
        kind: 'array',
        headline: 'Row 1 of the mine: 5, 6, 3 gems',
        rows: [
          { label: 'gems', values: [e, 5, 6, 3], showIndex: false },
          { label: 'total', values: [0, e, e, e] },
        ],
        frames: [
          {
            hint: 'The totals start with a 0: zero squares hold zero gems.',
            marks: [{ row: 1, from: 0, tone: 'teal', style: 'fill' }],
          },
          {
            hint: 'Square 0 has 5 gems: 0 + 5 = 5.',
            values: [
              [e, 5, 6, 3],
              [0, 5, e, e],
            ],
            marks: [
              { row: 0, from: 1, tone: 'purple', style: 'ring' },
              { row: 1, from: 1, tone: 'blue', style: 'fill' },
            ],
            hops: [{ row: 1, from: 0, to: 1, tone: 'blue', label: '+ 5' }],
          },
          {
            hint: 'Square 1 has 6 gems: 5 + 6 = 11.',
            values: [
              [e, 5, 6, 3],
              [0, 5, 11, e],
            ],
            marks: [
              { row: 0, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 2, tone: 'blue', style: 'fill' },
            ],
            hops: [{ row: 1, from: 1, to: 2, tone: 'blue', label: '+ 6' }],
          },
          {
            hint: 'Square 2 has 3 gems: 11 + 3 = 14, the whole row.',
            values: [
              [e, 5, 6, 3],
              [0, 5, 11, 14],
            ],
            marks: [
              { row: 0, from: 3, tone: 'purple', style: 'ring' },
              { row: 1, from: 3, tone: 'blue', style: 'fill' },
            ],
            hops: [{ row: 1, from: 2, to: 3, tone: 'blue', label: '+ 3' }],
          },
          {
            hint: 'Squares 1 to 2 of this row: total box 3 − total box 1 = 14 − 5 = 9.',
            marks: [
              { row: 0, from: 2, to: 3, tone: 'orange', style: 'fill' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'squares 1–2', value: '14 − 5 = 9', tone: 'orange' }],
            say: { text: '6 + 3 = 9 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Build every row',
      title: 'Running totals for every row',
      tone: 'green',
      body: [
        'Do the same for every row of the mine. The [[green|totals]] sit on the right, one box wider than the map.',
        'Each row only looks at **itself** — nothing from the row above, nothing to subtract twice.',
      ],
      note: 'Building touches every square once.',
      scene: {
        ...pair,
        headline: 'The mine  |  its row totals',
        cells: sideBySide([]),
        frames: [
          {
            hint: 'Left: gems per square. Right: the row totals, boxes 0 to 3, not built yet.',
            marks: [{ r: 0, c: 0, r2: 2, c2: 2, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'Row 0: 0, then 0 + 3 = 3, 3 + 0 = 3, 3 + 1 = 4.',
            values: sideBySide([totals[0]!]),
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'purple', style: 'fill' },
              { r: 0, c: 3, c2: 6, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'Row 1: 0, then 0 + 5 = 5, 5 + 6 = 11, 11 + 3 = 14.',
            values: sideBySide([totals[0]!, totals[1]!]),
            marks: [
              { r: 1, c: 0, c2: 2, tone: 'purple', style: 'fill' },
              { r: 1, c: 3, c2: 6, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'Row 2: 0, then 0 + 1 = 1, 1 + 2 = 3, 3 + 0 = 3.',
            values: sideBySide(totals),
            marks: [
              { r: 2, c: 0, c2: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 3, c2: 6, tone: 'green', style: 'fill' },
            ],
            say: { text: 'built in one pass over the mine', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'ask',
      label: 'Ask a question',
      title: 'Two lookups for every row',
      tone: 'blue',
      body: [
        'The question: rows 1 to 2, columns 1 to 2. Go down its rows one at a time. Each row adds [[green|its total up to column 2]] minus [[red|its total before column 1]].',
      ],
      note: 'Column 2 ends at totals box 3; column 1 starts after totals box 1.',
      scene: {
        ...pair,
        headline: 'Question: rows 1–2, columns 1–2',
        cells: sideBySide(totals),
        frames: [
          {
            hint: 'The question’s rectangle on the mine. sum starts at 0.',
            marks: [{ r: 1, c: 1, r2: 2, c2: 2, tone: 'orange', style: 'ring' }],
            board: [{ label: 'sum', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Row 1: totals box 3 − totals box 1 = 14 − 5 = 9 (that is 6 + 3).',
            marks: [
              { r: 1, c: 1, r2: 2, c2: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, c2: 2, tone: 'orange', style: 'fill' },
              { r: 1, c: 6, tone: 'green', style: 'ring' },
              { r: 1, c: 4, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'row 1', value: '14 − 5 = 9', tone: 'orange' },
              { label: 'sum', value: '0 + 9 = 9', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 2: totals box 3 − totals box 1 = 3 − 1 = 2 (that is 2 + 0).',
            marks: [
              { r: 1, c: 1, r2: 2, c2: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, c2: 2, tone: 'faint', style: 'done' },
              { r: 2, c: 1, c2: 2, tone: 'orange', style: 'fill' },
              { r: 2, c: 6, tone: 'green', style: 'ring' },
              { r: 2, c: 4, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'row 1', value: '9', tone: 'teal' },
              { label: 'row 2', value: '3 − 1 = 2', tone: 'orange' },
              { label: 'sum', value: '9 + 2 = 11', tone: 'pink' },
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
        'Row 1 gave [[orange|9]] and row 2 gave [[orange|2]], so the rectangle holds [[pink|11]] gems — the same as adding the four squares by hand.',
        'Two rows, two lookups each: 4 lookups for this question.',
      ],
      note: 'Answer: 11 gems.',
      scene: {
        ...pair,
        headline: 'Rows 1–2, columns 1–2 = 11 gems',
        cells: sideBySide(totals),
        frames: [
          {
            hint: '9 + 2 = 11: the four squares 6, 3, 2 and 0.',
            marks: [
              { r: 1, c: 1, r2: 2, c2: 2, tone: 'pink', style: 'fill' },
              { r: 1, c: 1, r2: 2, c2: 2, tone: 'pink', style: 'ring' },
              { r: 1, c: 4, r2: 2, tone: 'red', style: 'ring' },
              { r: 1, c: 6, r2: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'row 1', value: '14 − 5 = 9', tone: 'orange' },
              { label: 'row 2', value: '3 − 1 = 2', tone: 'orange' },
              { label: 'answer', value: '11', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Tall questions',
      title: 'Tall questions cost more',
      tone: 'purple',
      body: [
        'A question costs 2 lookups for **every row** it covers. A whole-map question on a 1000 × 1000 map needs 2,000 lookups — far fewer than a million additions, but more than the corner table’s 4.',
      ],
      note: 'Row totals shine when rectangles are short. For tall ones, corner totals win.',
      scene: {
        kind: 'growth',
        headline: 'Lookups for a whole-map question',
        rows: [
          { left: '3 × 3 map', right: '6 lookups' },
          { left: '100 × 100', right: '200 lookups' },
          { left: '1000 × 1000', right: '2,000 lookups' },
        ],
        mood: 'worried',
        footer: 'Corner totals: always 4 lookups.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'newRangeSumMatrix builds one running-total row per map row. rangeSumQueryInMatrix walks the question’s rows and adds one subtraction for each.',
      ],
      note: 'Totals box col2 + 1 holds the gems up to and including column col2; totals box col1 holds the gems before column col1.',
      scene: {
        kind: 'code',
        code: 'func newRangeSumMatrix(matrix [][]int) [][]int {\n\tprefix := make([][]int, len(matrix))\n\tfor row, values := range matrix {\n\t\tprefix[row] = make([]int, len(values)+1)\n\t\tfor column, value := range values {\n\t\t\tprefix[row][column+1] = prefix[row][column] + value\n\t\t}\n\t}\n\treturn prefix\n}\n\nfunc rangeSumQueryInMatrix(prefix [][]int, row1, col1, row2, col2 int) int {\n\tsum := 0\n\tfor row := row1; row <= row2; row++ {\n\t\tsum += prefix[row][col2+1] - prefix[row][col1]\n\t}\n\treturn sum\n}',
        notes: [
          {
            match: 'prefix := make([][]int, len(matrix))',
            note: 'one totals row per map row',
            tone: 'teal',
            role: 'setup',
            why: 'Each row keeps its own running totals — simpler to build than the reference’s 2D box sums, but a query must visit every row.',
          },
          {
            match: 'for row, values := range matrix',
            note: 'build each row’s totals',
            tone: 'teal',
            role: 'loop',
            why: 'Rows are independent here, so each is summed on its own.',
          },
          {
            match: 'prefix[row] = make([]int, len(values)+1)',
            note: 'one box wider, starting at 0',
            tone: 'teal',
            role: 'setup',
            why: 'The extra 0 in front means "nothing summed yet", so a range starting at column 0 needs no special case.',
          },
          {
            match: 'for column, value := range values',
            note: 'walk the row left to right',
            tone: 'green',
            role: 'loop',
            why: 'Each box adds one more gem to the box before it.',
          },
          {
            match: 'prefix[row][column+1] = prefix[row][column] + value',
            note: 'running total: last box + these gems',
            tone: 'green',
            role: 'store',
            why: 'Row 1 [5, 6, 3] becomes [0, 5, 11, 14].',
          },
          {
            match: 'return prefix',
            note: 'build once, keep forever',
            tone: 'teal',
            role: 'result',
            why: 'The map never changes, so the totals are built once and every query reuses them.',
          },
          {
            match: 'sum := 0',
            note: 'the rectangle’s total so far',
            tone: 'pink',
            role: 'setup',
            why: 'Row pieces are added one at a time.',
          },
          {
            match: 'for row := row1; row <= row2; row++',
            note: 'every row of the rectangle',
            tone: 'orange',
            role: 'loop',
            why: 'This is the cost: a query takes one step per row, O(rows), where the reference answers in O(1).',
          },
          {
            match: 'sum += prefix[row][col2+1] - prefix[row][col1]',
            note: 'total to the end − total before the start',
            tone: 'green',
            role: 'update',
            why: 'Row 1: 14 − 5 = 9, the gems in columns 1–2 — no adding cell by cell.',
          },
          {
            match: 'return sum',
            note: 'all the rows added: the answer',
            tone: 'pink',
            role: 'result',
            why: '9 + 2 = [[pink|11]].',
          },
        ],
        cost: {
          time: 'build O(R·C) once; each question O(H) for its H rows',
          space: 'one totals row per map row → O(R·C)',
        },
      },
    },
  ],
};

export default spec;
