import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 4 × 5 map
 *   1 1 0 0 0
 *   1 1 0 0 1
 *   0 0 1 0 1
 *   0 0 0 1 1   → 3 islands.
 */

const sea: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '4'],
};

const map = [
  [1, 1, 0, 0, 0],
  [1, 1, 0, 0, 1],
  [0, 0, 1, 0, 1],
  [0, 0, 0, 1, 1],
];

const afterFirst = [
  [0, 0, 0, 0, 0],
  [0, 0, 0, 0, 1],
  [0, 0, 1, 0, 1],
  [0, 0, 0, 1, 1],
];

const spec: ScribbleSpec = {
  itemId: 'number-of-islands',
  title: 'How Number of Islands works',
  kicker: 'A pirate map, nine squares of land, and a habit of sinking things',
  steps: [
    {
      id: 'story',
      label: 'The pirate map',
      title: 'How many islands?',
      tone: 'teal',
      body: [
        'A pirate map is a grid of squares: [[green|1 = land]], [[blue|0 = water]].',
        'Land squares that touch **side by side** (up, down, left, right) are one island. Squares touching only at a corner are not. How many islands are there?',
      ],
      note: 'Diagonal touching doesn’t count — boats can sail between corners.',
      scene: {
        kind: 'story',
        headline: 'Count the islands on the map',
        props: [
          { icon: 'island', label: 'Land', sub: 'a 1 on the map', tone: 'green', badge: '1' },
          { icon: 'water', label: 'Water', sub: 'a 0 on the map', tone: 'blue', badge: '0' },
          { icon: 'flag', label: 'Islands', sub: 'how many?', tone: 'pink' },
        ],
        footer: 'Touching side by side = the same island.',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'Nine squares of land',
      tone: 'blue',
      body: [
        'Here is our 4 × 5 map. There are 9 land squares, but they clump together into groups.',
        'Look at (2, 2) and (3, 3): they touch only at a corner, so they are on **different** islands.',
      ],
      note: 'A square is written (row, column), counting from 0.',
      scene: {
        ...sea,
        headline: '9 land squares — how many islands?',
        cells: map,
        frames: [
          {
            hint: 'Land is shaded green. (2, 2) and (3, 3) only touch at a corner.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 4, r2: 3, c2: 4, tone: 'green', style: 'fill' },
              { r: 3, c: 3, tone: 'green', style: 'fill' },
              { r: 2, c: 2, tone: 'green', style: 'fill' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Count or sink',
      title: 'Count the land squares?',
      tone: 'pink',
      body: [
        'Adding up the 1s gives 9 — that counts **squares**, not islands.',
        'Better: scan the map, and the moment you land on a 1, count one island and then [[blue|sink the whole island]] (turn all its 1s into 0s). You can never count it again.',
      ],
      note: 'Like Battleship: one hit, and the whole ship goes down.',
      scene: {
        kind: 'cards',
        headline: 'Squares are not islands',
        cards: [
          {
            title: 'Count the 1s',
            lines: ['add up every land square', 'gets 9', 'but the map has 3 islands'],
            value: '9 ✗',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Count + sink',
            lines: ['hit land? count 1 island', 'then sink all of it', 'never counted twice'],
            value: '3 ✓',
            tone: 'green',
            icon: 'island',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'spread',
      label: 'The sinking spreads',
      title: 'The sinking spreads',
      tone: 'orange',
      body: [
        'Sinking one square isn’t enough: the rest of the island must go too. So a sunk square tells its **four neighbours** to sink as well.',
        'Each neighbour does the same. Water, an already-sunk square, or the edge of the map just stops the spread.',
      ],
      note: 'The code always tries down, up, right, left — in that order.',
      scene: {
        ...sea,
        headline: 'A square passes the sinking to 4 sides',
        cells: map,
        frames: [
          {
            hint: 'From (1, 1), the sinking tries down, then up, then right, then left.',
            marks: [
              { r: 1, c: 1, tone: 'orange', style: 'fill' },
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
            ],
            arrows: [
              { from: [1, 1], to: [2, 1], tone: 'blue', label: '1 down' },
              { from: [1, 1], to: [0, 1], tone: 'blue', label: '2 up' },
              { from: [1, 1], to: [1, 2], tone: 'blue', label: '3 right' },
              { from: [1, 1], to: [1, 0], tone: 'blue', label: '4 left' },
            ],
            say: { text: 'water or the map’s edge? the spread stops', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'first-island',
      label: 'Sink island 1',
      title: 'Sink the first island',
      tone: 'green',
      body: [
        'Scan row by row from the top-left. The very first square is land, so the count becomes 1 — then we sink.',
        'Watch the sinking crawl: each square turns into 0 and passes it on.',
      ],
      note: 'A crossed-out 1 means that square was just sunk.',
      scene: {
        ...sea,
        headline: 'Hit land → count it → sink it',
        cells: map,
        frames: [
          {
            hint: 'Scan starts at (0, 0): land! Islands: 1.',
            marks: [{ r: 0, c: 0, tone: 'orange', style: 'ring' }],
            board: [{ label: 'islands', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Sink (0, 0) — it becomes 0. Spread down first: (1, 0) is land.',
            values: [
              [0, 1, 0, 0, 0],
              [1, 1, 0, 0, 1],
              [0, 0, 1, 0, 1],
              [0, 0, 0, 1, 1],
            ],
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [0, 0], to: [1, 0], tone: 'orange', label: 'down' }],
            board: [{ label: 'islands', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Sink (1, 0). Down is water, up is already sunk. Right: (1, 1) is land.',
            values: [
              [0, 1, 0, 0, 0],
              [0, 1, 0, 0, 1],
              [0, 0, 1, 0, 1],
              [0, 0, 0, 1, 1],
            ],
            marks: [
              { r: 0, c: 0, r2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [1, 0], to: [1, 1], tone: 'orange', label: 'right' }],
            board: [{ label: 'islands', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Sink (1, 1). Down is water. Up: (0, 1) is land.',
            values: [
              [0, 1, 0, 0, 0],
              [0, 0, 0, 0, 1],
              [0, 0, 1, 0, 1],
              [0, 0, 0, 1, 1],
            ],
            marks: [
              { r: 0, c: 0, r2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 1, tone: 'green', style: 'fill' },
              { r: 0, c: 1, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [1, 1], to: [0, 1], tone: 'orange', label: 'up' }],
            board: [{ label: 'islands', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Sink (0, 1). Every side is water or sunk, so the spread stops. Island 1 is gone.',
            values: afterFirst,
            marks: [{ r: 0, c: 0, r2: 1, c2: 1, tone: 'green', style: 'fill' }],
            board: [{ label: 'islands', value: '1', tone: 'pink' }],
            say: { text: '4 squares sunk, 1 island counted', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'keep-scanning',
      label: 'Keep scanning',
      title: 'Keep scanning, keep sinking',
      tone: 'purple',
      body: [
        'Back to the scan, right after (0, 0). Island 1 is all water now, so the scan glides past it.',
        'Notice the order: the scan meets (1, 4) **before** (2, 2), because row 1 comes before row 2.',
      ],
      note: 'Every square is scanned once, and sunk at most once.',
      scene: {
        ...sea,
        headline: 'Island 1 is already under water',
        cells: afterFirst,
        frames: [
          {
            hint: 'Everything up to (1, 3) is water now — then (1, 4) is land! Islands: 2.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 4, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'islands', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Sink (1, 4). Spread down: (2, 4) is land.',
            values: [
              [0, 0, 0, 0, 0],
              [0, 0, 0, 0, 0],
              [0, 0, 1, 0, 1],
              [0, 0, 0, 1, 1],
            ],
            marks: [
              { r: 0, c: 0, r2: 1, c2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 4, tone: 'purple', style: 'fill' },
              { r: 2, c: 4, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [1, 4], to: [2, 4], tone: 'orange', label: 'down' }],
            board: [{ label: 'islands', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Sink (2, 4). Down again: (3, 4) is land.',
            values: [
              [0, 0, 0, 0, 0],
              [0, 0, 0, 0, 0],
              [0, 0, 1, 0, 0],
              [0, 0, 0, 1, 1],
            ],
            marks: [
              { r: 0, c: 0, r2: 1, c2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 4, r2: 2, tone: 'purple', style: 'fill' },
              { r: 3, c: 4, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [2, 4], to: [3, 4], tone: 'orange', label: 'down' }],
            board: [{ label: 'islands', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Sink (3, 4). Down and right are off the map, up is sunk. Left: (3, 3) is land.',
            values: [
              [0, 0, 0, 0, 0],
              [0, 0, 0, 0, 0],
              [0, 0, 1, 0, 0],
              [0, 0, 0, 1, 0],
            ],
            marks: [
              { r: 0, c: 0, r2: 1, c2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 4, r2: 3, tone: 'purple', style: 'fill' },
              { r: 3, c: 3, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [3, 4], to: [3, 3], tone: 'orange' }],
            board: [{ label: 'islands', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Sink (3, 3). Nothing left to spread to: island 2 is gone.',
            values: [
              [0, 0, 0, 0, 0],
              [0, 0, 0, 0, 0],
              [0, 0, 1, 0, 0],
              [0, 0, 0, 0, 0],
            ],
            marks: [
              { r: 0, c: 0, r2: 1, c2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 4, r2: 3, tone: 'purple', style: 'fill' },
              { r: 3, c: 3, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'islands', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Scan on: (2, 0) and (2, 1) are water, then (2, 2) is land! Islands: 3.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 4, r2: 3, tone: 'purple', style: 'fill' },
              { r: 3, c: 3, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'islands', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Sink (2, 2). All four sides are water: island 3 is gone at once.',
            values: [
              [0, 0, 0, 0, 0],
              [0, 0, 0, 0, 0],
              [0, 0, 0, 0, 0],
              [0, 0, 0, 0, 0],
            ],
            marks: [
              { r: 0, c: 0, r2: 1, c2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 4, r2: 3, tone: 'purple', style: 'fill' },
              { r: 3, c: 3, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'teal', style: 'fill' },
            ],
            board: [{ label: 'islands', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Scan the rest: (2, 3) to (3, 4) are all water now. Done!',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 4, r2: 3, tone: 'purple', style: 'fill' },
              { r: 3, c: 3, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'teal', style: 'fill' },
            ],
            board: [{ label: 'islands', value: '3', tone: 'pink' }],
            say: { text: 'The whole map is sea — 3 islands counted', tone: 'pink' },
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
        'Colour each island by the order it was found: [[green|green]], [[purple|purple]], [[teal|teal]]. That makes [[pink|3]] islands.',
        'The lonely square at (2, 2) is its own island — the land at (1, 1) and (3, 3) only touches it at a corner.',
      ],
      note: 'Answer: 3. (The code sinks the map as it goes, so the grid ends up all 0s.)',
      scene: {
        ...sea,
        headline: 'Three islands',
        cells: map,
        frames: [
          {
            hint: 'Island 1 (green), island 2 (purple), island 3 (teal).',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 4, r2: 3, tone: 'purple', style: 'fill' },
              { r: 3, c: 3, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'teal', style: 'fill' },
              { r: 2, c: 2, tone: 'teal', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '3 islands', tone: 'pink' }],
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
        'Two loops scan the map. One helper does the sinking: it sinks a square, then calls itself on the four neighbours.',
      ],
      note: 'Sinking changes the map itself, so no separate “visited” grid is needed.',
      scene: {
        kind: 'code',
        code: "func numIslands(grid [][]byte) int {\n\tm, n := len(grid), len(grid[0])\n\tcnt := 0\n\tfor r := 0; r < m; r++ {\n\t\tfor c := 0; c < n; c++ {\n\t\t\tif grid[r][c] == '1' {\n\t\t\t\tcnt++\n\t\t\t\tbtFloodFill(grid, m, n, r, c)\n\t\t\t}\n\t\t}\n\t}\n\treturn cnt\n}\n\nfunc btFloodFill(grid [][]byte, m, n, r, c int) {\n\tif r < 0 || r >= m || c < 0 || c >= n || grid[r][c] != '1' {\n\t\treturn\n\t}\n\tgrid[r][c] = '0'\n\tbtFloodFill(grid, m, n, r+1, c)\n\tbtFloodFill(grid, m, n, r-1, c)\n\tbtFloodFill(grid, m, n, r, c+1)\n\tbtFloodFill(grid, m, n, r, c-1)\n}\n",
        notes: [
          {
            match: 'm, n := len(grid), len(grid[0])',
            note: 'the map: m rows, n columns',
            tone: 'blue',
            role: 'setup',
            why: '4 rows and 5 columns bound the scan and the sinking.',
          },
          {
            match: 'cnt := 0',
            note: 'islands found so far',
            tone: 'pink',
            role: 'setup',
            why: 'Goes up once per island, never per square.',
          },
          {
            match: 'for r := 0; r < m; r++ {',
            note: 'scan row by row…',
            tone: 'orange',
            role: 'loop',
            why: 'Every square must be looked at, or an island could be missed.',
          },
          {
            match: 'for c := 0; c < n; c++ {',
            note: '…square by square',
            tone: 'orange',
            role: 'loop',
            why: 'Row order is why (1, 4) is found before (2, 2).',
          },
          {
            match: "if grid[r][c] == '1' {",
            note: 'land that hasn’t sunk: a new island!',
            tone: 'green',
            role: 'compare',
            why: 'Every earlier island is already sunk, so any 1 left belongs to a new one.',
          },
          {
            match: 'cnt++',
            note: 'count it',
            tone: 'pink',
            role: 'update',
            why: '1, then 2, then 3.',
          },
          {
            match: 'btFloodFill(grid, m, n, r, c)',
            note: 'then sink the whole island',
            tone: 'blue',
            role: 'recurse',
            why: 'Sinking every square of it means the scan can never count it twice.',
          },
          {
            match: 'return cnt',
            note: 'the number of islands',
            tone: 'pink',
            role: 'result',
            why: 'Each island was counted once and sunk at once, so later scans never count it again: 3.',
          },
          {
            match: "if r < 0 || r >= m || c < 0 || c >= n || grid[r][c] != '1' {",
            note: 'off the map, or not land? stop',
            tone: 'red',
            role: 'guard',
            why: 'Water, sunk land and the map’s edge all stop the spread.',
          },
          {
            match: 'return',
            note: 'nothing to sink here',
            tone: 'red',
            role: 'guard',
            why: 'Back to the square that asked.',
          },
          {
            match: "grid[r][c] = '0'",
            note: 'sink this square',
            tone: 'blue',
            role: 'store',
            why: 'Sunk before spreading, so the neighbours can’t send the sinking back here forever.',
          },
          {
            match: 'btFloodFill(grid, m, n, r+1, c)',
            note: 'spread down…',
            tone: 'orange',
            role: 'recurse',
            why: 'Islands join only side by side, so just four directions.',
          },
          {
            match: 'btFloodFill(grid, m, n, r-1, c)',
            note: '…up…',
            tone: 'orange',
            role: 'recurse',
            why: 'Up too, since part of the island may lie above.',
          },
          {
            match: 'btFloodFill(grid, m, n, r, c+1)',
            note: '…right…',
            tone: 'orange',
            role: 'recurse',
            why: 'Land to the right, like the rest of a row of land, belongs to the same island.',
          },
          {
            match: 'btFloodFill(grid, m, n, r, c-1)',
            note: '…and left',
            tone: 'orange',
            role: 'recurse',
            why: 'Corners are never tried, so (2, 2) stays a separate island.',
          },
        ],
        cost: {
          time: 'each square scanned once, sunk at most once → O(m × n)',
          space: 'the sinking calls can pile up m × n deep → O(m × n)',
        },
      },
    },
  ],
};

export default spec;
