import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 4 × 5 grid, five homes at (0,0) (0,4) (1,3) (2,2) (3,1)
 *   1 0 0 0 1
 *   0 0 0 1 0
 *   0 0 1 0 0
 *   0 1 0 0 0   → 11 (meet at (1,2), an empty square).
 * Chosen over the classic 3-home example so the two pointers step inward twice
 * and the column list needs a real sort.
 *
 * Instrumented trace (pythonSolution, same as the Go):
 *   rows [0,0,1,2,3]  cols [0,4,3,2,1]
 *   rows sorted [0,0,1,2,3]: lo0 hi4 +3 → 3; lo1 hi3 +2 → 5; stop at lo = hi = 2
 *   cols sorted [0,1,2,3,4]: lo0 hi4 +4 → 4; lo1 hi3 +2 → 6; stop at lo = hi = 2
 *   5 + 6 = 11
 * Brute-force totals for every square (checked by script):
 *   16 13 12 13 16 / 15 12 11 12 15 / 16 13 12 13 16 / 19 16 15 16 19
 */

const homes = [
  [1, 0, 0, 0, 1],
  [0, 0, 0, 1, 0],
  [0, 0, 1, 0, 0],
  [0, 1, 0, 0, 0],
];

const totals = [
  [16, 13, 12, 13, 16],
  [15, 12, 11, 12, 15],
  [16, 13, 12, 13, 16],
  [19, 16, 15, 16, 19],
];

const town: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '4'],
};

const homeMarks = [
  { r: 0, c: 0, tone: 'yellow' as const, style: 'fill' as const },
  { r: 0, c: 4, tone: 'yellow' as const, style: 'fill' as const },
  { r: 1, c: 3, tone: 'yellow' as const, style: 'fill' as const },
  { r: 2, c: 2, tone: 'yellow' as const, style: 'fill' as const },
  { r: 3, c: 1, tone: 'yellow' as const, style: 'fill' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-min-distance-of-meeting-point',
  title: 'How the Best Meeting Point works',
  kicker: 'Five friends, one picnic spot, and the middle of every line',
  steps: [
    {
      id: 'story',
      label: 'The picnic',
      title: 'Where should five friends meet?',
      tone: 'teal',
      body: [
        'Five friends live in a town laid out as a 4 × 5 grid of blocks: each [[yellow|1]] is a home. They want to meet for a picnic on **one** square.',
        'They walk along the streets, so a trip costs the blocks walked **up/down plus left/right**. Which square makes the total walking smallest, and how much is it?',
      ],
      note: 'The meeting square can be any square, even one with no home on it.',
      scene: {
        kind: 'story',
        headline: 'Smallest total walk for everyone',
        props: [
          {
            icon: 'house',
            label: 'Five homes',
            sub: 'a 1 on the grid',
            tone: 'yellow',
            badge: '1',
          },
          { icon: 'person', label: 'Walk the streets', sub: 'blocks ↕ + ↔', tone: 'blue' },
          { icon: 'flag', label: 'Picnic spot', sub: 'least total walk', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Walking distance = rows apart + columns apart.',
      },
    },
    {
      id: 'try-every',
      label: 'Try every square?',
      title: 'Try every square',
      tone: 'pink',
      body: [
        'The obvious way: for each of the 20 squares, add up all five walks, and keep the smallest. That works: the best is [[green|11]], at (1, 2).',
        'But it is 20 squares × 5 friends. A big city with thousands of squares and friends would take ages.',
      ],
      note: 'Notice the best square has no home on it.',
      scene: {
        ...town,
        headline: 'Total walk if everyone meets here',
        cells: homes,
        frames: [
          {
            hint: 'The five homes. Where should they meet?',
            marks: homeMarks,
          },
          {
            hint: 'Each square now shows the total walk to it. Smallest: 11 at (1, 2).',
            values: totals,
            fresh: true,
            marks: [
              { r: 1, c: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'squares', value: '20', tone: 'orange' },
              { label: 'best', value: '11 at (1, 2)', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'split',
      label: 'Split the walk',
      title: 'Up-down and left-right never mix',
      tone: 'orange',
      body: [
        'Every walk is some [[purple|up/down blocks]] plus some [[blue|left/right blocks]], and the two parts do not affect each other.',
        'So we can pick the best **row** and the best **column** separately, and add the two totals.',
      ],
      note: 'Meeting at (1, 2): up/down adds to 5, left/right adds to 6. 5 + 6 = 11.',
      scene: {
        ...town,
        headline: 'Each walk to (1, 2): ↕ blocks + ↔ blocks',
        cells: homes,
        frames: [
          {
            hint: 'Up/down: 1 + 1 + 0 + 1 + 2 = 5. Left/right: 2 + 2 + 1 + 0 + 1 = 6.',
            marks: [...homeMarks, { r: 1, c: 2, tone: 'green', style: 'ring' }],
            arrows: [
              { from: [0, 0], to: [1, 2], tone: 'orange', label: '↕1 ↔2' },
              { from: [0, 4], to: [1, 2], tone: 'orange', label: '↕1 ↔2' },
              { from: [1, 3], to: [1, 2], tone: 'orange', label: '↕0 ↔1' },
              { from: [2, 2], to: [1, 2], tone: 'orange', label: '↕1 ↔0' },
              { from: [3, 1], to: [1, 2], tone: 'orange', label: '↕2 ↔1' },
            ],
            board: [
              { label: '↕ total', value: '5', tone: 'purple' },
              { label: '↔ total', value: '6', tone: 'blue' },
              { label: 'walk', value: '11', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-lines',
      label: 'Two number lists',
      title: 'Write down every row and column',
      tone: 'blue',
      body: [
        'Scan the grid row by row. Each home adds its **row** to one list and its **column** to the other.',
        'The rows come out in order already, because the scan goes top to bottom. The columns do not.',
      ],
      note: 'Now the grid is gone: two short lists of numbers are all we need.',
      scene: {
        kind: 'array',
        headline: 'One list per direction',
        rows: [
          { label: 'rows', values: [0, 0, 1, 2, 3] },
          { label: 'cols', values: [0, 4, 3, 2, 1] },
        ],
        frames: [
          {
            hint: 'Homes in scan order: (0,0) (0,4) (1,3) (2,2) (3,1).',
            links: [
              { from: [0, 0], to: [1, 0], tone: 'orange' },
              { from: [0, 1], to: [1, 1], tone: 'orange' },
              { from: [0, 2], to: [1, 2], tone: 'orange' },
              { from: [0, 3], to: [1, 3], tone: 'orange' },
              { from: [0, 4], to: [1, 4], tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'purple', style: 'bracket' },
              { row: 1, from: 0, to: 4, tone: 'blue', style: 'bracket' },
            ],
          },
        ],
      },
    },
    {
      id: 'pairs',
      label: 'Pair the ends',
      title: 'Meet anywhere between a pair',
      tone: 'green',
      body: [
        'On one line, take the two friends at the ends. If they meet **anywhere between** them, together they walk exactly the gap: no more, no less.',
        'So pair the outermost two, then the next two in, and so on. The [[green|middle]] is between every pair, so meeting there is best.',
      ],
      note: 'The middle of a sorted list is called the median.',
      scene: {
        kind: 'array',
        headline: 'Sorted columns: meet at 2 or at 3?',
        rows: [{ label: 'cols', values: [0, 1, 2, 3, 4] }],
        frames: [
          {
            hint: 'Meet at column 2: pair (0, 4) walks 4, pair (1, 3) walks 2, the middle walks 0.',
            pointers: [{ at: 2, label: 'meet', tone: 'green' }],
            marks: [
              { from: 2, tone: 'green', style: 'ring' },
              { from: 0, to: 4, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'left/right', value: '4 + 2 + 0 = 6', tone: 'green' }],
          },
          {
            hint: 'Meet at column 3: the pairs still walk 4 and 2, but the middle now walks 1.',
            pointers: [{ at: 3, label: 'meet', tone: 'red' }],
            marks: [
              { from: 3, tone: 'red', style: 'ring' },
              { from: 0, to: 4, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'left/right', value: '4 + 2 + 1 = 7', tone: 'red' }],
            say: { text: 'leaving the middle only adds walking', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'rows-walk',
      label: 'The rows',
      title: 'Pair up the rows',
      tone: 'purple',
      body: [
        'Two pointers start at the ends of the row list. Each pair adds its gap, then both step inward. When they meet, only the middle friend is left, and they walk nothing.',
      ],
      note: 'The middle row is 1: the best picnic row.',
      scene: {
        kind: 'array',
        headline: 'Rows: 0 0 1 2 3',
        rows: [{ label: 'rows', values: [0, 0, 1, 2, 3] }],
        frames: [
          {
            hint: 'Rows are already sorted. lo starts at the first, hi at the last.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 4, label: 'hi', tone: 'orange' },
            ],
            board: [{ label: 'up/down', value: '0', tone: 'purple' }],
          },
          {
            hint: 'Rows 0 and 3: meeting anywhere between costs 3 − 0 = 3.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 4, label: 'hi', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'purple', style: 'bracket' }],
            board: [{ label: 'up/down', value: '3', tone: 'purple' }],
          },
          {
            hint: 'Step inward. Rows 0 and 2: + 2 more. Total 5.',
            pointers: [
              { at: 1, label: 'lo', tone: 'blue' },
              { at: 3, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'done' },
              { from: 4, tone: 'faint', style: 'done' },
              { from: 1, to: 3, tone: 'purple', style: 'bracket' },
            ],
            board: [{ label: 'up/down', value: '5', tone: 'purple' }],
          },
          {
            hint: 'lo and hi meet at the middle (row 1). The loop stops.',
            pointers: [
              { at: 2, label: 'lo', tone: 'blue' },
              { at: 2, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'done' },
              { from: 3, to: 4, tone: 'faint', style: 'done' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'up/down', value: '5', tone: 'purple' }],
          },
        ],
      },
    },
    {
      id: 'cols-walk',
      label: 'The columns',
      title: 'Sort the columns, then pair up',
      tone: 'blue',
      body: [
        'The column list came out jumbled, so it gets **sorted** first. Then the same pairing: outermost pair, step inward, stop in the middle.',
      ],
      note: 'The middle column is 2: the best picnic column.',
      scene: {
        kind: 'array',
        headline: 'Columns: sort, then pair',
        rows: [{ label: 'cols', values: [0, 4, 3, 2, 1] }],
        frames: [
          {
            hint: 'Columns in scan order: 0, 4, 3, 2, 1. Not sorted yet.',
            board: [{ label: 'left/right', value: '0', tone: 'blue' }],
          },
          {
            hint: 'Sort them: 0, 1, 2, 3, 4. lo at the first, hi at the last.',
            values: [[0, 1, 2, 3, 4]],
            fresh: true,
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 4, label: 'hi', tone: 'orange' },
            ],
            board: [{ label: 'left/right', value: '0', tone: 'blue' }],
          },
          {
            hint: 'Columns 0 and 4: meeting anywhere between costs 4 − 0 = 4.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 4, label: 'hi', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'left/right', value: '4', tone: 'blue' }],
          },
          {
            hint: 'Step inward. Columns 1 and 3: + 2 more. Total 6.',
            pointers: [
              { at: 1, label: 'lo', tone: 'blue' },
              { at: 3, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'done' },
              { from: 4, tone: 'faint', style: 'done' },
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
            ],
            board: [{ label: 'left/right', value: '6', tone: 'blue' }],
          },
          {
            hint: 'lo and hi meet at the middle (column 2). The loop stops.',
            pointers: [
              { at: 2, label: 'lo', tone: 'blue' },
              { at: 2, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'done' },
              { from: 3, to: 4, tone: 'faint', style: 'done' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'left/right', value: '6', tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Meet at row 1, column 2',
      tone: 'pink',
      body: [
        'Best row 1 and best column 2 give the square (1, 2). The total walk is [[purple|5]] up/down + [[blue|6]] left/right = [[pink|11]], the same as trying all 20 squares.',
      ],
      note: 'Answer: 11. The code never even needs to name the square: it only adds the two totals.',
      scene: {
        ...town,
        headline: 'The picnic square (1, 2)',
        cells: homes,
        frames: [
          {
            hint: 'Walks of 3, 3, 1, 1 and 3 blocks: 11 in all.',
            marks: [
              ...homeMarks,
              { r: 1, c: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 2, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [0, 0], to: [1, 2], tone: 'green', label: '3' },
              { from: [0, 4], to: [1, 2], tone: 'green', label: '3' },
              { from: [1, 3], to: [1, 2], tone: 'green', label: '1' },
              { from: [2, 2], to: [1, 2], tone: 'green', label: '1' },
              { from: [3, 1], to: [1, 2], tone: 'green', label: '3' },
            ],
            board: [
              { label: 'up/down', value: '5', tone: 'purple' },
              { label: 'left/right', value: '6', tone: 'blue' },
              { label: 'answer', value: '11', tone: 'pink' },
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
        'The main function scans the grid into two lists. A helper handles one list: sort it, then add the gap of each pair from the outside in.',
      ],
      note: 'The Point type is declared but never used: the two lists do all the work.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"sort"\n)\n\ntype Point struct {\n\tX, Y int\n}\n\nfunc minDist1D(a []int) int {\n\tsort.Ints(a)\n\tlo, hi := 0, len(a)-1\n\tdist := 0\n\tfor lo < hi {\n\t\tdist += a[hi] - a[lo]\n\t\tlo++\n\t\thi--\n\t}\n\treturn dist\n}\n\nfunc minDistanceOfMeetingPoint(grid [][]int) int {\n\tvar rows, cols []int\n\tfor r := range grid {\n\t\tfor c, v := range grid[r] {\n\t\t\tif v == 1 {\n\t\t\t\trows = append(rows, r)\n\t\t\t\tcols = append(cols, c)\n\t\t\t}\n\t\t}\n\t}\n\treturn minDist1D(rows) + minDist1D(cols)\n}\n',
        notes: [
          {
            match: 'func minDist1D',
            note: 'one number line at a time',
            tone: 'purple',
            role: 'recurse',
            why: 'Up/down and left/right never mix, so the same helper solves the row list and the column list.',
          },
          {
            match: 'sort.Ints(a)',
            note: 'put the list in order',
            tone: 'blue',
            role: 'sort',
            why: 'Pairing needs the outermost friends at the ends — the columns came out jumbled as 0, 4, 3, 2, 1.',
          },
          {
            match: 'lo, hi := 0, len(a)-1',
            note: 'pointers at both ends',
            tone: 'orange',
            role: 'setup',
            why: 'The two outermost friends form the first pair.',
          },
          {
            match: 'dist := 0',
            note: 'total walk on this line',
            tone: 'green',
            role: 'setup',
            why: 'Each pair adds its gap here.',
          },
          {
            match: 'for lo < hi',
            note: 'while a pair is left',
            tone: 'orange',
            role: 'loop',
            why: 'When the pointers meet, only the middle friend is left, and they walk nothing.',
          },
          {
            match: 'dist += a[hi] - a[lo]',
            note: 'a pair walks exactly its gap',
            tone: 'green',
            role: 'update',
            why: 'Meeting anywhere between them costs the gap: rows add 3 then 2, columns 4 then 2.',
          },
          {
            match: 'lo++',
            note: 'step inward…',
            tone: 'orange',
            role: 'move',
            why: 'The next pair in is the next-smallest…',
          },
          {
            match: 'hi--',
            note: '…from both sides',
            tone: 'orange',
            role: 'move',
            why: '…and the next-largest.',
          },
          {
            match: 'return dist',
            note: "this line's best total",
            tone: 'green',
            role: 'result',
            why: '5 for the rows, 6 for the columns.',
          },
          {
            match: 'var rows, cols []int',
            note: 'two empty lists',
            tone: 'teal',
            role: 'setup',
            why: "One for every home's row, one for every home's column.",
          },
          {
            match: 'for r := range grid',
            note: 'scan row by row…',
            tone: 'teal',
            role: 'loop',
            why: 'Top to bottom, so the row list comes out already in order.',
          },
          {
            match: 'for c, v := range grid[r]',
            note: '…square by square',
            tone: 'teal',
            role: 'loop',
            why: 'Each square is checked once for a home.',
          },
          {
            match: 'if v == 1',
            note: 'a home here?',
            tone: 'yellow',
            role: 'compare',
            why: 'Only homes count; empty squares add nothing.',
          },
          {
            match: 'rows = append(rows, r)',
            note: 'each home: its row…',
            tone: 'purple',
            role: 'push',
            why: 'Builds 0, 0, 1, 2, 3.',
          },
          {
            match: 'cols = append(cols, c)',
            note: '…and its column',
            tone: 'blue',
            role: 'push',
            why: 'Builds 0, 4, 3, 2, 1 — jumbled, so the helper sorts it.',
          },
          {
            match: 'return minDist1D(rows) + minDist1D(cols)',
            note: 'up/down total + left/right total',
            tone: 'pink',
            role: 'result',
            why: 'The two parts are independent, so the best totals just add: 5 + 6 = 11.',
          },
        ],
        cost: {
          time: 'scan m × n squares, sort k homes → O(m·n + k log k)',
          space: 'two lists of k numbers → O(k)',
        },
      },
    },
  ],
};

export default spec;
