import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: [[1,2,3],[4,5,6],[7,8,9]] → [1, 2, 4, 7, 5, 3, 6, 8, 9]
 *
 * Instrumented trace (pythonSolution, same as the Go), d = 1 is ↗, d = -1 is ↙:
 *   i0 read (0,0)=1 d ↗ → top wall: right, flip      → (0,1) ↙
 *   i1 read (0,1)=2 d ↙ → down-left                  → (1,0) ↙
 *   i2 read (1,0)=4 d ↙ → left wall: down, flip      → (2,0) ↗
 *   i3 read (2,0)=7 d ↗ → up-right                   → (1,1) ↗
 *   i4 read (1,1)=5 d ↗ → up-right                   → (0,2) ↗
 *   i5 read (0,2)=3 d ↗ → right wall: down, flip     → (1,2) ↙   (right wall is checked before top)
 *   i6 read (1,2)=6 d ↙ → down-left                  → (2,1) ↙
 *   i7 read (2,1)=8 d ↙ → bottom wall: right, flip   → (2,2) ↗
 *   i8 read (2,2)=9 d ↗ → right wall: down, flip     → (3,2), but the loop is over
 */

const base: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2'],
  cells: [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
  ],
};

const order: [number, number][] = [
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

const res = [
  '1',
  '1,2',
  '1,2,4',
  '1,2,4,7',
  '1,2,4,7,5',
  '1,2,4,7,5,3',
  '1,2,4,7,5,3,6',
  '1,2,4,7,5,3,6,8',
  '1,2,4,7,5,3,6,8,9',
];

/** Read tiles so far (done) plus a ring on the tile just read. */
const readSoFar = (n: number) => [
  ...order.slice(0, n).map(([r, c]) => ({ r, c, tone: 'green' as const, style: 'done' as const })),
  ...(n > 0
    ? [
        {
          r: order[n - 1]![0],
          c: order[n - 1]![1],
          tone: 'orange' as const,
          style: 'ring' as const,
        },
      ]
    : []),
];

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-diagonal-traverse',
  title: 'How Diagonal Traverse works',
  kicker: 'A robot reads a tiled floor in zigzag stripes, bouncing off the walls',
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
        footer: 'Up-right, down-left, up-right… until every tile is read.',
      },
    },
    {
      id: 'stripes',
      label: 'The stripes',
      title: 'Five stripes, alternating',
      tone: 'blue',
      body: [
        'On a 3 × 3 floor there are 5 stripes, numbered by row + column: 0, 1, 2, 3, 4.',
        'Even stripes (0, 2, 4) are read [[green|up-right]], from bottom-left to top-right. Odd stripes (1, 3) are read [[purple|down-left]].',
      ],
      note: 'Each new stripe starts where the last one stopped, one step away.',
      scene: {
        ...base,
        headline: 'Same row + column = same stripe',
        frames: [
          {
            hint: 'Even stripes in green go up-right; odd stripes in purple go down-left.',
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'fill' },
              { r: 0, c: 1, tone: 'purple', style: 'fill' },
              { r: 1, c: 0, tone: 'purple', style: 'fill' },
              { r: 2, c: 0, tone: 'green', style: 'fill' },
              { r: 1, c: 1, tone: 'green', style: 'fill' },
              { r: 0, c: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 1, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'green', style: 'fill' },
            ],
            arrows: [
              { from: [0, 1], to: [1, 0], tone: 'purple', label: '1' },
              { from: [2, 0], to: [0, 2], tone: 'green', label: '2' },
              { from: [1, 2], to: [2, 1], tone: 'purple', label: '3' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Lists or a cursor?',
      title: 'Collect stripes, or just walk?',
      tone: 'pink',
      body: [
        'One way: put every tile into a bucket for its stripe, then flip every other bucket and glue them together. It works, but needs a pile of extra buckets.',
        'Smarter: move one [[orange|cursor]] diagonally. When it bumps a wall, it steps to the next stripe and **turns around**.',
      ],
      note: 'The cursor visits each tile exactly once, in exactly the right order.',
      scene: {
        kind: 'cards',
        headline: 'Buckets vs a bouncing cursor',
        cards: [
          {
            title: 'Stripe buckets',
            lines: ['one list per stripe', 'flip every other list', 'then glue them'],
            value: '5 lists',
            tone: 'orange',
            icon: 'box',
          },
          {
            title: 'Bouncing cursor',
            lines: ['move ↗ or ↙', 'hit a wall: step + turn', 'no extra lists'],
            value: '1 cursor',
            tone: 'green',
            icon: 'robot',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'bounce',
      label: 'The bounce rules',
      title: 'What happens at a wall',
      tone: 'orange',
      body: [
        'Going [[green|↗]]: at the **right** wall, step down; at the **top** wall, step right. Then turn to ↙.',
        'Going [[purple|↙]]: at the **bottom** wall, step right; at the **left** wall, step down. Then turn to ↗.',
      ],
      note: 'In a corner, the right wall (going ↗) and the bottom wall (going ↙) are checked first.',
      scene: {
        ...base,
        headline: 'Bump a wall → step over → turn',
        frames: [
          {
            hint: 'Going ↗: at the top wall (0, 0) step right; at the right wall (0, 2) step down.',
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'ring' },
              { r: 0, c: 2, tone: 'green', style: 'ring' },
            ],
            arrows: [
              { from: [0, 0], to: [0, 1], tone: 'green', label: 'right' },
              { from: [0, 2], to: [1, 2], tone: 'green', label: 'down' },
            ],
            say: { text: 'going ↗: right wall → down, top wall → right', tone: 'green' },
          },
          {
            hint: 'Going ↙: at the left wall (1, 0) step down; at the bottom wall (2, 1) step right.',
            marks: [
              { r: 1, c: 0, tone: 'purple', style: 'ring' },
              { r: 2, c: 1, tone: 'purple', style: 'ring' },
            ],
            arrows: [
              { from: [1, 0], to: [2, 0], tone: 'purple', label: 'down' },
              { from: [2, 1], to: [2, 2], tone: 'purple', label: 'right' },
            ],
            say: { text: 'going ↙: bottom wall → right, left wall → down', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the floor',
      title: 'Read, move, bounce',
      tone: 'green',
      body: [
        'Each move: write down the tile under the cursor, then move — diagonally if there is room, or bounce if a wall is in the way.',
      ],
      note: 'Read tiles are ticked; the orange ring is the tile just read.',
      scene: {
        ...base,
        headline: 'One tile per move',
        frames: [
          {
            hint: 'The cursor starts at (0, 0), heading ↗. The list is empty.',
            marks: [{ r: 0, c: 0, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'heading', value: '↗', tone: 'green' },
              { label: 'list', value: 'empty', tone: 'pink' },
            ],
          },
          {
            hint: 'Read 1. Heading ↗ but on the top wall: step right to (0, 1), turn ↙.',
            marks: readSoFar(1),
            path: { cells: order.slice(0, 2), tone: 'orange' },
            board: [
              { label: 'heading', value: '↙ (turned)', tone: 'purple' },
              { label: 'list', value: res[0]!, tone: 'pink' },
            ],
          },
          {
            hint: 'Read 2. Room to go ↙: move to (1, 0).',
            marks: readSoFar(2),
            path: { cells: order.slice(0, 3), tone: 'orange' },
            board: [
              { label: 'heading', value: '↙', tone: 'purple' },
              { label: 'list', value: res[1]!, tone: 'pink' },
            ],
          },
          {
            hint: 'Read 4. Heading ↙ but on the left wall: step down to (2, 0), turn ↗.',
            marks: readSoFar(3),
            path: { cells: order.slice(0, 4), tone: 'orange' },
            board: [
              { label: 'heading', value: '↗ (turned)', tone: 'green' },
              { label: 'list', value: res[2]!, tone: 'pink' },
            ],
          },
          {
            hint: 'Read 7. Room to go ↗: move to (1, 1).',
            marks: readSoFar(4),
            path: { cells: order.slice(0, 5), tone: 'orange' },
            board: [
              { label: 'heading', value: '↗', tone: 'green' },
              { label: 'list', value: res[3]!, tone: 'pink' },
            ],
          },
          {
            hint: 'Read 5. Still room to go ↗: move to (0, 2).',
            marks: readSoFar(5),
            path: { cells: order.slice(0, 6), tone: 'orange' },
            board: [
              { label: 'heading', value: '↗', tone: 'green' },
              { label: 'list', value: res[4]!, tone: 'pink' },
            ],
          },
          {
            hint: 'Read 3. A corner! The right wall is checked first: step down to (1, 2), turn ↙.',
            marks: readSoFar(6),
            path: { cells: order.slice(0, 7), tone: 'orange' },
            board: [
              { label: 'heading', value: '↙ (turned)', tone: 'purple' },
              { label: 'list', value: res[5]!, tone: 'pink' },
            ],
          },
          {
            hint: 'Read 6. Room to go ↙: move to (2, 1).',
            marks: readSoFar(7),
            path: { cells: order.slice(0, 8), tone: 'orange' },
            board: [
              { label: 'heading', value: '↙', tone: 'purple' },
              { label: 'list', value: res[6]!, tone: 'pink' },
            ],
          },
          {
            hint: 'Read 8. Heading ↙ but on the bottom wall: step right to (2, 2), turn ↗.',
            marks: readSoFar(8),
            path: { cells: order.slice(0, 9), tone: 'orange' },
            board: [
              { label: 'heading', value: '↗ (turned)', tone: 'green' },
              { label: 'list', value: res[7]!, tone: 'pink' },
            ],
          },
          {
            hint: 'Read 9. That was tile number 9 of 9, so the loop stops.',
            marks: readSoFar(9),
            path: { cells: order, tone: 'orange' },
            board: [{ label: 'list', value: res[8]!, tone: 'pink' }],
            say: { text: 'all 9 tiles read, each exactly once', tone: 'green' },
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
        'Follow the orange zigzag from the top-left: [[pink|1, 2, 4, 7, 5, 3, 6, 8, 9]].',
        'Stripes in order: 1 · 2, 4 · 7, 5, 3 · 6, 8 · 9 — the even ones read up-right, the odd ones down-left.',
      ],
      note: 'Answer: [1, 2, 4, 7, 5, 3, 6, 8, 9].',
      scene: {
        ...base,
        headline: 'The zigzag, start to finish',
        frames: [
          {
            hint: 'The whole route: every tile once, stripe by stripe.',
            marks: [
              { r: 0, c: 0, tone: 'teal', style: 'ring' },
              { r: 2, c: 2, tone: 'pink', style: 'ring' },
            ],
            path: { cells: order, tone: 'orange' },
            board: [{ label: 'answer', value: res[8]!, tone: 'pink' }],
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
        'r, c is the cursor and d is the heading: 1 for ↗, −1 for ↙. The loop runs once per tile: read it, then either bounce off a wall or take a diagonal step.',
      ],
      note: 'After the last tile the cursor may land off the floor — it is never read, because the loop has ended.',
      scene: {
        kind: 'code',
        code: 'func findDiagonalOrder(mat [][]int) []int {\n\tm, n := len(mat), len(mat[0])\n\tres := make([]int, m*n)\n\tr, c, d := 0, 0, 1\n\tfor i := 0; i < m*n; i++ {\n\t\tres[i] = mat[r][c]\n\t\tif d == 1 {\n\t\t\tif c == n-1 {\n\t\t\t\tr++\n\t\t\t\td = -1\n\t\t\t} else if r == 0 {\n\t\t\t\tc++\n\t\t\t\td = -1\n\t\t\t} else {\n\t\t\t\tr--\n\t\t\t\tc++\n\t\t\t}\n\t\t} else {\n\t\t\tif r == m-1 {\n\t\t\t\tc++\n\t\t\t\td = 1\n\t\t\t} else if c == 0 {\n\t\t\t\tr++\n\t\t\t\td = 1\n\t\t\t} else {\n\t\t\t\tr++\n\t\t\t\tc--\n\t\t\t}\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'm, n := len(mat)',
            note: 'floor size: rows and columns',
            tone: 'teal',
            role: 'setup',
            why: 'The walls are row 0, row m−1, column 0 and column n−1, so the bounce checks need m and n.',
          },
          {
            match: 'res := make([]int, m*n)',
            note: 'the list: one slot per tile',
            tone: 'pink',
            role: 'setup',
            why: 'Every tile is read exactly once, so the list has exactly m × n = 9 slots.',
          },
          {
            match: 'r, c, d := 0, 0, 1',
            note: 'start top-left, heading ↗',
            tone: 'teal',
            role: 'setup',
            why: 'Stripe 0 is read up-right, so the cursor starts at (0, 0) with d = 1.',
          },
          {
            match: 'for i := 0; i < m*n',
            note: 'one move per tile',
            tone: 'orange',
            role: 'loop',
            why: 'Nine tiles, nine reads: the loop never needs to know which stripe it is on.',
          },
          {
            match: 'res[i] = mat[r][c]',
            note: 'read the tile under the cursor',
            tone: 'green',
            role: 'store',
            why: "Reading before moving means the list fills 1, 2, 4, 7… in the robot's order.",
          },
          {
            match: 'if d == 1',
            note: 'heading ↗ ?',
            tone: 'green',
            role: 'branch',
            why: 'Each heading has its own two walls, so the code splits on d first.',
          },
          {
            match: 'if c == n-1',
            note: '↗ at the right wall: step down, turn',
            tone: 'green',
            role: 'compare',
            why: 'Checked before the top wall: at the corner tile 3 the robot must step **down**, not off the floor.',
          },
          {
            match: 'r++',
            note: 'step down to the next stripe',
            tone: 'green',
            role: 'move',
            why: 'Stepping down from the right wall lands on the first tile of the next stripe.',
          },
          {
            match: 'd = -1',
            note: 'now head ↙',
            tone: 'purple',
            role: 'update',
            why: 'Stripes alternate, so every bounce turns the robot around.',
          },
          {
            match: '} else if r == 0',
            note: '↗ at the top wall: step right, turn',
            tone: 'green',
            role: 'compare',
            why: 'At tile 1 (0, 0) there is no row above, so the robot steps right onto tile 2.',
          },
          {
            match: 'c++',
            note: 'step right to the next stripe',
            tone: 'green',
            role: 'move',
            why: 'Stepping right along the top wall starts the next stripe.',
          },
          {
            match: 'd = -1',
            note: 'now head ↙',
            tone: 'purple',
            role: 'update',
            why: 'Turn around after the bounce.',
          },
          {
            match: 'r--',
            note: 'room to go ↗: up…',
            tone: 'orange',
            role: 'move',
            why: 'No wall in the way, so ↗ means one row up…',
          },
          {
            match: 'c++',
            note: '…and one column right',
            tone: 'orange',
            role: 'move',
            why: '…and one column right, like 7 → 5 → 3.',
          },
          {
            match: 'if r == m-1',
            note: '↙ at the bottom wall: step right, turn',
            tone: 'purple',
            role: 'compare',
            why: 'Checked first for ↙: at tile 8 (2, 1) the robot cannot go down, so it steps right to 9.',
          },
          {
            match: 'c++',
            note: 'step right to the next stripe',
            tone: 'purple',
            role: 'move',
            why: 'Moving right along the bottom wall starts the next stripe.',
          },
          {
            match: 'd = 1',
            note: 'now head ↗',
            tone: 'green',
            role: 'update',
            why: 'Turn around after the bounce.',
          },
          {
            match: '} else if c == 0',
            note: '↙ at the left wall: step down, turn',
            tone: 'purple',
            role: 'compare',
            why: 'At tile 4 (1, 0) there is no column to the left, so the robot steps down to 7.',
          },
          {
            match: 'r++',
            note: 'step down to the next stripe',
            tone: 'purple',
            role: 'move',
            why: 'Stepping down along the left wall starts the next stripe.',
          },
          {
            match: 'd = 1',
            note: 'now head ↗',
            tone: 'green',
            role: 'update',
            why: 'Turn around after the bounce.',
          },
          {
            match: 'r++',
            note: 'room to go ↙: down…',
            tone: 'orange',
            role: 'move',
            why: 'No wall in the way, so ↙ means one row down…',
          },
          {
            match: 'c--',
            note: '…and one column left',
            tone: 'orange',
            role: 'move',
            why: '…and one column left, like 2 → 4.',
          },
          {
            match: 'return res',
            note: '1, 2, 4, 7, 5, 3, 6, 8, 9',
            tone: 'pink',
            role: 'result',
            why: 'All nine tiles were read in zigzag order, so the list is the answer.',
          },
        ],
        cost: {
          time: 'one move per tile → O(m × n)',
          space: 'just the answer list → O(1) extra',
        },
      },
    },
  ],
};

export default spec;
