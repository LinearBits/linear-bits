import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: s = "BBBAB" (B = blue bead, A = amber bead) → 4 ("BBBB"). */

const empty = '';

const beads = ['B', 'B', 'B', 'A', 'B'];

const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0 B', '1 B', '2 B', '3 A', '4 B'],
  colLabels: ['0 B', '1 B', '2 B', '3 A', '4 B'],
};

/* dp[i][j] after the pieces of length 2. Boxes below the diagonal stay empty (0). */
const shortDone = [
  [1, 2, empty, empty, empty],
  [empty, 1, 2, empty, empty],
  [empty, empty, 1, 1, empty],
  [empty, empty, empty, 1, 1],
  [empty, empty, empty, empty, 1],
];

const filled = [
  [1, 2, 3, 3, 4],
  [empty, 1, 2, 2, 3],
  [empty, empty, 1, 1, 3],
  [empty, empty, empty, 1, 1],
  [empty, empty, empty, empty, 1],
];

const spec: ScribbleSpec = {
  itemId: 'imp-67-longest-palindromic-subsequence',
  title: 'How Longest Palindrome Subsequence works',
  kicker: 'Five beads on a string and the longest mirror pattern hiding inside',
  steps: [
    {
      id: 'story',
      label: 'The beads',
      title: 'The best mirror bracelet',
      tone: 'teal',
      body: [
        'Your cousin threaded five beads on a string: [[blue|blue, blue, blue]], [[orange|amber]], [[blue|blue]]. Write them as **B B B A B**.',
        'You may pull beads off, but never change their order. What is the longest pattern you can keep that reads the **same from both ends**?',
      ],
      note: 'A pattern that reads the same both ways is a **palindrome**. The kept beads don’t have to be next to each other.',
      scene: {
        kind: 'story',
        headline: 'Longest mirror pattern you can keep?',
        props: [
          { icon: 'gem', label: 'Five beads', sub: 'B B B A B', tone: 'blue' },
          { icon: 'puzzle', label: 'Pull some off', sub: 'never reorder', tone: 'orange' },
          { icon: 'crown', label: 'Mirror pattern', sub: 'same both ways', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Find the length of the longest one.',
      },
    },
    {
      id: 'chunk-or-skip',
      label: 'Chunk or skip?',
      title: 'Look for a mirror chunk?',
      tone: 'pink',
      body: [
        'The obvious idea: find the longest mirror made of beads **side by side**. B B B is one, and so is B A B: [[red|3 beads]].',
        'But you are allowed to skip beads. Pull out the amber one and **B B B B** is a mirror: [[green|4 beads]].',
      ],
      note: 'Skipping makes the choices explode — we need a smarter way to try them.',
      scene: {
        kind: 'cards',
        headline: 'Side by side, or skip beads?',
        cards: [
          {
            title: 'Unbroken chunk',
            lines: ['beads side by side', 'B B B or B A B'],
            value: '3 beads',
            tone: 'red',
            icon: 'gem',
          },
          {
            title: 'Skip beads',
            lines: ['pull out the amber one', 'B B B B is a mirror'],
            value: '4 beads',
            tone: 'green',
            icon: 'crown',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Too many patterns',
      title: 'Try every pattern?',
      tone: 'pink',
      body: [
        'Each bead is kept or pulled off, so every new bead **doubles** the number of patterns to check.',
      ],
      note: '5 beads → 2 × 2 × 2 × 2 × 2 = 32 patterns.',
      scene: {
        kind: 'growth',
        headline: 'Patterns you could keep',
        icon: 'gem',
        rows: [
          { left: '5 beads', right: '32 patterns' },
          { left: '20 beads', right: '1,048,576 patterns' },
          { left: '40 beads', right: '1.1 trillion' },
        ],
        mood: 'dizzy',
        footer: 'Instead: solve small pieces of the string first.',
      },
    },
    {
      id: 'two-ends',
      label: 'Two ends',
      title: 'Look at the two ends',
      tone: 'orange',
      body: [
        'Take any piece of the string, from bead i to bead j. If its two **end beads match**, they wrap around the best mirror of the inside: [[green|inside + 2]].',
        'If they don’t match, one end must go. Try dropping the [[blue|left end]] and the [[orange|right end]], and keep the better.',
      ],
      note: 'ends match → inside + 2 · ends differ → max(drop left, drop right)',
      scene: {
        kind: 'array',
        headline: 'Every piece asks about its two ends',
        rows: [{ values: beads }],
        frames: [
          {
            hint: 'Piece 0–2 is B B B. The ends match, the inside B is a mirror of 1 → 1 + 2 = 3.',
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'bracket' },
              { from: 0, tone: 'green', style: 'ring' },
              { from: 2, tone: 'green', style: 'ring' },
              { from: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'inside', value: '1', tone: 'green' },
              { label: 'best', value: '1 + 2 = 3', tone: 'green' },
            ],
          },
          {
            hint: 'Piece 1–3 is B B A. B ≠ A: drop left → B A (1), drop right → B B (2). Keep 2.',
            marks: [
              { from: 1, to: 3, tone: 'orange', style: 'bracket' },
              { from: 1, tone: 'blue', style: 'ring' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'drop left', value: '1', tone: 'blue' },
              { label: 'drop right', value: '2', tone: 'orange' },
              { label: 'best', value: '2', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'short-pieces',
      label: 'Short pieces first',
      title: 'Start with tiny pieces',
      tone: 'green',
      body: [
        'Keep the answers in a table: row = first bead of the piece, column = last bead. One bead alone is a mirror, so the diagonal is all [[green|1]].',
        'Then every piece of 2 beads. Its inside is empty, which counts as 0.',
      ],
      note: 'In the table, the inside is the box [[green|down-left]], drop-left is [[blue|below]], drop-right is [[orange|left]].',
      scene: {
        kind: 'grid',
        headline: 'Row = first bead, column = last bead',
        ...labels,
        cells: [
          [empty, empty, empty, empty, empty],
          [empty, empty, empty, empty, empty],
          [empty, empty, empty, empty, empty],
          [empty, empty, empty, empty, empty],
          [empty, empty, empty, empty, empty],
        ],
        frames: [
          {
            hint: 'Pieces of 1 bead: each one is a mirror of length 1.',
            values: [
              [1, empty, empty, empty, empty],
              [empty, 1, empty, empty, empty],
              [empty, empty, 1, empty, empty],
              [empty, empty, empty, 1, empty],
              [empty, empty, empty, empty, 1],
            ],
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'fill' },
              { r: 1, c: 1, tone: 'green', style: 'fill' },
              { r: 2, c: 2, tone: 'green', style: 'fill' },
              { r: 3, c: 3, tone: 'green', style: 'fill' },
              { r: 4, c: 4, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'Piece 0–1, B B: the ends match, the inside is empty (0) → 0 + 2 = 2.',
            values: [
              [1, 2, empty, empty, empty],
              [empty, 1, empty, empty, empty],
              [empty, empty, 1, empty, empty],
              [empty, empty, empty, 1, empty],
              [empty, empty, empty, empty, 1],
            ],
            marks: [{ r: 0, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [1, 0], to: [0, 1], tone: 'green', label: '+2' }],
          },
          {
            hint: 'Piece 1–2, B B: the ends match again → 0 + 2 = 2.',
            values: [
              [1, 2, empty, empty, empty],
              [empty, 1, 2, empty, empty],
              [empty, empty, 1, empty, empty],
              [empty, empty, empty, 1, empty],
              [empty, empty, empty, empty, 1],
            ],
            marks: [{ r: 1, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [2, 1], to: [1, 2], tone: 'green', label: '+2' }],
          },
          {
            hint: 'Piece 2–3, B A: no match. Drop left (1) or drop right (1) → 1.',
            values: [
              [1, 2, empty, empty, empty],
              [empty, 1, 2, empty, empty],
              [empty, empty, 1, 1, empty],
              [empty, empty, empty, 1, empty],
              [empty, empty, empty, empty, 1],
            ],
            marks: [{ r: 2, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [3, 3], to: [2, 3], tone: 'blue' },
              { from: [2, 2], to: [2, 3], tone: 'orange' },
            ],
          },
          {
            hint: 'Piece 3–4, A B: no match. Both options are 1 → 1.',
            values: shortDone,
            marks: [{ r: 3, c: 4, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [4, 4], to: [3, 4], tone: 'blue' },
              { from: [3, 3], to: [3, 4], tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'longer-pieces',
      label: 'Longer pieces',
      title: 'Grow the pieces',
      tone: 'green',
      body: [
        'Now pieces of 3 beads, then 4, then all 5. Each answer needs only shorter pieces, which are already in the table.',
      ],
      note: 'The top-right box is the whole string: bead 0 to bead 4.',
      scene: {
        kind: 'grid',
        headline: 'Longer and longer pieces',
        ...labels,
        cells: shortDone,
        frames: [
          {
            hint: 'Piece 0–2, B B B: ends match, inside B is 1 → 1 + 2 = 3.',
            values: [
              [1, 2, 3, empty, empty],
              [empty, 1, 2, empty, empty],
              [empty, empty, 1, 1, empty],
              [empty, empty, empty, 1, 1],
              [empty, empty, empty, empty, 1],
            ],
            marks: [{ r: 0, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [1, 1], to: [0, 2], tone: 'green', label: '+2' }],
          },
          {
            hint: 'Piece 1–3, B B A: no match. Drop left 1, drop right 2 → 2.',
            values: [
              [1, 2, 3, empty, empty],
              [empty, 1, 2, 2, empty],
              [empty, empty, 1, 1, empty],
              [empty, empty, empty, 1, 1],
              [empty, empty, empty, empty, 1],
            ],
            marks: [{ r: 1, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [2, 3], to: [1, 3], tone: 'blue' },
              { from: [1, 2], to: [1, 3], tone: 'orange' },
            ],
          },
          {
            hint: 'Piece 2–4, B A B: ends match, inside A is 1 → 1 + 2 = 3.',
            values: [
              [1, 2, 3, empty, empty],
              [empty, 1, 2, 2, empty],
              [empty, empty, 1, 1, 3],
              [empty, empty, empty, 1, 1],
              [empty, empty, empty, empty, 1],
            ],
            marks: [{ r: 2, c: 4, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [3, 3], to: [2, 4], tone: 'green', label: '+2' }],
          },
          {
            hint: 'Piece 0–3, B B B A: no match. Drop left 2, drop right 3 → 3.',
            values: [
              [1, 2, 3, 3, empty],
              [empty, 1, 2, 2, empty],
              [empty, empty, 1, 1, 3],
              [empty, empty, empty, 1, 1],
              [empty, empty, empty, empty, 1],
            ],
            marks: [{ r: 0, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [1, 3], to: [0, 3], tone: 'blue' },
              { from: [0, 2], to: [0, 3], tone: 'orange' },
            ],
          },
          {
            hint: 'Piece 1–4, B B A B: ends match, inside B A is 1 → 1 + 2 = 3.',
            values: [
              [1, 2, 3, 3, empty],
              [empty, 1, 2, 2, 3],
              [empty, empty, 1, 1, 3],
              [empty, empty, empty, 1, 1],
              [empty, empty, empty, empty, 1],
            ],
            marks: [{ r: 1, c: 4, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [2, 3], to: [1, 4], tone: 'green', label: '+2' }],
          },
          {
            hint: 'The whole string, B B B A B: ends match, inside B B A is 2 → 2 + 2 = 4!',
            values: filled,
            marks: [
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
              { r: 0, c: 4, tone: 'pink', style: 'ring' },
            ],
            arrows: [{ from: [1, 3], to: [0, 4], tone: 'green', label: '+2' }],
            say: { text: 'longest mirror: 4 beads', tone: 'pink' },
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
        'The top-right box says [[pink|4]]. The two outer B’s matched and wrapped the best of B B A, which was B B.',
        'So keep beads 0, 1, 2 and 4, and pull off the amber bead: **B B B B**.',
      ],
      note: 'Answer: 4.',
      scene: {
        kind: 'array',
        headline: 'Keep four beads, drop the amber one',
        rows: [{ values: beads }],
        frames: [
          {
            hint: 'Outer ends 0 and 4 wrap the inside pair 1 and 2. Bead 3 goes.',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'fill' },
              { from: 4, tone: 'blue', style: 'fill' },
              { from: 3, tone: 'red', style: 'cross' },
              { from: 0, to: 4, tone: 'pink', style: 'bracket' },
            ],
            hops: [{ from: 0, to: 4, tone: 'pink', label: 'mirror' }],
            board: [{ label: 'answer', value: '4 (B B B B)', tone: 'pink' }],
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
        'The table is dp[i][j]. The outer loop is the piece length, so short pieces are always done before the long ones that need them.',
      ],
      note: 'About n × n ÷ 2 pieces, each answered with one quick check.',
      scene: {
        kind: 'code',
        code: 'func longestPalindromicSubsequence(s string) int {\n\tn := len(s)\n\tdp := make([][]int, n)\n\tfor i := range dp {\n\t\tdp[i] = make([]int, n)\n\t\tdp[i][i] = 1\n\t}\n\tfor length := 2; length <= n; length++ {\n\t\tfor i := 0; i+length-1 < n; i++ {\n\t\t\tj := i + length - 1\n\t\t\tif s[i] == s[j] {\n\t\t\t\tdp[i][j] = dp[i+1][j-1] + 2\n\t\t\t} else {\n\t\t\t\tdp[i][j] = max(dp[i+1][j], dp[i][j-1])\n\t\t\t}\n\t\t}\n\t}\n\treturn dp[0][n-1]\n}\n',
        notes: [
          {
            match: 'n := len(s)',
            note: 'five beads on the string',
            tone: 'teal',
            role: 'setup',
            why: 'The table has one row and one column per bead: row = first bead of the piece, column = last.',
          },
          {
            match: 'dp := make',
            note: 'the table of pieces',
            tone: 'teal',
            role: 'setup',
            why: 'Box (i, j) will hold the longest mirror you can keep from bead i to bead j.',
          },
          {
            match: 'for i := range dp {',
            note: 'set up every row',
            tone: 'green',
            role: 'loop',
            why: 'Each row needs its own slice, and its own one-bead piece on the diagonal.',
          },
          {
            match: 'dp[i] = make([]int, n)',
            note: 'a row of boxes, all 0',
            tone: 'teal',
            role: 'setup',
            why: 'Boxes below the diagonal are empty pieces and stay 0.',
          },
          {
            match: 'dp[i][i] = 1',
            note: 'one bead alone is a mirror',
            tone: 'green',
            role: 'store',
            why: 'A single bead reads the same both ways, so the diagonal is all [[green|1]].',
          },
          {
            match: 'for length := 2',
            note: 'short pieces first, then longer',
            tone: 'teal',
            role: 'loop',
            why: 'Every answer needs only shorter pieces, so pieces of 2 come before 3, then 4, then all 5.',
          },
          {
            match: 'for i := 0; i+length-1 < n; i++ {',
            note: 'slide the piece along the string',
            tone: 'teal',
            role: 'loop',
            why: 'Every start i whose piece still fits on the string gets its box filled.',
          },
          {
            match: 'j := i + length - 1',
            note: 'the piece’s last bead',
            tone: 'teal',
            role: 'setup',
            why: 'Start and length fix the end bead of the piece.',
          },
          {
            match: 'if s[i] == s[j]',
            note: 'do the two end beads match?',
            tone: 'green',
            role: 'compare',
            why: 'Matching ends can wrap around the best mirror of the inside.',
          },
          {
            match: 'dp[i+1][j-1] + 2',
            note: 'match: inside + 2',
            tone: 'green',
            role: 'store',
            why: 'The two outer B’s wrap the best of B B A (2 beads), giving [[pink|4]].',
          },
          {
            match: 'max(dp[i+1][j], dp[i][j-1])',
            note: 'no match: drop one end, keep the better',
            tone: 'orange',
            role: 'store',
            why: 'Different ends can’t both be kept, so try without the [[blue|left]] or without the [[orange|right]] bead.',
          },
          {
            match: 'return dp[0][n-1]',
            note: 'the whole string: top-right box',
            tone: 'pink',
            role: 'result',
            why: 'The piece from the first bead to the last is the whole string: [[pink|4]] beads, B B B B.',
          },
        ],
        cost: {
          time: 'every piece (i, j) once → O(n²)',
          space: 'an n × n table → O(n²)',
        },
      },
    },
  ],
};

export default spec;
