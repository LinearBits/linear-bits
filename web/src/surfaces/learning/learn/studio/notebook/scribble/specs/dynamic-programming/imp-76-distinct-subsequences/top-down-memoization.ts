import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): s = "BANANA" (the sign), t = "BAN" → 3 ways.
 * Box (i, j) = ways the sign from letter i on can spell the word from letter j on.
 * Column 3 (word done) answers 1, row 6 (sign ran out) answers 0 — never stored.
 * Top-down from (0,0), skip first, then use on a match; memo[key] is first written with the
 * skip count, then += the use count:
 *   (0,0) skip → (1,0)…(5,0) → (6,0)=0; write (5,0)…(1,0)=0, (0,0) jots 0; use → (1,1)
 *   (1,1) skip → (2,1) → (3,1) → (4,1) → (5,1) → (6,1)=0; (5,1) use → (6,2)=0; write (5,1)=0
 *   (4,1)=0; (3,1) jots 0, use → (4,2): skip → (5,2) → (6,2)=0; write (5,2)=0, (4,2) jots 0
 *   (4,2) use → (5,3)=1 → (4,2)=1; (3,1)=0+1=1; (2,1)=1; (1,1) jots 1, use → (2,2)
 *   (2,2) skip → (3,2) → (4,2) memo hit 1; write (3,2)=1; (2,2) use → (3,3)=1 → (2,2)=2
 *   (1,1)=1+2=3; (0,0)=0+3=3.
 * 22 asks, 15 memo writes, 1 memo hit (25 asks without the memo).
 * Boxes (0,1), (0,2), (1,2) are never asked.
 */

const e = '';
const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0 B', '1 A', '2 N', '3 A', '4 N', '5 A', 'end'],
  colLabels: ['0 B', '1 A', '2 N', 'done'],
};

/* The base boxes (word done → 1, sign ran out → 0) plus memo boxes "i,j": value. */
const table = (memo: Record<string, number>): SpecCell[][] =>
  Array.from({ length: 7 }, (_, i) =>
    Array.from({ length: 4 }, (_, j): SpecCell => {
      if (j === 3) return 1;
      if (i === 6) return 0;
      return memo[`${i},${j}`] ?? e;
    }),
  );

const base = table({});
const bHunt = { '1,0': 0, '2,0': 0, '3,0': 0, '4,0': 0, '5,0': 0, '0,0': 0 };
const afterB = table(bHunt);
const anBack = { ...bHunt, '5,1': 0, '4,1': 0, '3,1': 1, '5,2': 0, '4,2': 1, '2,1': 1 };
const afterAN = { ...anBack, '1,1': 1 };
const afterANTable = table(afterAN);

const spec: ScribbleSpec = {
  itemId: 'imp-76-distinct-subsequences',
  solution: {
    approachId: 'top-down-memoization',
    label: 'Top-down memoization',
    file: 'variants/top-down-dp.go',
  },
  title: 'Distinct Subsequences by asking ahead',
  kicker: 'Walk the BANANA sign from the front: skip each letter, or use it — and remember',
  steps: [
    {
      id: 'story',
      label: 'The sign',
      title: 'Make the sign say BAN',
      tone: 'teal',
      body: [
        'A shop sign says [[orange|B A N A N A]]. As a prank, you will cover some letters with sticky notes so the rest reads [[pink|BAN]].',
        'Letters can’t move — you can only cover them. How many **different** ways are there? Two ways differ if different letters are left showing.',
      ],
      note: 'The letters you leave showing form a **subsequence**: same order, gaps allowed.',
      scene: {
        kind: 'story',
        headline: 'How many ways to leave BAN?',
        props: [
          { icon: 'letters', label: 'The sign', sub: 'B A N A N A', tone: 'orange' },
          { icon: 'cards', label: 'Sticky notes', sub: 'cover letters', tone: 'teal' },
          { icon: 'magnifier', label: 'Leave BAN', sub: 'count the ways', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: start at the first letter and ask ahead.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Fill the table, or ask ahead?',
      tone: 'pink',
      body: [
        'The main way fills a table row by row: each box counts how the **first** few sign letters spell the **first** few letters of BAN.',
        'This way starts at the front and asks ahead: “from this sign letter on, how many ways spell the **rest** of the word?” It skips the letter or uses it, and each answer goes in a [[purple|memo]].',
      ],
      note: 'Same number of boxes at most — but this way only works out the boxes its questions need.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count',
        cards: [
          {
            title: 'Fill the table',
            lines: [
              'row by row from the top',
              'skip: copy the box above',
              'use: add the up-left box',
            ],
            value: 'O(S·T)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Ask ahead',
            lines: ['start at letter 0', 'skip it, or use it', 'memo every answer'],
            value: 'O(S·T)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'S = sign letters, T = word letters. Here we ask ahead.',
      },
    },
    {
      id: 'idea',
      label: 'Skip or use, ahead',
      title: 'Skip this letter, or use it',
      tone: 'orange',
      body: [
        'Box (i, j) = how many ways the sign **from letter i on** can spell the word **from letter j on**. The answer we want is box (0, 0).',
        'A box can always [[blue|skip]] its sign letter — ask the box below. If the letters match, it can also [[green|use]] it — ask the box down-right, and add.',
      ],
      note: 'ways(i, j) = ways(i + 1, j) + (letters match? ways(i + 1, j + 1) : 0)',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Rows: sign letter i · columns: word letter j',
        cells: base,
        frames: [
          {
            hint: '“done”: the whole word is spelled — 1 way, cover the rest. “end”: the sign ran out — 0.',
            marks: [
              { r: 0, c: 3, r2: 6, tone: 'green', style: 'fill' },
              { r: 6, c: 0, c2: 2, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'word done', value: '1 way', tone: 'green' },
              { label: 'sign ran out', value: '0 ways', tone: 'red' },
            ],
          },
          {
            hint: 'Box (2, 2): sign N, word N. Skip it → ask (3, 2). It matches, so use it too → ask (3, 3).',
            marks: [
              { r: 2, c: 2, tone: 'orange', style: 'fill' },
              { r: 3, c: 2, tone: 'blue', style: 'ring' },
              { r: 3, c: 3, tone: 'green', style: 'ring' },
            ],
            arrows: [
              { from: [3, 2], to: [2, 2], tone: 'blue', label: 'skip' },
              { from: [3, 3], to: [2, 2], tone: 'green', label: 'use' },
            ],
            say: { text: 'ways(2, 2) = ways(3, 2) + ways(3, 3)', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk-b',
      label: 'Hunt for the B',
      title: 'Box (0, 0) tries skipping first',
      tone: 'green',
      body: [
        'The code always asks “skip it” first. So the first question dives straight down column B, skipping letter after letter, until the sign runs out.',
        'Every open question waits on the [[purple|stack]] until its answers come back.',
      ],
      note: 'The stack strip shows open questions as (i, j). The shaded end is the newest.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Skip first, then use',
        cells: base,
        frames: [
          {
            hint: 'Ask (0, 0): from letter 0, spell all of BAN. First try skipping the B → ask (1, 0).',
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
              { r: 1, c: 0, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['0,0'] },
          },
          {
            hint: 'A, N, A, N, A are not B, so each can only skip → down to the end row: 0 ways.',
            marks: [
              { r: 1, c: 0, r2: 5, tone: 'blue', style: 'fill' },
              { r: 6, c: 0, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['0,0', '1,0', '2,0', '3,0', '4,0', '5,0', '6,0'] },
          },
          {
            hint: 'The 0 comes back up: boxes 5 … 1 of column B all get 0. (0, 0) jots down 0 for now.',
            values: afterB,
            marks: [
              { r: 1, c: 0, r2: 5, tone: 'purple', style: 'fill' },
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['0,0'] },
            board: [{ label: 'skip the B', value: '0 ways', tone: 'blue' }],
          },
          {
            hint: 'But sign B matches word B, so (0, 0) also uses it → ask (1, 1): from letter 1, spell AN.',
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [1, 1], to: [0, 0], tone: 'green', label: 'use' }],
            strip: { label: 'stack', items: ['0,0', '1,1'] },
          },
        ],
      },
    },
    {
      id: 'walk-an',
      label: 'Hunt for A, then N',
      title: 'Spelling AN from letter 1',
      tone: 'purple',
      body: [
        'Box (1, 1) skips first too, diving down column A. On the way back up, every A it passed gets a chance to be [[green|used]].',
        'The first BAN appears when an N meets the “done” column.',
      ],
      note: 'A box first jots its skip count, then adds the use count on top — that is the crossed-out number.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Column A, then column N',
        cells: afterB,
        frames: [
          {
            hint: '(1, 1) skips → (2, 1) → (3, 1) → (4, 1) → (5, 1) → the end row: 0.',
            marks: [
              { r: 1, c: 1, r2: 5, tone: 'blue', style: 'fill' },
              { r: 6, c: 1, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['0,0', '1,1', '2,1', '3,1', '4,1', '5,1', '6,1'] },
          },
          {
            hint: '(5, 1): skip gave 0. Its A matches, so use it → (6, 2): the sign ran out, 0. Total 0.',
            values: table({ ...bHunt, '5,1': 0 }),
            marks: [
              { r: 5, c: 1, tone: 'purple', style: 'fill' },
              { r: 6, c: 2, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [6, 2], to: [5, 1], tone: 'green', label: 'use' }],
            strip: { label: 'stack', items: ['0,0', '1,1', '2,1', '3,1', '4,1', '5,1'] },
            board: [{ label: 'memo (5, 1)', value: '0 + 0 = 0', tone: 'purple' }],
          },
          {
            hint: '(4, 1) is an N: skip only → 0. (3, 1) jots 0, then uses its A → ask (4, 2).',
            values: table({ ...bHunt, '5,1': 0, '4,1': 0, '3,1': 0 }),
            marks: [
              { r: 4, c: 1, tone: 'purple', style: 'fill' },
              { r: 3, c: 1, tone: 'orange', style: 'ring' },
              { r: 4, c: 2, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [4, 2], to: [3, 1], tone: 'green', label: 'use' }],
            strip: { label: 'stack', items: ['0,0', '1,1', '2,1', '3,1', '4,2'] },
          },
          {
            hint: '(4, 2) skips → (5, 2) skips → the end row: 0. So (5, 2) = 0, and (4, 2) jots 0.',
            values: table({ ...bHunt, '5,1': 0, '4,1': 0, '3,1': 0, '5,2': 0, '4,2': 0 }),
            marks: [
              { r: 5, c: 2, tone: 'purple', style: 'fill' },
              { r: 4, c: 2, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['0,0', '1,1', '2,1', '3,1', '4,2'] },
          },
          {
            hint: '(4, 2) uses its N → (5, 3): the word is done, 1 way! (4, 2) = 0 + 1 = 1.',
            values: table({ ...bHunt, '5,1': 0, '4,1': 0, '3,1': 0, '5,2': 0, '4,2': 1 }),
            marks: [
              { r: 4, c: 2, tone: 'purple', style: 'fill' },
              { r: 5, c: 3, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [5, 3], to: [4, 2], tone: 'green', label: 'use' }],
            strip: { label: 'stack', items: ['0,0', '1,1', '2,1', '3,1', '4,2'] },
            board: [{ label: 'memo (4, 2)', value: '0 + 1 = 1', tone: 'purple' }],
            say: { text: 'the N at letter 4 finishes a BAN', tone: 'green' },
          },
          {
            hint: '(3, 1) = 0 + 1 = 1. (2, 1) is an N: skip only, so it copies 1.',
            values: table(anBack),
            marks: [
              { r: 3, c: 1, tone: 'purple', style: 'fill' },
              { r: 2, c: 1, tone: 'purple', style: 'fill' },
            ],
            arrows: [
              { from: [4, 2], to: [3, 1], tone: 'green', label: 'use' },
              { from: [3, 1], to: [2, 1], tone: 'blue', label: 'skip' },
            ],
            strip: { label: 'stack', items: ['0,0', '1,1', '2,1'] },
            board: [{ label: 'memo (3, 1)', value: '0 + 1 = 1', tone: 'purple' }],
          },
          {
            hint: '(1, 1) jots its skip count, 1. Its A matches, so it uses it → ask (2, 2).',
            values: afterANTable,
            marks: [
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
              { r: 2, c: 2, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [2, 2], to: [1, 1], tone: 'green', label: 'use' }],
            strip: { label: 'stack', items: ['0,0', '1,1', '2,2'] },
            board: [{ label: 'skip the A', value: '1 way', tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'walk-n',
      label: 'The memo hit',
      title: 'Using the first N — and a memo hit',
      tone: 'green',
      body: [
        'Box (2, 2) asks about sign letters 3 onwards — and runs straight into a box that is [[purple|already in the memo]].',
        'Then the answers flow back up to (0, 0).',
      ],
      note: 'On this sign the memo is hit just once — at (4, 2).',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'The answers flow back to (0, 0)',
        cells: afterANTable,
        frames: [
          {
            hint: '(2, 2) skips → (3, 2), an A, skips → (4, 2). That box is in the memo: 1!',
            marks: [
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 3, c: 2, tone: 'blue', style: 'fill' },
              { r: 4, c: 2, tone: 'purple', style: 'fill' },
              { r: 4, c: 2, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['0,0', '1,1', '2,2', '3,2', '4,2'] },
            board: [{ label: 'memo hit', value: '(4, 2) → 1', tone: 'purple' }],
          },
          {
            hint: '(3, 2) is an A, not N: skip only, so it copies 1.',
            values: table({ ...afterAN, '3,2': 1 }),
            marks: [{ r: 3, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [4, 2], to: [3, 2], tone: 'blue', label: 'skip' }],
            strip: { label: 'stack', items: ['0,0', '1,1', '2,2', '3,2'] },
          },
          {
            hint: '(2, 2): skip gave 1. Use its N → (3, 3): the word is done, 1. Total 1 + 1 = 2.',
            values: table({ ...afterAN, '3,2': 1, '2,2': 2 }),
            marks: [{ r: 2, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [3, 2], to: [2, 2], tone: 'blue', label: 'skip' },
              { from: [3, 3], to: [2, 2], tone: 'green', label: 'use' },
            ],
            strip: { label: 'stack', items: ['0,0', '1,1', '2,2'] },
            board: [{ label: 'memo (2, 2)', value: '1 + 1 = 2', tone: 'purple' }],
          },
          {
            hint: '(1, 1) = its skip count 1 + its use count 2 = 3 ways to spell AN.',
            values: table({ ...afterAN, '3,2': 1, '2,2': 2, '1,1': 3 }),
            marks: [{ r: 1, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [2, 1], to: [1, 1], tone: 'blue', label: 'skip' },
              { from: [2, 2], to: [1, 1], tone: 'green', label: 'use' },
            ],
            strip: { label: 'stack', items: ['0,0', '1,1'] },
            board: [{ label: 'memo (1, 1)', value: '1 + 2 = 3', tone: 'purple' }],
          },
          {
            hint: '(0, 0) = its skip count 0 + its use count 3 = 3. That is the answer.',
            values: table({ ...afterAN, '3,2': 1, '2,2': 2, '1,1': 3, '0,0': 3 }),
            marks: [
              { r: 0, c: 0, tone: 'pink', style: 'fill' },
              { r: 0, c: 0, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [1, 0], to: [0, 0], tone: 'blue', label: 'skip' },
              { from: [1, 1], to: [0, 0], tone: 'green', label: 'use' },
            ],
            strip: { label: 'stack', items: ['0,0'] },
            board: [{ label: 'memo (0, 0)', value: '0 + 3 = 3', tone: 'pink' }],
            say: { text: '3 ways to leave BAN', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'why-memo',
      label: 'When it pays off',
      title: 'When does the memo pay off?',
      tone: 'blue',
      body: [
        'Honestly, on BANANA the memo saves only 3 asks: one hit at (4, 2). Without it, the code would just ask (4, 2) again.',
        'Signs full of [[orange|repeated letters]] are different. A sign of 20 a’s and a word of 10 a’s makes the same boxes get asked over and over.',
      ],
      note: '“20 a, 10 a” = spell aaaaaaaaaa from aaaaaaaaaaaaaaaaaaaa: 184,756 ways.',
      scene: {
        kind: 'growth',
        headline: 'Asks with the memo vs without',
        rows: [
          { left: 'BANANA, BAN', right: '22 asks, not 25' },
          { left: '20 a, 10 a', right: '311, not 1.2 million' },
          { left: '30 a, 15 a', right: '691, not 1.2 billion' },
        ],
        mood: 'happy',
        footer: 'With the memo, each box is worked out once.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'Box (0, 0) says [[pink|3]]: B A N can be left showing at letters 0 1 2, at 0 1 4, or at 0 3 4.',
        'And three boxes were **never asked**: a question can never be further along the word than along the sign.',
      ],
      note: 'Answer: 3 ways. The questions only reach the boxes they need.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Box (0, 0) holds the answer',
        cells: table({ ...afterAN, '3,2': 1, '2,2': 2, '1,1': 3, '0,0': 3 }),
        frames: [
          {
            hint: 'memo (0, 0) = 3: the three ways to leave B A N showing.',
            marks: [
              { r: 0, c: 0, tone: 'pink', style: 'fill' },
              { r: 0, c: 0, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '3', tone: 'pink' },
              { label: 'ways', value: '012, 014, 034', tone: 'green' },
            ],
          },
          {
            hint: 'Boxes (0, 1), (0, 2) and (1, 2) stay empty: no question ever needed them.',
            marks: [
              { r: 0, c: 0, tone: 'pink', style: 'ring' },
              { r: 0, c: 1, c2: 2, tone: 'faint', style: 'cross' },
              { r: 1, c: 2, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'never asked', value: '3 boxes', tone: 'orange' }],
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
        'btNumDistinct is one question: “from sign letter i on, how many ways spell the word from letter j on?” It writes the skip count first, then adds the use count when the letters match.',
      ],
      note: 'The memo key is the pair [i, j] — one box of the drawing.',
      scene: {
        kind: 'code',
        code: 'func numDistinctMemo(s, t string) int {\n\tmemo := map[[2]int]int{}\n\treturn btNumDistinct(s, t, 0, 0, memo)\n}\n\nfunc btNumDistinct(s, t string, i, j int, memo map[[2]int]int) int {\n\tif j == len(t) {\n\t\treturn 1\n\t}\n\tif i == len(s) {\n\t\treturn 0\n\t}\n\tkey := [2]int{i, j}\n\tif v, ok := memo[key]; ok {\n\t\treturn v\n\t}\n\tmemo[key] = btNumDistinct(s, t, i+1, j, memo)\n\tif s[i] == t[j] {\n\t\tmemo[key] += btNumDistinct(s, t, i+1, j+1, memo)\n\t}\n\treturn memo[key]\n}\n',
        notes: [
          {
            match: 'memo := map[[2]int]int{}',
            note: 'the memo: answers worked out so far',
            tone: 'purple',
            role: 'setup',
            why: 'A map stores only the boxes actually asked — 15 here — and skips (0,1), (0,2), (1,2) entirely.',
          },
          {
            match: 'return btNumDistinct(s, t, 0, 0, memo)',
            note: 'first question: box (0, 0)',
            tone: 'pink',
            role: 'result',
            why: 'All of BANANA spelling all of BAN is the real question; the calls bring back [[pink|3]].',
          },
          {
            match: 'if j == len(t)',
            note: 'whole word spelled: 1 way',
            tone: 'green',
            role: 'guard',
            why: 'Checked first: once BAN is spelled, the rest of the sign can all be skipped — exactly one way.',
          },
          {
            match: 'return 1',
            note: 'BAN spelled: 1 way',
            tone: 'green',
            role: 'result',
            why: 'Column 3 is never stored: (5,3) and (3,3) answer 1, and those 1s are the use-ways of (4,2) and (2,2).',
          },
          {
            match: 'if i == len(s)',
            note: 'the sign ran out first: 0 ways',
            tone: 'red',
            role: 'guard',
            why: 'Word letters are still missing but no sign letters are left.',
          },
          {
            match: 'return 0',
            note: 'sign ran out: 0 ways',
            tone: 'red',
            role: 'result',
            why: 'Row 6 answers 0: once the last A is skipped, like (6,0), letters of BAN are left with nothing to spell them.',
          },
          {
            match: 'key := [2]int{i, j}',
            note: 'the box’s name: sign, word',
            tone: 'purple',
            role: 'setup',
            why: 'Where we are on the sign and on the word together decide the count.',
          },
          {
            match: 'if v, ok := memo[key]',
            note: 'asked before? reuse the memo',
            tone: 'purple',
            role: 'lookup',
            why: 'Box (4,2) is reached again from (3,2); its 1 is read, not recounted.',
          },
          {
            match: 'return v',
            note: 'hand back the saved count',
            tone: 'purple',
            role: 'result',
            why: 'The one hit here: (3,2) skips to (4,2) and reads 1 instead of recounting the rest of the sign.',
          },
          {
            match: 'memo[key] = btNumDistinct(s, t, i+1, j, memo)',
            note: 'skip this sign letter: jot that count',
            tone: 'blue',
            role: 'store',
            why: 'Every letter may be skipped, so that count is always part of the answer.',
          },
          {
            match: 'if s[i] == t[j]',
            note: 'does it match the word’s letter?',
            tone: 'green',
            role: 'compare',
            why: 'Only a matching letter can also be used to spell the next word letter.',
          },
          {
            match: 'memo[key] += btNumDistinct(s, t, i+1, j+1, memo)',
            note: 'use it too: add those ways',
            tone: 'green',
            role: 'update',
            why: 'Skip-ways and use-ways never overlap, so they add: (1,1) = 1 + 2 = 3.',
          },
          {
            match: 'return memo[key]',
            note: 'hand the answer back',
            tone: 'blue',
            role: 'result',
            why: 'The box’s finished count goes to whoever asked.',
          },
        ],
        cost: {
          time: 'each (sign letter, word letter) box once → O(S × T)',
          space: 'a memo box per pair + the question stack → O(S × T)',
        },
      },
    },
  ],
};

export default spec;
