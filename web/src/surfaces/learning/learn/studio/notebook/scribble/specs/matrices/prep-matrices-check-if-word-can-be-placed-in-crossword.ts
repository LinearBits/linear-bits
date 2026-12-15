import type { ArrayScene, GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: word "cat" on a 4 × 4 board (' ' = empty, drawn blank)
 *   ' ' 'o' ' ' '#'
 *   '#' ' ' '#' ' '
 *   ' ' ' ' ' ' 'a'
 *   '#' '#' ' ' 'c'        → true (column 3, bottom to top: c, a, t)
 *
 * Instrumented trace (pythonSolution, same order as the Go: rows, then columns).
 * Every slot handed to matches():
 *   row0: " o " (len 3) fwd ✗ bwd ✗ · ""
 *   row1: "" · " " · " "
 *   row2: "   a" (len 4 ✗)
 *   row3: "" · "" · " c" (len 2 ✗)
 *   col0: " " · " " · ""
 *   col1: "o  " (len 3) fwd ✗ bwd ✗ · ""
 *   col2: " " · "  " (len 2 ✗)
 *   col3: "" · " ac" (len 3) fwd ✗ (c vs t at i=2) bwd ✓ → return true
 * matches(" ac"): i0 ' ' fwd ✓ bwd ✓ · i1 'a' vs a ✓, vs a ✓ · i2 'c' vs t ✗, vs c ✓
 */

const puzzle = [
  ['', 'o', '', '#'],
  ['#', '', '#', ''],
  ['', '', '', 'a'],
  ['#', '#', '', 'c'],
];

const base: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3'],
  cells: puzzle,
};

const walls = [
  { r: 0, c: 3, tone: 'ink' as const, style: 'fill' as const },
  { r: 1, c: 0, tone: 'ink' as const, style: 'fill' as const },
  { r: 1, c: 2, tone: 'ink' as const, style: 'fill' as const },
  { r: 3, c: 0, c2: 1, tone: 'ink' as const, style: 'fill' as const },
];

const check: Pick<ArrayScene, 'kind' | 'rows'> = {
  kind: 'array',
  rows: [
    { label: 'slot', values: ['', 'a', 'c'] },
    { label: 'forward', values: ['c', 'a', 't'] },
    { label: 'backward', values: ['t', 'a', 'c'] },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-check-if-word-can-be-placed-in-crossword',
  title: 'How the Crossword Word Check works',
  kicker: 'A half-done crossword, a pencil, and the word "cat" looking for a home',
  steps: [
    {
      id: 'story',
      label: 'The crossword',
      title: 'Can "cat" fit on this board?',
      tone: 'teal',
      body: [
        'A crossword has [[teal|empty squares]], [[purple|black # squares]] and some letters already pencilled in. We want to write the word **cat**.',
        'It may go left-to-right, right-to-left, top-to-bottom or bottom-to-top. It may not cross a #, every letter must land on an empty square or the **same** letter, and the word must fill its gap exactly — a # or the board edge right before and right after it.',
      ],
      note: 'The answer is just yes or no: true or false.',
      scene: {
        kind: 'story',
        headline: 'Find a gap that fits the word exactly',
        props: [
          { icon: 'puzzle', label: 'Crossword', sub: '4 × 4 squares', tone: 'teal' },
          { icon: 'letters', label: 'The word', sub: 'c · a · t', tone: 'pink', badge: 'cat' },
          { icon: 'lock', label: '# squares', sub: 'blocked', tone: 'purple', badge: '#' },
        ],
        arrows: [{ from: 1, to: 0, label: 'fits?', tone: 'faint', dashed: true }],
        footer: 'Four directions allowed: → ← ↓ ↑',
      },
    },
    {
      id: 'board',
      label: 'The board',
      title: 'Our board',
      tone: 'blue',
      body: [
        'Blank squares are empty. Two letters are already there: an **o** in the top row, and **a**, **c** down the right side.',
      ],
      note: 'A square is written (row, column), counting from 0.',
      scene: {
        ...base,
        headline: 'Word: cat',
        frames: [
          {
            hint: 'Dark squares are #. The letters o, a, c are already pencilled in.',
            marks: [
              ...walls,
              { r: 0, c: 1, tone: 'orange', style: 'ring' },
              { r: 2, c: 3, r2: 3, tone: 'orange', style: 'ring' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Where to try?',
      title: 'Try every square and direction?',
      tone: 'pink',
      body: [
        'We could start the word at every square in all four directions and check the squares before and after each time. That is a lot of fussy edge checks.',
        'Simpler: cut every row and every column at the # squares (and the edges) into [[green|slots]]. A slot is a gap the word could fill. The word fits only a slot of **exactly** its length.',
      ],
      note: 'Cutting at walls handles the "# or edge before and after" rule for free.',
      scene: {
        kind: 'cards',
        headline: 'Cut the board into slots',
        cards: [
          {
            title: 'Every start',
            lines: ['16 squares × 4 ways', 'check before and after', 'easy to get wrong'],
            value: '64 tries',
            tone: 'orange',
            icon: 'dice',
          },
          {
            title: 'Slots',
            lines: [
              'cut rows and columns at #',
              'keep slots of length 3',
              'check forward + backward',
            ],
            value: 'fits?',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'slots',
      label: 'What is a slot?',
      title: 'A slot runs from wall to wall',
      tone: 'orange',
      body: [
        'Walk along a row. Collect squares until you hit a # or the edge — that run is one slot. Then start a new one.',
        'Row 2 is one slot of [[red|4]] squares: "cat" would leave one square over, and that square is not a #. Too long. Column 1 is a slot of [[green|3]]: the right length, so its letters get checked.',
      ],
      note: 'Slots shorter or longer than the word are thrown away at once.',
      scene: {
        ...base,
        headline: 'Length must be exactly 3',
        frames: [
          {
            hint: 'Row 2 runs from the left edge to the right edge: 4 squares. Too long for cat.',
            marks: [...walls, { r: 2, c: 0, c2: 3, tone: 'red', style: 'ring' }],
            board: [{ label: 'row 2 slot', value: '4 long ✗', tone: 'red' }],
          },
          {
            hint: 'Column 1 runs from the top edge down to the # at (3, 1): 3 squares. Right length!',
            marks: [...walls, { r: 0, c: 1, r2: 2, tone: 'green', style: 'ring' }],
            board: [{ label: 'col 1 slot', value: '3 long ✓', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'letter-check',
      label: 'Forward + backward',
      title: 'Check both ways at once',
      tone: 'purple',
      body: [
        'For a slot of the right length, keep two flags: [[blue|forward]] (cat written in reading order) and [[purple|backward]] (cat written the other way, so the slot spells t a c).',
        'Walk the slot. An empty square is fine for both. A letter must match the word’s letter in that spot, or that flag turns false. Here is the slot down column 3: blank, a, c.',
      ],
      note: 'If either flag is still true at the end, the word fits.',
      scene: {
        ...check,
        headline: 'Slot (1,3)–(3,3) vs cat both ways',
        frames: [
          {
            hint: 'The slot from (1, 3) down to (3, 3): blank, a, c. Both flags start true.',
            board: [
              { label: 'forward', value: 'true', tone: 'blue' },
              { label: 'backward', value: 'true', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 0 is blank: fine for both.',
            marks: [{ row: 0, from: 0, tone: 'green', style: 'ring' }],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'blue' },
              { from: [0, 0], to: [2, 0], tone: 'purple' },
            ],
            board: [
              { label: 'forward', value: 'true', tone: 'blue' },
              { label: 'backward', value: 'true', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 1 is a: the word has a here both ways. Still both true.',
            marks: [
              { row: 0, from: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 1, tone: 'green', style: 'fill' },
              { row: 2, from: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'forward', value: 'true', tone: 'blue' },
              { label: 'backward', value: 'true', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 2 is c. Forward wants t ✗. Backward wants c ✓.',
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
              { row: 2, from: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'forward', value: 'false', tone: 'red' },
              { label: 'backward', value: 'true', tone: 'green' },
            ],
            say: { text: 'backward works: cat fits bottom to top', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'rows',
      label: 'Scan the rows',
      title: 'Row by row: no luck',
      tone: 'green',
      body: [
        'The code checks every row first, slot by slot. Only row 0 has a slot of length 3 — and it has an **o** in the middle, where cat needs an **a** in either direction.',
      ],
      note: 'Empty slots (two walls side by side, or a wall at the edge) have length 0 and fail at once.',
      scene: {
        ...base,
        headline: 'Rows: cut at #, keep length 3',
        frames: [
          {
            hint: 'Row 0: slot (0,0)–(0,2) is 3 long, but o sits where cat needs a. ✗',
            marks: [...walls, { r: 0, c: 0, c2: 2, tone: 'red', style: 'ring' }],
            board: [{ label: 'row 0', value: 'o ≠ a ✗', tone: 'red' }],
          },
          {
            hint: 'Row 1: walls at (1, 0) and (1, 2) leave two slots of 1 square. Too short.',
            marks: [
              ...walls,
              { r: 1, c: 1, tone: 'red', style: 'ring' },
              { r: 1, c: 3, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'row 1', value: '1, 1 long ✗', tone: 'red' }],
          },
          {
            hint: 'Row 2: one slot of 4 squares. Too long.',
            marks: [...walls, { r: 2, c: 0, c2: 3, tone: 'red', style: 'ring' }],
            board: [{ label: 'row 2', value: '4 long ✗', tone: 'red' }],
          },
          {
            hint: 'Row 3: two walls, then a slot of 2 squares. Too short.',
            marks: [...walls, { r: 3, c: 2, c2: 3, tone: 'red', style: 'ring' }],
            board: [{ label: 'row 3', value: '2 long ✗', tone: 'red' }],
            say: { text: 'no row works — try the columns', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'columns',
      label: 'Scan the columns',
      title: 'Column by column',
      tone: 'blue',
      body: [
        'Now the same cutting, top to bottom. Column 1 has the right length but an **o** on top, where cat needs **c** going down or **t** going up.',
        'Column 3 is the winner: blank, a, c fits cat written [[green|bottom to top]].',
      ],
      note: 'The code returns true the moment one slot fits — it never looks further.',
      scene: {
        ...base,
        headline: 'Columns: cut at #, keep length 3',
        frames: [
          {
            hint: 'Column 0: walls at (1, 0) and (3, 0) leave slots of 1 and 1. Too short.',
            marks: [
              ...walls,
              { r: 0, c: 0, tone: 'red', style: 'ring' },
              { r: 2, c: 0, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'col 0', value: '1, 1 long ✗', tone: 'red' }],
          },
          {
            hint: 'Column 1: slot (0,1)–(2,1) is 3 long. Top is o: not c (down), not t (up). ✗',
            marks: [...walls, { r: 0, c: 1, r2: 2, tone: 'red', style: 'ring' }],
            board: [{ label: 'col 1', value: 'o ≠ c, o ≠ t ✗', tone: 'red' }],
          },
          {
            hint: 'Column 2: a slot of 1 above the wall, a slot of 2 below it. ✗',
            marks: [
              ...walls,
              { r: 0, c: 2, tone: 'red', style: 'ring' },
              { r: 2, c: 2, r2: 3, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'col 2', value: '1, 2 long ✗', tone: 'red' }],
          },
          {
            hint: 'Column 3: below the wall, (1,3)–(3,3) is 3 long: blank, a, c. Backward fits!',
            marks: [...walls, { r: 1, c: 3, r2: 3, tone: 'green', style: 'ring' }],
            board: [
              { label: 'col 3', value: 'blank, a, c', tone: 'green' },
              { label: 'backward', value: 'true ✓', tone: 'green' },
            ],
            say: { text: 'found a slot → return true', tone: 'green' },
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
        'Pencil it in: **c** is already at the bottom, **a** above it, and the blank at the top of the slot gets a **t**. Read upwards: c, a, t.',
        'The # at (0, 3) closes the slot on top and the board edge closes it below, so the word fills its gap exactly. The answer is [[green|true]].',
      ],
      note: 'Answer: true. (The function only answers yes or no — it never writes on the board.)',
      scene: {
        ...base,
        headline: 'cat, bottom to top',
        frames: [
          {
            hint: 'The t goes in the empty square (1, 3). Read up from (3, 3): c, a, t.',
            values: [
              ['', 'o', '', '#'],
              ['#', '', '#', 't'],
              ['', '', '', 'a'],
              ['#', '#', '', 'c'],
            ],
            fresh: true,
            marks: [
              ...walls,
              { r: 1, c: 3, r2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, r2: 3, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [3, 3], to: [1, 3], tone: 'green', label: 'read up' }],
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
        'A small helper checks one slot: right length, then forward and backward flags. Two scans build slots: rows first, then columns. A # or the edge (j == n, i == m) ends a slot.',
      ],
      note: 'Letting j run to n (one past the end) treats the board edge just like a #.',
      scene: {
        kind: 'code',
        code: "func placeWordInCrossword(board [][]byte, word string) bool {\n\tm, n, wLen := len(board), len(board[0]), len(word)\n\tmatches := func(seg []byte) bool {\n\t\tif len(seg) != wLen {\n\t\t\treturn false\n\t\t}\n\t\tfwd, bwd := true, true\n\t\tfor i := 0; i < wLen; i++ {\n\t\t\tif seg[i] != ' ' && seg[i] != word[i] {\n\t\t\t\tfwd = false\n\t\t\t}\n\t\t\tif seg[i] != ' ' && seg[i] != word[wLen-1-i] {\n\t\t\t\tbwd = false\n\t\t\t}\n\t\t}\n\t\treturn fwd || bwd\n\t}\n\tfor i := 0; i < m; i++ {\n\t\tvar seg []byte\n\t\tfor j := 0; j <= n; j++ {\n\t\t\tif j < n && board[i][j] != '#' {\n\t\t\t\tseg = append(seg, board[i][j])\n\t\t\t} else {\n\t\t\t\tif matches(seg) {\n\t\t\t\t\treturn true\n\t\t\t\t}\n\t\t\t\tseg = nil\n\t\t\t}\n\t\t}\n\t}\n\tfor j := 0; j < n; j++ {\n\t\tvar seg []byte\n\t\tfor i := 0; i <= m; i++ {\n\t\t\tif i < m && board[i][j] != '#' {\n\t\t\t\tseg = append(seg, board[i][j])\n\t\t\t} else {\n\t\t\t\tif matches(seg) {\n\t\t\t\t\treturn true\n\t\t\t\t}\n\t\t\t\tseg = nil\n\t\t\t}\n\t\t}\n\t}\n\treturn false\n}\n",
        notes: [
          {
            match: 'm, n, wLen :=',
            note: 'board size and word length',
            tone: 'teal',
            role: 'setup',
            why: 'The scans need the board edges (m, n) to close slots, and every slot is compared against the word length 3.',
          },
          {
            match: 'matches := func',
            note: 'helper: does the word fit this slot?',
            tone: 'green',
            role: 'setup',
            why: 'Rows and columns ask the same question of every slot, so the check lives in one helper.',
          },
          {
            match: 'if len(seg) != wLen',
            note: 'slot is not exactly 3 long?',
            tone: 'red',
            role: 'guard',
            why: 'The word must fill its gap exactly — row 2 is 4 long, so "cat" would leave a square that is not a #.',
          },
          {
            match: 'return false',
            note: 'wrong length: cannot fill the gap',
            tone: 'red',
            role: 'result',
            why: 'A wrong-length slot is rejected before any letter is looked at.',
          },
          {
            match: 'fwd, bwd := true, true',
            note: 'two flags: forward and backward',
            tone: 'purple',
            role: 'setup',
            why: 'Checking both directions in one walk saves a second pass; each flag stays true until a letter clashes.',
          },
          {
            match: 'for i := 0; i < wLen',
            note: 'walk the slot square by square',
            tone: 'orange',
            role: 'loop',
            why: 'Every square of the slot must agree with the word, so each one is checked once.',
          },
          {
            match: 'seg[i] != word[i]',
            note: 'letter clashes going forward',
            tone: 'blue',
            role: 'compare',
            why: 'Forward means square i must hold word[i] or be empty — the **a** in " ac" matches, the **c** does not match t.',
          },
          {
            match: 'fwd = false',
            note: 'forward is ruled out',
            tone: 'blue',
            role: 'update',
            why: 'One clash is enough to kill a direction; the other flag can still survive.',
          },
          {
            match: 'seg[i] != word[wLen-1-i]',
            note: 'letter clashes going backward',
            tone: 'purple',
            role: 'compare',
            why: 'Backward reads the word from its end, so square i must hold word[2−i]: blank, a, c matches t, a, c.',
          },
          {
            match: 'bwd = false',
            note: 'backward is ruled out',
            tone: 'purple',
            role: 'update',
            why: 'A clash only kills this direction; " ac" never clashes backward, so bwd stays true.',
          },
          {
            match: 'return fwd || bwd',
            note: 'either way works → it fits',
            tone: 'green',
            role: 'result',
            why: 'The word may be written either way, so one surviving flag is enough for column 3.',
          },
          {
            match: 'for i := 0; i < m',
            note: 'scan the rows first',
            tone: 'orange',
            role: 'loop',
            why: 'Every row is cut into slots; the code tries rows before columns.',
          },
          {
            match: 'var seg []byte',
            note: 'an empty slot for this row',
            tone: 'teal',
            role: 'setup',
            why: 'Each row starts a fresh slot so letters never leak in from the row above.',
          },
          {
            match: 'for j := 0; j <= n',
            note: 'walk one past the end',
            tone: 'orange',
            role: 'loop',
            why: 'Going to j == n gives the board edge a turn, so the last slot of a row gets tested too.',
          },
          {
            match: "if j < n && board[i][j] != '#'",
            note: 'not a wall: grow the slot',
            tone: 'teal',
            role: 'branch',
            why: 'A square that is on the board and not a # belongs to the current gap.',
          },
          {
            match: 'seg = append(seg, board[i][j])',
            note: 'add this square to the slot',
            tone: 'teal',
            role: 'push',
            why: "The slot remembers the squares' letters (or blanks) so matches can check them.",
          },
          {
            match: 'if matches(seg)',
            note: 'wall or edge: test the slot',
            tone: 'green',
            role: 'recurse',
            why: 'A # or the edge closes the gap, so the finished slot is handed to the helper.',
          },
          {
            match: 'return true',
            note: 'it fits: stop right away',
            tone: 'green',
            role: 'result',
            why: 'One home is enough — no need to look at the rest of the board.',
          },
          {
            match: 'seg = nil',
            note: 'start a fresh slot',
            tone: 'teal',
            role: 'store',
            why: 'The wall ends this gap; the next squares belong to a new slot.',
          },
          {
            match: 'for j := 0; j < n',
            note: 'then the columns, top to bottom',
            tone: 'orange',
            role: 'loop',
            why: 'Words can run down or up too, so every column is cut into slots the same way.',
          },
          {
            match: 'var seg []byte',
            note: 'an empty slot for this column',
            tone: 'teal',
            role: 'setup',
            why: 'Each column starts its own fresh slot.',
          },
          {
            match: 'for i := 0; i <= m',
            note: 'walk down, one past the bottom',
            tone: 'orange',
            role: 'loop',
            why: 'Going to i == m lets the bottom edge close column 3\'s slot " ac".',
          },
          {
            match: "if i < m && board[i][j] != '#'",
            note: 'not a wall: grow the slot',
            tone: 'teal',
            role: 'branch',
            why: 'Same rule as the rows: on the board and not a # means part of the gap.',
          },
          {
            match: 'seg = append(seg, board[i][j])',
            note: 'add this square to the slot',
            tone: 'teal',
            role: 'push',
            why: 'Collects blank, a, c down column 3 below the # at (0, 3).',
          },
          {
            match: 'if matches(seg)',
            note: 'wall or edge: test the slot',
            tone: 'green',
            role: 'recurse',
            why: 'At the bottom edge column 3\'s slot " ac" is tested — and fits backward.',
          },
          {
            match: 'return true',
            note: 'cat fits bottom to top',
            tone: 'green',
            role: 'result',
            why: 'Column 3 reads c, a, t upward, so the answer is [[green|true]].',
          },
          {
            match: 'seg = nil',
            note: 'start a fresh slot',
            tone: 'teal',
            role: 'store',
            why: 'A # ends the gap; the next squares start a new slot.',
          },
          {
            match: 'return false',
            note: 'no slot fits anywhere',
            tone: 'red',
            role: 'result',
            why: 'Every row and column slot was tried and none worked.',
          },
        ],
        cost: {
          time: 'each square joins one row slot, one column slot → O(m × n)',
          space: 'one slot at a time → O(max(m, n))',
        },
      },
    },
  ],
};

export default spec;
