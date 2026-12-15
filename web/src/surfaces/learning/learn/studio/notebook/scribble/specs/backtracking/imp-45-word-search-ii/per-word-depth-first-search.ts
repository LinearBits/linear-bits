import type { GridFrame, GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the reference's board and words; "rain" left out so the drawings match):
 *   o a a n
 *   e t a e
 *   i h k r
 *   i f l v    words ["oath", "pea", "eat"] → ["oath", "eat"].
 * Instrumented trace of variants/per-word-depth-first-search.go (sides right, down, left, up;
 * a fresh visited grid for every word; search checks index == len(word) first):
 *   oath: (0,0) o tick → right (0,1) a tick → right (0,2) a ✗, down (1,1) t tick
 *         → right (1,2) a ✗, down (2,1) h tick → right: index 4 == len → true.  7 calls.
 *   pea:  16 starts, none is p.  16 calls, not found.
 *   eat:  (0,0)–(0,3) ✗; (1,0) e tick → right t ✗, down i ✗, left off, up o ✗, untick;
 *         (1,1) t ✗, (1,2) a ✗; (1,3) e tick → right off, down r ✗, left (1,2) a tick
 *         → right (1,3) ticked ✗, down k ✗, left (1,1) t tick → right: index 3 == len → true.
 *         19 calls.  Total 42 search calls (the trie reference makes 48 on this board).
 */

const page = [
  ['o', 'a', 'a', 'n'],
  ['e', 't', 'a', 'e'],
  ['i', 'h', 'k', 'r'],
  ['i', 'f', 'l', 'v'],
];

/** The page on the left, this word's visited grid on the right (✓ = ticked). */
const view = (...ticked: [number, number][]) =>
  page.map((row, r) => [
    ...row,
    ...row.map((_, c) => (ticked.some(([y, x]) => y === r && x === c) ? '✓' : '')),
  ]);

const sheet: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'gaps'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '0', '1', '2', '3'],
  gaps: { cols: [3] },
};

type Chip = NonNullable<GridFrame['board']>[number];
const word = (value: string): Chip => ({ label: 'word', value, tone: 'orange' });
const index = (value: string): Chip => ({ label: 'index', value, tone: 'purple' });
const found = (...items: string[]) => ({ label: 'found', items });

const spec: ScribbleSpec = {
  itemId: 'imp-45-word-search-ii',
  solution: {
    approachId: 'per-word-depth-first-search',
    label: 'Per-word depth-first search',
    file: 'variants/per-word-depth-first-search.go',
  },
  title: 'Word Search II, one word at a time',
  kicker: 'A letter puzzle, a word list, and a fresh hunt across the page for every word',
  steps: [
    {
      id: 'story',
      label: 'The word hunt',
      title: 'Which words hide in the grid?',
      tone: 'teal',
      body: [
        'A puzzle page has a 4 × 4 grid of letters and a list of words: [[orange|oath]], [[orange|pea]], [[orange|eat]].',
        'A word is on the page if a finger can spell it by sliding up, down, left or right, using each square at most once. Which words are there?',
      ],
      note: 'The classic puzzle also lists “rain”. It is not on the page either; we leave it out so the drawing fits.',
      scene: {
        kind: 'story',
        headline: 'Find every listed word on the page',
        props: [
          { icon: 'puzzle', label: 'Letter grid', sub: '4 × 4 squares', tone: 'teal' },
          { icon: 'scroll', label: 'Word list', sub: 'oath, pea, eat', tone: 'orange', badge: '3' },
          { icon: 'magnifier', label: 'Found words', sub: 'any order', tone: 'green' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'hunt in', tone: 'faint' },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: hunt the words one after another.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One tree, or one hunt per word?',
      tone: 'pink',
      body: [
        'The main way puts every word into **one word tree** and walks the page once, following all the words together.',
        'This way is simpler: no tree at all. Take the words [[orange|one at a time]] and run a plain one-word search for each, with a fresh [[green|visited]] grid. Easy to write, but the page is walked again for every word.',
      ],
      note: 'Words that start the same, like oath and oat, would repeat the very same steps.',
      scene: {
        kind: 'cards',
        headline: 'Walk the page once, or once per word?',
        cards: [
          {
            title: 'One word tree',
            lines: ['all words in one tree', 'walk the page once', 'stop when no branch'],
            value: '1 walk',
            tone: 'blue',
            icon: 'tree',
          },
          {
            title: 'A hunt per word',
            lines: ['one word at a time', 'a fresh visited grid', 'stop at the first find'],
            value: 'W walks',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the hunts, one word after another.',
      },
    },
    {
      id: 'index',
      label: 'One question',
      title: 'index walks along the word',
      tone: 'purple',
      body: [
        'A hunt asks one question per square: can the word, from letter **index** on, be spelled starting here?',
        'The very first check is [[green|index == len(word)]]: when every letter is already matched, the answer is yes, whatever square it is. Only after that do off the page, ticked or a wrong letter mean no.',
      ],
      note: 'Sides are tried right, down, left, up: a different order from the word-tree way.',
      scene: {
        kind: 'array',
        headline: 'The word oath, letter by letter',
        rows: [{ label: 'word', values: ['o', 'a', 't', 'h'] }],
        frames: [
          {
            hint: 'search(row, column, 0) asks: does this square hold word[0], the o?',
            pointers: [{ at: 0, label: 'index', tone: 'purple' }],
            board: [index('0')],
          },
          {
            hint: 'It does: tick it, then ask each side in turn for word[1], the a.',
            pointers: [{ at: 1, label: 'index', tone: 'purple' }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
            board: [index('1')],
          },
          {
            hint: 'After o, a and t, the next square must hold word[3], the h.',
            pointers: [{ at: 3, label: 'index', tone: 'purple' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [index('3')],
          },
          {
            hint: 'index 4 is past the end of oath: nothing is left to match. Yes!',
            pointers: [{ at: 4, label: 'index', tone: 'green' }],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [index('4 = len(word)')],
            say: { text: 'index == len(word) → the word is spelled', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'hunt-oath',
      label: 'Hunt oath',
      title: 'Hunt 1: oath',
      tone: 'blue',
      body: [
        'Left: the page. Right: this hunt’s own [[green|visited]] grid. The scan tries every square as a start, top left first.',
        'From each ticked square the sides are tried right, down, left, up, and the first side that works wins.',
      ],
      note: 'The page itself is never written on: ticks go in the visited grid.',
      scene: {
        ...sheet,
        headline: 'Page | visited, hunting oath',
        cells: view(),
        frames: [
          {
            hint: 'A fresh visited grid. (0, 0) is o = word[0] ✓ Tick it.',
            values: view([0, 0]),
            marks: [{ r: 0, c: 0, tone: 'green', style: 'ring' }],
            strip: found(),
            board: [word('oath'), index('0 → o')],
          },
          {
            hint: 'Right first: (0, 1) is a = word[1] ✓ Tick it.',
            values: view([0, 0], [0, 1]),
            marks: [{ r: 0, c: 1, tone: 'green', style: 'ring' }],
            arrows: [{ from: [0, 0], to: [0, 1], tone: 'green', label: 'right' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
              ],
              tone: 'purple',
            },
            strip: found(),
            board: [word('oath'), index('1 → a')],
          },
          {
            hint: 'From a, right is (0, 2): a, not t ✗. Next, down: (1, 1) is t ✓ Tick it.',
            values: view([0, 0], [0, 1], [1, 1]),
            marks: [
              { r: 0, c: 2, tone: 'red', style: 'cross' },
              { r: 1, c: 1, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [0, 1], to: [1, 1], tone: 'green', label: 'down' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [1, 1],
              ],
              tone: 'purple',
            },
            strip: found(),
            board: [word('oath'), index('2 → t')],
          },
          {
            hint: 'From t, right is (1, 2): a, not h ✗. Down: (2, 1) is h ✓ Tick it.',
            values: view([0, 0], [0, 1], [1, 1], [2, 1]),
            marks: [
              { r: 1, c: 2, tone: 'red', style: 'cross' },
              { r: 2, c: 1, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [1, 1], to: [2, 1], tone: 'green', label: 'down' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [1, 1],
                [2, 1],
              ],
              tone: 'purple',
            },
            strip: found(),
            board: [word('oath'), index('3 → h')],
          },
          {
            hint: 'From h, the first try (right) arrives with index 4 = len(oath): yes, found!',
            arrows: [{ from: [2, 1], to: [2, 2], tone: 'green', label: 'index 4' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [1, 1],
                [2, 1],
              ],
              tone: 'green',
            },
            strip: found(),
            board: [word('oath'), index('4 = len')],
            say: { text: 'the k is never even looked at', tone: 'green' },
          },
          {
            hint: 'On the way back every tick is rubbed out. oath goes on the found list.',
            values: view(),
            strip: found('oath'),
            board: [word('oath'), { label: 'calls', value: '7', tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'hunt-pea-eat',
      label: 'Hunt pea, then eat',
      title: 'Hunts 2 and 3: pea, then eat',
      tone: 'orange',
      body: [
        'Each new word starts over: a fresh visited grid and a scan from the top left. pea is over fast: no square holds a p.',
        'eat takes longer. The first e is a dead end, so its tick is [[red|rubbed out]] and the scan moves on to the next e.',
      ],
      scene: {
        ...sheet,
        headline: 'Page | visited, hunting pea and eat',
        cells: view(),
        frames: [
          {
            hint: 'pea: all 16 starts are tried, and none is a p. Each fails at once.',
            marks: [{ r: 0, c: 0, r2: 3, c2: 3, tone: 'red', style: 'cross' }],
            strip: found('oath'),
            board: [word('pea'), { label: 'calls', value: '16', tone: 'blue' }],
            say: { text: 'pea is not on the page', tone: 'red' },
          },
          {
            hint: 'eat, fresh grid: (0, 0) to (0, 3) are not e ✗. (1, 0) is e ✓ Tick it.',
            values: view([1, 0]),
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 0, tone: 'green', style: 'ring' },
            ],
            strip: found('oath'),
            board: [word('eat'), index('0 → e')],
          },
          {
            hint: 'Need a: right t ✗, down i ✗, left is off, up o ✗. Dead end: untick (1, 0).',
            values: view(),
            marks: [
              { r: 1, c: 1, tone: 'red', style: 'cross' },
              { r: 2, c: 0, tone: 'red', style: 'cross' },
              { r: 0, c: 0, tone: 'red', style: 'cross' },
            ],
            strip: found('oath'),
            board: [word('eat'), index('1 → a')],
          },
          {
            hint: '(1, 1) t and (1, 2) a are not e ✗. (1, 3) is e ✓ Tick it.',
            values: view([1, 3]),
            marks: [
              { r: 1, c: 1, c2: 2, tone: 'red', style: 'cross' },
              { r: 1, c: 3, tone: 'green', style: 'ring' },
            ],
            strip: found('oath'),
            board: [word('eat'), index('0 → e')],
          },
          {
            hint: 'Need a: right is off, down r ✗. Left: (1, 2) is a ✓ Tick it.',
            values: view([1, 3], [1, 2]),
            marks: [
              { r: 2, c: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 2, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [1, 3], to: [1, 2], tone: 'green', label: 'left' }],
            path: {
              cells: [
                [1, 3],
                [1, 2],
              ],
              tone: 'purple',
            },
            strip: found('oath'),
            board: [word('eat'), index('1 → a')],
          },
          {
            hint: 'Need t: right (1, 3) is ticked ✗, down k ✗. Left: (1, 1) is t ✓ Tick it.',
            values: view([1, 3], [1, 2], [1, 1]),
            marks: [
              { r: 1, c: 3, tone: 'purple', style: 'ring' },
              { r: 1, c: 7, tone: 'purple', style: 'ring' },
              { r: 2, c: 2, tone: 'red', style: 'cross' },
              { r: 1, c: 1, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [1, 2], to: [1, 1], tone: 'green', label: 'left' }],
            path: {
              cells: [
                [1, 3],
                [1, 2],
                [1, 1],
              ],
              tone: 'purple',
            },
            strip: found('oath'),
            board: [word('eat'), index('2 → t')],
          },
          {
            hint: 'From t, the first try (right) arrives with index 3 = len(eat): found!',
            arrows: [{ from: [1, 1], to: [1, 2], tone: 'green', label: 'index 3' }],
            path: {
              cells: [
                [1, 3],
                [1, 2],
                [1, 1],
              ],
              tone: 'green',
            },
            strip: found('oath'),
            board: [word('eat'), index('3 = len')],
            say: { text: 'yes before any check, even on a ticked square', tone: 'green' },
          },
          {
            hint: 'The ticks are rubbed out and eat joins the found list. Every word is done.',
            values: view(),
            strip: found('oath', 'eat'),
            board: [word('eat'), { label: 'calls', value: '19', tone: 'blue' }],
            say: { text: 'found: oath, eat', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'oath and eat are on the page',
      tone: 'green',
      body: [
        'Two hunts found their word: [[blue|oath]] runs right then down, [[orange|eat]] runs from right to left.',
        'pea was hunted too, square by square, but no square holds a p.',
      ],
      note: 'The two paths share the t at (1, 1). That is fine: each word gets its own hunt and its own visited grid.',
      scene: {
        kind: 'grid',
        headline: 'Two words found, one missing',
        rowLabels: ['0', '1', '2', '3'],
        colLabels: ['0', '1', '2', '3'],
        cells: page,
        frames: [
          {
            hint: 'oath: (0,0) → (0,1) → (1,1) → (2,1). eat: (1,3) → (1,2) → (1,1).',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, c2: 3, tone: 'orange', style: 'fill' },
              { r: 1, c: 1, tone: 'purple', style: 'fill' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [1, 1],
                [2, 1],
              ],
              tone: 'blue',
            },
            board: [
              { label: 'answer', value: 'oath, eat', tone: 'green' },
              { label: 'pea', value: 'no p on the page', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many calls',
      title: 'A whole hunt for every word',
      tone: 'purple',
      body: [
        'Each word costs its own hunt. Here that is 7 + 16 + 19 = [[orange|42]] search calls.',
        'On a page this small that is no worse: the word-tree walk made 48 calls here. But 1,000 words means 1,000 hunts, while the tree still walks the page just once.',
      ],
      note: 'A call is one visit to search, even one that stops at once on the edge of the page.',
      scene: {
        kind: 'growth',
        headline: 'Search calls, one hunt per word',
        rows: [
          { left: 'hunt oath', right: '7 calls' },
          { left: 'hunt pea', right: '16 calls' },
          { left: 'hunt eat', right: '19 calls' },
          { left: '1,000 words', right: '1,000 hunts' },
        ],
        mood: 'worried',
        footer: 'Our 3 hunts: 42 calls. The tree’s one walk: 48.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'findWords runs one hunt per word and keeps the words that were found. wordExists is the one-word hunt: a fresh visited grid, then search from every square.',
      ],
      note: 'found also stops a word listed twice from being added twice.',
      scene: {
        kind: 'code',
        code: 'func findWords(board [][]byte, words []string) []string {\n\tresult := make([]string, 0)\n\tfound := map[string]bool{}\n\tfor _, word := range words {\n\t\tif word == "" || found[word] || !wordExists(board, word) {\n\t\t\tcontinue\n\t\t}\n\t\tfound[word] = true\n\t\tresult = append(result, word)\n\t}\n\treturn result\n}\n\nfunc wordExists(board [][]byte, word string) bool {\n\trows, columns := len(board), len(board[0])\n\tvisited := make([][]bool, rows)\n\tfor row := range visited {\n\t\tvisited[row] = make([]bool, columns)\n\t}\n\tdirections := [][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}\n\tvar search func(int, int, int) bool\n\tsearch = func(row, column, index int) bool {\n\t\tif index == len(word) {\n\t\t\treturn true\n\t\t}\n\t\tif row < 0 || row >= rows || column < 0 || column >= columns ||\n\t\t\tvisited[row][column] || board[row][column] != word[index] {\n\t\t\treturn false\n\t\t}\n\t\tvisited[row][column] = true\n\t\tfor _, direction := range directions {\n\t\t\tif search(row+direction[0], column+direction[1], index+1) {\n\t\t\t\tvisited[row][column] = false\n\t\t\t\treturn true\n\t\t\t}\n\t\t}\n\t\tvisited[row][column] = false\n\t\treturn false\n\t}\n\tfor row := 0; row < rows; row++ {\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tif search(row, column, 0) {\n\t\t\t\treturn true\n\t\t\t}\n\t\t}\n\t}\n\treturn false\n}',
        notes: [
          {
            match: 'result := make([]string, 0)',
            note: 'the words found',
            tone: 'green',
            role: 'setup',
            why: 'Found words go here in the order the list gives them.',
          },
          {
            match: 'found := map[string]bool{}',
            note: 'the words found so far',
            tone: 'green',
            role: 'setup',
            why: 'Stops a word that is listed twice from being added twice.',
          },
          {
            match: 'for _, word := range words',
            note: 'one hunt per word',
            tone: 'orange',
            role: 'loop',
            why: 'Each word gets its own hunt across the whole page; that repeated work is this method’s cost.',
          },
          {
            match: 'if word == ""',
            note: 'skip empty, repeated or missing',
            tone: 'red',
            role: 'guard',
            why: 'pea has no p on the page, so it is skipped.',
          },
          {
            match: 'continue',
            note: 'not this one',
            tone: 'red',
            role: 'guard',
            why: 'Move on to the next word in the list.',
          },
          {
            match: 'found[word] = true',
            note: 'mark it as found',
            tone: 'green',
            role: 'store',
            why: 'A second copy of oath in the list would now be skipped.',
          },
          {
            match: 'result = append(result, word)',
            note: 'found: add it once',
            tone: 'green',
            role: 'push',
            why: 'oath, then eat.',
          },
          {
            match: 'return result',
            note: '["oath", "eat"]',
            tone: 'green',
            role: 'result',
            why: 'pea has no p on the page, so only oath and eat come back, in list order.',
          },
          {
            match: 'rows, columns := len(board), len(board[0])',
            note: 'the page size: 4 × 4',
            tone: 'blue',
            role: 'setup',
            why: 'Used to tell when a step falls off the page.',
          },
          {
            match: 'visited := make([][]bool, rows)',
            note: 'a fresh visited grid per word',
            tone: 'green',
            role: 'setup',
            why: 'Ticks from the last word must not block this one, so the grid starts clean.',
          },
          {
            match: 'for row := range visited',
            note: 'one row of ticks…',
            tone: 'green',
            role: 'loop',
            why: 'The tick grid has the same shape as the page.',
          },
          {
            match: 'visited[row] = make([]bool, columns)',
            note: '…per page row',
            tone: 'green',
            role: 'setup',
            why: 'All false: nothing is ticked yet.',
          },
          {
            match: 'directions := [][2]int',
            note: 'right, down, left, up',
            tone: 'orange',
            role: 'setup',
            why: 'This order sets which neighbour is asked first: from oath’s o, right is the a, so the first side tried already works.',
          },
          {
            match: 'var search func(int, int, int) bool',
            note: 'name the search first…',
            tone: 'purple',
            role: 'setup',
            why: 'Declaring it before writing it lets the closure call itself.',
          },
          {
            match: 'search = func(row, column, index int) bool',
            note: '…can letter index sit here?',
            tone: 'purple',
            role: 'recurse',
            why: 'Asks one square for one letter, then asks its neighbours for the rest.',
          },
          {
            match: 'if index == len(word)',
            note: 'every letter matched: yes!',
            tone: 'green',
            role: 'guard',
            why: 'Checked before the edges, so the step after the last letter, like right of oath’s h, needs no real square.',
          },
          {
            match: 'return true',
            note: 'the whole word is spelled',
            tone: 'green',
            role: 'result',
            why: 'Right of oath’s h, index 4 equals len("oath"), so this call says yes without reading a square.',
          },
          {
            match: 'if row < 0 || row >= rows',
            note: 'off the page…',
            tone: 'red',
            role: 'guard',
            why: 'Off the page means no letter here.',
          },
          {
            match: 'visited[row][column] || board[row][column] != word[index]',
            note: '…ticked, or the wrong letter: no',
            tone: 'red',
            role: 'guard',
            why: 'A ticked square is already in the word, and a wrong letter can’t spell it.',
          },
          {
            match: 'return false',
            note: 'no: this square can’t help',
            tone: 'red',
            role: 'result',
            why: 'From oath’s first a, right is another a, not t, so that call says no and the next side is tried.',
          },
          {
            match: 'visited[row][column] = true',
            note: 'tick the square',
            tone: 'purple',
            role: 'store',
            why: 'The square is part of the path while its neighbours are asked.',
          },
          {
            match: 'for _, direction := range directions',
            note: 'try each side for the next letter',
            tone: 'orange',
            role: 'loop',
            why: 'One side at a time: right, down, left, up.',
          },
          {
            match: 'if search(row+direction[0], column+direction[1], index+1)',
            note: 'did that side spell the rest?',
            tone: 'orange',
            role: 'recurse',
            why: 'The neighbour must hold the next letter and lead to the rest of the word.',
          },
          {
            match: 'visited[row][column] = false',
            note: 'rub out the tick, even on success',
            tone: 'purple',
            role: 'store',
            why: 'The grid is not used after a find, but clearing it keeps each call tidy.',
          },
          {
            match: 'return true',
            note: 'pass the yes up',
            tone: 'purple',
            role: 'result',
            why: 'h said yes, so t, a and o each say yes in turn, and the hunt for oath ends.',
          },
          {
            match: 'visited[row][column] = false',
            note: 'dead end: rub out the tick',
            tone: 'purple',
            role: 'store',
            why: 'Untick so other paths can use this square.',
          },
          {
            match: 'return false',
            note: 'no side worked: no',
            tone: 'purple',
            role: 'result',
            why: 'eat’s e at (1,0) has no a on any side, so it says no and the hunt moves to the next start.',
          },
          {
            match: 'for row := 0; row < rows',
            note: 'every square is a start',
            tone: 'blue',
            role: 'loop',
            why: 'The word could start on any square.',
          },
          {
            match: 'for column := 0; column < columns',
            note: 'every square in the row',
            tone: 'blue',
            role: 'loop',
            why: 'So every square gets a turn as the start.',
          },
          {
            match: 'if search(row, column, 0)',
            note: 'stop at the first find',
            tone: 'green',
            role: 'guard',
            why: 'One path is enough to say yes.',
          },
          {
            match: 'return true',
            note: 'found: the word is on the page',
            tone: 'green',
            role: 'result',
            why: 'oath’s search from (0,0) said yes, so wordExists stops at the first start.',
          },
          {
            match: 'return false',
            note: 'no start worked: not there',
            tone: 'red',
            role: 'result',
            why: 'pea tried all 16 squares and none was a p, so it is not added.',
          },
        ],
        cost: {
          time: 'a full hunt for each of W words: O(W·R·C·4^L)',
          space: 'a visited grid, L calls deep, the answers: O(R·C+L+W)',
        },
      },
    },
  ],
};

export default spec;
