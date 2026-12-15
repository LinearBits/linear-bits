import type { GridScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example (the classic first example):
 *   0 1 1 0
 *   0 1 1 0
 *   0 0 0 1   → 3 (the diagonal (0,1) (1,2) (2,3)).
 *
 * Instrumented trace (pythonSolution, same as the Go); counts are
 * h = across →, v = down ↓, d = diagonal ↘, a = anti-diagonal ↙:
 *   (0,1) h1 v1 d1 a1   longest 1
 *   (0,2) h2 v1 d1 a1   longest 2
 *   (1,1) h1 v2 d1 a2   longest 2
 *   (1,2) h2 v2 d2 a1   longest 2
 *   (2,3) h1 v1 d3 a1   longest 3
 * The Go keeps only the row above (dp) and the current row (nd); the
 * drawing keeps every row so the counts stay visible.
 */

const stickers = [
  [0, 1, 1, 0],
  [0, 1, 1, 0],
  [0, 0, 0, 1],
];

/** [row, col, h, v, d, a] for each 1, in scan order. */
const runs: [number, number, number, number, number, number][] = [
  [0, 1, 1, 1, 1, 1],
  [0, 2, 2, 1, 1, 1],
  [1, 1, 1, 2, 1, 2],
  [1, 2, 2, 2, 2, 1],
  [2, 3, 1, 1, 3, 1],
];

/** The four count tables after the first k ones: → | ↓ on top, ↘ | ↙ below. */
const tables = (k: number): SpecCell[][] => {
  const out: number[][] = Array.from({ length: 6 }, () => Array.from({ length: 8 }, () => 0));
  for (const [r, c, h, v, d, a] of runs.slice(0, k)) {
    out[r]![c] = h;
    out[r]![c + 4] = v;
    out[r + 3]![c] = d;
    out[r + 3]![c + 4] = a;
  }
  return out;
};

const panels: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'gaps' | 'headline'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '0', '1', '2'],
  colLabels: ['0', '1', '2', '3', '0', '1', '2', '3'],
  gaps: { cols: [3], rows: [2] },
  headline: '→ across | ↓ down  /  ↘ diagonal | ↙ anti',
};

const sheet: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '3'],
  cells: stickers,
};

/** Ring one cell in all four tables. */
const ringAll = (r: number, c: number) =>
  [
    [r, c],
    [r, c + 4],
    [r + 3, c],
    [r + 3, c + 4],
  ].map(([rr, cc]) => ({ r: rr!, c: cc!, tone: 'teal' as const, style: 'ring' as const }));

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-longest-line-of-consecutive-one-in-matrix',
  title: 'How Longest Line of Ones works',
  kicker: 'A sticker sheet, four directions, and counts that pass themselves along',
  steps: [
    {
      id: 'story',
      label: 'The sticker sheet',
      title: 'The longest line of stars',
      tone: 'teal',
      body: [
        'A sheet of paper is a 3 × 4 grid. Some squares have a [[yellow|star sticker]] (1), the rest are blank (0).',
        'A line is stars in a row with no gap, running **across**, **down**, **diagonally ↘** or **anti-diagonally ↙**. How many stars are in the longest line?',
      ],
      note: 'Like four-in-a-row: lines can go in any of the four straight directions.',
      scene: {
        kind: 'story',
        headline: 'Stars in a straight line, no gaps',
        props: [
          { icon: 'tictactoe', label: 'Sticker sheet', sub: '1 = a star', tone: 'teal' },
          { icon: 'gem', label: 'Four directions', sub: '→  ↓  ↘  ↙', tone: 'yellow' },
          { icon: 'trophy', label: 'Longest line', sub: 'how many stars?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'No stars at all? The answer is 0.',
      },
    },
    {
      id: 'four-lines',
      label: 'Four kinds of line',
      title: 'Lines in four directions',
      tone: 'blue',
      body: [
        'Here is our sheet with 5 stars. Each direction has its own best line. Most are 2 stars long, but one direction hides a line of [[green|3]].',
      ],
      note: '↙ is the “anti-diagonal”: down and to the left.',
      scene: {
        ...sheet,
        headline: 'The best line in each direction',
        frames: [
          {
            hint: 'Across →: (0, 1) and (0, 2) make a line of 2.',
            path: {
              cells: [
                [0, 1],
                [0, 2],
              ],
              tone: 'blue',
            },
            board: [{ label: '→ across', value: '2', tone: 'blue' }],
          },
          {
            hint: 'Down ↓: (0, 1) and (1, 1) make a line of 2.',
            path: {
              cells: [
                [0, 1],
                [1, 1],
              ],
              tone: 'purple',
            },
            board: [{ label: '↓ down', value: '2', tone: 'purple' }],
          },
          {
            hint: 'Diagonal ↘: (0, 1), (1, 2), (2, 3) make a line of 3!',
            path: {
              cells: [
                [0, 1],
                [1, 2],
                [2, 3],
              ],
              tone: 'green',
            },
            board: [{ label: '↘ diagonal', value: '3', tone: 'green' }],
          },
          {
            hint: 'Anti-diagonal ↙: (0, 2) and (1, 1) make a line of 2.',
            path: {
              cells: [
                [0, 2],
                [1, 1],
              ],
              tone: 'orange',
            },
            board: [{ label: '↙ anti', value: '2', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'walk-or-count',
      label: 'Walk out or count?',
      title: 'Walk out from every star?',
      tone: 'pink',
      body: [
        'The obvious way: from every star, walk in each of the four directions until you hit a blank. That walks the same line again and again: a line of 10 stars gets walked from each of its 10 stars.',
        'Better: let each star [[green|ask just one neighbour per direction]] how long its line already is, and add 1.',
      ],
      note: 'Scanning top to bottom, left to right, the left, upper, upper-left and upper-right squares are always done first.',
      scene: {
        kind: 'cards',
        headline: 'Re-walking lines vs passing counts along',
        cards: [
          {
            title: 'Walk out',
            lines: ['from every star', 'walk 4 ways to a blank', 'same lines walked again'],
            value: 'repeats ✗',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Pass it on',
            lines: ['ask 1 neighbour per way', 'its count + 1', 'each square looked at once'],
            value: '4 looks ✓',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Ask the one before',
      title: 'Each star extends the line before it',
      tone: 'orange',
      body: [
        'The → line ending here continues the one ending at the [[blue|left]] square. The ↓ line continues the one [[purple|above]]. ↘ continues [[green|up-left]], and ↙ continues [[orange|up-right]].',
        'So for a star: each count = **1 + that neighbour’s count**. A blank square has count 0 in every direction.',
      ],
      note: 'A neighbour off the sheet counts as 0, so an edge star starts its line at 1.',
      scene: {
        ...sheet,
        headline: 'The star at (1, 2) asks four neighbours',
        frames: [
          {
            hint: 'Left, above and up-left each end a line of 1, so they give 2. Up-right is blank: 1.',
            marks: [{ r: 1, c: 2, tone: 'teal', style: 'ring' }],
            arrows: [
              { from: [1, 1], to: [1, 2], tone: 'blue' },
              { from: [0, 2], to: [1, 2], tone: 'purple' },
              { from: [0, 1], to: [1, 2], tone: 'green' },
              { from: [0, 3], to: [1, 2], tone: 'orange' },
            ],
            board: [
              { label: '→', value: '1+1 = 2', tone: 'blue' },
              { label: '↓', value: '1+1 = 2', tone: 'purple' },
              { label: '↘', value: '1+1 = 2', tone: 'green' },
              { label: '↙', value: '0+1 = 1', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fill the counts',
      title: 'Four count tables, filled in one scan',
      tone: 'green',
      body: [
        'Four copies of the sheet, one per direction. Each square holds the length of the line that **ends** there in that direction.',
        'The scan goes row by row. At a star it fills all four tables at once; at a blank it leaves 0s. The biggest number anywhere is the answer.',
      ],
      note: 'Each crossed-out 0 is a count being filled in.',
      scene: {
        ...panels,
        cells: tables(0),
        frames: [
          {
            hint: 'All four tables start at 0. Row 0: (0, 0) is blank, so nothing happens.',
            board: [{ label: 'longest', value: '0', tone: 'pink' }],
          },
          {
            hint: '(0, 1) is a star with nothing before it: every direction starts a line of 1.',
            values: tables(1),
            marks: ringAll(0, 1),
            board: [{ label: 'longest', value: '1', tone: 'pink' }],
          },
          {
            hint: '(0, 2): its left square ends a → line of 1, so → is 2. The others are 1.',
            values: tables(2),
            marks: ringAll(0, 2),
            arrows: [{ from: [0, 1], to: [0, 2], tone: 'blue' }],
            board: [{ label: 'longest', value: '2', tone: 'pink' }],
          },
          {
            hint: '(1, 1): left is blank → 1. Above gives ↓ 2. Up-left blank → 1. Up-right gives ↙ 2.',
            values: tables(3),
            marks: ringAll(1, 1),
            arrows: [
              { from: [0, 5], to: [1, 5], tone: 'purple' },
              { from: [3, 6], to: [4, 5], tone: 'orange' },
            ],
            board: [{ label: 'longest', value: '2', tone: 'pink' }],
          },
          {
            hint: '(1, 2): → 2, ↓ 2, ↘ 2 (up-left is a star), ↙ 1 (up-right is blank).',
            values: tables(4),
            marks: ringAll(1, 2),
            arrows: [
              { from: [1, 1], to: [1, 2], tone: 'blue' },
              { from: [0, 6], to: [1, 6], tone: 'purple' },
              { from: [3, 1], to: [4, 2], tone: 'green' },
            ],
            board: [{ label: 'longest', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Row 2: three blanks, then (2, 3). Up-left ends a ↘ line of 2, so ↘ is 3!',
            values: tables(5),
            marks: [...ringAll(2, 3), { r: 5, c: 3, tone: 'green', style: 'fill' }],
            arrows: [{ from: [4, 2], to: [5, 3], tone: 'green' }],
            board: [{ label: 'longest', value: '3', tone: 'pink' }],
            say: { text: 'the biggest count anywhere: 3', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The longest line has 3 stars',
      tone: 'pink',
      body: [
        'The 3 sits in the ↘ table at (2, 3): the diagonal line that **ends** there. Walk it back up-left: (2, 3), (1, 2), (0, 1).',
      ],
      note: 'Answer: 3. Every other direction tops out at 2.',
      scene: {
        ...sheet,
        headline: 'Three stars on the diagonal',
        frames: [
          {
            hint: 'The ↘ line (0, 1) → (1, 2) → (2, 3): 3 stars, no gaps.',
            path: {
              cells: [
                [0, 1],
                [1, 2],
                [2, 3],
              ],
              tone: 'green',
            },
            marks: [
              { r: 0, c: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 3, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '3 stars', tone: 'pink' }],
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
        'Each square keeps four counts. The code only ever needs the row above, so it keeps just two rows: dp (the row above) and nd (this row). Our four tables are those rows, stacked up.',
      ],
      note: 'Index 0 is →, 1 is ↓, 2 is ↘, 3 is ↙.',
      scene: {
        kind: 'code',
        code: 'func longestLine(mat [][]int) int {\n\tm, n := len(mat), len(mat[0])\n\tdp := make([][4]int, n)\n\tres := 0\n\tfor i := 0; i < m; i++ {\n\t\tnd := make([][4]int, n)\n\t\tfor j := 0; j < n; j++ {\n\t\t\tif mat[i][j] == 1 {\n\t\t\t\tnd[j][0] = 1\n\t\t\t\tif j > 0 {\n\t\t\t\t\tnd[j][0] = nd[j-1][0] + 1\n\t\t\t\t}\n\t\t\t\tnd[j][1] = dp[j][1] + 1\n\t\t\t\tnd[j][2] = 1\n\t\t\t\tif j > 0 {\n\t\t\t\t\tnd[j][2] = dp[j-1][2] + 1\n\t\t\t\t}\n\t\t\t\tnd[j][3] = 1\n\t\t\t\tif j < n-1 {\n\t\t\t\t\tnd[j][3] = dp[j+1][3] + 1\n\t\t\t\t}\n\t\t\t\tfor d := 0; d < 4; d++ {\n\t\t\t\t\tif nd[j][d] > res {\n\t\t\t\t\t\tres = nd[j][d]\n\t\t\t\t\t}\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\tdp = nd\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'm, n := len(mat)',
            note: 'sheet size',
            tone: 'teal',
            role: 'setup',
            why: 'The scan walks m rows of n squares.',
          },
          {
            match: 'dp := make([][4]int, n)',
            note: 'the row above: 4 counts per square',
            tone: 'blue',
            role: 'setup',
            why: 'Every count only looks one row up, so one saved row is enough — no full tables.',
          },
          {
            match: 'res := 0',
            note: 'longest line so far',
            tone: 'pink',
            role: 'setup',
            why: 'The answer is the biggest count in any table.',
          },
          {
            match: 'for i := 0; i < m',
            note: 'scan row by row',
            tone: 'teal',
            role: 'loop',
            why: 'Top to bottom, so the row above is always finished first.',
          },
          {
            match: 'nd := make([][4]int, n)',
            note: 'this row, starting at 0s',
            tone: 'blue',
            role: 'setup',
            why: 'A blank square keeps 0 in every direction without any extra code.',
          },
          {
            match: 'for j := 0; j < n',
            note: 'square by square',
            tone: 'teal',
            role: 'loop',
            why: 'Left to right, so the left neighbour is ready for the → count.',
          },
          {
            match: 'if mat[i][j] == 1',
            note: 'only a star grows a line',
            tone: 'yellow',
            role: 'compare',
            why: 'A blank breaks every line through it, so it just stays 0.',
          },
          {
            match: 'nd[j][0] = 1',
            note: '→ starts at 1 (this star)',
            tone: 'blue',
            role: 'setup',
            why: 'A star on the left edge has no left neighbour, so its line is just itself.',
          },
          {
            match: 'if j > 0',
            note: 'is there a square to the left?',
            tone: 'blue',
            role: 'guard',
            why: 'Column 0 has nothing to its left to read.',
          },
          {
            match: 'nd[j][0] = nd[j-1][0] + 1',
            note: '→ 1 + the square to the left',
            tone: 'blue',
            role: 'update',
            why: '(0, 2) extends (0, 1): 1 + 1 = 2.',
          },
          {
            match: 'nd[j][1] = dp[j][1] + 1',
            note: '↓ 1 + the square above',
            tone: 'purple',
            role: 'update',
            why: 'Row 0 reads a fresh dp of 0s, so no edge check is needed.',
          },
          {
            match: 'nd[j][2] = 1',
            note: '↘ starts at 1',
            tone: 'green',
            role: 'setup',
            why: 'In column 0 there is no up-left square to extend.',
          },
          {
            match: 'if j > 0',
            note: 'is there an up-left square?',
            tone: 'green',
            role: 'guard',
            why: 'Column 0 has no up-left neighbour.',
          },
          {
            match: 'nd[j][2] = dp[j-1][2] + 1',
            note: '↘ 1 + the square up-left',
            tone: 'green',
            role: 'update',
            why: "(2, 3) extends (1, 2)'s 2 into the answer 3.",
          },
          {
            match: 'nd[j][3] = 1',
            note: '↙ starts at 1',
            tone: 'orange',
            role: 'setup',
            why: 'In the last column there is no up-right square to extend.',
          },
          {
            match: 'if j < n-1',
            note: 'is there an up-right square?',
            tone: 'orange',
            role: 'guard',
            why: 'The last column has no up-right neighbour.',
          },
          {
            match: 'nd[j][3] = dp[j+1][3] + 1',
            note: '↙ 1 + the square up-right',
            tone: 'orange',
            role: 'update',
            why: '(1, 1) extends (0, 2): 1 + 1 = 2.',
          },
          {
            match: 'for d := 0; d < 4',
            note: 'check all four counts',
            tone: 'pink',
            role: 'loop',
            why: 'The best line can run in any direction.',
          },
          {
            match: 'if nd[j][d] > res',
            note: 'keep the biggest count seen',
            tone: 'pink',
            role: 'compare',
            why: 'Only the ↘ 3 at (2, 3) beats the 2s.',
          },
          {
            match: 'res = nd[j][d]',
            note: 'new longest line',
            tone: 'pink',
            role: 'update',
            why: 'Climbs 1 → 2 → 3 during the scan.',
          },
          {
            match: 'dp = nd',
            note: 'this row becomes "the row above"',
            tone: 'teal',
            role: 'move',
            why: 'The next row only needs this one, so older rows can be forgotten.',
          },
          {
            match: 'return res',
            note: 'longest line: 3 stars',
            tone: 'pink',
            role: 'result',
            why: 'The diagonal (0,1) (1,2) (2,3).',
          },
        ],
        cost: {
          time: 'every square once, 4 counts each → O(m × n)',
          space: 'two rows of 4 counts → O(n)',
        },
      },
    },
  ],
};

export default spec;
