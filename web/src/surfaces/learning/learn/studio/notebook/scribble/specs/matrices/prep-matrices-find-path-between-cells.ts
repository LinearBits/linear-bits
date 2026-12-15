import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 4 × 4 maze (1 = wall), start (0,0), destination (3,3)
 *   0 0 0 0
 *   0 1 1 0
 *   0 0 0 1
 *   1 1 0 0
 * → [(0,0), (1,0), (2,0), (2,1), (2,2), (3,2), (3,3)]
 *
 * Instrumented trace (pythonSolution, same as the Go; directions right, down, left, up):
 *   enter (0,0) · enter (0,1) · enter (0,2) · enter (0,3) [right (0,4) off grid]
 *   enter (1,3): right off grid, down (2,3) wall, left (1,2) wall, up (0,3) visited → pop (1,3)
 *   back at (0,3): left (0,2) visited, up off grid → pop (0,3)
 *   back at (0,2): down (1,2) wall, left (0,1) visited, up off grid → pop (0,2)
 *   back at (0,1): down (1,1) wall, left (0,0) visited, up off grid → pop (0,1)
 *   back at (0,0): down → enter (1,0) [right (1,1) wall] · enter (2,0) · enter (2,1)
 *   enter (2,2) [right (2,3) wall] · enter (3,2) · enter (3,3) = destination → true
 */

const maze = [
  [0, 0, 0, 0],
  [0, 1, 1, 0],
  [0, 0, 0, 1],
  [1, 1, 0, 0],
];

const base: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3'],
  cells: maze,
};

const walls = [
  { r: 1, c: 1, c2: 2, tone: 'ink' as const, style: 'fill' as const },
  { r: 2, c: 3, tone: 'ink' as const, style: 'fill' as const },
  { r: 3, c: 0, c2: 1, tone: 'ink' as const, style: 'fill' as const },
];

/** The backed-out corridor: still chalked (green), crossed out faintly. */
const deadEnd = [
  { r: 0, c: 1, c2: 3, tone: 'green' as const, style: 'fill' as const },
  { r: 1, c: 3, tone: 'green' as const, style: 'fill' as const },
  { r: 0, c: 1, c2: 3, tone: 'faint' as const, style: 'cross' as const },
  { r: 1, c: 3, tone: 'faint' as const, style: 'cross' as const },
];

const cheese = { r: 3, c: 3, tone: 'yellow' as const, style: 'ring' as const };

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-find-path-between-cells',
  title: 'How Find Path Between Cells works',
  kicker: 'A mouse, a maze, a piece of chalk, and a ball of string',
  steps: [
    {
      id: 'story',
      label: 'The maze',
      title: 'Help the mouse reach the cheese',
      tone: 'teal',
      body: [
        'A mouse sits in the top-left corner of a maze. The [[yellow|cheese]] is in the bottom-right corner. **1** is a wall, 0 is open floor.',
        'The mouse can step right, down, left or up — never through a wall, never off the maze. Find **any** route, as a list of squares from start to cheese, or say there is none.',
      ],
      note: 'Any route is fine — it does not have to be the shortest.',
      scene: {
        kind: 'story',
        headline: 'Any route from start to cheese',
        props: [
          { icon: 'person', label: 'The mouse', sub: 'starts at (0, 0)', tone: 'teal' },
          { icon: 'map', label: 'The maze', sub: '1 = wall, 0 = open', tone: 'purple' },
          { icon: 'gift', label: 'The cheese', sub: 'waits at (3, 3)', tone: 'yellow' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'No route at all? Then the answer is null.',
      },
    },
    {
      id: 'board',
      label: 'Our maze',
      title: 'A maze with a trap',
      tone: 'blue',
      body: [
        'Here is the 4 × 4 maze. The top row looks like a nice open corridor… but it leads into a [[red|dead end]]. The real way goes down the left side.',
      ],
      note: 'A square is written (row, column), counting from 0.',
      scene: {
        ...base,
        headline: 'Start (0, 0) → cheese (3, 3)',
        frames: [
          {
            hint: 'Dark squares are walls. The mouse is at (0, 0); the cheese is ringed at (3, 3).',
            marks: [...walls, { r: 0, c: 0, tone: 'teal', style: 'ring' }, cheese],
          },
        ],
      },
    },
    {
      id: 'chalk-and-string',
      label: 'Chalk and string',
      title: 'Don’t just wander',
      tone: 'pink',
      body: [
        'A mouse that wanders can walk in circles forever. Our mouse carries two tools: [[green|chalk]] to mark every square it has stood on, so it never steps there again, and a [[orange|string]] that unrolls behind it — the route so far.',
        'At a dead end it **rolls the string back** one square and tries the next way. That is backtracking.',
      ],
      note: 'The chalk marks stay even after backing out: a dead end is never explored twice.',
      scene: {
        kind: 'cards',
        headline: 'Remember where you have been',
        cards: [
          {
            title: 'Wander about',
            lines: ['pick any open square', 'no memory of the past', 'may loop forever'],
            value: '∞ ✗',
            tone: 'red',
            icon: 'dice',
          },
          {
            title: 'Chalk + string',
            lines: [
              'chalk: been here, skip it',
              'string: the route so far',
              'stuck? roll back one',
            ],
            value: 'route ✓',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'order',
      label: 'Which way first?',
      title: 'Always try right, down, left, up',
      tone: 'orange',
      body: [
        'From any square the mouse tries the four ways in a fixed order: [[blue|right]], then down, then left, then up. The first way that leads to the cheese wins.',
        'A way is refused at once if it is **off the maze**, a **wall**, or already **chalked**.',
      ],
      note: 'Because right comes first, the mouse will try the top corridor before going down.',
      scene: {
        ...base,
        headline: 'The four ways, in order',
        frames: [
          {
            hint: 'From (2, 1): 1 right, 2 down, 3 left, 4 up. Down and up are walls here.',
            marks: [...walls, { r: 2, c: 1, tone: 'orange', style: 'ring' }],
            arrows: [
              { from: [2, 1], to: [2, 2], tone: 'blue', label: '1 right' },
              { from: [2, 1], to: [3, 1], tone: 'blue', label: '2 down' },
              { from: [2, 1], to: [2, 0], tone: 'blue', label: '3 left' },
              { from: [2, 1], to: [1, 1], tone: 'blue', label: '4 up' },
            ],
            say: { text: 'off the maze, wall, or chalked? refused', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'dead-end',
      label: 'Into the dead end',
      title: 'Right first… into a dead end',
      tone: 'red',
      body: [
        'The mouse chalks (0, 0) and tries right, right, right — the corridor is open. At (0, 3) right is off the maze, so it goes down to (1, 3).',
        'From (1, 3) every way is refused. Roll the string back, square by square, trying the remaining ways at each one.',
      ],
      note: 'Green shading = chalked. A cross = backed out of. The orange line is the string.',
      scene: {
        ...base,
        headline: 'The top corridor',
        frames: [
          {
            hint: 'Start: the string begins at (0, 0), chalked. Try right first.',
            marks: [...walls, cheese, { r: 0, c: 0, tone: 'green', style: 'fill' }],
            path: { cells: [[0, 0]], tone: 'orange' },
            strip: { label: 'path', items: ['0,0'] },
          },
          {
            hint: 'Right: (0, 1) is open. Step in, chalk it, try right again.',
            marks: [...walls, cheese, { r: 0, c: 0, c2: 1, tone: 'green', style: 'fill' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '0,1'] },
          },
          {
            hint: 'Right: (0, 2) is open. Step in.',
            marks: [...walls, cheese, { r: 0, c: 0, c2: 2, tone: 'green', style: 'fill' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '0,1', '0,2'] },
          },
          {
            hint: 'Right: (0, 3) is open. Step in. Right of it is off the maze, so try down.',
            marks: [...walls, cheese, { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [0, 3],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '0,1', '0,2', '0,3'] },
          },
          {
            hint: '(1, 3): right off the maze, down a wall, left a wall, up chalked. Dead end!',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'red', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [0, 3],
                [1, 3],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '0,1', '0,2', '0,3', '1,3'] },
          },
          {
            hint: 'Roll back off (1, 3). At (0, 3): left is chalked, up is off the maze.',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'red', style: 'cross' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [0, 3],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '0,1', '0,2', '0,3'] },
          },
          {
            hint: 'Roll back off (0, 3). At (0, 2): down is a wall, left chalked, up off the maze.',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'green', style: 'fill' },
              { r: 0, c: 3, r2: 1, tone: 'red', style: 'cross' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '0,1', '0,2'] },
          },
          {
            hint: 'Roll back off (0, 2). At (0, 1): down is a wall, left chalked, up off the maze.',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'green', style: 'fill' },
              { r: 0, c: 2, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 3, tone: 'red', style: 'cross' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 1],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '0,1'] },
          },
          {
            hint: 'Roll back off (0, 1). Back at (0, 0), right is used up: next try is down.',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'green', style: 'fill' },
              { r: 0, c: 1, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 3, tone: 'red', style: 'cross' },
            ],
            path: { cells: [[0, 0]], tone: 'orange' },
            strip: { label: 'path', items: ['0,0'] },
            say: { text: '4 squares backed out of, but they stay chalked', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'second-try',
      label: 'Down the left side',
      title: 'Down, then around to the cheese',
      tone: 'green',
      body: [
        'From (0, 0) the mouse now tries **down**. At each new square it still tries right first — and this time right leads somewhere.',
      ],
      note: 'The cheese square is checked as soon as the mouse steps on it: found → stop at once.',
      scene: {
        ...base,
        headline: 'The second way out of (0, 0)',
        frames: [
          {
            hint: 'Down: (1, 0) is open. Step in. Its right, (1, 1), is a wall, so try down.',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, r2: 1, tone: 'green', style: 'fill' },
              ...deadEnd,
            ],
            path: {
              cells: [
                [0, 0],
                [1, 0],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '1,0'] },
          },
          {
            hint: 'Down: (2, 0) is open. Step in, try right.',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, r2: 2, tone: 'green', style: 'fill' },
              ...deadEnd,
            ],
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 0],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '1,0', '2,0'] },
          },
          {
            hint: 'Right: (2, 1) is open. Step in, try right again.',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, r2: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 1, tone: 'green', style: 'fill' },
              ...deadEnd,
            ],
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 0],
                [2, 1],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '1,0', '2,0', '2,1'] },
          },
          {
            hint: 'Right: (2, 2) is open. Step in. Its right, (2, 3), is a wall, so try down.',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, r2: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 1, c2: 2, tone: 'green', style: 'fill' },
              ...deadEnd,
            ],
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 0],
                [2, 1],
                [2, 2],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '1,0', '2,0', '2,1', '2,2'] },
          },
          {
            hint: 'Down: (3, 2) is open. Step in, try right.',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, r2: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 1, c2: 2, tone: 'green', style: 'fill' },
              { r: 3, c: 2, tone: 'green', style: 'fill' },
              ...deadEnd,
            ],
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 0],
                [2, 1],
                [2, 2],
                [3, 2],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '1,0', '2,0', '2,1', '2,2', '3,2'] },
          },
          {
            hint: 'Right: (3, 3) — the cheese! Add it to the string and stop.',
            marks: [
              ...walls,
              { r: 0, c: 0, r2: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 1, c2: 2, tone: 'green', style: 'fill' },
              { r: 3, c: 2, c2: 3, tone: 'green', style: 'fill' },
              { r: 3, c: 3, tone: 'yellow', style: 'ring' },
              ...deadEnd,
            ],
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 0],
                [2, 1],
                [2, 2],
                [3, 2],
                [3, 3],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '1,0', '2,0', '2,1', '2,2', '3,2', '3,3'] },
            say: { text: 'cheese found: the string is the answer', tone: 'green' },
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
        'The string, from the mouse to the cheese, is the route: [[orange|(0,0) (1,0) (2,0) (2,1) (2,2) (3,2) (3,3)]] — 7 squares, both ends included.',
        'The squares of the dead end are not in it: rolling the string back removed them.',
      ],
      note: 'If the very first call had failed, the answer would be null: no route.',
      scene: {
        ...base,
        headline: 'The string is the route',
        frames: [
          {
            hint: 'Down the left side, across row 2, down to row 3, right to the cheese.',
            marks: [
              ...walls,
              { r: 0, c: 0, tone: 'teal', style: 'ring' },
              { r: 3, c: 3, tone: 'yellow', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 0],
                [2, 1],
                [2, 2],
                [3, 2],
                [3, 3],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '1,0', '2,0', '2,1', '2,2', '3,2', '3,3'] },
            board: [{ label: 'length', value: '7 squares', tone: 'pink' }],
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
        'visited is the chalk, path is the string. dfs steps onto a square: refuse it if it is off the maze, a wall or chalked; else add it to the string. Cheese? Done. Otherwise chalk it and try the four ways; if none works, roll the string back.',
      ],
      note: 'Each square is chalked at most once, so the whole search is at most one visit per square.',
      scene: {
        kind: 'code',
        code: 'func findPathBetweenCells(mat [][]int, sx, sy, dx, dy int) [][2]int {\n\tm, n := len(mat), len(mat[0])\n\tvisited := make([][]bool, m)\n\tfor i := range visited {\n\t\tvisited[i] = make([]bool, n)\n\t}\n\tvar path [][2]int\n\tdirs := [][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}\n\tvar dfs func(int, int) bool\n\tdfs = func(i, j int) bool {\n\t\tif i < 0 || j < 0 || i >= m || j >= n || mat[i][j] == 1 || visited[i][j] {\n\t\t\treturn false\n\t\t}\n\t\tpath = append(path, [2]int{i, j})\n\t\tif i == dx && j == dy {\n\t\t\treturn true\n\t\t}\n\t\tvisited[i][j] = true\n\t\tfor _, d := range dirs {\n\t\t\tif dfs(i+d[0], j+d[1]) {\n\t\t\t\treturn true\n\t\t\t}\n\t\t}\n\t\tpath = path[:len(path)-1]\n\t\treturn false\n\t}\n\tif dfs(sx, sy) {\n\t\treturn path\n\t}\n\treturn nil\n}\n',
        notes: [
          {
            match: 'm, n := len(mat)',
            note: 'maze size',
            tone: 'teal',
            role: 'setup',
            why: 'The off-the-maze check needs to know where the edges are.',
          },
          {
            match: 'visited := make([][]bool, m)',
            note: 'the chalk marks',
            tone: 'green',
            role: 'setup',
            why: 'Chalk stops the mouse from walking in circles forever.',
          },
          {
            match: 'for i := range visited',
            note: 'one chalk row per maze row',
            tone: 'green',
            role: 'loop',
            why: 'A 2-D board needs each row made separately in Go.',
          },
          {
            match: 'visited[i] = make([]bool, n)',
            note: 'all squares start unchalked',
            tone: 'green',
            role: 'setup',
            why: 'Nothing is chalked before the mouse moves.',
          },
          {
            match: 'var path [][2]int',
            note: 'the string: route so far',
            tone: 'orange',
            role: 'setup',
            why: 'The string holds exactly the squares between the mouse and the start.',
          },
          {
            match: 'dirs := [][2]int',
            note: 'right, down, left, up',
            tone: 'blue',
            role: 'setup',
            why: 'A fixed order makes the walk repeatable — right first is why it tries the top corridor.',
          },
          {
            match: 'dfs = func(i, j int) bool',
            note: 'step onto square (i, j)',
            tone: 'orange',
            role: 'recurse',
            why: 'Each call is one step; it says true if the cheese can be reached from here.',
          },
          {
            match: 'mat[i][j] == 1 || visited[i][j]',
            note: 'off the maze, wall or chalked: refuse',
            tone: 'red',
            role: 'guard',
            why: 'Checking on arrival keeps the four calls below simple: they just try every way.',
          },
          {
            match: 'return false',
            note: 'this way is blocked',
            tone: 'red',
            role: 'result',
            why: 'A refused square never touches the string.',
          },
          {
            match: 'path = append(path, [2]int{i, j})',
            note: 'unroll the string onto this square',
            tone: 'orange',
            role: 'push',
            why: 'The square joins the route now; it is removed again if it leads nowhere.',
          },
          {
            match: 'if i == dx && j == dy',
            note: 'the cheese! stop',
            tone: 'pink',
            role: 'compare',
            why: 'Reaching (3, 3) means the string is a full route.',
          },
          {
            match: 'return true',
            note: 'tell every step back: found',
            tone: 'pink',
            role: 'result',
            why: 'true travels back up the calls, so nobody rolls the string back.',
          },
          {
            match: 'visited[i][j] = true',
            note: 'chalk this square',
            tone: 'green',
            role: 'store',
            why: 'Chalked squares are never entered again — that is why (1, 3) refuses (0, 3).',
          },
          {
            match: 'for _, d := range dirs',
            note: 'try right, down, left, up',
            tone: 'blue',
            role: 'loop',
            why: 'The first way that reaches the cheese wins; the rest are not tried.',
          },
          {
            match: 'if dfs(i+d[0], j+d[1])',
            note: 'try each way in order',
            tone: 'blue',
            role: 'recurse',
            why: 'From (0, 0) right fails after the dead end, then down succeeds.',
          },
          {
            match: 'return true',
            note: 'found through this way',
            tone: 'pink',
            role: 'result',
            why: 'Pass the good news up without touching the string.',
          },
          {
            match: 'path = path[:len(path)-1]',
            note: 'dead end: roll the string back',
            tone: 'red',
            role: 'pop',
            why: 'All four ways failed, so this square cannot be on the route — the dead-end corridor leaves the string.',
          },
          {
            match: 'return false',
            note: 'nothing works from here',
            tone: 'red',
            role: 'result',
            why: 'Tells the caller to try its next way.',
          },
          {
            match: 'if dfs(sx, sy)',
            note: 'start the mouse at (0, 0)',
            tone: 'orange',
            role: 'recurse',
            why: 'One call from the start explores the whole maze if it must.',
          },
          {
            match: 'return path',
            note: 'the string is the route',
            tone: 'orange',
            role: 'result',
            why: '(0,0) (1,0) (2,0) (2,1) (2,2) (3,2) (3,3) — only the squares that led on.',
          },
          {
            match: 'return nil',
            note: 'no route at all',
            tone: 'purple',
            role: 'result',
            why: 'If every way from the start fails, there is no route to report.',
          },
        ],
        cost: {
          time: 'each square chalked at most once → O(m × n)',
          space: 'chalk grid + string + call stack → O(m × n)',
        },
      },
    },
  ],
};

export default spec;
