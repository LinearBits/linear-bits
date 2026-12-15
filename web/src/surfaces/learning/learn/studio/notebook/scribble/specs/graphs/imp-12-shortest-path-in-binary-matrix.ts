import type { GridFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: grid
   [[0,1,1,0,0],
    [0,1,0,1,0],
    [0,0,1,1,0],
    [1,1,0,1,0],
    [1,1,1,0,0]] → 6 squares. */

const _ = '';

const board = [
  [0, 1, 1, 0, 0],
  [0, 1, 0, 1, 0],
  [0, 0, 1, 1, 0],
  [1, 1, 0, 1, 0],
  [1, 1, 1, 0, 0],
];

const puddles: NonNullable<GridFrame['marks']> = [
  { r: 0, c: 1, c2: 2, tone: 'blue', style: 'fill' },
  { r: 1, c: 1, tone: 'blue', style: 'fill' },
  { r: 1, c: 3, tone: 'blue', style: 'fill' },
  { r: 2, c: 2, c2: 3, tone: 'blue', style: 'fill' },
  { r: 3, c: 0, c2: 1, tone: 'blue', style: 'fill' },
  { r: 3, c: 3, tone: 'blue', style: 'fill' },
  { r: 4, c: 0, c2: 2, tone: 'blue', style: 'fill' },
];

const labels = ['0', '1', '2', '3', '4'];

const spec: ScribbleSpec = {
  itemId: 'imp-12-shortest-path-in-binary-matrix',
  title: 'How Shortest Path in a Matrix works',
  kicker: 'A chess king, a 5 × 5 board, and a lot of puddles',
  steps: [
    {
      id: 'story',
      label: 'The king',
      title: 'Keep the king’s socks dry',
      tone: 'teal',
      body: [
        'A [[teal|chess king]] stands on the top-left square of a 5 × 5 board. Some squares are [[blue|puddles]], and he refuses to step in them.',
        'Like in chess, he moves one square in **any of 8 directions** — diagonals too. How short can his dry walk to the bottom-right corner be?',
      ],
      note: 'The length is counted in squares, start and end included. No dry walk? Answer −1.',
      scene: {
        kind: 'story',
        headline: 'Shortest dry walk to the corner',
        props: [
          { icon: 'crown', label: 'The king', sub: 'top-left', tone: 'teal' },
          { icon: 'water', label: 'Puddles', sub: 'squares with a 1', tone: 'blue', badge: '1' },
          { icon: 'flag', label: 'The corner', sub: 'bottom-right', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'avoid', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Count the squares he stands on.',
      },
    },
    {
      id: 'board',
      label: 'Eight moves',
      title: 'Eight ways to step',
      tone: 'blue',
      body: [
        'In the grid, [[blue|1]] is a puddle and 0 is dry. From any square the king can try all 8 squares around him.',
        'Diagonals are the secret weapon: he can **slip between two puddles** that only touch at a corner.',
      ],
      note: 'If the start or the corner is itself a puddle, the code gives up at once: −1.',
      scene: {
        kind: 'grid',
        headline: '1 = puddle, 0 = dry',
        rowLabels: labels,
        colLabels: labels,
        cells: board,
        frames: [
          {
            hint: 'From (2, 1) there are 8 squares around. Only 4 are dry: (1, 0), (1, 2), (2, 0), (3, 2).',
            marks: [...puddles, { r: 2, c: 1, tone: 'teal', style: 'ring' }],
            arrows: [
              { from: [2, 1], to: [1, 0], tone: 'green' },
              { from: [2, 1], to: [1, 2], tone: 'green' },
              { from: [2, 1], to: [2, 0], tone: 'green' },
              { from: [2, 1], to: [3, 2], tone: 'green' },
            ],
          },
          {
            hint: 'Diagonal squeeze: (2, 1) → (3, 2) passes between puddles (2, 2) and (3, 1).',
            marks: [
              ...puddles,
              { r: 2, c: 1, tone: 'teal', style: 'ring' },
              { r: 3, c: 2, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [2, 1], to: [3, 2], tone: 'green', label: 'slip!' }],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Three ideas',
      title: 'Which search finds it?',
      tone: 'pink',
      body: [
        'Forget the diagonals and the king is stuck at (2, 1) — the answer would wrongly be −1.',
        'Wandering down any path finds **a** dry walk, but not surely the shortest. Rippling outward one square at a time does.',
      ],
      note: 'BFS = breadth-first search: everything 1 step away, then 2 steps, then 3…',
      scene: {
        kind: 'cards',
        headline: 'Three ways to search',
        cards: [
          {
            title: 'Only 4 moves',
            lines: ['no diagonals', 'stuck at (2, 1)', 'wrong answer'],
            value: '−1',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Wander (DFS)',
            lines: ['follow any path', 'might be long', 'no proof'],
            value: '??',
            tone: 'orange',
            icon: 'map',
          },
          {
            title: 'Ripple (BFS)',
            lines: ['all 8 moves', 'ring after ring', 'first touch wins'],
            value: 'BFS',
            tone: 'green',
            icon: 'water',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'paint',
      label: 'Paint the board',
      title: 'Turn footprints into puddles',
      tone: 'purple',
      body: [
        'BFS must never queue a square twice. Instead of a separate “visited” list, the code writes a [[purple|1]] into a square the moment it joins the queue.',
        'To the search, a visited square now looks just like a puddle — so nobody steps there again.',
      ],
      note: 'This changes the input grid. That’s fine here: we only need the answer.',
      scene: {
        kind: 'grid',
        headline: 'Queued squares become 1',
        rowLabels: labels,
        colLabels: labels,
        cells: board,
        frames: [
          {
            hint: 'The start (0, 0) joins the queue: grid[0][0] = 1.',
            values: [
              [1, 1, 1, 0, 0],
              [0, 1, 0, 1, 0],
              [0, 0, 1, 1, 0],
              [1, 1, 0, 1, 0],
              [1, 1, 1, 0, 0],
            ],
            marks: [...puddles, { r: 0, c: 0, tone: 'purple', style: 'ring' }],
          },
          {
            hint: '(0, 0) leaves the queue; its only dry neighbour (1, 0) is queued and painted 1.',
            values: [
              [1, 1, 1, 0, 0],
              [1, 1, 0, 1, 0],
              [0, 0, 1, 1, 0],
              [1, 1, 0, 1, 0],
              [1, 1, 1, 0, 0],
            ],
            marks: [...puddles, { r: 1, c: 0, tone: 'purple', style: 'ring' }],
            arrows: [{ from: [0, 0], to: [1, 0], tone: 'purple' }],
          },
          {
            hint: '(1, 0) leaves; (2, 0) and (2, 1) are queued and painted. (0, 0) is a “puddle” now.',
            values: [
              [1, 1, 1, 0, 0],
              [1, 1, 0, 1, 0],
              [1, 1, 1, 1, 0],
              [1, 1, 0, 1, 0],
              [1, 1, 1, 0, 0],
            ],
            marks: [...puddles, { r: 2, c: 0, c2: 1, tone: 'purple', style: 'ring' }],
            arrows: [
              { from: [1, 0], to: [2, 0], tone: 'purple' },
              { from: [1, 0], to: [2, 1], tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'bfs',
      label: 'Ripple out',
      title: 'Ring by ring to the corner',
      tone: 'green',
      body: [
        'Each number is the length of the shortest dry walk to that square, counted in squares. The code empties one whole ring of the queue, then adds 1 to **steps**.',
        'When the corner comes out of the queue, **steps** is the answer.',
      ],
      note: 'The first time BFS reaches a square is always by a shortest walk.',
      scene: {
        kind: 'grid',
        headline: 'steps = squares walked so far',
        rowLabels: labels,
        colLabels: labels,
        cells: [
          [1, _, _, _, _],
          [_, _, _, _, _],
          [_, _, _, _, _],
          [_, _, _, _, _],
          [_, _, _, _, _],
        ],
        frames: [
          {
            hint: 'Start: the king’s own square is a walk of 1 square.',
            marks: [...puddles, { r: 0, c: 0, tone: 'teal', style: 'ring' }],
            board: [{ label: 'steps', value: '1', tone: 'green' }],
          },
          {
            hint: 'Take (0, 0): of its 3 neighbours only (1, 0) is dry → 2.',
            values: [
              [1, _, _, _, _],
              [2, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            marks: puddles,
            arrows: [{ from: [0, 0], to: [1, 0], tone: 'green' }],
            board: [{ label: 'steps', value: '2', tone: 'green' }],
          },
          {
            hint: 'Take (1, 0): (2, 0) straight down and (2, 1) diagonally → 3.',
            values: [
              [1, _, _, _, _],
              [2, _, _, _, _],
              [3, 3, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            marks: puddles,
            arrows: [
              { from: [1, 0], to: [2, 0], tone: 'green' },
              { from: [1, 0], to: [2, 1], tone: 'green' },
            ],
            board: [{ label: 'steps', value: '3', tone: 'green' }],
          },
          {
            hint: 'Ring 3: (2, 0) finds nothing new. (2, 1) slips diagonally to (1, 2) and (3, 2) → 4.',
            values: [
              [1, _, _, _, _],
              [2, _, 4, _, _],
              [3, 3, _, _, _],
              [_, _, 4, _, _],
              [_, _, _, _, _],
            ],
            marks: puddles,
            arrows: [
              { from: [2, 1], to: [1, 2], tone: 'green' },
              { from: [2, 1], to: [3, 2], tone: 'green' },
            ],
            board: [{ label: 'steps', value: '4', tone: 'green' }],
          },
          {
            hint: 'Ring 4: (1, 2) squeezes up to (0, 3); (3, 2) squeezes down to (4, 3) → 5.',
            values: [
              [1, _, _, 5, _],
              [2, _, 4, _, _],
              [3, 3, _, _, _],
              [_, _, 4, _, _],
              [_, _, _, 5, _],
            ],
            marks: puddles,
            arrows: [
              { from: [1, 2], to: [0, 3], tone: 'green' },
              { from: [3, 2], to: [4, 3], tone: 'green' },
            ],
            board: [{ label: 'steps', value: '5', tone: 'green' }],
          },
          {
            hint: 'Ring 5: (0, 3) adds (0, 4), (1, 4). (4, 3) adds (3, 4) and the corner (4, 4) → 6.',
            values: [
              [1, _, _, 5, 6],
              [2, _, 4, _, 6],
              [3, 3, _, _, _],
              [_, _, 4, _, 6],
              [_, _, _, 5, 6],
            ],
            marks: puddles,
            arrows: [
              { from: [0, 3], to: [0, 4], tone: 'green' },
              { from: [0, 3], to: [1, 4], tone: 'green' },
              { from: [4, 3], to: [3, 4], tone: 'green' },
              { from: [4, 3], to: [4, 4], tone: 'green' },
            ],
            board: [{ label: 'steps', value: '6', tone: 'green' }],
          },
          {
            hint: 'Ring 6: (0, 4) adds nothing, (1, 4) queues (2, 4) as a 7, (3, 4) adds nothing…',
            values: [
              [1, _, _, 5, 6],
              [2, _, 4, _, 6],
              [3, 3, _, _, 7],
              [_, _, 4, _, 6],
              [_, _, _, 5, 6],
            ],
            marks: puddles,
            arrows: [{ from: [1, 4], to: [2, 4], tone: 'green' }],
            board: [{ label: 'steps', value: '6', tone: 'green' }],
          },
          {
            hint: '…then the corner (4, 4) comes out of the queue. Return steps = 6.',
            marks: [
              ...puddles,
              { r: 4, c: 4, tone: 'pink', style: 'fill' },
              { r: 4, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'steps', value: '6', tone: 'pink' }],
            say: { text: 'The corner is 6 squares away. The 7 is never used.', tone: 'pink' },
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
        'Follow the numbers back from the corner, 6 → 5 → 4 → 3 → 2 → 1. You get the king’s walk: [[pink|6 squares]], with three diagonal slips.',
        'That is 5 moves — but the problem counts squares, so the answer is 6.',
      ],
      note: 'Answer: 6. The top route over (0, 3) needs more squares — the bottom one wins.',
      scene: {
        kind: 'grid',
        headline: 'The king’s dry walk',
        rowLabels: labels,
        colLabels: labels,
        cells: [
          [1, _, _, 5, 6],
          [2, _, 4, _, 6],
          [3, 3, _, _, 7],
          [_, _, 4, _, 6],
          [_, _, _, 5, 6],
        ],
        frames: [
          {
            hint: '(0, 0) → (1, 0) → (2, 1) → (3, 2) → (4, 3) → (4, 4): 6 squares.',
            marks: [...puddles, { r: 4, c: 4, tone: 'pink', style: 'ring' }],
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 1],
                [3, 2],
                [4, 3],
                [4, 4],
              ],
              tone: 'teal',
            },
            board: [{ label: 'answer', value: '6', tone: 'pink' }],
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
        'The eight arrows are the **dirs** list, the painted 1s are the visited marks, and each pass of the outer loop is one ring of the ripple.',
      ],
      note: 'Every square joins the queue at most once, and each looks at 8 neighbours.',
      scene: {
        kind: 'code',
        code: 'func shortestPathBinaryMatrix(grid [][]int) int {\n\tn := len(grid)\n\tif grid[0][0] != 0 || grid[n-1][n-1] != 0 {\n\t\treturn -1\n\t}\n\tdirs := [8][2]int{{-1, -1}, {-1, 0}, {-1, 1}, {0, -1}, {0, 1}, {1, -1}, {1, 0}, {1, 1}}\n\tq := [][2]int{{0, 0}}\n\tgrid[0][0] = 1\n\tsteps := 1\n\tfor len(q) > 0 {\n\t\tsz := len(q)\n\t\tfor i := 0; i < sz; i++ {\n\t\t\tcur := q[0]\n\t\t\tq = q[1:]\n\t\t\tr, c := cur[0], cur[1]\n\t\t\tif r == n-1 && c == n-1 {\n\t\t\t\treturn steps\n\t\t\t}\n\t\t\tfor _, d := range dirs {\n\t\t\t\tnr, nc := r+d[0], c+d[1]\n\t\t\t\tif nr >= 0 && nr < n && nc >= 0 && nc < n && grid[nr][nc] == 0 {\n\t\t\t\t\tgrid[nr][nc] = 1\n\t\t\t\t\tq = append(q, [2]int{nr, nc})\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\tsteps++\n\t}\n\treturn -1\n}\n',
        notes: [
          {
            match: 'n := len(grid)',
            note: 'the board is n × n',
            tone: 'blue',
            role: 'setup',
            why: 'The board is square, so one size covers rows and columns.',
          },
          {
            match: 'if grid[0][0] != 0 || grid[n-1][n-1] != 0 {',
            note: 'start or corner is a puddle?',
            tone: 'red',
            role: 'guard',
            why: 'The king won’t stand in a puddle, so if either end is wet there is no walk.',
          },
          {
            match: 'return -1',
            note: 'then there is no walk at all',
            tone: 'red',
            role: 'result',
            why: '−1 is the problem’s answer for no dry walk.',
          },
          {
            match:
              'dirs := [8][2]int{{-1, -1}, {-1, 0}, {-1, 1}, {0, -1}, {0, 1}, {1, -1}, {1, 0}, {1, 1}}',
            note: 'the king’s 8 moves',
            tone: 'blue',
            role: 'setup',
            why: 'Without the diagonals the king gets stuck at (2, 1) and the answer would wrongly be −1.',
          },
          {
            match: 'q := [][2]int{{0, 0}}',
            note: 'the queue starts at the top-left',
            tone: 'yellow',
            role: 'setup',
            why: 'The ripple spreads out from the king’s square.',
          },
          {
            match: 'grid[0][0] = 1',
            note: 'paint the start: visited',
            tone: 'purple',
            role: 'store',
            why: 'A painted square looks like a puddle, so the search never steps back on it.',
          },
          {
            match: 'steps := 1',
            note: 'the start alone is a walk of 1 square',
            tone: 'teal',
            role: 'setup',
            why: 'The problem counts squares, not moves, so the start already counts as 1.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'while squares wait in line',
            tone: 'green',
            role: 'loop',
            why: 'An empty queue means the corner can’t be reached.',
          },
          {
            match: 'sz := len(q)',
            note: 'one whole ring at a time',
            tone: 'green',
            role: 'setup',
            why: 'Squares added during this ring are one square further away.',
          },
          {
            match: 'for i := 0; i < sz; i++ {',
            note: 'handle this ring only',
            tone: 'green',
            role: 'loop',
            why: 'Keeping rings apart makes steps the exact walk length.',
          },
          {
            match: 'cur := q[0]',
            note: 'take the front square',
            tone: 'yellow',
            role: 'pop',
            why: 'First in, first out keeps rings in order.',
          },
          {
            match: 'q = q[1:]',
            note: 'remove it from the queue',
            tone: 'yellow',
            role: 'pop',
            why: 'Each square is handled once.',
          },
          {
            match: 'r, c := cur[0], cur[1]',
            note: 'its row and column',
            tone: 'green',
            role: 'setup',
            why: 'Unpacks the square to find its neighbours.',
          },
          {
            match: 'if r == n-1 && c == n-1 {',
            note: 'the corner came out: that’s the answer',
            tone: 'pink',
            role: 'compare',
            why: 'The ring that holds the corner is the shortest dry walk: 6 squares.',
          },
          {
            match: 'return steps',
            note: '6 squares',
            tone: 'pink',
            role: 'result',
            why: 'No later ring could be shorter.',
          },
          {
            match: 'for _, d := range dirs {',
            note: 'try all 8 neighbours',
            tone: 'blue',
            role: 'loop',
            why: 'The king may step in any of 8 directions, diagonals too.',
          },
          {
            match: 'nr, nc := r+d[0], c+d[1]',
            note: 'the neighbour square',
            tone: 'blue',
            role: 'setup',
            why: 'One square over in direction d.',
          },
          {
            match: 'if nr >= 0 && nr < n && nc >= 0 && nc < n && grid[nr][nc] == 0 {',
            note: 'on the board and dry (and not visited)?',
            tone: 'blue',
            role: 'guard',
            why: 'Painted squares read 1, so this one test skips puddles and visited squares alike.',
          },
          {
            match: 'grid[nr][nc] = 1',
            note: 'paint it so it is queued only once',
            tone: 'purple',
            role: 'store',
            why: 'Painting on joining, not on leaving, stops two neighbours queuing the same square.',
          },
          {
            match: 'q = append(q, [2]int{nr, nc})',
            note: 'join the next ring',
            tone: 'yellow',
            role: 'push',
            why: 'Its own neighbours are checked next round.',
          },
          {
            match: 'steps++',
            note: 'next ring is one square further',
            tone: 'green',
            role: 'update',
            why: 'Every square in the next ring needs one more square of walking.',
          },
          {
            match: 'return -1',
            note: 'queue ran dry: no dry walk',
            tone: 'red',
            role: 'result',
            why: 'Every dry square reachable was tried; the corner was not among them.',
          },
        ],
        cost: {
          time: 'each square queued once, 8 looks each → O(n²)',
          space: 'the queue can hold many squares → O(n²)',
        },
      },
    },
  ],
};

export default spec;
