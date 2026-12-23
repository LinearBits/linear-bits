import type { ArrayScene, GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: sentence = ["i", "like", "pie"], rows = 4, cols = 6 → 2, as in the main explainer.
 * One row worked out per starting word (used = letters + one space per word):
 *   start 0 "i":    "i" (used 2), "like" (2 + 4 = 6 ≤ 6, used 7), "pie" 7 + 3 > 6 → next 2, 0 slogans
 *   start 1 "like": "like" (used 5), "pie" 5 + 3 > 6                      → next 2, 0 slogans
 *   start 2 "pie":  "pie" (used 4, slogan ends), "i" (used 6), "like" 10 > 6 → next 1, 1 slogan
 * nextStart = [2, 2, 1], completed = [0, 0, 1].
 * Rows: start 0 (+0) → 2 (+1) → 1 (+0) → 2 (+1) → total 2.
 */

const e = '';

const row0: SpecCell[] = ['i', e, 'l', 'i', 'k', 'e'];
const row1: SpecCell[] = ['p', 'i', 'e', e, 'i', e];
const row2: SpecCell[] = ['l', 'i', 'k', 'e', e, e];
const row3: SpecCell[] = ['p', 'i', 'e', e, 'i', e];
const none: SpecCell[] = [e, e, e, e, e, e];

const sign: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['1', '2', '3', '4'],
};

const cacheRows = (a: SpecCell[], b: SpecCell[], c: SpecCell[]): SpecCell[][] => [a, b, c];
const startI: SpecCell[] = ['i', e, 'l', 'i', 'k', 'e'];
const startLike: SpecCell[] = ['l', 'i', 'k', 'e', e, e];
const startPie: SpecCell[] = ['p', 'i', 'e', e, 'i', e];

const rowTransitions: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [
    { label: 'word', values: ['i', 'like', 'pie'] },
    { label: 'next', values: [2, 2, 1] },
    { label: 'slogans', values: [0, 0, 1] },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'imp-83-sentence-screen-fitting',
  solution: {
    approachId: 'row-transition-cache',
    label: 'Row transition cache',
    file: 'variants/row-transition-cache.go',
  },
  title: 'Screen fitting with a row cache',
  kicker: 'Work out one row for each starting word, then hop down the sign',
  steps: [
    {
      id: 'story',
      label: 'The bakery sign',
      title: 'How many slogans fit?',
      tone: 'teal',
      body: [
        'A bakery has a tiny sign: [[blue|4 rows]] of [[blue|6 letters]]. It shows the slogan [[orange|i like pie]] over and over.',
        'Words are never split across rows, and words on a row need one space between them. How many **complete** slogans fit on the sign?',
      ],
      note: 'A new copy of the slogan starts right after the last one, even mid-row.',
      scene: {
        kind: 'story',
        headline: 'Slogan on repeat, 4 × 6 sign',
        props: [
          { icon: 'letters', label: 'Slogan', sub: 'i like pie', tone: 'orange' },
          { icon: 'phone', label: 'Tiny sign', sub: '4 rows × 6 cols', tone: 'blue' },
          { icon: 'magnifier', label: 'How many?', sub: 'full slogans', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'repeat', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: work out each kind of row just once.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Loop a tape, or cache each row?',
      tone: 'pink',
      body: [
        'The main way glues the slogan into one looping tape, jumps a whole row along it, and fixes up the edge of each row.',
        'This way notices a row depends only on **which word it starts with**. There are just 3 words, so work out 3 rows once — [[purple|where the next row starts]] and [[pink|how many slogans end]] — then hop row to row.',
      ],
      note: 'After the cache is built, each row of the sign is one lookup, however wide the sign is.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill the sign',
        cards: [
          {
            title: 'Looping tape',
            lines: ['glue words + spaces', 'jump a row along it', 'the main way'],
            value: 'jump',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Row cache',
            lines: ['one row per start word', 'save: next word, slogans', 'then hop row to row'],
            value: 'cache',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the row cache.',
      },
    },
    {
      id: 'same-rows',
      label: 'Same start, same row',
      title: 'A row depends only on its first word',
      tone: 'orange',
      body: [
        'Look at the sign filled by hand. Rows 2 and 4 both start with [[orange|pie]] — and they come out exactly the same: “pie i”.',
        'Of course they do: the words that follow are always the same. So a row is decided by its **first word** alone.',
      ],
      note: '3 words → only 3 different kinds of row, even on a sign with 20,000 rows.',
      scene: {
        ...sign,
        headline: 'The sign, filled by hand',
        cells: [row0, row1, row2, row3],
        frames: [
          {
            hint: 'The rows start with “i”, “pie”, “like” and “pie”.',
            marks: [
              { r: 0, c: 0, tone: 'blue', style: 'ring' },
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
              { r: 2, c: 0, tone: 'green', style: 'ring' },
              { r: 3, c: 0, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: 'Rows 2 and 4 both start with “pie”, and both read “pie i” — the very same row.',
            marks: [
              { r: 1, c: 0, c2: 4, tone: 'orange', style: 'fill' },
              { r: 3, c: 0, c2: 4, tone: 'orange', style: 'fill' },
            ],
            say: { text: 'same first word → same row', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'build-cache',
      label: 'One row per word',
      title: 'Work out a row for each first word',
      tone: 'green',
      body: [
        'For each first word, fill one row: place words while [[green|used + word length ≤ 6]]. used counts the letters plus one space after each word.',
        'Write down two things: which word starts the [[purple|next row]], and how many [[pink|slogans ended]] (we passed the last word, “pie”).',
      ],
      note: 'The space after the last word on a row may hang off the edge — it is never drawn.',
      scene: {
        kind: 'grid',
        headline: 'One trial row per first word',
        rowLabels: ['i', 'like', 'pie'],
        cells: cacheRows(none, none, none),
        frames: [
          {
            hint: 'Three words, so three trial rows. Each starts empty: used = 0.',
            marks: [{ r: 0, c: 0, r2: 2, c2: 5, tone: 'faint', style: 'ring' }],
          },
          {
            hint: 'Start with “i”: 0 + 1 ≤ 6, it fits. used = 1 + 1 space = 2.',
            values: cacheRows(['i', e, e, e, e, e], none, none),
            marks: [{ r: 0, c: 0, tone: 'blue', style: 'fill' }],
            board: [{ label: 'used', value: '2', tone: 'green' }],
          },
          {
            hint: '“like”: 2 + 4 = 6 ≤ 6, it fits exactly. used = 7.',
            values: cacheRows(startI, none, none),
            marks: [{ r: 0, c: 2, c2: 5, tone: 'blue', style: 'fill' }],
            board: [{ label: 'used', value: '7', tone: 'green' }],
          },
          {
            hint: '“pie”: 7 + 3 = 10 > 6. Stop. Next row starts with “pie”; no slogan ended.',
            marks: [{ r: 0, c: 0, c2: 5, tone: 'green', style: 'done' }],
            board: [
              { label: 'next', value: 'pie (word 2)', tone: 'purple' },
              { label: 'slogans', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Start with “like”: fits, used = 5. “pie” needs 5 + 3 = 8 > 6. Next: “pie”, 0 slogans.',
            values: cacheRows(startI, startLike, none),
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'green', style: 'done' },
              { r: 1, c: 0, c2: 3, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'next', value: 'pie (word 2)', tone: 'purple' },
              { label: 'slogans', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Start with “pie”: fits, used = 4. That was the last word — a slogan ends! Back to “i”.',
            values: cacheRows(startI, startLike, ['p', 'i', 'e', e, e, e]),
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'green', style: 'done' },
              { r: 1, c: 0, c2: 5, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 2, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'used', value: '4', tone: 'green' },
              { label: 'slogans', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: '“i”: 4 + 1 ≤ 6, used = 6. “like” needs 6 + 4 = 10 > 6. Next: “like”, 1 slogan.',
            values: cacheRows(startI, startLike, startPie),
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'green', style: 'done' },
              { r: 1, c: 0, c2: 5, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 2, tone: 'pink', style: 'fill' },
              { r: 2, c: 4, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'next', value: 'like (word 1)', tone: 'purple' },
              { label: 'slogans', value: '1', tone: 'pink' },
            ],
            say: { text: 'cache built: 3 rows worked out', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'hop',
      label: 'Hop down the sign',
      title: 'Hop row to row with the cache',
      tone: 'purple',
      body: [
        'Now the sign is easy. Row 1 starts with word 0. For each row: add its [[pink|slogans]] to the total, then hop to its [[purple|next]] word.',
      ],
      note: 'Four rows, four lookups. No letters are placed at all.',
      scene: {
        ...rowTransitions,
        headline: 'The cache: first word → next word, slogans',
        frames: [
          {
            hint: 'The cache: for each first word, the next row’s first word and the slogans that end.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'purple', style: 'fill' },
              { row: 2, from: 0, to: 2, tone: 'pink', style: 'fill' },
            ],
            board: [{ label: 'total', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Row 1 starts with “i” (word 0): add 0 slogans. Next row starts at word 2.',
            pointers: [{ row: 0, at: 0, label: 'start', tone: 'blue' }],
            marks: [
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
              { row: 2, from: 0, tone: 'pink', style: 'ring' },
            ],
            links: [{ from: [1, 0], to: [0, 2], tone: 'purple', label: 'next' }],
            board: [
              { label: 'row', value: '1', tone: 'blue' },
              { label: 'total', value: '0 + 0 = 0', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 2 starts with “pie” (word 2): add 1 slogan. Next row starts at word 1.',
            pointers: [{ row: 0, at: 2, label: 'start', tone: 'blue' }],
            marks: [
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
              { row: 2, from: 2, tone: 'pink', style: 'ring' },
            ],
            links: [{ from: [1, 2], to: [0, 1], tone: 'purple', label: 'next' }],
            board: [
              { label: 'row', value: '2', tone: 'blue' },
              { label: 'total', value: '0 + 1 = 1', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 3 starts with “like” (word 1): add 0. Next row starts at word 2.',
            pointers: [{ row: 0, at: 1, label: 'start', tone: 'blue' }],
            marks: [
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 2, from: 1, tone: 'pink', style: 'ring' },
            ],
            links: [{ from: [1, 1], to: [0, 2], tone: 'purple', label: 'next' }],
            board: [
              { label: 'row', value: '3', tone: 'blue' },
              { label: 'total', value: '1 + 0 = 1', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 4 starts with “pie” again: add 1. All 4 rows done: total = 2.',
            pointers: [{ row: 0, at: 2, label: 'start', tone: 'blue' }],
            marks: [
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
              { row: 2, from: 2, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'row', value: '4', tone: 'blue' },
              { label: 'total', value: '1 + 1 = 2', tone: 'pink' },
            ],
            say: { text: 'return total → 2', tone: 'pink' },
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
        'The hops went i → pie → like → pie. Slogans ended on rows 2 and 4, so [[pink|2]] complete slogans fit — the same as filling the sign by hand.',
      ],
      note: 'Answer: 2. The lonely “i” on row 4 starts a third slogan that never finishes.',
      scene: {
        ...sign,
        headline: 'Two full slogans, and a lonely “i”',
        cells: [row0, row1, row2, row3],
        frames: [
          {
            hint: 'Slogan #1 ends on row 2, slogan #2 ends on row 4.',
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'green', style: 'fill' },
              { r: 1, c: 0, c2: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 4, tone: 'orange', style: 'fill' },
              { r: 2, c: 0, c2: 3, tone: 'orange', style: 'fill' },
              { r: 3, c: 0, c2: 2, tone: 'orange', style: 'fill' },
              { r: 3, c: 4, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '2', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Why it is quick',
      title: 'Build once, then one hop per row',
      tone: 'purple',
      body: [
        'Building the cache fills one trial row per word: about S words × C columns of work. After that, every row of the sign is a single hop, so R rows cost R lookups.',
      ],
      note: 'A sign with 20,000 rows still needs only one trial row per word.',
      scene: {
        kind: 'growth',
        headline: 'Work for the row cache',
        rows: [
          { left: 'build cache', right: 'S words × ≤ C boxes' },
          { left: 'each row', right: '1 lookup + 1 hop' },
          { left: '20,000 rows', right: '20,000 hops' },
        ],
        mood: 'happy',
        footer: 'S = words in the slogan, C = columns, R = rows.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The first loop builds the cache: nextStart and completed, one entry per first word. The second loop hops down the sign’s rows, adding up completed.',
      ],
      note: 'index wraps back to 0 after the last word — that is where a slogan ends.',
      scene: {
        kind: 'code',
        code: 'func wordsTyping(sentence []string, rows int, cols int) int {\n\tif len(sentence) == 0 || rows == 0 || cols == 0 {\n\t\treturn 0\n\t}\n\tnextStart := make([]int, len(sentence))\n\tcompleted := make([]int, len(sentence))\n\tfor start := range sentence {\n\t\tused, index, count := 0, start, 0\n\t\tfor used+len(sentence[index]) <= cols {\n\t\t\tused += len(sentence[index]) + 1\n\t\t\tindex++\n\t\t\tif index == len(sentence) {\n\t\t\t\tindex = 0\n\t\t\t\tcount++\n\t\t\t}\n\t\t}\n\t\tnextStart[start] = index\n\t\tcompleted[start] = count\n\t}\n\ttotal, start := 0, 0\n\tfor row := 0; row < rows; row++ {\n\t\ttotal += completed[start]\n\t\tstart = nextStart[start]\n\t}\n\treturn total\n}',
        notes: [
          {
            match: 'if len(sentence) == 0 || rows == 0 || cols == 0',
            note: 'nothing to write, or no sign: 0',
            tone: 'red',
            role: 'guard',
            why: 'With no words or no room, nothing fits — and the loops below assume at least one word.',
          },
          {
            match: 'return 0',
            note: 'nothing fits: 0 slogans',
            tone: 'red',
            role: 'result',
            why: 'No words, rows or columns means no slogan can be written, so 0 — before the two caches are built.',
          },
          {
            match: 'nextStart := make([]int, len(sentence))',
            note: 'cache: the next row’s first word',
            tone: 'purple',
            role: 'setup',
            why: 'A row’s fate depends only on which word starts it, so each start is worked out once — 3 trials instead of one per row.',
          },
          {
            match: 'completed := make([]int, len(sentence))',
            note: 'cache: slogans ending in that row',
            tone: 'pink',
            role: 'setup',
            why: 'The second fact per start: how many full slogans that row finishes.',
          },
          {
            match: 'for start := range sentence',
            note: 'a trial row for each first word',
            tone: 'blue',
            role: 'loop',
            why: 'There are only as many possible rows as words, however many rows the sign has.',
          },
          {
            match: 'used, index, count := 0, start, 0',
            note: 'an empty row, from word start',
            tone: 'blue',
            role: 'setup',
            why: 'Fill one row from scratch, counting space used and slogans finished.',
          },
          {
            match: 'for used+len(sentence[index]) <= cols',
            note: 'does the next word still fit?',
            tone: 'green',
            role: 'loop',
            why: 'Words never split, so stop at the first word that would spill past the edge.',
          },
          {
            match: 'used += len(sentence[index]) + 1',
            note: 'the word plus one space',
            tone: 'green',
            role: 'update',
            why: '"i" uses 2, then "like" brings it to 7; a trailing space past the edge is harmless.',
          },
          {
            match: 'index++',
            note: 'on to the next word',
            tone: 'green',
            role: 'move',
            why: 'The word is placed; the next one is up.',
          },
          {
            match: 'if index == len(sentence)',
            note: 'past the last word: a slogan ends',
            tone: 'pink',
            role: 'compare',
            why: 'After "pie" the slogan is complete and starts over at "i".',
          },
          {
            match: 'index = 0',
            note: 'back to the first word',
            tone: 'pink',
            role: 'move',
            why: 'The slogan repeats from "i".',
          },
          {
            match: 'count++',
            note: 'one more slogan in this row',
            tone: 'pink',
            role: 'update',
            why: 'The row starting with "pie" finishes 1 slogan.',
          },
          {
            match: 'nextStart[start] = index',
            note: 'save where the next row starts',
            tone: 'purple',
            role: 'store',
            why: 'nextStart = [2, 2, 1]: the row after a "pie" row starts with "like".',
          },
          {
            match: 'completed[start] = count',
            note: 'save its slogans',
            tone: 'pink',
            role: 'store',
            why: 'completed = [0, 0, 1].',
          },
          {
            match: 'total, start := 0, 0',
            note: 'no slogans yet; row 1 starts at "i"',
            tone: 'orange',
            role: 'setup',
            why: 'The real sign always begins with the first word.',
          },
          {
            match: 'for row := 0; row < rows; row++',
            note: 'now hop down the sign’s rows',
            tone: 'orange',
            role: 'loop',
            why: 'Each row is now one cache lookup, so a tall sign costs O(rows) hops, not re-placing words.',
          },
          {
            match: 'total += completed[start]',
            note: 'add this row’s finished slogans',
            tone: 'pink',
            role: 'update',
            why: 'Rows start 0 → 2 → 1 → 2, adding 0 + 1 + 0 + 1.',
          },
          {
            match: 'start = nextStart[start]',
            note: 'hop to the next row’s first word',
            tone: 'purple',
            role: 'move',
            why: 'The cache says where the next row begins; after 4 rows the total is [[pink|2]].',
          },
          {
            match: 'return total',
            note: 'slogans on the whole sign',
            tone: 'pink',
            role: 'result',
            why: 'Four rows hop 0 → 2 → 1 → 2, adding 0 + 1 + 0 + 1, so the sign holds [[pink|2]] full slogans.',
          },
        ],
        cost: {
          time: 'S·C to build the cache, then 1 hop a row → O(S·C + R)',
          space: 'two numbers per word → O(S)',
        },
      },
    },
  ],
};

export default spec;
