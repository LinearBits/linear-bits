import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "seeds" → 1 (keep s e e s, give d a partner: "sdeeds").
 * Trace from the catalog solution, in the Go loop order (l = 3 → 0, r = l+1 → 4):
 *   (3,4) ds ≠ → max(1, 1) = 1     (2,3) ed ≠ → 1     (2,4) eds ≠ → max(1, 1) = 1
 *   (1,2) ee = → inside 0 + 2 = 2  (1,3) eed ≠ → max(below 1, left 2) = 2
 *   (1,4) eeds ≠ → max(1, 2) = 2   (0,1) se ≠ → 1     (0,2) see ≠ → max(2, 1) = 2
 *   (0,3) seed ≠ → max(2, 2) = 2   (0,4) seeds = → inside dp[1][3] 2 + 2 = 4
 *   answer n − dp[0][4] = 5 − 4 = 1.
 */

const e = '';

const word = ['s', 'e', 'e', 'd', 's'];

const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0 s', '1 e', '2 e', '3 d', '4 s'],
  colLabels: ['0 s', '1 e', '2 e', '3 d', '4 s'],
};

const diagonal = [
  [1, e, e, e, e],
  [e, 1, e, e, e],
  [e, e, 1, e, e],
  [e, e, e, 1, e],
  [e, e, e, e, 1],
];

const lowerDone = [
  [1, e, e, e, e],
  [e, 1, 2, 2, 2],
  [e, e, 1, 1, 1],
  [e, e, e, 1, 1],
  [e, e, e, e, 1],
];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-min-insertions-to-form-palin',
  title: 'How Fewest Insertions works',
  kicker: 'A seed packet label, a pencil, and the fewest letters to make it a mirror',
  steps: [
    {
      id: 'story',
      label: 'The seed packet',
      title: 'Make the label read both ways',
      tone: 'teal',
      body: [
        'A seed packet is labelled **s e e d s**. Your little brother wants the label to read the [[pink|same from both ends]].',
        'You may squeeze in new letters anywhere, but never rub one out or swap two. What is the **fewest** letters you must add?',
      ],
      note: 'A word that reads the same both ways is a **palindrome**.',
      scene: {
        kind: 'story',
        headline: 'Fewest letters to add?',
        props: [
          { icon: 'letters', label: 'The label', sub: 's e e d s', tone: 'blue', badge: '5' },
          { icon: 'gift', label: 'Squeeze in', sub: 'add letters only', tone: 'orange' },
          { icon: 'crown', label: 'Mirror word', sub: 'same both ways', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Count the new letters.',
      },
    },
    {
      id: 'copy-or-keep',
      label: 'Copy or keep?',
      title: 'Don’t copy the whole word',
      tone: 'pink',
      body: [
        'One easy fix: glue the word’s mirror onto the end, s e e d s + d e e s. That always works, but it adds [[red|4 letters]].',
        'Better: some letters already pair up. s…s and e e mirror each other. Keep them, and only the **d** needs a partner: [[green|1 letter]].',
      ],
      note: 'Every letter you can keep in a mirror is one letter you don’t have to add.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fix the label',
        cards: [
          {
            title: 'Copy the mirror',
            lines: ['seeds + dees', 'seedsdees', 'always works'],
            value: '+4',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Keep what pairs',
            lines: ['s e e s already mirror', 'd gets a partner', 'sdeeds'],
            value: '+1',
            tone: 'green',
            icon: 'crown',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'The key idea',
      title: 'Add = length − letters you keep',
      tone: 'orange',
      body: [
        'Pick the **longest mirror** you can make by keeping some letters in order (you may skip letters). Here that is s e e s: 4 letters.',
        'Every letter left out needs one new partner. So the answer is [[orange|5 − 4 = 1]].',
      ],
      note: 'The kept letters don’t have to be side by side. That kind of pick is called a subsequence.',
      scene: {
        kind: 'array',
        headline: 'Keep the mirror, partner the rest',
        rows: [
          { label: 'label', values: word },
          { label: 'fixed', values: [e, e, e, e, e, e] },
        ],
        frames: [
          {
            hint: 'Keep s, e, e, s: they already read the same both ways. d is left out.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 0, from: 4, tone: 'green', style: 'fill' },
              { row: 0, from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'kept', value: '4', tone: 'green' },
              { label: 'left out', value: '1 (d)', tone: 'orange' },
            ],
          },
          {
            hint: 'Give d a twin on the other side of e e. One new letter: s d e e d s.',
            values: [word, ['s', 'd', 'e', 'e', 'd', 's']],
            marks: [
              { row: 1, from: 1, tone: 'orange', style: 'fill' },
              { row: 1, from: 4, tone: 'orange', style: 'ring' },
            ],
            links: [{ from: [0, 3], to: [1, 1], tone: 'orange', label: 'new d' }],
            board: [{ label: 'added', value: '5 − 4 = 1', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'two-ends',
      label: 'Look at the ends',
      title: 'Each piece asks about its two ends',
      tone: 'purple',
      body: [
        'Take any piece, from letter l to letter r. If the two **end letters match**, they wrap the best mirror of the inside: [[green|inside + 2]].',
        'If they differ, one end must be left out. Try dropping the [[blue|left end]] and the [[orange|right end]], and keep the better.',
      ],
      note: 'ends match → inside + 2 · ends differ → max(drop left, drop right)',
      scene: {
        kind: 'array',
        headline: 'Two pieces of s e e d s',
        rows: [{ values: word }],
        frames: [
          {
            hint: 'Piece e e d: e ≠ d. Drop left → e d keeps 1. Drop right → e e keeps 2. Best 2.',
            marks: [
              { from: 1, to: 3, tone: 'purple', style: 'bracket' },
              { from: 1, tone: 'blue', style: 'ring' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'drop left', value: '1', tone: 'blue' },
              { label: 'drop right', value: '2', tone: 'orange' },
              { label: 'best', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'The whole word: s = s. They wrap the inside e e d, whose best is 2 → 2 + 2 = 4.',
            marks: [
              { from: 0, to: 4, tone: 'purple', style: 'bracket' },
              { from: 0, tone: 'green', style: 'ring' },
              { from: 4, tone: 'green', style: 'ring' },
              { from: 1, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'inside', value: '2', tone: 'green' },
              { label: 'best', value: '2 + 2 = 4', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'table-bottom',
      label: 'Fill from the bottom',
      title: 'A table of pieces, bottom row first',
      tone: 'green',
      body: [
        'Row = first letter l, column = last letter r. Each box holds the longest mirror inside that piece. One letter alone is a mirror of [[green|1]].',
        'The Go loop starts with l = 3 and works **up**, filling each row left to right, so every box it needs is already filled.',
      ],
      note: 'Inside = the box [[green|down-left]]. Drop left = the box [[blue|below]]. Drop right = the box to the [[orange|left]].',
      scene: {
        kind: 'grid',
        headline: 'Row = first letter, column = last letter',
        ...labels,
        cells: diagonal,
        frames: [
          {
            hint: 'Pieces of one letter: each is a mirror of length 1.',
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'fill' },
              { r: 1, c: 1, tone: 'green', style: 'fill' },
              { r: 2, c: 2, tone: 'green', style: 'fill' },
              { r: 3, c: 3, tone: 'green', style: 'fill' },
              { r: 4, c: 4, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'Row 3, piece d s: d ≠ s. Below 1, left 1 → 1.',
            values: [
              [1, e, e, e, e],
              [e, 1, e, e, e],
              [e, e, 1, e, e],
              [e, e, e, 1, 1],
              [e, e, e, e, 1],
            ],
            marks: [{ r: 3, c: 4, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [4, 4], to: [3, 4], tone: 'blue' },
              { from: [3, 3], to: [3, 4], tone: 'orange' },
            ],
          },
          {
            hint: 'Row 2, piece e d: e ≠ d. Below 1, left 1 → 1.',
            values: [
              [1, e, e, e, e],
              [e, 1, e, e, e],
              [e, e, 1, 1, e],
              [e, e, e, 1, 1],
              [e, e, e, e, 1],
            ],
            marks: [{ r: 2, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [3, 3], to: [2, 3], tone: 'blue' },
              { from: [2, 2], to: [2, 3], tone: 'orange' },
            ],
          },
          {
            hint: 'Piece e d s: e ≠ s. Below 1, left 1 → 1.',
            values: [
              [1, e, e, e, e],
              [e, 1, e, e, e],
              [e, e, 1, 1, 1],
              [e, e, e, 1, 1],
              [e, e, e, e, 1],
            ],
            marks: [{ r: 2, c: 4, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [3, 4], to: [2, 4], tone: 'blue' },
              { from: [2, 3], to: [2, 4], tone: 'orange' },
            ],
          },
          {
            hint: 'Row 1, piece e e: a match! The inside is empty (0) → 0 + 2 = 2.',
            values: [
              [1, e, e, e, e],
              [e, 1, 2, e, e],
              [e, e, 1, 1, 1],
              [e, e, e, 1, 1],
              [e, e, e, e, 1],
            ],
            marks: [{ r: 1, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [2, 1], to: [1, 2], tone: 'green', label: '+2' }],
          },
          {
            hint: 'Piece e e d: e ≠ d. Below 1, left 2 → 2.',
            values: [
              [1, e, e, e, e],
              [e, 1, 2, 2, e],
              [e, e, 1, 1, 1],
              [e, e, e, 1, 1],
              [e, e, e, e, 1],
            ],
            marks: [{ r: 1, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [2, 3], to: [1, 3], tone: 'blue' },
              { from: [1, 2], to: [1, 3], tone: 'orange' },
            ],
          },
          {
            hint: 'Piece e e d s: e ≠ s. Below 1, left 2 → 2.',
            values: lowerDone,
            marks: [{ r: 1, c: 4, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [2, 4], to: [1, 4], tone: 'blue' },
              { from: [1, 3], to: [1, 4], tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'table-top',
      label: 'The top row',
      title: 'The top row holds the whole word',
      tone: 'green',
      body: [
        'Row 0 is every piece that starts with the first s. Its last box, column 4, is the **whole word**.',
      ],
      note: 'The top-right box is the longest mirror you can keep from s e e d s.',
      scene: {
        kind: 'grid',
        headline: 'Row 0: pieces that start at the first s',
        ...labels,
        cells: lowerDone,
        frames: [
          {
            hint: 'Rows 1 to 4 are done. Only row 0 is left.',
            marks: [{ r: 0, c: 1, r2: 0, c2: 4, tone: 'faint', style: 'fill' }],
          },
          {
            hint: 'Piece s e: s ≠ e. Below 1, left 1 → 1.',
            values: [
              [1, 1, e, e, e],
              [e, 1, 2, 2, 2],
              [e, e, 1, 1, 1],
              [e, e, e, 1, 1],
              [e, e, e, e, 1],
            ],
            marks: [{ r: 0, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [1, 1], to: [0, 1], tone: 'blue' },
              { from: [0, 0], to: [0, 1], tone: 'orange' },
            ],
          },
          {
            hint: 'Piece s e e: s ≠ e. Below 2, left 1 → 2.',
            values: [
              [1, 1, 2, e, e],
              [e, 1, 2, 2, 2],
              [e, e, 1, 1, 1],
              [e, e, e, 1, 1],
              [e, e, e, e, 1],
            ],
            marks: [{ r: 0, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [1, 2], to: [0, 2], tone: 'blue' },
              { from: [0, 1], to: [0, 2], tone: 'orange' },
            ],
          },
          {
            hint: 'Piece s e e d: s ≠ d. Below 2, left 2 → 2.',
            values: [
              [1, 1, 2, 2, e],
              [e, 1, 2, 2, 2],
              [e, e, 1, 1, 1],
              [e, e, e, 1, 1],
              [e, e, e, e, 1],
            ],
            marks: [{ r: 0, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [1, 3], to: [0, 3], tone: 'blue' },
              { from: [0, 2], to: [0, 3], tone: 'orange' },
            ],
          },
          {
            hint: 'The whole word, s e e d s: s = s! Inside e e d is 2 → 2 + 2 = 4.',
            values: [
              [1, 1, 2, 2, 4],
              [e, 1, 2, 2, 2],
              [e, e, 1, 1, 1],
              [e, e, e, 1, 1],
              [e, e, e, e, 1],
            ],
            marks: [
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
              { r: 0, c: 4, tone: 'pink', style: 'ring' },
            ],
            arrows: [{ from: [1, 3], to: [0, 4], tone: 'green', label: '+2' }],
            board: [
              { label: 'keep', value: '4', tone: 'green' },
              { label: 'add', value: '5 − 4 = 1', tone: 'pink' },
            ],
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
        'The top-right box says you can keep **4** letters in a mirror. The word has 5, so only [[pink|1]] letter is missing its partner.',
        'Add one d and the label reads **s d e e d s**, the same from both ends.',
      ],
      note: 'Answer: 1.',
      scene: {
        kind: 'array',
        headline: 's d e e d s reads the same both ways',
        rows: [{ values: ['s', 'd', 'e', 'e', 'd', 's'] }],
        frames: [
          {
            hint: 'The new d at spot 1 mirrors the old d at spot 4.',
            marks: [
              { from: 1, tone: 'orange', style: 'fill' },
              { from: 0, to: 5, tone: 'pink', style: 'bracket' },
            ],
            hops: [{ from: 1, to: 4, tone: 'orange', label: 'd = d' }],
            board: [{ label: 'answer', value: '1', tone: 'pink' }],
            say: { text: 'one new letter makes a mirror ✓', tone: 'green' },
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
        'dp is the table. The outer loop walks l from the bottom row up, the inner loop walks r to the right, so below, left and down-left are always ready.',
      ],
      note: 'Go fills the boxes under the diagonal with 0. That 0 is the “empty inside” of a two-letter piece.',
      scene: {
        kind: 'code',
        code: 'func minInsertionsToFormPalin(s string) int {\n\tn := len(s)\n\tif n == 0 {\n\t\treturn 0\n\t}\n\tdp := make([][]int, n)\n\tfor i := range dp {\n\t\tdp[i] = make([]int, n)\n\t\tdp[i][i] = 1\n\t}\n\tfor l := n - 2; l >= 0; l-- {\n\t\tfor r := l + 1; r < n; r++ {\n\t\t\tif s[l] == s[r] {\n\t\t\t\tdp[l][r] = dp[l+1][r-1] + 2\n\t\t\t} else {\n\t\t\t\tdp[l][r] = max(dp[l+1][r], dp[l][r-1])\n\t\t\t}\n\t\t}\n\t}\n\treturn n - dp[0][n-1]\n}\n',
        notes: [
          {
            match: 'n := len(s)',
            note: '5 letters on the label',
            tone: 'teal',
            role: 'setup',
            why: 'The answer is n minus the letters we can keep, so we need the length.',
          },
          {
            match: 'if n == 0 {',
            note: 'an empty label?',
            tone: 'red',
            role: 'guard',
            why: 'An empty word already reads the same both ways, and dp would have no boxes.',
          },
          {
            match: 'return 0',
            note: 'nothing to add',
            tone: 'red',
            role: 'result',
            why: 'No letters means no partners are missing.',
          },
          {
            match: 'dp := make([][]int, n)',
            note: 'the table: one row per first letter',
            tone: 'teal',
            role: 'setup',
            why: 'Box [l][r] will hold the longest mirror we can keep inside piece l..r.',
          },
          {
            match: 'for i := range dp {',
            note: 'build every row',
            tone: 'teal',
            role: 'loop',
            why: 'Each of the 5 rows needs its own row of boxes before filling.',
          },
          {
            match: 'dp[i] = make([]int, n)',
            note: '5 empty boxes in this row',
            tone: 'teal',
            role: 'setup',
            why: 'Boxes start at 0; the ones under the diagonal stay 0 as the empty inside.',
          },
          {
            match: 'dp[i][i] = 1',
            note: 'one letter alone is a mirror',
            tone: 'green',
            role: 'store',
            why: 'A single letter reads the same both ways, so every diagonal box is [[green|1]].',
          },
          {
            match: 'for l := n - 2; l >= 0; l-- {',
            note: 'start at the bottom row, move up',
            tone: 'teal',
            role: 'loop',
            why: 'Each box needs the row below it, so rows are filled from l = 3 up to 0.',
          },
          {
            match: 'for r := l + 1; r < n; r++ {',
            note: 'fill each row left to right',
            tone: 'teal',
            role: 'loop',
            why: 'Each box also needs the box to its left, so a row fills from left to right.',
          },
          {
            match: 'if s[l] == s[r] {',
            note: 'do the two end letters match?',
            tone: 'green',
            role: 'compare',
            why: "Matching ends (s…s, e e) can both be kept around the inside's best mirror.",
          },
          {
            match: 'dp[l][r] = dp[l+1][r-1] + 2',
            note: 'match: inside + 2',
            tone: 'green',
            role: 'store',
            why: "seeds: the ends s, s wrap eed's best (2), so the whole word keeps 4.",
          },
          {
            match: 'dp[l][r] = max(dp[l+1][r], dp[l][r-1])',
            note: 'no match: drop an end, keep the better',
            tone: 'orange',
            role: 'store',
            why: 'Ends that differ cannot both stay; try dropping the [[blue|left]] or the [[orange|right]] end.',
          },
          {
            match: 'return n - dp[0][n-1]',
            note: 'letters left out = letters to add',
            tone: 'pink',
            role: 'result',
            why: 'The whole word keeps 4 letters, so 5 − 4 = **1** letter (a d) must be added.',
          },
        ],
        cost: {
          time: 'every piece (l, r) once → O(n²)',
          space: 'an n × n table → O(n²)',
        },
      },
    },
  ],
};

export default spec;
