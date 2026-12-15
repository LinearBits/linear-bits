import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: board = A B C E / S F C S / A D E E, word = "SEED" → true.
 *
 * Instrumented trace of the reference solution (dirs: right, down, left, up):
 *   dfs(0,0..3, 0): A B C E ≠ S
 *   dfs(1,0,0) S ok, mark
 *     right (1,1) F≠E · down (2,0) A≠E · left (1,-1) off · up (0,0) A≠E
 *   unmark (1,0) → false
 *   dfs(1,1,0) F≠S · dfs(1,2,0) C≠S
 *   dfs(1,3,0) S ok, mark
 *     right (1,4) off
 *     down (2,3) E ok idx1, mark
 *       right (2,4) off · down (3,3) off
 *       left (2,2) E ok idx2, mark
 *         right (2,3) visited · down (3,2) off
 *         left (2,1) D ok idx3, mark
 *           right → dfs(2,2,4): idx == len(word) → true
 *   21 dfs calls in all. Path: (1,3) (2,3) (2,2) (2,1).
 */

const tiles: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '3'],
  cells: [
    ['A', 'B', 'C', 'E'],
    ['S', 'F', 'C', 'S'],
    ['A', 'D', 'E', 'E'],
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-word-search-on-board',
  title: 'How Word Search works',
  kicker: 'Spell SEED by hopping across letter tiles — and backing up from dead ends',
  steps: [
    {
      id: 'story',
      label: 'Letter tiles',
      title: 'Can you spell SEED on the tiles?',
      tone: 'teal',
      body: [
        'Twelve letter tiles lie in a 3 × 4 board. Put your finger on one tile, then slide to a tile **next to it** — up, down, left or right, never diagonal.',
        'Can your finger spell [[green|S E E D]]? You may not land on the same tile twice.',
      ],
      note: 'The answer is just yes (true) or no (false).',
      scene: {
        kind: 'story',
        headline: 'Spell SEED with one finger',
        props: [
          {
            icon: 'letters',
            label: 'Letter board',
            sub: '3 rows × 4 cols',
            tone: 'orange',
            badge: '12',
          },
          { icon: 'person', label: 'Your finger', sub: '↑ ↓ ← → only', tone: 'teal' },
          { icon: 'scroll', label: 'The word', sub: 'S E E D', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Each tile can be used only once in the word.',
      },
    },
    {
      id: 'two-ways',
      label: 'Guess or grow',
      title: 'Every path, or one letter at a time?',
      tone: 'pink',
      body: [
        'We could list every finger path of 4 tiles and check each one. Most of them are hopeless from the very first tile.',
        'Better: grow the word **one letter at a time**. The moment a tile has the wrong letter, stop and [[orange|back up]] — this is called backtracking.',
      ],
      note: 'A wrong first letter kills every path that starts there, at once.',
      scene: {
        kind: 'cards',
        headline: 'Throw away bad paths early',
        cards: [
          {
            title: 'Every path',
            lines: ['list all 4-tile paths', 'check each one', 'most fail at letter 1'],
            value: 'slow',
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Grow + back up',
            lines: ['match one letter', 'try the 4 neighbours', 'wrong? step back'],
            value: 'fast',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'One step',
      title: 'Standing on a tile: four tries',
      tone: 'orange',
      body: [
        'On a tile that matches the next letter, we [[purple|mark it as used]] and try its neighbours in a fixed order: **right, down, left, up**.',
        'A try fails at once if it is off the board, already used, or the wrong letter. If all four fail, we [[orange|unmark]] the tile and go back.',
      ],
      note: 'Unmarking matters: the tile may be needed by a different path later.',
      scene: {
        ...tiles,
        headline: 'Try right, down, left, up',
        frames: [
          {
            hint: 'On E at (2, 3): 1 right and 2 down are off the board, 3 left is E, 4 up is the used S.',
            marks: [
              { r: 1, c: 3, r2: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 3, tone: 'purple', style: 'ring' },
            ],
            arrows: [
              { from: [2, 3], to: [2, 2], tone: 'green', label: '3 left' },
              { from: [2, 3], to: [1, 3], tone: 'red', label: '4 up' },
            ],
            say: { text: 'off the board, used, or wrong letter → fail', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'dead-end',
      label: 'A dead end',
      title: 'The first S goes nowhere',
      tone: 'red',
      body: [
        'The scan tries every tile as a start, row by row. Row 0 has no S. The first S is at (1, 0).',
        'Its neighbours are F, A, the edge and A — none is an E. So we unmark it and give up on that start.',
      ],
      note: 'A tile that is not S fails straight away, before anything is marked.',
      scene: {
        ...tiles,
        headline: 'Looking for S E E D',
        frames: [
          {
            hint: 'Starts (0, 0) to (0, 3): A, B, C, E — none is S.',
            marks: [{ r: 0, c: 0, c2: 3, tone: 'red', style: 'cross' }],
            strip: { label: 'path', items: [] },
            board: [{ label: 'want', value: 'S (letter 0)' }],
          },
          {
            hint: 'Start (1, 0) is S! Mark it used. Next we want an E.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 0, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'path', items: ['S'] },
            board: [{ label: 'want', value: 'E (letter 1)' }],
          },
          {
            hint: 'Right F, down A, left off the board, up A: no E anywhere.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 0, tone: 'purple', style: 'fill' },
              { r: 1, c: 1, tone: 'red', style: 'ring' },
              { r: 2, c: 0, tone: 'red', style: 'ring' },
              { r: 0, c: 0, tone: 'red', style: 'ring' },
            ],
            arrows: [
              { from: [1, 0], to: [1, 1], tone: 'red', label: 'F' },
              { from: [1, 0], to: [2, 0], tone: 'red', label: 'A' },
              { from: [1, 0], to: [0, 0], tone: 'red', label: 'A' },
            ],
            strip: { label: 'path', items: ['S'] },
            board: [{ label: 'want', value: 'E (letter 1)' }],
          },
          {
            hint: 'All four tries failed: unmark (1, 0) and move the scan on.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'path', items: [] },
            board: [{ label: 'start', value: '(1, 0) failed', tone: 'red' }],
            say: { text: 'back up: (1, 0) is free again', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'found',
      label: 'The second S',
      title: 'The second S spells it out',
      tone: 'green',
      body: [
        'The scan skips F and C and reaches the S at (1, 3). This time each step finds the next letter — except one try that bumps into a tile we already used.',
      ],
      note: 'The used check runs before the letter check, so (2, 3) is turned away as used — it is not a D either.',
      scene: {
        ...tiles,
        headline: 'Looking for S E E D',
        frames: [
          {
            hint: 'F and C are not S. Start (1, 3) is S: mark it. Next we want E.',
            marks: [{ r: 1, c: 3, tone: 'purple', style: 'fill' }],
            strip: { label: 'path', items: ['S'] },
            board: [{ label: 'want', value: 'E (letter 1)' }],
          },
          {
            hint: 'Right is off the board. Down: (2, 3) is E! Mark it. Next we want E again.',
            marks: [
              { r: 1, c: 3, tone: 'purple', style: 'fill' },
              { r: 2, c: 3, tone: 'purple', style: 'fill' },
            ],
            arrows: [{ from: [1, 3], to: [2, 3], tone: 'green', label: 'down' }],
            strip: { label: 'path', items: ['S', 'E'] },
            board: [{ label: 'want', value: 'E (letter 2)' }],
          },
          {
            hint: 'Right and down are off the board. Left: (2, 2) is E! Mark it. Next we want D.',
            marks: [
              { r: 1, c: 3, r2: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'purple', style: 'fill' },
            ],
            arrows: [{ from: [2, 3], to: [2, 2], tone: 'green', label: 'left' }],
            strip: { label: 'path', items: ['S', 'E', 'E'] },
            board: [{ label: 'want', value: 'D (letter 3)' }],
          },
          {
            hint: 'Right is (2, 3) — an E, but already used. Blocked!',
            marks: [
              { r: 1, c: 3, r2: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 3, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [2, 2], to: [2, 3], tone: 'red', label: 'used' }],
            strip: { label: 'path', items: ['S', 'E', 'E'] },
            board: [{ label: 'want', value: 'D (letter 3)' }],
          },
          {
            hint: 'Down is off the board. Left: (2, 1) is D! Mark it.',
            marks: [
              { r: 1, c: 3, r2: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 1, c2: 2, tone: 'purple', style: 'fill' },
            ],
            arrows: [{ from: [2, 2], to: [2, 1], tone: 'green', label: 'left' }],
            strip: { label: 'path', items: ['S', 'E', 'E', 'D'] },
            board: [{ label: 'want', value: 'nothing left' }],
          },
          {
            hint: 'The next call has idx = 4 = the word’s length: every letter matched. Return true.',
            marks: [
              { r: 1, c: 3, r2: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 1, c2: 2, tone: 'green', style: 'fill' },
            ],
            path: {
              cells: [
                [1, 3],
                [2, 3],
                [2, 2],
                [2, 1],
              ],
              tone: 'green',
            },
            strip: { label: 'path', items: ['S', 'E', 'E', 'D'] },
            board: [{ label: 'found', value: 'true', tone: 'green' }],
            say: { text: 'S E E D spelled — true!', tone: 'green' },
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
        'The finger path is S (1, 3) → E (2, 3) → E (2, 2) → D (2, 1), so the answer is [[green|true]].',
        'In all, the search made 21 calls: most stopped at once on a wrong letter or the board’s edge.',
      ],
      note: 'Answer: true.',
      scene: {
        ...tiles,
        headline: 'S E E D: down, left, left',
        frames: [
          {
            hint: 'The winning path, with the dead-end start (1, 0) crossed out.',
            path: {
              cells: [
                [1, 3],
                [2, 3],
                [2, 2],
                [2, 1],
              ],
              tone: 'green',
            },
            marks: [
              { r: 1, c: 3, r2: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 1, c2: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 0, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'dfs calls', value: '21' },
              { label: 'answer', value: 'true', tone: 'green' },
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
        'dfs(i, j, idx) asks: can the word from letter idx on start at tile (i, j)? Two loops try every tile as the start.',
      ],
      note: 'visited is the “used” mark; setting it back to false is the back-up.',
      scene: {
        kind: 'code',
        code: 'func wordSearchOnBoard(board [][]byte, word string) bool {\n\tm, n := len(board), len(board[0])\n\tvisited := make([][]bool, m)\n\tfor i := range visited {\n\t\tvisited[i] = make([]bool, n)\n\t}\n\tdirs := [][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}\n\tvar dfs func(int, int, int) bool\n\tdfs = func(i, j, idx int) bool {\n\t\tif idx == len(word) {\n\t\t\treturn true\n\t\t}\n\t\tif i < 0 || j < 0 || i >= m || j >= n || visited[i][j] || board[i][j] != word[idx] {\n\t\t\treturn false\n\t\t}\n\t\tvisited[i][j] = true\n\t\tfor _, d := range dirs {\n\t\t\tif dfs(i+d[0], j+d[1], idx+1) {\n\t\t\t\treturn true\n\t\t\t}\n\t\t}\n\t\tvisited[i][j] = false\n\t\treturn false\n\t}\n\tfor i := 0; i < m; i++ {\n\t\tfor j := 0; j < n; j++ {\n\t\t\tif dfs(i, j, 0) {\n\t\t\t\treturn true\n\t\t\t}\n\t\t}\n\t}\n\treturn false\n}\n',
        notes: [
          {
            match: 'm, n := len(board)',
            note: 'board size',
            tone: 'teal',
            role: 'setup',
            why: "The off-board check needs the board's edges.",
          },
          {
            match: 'visited := make([][]bool, m)',
            note: 'the "used" marks, all clear',
            tone: 'purple',
            role: 'setup',
            why: 'A tile may not be used twice in one spelling.',
          },
          {
            match: 'for i := range visited',
            note: 'one row of marks per board row',
            tone: 'purple',
            role: 'loop',
            why: 'Go builds a 2-D table row by row.',
          },
          {
            match: 'visited[i] = make([]bool, n)',
            note: 'every tile starts unused',
            tone: 'purple',
            role: 'setup',
            why: 'No finger has touched the board yet.',
          },
          {
            match: 'dirs := [][2]int',
            note: 'right, down, left, up',
            tone: 'blue',
            role: 'setup',
            why: 'A fixed order — this is why (1, 3) tries right (off board) before down.',
          },
          {
            match: 'dfs = func(i, j, idx int) bool',
            note: 'can letters idx… start at (i, j)?',
            tone: 'orange',
            role: 'recurse',
            why: 'Each call matches one letter, then asks a neighbour for the rest.',
          },
          {
            match: 'if idx == len(word)',
            note: 'all letters matched: found!',
            tone: 'green',
            role: 'guard',
            why: 'Checked first: after D, the call for letter 4 succeeds wherever it lands.',
          },
          {
            match: 'return true',
            note: 'the whole word is spelled',
            tone: 'green',
            role: 'result',
            why: 'true travels back up through every tile on the path.',
          },
          {
            match: 'visited[i][j] || board[i][j] != word[idx]',
            note: 'off board, used, or wrong letter',
            tone: 'red',
            role: 'guard',
            why: 'Most of the 21 calls stop right here, like A, B, C, E ≠ S on row 0.',
          },
          {
            match: 'return false',
            note: 'this try fails at once',
            tone: 'red',
            role: 'result',
            why: 'Nothing was marked, so nothing needs undoing.',
          },
          {
            match: 'visited[i][j] = true',
            note: 'mark this tile used',
            tone: 'purple',
            role: 'store',
            why: "Stops the path from coming back — (2, 2) cannot reuse (2, 3)'s E.",
          },
          {
            match: 'for _, d := range dirs',
            note: 'try the four neighbours',
            tone: 'blue',
            role: 'loop',
            why: 'Any neighbour might carry the next letter.',
          },
          {
            match: 'if dfs(i+d[0], j+d[1], idx+1)',
            note: 'try a neighbour for the next letter',
            tone: 'blue',
            role: 'recurse',
            why: 'From the S at (1, 3), down finds E, and the rest follows.',
          },
          {
            match: 'return true',
            note: 'the rest was spelled: pass it on',
            tone: 'green',
            role: 'result',
            why: 'Stops trying other neighbours once the word is found.',
          },
          {
            match: 'visited[i][j] = false',
            note: 'dead end: unmark and back up',
            tone: 'orange',
            role: 'store',
            why: 'The tile may still help a different path later, so the mark is undone — like the first S.',
          },
          {
            match: 'return false',
            note: 'no way on from here',
            tone: 'orange',
            role: 'result',
            why: 'Tells the caller to try its next neighbour.',
          },
          {
            match: 'for i := 0; i < m',
            note: 'every row…',
            tone: 'teal',
            role: 'loop',
            why: 'The word may start on any tile.',
          },
          {
            match: 'for j := 0; j < n',
            note: '…every tile',
            tone: 'teal',
            role: 'loop',
            why: 'Row 0 has no S; the first S is at (1, 0).',
          },
          {
            match: 'if dfs(i, j, 0)',
            note: 'try every tile as the first letter',
            tone: 'teal',
            role: 'recurse',
            why: '(1, 0) fails, (1, 3) succeeds.',
          },
          {
            match: 'return true',
            note: 'SEED is on the board',
            tone: 'green',
            role: 'result',
            why: 'Path (1,3) → (2,3) → (2,2) → (2,1).',
          },
          {
            match: 'return false',
            note: 'no start tile works',
            tone: 'red',
            role: 'result',
            why: 'Every tile was tried as the first letter.',
          },
        ],
        cost: {
          time: 'm × n starts, each up to 4 · 3^(L−1) paths → O(m·n·3^L)',
          space: 'visited grid O(m × n) + call depth L',
        },
      },
    },
  ],
};

export default spec;
