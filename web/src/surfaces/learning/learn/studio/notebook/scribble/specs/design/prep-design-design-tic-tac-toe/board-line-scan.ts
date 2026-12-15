import type { GridFrame, GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the main explainer): n = 3, moves (row, col, player)
 *   (0,0,1) (0,2,2) (2,2,1) (1,1,2) (2,0,1) (1,0,2) (2,1,1) → 0 0 0 0 0 0 1.
 * Squares read per move, from the instrumented Go (the && stops reading a line
 * at its first square that is not the player's): 7 6 5 6 7 8 7 (46 in all).
 *   move 1 X(0,0): row X,_ ✗ · col X,_ ✗ · ↘ X,_ ✗ · ↙ _ ✗
 *   move 7 X(2,1): row X,X,X ✓ · col _ ✗ · ↘ X,O ✗ · ↙ O ✗ → 1
 * Grid: rows 0–2 are the board. Under the gap, rows ↔ col ↘ ↙ are the four
 * lines the move reads, laid flat: column k holds the line's square number k
 * (the loop's `index`). Green tick = matched, red cross = first miss (the line
 * is lost), faint = never read.
 */

const _ = '';
type Mark = NonNullable<GridFrame['marks']>[number];
type Cell = string;

/** The board after a move, as three strings of 'X', 'O' or '.'. */
const toCells = (board: string[]): Cell[][] =>
  board.map((line) => [...line].map((mark) => (mark === '.' ? _ : mark)));

/** The four lines Move reads, square by square, exactly as the Go loop indexes them. */
function lines(board: Cell[][], row: number, col: number): Cell[][] {
  const n = board.length;
  const at = (r: number, c: number) => board[r]?.[c] ?? _;
  const idx = [...Array(n).keys()];
  return [
    idx.map((i) => at(row, i)),
    idx.map((i) => at(i, col)),
    idx.map((i) => at(i, i)),
    idx.map((i) => at(i, n - 1 - i)),
  ];
}

/** Green ticks up to the first miss, a red cross on it, faint after it (never read). */
function lineMarks(line: Cell[], r: number, mark: string): { marks: Mark[]; reads: number } {
  const miss = line.findIndex((cell) => cell !== mark);
  if (miss < 0)
    return {
      marks: [{ r, c: 0, c2: line.length - 1, tone: 'green', style: 'done' }],
      reads: line.length,
    };
  const marks: Mark[] = [];
  if (miss > 0) marks.push({ r, c: 0, c2: miss - 1, tone: 'green', style: 'done' });
  marks.push({ r, c: miss, tone: 'red', style: 'cross' });
  if (miss < line.length - 1)
    marks.push({ r, c: miss + 1, c2: line.length - 1, tone: 'faint', style: 'fill' });
  return { marks, reads: miss + 1 };
}

/** One press of move: the new board, the four lines read, and their marks. */
function press(
  board: string[],
  row: number,
  col: number,
  player: 1 | 2,
): Pick<GridFrame, 'values' | 'marks' | 'board'> & { reads: number } {
  const cells = toCells(board);
  const mark = player === 1 ? 'X' : 'O';
  const read = lines(cells, row, col);
  const scored = read.map((line, k) => lineMarks(line, 3 + k, mark));
  const reads = scored.reduce((sum, s) => sum + s.reads, 0);
  const won = read.some((line) => line.every((cell) => cell === mark));
  return {
    values: [...cells, ...read],
    marks: [
      { r: row, c: col, tone: player === 1 ? 'blue' : 'orange', style: 'ring' },
      ...scored.flatMap((s) => s.marks),
    ],
    board: [
      {
        label: 'call',
        value: `move(${row}, ${col}, ${player})`,
        tone: player === 1 ? 'blue' : 'orange',
      },
      won
        ? { label: 'gives', value: String(player), tone: 'green' }
        : { label: 'gives', value: '0' },
      { label: 'read', value: `${reads} squares` },
    ],
    reads,
  };
}

const blank = [_, _, _];
const sheet: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', 'row', 'col', '↘', '↙'],
  colLabels: ['0', '1', '2'],
  gaps: { rows: [2] },
};

const move = (
  board: string[],
  row: number,
  col: number,
  player: 1 | 2,
): GridFrame & { hint: string } => {
  const { reads: _reads, ...frame } = press(board, row, col, player);
  return { hint: '', fresh: true, ...frame };
};

const m2 = move(['X.O', '...', '...'], 0, 2, 2);
const m3 = move(['X.O', '...', '..X'], 2, 2, 1);
const m4 = move(['X.O', '.O.', '..X'], 1, 1, 2);
const m5 = move(['X.O', '.O.', 'X.X'], 2, 0, 1);
const m6 = move(['X.O', 'OO.', 'X.X'], 1, 0, 2);
const m7 = move(['X.O', 'OO.', 'XXX'], 2, 1, 1);

const first = toCells(['X..', '...', '...']);
const row0: [number, number][] = [
  [0, 0],
  [0, 1],
  [0, 2],
];
const col0: [number, number][] = [
  [0, 0],
  [1, 0],
  [2, 0],
];
const down: [number, number][] = [
  [0, 0],
  [1, 1],
  [2, 2],
];
const up: [number, number][] = [
  [0, 2],
  [1, 1],
  [2, 0],
];
const ring1: Mark = { r: 0, c: 0, tone: 'blue', style: 'ring' };
const call1 = { label: 'call', value: 'move(0, 0, 1)', tone: 'blue' } as const;

const spec: ScribbleSpec = {
  itemId: 'prep-design-design-tic-tac-toe',
  solution: {
    approachId: 'board-line-scan',
    label: 'Board line scan',
    file: 'variants/board-line-scan.go',
  },
  title: 'Tic-Tac-Toe by reading the lines',
  kicker: 'Write each mark on the board, then read its row, column and diagonals',
  steps: [
    {
      id: 'story',
      label: 'The referee',
      title: 'Did that move win?',
      tone: 'teal',
      body: [
        'Two friends play tic-tac-toe. Player 1 draws [[blue|X]], player 2 draws [[orange|O]], taking turns on a 3 × 3 board.',
        'You are the referee. After **every** move you must say at once: did that move fill a whole row, column or diagonal with one mark?',
      ],
      note: 'Rows and columns are numbered 0, 1, 2 from the top-left. The machine must work for any n × n board, not only 3 × 3.',
      scene: {
        kind: 'story',
        headline: 'One board, two players, one referee',
        props: [
          { icon: 'person', label: 'Player 1', sub: 'draws X', tone: 'blue' },
          { icon: 'tictactoe', label: 'Board', sub: '3 × 3, so n = 3', tone: 'teal' },
          { icon: 'person', label: 'Player 2', sub: 'draws O', tone: 'orange' },
          { icon: 'flag', label: 'Referee', sub: 'calls the winner', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'X', tone: 'blue' },
          { from: 2, to: 1, label: 'O', tone: 'orange' },
          { from: 1, to: 3, label: 'line full?', tone: 'faint', dashed: true },
        ],
        footer: 'This time the referee looks at the board after each move.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Scorecards, or a look at the board?',
      tone: 'pink',
      body: [
        'The main way never looks at the board. It keeps a **scorecard** for every row, column and diagonal: X adds +1, O adds −1, and a card at +n or −n is a win.',
        'This way keeps the [[green|real board]]. After a move it writes the mark down, then reads the squares of that move’s row, its column and both diagonals.',
        'It is easy to picture and has nothing to keep in step. But each move reads up to 4 lines of n squares, O(n), and the board needs n × n boxes.',
      ],
      note: 'Same game, same answers. The referee just trades scorecards for a good look.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to spot a full line',
        cards: [
          {
            title: 'Scorecards',
            lines: ['8 cards, ±1 per move', 'win = a card at ±n', 'the main way'],
            value: 'O(1)',
            tone: 'blue',
            icon: 'cards',
          },
          {
            title: 'Read the lines',
            lines: ['write the mark down', 'read its 4 lines', 'all one mark? a win'],
            value: 'O(n)',
            tone: 'green',
            icon: 'tictactoe',
            wins: true,
          },
        ],
        footer: 'Here we follow the referee who reads the board.',
      },
    },
    {
      id: 'four-lines',
      label: 'Four lines',
      title: 'Write the mark, read four lines',
      tone: 'purple',
      body: [
        'A new win must use the square just played, so only **its row**, **its column** and the **diagonals** can have become full. The code reads both diagonals every time, even for a square on neither.',
        'Under the board, each line is laid out flat, square 0 to 2. A line wins only if **every** square holds the mark. The first square that doesn’t sinks it, and Go’s && skips the rest of that line.',
      ],
      note: 'Green tick: the player’s mark. Red cross: the first square that is not, so the line is lost. Faint: never read.',
      scene: {
        ...sheet,
        headline: 'move(0, 0, 1), square by square',
        cells: [...toCells(['...', '...', '...']), blank, blank, blank, blank],
        frames: [
          {
            hint: 'move(0, 0, 1): write X (player 1) in the top-left square of the board.',
            values: [...first, blank, blank, blank, blank],
            marks: [ring1],
            board: [call1],
          },
          {
            hint: 'Read row 0 into the “row” line: square 0 is X, good. Square 1 is empty: row 0 is lost.',
            values: [...first, ['X', _, _], blank, blank, blank],
            path: { cells: row0, tone: 'purple' },
            marks: [
              ring1,
              { r: 3, c: 0, tone: 'green', style: 'done' },
              { r: 3, c: 1, tone: 'red', style: 'cross' },
              { r: 3, c: 2, tone: 'faint', style: 'fill' },
            ],
            board: [call1, { label: 'row 0', value: 'lost at square 1', tone: 'red' }],
          },
          {
            hint: 'Read column 0: X, then an empty square. Lost at square 1 too.',
            values: [...first, ['X', _, _], ['X', _, _], blank, blank],
            path: { cells: col0, tone: 'purple' },
            marks: [
              ring1,
              { r: 4, c: 0, tone: 'green', style: 'done' },
              { r: 4, c: 1, tone: 'red', style: 'cross' },
              { r: 4, c: 2, tone: 'faint', style: 'fill' },
            ],
            board: [call1, { label: 'column 0', value: 'lost at square 1', tone: 'red' }],
          },
          {
            hint: 'Read the ↘ diagonal (0,0) (1,1) (2,2): X, then an empty middle. Lost.',
            values: [...first, ['X', _, _], ['X', _, _], ['X', _, _], blank],
            path: { cells: down, tone: 'purple' },
            marks: [
              ring1,
              { r: 5, c: 0, tone: 'green', style: 'done' },
              { r: 5, c: 1, tone: 'red', style: 'cross' },
              { r: 5, c: 2, tone: 'faint', style: 'fill' },
            ],
            board: [call1, { label: '↘ diagonal', value: 'lost at square 1', tone: 'red' }],
          },
          {
            hint: 'Read the ↙ diagonal (0,2) (1,1) (2,0) too, though X is not on it. Square 0 is empty: lost.',
            path: { cells: up, tone: 'purple' },
            marks: [
              ring1,
              { r: 6, c: 0, tone: 'red', style: 'cross' },
              { r: 6, c: 1, c2: 2, tone: 'faint', style: 'fill' },
            ],
            board: [call1, { label: '↙ diagonal', value: 'lost at square 0', tone: 'red' }],
          },
          {
            hint: 'All four lines are lost, so no line is full: the answer is 0. 7 squares were read.',
            marks: [
              ring1,
              ...lineMarks(['X', _, _], 3, 'X').marks,
              ...lineMarks(['X', _, _], 4, 'X').marks,
              ...lineMarks(['X', _, _], 5, 'X').marks,
              ...lineMarks([_, _, _], 6, 'X').marks,
            ],
            board: [call1, { label: 'gives', value: '0' }, { label: 'read', value: '7 squares' }],
            say: { text: 'every line has a square that is not X', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk-threats',
      label: 'Three more moves',
      title: 'Read the lines after every move',
      tone: 'green',
      body: [
        'Each frame is one press of move. The square played is circled in the mover’s colour: [[blue|blue for X]], [[orange|orange for O]].',
        'Under the board, its four lines are read again from scratch. The referee keeps no notes between moves; the board is all it has.',
      ],
      note: 'Look at the ↙ line in the third frame: O, O, then empty. O is one square away from winning it.',
      scene: {
        ...sheet,
        headline: 'Each move: write it, read 4 lines',
        cells: [...first, ['X', _, _], ['X', _, _], ['X', _, _], blank],
        frames: [
          {
            ...m2,
            hint: 'move(0, 2, 2): O in the top-right. Row 0 starts with X: lost at once. Answer 0.',
          },
          {
            ...m3,
            hint: 'move(2, 2, 1): X in the bottom-right. ↘ reads X, then an empty middle. Answer 0.',
          },
          {
            ...m4,
            hint: 'move(1, 1, 2): O takes the middle. ↙ reads O, O, then an empty square. Answer 0.',
            say: { text: 'the ↙ line is O, O, empty: one more O wins it', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk-win',
      label: 'Block, block, win',
      title: 'A block, a block, a win',
      tone: 'pink',
      body: [
        'X blocks the ↙ diagonal, O blocks back, and then one move fills a line.',
        'On the last move, the “row” line reads X, X, X: every square holds the mark, so rowWon stays true and the machine answers 1.',
      ],
      note: 'At most 4 × 3 = 12 squares per move here. Lost lines stop early, so each move read 5 to 8.',
      scene: {
        ...sheet,
        headline: 'Three more moves',
        cells: m4.values ?? [],
        frames: [
          {
            ...m5,
            hint: 'move(2, 0, 1): X blocks ↙ at (2, 0). Row 2 reads X, empty: lost. Answer 0.',
          },
          {
            ...m6,
            hint: 'move(1, 0, 2): O blocks column 0. Row 1 reads O, O, then empty. Answer 0.',
          },
          {
            ...m7,
            hint: 'move(2, 1, 1): row 2 reads X, X, X. Every square is X, so the answer is 1: X wins!',
            say: { text: 'rowWon stayed true → return player 1', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What move said each time',
      tone: 'teal',
      body: [
        'Seven presses, seven answers. The first six said 0: every line read had a square that was not the mover’s.',
        'The seventh, move(2, 1, 1), found row 2 full of X, so the answer was 1: player 1 wins.',
      ],
      note: 'Answers: 0, 0, 0, 0, 0, 0, 1 — the same as the scorecard way.',
      scene: {
        kind: 'array',
        headline: 'Each move and its answer',
        showIndex: false,
        rows: [
          { label: 'move', values: [1, 2, 3, 4, 5, 6, 7] },
          { label: 'read', values: [7, 6, 5, 6, 7, 8, 7] },
          { label: 'gives', values: [0, 0, 0, 0, 0, 0, 1] },
        ],
        frames: [
          {
            hint: 'Six zeros, then a 1 on move 7. The middle row: squares read per move.',
            marks: [
              { row: 2, from: 0, to: 5, tone: 'faint', style: 'fill' },
              { row: 2, from: 6, tone: 'green', style: 'fill' },
              { row: 2, from: 6, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'winner', value: 'player 1 (X)', tone: 'green' },
              { label: 'squares read', value: '46 in 7 moves', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Bigger boards',
      title: 'Bigger board, longer lines',
      tone: 'orange',
      body: [
        'Each move reads up to 4 lines of n squares, so about **4 × n** looks. The scorecard way touches at most 4 cards, whatever the size.',
        'The board also has to be kept: n × n boxes. A 1000 × 1000 board is a million boxes, while the scorecards need about 2,000.',
      ],
      note: 'Still quick for a game on paper: even 4,000 looks is nothing for a computer, once per move.',
      scene: {
        kind: 'growth',
        headline: 'Most squares one move can read',
        rows: [
          { left: '3 × 3', right: '4 × 3 = 12 squares' },
          { left: '100 × 100', right: '4 × 100 = 400 squares' },
          { left: '1000 × 1000', right: '4,000 squares' },
        ],
        mood: 'happy',
        footer: 'Grows with n, not n × n: only 4 lines are read.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'board is the real grid: 0 for empty, 1 for X, 2 for O. Move writes the mark, then one loop reads square index of all four lines at once.',
        'Each won flag starts true and is &&-ed with every square, so one wrong square makes it false for good.',
      ],
      note: 'The ↙ diagonal’s square number index is at column n − 1 − index.',
      scene: {
        kind: 'code',
        code: 'type TicTacToe struct {\n\tboard [][]int\n\tn     int\n}\n\nfunc Constructor(n int) TicTacToe {\n\tboard := make([][]int, n)\n\tfor row := range board {\n\t\tboard[row] = make([]int, n)\n\t}\n\treturn TicTacToe{board: board, n: n}\n}\n\nfunc (t *TicTacToe) Move(row int, col int, player int) int {\n\tt.board[row][col] = player\n\trowWon := true\n\tcolWon := true\n\tdiagonalWon := true\n\tantiDiagonalWon := true\n\tfor index := 0; index < t.n; index++ {\n\t\trowWon = rowWon && t.board[row][index] == player\n\t\tcolWon = colWon && t.board[index][col] == player\n\t\tdiagonalWon = diagonalWon && t.board[index][index] == player\n\t\tantiDiagonalWon = antiDiagonalWon && t.board[index][t.n-1-index] == player\n\t}\n\tif rowWon || colWon || diagonalWon || antiDiagonalWon {\n\t\treturn player\n\t}\n\treturn 0\n}\n',
        notes: [
          {
            match: 'board [][]int',
            note: 'the real board: 0 empty, 1 X, 2 O',
            tone: 'teal',
            role: 'setup',
            why: 'Keeping the real board lets the referee re-read any line, at the cost of n × n boxes the scorecards never need.',
          },
          {
            match: 'board := make([][]int, n)',
            note: 'n rows for the board',
            tone: 'teal',
            role: 'setup',
            why: 'One slice per row; each row gets its own squares below.',
          },
          {
            match: 'for row := range board {',
            note: 'for each row…',
            tone: 'teal',
            role: 'loop',
            why: 'Go needs every row made separately before squares can be written.',
          },
          {
            match: 'board[row] = make([]int, n)',
            note: 'every square starts empty',
            tone: 'teal',
            role: 'setup',
            why: 'New squares hold 0, which means empty, so no mark is on the board yet.',
          },
          {
            match: 'return TicTacToe{board: board, n: n}',
            note: 'the referee, board in hand',
            tone: 'teal',
            role: 'result',
            why: 'The board and its size are all the referee keeps — no notes between moves.',
          },
          {
            match: 't.board[row][col] = player',
            note: 'write the mark on the board',
            tone: 'blue',
            role: 'store',
            why: 'The mark must be on the board first, so the line reads below include the square just played.',
          },
          {
            match: 'rowWon := true',
            note: 'each line wins until a square says no',
            tone: 'purple',
            role: 'setup',
            why: 'A line wins only if every square matches, so it starts true and one mismatch turns it false.',
          },
          {
            match: 'colWon := true',
            note: 'the column starts as a win too',
            tone: 'purple',
            role: 'setup',
            why: 'Same rule: the column must prove every square holds the mark.',
          },
          {
            match: 'diagonalWon := true',
            note: 'the ↘ diagonal starts true',
            tone: 'purple',
            role: 'setup',
            why: 'Both diagonals are read on every move, even for squares on neither — simpler than checking first.',
          },
          {
            match: 'antiDiagonalWon := true',
            note: 'the ↙ diagonal starts true',
            tone: 'purple',
            role: 'setup',
            why: 'A square off this diagonal just turns it false quickly; it can never wrongly win.',
          },
          {
            match: 'for index := 0; index < t.n; index++ {',
            note: 'square 0, 1, 2… of every line',
            tone: 'purple',
            role: 'loop',
            why: 'One pass reads all four lines side by side — about 4 × n looks per move, the O(n) cost.',
          },
          {
            match: 'rowWon = rowWon && t.board[row][index] == player',
            note: "the move's row",
            tone: 'green',
            role: 'compare',
            why: 'Once rowWon is false, && skips the look, so a broken line stays broken.',
          },
          {
            match: 'colWon = colWon && t.board[index][col] == player',
            note: "the move's column",
            tone: 'green',
            role: 'compare',
            why: "Walking down the move's column, every square must hold the mover's mark.",
          },
          {
            match: 'diagonalWon = diagonalWon && t.board[index][index] == player',
            note: 'the ↘ diagonal, read every move',
            tone: 'green',
            role: 'compare',
            why: 'On the ↘ diagonal the row and column numbers are equal.',
          },
          {
            match: 'antiDiagonalWon = antiDiagonalWon && t.board[index][t.n-1-index] == player',
            note: 'the ↙ diagonal: column n − 1 − index',
            tone: 'green',
            role: 'compare',
            why: 'On the ↙ diagonal, row and column always add up to n − 1.',
          },
          {
            match: 'if rowWon || colWon || diagonalWon || antiDiagonalWon {',
            note: 'any line all one mark?',
            tone: 'pink',
            role: 'compare',
            why: 'A new win must use the square just played, so these four lines are the only ones that could have filled.',
          },
          {
            match: 'return player',
            note: 'a full line: shout the winner',
            tone: 'green',
            role: 'result',
            why: "The rules say to answer the winner's number — 1 when X fills row 2.",
          },
          {
            match: 'return 0',
            note: 'no full line yet: answer 0',
            tone: 'pink',
            role: 'result',
            why: 'Every line read had a square not holding the mark, so nobody has won yet.',
          },
        ],
        cost: {
          time: 'reads up to 4 lines of n squares per move → O(n)',
          space: 'the whole n × n board → O(n²)',
        },
      },
    },
  ],
};

export default spec;
