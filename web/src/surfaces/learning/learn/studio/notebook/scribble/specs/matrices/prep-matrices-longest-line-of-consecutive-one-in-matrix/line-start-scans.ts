import type { GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same sheet as the main explainer):
 *   0 1 1 0
 *   0 1 1 0
 *   0 0 0 1   → 3 (the diagonal (0,1) (1,2) (2,3)).
 *
 * Instrumented trace (the Go; directions → ↓ ↘ ↙). At each star, for each
 * direction: a star one step back → skip; else walk until a blank or the edge.
 *   (0,1): → walk 2 · ↓ walk 2 · ↘ walk 3 (longest 3) · ↙ walk 1
 *   (0,2): → skip (0,1) · ↓ walk 2 · ↘ walk 1 · ↙ walk 2
 *   (1,1): → walk 2 · ↓ skip (0,1) · ↘ walk 1 · ↙ skip (0,2)
 *   (1,2): → skip (1,1) · ↓ skip (0,2) · ↘ skip (0,1) · ↙ walk 1
 *   (2,3): → walk 1 · ↓ walk 1 · ↘ skip (1,2) · ↙ walk 1
 *   20 looks back, 13 walks, 7 skips → 3
 */

const stickers = [
  [0, 1, 1, 0],
  [0, 1, 1, 0],
  [0, 0, 0, 1],
];

const sheet: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '3'],
  cells: stickers,
};

const star = (r: number, c: number) => ({ r, c, tone: 'teal' as const, style: 'ring' as const });

/** A star one step back: the line was measured from its start already. */
const skip = (from: [number, number], to: [number, number]) => ({
  from,
  to,
  tone: 'red' as const,
  label: 'skip',
});

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-longest-line-of-consecutive-one-in-matrix',
  solution: {
    approachId: 'line-start-scans',
    label: 'Line-start scans',
    file: 'variants/line-start-scans.go',
  },
  title: 'Longest Line of Ones from line starts',
  kicker: 'A sticker sheet, four directions, and every line walked once from its start',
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
        footer: 'This time: measure each line once, from where it starts.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Pass counts along, or walk each line?',
      tone: 'pink',
      body: [
        'The main way keeps [[blue|four counts]] for every square and passes them along: each star asks one neighbour per direction and adds 1.',
        'This way keeps **no counts**. At a star it simply walks out and counts the stars — but only from the [[green|start of a line]]. Every line is walked exactly once, so it is still O(R·C), with no extra memory. The price: squares get read a few more times.',
      ],
      note: 'Walking from every star, starts or not, would re-walk long lines again and again.',
      scene: {
        kind: 'cards',
        headline: 'Counting lines without a count table',
        cards: [
          {
            title: 'Pass it on',
            lines: ['ask 1 neighbour per way', 'its count + 1', 'keeps 2 rows of counts'],
            value: 'O(C) room',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Walk from starts',
            lines: [
              'look one step back first',
              'a star there? skip',
              'else walk to the line’s end',
            ],
            value: 'O(1) room',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the walks from line starts.',
      },
    },
    {
      id: 'start-only',
      label: 'Start of a line',
      title: 'Only walk from the start of a line',
      tone: 'orange',
      body: [
        'Before walking in a direction, look **one step back** in that direction. A star there? This star sits in the middle of a line that gets measured from its start: [[red|skip]].',
        'Blank, or off the sheet? This star is the [[green|start]]: walk forward and count stars until a blank or the edge.',
      ],
      note: 'So each line is walked once, from its first star — never from the middle.',
      scene: {
        ...sheet,
        headline: 'The ↘ line has one start',
        frames: [
          {
            hint: 'On the ↘ line, only (0, 1) has nothing up-left of it. (1, 2) and (2, 3) have a star there.',
            path: {
              cells: [
                [0, 1],
                [1, 2],
                [2, 3],
              ],
              tone: 'green',
            },
            marks: [
              { r: 0, c: 1, tone: 'green', style: 'ring' },
              { r: 1, c: 2, tone: 'red', style: 'ring' },
              { r: 2, c: 3, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: '(0, 1)', value: 'start: walk', tone: 'green' },
              { label: '(1, 2)', value: 'skip', tone: 'red' },
              { label: '(2, 3)', value: 'skip', tone: 'red' },
            ],
            say: { text: 'a star one step back? skip. none? walk', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'first-star',
      label: 'The first star',
      title: 'Four walks from the first star',
      tone: 'green',
      body: [
        'The scan goes row by row and finds its first star at (0, 1). In every direction the square behind it is blank or off the sheet, so it starts four lines. Walk each one.',
      ],
      note: 'Directions in the code’s order: → across, ↓ down, ↘ diagonal, ↙ anti-diagonal.',
      scene: {
        ...sheet,
        headline: 'Walks from (0, 1)',
        frames: [
          {
            hint: 'The scan reaches (0, 1): the first star. Check the four directions in turn.',
            marks: [star(0, 1)],
            board: [{ label: 'longest', value: '0', tone: 'pink' }],
          },
          {
            hint: '→: behind is (0, 0), blank. Walk (0, 1), (0, 2); (0, 3) is blank. 2 stars.',
            marks: [star(0, 1)],
            path: {
              cells: [
                [0, 1],
                [0, 2],
              ],
              tone: 'blue',
            },
            board: [
              { label: '→ across', value: 'walk 2', tone: 'blue' },
              { label: 'longest', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: '↓: behind is off the sheet. Walk (0, 1), (1, 1); (2, 1) is blank. 2 stars.',
            marks: [star(0, 1)],
            path: {
              cells: [
                [0, 1],
                [1, 1],
              ],
              tone: 'purple',
            },
            board: [
              { label: '↓ down', value: 'walk 2', tone: 'purple' },
              { label: 'longest', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: '↘: behind is off the sheet. Walk (0, 1), (1, 2), (2, 3), then off the edge. 3 stars!',
            marks: [star(0, 1)],
            path: {
              cells: [
                [0, 1],
                [1, 2],
                [2, 3],
              ],
              tone: 'green',
            },
            board: [
              { label: '↘ diagonal', value: 'walk 3', tone: 'green' },
              { label: 'longest', value: '3', tone: 'pink' },
            ],
            say: { text: 'a new longest line: 3', tone: 'green' },
          },
          {
            hint: '↙: behind is off the sheet. (1, 0) is blank, so the walk stops at once. 1 star.',
            marks: [star(0, 1), { r: 0, c: 1, tone: 'orange', style: 'fill' }],
            board: [
              { label: '↙ anti', value: 'walk 1', tone: 'orange' },
              { label: 'longest', value: '3', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'look-back',
      label: 'Look back first',
      title: 'A star behind you? Skip',
      tone: 'purple',
      body: [
        'The scan moves on. Now many stars have a star **behind** them in some direction. Those lines were already walked from their start, so they are skipped.',
      ],
      note: 'A red arrow comes from the star behind: skip. The board shows each direction’s result.',
      scene: {
        ...sheet,
        headline: 'Look one step back before walking',
        frames: [
          {
            hint: '(0, 2), direction →: behind it is (0, 1), a star. That line was walked already: skip.',
            marks: [star(0, 2)],
            arrows: [skip([0, 1], [0, 2])],
            board: [
              { label: '→', value: 'skip', tone: 'red' },
              { label: 'longest', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: '(0, 2): → skipped. ↓ walks 2, ↘ walks 1, ↙ walks 2. None beats 3.',
            marks: [star(0, 2)],
            arrows: [
              skip([0, 1], [0, 2]),
              { from: [0, 2], to: [1, 2], tone: 'purple', label: '↓ 2' },
              { from: [0, 2], to: [1, 1], tone: 'orange', label: '↙ 2' },
            ],
            board: [
              { label: '→', value: 'skip', tone: 'red' },
              { label: '↓', value: 'walk 2', tone: 'purple' },
              { label: '↘', value: 'walk 1', tone: 'green' },
              { label: '↙', value: 'walk 2', tone: 'orange' },
            ],
          },
          {
            hint: '(1, 1): → walks 2. ↓ and ↙ have a star behind: skip. ↘ walks 1.',
            marks: [star(1, 1)],
            arrows: [
              { from: [1, 1], to: [1, 2], tone: 'blue', label: '→ 2' },
              skip([0, 1], [1, 1]),
              skip([0, 2], [1, 1]),
            ],
            board: [
              { label: '→', value: 'walk 2', tone: 'blue' },
              { label: '↓', value: 'skip', tone: 'red' },
              { label: '↘', value: 'walk 1', tone: 'green' },
              { label: '↙', value: 'skip', tone: 'red' },
            ],
          },
          {
            hint: '(1, 2): stars behind it going →, ↓ and ↘: three skips. ↙ walks 1.',
            marks: [star(1, 2)],
            arrows: [
              { from: [1, 1], to: [1, 2], tone: 'red' },
              { from: [0, 2], to: [1, 2], tone: 'red' },
              { from: [0, 1], to: [1, 2], tone: 'red' },
            ],
            board: [
              { label: '→', value: 'skip', tone: 'red' },
              { label: '↓', value: 'skip', tone: 'red' },
              { label: '↘', value: 'skip', tone: 'red' },
              { label: '↙', value: 'walk 1', tone: 'orange' },
            ],
          },
          {
            hint: '(2, 3): → walks 1, ↓ walks 1. ↘ has the star (1, 2) behind: skip. ↙ walks 1.',
            marks: [star(2, 3)],
            arrows: [skip([1, 2], [2, 3])],
            board: [
              { label: '→', value: 'walk 1', tone: 'blue' },
              { label: '↓', value: 'walk 1', tone: 'purple' },
              { label: '↘', value: 'skip', tone: 'red' },
              { label: '↙', value: 'walk 1', tone: 'orange' },
            ],
          },
          {
            hint: 'Scan done. 5 stars × 4 directions = 20 looks back: 13 walks and 7 skips.',
            marks: [star(0, 1), star(0, 2), star(1, 1), star(1, 2), star(2, 3)],
            board: [
              { label: 'walks', value: '13', tone: 'green' },
              { label: 'skips', value: '7', tone: 'red' },
              { label: 'longest', value: '3', tone: 'pink' },
            ],
            say: { text: 'the longest walk stays 3', tone: 'purple' },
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
        'The longest walk was the ↘ diagonal from (0, 1): (0, 1), (1, 2), (2, 3). No other walk got past 2 stars.',
      ],
      note: 'Answer: 3 — found at the very first star, but the scan still checks every line to be sure.',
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
        'Two loops visit every square; only stars go on. For each of the four directions the code looks one step back, skips if a star is there, and otherwise walks forward counting stars.',
      ],
      note: 'No table of counts at all: just length and longest.',
      scene: {
        kind: 'code',
        code: 'func longestLine(mat [][]int) int {\n\tif len(mat) == 0 || len(mat[0]) == 0 {\n\t\treturn 0\n\t}\n\trows, columns := len(mat), len(mat[0])\n\tdirections := [][2]int{{0, 1}, {1, 0}, {1, 1}, {1, -1}}\n\tlongest := 0\n\tfor row := 0; row < rows; row++ {\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tif mat[row][column] != 1 {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tfor _, direction := range directions {\n\t\t\t\tpreviousRow, previousColumn := row-direction[0], column-direction[1]\n\t\t\t\tif previousRow >= 0 && previousRow < rows && previousColumn >= 0 && previousColumn < columns && mat[previousRow][previousColumn] == 1 {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tlength := 0\n\t\t\t\tcurrentRow, currentColumn := row, column\n\t\t\t\tfor currentRow >= 0 && currentRow < rows && currentColumn >= 0 && currentColumn < columns && mat[currentRow][currentColumn] == 1 {\n\t\t\t\t\tlength++\n\t\t\t\t\tcurrentRow += direction[0]\n\t\t\t\t\tcurrentColumn += direction[1]\n\t\t\t\t}\n\t\t\t\tif length > longest {\n\t\t\t\t\tlongest = length\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn longest\n}\n',
        notes: [
          {
            match: 'if len(mat) == 0',
            note: 'no sheet: answer 0',
            tone: 'red',
            role: 'guard',
            why: 'An empty sheet has no row 0 to measure, so answer 0 before reading mat[0].',
          },
          {
            match: 'return 0',
            note: 'no stars, no line',
            tone: 'red',
            role: 'result',
            why: 'The empty case is settled before any walking starts.',
          },
          {
            match: 'rows, columns :=',
            note: 'sheet size: 3 × 4',
            tone: 'blue',
            role: 'setup',
            why: 'Every look back and every walk checks these edges, so the sheet is measured once.',
          },
          {
            match: 'directions := ',
            note: '→ across, ↓ down, ↘ diagonal, ↙ anti',
            tone: 'blue',
            role: 'setup',
            why: 'A line can run four ways; the other four are the same lines walked backwards.',
          },
          {
            match: 'longest := 0',
            note: 'longest line so far',
            tone: 'pink',
            role: 'setup',
            why: 'Every walked line is compared with this best, so it starts at nothing.',
          },
          {
            match: 'for row := 0',
            note: 'every row…',
            tone: 'blue',
            role: 'loop',
            why: 'Each star might be the start of a line, so the scan visits them all.',
          },
          {
            match: 'for column := 0',
            note: '…every square in it',
            tone: 'blue',
            role: 'loop',
            why: 'All 12 squares are looked at once.',
          },
          {
            match: 'if mat[row][column] != 1',
            note: 'a blank: no line starts here',
            tone: 'yellow',
            role: 'guard',
            why: 'Lines are made of stars only, so blanks are skipped.',
          },
          {
            match: 'continue',
            note: 'next square',
            tone: 'yellow',
            role: 'guard',
            why: 'Nothing to measure on a blank.',
          },
          {
            match: 'for _, direction := range directions',
            note: 'try each of the four ways',
            tone: 'blue',
            role: 'loop',
            why: 'One star sits on four lines at once, one per direction.',
          },
          {
            match: 'previousRow, previousColumn :=',
            note: 'one step back in this direction',
            tone: 'orange',
            role: 'move',
            why: 'The square behind tells us whether this star is the start of its line.',
          },
          {
            match: 'if previousRow >= 0',
            note: 'a star behind: measured from its start',
            tone: 'red',
            role: 'guard',
            why: 'This line was already walked from its first star, so skipping it keeps every line walked once.',
          },
          {
            match: 'continue',
            note: 'skip this way',
            tone: 'red',
            role: 'guard',
            why: 'Move on to the next direction; 7 of the 20 looks skip like this.',
          },
          {
            match: 'length := 0',
            note: 'the start of a line: walk it',
            tone: 'green',
            role: 'setup',
            why: 'A fresh count for the line that begins at this star.',
          },
          {
            match: 'currentRow, currentColumn := row, column',
            note: 'start walking at this star',
            tone: 'green',
            role: 'setup',
            why: 'The walker begins on the start star and moves away from it.',
          },
          {
            match: 'for currentRow >= 0',
            note: 'keep going while on a star',
            tone: 'green',
            role: 'loop',
            why: 'The walk stops at the edge or the first blank, where the line ends.',
          },
          {
            match: 'length++',
            note: 'count this star',
            tone: 'green',
            role: 'update',
            why: 'One more star in a row; the ↘ walk from (0,1) counts to 3.',
          },
          {
            match: 'currentRow += direction[0]',
            note: 'step on…',
            tone: 'green',
            role: 'move',
            why: 'Move the walker one square in this direction.',
          },
          {
            match: 'currentColumn += direction[1]',
            note: '…to the next square',
            tone: 'green',
            role: 'move',
            why: 'Row and column both move, which is what makes ↘ and ↙ diagonal.',
          },
          {
            match: 'if length > longest',
            note: 'keep the longest line',
            tone: 'pink',
            role: 'compare',
            why: 'Only a longer line can change the answer.',
          },
          {
            match: 'longest = length',
            note: 'a new best',
            tone: 'pink',
            role: 'update',
            why: 'The ↘ line of 3 from (0,1) becomes the best and stays it.',
          },
          {
            match: 'return longest',
            note: '3 stars in a row',
            tone: 'pink',
            role: 'result',
            why: 'Every line was walked once from its start, with no table, so the best is the answer.',
          },
        ],
        cost: {
          time: 'each line walked once, from its start → O(R × C)',
          space: 'just a few counters → O(1)',
        },
      },
    },
  ],
};

export default spec;
