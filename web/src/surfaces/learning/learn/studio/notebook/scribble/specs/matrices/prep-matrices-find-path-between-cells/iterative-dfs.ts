import type { GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same maze as the main explainer): 4 × 4, 1 = wall,
 * start (0,0), destination (3,3)
 *   0 0 0 0
 *   0 1 1 0
 *   0 0 0 1
 *   1 1 0 0
 * → [(0,0), (1,0), (2,0), (2,1), (2,2), (3,2), (3,3)]
 *
 * Instrumented trace (the Go; dirs right, down, left, up). A card is
 * "row,col + next way to try" (→ ↓ ← ↑, ✗ = all four used):
 *    1 (0,0) right (0,1) open → push   [0,0↓ 0,1→]
 *    2 (0,1) right (0,2) open → push   [0,0↓ 0,1↓ 0,2→]
 *    3 (0,2) right (0,3) open → push   [0,0↓ 0,1↓ 0,2↓ 0,3→]
 *    4 (0,3) right off the maze        [… 0,3↓]
 *    5 (0,3) down (1,3) open → push    [0,0↓ 0,1↓ 0,2↓ 0,3← 1,3→]
 *  6-9 (1,3) right off, down wall, left wall, up visited → [… 1,3✗]
 *   10 pop (1,3)                       [0,0↓ 0,1↓ 0,2↓ 0,3←]
 * 11-13 (0,3) left visited, up off → pop        [0,0↓ 0,1↓ 0,2↓]
 * 14-17 (0,2) down wall, left visited, up off → pop   [0,0↓ 0,1↓]
 * 18-21 (0,1) down wall, left visited, up off → pop   [0,0↓]
 *   22 (0,0) down (1,0) open → push    [0,0← 1,0→]
 *   23 (1,0) right (1,1) wall          [0,0← 1,0↓]
 *   24 (1,0) down (2,0) open → push    [0,0← 1,0← 2,0→]
 *   25 (2,0) right (2,1) open → push   [… 2,0↓ 2,1→]
 *   26 (2,1) right (2,2) open → push   [… 2,1↓ 2,2→]
 *   27 (2,2) right (2,3) wall          [… 2,2↓]
 *   28 (2,2) down (3,2) open → push    [… 2,2← 3,2→]
 *   29 (3,2) right (3,3) open → push   [… 3,2↓ 3,3→]
 *   30 top (3,3) is the destination → return path (7 squares)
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

const cheese = { r: 3, c: 3, tone: 'yellow' as const, style: 'ring' as const };

const WAYS = ['→', '↓', '←', '↑', '✗'];

type Card = [number, number, number];

/** The stack strip: each card is a square and the next way it will try. */
const stack = (...cards: Card[]) => ({
  label: 'stack',
  items: cards.map(([r, c, next]) => `${r},${c}${WAYS[next]}`),
});

/** The route drawn on the maze: the squares on the cards, bottom to top. */
const route = (...cards: Card[]) => ({
  cells: cards.map(([r, c]) => [r, c] as [number, number]),
  tone: 'orange' as const,
});

const chalk = (r: number, c: number, r2 = r, c2 = c) => ({
  r,
  c,
  r2,
  c2,
  tone: 'green' as const,
  style: 'fill' as const,
});

/** The backed-out corridor: still chalked, crossed out faintly. */
const deadEnd = [
  chalk(0, 1, 0, 3),
  chalk(1, 3),
  { r: 0, c: 1, c2: 3, tone: 'faint' as const, style: 'cross' as const },
  { r: 1, c: 3, tone: 'faint' as const, style: 'cross' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-find-path-between-cells',
  solution: {
    approachId: 'iterative-dfs',
    label: 'Iterative depth-first search',
    file: 'variants/iterative-dfs.go',
  },
  title: 'Find Path with a stack of cards',
  kicker: 'A mouse, a maze, chalk, and a pile of cards that remembers the way back',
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
        footer: 'This time: a stack of cards remembers the way back.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Let dfs call itself, or keep cards?',
      tone: 'pink',
      body: [
        'The main way lets **dfs call itself**: each call stands on one square, and Go quietly remembers which way to try next when a call comes back.',
        'This way writes that memory down. A [[orange|stack of cards]] replaces the calls, and each card says which way to try next. Same squares, same order, same route — a little more bookkeeping, and no recursion at all.',
      ],
      note: 'Both chalk each square once, so both take O(R × C) time and space.',
      scene: {
        kind: 'cards',
        headline: 'Who remembers the way back?',
        cards: [
          {
            title: 'Recursive DFS',
            lines: ['dfs calls itself', 'Go remembers the way back', 'the main way'],
            value: 'O(R·C)',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Stack of cards',
            lines: [
              'we keep the stack ourselves',
              'card = square + next way',
              'one loop, no recursion',
            ],
            value: 'O(R·C)',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the stack of cards.',
      },
    },
    {
      id: 'cards',
      label: 'The cards',
      title: 'A card: a square and its next way',
      tone: 'orange',
      body: [
        'Each card names a square and the **next way** to try from it: [[blue|→ ↓ ← ↑]], in that order, or [[red|✗]] once all four are used. The top card is where the mouse stands.',
        'One rule, again and again: look at the top card. On the cheese? Done. ✗? Throw it away — the mouse steps back. Otherwise try its next way and turn the card; an open square gets a new card on top.',
      ],
      note: 'The route is always the squares on the cards, bottom to top. Green chalk marks every square already used: it is never entered again.',
      scene: {
        ...base,
        headline: 'One card to start',
        frames: [
          {
            hint: 'The first card, 0,0→: stand on (0, 0), try right next. Down comes after that.',
            marks: [...walls, cheese, chalk(0, 0), { r: 0, c: 0, tone: 'orange', style: 'ring' }],
            arrows: [
              { from: [0, 0], to: [0, 1], tone: 'blue', label: '1 →' },
              { from: [0, 0], to: [1, 0], tone: 'blue', label: '2 ↓' },
            ],
            strip: stack([0, 0, 0]),
            say: { text: 'left and up from (0, 0) are off the maze', tone: 'orange' },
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
        'Right, right, right: each open square gets a new card on top. At (1, 3) every way fails, so its card reads ✗ and is thrown away.',
        'Then each card below gets its turn again, tries its remaining ways, runs out, and is thrown away too.',
      ],
      note: 'Green = chalked. A cross = a card thrown away. The orange line is the route on the cards.',
      scene: {
        ...base,
        headline: 'The top corridor',
        frames: [
          {
            hint: 'Start: one card, 0,0→. (0, 0) is chalked.',
            marks: [...walls, cheese, chalk(0, 0)],
            path: route([0, 0, 0]),
            strip: stack([0, 0, 0]),
            board: [{ label: 'try', value: 'right', tone: 'blue' }],
          },
          {
            hint: 'Try right: (0, 1) is open. Chalk it, new card 0,1→. The card below turns to ↓.',
            marks: [...walls, cheese, chalk(0, 0, 0, 1)],
            path: route([0, 0, 1], [0, 1, 0]),
            strip: stack([0, 0, 1], [0, 1, 0]),
            board: [{ label: 'try', value: 'right: open', tone: 'green' }],
          },
          {
            hint: 'Top card 0,1→ tries right: (0, 2) is open. New card on top.',
            marks: [...walls, cheese, chalk(0, 0, 0, 2)],
            path: route([0, 0, 1], [0, 1, 1], [0, 2, 0]),
            strip: stack([0, 0, 1], [0, 1, 1], [0, 2, 0]),
            board: [{ label: 'try', value: 'right: open', tone: 'green' }],
          },
          {
            hint: 'Top card 0,2→ tries right: (0, 3) is open. New card on top.',
            marks: [...walls, cheese, chalk(0, 0, 0, 3)],
            path: route([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 0]),
            strip: stack([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 0]),
            board: [{ label: 'try', value: 'right: open', tone: 'green' }],
          },
          {
            hint: '0,3→ tries right: off the maze. No new card; it just turns to ↓.',
            marks: [...walls, cheese, chalk(0, 0, 0, 3)],
            path: route([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 0]),
            strip: stack([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 1]),
            board: [{ label: 'try', value: 'right: off', tone: 'red' }],
          },
          {
            hint: '0,3↓ tries down: (1, 3) is open. Chalk it, new card 1,3→.',
            marks: [...walls, cheese, chalk(0, 0, 0, 3), chalk(1, 3)],
            path: route([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 2], [1, 3, 0]),
            strip: stack([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 2], [1, 3, 0]),
            board: [{ label: 'try', value: 'down: open', tone: 'green' }],
          },
          {
            hint: '(1, 3) tries all four: off the maze, wall, wall, chalked. Its card reads ✗.',
            marks: [
              ...walls,
              cheese,
              chalk(0, 0, 0, 3),
              chalk(1, 3),
              { r: 1, c: 3, tone: 'red', style: 'ring' },
            ],
            path: route([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 2], [1, 3, 0]),
            strip: stack([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 2], [1, 3, 4]),
            board: [{ label: 'tries', value: 'off/wall/wall/chalk', tone: 'red' }],
          },
          {
            hint: 'Top card is ✗: throw it away. The mouse is back on (0, 3), whose card says ←.',
            marks: [
              ...walls,
              cheese,
              chalk(0, 0, 0, 3),
              chalk(1, 3),
              { r: 1, c: 3, tone: 'red', style: 'cross' },
            ],
            path: route([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 2]),
            strip: stack([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 2]),
            board: [{ label: 'thrown', value: '1,3', tone: 'red' }],
          },
          {
            hint: '0,3← tries left (chalked), then up (off). Now ✗: throw it away too.',
            marks: [
              ...walls,
              cheese,
              chalk(0, 0, 0, 3),
              chalk(1, 3),
              { r: 0, c: 3, r2: 1, tone: 'red', style: 'cross' },
            ],
            path: route([0, 0, 1], [0, 1, 1], [0, 2, 1]),
            strip: stack([0, 0, 1], [0, 1, 1], [0, 2, 1]),
            board: [{ label: 'thrown', value: '1,3 and 0,3', tone: 'red' }],
          },
          {
            hint: '0,2↓ tries down (wall), left (chalked), up (off). ✗: throw it away.',
            marks: [
              ...walls,
              cheese,
              chalk(0, 0, 0, 3),
              chalk(1, 3),
              { r: 0, c: 2, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 3, tone: 'red', style: 'cross' },
            ],
            path: route([0, 0, 1], [0, 1, 1]),
            strip: stack([0, 0, 1], [0, 1, 1]),
            board: [{ label: 'thrown', value: '3 cards', tone: 'red' }],
          },
          {
            hint: '0,1↓ tries down (wall), left (chalked), up (off). ✗: thrown away. Only 0,0↓ is left.',
            marks: [
              ...walls,
              cheese,
              chalk(0, 0, 0, 3),
              chalk(1, 3),
              { r: 0, c: 1, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 3, tone: 'red', style: 'cross' },
            ],
            path: route([0, 0, 1]),
            strip: stack([0, 0, 1]),
            board: [{ label: 'thrown', value: '4 cards', tone: 'red' }],
            say: { text: '4 cards thrown away, but their squares stay chalked', tone: 'red' },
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
        'The card on (0, 0) still says [[blue|↓]], so now the mouse goes down. Every new card starts at →, and this time right leads somewhere.',
      ],
      note: 'The cheese is checked when its card reaches the top: found → return the route at once.',
      scene: {
        ...base,
        headline: 'The second way out of (0, 0)',
        frames: [
          {
            hint: 'Only 0,0↓ is left. The corridor squares stay chalked, so they are never tried again.',
            marks: [...walls, cheese, chalk(0, 0), ...deadEnd],
            path: route([0, 0, 1]),
            strip: stack([0, 0, 1]),
            board: [{ label: 'try', value: 'down', tone: 'blue' }],
          },
          {
            hint: '0,0↓ tries down: (1, 0) is open. Chalk it, new card 1,0→.',
            marks: [...walls, cheese, chalk(0, 0, 1, 0), ...deadEnd],
            path: route([0, 0, 2], [1, 0, 0]),
            strip: stack([0, 0, 2], [1, 0, 0]),
            board: [{ label: 'try', value: 'down: open', tone: 'green' }],
          },
          {
            hint: '1,0→ tries right: (1, 1) is a wall. The card turns to ↓.',
            marks: [...walls, cheese, chalk(0, 0, 1, 0), ...deadEnd],
            path: route([0, 0, 2], [1, 0, 1]),
            strip: stack([0, 0, 2], [1, 0, 1]),
            board: [{ label: 'try', value: 'right: wall', tone: 'red' }],
          },
          {
            hint: '1,0↓ tries down: (2, 0) is open. New card 2,0→.',
            marks: [...walls, cheese, chalk(0, 0, 2, 0), ...deadEnd],
            path: route([0, 0, 2], [1, 0, 2], [2, 0, 0]),
            strip: stack([0, 0, 2], [1, 0, 2], [2, 0, 0]),
            board: [{ label: 'try', value: 'down: open', tone: 'green' }],
          },
          {
            hint: '2,0→ tries right: (2, 1) is open. New card 2,1→.',
            marks: [...walls, cheese, chalk(0, 0, 2, 0), chalk(2, 1), ...deadEnd],
            path: route([0, 0, 2], [1, 0, 2], [2, 0, 1], [2, 1, 0]),
            strip: stack([0, 0, 2], [1, 0, 2], [2, 0, 1], [2, 1, 0]),
            board: [{ label: 'try', value: 'right: open', tone: 'green' }],
          },
          {
            hint: '2,1→ tries right: (2, 2) is open. New card 2,2→.',
            marks: [...walls, cheese, chalk(0, 0, 2, 0), chalk(2, 1, 2, 2), ...deadEnd],
            path: route([0, 0, 2], [1, 0, 2], [2, 0, 1], [2, 1, 1], [2, 2, 0]),
            strip: stack([0, 0, 2], [1, 0, 2], [2, 0, 1], [2, 1, 1], [2, 2, 0]),
            board: [{ label: 'try', value: 'right: open', tone: 'green' }],
          },
          {
            hint: '2,2→ tries right: (2, 3) is a wall. The card turns to ↓.',
            marks: [...walls, cheese, chalk(0, 0, 2, 0), chalk(2, 1, 2, 2), ...deadEnd],
            path: route([0, 0, 2], [1, 0, 2], [2, 0, 1], [2, 1, 1], [2, 2, 1]),
            strip: stack([0, 0, 2], [1, 0, 2], [2, 0, 1], [2, 1, 1], [2, 2, 1]),
            board: [{ label: 'try', value: 'right: wall', tone: 'red' }],
          },
          {
            hint: '2,2↓ tries down: (3, 2) is open. New card 3,2→.',
            marks: [
              ...walls,
              cheese,
              chalk(0, 0, 2, 0),
              chalk(2, 1, 2, 2),
              chalk(3, 2),
              ...deadEnd,
            ],
            path: route([0, 0, 2], [1, 0, 2], [2, 0, 1], [2, 1, 1], [2, 2, 2], [3, 2, 0]),
            strip: stack([0, 0, 2], [1, 0, 2], [2, 0, 1], [2, 1, 1], [2, 2, 2], [3, 2, 0]),
            board: [{ label: 'try', value: 'down: open', tone: 'green' }],
          },
          {
            hint: '3,2→ tries right: (3, 3) is open. Chalk it, new card 3,3→.',
            marks: [
              ...walls,
              cheese,
              chalk(0, 0, 2, 0),
              chalk(2, 1, 2, 2),
              chalk(3, 2, 3, 3),
              ...deadEnd,
            ],
            path: route(
              [0, 0, 2],
              [1, 0, 2],
              [2, 0, 1],
              [2, 1, 1],
              [2, 2, 2],
              [3, 2, 1],
              [3, 3, 0],
            ),
            strip: stack(
              [0, 0, 2],
              [1, 0, 2],
              [2, 0, 1],
              [2, 1, 1],
              [2, 2, 2],
              [3, 2, 1],
              [3, 3, 0],
            ),
            board: [{ label: 'try', value: 'right: open', tone: 'green' }],
          },
          {
            hint: 'The top card is on (3, 3) — the cheese! Return the route: the squares on the cards.',
            marks: [
              ...walls,
              chalk(0, 0, 2, 0),
              chalk(2, 1, 2, 2),
              chalk(3, 2, 3, 3),
              { r: 3, c: 3, tone: 'yellow', style: 'ring' },
              ...deadEnd,
            ],
            path: route(
              [0, 0, 2],
              [1, 0, 2],
              [2, 0, 1],
              [2, 1, 1],
              [2, 2, 2],
              [3, 2, 1],
              [3, 3, 0],
            ),
            strip: stack(
              [0, 0, 2],
              [1, 0, 2],
              [2, 0, 1],
              [2, 1, 1],
              [2, 2, 2],
              [3, 2, 1],
              [3, 3, 0],
            ),
            say: { text: 'cheese on top: the cards are the route', tone: 'green' },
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
        'The squares on the cards, bottom to top, are the route: [[orange|(0,0) (1,0) (2,0) (2,1) (2,2) (3,2) (3,3)]] — 7 squares, both ends included.',
        'The dead-end squares are not in it: their cards were thrown away. It is the same route the main way finds.',
      ],
      note: 'If the cards had all been thrown away without reaching the cheese, the answer would be nil: no route.',
      scene: {
        ...base,
        headline: 'The cards are the route',
        frames: [
          {
            hint: 'Down the left side, across row 2, down to row 3, right to the cheese.',
            marks: [
              ...walls,
              { r: 0, c: 0, tone: 'teal', style: 'ring' },
              { r: 3, c: 3, tone: 'yellow', style: 'ring' },
            ],
            path: route(
              [0, 0, 0],
              [1, 0, 0],
              [2, 0, 0],
              [2, 1, 0],
              [2, 2, 0],
              [3, 2, 0],
              [3, 3, 0],
            ),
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
        'A frame is a card: a square plus nextDirection. The loop looks at the top card: destination? Return path. Out of ways? Pop it and its square. Otherwise try the next way and push a card for an open square.',
      ],
      note: 'stack and path grow and shrink together, so path is always the squares on the cards.',
      scene: {
        kind: 'code',
        code: 'func findPathBetweenCells(mat [][]int, sx, sy, dx, dy int) [][2]int {\n\tm, n := len(mat), len(mat[0])\n\tdirs := [][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}\n\tvisited := make([][]bool, m)\n\tfor row := range visited {\n\t\tvisited[row] = make([]bool, n)\n\t}\n\tisOpen := func(row, col int) bool {\n\t\treturn row >= 0 && col >= 0 && row < m && col < n && mat[row][col] != 1 && !visited[row][col]\n\t}\n\tif !isOpen(sx, sy) {\n\t\treturn nil\n\t}\n\ttype frame struct {\n\t\trow, col, nextDirection int\n\t}\n\tstack := []frame{{row: sx, col: sy}}\n\tpath := [][2]int{{sx, sy}}\n\tvisited[sx][sy] = true\n\tfor len(stack) > 0 {\n\t\ttop := &stack[len(stack)-1]\n\t\tif top.row == dx && top.col == dy {\n\t\t\treturn path\n\t\t}\n\t\tif top.nextDirection == len(dirs) {\n\t\t\tstack = stack[:len(stack)-1]\n\t\t\tpath = path[:len(path)-1]\n\t\t\tcontinue\n\t\t}\n\t\tdirection := dirs[top.nextDirection]\n\t\ttop.nextDirection++\n\t\tnextRow, nextCol := top.row+direction[0], top.col+direction[1]\n\t\tif isOpen(nextRow, nextCol) {\n\t\t\tvisited[nextRow][nextCol] = true\n\t\t\tstack = append(stack, frame{row: nextRow, col: nextCol})\n\t\t\tpath = append(path, [2]int{nextRow, nextCol})\n\t\t}\n\t}\n\treturn nil\n}',
        notes: [
          {
            match: 'm, n := len(mat)',
            note: 'maze size: 4 × 4',
            tone: 'blue',
            role: 'setup',
            why: 'Every step is checked against these edges, so the maze is measured once.',
          },
          {
            match: 'dirs := ',
            note: 'right, down, left, up',
            tone: 'blue',
            role: 'setup',
            why: 'Each card tries the ways in this fixed order, which is why the mouse heads right first.',
          },
          {
            match: 'visited := make',
            note: 'the chalk marks',
            tone: 'green',
            role: 'setup',
            why: 'Chalk stops the mouse from walking in circles: a chalked square is never stepped on twice.',
          },
          {
            match: 'for row := range visited',
            note: 'one chalk row per maze row',
            tone: 'green',
            role: 'loop',
            why: 'Go needs each row of the grid made on its own before it can be marked.',
          },
          {
            match: 'visited[row] = make',
            note: 'a clean row, no chalk yet',
            tone: 'green',
            role: 'setup',
            why: 'Every square starts unchalked, so any open square may be tried.',
          },
          {
            match: 'isOpen := func',
            note: 'on the maze, not a wall, not chalked?',
            tone: 'red',
            role: 'setup',
            why: 'One helper answers "may I step here?", used for the start and for every move.',
          },
          {
            match: 'return row >= 0',
            note: 'all three tests at once',
            tone: 'red',
            role: 'compare',
            why: 'Edge checks come first so mat and visited are only read for squares on the maze.',
          },
          {
            match: 'if !isOpen(sx, sy)',
            note: 'start on a wall?',
            tone: 'red',
            role: 'guard',
            why: 'A mouse that starts inside a wall can go nowhere, so stop before making any cards.',
          },
          {
            match: 'return nil',
            note: 'start is blocked: no route',
            tone: 'red',
            role: 'result',
            why: 'nil means "no route", the same answer as when every card runs out.',
          },
          {
            match: 'stack := []frame',
            note: 'one card to start, next way →',
            tone: 'orange',
            role: 'push',
            why: 'An explicit pile of cards replaces recursion, so a long route can never overflow the call stack.',
          },
          {
            match: 'path := [][2]int',
            note: 'the route: squares on the cards',
            tone: 'orange',
            role: 'setup',
            why: 'The path grows and shrinks with the pile, so it always spells out the cards from bottom to top.',
          },
          {
            match: 'visited[sx][sy] = true',
            note: 'chalk the start',
            tone: 'green',
            role: 'store',
            why: 'Chalking (0,0) now stops a later card from stepping back onto it.',
          },
          {
            match: 'for len(stack) > 0',
            note: 'while there are cards',
            tone: 'orange',
            role: 'loop',
            why: 'Each turn works on the top card only; an empty pile means every way was tried.',
          },
          {
            match: 'top := &stack',
            note: 'look at the top card',
            tone: 'orange',
            role: 'lookup',
            why: 'A pointer lets us turn this card to its next way without copying it.',
          },
          {
            match: 'if top.row == dx',
            note: 'top card on the cheese? done',
            tone: 'pink',
            role: 'compare',
            why: 'The newest card is where the mouse stands, so reaching (3,3) means the pile is the route.',
          },
          {
            match: 'return path',
            note: 'the 7 squares from start to cheese',
            tone: 'orange',
            role: 'result',
            why: 'The path mirrors the cards, so it already holds the route in order from start to cheese.',
          },
          {
            match: 'if top.nextDirection == len(dirs)',
            note: 'card reads ✗: all four ways used',
            tone: 'red',
            role: 'branch',
            why: 'A dead end like (1,3): nothing left to try here, so the mouse must step back.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'throw the card away',
            tone: 'red',
            role: 'pop',
            why: 'Removing the top card returns the mouse to the square underneath, where it left off.',
          },
          {
            match: 'path = path[:len(path)-1]',
            note: 'and drop it from the route',
            tone: 'red',
            role: 'pop',
            why: 'The dead-end square is not part of the way through, so the route forgets it too.',
          },
          {
            match: 'continue',
            note: 'next turn, with the card below',
            tone: 'red',
            role: 'guard',
            why: 'Start over with whatever card is on top now.',
          },
          {
            match: 'direction := dirs[top.nextDirection]',
            note: 'the way this card tries now',
            tone: 'blue',
            role: 'lookup',
            why: 'The card remembers how far it got, so the mouse never tries the same way twice from one square.',
          },
          {
            match: 'top.nextDirection++',
            note: 'turn the card to its next way',
            tone: 'blue',
            role: 'update',
            why: 'Turning it before stepping means that, after a backtrack, this card resumes with the next way.',
          },
          {
            match: 'nextRow, nextCol :=',
            note: 'the square one step that way',
            tone: 'blue',
            role: 'move',
            why: 'Adding the step gives the square the mouse wants to enter.',
          },
          {
            match: 'if isOpen(nextRow, nextCol)',
            note: 'can the mouse step there?',
            tone: 'red',
            role: 'branch',
            why: 'Walls, edges and chalked squares are refused; the card just waits for its next turn.',
          },
          {
            match: 'visited[nextRow][nextCol] = true',
            note: 'chalk it',
            tone: 'green',
            role: 'store',
            why: 'Chalk goes on as the mouse steps in, so no other card can enter it later.',
          },
          {
            match: 'stack = append(stack, frame',
            note: 'open square: new card on top',
            tone: 'green',
            role: 'push',
            why: 'The new card starts at way 0, so the mouse explores from the new square before going back.',
          },
          {
            match: 'path = append(path',
            note: 'add it to the route',
            tone: 'orange',
            role: 'push',
            why: 'The route grows with the pile, one square per card.',
          },
          {
            match: 'return nil',
            note: 'no cards left: no route',
            tone: 'purple',
            role: 'result',
            why: 'Every reachable square was tried from every side, so the cheese cannot be reached.',
          },
        ],
        cost: {
          time: 'each square gets at most one card → O(R × C)',
          space: 'chalk grid + the stack of cards → O(R × C)',
        },
      },
    },
  ],
};

export default spec;
