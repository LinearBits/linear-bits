import type { GridFrame, ScribbleSpec, SpecCell, SpecTone } from '../../../spec/scribbleSpec';

/*
 * Example: grid [[1,0,2,0,1],[0,0,0,0,0],[0,0,1,0,0]] → 7 (lot row 1, col 2), the reference
 * spec's map. Houses A = (0,0), B = (0,4), C = (2,2); the pond is the 2 at (0,2).
 * A's ripple walks on 0s and writes −1 (rings 1–6), B's walks on −1s and writes −2 (rings 1–6),
 * C's walks on −2s and writes −3 (rings 1–3). Final totals: row 0 9 _ 9, row 1 9 8 7 8 9,
 * row 2 10 9 _ 9 10; all 11 lots show −3, best 7.
 * Extra tiny map [[1,0,2,0,1]] → −1 shows the skip: B looks for −1 but its neighbour still
 * shows 0 (A never reached it), so B walks nowhere and no lot shows the final mark −2.
 * Every frame's cells below come from an instrumented run of the Go code.
 */

const e = '';

const map: SpecCell[][] = [
  ['A', e, '~', e, 'B'],
  [e, e, e, e, e],
  [e, e, 'C', e, e],
];

/* Cells: the map's marks (columns 0–4) | total steps so far (columns 5–9). */
const snap = {
  start: [
    ['A', 0, '~', 0, 'B', 'A', 0, '~', 0, 'B'],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 'C', 0, 0, 0, 0, 'C', 0, 0],
  ],
  a1: [
    ['A', -1, '~', 0, 'B', 'A', 1, '~', 0, 'B'],
    [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0],
    [0, 0, 'C', 0, 0, 0, 0, 'C', 0, 0],
  ],
  a2: [
    ['A', -1, '~', 0, 'B', 'A', 1, '~', 0, 'B'],
    [-1, -1, 0, 0, 0, 1, 2, 0, 0, 0],
    [-1, 0, 'C', 0, 0, 2, 0, 'C', 0, 0],
  ],
  a3: [
    ['A', -1, '~', 0, 'B', 'A', 1, '~', 0, 'B'],
    [-1, -1, -1, 0, 0, 1, 2, 3, 0, 0],
    [-1, -1, 'C', 0, 0, 2, 3, 'C', 0, 0],
  ],
  a4: [
    ['A', -1, '~', 0, 'B', 'A', 1, '~', 0, 'B'],
    [-1, -1, -1, -1, 0, 1, 2, 3, 4, 0],
    [-1, -1, 'C', 0, 0, 2, 3, 'C', 0, 0],
  ],
  a5: [
    ['A', -1, '~', -1, 'B', 'A', 1, '~', 5, 'B'],
    [-1, -1, -1, -1, -1, 1, 2, 3, 4, 5],
    [-1, -1, 'C', -1, 0, 2, 3, 'C', 5, 0],
  ],
  a6: [
    ['A', -1, '~', -1, 'B', 'A', 1, '~', 5, 'B'],
    [-1, -1, -1, -1, -1, 1, 2, 3, 4, 5],
    [-1, -1, 'C', -1, -1, 2, 3, 'C', 5, 6],
  ],
  b2: [
    ['A', -1, '~', -2, 'B', 'A', 1, '~', 6, 'B'],
    [-1, -1, -1, -2, -2, 1, 2, 3, 6, 6],
    [-1, -1, 'C', -1, -2, 2, 3, 'C', 5, 8],
  ],
  b4: [
    ['A', -1, '~', -2, 'B', 'A', 1, '~', 6, 'B'],
    [-1, -2, -2, -2, -2, 1, 6, 6, 6, 6],
    [-1, -1, 'C', -2, -2, 2, 3, 'C', 8, 8],
  ],
  b6: [
    ['A', -2, '~', -2, 'B', 'A', 6, '~', 6, 'B'],
    [-2, -2, -2, -2, -2, 6, 6, 6, 6, 6],
    [-2, -2, 'C', -2, -2, 8, 8, 'C', 8, 8],
  ],
  c1: [
    ['A', -2, '~', -2, 'B', 'A', 6, '~', 6, 'B'],
    [-2, -2, -3, -2, -2, 6, 6, 7, 6, 6],
    [-2, -3, 'C', -3, -2, 8, 9, 'C', 9, 8],
  ],
  c2: [
    ['A', -2, '~', -2, 'B', 'A', 6, '~', 6, 'B'],
    [-2, -3, -3, -3, -2, 6, 8, 7, 8, 6],
    [-3, -3, 'C', -3, -3, 10, 9, 'C', 9, 10],
  ],
  c3: [
    ['A', -3, '~', -3, 'B', 'A', 9, '~', 9, 'B'],
    [-3, -3, -3, -3, -3, 9, 8, 7, 8, 9],
    [-3, -3, 'C', -3, -3, 10, 9, 'C', 9, 10],
  ],
  tiny0: [['A', 0, '~', 0, 'B', 'A', 0, '~', 0, 'B']],
  tiny1: [['A', -1, '~', 0, 'B', 'A', 1, '~', 0, 'B']],
} satisfies Record<string, SpecCell[][]>;
const ring = {
  a1: [
    [0, 1],
    [1, 0],
  ],
  a2: [
    [1, 1],
    [2, 0],
  ],
  a3: [
    [1, 2],
    [2, 1],
  ],
  a4: [[1, 3]],
  a5: [
    [1, 4],
    [2, 3],
    [0, 3],
  ],
  a6: [[2, 4]],
  b1: [
    [0, 3],
    [1, 4],
  ],
  b2: [
    [1, 3],
    [2, 4],
  ],
  b3: [
    [1, 2],
    [2, 3],
  ],
  b4: [[1, 1]],
  b5: [
    [1, 0],
    [2, 1],
    [0, 1],
  ],
  b6: [[2, 0]],
  c1: [
    [2, 3],
    [2, 1],
    [1, 2],
  ],
  c2: [
    [2, 4],
    [1, 3],
    [2, 0],
    [1, 1],
  ],
  c3: [
    [1, 4],
    [0, 3],
    [1, 0],
    [0, 1],
  ],
  tiny1: [[0, 1]],
} satisfies Record<string, [number, number][]>;

const panels = [e, e, 'mark', e, e, e, e, 'sum', e, e];

type Mark = NonNullable<GridFrame['marks']>[number];
/** Shade the same lots on both panels. */
const lots = (cells: [number, number][], tone: SpecTone): Mark[] =>
  cells.flatMap(([r, c]): Mark[] => [
    { r, c, tone, style: 'fill' },
    { r, c: c + 5, tone, style: 'fill' },
  ]);
const house = (r: number, c: number, tone: SpecTone): Mark[] => [
  { r, c, tone, style: 'ring' },
  { r, c: c + 5, tone, style: 'ring' },
];

const spec: ScribbleSpec = {
  itemId: 'imp-0-07-shortest-distance-from-all-buildings',
  solution: {
    approachId: 'progressive-grid-marking',
    label: 'Progressive grid marking',
    file: 'variants/progressive-grid-marking.go',
  },
  title: 'All Buildings by lowering a mark',
  kicker: 'The map itself counts the houses that reached each lot: 0, then −1, −2, −3',
  steps: [
    {
      id: 'story',
      label: 'The treehouse',
      title: 'Where should the treehouse go?',
      tone: 'teal',
      body: [
        'Three friends live in houses [[teal|A]], [[teal|B]] and [[teal|C]] on a small grid of lots. There is a [[blue|pond]] you can’t cross.',
        'Build a treehouse on an empty lot so that the **total** number of steps all three friends walk to get there is as small as possible.',
      ],
      note: 'Steps go up, down, left or right, through empty lots only — not through houses or the pond.',
      scene: {
        kind: 'story',
        headline: 'Smallest total walk for all three friends',
        props: [
          { icon: 'house', label: 'Three houses', sub: 'A, B and C', tone: 'teal' },
          { icon: 'water', label: 'A pond', sub: 'no walking here', tone: 'blue' },
          { icon: 'tree', label: 'Treehouse', sub: 'on an empty lot', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'walk', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'go round', tone: 'faint', dashed: true },
        ],
        footer: 'This time: the map itself remembers who got where.',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'Draw the lots',
      tone: 'blue',
      body: [
        'The grid has 3 rows and 5 columns. Houses are letters, the pond is [[blue|~]], and the 11 blank boxes are empty lots.',
        'Which blank box has the smallest total walk from A, B and C?',
      ],
      note: 'In the code: 0 = empty lot, 1 = house, 2 = pond.',
      scene: {
        kind: 'grid',
        headline: '11 empty lots to choose from',
        cells: map,
        frames: [
          {
            hint: 'Three houses, one pond, eleven empty lots.',
            marks: [
              { r: 0, c: 0, tone: 'teal', style: 'fill' },
              { r: 0, c: 4, tone: 'teal', style: 'fill' },
              { r: 2, c: 2, tone: 'teal', style: 'fill' },
              { r: 0, c: 2, tone: 'blue', style: 'fill' },
            ],
          },
        ],
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Extra grids, or marks on the map?',
      tone: 'pink',
      body: [
        'The main way gives each house’s ripple a fresh “seen” grid, plus one more grid counting how many houses reached each lot.',
        'This way needs neither. Each ripple [[purple|lowers the lot’s own number]] on the map, and only walks on lots showing the current mark — so a lot an earlier house missed is skipped by every later ripple.',
      ],
      note: 'Same O(B·R·C) time (B houses, an R × C map) and less memory. The catch: the input map is changed — every lot a ripple walked keeps a negative mark.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to know who reached a lot',
        cards: [
          {
            title: 'Seen + reach',
            lines: ['fresh seen grid per house', 'count houses per lot', 'the main way'],
            value: 'O(B·R·C)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Lower the mark',
            lines: ['the map counts the houses', '0 → −1 → −2 → −3', 'skip lots others missed'],
            value: 'O(B·R·C)',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
        footer: 'Here we follow the falling mark.',
      },
    },
    {
      id: 'idea',
      label: 'The falling mark',
      title: 'A lot’s number counts its visitors',
      tone: 'purple',
      body: [
        'Every empty lot starts at 0. Each house’s ripple [[purple|lowers]] every lot it reaches by one, so −2 means “two houses got here”.',
        'House number k only walks on lots showing −(k − 1): lots that **every** earlier house reached.',
      ],
      note: 'A lot some house can’t reach keeps its old number, and from then on no ripple will step on it.',
      scene: {
        kind: 'array',
        headline: 'What a lot’s number means',
        rows: [
          { label: 'lot shows', values: [0, -1, -2, -3] },
          { label: 'reached by', values: ['none', 'A', 'A B', 'all'] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'A lot shows 0 until some house reaches it.',
            marks: [
              { row: 0, from: 0, tone: 'purple', style: 'ring' },
              { row: 1, from: 0, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: 'A’s ripple walks only on 0s and turns each lot it reaches into −1.',
            marks: [{ row: 1, from: 1, tone: 'orange', style: 'fill' }],
            hops: [{ row: 0, from: 0, to: 1, tone: 'orange', label: 'A' }],
          },
          {
            hint: 'B’s ripple walks only on −1s and turns them into −2.',
            marks: [{ row: 1, from: 2, tone: 'purple', style: 'fill' }],
            hops: [{ row: 0, from: 1, to: 2, tone: 'purple', label: 'B' }],
          },
          {
            hint: 'C walks only on −2s. A lot left showing −3 was reached by every house.',
            marks: [
              { row: 0, from: 3, tone: 'green', style: 'done' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            hops: [{ row: 0, from: 2, to: 3, tone: 'green', label: 'C' }],
            say: { text: 'the final mark = reached by all three', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'ripple-a',
      label: 'Ripple from A',
      title: 'House A: walk on 0s, write −1',
      tone: 'orange',
      body: [
        'Left: the map’s numbers. Right: each lot’s [[green|total]] steps so far. A’s ripple (BFS) spreads ring by ring; each ring is **one more step**.',
        'Every lot it touches drops from 0 to [[orange|−1]] and gets that ring’s step count added to its total.',
      ],
      note: 'Dropping to −1 also works as A’s “seen” mark: a −1 is no longer a 0, so A never steps on it twice.',
      scene: {
        kind: 'grid',
        headline: 'Left: the marks · right: total steps',
        colLabels: panels,
        gaps: { cols: [4] },
        cells: snap.start,
        frames: [
          {
            hint: 'House A starts with mark 0: its ripple may only step on lots showing 0.',
            marks: house(0, 0, 'orange'),
            board: [{ label: 'mark', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Ring 1: two lots show 0 → each drops to −1 and gets 1 step.',
            values: snap.a1,
            marks: [...house(0, 0, 'orange'), ...lots(ring.a1, 'orange')],
            board: [{ label: 'mark', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Ring 2: two more lots drop to −1, 2 steps each.',
            values: snap.a2,
            marks: lots(ring.a2, 'orange'),
            board: [{ label: 'mark', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Ring 3: the middle lot and the one beside C, 3 steps.',
            values: snap.a3,
            marks: lots(ring.a3, 'orange'),
            board: [{ label: 'mark', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Ring 4: the pond and house C block the way, so only one lot is new.',
            values: snap.a4,
            marks: [...lots(ring.a4, 'orange'), { r: 0, c: 2, tone: 'blue', style: 'cross' }],
            board: [{ label: 'mark', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Ring 5: three lots around the right side, 5 steps.',
            values: snap.a5,
            marks: lots(ring.a5, 'orange'),
            board: [{ label: 'mark', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Ring 6: the far corner, 6 steps. Ring 7 finds no 0s: A is done.',
            values: snap.a6,
            marks: lots(ring.a6, 'orange'),
            board: [{ label: 'mark', value: '0 → −1', tone: 'orange' }],
            say: { text: 'every lot A reached now shows −1', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'ripple-b',
      label: 'Ripple from B',
      title: 'House B: walk on −1s, write −2',
      tone: 'purple',
      body: [
        'B’s ripple is the same, but it looks for [[purple|−1]] — lots A reached — and lowers each to −2.',
        'Here A reached every lot, so B can walk everywhere. Two rings per picture this time.',
      ],
      note: 'Totals now hold A’s steps plus B’s.',
      scene: {
        kind: 'grid',
        headline: 'Left: the marks · right: total steps',
        colLabels: panels,
        gaps: { cols: [4] },
        cells: snap.a6,
        frames: [
          {
            hint: 'House B, mark −1: its ripple only steps on lots showing −1.',
            marks: house(0, 4, 'purple'),
            board: [{ label: 'mark', value: '−1', tone: 'purple' }],
          },
          {
            hint: 'Rings 1 and 2: four lots near B drop to −2; totals grow by 1 and by 2.',
            values: snap.b2,
            marks: [...lots(ring.b1, 'purple'), ...lots(ring.b2, 'purple')],
            board: [{ label: 'mark', value: '−1', tone: 'purple' }],
          },
          {
            hint: 'Rings 3 and 4: three more lots drop to −2; totals grow by 3 and by 4.',
            values: snap.b4,
            marks: [...lots(ring.b3, 'purple'), ...lots(ring.b4, 'purple')],
            board: [{ label: 'mark', value: '−1', tone: 'purple' }],
          },
          {
            hint: 'Rings 5 and 6: the last four lots. Ring 7 finds no −1s: B is done.',
            values: snap.b6,
            marks: [...lots(ring.b5, 'purple'), ...lots(ring.b6, 'purple')],
            board: [{ label: 'mark', value: '−1 → −2', tone: 'purple' }],
            say: { text: 'funny: the whole middle row totals 6', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'ripple-c',
      label: 'Ripple from C',
      title: 'House C: walk on −2s, write −3',
      tone: 'green',
      body: [
        'C’s ripple looks for [[green|−2]]: lots both A and B reached. C sits in the middle, so it needs just 3 rings.',
      ],
      note: 'After C, a lot showing −3 has been reached by all three houses.',
      scene: {
        kind: 'grid',
        headline: 'Left: the marks · right: total steps',
        colLabels: panels,
        gaps: { cols: [4] },
        cells: snap.b6,
        frames: [
          {
            hint: 'House C, mark −2: it only steps on lots both A and B reached.',
            marks: house(2, 2, 'green'),
            board: [{ label: 'mark', value: '−2', tone: 'green' }],
          },
          {
            hint: 'Ring 1: the three lots next to C drop to −3 and get +1.',
            values: snap.c1,
            marks: [...house(2, 2, 'green'), ...lots(ring.c1, 'green')],
            board: [{ label: 'mark', value: '−2', tone: 'green' }],
          },
          {
            hint: 'Ring 2: four more lots drop to −3, +2 each.',
            values: snap.c2,
            marks: lots(ring.c2, 'green'),
            board: [{ label: 'mark', value: '−2', tone: 'green' }],
          },
          {
            hint: 'Ring 3: the last four lots, +3 each. Ring 4 finds nothing: C is done.',
            values: snap.c3,
            marks: lots(ring.c3, 'green'),
            board: [{ label: 'mark', value: '−2 → −3', tone: 'green' }],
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
        'Scan the map for lots showing the final mark, [[green|−3]]: reached by all three houses. Here that is all 11 lots.',
        'The smallest total among them is [[pink|7]], the middle lot: A walks 3, B walks 3, C walks 1. Same spot as the main way.',
      ],
      note: 'Answer: 7',
      scene: {
        kind: 'grid',
        headline: 'Build the treehouse here',
        colLabels: panels,
        gaps: { cols: [4] },
        cells: snap.c3,
        frames: [
          {
            hint: 'Among the lots showing −3, the middle one has the smallest total: 7.',
            marks: [
              { r: 1, c: 2, tone: 'pink', style: 'ring' },
              { r: 1, c: 7, tone: 'pink', style: 'fill' },
              { r: 1, c: 7, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'final mark', value: '−3', tone: 'green' },
              { label: 'answer', value: '7', tone: 'pink' },
            ],
            say: { text: '3 + 3 + 1 = 7', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'cut-off',
      label: 'A cut-off lot',
      title: 'Why the falling mark matters',
      tone: 'red',
      body: [
        'On our map every lot was reached by every house. Here is a tiny map where the [[blue|pond]] cuts the lots apart.',
        'A reaches only the left lot. B looks for −1, but its neighbour still shows 0 — so B won’t even step on it. The main way would walk it and rule it out at the end; the mark skips it straight away.',
      ],
      note: 'No lot shows the final mark, −2, so the answer is −1.',
      scene: {
        kind: 'grid',
        headline: 'House, lot, pond, lot, house',
        colLabels: panels,
        gaps: { cols: [4] },
        cells: snap.tiny0,
        frames: [
          {
            hint: 'Both lots start at 0. House A goes first, with mark 0.',
            marks: house(0, 0, 'orange'),
            board: [{ label: 'mark', value: '0', tone: 'orange' }],
          },
          {
            hint: 'A’s ring 1: the left lot drops to −1, 1 step. The pond stops the ripple there.',
            values: snap.tiny1,
            marks: [...house(0, 0, 'orange'), ...lots(ring.tiny1, 'orange')],
            board: [{ label: 'mark', value: '0 → −1', tone: 'orange' }],
          },
          {
            hint: 'B looks for −1, but its only neighbour still shows 0. B can’t step anywhere.',
            marks: [...house(0, 4, 'purple'), { r: 0, c: 3, tone: 'red', style: 'cross' }],
            board: [{ label: 'mark', value: '−1 → −2', tone: 'purple' }],
          },
          {
            hint: 'No lot shows the final mark, −2: none reaches both houses. Return −1.',
            marks: [
              { r: 0, c: 1, tone: 'faint', style: 'cross' },
              { r: 0, c: 3, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '−1', tone: 'red' }],
            say: { text: 'lots A missed are never walked again', tone: 'red' },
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
        'One BFS per house, ring by ring. mark is the number the current ripple looks for; each lot it reaches is lowered to mark − 1. The last loop keeps the smallest total among lots showing the final mark.',
      ],
      note: 'The grid you pass in comes back changed: every lot a ripple walked now holds a negative mark.',
      scene: {
        kind: 'code',
        code: 'func shortestDistance(grid [][]int) int {\n\trows, columns := len(grid), len(grid[0])\n\tdistances := make([][]int, rows)\n\tfor row := range distances {\n\t\tdistances[row] = make([]int, columns)\n\t}\n\tmark := 0\n\tdirections := [4][2]int{{0, 1}, {0, -1}, {1, 0}, {-1, 0}}\n\tfor row := 0; row < rows; row++ {\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tif grid[row][column] != 1 {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tqueue := [][2]int{{row, column}}\n\t\t\tdistance := 0\n\t\t\tfor head := 0; head < len(queue); {\n\t\t\t\tlevelEnd := len(queue)\n\t\t\t\tdistance++\n\t\t\t\tfor head < levelEnd {\n\t\t\t\t\tcell := queue[head]\n\t\t\t\t\thead++\n\t\t\t\t\tfor _, direction := range directions {\n\t\t\t\t\t\tnextRow := cell[0] + direction[0]\n\t\t\t\t\t\tnextColumn := cell[1] + direction[1]\n\t\t\t\t\t\tif nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns || grid[nextRow][nextColumn] != mark {\n\t\t\t\t\t\t\tcontinue\n\t\t\t\t\t\t}\n\t\t\t\t\t\tgrid[nextRow][nextColumn] = mark - 1\n\t\t\t\t\t\tdistances[nextRow][nextColumn] += distance\n\t\t\t\t\t\tqueue = append(queue, [2]int{nextRow, nextColumn})\n\t\t\t\t\t}\n\t\t\t\t}\n\t\t\t}\n\t\t\tmark--\n\t\t}\n\t}\n\tbest := 1 << 30\n\tfor row := 0; row < rows; row++ {\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tif grid[row][column] == mark && distances[row][column] < best {\n\t\t\t\tbest = distances[row][column]\n\t\t\t}\n\t\t}\n\t}\n\tif best == 1<<30 {\n\t\treturn -1\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'rows, columns := len(grid), len(grid[0])',
            note: '3 rows, 5 columns',
            tone: 'blue',
            role: 'setup',
            why: 'The map’s size bounds every step a ripple may take.',
          },
          {
            match: 'distances := make([][]int, rows)',
            note: 'running total of steps per lot',
            tone: 'green',
            role: 'setup',
            why: 'The one extra grid this way keeps: each lot’s total walk from every house so far.',
          },
          {
            match: 'for row := range distances {',
            note: 'a row of totals for each map row',
            tone: 'green',
            role: 'loop',
            why: 'Every lot needs its own total, starting at 0.',
          },
          {
            match: 'distances[row] = make([]int, columns)',
            note: 'every total starts at 0',
            tone: 'green',
            role: 'setup',
            why: 'No house has walked anywhere yet.',
          },
          {
            match: 'mark := 0',
            note: 'lots every house so far reached show this',
            tone: 'purple',
            role: 'setup',
            why: 'Empty lots start at 0, so house A walks on 0s. The map itself becomes the “seen” grid.',
          },
          {
            match: 'directions := [4][2]int{{0, 1}, {0, -1}, {1, 0}, {-1, 0}}',
            note: 'right, left, down, up',
            tone: 'blue',
            role: 'setup',
            why: 'One step in each of the four directions; no diagonals.',
          },
          {
            match: 'for row := 0; row < rows; row++ {',
            note: 'scan the map for houses',
            tone: 'teal',
            role: 'loop',
            why: 'Houses are found top to bottom, left to right: A, then B, then C.',
          },
          {
            match: 'for column := 0; column < columns; column++ {',
            note: 'every lot in the row',
            tone: 'teal',
            role: 'loop',
            why: 'Each house starts its own ripple when the scan reaches it.',
          },
          {
            match: 'if grid[row][column] != 1 {',
            note: 'only houses start a ripple',
            tone: 'orange',
            role: 'guard',
            why: 'Lots and the pond don’t walk anywhere; only a 1 is a house.',
          },
          {
            match: 'continue',
            note: 'not a house: keep scanning',
            tone: 'orange',
            role: 'guard',
            why: 'Skip to the next square.',
          },
          {
            match: 'queue := [][2]int{{row, column}}',
            note: 'the ripple starts at the house',
            tone: 'yellow',
            role: 'setup',
            why: 'A queue makes the ripple go ring by ring, one step per ring.',
          },
          {
            match: 'distance := 0',
            note: 'steps walked so far',
            tone: 'orange',
            role: 'setup',
            why: 'Grows by one each ring.',
          },
          {
            match: 'for head := 0; head < len(queue); {',
            note: 'while the ripple has lots to spread from',
            tone: 'yellow',
            role: 'loop',
            why: 'A moving head reads the queue without removing anything.',
          },
          {
            match: 'levelEnd := len(queue)',
            note: 'this ring ends here',
            tone: 'yellow',
            role: 'setup',
            why: 'Everything queued so far is the current ring; new lots belong to the next one.',
          },
          {
            match: 'distance++',
            note: 'next ring: one more step',
            tone: 'orange',
            role: 'update',
            why: 'Every lot this ring touches is one step further than the last ring.',
          },
          {
            match: 'for head < levelEnd {',
            note: 'each lot in this ring',
            tone: 'yellow',
            role: 'loop',
            why: 'A’s ripple takes 6 rings here; C’s, in the middle, only 3.',
          },
          {
            match: 'cell := queue[head]',
            note: 'the lot at the front',
            tone: 'yellow',
            role: 'pop',
            why: 'Spread from it to its four neighbours.',
          },
          {
            match: 'head++',
            note: 'move past it',
            tone: 'yellow',
            role: 'move',
            why: 'The queue is never shortened, only read further along.',
          },
          {
            match: 'for _, direction := range directions {',
            note: 'try all four sides',
            tone: 'blue',
            role: 'loop',
            why: 'Each neighbour may be the next ring’s lot.',
          },
          {
            match: 'nextRow := cell[0] + direction[0]',
            note: 'the neighbour’s row…',
            tone: 'blue',
            role: 'move',
            why: 'One step up, down or nowhere.',
          },
          {
            match: 'nextColumn := cell[1] + direction[1]',
            note: '…and its column',
            tone: 'blue',
            role: 'move',
            why: 'One step left, right or nowhere.',
          },
          {
            match:
              'if nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns || grid[nextRow][nextColumn] != mark {',
            note: 'only step on lots showing the mark',
            tone: 'blue',
            role: 'guard',
            why: 'Off the map, a house, the pond, or a lot an earlier house missed: all fail the mark test at once.',
          },
          {
            match: 'continue',
            note: 'skip that side',
            tone: 'blue',
            role: 'guard',
            why: 'On the tiny map, B finds 0 instead of −1 and walks nowhere.',
          },
          {
            match: 'grid[nextRow][nextColumn] = mark - 1',
            note: 'lower it: one more house got here',
            tone: 'purple',
            role: 'store',
            why: 'Lowering the mark also says “seen”, so this ripple never steps here twice. No fresh grid needed.',
          },
          {
            match: 'distances[nextRow][nextColumn] += distance',
            note: 'add this house’s steps',
            tone: 'green',
            role: 'update',
            why: 'The middle lot gets 3 from A, 3 from B and 1 from C: a total of 7.',
          },
          {
            match: 'queue = append(queue, [2]int{nextRow, nextColumn})',
            note: 'spread from it next ring',
            tone: 'yellow',
            role: 'push',
            why: 'It will reach its own neighbours one step further.',
          },
          {
            match: 'mark--',
            note: 'the next house looks for the lower mark',
            tone: 'purple',
            role: 'update',
            why: 'B walks only on −1s, lots A reached, so lots cut off from A are never walked again.',
          },
          {
            match: 'best := 1 << 30',
            note: 'smallest total so far: huge',
            tone: 'pink',
            role: 'setup',
            why: 'Any real total beats it; if nothing does, no lot works.',
          },
          {
            match: 'for row := 0; row < rows; row++ {',
            note: 'scan every lot again',
            tone: 'pink',
            role: 'loop',
            why: 'Now every ripple is done and the totals are final.',
          },
          {
            match: 'for column := 0; column < columns; column++ {',
            note: 'every lot in the row',
            tone: 'pink',
            role: 'loop',
            why: '11 lots here, all reached by all three houses.',
          },
          {
            match: 'if grid[row][column] == mark && distances[row][column] < best {',
            note: 'reached by all? keep the smallest',
            tone: 'pink',
            role: 'compare',
            why: 'Only lots showing the final mark −3 count; a smaller total wins.',
          },
          {
            match: 'best = distances[row][column]',
            note: 'a new best lot',
            tone: 'pink',
            role: 'update',
            why: 'The middle lot’s 7 beats every other total.',
          },
          {
            match: 'if best == 1<<30 {',
            note: 'no lot ever counted?',
            tone: 'red',
            role: 'compare',
            why: 'On the tiny map no lot shows the final mark, so best is still huge.',
          },
          {
            match: 'return -1',
            note: 'no lot that every house can reach',
            tone: 'red',
            role: 'result',
            why: 'The problem’s answer when the houses are cut apart.',
          },
          {
            match: 'return best',
            note: '7: the treehouse spot',
            tone: 'pink',
            role: 'result',
            why: 'A walks 3, B 3, C 1. Same spot as the main way, with no extra seen or count grids.',
          },
        ],
        cost: {
          time: 'one ripple over the map per house → O(B · R · C)',
          space: 'the totals grid and a queue → O(R · C); map changed',
        },
      },
    },
  ],
};

export default spec;
