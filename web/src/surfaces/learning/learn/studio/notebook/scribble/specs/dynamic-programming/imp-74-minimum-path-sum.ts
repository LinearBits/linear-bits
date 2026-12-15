import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: grid [[1,3,1],[1,5,1],[4,2,1]] → 7 (right, right, down, down). */

const floor = [
  [1, 3, 1],
  [1, 5, 1],
  [4, 2, 1],
];

const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2'],
};

const edgesDone = [
  [1, 4, 5],
  [2, 5, 1],
  [6, 2, 1],
];

const filled = [
  [1, 4, 5],
  [2, 7, 6],
  [6, 8, 7],
];

const spec: ScribbleSpec = {
  itemId: 'imp-74-minimum-path-sum',
  title: 'How Minimum Path Sum works',
  kicker: 'A midnight snack run across a floor of creaky tiles',
  steps: [
    {
      id: 'story',
      label: 'Midnight snack',
      title: 'Sneak to the fridge',
      tone: 'teal',
      body: [
        'It’s midnight and you want a snack. The hallway floor is a 3 × 3 grid of tiles, and each tile [[orange|creaks]] with a loudness from 1 to 5.',
        'Start on the top-left tile by your door and finish on the bottom-right tile by the [[pink|fridge]], stepping only **right** or **down**. Which route makes the least total noise?',
      ],
      note: 'The start and finish tiles creak too — they count.',
      scene: {
        kind: 'story',
        headline: 'Quietest route to the fridge?',
        props: [
          { icon: 'door', label: 'Your door', sub: 'top-left tile', tone: 'teal' },
          { icon: 'map', label: 'Creaky tiles', sub: 'only → or ↓', tone: 'orange' },
          { icon: 'box', label: 'The fridge', sub: 'bottom-right tile', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Add up the creaks along the route. Smallest wins.',
      },
    },
    {
      id: 'greedy',
      label: 'The greedy trap',
      title: 'Always step on the quieter tile?',
      tone: 'pink',
      body: [
        'The obvious plan: at every tile, step onto the quieter of your two next tiles. From the start, down (1) beats right (3)…',
        '…then down onto the loud 4 (it still beats the 5), then along the bottom: [[red|9]] in total. Starting with the 3 leads to a much quieter route: [[green|7]].',
      ],
      note: 'Choosing the best single step can walk you into a trap later.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Greedy steps vs the quiet route',
        cells: floor,
        frames: [
          {
            hint: 'Greedy: 1 → down 1 → down 4 → right 2 → right 1 = 9.',
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 0],
                [2, 1],
                [2, 2],
              ],
              tone: 'red',
            },
            marks: [{ r: 2, c: 0, tone: 'red', style: 'ring' }],
            board: [{ label: 'greedy', value: '9 creaks', tone: 'red' }],
          },
          {
            hint: 'Better: 1 → right 3 → right 1 → down 1 → down 1 = 7.',
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [1, 2],
                [2, 2],
              ],
              tone: 'green',
            },
            board: [
              { label: 'greedy', value: '9 creaks', tone: 'red' },
              { label: 'better', value: '7 creaks', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Too many routes',
      title: 'Add up every route?',
      tone: 'pink',
      body: [
        'We could add up every route and keep the quietest. A 3 × 3 floor only has 6 routes. But the number of routes explodes as the floor grows.',
      ],
      note: 'A 20 × 20 floor has over 35 billion routes.',
      scene: {
        kind: 'growth',
        headline: 'Routes across the floor',
        icon: 'person',
        rows: [
          { left: '3 × 3', right: '6 routes' },
          { left: '10 × 10', right: '48,620 routes' },
          { left: '20 × 20', right: '35,345,263,800' },
        ],
        mood: 'worried',
        footer: 'We need each tile to be worked out just once.',
      },
    },
    {
      id: 'idea',
      label: 'Above or left',
      title: 'The quietest way onto a tile',
      tone: 'orange',
      body: [
        'You can only step onto a tile from [[blue|above]] or from the [[green|left]]. So the quietest route to a tile = its own creak + the **quieter** of those two routes.',
        'The code writes these totals straight **into the grid**, over the creak numbers.',
      ],
      note: 'total(tile) = creak(tile) + min(total above, total left)',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Own creak + the quieter way in',
        cells: edgesDone,
        frames: [
          {
            hint: 'Middle tile creaks 5. Above route is 4, left route is 2 → 5 + 2 = 7.',
            values: [
              [1, 4, 5],
              [2, 7, 1],
              [6, 2, 1],
            ],
            marks: [{ r: 1, c: 1, tone: 'yellow', style: 'fill' }],
            arrows: [
              { from: [0, 1], to: [1, 1], tone: 'blue', label: '4' },
              { from: [1, 0], to: [1, 1], tone: 'green', label: '2 ✓' },
            ],
            say: { text: '5 + min(4, 2) = 7', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'The edges',
      title: 'Edges first',
      tone: 'green',
      body: [
        'A tile on the left edge can only be reached from above, and a tile on the top edge only from the left. So the code adds those up first: [[blue|down the left column]], then [[green|across the top row]].',
      ],
      note: 'Each crossed-out number is a creak being replaced by a route total.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Left column, then top row',
        cells: floor,
        frames: [
          {
            hint: 'The start tile’s route is just its own creak: 1.',
            marks: [{ r: 0, c: 0, tone: 'teal', style: 'ring' }],
          },
          {
            hint: 'Left column, row 1: 1 + 1 above = 2.',
            values: [
              [1, 3, 1],
              [2, 5, 1],
              [4, 2, 1],
            ],
            marks: [{ r: 1, c: 0, tone: 'yellow', style: 'fill' }],
            arrows: [{ from: [0, 0], to: [1, 0], tone: 'blue' }],
          },
          {
            hint: 'Left column, row 2: 4 + 2 above = 6.',
            values: [
              [1, 3, 1],
              [2, 5, 1],
              [6, 2, 1],
            ],
            marks: [{ r: 2, c: 0, tone: 'yellow', style: 'fill' }],
            arrows: [{ from: [1, 0], to: [2, 0], tone: 'blue' }],
          },
          {
            hint: 'Top row, column 1: 3 + 1 on the left = 4.',
            values: [
              [1, 4, 1],
              [2, 5, 1],
              [6, 2, 1],
            ],
            marks: [{ r: 0, c: 1, tone: 'yellow', style: 'fill' }],
            arrows: [{ from: [0, 0], to: [0, 1], tone: 'green' }],
          },
          {
            hint: 'Top row, column 2: 1 + 4 on the left = 5.',
            values: edgesDone,
            marks: [{ r: 0, c: 2, tone: 'yellow', style: 'fill' }],
            arrows: [{ from: [0, 1], to: [0, 2], tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'inside',
      label: 'The inside',
      title: 'Then the inside, row by row',
      tone: 'green',
      body: [
        'Every inside tile adds the **smaller** of the totals [[blue|above]] and on the [[green|left]] to its own creak. Row by row, left to right.',
      ],
      note: 'The ✓ marks the quieter way in.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Own creak + min(above, left)',
        cells: edgesDone,
        frames: [
          {
            hint: 'Tile (1, 1): 5 + min(4, 2) = 7.',
            values: [
              [1, 4, 5],
              [2, 7, 1],
              [6, 2, 1],
            ],
            marks: [{ r: 1, c: 1, tone: 'yellow', style: 'fill' }],
            arrows: [
              { from: [0, 1], to: [1, 1], tone: 'blue', label: '4' },
              { from: [1, 0], to: [1, 1], tone: 'green', label: '2 ✓' },
            ],
          },
          {
            hint: 'Tile (1, 2): 1 + min(5, 7) = 6.',
            values: [
              [1, 4, 5],
              [2, 7, 6],
              [6, 2, 1],
            ],
            marks: [{ r: 1, c: 2, tone: 'yellow', style: 'fill' }],
            arrows: [
              { from: [0, 2], to: [1, 2], tone: 'blue', label: '5 ✓' },
              { from: [1, 1], to: [1, 2], tone: 'green', label: '7' },
            ],
          },
          {
            hint: 'Tile (2, 1): 2 + min(7, 6) = 8.',
            values: [
              [1, 4, 5],
              [2, 7, 6],
              [6, 8, 1],
            ],
            marks: [{ r: 2, c: 1, tone: 'yellow', style: 'fill' }],
            arrows: [
              { from: [1, 1], to: [2, 1], tone: 'blue', label: '7' },
              { from: [2, 0], to: [2, 1], tone: 'green', label: '6 ✓' },
            ],
          },
          {
            hint: 'The fridge tile (2, 2): 1 + min(6, 8) = 7. The quietest total is 7!',
            values: filled,
            marks: [
              { r: 2, c: 2, tone: 'pink', style: 'fill' },
              { r: 2, c: 2, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [1, 2], to: [2, 2], tone: 'blue', label: '6 ✓' },
              { from: [2, 1], to: [2, 2], tone: 'green', label: '8' },
            ],
            say: { text: 'quietest route: 7 creaks', tone: 'pink' },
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
        'The fridge tile says [[pink|7]]. Walk backwards, always to the neighbour with the smaller total, and you find the route: right, right, down, down.',
        'Its creaks: 1 + 3 + 1 + 1 + 1 = 7 — quieter than the greedy 9.',
      ],
      note: 'Answer: 7.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Follow the smaller totals back',
        cells: filled,
        frames: [
          {
            hint: '7 ← 6 above ← 5 above ← 4 on the left ← 1, the start.',
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [1, 2],
                [2, 2],
              ],
              tone: 'green',
            },
            marks: [{ r: 2, c: 2, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'route', value: '→ → ↓ ↓', tone: 'green' },
              { label: 'answer', value: '7', tone: 'pink' },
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
        'Three little loops: the left column, the top row, then the inside. The grid itself is the scrap paper — no extra table.',
      ],
      note: 'Every tile is added to exactly once.',
      scene: {
        kind: 'code',
        code: 'func minPathSumInMatrix(grid [][]int) int {\n\tm, n := len(grid), len(grid[0])\n\tfor r := 1; r < m; r++ {\n\t\tgrid[r][0] += grid[r-1][0]\n\t}\n\tfor c := 1; c < n; c++ {\n\t\tgrid[0][c] += grid[0][c-1]\n\t}\n\tfor r := 1; r < m; r++ {\n\t\tfor c := 1; c < n; c++ {\n\t\t\tgrid[r][c] += min(grid[r-1][c], grid[r][c-1])\n\t\t}\n\t}\n\treturn grid[m-1][n-1]\n}\n',
        notes: [
          {
            match: 'm, n := len(grid)',
            note: 'a 3 × 3 floor',
            tone: 'teal',
            role: 'setup',
            why: 'The totals are written straight into the grid, so we only need its size.',
          },
          {
            match: 'for r := 1; r < m; r++ {',
            note: 'down the left column',
            tone: 'blue',
            role: 'loop',
            why: 'A left-edge tile can only be reached from above, so its total is easy.',
          },
          {
            match: 'grid[r][0] += grid[r-1][0]',
            note: 'left column: add the total above',
            tone: 'blue',
            role: 'update',
            why: 'Only one route exists down the left edge: 1, then 1 + 1 = 2, then 2 + 4 = 6.',
          },
          {
            match: 'for c := 1; c < n; c++ {',
            note: 'across the top row',
            tone: 'green',
            role: 'loop',
            why: 'A top-edge tile can only be reached from the left.',
          },
          {
            match: 'grid[0][c] += grid[0][c-1]',
            note: 'top row: add the total on the left',
            tone: 'green',
            role: 'update',
            why: 'The top row becomes 1, 4, 5 — the quiet route the greedy plan missed.',
          },
          {
            match: 'for r := 1; r < m; r++ {',
            note: 'inside tiles, row by row…',
            tone: 'orange',
            role: 'loop',
            why: 'Row by row means the tile above is already a total.',
          },
          {
            match: 'for c := 1; c < n; c++ {',
            note: '…left to right',
            tone: 'orange',
            role: 'loop',
            why: 'Left to right means the tile on the left is a total too.',
          },
          {
            match: 'grid[r][c] += min(',
            note: 'own creak + quieter of above, left',
            tone: 'orange',
            role: 'update',
            why: 'You can only arrive from [[blue|above]] or the [[green|left]], so take the quieter route in.',
          },
          {
            match: 'return grid[m-1][n-1]',
            note: 'the fridge tile',
            tone: 'pink',
            role: 'result',
            why: 'The fridge tile now holds the quietest total: [[pink|7]], quieter than the greedy 9.',
          },
        ],
        cost: {
          time: 'every tile once → O(m × n)',
          space: 'totals written into the grid itself → O(1) extra',
        },
      },
    },
  ],
};

export default spec;
