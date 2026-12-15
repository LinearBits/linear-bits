import type { GridFrame, GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 4 → queens [1, 3, 0, 2], true.  (n = 2 and n = 3 → nil, false.)
 * Instrumented trace of the catalog solution (rows top to bottom, columns 0..3):
 *   row 0 col 0 placed.
 *   row 1: col 0, 1 attacked by row 0 → col 2 placed.
 *   row 2: col 0 (row 0), col 1 (row 1), col 2 (rows 0, 1), col 3 (row 1) → out, undo row 1.
 *   row 1 col 3 placed. row 2: col 0 attacked (row 0) → col 1 placed.
 *   row 3: col 0 (rows 0, 2), col 1 (rows 1, 2), col 2 (row 2), col 3 (rows 0, 1) → out, undo row 2.
 *   row 2: col 2 (rows 0, 1), col 3 (row 1) → out, undo row 1. row 1 out, undo row 0.
 *   row 0 col 1 placed. row 1: col 0, 1, 2 attacked by row 0 → col 3 placed.
 *   row 2 col 0 placed. row 3: col 0 (row 2), col 1 (rows 0, 1, 2) → col 2 placed. Done.
 */

const _ = '';
const Q = 'Q';

const board: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels'> = {
  kind: 'grid',
  rowLabels: ['r0', 'r1', 'r2', 'r3'],
  colLabels: ['c0', 'c1', 'c2', 'c3'],
};

const empty = [
  [_, _, _, _],
  [_, _, _, _],
  [_, _, _, _],
  [_, _, _, _],
];

type Mark = NonNullable<GridFrame['marks']>[number];
const put = (r: number, c: number): Mark => ({ r, c, tone: 'green', style: 'ring' });
const hit = (r: number, c: number): Mark => ({ r, c, tone: 'red', style: 'cross' });
const seat = (value: string): NonNullable<GridFrame['board']>[number] => ({
  label: 'queens',
  value,
  tone: 'purple',
});

const spec: ScribbleSpec = {
  itemId: 'n-queens',
  title: 'How N-Queens works',
  kicker: 'Four grumpy queens, one small board, and a lot of polite stepping back',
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
        footer: 'Answer: one column number per row.',
      },
    },
    {
      id: 'too-many',
      label: 'Try every board?',
      title: 'Trying every board is huge',
      tone: 'pink',
      body: [
        'You could drop four queens anywhere and check: that is 1,820 boards. Even one queen per row still gives 4 × 4 × 4 × 4 = 256.',
        'A real chess board (8 × 8, eight queens) has over **16 million** one-per-row boards. Checking each one from scratch is far too slow.',
      ],
      note: 'Most of those boards are broken by their first two queens. Why build the rest?',
      scene: {
        kind: 'growth',
        headline: 'How many boards to check?',
        rows: [
          { left: '4×4 anywhere', right: '1,820 boards' },
          { left: '4×4, 1 a row', right: '256 boards' },
          { left: '8×8, 1 a row', right: '16.7 million' },
        ],
        mood: 'dizzy',
        footer: 'Checking whole boards wastes almost all the work.',
      },
    },
    {
      id: 'row-by-row',
      label: 'Row by row',
      title: 'Seat one row, check, then go on',
      tone: 'orange',
      body: [
        'Better: seat the queens **one row at a time**. Before seating a queen, check her against the queens already seated above.',
        'If a row has no safe column, the problem is higher up. [[orange|Back up]]: lift the queen above and slide her to her next column. This is **backtracking**.',
      ],
      note: 'A bad start is thrown out after two queens, not after building every board that begins with it.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to seat the queens',
        cards: [
          {
            title: 'Fill, then check',
            lines: ['place all 4 queens', 'then look for fights', 'redo the whole board'],
            value: '256',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Row by row',
            lines: ['seat only safe squares', 'stuck? back up one row', 'stop at the first fit'],
            value: 'undo',
            tone: 'orange',
            icon: 'stairs',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'sight',
      label: 'The sight check',
      title: 'Who can a queen see?',
      tone: 'blue',
      body: [
        'Rows are safe by design: each row gets one queen. So only two checks are left, against every queen in a row above.',
        '[[orange|Same column]]: her column equals ours. [[pink|Same diagonal]]: she is as many columns away as she is rows away.',
      ],
      note: 'In code: c == col for the column, |c − col| == |r − row| for a diagonal.',
      scene: {
        ...board,
        headline: 'A queen at row 0, column 1',
        cells: [
          [_, Q, _, _],
          [_, _, _, _],
          [_, _, _, _],
          [_, _, _, _],
        ],
        frames: [
          {
            hint: 'Her column: every square below her in column 1 is watched.',
            marks: [
              { r: 0, c: 1, tone: 'purple', style: 'ring' },
              { r: 1, c: 1, r2: 3, c2: 1, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'column', value: 'c == col', tone: 'orange' }],
          },
          {
            hint: 'Her diagonals: 1 row down and 1 column over, or 2 down and 2 over.',
            marks: [
              { r: 0, c: 1, tone: 'purple', style: 'ring' },
              { r: 1, c: 0, tone: 'pink', style: 'fill' },
              { r: 1, c: 2, tone: 'pink', style: 'fill' },
              { r: 2, c: 3, tone: 'pink', style: 'fill' },
            ],
            board: [{ label: 'diagonal', value: '|c−col| == |r−row|', tone: 'pink' }],
          },
          {
            hint: 'Row 2, column 3: 2 rows down and 2 columns over. Same diagonal, so not safe.',
            marks: [
              { r: 0, c: 1, tone: 'purple', style: 'ring' },
              { r: 2, c: 3, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'rows apart', value: '2', tone: 'pink' },
              { label: 'cols apart', value: '2', tone: 'pink' },
            ],
            say: { text: 'equal distances → same diagonal', tone: 'pink' },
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
        'Row 0 tries column 0 first. Each row then takes its first safe column, left to right. [[red|Crosses]] are squares a seated queen can see.',
        'When a row has no safe square, lift the queen above (her old **Q** is crossed out) and slide her right.',
      ],
      note: 'Every way of finishing a board with a corner queen fails here, so she has to move too.',
      scene: {
        ...board,
        headline: 'Row 0 starts in column 0',
        cells: empty,
        frames: [
          {
            hint: 'An empty board. Row 0 goes first and tries column 0 first.',
            board: [seat('- - - -'), { label: 'row', value: '0', tone: 'blue' }],
          },
          {
            hint: 'Nobody is seated yet, so column 0 is safe. Queen down at row 0, column 0.',
            values: [
              [Q, _, _, _],
              [_, _, _, _],
              [_, _, _, _],
              [_, _, _, _],
            ],
            marks: [put(0, 0)],
            board: [seat('0 - - -'), { label: 'row', value: '0', tone: 'blue' }],
          },
          {
            hint: 'Row 1: column 0 is her column, column 1 her diagonal. Column 2 is safe.',
            values: [
              [Q, _, _, _],
              [_, _, Q, _],
              [_, _, _, _],
              [_, _, _, _],
            ],
            marks: [hit(1, 0), hit(1, 1), put(1, 2)],
            board: [seat('0 2 - -'), { label: 'row', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Row 2: column 0 is seen by row 0; columns 1, 2, 3 by row 1. No safe square!',
            marks: [hit(2, 0), hit(2, 1), hit(2, 2), hit(2, 3)],
            board: [seat('0 2 - -'), { label: 'row', value: '2', tone: 'blue' }],
            say: { text: 'row 2 is stuck → back up', tone: 'red' },
          },
          {
            hint: 'Lift row 1’s queen and slide her to column 3. Column 3 is safe.',
            values: [
              [Q, _, _, _],
              [_, _, _, Q],
              [_, _, _, _],
              [_, _, _, _],
            ],
            marks: [put(1, 3)],
            board: [seat('0 3 - -'), { label: 'row', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Row 2: column 0 is row 0’s column. Column 1 is safe. Queen down.',
            values: [
              [Q, _, _, _],
              [_, _, _, Q],
              [_, Q, _, _],
              [_, _, _, _],
            ],
            marks: [hit(2, 0), put(2, 1)],
            board: [seat('0 3 1 -'), { label: 'row', value: '2', tone: 'blue' }],
          },
          {
            hint: 'Row 3: every column is seen by a queen above. Stuck again!',
            marks: [hit(3, 0), hit(3, 1), hit(3, 2), hit(3, 3)],
            board: [seat('0 3 1 -'), { label: 'row', value: '3', tone: 'blue' }],
            say: { text: 'row 3 is stuck → back up', tone: 'red' },
          },
          {
            hint: 'Lift row 2’s queen. Her next columns, 2 and 3, are both seen. Row 2 is out.',
            values: [
              [Q, _, _, _],
              [_, _, _, Q],
              [_, _, _, _],
              [_, _, _, _],
            ],
            marks: [hit(2, 2), hit(2, 3)],
            board: [seat('0 3 - -'), { label: 'row', value: '2', tone: 'blue' }],
          },
          {
            hint: 'Lift row 1’s queen. Column 3 was her last try, so row 1 is out too.',
            values: [
              [Q, _, _, _],
              [_, _, _, _],
              [_, _, _, _],
              [_, _, _, _],
            ],
            marks: [{ r: 0, c: 0, tone: 'red', style: 'ring' }],
            board: [seat('0 - - -'), { label: 'row', value: '1', tone: 'blue' }],
            say: { text: 'the corner queen has to move', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'second-try',
      label: 'Second try',
      title: 'Slide the first queen, and it fits',
      tone: 'purple',
      body: [
        'Lift row 0’s queen too and try her next column, column 1. Then the same game: each row takes its first safe column.',
        'This time no row gets stuck. When row 3 is seated, every row has a queen. Stop right there: it is the first seating found.',
      ],
      note: 'The search stops at the first full board. It does not look for others.',
      scene: {
        ...board,
        headline: 'Row 0 moves to column 1',
        cells: [
          [_, Q, _, _],
          [_, _, _, _],
          [_, _, _, _],
          [_, _, _, _],
        ],
        frames: [
          {
            hint: 'Row 0’s queen now stands in column 1. The board is otherwise empty, so it is safe.',
            marks: [put(0, 1)],
            board: [seat('1 - - -'), { label: 'row', value: '0', tone: 'blue' }],
          },
          {
            hint: 'Row 1: columns 0, 1, 2 are all seen by row 0. Column 3 is safe.',
            values: [
              [_, Q, _, _],
              [_, _, _, Q],
              [_, _, _, _],
              [_, _, _, _],
            ],
            marks: [hit(1, 0), hit(1, 1), hit(1, 2), put(1, 3)],
            board: [seat('1 3 - -'), { label: 'row', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Row 2: column 0 is safe right away. Queen down.',
            values: [
              [_, Q, _, _],
              [_, _, _, Q],
              [Q, _, _, _],
              [_, _, _, _],
            ],
            marks: [put(2, 0)],
            board: [seat('1 3 0 -'), { label: 'row', value: '2', tone: 'blue' }],
          },
          {
            hint: 'Row 3: column 0 is row 2’s column, column 1 is seen by three queens. Column 2 is safe!',
            values: [
              [_, Q, _, _],
              [_, _, _, Q],
              [Q, _, _, _],
              [_, _, Q, _],
            ],
            marks: [hit(3, 0), hit(3, 1), put(3, 2)],
            board: [seat('1 3 0 2'), { label: 'row', value: '3', tone: 'blue' }],
          },
          {
            hint: 'Row 4 does not exist: every row has a queen. Done, stop searching.',
            marks: [
              { r: 0, c: 1, tone: 'green', style: 'done' },
              { r: 1, c: 3, tone: 'green', style: 'done' },
              { r: 2, c: 0, tone: 'green', style: 'done' },
              { r: 3, c: 2, tone: 'green', style: 'done' },
            ],
            board: [seat('1 3 0 2'), { label: 'found', value: 'true', tone: 'green' }],
            say: { text: 'row == n → a full seating!', tone: 'green' },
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
        'This list is all the code keeps while it searches: one number per row, and −1 for “no queen yet”.',
      ],
      note: 'For n = 2 or n = 3 every start fails, so the answer is nil and false.',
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
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'safe is the sight check against every queen above. place seats one row and calls itself for the next row. If that fails, it lifts the queen and tries the next column.',
      ],
      note: 'Row r has at most n − r safe columns: each queen above already uses one column.',
      scene: {
        kind: 'code',
        code: 'func solveNQueens(n int) ([]int, bool) {\n\tqueens := make([]int, n)\n\tfor i := range queens {\n\t\tqueens[i] = -1\n\t}\n\n\tsafe := func(row, col int) bool {\n\t\tfor r := 0; r < row; r++ {\n\t\t\tc := queens[r]\n\t\t\tif c == col || abs(c-col) == abs(r-row) {\n\t\t\t\treturn false\n\t\t\t}\n\t\t}\n\t\treturn true\n\t}\n\n\tvar place func(row int) bool\n\tplace = func(row int) bool {\n\t\tif row == n {\n\t\t\treturn true\n\t\t}\n\t\tfor col := 0; col < n; col++ {\n\t\t\tif safe(row, col) {\n\t\t\t\tqueens[row] = col\n\t\t\t\tif place(row + 1) {\n\t\t\t\t\treturn true\n\t\t\t\t}\n\t\t\t\tqueens[row] = -1 // backtrack\n\t\t\t}\n\t\t}\n\t\treturn false\n\t}\n\n\tif place(0) {\n\t\treturn queens, true\n\t}\n\treturn nil, false\n}\n\nfunc abs(x int) int {\n\tif x < 0 {\n\t\treturn -x\n\t}\n\treturn x\n}\n',
        notes: [
          {
            match: 'queens := make([]int, n)',
            note: 'one column number per row',
            tone: 'purple',
            role: 'setup',
            why: 'Rows are safe by design, so the whole board is just: for each row, which column its queen stands in.',
          },
          {
            match: 'for i := range queens {',
            note: 'clear every row',
            tone: 'purple',
            role: 'loop',
            why: 'Every row starts empty before the search seats anyone.',
          },
          {
            match: 'queens[i] = -1',
            note: '−1 = no queen in this row yet',
            tone: 'purple',
            role: 'store',
            why: '0 is a real column, so −1 is used to mean no queen.',
          },
          {
            match: 'safe := func(row, col int) bool {',
            note: 'the sight check',
            tone: 'blue',
            role: 'setup',
            why: 'Asks if a queen at (row, col) can see any queen already seated above her.',
          },
          {
            match: 'for r := 0; r < row; r++ {',
            note: 'check every queen above',
            tone: 'blue',
            role: 'loop',
            why: 'Rows below are still empty, so only the rows above can cause trouble.',
          },
          {
            match: 'c := queens[r]',
            note: 'her column',
            tone: 'blue',
            role: 'lookup',
            why: 'Where the queen in row r stands.',
          },
          {
            match: 'if c == col || abs(c-col) == abs(r-row) {',
            note: 'same column or same diagonal?',
            tone: 'orange',
            role: 'compare',
            why: 'On a diagonal she is as many columns away as rows away, so the two distances are equal.',
          },
          {
            match: 'return false',
            note: 'she sees one: not safe',
            tone: 'red',
            role: 'result',
            why: 'One queen in sight is enough to rule this square out.',
          },
          {
            match: 'return true',
            note: 'nobody above sees her: safe',
            tone: 'blue',
            role: 'result',
            why: 'Every seated queen was checked and none can see this square.',
          },
          {
            match: 'var place func(row int) bool',
            note: 'declared first, so it can call itself',
            tone: 'green',
            role: 'setup',
            why: 'A Go closure can only call itself if its name exists before it is assigned.',
          },
          {
            match: 'place = func(row int) bool {',
            note: 'seat one row, then the rest',
            tone: 'green',
            role: 'setup',
            why: 'Each call seats row by row and answers true once every row below is seated too.',
          },
          {
            match: 'if row == n {',
            note: 'every row seated: done!',
            tone: 'green',
            role: 'guard',
            why: 'Passing the last row means all four queens are seated without seeing each other.',
          },
          {
            match: 'return true',
            note: 'report success',
            tone: 'green',
            role: 'result',
            why: 'This true is the signal that makes every row above stop searching.',
          },
          {
            match: 'for col := 0; col < n; col++ {',
            note: 'try columns left to right',
            tone: 'blue',
            role: 'loop',
            why: 'That is why row 0 tries column 0 first, fails, and later finds the answer with column 1.',
          },
          {
            match: 'if safe(row, col) {',
            note: 'can nobody above see her?',
            tone: 'blue',
            role: 'guard',
            why: 'Squares a seated queen can see are the red crosses; they are skipped.',
          },
          {
            match: 'queens[row] = col',
            note: 'queen down',
            tone: 'green',
            role: 'store',
            why: 'Seat her, so the rows below check against her too.',
          },
          {
            match: 'if place(row + 1) {',
            note: 'next row worked? stop at once',
            tone: 'pink',
            role: 'recurse',
            why: 'We want the first seating found, so a true from below ends the whole search.',
          },
          {
            match: 'return true',
            note: 'pass the good news up',
            tone: 'pink',
            role: 'result',
            why: 'Each level hands true up until it reaches the start.',
          },
          {
            match: 'queens[row] = -1 // backtrack',
            note: 'stuck below: lift her up',
            tone: 'red',
            role: 'store',
            why: 'No seating works with her here, so the row is cleared before trying the next column.',
          },
          {
            match: 'return false',
            note: 'no column fits: back up',
            tone: 'red',
            role: 'result',
            why: 'Tells the row above to lift its queen and try her next column.',
          },
          {
            match: 'if place(0) {',
            note: 'start at the top row',
            tone: 'green',
            role: 'recurse',
            why: 'Seats rows 0 to n − 1 in order.',
          },
          {
            match: 'return queens, true',
            note: '[1, 3, 0, 2] and true',
            tone: 'pink',
            role: 'result',
            why: 'The list of columns is the seating, read off row by row.',
          },
          {
            match: 'return nil, false',
            note: 'n = 2 or 3: no seating',
            tone: 'purple',
            role: 'result',
            why: 'Every column of row 0 was tried and none led to a full seating.',
          },
          {
            match: 'if x < 0 {',
            note: 'a negative distance?',
            tone: 'orange',
            role: 'guard',
            why: 'Distances on the board must not depend on which queen is left or right.',
          },
          {
            match: 'return -x',
            note: 'flip it positive',
            tone: 'orange',
            role: 'result',
            why: 'Go has no abs for ints, so this helper makes −2 into 2.',
          },
          {
            match: 'return x',
            note: 'already positive: keep it',
            tone: 'orange',
            role: 'result',
            why: 'abs(2) is just 2, and abs(−2) is 2 too, so the diagonal test works whichever queen is on the left.',
          },
        ],
        cost: {
          time: 'at most n·(n−1)·… seatings, n² checks each → O(n² · n!)',
          space: 'the queens list and n nested calls → O(n)',
        },
      },
    },
  ],
};

export default spec;
