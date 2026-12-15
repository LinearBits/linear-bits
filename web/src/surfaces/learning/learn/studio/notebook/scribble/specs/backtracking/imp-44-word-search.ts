import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: board
 *   A B C E
 *   S F C S
 *   A D E E   word "ABCCED" → true.
 * Instrumented trace of the catalog solution (tries down, up, right, left):
 *   start (0,0) A ✓ mark # → B: down (1,0) S ✗, up off, right (0,1) B ✓ mark #
 *   → C: down (1,1) F ✗, up off, right (0,2) C ✓ mark # → C: down (1,2) C ✓ mark #
 *   → E: down (2,2) E ✓ mark # → D: down off, up (1,2) '#' ✗, right (2,3) E ✗,
 *     left (2,1) D ✓ mark # → idx 6 == len(word): true.
 *   Every # is restored on the way back; the scan stops at the first start.
 */

const board = [
  ['A', 'B', 'C', 'E'],
  ['S', 'F', 'C', 'S'],
  ['A', 'D', 'E', 'E'],
];

const withMarks = (...cells: [number, number][]) =>
  board.map((row, r) =>
    row.map((letter, c) => (cells.some(([y, x]) => y === r && x === c) ? '#' : letter)),
  );

const sheet: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '3'],
};

const need = (letter: string, idx: number) => [
  { label: 'need', value: letter, tone: 'orange' as const },
  { label: 'idx', value: String(idx), tone: 'purple' as const },
];

const spec: ScribbleSpec = {
  itemId: 'imp-44-word-search',
  title: 'How Word Search works',
  kicker: 'A letter puzzle, a finger that walks square to square, and a pencil mark',
  steps: [
    {
      id: 'story',
      label: 'The letter puzzle',
      title: 'Can you spell ABCCED?',
      tone: 'teal',
      body: [
        'A puzzle page has letters in a grid. Put your finger on one square and slide to a square next to it: up, down, left or right, never corner to corner.',
        'Can your finger spell [[orange|ABCCED]], one letter per square, without stepping on the same square twice?',
      ],
      note: 'We only need yes or no: does the word fit somewhere?',
      scene: {
        kind: 'story',
        headline: 'Spell the word square by square',
        props: [
          { icon: 'puzzle', label: 'Letter grid', sub: '3 rows, 4 columns', tone: 'teal' },
          { icon: 'person', label: 'Your finger', sub: 'slides to a side', tone: 'blue' },
          { icon: 'letters', label: 'The word', sub: 'ABCCED', tone: 'orange', badge: '6' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'walks on', tone: 'faint' },
          { from: 0, to: 2, label: 'spells?', tone: 'faint', dashed: true },
        ],
        footer: 'Each square may be used at most once.',
      },
    },
    {
      id: 'every-path',
      label: 'Every path?',
      title: 'Trying every path explodes',
      tone: 'pink',
      body: [
        'The first idea: start on each of the 12 squares and try every way to slide 5 more times. Each slide has up to 4 directions.',
        'That is up to 12 × 4 × 4 × 4 × 4 × 4 = [[red|12,288]] paths, for a tiny puzzle and a 6-letter word.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Up to 4 more choices per letter',
        icon: 'puzzle',
        mood: 'dizzy',
        rows: [
          { left: '1 letter', right: '12 starts' },
          { left: '2 letters', right: '48 paths' },
          { left: '3 letters', right: '192 paths' },
          { left: '6 letters', right: '12,288 paths' },
        ],
        footer: 'Most of those paths are wrong from the very first step.',
      },
    },
    {
      id: 'prune',
      label: 'Wrong letter? Stop',
      title: 'Only step on the next letter',
      tone: 'orange',
      body: [
        'A path that hits the wrong letter can never be fixed, so drop it on the spot. From the A, only one neighbour holds the [[orange|B]] we need.',
        'The code always looks **down, up, right, left**, in that order.',
      ],
      note: 'Off the edge of the page counts as a wrong letter too.',
      scene: {
        ...sheet,
        headline: 'From A, which side holds B?',
        cells: board,
        frames: [
          {
            hint: 'Down is S ✗. Up is off the page ✗. Right is B ✓. Left is off the page ✗.',
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'ring' },
              { r: 1, c: 0, tone: 'red', style: 'cross' },
              { r: 0, c: 1, tone: 'orange', style: 'fill' },
            ],
            arrows: [
              { from: [0, 0], to: [1, 0], tone: 'red', label: '1 down' },
              { from: [0, 0], to: [0, 1], tone: 'green', label: '3 right' },
            ],
            board: need('B', 1),
            say: { text: 'wrong letter → that path stops right here', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'mark',
      label: 'The pencil mark',
      title: 'How do we remember used squares?',
      tone: 'purple',
      body: [
        'We may not step on a square twice. We could keep a second grid of ticks, but there is a cheaper trick.',
        'Write [[purple|#]] over the letter while the finger stands on it. # never matches a letter, so the path cannot come back. When the finger leaves, write the letter back.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Mark the page itself',
        cards: [
          {
            title: 'A second grid',
            lines: ['a tick per square', 'as big as the page', 'extra space to keep'],
            value: 'm × n',
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Write # on it',
            lines: ['# while standing there', 'never matches a letter', 'put the letter back'],
            value: 'free',
            tone: 'green',
            icon: 'key',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Spell it out',
      title: 'Follow ABCCED across the page',
      tone: 'green',
      body: [
        'The scan starts at the top-left square. Each frame is one letter matched: the square gets a #, then the four sides are tried for the next letter.',
        'Watch for the moment a [[purple|#]] blocks the way.',
      ],
      note: 'idx is how many letters of the word are already matched.',
      scene: {
        ...sheet,
        headline: 'Spelling A B C C E D',
        cells: board,
        frames: [
          {
            hint: 'The scan starts at (0, 0). It is A, the first letter ✓',
            marks: [{ r: 0, c: 0, tone: 'green', style: 'ring' }],
            board: need('A', 0),
          },
          {
            hint: 'Mark (0, 0) with #. Need B: down is S ✗, up is off the page, right is B ✓',
            values: withMarks([0, 0]),
            marks: [
              { r: 1, c: 0, tone: 'red', style: 'cross' },
              { r: 0, c: 1, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [0, 0], to: [0, 1], tone: 'green', label: 'right' }],
            path: { cells: [[0, 0]], tone: 'purple' },
            board: need('B', 1),
          },
          {
            hint: 'Mark (0, 1). Need C: down is F ✗, up is off the page, right is C ✓',
            values: withMarks([0, 0], [0, 1]),
            marks: [
              { r: 1, c: 1, tone: 'red', style: 'cross' },
              { r: 0, c: 2, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [0, 1], to: [0, 2], tone: 'green', label: 'right' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
              ],
              tone: 'purple',
            },
            board: need('C', 2),
          },
          {
            hint: 'Mark (0, 2). Need the second C: down, (1, 2), is C ✓ at the first try.',
            values: withMarks([0, 0], [0, 1], [0, 2]),
            marks: [{ r: 1, c: 2, tone: 'green', style: 'ring' }],
            arrows: [{ from: [0, 2], to: [1, 2], tone: 'green', label: 'down' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
              ],
              tone: 'purple',
            },
            board: need('C', 3),
          },
          {
            hint: 'Mark (1, 2). Need E: down, (2, 2), is E ✓',
            values: withMarks([0, 0], [0, 1], [0, 2], [1, 2]),
            marks: [{ r: 2, c: 2, tone: 'green', style: 'ring' }],
            arrows: [{ from: [1, 2], to: [2, 2], tone: 'green', label: 'down' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [1, 2],
              ],
              tone: 'purple',
            },
            board: need('E', 4),
          },
          {
            hint: 'Mark (2, 2). Need D: down is off, up is # (used!), right is E ✗',
            values: withMarks([0, 0], [0, 1], [0, 2], [1, 2], [2, 2]),
            marks: [
              { r: 1, c: 2, tone: 'purple', style: 'ring' },
              { r: 2, c: 3, tone: 'red', style: 'cross' },
            ],
            arrows: [
              { from: [2, 2], to: [1, 2], tone: 'purple', label: 'up: #' },
              { from: [2, 2], to: [2, 3], tone: 'red', label: 'right' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [1, 2],
                [2, 2],
              ],
              tone: 'purple',
            },
            board: need('D', 5),
          },
          {
            hint: 'Last side, left: (2, 1) is D ✓',
            marks: [{ r: 2, c: 1, tone: 'green', style: 'ring' }],
            arrows: [{ from: [2, 2], to: [2, 1], tone: 'green', label: 'left' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [1, 2],
                [2, 2],
              ],
              tone: 'purple',
            },
            board: need('D', 5),
          },
          {
            hint: 'Mark (2, 1). idx is 6, the whole word: found it!',
            values: withMarks([0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [2, 1]),
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [1, 2],
                [2, 2],
                [2, 1],
              ],
              tone: 'green',
            },
            board: [
              { label: 'idx', value: '6 = length', tone: 'purple' },
              { label: 'found', value: 'true', tone: 'green' },
            ],
            say: { text: 'six squares, six letters: ABCCED', tone: 'green' },
          },
          {
            hint: 'On the way back, every # gets its letter again. The page is as it was.',
            values: board,
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [1, 2],
                [2, 2],
                [2, 1],
              ],
              tone: 'green',
            },
            board: [{ label: 'returns', value: 'true', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Yes, ABCCED is on the page',
      tone: 'pink',
      body: [
        'The path runs right, right, down, down, left, and spells A B C C E D. The answer is [[green|true]].',
        'The scan stops right away: (0, 0) already worked, so the other 11 starting squares are never tried.',
      ],
      scene: {
        ...sheet,
        headline: 'The word’s path on the page',
        cells: board,
        frames: [
          {
            hint: 'A → B → C → C → E → D, every square used once.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 2, r2: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 1, tone: 'green', style: 'fill' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [1, 2],
                [2, 2],
                [2, 1],
              ],
              tone: 'green',
            },
            board: [{ label: 'answer', value: 'true', tone: 'green' }],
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
        'exist tries each square as a start. btWordSearch checks one square for letter idx, marks it #, tries the four sides for idx + 1, and puts the letter back.',
      ],
      note: '|| stops at the first side that works, so later sides are never tried once the word is found.',
      scene: {
        kind: 'code',
        code: "func exist(board [][]byte, word string) bool {\n\tm, n := len(board), len(board[0])\n\tfor r := 0; r < m; r++ {\n\t\tfor c := 0; c < n; c++ {\n\t\t\tif btWordSearch(board, word, m, n, r, c, 0) {\n\t\t\t\treturn true\n\t\t\t}\n\t\t}\n\t}\n\treturn false\n}\n\nfunc btWordSearch(board [][]byte, word string, m, n, r, c, idx int) bool {\n\tif idx == len(word) {\n\t\treturn true\n\t}\n\tif r < 0 || r >= m || c < 0 || c >= n || board[r][c] != word[idx] {\n\t\treturn false\n\t}\n\ttmp := board[r][c]\n\tboard[r][c] = '#'\n\tfound := btWordSearch(board, word, m, n, r+1, c, idx+1) ||\n\t\tbtWordSearch(board, word, m, n, r-1, c, idx+1) ||\n\t\tbtWordSearch(board, word, m, n, r, c+1, idx+1) ||\n\t\tbtWordSearch(board, word, m, n, r, c-1, idx+1)\n\tboard[r][c] = tmp\n\treturn found\n}\n",
        notes: [
          {
            match: 'm, n := len(board), len(board[0])',
            note: 'rows and columns of the page',
            tone: 'blue',
            role: 'setup',
            why: 'Every step needs these sizes to know where the page ends.',
          },
          {
            match: 'for r := 0; r < m; r++ {',
            note: 'try every square as the start',
            tone: 'blue',
            role: 'loop',
            why: 'The word may start anywhere, so each row is scanned top to bottom.',
          },
          {
            match: 'for c := 0; c < n; c++ {',
            note: '…left to right in each row',
            tone: 'blue',
            role: 'loop',
            why: 'Together with the row loop, this visits all 12 squares as possible starts.',
          },
          {
            match: 'if btWordSearch(board, word, m, n, r, c, 0) {',
            note: 'found from here? stop the scan',
            tone: 'green',
            role: 'recurse',
            why: '(0, 0) already spells ABCCED, so the other 11 starts are never tried.',
          },
          {
            match: 'return true',
            note: 'yes, the word is on the page',
            tone: 'green',
            role: 'result',
            why: 'One path is enough; the question only asks if the word exists.',
          },
          {
            match: 'return false',
            note: 'no start worked',
            tone: 'red',
            role: 'result',
            why: 'Every square was tried and none spelled the word.',
          },
          {
            match: 'if idx == len(word) {',
            note: 'every letter matched: found!',
            tone: 'green',
            role: 'guard',
            why: 'Checked before the square, so the step after the last letter succeeds even off the page.',
          },
          {
            match: 'return true',
            note: 'tell the caller: found',
            tone: 'green',
            role: 'result',
            why: 'This true travels back up through every || to the scan.',
          },
          {
            match: 'if r < 0 || r >= m || c < 0 || c >= n || board[r][c] != word[idx] {',
            note: 'off the page or wrong letter: stop',
            tone: 'red',
            role: 'guard',
            why: 'A wrong letter can never be fixed, so the path is dropped at once. A # never matches, so used squares stop here too.',
          },
          {
            match: 'return false',
            note: 'this square is a dead end',
            tone: 'red',
            role: 'result',
            why: 'The caller then tries its next side.',
          },
          {
            match: 'tmp := board[r][c]',
            note: 'remember the real letter',
            tone: 'purple',
            role: 'setup',
            why: 'We are about to write # over it and must put it back later.',
          },
          {
            match: "board[r][c] = '#'",
            note: 'pencil mark: square in use',
            tone: 'purple',
            role: 'store',
            why: "Cheaper than a second grid of ticks: # matches no letter, so the path can't step back on this square.",
          },
          {
            match: 'r+1, c, idx+1) ||',
            note: 'try down…',
            tone: 'orange',
            role: 'recurse',
            why: 'Looks for the next letter below. || stops at the first side that works.',
          },
          {
            match: 'r-1, c, idx+1) ||',
            note: '…up…',
            tone: 'orange',
            role: 'recurse',
            why: 'Only tried if down failed.',
          },
          {
            match: 'r, c+1, idx+1) ||',
            note: '…right…',
            tone: 'orange',
            role: 'recurse',
            why: 'From A at (0, 0), right is where the B is.',
          },
          {
            match: 'r, c-1, idx+1)',
            note: '…and left',
            tone: 'orange',
            role: 'recurse',
            why: 'From E at (2, 2): down is off the page, up is the # on C, right is another E, so left finally reaches the D.',
          },
          {
            match: 'board[r][c] = tmp',
            note: 'rub out the #: letter back',
            tone: 'purple',
            role: 'store',
            why: 'The page must be clean for the next path, so every mark is undone on the way back.',
          },
          {
            match: 'return found',
            note: 'did any side finish the word?',
            tone: 'green',
            role: 'result',
            why: 'Hands the answer from the four sides back to the square before.',
          },
        ],
        cost: {
          time: 'm × n starts, ≤ 4 · 3^(L−1) paths each → O(m · n · 3^L)',
          space: 'the calls go one per letter deep → O(L)',
        },
      },
    },
  ],
};

export default spec;
