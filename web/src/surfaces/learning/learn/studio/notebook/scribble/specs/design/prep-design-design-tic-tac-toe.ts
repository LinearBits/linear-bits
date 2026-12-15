import type { GridFrame, GridScene, ScribbleSpec, SpecBoardChip } from '../../spec/scribbleSpec';

/*
 * Example: n = 3, moves (row, col, player)
 *   (0,0,1) (0,2,2) (2,2,1) (1,1,2) (2,0,1) (1,0,2) (2,1,1) → 0 0 0 0 0 0 1.
 * Cards after each move, from the catalog solution (rows | cols | ↘ | ↙):
 *   [1 0 0|1 0 0|1|0] [0 0 0|1 0 -1|1|-1] [0 0 1|1 0 0|2|-1] [0 -1 1|1 -1 0|1|-2]
 *   [0 -1 2|2 -1 0|1|-1] [0 -2 2|1 -1 0|1|-1] [0 -2 3|1 0 0|1|-1].
 * Grid: rows 0–2 × cols 0–2 are the board. Column 3 holds the row cards, row 3
 * the column cards, and the corner the ↘ card. The ↙ card has no box left, so
 * it rides on a board chip.
 */

const _ = '';
const sign = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

function cards(board: string[], rows: number[], cols: number[], diag: number): string[][] {
  return [
    ...board.map((line, r) => [
      ...[...line].map((mark) => (mark === '.' ? _ : mark)),
      sign(rows[r] ?? 0),
    ]),
    [...cols.map(sign), `↘${sign(diag)}`],
  ];
}

type Mark = NonNullable<GridFrame['marks']>[number];

/** The square played (circled) and the cards it changed (shaded). */
function touched(r: number, c: number, tone: 'blue' | 'orange'): Mark[] {
  const marks: Mark[] = [
    { r, c, tone, style: 'ring' },
    { r, c: 3, tone, style: 'fill' },
    { r: 3, c, tone, style: 'fill' },
  ];
  if (r === c) marks.push({ r: 3, c: 3, tone, style: 'fill' });
  return marks;
}

const anti = (n: number, tone?: 'blue' | 'orange' | 'purple'): SpecBoardChip =>
  tone ? { label: '↙ diagonal', value: sign(n), tone } : { label: '↙ diagonal', value: sign(n) };

const frame: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', 'col'],
  colLabels: ['0', '1', '2', 'row'],
  gaps: { cols: [2], rows: [2] },
};

const afterFour = cards(['X.O', '.O.', '..X'], [0, -1, 1], [1, -1, 0], 1);

const spec: ScribbleSpec = {
  itemId: 'prep-design-design-tic-tac-toe',
  title: 'How Tic-Tac-Toe works',
  kicker: 'Two players, a 3 × 3 board, and a referee with eight scorecards',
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
        footer: 'A whole line of one mark = a win.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The board has two buttons',
      tone: 'blue',
      body: [
        '[[teal|TicTacToe(n)]] sets up an empty n × n board.',
        '[[blue|move(row, col, player)]] puts that player’s mark on square (row, col). If the move fills a whole line, the machine answers the player’s number. If not, it answers 0.',
      ],
      note: 'Every move lands on an empty square. Nobody cheats, so the referee never has to check that.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the referee answers',
        cards: [
          {
            title: 'TicTacToe(n)',
            lines: ['an empty n × n board', 'today n = 3'],
            tone: 'teal',
            icon: 'tictactoe',
          },
          {
            title: 'move(r, c, p)',
            lines: ['player p marks (r, c)', 'a line is full? → p', 'otherwise → 0'],
            tone: 'blue',
            icon: 'flag',
          },
        ],
        footer: 'move must answer at once, even on a giant board.',
      },
    },
    {
      id: 'slow-way',
      label: 'The slow way',
      title: 'Re-read the whole board?',
      tone: 'pink',
      body: [
        'Idea 1: after each move, the referee looks at every square, hunting for a full line.',
        'On 3 × 3 that is 9 squares. Easy. But on a 1000 × 1000 board it is a million squares, after every single move.',
      ],
      note: 'Even checking only the move’s own row, column and diagonals means up to 4 lines of n squares each. Can the referee skip looking?',
      scene: {
        kind: 'growth',
        headline: 'Squares to look at after each move',
        rows: [
          { left: '3 × 3', right: '9 squares' },
          { left: '100 × 100', right: '10,000 squares' },
          { left: '1000 × 1000', right: '1 million' },
        ],
        icon: 'tictactoe',
        mood: 'worried',
        footer: 'Every single move. Far too slow for a big board.',
      },
    },
    {
      id: 'scorecards',
      label: 'Scorecards',
      title: 'Every line keeps a score',
      tone: 'purple',
      body: [
        'Smart idea: give every line its own [[purple|scorecard]]. 3 rows + 3 columns + 2 diagonals = 8 cards, all starting at 0.',
        'When [[blue|X]] lands on a square, every card through that square gets **+1**. When [[orange|O]] lands, those cards get **−1**. The referee never looks at the board again.',
      ],
      note: 'A square is on its row and its column, plus a diagonal or two if it sits on one. So one move changes at most 4 cards.',
      scene: {
        ...frame,
        headline: '8 scorecards around the board',
        cells: cards(['...', '...', '...'], [0, 0, 0], [0, 0, 0], 0),
        frames: [
          {
            hint: 'Each row’s card sits at its right end, in the column marked “row”.',
            marks: [{ r: 0, c: 3, r2: 2, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'Each column’s card sits at its bottom, in the row marked “col”.',
            marks: [{ r: 3, c: 0, c2: 2, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'The ↘ diagonal runs from the top-left square into the corner card.',
            path: {
              cells: [
                [0, 0],
                [1, 1],
                [2, 2],
                [3, 3],
              ],
              tone: 'purple',
            },
            marks: [{ r: 3, c: 3, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'The ↙ diagonal has no box left, so its card is the purple chip below.',
            path: {
              cells: [
                [0, 2],
                [1, 1],
                [2, 0],
              ],
              tone: 'purple',
            },
            board: [anti(0, 'purple')],
          },
        ],
      },
    },
    {
      id: 'plus-minus',
      label: 'Why ±3 wins',
      title: 'Only a full line reaches ±3',
      tone: 'orange',
      body: [
        'A row has 3 squares, and each square gets one mark. The only way to reach **+3** is X, X, X. The only way to reach **−3** is O, O, O.',
        'Once a line holds an X **and** an O, its card can never reach ±3. That line is dead: nobody can win it any more.',
      ],
      note: 'On an n × n board, a win is a card at +n or −n. That one check is all the referee does after a move.',
      scene: {
        kind: 'cards',
        headline: 'Add up one row',
        cards: [
          {
            title: 'All X',
            lines: ['+1 +1 +1', 'card = +3', 'player 1 wins'],
            value: '+3',
            tone: 'blue',
          },
          {
            title: 'Mixed',
            lines: ['+1 −1 +1', 'card = +1', 'nobody can win'],
            value: '+1',
            tone: 'purple',
          },
          {
            title: 'All O',
            lines: ['−1 −1 −1', 'card = −3', 'player 2 wins'],
            value: '−3',
            tone: 'orange',
          },
        ],
        footer: 'Win = a card at +n or −n (here n = 3).',
      },
    },
    {
      id: 'walk-threats',
      label: 'First four moves',
      title: 'Watch the cards change',
      tone: 'green',
      body: [
        'Each frame is one press of move. The square played is circled, and the cards it changed are shaded in the mover’s colour: [[blue|blue for X]], [[orange|orange for O]].',
        'The ↙ diagonal’s card is the chip under the board.',
      ],
      note: 'At most 4 cards change per move. The referee never re-reads the board.',
      scene: {
        ...frame,
        headline: 'X adds +1, O adds −1',
        cells: cards(['...', '...', '...'], [0, 0, 0], [0, 0, 0], 0),
        frames: [
          {
            hint: 'move(0, 0, 1): X in the top-left. Row 0, column 0 and ↘ each get +1.',
            values: cards(['X..', '...', '...'], [1, 0, 0], [1, 0, 0], 1),
            marks: touched(0, 0, 'blue'),
            board: [
              { label: 'call', value: 'move(0, 0, 1)', tone: 'blue' },
              { label: 'gives', value: '0' },
              anti(0),
            ],
          },
          {
            hint: 'move(0, 2, 2): O in the top-right. Row 0 drops back to 0; column 2 and ↙ get −1.',
            values: cards(['X.O', '...', '...'], [0, 0, 0], [1, 0, -1], 1),
            marks: touched(0, 2, 'orange'),
            board: [
              { label: 'call', value: 'move(0, 2, 2)', tone: 'orange' },
              { label: 'gives', value: '0' },
              anti(-1, 'orange'),
            ],
          },
          {
            hint: 'move(2, 2, 1): X in the bottom-right. The ↘ card hits +2: one more X there wins!',
            values: cards(['X.O', '...', '..X'], [0, 0, 1], [1, 0, 0], 2),
            marks: touched(2, 2, 'blue'),
            board: [
              { label: 'call', value: 'move(2, 2, 1)', tone: 'blue' },
              { label: 'gives', value: '0' },
              anti(-1),
            ],
          },
          {
            hint: 'move(1, 1, 2): O takes the middle: 4 lines, 4 cards. ↘ drops to +1, ↙ hits −2.',
            values: afterFour,
            marks: touched(1, 1, 'orange'),
            board: [
              { label: 'call', value: 'move(1, 1, 2)', tone: 'orange' },
              { label: 'gives', value: '0' },
              anti(-2, 'orange'),
            ],
            say: { text: '↘ holds X and O now: nobody can ever win it', tone: 'purple' },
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
        'O now threatens the ↙ diagonal: its card is at **−2**. One more O there and O wins.',
        'Watch X block it, O block back, and then one card reach **+3**.',
      ],
      note: 'After each move the referee reads only 4 cards: this row, this column and the two diagonals. Never the board.',
      scene: {
        ...frame,
        headline: 'Three more moves',
        cells: afterFour,
        frames: [
          {
            hint: 'move(2, 0, 1): X blocks ↙, back to −1. Row 2 and column 0 both hit +2!',
            values: cards(['X.O', '.O.', 'X.X'], [0, -1, 2], [2, -1, 0], 1),
            marks: touched(2, 0, 'blue'),
            board: [
              { label: 'call', value: 'move(2, 0, 1)', tone: 'blue' },
              { label: 'gives', value: '0' },
              anti(-1, 'blue'),
            ],
            say: { text: 'X threatens two lines at once', tone: 'blue' },
          },
          {
            hint: 'move(1, 0, 2): O blocks column 0 (+2 → +1). Row 1 hits −2, but row 2 is still at +2.',
            values: cards(['X.O', 'OO.', 'X.X'], [0, -2, 2], [1, -1, 0], 1),
            marks: touched(1, 0, 'orange'),
            board: [
              { label: 'call', value: 'move(1, 0, 2)', tone: 'orange' },
              { label: 'gives', value: '0' },
              anti(-1),
            ],
          },
          {
            hint: 'move(2, 1, 1): row 2’s card reaches +3. That is n, so the answer is 1: X wins!',
            values: cards(['X.O', 'OO.', 'XXX'], [0, -2, 3], [1, 0, 0], 1),
            marks: [
              { r: 2, c: 0, c2: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 3, tone: 'green', style: 'fill' },
              { r: 2, c: 1, tone: 'blue', style: 'ring' },
              { r: 3, c: 1, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'move(2, 1, 1)', tone: 'blue' },
              { label: 'gives', value: '1', tone: 'green' },
              anti(-1),
            ],
            say: { text: 'row 2: +3 = n → return player 1', tone: 'green' },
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
        'Seven presses, seven answers. The first six said 0: no line was full yet.',
        'The seventh, move(2, 1, 1), filled row 2 with X. Its card hit +3, so the answer was 1: player 1 wins.',
      ],
      note: 'Answers: 0, 0, 0, 0, 0, 0, 1.',
      scene: {
        kind: 'array',
        headline: 'Each move and its answer',
        showIndex: false,
        rows: [
          { label: 'move', values: [1, 2, 3, 4, 5, 6, 7] },
          { label: 'mark', values: ['X', 'O', 'X', 'O', 'X', 'O', 'X'] },
          { label: 'gives', values: [0, 0, 0, 0, 0, 0, 1] },
        ],
        frames: [
          {
            hint: 'Six zeros, then a 1 on move 7, when X filled row 2.',
            marks: [
              { row: 2, from: 0, to: 5, tone: 'faint', style: 'fill' },
              { row: 2, from: 6, tone: 'green', style: 'fill' },
              { row: 2, from: 6, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'winner', value: 'player 1 (X)', tone: 'green' },
              { label: 'cards read', value: '4 per move', tone: 'purple' },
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
        'rows and cols hold one scorecard per row and per column. diag and antiDiag are the ↘ and ↙ cards. Player 1 adds +1, player 2 adds −1.',
      ],
      note: 'abs turns −3 into 3, so one check catches both players.',
      scene: {
        kind: 'code',
        code: 'type TicTacToe struct {\n\trows, cols     []int\n\tdiag, antiDiag int\n\tn              int\n}\n\nfunc Constructor(n int) TicTacToe {\n\treturn TicTacToe{rows: make([]int, n), cols: make([]int, n), n: n}\n}\n\nfunc (t *TicTacToe) Move(row, col, player int) int {\n\tadd := 1\n\tif player == 2 {\n\t\tadd = -1\n\t}\n\tt.rows[row] += add\n\tt.cols[col] += add\n\tif row == col {\n\t\tt.diag += add\n\t}\n\tif row+col == t.n-1 {\n\t\tt.antiDiag += add\n\t}\n\tif abs(t.rows[row]) == t.n || abs(t.cols[col]) == t.n || abs(t.diag) == t.n || abs(t.antiDiag) == t.n {\n\t\treturn player\n\t}\n\treturn 0\n}\n\nfunc abs(x int) int {\n\tif x < 0 {\n\t\treturn -x\n\t}\n\treturn x\n}\n',
        notes: [
          {
            match: 'rows, cols     []int',
            note: 'one scorecard per row and per column',
            tone: 'purple',
            role: 'setup',
            why: 'A card per line means a move only touches its own few cards, never the whole board.',
          },
          {
            match: 'diag, antiDiag int',
            note: 'the ↘ card and the ↙ card',
            tone: 'purple',
            role: 'setup',
            why: 'There are only two diagonals, so each gets one plain number.',
          },
          {
            match: 'return TicTacToe{',
            note: 'every card starts at 0',
            tone: 'teal',
            role: 'result',
            why: 'An empty board has no marks on any line, so every score is 0.',
          },
          {
            match: 'add := 1',
            note: 'X (player 1) adds +1',
            tone: 'blue',
            role: 'setup',
            why: 'X pushes a card up and O pushes it down, so one number tracks both players.',
          },
          {
            match: 'if player == 2 {',
            note: 'is it O’s move?',
            tone: 'orange',
            role: 'branch',
            why: 'Only O’s marks count the other way.',
          },
          {
            match: 'add = -1',
            note: 'O (player 2) adds −1',
            tone: 'orange',
            role: 'update',
            why: 'Opposite signs cancel, so a card only reaches ±3 when one player owns the whole line.',
          },
          {
            match: 't.rows[row] += add',
            note: 'this square’s row card',
            tone: 'purple',
            role: 'update',
            why: 'Every square sits on exactly one row, so its card always changes.',
          },
          {
            match: 't.cols[col] += add',
            note: 'this square’s column card',
            tone: 'purple',
            role: 'update',
            why: 'And on exactly one column, so that card changes too.',
          },
          {
            match: 'if row == col {',
            note: 'on the ↘ diagonal?',
            tone: 'purple',
            role: 'compare',
            why: 'Squares (0,0), (1,1), (2,2) have equal row and column — they make the ↘ line.',
          },
          {
            match: 't.diag += add',
            note: 'bump the ↘ card',
            tone: 'purple',
            role: 'update',
            why: 'X at (2,2) makes it +2 in our game: one more X there would win.',
          },
          {
            match: 'if row+col == t.n-1 {',
            note: 'on the ↙ diagonal?',
            tone: 'purple',
            role: 'compare',
            why: 'Squares (0,2), (1,1), (2,0) add up to 2 — that is the ↙ line. The middle is on both.',
          },
          {
            match: 't.antiDiag += add',
            note: 'bump the ↙ card',
            tone: 'purple',
            role: 'update',
            why: 'O in the middle pushes it to −2 before X blocks it.',
          },
          {
            match: 'if abs(t.rows[row]) == t.n',
            note: 'row, column or a diagonal at +n or −n?',
            tone: 'green',
            role: 'compare',
            why: 'Only lines this move touched can have just been completed, so only these cards are checked.',
          },
          {
            match: 'return player',
            note: 'a full line: shout the winner',
            tone: 'green',
            role: 'result',
            why: 'Row 2 reaches +3 on move 7, so move answers 1: X wins.',
          },
          {
            match: 'return 0',
            note: 'no full line yet: answer 0',
            tone: 'pink',
            role: 'result',
            why: 'The first six moves all end here, so they answer 0.',
          },
          {
            match: 'func abs(x int) int {',
            note: 'drop the minus sign: −3 counts as 3',
            tone: 'orange',
            role: 'recurse',
            why: 'One check then catches both players: +3 for X, −3 for O.',
          },
          {
            match: 'if x < 0 {',
            note: 'below zero?',
            tone: 'orange',
            role: 'compare',
            why: 'O’s cards go negative, so they need flipping before comparing with n.',
          },
          {
            match: 'return -x',
            note: 'flip it: −3 becomes 3',
            tone: 'orange',
            role: 'result',
            why: 'Taking the minus off makes O’s full line look like n too.',
          },
          {
            match: 'return x',
            note: 'already 0 or more',
            tone: 'orange',
            role: 'result',
            why: 'X’s scores are positive, so they come back unchanged.',
          },
        ],
        cost: {
          time: 'each move changes ≤ 4 cards and reads them → O(1)',
          space: 'n row cards + n column cards + 2 → O(n)',
        },
      },
    },
  ],
};

export default spec;
