import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: word1 = "tea" (rows), word2 = "eat" (columns) → 2 moves. */

const empty = '';

const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['·', 'T', 'E', 'A'],
  colLabels: ['·', 'E', 'A', 'T'],
};

const filled = [
  [0, 1, 2, 3],
  [1, 1, 2, 2],
  [2, 1, 2, 3],
  [3, 2, 1, 2],
];

const spec: ScribbleSpec = {
  itemId: 'edit-distance',
  title: 'How Edit Distance works',
  kicker: 'Fridge magnets spell TEA, your sister wants EAT — fewest moves?',
  steps: [
    {
      id: 'story',
      label: 'The magnets',
      title: 'Turn TEA into EAT',
      tone: 'teal',
      body: [
        'Fridge magnets spell [[teal|T E A]]. Your little sister wants them to spell [[pink|E A T]] instead.',
        'Each move costs 1: [[orange|pull a magnet off]], [[green|stick a new one on]], or [[purple|swap one letter for another]]. What is the fewest number of moves?',
      ],
      note: 'Sliding magnets around is not allowed — only off, on, or swap.',
      scene: {
        kind: 'story',
        headline: 'Fewest moves from TEA to EAT?',
        props: [
          { icon: 'letters', label: 'TEA', sub: 'on the fridge', tone: 'teal' },
          { icon: 'puzzle', label: 'Three moves', sub: 'off · on · swap', tone: 'orange' },
          { icon: 'letters', label: 'EAT', sub: 'what she wants', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Every move costs 1. Find the cheapest plan.',
      },
    },
    {
      id: 'two-plans',
      label: 'Two plans',
      title: 'Fix it letter by letter?',
      tone: 'pink',
      body: [
        'The obvious plan: line the words up and swap every letter that doesn’t match. T→E, E→A, A→T: [[red|3 moves]].',
        'But look closer: E A is already inside T E A. Pull the T off the front, stick a T on the end: [[green|2 moves]].',
      ],
      note: 'Lining up letter by letter misses shifts. We need a way to weigh every option.',
      scene: {
        kind: 'cards',
        headline: 'Two plans for TEA → EAT',
        cards: [
          {
            title: 'Line them up',
            lines: ['T→E, E→A, A→T', 'every letter swapped'],
            value: '3 moves',
            tone: 'red',
            icon: 'letters',
          },
          {
            title: 'Move the T',
            lines: ['pull T off the front', 'stick T on the end'],
            value: '2 moves',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Could we just try every plan?',
      },
    },
    {
      id: 'too-many',
      label: 'So many plans',
      title: 'Too many plans to try',
      tone: 'pink',
      body: [
        'Every plan is some mix of offs, ons and swaps. Even TEA → EAT has [[pink|63]] different ways to pair the letters up.',
        'For two 20-letter words it is about **260 trillion**. Nobody is checking those one by one.',
      ],
      note: 'Instead, solve small versions of the question and build up.',
      scene: {
        kind: 'growth',
        headline: 'Plans for two words of the same length',
        rows: [
          { left: '3 letters', right: '63 plans' },
          { left: '5 letters', right: '1,683 plans' },
          { left: '10 letters', right: '8,097,453 plans' },
          { left: '20 letters', right: '~260 trillion' },
        ],
        mood: 'dizzy',
      },
    },
    {
      id: 'table',
      label: 'A table of answers',
      title: 'Small questions first',
      tone: 'blue',
      body: [
        'Draw a table. Each box answers a smaller question: how many moves turn the **first few magnets** of TEA into the **first few letters** of EAT?',
        'The extra first row and column (·) mean **no letters yet**. Turning nothing into 2 letters takes 2 moves on; turning 2 magnets into nothing takes 2 moves off.',
      ],
      note: 'The bottom-right box is the real question: all of TEA → all of EAT.',
      scene: {
        kind: 'grid',
        headline: 'Box = moves for the first letters',
        ...labels,
        cells: [
          [0, 1, 2, 3],
          [1, empty, empty, empty],
          [2, empty, empty, empty],
          [3, empty, empty, '?'],
        ],
        frames: [
          {
            hint: 'Top row: from no magnets, stick on 1, 2 or 3 letters → 1, 2, 3 moves.',
            marks: [{ r: 0, c: 1, c2: 3, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Left column: pull off 1, 2 or 3 magnets to get nothing → 1, 2, 3 moves.',
            marks: [{ r: 1, c: 0, r2: 3, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'The bottom-right box is the whole question: TEA → EAT.',
            marks: [{ r: 3, c: 3, tone: 'pink', style: 'ring' }],
            say: { text: 'this is the box we want', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways in',
      title: 'Three ways into a box',
      tone: 'purple',
      body: [
        'Every plan ends with one last move. From the box [[orange|above]]: pull a magnet off. From the [[green|left]]: stick a letter on. From the [[purple|diagonal]]: swap — or nothing at all if the letters already match!',
        'So: letters match → copy the diagonal for free. No match → **1 + the smallest** of the three.',
      ],
      note: 'match → diagonal · no match → 1 + min(above, left, diagonal)',
      scene: {
        kind: 'grid',
        headline: 'Row E: one match, one miss',
        ...labels,
        cells: [
          [0, 1, 2, 3],
          [1, 1, 2, 2],
          [2, empty, empty, empty],
          [3, empty, empty, empty],
        ],
        frames: [
          {
            hint: 'Row E, column E: the letters match, so slide the diagonal 1 down for free.',
            values: [
              [0, 1, 2, 3],
              [1, 1, 2, 2],
              [2, 1, empty, empty],
              [3, empty, empty, empty],
            ],
            marks: [{ r: 2, c: 1, tone: 'blue', style: 'fill' }],
            arrows: [{ from: [1, 0], to: [2, 1], tone: 'purple', label: 'free' }],
            say: { text: 'E = E → copy 1', tone: 'purple' },
          },
          {
            hint: 'Row E, column A: no match. Above 2, left 1, diagonal 1 → 1 + 1 = 2.',
            values: [
              [0, 1, 2, 3],
              [1, 1, 2, 2],
              [2, 1, 2, empty],
              [3, empty, empty, empty],
            ],
            marks: [{ r: 2, c: 2, tone: 'blue', style: 'fill' }],
            arrows: [
              { from: [1, 2], to: [2, 2], tone: 'orange' },
              { from: [2, 1], to: [2, 2], tone: 'green' },
              { from: [1, 1], to: [2, 2], tone: 'purple' },
            ],
            board: [
              { label: '↓ off', value: '2', tone: 'orange' },
              { label: '→ on', value: '1', tone: 'green' },
              { label: '↘ swap', value: '1', tone: 'purple' },
            ],
            say: { text: 'E ≠ A → 1 + min(2, 1, 1) = 2', tone: 'blue' },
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
        'Go row by row, left to right — the same order as the code. Every box only needs boxes that are already filled in.',
      ],
      note: 'Watch the [[purple|diagonal]]: every matching letter lets a number slide down for free.',
      scene: {
        kind: 'grid',
        headline: 'Match → diagonal, else 1 + smallest',
        ...labels,
        cells: [
          [0, 1, 2, 3],
          [1, empty, empty, empty],
          [2, empty, empty, empty],
          [3, empty, empty, empty],
        ],
        frames: [
          {
            hint: 'Edges first: 0, 1, 2, 3 across the top and down the side.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 0, r2: 3, tone: 'orange', style: 'fill' },
            ],
          },
          {
            hint: 'T vs E: no match. 1 + min(1, 1, 0) = 1 — swap T for E.',
            values: [
              [0, 1, 2, 3],
              [1, 1, empty, empty],
              [2, empty, empty, empty],
              [3, empty, empty, empty],
            ],
            marks: [{ r: 1, c: 1, tone: 'blue', style: 'fill' }],
            arrows: [
              { from: [0, 1], to: [1, 1], tone: 'orange' },
              { from: [1, 0], to: [1, 1], tone: 'green' },
              { from: [0, 0], to: [1, 1], tone: 'purple' },
            ],
          },
          {
            hint: 'T vs A: no match. 1 + min(2, 1, 1) = 2.',
            values: [
              [0, 1, 2, 3],
              [1, 1, 2, empty],
              [2, empty, empty, empty],
              [3, empty, empty, empty],
            ],
            marks: [{ r: 1, c: 2, tone: 'blue', style: 'fill' }],
            arrows: [
              { from: [0, 2], to: [1, 2], tone: 'orange' },
              { from: [1, 1], to: [1, 2], tone: 'green' },
              { from: [0, 1], to: [1, 2], tone: 'purple' },
            ],
          },
          {
            hint: 'T vs T: a match! Copy the diagonal for free → 2.',
            values: [
              [0, 1, 2, 3],
              [1, 1, 2, 2],
              [2, empty, empty, empty],
              [3, empty, empty, empty],
            ],
            marks: [{ r: 1, c: 3, tone: 'blue', style: 'fill' }],
            arrows: [{ from: [0, 2], to: [1, 3], tone: 'purple', label: 'free' }],
          },
          {
            hint: 'E vs E: a match! Copy the diagonal → 1.',
            values: [
              [0, 1, 2, 3],
              [1, 1, 2, 2],
              [2, 1, empty, empty],
              [3, empty, empty, empty],
            ],
            marks: [{ r: 2, c: 1, tone: 'blue', style: 'fill' }],
            arrows: [{ from: [1, 0], to: [2, 1], tone: 'purple', label: 'free' }],
          },
          {
            hint: 'E vs A: no match. 1 + min(2, 1, 1) = 2.',
            values: [
              [0, 1, 2, 3],
              [1, 1, 2, 2],
              [2, 1, 2, empty],
              [3, empty, empty, empty],
            ],
            marks: [{ r: 2, c: 2, tone: 'blue', style: 'fill' }],
            arrows: [
              { from: [1, 2], to: [2, 2], tone: 'orange' },
              { from: [2, 1], to: [2, 2], tone: 'green' },
              { from: [1, 1], to: [2, 2], tone: 'purple' },
            ],
          },
          {
            hint: 'E vs T: no match. 1 + min(2, 2, 2) = 3.',
            values: [
              [0, 1, 2, 3],
              [1, 1, 2, 2],
              [2, 1, 2, 3],
              [3, empty, empty, empty],
            ],
            marks: [{ r: 2, c: 3, tone: 'blue', style: 'fill' }],
            arrows: [
              { from: [1, 3], to: [2, 3], tone: 'orange' },
              { from: [2, 2], to: [2, 3], tone: 'green' },
              { from: [1, 2], to: [2, 3], tone: 'purple' },
            ],
          },
          {
            hint: 'A vs E: no match. 1 + min(1, 3, 2) = 2.',
            values: [
              [0, 1, 2, 3],
              [1, 1, 2, 2],
              [2, 1, 2, 3],
              [3, 2, empty, empty],
            ],
            marks: [{ r: 3, c: 1, tone: 'blue', style: 'fill' }],
            arrows: [
              { from: [2, 1], to: [3, 1], tone: 'orange' },
              { from: [3, 0], to: [3, 1], tone: 'green' },
              { from: [2, 0], to: [3, 1], tone: 'purple' },
            ],
          },
          {
            hint: 'A vs A: a match! Copy the diagonal → 1.',
            values: [
              [0, 1, 2, 3],
              [1, 1, 2, 2],
              [2, 1, 2, 3],
              [3, 2, 1, empty],
            ],
            marks: [{ r: 3, c: 2, tone: 'blue', style: 'fill' }],
            arrows: [{ from: [2, 1], to: [3, 2], tone: 'purple', label: 'free' }],
          },
          {
            hint: 'A vs T: no match. 1 + min(3, 1, 2) = 2. TEA → EAT takes 2 moves!',
            values: filled,
            marks: [
              { r: 3, c: 3, tone: 'pink', style: 'fill' },
              { r: 3, c: 3, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [2, 3], to: [3, 3], tone: 'orange' },
              { from: [3, 2], to: [3, 3], tone: 'green' },
              { from: [2, 2], to: [3, 3], tone: 'purple' },
            ],
            say: { text: 'TEA → EAT in 2 moves', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer — and the plan',
      tone: 'pink',
      body: [
        'The bottom-right box says [[pink|2]]. Walk back to where each number came from and you get the actual plan.',
        'One step down = [[orange|pull T off]]. Two free diagonals = E and A stay put. One step right = [[green|stick T on the end]].',
      ],
      note: 'Answer: 2 moves. TEA → EA → EAT.',
      scene: {
        kind: 'grid',
        headline: 'Follow the 2 back to the corner',
        ...labels,
        cells: filled,
        frames: [
          {
            hint: 'The 2 came from the 1 on its left: stick a T on the end.',
            marks: [{ r: 3, c: 3, tone: 'pink', style: 'ring' }],
            arrows: [{ from: [3, 2], to: [3, 3], tone: 'green', label: 'T on' }],
          },
          {
            hint: 'That 1 slid down the diagonal for free: A matches A.',
            marks: [{ r: 3, c: 3, tone: 'pink', style: 'ring' }],
            path: {
              cells: [
                [3, 2],
                [3, 3],
              ],
              tone: 'teal',
            },
            arrows: [{ from: [2, 1], to: [3, 2], tone: 'purple', label: 'A = A' }],
          },
          {
            hint: 'Another free diagonal: E matches E.',
            marks: [{ r: 3, c: 3, tone: 'pink', style: 'ring' }],
            path: {
              cells: [
                [2, 1],
                [3, 2],
                [3, 3],
              ],
              tone: 'teal',
            },
            arrows: [{ from: [1, 0], to: [2, 1], tone: 'purple', label: 'E = E' }],
          },
          {
            hint: 'And that 1 came from above: pull the T off. Back at the corner — done.',
            marks: [{ r: 3, c: 3, tone: 'pink', style: 'ring' }],
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 1],
                [3, 2],
                [3, 3],
              ],
              tone: 'teal',
            },
            arrows: [{ from: [0, 0], to: [1, 0], tone: 'orange', label: 'T off' }],
            board: [
              { label: 'plan', value: 'T off, T on', tone: 'teal' },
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
        'The table is a 2-D slice with one extra row and column. Two loops fill it in exactly the order you just played.',
      ],
      note: 'One box per pair of letter counts, each filled with one quick check.',
      scene: {
        kind: 'code',
        code: 'func editDistance(word1 string, word2 string) int {\n\tm, n := len(word1), len(word2)\n\tdp := make([][]int, m+1)\n\tfor i := range dp {\n\t\tdp[i] = make([]int, n+1)\n\t}\n\tfor i := 0; i <= m; i++ {\n\t\tdp[i][0] = i\n\t}\n\tfor j := 0; j <= n; j++ {\n\t\tdp[0][j] = j\n\t}\n\tfor i := 1; i <= m; i++ {\n\t\tfor j := 1; j <= n; j++ {\n\t\t\tif word1[i-1] == word2[j-1] {\n\t\t\t\tdp[i][j] = dp[i-1][j-1]\n\t\t\t} else {\n\t\t\t\tdp[i][j] = 1 + min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1])\n\t\t\t}\n\t\t}\n\t}\n\treturn dp[m][n]\n}\n',
        notes: [
          {
            match: 'm, n := len(word1), len(word2)',
            note: '3 magnets in TEA, 3 letters in EAT',
            tone: 'teal',
            role: 'setup',
            why: 'The table needs one row per magnet and one column per target letter, plus the empty ones.',
          },
          {
            match: 'dp := make',
            note: 'the table: one extra row and column',
            tone: 'blue',
            role: 'setup',
            why: 'The extra row and column stand for **no letters yet**, so even the first real box has neighbours to look at.',
          },
          {
            match: 'for i := range dp {',
            note: 'give every row its boxes',
            tone: 'blue',
            role: 'loop',
            why: 'Go builds a 2-D table one row at a time, so each row needs its own slice.',
          },
          {
            match: 'dp[i] = make([]int, n+1)',
            note: 'n+1 boxes: one per EAT letter, plus ·',
            tone: 'blue',
            role: 'setup',
            why: 'Every row gets a box for each prefix of EAT, starting with the empty one.',
          },
          {
            match: 'for i := 0; i <= m; i++ {',
            note: 'walk down the left column',
            tone: 'orange',
            role: 'loop',
            why: 'The left column answers: turn the first i magnets into nothing at all.',
          },
          {
            match: 'dp[i][0] = i',
            note: 'left column: pull off i magnets',
            tone: 'orange',
            role: 'store',
            why: 'To turn i magnets into an empty fridge you must [[orange|pull every one off]] — i moves.',
          },
          {
            match: 'for j := 0; j <= n; j++ {',
            note: 'walk across the top row',
            tone: 'green',
            role: 'loop',
            why: 'The top row answers: build the first j letters of EAT from nothing.',
          },
          {
            match: 'dp[0][j] = j',
            note: 'top row: stick on j letters',
            tone: 'green',
            role: 'store',
            why: 'From an empty fridge the only way is to [[green|stick on]] each of the j letters.',
          },
          {
            match: 'for i := 1; i <= m; i++ {',
            note: 'row by row: T, then E, then A',
            tone: 'blue',
            role: 'loop',
            why: 'Rows go top to bottom so the box above is always filled before we need it.',
          },
          {
            match: 'for j := 1; j <= n; j++ {',
            note: 'left to right: E, A, T',
            tone: 'blue',
            role: 'loop',
            why: 'Going left to right means the left and diagonal boxes are ready too.',
          },
          {
            match: 'if word1[i-1] == word2[j-1]',
            note: 'do the two newest letters match?',
            tone: 'purple',
            role: 'compare',
            why: 'If the last magnet already is the letter we want, it can stay put and cost nothing.',
          },
          {
            match: 'dp[i][j] = dp[i-1][j-1]',
            note: 'match: slide down the diagonal, free',
            tone: 'purple',
            role: 'store',
            why: 'A matching letter needs no move, so the cost is whatever the shorter words cost — the [[purple|diagonal]].',
          },
          {
            match: '1 + min(',
            note: '1 + cheapest of above, left, diagonal',
            tone: 'blue',
            role: 'store',
            why: 'One last move is needed: [[orange|pull off]] (above), [[green|stick on]] (left) or [[purple|swap]] (diagonal) — pick the cheapest.',
          },
          {
            match: 'return dp[m][n]',
            note: 'the bottom-right box',
            tone: 'pink',
            role: 'result',
            why: 'That box answers the whole question, all of TEA into all of EAT: [[pink|2]] moves.',
          },
        ],
        cost: {
          time: 'one box per pair of letters → O(m × n)',
          space: 'the whole table → O(m × n)',
        },
      },
    },
  ],
};

export default spec;
