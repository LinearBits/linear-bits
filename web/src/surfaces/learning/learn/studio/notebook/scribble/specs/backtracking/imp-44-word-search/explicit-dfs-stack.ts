import type { GridFrame, GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: board
 *   A B C E
 *   S F C S
 *   A D E E   word "ABCCED" → true.
 * Instrumented trace of variants/explicit-dfs-stack.go (sides tried down, up, right, left;
 * a card = square, idx, next side; "A→" below = card for A, right is its next side):
 *   start (0,0) A: tick, push A↓
 *   A: ↓ (1,0) S ✗, ↑ off, → (0,1) B ✓ push        stack A← B↓
 *   B: ↓ (1,1) F ✗, ↑ off, → (0,2) C ✓ push        stack A← B← C↓
 *   C: ↓ (1,2) C ✓ push                           stack A← B← C↑ C↓
 *   C: ↓ (2,2) E ✓ push                           stack A← B← C↑ C↑ E↓
 *   E: ↓ off, ↑ (1,2) ticked ✗, → (2,3) E ✗, ← (2,1) D ✓ push   stack … E D↓
 *   top D has idx 5 = len(word) − 1 → return true (13 loop turns, no pops).
 * Second word on the same page, "ABCB" → false, chosen to show pops (ABCCED never pops):
 *   A, B, C pushed as above; C: ↓ C ✗, ↑ off, → E ✗, ← (0,1) ticked ✗ → pop C, untick
 *   B: ← (0,0) ticked ✗ → pop B, untick; A: ← off → pop A, untick. Stack empty.
 *   Scan skips 7 squares; (2,0) A: tick, push; ↓ off, ↑ S ✗, → D ✗, ← off → pop, untick.
 *   No more A: return false (20 loop turns).
 */

const page = [
  ['A', 'B', 'C', 'E'],
  ['S', 'F', 'C', 'S'],
  ['A', 'D', 'E', 'E'],
];

/** The page on the left, the visited grid on the right (✓ = ticked). */
const view = (...ticked: [number, number][]) =>
  page.map((row, r) => [
    ...row,
    ...row.map((_, c) => (ticked.some(([y, x]) => y === r && x === c) ? '✓' : '')),
  ]);

const sheet: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'gaps'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '3', '0', '1', '2', '3'],
  gaps: { cols: [3] },
};

type Chip = NonNullable<GridFrame['board']>[number];
const top = (value: string): Chip => ({ label: 'top card', value, tone: 'purple' });
const need = (letter: string): Chip => ({ label: 'need', value: letter, tone: 'orange' });
const stack = (...items: string[]) => ({ label: 'stack', items });

const A: [number, number] = [0, 0];
const B: [number, number] = [0, 1];
const C1: [number, number] = [0, 2];
const C2: [number, number] = [1, 2];
const E: [number, number] = [2, 2];
const D: [number, number] = [2, 1];

const spec: ScribbleSpec = {
  itemId: 'imp-44-word-search',
  solution: {
    approachId: 'explicit-dfs-stack',
    label: 'Explicit DFS stack',
    file: 'variants/explicit-dfs-stack.go',
  },
  title: 'Word Search with a stack of cards',
  kicker: 'A letter puzzle, a pile of index cards, and a second grid of ticks',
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
        footer: 'This time a pile of cards remembers the path.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Calls and #, or cards and ticks?',
      tone: 'pink',
      body: [
        'The main way calls itself once per letter and writes # on the page while a square is in use.',
        'This way is different: no calls inside calls. One loop keeps its own [[purple|stack of cards]], one card per matched letter, and a separate [[green|visited]] grid of ticks, so the page is never written on.',
        'It tries squares in the same order as the main way. The catch: each start gets a brand-new visited grid, so it needs more memory and a little more work.',
      ],
      note: 'The stack of cards does the job the computer’s own call stack did in the main way.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to remember the path',
        cards: [
          {
            title: 'Write # on it',
            lines: ['calls inside calls', '# on the page itself', 'put the letter back'],
            value: 'O(L)',
            tone: 'blue',
            icon: 'key',
          },
          {
            title: 'A stack of cards',
            lines: [
              'one loop, no calls inside',
              'a card per matched letter',
              'ticks on a second grid',
            ],
            value: 'O(R·C+L)',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Same search order. The big print is the memory each needs.',
      },
    },
    {
      id: 'the-card',
      label: 'One card',
      title: 'What is on a card?',
      tone: 'purple',
      body: [
        'A card remembers three things: its **square**, which **letter** of the word that square matched (idx), and the [[orange|next side]] to try.',
        'Sides are always tried in the same order: ↓ down, ↑ up, → right, ← left. The top card is where the finger stands now; the cards under it are the path that led there.',
      ],
      note: 'In the stack, **A↓** means: the card for A, try down next. A card with no arrow has tried all four sides.',
      scene: {
        ...sheet,
        headline: 'The page, and the visited grid beside it',
        cells: view(),
        frames: [
          {
            hint: 'The A at (0, 0) matches the first letter. Tick it and push its card: idx 0, next ↓.',
            values: view(A),
            marks: [{ r: 0, c: 0, tone: 'green', style: 'ring' }],
            strip: stack('A↓'),
            board: [top('(0,0) A, idx 0'), { label: 'next side', value: '↓ down', tone: 'orange' }],
          },
          {
            hint: 'Its sides in try order: ↓ is 1st, ↑ 2nd, → 3rd, ← 4th. Up and left are off the page.',
            marks: [{ r: 0, c: 0, tone: 'green', style: 'ring' }],
            arrows: [
              { from: [0, 0], to: [1, 0], tone: 'orange', label: '↓ 1st' },
              { from: [0, 0], to: [0, 1], tone: 'orange', label: '→ 3rd' },
            ],
            strip: stack('A↓'),
            board: [top('(0,0) A, idx 0'), { label: 'next side', value: '↓ down', tone: 'orange' }],
            say: { text: 'the ticks live in their own grid, not on the page', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'three-moves',
      label: 'One turn',
      title: 'Each turn, three questions',
      tone: 'orange',
      body: [
        'The loop never calls itself. Each turn it looks only at the [[purple|top card]] and asks, in order:',
        'Is its letter the last letter of the word? Has it tried all four sides? If neither, try its [[orange|next side]]: a square that fits gets ticked and a new card on top.',
      ],
      note: 'A side that does not fit just moves the card on. Nothing is pushed.',
      scene: {
        kind: 'cards',
        headline: 'Look at the top card, then do one thing',
        cards: [
          {
            title: 'Word done?',
            lines: ['top idx = last', 'return true'],
            tone: 'green',
            icon: 'trophy',
          },
          {
            title: 'Sides used?',
            lines: ['all 4 tried', 'untick, pop'],
            tone: 'red',
            icon: 'box',
          },
          {
            title: 'Next side',
            lines: ['fits? tick it', 'push a new card'],
            tone: 'orange',
            icon: 'stairs',
          },
        ],
        footer: 'Repeat until the stack is empty, then try the next start.',
      },
    },
    {
      id: 'walk',
      label: 'Spell it out',
      title: 'Follow ABCCED with the cards',
      tone: 'green',
      body: [
        'Left: the page. Right: the [[green|visited]] grid. Each frame is a few turns of the loop: the top card tries sides until one fits, and a new card goes on top.',
        'Watch the arrow on each card move on as its sides get used.',
      ],
      note: 'On this word no card is ever popped: every square that fits leads on to the end.',
      scene: {
        ...sheet,
        headline: 'Spelling A B C C E D',
        cells: view(),
        frames: [
          {
            hint: 'The scan starts at (0, 0): A, the first letter ✓ Tick it, push its card.',
            values: view(A),
            marks: [{ r: 0, c: 0, tone: 'green', style: 'ring' }],
            strip: stack('A↓'),
            board: [top('(0,0) A, idx 0'), need('B')],
          },
          {
            hint: 'A tries ↓: S, not B ✗. Then ↑: off the page ✗. Its card moves on to →.',
            marks: [{ r: 1, c: 0, tone: 'red', style: 'cross' }],
            arrows: [{ from: [0, 0], to: [1, 0], tone: 'red', label: '↓' }],
            path: { cells: [A], tone: 'purple' },
            strip: stack('A→'),
            board: [top('(0,0) A, idx 0'), need('B')],
          },
          {
            hint: 'A tries →: B ✓ Tick (0, 1) and push B’s card on top.',
            values: view(A, B),
            marks: [{ r: 0, c: 1, tone: 'green', style: 'ring' }],
            arrows: [{ from: [0, 0], to: [0, 1], tone: 'green', label: '→' }],
            path: { cells: [A, B], tone: 'purple' },
            strip: stack('A←', 'B↓'),
            board: [top('(0,1) B, idx 1'), need('C')],
          },
          {
            hint: 'B tries ↓ F ✗ and ↑ off ✗, then → C ✓ Tick (0, 2), push C.',
            values: view(A, B, C1),
            marks: [
              { r: 1, c: 1, tone: 'red', style: 'cross' },
              { r: 0, c: 2, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [0, 1], to: [0, 2], tone: 'green', label: '→' }],
            path: { cells: [A, B, C1], tone: 'purple' },
            strip: stack('A←', 'B←', 'C↓'),
            board: [top('(0,2) C, idx 2'), need('C')],
          },
          {
            hint: 'C tries ↓: (1, 2) is the second C ✓ at the first try. Tick it, push.',
            values: view(A, B, C1, C2),
            marks: [{ r: 1, c: 2, tone: 'green', style: 'ring' }],
            arrows: [{ from: [0, 2], to: [1, 2], tone: 'green', label: '↓' }],
            path: { cells: [A, B, C1, C2], tone: 'purple' },
            strip: stack('A←', 'B←', 'C↑', 'C↓'),
            board: [top('(1,2) C, idx 3'), need('E')],
          },
          {
            hint: 'That C tries ↓: (2, 2) is E ✓ Tick it, push E.',
            values: view(A, B, C1, C2, E),
            marks: [{ r: 2, c: 2, tone: 'green', style: 'ring' }],
            arrows: [{ from: [1, 2], to: [2, 2], tone: 'green', label: '↓' }],
            path: { cells: [A, B, C1, C2, E], tone: 'purple' },
            strip: stack('A←', 'B←', 'C↑', 'C↑', 'E↓'),
            board: [top('(2,2) E, idx 4'), need('D')],
          },
          {
            hint: 'E tries ↓: off ✗. ↑: (1, 2) is ticked ✗. →: E, not D ✗.',
            marks: [
              { r: 1, c: 2, tone: 'purple', style: 'ring' },
              { r: 1, c: 6, tone: 'purple', style: 'ring' },
              { r: 2, c: 3, tone: 'red', style: 'cross' },
            ],
            arrows: [
              { from: [2, 2], to: [1, 2], tone: 'purple', label: '↑ ticked' },
              { from: [2, 2], to: [2, 3], tone: 'red', label: '→' },
            ],
            path: { cells: [A, B, C1, C2, E], tone: 'purple' },
            strip: stack('A←', 'B←', 'C↑', 'C↑', 'E←'),
            board: [top('(2,2) E, idx 4'), need('D')],
          },
          {
            hint: 'E tries ←, its last side: D ✓ Tick (2, 1), push D. E has no sides left.',
            values: view(A, B, C1, C2, E, D),
            marks: [{ r: 2, c: 1, tone: 'green', style: 'ring' }],
            arrows: [{ from: [2, 2], to: [2, 1], tone: 'green', label: '←' }],
            path: { cells: [A, B, C1, C2, E, D], tone: 'purple' },
            strip: stack('A←', 'B←', 'C↑', 'C↑', 'E', 'D↓'),
            board: [top('(2,1) D, idx 5'), need('nothing')],
          },
          {
            hint: 'Next turn: the top card’s idx is 5, the last letter of ABCCED. Return true!',
            path: { cells: [A, B, C1, C2, E, D], tone: 'green' },
            strip: stack('A←', 'B←', 'C↑', 'C↑', 'E', 'D↓'),
            board: [top('(2,1) D, idx 5'), { label: 'returns', value: 'true', tone: 'green' }],
            say: { text: 'six cards, six letters: ABCCED', tone: 'green' },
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
        'The code returns the moment the D card is on top. The cards and the visited grid are simply dropped, and the page was never written on.',
      ],
      note: 'The other 11 starting squares are never tried: the very first start worked.',
      scene: {
        ...sheet,
        headline: 'The word’s path, and its ticks',
        cells: view(A, B, C1, C2, E, D),
        frames: [
          {
            hint: 'A → B → C → C → E → D, every square used once.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 2, r2: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 1, tone: 'green', style: 'fill' },
            ],
            path: { cells: [A, B, C1, C2, E, D], tone: 'green' },
            board: [{ label: 'answer', value: 'true', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'dead-end',
      label: 'A dead end',
      title: 'When a card runs out of sides',
      tone: 'red',
      body: [
        'ABCCED never needed a pop. To see one, ask the same page for [[orange|ABCB]]. After A, B, C, the next B would have to be a square already used.',
        'A card with no sides left is popped, and its square is [[green|unticked]], so a different path could still use it later.',
      ],
      note: 'Each new start gets a fresh visited grid, so nothing from one start leaks into the next.',
      scene: {
        ...sheet,
        headline: 'Same page, word ABCB',
        cells: view(A, B, C1),
        frames: [
          {
            hint: 'Just like before: A, B and C are ticked and their cards pushed.',
            path: { cells: [A, B, C1], tone: 'purple' },
            strip: stack('A←', 'B←', 'C↓'),
            board: [top('(0,2) C, idx 2'), need('B')],
          },
          {
            hint: 'C tries ↓ C ✗, ↑ off ✗, → E ✗, ← (0, 1): a B, but ticked ✗. No sides left.',
            marks: [
              { r: 1, c: 2, tone: 'red', style: 'cross' },
              { r: 0, c: 3, tone: 'red', style: 'cross' },
              { r: 0, c: 1, tone: 'purple', style: 'ring' },
              { r: 0, c: 5, tone: 'purple', style: 'ring' },
            ],
            path: { cells: [A, B, C1], tone: 'purple' },
            strip: stack('A←', 'B←', 'C'),
            board: [top('(0,2) C, idx 2'), need('B')],
          },
          {
            hint: 'C’s card is used up: pop it and untick (0, 2).',
            values: view(A, B),
            marks: [{ r: 0, c: 2, tone: 'red', style: 'cross' }],
            path: { cells: [A, B], tone: 'purple' },
            strip: stack('A←', 'B←'),
            board: [top('(0,1) B, idx 1'), need('C')],
            say: { text: 'pop = take the card off, untick its square', tone: 'red' },
          },
          {
            hint: 'B tries ←: (0, 0) is ticked ✗. B is used up too: pop it, untick (0, 1).',
            values: view(A),
            marks: [{ r: 0, c: 1, tone: 'red', style: 'cross' }],
            path: { cells: [A], tone: 'purple' },
            strip: stack('A←'),
            board: [top('(0,0) A, idx 0'), need('B')],
          },
          {
            hint: 'A tries ←: off the page ✗. Pop A, untick (0, 0). The stack is empty.',
            values: view(),
            marks: [{ r: 0, c: 0, tone: 'red', style: 'cross' }],
            strip: stack(),
            board: [{ label: 'start (0,0)', value: 'failed', tone: 'red' }],
          },
          {
            hint: 'The scan skips 7 squares to the A at (2, 0). Tick, push: ↓ off, ↑ S ✗, → D ✗, ← off.',
            values: view([2, 0]),
            marks: [
              { r: 2, c: 0, tone: 'green', style: 'ring' },
              { r: 1, c: 0, tone: 'red', style: 'cross' },
              { r: 2, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: stack('A'),
            board: [top('(2,0) A, idx 0'), need('B')],
          },
          {
            hint: 'Pop it and untick. No A is left on the page, so the scan ends: false.',
            values: view(),
            marks: [{ r: 2, c: 0, tone: 'red', style: 'cross' }],
            strip: stack(),
            board: [{ label: 'returns', value: 'false', tone: 'red' }],
            say: { text: 'every card popped, every tick rubbed out', tone: 'red' },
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
        'wordSearchFrame is one card. exist tries each square that holds the first letter, gives it a fresh visited grid and a stack with one card, and runs the loop: done? used up? else the next side.',
      ],
      note: 'top is a pointer into the stack, so top.nextDirection++ changes the card itself.',
      scene: {
        kind: 'code',
        code: 'type wordSearchFrame struct {\n\trow           int\n\tcolumn        int\n\tindex         int\n\tnextDirection int\n}\n\nfunc exist(board [][]byte, word string) bool {\n\tif len(word) == 0 {\n\t\treturn true\n\t}\n\tif len(board) == 0 || len(board[0]) == 0 {\n\t\treturn false\n\t}\n\trows, columns := len(board), len(board[0])\n\tdirections := [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}}\n\tfor row := 0; row < rows; row++ {\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tif board[row][column] != word[0] {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tvisited := make([][]bool, rows)\n\t\t\tfor index := range visited {\n\t\t\t\tvisited[index] = make([]bool, columns)\n\t\t\t}\n\t\t\tvisited[row][column] = true\n\t\t\tstack := []wordSearchFrame{{row: row, column: column}}\n\t\t\tfor len(stack) > 0 {\n\t\t\t\ttop := &stack[len(stack)-1]\n\t\t\t\tif top.index == len(word)-1 {\n\t\t\t\t\treturn true\n\t\t\t\t}\n\t\t\t\tif top.nextDirection == len(directions) {\n\t\t\t\t\tvisited[top.row][top.column] = false\n\t\t\t\t\tstack = stack[:len(stack)-1]\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tdirection := directions[top.nextDirection]\n\t\t\t\ttop.nextDirection++\n\t\t\t\tnextRow := top.row + direction[0]\n\t\t\t\tnextColumn := top.column + direction[1]\n\t\t\t\tif nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tif visited[nextRow][nextColumn] || board[nextRow][nextColumn] != word[top.index+1] {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tvisited[nextRow][nextColumn] = true\n\t\t\t\tstack = append(stack, wordSearchFrame{\n\t\t\t\t\trow: nextRow, column: nextColumn, index: top.index + 1,\n\t\t\t\t})\n\t\t\t}\n\t\t}\n\t}\n\treturn false\n}\n',
        notes: [
          {
            match: 'type wordSearchFrame struct',
            note: 'one card on the stack',
            tone: 'purple',
            role: 'setup',
            why: 'Each card stores what a recursive call would keep: its square, its letter and its next side.',
          },
          {
            match: 'index         int',
            note: 'which letter of the word it matched',
            tone: 'purple',
            role: 'setup',
            why: 'A card at index 5 matched the sixth letter, D, the last of ABCCED.',
          },
          {
            match: 'nextDirection int',
            note: 'next side: 0 to 3, then 4 = all tried',
            tone: 'orange',
            role: 'setup',
            why: 'Recursion would remember the side for free; a card has to write it down.',
          },
          {
            match: 'if len(word) == 0',
            note: 'an empty word is always there',
            tone: 'green',
            role: 'guard',
            why: 'Nothing to find, so the answer is already yes.',
          },
          {
            match: 'return true',
            note: 'yes, right away',
            tone: 'green',
            role: 'result',
            why: '"ABCCED" is not empty, so this is skipped; an empty word needs no square at all.',
          },
          {
            match: 'if len(board) == 0 || len(board[0]) == 0',
            note: 'no squares on the page?',
            tone: 'red',
            role: 'guard',
            why: 'board[0] would crash on an empty board, so check first.',
          },
          {
            match: 'return false',
            note: 'an empty page holds no word',
            tone: 'red',
            role: 'result',
            why: 'No squares means no word can be spelled.',
          },
          {
            match: 'rows, columns := len(board), len(board[0])',
            note: 'the page size: 3 × 4',
            tone: 'blue',
            role: 'setup',
            why: 'Used to tell when a step falls off the page.',
          },
          {
            match: 'directions := [][2]int',
            note: 'down, up, right, left',
            tone: 'orange',
            role: 'setup',
            why: 'The order the card tries its sides in: 0 is down, 3 is left.',
          },
          {
            match: 'for row := 0; row < rows',
            note: 'every row…',
            tone: 'blue',
            role: 'loop',
            why: 'Any square could be where the word starts.',
          },
          {
            match: 'for column := 0; column < columns',
            note: '…every square in it',
            tone: 'blue',
            role: 'loop',
            why: 'So every square gets a turn as the start.',
          },
          {
            match: 'if board[row][column] != word[0]',
            note: 'only squares with the first letter',
            tone: 'blue',
            role: 'guard',
            why: 'Only an A can start ABCCED.',
          },
          {
            match: 'continue',
            note: 'not an A: next square',
            tone: 'blue',
            role: 'guard',
            why: 'Skip squares that can’t start the word.',
          },
          {
            match: 'visited := make([][]bool, rows)',
            note: 'a fresh visited grid per start',
            tone: 'green',
            role: 'setup',
            why: 'A tick stops one path from using a square twice; each start begins with no ticks.',
          },
          {
            match: 'for index := range visited',
            note: 'one row of ticks…',
            tone: 'green',
            role: 'loop',
            why: 'The tick grid has the same shape as the page.',
          },
          {
            match: 'visited[index] = make([]bool, columns)',
            note: '…per page row',
            tone: 'green',
            role: 'setup',
            why: 'All false: nothing is ticked yet.',
          },
          {
            match: 'visited[row][column] = true',
            note: 'tick the start square',
            tone: 'green',
            role: 'store',
            why: 'The A is now part of the path.',
          },
          {
            match: 'stack := []wordSearchFrame',
            note: 'one card for the start square',
            tone: 'purple',
            role: 'push',
            why: 'The slice holds the path in place of the call stack: one card per matched letter, pushed and popped like calls.',
          },
          {
            match: 'for len(stack) > 0',
            note: 'while there are cards',
            tone: 'purple',
            role: 'loop',
            why: 'An empty stack means every path from this start failed.',
          },
          {
            match: 'top := &stack[len(stack)-1]',
            note: 'look at the top card',
            tone: 'purple',
            role: 'lookup',
            why: 'A pointer, so changing top.nextDirection changes the real card on the stack.',
          },
          {
            match: 'top.index == len(word)-1',
            note: 'last letter matched: found!',
            tone: 'green',
            role: 'guard',
            why: 'D matched the last letter, so the whole word is on the path.',
          },
          {
            match: 'return true',
            note: 'ABCCED is on the page',
            tone: 'green',
            role: 'result',
            why: 'The top card matched D, word[5], so the stack holds the whole path and the answer is true.',
          },
          {
            match: 'top.nextDirection == len(directions)',
            note: 'all four sides tried?',
            tone: 'red',
            role: 'compare',
            why: 'nextDirection = 4: every side of this square has been tried.',
          },
          {
            match: 'visited[top.row][top.column] = false',
            note: 'untick its square…',
            tone: 'red',
            role: 'store',
            why: 'This square leaves the path, so another path may use it.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: '…and pop the card',
            tone: 'red',
            role: 'pop',
            why: 'Popping the card is what returning from a call would do.',
          },
          {
            match: 'continue',
            note: 'back to the card below',
            tone: 'red',
            role: 'guard',
            why: 'The card below carries on from its own next side.',
          },
          {
            match: 'direction := directions[top.nextDirection]',
            note: 'the side to try now',
            tone: 'orange',
            role: 'lookup',
            why: 'Down for a new card, then up, right, left.',
          },
          {
            match: 'top.nextDirection++',
            note: 'move the card on to the next side',
            tone: 'orange',
            role: 'update',
            why: 'Moving on before stepping means a popped child never repeats this side.',
          },
          {
            match: 'nextRow := top.row + direction[0]',
            note: 'the square on that side…',
            tone: 'orange',
            role: 'move',
            why: 'Adds the step to the card’s row.',
          },
          {
            match: 'nextColumn := top.column + direction[1]',
            note: '…and its column',
            tone: 'orange',
            role: 'move',
            why: 'Adds the step to the card’s column.',
          },
          {
            match: 'nextRow < 0 ||',
            note: 'off the page: skip',
            tone: 'red',
            role: 'guard',
            why: 'A step off the edge, like up from row 0, finds nothing.',
          },
          {
            match: 'continue',
            note: 'try the next side',
            tone: 'red',
            role: 'guard',
            why: 'This side is no good; the card stays for its next side.',
          },
          {
            match: 'visited[nextRow][nextColumn] ||',
            note: 'ticked or wrong letter: skip',
            tone: 'red',
            role: 'guard',
            why: 'A ticked square is already on the path, and a wrong letter can’t continue the word.',
          },
          {
            match: 'continue',
            note: 'no good: next side',
            tone: 'red',
            role: 'guard',
            why: 'From B, down is F, not C, so try another side.',
          },
          {
            match: 'visited[nextRow][nextColumn] = true',
            note: 'it fits: tick it…',
            tone: 'green',
            role: 'store',
            why: 'Ticked before the card goes on, so no path can step back onto it.',
          },
          {
            match: 'stack = append(stack',
            note: '…and push its card',
            tone: 'green',
            role: 'push',
            why: 'The new card starts at side 0 for the next letter.',
          },
          {
            match: 'row: nextRow, column: nextColumn, index: top.index + 1',
            note: 'its square, one letter further',
            tone: 'green',
            role: 'store',
            why: 'The second C, at (1, 2), is word[3], so its card says index 3.',
          },
          {
            match: 'return false',
            note: 'no start spelled the word',
            tone: 'red',
            role: 'result',
            why: 'Every start ran out of cards, so the word isn’t on the page.',
          },
        ],
        cost: {
          time: 'up to 4 sides per letter, from every start: O(R·C·4^L)',
          space: 'a visited grid of R·C, plus ≤ L cards: O(R·C + L)',
        },
      },
    },
  ],
};

export default spec;
