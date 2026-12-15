import type { GraphFrame, GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example (the classic board; "rain" dropped from the word list so the trie fits):
 *   o a a n
 *   e t a e
 *   i h k r
 *   i f l v    words ["oath", "pea", "eat"] → ["oath", "eat"].
 * Instrumented trace of the catalog solution (sides tried down, up, right, left):
 *   (0,0) o → trie o; down (1,0) e ✗, up off, right (0,1) a → oa; down (1,1) t → oat;
 *     down (2,1) h → oath: FOUND oath; its sides f, #, k, i ✗ (oath has no children);
 *     back in oat: up #, right (1,2) a ✗, left (1,0) e ✗; back in oa: up off, right (0,2) a ✗.
 *   (0,1) a, (0,2) a, (0,3) n: no root child.  (1,0) e → trie e; sides i, o, t ✗, left off.
 *   (1,1) t, (1,2) a: no root child.  (1,3) e → e; down r ✗, up n ✗, right off,
 *     left (1,2) a → ea; down k ✗, up a ✗, right #, left (1,1) t → eat: FOUND eat;
 *     its sides h, a, #, e ✗.  Rows 2–3 hold no o, p or e. "pea" needs a p: never found.
 */

const board = [
  ['o', 'a', 'a', 'n'],
  ['e', 't', 'a', 'e'],
  ['i', 'h', 'k', 'r'],
  ['i', 'f', 'l', 'v'],
];

const withMarks = (...cells: [number, number][]) =>
  board.map((row, r) =>
    row.map((letter, c) => (cells.some(([y, x]) => y === r && x === c) ? '#' : letter)),
  );

const sheet: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3'],
};

const chips = (trie: string, found: number) => [
  { label: 'trie at', value: trie, tone: 'purple' as const },
  { label: 'found', value: String(found), tone: 'green' as const },
];

const letters: Record<string, string> = {
  R: 'top',
  o: 'o',
  oa: 'a',
  oat: 't',
  oath: 'h',
  p: 'p',
  pe: 'e',
  pea: 'a',
  e: 'e',
  ea: 'a',
  eat: 't',
};
const labelsFor = (shown: string[]) =>
  Object.fromEntries(Object.entries(letters).filter(([id]) => shown.includes(id)));
const ALL = Object.keys(letters);
const trieFrame = (shown: string[]): Pick<GraphFrame, 'hide' | 'labels'> => ({
  hide: ALL.filter((id) => !shown.includes(id)),
  labels: labelsFor(shown),
});

const OATH = ['R', 'o', 'oa', 'oat', 'oath'];
const PEA = ['p', 'pe', 'pea'];
const EAT = ['e', 'ea', 'eat'];

const spec: ScribbleSpec = {
  itemId: 'imp-45-word-search-ii',
  title: 'How Word Search II works',
  kicker: 'A letter puzzle, a word list, and one tree that hunts every word at once',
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
        footer: 'Same sliding rules as one-word search, many words.',
      },
    },
    {
      id: 'two-ways',
      label: 'One hunt per word?',
      title: 'Hunt each word on its own?',
      tone: 'pink',
      body: [
        'The obvious plan: run a one-word search for oath, then again for pea, then again for eat. Each hunt walks the whole page.',
        'With a long list, that is the same page walked again and again. Better: put all the words into **one tree** and walk the page **once**, following every word at the same time.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Walk the page once, not once per word',
        cards: [
          {
            title: 'A hunt per word',
            lines: ['3 words → 3 full hunts', '1000 words → 1000 hunts', 'same squares again'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'One word tree',
            lines: ['all words in one tree', 'walk the page once', 'stop when no branch'],
            value: 'fast',
            tone: 'green',
            icon: 'tree',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'trie',
      label: 'Build the word tree',
      title: 'Put every word into one tree',
      tone: 'purple',
      body: [
        'This tree is called a **trie**. Each step down is one letter, so a path from the top spells the start of a word.',
        'Where a whole word ends, the node keeps the word, shown as a [[green|tag]]. While walking the page, the trie tells us which letters may come next.',
      ],
      note: 'If the trie has no branch for the next letter, no word on the list can continue, so the walk stops.',
      scene: {
        kind: 'graph',
        headline: 'One letter per step down',
        nodes: [
          { id: 'R', x: 50, y: 0 },
          { id: 'o', x: 15, y: 25 },
          { id: 'oa', x: 15, y: 50 },
          { id: 'oat', x: 15, y: 75 },
          { id: 'oath', x: 15, y: 100 },
          { id: 'p', x: 50, y: 25 },
          { id: 'pe', x: 50, y: 50 },
          { id: 'pea', x: 50, y: 75 },
          { id: 'e', x: 85, y: 25 },
          { id: 'ea', x: 85, y: 50 },
          { id: 'eat', x: 85, y: 75 },
        ],
        edges: [
          { from: 'R', to: 'o' },
          { from: 'o', to: 'oa' },
          { from: 'oa', to: 'oat' },
          { from: 'oat', to: 'oath' },
          { from: 'R', to: 'p' },
          { from: 'p', to: 'pe' },
          { from: 'pe', to: 'pea' },
          { from: 'R', to: 'e' },
          { from: 'e', to: 'ea' },
          { from: 'ea', to: 'eat' },
        ],
        frames: [
          {
            hint: 'Add oath: o, a, t, h — four new nodes, and h keeps the word.',
            ...trieFrame(OATH),
            nodes: { R: 'visited', o: 'visited', oa: 'visited', oat: 'visited', oath: 'done' },
            tags: { oath: 'oath' },
          },
          {
            hint: 'Add pea: the top has no p yet, so a new branch grows.',
            ...trieFrame([...OATH, ...PEA]),
            nodes: { R: 'visited', p: 'visited', pe: 'visited', pea: 'done', oath: 'done' },
            tags: { oath: 'oath', pea: 'pea' },
          },
          {
            hint: 'Add eat: a third branch. The trie now holds all three words.',
            ...trieFrame([...OATH, ...PEA, ...EAT]),
            nodes: {
              R: 'visited',
              e: 'visited',
              ea: 'visited',
              eat: 'done',
              oath: 'done',
              pea: 'done',
            },
            tags: { oath: 'oath', pea: 'pea', eat: 'eat' },
            say: { text: 'from the top, only o, p or e can start a word', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk-oath',
      label: 'Follow o-a-t-h',
      title: 'The first square starts a word',
      tone: 'blue',
      body: [
        'Scan the page square by square. On each square, step down the trie by that letter. A square in use gets a [[purple|#]], just like in one-word search.',
        'The code tries the sides **down, up, right, left**, in that order.',
      ],
      note: 'After a word is found, the code wipes it from its trie node, so the same word is never added twice.',
      scene: {
        ...sheet,
        headline: 'Walking the trie and the page together',
        cells: board,
        frames: [
          {
            hint: 'The scan starts at (0, 0): o. The trie’s top has an o branch ✓',
            marks: [{ r: 0, c: 0, tone: 'green', style: 'ring' }],
            strip: { label: 'path', items: ['o'] },
            board: chips('o', 0),
          },
          {
            hint: 'Mark (0, 0). Down is e: no “oe” in the trie ✗. Up is off. Right is a: oa ✓',
            values: withMarks([0, 0]),
            marks: [
              { r: 1, c: 0, tone: 'red', style: 'cross' },
              { r: 0, c: 1, tone: 'green', style: 'ring' },
            ],
            arrows: [
              { from: [0, 0], to: [1, 0], tone: 'red', label: 'down' },
              { from: [0, 0], to: [0, 1], tone: 'green', label: 'right' },
            ],
            path: { cells: [[0, 0]], tone: 'purple' },
            strip: { label: 'path', items: ['o', 'a'] },
            board: chips('oa', 0),
          },
          {
            hint: 'Mark (0, 1). Down is t: oat ✓',
            values: withMarks([0, 0], [0, 1]),
            marks: [{ r: 1, c: 1, tone: 'green', style: 'ring' }],
            arrows: [{ from: [0, 1], to: [1, 1], tone: 'green', label: 'down' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
              ],
              tone: 'purple',
            },
            strip: { label: 'path', items: ['o', 'a', 't'] },
            board: chips('oat', 0),
          },
          {
            hint: 'Mark (1, 1). Down is h: oath ✓ — and a word ends there. Add oath!',
            values: withMarks([0, 0], [0, 1], [1, 1]),
            marks: [{ r: 2, c: 1, tone: 'green', style: 'fill' }],
            arrows: [{ from: [1, 1], to: [2, 1], tone: 'green', label: 'down' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [1, 1],
                [2, 1],
              ],
              tone: 'green',
            },
            strip: { label: 'path', items: ['o', 'a', 't', 'h'] },
            board: chips('oath', 1),
          },
          {
            hint: 'Mark (2, 1). Its sides are f, #, k, i — but oath has no branches below.',
            values: withMarks([0, 0], [0, 1], [1, 1], [2, 1]),
            marks: [
              { r: 3, c: 1, tone: 'red', style: 'cross' },
              { r: 2, c: 2, tone: 'red', style: 'cross' },
              { r: 2, c: 0, tone: 'red', style: 'cross' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [1, 1],
                [2, 1],
              ],
              tone: 'green',
            },
            strip: { label: 'path', items: ['o', 'a', 't', 'h'] },
            board: chips('oath', 1),
          },
          {
            hint: 'Back up: t’s other sides (#, a, e) and a’s (a) fit no branch. Rub out every #.',
            values: board,
            board: chips('top', 1),
            say: { text: 'found: oath', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-eat',
      label: 'Scan on, find e-a-t',
      title: 'Most squares stop at once',
      tone: 'orange',
      body: [
        'The scan moves on. A letter with no branch at the trie’s top (anything but o, p, e) is dropped in one look.',
        'An e has a branch, so the walk starts there — and keeps going only while the trie says “yes, a word can still continue”.',
      ],
      scene: {
        ...sheet,
        headline: 'Only o, p and e can start a word',
        cells: board,
        frames: [
          {
            hint: '(0, 1) a, (0, 2) a, (0, 3) n: the trie’s top has no a or n ✗',
            marks: [{ r: 0, c: 1, c2: 3, tone: 'red', style: 'cross' }],
            board: chips('top', 1),
          },
          {
            hint: '(1, 0) is e ✓ Mark it. The next letter must be a, but its sides are i, o, t ✗',
            values: withMarks([1, 0]),
            marks: [
              { r: 1, c: 0, tone: 'green', style: 'ring' },
              { r: 2, c: 0, tone: 'red', style: 'cross' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            arrows: [{ from: [1, 0], to: [0, 0], tone: 'red', label: 'up: o' }],
            strip: { label: 'path', items: ['e'] },
            board: chips('e', 1),
          },
          {
            hint: 'Rub out the #. (1, 1) t and (1, 2) a fit no branch ✗. (1, 3) is e ✓',
            values: board,
            marks: [
              { r: 1, c: 1, c2: 2, tone: 'red', style: 'cross' },
              { r: 1, c: 3, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'path', items: ['e'] },
            board: chips('e', 1),
          },
          {
            hint: 'Mark (1, 3). Down r ✗, up n ✗, right is off. Left is a: ea ✓',
            values: withMarks([1, 3]),
            marks: [
              { r: 2, c: 3, tone: 'red', style: 'cross' },
              { r: 0, c: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 2, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [1, 3], to: [1, 2], tone: 'green' }],
            path: { cells: [[1, 3]], tone: 'purple' },
            strip: { label: 'path', items: ['e', 'a'] },
            board: chips('ea', 1),
          },
          {
            hint: 'Mark (1, 2). Down k ✗, up a ✗, right is #. Left is t: eat ✓ — a word! Add eat.',
            values: withMarks([1, 3], [1, 2]),
            marks: [
              { r: 2, c: 2, tone: 'red', style: 'cross' },
              { r: 0, c: 2, tone: 'red', style: 'cross' },
              { r: 1, c: 1, tone: 'green', style: 'fill' },
            ],
            arrows: [{ from: [1, 2], to: [1, 1], tone: 'green' }],
            path: {
              cells: [
                [1, 3],
                [1, 2],
                [1, 1],
              ],
              tone: 'green',
            },
            strip: { label: 'path', items: ['e', 'a', 't'] },
            board: chips('eat', 2),
          },
          {
            hint: 'Mark (1, 1). Sides h, a, #, e: eat has no branches. Back up, rub out every #.',
            values: withMarks([1, 3], [1, 2], [1, 1]),
            path: {
              cells: [
                [1, 3],
                [1, 2],
                [1, 1],
              ],
              tone: 'green',
            },
            strip: { label: 'path', items: ['e', 'a', 't'] },
            board: chips('eat', 2),
          },
          {
            hint: 'Rows 2 and 3 hold no o, p or e, so every square there stops at once. Done!',
            values: board,
            marks: [{ r: 2, c: 0, r2: 3, c2: 3, tone: 'red', style: 'cross' }],
            board: chips('top', 2),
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
        'Two paths spell words: [[blue|oath]] runs right then down, [[orange|eat]] runs from right to left.',
        'pea is never found: there is no p anywhere on the page, so its trie branch is never even entered.',
      ],
      note: 'The two paths share the t at (1, 1). That is fine: each word is its own walk.',
      scene: {
        ...sheet,
        headline: 'Two words found, one missing',
        cells: board,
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'First build the trie from the word list. Then try every square as a start. btWordSearchII steps down the trie by the square’s letter and stops the moment there is no branch.',
      ],
      note: 'Each node has 26 slots, one per letter, so “is there a branch?” is a single look.',
      scene: {
        kind: 'code',
        code: "type trieNode struct {\n\tchildren [26]*trieNode\n\tword     string\n}\n\nfunc findWords(board [][]byte, words []string) []string {\n\troot := &trieNode{}\n\tfor _, w := range words {\n\t\tcur := root\n\t\tfor i := 0; i < len(w); i++ {\n\t\t\tidx := w[i] - 'a'\n\t\t\tif cur.children[idx] == nil {\n\t\t\t\tcur.children[idx] = &trieNode{}\n\t\t\t}\n\t\t\tcur = cur.children[idx]\n\t\t}\n\t\tcur.word = w\n\t}\n\tm, n := len(board), len(board[0])\n\tres := make([]string, 0)\n\tfor r := 0; r < m; r++ {\n\t\tfor c := 0; c < n; c++ {\n\t\t\tbtWordSearchII(board, m, n, r, c, root, &res)\n\t\t}\n\t}\n\treturn res\n}\n\nfunc btWordSearchII(board [][]byte, m, n, r, c int, node *trieNode, res *[]string) {\n\tif r < 0 || r >= m || c < 0 || c >= n || board[r][c] == '#' {\n\t\treturn\n\t}\n\tch := board[r][c]\n\tchild := node.children[ch-'a']\n\tif child == nil {\n\t\treturn\n\t}\n\tif child.word != \"\" {\n\t\t*res = append(*res, child.word)\n\t\tchild.word = \"\"\n\t}\n\tboard[r][c] = '#'\n\tbtWordSearchII(board, m, n, r+1, c, child, res)\n\tbtWordSearchII(board, m, n, r-1, c, child, res)\n\tbtWordSearchII(board, m, n, r, c+1, child, res)\n\tbtWordSearchII(board, m, n, r, c-1, child, res)\n\tboard[r][c] = ch\n}\n",
        notes: [
          {
            match: 'children [26]*trieNode',
            note: 'one slot per letter a–z',
            tone: 'purple',
            role: 'setup',
            why: 'Slot 0 is a, slot 25 is z, so stepping down by a letter is one array look.',
          },
          {
            match: 'word     string',
            note: 'set where a whole word ends',
            tone: 'green',
            role: 'setup',
            why: "Storing the word itself means we don't have to rebuild it from the path when we find it.",
          },
          {
            match: 'root := &trieNode{}',
            note: 'the top of the trie',
            tone: 'purple',
            role: 'setup',
            why: 'Every word hangs below this empty node.',
          },
          {
            match: 'for _, w := range words {',
            note: 'build the trie, word by word',
            tone: 'purple',
            role: 'loop',
            why: 'All words go into one tree, so one walk of the page hunts all of them at once.',
          },
          {
            match: 'cur := root',
            note: 'start each word at the top',
            tone: 'purple',
            role: 'setup',
            why: "Every word's path begins at the root.",
          },
          {
            match: 'for i := 0; i < len(w); i++ {',
            note: 'one step down per letter',
            tone: 'purple',
            role: 'loop',
            why: 'oath walks o → a → t → h.',
          },
          {
            match: "idx := w[i] - 'a'",
            note: 'which slot this letter uses',
            tone: 'purple',
            role: 'lookup',
            why: 'Turns a letter into 0–25 to pick its child slot.',
          },
          {
            match: 'if cur.children[idx] == nil {',
            note: 'no branch yet?',
            tone: 'purple',
            role: 'guard',
            why: 'Words with the same start share nodes; a new node is only made when the path is new.',
          },
          {
            match: 'cur.children[idx] = &trieNode{}',
            note: 'no branch yet? grow one',
            tone: 'purple',
            role: 'store',
            why: 'Grows the tree just enough to hold this letter.',
          },
          {
            match: 'cur = cur.children[idx]',
            note: 'step down to it',
            tone: 'purple',
            role: 'move',
            why: 'The next letter hangs below this one.',
          },
          {
            match: 'cur.word = w',
            note: 'tag the node where the word ends',
            tone: 'green',
            role: 'store',
            why: 'The tag is how the walk knows a whole word, not just a start of one, has been spelled.',
          },
          {
            match: 'm, n := len(board), len(board[0])',
            note: 'rows and columns of the page',
            tone: 'blue',
            role: 'setup',
            why: 'Needed to know where the page ends.',
          },
          {
            match: 'res := make([]string, 0)',
            note: 'the words found',
            tone: 'green',
            role: 'setup',
            why: 'Words are added in the order the scan finds them: oath, then eat.',
          },
          {
            match: 'for r := 0; r < m; r++ {',
            note: 'scan every row…',
            tone: 'blue',
            role: 'loop',
            why: 'Any square could start a word.',
          },
          {
            match: 'for c := 0; c < n; c++ {',
            note: '…and every column',
            tone: 'blue',
            role: 'loop',
            why: 'All 16 squares get a turn as a start.',
          },
          {
            match: 'btWordSearchII(board, m, n, r, c, root, &res)',
            note: 'every square is a start',
            tone: 'blue',
            role: 'recurse',
            why: "The walk starts at the trie's top, so a letter with no root branch (a, n, t…) is dropped in one look.",
          },
          {
            match: 'return res',
            note: '[oath eat]',
            tone: 'green',
            role: 'result',
            why: 'pea needs a p, and the page has none, so its branch is never entered.',
          },
          {
            match: "board[r][c] == '#' {",
            note: 'off the page or in use: stop',
            tone: 'red',
            role: 'guard',
            why: 'Each square may be used at most once per word, and # marks the squares on the current path.',
          },
          {
            match: 'return',
            note: 'dead end',
            tone: 'red',
            role: 'guard',
            why: 'Nothing to explore from outside the page or a square in use.',
          },
          {
            match: 'ch := board[r][c]',
            note: 'the letter on this square',
            tone: 'blue',
            role: 'lookup',
            why: 'Kept so it can be put back after the # mark.',
          },
          {
            match: "child := node.children[ch-'a']",
            note: 'step down the trie by it',
            tone: 'purple',
            role: 'lookup',
            why: 'From node o, the square a gives child oa.',
          },
          {
            match: 'if child == nil {',
            note: 'no trie branch: no word continues',
            tone: 'red',
            role: 'guard',
            why: 'No word in the list starts like this path, so the search stops at once.',
          },
          {
            match: 'return',
            note: 'stop here',
            tone: 'red',
            role: 'guard',
            why: 'This is the pruning that makes most squares cost one look.',
          },
          {
            match: 'if child.word != "" {',
            note: 'a word ends here: found!',
            tone: 'green',
            role: 'compare',
            why: 'The node has a tag, so the path spells a whole word, like oath.',
          },
          {
            match: '*res = append(*res, child.word)',
            note: 'add the word',
            tone: 'green',
            role: 'push',
            why: 'The tag holds the word, so it can be added directly.',
          },
          {
            match: 'child.word = ""',
            note: 'wipe it, so it is added once',
            tone: 'green',
            role: 'update',
            why: 'The same word may be spelled by another path; wiping the tag stops a second copy.',
          },
          {
            match: "board[r][c] = '#'",
            note: 'mark the square in use',
            tone: 'purple',
            role: 'store',
            why: 'Stops the path from stepping back on this square.',
          },
          {
            match: 'r+1, c, child, res)',
            note: 'try down',
            tone: 'orange',
            role: 'recurse',
            why: 'Sides go down, up, right, left; from t in oat, down reaches h.',
          },
          {
            match: 'r-1, c, child, res)',
            note: 'try up',
            tone: 'orange',
            role: 'recurse',
            why: 'Unlike one-word search all four sides are tried: another word could still be found.',
          },
          {
            match: 'r, c+1, child, res)',
            note: 'try right',
            tone: 'orange',
            role: 'recurse',
            why: 'From o at (0, 0), right is the a of oath.',
          },
          {
            match: 'r, c-1, child, res)',
            note: 'try left',
            tone: 'orange',
            role: 'recurse',
            why: 'eat runs right to left: e, then left to a, then left to t.',
          },
          {
            match: 'board[r][c] = ch',
            note: 'rub out the #',
            tone: 'purple',
            role: 'store',
            why: 'Puts the letter back so other paths and other starts can use this square.',
          },
        ],
        cost: {
          time: 'm × n starts, ≤ 4 · 3^(L−1) steps each, L = longest word',
          space: 'the trie: one node per letter of all words',
        },
      },
    },
  ],
};

export default spec;
