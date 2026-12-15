import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: text1 = "CAB" (Zoe, rows), text2 = "ABC" (Sam, columns) → 2 ("AB"). */

const empty = '';

const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['·', 'C', 'A', 'B'],
  colLabels: ['·', 'A', 'B', 'C'],
};

const filled = [
  [0, 0, 0, 0],
  [0, 0, 0, 1],
  [0, 1, 1, 1],
  [0, 1, 2, 2],
];

const spec: ScribbleSpec = {
  itemId: 'imp-65-longest-common-subsequence',
  title: 'How Longest Common Subsequence works',
  kicker: 'Two friends, three theme-park rides, and the longest order they share',
  steps: [
    {
      id: 'story',
      label: 'The theme park',
      title: 'Same rides, same order',
      tone: 'teal',
      body: [
        '[[teal|Zoe]] rode the Coaster, then the Arcade, then the Bumper cars: **C A B**. [[orange|Sam]] did the Arcade, the Bumper cars, then the Coaster: **A B C**.',
        'What is the longest list of rides they **both** did in the **same order**? You may skip rides, but never swap their order.',
      ],
      note: 'A list you get by skipping items (never reordering) is called a **subsequence**.',
      scene: {
        kind: 'story',
        headline: 'Longest shared order of rides?',
        props: [
          { icon: 'person', label: 'Zoe', sub: 'C → A → B', tone: 'teal' },
          { icon: 'person', label: 'Sam', sub: 'A → B → C', tone: 'orange' },
          { icon: 'magnifier', label: 'Shared order', sub: 'longest possible', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'C = Coaster, A = Arcade, B = Bumper cars',
      },
    },
    {
      id: 'greedy',
      label: 'The greedy trap',
      title: 'Grab the first match?',
      tone: 'pink',
      body: [
        'The quick idea: go through Zoe’s rides and grab each one Sam also did. The Coaster comes first — but it is Sam’s **last** ride, so nothing can follow it: [[red|1 ride]].',
        'Skip the Coaster and you get Arcade → Bumper cars, in both lists: [[green|2 rides]].',
      ],
      note: 'Grabbing an early match can block better matches later. We have to weigh every skip.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pick rides',
        cards: [
          {
            title: 'Grab matches',
            lines: ['take the Coaster first', 'it is Sam’s last ride', 'the list stops at 1'],
            value: '1 ride',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Weigh every skip',
            lines: ['skip the Coaster', 'Arcade, then Bumper cars', 'same order for both'],
            value: '2 rides',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Too many lists',
      title: 'Try every list?',
      tone: 'pink',
      body: [
        'You could write down every list you can make from Zoe’s rides and check each one against Sam’s. But every ride **doubles** the count: keep it or skip it.',
      ],
      note: '3 rides → 2 × 2 × 2 = 8 lists. 30 rides → over a billion.',
      scene: {
        kind: 'growth',
        headline: 'Lists you can make from Zoe’s rides',
        icon: 'person',
        rows: [
          { left: '3 rides', right: '8 lists' },
          { left: '10 rides', right: '1,024 lists' },
          { left: '30 rides', right: '1,073,741,824' },
        ],
        mood: 'dizzy',
        footer: 'We need to reuse answers, not redo them.',
      },
    },
    {
      id: 'rule',
      label: 'Match or carry',
      title: 'Shorter lists first',
      tone: 'orange',
      body: [
        'Make a table. Each box answers: the longest shared order using Zoe’s **first few** rides and Sam’s **first few** rides. Row · and column · mean no rides yet, so they are all 0.',
        'If the two newest rides [[green|match]], that ride extends the diagonal box by 1. If not, at least one of them can’t be in the list: carry the bigger of the box [[blue|above]] and the box on the [[orange|left]].',
      ],
      note: 'match → diagonal + 1 · no match → max(above, left)',
      scene: {
        kind: 'grid',
        headline: 'Row A: one match, one miss',
        ...labels,
        cells: [
          [0, 0, 0, 0],
          [0, 0, 0, 1],
          [0, empty, empty, empty],
          [0, empty, empty, empty],
        ],
        frames: [
          {
            hint: 'Row A, column A: a match! Diagonal 0 + 1 = 1.',
            values: [
              [0, 0, 0, 0],
              [0, 0, 0, 1],
              [0, 1, empty, empty],
              [0, empty, empty, empty],
            ],
            marks: [{ r: 2, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [1, 0], to: [2, 1], tone: 'green', label: '+1' }],
            say: { text: 'A = A → diagonal + 1', tone: 'green' },
          },
          {
            hint: 'Row A, column B: no match. Carry the bigger of above (0) and left (1) → 1.',
            values: [
              [0, 0, 0, 0],
              [0, 0, 0, 1],
              [0, 1, 1, empty],
              [0, empty, empty, empty],
            ],
            marks: [{ r: 2, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [1, 2], to: [2, 2], tone: 'blue' },
              { from: [2, 1], to: [2, 2], tone: 'orange' },
            ],
            say: { text: 'A ≠ B → max(0, 1) = 1', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the table',
      title: 'Fill it box by box',
      tone: 'green',
      body: [
        'Row by row, left to right, exactly like the code. Each box only looks at boxes that are already written.',
      ],
      note: 'Only a [[green|match]] makes a number grow. Everything else just carries a number along.',
      scene: {
        kind: 'grid',
        headline: 'Match → diagonal + 1, else max',
        ...labels,
        cells: [
          [0, 0, 0, 0],
          [0, empty, empty, empty],
          [0, empty, empty, empty],
          [0, empty, empty, empty],
        ],
        frames: [
          {
            hint: 'Row · and column · are 0: with no rides on one side, nothing can match.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'teal', style: 'fill' },
              { r: 1, c: 0, r2: 3, tone: 'teal', style: 'fill' },
            ],
          },
          {
            hint: 'C vs A: no match. max(0, 0) = 0.',
            values: [
              [0, 0, 0, 0],
              [0, 0, empty, empty],
              [0, empty, empty, empty],
              [0, empty, empty, empty],
            ],
            marks: [{ r: 1, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [0, 1], to: [1, 1], tone: 'blue' },
              { from: [1, 0], to: [1, 1], tone: 'orange' },
            ],
          },
          {
            hint: 'C vs B: no match. max(0, 0) = 0.',
            values: [
              [0, 0, 0, 0],
              [0, 0, 0, empty],
              [0, empty, empty, empty],
              [0, empty, empty, empty],
            ],
            marks: [{ r: 1, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [0, 2], to: [1, 2], tone: 'blue' },
              { from: [1, 1], to: [1, 2], tone: 'orange' },
            ],
          },
          {
            hint: 'C vs C: a match! Diagonal 0 + 1 = 1.',
            values: [
              [0, 0, 0, 0],
              [0, 0, 0, 1],
              [0, empty, empty, empty],
              [0, empty, empty, empty],
            ],
            marks: [{ r: 1, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [0, 2], to: [1, 3], tone: 'green', label: '+1' }],
          },
          {
            hint: 'A vs A: a match! Diagonal 0 + 1 = 1.',
            values: [
              [0, 0, 0, 0],
              [0, 0, 0, 1],
              [0, 1, empty, empty],
              [0, empty, empty, empty],
            ],
            marks: [{ r: 2, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [1, 0], to: [2, 1], tone: 'green', label: '+1' }],
          },
          {
            hint: 'A vs B: no match. max(above 0, left 1) = 1.',
            values: [
              [0, 0, 0, 0],
              [0, 0, 0, 1],
              [0, 1, 1, empty],
              [0, empty, empty, empty],
            ],
            marks: [{ r: 2, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [1, 2], to: [2, 2], tone: 'blue' },
              { from: [2, 1], to: [2, 2], tone: 'orange' },
            ],
          },
          {
            hint: 'A vs C: no match. max(above 1, left 1) = 1.',
            values: [
              [0, 0, 0, 0],
              [0, 0, 0, 1],
              [0, 1, 1, 1],
              [0, empty, empty, empty],
            ],
            marks: [{ r: 2, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [1, 3], to: [2, 3], tone: 'blue' },
              { from: [2, 2], to: [2, 3], tone: 'orange' },
            ],
          },
          {
            hint: 'B vs A: no match. max(above 1, left 0) = 1.',
            values: [
              [0, 0, 0, 0],
              [0, 0, 0, 1],
              [0, 1, 1, 1],
              [0, 1, empty, empty],
            ],
            marks: [{ r: 3, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [2, 1], to: [3, 1], tone: 'blue' },
              { from: [3, 0], to: [3, 1], tone: 'orange' },
            ],
          },
          {
            hint: 'B vs B: a match! Diagonal 1 + 1 = 2 — Arcade, then Bumper cars.',
            values: [
              [0, 0, 0, 0],
              [0, 0, 0, 1],
              [0, 1, 1, 1],
              [0, 1, 2, empty],
            ],
            marks: [{ r: 3, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [2, 1], to: [3, 2], tone: 'green', label: '+1' }],
          },
          {
            hint: 'B vs C: no match. max(above 1, left 2) = 2. The last box says 2.',
            values: filled,
            marks: [
              { r: 3, c: 3, tone: 'pink', style: 'fill' },
              { r: 3, c: 3, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [2, 3], to: [3, 3], tone: 'blue' },
              { from: [3, 2], to: [3, 3], tone: 'orange' },
            ],
            say: { text: 'longest shared order: 2 rides', tone: 'pink' },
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
        'The bottom-right box says [[pink|2]]. Follow the numbers back: every [[green|diagonal]] step you take is a ride both friends share.',
        'The two diagonals are A and B — the Arcade, then the Bumper cars. The Coaster never made the list.',
      ],
      note: 'Answer: 2 (Arcade → Bumper cars).',
      scene: {
        kind: 'grid',
        headline: 'Diagonal steps = shared rides',
        ...labels,
        cells: filled,
        frames: [
          {
            hint: 'The 2 was carried from the left — Sam’s Coaster isn’t used.',
            marks: [{ r: 3, c: 3, tone: 'pink', style: 'ring' }],
            arrows: [{ from: [3, 2], to: [3, 3], tone: 'orange' }],
          },
          {
            hint: 'That 2 came down a diagonal: Bumper cars match (B = B).',
            marks: [
              { r: 3, c: 3, tone: 'pink', style: 'ring' },
              { r: 3, c: 2, tone: 'green', style: 'fill' },
            ],
            arrows: [{ from: [2, 1], to: [3, 2], tone: 'green', label: 'B' }],
          },
          {
            hint: 'And that 1 came down another diagonal: the Arcade matches (A = A).',
            marks: [
              { r: 3, c: 3, tone: 'pink', style: 'ring' },
              { r: 3, c: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 1, tone: 'green', style: 'fill' },
            ],
            arrows: [{ from: [1, 0], to: [2, 1], tone: 'green', label: 'A' }],
            path: {
              cells: [
                [1, 0],
                [2, 1],
                [3, 2],
                [3, 3],
              ],
              tone: 'teal',
            },
            board: [
              { label: 'shared', value: 'A → B', tone: 'green' },
              { label: 'answer', value: '2', tone: 'pink' },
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
        'Go makes every box 0 to start, so row · and column · come free. Two loops fill the rest in the order you just played.',
      ],
      note: 'One box per pair of ride counts, each filled with one quick check.',
      scene: {
        kind: 'code',
        code: 'func longestCommonSequence(text1 string, text2 string) int {\n\tm, n := len(text1), len(text2)\n\tdp := make([][]int, m+1)\n\tfor i := range dp {\n\t\tdp[i] = make([]int, n+1)\n\t}\n\tfor i := 1; i <= m; i++ {\n\t\tfor j := 1; j <= n; j++ {\n\t\t\tif text1[i-1] == text2[j-1] {\n\t\t\t\tdp[i][j] = dp[i-1][j-1] + 1\n\t\t\t} else {\n\t\t\t\tdp[i][j] = max(dp[i-1][j], dp[i][j-1])\n\t\t\t}\n\t\t}\n\t}\n\treturn dp[m][n]\n}\n',
        notes: [
          {
            match: 'm, n := len(text1), len(text2)',
            note: '3 rides each for Zoe and Sam',
            tone: 'teal',
            role: 'setup',
            why: 'The table has one row per ride of Zoe’s and one column per ride of Sam’s, plus the empty ones.',
          },
          {
            match: 'dp := make',
            note: 'the table; every box starts at 0',
            tone: 'teal',
            role: 'setup',
            why: 'Row · and column · mean no rides yet, and sharing nothing gives a list of 0 rides.',
          },
          {
            match: 'for i := range dp {',
            note: 'give every row its boxes',
            tone: 'teal',
            role: 'loop',
            why: 'Go builds a table one row at a time, so each row needs its own slice.',
          },
          {
            match: 'dp[i] = make([]int, n+1)',
            note: 'n+1 boxes, all 0 to start',
            tone: 'teal',
            role: 'setup',
            why: 'A fresh slice is all zeros — exactly the right answer for the empty column.',
          },
          {
            match: 'for i := 1',
            note: 'one row per ride of Zoe’s',
            tone: 'blue',
            role: 'loop',
            why: 'Top to bottom means the box above and the diagonal are filled before we need them.',
          },
          {
            match: 'for j := 1; j <= n; j++ {',
            note: 'left to right through Sam’s rides',
            tone: 'blue',
            role: 'loop',
            why: 'Left to right keeps the box on the left ready too.',
          },
          {
            match: 'if text1[i-1] == text2[j-1]',
            note: 'do the two newest rides match?',
            tone: 'green',
            role: 'compare',
            why: 'A ride both friends did last can end the shared list.',
          },
          {
            match: 'dp[i-1][j-1] + 1',
            note: 'match: diagonal + 1',
            tone: 'green',
            role: 'store',
            why: 'The shared ride goes on the end of the best list from both shorter ride lists — the [[green|diagonal]].',
          },
          {
            match: 'max(dp[i-1][j], dp[i][j-1])',
            note: 'no match: bigger of above and left',
            tone: 'orange',
            role: 'store',
            why: 'Different rides can’t both end the list, so drop Zoe’s newest or Sam’s newest — whichever keeps more.',
          },
          {
            match: 'return dp[m][n]',
            note: 'the bottom-right box',
            tone: 'pink',
            role: 'result',
            why: 'All of Zoe’s rides against all of Sam’s: [[pink|2]] rides, the Arcade then the Bumper cars.',
          },
        ],
        cost: {
          time: 'one box per pair of rides → O(m × n)',
          space: 'the whole table → O(m × n)',
        },
      },
    },
  ],
};

export default spec;
