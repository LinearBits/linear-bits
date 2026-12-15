import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): grid [[1,3,1],[1,5,1],[4,2,1]] → 7.
 * Top-down from the fridge (2,2), asking above before left; the start (0,0) answers its creak 1:
 *   (2,2) → (1,2) → (0,2) → (0,1) → (0,0)=1; write (0,1)=3+1=4, (0,2)=1+4=5
 *   (1,2) → (1,1) → (0,1) memo hit 4, (1,0) → (0,0)=1; write (1,0)=1+1=2, (1,1)=5+min(4,2)=7
 *   write (1,2)=1+min(5,7)=6
 *   (2,2) → (2,1) → (1,1) memo hit 7, (2,0) → (1,0) memo hit 2; write (2,0)=4+2=6,
 *   (2,1)=2+min(7,6)=8, (2,2)=1+min(6,8)=7
 * 13 asks, 8 memo writes, 3 memo hits (19 asks without the memo). The grid is never changed.
 * Drawn as two panels: the floor's creaks (cols 0–2) and the memo (cols 3–5).
 */

const e = '';
const panels: Pick<GridScene, 'rowLabels' | 'colLabels' | 'gaps'> = {
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '0', '1', '2'],
  gaps: { cols: [2] },
};

/* creaks | memo row */
const row = (creaks: number[], memo: SpecCell[]): SpecCell[] => [...creaks, ...memo];
const floor = [
  [1, 3, 1],
  [1, 5, 1],
  [4, 2, 1],
];
const board = (m0: SpecCell[], m1: SpecCell[], m2: SpecCell[]): SpecCell[][] => [
  row(floor[0]!, m0),
  row(floor[1]!, m1),
  row(floor[2]!, m2),
];

const blank = board([e, e, e], [e, e, e], [e, e, e]);
const topDone = board([e, 4, 5], [e, e, e], [e, e, e]);
const middleDone = board([e, 4, 5], [2, 7, 6], [e, e, e]);
const filled = board([e, 4, 5], [2, 7, 6], [6, 8, 7]);

const spec: ScribbleSpec = {
  itemId: 'imp-74-minimum-path-sum',
  solution: {
    approachId: 'top-down-memoization',
    label: 'Top-down memoization',
    file: 'variants/top-down-dp.go',
  },
  title: 'Minimum Path Sum by asking back',
  kicker: 'Start at the fridge, ask “what is the quietest way to you?”, and write it down',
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
        footer: 'This time: start at the fridge and ask backwards.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Fill from the door, or ask back?',
      tone: 'pink',
      body: [
        'The main way works forwards from your door: edges first, then the inside, writing each route total straight into the grid over the creak numbers.',
        'This way starts at the [[pink|fridge]] and asks backwards: “what is the quietest route to you?” Each tile asks the tile above and the tile on its left, and keeps every answer in a [[purple|memo]]. The floor itself is never changed.',
      ],
      note: 'Same totals, same 7 — but the memo is a whole extra table, where the main way needs no extra room.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the quietest route',
        cards: [
          {
            title: 'Fill from door',
            lines: ['edges first, then inside', 'totals written in the grid', 'no extra table'],
            value: 'O(m·n)',
            tone: 'blue',
            icon: 'door',
          },
          {
            title: 'Ask from fridge',
            lines: ['ask above and left', 'take the quieter one', 'memo every answer'],
            value: 'O(m·n)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the backwards asking.',
      },
    },
    {
      id: 'idea',
      label: 'Ask the ways in',
      title: 'Ask the two ways in',
      tone: 'orange',
      body: [
        'You can only step onto a tile from [[blue|above]] or from the [[green|left]]. So a tile that doesn’t know its quietest total asks those two tiles, takes the **quieter**, and adds its own creak.',
        'Left: the floor’s creaks. Right: the [[purple|memo]], where each answer is written the first time it is worked out.',
      ],
      note: 'total(r, c) = creak(r, c) + min(total above, total left)',
      scene: {
        kind: 'grid',
        ...panels,
        headline: 'Creaks (left) · memo (right)',
        cells: blank,
        frames: [
          {
            hint: 'The fridge tile creaks 1. It asks (1, 2) above and (2, 1) on its left.',
            marks: [
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 2, c: 5, tone: 'orange', style: 'fill' },
              { r: 1, c: 5, tone: 'blue', style: 'ring' },
              { r: 2, c: 4, tone: 'green', style: 'ring' },
            ],
            arrows: [
              { from: [1, 5], to: [2, 5], tone: 'blue', label: '?' },
              { from: [2, 4], to: [2, 5], tone: 'green', label: '?' },
            ],
            say: { text: 'total(2, 2) = 1 + min(above, left)', tone: 'orange' },
          },
          {
            hint: 'The start tile answers with its own creak, 1. A tile with no neighbour on a side skips it.',
            marks: [
              { r: 0, c: 1, c2: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 0, r2: 2, tone: 'blue', style: 'fill' },
              { r: 0, c: 0, tone: 'teal', style: 'ring' },
            ],
            board: [
              { label: 'start', value: 'creak 1', tone: 'teal' },
              { label: 'top row', value: 'left only', tone: 'green' },
              { label: 'left col', value: 'above only', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-right',
      label: 'Up the right side',
      title: 'The fridge asks above first',
      tone: 'green',
      body: [
        'Every question waits for its answers, so the open questions pile up like a [[purple|stack]] of plates. The top one is being worked on.',
        'The first dive goes up the right side and along the top row, all the way to your door.',
      ],
      note: 'The stack strip shows the open questions as (row, column). The shaded end is the newest.',
      scene: {
        kind: 'grid',
        ...panels,
        headline: 'Ask above, then left',
        cells: blank,
        frames: [
          {
            hint: 'Ask the fridge, (2, 2). First it asks the tile above: (1, 2).',
            marks: [
              { r: 2, c: 5, tone: 'orange', style: 'ring' },
              { r: 1, c: 5, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['2,2'] },
          },
          {
            hint: '(1, 2) asks above: (0, 2). Top-row tiles only ask left: (0, 1), then (0, 0).',
            marks: [
              { r: 0, c: 5, tone: 'orange', style: 'ring' },
              { r: 0, c: 4, tone: 'orange', style: 'ring' },
              { r: 0, c: 0, tone: 'teal', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['2,2', '1,2', '0,2', '0,1', '0,0'] },
          },
          {
            hint: 'The start answers 1. So (0, 1) = its creak 3 + 1 = 4. Into the memo.',
            values: board([e, 4, e], [e, e, e], [e, e, e]),
            marks: [
              { r: 0, c: 4, tone: 'purple', style: 'fill' },
              { r: 0, c: 1, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [0, 0], to: [0, 4], tone: 'green', label: '1' }],
            strip: { label: 'stack', items: ['2,2', '1,2', '0,2', '0,1'] },
            board: [{ label: 'memo (0, 1)', value: '3 + 1 = 4', tone: 'purple' }],
          },
          {
            hint: '(0, 2) = its creak 1 + 4 from the left = 5. Into the memo.',
            values: topDone,
            marks: [
              { r: 0, c: 5, tone: 'purple', style: 'fill' },
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [0, 4], to: [0, 5], tone: 'green', label: '4' }],
            strip: { label: 'stack', items: ['2,2', '1,2', '0,2'] },
            board: [{ label: 'memo (0, 2)', value: '1 + 4 = 5', tone: 'purple' }],
          },
          {
            hint: '(1, 2) got 5 from above. Now it asks its left neighbour: (1, 1).',
            marks: [
              { r: 1, c: 5, tone: 'orange', style: 'ring' },
              { r: 1, c: 4, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [0, 5], to: [1, 5], tone: 'blue', label: '5' }],
            strip: { label: 'stack', items: ['2,2', '1,2', '1,1'] },
            say: { text: 'from above: 5 creaks', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk-middle',
      label: 'The middle tile',
      title: 'The middle tile — a memo hit',
      tone: 'purple',
      body: [
        'The loud middle tile (5) asks above — and that tile is [[purple|already in the memo]]. No asking all over again.',
        'Its left side needs one new answer, then (1, 1) and (1, 2) can both finish.',
      ],
      note: 'The ✓ marks the quieter way in.',
      scene: {
        kind: 'grid',
        ...panels,
        headline: 'Creak + the quieter answer',
        cells: topDone,
        frames: [
          {
            hint: '(1, 1) asks above: (0, 1) is in the memo — 4. No new asking!',
            marks: [
              { r: 1, c: 4, tone: 'orange', style: 'ring' },
              { r: 0, c: 4, tone: 'purple', style: 'fill' },
              { r: 0, c: 4, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['2,2', '1,2', '1,1', '0,1'] },
            board: [{ label: 'memo hit', value: '(0, 1) → 4', tone: 'purple' }],
          },
          {
            hint: '(1, 1) asks left: (1, 0). It asks above — the start, 1. It has no left side.',
            marks: [
              { r: 1, c: 3, tone: 'orange', style: 'ring' },
              { r: 0, c: 0, tone: 'teal', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['2,2', '1,2', '1,1', '1,0', '0,0'] },
          },
          {
            hint: '(1, 0) = its creak 1 + 1 from above = 2. Into the memo.',
            values: board([e, 4, 5], [2, e, e], [e, e, e]),
            marks: [
              { r: 1, c: 3, tone: 'purple', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [0, 0], to: [1, 3], tone: 'blue', label: '1' }],
            strip: { label: 'stack', items: ['2,2', '1,2', '1,1', '1,0'] },
            board: [{ label: 'memo (1, 0)', value: '1 + 1 = 2', tone: 'purple' }],
          },
          {
            hint: '(1, 1) = its creak 5 + min(4 above, 2 left) = 7. Into the memo.',
            values: board([e, 4, 5], [2, 7, e], [e, e, e]),
            marks: [
              { r: 1, c: 4, tone: 'purple', style: 'fill' },
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
            ],
            arrows: [
              { from: [0, 4], to: [1, 4], tone: 'blue', label: '4' },
              { from: [1, 3], to: [1, 4], tone: 'green', label: '2 ✓' },
            ],
            strip: { label: 'stack', items: ['2,2', '1,2', '1,1'] },
            board: [{ label: 'memo (1, 1)', value: '5 + 2 = 7', tone: 'purple' }],
          },
          {
            hint: '(1, 2) = its creak 1 + min(5 above, 7 left) = 6. Into the memo.',
            values: middleDone,
            marks: [
              { r: 1, c: 5, tone: 'purple', style: 'fill' },
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
            ],
            arrows: [
              { from: [0, 5], to: [1, 5], tone: 'blue', label: '5 ✓' },
              { from: [1, 4], to: [1, 5], tone: 'green', label: '7' },
            ],
            strip: { label: 'stack', items: ['2,2', '1,2'] },
            board: [{ label: 'memo (1, 2)', value: '1 + 5 = 6', tone: 'purple' }],
          },
        ],
      },
    },
    {
      id: 'walk-left',
      label: 'The fridge asks left',
      title: 'The fridge asks left',
      tone: 'green',
      body: [
        'Above the fridge the answer was 6. Now the fridge asks its left neighbour — and two of the answers it needs are [[purple|already in the memo]].',
      ],
      note: 'Three memo hits in all: (0, 1), (1, 1) and (1, 0).',
      scene: {
        kind: 'grid',
        ...panels,
        headline: 'The bottom row, from the memo',
        cells: middleDone,
        frames: [
          {
            hint: 'Back at the fridge: above gave 6. Now it asks its left neighbour, (2, 1).',
            marks: [
              { r: 2, c: 5, tone: 'orange', style: 'ring' },
              { r: 2, c: 4, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [1, 5], to: [2, 5], tone: 'blue', label: '6' }],
            strip: { label: 'stack', items: ['2,2', '2,1'] },
          },
          {
            hint: '(2, 1) asks above: (1, 1) is in the memo — 7.',
            marks: [
              { r: 2, c: 4, tone: 'orange', style: 'ring' },
              { r: 1, c: 4, tone: 'purple', style: 'fill' },
              { r: 1, c: 4, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['2,2', '2,1', '1,1'] },
            board: [{ label: 'memo hit', value: '(1, 1) → 7', tone: 'purple' }],
          },
          {
            hint: '(2, 1) asks left: (2, 0). It asks above: (1, 0) is in the memo — 2.',
            marks: [
              { r: 2, c: 3, tone: 'orange', style: 'ring' },
              { r: 1, c: 3, tone: 'purple', style: 'fill' },
              { r: 1, c: 3, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['2,2', '2,1', '2,0', '1,0'] },
            board: [{ label: 'memo hit', value: '(1, 0) → 2', tone: 'purple' }],
          },
          {
            hint: '(2, 0) = its creak 4 + 2 from above = 6. Into the memo.',
            values: board([e, 4, 5], [2, 7, 6], [6, e, e]),
            marks: [
              { r: 2, c: 3, tone: 'purple', style: 'fill' },
              { r: 2, c: 0, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [1, 3], to: [2, 3], tone: 'blue', label: '2' }],
            strip: { label: 'stack', items: ['2,2', '2,1', '2,0'] },
            board: [{ label: 'memo (2, 0)', value: '4 + 2 = 6', tone: 'purple' }],
          },
          {
            hint: '(2, 1) = its creak 2 + min(7 above, 6 left) = 8. Into the memo.',
            values: board([e, 4, 5], [2, 7, 6], [6, 8, e]),
            marks: [
              { r: 2, c: 4, tone: 'purple', style: 'fill' },
              { r: 2, c: 1, tone: 'orange', style: 'ring' },
            ],
            arrows: [
              { from: [1, 4], to: [2, 4], tone: 'blue', label: '7' },
              { from: [2, 3], to: [2, 4], tone: 'green', label: '6 ✓' },
            ],
            strip: { label: 'stack', items: ['2,2', '2,1'] },
            board: [{ label: 'memo (2, 1)', value: '2 + 6 = 8', tone: 'purple' }],
          },
          {
            hint: 'The fridge = its creak 1 + min(6 above, 8 left) = 7. The quietest total is 7!',
            values: filled,
            marks: [
              { r: 2, c: 5, tone: 'pink', style: 'fill' },
              { r: 2, c: 5, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [1, 5], to: [2, 5], tone: 'blue', label: '6 ✓' },
              { from: [2, 4], to: [2, 5], tone: 'green', label: '8' },
            ],
            strip: { label: 'stack', items: ['2,2'] },
            board: [{ label: 'memo (2, 2)', value: '1 + 6 = 7', tone: 'pink' }],
            say: { text: 'quietest route: 7 creaks', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'why-memo',
      label: 'Why the memo',
      title: 'Without the memo, questions repeat',
      tone: 'blue',
      body: [
        'Forget the memo and a tile asked twice is worked out twice — along with every tile it asks. On this floor that is 19 asks instead of 13.',
        'On a bigger floor the repeats [[red|explode]]: each tile asks two more, and they each ask two more…',
      ],
      note: 'With the memo, each tile is worked out once and every later ask is a quick lookup.',
      scene: {
        kind: 'growth',
        headline: 'Asks with the memo vs without',
        rows: [
          { left: '3 × 3', right: '13 asks, not 19' },
          { left: '10 × 10', right: '181 asks, not 184,755' },
          { left: '20 × 20', right: '761, not 137.8 billion' },
        ],
        mood: 'happy',
        footer: 'With the memo: fewer than 2 asks per tile.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The fridge’s question comes back with [[pink|7]]. Follow the quieter answers back from the fridge and you find the route: right, right, down, down.',
        'Its creaks: 1 + 3 + 1 + 1 + 1 = 7.',
      ],
      note: 'Answer: 7. The memo never needed a box for the start tile.',
      scene: {
        kind: 'grid',
        ...panels,
        headline: 'Follow the quieter answers back',
        cells: filled,
        frames: [
          {
            hint: '7 ← 6 above ← 5 above ← 4 on the left ← the start: right, right, down, down.',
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
            marks: [
              { r: 2, c: 5, tone: 'pink', style: 'ring' },
              { r: 0, c: 4, c2: 5, tone: 'green', style: 'fill' },
              { r: 1, c: 5, r2: 2, tone: 'green', style: 'fill' },
            ],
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
        'btMinPathSum is one question: “what is the quietest route to (r, c)?” The start answers its creak, the memo answers repeats, and everything else asks above and left.',
      ],
      note: 'best starts huge, so a side that is not there can never win the min.',
      scene: {
        kind: 'code',
        code: 'func minPathSumMemo(grid [][]int) int {\n\tm, n := len(grid), len(grid[0])\n\tmemo := map[[2]int]int{}\n\treturn btMinPathSum(grid, m-1, n-1, memo)\n}\n\nfunc btMinPathSum(grid [][]int, r, c int, memo map[[2]int]int) int {\n\tif r == 0 && c == 0 {\n\t\treturn grid[0][0]\n\t}\n\tkey := [2]int{r, c}\n\tif v, ok := memo[key]; ok {\n\t\treturn v\n\t}\n\tbest := 1 << 30\n\tif r > 0 {\n\t\tbest = min(best, btMinPathSum(grid, r-1, c, memo))\n\t}\n\tif c > 0 {\n\t\tbest = min(best, btMinPathSum(grid, r, c-1, memo))\n\t}\n\tmemo[key] = grid[r][c] + best\n\treturn memo[key]\n}\n',
        notes: [
          {
            match: 'm, n := len(grid), len(grid[0])',
            note: 'rows and columns of the floor',
            tone: 'pink',
            role: 'setup',
            why: 'The first question is the bottom-right tile, so its row and column are needed.',
          },
          {
            match: 'memo := map[[2]int]int{}',
            note: 'the memo: quietest totals found so far',
            tone: 'purple',
            role: 'setup',
            why: 'Unlike the reference, which writes totals into the grid, the memo leaves the floor untouched — at the cost of a map.',
          },
          {
            match: 'return btMinPathSum(grid, m-1, n-1, memo)',
            note: 'first question: the fridge tile',
            tone: 'pink',
            role: 'result',
            why: 'Top-down starts at the goal (2,2) and asks backward; its answer, [[pink|7]], comes back up the call stack.',
          },
          {
            match: 'if r == 0 && c == 0',
            note: 'the start: just its own creak',
            tone: 'teal',
            role: 'guard',
            why: 'Every backward chain ends at the start tile, which has no tile before it.',
          },
          {
            match: 'return grid[0][0]',
            note: 'the start: just its creak, 1',
            tone: 'teal',
            role: 'result',
            why: 'Every backward chain ends on tile (0,0), whose total is its own creak 1 — (0,1) = 3 + 1 = 4 and (1,0) = 1 + 1 = 2 build on it.',
          },
          {
            match: 'key := [2]int{r, c}',
            note: 'the tile’s name in the memo',
            tone: 'purple',
            role: 'setup',
            why: 'Row and column pin down one tile, so the pair is the key.',
          },
          {
            match: 'if v, ok := memo[key]',
            note: 'asked before? reuse the memo',
            tone: 'purple',
            role: 'lookup',
            why: 'Tiles (0,1), (1,1) and (1,0) are each asked twice; 3 hits cut 19 asks to 13.',
          },
          {
            match: 'return v',
            note: 'hand back the saved total',
            tone: 'purple',
            role: 'result',
            why: 'A hit returns at once: (2,1) asks (1,1) and gets 7 without asking (0,1) or (1,0) again — 3 hits in all.',
          },
          {
            match: 'best := 1 << 30',
            note: 'a huge number any real route beats',
            tone: 'orange',
            role: 'setup',
            why: 'Edge tiles have only one way in; starting huge lets min pick whichever exists.',
          },
          {
            match: 'if r > 0',
            note: 'a tile above exists: ask it',
            tone: 'blue',
            role: 'guard',
            why: 'You can only step down or right, so the way in is from above or from the left.',
          },
          {
            match: 'best = min(best, btMinPathSum(grid, r-1, c, memo))',
            note: 'the quietest total from above',
            tone: 'blue',
            role: 'recurse',
            why: 'Same question on a smaller floor: the quietest walk to the tile above.',
          },
          {
            match: 'if c > 0',
            note: 'a tile on the left exists: ask it',
            tone: 'green',
            role: 'guard',
            why: 'The top row has no tile above, so the left is its only way in.',
          },
          {
            match: 'best = min(best, btMinPathSum(grid, r, c-1, memo))',
            note: 'or from the left, if quieter',
            tone: 'green',
            role: 'recurse',
            why: 'At (1,1), above gives 4 and left gives 2, so the left wins.',
          },
          {
            match: 'memo[key] = grid[r][c] + best',
            note: 'own creak + quieter way in, written down',
            tone: 'purple',
            role: 'store',
            why: '(1,1) = 5 + min(4, 2) = 7, saved so (2,1) can read it later.',
          },
          {
            match: 'return memo[key]',
            note: 'hand the answer back',
            tone: 'blue',
            role: 'result',
            why: 'The tile that asked gets the quietest total to this tile.',
          },
        ],
        cost: {
          time: 'every tile worked out once → O(m × n)',
          space: 'a memo box per tile → O(m × n)',
        },
      },
    },
  ],
};

export default spec;
