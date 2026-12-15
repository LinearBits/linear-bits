import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: books [[1,1],[2,3],[2,3],[1,1],[1,1]], shelfWidth = 4 → 5. */

const inf = '∞';
const thick = ['', 1, 2, 2, 1, 1];
const tall = ['', 1, 3, 3, 1, 1];

const shelf = (dp: (number | string)[]): Omit<ArrayScene, 'frames' | 'headline'> => ({
  kind: 'array',
  rows: [
    { label: 'thick', values: thick },
    { label: 'tall', values: tall },
    { label: 'dp', values: dp },
  ],
});

const spec: ScribbleSpec = {
  itemId: 'imp-62-filling-bookcase-shelves',
  title: 'How Filling Bookcase Shelves works',
  kicker: 'Five books in a row, shelves 4 wide, and a bookcase that should stay short',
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
        footer: 'Shelf height = its tallest book.',
      },
    },
    {
      id: 'cram',
      label: 'Cram each shelf?',
      title: 'Cram each shelf full?',
      tone: 'pink',
      body: [
        'The obvious idea: cram as many books as fit onto each shelf, then start the next one.',
        'Books 1–2 fill shelf one (height 3), books 3–5 fill shelf two (height 3): total **6**. A smarter split gets **5**.',
      ],
      note: 'Putting both tall books on one shelf means only one shelf has to be tall.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to shelve the same books',
        cards: [
          {
            title: 'Cram them in',
            lines: ['shelf 1: books 1–2 → 3', 'shelf 2: books 3–5 → 3', 'two tall shelves'],
            value: '6',
            tone: 'red',
            icon: 'shelf',
          },
          {
            title: 'Split smarter',
            lines: ['shelf 1: book 1 → 1', 'shelf 2: books 2–3 → 3', 'shelf 3: books 4–5 → 1'],
            value: '5',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Filling a shelf to the brim is not always best.',
      },
    },
    {
      id: 'too-many',
      label: 'Too many splits',
      title: 'Try every split?',
      tone: 'pink',
      body: [
        'Between every two books you either start a new shelf or you don’t: 2 choices per gap.',
        'Five books have 4 gaps, so 2⁴ = 16 splits. Every extra book **doubles** the count.',
      ],
      note: 'A library of 1,000 books has more splits than atoms in the universe.',
      scene: {
        kind: 'growth',
        headline: 'Ways to cut a row of books into shelves',
        rows: [
          { left: '5 books', right: '16 splits' },
          { left: '20 books', right: '524,288 splits' },
          { left: '1,000 books', right: 'a 301-digit number' },
        ],
        mood: 'dizzy',
        footer: 'We need to reuse work instead of redoing it.',
      },
    },
    {
      id: 'last-shelf',
      label: 'The last shelf',
      title: 'Think about the last shelf',
      tone: 'orange',
      body: [
        'Say books 1 to i are shelved, and the **last shelf** starts at book j. Below it sits the best bookcase for books 1 to j − 1, which we already know: [[green|dp[j − 1]]].',
        'So try every start j, walking left from book i, until the shelf gets too wide. Here is book 3.',
      ],
      note: 'dp[i] = smallest of dp[j − 1] + (tallest book from j to i).',
      scene: {
        ...shelf([0, 1, 3, inf, inf, inf]),
        headline: 'Books 1–3: where does the last shelf start?',
        frames: [
          {
            hint: 'j = 3: book 3 alone, width 2, height 3. dp[2] + 3 = 3 + 3 = 6.',
            values: [thick, tall, [0, 1, 3, 6, inf, inf]],
            pointers: [
              { row: 2, at: 3, label: 'i', tone: 'blue' },
              { row: 2, at: 2, label: 'j − 1', tone: 'green' },
            ],
            marks: [
              { from: 3, tone: 'orange', style: 'bracket' },
              { row: 2, from: 2, tone: 'green', style: 'ring' },
            ],
            hops: [{ row: 2, from: 2, to: 3, tone: 'orange' }],
            board: [
              { label: 'width', value: '2 ≤ 4', tone: 'orange' },
              { label: 'height', value: '3', tone: 'orange' },
              { label: 'dp[3]', value: '6', tone: 'blue' },
            ],
          },
          {
            hint: 'j = 2: add book 2. Width 4, height 3. dp[1] + 3 = 1 + 3 = 4. Better!',
            values: [thick, tall, [0, 1, 3, 4, inf, inf]],
            pointers: [
              { row: 2, at: 3, label: 'i', tone: 'blue' },
              { row: 2, at: 1, label: 'j − 1', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 3, tone: 'orange', style: 'bracket' },
              { row: 2, from: 1, tone: 'green', style: 'ring' },
            ],
            hops: [{ row: 2, from: 1, to: 3, tone: 'orange' }],
            board: [
              { label: 'width', value: '4 ≤ 4', tone: 'orange' },
              { label: 'height', value: '3', tone: 'orange' },
              { label: 'dp[3]', value: '4', tone: 'blue' },
            ],
          },
          {
            hint: 'j = 1: add book 1. Width 5 is more than 4 — too wide. Stop looking.',
            pointers: [{ row: 2, at: 3, label: 'i', tone: 'blue' }],
            marks: [
              { from: 1, to: 3, tone: 'red', style: 'bracket' },
              { from: 1, tone: 'red', style: 'cross' },
              { row: 2, from: 3, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'width', value: '5 > 4', tone: 'red' },
              { label: 'dp[3]', value: '4', tone: 'blue' },
            ],
            say: { text: 'Best for books 1–3: height 4', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the dp row',
      title: 'Fill the row, book by book',
      tone: 'green',
      body: [
        'Do the same for every book, left to right. Each box only needs boxes to its **left**, and those are already filled.',
        'The [[orange|bracket]] is the winning last shelf; the hop shows which earlier box it builds on.',
      ],
      note: '∞ means “not worked out yet” — the code uses a huge number, 1 << 30.',
      scene: {
        ...shelf([0, inf, inf, inf, inf, inf]),
        headline: 'dp[i] = shortest case for books 1 to i',
        frames: [
          {
            hint: 'Start: dp[0] = 0 — no books, no height. Every other box is ∞.',
            marks: [{ row: 2, from: 0, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Book 1: the only shelf is book 1 alone. 0 + 1 = 1.',
            values: [thick, tall, [0, 1, inf, inf, inf, inf]],
            pointers: [{ row: 2, at: 1, label: 'i', tone: 'blue' }],
            marks: [{ from: 1, tone: 'orange', style: 'bracket' }],
            hops: [{ row: 2, from: 0, to: 1, tone: 'orange' }],
            board: [
              { label: 'last shelf', value: 'book 1', tone: 'orange' },
              { label: 'height', value: '1', tone: 'orange' },
              { label: 'dp[1]', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'Book 2: alone 1 + 3 = 4; with book 1, 0 + 3 = 3. Best 3.',
            values: [thick, tall, [0, 1, 3, inf, inf, inf]],
            pointers: [{ row: 2, at: 2, label: 'i', tone: 'blue' }],
            marks: [{ from: 1, to: 2, tone: 'orange', style: 'bracket' }],
            hops: [{ row: 2, from: 0, to: 2, tone: 'orange' }],
            board: [
              { label: 'last shelf', value: 'books 1–2', tone: 'orange' },
              { label: 'height', value: '3', tone: 'orange' },
              { label: 'dp[2]', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'Book 3: alone 3 + 3 = 6; with book 2, 1 + 3 = 4; book 1 won’t fit. Best 4.',
            values: [thick, tall, [0, 1, 3, 4, inf, inf]],
            pointers: [{ row: 2, at: 3, label: 'i', tone: 'blue' }],
            marks: [{ from: 2, to: 3, tone: 'orange', style: 'bracket' }],
            hops: [{ row: 2, from: 1, to: 3, tone: 'orange' }],
            board: [
              { label: 'last shelf', value: 'books 2–3', tone: 'orange' },
              { label: 'height', value: '3', tone: 'orange' },
              { label: 'dp[3]', value: '4', tone: 'blue' },
            ],
          },
          {
            hint: 'Book 4: alone 4 + 1 = 5; with book 3, 3 + 3 = 6; book 2 won’t fit. Best 5.',
            values: [thick, tall, [0, 1, 3, 4, 5, inf]],
            pointers: [{ row: 2, at: 4, label: 'i', tone: 'blue' }],
            marks: [{ from: 4, tone: 'orange', style: 'bracket' }],
            hops: [{ row: 2, from: 3, to: 4, tone: 'orange' }],
            board: [
              { label: 'last shelf', value: 'book 4', tone: 'orange' },
              { label: 'height', value: '1', tone: 'orange' },
              { label: 'dp[4]', value: '5', tone: 'blue' },
            ],
          },
          {
            hint: 'Book 5: alone 5 + 1 = 6; with 4, 4 + 1 = 5; with 3–4, 3 + 3 = 6. Best 5.',
            values: [thick, tall, [0, 1, 3, 4, 5, 5]],
            pointers: [{ row: 2, at: 5, label: 'i', tone: 'blue' }],
            marks: [
              { from: 4, to: 5, tone: 'orange', style: 'bracket' },
              { row: 2, from: 5, tone: 'pink', style: 'ring' },
            ],
            hops: [{ row: 2, from: 3, to: 5, tone: 'orange' }],
            board: [
              { label: 'last shelf', value: 'books 4–5', tone: 'orange' },
              { label: 'height', value: '1', tone: 'orange' },
              { label: 'dp[5]', value: '5', tone: 'blue' },
            ],
            say: { text: 'dp[5] = 5 — the whole bookcase', tone: 'pink' },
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
        'The last box says [[pink|5]]. Following the hops back gives the shelves: book 1, then books 2–3, then books 4–5.',
        'Heights 1 + 3 + 1 = 5. The two tall books share one shelf, so only one shelf is tall.',
      ],
      note: 'Answer: 5. The code only keeps the heights — we followed the hops by hand.',
      scene: {
        ...shelf([0, 1, 3, 4, 5, 5]),
        headline: 'Three shelves: 1 + 3 + 1',
        frames: [
          {
            hint: 'Shelf 1: book 1 (height 1). Shelf 2: books 2–3 (3). Shelf 3: books 4–5 (1).',
            marks: [
              { from: 1, tone: 'teal', style: 'bracket' },
              { from: 2, to: 3, tone: 'orange', style: 'bracket' },
              { from: 4, to: 5, tone: 'purple', style: 'bracket' },
              { row: 2, from: 5, tone: 'pink', style: 'fill' },
              { row: 2, from: 5, tone: 'pink', style: 'ring' },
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
        'The dp row, the walk left from each book, the too-wide stop, and the “tallest book” — each line is something you drew.',
      ],
      note: 'The walk left stops as soon as the shelf is too wide, so it is often much faster than n².',
      scene: {
        kind: 'code',
        code: 'func minHeightShelves(books [][]int, shelfWidth int) int {\n\tn := len(books)\n\tdp := make([]int, n+1)\n\tfor i := 1; i <= n; i++ {\n\t\tdp[i] = 1 << 30\n\t}\n\tfor i := 1; i <= n; i++ {\n\t\tw, h := 0, 0\n\t\tfor j := i; j >= 1; j-- {\n\t\t\tw += books[j-1][0]\n\t\t\tif w > shelfWidth {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tif books[j-1][1] > h {\n\t\t\t\th = books[j-1][1]\n\t\t\t}\n\t\t\tif dp[j-1]+h < dp[i] {\n\t\t\t\tdp[i] = dp[j-1] + h\n\t\t\t}\n\t\t}\n\t}\n\treturn dp[n]\n}\n',
        notes: [
          {
            match: 'n := len(books)',
            note: 'five books to shelve',
            tone: 'teal',
            role: 'setup',
            why: 'There is one box per number of books shelved, from 0 up to all five.',
          },
          {
            match: 'dp := make',
            note: 'dp[i]: shortest case for books 1 to i',
            tone: 'green',
            role: 'setup',
            why: 'dp[0] stays 0: an empty bookcase has no height, and the first shelf builds on it.',
          },
          {
            match: 'for i := 1; i <= n; i++',
            note: 'every box but dp[0] starts…',
            tone: 'purple',
            role: 'loop',
            why: 'Every real box needs a starting value before we look for the best split.',
          },
          {
            match: 'dp[i] = 1 << 30',
            note: '…as ∞ (not worked out yet)',
            tone: 'purple',
            role: 'store',
            why: 'A huge start means the first real shelf layout always counts as shorter.',
          },
          {
            match: 'for i := 1; i <= n; i++',
            note: 'the last shelf ends at book i',
            tone: 'blue',
            role: 'loop',
            why: 'Each box only needs boxes to its left, so filling left to right keeps them ready.',
          },
          {
            match: 'w, h := 0, 0',
            note: 'an empty last shelf',
            tone: 'orange',
            role: 'setup',
            why: 'The last shelf grows leftward one book at a time, so its width and height start at zero.',
          },
          {
            match: 'for j := i; j >= 1; j--',
            note: 'walk left: the shelf starts at book j',
            tone: 'orange',
            role: 'loop',
            why: 'Every possible start of the last shelf is tried, nearest book first.',
          },
          {
            match: 'w += books[j-1][0]',
            note: 'add this book’s thickness',
            tone: 'orange',
            role: 'update',
            why: 'Pulling book j onto the shelf makes the shelf that much wider.',
          },
          {
            match: 'if w > shelfWidth',
            note: 'too wide: stop looking',
            tone: 'red',
            role: 'guard',
            why: 'Shelves are [[orange|4 wide]]; adding more books to the left only makes it wider still.',
          },
          {
            match: 'break',
            note: 'no earlier start can fit',
            tone: 'red',
            role: 'guard',
            why: 'Any start further left holds even more books, so they would all be too wide.',
          },
          {
            match: 'if books[j-1][1] > h',
            note: 'is this book the tallest so far?',
            tone: 'orange',
            role: 'compare',
            why: 'A shelf is as tall as its tallest book, so we track the biggest height.',
          },
          {
            match: 'h = books[j-1][1]',
            note: 'shelf height = its tallest book',
            tone: 'orange',
            role: 'update',
            why: 'The two tall books (height 3) set the shelf height when they share a shelf.',
          },
          {
            match: 'if dp[j-1]+h < dp[i]',
            note: 'best below + this shelf: shorter?',
            tone: 'green',
            role: 'compare',
            why: 'The bookcase is the best one for books before j, plus this last shelf on top.',
          },
          {
            match: 'dp[i] = dp[j-1] + h',
            note: 'keep the shorter bookcase',
            tone: 'green',
            role: 'store',
            why: 'Box i remembers the shortest height found over all starts of the last shelf.',
          },
          {
            match: 'return dp[n]',
            note: 'the whole bookcase',
            tone: 'pink',
            role: 'result',
            why: 'With all five books shelved, the last box says [[pink|5]]: shelves of height 1 + 3 + 1.',
          },
        ],
        cost: {
          time: 'each book tries starts to its left → O(n²)',
          space: 'one dp box per book → O(n)',
        },
      },
    },
  ],
};

export default spec;
