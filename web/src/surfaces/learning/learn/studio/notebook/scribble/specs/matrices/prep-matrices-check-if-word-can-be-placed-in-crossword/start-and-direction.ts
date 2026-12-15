import type { GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the reference board, word "cat" (' ' = empty, drawn blank)
 *   ' ' 'o' ' ' '#'
 *   '#' ' ' '#' ' '
 *   ' ' ' ' ' ' 'a'
 *   '#' '#' ' ' 'c'        → true
 * Trace of the start-and-direction tries (instrumented Go; each open square tries
 * across, across reversed, down, down reversed):
 *   (0,0): across: edge before, # after, then o ≠ a (both spellings); down: # at (1,0) clashes.
 *   (0,1): across: (0,0) before is open; down: o ≠ c / o ≠ t.
 *   (0,2): across: end (0,4) off board; down: after (3,2) is open.
 *   (0,3), (1,0) walls skipped. (1,1): across: # at (1,2) clashes; down: o before.
 *   (1,2) wall. (1,3): across off board; down c-a-t: c ≠ t at (3,3); down t-a-c fits → true.
 *   20 tries in all.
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

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-check-if-word-can-be-placed-in-crossword',
  solution: {
    approachId: 'start-and-direction',
    label: 'Start-and-direction placement',
    file: 'variants/start-and-direction.go',
  },
  title: 'Crossword check from every start',
  kicker: 'Put the pencil on each open square, point it four ways, and test the fit',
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
        footer: 'This time: try every open square as the first letter.',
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
      id: 'another-way',
      label: 'Another way',
      title: 'Cut into slots, or try every start?',
      tone: 'pink',
      body: [
        'The main way cuts every row and column at the # squares into **slots**, keeps only slots exactly 3 long, and checks each one forward and backward.',
        'This way skips the cutting. It puts the word’s first letter on [[orange|every open square]], points it across and down, and checks that spot directly: on the board, closed at both ends, letters agree.',
      ],
      note: 'Simpler to write, but one square gets re-read by many different starts: that is the extra W.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find a home for cat',
        cards: [
          {
            title: 'Slots',
            lines: ['cut rows, columns at #', 'keep slots 3 long', 'the main way'],
            value: 'O(R·C)',
            tone: 'blue',
            icon: 'puzzle',
          },
          {
            title: 'Every start',
            lines: ['each open square', 'across and down, 2 spellings', 'check ends + letters'],
            value: 'O(R·C·W)',
            tone: 'green',
            icon: 'dice',
            wins: true,
          },
        ],
        footer: 'Here we follow the every-start tries.',
      },
    },
    {
      id: 'key-idea',
      label: 'One try',
      title: 'One try = three checks',
      tone: 'purple',
      body: [
        'A try is a start square and a direction. It passes three checks: the last letter lands [[green|on the board]]; the squares just before and after are a **#** or the edge; every letter lands on a blank or the same letter.',
        'Reading **backwards** uses the same squares with the word spelled t-a-c. So across, across reversed, down and down reversed cover all four directions.',
      ],
      note: 'A # inside the word fails the letter check: # is not blank and not a letter of cat.',
      scene: {
        ...base,
        headline: 'Try: start (0, 0), going across',
        frames: [
          {
            hint: 'Start at (0, 0), going across: cat needs (0, 0), (0, 1) and (0, 2).',
            marks: [...walls, { r: 0, c: 0, c2: 2, tone: 'blue', style: 'ring' }],
            arrows: [{ from: [0, 0], to: [0, 2], tone: 'blue', label: 'c a t' }],
            board: [{ label: 'try', value: '(0, 0) across', tone: 'blue' }],
          },
          {
            hint: 'Check 1: the last letter lands on (0, 2), still on the board.',
            marks: [
              ...walls,
              { r: 0, c: 0, c2: 2, tone: 'blue', style: 'ring' },
              { r: 0, c: 2, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'end', value: '(0, 2) on board ✓', tone: 'green' }],
          },
          {
            hint: 'Check 2: before (0, 0) is the board edge; after (0, 2) comes the # at (0, 3).',
            marks: [
              ...walls,
              { r: 0, c: 0, c2: 2, tone: 'blue', style: 'ring' },
              { r: 0, c: 3, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'end', value: '(0, 2) on board ✓', tone: 'green' },
              { label: 'before', value: 'edge ✓', tone: 'green' },
              { label: 'after', value: '# ✓', tone: 'green' },
            ],
          },
          {
            hint: 'Check 3: (0, 0) is blank, fine. But o sits at (0, 1), where cat needs a.',
            marks: [
              ...walls,
              { r: 0, c: 0, tone: 'green', style: 'fill' },
              { r: 0, c: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'end', value: '(0, 2) on board ✓', tone: 'green' },
              { label: 'ends', value: 'closed ✓', tone: 'green' },
              { label: 'letters', value: 'o ≠ a ✗', tone: 'red' },
            ],
            say: { text: 'one clash and the try fails', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Every start',
      title: 'Square by square until one fits',
      tone: 'green',
      body: [
        'The scan goes row by row. A # square is skipped: no word starts on a wall. Each open square gets up to four tries, and the first try that passes ends the search.',
        'Watch which check stops each try: an [[red|open square]] before or after, the board edge, or a letter clash.',
      ],
      note: 'Only 5 open squares get tried: 20 tries, and the last one fits.',
      scene: {
        ...base,
        headline: 'Four tries per open square',
        frames: [
          {
            hint: '(0, 0): across, both spellings hit the o. Down hits the # at (1, 0). ✗',
            marks: [
              ...walls,
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
              { r: 0, c: 1, tone: 'red', style: 'cross' },
              { r: 1, c: 0, tone: 'red', style: 'ring' },
            ],
            arrows: [
              { from: [0, 0], to: [0, 2], tone: 'red', label: 'across' },
              { from: [0, 0], to: [2, 0], tone: 'red', label: 'down' },
            ],
            board: [
              { label: 'across', value: 'o ≠ a (both) ✗', tone: 'red' },
              { label: 'down', value: '# at (1, 0) ✗', tone: 'red' },
            ],
          },
          {
            hint: '(0, 1): across, (0, 0) before it is open, not a #. Down: o is not c or t. ✗',
            marks: [
              ...walls,
              { r: 0, c: 1, tone: 'orange', style: 'ring' },
              { r: 0, c: 0, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [0, 1], to: [2, 1], tone: 'red', label: 'down' }],
            board: [
              { label: 'across', value: 'open before ✗', tone: 'red' },
              { label: 'down', value: 'o ≠ c, o ≠ t ✗', tone: 'red' },
            ],
          },
          {
            hint: '(0, 2): across would end at (0, 4), off the board. Down: (3, 2) after is open. ✗',
            marks: [
              ...walls,
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
              { r: 3, c: 2, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [0, 2], to: [2, 2], tone: 'red', label: 'down' }],
            board: [
              { label: 'across', value: 'off the board ✗', tone: 'red' },
              { label: 'down', value: 'open after ✗', tone: 'red' },
            ],
          },
          {
            hint: '(0, 3), (1, 0) are #: skipped. (1, 1): across hits the # at (1, 2). Down: o before. ✗',
            marks: [
              ...walls,
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
              { r: 1, c: 2, tone: 'red', style: 'ring' },
              { r: 0, c: 1, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [1, 1], to: [1, 3], tone: 'red', label: 'across' }],
            board: [
              { label: 'across', value: '# at (1, 2) ✗', tone: 'red' },
              { label: 'down', value: 'o before ✗', tone: 'red' },
            ],
          },
          {
            hint: '(1, 2) is # too. (1, 3): across runs off the board. Down: # above, edge below ✓.',
            marks: [
              ...walls,
              { r: 1, c: 3, tone: 'orange', style: 'ring' },
              { r: 1, c: 3, r2: 3, tone: 'blue', style: 'ring' },
              { r: 0, c: 3, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [1, 3], to: [3, 3], tone: 'blue', label: 'down' }],
            board: [
              { label: 'across', value: 'off the board ✗', tone: 'red' },
              { label: 'down ends', value: '# and edge ✓', tone: 'green' },
            ],
          },
          {
            hint: 'Down spelled c-a-t: blank takes c, a matches a, but c sits where t goes. ✗',
            marks: [
              ...walls,
              { r: 1, c: 3, r2: 2, tone: 'green', style: 'fill' },
              { r: 3, c: 3, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [1, 3], to: [3, 3], tone: 'blue', label: 'c a t' }],
            board: [{ label: 'c-a-t', value: 'c ≠ t at (3, 3) ✗', tone: 'red' }],
          },
          {
            hint: 'Down spelled t-a-c: blank takes t, a = a, c = c. Every letter agrees!',
            marks: [
              ...walls,
              { r: 1, c: 3, r2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, r2: 3, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [1, 3], to: [3, 3], tone: 'green', label: 't a c' }],
            board: [
              { label: 't-a-c', value: 'all agree ✓', tone: 'green' },
              { label: 'tries', value: '20', tone: 'purple' },
            ],
            say: { text: 'a try passed → return true', tone: 'green' },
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
        'Spelling t-a-c downwards from (1, 3) is the same as writing **cat** from the bottom up: c is already at the bottom, a above it, and the blank at (1, 3) gets the t.',
        'The # at (0, 3) closes the gap on top and the board edge closes it below. The answer is [[green|true]].',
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
        'fits is one try: find where the word ends, check the squares just before and after, then compare letter by letter. The two loops hand every open square four tries.',
      ],
      note: 'The || stops at the first try that passes, so later tries are never made.',
      scene: {
        kind: 'code',
        code: "func placeWordInCrossword(board [][]byte, word string) bool {\n\tif len(board) == 0 || len(board[0]) == 0 || len(word) == 0 {\n\t\treturn false\n\t}\n\trows, columns := len(board), len(board[0])\n\tfits := func(row, column, rowStep, columnStep int, backwards bool) bool {\n\t\tendRow := row + (len(word)-1)*rowStep\n\t\tendColumn := column + (len(word)-1)*columnStep\n\t\tif endRow < 0 || endRow >= rows || endColumn < 0 || endColumn >= columns {\n\t\t\treturn false\n\t\t}\n\t\tpreviousRow, previousColumn := row-rowStep, column-columnStep\n\t\tif previousRow >= 0 && previousRow < rows && previousColumn >= 0 && previousColumn < columns && board[previousRow][previousColumn] != '#' {\n\t\t\treturn false\n\t\t}\n\t\tnextRow, nextColumn := endRow+rowStep, endColumn+columnStep\n\t\tif nextRow >= 0 && nextRow < rows && nextColumn >= 0 && nextColumn < columns && board[nextRow][nextColumn] != '#' {\n\t\t\treturn false\n\t\t}\n\t\tfor index := 0; index < len(word); index++ {\n\t\t\twordIndex := index\n\t\t\tif backwards {\n\t\t\t\twordIndex = len(word) - 1 - index\n\t\t\t}\n\t\t\tcell := board[row+index*rowStep][column+index*columnStep]\n\t\t\tif cell != ' ' && cell != word[wordIndex] {\n\t\t\t\treturn false\n\t\t\t}\n\t\t}\n\t\treturn true\n\t}\n\tfor row := 0; row < rows; row++ {\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tif board[row][column] == '#' {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tif fits(row, column, 0, 1, false) || fits(row, column, 0, 1, true) || fits(row, column, 1, 0, false) || fits(row, column, 1, 0, true) {\n\t\t\t\treturn true\n\t\t\t}\n\t\t}\n\t}\n\treturn false\n}\n",
        notes: [
          {
            match: 'if len(board) == 0',
            note: 'no board or no word: no fit',
            tone: 'red',
            role: 'guard',
            why: 'With no squares or no letters there is nothing to place, so answer false before reading board[0].',
          },
          {
            match: 'return false',
            note: 'nothing to place',
            tone: 'red',
            role: 'result',
            why: 'The empty case is settled right here, before any try runs.',
          },
          {
            match: 'rows, columns :=',
            note: 'board size: 4 × 4',
            tone: 'blue',
            role: 'setup',
            why: 'Every try checks its squares against these edges, so we measure the board once.',
          },
          {
            match: 'fits := func',
            note: 'one try: a start square and a direction',
            tone: 'purple',
            role: 'setup',
            why: 'Wrapping a single try in a helper lets the scan fire four tries per square with one line.',
          },
          {
            match: 'endRow := row',
            note: 'where the last letter lands',
            tone: 'blue',
            role: 'setup',
            why: 'Jumping straight to the end square tells us at once whether all three letters stay on the board.',
          },
          {
            match: 'endColumn := column',
            note: '…its column',
            tone: 'blue',
            role: 'setup',
            why: 'The same jump for the column: start plus two steps for the three letters of "cat".',
          },
          {
            match: 'if endRow < 0',
            note: 'off the board: this try fails',
            tone: 'red',
            role: 'guard',
            why: 'A word that runs off the edge can never fit, so this try is over before checking any letter.',
          },
          {
            match: 'return false',
            note: 'too long for the board',
            tone: 'red',
            role: 'result',
            why: 'Leaving the helper early skips the letter checks this try no longer needs.',
          },
          {
            match: 'previousRow, previousColumn :=',
            note: 'the square just before the start',
            tone: 'orange',
            role: 'setup',
            why: 'The word must fill its whole slot, so the square before it must be an edge or a #.',
          },
          {
            match: 'if previousRow >= 0',
            note: 'open square before: not closed',
            tone: 'red',
            role: 'guard',
            why: 'An open square before the start means the slot is longer than the word, so it cannot go here.',
          },
          {
            match: 'return false',
            note: 'slot runs on before the start',
            tone: 'red',
            role: 'result',
            why: 'This try is dead, so the helper answers false and the scan moves to the next try.',
          },
          {
            match: 'nextRow, nextColumn :=',
            note: 'the square just after the end',
            tone: 'orange',
            role: 'setup',
            why: 'The other end of the slot must be closed too, so look one step past the last letter.',
          },
          {
            match: 'if nextRow >= 0',
            note: 'open square after: not closed',
            tone: 'red',
            role: 'guard',
            why: 'An open square after the end means the slot keeps going, so the word would not fill it exactly.',
          },
          {
            match: 'return false',
            note: 'slot runs on after the end',
            tone: 'red',
            role: 'result',
            why: 'This try is dead, so the helper answers false and the scan moves to the next try.',
          },
          {
            match: 'for index := 0',
            note: 'walk the three letter squares',
            tone: 'green',
            role: 'loop',
            why: 'Only once both ends are closed is it worth comparing the letters one by one.',
          },
          {
            match: 'wordIndex := index',
            note: 'which letter goes here',
            tone: 'green',
            role: 'setup',
            why: 'Read forwards, square i holds letter i of the word.',
          },
          {
            match: 'if backwards {',
            note: 'reading the word in reverse?',
            tone: 'purple',
            role: 'branch',
            why: 'Each start is tried with both spellings, so the same squares can test c-a-t and t-a-c.',
          },
          {
            match: 'wordIndex = len(word)',
            note: 'backwards: spell it t-a-c',
            tone: 'purple',
            role: 'update',
            why: 'Flipping the index reads the word from its end, which is how "cat" fits upward at (1,3).',
          },
          {
            match: 'cell := board',
            note: 'the square under this letter',
            tone: 'green',
            role: 'lookup',
            why: 'Start plus index steps lands on the square this letter must occupy.',
          },
          {
            match: "if cell != ' '",
            note: 'not blank and not the same letter',
            tone: 'red',
            role: 'compare',
            why: 'A blank square takes any letter and a matching letter is fine; anything else breaks this try.',
          },
          {
            match: 'return false',
            note: 'a letter clashes',
            tone: 'red',
            role: 'result',
            why: 'One clashing square is enough to reject this start and direction, so stop comparing.',
          },
          {
            match: 'return true',
            note: 'all three checks passed',
            tone: 'green',
            role: 'result',
            why: 'On the board, closed at both ends, and every letter agrees: this start and direction fits.',
          },
          {
            match: 'for row := 0',
            note: 'every row…',
            tone: 'blue',
            role: 'loop',
            why: 'This method does not look for slots first; it simply puts the pencil on every square.',
          },
          {
            match: 'for column := 0',
            note: '…every square in it',
            tone: 'blue',
            role: 'loop',
            why: 'Together the two loops visit all 16 squares as possible starts.',
          },
          {
            match: "if board[row][column] == '#'",
            note: 'no word starts on a #',
            tone: 'teal',
            role: 'guard',
            why: 'A wall can never hold a letter, so it is skipped without spending any tries.',
          },
          {
            match: 'continue',
            note: 'skip to the next square',
            tone: 'teal',
            role: 'guard',
            why: 'Move straight on; walls cost nothing in this scan.',
          },
          {
            match: 'if fits(row, column',
            note: 'across, then down; both spellings',
            tone: 'orange',
            role: 'branch',
            why: 'Four tries per square; || stops at the first that fits, as the down t-a-c try at (1,3) does.',
          },
          {
            match: 'return true',
            note: 'found a place: done',
            tone: 'green',
            role: 'result',
            why: 'One fitting try is all the question asks for, so the scan stops at the first one.',
          },
          {
            match: 'return false',
            note: 'every start tried: no fit',
            tone: 'red',
            role: 'result',
            why: 'Only after all starts and directions fail can we say the word has no place on the board.',
          },
        ],
        cost: {
          time: '4 tries of up to W letters per square → O(R·C·W)',
          space: 'only a few row and column numbers → O(1)',
        },
      },
    },
  ],
};

export default spec;
