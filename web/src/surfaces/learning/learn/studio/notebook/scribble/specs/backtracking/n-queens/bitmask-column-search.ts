import type { GridFrame, GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/n-queens/bitmask-column-searchPart2';

/*
 * Example: n = 4 → queens [1, 3, 0, 2], true.  (n = 2 and n = 3 → nil, false.)
 * Instrumented trace of variants/bitmask-column-search.go. Masks are drawn in board
 * order, column 0 on the left (so `<< 1` moves a mark one column RIGHT in the drawing);
 * free = full & ^(col | ↘ | ↙), the lowest free bit is taken first:
 *   row 0: col 0000 ↘ 0000 ↙ 0000 → free 1111, take c0
 *   row 1: col 1000 ↘ 0100 ↙ 0000 → free 0011, take c2
 *   row 2: col 1010 ↘ 0011 ↙ 0100 → free 0000, back up
 *   row 1: free left 0001, take c3
 *   row 2: col 1001 ↘ 0010 (+ a bit past the edge) ↙ 0010 → free 0100, take c1
 *   row 3: col 1101 ↘ 0011 (+ past the edge) ↙ 1100 → free 0000, back up
 *   row 2, row 1: nothing left; row 0: free left 0111, take c1
 *   row 1: col 0100 ↘ 0010 ↙ 1000 → free 0001, take c3
 *   row 2: col 0101 ↘ 0001 (+ past the edge) ↙ 0010 → free 1000, take c0
 *   row 3: col 1101 ↘ 0100 (+ past the edge) ↙ 0100 → free 0010, take c2
 *   row 4 == n → true (called with col 1111 ↘ 0011 ↙ 1100).
 * bitIndex(4) = 2 halvings (4 → 2 → 1) = column 2.  Row 1, free 0011: −free agrees at the lowest 1, so
 * free & −free = 0010.
 */

const _ = '';
const Q = 'Q';
const COLS = [0, 1, 2, 3];

const bits = (on: number[]) => COLS.map((c) => (on.includes(c) ? 1 : 0));

/** Board rows r0–r3 (seated[r] = her column), then the masks for the row being decided. */
const sheet = (seated: number[], col: number[], dsc: number[], asc: number[], free?: number[]) => [
  ...COLS.map((r) => COLS.map((c) => (seated[r] === c ? Q : _))),
  bits(col),
  bits(dsc),
  bits(asc),
  free ? bits(free) : [_, _, _, _],
];

type Mark = NonNullable<GridFrame['marks']>[number];
type Chip = NonNullable<GridFrame['board']>[number];
const ROW = { col: 4, dsc: 5, asc: 6, free: 7 } as const;
const shade = (col: number[], dsc: number[], asc: number[], free: number[] = []): Mark[] => [
  ...col.map((c): Mark => ({ r: ROW.col, c, tone: 'orange', style: 'fill' })),
  ...dsc.map((c): Mark => ({ r: ROW.dsc, c, tone: 'pink', style: 'fill' })),
  ...asc.map((c): Mark => ({ r: ROW.asc, c, tone: 'blue', style: 'fill' })),
  ...free.map((c): Mark => ({ r: ROW.free, c, tone: 'green', style: 'fill' })),
];
const take = (row: number, c: number): Mark[] => [
  { r: row, c, tone: 'green', style: 'ring' },
  { r: ROW.free, c, tone: 'green', style: 'ring' },
];
const hit = (row: number, ...cols: number[]): Mark[] =>
  cols.map((c) => ({ r: row, c, tone: 'red', style: 'cross' }));
const tried = (row: number, c: number): Mark => ({ r: row, c, tone: 'faint', style: 'cross' });
const at = (row: number, seated: string): Chip[] => [
  { label: 'row', value: String(row), tone: 'blue' },
  { label: 'seated', value: seated, tone: 'purple' },
];

const layout: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'gaps'> = {
  kind: 'grid',
  rowLabels: ['r0', 'r1', 'r2', 'r3', 'col', '↘', '↙', 'free'],
  colLabels: ['c0', 'c1', 'c2', 'c3'],
  gaps: { rows: [3] },
};

const spec: ScribbleSpec = {
  itemId: 'n-queens',
  solution: {
    approachId: 'bitmask-column-search',
    label: 'Bitmask column search',
    file: 'variants/bitmask-column-search.go',
  },
  title: 'N-Queens with bitmasks',
  kicker: 'Four grumpy queens, and three strips of 0s and 1s that remember who is watched',
  steps: [
    {
      id: 'story',
      label: 'Four grumpy queens',
      title: 'Seat four queens who hate company',
      tone: 'teal',
      body: [
        'Four queens come to a 4 × 4 ball. Each one is grumpy: she must not be able to **see** another queen along her row, her column or either diagonal.',
        'Seat them one per row. Say, for each row, which column its queen stands in. We want the **first** seating you reach trying columns left to right.',
      ],
      note: 'On a 2 × 2 or 3 × 3 board no seating exists. Then the answer is “none” (nil, false).',
      scene: {
        kind: 'story',
        headline: 'No queen may see another',
        props: [
          { icon: 'crown', label: 'Four queens', sub: 'one per row', tone: 'purple', badge: '4' },
          { icon: 'tictactoe', label: '4 × 4 board', sub: 'rows and columns', tone: 'teal' },
          { icon: 'magnifier', label: 'Sight lines', sub: 'column, diagonals', tone: 'red' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'seat them', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time, rows of 0s and 1s track every sight line.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Check each queen, or read the masks?',
      tone: 'pink',
      body: [
        'The main way tries each column of a row and checks it against every queen above: same column? same diagonal?',
        'This way keeps three [[purple|masks]], rows of 0s and 1s that mark which columns are seen down a column, a ↘ diagonal or a ↙ diagonal. One AND and one NOT give every [[green|free]] column at once. Same search, same first answer, cheaper rows.',
      ],
      note: 'Worst case it still tries up to n! seatings: the masks make each step cheap, not the search short.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to know which squares are safe',
        cards: [
          {
            title: 'Sight check',
            lines: ['try every column', 'check each queen above', 'undo: queens[row] = −1'],
            value: 'O(n²·n!)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Bitmask search',
            lines: ['3 masks of watched columns', 'free = one AND, one NOT', 'nothing to undo'],
            value: 'O(n·n!)',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Here we follow the masks.',
      },
    },
    {
      id: 'shadows',
      label: 'Three masks',
      title: 'What can a queen see in the next row?',
      tone: 'purple',
      body: [
        'A seated queen watches the row below her in up to three squares: straight down, one column right (↘) and one column left (↙). Each mask keeps one kind: **col**, **↘** and **↙**.',
        'One row further down, every ↘ mark slides one more column right and every ↙ mark one more left. That is all << 1 and >> 1 do here.',
      ],
      note: 'The boxes run in board order, column 0 on the left. A mark pushed past either edge is simply ignored.',
      scene: {
        ...layout,
        headline: 'A queen at row 0, column 1',
        cells: sheet([1], [], [], []),
        frames: [
          {
            hint: 'One queen in row 0, column 1. What can she see in row 1?',
            marks: [{ r: 0, c: 1, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'col: her column is used now. In row 1, column 1 is watched.',
            values: sheet([1], [1], [], []),
            marks: [
              { r: 0, c: 1, tone: 'purple', style: 'ring' },
              { r: 1, c: 1, tone: 'orange', style: 'fill' },
              ...shade([1], [], []),
            ],
            board: [{ label: 'col', value: 'columns | bit', tone: 'orange' }],
          },
          {
            hint: '↘: her down-right line reaches row 1 one column to the right, column 2.',
            values: sheet([1], [1], [2], []),
            marks: [
              { r: 0, c: 1, tone: 'purple', style: 'ring' },
              { r: 1, c: 1, tone: 'orange', style: 'fill' },
              { r: 1, c: 2, tone: 'pink', style: 'fill' },
              ...shade([1], [2], []),
            ],
            board: [{ label: '↘', value: '(↘ | bit) << 1', tone: 'pink' }],
          },
          {
            hint: '↙: her down-left line reaches row 1 one column to the left, column 0.',
            values: sheet([1], [1], [2], [0]),
            marks: [
              { r: 0, c: 1, tone: 'purple', style: 'ring' },
              { r: 1, c: 1, tone: 'orange', style: 'fill' },
              { r: 1, c: 2, tone: 'pink', style: 'fill' },
              { r: 1, c: 0, tone: 'blue', style: 'fill' },
              ...shade([1], [2], [0]),
            ],
            board: [{ label: '↙', value: '(↙ | bit) >> 1', tone: 'blue' }],
          },
          {
            hint: 'free = full AND NOT (col OR ↘ OR ↙) = 0 0 0 1. Only column 3 is safe.',
            values: sheet([1], [1], [2], [0], [3]),
            marks: [
              { r: 0, c: 1, tone: 'purple', style: 'ring' },
              { r: 1, c: 1, tone: 'orange', style: 'fill' },
              { r: 1, c: 2, tone: 'pink', style: 'fill' },
              { r: 1, c: 0, tone: 'blue', style: 'fill' },
              { r: 1, c: 3, tone: 'green', style: 'ring' },
              ...shade([1], [2], [0], [3]),
            ],
            board: [{ label: 'full', value: '1 1 1 1', tone: 'green' }],
            say: { text: 'a 1 in any mask → that column is out', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'lowest-bit',
      label: 'The lowest bit',
      title: 'Pick the leftmost free column',
      tone: 'orange',
      body: [
        'free can have several 1s. The code takes the **lowest** one first, which in our drawing is the leftmost free column, so columns are tried left to right just like the main way.',
        'The trick is free & -free. The way computers store −free, it matches free up to its lowest 1 and is flipped above it, so the AND keeps only that one 1.',
      ],
      note: 'Written as a binary number the order is reversed: free = 1100, which is 12, and bit = 100, which is 4.',
      scene: {
        kind: 'array',
        headline: 'Row 1 of the first try: free = 0 0 1 1',
        rows: [
          { label: 'free', values: [0, 0, 1, 1] },
          { label: '−free', values: [_, _, _, _] },
          { label: 'bit', values: [_, _, _, _] },
        ],
        frames: [
          {
            hint: 'Columns 2 and 3 are free. Which one is tried first?',
            marks: [{ row: 0, from: 2, to: 3, tone: 'green', style: 'fill' }],
          },
          {
            hint: '−free: 0s below the lowest 1, a 1 at it, and every bit above it flipped.',
            values: [
              [0, 0, 1, 1],
              [0, 0, 1, 0],
              [_, _, _, _],
            ],
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'red', style: 'ring' },
            ],
            say: { text: 'past column 3, −free is all 1s', tone: 'faint' },
          },
          {
            hint: 'bit = free AND −free: only the lowest 1 survives. Column 2, the leftmost free one.',
            values: [
              [0, 0, 1, 1],
              [0, 0, 1, 0],
              [0, 0, 1, 0],
            ],
            marks: [{ row: 2, from: 2, tone: 'green', style: 'fill' }],
            board: [{ label: 'bit', value: '4', tone: 'green' }],
          },
          {
            hint: 'available −= bit crosses column 2 off: 0 0 0 1 is left for a later try.',
            values: [
              [0, 0, 0, 1],
              [0, 0, 1, 0],
              [0, 0, 1, 0],
            ],
            marks: [
              { row: 2, from: 2, tone: 'green', style: 'fill' },
              { row: 0, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'bit', value: '4', tone: 'green' }],
          },
          {
            hint: 'bitIndex halves bit until it is 1: 4 → 2 → 1. Two halvings, so the queen goes in column 2.',
            marks: [{ row: 2, from: 2, tone: 'green', style: 'ring' }],
            hops: [{ row: 2, from: 2, to: 0, tone: 'orange' }],
            board: [
              { label: 'bit', value: '4', tone: 'green' },
              { label: 'halvings', value: '2', tone: 'orange' },
              { label: 'column', value: '2', tone: 'purple' },
            ],
            say: { text: 'queens[row] = 2', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'corner-start',
      label: 'Corner start',
      title: 'Starting in the corner fails',
      tone: 'green',
      body: [
        'Each frame is one row deciding. Under the board: that row’s [[orange|col]], [[pink|↘]] and [[blue|↙]] masks, and [[green|free]], what is left to try. [[red|Crosses]] are the squares the masks rule out.',
        'When free is all 0s, place returns false and the row above takes its next free bit.',
      ],
      note: 'Backing up undoes nothing: the row above still has its own masks, untouched, and its own free bits.',
      scene: {
        ...layout,
        headline: 'Row 0 starts in column 0',
        cells: sheet([0], [], [], [], [0, 1, 2, 3]),
        frames: [
          {
            hint: 'Row 0: nobody is seated, so every mask is 0 and free is 1 1 1 1. Take column 0.',
            marks: [...take(0, 0), ...shade([], [], [], [0, 1, 2, 3])],
            board: at(0, '0 - - -'),
          },
          {
            hint: 'Row 1: col blocks 0, ↘ blocks 1. free = 0 0 1 1. Take the lowest, column 2.',
            values: sheet([0, 2], [0], [1], [], [2, 3]),
            fresh: true,
            marks: [...hit(1, 0, 1), ...take(1, 2), ...shade([0], [1], [], [2, 3])],
            board: at(1, '0 2 - -'),
          },
          {
            hint: 'Row 2: col blocks 0 and 2, ↘ blocks 2 and 3, ↙ blocks 1. free = 0 0 0 0: stuck!',
            values: sheet([0, 2], [0, 2], [2, 3], [1], []),
            fresh: true,
            marks: [...hit(2, 0, 1, 2, 3), ...shade([0, 2], [2, 3], [1])],
            board: at(2, '0 2 - -'),
            say: { text: 'free is 0 → return false, back up', tone: 'red' },
          },
          {
            hint: 'Back in row 1, same masks. Column 2 is already crossed off free: take column 3.',
            values: sheet([0, 3], [0], [1], [], [3]),
            fresh: true,
            marks: [...hit(1, 0, 1), tried(1, 2), ...take(1, 3), ...shade([0], [1], [], [3])],
            board: at(1, '0 3 - -'),
          },
          {
            hint: 'Row 2: the ↘ from column 3 slid off the edge. free = 0 1 0 0: column 1.',
            values: sheet([0, 3, 1], [0, 3], [2], [2], [1]),
            fresh: true,
            marks: [...hit(2, 0, 2, 3), ...take(2, 1), ...shade([0, 3], [2], [2], [1])],
            board: at(2, '0 3 1 -'),
          },
          {
            hint: 'Row 3: col, ↘ and ↙ together cover all four columns. free = 0: stuck again.',
            values: sheet([0, 3, 1], [0, 1, 3], [2, 3], [0, 1], []),
            fresh: true,
            marks: [...hit(3, 0, 1, 2, 3), ...shade([0, 1, 3], [2, 3], [0, 1])],
            board: at(3, '0 3 1 -'),
            say: { text: 'stuck → back up', tone: 'red' },
          },
          {
            hint: 'Rows 2 and 1 have no free bits left. Back in row 0, free = 0 1 1 1: take column 1.',
            values: sheet([1], [], [], [], [1, 2, 3]),
            fresh: true,
            marks: [tried(0, 0), ...take(0, 1), ...shade([], [], [], [1, 2, 3])],
            board: at(0, '1 - - -'),
            say: { text: 'the corner queen moves one column right', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'second-try',
      label: 'Second try',
      title: 'Column 1 first, and it fits',
      tone: 'blue',
      body: [
        'Row 0’s queen now stands in column 1. The same game again: each row reads its free mask and takes the lowest free bit.',
        'Watch the ↘ and ↙ marks slide away from each other row by row, and fall off the edges.',
      ],
      note: 'The search stops at the first full board. It does not look for others.',
      scene: {
        ...layout,
        headline: 'Row 0 now in column 1',
        cells: sheet([1, 3], [1], [2], [0], [3]),
        frames: [
          {
            hint: 'Row 1: col blocks 1, ↘ blocks 2, ↙ blocks 0. free = 0 0 0 1: column 3.',
            marks: [...hit(1, 0, 1, 2), ...take(1, 3), ...shade([1], [2], [0], [3])],
            board: at(1, '1 3 - -'),
          },
          {
            hint: 'Row 2: ↘ slid to column 3 (row 1’s fell off), ↙ slid to 2 (row 0’s fell off). Column 0.',
            values: sheet([1, 3, 0], [1, 3], [3], [2], [0]),
            fresh: true,
            marks: [...hit(2, 1, 2, 3), ...take(2, 0), ...shade([1, 3], [3], [2], [0])],
            board: at(2, '1 3 0 -'),
          },
          {
            hint: 'Row 3: col blocks 0, 1 and 3; ↘ and ↙ both block 1. free = 0 0 1 0: column 2!',
            values: sheet([1, 3, 0, 2], [0, 1, 3], [1], [1], [2]),
            fresh: true,
            marks: [...hit(3, 0, 1, 3), ...take(3, 2), ...shade([0, 1, 3], [1], [1], [2])],
            board: at(3, '1 3 0 2'),
          },
          {
            hint: 'place(4, …): row == n, every row has a queen. true goes all the way back up.',
            values: sheet([1, 3, 0, 2], [0, 1, 2, 3], [2, 3], [0, 1]),
            fresh: true,
            marks: [
              { r: 0, c: 1, tone: 'green', style: 'done' },
              { r: 1, c: 3, tone: 'green', style: 'done' },
              { r: 2, c: 0, tone: 'green', style: 'done' },
              { r: 3, c: 2, tone: 'green', style: 'done' },
              ...shade([0, 1, 2, 3], [2, 3], [0, 1]),
            ],
            board: [
              { label: 'row', value: '4 = n', tone: 'blue' },
              { label: 'found', value: 'true', tone: 'green' },
            ],
            say: { text: 'col is 1 1 1 1: every column has its queen', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the seating off the board',
      tone: 'pink',
      body: [
        'Write down each row’s column: row 0 → 1, row 1 → 3, row 2 → 0, row 3 → 2. The answer is the list [[pink|1, 3, 0, 2]] and true.',
        'It is the same first seating the main way finds: taking the lowest free bit is the same as trying columns left to right.',
      ],
      note: 'queens is never wiped. A lifted queen’s number just gets written over by the next try in that row.',
      scene: {
        kind: 'array',
        headline: 'queens[row] = column',
        rows: [{ label: 'queens', values: [1, 3, 0, 2] }],
        frames: [
          {
            hint: 'Box number = row, box value = the column of that row’s queen.',
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [
              { label: 'answer', value: '[1 3 0 2]', tone: 'pink' },
              { label: 'found', value: 'true', tone: 'green' },
            ],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
