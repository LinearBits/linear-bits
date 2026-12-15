import type { GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: 4 × 5 map
 *   1 1 0 0 0
 *   1 1 0 0 1
 *   0 0 1 0 1
 *   0 0 0 1 1   → 3 islands.
 * Traced queue (sides tried down, up, right, left; sunk on joining):
 *   island 1 at (0,0): take (0,0) → queue (1,0) (0,1); take (1,0) → queue (1,1);
 *     take (0,1): (1,1) already sunk; take (1,1); empty.
 *   island 2 at (1,4): (2,4), then (3,4), then (3,3) (left of (3,4)).
 *   island 3 at (2,2): no land around it.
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

const island1 = { r: 0, c: 0, r2: 1, c2: 1, tone: 'green', style: 'fill' } as const;

const goCode =
  "func numIslandsBFS(grid [][]byte) int {\n\tm, n := len(grid), len(grid[0])\n\tcnt := 0\n\tdirs := [4][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}}\n\tfor r := 0; r < m; r++ {\n\t\tfor c := 0; c < n; c++ {\n\t\t\tif grid[r][c] != '1' {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tcnt++\n\t\t\tgrid[r][c] = '0'\n\t\t\tq := [][2]int{{r, c}}\n\t\t\tfor len(q) > 0 {\n\t\t\t\tcur := q[0]\n\t\t\t\tq = q[1:]\n\t\t\t\tfor _, d := range dirs {\n\t\t\t\t\tnr, nc := cur[0]+d[0], cur[1]+d[1]\n\t\t\t\t\tif nr < 0 || nr >= m || nc < 0 || nc >= n || grid[nr][nc] != '1' {\n\t\t\t\t\t\tcontinue\n\t\t\t\t\t}\n\t\t\t\t\tgrid[nr][nc] = '0'\n\t\t\t\t\tq = append(q, [2]int{nr, nc})\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn cnt\n}\n";

const spec: ScribbleSpec = {
  itemId: 'number-of-islands',
  solution: {
    approachId: 'breadth-first-flood-fill',
    label: 'Breadth-first flood fill',
    file: 'variants/bfs.go',
  },
  title: 'Number of Islands with a queue',
  kicker: 'A pirate map, nine squares of land, and a sinking that spreads in ripples',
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
        footer: 'This time: sink each island ripple by ripple, with a queue.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Dive, or queue up?',
      tone: 'pink',
      body: [
        'Both ways scan the map, count an island when they hit land, and then [[blue|sink the whole island]] so it is never counted twice.',
        'The main way sinks by **diving**: sink a square, then call the same sinking on each side, deeper and deeper. This way keeps a [[yellow|queue]]: squares wait in line, and each one taken from the front sinks its land neighbours.',
      ],
      note: 'Same work: every square is scanned once and sunk at most once. The queue just replaces the pile of calls.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to sink an island',
        cards: [
          {
            title: 'Dive and sink',
            lines: ['sink a square', 'call yourself on 4 sides', 'the main way'],
            value: 'O(m × n)',
            tone: 'blue',
            icon: 'island',
          },
          {
            title: 'Queue and sink',
            lines: ['sink it, queue it', 'take the front, queue sides', 'no deep pile of calls'],
            value: 'O(m × n)',
            tone: 'green',
            icon: 'water',
            wins: true,
          },
        ],
        footer: 'Same speed. Here we follow the queue.',
      },
    },
    {
      id: 'ripples',
      label: 'Ripples',
      title: 'The sinking spreads in ripples',
      tone: 'orange',
      body: [
        'Drop a stone in a pond: the ripples grow one ring at a time. The queue sinks an island the same way — first the square you hit, then all its land neighbours, then **their** neighbours.',
        'A square is [[green|sunk the moment it joins the queue]], not when it leaves. So no square can ever join twice.',
      ],
      note: 'Each square tries its sides in the code’s order: down, up, right, left.',
      scene: {
        ...sea,
        headline: 'Island 1 sinks in three ripples',
        cells: map,
        frames: [
          {
            hint: 'Ripple 1 is the square we hit, (0, 0). Ripple 2: its land sides (1, 0) and (0, 1).',
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 0, tone: 'yellow', style: 'fill' },
              { r: 0, c: 1, tone: 'yellow', style: 'fill' },
            ],
            arrows: [
              { from: [0, 0], to: [1, 0], tone: 'orange', label: 'down' },
              { from: [0, 0], to: [0, 1], tone: 'orange', label: 'right' },
            ],
            board: [
              { label: 'ripple 1', value: '(0, 0)', tone: 'orange' },
              { label: 'ripple 2', value: '(1, 0), (0, 1)', tone: 'yellow' },
            ],
          },
          {
            hint: 'Ripple 3: (1, 1), reached from (1, 0). It is already sunk when (0, 1) looks down.',
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 0, tone: 'yellow', style: 'fill' },
              { r: 0, c: 1, tone: 'yellow', style: 'fill' },
              { r: 1, c: 1, tone: 'teal', style: 'fill' },
            ],
            arrows: [
              { from: [1, 0], to: [1, 1], tone: 'teal', label: 'right' },
              { from: [0, 1], to: [1, 1], tone: 'red', label: 'sunk' },
            ],
            board: [
              { label: 'ripple 1', value: '(0, 0)', tone: 'orange' },
              { label: 'ripple 2', value: '(1, 0), (0, 1)', tone: 'yellow' },
              { label: 'ripple 3', value: '(1, 1)', tone: 'teal' },
            ],
            say: { text: 'sunk on joining → never queued twice', tone: 'green' },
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
        'Scan row by row from the top-left. The very first square is land, so the count becomes 1. Sink it and put it in the [[yellow|queue]].',
        'Then repeat: take the front square, and sink and queue every land square beside it.',
      ],
      note: 'A crossed-out 1 means that square was just sunk. The queue strip shows squares as row,column.',
      scene: {
        ...sea,
        headline: 'Hit land → count it → sink and queue',
        cells: map,
        frames: [
          {
            hint: 'Scan starts at (0, 0): land! Islands: 1.',
            marks: [{ r: 0, c: 0, tone: 'orange', style: 'ring' }],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'islands', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Sink (0, 0) — it becomes 0 — and put it in the queue.',
            values: [
              [0, 1, 0, 0, 0],
              [1, 1, 0, 0, 1],
              [0, 0, 1, 0, 1],
              [0, 0, 0, 1, 1],
            ],
            marks: [{ r: 0, c: 0, tone: 'green', style: 'fill' }],
            strip: { label: 'queue', items: ['0,0'] },
            board: [{ label: 'islands', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Take (0, 0). Down (1, 0) and right (0, 1) are land: sink both, queue both.',
            values: [
              [0, 0, 0, 0, 0],
              [0, 1, 0, 0, 1],
              [0, 0, 1, 0, 1],
              [0, 0, 0, 1, 1],
            ],
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'fill' },
              { r: 1, c: 0, tone: 'green', style: 'fill' },
              { r: 0, c: 1, tone: 'green', style: 'fill' },
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
            ],
            arrows: [
              { from: [0, 0], to: [1, 0], tone: 'orange', label: 'down' },
              { from: [0, 0], to: [0, 1], tone: 'orange', label: 'right' },
            ],
            strip: { label: 'queue', items: ['1,0', '0,1'] },
            board: [{ label: 'islands', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Take (1, 0). Down is water, up is sunk. Right: (1, 1) is land — sink, queue.',
            values: afterFirst,
            marks: [{ ...island1 }, { r: 1, c: 0, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [1, 0], to: [1, 1], tone: 'orange', label: 'right' }],
            strip: { label: 'queue', items: ['0,1', '1,1'] },
            board: [{ label: 'islands', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Take (0, 1). Down is (1, 1) — already sunk, so it is not queued again.',
            marks: [{ ...island1 }, { r: 0, c: 1, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [0, 1], to: [1, 1], tone: 'red', label: 'sunk' }],
            strip: { label: 'queue', items: ['1,1'] },
            board: [{ label: 'islands', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Take (1, 1). Every side is water or sunk. The queue is empty: island 1 is gone.',
            marks: [{ ...island1 }, { r: 1, c: 1, tone: 'orange', style: 'ring' }],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'islands', value: '1', tone: 'pink' }],
            say: { text: '4 squares sunk, 1 island counted', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'keep-scanning',
      label: 'Keep scanning',
      title: 'Keep scanning, keep queueing',
      tone: 'purple',
      body: [
        'Back to the scan, right after (0, 0). Island 1 is all water now, so the scan glides past it.',
        'Island 2 is a thin chain, so its ripples are one square each: the queue never holds more than one square at a time.',
      ],
      note: 'Every square is scanned once, and sunk at most once.',
      scene: {
        ...sea,
        headline: 'Island 1 is already under water',
        cells: afterFirst,
        frames: [
          {
            hint: 'Everything up to (1, 3) is water now — then (1, 4) is land! Islands: 2.',
            marks: [{ ...island1 }, { r: 1, c: 4, tone: 'orange', style: 'ring' }],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'islands', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Sink (1, 4) and put it in the queue.',
            values: [
              [0, 0, 0, 0, 0],
              [0, 0, 0, 0, 0],
              [0, 0, 1, 0, 1],
              [0, 0, 0, 1, 1],
            ],
            marks: [{ ...island1 }, { r: 1, c: 4, tone: 'purple', style: 'fill' }],
            strip: { label: 'queue', items: ['1,4'] },
            board: [{ label: 'islands', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Take (1, 4). Down: (2, 4) is land — sink it, queue it.',
            values: [
              [0, 0, 0, 0, 0],
              [0, 0, 0, 0, 0],
              [0, 0, 1, 0, 0],
              [0, 0, 0, 1, 1],
            ],
            marks: [
              { ...island1 },
              { r: 1, c: 4, r2: 2, tone: 'purple', style: 'fill' },
              { r: 1, c: 4, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [1, 4], to: [2, 4], tone: 'orange', label: 'down' }],
            strip: { label: 'queue', items: ['2,4'] },
            board: [{ label: 'islands', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Take (2, 4). Down again: (3, 4) is land — sink it, queue it.',
            values: [
              [0, 0, 0, 0, 0],
              [0, 0, 0, 0, 0],
              [0, 0, 1, 0, 0],
              [0, 0, 0, 1, 0],
            ],
            marks: [
              { ...island1 },
              { r: 1, c: 4, r2: 3, tone: 'purple', style: 'fill' },
              { r: 2, c: 4, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [2, 4], to: [3, 4], tone: 'orange', label: 'down' }],
            strip: { label: 'queue', items: ['3,4'] },
            board: [{ label: 'islands', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Take (3, 4). Down and right are off the map, up is sunk. Left: (3, 3) — sink, queue.',
            values: [
              [0, 0, 0, 0, 0],
              [0, 0, 0, 0, 0],
              [0, 0, 1, 0, 0],
              [0, 0, 0, 0, 0],
            ],
            marks: [
              { ...island1 },
              { r: 1, c: 4, r2: 3, tone: 'purple', style: 'fill' },
              { r: 3, c: 3, tone: 'purple', style: 'fill' },
              { r: 3, c: 4, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [3, 4], to: [3, 3], tone: 'orange', label: 'left' }],
            strip: { label: 'queue', items: ['3,3'] },
            board: [{ label: 'islands', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Take (3, 3). No land around it. The queue is empty: island 2 is gone.',
            marks: [
              { ...island1 },
              { r: 1, c: 4, r2: 3, tone: 'purple', style: 'fill' },
              { r: 3, c: 3, tone: 'purple', style: 'fill' },
              { r: 3, c: 3, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'islands', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Scan on: (2, 0) and (2, 1) are water, then (2, 2) is land! Islands: 3.',
            marks: [
              { ...island1 },
              { r: 1, c: 4, r2: 3, tone: 'purple', style: 'fill' },
              { r: 3, c: 3, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'islands', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Sink (2, 2) and put it in the queue.',
            values: [
              [0, 0, 0, 0, 0],
              [0, 0, 0, 0, 0],
              [0, 0, 0, 0, 0],
              [0, 0, 0, 0, 0],
            ],
            marks: [
              { ...island1 },
              { r: 1, c: 4, r2: 3, tone: 'purple', style: 'fill' },
              { r: 3, c: 3, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'teal', style: 'fill' },
            ],
            strip: { label: 'queue', items: ['2,2'] },
            board: [{ label: 'islands', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Take (2, 2). All four sides are water. The queue is empty: island 3 is gone.',
            marks: [
              { ...island1 },
              { r: 1, c: 4, r2: 3, tone: 'purple', style: 'fill' },
              { r: 3, c: 3, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'teal', style: 'fill' },
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'islands', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Scan the rest: (2, 3) to (3, 4) are all water now. Done!',
            marks: [
              { ...island1 },
              { r: 1, c: 4, r2: 3, tone: 'purple', style: 'fill' },
              { r: 3, c: 3, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'teal', style: 'fill' },
            ],
            strip: { label: 'queue', items: [] },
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
      note: 'Answer: 3 — the same as the dive. (The code sinks the map as it goes, so the grid ends up all 0s.)',
      scene: {
        ...sea,
        headline: 'Three islands',
        cells: map,
        frames: [
          {
            hint: 'Island 1 (green), island 2 (purple), island 3 (teal).',
            marks: [
              { ...island1 },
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
        'Two loops scan the map. When they hit land, cnt goes up, the square is sunk, and q starts with it. The inner loop takes squares from the front and sinks and queues their land sides.',
      ],
      note: 'Sinking changes the map itself, so no separate “visited” grid is needed.',
      scene: {
        kind: 'code',
        code: goCode,
        notes: [
          {
            match: 'm, n := len(grid), len(grid[0])',
            note: 'the map: m rows, n columns',
            tone: 'blue',
            role: 'setup',
            why: '4 rows and 5 columns.',
          },
          {
            match: 'cnt := 0',
            note: 'islands found',
            tone: 'pink',
            role: 'setup',
            why: 'One per fresh land square the scan hits.',
          },
          {
            match: 'dirs := [4][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}}',
            note: 'down, up, right, left',
            tone: 'orange',
            role: 'setup',
            why: 'Only side-by-side squares join an island; corners don’t.',
          },
          {
            match: 'for r := 0; r < m; r++ {',
            note: 'scan row by row…',
            tone: 'purple',
            role: 'loop',
            why: 'The scan finds each island at its first square.',
          },
          {
            match: 'for c := 0; c < n; c++ {',
            note: '…square by square',
            tone: 'purple',
            role: 'loop',
            why: 'Island 1 at (0, 0), island 2 at (1, 4), island 3 at (2, 2).',
          },
          {
            match: "if grid[r][c] != '1' {",
            note: 'water or sunk? keep scanning',
            tone: 'blue',
            role: 'guard',
            why: 'Sunk land reads as water, so an island is never counted twice.',
          },
          {
            match: 'continue',
            note: 'next square',
            tone: 'blue',
            role: 'guard',
            why: 'Nothing to do here.',
          },
          {
            match: 'cnt++',
            note: 'land: a new island!',
            tone: 'pink',
            role: 'update',
            why: 'Fresh land always means an island nobody has counted.',
          },
          {
            match: "grid[r][c] = '0'",
            note: 'sink it…',
            tone: 'green',
            role: 'store',
            why: 'Sunk the moment it joins the queue, so it can’t join twice.',
          },
          {
            match: 'q := [][2]int{{r, c}}',
            note: '…and start the queue with it',
            tone: 'yellow',
            role: 'setup',
            why: 'A queue instead of the main way’s dive: no deep call chain on a huge island.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'while squares wait',
            tone: 'yellow',
            role: 'loop',
            why: 'An empty queue means the whole island is sunk.',
          },
          {
            match: 'cur := q[0]',
            note: 'take the front square',
            tone: 'yellow',
            role: 'pop',
            why: 'Front first: the sinking spreads in ripples.',
          },
          {
            match: 'q = q[1:]',
            note: 'off the queue',
            tone: 'yellow',
            role: 'pop',
            why: 'Each square is spread from once.',
          },
          {
            match: 'for _, d := range dirs {',
            note: 'try its four sides',
            tone: 'orange',
            role: 'loop',
            why: 'Down, up, right, left.',
          },
          {
            match: 'nr, nc := cur[0]+d[0], cur[1]+d[1]',
            note: 'the side square',
            tone: 'orange',
            role: 'move',
            why: 'One step away.',
          },
          {
            match: "if nr < 0 || nr >= m || nc < 0 || nc >= n || grid[nr][nc] != '1' {",
            note: 'off the map, or not land? skip',
            tone: 'red',
            role: 'guard',
            why: 'From (0, 1), (1, 1) is already sunk, so it is skipped.',
          },
          {
            match: 'continue',
            note: 'try the next side',
            tone: 'red',
            role: 'guard',
            why: 'No land there.',
          },
          {
            match: "grid[nr][nc] = '0'",
            note: 'sink it as it joins the queue',
            tone: 'green',
            role: 'store',
            why: 'Sinking on joining keeps the queue free of repeats.',
          },
          {
            match: 'q = append(q, [2]int{nr, nc})',
            note: 'join the back of the queue',
            tone: 'yellow',
            role: 'push',
            why: 'Island 2 is a chain, so the queue never holds more than one square.',
          },
          {
            match: 'return cnt',
            note: 'one count per island',
            tone: 'pink',
            role: 'result',
            why: '3 islands: the same count as the dive.',
          },
        ],
        cost: {
          time: 'each square scanned once, sunk at most once → O(m × n)',
          space: 'the queue can hold many squares → O(m × n)',
        },
      },
    },
  ],
};

export default spec;
