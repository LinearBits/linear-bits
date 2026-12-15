import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: mat = [[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16]]
 *        → [[13,9,5,1],[14,10,6,2],[15,11,7,3],[16,12,8,4]].
 *
 * Instrumented trace of the reference solution (n = 4, one 4-way swap per (i, j)):
 *   i=0 j=0  (0,0)(3,0)(3,3)(0,3) held 1 13 16 4  tmp=1
 *            step by step: (0,0)=13 · (3,0)=16 · (3,3)=4 · (0,3)=tmp 1
 *            → [[13,2,3,1],[5,6,7,8],[9,10,11,12],[16,14,15,4]]
 *   i=0 j=1  (0,1)(2,0)(3,2)(1,3) held 2 9 15 8   tmp=2
 *            → [[13,9,3,1],[5,6,7,2],[15,10,11,12],[16,14,8,4]]
 *   i=0 j=2  (0,2)(1,0)(3,1)(2,3) held 3 5 14 12  tmp=3
 *            → [[13,9,5,1],[14,6,7,2],[15,10,11,3],[16,12,8,4]]
 *   i=1 j=1  (1,1)(2,1)(2,2)(1,2) held 6 10 11 7  tmp=6
 *            → [[13,9,5,1],[14,10,6,2],[15,11,7,3],[16,12,8,4]]
 */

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

const afterFirst = [
  [13, 2, 3, 1],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [16, 14, 15, 4],
];

const outerDone = [
  [13, 9, 5, 1],
  [14, 6, 7, 2],
  [15, 10, 11, 3],
  [16, 12, 8, 4],
];

const turned = [
  [13, 9, 5, 1],
  [14, 10, 6, 2],
  [15, 11, 7, 3],
  [16, 12, 8, 4],
];

const outerRing = [
  { r: 0, c: 0, c2: 3, tone: 'orange', style: 'fill' },
  { r: 3, c: 0, c2: 3, tone: 'orange', style: 'fill' },
  { r: 1, c: 0, r2: 2, tone: 'orange', style: 'fill' },
  { r: 1, c: 3, r2: 2, tone: 'orange', style: 'fill' },
] as const;

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-rotate-matrix-by-90-degrees',
  title: 'How Rotate Matrix works',
  kicker: 'Turn a tile picture a quarter turn, four tiles at a time, with one spare hand',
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
        footer: 'Lift tiles, drop them in their new spots.',
      },
    },
    {
      id: 'two-ways',
      label: 'Copy or cycle',
      title: 'A second frame, or a four-tile cycle?',
      tone: 'pink',
      body: [
        'Easy way: build the turned picture in a **second frame**, then copy it back. That needs room for another 16 tiles.',
        'The trick: tiles move in groups of [[green|four]]. Lift one tile into your hand, slide the other three along, and drop the held tile in the last gap.',
      ],
      note: 'A 4-tile cycle needs only one spare hand: the variable tmp.',
      scene: {
        kind: 'cards',
        headline: 'Where to put the tiles while you move them?',
        cards: [
          {
            title: 'Second frame',
            lines: ['build the turned copy', 'then copy it back', 'n × n extra tiles'],
            value: '+n²',
            tone: 'orange',
            icon: 'box',
          },
          {
            title: '4-tile cycles',
            lines: ['hold one tile in tmp', 'slide three along', 'drop tmp in the gap'],
            value: 'O(1)',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Four corners',
      title: 'Tiles travel in loops of four',
      tone: 'orange',
      body: [
        'A quarter turn sends each corner to the next corner: top-left → top-right → bottom-right → bottom-left → top-left.',
        'Every other tile is in a loop of four too. The [[orange|outer ring]] has 12 tiles (3 loops), the [[purple|inner ring]] has 4 (1 loop).',
      ],
      note: 'In general: a tile at (row r, col c) lands at (row c, col n−1−r).',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'The corners swap round clockwise',
        cells: start,
        frames: [
          {
            hint: 'Corners 1, 4, 16, 13 move one corner clockwise. Outer ring orange, inner ring purple.',
            marks: [
              ...outerRing,
              { r: 1, c: 1, r2: 2, c2: 2, tone: 'purple', style: 'fill' },
              { r: 0, c: 0, tone: 'red', style: 'ring' },
              { r: 0, c: 3, tone: 'red', style: 'ring' },
              { r: 3, c: 3, tone: 'red', style: 'ring' },
              { r: 3, c: 0, tone: 'red', style: 'ring' },
            ],
            arrows: [
              { from: [0, 0], to: [0, 3], tone: 'red', label: '1' },
              { from: [0, 3], to: [3, 3], tone: 'red', label: '4' },
              { from: [3, 3], to: [3, 0], tone: 'red', label: '16' },
              { from: [3, 0], to: [0, 0], tone: 'red', label: '13' },
            ],
            board: [
              { label: 'outer ring', value: '12 tiles, 3 loops', tone: 'orange' },
              { label: 'inner ring', value: '4 tiles, 1 loop', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'close-up',
      label: 'One loop, up close',
      title: 'One loop with one spare hand',
      tone: 'purple',
      body: [
        'Ring i = 0, tile j = 0: the four corners. Watch the order — it goes **backwards** round the loop, so each tile is lifted just before its spot is filled.',
      ],
      note: 'For a moment 13 is in two places. That is fine: the next move overwrites the old one.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'i = 0, j = 0: the four corners',
        cells: start,
        frames: [
          {
            hint: 'Lift the top-left 1 into the spare hand: tmp = 1.',
            marks: [
              { r: 0, c: 0, tone: 'purple', style: 'ring' },
              { r: 3, c: 0, tone: 'faint', style: 'ring' },
              { r: 3, c: 3, tone: 'faint', style: 'ring' },
              { r: 0, c: 3, tone: 'faint', style: 'ring' },
            ],
            board: [
              { label: 'i, j', value: '0, 0' },
              { label: 'tmp', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Top-left gets the bottom-left tile: (0, 0) = 13.',
            values: [
              [13, 2, 3, 4],
              [5, 6, 7, 8],
              [9, 10, 11, 12],
              [13, 14, 15, 16],
            ],
            marks: [{ r: 0, c: 0, tone: 'orange', style: 'fill' }],
            arrows: [{ from: [3, 0], to: [0, 0], tone: 'orange', label: '13' }],
            board: [
              { label: 'i, j', value: '0, 0' },
              { label: 'tmp', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Bottom-left gets the bottom-right tile: (3, 0) = 16.',
            values: [
              [13, 2, 3, 4],
              [5, 6, 7, 8],
              [9, 10, 11, 12],
              [16, 14, 15, 16],
            ],
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'done' },
              { r: 3, c: 0, tone: 'orange', style: 'fill' },
            ],
            arrows: [{ from: [3, 3], to: [3, 0], tone: 'orange', label: '16' }],
            board: [
              { label: 'i, j', value: '0, 0' },
              { label: 'tmp', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Bottom-right gets the top-right tile: (3, 3) = 4.',
            values: [
              [13, 2, 3, 4],
              [5, 6, 7, 8],
              [9, 10, 11, 12],
              [16, 14, 15, 4],
            ],
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'done' },
              { r: 3, c: 0, tone: 'green', style: 'done' },
              { r: 3, c: 3, tone: 'orange', style: 'fill' },
            ],
            arrows: [{ from: [0, 3], to: [3, 3], tone: 'orange', label: '4' }],
            board: [
              { label: 'i, j', value: '0, 0' },
              { label: 'tmp', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Top-right gets the tile in the spare hand: (0, 3) = tmp = 1. Loop done!',
            values: afterFirst,
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'done' },
              { r: 3, c: 0, tone: 'green', style: 'done' },
              { r: 3, c: 3, tone: 'green', style: 'done' },
              { r: 0, c: 3, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'i, j', value: '0, 0' },
              { label: 'tmp', value: '1 → placed', tone: 'purple' },
            ],
            say: { text: 'four tiles moved, one spare hand', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'outer-ring',
      label: 'The outer ring',
      title: 'Finish the outer ring',
      tone: 'orange',
      body: [
        'Ring 0 has three loops: j = 0, 1, 2. Each loop starts at the next tile along the top row and moves four tiles at once.',
        'A crossed-out number is a tile that just moved away.',
      ],
      note: 'j stops at n − i − 2 = 2: the top-right corner already moved in loop j = 0.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Ring 0: loops j = 1 and j = 2',
        cells: afterFirst,
        frames: [
          {
            hint: 'After loop j = 0 the four corners are in place.',
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'done' },
              { r: 0, c: 3, tone: 'green', style: 'done' },
              { r: 3, c: 3, tone: 'green', style: 'done' },
              { r: 3, c: 0, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'i, j', value: '0, 0 done' }],
          },
          {
            hint: 'Loop j = 1: 2 → right side, 8 → bottom, 15 → left side, 9 → top.',
            values: [
              [13, 9, 3, 1],
              [5, 6, 7, 2],
              [15, 10, 11, 12],
              [16, 14, 8, 4],
            ],
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'done' },
              { r: 0, c: 3, tone: 'green', style: 'done' },
              { r: 3, c: 3, tone: 'green', style: 'done' },
              { r: 3, c: 0, tone: 'green', style: 'done' },
              { r: 0, c: 1, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'orange', style: 'fill' },
              { r: 3, c: 2, tone: 'orange', style: 'fill' },
              { r: 2, c: 0, tone: 'orange', style: 'fill' },
            ],
            arrows: [
              { from: [0, 1], to: [1, 3], tone: 'orange', label: '2' },
              { from: [1, 3], to: [3, 2], tone: 'orange', label: '8' },
              { from: [3, 2], to: [2, 0], tone: 'orange', label: '15' },
              { from: [2, 0], to: [0, 1], tone: 'orange', label: '9' },
            ],
            board: [
              { label: 'i, j', value: '0, 1' },
              { label: 'tmp', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'Loop j = 2: 3 → right side, 12 → bottom, 14 → left side, 5 → top.',
            values: outerDone,
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'green', style: 'done' },
              { r: 0, c: 3, r2: 1, tone: 'green', style: 'done' },
              { r: 3, c: 2, c2: 3, tone: 'green', style: 'done' },
              { r: 2, c: 0, r2: 3, tone: 'green', style: 'done' },
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 2, c: 3, tone: 'orange', style: 'fill' },
              { r: 3, c: 1, tone: 'orange', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
            ],
            arrows: [
              { from: [0, 2], to: [2, 3], tone: 'orange', label: '3' },
              { from: [2, 3], to: [3, 1], tone: 'orange', label: '12' },
              { from: [3, 1], to: [1, 0], tone: 'orange', label: '14' },
              { from: [1, 0], to: [0, 2], tone: 'orange', label: '5' },
            ],
            board: [
              { label: 'i, j', value: '0, 2' },
              { label: 'tmp', value: '3', tone: 'purple' },
            ],
            say: { text: 'outer ring turned: 3 loops, 12 tiles', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'inner-ring',
      label: 'The inner ring',
      title: 'The inner ring is one loop',
      tone: 'purple',
      body: [
        'Ring i = 1 is the 2 × 2 middle. j runs from 1 to n − i − 2 = 1: a single loop of its four tiles.',
        'Then i would be 2, but the loop only runs while i < n / 2 = 2. Every ring is turned.',
      ],
      note: 'An odd-sized frame has a middle tile that is its own loop — it never moves.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Ring 1: one loop, j = 1',
        cells: outerDone,
        frames: [
          {
            hint: 'The outer ring is done. The middle still reads 6 7 / 10 11.',
            marks: [
              ...outerRing.map((mark) => ({ ...mark, tone: 'green', style: 'done' }) as const),
              { r: 1, c: 1, r2: 2, c2: 2, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'i, j', value: '1, 1' }],
          },
          {
            hint: 'Loop: 6 → right, 7 → down, 11 → left, 10 → up. The picture is turned!',
            values: turned,
            marks: [
              ...outerRing.map((mark) => ({ ...mark, tone: 'green', style: 'done' }) as const),
              { r: 1, c: 1, r2: 2, c2: 2, tone: 'purple', style: 'fill' },
            ],
            arrows: [
              { from: [1, 1], to: [1, 2], tone: 'purple', label: '6' },
              { from: [1, 2], to: [2, 2], tone: 'purple', label: '7' },
              { from: [2, 2], to: [2, 1], tone: 'purple', label: '11' },
              { from: [2, 1], to: [1, 1], tone: 'purple', label: '10' },
            ],
            board: [
              { label: 'i, j', value: '1, 1' },
              { label: 'tmp', value: '6', tone: 'purple' },
            ],
            say: { text: '4 loops × 4 tiles = all 16 moved once', tone: 'green' },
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
            board: [{ label: 'tiles moved', value: '16, in place', tone: 'green' }],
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
        'i picks the ring, j picks the loop inside it, and the five lines in the middle are the spare-hand dance: lift, slide, slide, slide, drop.',
      ],
      note: 'Each tile is moved exactly once.',
      scene: {
        kind: 'code',
        code: 'func rotateMatrixBy90Degrees(mat [][]int) {\n\tn := len(mat)\n\tfor i := 0; i < n/2; i++ {\n\t\tfor j := i; j < n-i-1; j++ {\n\t\t\ttmp := mat[i][j]\n\t\t\tmat[i][j] = mat[n-j-1][i]\n\t\t\tmat[n-j-1][i] = mat[n-i-1][n-j-1]\n\t\t\tmat[n-i-1][n-j-1] = mat[j][n-i-1]\n\t\t\tmat[j][n-i-1] = tmp\n\t\t}\n\t}\n}\n',
        notes: [
          {
            match: 'n := len(mat)',
            note: 'the picture is n × n: 4',
            tone: 'teal',
            role: 'setup',
            why: "Every tile's new spot is worked out from n.",
          },
          {
            match: 'for i := 0; i < n/2',
            note: 'one pass per ring, outside in',
            tone: 'orange',
            role: 'loop',
            why: 'A 4 × 4 picture has 2 rings; i = 2 would be past the middle.',
          },
          {
            match: 'for j := i; j < n-i-1',
            note: 'one loop per tile along the top',
            tone: 'orange',
            role: 'loop',
            why: 'The last top tile is the next corner, already moved by the j = i loop — so stop one early.',
          },
          {
            match: 'tmp := mat[i][j]',
            note: 'lift the top tile into the spare hand',
            tone: 'purple',
            role: 'setup',
            why: 'Its spot is about to be overwritten, so it is held (the 1 on the first loop).',
          },
          {
            match: 'mat[i][j] = mat[n-j-1][i]',
            note: 'top ← left side',
            tone: 'orange',
            role: 'move',
            why: 'Going backwards round the loop, each tile is lifted just before its spot is filled: 13 to the top-left.',
          },
          {
            match: 'mat[n-j-1][i] = mat[n-i-1][n-j-1]',
            note: 'left side ← bottom',
            tone: 'orange',
            role: 'move',
            why: 'The left spot was just emptied, so the bottom tile (16) slides in.',
          },
          {
            match: 'mat[n-i-1][n-j-1] = mat[j][n-i-1]',
            note: 'bottom ← right side',
            tone: 'orange',
            role: 'move',
            why: 'The bottom spot is free now; the right tile (4) slides in.',
          },
          {
            match: 'mat[j][n-i-1] = tmp',
            note: 'right side ← the held tile',
            tone: 'purple',
            role: 'store',
            why: 'The last gap gets the tile from the spare hand: 1 lands top-right.',
          },
        ],
        cost: {
          time: 'every tile moves once → O(n²)',
          space: 'one spare hand (tmp) → O(1)',
        },
      },
    },
  ],
};

export default spec;
