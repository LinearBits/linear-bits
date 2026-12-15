import type { GridFrame, GridScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: matrix
 *   0 1 1 1
 *   1 1 1 1
 *   0 1 1 1
 *   1 0 0 1
 * → biggest all-1 square has side 3, area 9.
 * The walk scenes draw two panels: the field (columns 0–3) and the sides
 * table (columns 4–7), which is dp without the code's border of zeros.
 */

type Marks = NonNullable<GridFrame['marks']>;
type Arrows = NonNullable<GridFrame['arrows']>;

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

const filled = [
  [0, 1, 1, 1],
  [1, 1, 2, 2],
  [0, 1, 2, 3],
  [1, 0, 0, 1],
];

const fieldLabels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3'],
};

/* ---- two panels: field | sides ---- */

/** First column of the sides panel. */
const S = 4;

const panels: Pick<GridScene, 'rowLabels' | 'colLabels' | 'gaps'> = {
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '0', '1', '2', '3'],
  gaps: { cols: [S - 1] },
};

/** The field on the left, the sides table on the right. */
const both = (sides: SpecCell[][]): SpecCell[][] =>
  field.map((row, r) => [...row, ...(sides[r] ?? [])]);

/** Trees on both panels: a tree's box stays 0 in the sides table too. */
const treesBoth: Marks = [...trees, ...trees.map((mark) => ({ ...mark, c: mark.c + S }))];

/** Box (r, c) shaded on both panels. */
const here = (r: number, c: number): Marks => [
  ...treesBoth,
  { r, c, tone: 'yellow', style: 'fill' },
  { r, c: S + c, tone: 'yellow', style: 'fill' },
];

/** On the field: the square of this side whose bottom-right corner is (r, c). */
const square = (r: number, c: number, side: number): Marks => [
  { r: r - side + 1, c: c - side + 1, r2: r, c2: c, tone: 'pink', style: 'ring' },
];

/** The neighbours a sides box asks: above, left, up-left (inside the panel). */
const asks = (r: number, c: number): Arrows => {
  const arrows: Arrows = [];
  if (r > 0) arrows.push({ from: [r - 1, S + c], to: [r, S + c], tone: 'blue' });
  if (c > 0) arrows.push({ from: [r, S + c - 1], to: [r, S + c], tone: 'orange' });
  if (r > 0 && c > 0) arrows.push({ from: [r - 1, S + c - 1], to: [r, S + c], tone: 'purple' });
  return arrows;
};

const spec: ScribbleSpec = {
  itemId: 'imp-71-maximal-square',
  title: 'How Maximal Square works',
  kicker: 'A festival field, a few trees, and the biggest square stage that fits',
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
        footer: 'Squares only — a long thin stage won’t do.',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'The field as 1s and 0s',
      tone: 'blue',
      body: [
        'Write the field as numbers: **1** = grass, [[green|0]] = tree. A stage is a square block of boxes that are all 1.',
      ],
      note: 'The matrix in the problem is exactly this grid of 1s and 0s.',
      scene: {
        kind: 'grid',
        headline: '1 = grass, 0 = tree',
        ...fieldLabels,
        cells: field,
        frames: [
          {
            hint: 'Four trees: the 0s. Everything else is grass.',
            marks: trees,
          },
          {
            hint: 'For example, a 2 × 2 stage fits here — four 1s, no trees.',
            marks: [...trees, { r: 0, c: 1, r2: 1, c2: 2, tone: 'pink', style: 'ring' }],
          },
        ],
      },
    },
    {
      id: 'check-all',
      label: 'Check every square',
      title: 'Check every possible square?',
      tone: 'pink',
      body: [
        'The obvious way: for every corner and every size, look at all the boxes inside for trees. The same grass gets checked over and over.',
        'The smart way: sweep the field **once**, and let each box reuse what its neighbours already found.',
      ],
      note: 'Every bigger square re-checks the boxes of the smaller ones inside it.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the stage',
        cards: [
          {
            title: 'Check them all',
            lines: ['every corner, every size', 're-check the same grass'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Reuse neighbours',
            lines: ['one sweep of the field', 'each box asks 3 others'],
            value: '1 sweep',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Squares pile up',
      title: 'So many squares',
      tone: 'pink',
      body: [
        'A 4 × 4 field already has 30 possible squares. Bigger fields have way more — and each one has to be checked box by box.',
      ],
      note: 'Count: sixteen 1 × 1, nine 2 × 2, four 3 × 3, one 4 × 4 = 30.',
      scene: {
        kind: 'growth',
        headline: 'Possible squares in a field',
        rows: [
          { left: '4 × 4', right: '30 squares' },
          { left: '100 × 100', right: '338,350 squares' },
          { left: '1000 × 1000', right: '333,833,500 squares' },
        ],
        footer: 'Let’s reuse work instead.',
      },
    },
    {
      id: 'three-neighbours',
      label: 'Three neighbours',
      title: 'A corner needs three helpers',
      tone: 'orange',
      body: [
        'Next to the field, keep a **sides** table. In each grass box, write the side of the biggest square whose **bottom-right corner** is that box.',
        'A side-3 square ending here needs side-2 squares ending [[blue|above]], on the [[orange|left]] and [[purple|up-left]]. So: side = **smallest of the three + 1**.',
      ],
      note: 'One small neighbour blocks the growth — that’s why it’s the smallest.',
      scene: {
        kind: 'grid',
        headline: 'Field on the left, sides on the right',
        ...panels,
        cells: both([
          [0, 1, 1, 1],
          [1, 1, 2, 2],
          [0, 1, empty, empty],
          [empty, 0, 0, empty],
        ]),
        frames: [
          {
            hint: 'Box (2, 2): above 2, left 1, up-left 1. The smallest is 1, so only a 2 × 2 fits.',
            values: both([
              [0, 1, 1, 1],
              [1, 1, 2, 2],
              [0, 1, 2, empty],
              [empty, 0, 0, empty],
            ]),
            marks: [...here(2, 2), ...square(2, 2, 2)],
            arrows: [
              { from: [1, S + 2], to: [2, S + 2], tone: 'blue', label: '2' },
              { from: [2, S + 1], to: [2, S + 2], tone: 'orange', label: '1' },
              { from: [1, S + 1], to: [2, S + 2], tone: 'purple', label: '1' },
            ],
            say: { text: 'min(2, 1, 1) + 1 = 2', tone: 'orange' },
          },
          {
            hint: 'Box (2, 3): above 2, left 2, up-left 2. All three are 2, so a 3 × 3 fits!',
            values: both([
              [0, 1, 1, 1],
              [1, 1, 2, 2],
              [0, 1, 2, 3],
              [empty, 0, 0, empty],
            ]),
            marks: [...here(2, 3), ...square(2, 3, 3)],
            arrows: [
              { from: [1, S + 3], to: [2, S + 3], tone: 'blue', label: '2' },
              { from: [2, S + 2], to: [2, S + 3], tone: 'orange', label: '2' },
              { from: [1, S + 2], to: [2, S + 3], tone: 'purple', label: '2' },
            ],
            say: { text: 'min(2, 2, 2) + 1 = 3', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'Sweep the field',
      title: 'One sweep, row by row',
      tone: 'green',
      body: [
        'Sweep row by row, left to right. Trees stay [[green|0]]. Every grass box takes the smallest of its three neighbours + 1, and we remember the [[pink|best side]] so far.',
      ],
      note: 'The code puts a border of 0s around the table, so edge boxes have three neighbours too.',
      scene: {
        kind: 'grid',
        headline: 'Grass box = smallest neighbour + 1',
        ...panels,
        cells: both([
          [0, empty, empty, empty],
          [empty, empty, empty, empty],
          [0, empty, empty, empty],
          [empty, 0, 0, empty],
        ]),
        frames: [
          {
            hint: 'Top row: above it is only the 0 border, so each grass box is a 1 × 1 square.',
            values: both([
              [0, 1, 1, 1],
              [empty, empty, empty, empty],
              [0, empty, empty, empty],
              [empty, 0, 0, empty],
            ]),
            marks: [
              ...treesBoth,
              { r: 0, c: 1, c2: 3, tone: 'yellow', style: 'fill' },
              { r: 0, c: S + 1, c2: S + 3, tone: 'yellow', style: 'fill' },
            ],
            board: [{ label: 'best side', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Box (1, 0): the tree above is 0, and so is the border on its left → side 1.',
            values: both([
              [0, 1, 1, 1],
              [1, empty, empty, empty],
              [0, empty, empty, empty],
              [empty, 0, 0, empty],
            ]),
            marks: here(1, 0),
            arrows: asks(1, 0),
            board: [{ label: 'best side', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Box (1, 1): above 1, left 1, but the tree up-left is 0 → side 1.',
            values: both([
              [0, 1, 1, 1],
              [1, 1, empty, empty],
              [0, empty, empty, empty],
              [empty, 0, 0, empty],
            ]),
            marks: here(1, 1),
            arrows: asks(1, 1),
            board: [{ label: 'best side', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Box (1, 2): above 1, left 1, up-left 1 → side 2. A 2 × 2 stage!',
            values: both([
              [0, 1, 1, 1],
              [1, 1, 2, empty],
              [0, empty, empty, empty],
              [empty, 0, 0, empty],
            ]),
            marks: [...here(1, 2), ...square(1, 2, 2)],
            arrows: asks(1, 2),
            board: [{ label: 'best side', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Box (1, 3): above 1, left 2, up-left 1 → side 2.',
            values: both([
              [0, 1, 1, 1],
              [1, 1, 2, 2],
              [0, empty, empty, empty],
              [empty, 0, 0, empty],
            ]),
            marks: [...here(1, 3), ...square(1, 3, 2)],
            arrows: asks(1, 3),
            board: [{ label: 'best side', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Box (2, 1): above 1, up-left 1, but the tree on its left is 0 → side 1.',
            values: both([
              [0, 1, 1, 1],
              [1, 1, 2, 2],
              [0, 1, empty, empty],
              [empty, 0, 0, empty],
            ]),
            marks: here(2, 1),
            arrows: asks(2, 1),
            board: [{ label: 'best side', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Box (2, 2): above 2, left 1, up-left 1 → side 2.',
            values: both([
              [0, 1, 1, 1],
              [1, 1, 2, 2],
              [0, 1, 2, empty],
              [empty, 0, 0, empty],
            ]),
            marks: [...here(2, 2), ...square(2, 2, 2)],
            arrows: asks(2, 2),
            board: [{ label: 'best side', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Box (2, 3): above 2, left 2, up-left 2 → side 3. New best!',
            values: both([
              [0, 1, 1, 1],
              [1, 1, 2, 2],
              [0, 1, 2, 3],
              [empty, 0, 0, empty],
            ]),
            marks: [...here(2, 3), ...square(2, 3, 3)],
            arrows: asks(2, 3),
            board: [{ label: 'best side', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Box (3, 0): the tree above is 0 → side 1.',
            values: both([
              [0, 1, 1, 1],
              [1, 1, 2, 2],
              [0, 1, 2, 3],
              [1, 0, 0, empty],
            ]),
            marks: here(3, 0),
            arrows: asks(3, 0),
            board: [{ label: 'best side', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Box (3, 3): above 3, up-left 2, but the tree on its left is 0 → side 1.',
            values: both(filled),
            marks: here(3, 3),
            arrows: asks(3, 3),
            board: [{ label: 'best side', value: '3', tone: 'pink' }],
            say: { text: 'sweep done: best side is 3', tone: 'pink' },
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
        'The best side was [[pink|3]], found at box (2, 3). That box is the bottom-right corner of a 3 × 3 stage.',
        'The question asks for the area: 3 × 3 = [[pink|9]] grass squares.',
      ],
      note: 'Answer: 9.',
      scene: {
        kind: 'grid',
        headline: 'A 3 × 3 stage, corner at (2, 3)',
        ...panels,
        cells: both(filled),
        frames: [
          {
            hint: 'Rows 0–2, columns 1–3: nine 1s, no trees. Area 3 × 3 = 9.',
            marks: [
              ...treesBoth,
              { r: 0, c: 1, r2: 2, c2: 3, tone: 'pink', style: 'fill' },
              { r: 0, c: 1, r2: 2, c2: 3, tone: 'pink', style: 'ring' },
              { r: 2, c: S + 3, tone: 'pink', style: 'ring' },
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
        'The dp table is the sides table plus one extra row and column of 0s. That way every box has an above, a left and an up-left — even on the edges.',
      ],
      note: 'One sweep: every box looks at three neighbours, once.',
      scene: {
        kind: 'code',
        code: "func maxSquareArea(matrix [][]byte) int {\n\tif len(matrix) == 0 {\n\t\treturn 0\n\t}\n\tm, n := len(matrix), len(matrix[0])\n\tdp := make([][]int, m+1)\n\tfor i := range dp {\n\t\tdp[i] = make([]int, n+1)\n\t}\n\tres := 0\n\tfor r := 1; r <= m; r++ {\n\t\tfor c := 1; c <= n; c++ {\n\t\t\tif matrix[r-1][c-1] == '1' {\n\t\t\t\tside := min(dp[r-1][c], dp[r][c-1], dp[r-1][c-1]) + 1\n\t\t\t\tdp[r][c] = side\n\t\t\t\tif side > res {\n\t\t\t\t\tres = side\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn res * res\n}\n",
        notes: [
          {
            match: 'if len(matrix) == 0',
            note: 'no field at all?',
            tone: 'red',
            role: 'guard',
            why: 'With no rows there is no grass, and matrix[0] would crash.',
          },
          {
            match: 'return 0',
            note: 'no grass, no stage',
            tone: 'red',
            role: 'result',
            why: 'An empty field fits a stage of area 0.',
          },
          {
            match: 'm, n := len(matrix)',
            note: 'a 4 × 4 field',
            tone: 'teal',
            role: 'setup',
            why: 'The sweep visits every box of the field once.',
          },
          {
            match: 'dp := make',
            note: 'the sides table, with a border of 0s',
            tone: 'teal',
            role: 'setup',
            why: 'The border of 0s lets boxes on the top row and left column look above and left safely.',
          },
          {
            match: 'for i := range dp {',
            note: 'give every row its boxes',
            tone: 'teal',
            role: 'loop',
            why: 'Go builds the table one row at a time.',
          },
          {
            match: 'dp[i] = make([]int, n+1)',
            note: 'a row of 0s, one extra for the border',
            tone: 'teal',
            role: 'setup',
            why: 'Fresh slices are all 0 — the right value for the border and for trees.',
          },
          {
            match: 'res := 0',
            note: 'best side so far',
            tone: 'pink',
            role: 'setup',
            why: 'We keep the side, not the area, and square it at the end.',
          },
          {
            match: 'for r := 1; r <= m; r++ {',
            note: 'sweep row by row…',
            tone: 'blue',
            role: 'loop',
            why: 'The box above must be filled before the box below it.',
          },
          {
            match: 'for c := 1; c <= n; c++ {',
            note: '…left to right',
            tone: 'blue',
            role: 'loop',
            why: 'The left and up-left boxes are ready by the time we reach each box.',
          },
          {
            match: "if matrix[r-1][c-1] == '1'",
            note: 'grass? (trees stay 0)',
            tone: 'green',
            role: 'branch',
            why: 'No stage can have a corner on a tree, so tree boxes keep side 0.',
          },
          {
            match: 'side := min(',
            note: 'smallest of above, left, up-left + 1',
            tone: 'orange',
            role: 'setup',
            why: 'A bigger square needs squares ending [[blue|above]], [[orange|left]] and [[purple|up-left]]; the smallest one limits it.',
          },
          {
            match: 'dp[r][c] = side',
            note: 'write the side in the table',
            tone: 'orange',
            role: 'store',
            why: 'Boxes further right and below will build on this answer.',
          },
          {
            match: 'if side > res',
            note: 'remember the best side so far',
            tone: 'pink',
            role: 'compare',
            why: 'The biggest stage can end at any box.',
          },
          {
            match: 'res = side',
            note: 'a new biggest stage',
            tone: 'pink',
            role: 'update',
            why: 'Box (2, 3) reaches side [[pink|3]].',
          },
          {
            match: 'return res * res',
            note: 'area = side × side',
            tone: 'pink',
            role: 'result',
            why: 'The question asks for the area: 3 × 3 = [[pink|9]] grass squares.',
          },
        ],
        cost: {
          time: 'every box of the field once → O(m × n)',
          space: 'the dp table → O(m × n)',
        },
      },
    },
  ],
};

export default spec;
