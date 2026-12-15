import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 4 × 5 board
 *   X X . . X
 *   . . . . X
 *   X . X . X
 *   X . . . .        → 4 battleships.
 *
 * Instrumented trace (pythonSolution, same as the Go), every X in scan order:
 *   (0,0) up no,  left no  → count, cnt 1
 *   (0,1) up no,  left X   → skip
 *   (0,4) up no,  left no  → count, cnt 2
 *   (1,4) up X,   left no  → skip
 *   (2,0) up no,  left no  → count, cnt 3
 *   (2,2) up no,  left no  → count, cnt 4
 *   (2,4) up X,   left no  → skip
 *   (3,0) up X,   left no  → skip
 *   → 4
 */

const board = [
  ['X', 'X', '.', '.', 'X'],
  ['.', '.', '.', '.', 'X'],
  ['X', '.', 'X', '.', 'X'],
  ['X', '.', '.', '.', '.'],
];

const base: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '4'],
  cells: board,
};

const ships = [
  { r: 0, c: 0, c2: 1, tone: 'blue' as const, style: 'fill' as const },
  { r: 0, c: 4, r2: 2, tone: 'blue' as const, style: 'fill' as const },
  { r: 2, c: 0, r2: 3, tone: 'blue' as const, style: 'fill' as const },
  { r: 2, c: 2, tone: 'blue' as const, style: 'fill' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-battleships-in-a-board',
  title: 'How Battleships in a Board works',
  kicker: 'A spy photo of a harbour, and a trick that counts every ship by its nose',
  steps: [
    {
      id: 'story',
      label: 'The spy photo',
      title: 'How many ships are in the harbour?',
      tone: 'teal',
      body: [
        'A spy plane photographs a harbour and turns it into a grid: [[blue|X]] is a piece of ship, [[teal|.]] is water.',
        'Every ship is a straight line of X squares, either **across** or **down**. Two ships never touch side by side. How many ships are there?',
      ],
      note: 'Ships may meet at a corner, but never side by side: there is always water between them across and down.',
      scene: {
        kind: 'story',
        headline: 'Count the ships, not the squares',
        props: [
          { icon: 'camera', label: 'Spy photo', sub: 'grid of squares', tone: 'teal' },
          { icon: 'box', label: 'Ship piece', sub: 'an X on the grid', tone: 'blue', badge: 'X' },
          { icon: 'water', label: 'Water', sub: 'a . on the grid', tone: 'teal', badge: '.' },
          { icon: 'flag', label: 'Ships', sub: 'how many?', tone: 'pink' },
        ],
        footer: 'Ships are straight lines that never touch each other.',
      },
    },
    {
      id: 'board',
      label: 'The board',
      title: 'Eight X squares',
      tone: 'blue',
      body: [
        'Here is our 4 × 5 photo. There are 8 X squares, but they make only a few ships: one lying across, two standing down, and one tiny ship of a single square.',
      ],
      note: 'A square is written (row, column), counting from 0.',
      scene: {
        ...base,
        headline: '8 ship squares — how many ships?',
        frames: [
          {
            hint: 'Ship squares are shaded blue. Straight lines of X are one ship each.',
            marks: ships,
          },
        ],
      },
    },
    {
      id: 'squares-or-ships',
      label: 'Squares vs ships',
      title: 'Count the X squares?',
      tone: 'pink',
      body: [
        'Counting every X gives 8 — that counts **squares**, not ships.',
        'Better: count only one special square per ship, its [[green|nose]]: the X with **no X above it** and **no X to its left**. A ship lying across has its nose at the left end; a ship standing down has it at the top.',
      ],
      note: 'Every other square of a ship has a piece of the same ship just above it or just to its left.',
      scene: {
        kind: 'cards',
        headline: 'One nose per ship',
        cards: [
          {
            title: 'Count every X',
            lines: ['add up the ship squares', 'gets 8', 'but there are fewer ships'],
            value: '8 ✗',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Count the noses',
            lines: ['X with no X above', 'and no X on its left', 'one per ship'],
            value: '4 ✓',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'nose',
      label: 'Find the nose',
      title: 'Look up, look left',
      tone: 'orange',
      body: [
        'For each X, peek at the square [[blue|above]] and the square on the [[blue|left]]. If either one is an X, this square is the **middle or tail** of a ship we already met. If both are water (or off the board), it is a [[green|nose]].',
      ],
      note: 'The scan goes row by row, left to right, so the nose is always met before the rest of its ship.',
      scene: {
        ...base,
        headline: 'X above or X on the left? Not a nose.',
        frames: [
          {
            hint: '(1, 4): the square above, (0, 4), is an X. Not a nose — same ship.',
            marks: [...ships, { r: 1, c: 4, tone: 'orange', style: 'ring' }],
            arrows: [
              { from: [1, 4], to: [0, 4], tone: 'red', label: 'X above' },
              { from: [1, 4], to: [1, 3], tone: 'blue', label: 'water' },
            ],
          },
          {
            hint: '(2, 2): above is water, left is water. A nose — a new ship!',
            marks: [...ships, { r: 2, c: 2, tone: 'green', style: 'ring' }],
            arrows: [
              { from: [2, 2], to: [1, 2], tone: 'blue', label: 'water' },
              { from: [2, 2], to: [2, 1], tone: 'blue', label: 'water' },
            ],
            say: { text: 'no X above, no X left → count it', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'scan',
      label: 'Scan the photo',
      title: 'Scan once, count the noses',
      tone: 'green',
      body: [
        'Scan row by row, left to right. Water is skipped. At each X, look up and look left.',
        'Watch the counter: it only goes up on a [[green|nose]]. The other X squares are [[red|skipped]].',
      ],
      note: 'Nothing on the board is changed — the scan only reads.',
      scene: {
        ...base,
        headline: 'Count an X only if it is a nose',
        frames: [
          {
            hint: 'Start at the top-left. No ships counted yet.',
            marks: ships,
            board: [{ label: 'ships', value: '0', tone: 'pink' }],
          },
          {
            hint: '(0, 0): top row and left edge — nothing above or left. Nose! Ships: 1.',
            marks: [...ships, { r: 0, c: 0, tone: 'green', style: 'ring' }],
            board: [{ label: 'ships', value: '1', tone: 'pink' }],
          },
          {
            hint: '(0, 1): the square on its left is an X. Same ship — skip.',
            marks: [
              ...ships,
              { r: 0, c: 0, tone: 'green', style: 'ring' },
              { r: 0, c: 1, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [0, 1], to: [0, 0], tone: 'red', label: 'X left' }],
            board: [{ label: 'ships', value: '1', tone: 'pink' }],
          },
          {
            hint: '(0, 2), (0, 3) are water. (0, 4): nothing above, water on the left. Nose! Ships: 2.',
            marks: [...ships, { r: 0, c: 4, tone: 'green', style: 'ring' }],
            board: [{ label: 'ships', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Row 1 is water until (1, 4): the square above is an X. Skip.',
            marks: [
              ...ships,
              { r: 0, c: 4, tone: 'green', style: 'ring' },
              { r: 1, c: 4, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [1, 4], to: [0, 4], tone: 'red', label: 'X above' }],
            board: [{ label: 'ships', value: '2', tone: 'pink' }],
          },
          {
            hint: '(2, 0): water above, left edge. Nose! Ships: 3.',
            marks: [...ships, { r: 2, c: 0, tone: 'green', style: 'ring' }],
            board: [{ label: 'ships', value: '3', tone: 'pink' }],
          },
          {
            hint: '(2, 2): water above, water on the left. Nose! Ships: 4.',
            marks: [...ships, { r: 2, c: 2, tone: 'green', style: 'ring' }],
            board: [{ label: 'ships', value: '4', tone: 'pink' }],
          },
          {
            hint: '(2, 4): the square above is an X. Skip.',
            marks: [...ships, { r: 2, c: 4, tone: 'red', style: 'ring' }],
            arrows: [{ from: [2, 4], to: [1, 4], tone: 'red', label: 'X above' }],
            board: [{ label: 'ships', value: '4', tone: 'pink' }],
          },
          {
            hint: '(3, 0): the square above is an X. Skip. The rest of row 3 is water.',
            marks: [...ships, { r: 3, c: 0, tone: 'red', style: 'ring' }],
            arrows: [{ from: [3, 0], to: [2, 0], tone: 'red', label: 'X above' }],
            board: [{ label: 'ships', value: '4', tone: 'pink' }],
            say: { text: '8 X squares seen, 4 noses counted', tone: 'pink' },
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
        'Four noses were circled, so there are [[pink|4]] ships: one across the top-left, two standing down, and the one-square ship at (2, 2).',
      ],
      note: 'Answer: 4.',
      scene: {
        ...base,
        headline: 'Four ships, four noses',
        frames: [
          {
            hint: 'Each green ring is the nose of one ship.',
            marks: [
              ...ships,
              { r: 0, c: 0, tone: 'green', style: 'ring' },
              { r: 0, c: 4, tone: 'green', style: 'ring' },
              { r: 2, c: 0, tone: 'green', style: 'ring' },
              { r: 2, c: 2, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '4 ships', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'why-not-sink',
      label: 'Why not sink?',
      title: 'Why not sink each ship?',
      tone: 'purple',
      body: [
        'Another way: when you hit an X, sink the whole ship (turn its squares to water) so it is never counted again. It works, but it **rewrites the photo** and needs extra bookkeeping.',
        'The nose check only **reads** two neighbours per X — no changes, no extra memory.',
      ],
      note: 'This only works because ships are straight and never touch. Touching ships would share noses.',
      scene: {
        kind: 'cards',
        headline: 'Same answer, less work',
        cards: [
          {
            title: 'Sink each ship',
            lines: ['hit X → count it', 'erase the whole ship', 'changes the board'],
            value: 'erases',
            tone: 'orange',
            icon: 'bomb',
          },
          {
            title: 'Nose check',
            lines: ['look up and left', 'count only noses', 'board stays the same'],
            value: 'reads',
            tone: 'green',
            icon: 'magnifier',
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
        'Two loops scan the photo. One long if asks three things: is it an X, is the square above not an X, is the square on the left not an X?',
      ],
      note: 'i == 0 and j == 0 handle the top row and left edge: nothing is above or to the left there.',
      scene: {
        kind: 'code',
        code: "func countBattleships(board [][]byte) int {\n\tcnt := 0\n\tfor i := 0; i < len(board); i++ {\n\t\tfor j := 0; j < len(board[0]); j++ {\n\t\t\tif board[i][j] == 'X' && (i == 0 || board[i-1][j] != 'X') && (j == 0 || board[i][j-1] != 'X') {\n\t\t\t\tcnt++\n\t\t\t}\n\t\t}\n\t}\n\treturn cnt\n}\n",
        notes: [
          {
            match: 'cnt := 0',
            note: 'ships counted so far',
            tone: 'pink',
            role: 'setup',
            why: 'We count noses, not squares, so the tally starts empty and only a [[green|nose]] adds to it.',
          },
          {
            match: 'for i := 0',
            note: 'scan row by row…',
            tone: 'orange',
            role: 'loop',
            why: 'Scanning top to bottom means the square **above** is always already seen when we reach an X.',
          },
          {
            match: 'for j := 0',
            note: '…square by square',
            tone: 'orange',
            role: 'loop',
            why: 'Left to right inside a row, so the square on the **left** has been seen too.',
          },
          {
            match: "if board[i][j] == 'X'",
            note: 'an X with no X above and none left',
            tone: 'green',
            role: 'compare',
            why: "Only a ship's [[green|nose]] has water (or the edge) both above and left — middles and tails always touch an earlier X.",
          },
          {
            match: 'cnt++',
            note: "it's a nose: one more ship",
            tone: 'pink',
            role: 'update',
            why: 'Each ship has exactly one nose, so counting noses counts ships: 4 in our photo.',
          },
          {
            match: 'return cnt',
            note: 'four noses → 4 ships',
            tone: 'pink',
            role: 'result',
            why: 'After one read-only pass the tally is the ship count — the photo was never changed.',
          },
        ],
        cost: {
          time: 'every square looked at once → O(m × n)',
          space: 'one counter → O(1)',
        },
      },
    },
  ],
};

export default spec;
