import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: matrix [[3,0,1],[5,6,3],[1,2,0]], query (row1, col1, row2, col2) = (1, 1, 2, 2) → 11.
 * prefix = [[0,0,0,0],[0,3,3,4],[0,8,14,18],[0,9,17,21]]
 */

const empty = '';

const mine = [
  [3, 0, 1],
  [5, 6, 3],
  [1, 2, 0],
];

type Labels = Pick<GridScene, 'rowLabels' | 'colLabels'>;

/* Map squares are numbered 0–2; the totals table, one bigger, 0–3. */
const mapLabels: Labels = { rowLabels: ['0', '1', '2'], colLabels: ['0', '1', '2'] };
const totalsLabels: Labels = {
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3'],
};

const prefix = [
  [0, 0, 0, 0],
  [0, 3, 3, 4],
  [0, 8, 14, 18],
  [0, 9, 17, 21],
];

const spec: ScribbleSpec = {
  itemId: 'imp-81-range-sum-query-2d-immutable',
  title: 'How Range Sum Query 2D works',
  kicker: 'A mine map full of gems, and a crew that never stops asking',
  steps: [
    {
      id: 'story',
      label: 'The mine',
      title: 'Gems in a rectangle',
      tone: 'teal',
      body: [
        'Your crew mapped a mine as a 3 × 3 grid. Each square holds some [[purple|gems]].',
        'All day, someone asks: “How many gems are in **this rectangle**?” The map never changes, but the questions never stop. Can every answer be instant?',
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
        footer: 'Same map, thousands of questions.',
      },
    },
    {
      id: 'question',
      label: 'One question',
      title: 'One question, done by hand',
      tone: 'orange',
      body: [
        'Here is the map. Someone asks for the rectangle from row 1, column 1 to row 2, column 2.',
        'By hand: 6 + 3 + 2 + 0 = [[orange|11]] gems. Easy — but we touched every square inside it.',
      ],
      note: 'A whole-map question would touch every square of the map.',
      scene: {
        kind: 'grid',
        headline: 'Gems per square',
        ...mapLabels,
        cells: mine,
        frames: [
          {
            hint: 'The mine: each number is the gems in that square.',
          },
          {
            hint: 'Question: rows 1–2, columns 1–2. Add the four squares: 6 + 3 + 2 + 0 = 11.',
            marks: [
              { r: 1, c: 1, r2: 2, c2: 2, tone: 'orange', style: 'fill' },
              { r: 1, c: 1, r2: 2, c2: 2, tone: 'orange', style: 'ring' },
            ],
            say: { text: '6 + 3 + 2 + 0 = 11 gems', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Add or look up?',
      title: 'Add it up every time?',
      tone: 'pink',
      body: [
        'Adding up the squares works for one question. But with a big map and thousands of questions, the same squares get added again and again.',
        'Instead, do the adding **once**, in a table of running totals. Then each question needs just [[green|4 numbers]].',
      ],
      note: 'Build once, answer instantly — forever.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to answer',
        cards: [
          {
            title: 'Add every time',
            lines: ['add each square', 'in the rectangle', 'for every question'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Totals table',
            lines: ['build it once', 'then 4 numbers', 'per question'],
            value: 'instant',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Adds pile up',
      title: 'The adding piles up',
      tone: 'pink',
      body: [
        'Picture a 1000 × 1000 map, with every question asking about the whole thing. That is a million additions **per question**.',
      ],
      note: 'With the totals table, 10,000 questions cost just 40,000 lookups.',
      scene: {
        kind: 'growth',
        headline: 'Adding by hand on a 1000 × 1000 map',
        rows: [
          { left: '1 question', right: '1,000,000 adds' },
          { left: '100 questions', right: '100,000,000 adds' },
          { left: '10k questions', right: '10 billion adds' },
        ],
      },
    },
    {
      id: 'corner-totals',
      label: 'Corner totals',
      title: 'Totals from the top-left corner',
      tone: 'blue',
      body: [
        'Build a totals table that is one row and one column bigger than the map. Box (r, c) holds all the gems in the **first r rows** and **first c columns** of the map.',
        'So box (2, 2) is the top-left 2 × 2 block of the map: 3 + 0 + 5 + 6 = [[blue|14]].',
      ],
      note: 'The extra top row and left column are 0: zero rows or zero columns hold no gems.',
      scene: {
        kind: 'grid',
        headline: 'The first 2 rows and 2 columns',
        ...mapLabels,
        cells: mine,
        frames: [
          {
            hint: 'The top-left 2 × 2 block holds 3 + 0 + 5 + 6 = 14 gems → totals box (2, 2).',
            marks: [{ r: 0, c: 0, r2: 1, c2: 1, tone: 'blue', style: 'fill' }],
            say: { text: 'totals box (2, 2) = 14', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Build the table',
      title: 'Build the totals, box by box',
      tone: 'green',
      body: [
        'Row by row, each new box = its own square’s gems + the total [[blue|above]] + the total on the [[green|left]] − the [[orange|up-left]] total.',
        'Why subtract? The up-left block is inside **both** the above and the left totals, so it got counted twice.',
      ],
      note: 'box = gems + above + left − up-left',
      scene: {
        kind: 'grid',
        headline: 'Totals table (one bigger than the map)',
        ...totalsLabels,
        cells: [
          [0, 0, 0, 0],
          [0, empty, empty, empty],
          [0, empty, empty, empty],
          [0, empty, empty, empty],
        ],
        frames: [
          {
            hint: 'The extra top row and left column are all 0.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'teal', style: 'fill' },
              { r: 1, c: 0, r2: 3, tone: 'teal', style: 'fill' },
            ],
          },
          {
            hint: 'Map square (0, 0) has 3 gems: 3 + 0 + 0 − 0 = 3.',
            values: [
              [0, 0, 0, 0],
              [0, 3, empty, empty],
              [0, empty, empty, empty],
              [0, empty, empty, empty],
            ],
            marks: [{ r: 1, c: 1, tone: 'yellow', style: 'fill' }],
          },
          {
            hint: 'Map square (0, 1) has 0 gems: 0 + 0 above + 3 left − 0 = 3.',
            values: [
              [0, 0, 0, 0],
              [0, 3, 3, empty],
              [0, empty, empty, empty],
              [0, empty, empty, empty],
            ],
            marks: [{ r: 1, c: 2, tone: 'yellow', style: 'fill' }],
            arrows: [{ from: [1, 1], to: [1, 2], tone: 'green' }],
          },
          {
            hint: 'Map square (0, 2) has 1 gem: 1 + 0 above + 3 left − 0 = 4.',
            values: [
              [0, 0, 0, 0],
              [0, 3, 3, 4],
              [0, empty, empty, empty],
              [0, empty, empty, empty],
            ],
            marks: [{ r: 1, c: 3, tone: 'yellow', style: 'fill' }],
            arrows: [{ from: [1, 2], to: [1, 3], tone: 'green' }],
          },
          {
            hint: 'Map square (1, 0) has 5 gems: 5 + 3 above + 0 left − 0 = 8.',
            values: [
              [0, 0, 0, 0],
              [0, 3, 3, 4],
              [0, 8, empty, empty],
              [0, empty, empty, empty],
            ],
            marks: [{ r: 2, c: 1, tone: 'yellow', style: 'fill' }],
            arrows: [{ from: [1, 1], to: [2, 1], tone: 'blue' }],
          },
          {
            hint: 'Map square (1, 1) has 6 gems: 6 + 3 above + 8 left − 3 up-left = 14.',
            values: [
              [0, 0, 0, 0],
              [0, 3, 3, 4],
              [0, 8, 14, empty],
              [0, empty, empty, empty],
            ],
            marks: [
              { r: 2, c: 2, tone: 'yellow', style: 'fill' },
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
            ],
            arrows: [
              { from: [1, 2], to: [2, 2], tone: 'blue' },
              { from: [2, 1], to: [2, 2], tone: 'green' },
            ],
          },
          {
            hint: 'Map square (1, 2) has 3 gems: 3 + 4 above + 14 left − 3 up-left = 18.',
            values: [
              [0, 0, 0, 0],
              [0, 3, 3, 4],
              [0, 8, 14, 18],
              [0, empty, empty, empty],
            ],
            marks: [
              { r: 2, c: 3, tone: 'yellow', style: 'fill' },
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
            ],
            arrows: [
              { from: [1, 3], to: [2, 3], tone: 'blue' },
              { from: [2, 2], to: [2, 3], tone: 'green' },
            ],
          },
          {
            hint: 'Map square (2, 0) has 1 gem: 1 + 8 above + 0 left − 0 = 9.',
            values: [
              [0, 0, 0, 0],
              [0, 3, 3, 4],
              [0, 8, 14, 18],
              [0, 9, empty, empty],
            ],
            marks: [{ r: 3, c: 1, tone: 'yellow', style: 'fill' }],
            arrows: [{ from: [2, 1], to: [3, 1], tone: 'blue' }],
          },
          {
            hint: 'Map square (2, 1) has 2 gems: 2 + 14 above + 9 left − 8 up-left = 17.',
            values: [
              [0, 0, 0, 0],
              [0, 3, 3, 4],
              [0, 8, 14, 18],
              [0, 9, 17, empty],
            ],
            marks: [
              { r: 3, c: 2, tone: 'yellow', style: 'fill' },
              { r: 2, c: 1, tone: 'orange', style: 'ring' },
            ],
            arrows: [
              { from: [2, 2], to: [3, 2], tone: 'blue' },
              { from: [3, 1], to: [3, 2], tone: 'green' },
            ],
          },
          {
            hint: 'Map square (2, 2) has 0 gems: 0 + 18 above + 17 left − 14 up-left = 21.',
            values: prefix,
            marks: [
              { r: 3, c: 3, tone: 'yellow', style: 'fill' },
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
            ],
            arrows: [
              { from: [2, 3], to: [3, 3], tone: 'blue' },
              { from: [3, 2], to: [3, 3], tone: 'green' },
            ],
            say: { text: 'the whole mine holds 21 gems', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cut-out',
      label: 'Cut it out',
      title: 'Big block, minus two strips',
      tone: 'orange',
      body: [
        'Now any question is a cut-out. Start with the corner block that ends at the rectangle’s bottom-right, take away the [[red|strip above]] and the [[red|strip to the left]].',
        'The top-left corner was taken away **twice**, so add it [[green|back once]].',
      ],
      note: 'answer = big − top strip − left strip + corner',
      scene: {
        kind: 'grid',
        headline: 'Question: rows 1–2, columns 1–2',
        ...mapLabels,
        cells: mine,
        frames: [
          {
            hint: 'Big block: everything up to row 2, column 2 = 21 gems (totals box (3, 3)).',
            marks: [{ r: 0, c: 0, r2: 2, c2: 2, tone: 'blue', style: 'fill' }],
            board: [{ label: 'so far', value: '21', tone: 'blue' }],
          },
          {
            hint: 'Take away the strip above (row 0) = 4 gems (box (1, 3)): 21 − 4 = 17.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 2, tone: 'blue', style: 'fill' },
              { r: 0, c: 0, c2: 2, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'so far', value: '21 − 4 = 17', tone: 'blue' }],
          },
          {
            hint: 'Take away the strip to the left (column 0) = 9 gems (box (3, 1)): 17 − 9 = 8.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 2, tone: 'blue', style: 'fill' },
              { r: 0, c: 0, c2: 2, tone: 'red', style: 'cross' },
              { r: 1, c: 0, r2: 2, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'so far', value: '17 − 9 = 8', tone: 'blue' }],
          },
          {
            hint: 'Square (0, 0) was in both strips — taken away twice. Add its 3 back: 8 + 3 = 11.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 2, tone: 'blue', style: 'fill' },
              { r: 0, c: 0, c2: 2, tone: 'red', style: 'cross' },
              { r: 1, c: 0, r2: 2, tone: 'red', style: 'cross' },
              { r: 0, c: 0, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'so far', value: '8 + 3 = 11', tone: 'blue' }],
          },
          {
            hint: 'What is left is exactly the question’s rectangle: 11 gems.',
            marks: [
              { r: 1, c: 1, r2: 2, c2: 2, tone: 'pink', style: 'fill' },
              { r: 1, c: 1, r2: 2, c2: 2, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '11', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Four boxes, one answer',
      tone: 'pink',
      body: [
        'In the totals table, the whole question is just four boxes: [[blue|21]] − [[red|4]] − [[red|9]] + [[green|3]] = [[pink|11]].',
        'It doesn’t matter how big the rectangle is — it is always four boxes.',
      ],
      note: 'Answer: 11 gems, same as adding by hand.',
      scene: {
        kind: 'grid',
        headline: 'Read four boxes off the totals table',
        cells: prefix,
        ...totalsLabels,
        frames: [
          {
            hint: 'Box (3, 3) = 21, minus box (1, 3) = 4, minus box (3, 1) = 9, plus box (1, 1) = 3.',
            marks: [
              { r: 3, c: 3, tone: 'blue', style: 'ring' },
              { r: 1, c: 3, tone: 'red', style: 'ring' },
              { r: 3, c: 1, tone: 'red', style: 'ring' },
              { r: 1, c: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'sum', value: '21 − 4 − 9 + 3', tone: 'blue' },
              { label: 'answer', value: '11', tone: 'pink' },
            ],
            say: { text: 'four lookups → 11 gems, instantly', tone: 'pink' },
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
        'One function builds the totals table once. The other answers a question with four lookups — that’s the whole trick.',
      ],
      note: 'Build: every square once. Each question: 4 boxes.',
      scene: {
        kind: 'code',
        code: 'func newRangeSumMatrix(matrix [][]int) [][]int {\n\tm, n := len(matrix), len(matrix[0])\n\tprefix := make([][]int, m+1)\n\tfor i := range prefix {\n\t\tprefix[i] = make([]int, n+1)\n\t}\n\tfor r := 0; r < m; r++ {\n\t\tfor c := 0; c < n; c++ {\n\t\t\tprefix[r+1][c+1] = matrix[r][c] + prefix[r][c+1] + prefix[r+1][c] - prefix[r][c]\n\t\t}\n\t}\n\treturn prefix\n}\n\nfunc rangeSumQueryInMatrix(prefix [][]int, row1, col1, row2, col2 int) int {\n\treturn prefix[row2+1][col2+1] - prefix[row1][col2+1] - prefix[row2+1][col1] + prefix[row1][col1]\n}\n',
        notes: [
          {
            match: 'm, n := len(matrix)',
            note: 'a 3 × 3 mine',
            tone: 'teal',
            role: 'setup',
            why: 'The totals table is one row and one column bigger than the map.',
          },
          {
            match: 'prefix := make',
            note: 'totals table, one bigger, border of 0s',
            tone: 'teal',
            role: 'setup',
            why: 'The border of 0s means the first row and column can look above and left without a special case.',
          },
          {
            match: 'for i := range prefix {',
            note: 'give every row its boxes',
            tone: 'teal',
            role: 'loop',
            why: 'Go builds the table one row at a time.',
          },
          {
            match: 'prefix[i] = make([]int, n+1)',
            note: 'a row of 0s',
            tone: 'teal',
            role: 'setup',
            why: 'Fresh rows start at 0, which is right for the border.',
          },
          {
            match: 'for r := 0; r < m; r++ {',
            note: 'row by row…',
            tone: 'green',
            role: 'loop',
            why: 'The box above must be finished before the box below it.',
          },
          {
            match: 'for c := 0; c < n; c++ {',
            note: '…left to right',
            tone: 'green',
            role: 'loop',
            why: 'The box on the left and the up-left box are ready in time.',
          },
          {
            match: 'prefix[r+1][c+1] =',
            note: 'gems + above + left − up-left',
            tone: 'green',
            role: 'store',
            why: 'The [[orange|up-left]] block sits inside both the above and left totals, so it is taken away once.',
          },
          {
            match: 'return prefix',
            note: 'build once, keep forever',
            tone: 'teal',
            role: 'result',
            why: 'The map never changes, so the adding is done once and every question reuses it.',
          },
          {
            match: 'return prefix[row2+1]',
            note: 'big − top strip − left strip + corner',
            tone: 'pink',
            role: 'result',
            why: 'Four boxes answer any rectangle: [[blue|21]] − [[red|4]] − [[red|9]] + [[green|3]] = [[pink|11]].',
          },
        ],
        cost: {
          time: 'build O(m × n) once, then each question O(1)',
          space: 'the totals table → O(m × n)',
        },
      },
    },
  ],
};

export default spec;
