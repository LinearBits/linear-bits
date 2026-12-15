import type { GridFrame, GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: [[1,2,3],[4,5,6],[7,8,9]] → [1, 2, 4, 7, 5, 3, 6, 8, 9] (the reference example).
 * Trace of the bucket variant (instrumented Go), tiles in row-major order:
 *   (0,0)=1 → d0 [1]        (0,1)=2 → d1 [2]       (0,2)=3 → d2 [3]
 *   (1,0)=4 → d1 [2 4]      (1,1)=5 → d2 [3 5]     (1,2)=6 → d3 [6]
 *   (2,0)=7 → d2 [3 5 7]    (2,1)=8 → d3 [6 8]     (2,2)=9 → d4 [9]
 * Read: d0 even reversed → 1; d1 odd → 2 4; d2 even reversed → 7 5 3;
 *   d3 odd → 6 8; d4 even reversed → 9.
 * Drawing: the floor on the left, the five buckets as columns d0–d4 on the right,
 * each bucket filling from the top in the order its tiles arrive.
 */

const floor = [
  [1, 2, 3],
  [4, 5, 6],
  [7, 8, 9],
];

/** row, column, value, bucket — in the order the Go loops visit them. */
const drops: [number, number, number, number][] = [
  [0, 0, 1, 0],
  [0, 1, 2, 1],
  [0, 2, 3, 2],
  [1, 0, 4, 1],
  [1, 1, 5, 2],
  [1, 2, 6, 3],
  [2, 0, 7, 2],
  [2, 1, 8, 3],
  [2, 2, 9, 4],
];

const fillHints = [
  'Tile 1 at (0, 0): 0 + 0 = 0, so it goes in bucket d0.',
  'Tile 2 at (0, 1): 0 + 1 = 1, so it goes in bucket d1.',
  'Tile 3 at (0, 2): 0 + 2 = 2, bucket d2.',
  'Tile 4 at (1, 0): 1 + 0 = 1. It joins d1, under the 2.',
  'Tile 5 at (1, 1): 1 + 1 = 2. It joins d2, under the 3.',
  'Tile 6 at (1, 2): 1 + 2 = 3, a new bucket: d3.',
  'Tile 7 at (2, 0): 2 + 0 = 2. d2 now holds 3, 5, 7, top to bottom.',
  'Tile 8 at (2, 1): 2 + 1 = 3. It joins d3, under the 6.',
  'Tile 9 at (2, 2): 2 + 2 = 4, bucket d4. Every tile has its bucket.',
];

const bucketTone = (d: number) => (d % 2 === 0 ? ('green' as const) : ('purple' as const));

/** The combined board after the first `n` drops: floor, then buckets d0–d4 as columns. */
const boardAfter = (n: number): SpecCell[][] => {
  const cells: SpecCell[][] = floor.map((row) => [...row, '', '', '', '', '']);
  const height = [0, 0, 0, 0, 0];
  for (const [, , value, d] of drops.slice(0, n)) {
    cells[height[d]!]![3 + d] = value;
    height[d]! += 1;
  }
  return cells;
};

/** Where drop `k` lands: [position in its bucket, grid column]. */
const landing = (k: number): [number, number] => {
  const d = drops[k]![3];
  const position = drops.slice(0, k).filter((drop) => drop[3] === d).length;
  return [position, 3 + d];
};

const fillFrames: GridFrame[] = [
  {
    hint: 'Five empty buckets, d0 to d4, one per stripe. Scan the floor row by row.',
    marks: [{ r: 0, c: 0, r2: 2, c2: 2, tone: 'orange', style: 'ring' }],
    board: [{ label: 'buckets', value: '5, all empty' }],
  },
  ...drops.map(([r, c, value, d], k): GridFrame => {
    const [position, column] = landing(k);
    return {
      hint: fillHints[k]!,
      values: boardAfter(k + 1),
      marks: [
        ...drops
          .slice(0, k)
          .map(([pr, pc]) => ({ r: pr, c: pc, tone: 'faint' as const, style: 'done' as const })),
        { r, c, tone: 'orange', style: 'ring' },
        ...drops.slice(0, k + 1).map((_, j) => {
          const [pr, pc] = landing(j);
          return { r: pr, c: pc, tone: bucketTone(drops[j]![3]), style: 'fill' as const };
        }),
        { r: position, c: column, tone: 'orange', style: 'ring' },
      ],
      arrows: [{ from: [r, c], to: [position, column], tone: 'orange', label: `${r} + ${c}` }],
      board: [
        { label: 'tile', value: `(${r}, ${c}) = ${value}`, tone: 'orange' },
        { label: 'bucket', value: `${r} + ${c} = ${d} → d${d}`, tone: bucketTone(d) },
      ],
    };
  }),
];

const buckets: SpecCell[][] = [
  [1, 2, 3, 6, 9],
  ['', 4, 5, 8, ''],
  ['', '', 7, '', ''],
];

const bucketBase: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  colLabels: ['d0', 'd1', 'd2', 'd3', 'd4'],
  cells: buckets,
};

const read = {
  d0: { r: 0, c: 0, tone: 'faint', style: 'done' },
  d1: { r: 0, c: 1, r2: 1, tone: 'faint', style: 'done' },
  d2: { r: 0, c: 2, r2: 2, tone: 'faint', style: 'done' },
  d3: { r: 0, c: 3, r2: 1, tone: 'faint', style: 'done' },
} as const;

const zigzag: [number, number][] = [
  [0, 0],
  [0, 1],
  [1, 0],
  [2, 0],
  [1, 1],
  [0, 2],
  [1, 2],
  [2, 1],
  [2, 2],
];

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-diagonal-traverse',
  solution: {
    approachId: 'diagonal-buckets',
    label: 'Diagonal buckets',
    file: 'variants/diagonal-buckets.go',
  },
  title: 'Diagonal Traverse with stripe buckets',
  kicker: 'Sort every tile into its stripe’s bucket, then pour the buckets out in zigzag',
  steps: [
    {
      id: 'story',
      label: 'The zigzag robot',
      title: 'Read the floor in zigzag stripes',
      tone: 'teal',
      body: [
        'A little robot stands on a 3 × 3 floor of numbered tiles. It must read every tile into a list, one slanted stripe at a time.',
        'Stripe 0 goes [[green|up-right]], stripe 1 goes [[purple|down-left]], stripe 2 goes up-right again, and so on: a zigzag. What list does it read?',
      ],
      note: 'A stripe is a diagonal: tiles whose row + column add up to the same number.',
      scene: {
        kind: 'story',
        headline: 'Zigzag along the diagonals',
        props: [
          { icon: 'robot', label: 'Robot', sub: 'starts top-left', tone: 'teal' },
          { icon: 'map', label: 'Tiled floor', sub: '3 × 3 numbers', tone: 'orange' },
          { icon: 'scroll', label: 'The list', sub: 'in zigzag order', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'reads', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: sort the tiles into stripe buckets first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Bounce a cursor, or fill buckets?',
      tone: 'pink',
      body: [
        'The main way moves one cursor ↗ and ↙ across the floor, and bounces it off the walls with four careful rules.',
        'This way needs no wall rules. It drops every tile into the [[orange|bucket]] for its stripe, then empties the buckets in order, flipping every other one. The catch: the buckets hold a copy of the whole floor before the list is written.',
      ],
      note: 'Both take O(R·C) time. The buckets cost O(R·C) extra memory; the cursor costs none.',
      scene: {
        kind: 'cards',
        headline: 'A bouncing cursor vs stripe buckets',
        cards: [
          {
            title: 'Bouncing cursor',
            lines: ['move ↗ or ↙', 'hit a wall: step + turn', 'the main way'],
            value: '1 cursor',
            tone: 'blue',
            icon: 'robot',
          },
          {
            title: 'Stripe buckets',
            lines: ['bucket = row + column', 'fill them row by row', 'flip the even ones'],
            value: '5 buckets',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
        footer: 'Here we follow the buckets.',
      },
    },
    {
      id: 'key-idea',
      label: 'Row + column',
      title: 'Row + column names the stripe',
      tone: 'purple',
      body: [
        'Add each tile’s row and column. Every tile on one stripe gets the [[purple|same sum]], so the sum is the number of its bucket: 0 to 4 on a 3 × 3 floor.',
        'Tiles reach a bucket row by row, top first. So a bucket lists its stripe from **top-right to bottom-left**: right for odd stripes, backwards for even ones.',
      ],
      note: 'A floor with R rows and C columns has R + C − 1 stripes: 3 + 3 − 1 = 5.',
      scene: {
        kind: 'grid',
        headline: 'Write row + column on each tile',
        rowLabels: ['0', '1', '2'],
        colLabels: ['0', '1', '2'],
        cells: floor,
        frames: [
          {
            hint: 'The floor: 9 numbered tiles. (row, column) counts from 0.',
            marks: [{ r: 0, c: 0, r2: 2, c2: 2, tone: 'orange', style: 'ring' }],
          },
          {
            hint: 'Now each tile shows row + column. Same number = same stripe = same bucket.',
            values: [
              [0, 1, 2],
              [1, 2, 3],
              [2, 3, 4],
            ],
            fresh: true,
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'fill' },
              { r: 0, c: 1, tone: 'purple', style: 'fill' },
              { r: 1, c: 0, tone: 'purple', style: 'fill' },
              { r: 0, c: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 1, tone: 'green', style: 'fill' },
              { r: 2, c: 0, tone: 'green', style: 'fill' },
              { r: 1, c: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 1, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'green', style: 'fill' },
            ],
            say: { text: 'green = even stripe, purple = odd', tone: 'purple' },
          },
          {
            hint: 'Stripe 2 is met top row first: (0, 2), then (1, 1), then (2, 0).',
            marks: [
              { r: 0, c: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 1, tone: 'green', style: 'fill' },
              { r: 2, c: 0, tone: 'green', style: 'fill' },
            ],
            arrows: [{ from: [0, 2], to: [2, 0], tone: 'orange', label: 'arrives' }],
            board: [{ label: 'zigzag wants', value: 'up-right: flip it', tone: 'green' }],
            say: { text: 'even buckets get read backwards', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the buckets',
      title: 'Drop every tile in its bucket',
      tone: 'orange',
      body: [
        'Scan the floor row by row. Each tile joins the end of the bucket numbered [[orange|row + column]].',
        'The buckets are drawn as columns d0 to d4, next to the floor. Each fills from the top down, in the order its tiles arrive.',
      ],
      note: 'Ticked tiles on the floor are already in a bucket.',
      scene: {
        kind: 'grid',
        headline: 'The floor, then buckets d0 to d4',
        rowLabels: ['0', '1', '2'],
        colLabels: ['0', '1', '2', 'd0', 'd1', 'd2', 'd3', 'd4'],
        cells: boardAfter(0),
        gaps: { cols: [2] },
        frames: fillFrames,
      },
    },
    {
      id: 'pour',
      label: 'Pour them out',
      title: 'Even buckets upside down',
      tone: 'green',
      body: [
        'Now empty the buckets in order, d0 first. An [[purple|odd]] bucket is read top to bottom, just as it was filled.',
        'An [[green|even]] bucket is read **bottom to top**: that turns its stripe around so it runs up-right.',
      ],
      scene: {
        ...bucketBase,
        headline: 'Buckets d0 to d4, full',
        frames: [
          {
            hint: 'Every tile is in a bucket. Read d0 to d4, flipping the even ones.',
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'fill' },
              { r: 0, c: 1, r2: 1, tone: 'purple', style: 'fill' },
              { r: 0, c: 2, r2: 2, tone: 'green', style: 'fill' },
              { r: 0, c: 3, r2: 1, tone: 'purple', style: 'fill' },
              { r: 0, c: 4, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'list', value: 'empty', tone: 'pink' }],
          },
          {
            hint: 'd0 is even: read it bottom to top. It holds only the 1.',
            marks: [{ r: 0, c: 0, tone: 'green', style: 'ring' }],
            board: [
              { label: 'd0', value: 'even: flip', tone: 'green' },
              { label: 'list', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'd1 is odd: read it top to bottom, 2 then 4.',
            marks: [read.d0, { r: 0, c: 1, r2: 1, tone: 'purple', style: 'ring' }],
            path: {
              cells: [
                [0, 1],
                [1, 1],
              ],
              tone: 'purple',
            },
            board: [
              { label: 'd1', value: 'odd: as is', tone: 'purple' },
              { label: 'list', value: '1,2,4', tone: 'pink' },
            ],
          },
          {
            hint: 'd2 is even: read it bottom to top, 7, 5, 3.',
            marks: [read.d0, read.d1, { r: 0, c: 2, r2: 2, tone: 'green', style: 'ring' }],
            path: {
              cells: [
                [2, 2],
                [1, 2],
                [0, 2],
              ],
              tone: 'green',
            },
            board: [
              { label: 'd2', value: 'even: flip', tone: 'green' },
              { label: 'list', value: '1,2,4,7,5,3', tone: 'pink' },
            ],
          },
          {
            hint: 'd3 is odd: top to bottom, 6 then 8.',
            marks: [
              read.d0,
              read.d1,
              read.d2,
              { r: 0, c: 3, r2: 1, tone: 'purple', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 3],
                [1, 3],
              ],
              tone: 'purple',
            },
            board: [
              { label: 'd3', value: 'odd: as is', tone: 'purple' },
              { label: 'list', value: '1,2,4,7,5,3,6,8', tone: 'pink' },
            ],
          },
          {
            hint: 'd4 is even: just the 9. Every bucket is empty, the list is full.',
            marks: [
              read.d0,
              read.d1,
              read.d2,
              read.d3,
              { r: 0, c: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'd4', value: 'even: flip', tone: 'green' },
              { label: 'list', value: '1,2,4,7,5,3,6,8,9', tone: 'pink' },
            ],
            say: { text: '9 tiles in, 9 tiles out', tone: 'green' },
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
        'The poured list is [[pink|1, 2, 4, 7, 5, 3, 6, 8, 9]]: exactly the robot’s zigzag across the floor.',
        'Bucket by bucket: 1 · 2, 4 · 7, 5, 3 · 6, 8 · 9. The even ones were flipped to run up-right.',
      ],
      note: 'Answer: [1, 2, 4, 7, 5, 3, 6, 8, 9].',
      scene: {
        kind: 'grid',
        headline: 'The same zigzag, start to finish',
        rowLabels: ['0', '1', '2'],
        colLabels: ['0', '1', '2'],
        cells: floor,
        frames: [
          {
            hint: 'Follow the list on the floor: every tile once, stripe by stripe.',
            marks: [
              { r: 0, c: 0, tone: 'teal', style: 'ring' },
              { r: 2, c: 2, tone: 'pink', style: 'ring' },
            ],
            path: { cells: zigzag, tone: 'orange' },
            board: [{ label: 'answer', value: '1,2,4,7,5,3,6,8,9', tone: 'pink' }],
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
        'diagonals is the row of buckets. The first two loops drop every tile into bucket row + column; the last loop pours the buckets out, even ones backwards.',
      ],
      note: 'make(…, 0, rows*columns) reserves room for all 9 tiles, so order never has to grow.',
      scene: {
        kind: 'code',
        code: 'func findDiagonalOrder(mat [][]int) []int {\n\tif len(mat) == 0 || len(mat[0]) == 0 {\n\t\treturn []int{}\n\t}\n\trows, columns := len(mat), len(mat[0])\n\tdiagonals := make([][]int, rows+columns-1)\n\tfor row := 0; row < rows; row++ {\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tdiagonal := row + column\n\t\t\tdiagonals[diagonal] = append(diagonals[diagonal], mat[row][column])\n\t\t}\n\t}\n\torder := make([]int, 0, rows*columns)\n\tfor diagonal, values := range diagonals {\n\t\tif diagonal%2 == 0 {\n\t\t\tfor index := len(values) - 1; index >= 0; index-- {\n\t\t\t\torder = append(order, values[index])\n\t\t\t}\n\t\t\tcontinue\n\t\t}\n\t\torder = append(order, values...)\n\t}\n\treturn order\n}\n',
        notes: [
          {
            match: 'if len(mat) == 0',
            note: 'no tiles: an empty list',
            tone: 'teal',
            role: 'guard',
            why: 'An empty floor has no row 0 to measure, so hand back an empty list straight away.',
          },
          {
            match: 'return []int{}',
            note: 'nothing to read',
            tone: 'teal',
            role: 'result',
            why: 'The empty floor is answered before any bucket is made.',
          },
          {
            match: 'rows, columns :=',
            note: 'floor size: 3 × 3',
            tone: 'blue',
            role: 'setup',
            why: 'The size tells us how many stripes there are and how big the answer will be.',
          },
          {
            match: 'diagonals := make',
            note: 'one bucket per stripe: 3 + 3 − 1 = 5',
            tone: 'orange',
            role: 'setup',
            why: 'Stripe numbers run from 0 to rows + columns − 2, so that many buckets catch every tile.',
          },
          {
            match: 'for row := 0',
            note: 'walk the floor row by row',
            tone: 'blue',
            role: 'loop',
            why: 'Plain reading order is enough here: the buckets, not the walk, decide where each tile ends up.',
          },
          {
            match: 'for column := 0',
            note: 'each tile in the row',
            tone: 'blue',
            role: 'loop',
            why: 'Every one of the 9 tiles is visited exactly once.',
          },
          {
            match: 'diagonal := row + column',
            note: 'the tile’s stripe number',
            tone: 'purple',
            role: 'setup',
            why: 'All tiles on one stripe share the same row + column, like 4 at (1,0) and 2 at (0,1) both giving 1.',
          },
          {
            match: 'diagonals[diagonal] = append',
            note: 'drop the tile in its bucket',
            tone: 'orange',
            role: 'push',
            why: 'Row-major order fills each bucket from top-right to bottom-left, e.g. d2 becomes 3, 5, 7.',
          },
          {
            match: 'order := make',
            note: 'the list, empty for now',
            tone: 'pink',
            role: 'setup',
            why: 'Room for all 9 tiles is reserved up front. The buckets cost a second copy of the floor.',
          },
          {
            match: 'for diagonal, values := range',
            note: 'pour the buckets out, d0 first',
            tone: 'blue',
            role: 'loop',
            why: 'Stripes are read in order 0 to 4; only the direction inside each bucket changes.',
          },
          {
            match: 'if diagonal%2 == 0',
            note: 'even bucket: read it backwards',
            tone: 'green',
            role: 'branch',
            why: 'Even stripes run upward in the zigzag, but their bucket was filled downward, so flip it.',
          },
          {
            match: 'for index := len(values) - 1',
            note: 'from the bottom of the bucket up',
            tone: 'green',
            role: 'loop',
            why: 'Walking the bucket from its end gives 7, 5, 3 for d2, the upward direction.',
          },
          {
            match: 'order = append(order, values[index])',
            note: 'add the tile to the list',
            tone: 'green',
            role: 'push',
            why: 'Each tile of the even bucket joins the answer in reverse.',
          },
          {
            match: 'continue',
            note: 'this bucket is done',
            tone: 'green',
            role: 'guard',
            why: 'Skip the forward pour below, which is only for odd buckets.',
          },
          {
            match: 'order = append(order, values...)',
            note: 'odd bucket: read it as it is',
            tone: 'purple',
            role: 'push',
            why: 'Odd stripes run downward, the same way the bucket was filled, so pour it straight in.',
          },
          {
            match: 'return order',
            note: '1 2 4 7 5 3 6 8 9',
            tone: 'pink',
            role: 'result',
            why: 'The buckets poured in zigzag give the diagonal order without steering a walker at the edges.',
          },
        ],
        cost: {
          time: 'each tile dropped once and poured once → O(R·C)',
          space: 'buckets copy every tile, plus the list → O(R·C)',
        },
      },
    },
  ],
};

export default spec;
