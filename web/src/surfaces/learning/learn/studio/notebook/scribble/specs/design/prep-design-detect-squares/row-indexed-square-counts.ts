import type { GridFrame, GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the main explainer): add([1,1]) add([3,1]) add([1,3])
 * add([4,4]) count([3,3]) → 1, add([3,1]) count([3,3]) → 2, count([1,1]) → 0.
 * Rows map after the adds: y1 {x1:1, x3:1}, y3 {x1:1}, y4 {x4:1}; then x3 on y1 → 2.
 * From the instrumented Go:
 *   count([3,3]) #1: row 3 = {x1:1}. x1: side −2 → y+side = 1: 1×at(3,1)1×at(1,1)1 = 1;
 *                    y−side = 5: 1×0×0 = 0 → 1.
 *   count([3,3]) #2: x1: y = 1: 1×2×1 = 2; y = 5: 0 → 2.
 *   count([1,1]):    row 1 = {x1:1, x3:2}. x1 = own x, skip. x3: side 2 → y = 3:
 *                    2×at(1,3)1×at(3,3)0 = 0; y = −1: 2×0×0 = 0 → 0.
 * Grid: x = column 0–4, y = row label 5 (top) down to −1 (bottom), so the dot
 * (x, y) is cell [5 − y, x]. The extra rows 5 and −1 hold the squares that
 * run off the coin area. A number = coins on that dot.
 */

const _ = '';

/** The dot grid with these coins on it: [x, y, how many]. */
function coins(...stacks: [number, number, number][]): GridScene['cells'] {
  const cells: (string | number)[][] = Array.from({ length: 7 }, () => [_, _, _, _, _]);
  for (const [x, y, n] of stacks) cells[5 - y]![x] = n;
  return cells;
}

type Mark = NonNullable<GridFrame['marks']>[number];
type SpecInk = Mark['tone'];
const dot = (x: number, y: number, tone: SpecInk, style: Mark['style'] = 'ring'): Mark =>
  style ? { r: 5 - y, c: x, tone, style } : { r: 5 - y, c: x, tone };
const at = (x: number, y: number): [number, number] => [5 - y, x];
/** The whole row y, shaded: the only coins count looks at. */
const band = (y: number): Mark => ({ r: 5 - y, c: 0, c2: 4, tone: 'yellow', style: 'fill' });
const loop = (...pts: [number, number][]): [number, number][] => [
  ...pts.map(([x, y]) => at(x, y)),
  at(pts[0]![0], pts[0]![1]),
];

const dotGrid: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['5', '4', '3', '2', '1', '0', '−1'],
  colLabels: ['0', '1', '2', '3', '4'],
};

const threeCoins = coins([1, 1, 1], [3, 1, 1], [1, 3, 1]);
const fourCoins = coins([1, 1, 1], [3, 1, 1], [1, 3, 1], [4, 4, 1]);
const stacked = coins([1, 1, 1], [3, 1, 2], [1, 3, 1], [4, 4, 1]);

/** Squares for the friend at (3, 3) with partner (1, 3): 2 down, or 2 up. */
const below33 = loop([3, 3], [1, 3], [1, 1], [3, 1]);
const above33 = loop([3, 3], [1, 3], [1, 5], [3, 5]);
/** Squares for the friend at (1, 1) with partner (3, 1): 2 up, or 2 down. */
const above11 = loop([1, 1], [3, 1], [3, 3], [1, 3]);
const below11 = loop([1, 1], [3, 1], [3, -1], [1, -1]);

const count33 = { label: 'call', value: 'count([3, 3])', tone: 'purple' } as const;
const count11 = { label: 'call', value: 'count([1, 1])', tone: 'purple' } as const;

const spec: ScribbleSpec = {
  itemId: 'prep-design-detect-squares',
  solution: {
    approachId: 'row-indexed-square-counts',
    label: 'Row-indexed square counts',
    file: 'variants/row-indexed-square-counts.go',
  },
  title: 'Detect Squares, row by row',
  kicker: 'File the coins by row, then let each coin on the friend’s row build two squares',
  steps: [
    {
      id: 'story',
      label: 'Coins on dots',
      title: 'How many squares can you make?',
      tone: 'teal',
      body: [
        'You put [[orange|coins]] on the dots of a dot grid. Sometimes two coins land on the same dot and make a little stack.',
        'Then a friend points at a dot and asks: how many squares have **my dot** as one corner and **three coins** as the other three corners?',
      ],
      note: 'Squares sit straight (no tilting) and can’t be flat. A dot is written (x, y): x steps across, y steps up.',
      scene: {
        kind: 'story',
        headline: 'Coins on a dot grid',
        props: [
          { icon: 'coin', label: 'Coins', sub: 'add(point)', tone: 'orange' },
          { icon: 'map', label: 'Dot grid', sub: 'x across, y up', tone: 'teal' },
          { icon: 'magnifier', label: 'Friend', sub: 'count(point)', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'place', tone: 'orange' },
          { from: 2, to: 1, label: 'points at', tone: 'purple', dashed: true },
        ],
        footer: 'This time: look along the friend’s own row first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Far corner, or a row partner?',
      tone: 'pink',
      body: [
        'The main way tries **every** dot with coins as the far corner, straight across the square from the friend’s dot. With p coin dots, that is p tries per question.',
        'This way files the coins [[green|by row]]. A coin on the friend’s own row makes one edge of a square, and that edge fits exactly two squares: one going up, one going down.',
        'count only looks along one row: R dots, often far fewer than p. The price: a map inside a map, and two squares to check per partner.',
      ],
      note: 'Both count every square exactly once, so the answers match.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the squares',
        cards: [
          {
            title: 'Far corner',
            lines: ['try every coin dot', 'as the far corner', 'the main way'],
            value: 'O(p)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Row partner',
            lines: ['coins on my own row', 'each one is an edge', 'square up + square down'],
            value: 'O(R)',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'Here we follow the row partners.',
      },
    },
    {
      id: 'row-partner',
      label: 'A row partner',
      title: 'One edge, two possible squares',
      tone: 'green',
      body: [
        'The coins are filed **by row**: for every y, a little list of which x dots hold coins, and how many. So count can open just the friend’s row.',
        'A coin on that row, [[pink|side]] steps away, is one edge of a square. The square must go **side** steps down or **side** steps up. Its last two corners have no choice where to be.',
      ],
      note: 'The rows 5 and −1 at the edges are empty dots: the squares that would hang off the coin area.',
      scene: {
        ...dotGrid,
        headline: 'The friend points at (3, 3)',
        cells: threeCoins,
        frames: [
          {
            hint: 'Open only the friend’s row, y = 3. It holds one coin dot: (1, 3).',
            marks: [band(3), dot(3, 3, 'purple'), dot(1, 3, 'pink')],
            board: [{ label: 'row 3 holds', value: 'x 1: 1 coin', tone: 'pink' }],
          },
          {
            hint: '(1, 3) is 2 steps left of (3, 3): an edge of length 2. side = 1 − 3 = −2.',
            marks: [band(3), dot(3, 3, 'purple'), dot(1, 3, 'pink')],
            arrows: [{ from: at(3, 3), to: at(1, 3), tone: 'pink', label: 'side 2' }],
            board: [{ label: 'side', value: '1 − 3 = −2', tone: 'pink' }],
          },
          {
            hint: '2 down: the corners are (3, 1) and (1, 1). Both have a coin: a square!',
            marks: [dot(3, 3, 'purple'), dot(1, 3, 'pink'), dot(3, 1, 'green'), dot(1, 1, 'green')],
            path: { cells: below33, tone: 'green' },
            board: [{ label: '2 down', value: '1 × 1 × 1 = 1', tone: 'green' }],
          },
          {
            hint: '2 up: the corners would be (3, 5) and (1, 5). No coins there, so no square.',
            marks: [dot(3, 3, 'purple'), dot(1, 3, 'pink'), dot(3, 5, 'red'), dot(1, 5, 'red')],
            path: { cells: above33, tone: 'red' },
            board: [{ label: '2 up', value: '1 × 0 × 0 = 0', tone: 'red' }],
            say: { text: 'one partner on the row → two squares to check', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-one',
      label: 'Four coins, one ask',
      title: 'Four coins, one question',
      tone: 'orange',
      body: [
        'Each add files its coin under its row. Then count([3, 3]) opens [[yellow|row 3]] only, and multiplies the coins on the partner and on the two new corners.',
        'The friend’s dot is circled [[purple|purple]], the row partner [[pink|pink]]. Corners with coins are [[green|green]], empty corners [[red|red]].',
      ],
      note: 'An empty corner has 0 coins, and anything × 0 = 0. So a square with a missing corner adds nothing.',
      scene: {
        ...dotGrid,
        headline: 'A number = coins on that dot',
        cells: coins(),
        frames: [
          {
            hint: 'add([1, 1]): a coin at x 1, filed under row 1.',
            values: coins([1, 1, 1]),
            marks: [dot(1, 1, 'orange')],
            board: [
              { label: 'call', value: 'add([1, 1])', tone: 'orange' },
              { label: 'row 1', value: 'x 1: 1', tone: 'orange' },
            ],
          },
          {
            hint: 'add([3, 1]): another coin on row 1, this time at x 3.',
            values: coins([1, 1, 1], [3, 1, 1]),
            marks: [dot(3, 1, 'orange')],
            board: [
              { label: 'call', value: 'add([3, 1])', tone: 'orange' },
              { label: 'row 1', value: 'x 1: 1 · x 3: 1', tone: 'orange' },
            ],
          },
          {
            hint: 'add([1, 3]): the first coin on row 3, at x 1.',
            values: threeCoins,
            marks: [dot(1, 3, 'orange')],
            board: [
              { label: 'call', value: 'add([1, 3])', tone: 'orange' },
              { label: 'row 3', value: 'x 1: 1', tone: 'orange' },
            ],
          },
          {
            hint: 'add([4, 4]): a lonely coin, filed under row 4. Will it ever help? Watch.',
            values: fourCoins,
            marks: [dot(4, 4, 'orange')],
            board: [
              { label: 'call', value: 'add([4, 4])', tone: 'orange' },
              { label: 'row 4', value: 'x 4: 1', tone: 'orange' },
            ],
          },
          {
            hint: 'count([3, 3]): open row 3. Its only coin dot is (1, 3), 2 steps left. total = 0.',
            marks: [band(3), dot(3, 3, 'purple'), dot(1, 3, 'pink')],
            board: [
              count33,
              { label: 'partner', value: '(1, 3), side −2' },
              { label: 'total', value: '0' },
            ],
          },
          {
            hint: 'Square 2 down: (1, 3) has 1 coin, (3, 1) has 1, (1, 1) has 1. 1 × 1 × 1 = 1.',
            marks: [dot(3, 3, 'purple'), dot(1, 3, 'pink'), dot(3, 1, 'green'), dot(1, 1, 'green')],
            path: { cells: below33, tone: 'green' },
            board: [
              count33,
              { label: '2 down', value: '1 × 1 × 1 = 1', tone: 'green' },
              { label: 'total', value: '1' },
            ],
          },
          {
            hint: 'Square 2 up: (3, 5) and (1, 5) are empty. 1 × 0 × 0 = 0, so total stays 1.',
            marks: [dot(3, 3, 'purple'), dot(1, 3, 'pink'), dot(3, 5, 'red'), dot(1, 5, 'red')],
            path: { cells: above33, tone: 'red' },
            board: [
              count33,
              { label: '2 up', value: '1 × 0 × 0 = 0', tone: 'red' },
              { label: 'total', value: '1' },
            ],
          },
          {
            hint: 'Row 3 has no more coins. count([3, 3]) gives 1.',
            marks: [
              dot(3, 3, 'purple'),
              dot(1, 3, 'green'),
              dot(3, 1, 'green'),
              dot(1, 1, 'green'),
            ],
            path: { cells: below33, tone: 'green' },
            board: [count33, { label: 'gives', value: '1', tone: 'green' }],
            say: { text: 'the lonely coin (4, 4) was never even looked at', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk-two',
      label: 'A stack and a trick',
      title: 'A stack, then a tricky question',
      tone: 'pink',
      body: [
        'A second coin lands on (3, 1). Each coin on a corner is a different choice, so count **multiplies** the stacks: 1 × 2 × 1 = 2 squares.',
        'Then the friend asks about (1, 1). Its row has two coin dots, but one of them is the friend’s own dot.',
      ],
      note: 'A Go map has no fixed order, so the row’s coins may be tried in any order. The total comes out the same.',
      scene: {
        ...dotGrid,
        headline: 'A number = coins on that dot',
        cells: fourCoins,
        frames: [
          {
            hint: 'add([3, 1]) again: a second coin stacks on (3, 1). Row 1 now says x 3: 2.',
            values: stacked,
            marks: [dot(3, 1, 'orange')],
            board: [
              { label: 'call', value: 'add([3, 1])', tone: 'orange' },
              { label: 'row 1', value: 'x 1: 1 · x 3: 2', tone: 'orange' },
            ],
          },
          {
            hint: 'count([3, 3]): partner (1, 3) again. Square 2 down: 1 × 2 × 1 = 2 squares now.',
            marks: [dot(3, 3, 'purple'), dot(1, 3, 'pink'), dot(3, 1, 'green'), dot(1, 1, 'green')],
            path: { cells: below33, tone: 'green' },
            board: [
              count33,
              { label: '2 down', value: '1 × 2 × 1 = 2', tone: 'green' },
              { label: 'total', value: '2' },
            ],
          },
          {
            hint: 'Square 2 up is still empty: + 0. count([3, 3]) gives 2.',
            marks: [dot(3, 3, 'purple'), dot(1, 3, 'pink'), dot(3, 5, 'red'), dot(1, 5, 'red')],
            path: { cells: above33, tone: 'red' },
            board: [
              count33,
              { label: '2 up', value: '1 × 0 × 0 = 0', tone: 'red' },
              { label: 'gives', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'count([1, 1]): open row 1. The coin at x 1 is the friend’s own dot: skip it.',
            marks: [band(1), dot(1, 1, 'purple'), dot(3, 1, 'pink')],
            board: [
              count11,
              { label: 'row 1 holds', value: 'x 1: 1 · x 3: 2' },
              { label: 'total', value: '0' },
            ],
          },
          {
            hint: 'Partner (3, 1), 2 coins, 2 steps right. Square 2 up needs (3, 3): no coin. 2 × 1 × 0 = 0.',
            marks: [dot(1, 1, 'purple'), dot(3, 1, 'pink'), dot(1, 3, 'green'), dot(3, 3, 'red')],
            path: { cells: above11, tone: 'red' },
            board: [
              count11,
              { label: '2 up', value: '2 × 1 × 0 = 0', tone: 'red' },
              { label: 'total', value: '0' },
            ],
          },
          {
            hint: 'Square 2 down: (1, −1) and (3, −1) are empty. 2 × 0 × 0 = 0. count gives 0.',
            marks: [dot(1, 1, 'purple'), dot(3, 1, 'pink'), dot(1, -1, 'red'), dot(3, -1, 'red')],
            path: { cells: below11, tone: 'red' },
            board: [
              count11,
              { label: '2 down', value: '2 × 0 × 0 = 0', tone: 'red' },
              { label: 'gives', value: '0', tone: 'red' },
            ],
            say: { text: 'asking about (3, 3) earlier never put a coin there', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What count said',
      tone: 'teal',
      body: [
        'Three questions, three answers: 1, then 2 after the stack, then 0 — the same as the far-corner way.',
        'Each count looked at one row: one coin dot for (3, 3), two for (1, 1). The far-corner way tried all 4 coin dots each time.',
      ],
      note: 'Answers: 1, 2, 0.',
      scene: {
        kind: 'array',
        headline: 'Each count and its answer',
        showIndex: false,
        rows: [
          { label: 'count', values: ['3,3', '3,3', '1,1'] },
          { label: 'row dots', values: [1, 1, 2] },
          { label: 'gives', values: [1, 2, 0] },
        ],
        frames: [
          {
            hint: 'Same question twice, different answers: the stack on (3, 1) doubled it.',
            marks: [
              { row: 2, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 2, from: 2, tone: 'red', style: 'ring' },
            ],
            hops: [{ row: 2, from: 0, to: 1, tone: 'green', label: '× 2' }],
            board: [{ label: 'answers', value: '1, 2, 0', tone: 'teal' }],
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
        'rows is a map inside a map: row y → (x → coins). Count opens the friend’s row and, for every other x on it, adds the square on each side of that edge.',
        'side keeps its sign, so y + side and y − side are the two square heights, one each way. In the costs, R = coin dots on the asked row, P = all coin dots.',
      ],
      note: 'Reading a dot that is not in a Go map gives 0, so an empty corner makes the product 0.',
      scene: {
        kind: 'code',
        code: 'type DetectSquares struct {\n\trows map[int]map[int]int\n}\n\nfunc Constructor() DetectSquares {\n\treturn DetectSquares{rows: map[int]map[int]int{}}\n}\n\nfunc (d *DetectSquares) Add(point []int) {\n\tx, y := point[0], point[1]\n\tif d.rows[y] == nil {\n\t\td.rows[y] = map[int]int{}\n\t}\n\td.rows[y][x]++\n}\n\nfunc (d *DetectSquares) at(x, y int) int {\n\treturn d.rows[y][x]\n}\n\nfunc (d *DetectSquares) Count(point []int) int {\n\tx, y := point[0], point[1]\n\ttotal := 0\n\tfor otherX, horizontalCount := range d.rows[y] {\n\t\tif otherX == x {\n\t\t\tcontinue\n\t\t}\n\t\tside := otherX - x\n\t\ttotal += horizontalCount * d.at(x, y+side) * d.at(otherX, y+side)\n\t\ttotal += horizontalCount * d.at(x, y-side) * d.at(otherX, y-side)\n\t}\n\treturn total\n}\n',
        notes: [
          {
            match: 'rows map[int]map[int]int',
            note: 'row y → (x → coins on that dot)',
            tone: 'orange',
            role: 'setup',
            why: "Filing by row lets count open one row's coins instead of trying every coin dot as a far corner.",
          },
          {
            match: 'return DetectSquares{rows: map[int]map[int]int{}}',
            note: 'an empty grid: no rows yet',
            tone: 'orange',
            role: 'result',
            why: 'Rows are opened only when a coin lands on them, so empty rows cost nothing.',
          },
          {
            match: 'x, y := point[0], point[1]',
            note: 'where the coin lands',
            tone: 'orange',
            role: 'setup',
            why: 'The row number y picks the list; x is the dot inside it.',
          },
          {
            match: 'if d.rows[y] == nil {',
            note: 'first coin on this row? open a list',
            tone: 'orange',
            role: 'guard',
            why: "Writing into a missing inner map would crash in Go, so the row's list is made first.",
          },
          {
            match: 'd.rows[y] = map[int]int{}',
            note: 'a new, empty row list',
            tone: 'orange',
            role: 'store',
            why: 'From now on coins on row y have somewhere to be counted.',
          },
          {
            match: 'd.rows[y][x]++',
            note: 'add: one more coin, filed by row',
            tone: 'orange',
            role: 'update',
            why: 'A second coin on (3, 1) makes a stack of 2 — each coin is a separate choice for a corner.',
          },
          {
            match: 'return d.rows[y][x]',
            note: 'coins on one dot; an empty dot gives 0',
            tone: 'teal',
            role: 'lookup',
            why: "A missing row or dot reads as 0, so a corner with no coin wipes out that square's product.",
          },
          {
            match: 'x, y := point[0], point[1]',
            note: "the friend's dot",
            tone: 'purple',
            role: 'setup',
            why: "The friend's dot is one corner; its row y is the only row count opens.",
          },
          {
            match: 'total := 0',
            note: 'squares found so far',
            tone: 'green',
            role: 'setup',
            why: 'Each row partner adds the squares it can make, up and down.',
          },
          {
            match: 'for otherX, horizontalCount := range d.rows[y] {',
            note: "only the coins on the friend's row",
            tone: 'pink',
            role: 'loop',
            why: "Every square has an edge on the friend's row, so R dots on one row replace trying all p coin dots.",
          },
          {
            match: 'if otherX == x {',
            note: "the friend's own dot: skip",
            tone: 'red',
            role: 'compare',
            why: 'An edge needs two different dots; a side of 0 would make no square at all.',
          },
          {
            match: 'continue',
            note: 'try the next partner',
            tone: 'red',
            role: 'move',
            why: "Coins stacked on the friend's own dot can't be the partner corner.",
          },
          {
            match: 'side := otherX - x',
            note: 'the edge length, with a sign',
            tone: 'pink',
            role: 'setup',
            why: "A square's sides are all equal, so the edge length tells exactly how far up or down the other corners are.",
          },
          {
            match: 'total += horizontalCount * d.at(x, y+side) * d.at(otherX, y+side)',
            note: 'partner × the two corners, one way',
            tone: 'green',
            role: 'update',
            why: 'Each coin on each corner is a different choice, so the stacks multiply — like 1 × 2 × 1 = 2.',
          },
          {
            match: 'total += horizontalCount * d.at(x, y-side) * d.at(otherX, y-side)',
            note: '…and the square the other way',
            tone: 'green',
            role: 'update',
            why: 'One edge fits exactly two squares, one on each side, so both are counted.',
          },
          {
            match: 'return total',
            note: 'all the squares added up',
            tone: 'green',
            role: 'result',
            why: 'The sum over all row partners is the answer — 1, then 2, then 0 in our story.',
          },
        ],
        cost: {
          time: 'add: O(1) on average · count: the row’s dots → O(R)',
          space: 'one entry per dot that has coins → O(P)',
        },
      },
    },
  ],
};

export default spec;
