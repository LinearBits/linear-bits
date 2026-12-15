import type { ArrayScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: books [[1,1],[2,3],[2,3],[1,1],[1,1]], shelfWidth = 4 → 5, the reference example.
 * best(k) = shortest bookcase for books k..5 (place(k − 1) in the code); the last box,
 * "after book 5", is place(5) = 0. Instrumented trace of place:
 *   place(book 1) → book 1 alone → place(2) → place(3) → place(4) → place(5) → end = 0
 *   best(5) = 1 + 0 = 1
 *   best(4): {4} 1 + 1 = 2, {4,5} 1 + 0 = 1 → 1
 *   best(3): {3} 3 + 1 = 4, {3,4} 3 + memo best(5) 1 = 4, {3,4,5} 3 + 0 = 3 → 3
 *   best(2): {2} 3 + 3 = 6, {2,3} 3 + memo best(4) 1 = 4, {2,3,4} width 5 → stop → 4
 *   best(1): {1} 1 + 4 = 5, {1,2} 3 + memo best(3) 3 = 6, {1,2,3} width 5 → stop → 5
 * Three notebook reads. Shelves: book 1 | books 2–3 | books 4–5 = 1 + 3 + 1.
 */

const e = '';
const thick: SpecCell[] = [1, 2, 2, 1, 1, e];
const tall: SpecCell[] = [1, 3, 3, 1, 1, e];

const shelf = (best: SpecCell[]): Omit<ArrayScene, 'frames' | 'headline'> => ({
  kind: 'array',
  showIndex: false,
  rows: [
    { label: 'thick', values: thick },
    { label: 'tall', values: tall },
    { label: 'best', values: best },
  ],
});

const spec: ScribbleSpec = {
  itemId: 'imp-62-filling-bookcase-shelves',
  solution: {
    approachId: 'top-down-shelf-breaks',
    label: 'Top-down shelf breaks',
    file: 'variants/top-down-shelves.go',
  },
  title: 'Bookcase Shelves from the first shelf',
  kicker: 'Pick where the first shelf ends, ask about the rest, and note every answer',
  steps: [
    {
      id: 'story',
      label: 'The bookcase',
      title: 'Build the shortest bookcase',
      tone: 'teal',
      body: [
        'You are moving five books into a bookcase, **in order** — no shuffling. Every shelf is [[orange|4 wide]].',
        'A shelf is as tall as its **tallest** book. Where should each shelf end so the whole bookcase is as short as possible?',
      ],
      note: 'Books as (thick, tall): (1,1) (2,3) (2,3) (1,1) (1,1).',
      scene: {
        kind: 'story',
        headline: 'Same books, same order — how short?',
        props: [
          { icon: 'book', label: 'Five books', sub: 'kept in order', tone: 'blue' },
          { icon: 'shelf', label: 'Shelves', sub: '4 wide each', tone: 'orange', badge: '4' },
          { icon: 'magnifier', label: 'Total height', sub: 'as small as can be', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: fill the first shelf, then ask about the rest.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'The last shelf, or the first?',
      tone: 'pink',
      body: [
        'The main way fills a row from the left: dp[i] is the best bookcase for books 1 to i, found by trying where the **last** shelf starts.',
        'This way starts at the front. The [[orange|first shelf]] holds book 1, or books 1–2, or more while they fit. For each choice, [[pink|ask]] for the best way to shelve the books after it, and write that answer in a [[green|notebook]].',
      ],
      note: 'The same work, mirrored. It also keeps a stack of waiting questions — up to one per book.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to cut the books into shelves',
        cards: [
          {
            title: 'Fill the dp row',
            lines: ['dp[i]: books 1 to i', 'try each last-shelf start', 'the main way'],
            value: 'O(n²)',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'First shelf',
            lines: ['first shelf: book 1 to …?', 'ask for the rest', 'note every answer'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'n = the number of books. We follow the first shelf.',
      },
    },
    {
      id: 'first-shelf',
      label: 'The first shelf',
      title: 'Choose where the first shelf ends',
      tone: 'orange',
      body: [
        'The [[orange|first shelf]] starts at book 1. It can end after book 1, after book 2, … — until the books get too wide.',
        'Each choice costs that shelf’s height **plus** the best bookcase for the books that are left. The box under a book in the [[green|best]] row will hold “the best for this book and all after it”.',
      ],
      note: 'best(1) = smallest of (first shelf’s height + best(first book left over)).',
      scene: {
        ...shelf([e, e, e, e, e, 0]),
        headline: 'Books 1–5, then “nothing left”',
        frames: [
          {
            hint: 'First shelf = book 1 alone: height 1. Then shelve books 2–5 as well as possible.',
            pointers: [{ row: 2, at: 1, label: 'rest', tone: 'pink' }],
            marks: [
              { from: 0, tone: 'orange', style: 'bracket' },
              { row: 2, from: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'shelf', value: 'book 1, tall 1', tone: 'orange' },
              { label: 'then', value: 'best from book 2', tone: 'pink' },
            ],
          },
          {
            hint: 'First shelf = books 1–2: width 3, height 3. Then the best for books 3–5.',
            pointers: [{ row: 2, at: 2, label: 'rest', tone: 'pink' }],
            marks: [
              { from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { row: 2, from: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'shelf', value: 'books 1–2, tall 3', tone: 'orange' },
              { label: 'then', value: 'best from book 3', tone: 'pink' },
            ],
          },
          {
            hint: 'Books 1–3 would be width 5, more than 4. Too wide: stop trying.',
            marks: [
              { from: 0, to: 2, tone: 'red', style: 'bracket' },
              { from: 2, tone: 'red', style: 'cross' },
              { row: 2, from: 5, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'width', value: '5 > 4', tone: 'red' }],
            say: { text: 'best(1) = smallest of: 1 + best(2), 3 + best(3)', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'dive',
      label: 'The dive',
      title: 'Questions pile up',
      tone: 'blue',
      body: [
        'The code asks about book 1 first. The notebook is empty, so it tries book 1 alone and [[pink|asks]] about books 2–5 — then waits.',
        'That question does the same: book 2 alone, ask about 3–5. Down it goes, one book at a time, until no books are left.',
      ],
      note: 'The box after book 5 is a rule, not a notebook entry: no books left means height 0.',
      scene: {
        ...shelf([e, e, e, e, e, 0]),
        headline: 'Each question tries one book alone first',
        frames: [
          {
            hint: 'Ask: best from book 1. Nothing is written yet, so it gets to work.',
            pointers: [{ row: 2, at: 0, label: 'ask', tone: 'pink' }],
            marks: [{ row: 2, from: 5, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Book 1 alone → ask from book 2. Book 2 alone → ask from 3. Then from 4, then 5.',
            pointers: [{ row: 2, at: 4, label: 'ask', tone: 'pink' }],
            marks: [{ row: 2, from: 5, tone: 'green', style: 'fill' }],
            hops: [
              { row: 2, from: 0, to: 1, tone: 'blue' },
              { row: 2, from: 1, to: 2, tone: 'blue' },
              { row: 2, from: 2, to: 3, tone: 'blue' },
              { row: 2, from: 3, to: 4, tone: 'blue' },
            ],
            board: [{ label: 'waiting', value: 'from 1, 2, 3, 4', tone: 'yellow' }],
          },
          {
            hint: 'Book 5 alone → ask about the books after book 5. There are none: height 0.',
            pointers: [{ row: 2, at: 5, label: 'ask', tone: 'pink' }],
            marks: [
              { from: 4, tone: 'orange', style: 'bracket' },
              { row: 2, from: 5, tone: 'green', style: 'fill' },
              { row: 2, from: 5, tone: 'green', style: 'ring' },
            ],
            hops: [{ row: 2, from: 4, to: 5, tone: 'blue' }],
            board: [{ label: 'waiting', value: 'from 1, 2, 3, 4, 5', tone: 'yellow' }],
            say: { text: 'no books left → 0', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'back',
      label: 'Answers come back',
      title: 'The last books get their answers',
      tone: 'green',
      body: [
        'Now the answers come back. Each waiting question also tries **longer** first shelves, keeps the shortest total, and [[green|writes it down]] before handing it back.',
      ],
      note: 'The hop shows which box the shelf builds on.',
      scene: {
        ...shelf([e, e, e, e, e, 0]),
        headline: 'best = shortest bookcase from this book on',
        frames: [
          {
            hint: 'From book 5: book 5 alone, height 1, + nothing left (0) = 1. Write 1.',
            values: [thick, tall, [e, e, e, e, 1, 0]],
            pointers: [{ row: 2, at: 4, label: 'write', tone: 'green' }],
            marks: [
              { from: 4, tone: 'orange', style: 'bracket' },
              { row: 2, from: 4, tone: 'green', style: 'fill' },
            ],
            hops: [{ row: 2, from: 5, to: 4, tone: 'orange', label: '+1' }],
            board: [{ label: 'book 5', value: '1 + 0 = 1', tone: 'orange' }],
          },
          {
            hint: 'From book 4: book 4 alone → 1 + 1 = 2.',
            pointers: [{ row: 2, at: 3, label: 'ask', tone: 'pink' }],
            marks: [{ from: 3, tone: 'orange', style: 'bracket' }],
            hops: [{ row: 2, from: 4, to: 3, tone: 'orange', label: '+1' }],
            board: [{ label: 'book 4', value: '1 + 1 = 2', tone: 'orange' }],
          },
          {
            hint: 'Books 4–5: width 2, height 1, + nothing left (0) = 1. Better! Write 1.',
            values: [thick, tall, [e, e, e, 1, 1, 0]],
            pointers: [{ row: 2, at: 3, label: 'write', tone: 'green' }],
            marks: [
              { from: 3, to: 4, tone: 'orange', style: 'bracket' },
              { row: 2, from: 3, tone: 'green', style: 'fill' },
            ],
            hops: [{ row: 2, from: 5, to: 3, tone: 'orange', label: '+1' }],
            board: [
              { label: 'book 4', value: '1 + 1 = 2' },
              { label: 'books 4–5', value: '1 + 0 = 1', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'book-3',
      label: 'From book 3',
      title: 'Book 3 reads the notebook',
      tone: 'purple',
      body: [
        'From book 3 there are three first shelves to try. The middle one needs “best from book 5” — which is [[purple|already written]]. One look, no new questions.',
      ],
      note: 'Purple ring = a notebook read. Without the notebook, that box would be worked out again.',
      scene: {
        ...shelf([e, e, e, 1, 1, 0]),
        headline: 'From book 3: three first shelves',
        frames: [
          {
            hint: 'Book 3 alone: height 3, + best from book 4 (1) = 4.',
            pointers: [{ row: 2, at: 2, label: 'ask', tone: 'pink' }],
            marks: [{ from: 2, tone: 'orange', style: 'bracket' }],
            hops: [{ row: 2, from: 3, to: 2, tone: 'orange', label: '+3' }],
            board: [{ label: 'book 3', value: '3 + 1 = 4', tone: 'orange' }],
          },
          {
            hint: 'Books 3–4: width 3, height 3, + best from book 5 — already written: 1 → 4.',
            pointers: [{ row: 2, at: 2, label: 'ask', tone: 'pink' }],
            marks: [
              { from: 2, to: 3, tone: 'orange', style: 'bracket' },
              { row: 2, from: 4, tone: 'purple', style: 'ring' },
            ],
            hops: [{ row: 2, from: 4, to: 2, tone: 'purple', label: '+3' }],
            board: [
              { label: 'book 3', value: '3 + 1 = 4' },
              { label: 'books 3–4', value: '3 + 1 = 4', tone: 'purple' },
            ],
          },
          {
            hint: 'Books 3–5: width 4 fits exactly. Height 3, + nothing left (0) = 3. Write 3.',
            values: [thick, tall, [e, e, 3, 1, 1, 0]],
            pointers: [{ row: 2, at: 2, label: 'write', tone: 'green' }],
            marks: [
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
              { row: 2, from: 2, tone: 'green', style: 'fill' },
            ],
            hops: [{ row: 2, from: 5, to: 2, tone: 'orange', label: '+3' }],
            board: [
              { label: 'book 3', value: '4' },
              { label: 'books 3–4', value: '4' },
              { label: 'books 3–5', value: '3 + 0 = 3', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'books-2-1',
      label: 'Books 2 and 1',
      title: 'Back to the first question',
      tone: 'green',
      body: [
        'Book 2 and then book 1 finish the same way. Each one’s second try lands on a box that is [[purple|already written]].',
        'The third try is always too wide here, because the two tall books are 2 thick each.',
      ],
      note: 'Three notebook reads in all: from books 3, 2 and 1.',
      scene: {
        ...shelf([e, e, 3, 1, 1, 0]),
        headline: 'From book 2, then from book 1',
        frames: [
          {
            hint: 'From book 2: book 2 alone, height 3, + best from book 3 (3) = 6.',
            pointers: [{ row: 2, at: 1, label: 'ask', tone: 'pink' }],
            marks: [{ from: 1, tone: 'orange', style: 'bracket' }],
            hops: [{ row: 2, from: 2, to: 1, tone: 'orange', label: '+3' }],
            board: [{ label: 'book 2', value: '3 + 3 = 6', tone: 'orange' }],
          },
          {
            hint: 'Books 2–3: width 4, height 3, + best from 4 (read: 1) = 4. Book 4 won’t fit. Write 4.',
            values: [thick, tall, [e, 4, 3, 1, 1, 0]],
            pointers: [{ row: 2, at: 1, label: 'write', tone: 'green' }],
            marks: [
              { from: 1, to: 2, tone: 'orange', style: 'bracket' },
              { row: 2, from: 3, tone: 'purple', style: 'ring' },
              { row: 2, from: 1, tone: 'green', style: 'fill' },
            ],
            hops: [{ row: 2, from: 3, to: 1, tone: 'purple', label: '+3' }],
            board: [
              { label: 'book 2', value: '6' },
              { label: 'books 2–3', value: '3 + 1 = 4', tone: 'purple' },
              { label: 'books 2–4', value: 'too wide', tone: 'red' },
            ],
          },
          {
            hint: 'From book 1: book 1 alone, height 1, + best from book 2 (4) = 5.',
            pointers: [{ row: 2, at: 0, label: 'ask', tone: 'pink' }],
            marks: [{ from: 0, tone: 'orange', style: 'bracket' }],
            hops: [{ row: 2, from: 1, to: 0, tone: 'orange', label: '+1' }],
            board: [{ label: 'book 1', value: '1 + 4 = 5', tone: 'orange' }],
          },
          {
            hint: 'Books 1–2: height 3, + best from 3 (read: 3) = 6. Book 3 won’t fit. Write 5!',
            values: [thick, tall, [5, 4, 3, 1, 1, 0]],
            pointers: [{ row: 2, at: 0, label: 'write', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'bracket' },
              { row: 2, from: 2, tone: 'purple', style: 'ring' },
              { row: 2, from: 0, tone: 'pink', style: 'fill' },
              { row: 2, from: 0, tone: 'pink', style: 'ring' },
            ],
            hops: [{ row: 2, from: 2, to: 0, tone: 'purple', label: '+3' }],
            board: [
              { label: 'book 1', value: '5', tone: 'pink' },
              { label: 'books 1–2', value: '3 + 3 = 6', tone: 'purple' },
              { label: 'books 1–3', value: 'too wide', tone: 'red' },
            ],
            say: { text: 'best from book 1 = 5 — the whole bookcase', tone: 'pink' },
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
        'The first box says [[pink|5]]. Follow the winning choices: book 1 alone, then from book 2 the shelf books 2–3, then from book 4 the shelf books 4–5.',
        'Heights 1 + 3 + 1 = 5 — the same bookcase the main way finds.',
      ],
      note: 'Answer: 5. The code only keeps the heights; we followed the shelves by hand.',
      scene: {
        ...shelf([5, 4, 3, 1, 1, 0]),
        headline: 'Three shelves: 1 + 3 + 1',
        frames: [
          {
            hint: 'Shelf 1: book 1 (height 1). Shelf 2: books 2–3 (3). Shelf 3: books 4–5 (1).',
            marks: [
              { from: 0, tone: 'teal', style: 'bracket' },
              { from: 1, to: 2, tone: 'orange', style: 'bracket' },
              { from: 3, to: 4, tone: 'purple', style: 'bracket' },
              { row: 2, from: 0, tone: 'pink', style: 'fill' },
              { row: 2, from: 0, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { row: 2, from: 0, to: 1, tone: 'teal' },
              { row: 2, from: 1, to: 3, tone: 'orange' },
              { row: 2, from: 3, to: 5, tone: 'purple' },
            ],
            board: [
              { label: 'answer', value: '5', tone: 'pink' },
              { label: 'shelves', value: '1 + 3 + 1', tone: 'green' },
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
        'memo is the best row, with −1 for “not asked yet”. place(start) is one question: the shortest bookcase from book start on. The loop over end grows the first shelf one book at a time.',
      ],
      note: 'The code counts books from 0, so place(0) is “from book 1”.',
      scene: {
        kind: 'code',
        code: 'func minHeightShelves(books [][]int, shelfWidth int) int {\n\tmemo := make([]int, len(books))\n\tfor index := range memo {\n\t\tmemo[index] = -1\n\t}\n\tvar place func(start int) int\n\tplace = func(start int) int {\n\t\tif start == len(books) {\n\t\t\treturn 0\n\t\t}\n\t\tif memo[start] != -1 {\n\t\t\treturn memo[start]\n\t\t}\n\t\twidth, height, best := 0, 0, 1<<30\n\t\tfor end := start; end < len(books); end++ {\n\t\t\twidth += books[end][0]\n\t\t\tif width > shelfWidth {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tif books[end][1] > height {\n\t\t\t\theight = books[end][1]\n\t\t\t}\n\t\t\tcandidate := height + place(end+1)\n\t\t\tif candidate < best {\n\t\t\t\tbest = candidate\n\t\t\t}\n\t\t}\n\t\tmemo[start] = best\n\t\treturn best\n\t}\n\treturn place(0)\n}\n',
        notes: [
          {
            match: 'memo := make([]int, len(books))',
            note: 'the notebook: one box per book',
            tone: 'green',
            role: 'setup',
            why: 'The only thing that changes between questions is which book starts the next shelf, so one box per book is enough.',
          },
          {
            match: 'for index := range memo',
            note: 'go over every box…',
            tone: 'purple',
            role: 'loop',
            why: 'Go fills a new slice with 0, which looks like a real height, so every box needs a marker first.',
          },
          {
            match: 'memo[index] = -1',
            note: '−1 = not asked yet',
            tone: 'purple',
            role: 'store',
            why: 'No bookcase is −1 tall, so −1 can safely mean "nobody worked this out yet".',
          },
          {
            match: 'var place func(start int) int',
            note: 'name the helper first',
            tone: 'purple',
            role: 'setup',
            why: 'Declaring it first lets the closure call itself for the books after each shelf.',
          },
          {
            match: 'place = func(start int) int',
            note: 'shortest case for books start..',
            tone: 'purple',
            role: 'recurse',
            why: 'Each call answers one question: the shortest bookcase for the books from start to the end.',
          },
          {
            match: 'if start == len(books)',
            note: 'no books left: height 0',
            tone: 'green',
            role: 'guard',
            why: 'The box "after book 5" — nothing left to shelve adds no height, and every chain of asks ends here.',
          },
          {
            match: 'return 0',
            note: 'no books left: 0 tall',
            tone: 'green',
            role: 'result',
            why: 'place(5), after book 5, adds no height; best(5) = 1 + 0 = 1 is built on this 0.',
          },
          {
            match: 'if memo[start] != -1',
            note: 'written already? read it',
            tone: 'purple',
            role: 'lookup',
            why: 'best(5), best(4) and best(3) are asked again by longer shelves; three reads skip three re-solves.',
          },
          {
            match: 'return memo[start]',
            note: 'hand back the written height',
            tone: 'purple',
            role: 'result',
            why: 'A hit returns at once: shelf {2,3} reads best(4) = 1 without trying books 4 and 5 again — three such reads here.',
          },
          {
            match: 'width, height, best := 0, 0, 1<<30',
            note: 'empty shelf, no best yet',
            tone: 'orange',
            role: 'setup',
            why: 'The first shelf starts empty and grows book by book; best starts huge so any real total beats it.',
          },
          {
            match: 'for end := start; end < len(books); end++',
            note: 'the first shelf ends at book end',
            tone: 'orange',
            role: 'loop',
            why: 'Top-down picks where the first shelf breaks; every break is tried and the rest is handed to place.',
          },
          {
            match: 'width += books[end][0]',
            note: 'slide one more book on',
            tone: 'orange',
            role: 'update',
            why: 'The shelf now holds books start..end, so its width grows by this book’s thickness.',
          },
          {
            match: 'if width > shelfWidth',
            note: 'too wide: stop growing the shelf',
            tone: 'red',
            role: 'guard',
            why: 'Books 2, 3 and 4 measure 5 > 4; adding more books only gets wider, so no longer shelf can fit either.',
          },
          {
            match: 'break',
            note: 'no wider shelf can fit',
            tone: 'red',
            role: 'guard',
            why: 'Leaving the loop early saves trying shelves that are already too wide.',
          },
          {
            match: 'if books[end][1] > height',
            note: 'taller than the shelf so far?',
            tone: 'orange',
            role: 'compare',
            why: 'A shelf has to be as tall as its tallest book, so only a taller book changes it.',
          },
          {
            match: 'height = books[end][1]',
            note: 'shelf height = its tallest book',
            tone: 'orange',
            role: 'update',
            why: 'Books 2 and 3 are 3 tall, so the shelf holding them becomes 3.',
          },
          {
            match: 'candidate := height + place(end+1)',
            note: 'this shelf + ask about the rest',
            tone: 'pink',
            role: 'recurse',
            why: 'With the first shelf fixed, the rest is the same question from book end+1 — answered by a call, or the notebook.',
          },
          {
            match: 'if candidate < best',
            note: 'shorter than the best break?',
            tone: 'pink',
            role: 'compare',
            why: 'Each break gives a total height; we want the smallest one.',
          },
          {
            match: 'best = candidate',
            note: 'keep the shorter bookcase',
            tone: 'pink',
            role: 'update',
            why: 'For book 1, the shelf {1} gives 1 + 4 = 5, which beats {1,2} at 6.',
          },
          {
            match: 'memo[start] = best',
            note: 'write the shortest total down',
            tone: 'green',
            role: 'store',
            why: 'The next time a shelf ends just before this book, the answer is waiting.',
          },
          {
            match: 'return best',
            note: 'hand the shortest total back',
            tone: 'green',
            role: 'result',
            why: 'The caller adds its own shelf on top of this; best(2) hands 4 back to book 1, whose shelf {1} gives 1 + 4 = 5.',
          },
          {
            match: 'return place(0)',
            note: 'the first question: from book 1',
            tone: 'pink',
            role: 'result',
            why: 'All five books from the start: book 1 | books 2–3 | books 4–5 = [[pink|5]].',
          },
        ],
        cost: {
          time: 'each book tries first shelves after it → O(n²)',
          space: 'the notebook + waiting questions → O(n)',
        },
      },
    },
  ],
};

export default spec;
