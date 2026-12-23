import type { GridFrame, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-12-shortest-path-in-binary-matrix/a-star-grid-searchPart2';

/*
 * Example (same as the reference): grid
 *   [[0,1,1,0,0],
 *    [0,1,0,1,0],
 *    [0,0,1,1,0],
 *    [1,1,0,1,0],
 *    [1,1,1,0,0]] → 6 squares.
 * Traced (instrumented Go run), f = g + h, h = max(rows left, cols left):
 *   pop (0,0) f4 → push (1,0) 1+4
 *   pop (1,0) f5 → push (2,0) 2+4, (2,1) 2+3
 *   pop (2,1) f5 → push (1,2) 3+3, (3,2) 3+2
 *   pop (3,2) f5 → push (4,3) 4+1
 *   pop (4,3) f5 → push (3,4) 5+1, (4,4) 5+0
 *   pop (4,4) → return g + 1 = 6. (2,0), (1,2), (3,4) never opened; no stale entries.
 * The reference BFS opens 12 squares on this board (counted by running it).
 */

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
  solution: {
    approachId: 'a-star-grid-search',
    label: 'A* grid search',
    file: 'variants/a-star.go',
  },
  title: 'Shortest Path in a Matrix by A*',
  kicker: 'The king peeks at the corner and opens the most promising square first',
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
        footer: 'This time: always try the square that looks closest.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Ripple everywhere, or aim?',
      tone: 'pink',
      body: [
        'The main way ripples out ring by ring (**BFS**) in all 8 directions, even away from the corner.',
        'This way, **A***, gives every square a score: [[orange|moves taken]] plus a [[purple|guess of moves left]], and always opens the lowest score next. It needs a heap to find that square, so each pick costs a little extra — O(N² log N) at worst, against BFS’s O(N²).',
      ],
      note: 'A good guess saves a lot of squares. A useless guess makes A* a slower BFS.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to search the board',
        cards: [
          {
            title: 'Ripple (BFS)',
            lines: ['all 8 moves', 'ring after ring', 'the main way'],
            value: 'BFS',
            tone: 'blue',
            icon: 'water',
          },
          {
            title: 'Aim (A*)',
            lines: ['moves taken + a guess', 'open the lowest score', 'a heap finds it'],
            value: 'A*',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow A*.',
      },
    },
    {
      id: 'the-guess',
      label: 'The guess',
      title: 'Guess the moves still to go',
      tone: 'purple',
      body: [
        'The guess **h** is the bigger of two numbers: rows left to go and columns left to go. A diagonal step fixes one of each, so the king needs at least that many moves.',
        'So h [[green|never guesses too high]]. That is the rule that keeps A* honest: it can’t walk past a shorter route.',
      ],
      note: 'Numbers on dry squares are h. Puddles have none — the king never stands there.',
      scene: {
        kind: 'grid',
        headline: 'h = moves left, at least',
        rowLabels: labels,
        colLabels: labels,
        cells: [
          [4, _, _, 4, 4],
          [4, _, 3, _, 3],
          [4, 3, _, _, 2],
          [_, _, 2, _, 1],
          [_, _, _, 1, 0],
        ],
        frames: [
          {
            hint: 'From (2, 1): 2 rows and 3 columns left. The bigger one: h = 3.',
            marks: [
              ...puddles,
              { r: 2, c: 1, tone: 'purple', style: 'ring' },
              { r: 4, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'rows left', value: '2', tone: 'purple' },
              { label: 'cols left', value: '3', tone: 'purple' },
              { label: 'h', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: 'Each step shrinks each gap by at most 1, so 3 more moves is the least he needs.',
            marks: [...puddles, { r: 2, c: 1, tone: 'purple', style: 'ring' }],
            path: {
              cells: [
                [2, 1],
                [3, 2],
                [4, 3],
                [4, 4],
              ],
              tone: 'green',
            },
            board: [{ label: 'moves', value: '3 = h', tone: 'green' }],
            say: { text: 'Here the guess is spot on', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'aim',
      label: 'Lowest score first',
      title: 'Open the lowest score first',
      tone: 'green',
      body: [
        'Each square in the heap shows [[orange|g]] + [[purple|h]]: moves taken + guess. Their sum **f** is the score. The heap always hands back the lowest f; on a tie, the fewer moves taken.',
        'Opening a square means looking at its 8 neighbours and pushing every dry one that just got a shorter walk.',
      ],
      note: 'A ticked square has been opened. The strip is the heap, next pick first.',
      scene: {
        kind: 'grid',
        headline: 'g + h on every pushed square',
        rowLabels: labels,
        colLabels: labels,
        cells: [
          ['0+4', _, _, _, _],
          [_, _, _, _, _],
          [_, _, _, _, _],
          [_, _, _, _, _],
          [_, _, _, _, _],
        ],
        frames: [
          {
            hint: 'Start: (0, 0) has taken 0 moves and guesses 4 more. f = 0 + 4 = 4.',
            marks: [...puddles, { r: 0, c: 0, tone: 'teal', style: 'ring' }],
            strip: { label: 'heap', items: ['0,0'] },
            board: [{ label: 'f', value: '0 + 4 = 4', tone: 'green' }],
          },
          {
            hint: 'Open (0, 0). Its only dry neighbour is (1, 0): 1 move + guess 4 → f = 5.',
            values: [
              ['0+4', _, _, _, _],
              ['1+4', _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            marks: [...puddles, { r: 0, c: 0, tone: 'green', style: 'done' }],
            arrows: [{ from: [0, 0], to: [1, 0], tone: 'green' }],
            strip: { label: 'heap', items: ['1,0'] },
            board: [
              { label: 'opened', value: '(0, 0)', tone: 'teal' },
              { label: 'pushed', value: '(1, 0) f 5', tone: 'green' },
            ],
          },
          {
            hint: 'Open (1, 0): push (2, 0) with 2 + 4 = 6 and (2, 1) with 2 + 3 = 5.',
            values: [
              ['0+4', _, _, _, _],
              ['1+4', _, _, _, _],
              ['2+4', '2+3', _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            marks: [...puddles, { r: 0, c: 0, r2: 1, tone: 'green', style: 'done' }],
            arrows: [
              { from: [1, 0], to: [2, 0], tone: 'green' },
              { from: [1, 0], to: [2, 1], tone: 'green' },
            ],
            strip: { label: 'heap', items: ['2,1', '2,0'] },
            board: [
              { label: 'opened', value: '(1, 0)', tone: 'teal' },
              { label: 'next', value: '(2, 1) f 5', tone: 'green' },
            ],
          },
          {
            hint: 'Open (2, 1), the lowest f. Push (1, 2) with 3 + 3 = 6 and (3, 2) with 3 + 2 = 5.',
            values: [
              ['0+4', _, _, _, _],
              ['1+4', _, '3+3', _, _],
              ['2+4', '2+3', _, _, _],
              [_, _, '3+2', _, _],
              [_, _, _, _, _],
            ],
            marks: [
              ...puddles,
              { r: 0, c: 0, r2: 1, tone: 'green', style: 'done' },
              { r: 2, c: 1, tone: 'green', style: 'done' },
            ],
            arrows: [
              { from: [2, 1], to: [1, 2], tone: 'green' },
              { from: [2, 1], to: [3, 2], tone: 'green' },
            ],
            strip: { label: 'heap', items: ['3,2', '2,0', '1,2'] },
            board: [
              { label: 'opened', value: '(2, 1)', tone: 'teal' },
              { label: 'next', value: '(3, 2) f 5', tone: 'green' },
            ],
          },
          {
            hint: 'Open (3, 2). Its only new dry neighbour is (4, 3): 4 + 1 = 5.',
            values: [
              ['0+4', _, _, _, _],
              ['1+4', _, '3+3', _, _],
              ['2+4', '2+3', _, _, _],
              [_, _, '3+2', _, _],
              [_, _, _, '4+1', _],
            ],
            marks: [
              ...puddles,
              { r: 0, c: 0, r2: 1, tone: 'green', style: 'done' },
              { r: 2, c: 1, tone: 'green', style: 'done' },
              { r: 3, c: 2, tone: 'green', style: 'done' },
            ],
            arrows: [{ from: [3, 2], to: [4, 3], tone: 'green' }],
            strip: { label: 'heap', items: ['4,3', '2,0', '1,2'] },
            board: [
              { label: 'opened', value: '(3, 2)', tone: 'teal' },
              { label: 'next', value: '(4, 3) f 5', tone: 'green' },
            ],
          },
          {
            hint: 'Open (4, 3): push (3, 4) with 5 + 1 = 6 and the corner (4, 4) with 5 + 0 = 5.',
            values: [
              ['0+4', _, _, _, _],
              ['1+4', _, '3+3', _, _],
              ['2+4', '2+3', _, _, _],
              [_, _, '3+2', _, '5+1'],
              [_, _, _, '4+1', '5+0'],
            ],
            marks: [
              ...puddles,
              { r: 0, c: 0, r2: 1, tone: 'green', style: 'done' },
              { r: 2, c: 1, tone: 'green', style: 'done' },
              { r: 3, c: 2, tone: 'green', style: 'done' },
              { r: 4, c: 3, tone: 'green', style: 'done' },
            ],
            arrows: [
              { from: [4, 3], to: [3, 4], tone: 'green' },
              { from: [4, 3], to: [4, 4], tone: 'green' },
            ],
            strip: { label: 'heap', items: ['4,4', '2,0', '1,2', '3,4'] },
            board: [
              { label: 'opened', value: '(4, 3)', tone: 'teal' },
              { label: 'next', value: '(4, 4) f 5', tone: 'pink' },
            ],
          },
          {
            hint: 'The corner (4, 4) comes out of the heap: 5 moves taken. Return 5 + 1 = 6 squares.',
            marks: [
              ...puddles,
              { r: 0, c: 0, r2: 1, tone: 'green', style: 'done' },
              { r: 2, c: 1, tone: 'green', style: 'done' },
              { r: 3, c: 2, tone: 'green', style: 'done' },
              { r: 4, c: 3, tone: 'green', style: 'done' },
              { r: 4, c: 4, tone: 'pink', style: 'fill' },
              { r: 4, c: 4, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'heap', items: ['2,0', '1,2', '3,4'] },
            board: [
              { label: 'opened', value: '(4, 4)', tone: 'pink' },
              { label: 'return', value: '5 + 1 = 6', tone: 'pink' },
            ],
            say: { text: '(2, 0), (1, 2), (3, 4) are never opened', tone: 'purple' },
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
        'After the start, every square A* opened had f = 5, and they line up into the king’s walk: [[pink|6 squares]], with three diagonal slips.',
        'The code counts moves (5), then adds 1 because the problem counts squares.',
      ],
      note: 'Answer: 6 — the same walk the BFS finds.',
      scene: {
        kind: 'grid',
        headline: 'The king’s dry walk',
        rowLabels: labels,
        colLabels: labels,
        cells: board,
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
      id: 'cost',
      label: 'Squares opened',
      title: 'Fewer squares, pricier picks',
      tone: 'purple',
      body: [
        'On our board, BFS opens [[blue|12 squares]] before the corner comes out of its queue. A* opens only [[green|6]] — exactly the squares on the walk.',
        'But every heap pick costs about log of the heap’s size, and with a poor guess A* can open nearly every square. Worst case: O(N² log N) time, O(N²) space.',
      ],
      note: 'If a square ever got a shorter walk later, its old heap entry would be skipped as stale. That never happens on this board.',
      scene: {
        kind: 'cards',
        headline: 'Squares opened on our board',
        cards: [
          {
            title: 'Ripple (BFS)',
            lines: ['every ring, all around', 'the main way'],
            value: '12',
            tone: 'blue',
            icon: 'water',
          },
          {
            title: 'Aim (A*)',
            lines: ['lowest f first', 'this way'],
            value: '6',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
