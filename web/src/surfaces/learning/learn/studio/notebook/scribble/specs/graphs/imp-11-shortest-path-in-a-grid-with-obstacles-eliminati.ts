import type { GridFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: grid [[0,0,0,1],[0,1,1,1],[0,0,1,0]], k = 1 → 5 moves.
   A BFS that keeps one visit per square returns −1 here. */

const _ = '';

const maze = [
  [0, 0, 0, 1],
  [0, 1, 1, 1],
  [0, 0, 1, 0],
];

const mazeWalls: NonNullable<GridFrame['marks']> = [
  { r: 0, c: 3, tone: 'red', style: 'fill' },
  { r: 1, c: 1, c2: 3, tone: 'red', style: 'fill' },
  { r: 2, c: 2, tone: 'red', style: 'fill' },
];

/* Two floors side by side, split by a panel gap after column 3:
   columns 0–3 = pass in hand, columns 4–7 = pass used. */
const floorWalls: NonNullable<GridFrame['marks']> = [
  ...mazeWalls,
  { r: 0, c: 7, tone: 'red', style: 'fill' },
  { r: 1, c: 5, c2: 7, tone: 'red', style: 'fill' },
  { r: 2, c: 6, tone: 'red', style: 'fill' },
];

const floorLabels = ['0', '1', '2', '3', '0', '1', '2', '3'];
const floorGaps = { cols: [3] };

const spec: ScribbleSpec = {
  itemId: 'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati',
  title: 'How Obstacle-Smashing BFS works',
  kicker: 'A maze, one wall pass, and two copies of every square',
  steps: [
    {
      id: 'story',
      label: 'The maze',
      title: 'Escape with a wall pass',
      tone: 'teal',
      body: [
        'You start in the [[teal|top-left]] square of a maze and the [[pink|exit]] is bottom-right. Each move is one step up, down, left or right.',
        'Walls block you — but you carry [[orange|k wall passes]]. Each pass lets you walk straight through one wall. What is the fewest number of moves?',
      ],
      note: 'If even the passes can’t get you out, the answer is −1.',
      scene: {
        kind: 'story',
        headline: 'Fewest moves to the exit?',
        props: [
          { icon: 'person', label: 'You', sub: 'top-left', tone: 'teal' },
          { icon: 'ticket', label: 'Wall pass', sub: 'k = 1 here', tone: 'orange', badge: '×1' },
          { icon: 'flag', label: 'Exit', sub: 'bottom-right', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'A pass is used up the moment you step into a wall.',
      },
    },
    {
      id: 'maze',
      label: 'Our maze',
      title: 'A 3 × 4 maze, one pass',
      tone: 'blue',
      body: [
        'In the grid, [[blue|0]] is open floor and [[red|1]] is a wall. Our maze has five walls, and k = 1.',
        'Look at the exit: both of its neighbours are walls. Without a pass you could never get in.',
      ],
      note: 'So the pass must be spent on the right wall — and at the right moment.',
      scene: {
        kind: 'grid',
        headline: '0 = floor, 1 = wall',
        rowLabels: ['0', '1', '2'],
        colLabels: ['0', '1', '2', '3'],
        cells: maze,
        frames: [
          {
            hint: 'Start at (0, 0). The exit is (2, 3). Walls are shaded red.',
            marks: [
              ...mazeWalls,
              { r: 0, c: 0, tone: 'teal', style: 'ring' },
              { r: 2, c: 3, tone: 'pink', style: 'ring' },
            ],
          },
          {
            hint: 'The exit is sealed in by walls (1, 3) and (2, 2). One of them must be smashed.',
            marks: [
              ...mazeWalls,
              { r: 1, c: 3, tone: 'orange', style: 'ring' },
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 2, c: 3, tone: 'pink', style: 'ring' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'The trap',
      title: 'Just run BFS on the squares?',
      tone: 'pink',
      body: [
        'BFS spreads out one move at a time, like clones walking in every direction at once. Normally the **first** clone to reach a square wins, and later ones are turned away.',
        'But here a clone that already **spent its pass** may arrive first — and block a clone that still has one.',
      ],
      note: 'Arriving first isn’t the whole story: what you still carry matters too.',
      scene: {
        kind: 'cards',
        headline: 'What does “visited” mean?',
        cards: [
          {
            title: 'One per square',
            lines: ['first clone wins', 'even with no pass left', 'our maze → −1 (wrong!)'],
            value: '−1',
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Square + passes',
            lines: ['(square, passes left)', 'a pass-holder is new', 'our maze → 5 moves'],
            value: '5',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'trap',
      label: 'Watch it fail',
      title: 'The early clone blocks the exit',
      tone: 'pink',
      body: [
        'Numbers are the move on which a clone first reached each square, with only **one visit per square** allowed.',
        'Clone A smashes wall (1, 1) early. On move 3 it steps onto square (2, 1) just before clone B — with no pass left.',
      ],
      note: 'This is the wrong version — the real code fixes it on the next step.',
      scene: {
        kind: 'grid',
        headline: 'One visit per square: the trap',
        rowLabels: ['0', '1', '2'],
        colLabels: ['0', '1', '2', '3'],
        cells: [
          [0, 1, 2, _],
          [1, 2, _, _],
          [2, _, _, _],
        ],
        frames: [
          {
            hint: 'Move 2: clone A walks into wall (1, 1). Its only pass is gone.',
            marks: [...mazeWalls, { r: 1, c: 1, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [0, 1], to: [1, 1], tone: 'orange', label: 'smash' }],
          },
          {
            hint: 'Move 3: A, with no pass, steps onto (2, 1) first and marks it visited.',
            values: [
              [0, 1, 2, 3],
              [1, 2, 3, _],
              [2, 3, _, _],
            ],
            marks: [...mazeWalls, { r: 2, c: 1, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [1, 1], to: [2, 1], tone: 'orange' }],
          },
          {
            hint: 'Clone B still has its pass and also reaches (2, 1) — but it’s “visited”. Turned away!',
            marks: [...mazeWalls, { r: 2, c: 1, tone: 'red', style: 'ring' }],
            arrows: [{ from: [2, 0], to: [2, 1], tone: 'red', label: 'blocked' }],
          },
          {
            hint: 'Move 4: the clones left have no passes and bump into walls. The queue runs dry.',
            marks: [...mazeWalls, { r: 2, c: 2, tone: 'red', style: 'ring' }],
            say: { text: 'Answer −1 — but a 5-move escape exists!', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'two-floors',
      label: 'Two floors',
      title: 'Every square, twice',
      tone: 'orange',
      body: [
        'Fix: give every square **two copies**, like two floors of a building. On the [[green|left floor]] you still hold the pass; on the [[orange|right floor]] it’s used up.',
        'Normal moves stay on your floor. Stepping into a wall [[orange|drops you to the right floor]].',
      ],
      note: 'The code calls a copy a state: (row, col, passes left). Each state is visited once.',
      scene: {
        kind: 'grid',
        headline: 'Left: pass in hand · right: pass used',
        rowLabels: ['0', '1', '2'],
        colLabels: floorLabels,
        gaps: floorGaps,
        cells: [
          [_, _, _, _, _, _, _, _],
          [_, _, _, _, _, _, _, _],
          [_, _, _, _, _, _, _, _],
        ],
        frames: [
          {
            hint: 'The same maze drawn twice, one copy per floor. Walls are red on both.',
            marks: floorWalls,
          },
          {
            hint: 'Smash wall (2, 2) from (2, 1): you land on (2, 2) of the right floor.',
            marks: [
              ...floorWalls,
              { r: 2, c: 1, tone: 'green', style: 'ring' },
              { r: 2, c: 6, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [2, 1], to: [2, 6], tone: 'orange', label: 'smash' }],
          },
        ],
      },
    },
    {
      id: 'bfs',
      label: 'Run the BFS',
      title: 'Ripple across both floors',
      tone: 'green',
      body: [
        'Now run BFS on the states. Each number is the move on which that state was first reached. [[green|Green]] arrows are normal steps; [[orange|orange]] ones smash a wall.',
        'The code also checks: no pass left means that wall is skipped.',
      ],
      note: 'A state is only skipped if that exact square on that exact floor was seen.',
      scene: {
        kind: 'grid',
        headline: 'Left: pass in hand · right: pass used',
        rowLabels: ['0', '1', '2'],
        colLabels: floorLabels,
        gaps: floorGaps,
        cells: [
          [0, _, _, _, _, _, _, _],
          [_, _, _, _, _, _, _, _],
          [_, _, _, _, _, _, _, _],
        ],
        frames: [
          {
            hint: 'Start: top-left on the pass floor, 0 moves. It waits in the queue.',
            marks: [...floorWalls, { r: 0, c: 0, tone: 'teal', style: 'ring' }],
            board: [{ label: 'moves', value: '0', tone: 'green' }],
          },
          {
            hint: 'Move 1: step right to (0, 1) and down to (1, 0). Still holding the pass.',
            values: [
              [0, 1, _, _, _, _, _, _],
              [1, _, _, _, _, _, _, _],
              [_, _, _, _, _, _, _, _],
            ],
            marks: floorWalls,
            arrows: [
              { from: [0, 0], to: [0, 1], tone: 'green' },
              { from: [0, 0], to: [1, 0], tone: 'green' },
            ],
            board: [{ label: 'moves', value: '1', tone: 'green' }],
          },
          {
            hint: 'Move 2: (0, 2) and (2, 0) on the pass floor — and a smash into (1, 1) drops a floor.',
            values: [
              [0, 1, 2, _, _, _, _, _],
              [1, _, _, _, _, 2, _, _],
              [2, _, _, _, _, _, _, _],
            ],
            marks: floorWalls,
            arrows: [
              { from: [0, 1], to: [0, 2], tone: 'green' },
              { from: [0, 1], to: [1, 5], tone: 'orange', label: 'smash' },
              { from: [1, 0], to: [2, 0], tone: 'green' },
            ],
            board: [{ label: 'moves', value: '2', tone: 'green' }],
          },
          {
            hint: 'Move 3, from (0, 2): smash into (0, 3) or into (1, 2). Both land on the right floor.',
            values: [
              [0, 1, 2, _, _, _, _, 3],
              [1, _, _, _, _, 2, 3, _],
              [2, _, _, _, _, _, _, _],
            ],
            marks: floorWalls,
            arrows: [
              { from: [0, 2], to: [0, 7], tone: 'orange' },
              { from: [0, 2], to: [1, 6], tone: 'orange' },
            ],
            board: [{ label: 'moves', value: '3', tone: 'green' }],
          },
          {
            hint: 'From the rubble at (1, 1), no pass left: walk to (1, 0), (2, 1) and (0, 1).',
            values: [
              [0, 1, 2, _, _, 3, _, 3],
              [1, _, _, _, 3, 2, 3, _],
              [2, _, _, _, _, 3, _, _],
            ],
            marks: floorWalls,
            arrows: [
              { from: [1, 5], to: [1, 4], tone: 'green' },
              { from: [1, 5], to: [2, 5], tone: 'green' },
              { from: [1, 5], to: [0, 5], tone: 'green' },
            ],
            board: [{ label: 'moves', value: '3', tone: 'green' }],
          },
          {
            hint: 'From (2, 0) with the pass: (2, 1) on the left floor is new — not blocked this time!',
            values: [
              [0, 1, 2, _, _, 3, _, 3],
              [1, _, _, _, 3, 2, 3, _],
              [2, 3, _, _, _, 3, _, _],
            ],
            marks: [...floorWalls, { r: 2, c: 1, tone: 'green', style: 'ring' }],
            arrows: [{ from: [2, 0], to: [2, 1], tone: 'green' }],
            board: [{ label: 'moves', value: '3', tone: 'green' }],
            say: { text: 'Same square as before, different floor.', tone: 'green' },
          },
          {
            hint: 'Move 4, right floor: (0, 2), (2, 0) and (0, 0). Every other try is a wall or already seen.',
            values: [
              [0, 1, 2, _, 4, 3, 4, 3],
              [1, _, _, _, 3, 2, 3, _],
              [2, 3, _, _, 4, 3, _, _],
            ],
            marks: floorWalls,
            arrows: [
              { from: [0, 7], to: [0, 6], tone: 'green' },
              { from: [1, 4], to: [2, 4], tone: 'green' },
              { from: [1, 4], to: [0, 4], tone: 'green' },
            ],
            board: [{ label: 'moves', value: '4', tone: 'green' }],
          },
          {
            hint: 'Move 4, from (2, 1) with the pass: smash wall (2, 2) and drop to the right floor.',
            values: [
              [0, 1, 2, _, 4, 3, 4, 3],
              [1, _, _, _, 3, 2, 3, _],
              [2, 3, _, _, 4, 3, 4, _],
            ],
            marks: [...floorWalls, { r: 2, c: 6, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [2, 1], to: [2, 6], tone: 'orange', label: 'smash' }],
            board: [{ label: 'moves', value: '4', tone: 'green' }],
          },
          {
            hint: 'Move 5: from (2, 2), step right onto the exit (2, 3). The code returns 5 at once.',
            values: [
              [0, 1, 2, _, 4, 3, 4, 3],
              [1, _, _, _, 3, 2, 3, _],
              [2, 3, _, _, 4, 3, 4, 5],
            ],
            marks: [...floorWalls, { r: 2, c: 7, tone: 'pink', style: 'ring' }],
            arrows: [{ from: [2, 6], to: [2, 7], tone: 'pink' }],
            board: [{ label: 'moves', value: '5', tone: 'pink' }],
            say: { text: 'Exit reached on move 5 → return 5', tone: 'pink' },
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
        'Back on the real maze: down, down, right, [[orange|smash]], right. That’s [[pink|5 moves]] — the pass was spent on wall (2, 2), right next to the exit.',
      ],
      note: 'Answer: 5. Spending the pass early on (1, 1) looked faster but led nowhere.',
      scene: {
        kind: 'grid',
        headline: 'The escape route',
        rowLabels: ['0', '1', '2'],
        colLabels: ['0', '1', '2', '3'],
        cells: maze,
        frames: [
          {
            hint: '(0, 0) → (1, 0) → (2, 0) → (2, 1) → smash (2, 2) → exit (2, 3).',
            marks: [
              ...mazeWalls,
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 2, c: 3, tone: 'pink', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 0],
                [2, 1],
                [2, 2],
                [2, 3],
              ],
              tone: 'teal',
            },
            board: [{ label: 'answer', value: '5 moves', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'shortcut',
      label: 'Lots of passes',
      title: 'When you can bulldoze',
      tone: 'purple',
      body: [
        'Any route that only goes right and down takes m + n − 2 moves. It passes **m + n − 3 squares** between the start and the exit.',
        'If k is at least that many, you can smash straight through whatever is there — no search needed.',
      ],
      note: 'Our maze: m + n − 3 = 3 + 4 − 3 = 4, and k = 1, so we need the BFS.',
      scene: {
        kind: 'cards',
        headline: 'Check before searching',
        cards: [
          {
            title: 'Plenty of passes',
            lines: ['k ≥ m + n − 3', 'smash straight through', 'answer: m + n − 2'],
            value: 'instant',
            tone: 'purple',
            icon: 'rocket',
          },
          {
            title: 'Few passes',
            lines: ['k < m + n − 3', 'BFS on the floors', 'our maze: k = 1 < 4'],
            value: 'BFS',
            tone: 'green',
            icon: 'map',
            wins: true,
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
        'vis[r][c][rem] is the two-floor drawing: one true/false per square per number of passes left. The rest is the ripple you just played.',
      ],
      note: 'With k passes there are k + 1 floors, and each state is handled once.',
      scene: {
        kind: 'code',
        code: 'func shortestPath(grid [][]int, k int) int {\n\tm, n := len(grid), len(grid[0])\n\tif m == 1 && n == 1 {\n\t\treturn 0\n\t}\n\tif k >= m+n-3 {\n\t\treturn m + n - 2\n\t}\n\tvis := make([][][]bool, m)\n\tfor i := range vis {\n\t\tvis[i] = make([][]bool, n)\n\t\tfor j := range vis[i] {\n\t\t\tvis[i][j] = make([]bool, k+1)\n\t\t}\n\t}\n\tq := [][3]int{{0, 0, k}}\n\tvis[0][0][k] = true\n\tdirs := [4][2]int{{0, 1}, {0, -1}, {1, 0}, {-1, 0}}\n\tsteps := 0\n\tfor len(q) > 0 {\n\t\tsteps++\n\t\tsz := len(q)\n\t\tfor i := 0; i < sz; i++ {\n\t\t\tcur := q[0]\n\t\t\tq = q[1:]\n\t\t\tr, c, rem := cur[0], cur[1], cur[2]\n\t\t\tfor _, d := range dirs {\n\t\t\t\tnr, nc := r+d[0], c+d[1]\n\t\t\t\tif nr < 0 || nr >= m || nc < 0 || nc >= n {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tnextRem := rem - grid[nr][nc]\n\t\t\t\tif nextRem < 0 || vis[nr][nc][nextRem] {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tif nr == m-1 && nc == n-1 {\n\t\t\t\t\treturn steps\n\t\t\t\t}\n\t\t\t\tvis[nr][nc][nextRem] = true\n\t\t\t\tq = append(q, [3]int{nr, nc, nextRem})\n\t\t\t}\n\t\t}\n\t}\n\treturn -1\n}\n',
        notes: [
          {
            match: 'm, n := len(grid), len(grid[0])',
            note: '3 rows, 4 columns',
            tone: 'blue',
            role: 'setup',
            why: 'The maze size bounds every step and sizes the visited floors.',
          },
          {
            match: 'if m == 1 && n == 1 {',
            note: 'already standing on the exit: 0 moves',
            tone: 'teal',
            role: 'guard',
            why: 'A 1 × 1 maze starts on the exit, and the search below only checks squares it steps onto.',
          },
          {
            match: 'return 0',
            note: 'no moves needed',
            tone: 'teal',
            role: 'result',
            why: 'Zero moves is the shortest possible walk.',
          },
          {
            match: 'if k >= m+n-3 {',
            note: 'plenty of passes: bulldoze straight there',
            tone: 'purple',
            role: 'guard',
            why: 'A right-and-down route crosses m + n − 3 squares; with that many passes any wall on it can be smashed.',
          },
          {
            match: 'return m + n - 2',
            note: 'the straight route’s length',
            tone: 'purple',
            role: 'result',
            why: 'No walk can be shorter than m + n − 2 moves, and this one always works.',
          },
          {
            match: 'vis := make([][][]bool, m)',
            note: 'seen marks: square × passes left',
            tone: 'orange',
            role: 'setup',
            why: 'A square reached with a pass in hand is a different state from the same square without one.',
          },
          {
            match: 'for i := range vis {',
            note: 'each row',
            tone: 'orange',
            role: 'loop',
            why: 'Each row of the 3-D slice is made on its own.',
          },
          {
            match: 'vis[i] = make([][]bool, n)',
            note: 'a row of squares',
            tone: 'orange',
            role: 'setup',
            why: 'Every square in the row gets its own floors.',
          },
          {
            match: 'for j := range vis[i] {',
            note: 'each square in the row',
            tone: 'orange',
            role: 'loop',
            why: 'Every square needs one mark per floor.',
          },
          {
            match: 'vis[i][j] = make([]bool, k+1)',
            note: 'one floor per number of passes left',
            tone: 'orange',
            role: 'setup',
            why: 'With k = 1 that is two floors: still holding the pass, or pass used.',
          },
          {
            match: 'q := [][3]int{{0, 0, k}}',
            note: 'start top-left, holding all k passes',
            tone: 'teal',
            role: 'setup',
            why: 'A state is (row, column, passes left), so the queue walks both floors at once.',
          },
          {
            match: 'vis[0][0][k] = true',
            note: 'the start state is seen',
            tone: 'teal',
            role: 'store',
            why: 'Stops the ripple from coming back to the start on the same floor.',
          },
          {
            match: 'dirs := [4][2]int{{0, 1}, {0, -1}, {1, 0}, {-1, 0}}',
            note: 'right, left, down, up',
            tone: 'green',
            role: 'setup',
            why: 'Each move is one square in one of four directions.',
          },
          {
            match: 'steps := 0',
            note: 'moves made so far',
            tone: 'green',
            role: 'setup',
            why: 'Goes up once per ring, so it equals the moves to every state in that ring.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'while states are left to spread',
            tone: 'green',
            role: 'loop',
            why: 'An empty queue means every reachable state was tried.',
          },
          {
            match: 'steps++',
            note: 'one ripple = one more move',
            tone: 'green',
            role: 'update',
            why: 'Everything found in this ring is steps moves from the start.',
          },
          {
            match: 'sz := len(q)',
            note: 'states in the current ring',
            tone: 'green',
            role: 'setup',
            why: 'States added now belong to the next ring.',
          },
          {
            match: 'for i := 0; i < sz; i++ {',
            note: 'handle this ring only',
            tone: 'green',
            role: 'loop',
            why: 'Keeps the rings apart so steps stays exact.',
          },
          {
            match: 'cur := q[0]',
            note: 'take the front state',
            tone: 'yellow',
            role: 'pop',
            why: 'First in, first out keeps the rings in order.',
          },
          {
            match: 'q = q[1:]',
            note: 'remove it from the queue',
            tone: 'yellow',
            role: 'pop',
            why: 'Each state is handled once.',
          },
          {
            match: 'r, c, rem := cur[0], cur[1], cur[2]',
            note: 'where we are and passes left',
            tone: 'teal',
            role: 'setup',
            why: 'rem tells which floor this clone is on.',
          },
          {
            match: 'for _, d := range dirs {',
            note: 'try all four moves',
            tone: 'green',
            role: 'loop',
            why: 'Clones walk in every direction at once.',
          },
          {
            match: 'nr, nc := r+d[0], c+d[1]',
            note: 'the next square',
            tone: 'green',
            role: 'setup',
            why: 'One square over in direction d.',
          },
          {
            match: 'if nr < 0 || nr >= m || nc < 0 || nc >= n {',
            note: 'off the maze?',
            tone: 'red',
            role: 'guard',
            why: 'Squares outside the grid don’t exist.',
          },
          {
            match: 'continue',
            note: 'skip it',
            tone: 'red',
            role: 'guard',
            why: 'Try the next direction instead.',
          },
          {
            match: 'nextRem := rem - grid[nr][nc]',
            note: 'a wall costs a pass: drop a floor',
            tone: 'orange',
            role: 'update',
            why: 'A wall is 1, floor is 0, so stepping into a wall uses up exactly one pass.',
          },
          {
            match: 'if nextRem < 0 || vis[nr][nc][nextRem] {',
            note: 'no pass left, or this state already seen',
            tone: 'red',
            role: 'guard',
            why: 'Below zero means a wall with no pass; a seen state was already reached as fast or faster.',
          },
          {
            match: 'continue',
            note: 'skip it',
            tone: 'red',
            role: 'guard',
            why: 'This clone can’t, or needn’t, go there.',
          },
          {
            match: 'if nr == m-1 && nc == n-1 {',
            note: 'stepped onto the exit: return the moves',
            tone: 'pink',
            role: 'compare',
            why: 'The first clone to step on the exit used the fewest moves: 5.',
          },
          {
            match: 'return steps',
            note: '5 moves',
            tone: 'pink',
            role: 'result',
            why: 'BFS reaches the exit no later than any other route.',
          },
          {
            match: 'vis[nr][nc][nextRem] = true',
            note: 'this state is seen',
            tone: 'orange',
            role: 'store',
            why: 'Marked per floor, so a clone still holding its pass isn’t blocked by one that spent it.',
          },
          {
            match: 'q = append(q, [3]int{nr, nc, nextRem})',
            note: 'join the next ring',
            tone: 'yellow',
            role: 'push',
            why: 'It spreads further next round.',
          },
          {
            match: 'return -1',
            note: 'queue ran dry: no way out',
            tone: 'red',
            role: 'result',
            why: 'Every state was tried and none reached the exit, even using the passes.',
          },
        ],
        cost: {
          time: 'each (square, passes left) state once → O(m·n·k)',
          space: 'k + 1 floors of m × n squares → O(m·n·k)',
        },
      },
    },
  ],
};

export default spec;
