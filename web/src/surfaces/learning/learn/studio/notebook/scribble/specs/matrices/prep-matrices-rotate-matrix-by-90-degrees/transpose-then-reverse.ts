import type { GridFrame, GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the reference's): mat = [[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16]]
 *        → [[13,9,5,1],[14,10,6,2],[15,11,7,3],[16,12,8,4]].
 *
 * Instrumented trace of the transpose-then-reverse Go:
 *   pass 1, swap (row, column) with (column, row) for column > row:
 *     (0,1) 2 ↔ 5   (0,2) 3 ↔ 9   (0,3) 4 ↔ 13
 *     (1,2) 7 ↔ 10  (1,3) 8 ↔ 14
 *     (2,3) 12 ↔ 15                 row 3: no columns left
 *     → [[1,5,9,13],[2,6,10,14],[3,7,11,15],[4,8,12,16]]
 *   pass 2, reverse each row (left/right step inward):
 *     row 0: 1 ↔ 13, 5 ↔ 9    → 13 9 5 1
 *     row 1: 2 ↔ 14, 6 ↔ 10   → 14 10 6 2
 *     row 2: 3 ↔ 15, 7 ↔ 11   → 15 11 7 3
 *     row 3: 4 ↔ 16, 8 ↔ 12   → 16 12 8 4
 *   6 + 8 = 14 swaps.
 */

type Marks = NonNullable<GridFrame['marks']>;

const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3'],
};

const start = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
];

const flipped = [
  [1, 5, 9, 13],
  [2, 6, 10, 14],
  [3, 7, 11, 15],
  [4, 8, 12, 16],
];

const turned = [
  [13, 9, 5, 1],
  [14, 10, 6, 2],
  [15, 11, 7, 3],
  [16, 12, 8, 4],
];

const diagonal: Marks = [0, 1, 2, 3].map((i) => ({ r: i, c: i, tone: 'purple', style: 'fill' }));

/* Pass-1 swaps in order: [row, column] ↔ [column, row]. */
const swaps: [number, number][] = [
  [0, 1],
  [0, 2],
  [0, 3],
  [1, 2],
  [1, 3],
  [2, 3],
];

/** Marks after the first `count` diagonal swaps; the last one is drawn as the current swap. */
function flipMarks(count: number): Marks {
  return [
    ...diagonal,
    ...swaps.slice(0, count).flatMap(([r, c], i): Marks => {
      const tone = i === count - 1 ? 'orange' : 'green';
      const style = i === count - 1 ? 'fill' : 'done';
      return [
        { r, c, tone, style },
        { r: c, c: r, tone, style },
      ];
    }),
  ];
}

/** Rows already mirrored are ticked; `current` is the row just mirrored. */
function mirrorMarks(current: number): Marks {
  return [
    ...(current > 0
      ? [{ r: 0, c: 0, r2: current - 1, c2: 3, tone: 'green', style: 'done' } as const]
      : []),
    { r: current, c: 0, c2: 3, tone: 'pink', style: 'fill' },
  ];
}

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-rotate-matrix-by-90-degrees',
  solution: {
    approachId: 'transpose-then-reverse',
    label: 'Transpose then reverse rows',
    file: 'variants/transpose-then-reverse.go',
  },
  title: 'Rotate Matrix by flip and mirror',
  kicker: 'Flip the tiles across the diagonal, then mirror every row: a quarter turn',
  steps: [
    {
      id: 'story',
      label: 'The tile picture',
      title: 'Turn the picture, not the frame',
      tone: 'teal',
      body: [
        'A picture is made of 16 numbered tiles in a 4 × 4 frame. You want it turned a [[teal|quarter turn clockwise]] — like rotating a photo on your phone.',
        'But the frame is glued to the wall. You have to lift tiles out and put them back in new spots, and you only have **one spare hand** to hold a tile.',
      ],
      note: 'The answer is the same frame, changed in place — no second frame.',
      scene: {
        kind: 'story',
        headline: 'Quarter turn clockwise, in place',
        props: [
          {
            icon: 'puzzle',
            label: '16 tiles',
            sub: 'in a 4 × 4 frame',
            tone: 'orange',
            badge: '4 × 4',
          },
          { icon: 'person', label: 'One spare hand', sub: 'holds one tile', tone: 'purple' },
          { icon: 'camera', label: 'Turned picture', sub: 'quarter turn →', tone: 'teal' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'rotate 90°', tone: 'teal' },
          { from: 1, to: 0, tone: 'faint', dashed: true },
        ],
        footer: 'This time: flip across the diagonal, then mirror each row.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Cycle four, or flip and mirror?',
      tone: 'pink',
      body: [
        'The main way moves tiles in loops of four, holding one tile in a spare hand (tmp) while the other three slide along.',
        'This way makes two easy passes: [[purple|swap each tile with its mirror]] across the diagonal, then [[pink|reverse every row]]. Every move is a plain two-tile swap. Both are O(n²) time and O(1) space; this way moves most tiles twice.',
      ],
      note: 'Same frame, same turned picture — only simple swaps on the way.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to turn the picture in place',
        cards: [
          {
            title: '4-tile cycles',
            lines: ['hold one tile in tmp', 'slide three along', 'drop tmp in the gap'],
            value: 'O(1)',
            tone: 'blue',
            icon: 'puzzle',
          },
          {
            title: 'Flip + mirror',
            lines: ['swap across the diagonal', 'then reverse each row', 'only two-tile swaps'],
            value: 'O(1)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the flip and the mirror.',
      },
    },
    {
      id: 'idea',
      label: 'Flip + mirror',
      title: 'Two flips make a quarter turn',
      tone: 'orange',
      body: [
        'Follow the top row 1 2 3 4. Flipping across the [[purple|diagonal]] turns it into the [[pink|left column]], top to bottom.',
        'Mirroring every row then sends the left column to the right column. Top row → right column: exactly what a quarter turn clockwise does.',
      ],
      note: 'A tile at (r, c) goes to (c, r), then to (c, n−1−r): its quarter-turn spot.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Follow the top row: 1 2 3 4',
        cells: start,
        frames: [
          {
            hint: 'Start: the top row 1 2 3 4 (pink). The diagonal 1, 6, 11, 16 is the mirror line.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'pink', style: 'fill' },
              ...[0, 1, 2, 3].map((i): Marks[number] => ({
                r: i,
                c: i,
                tone: 'purple',
                style: 'ring',
              })),
            ],
          },
          {
            hint: 'After the diagonal flip: 1 2 3 4 runs down the left column.',
            values: flipped,
            fresh: true,
            marks: [
              { r: 0, c: 0, r2: 3, tone: 'pink', style: 'fill' },
              ...[0, 1, 2, 3].map((i): Marks[number] => ({
                r: i,
                c: i,
                tone: 'purple',
                style: 'ring',
              })),
            ],
          },
          {
            hint: 'After mirroring each row: 1 2 3 4 runs down the right column. A quarter turn!',
            values: turned,
            fresh: true,
            marks: [{ r: 0, c: 3, r2: 3, tone: 'pink', style: 'fill' }],
            say: { text: 'top row → right column = 90° clockwise', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'flip',
      label: 'Pass 1: the flip',
      title: 'Swap across the diagonal',
      tone: 'purple',
      body: [
        'The tiles on the [[purple|diagonal]] stay put. Every other tile swaps with its mirror: (row, column) ↔ (column, row).',
        'column starts at row + 1, so each pair is swapped **once**. Swapping it twice would undo it.',
      ],
      note: 'A crossed-out number is a tile that just swapped away.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Pass 1: mat[row][column] ↔ mat[column][row]',
        cells: start,
        frames: [
          {
            hint: 'The diagonal 1, 6, 11, 16 stays put. The other 12 tiles make 6 mirror pairs.',
            marks: diagonal,
          },
          {
            hint: 'row 0, column 1: swap 2 and 5.',
            values: [
              [1, 5, 3, 4],
              [2, 6, 7, 8],
              [9, 10, 11, 12],
              [13, 14, 15, 16],
            ],
            marks: flipMarks(1),
            arrows: [{ from: [0, 1], to: [1, 0], tone: 'orange', label: '2 ↔ 5' }],
            board: [{ label: 'row, column', value: '0, 1' }],
          },
          {
            hint: 'row 0, column 2: swap 3 and 9.',
            values: [
              [1, 5, 9, 4],
              [2, 6, 7, 8],
              [3, 10, 11, 12],
              [13, 14, 15, 16],
            ],
            marks: flipMarks(2),
            arrows: [{ from: [0, 2], to: [2, 0], tone: 'orange', label: '3 ↔ 9' }],
            board: [{ label: 'row, column', value: '0, 2' }],
          },
          {
            hint: 'row 0, column 3: swap 4 and 13. Row 0 now holds the old column 0.',
            values: [
              [1, 5, 9, 13],
              [2, 6, 7, 8],
              [3, 10, 11, 12],
              [4, 14, 15, 16],
            ],
            marks: flipMarks(3),
            arrows: [{ from: [0, 3], to: [3, 0], tone: 'orange', label: '4 ↔ 13' }],
            board: [{ label: 'row, column', value: '0, 3' }],
          },
          {
            hint: 'row 1 starts at column 2: swap 7 and 10.',
            values: [
              [1, 5, 9, 13],
              [2, 6, 10, 8],
              [3, 7, 11, 12],
              [4, 14, 15, 16],
            ],
            marks: flipMarks(4),
            arrows: [{ from: [1, 2], to: [2, 1], tone: 'orange', label: '7 ↔ 10' }],
            board: [{ label: 'row, column', value: '1, 2' }],
          },
          {
            hint: 'row 1, column 3: swap 8 and 14.',
            values: [
              [1, 5, 9, 13],
              [2, 6, 10, 14],
              [3, 7, 11, 12],
              [4, 8, 15, 16],
            ],
            marks: flipMarks(5),
            arrows: [{ from: [1, 3], to: [3, 1], tone: 'orange', label: '8 ↔ 14' }],
            board: [{ label: 'row, column', value: '1, 3' }],
          },
          {
            hint: 'row 2, column 3: swap 12 and 15.',
            values: flipped,
            marks: flipMarks(6),
            arrows: [{ from: [2, 3], to: [3, 2], tone: 'orange', label: '12 ↔ 15' }],
            board: [{ label: 'row, column', value: '2, 3' }],
          },
          {
            hint: 'row 3: column would start at 4, past the edge. No swaps: the flip is done.',
            marks: [
              ...diagonal,
              ...swaps.flatMap(([r, c]): Marks => [
                { r, c, tone: 'green', style: 'done' },
                { r: c, c: r, tone: 'green', style: 'done' },
              ]),
            ],
            board: [{ label: 'swaps', value: '6', tone: 'purple' }],
            say: { text: 'every row is now an old column', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'mirror',
      label: 'Pass 2: the mirror',
      title: 'Reverse every row',
      tone: 'pink',
      body: [
        'Now each row is mirrored. left starts at 0 and right at 3: swap them, step both inward, swap again. They pass each other after two swaps.',
      ],
      note: 'In a row of odd length, the middle tile would stay put.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Pass 2: mirror each row',
        cells: flipped,
        frames: [
          {
            hint: 'After pass 1. Each row will swap its ends, then the two tiles inside.',
            marks: [
              { r: 0, c: 0, r2: 3, tone: 'blue', style: 'ring' },
              { r: 0, c: 3, r2: 3, tone: 'blue', style: 'ring' },
            ],
          },
          {
            hint: 'Row 0: swap 1 ↔ 13, then 5 ↔ 9. It now reads 13 9 5 1.',
            values: [
              [13, 9, 5, 1],
              [2, 6, 10, 14],
              [3, 7, 11, 15],
              [4, 8, 12, 16],
            ],
            marks: mirrorMarks(0),
            arrows: [
              { from: [0, 0], to: [0, 3], tone: 'pink' },
              { from: [0, 1], to: [0, 2], tone: 'pink' },
            ],
            board: [
              { label: 'row', value: '0' },
              { label: 'swaps', value: '1 ↔ 13, 5 ↔ 9', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 1: swap 2 ↔ 14, then 6 ↔ 10. It reads 14 10 6 2.',
            values: [
              [13, 9, 5, 1],
              [14, 10, 6, 2],
              [3, 7, 11, 15],
              [4, 8, 12, 16],
            ],
            marks: mirrorMarks(1),
            arrows: [
              { from: [1, 0], to: [1, 3], tone: 'pink' },
              { from: [1, 1], to: [1, 2], tone: 'pink' },
            ],
            board: [
              { label: 'row', value: '1' },
              { label: 'swaps', value: '2 ↔ 14, 6 ↔ 10', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 2: swap 3 ↔ 15, then 7 ↔ 11. It reads 15 11 7 3.',
            values: [
              [13, 9, 5, 1],
              [14, 10, 6, 2],
              [15, 11, 7, 3],
              [4, 8, 12, 16],
            ],
            marks: mirrorMarks(2),
            arrows: [
              { from: [2, 0], to: [2, 3], tone: 'pink' },
              { from: [2, 1], to: [2, 2], tone: 'pink' },
            ],
            board: [
              { label: 'row', value: '2' },
              { label: 'swaps', value: '3 ↔ 15, 7 ↔ 11', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 3: swap 4 ↔ 16, then 8 ↔ 12. It reads 16 12 8 4. The picture is turned!',
            values: turned,
            marks: mirrorMarks(3),
            arrows: [
              { from: [3, 0], to: [3, 3], tone: 'pink' },
              { from: [3, 1], to: [3, 2], tone: 'pink' },
            ],
            board: [
              { label: 'row', value: '3' },
              { label: 'swaps', value: '4 ↔ 16, 8 ↔ 12', tone: 'pink' },
            ],
            say: { text: 'a quarter turn, in place', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Check the turned picture',
      tone: 'pink',
      body: [
        'Quick check: the old left column read **bottom to top** — 13 9 5 1 — is now the [[pink|top row]]. The old top row 1 2 3 4 is now the [[teal|right column]].',
      ],
      note: 'Answer, row by row: 13 9 5 1 · 14 10 6 2 · 15 11 7 3 · 16 12 8 4.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'A quarter turn clockwise',
        cells: turned,
        frames: [
          {
            hint: 'Pink top row 13 9 5 1 was the left column. Ringed right column 1 2 3 4 was the top row.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'pink', style: 'fill' },
              { r: 0, c: 3, r2: 3, tone: 'teal', style: 'ring' },
            ],
            board: [{ label: 'swaps', value: '6 + 8 = 14, in place', tone: 'green' }],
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
        'The first pair of loops is the diagonal flip; the second pair mirrors each row. Go swaps two tiles in one line, so no spare hand is needed.',
      ],
      note: 'a, b = b, a swaps two tiles at once — Go keeps the spare hand out of sight.',
      scene: {
        kind: 'code',
        code: 'func rotateMatrixBy90Degrees(mat [][]int) {\n\tfor row := 0; row < len(mat); row++ {\n\t\tfor column := row + 1; column < len(mat); column++ {\n\t\t\tmat[row][column], mat[column][row] = mat[column][row], mat[row][column]\n\t\t}\n\t}\n\tfor row := range mat {\n\t\tfor left, right := 0, len(mat[row])-1; left < right; left, right = left+1, right-1 {\n\t\t\tmat[row][left], mat[row][right] = mat[row][right], mat[row][left]\n\t\t}\n\t}\n}\n',
        notes: [
          {
            match: 'for row := 0',
            note: 'pass 1: every row…',
            tone: 'purple',
            role: 'loop',
            why: 'Pass 1 flips the grid across its diagonal, turning rows into columns.',
          },
          {
            match: 'for column := row + 1',
            note: '…only right of the diagonal',
            tone: 'purple',
            role: 'loop',
            why: 'Starting at row + 1 swaps each pair once; doing both halves would swap them back.',
          },
          {
            match: 'mat[row][column], mat[column][row] =',
            note: 'swap across the diagonal',
            tone: 'orange',
            role: 'move',
            why: 'Tile (0,1) = 2 trades with (1,0) = 5; 6 swaps turn the rows into columns.',
          },
          {
            match: 'for row := range mat',
            note: 'pass 2: every row',
            tone: 'pink',
            role: 'loop',
            why: 'The flip leaves each row backwards from the turn we want, so every row is mirrored.',
          },
          {
            match: 'for left, right := 0',
            note: 'two ends, stepping inward',
            tone: 'blue',
            role: 'loop',
            why: 'Two fingers meet in the middle, so each row of 4 needs only 2 swaps.',
          },
          {
            match: 'mat[row][left], mat[row][right] =',
            note: 'swap the ends: mirror the row',
            tone: 'pink',
            role: 'move',
            why: 'Row 1 5 9 13 becomes 13 9 5 1; flip plus mirror is a clockwise quarter turn, in place.',
          },
        ],
        cost: {
          time: 'two passes over the n × n tiles → O(n²)',
          space: 'swaps in place, no second frame → O(1)',
        },
      },
    },
  ],
};

export default spec;
