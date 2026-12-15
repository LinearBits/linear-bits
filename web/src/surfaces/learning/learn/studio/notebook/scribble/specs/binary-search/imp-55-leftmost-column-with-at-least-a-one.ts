import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 4 × 5 matrix
 *   0 0 0 1 1
 *   0 0 1 1 1
 *   0 0 0 0 1
 *   0 1 1 1 1   → 1.
 * Trace from the catalog solution (instrumented), each line one get(r, c):
 *   (0,4)=1 res 4 left · (0,3)=1 res 3 left · (0,2)=0 down · (1,2)=1 res 2 left
 *   (1,1)=0 down · (2,1)=0 down · (3,1)=1 res 1 left · (3,0)=0 down → r = 4, stop.
 *   8 peeks, return 1.
 * Binary search per row (first 1 in each row): 2 + 3 + 3 + 3 = 11 peeks.
 */

const wall = [
  [0, 0, 0, 1, 1],
  [0, 0, 1, 1, 1],
  [0, 0, 0, 0, 1],
  [0, 1, 1, 1, 1],
];

const base: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['r0', 'r1', 'r2', 'r3'],
  colLabels: ['c0', 'c1', 'c2', 'c3', 'c4'],
  cells: wall,
};

const spec: ScribbleSpec = {
  itemId: 'imp-55-leftmost-column-with-at-least-a-one',
  title: 'How Leftmost Column with a One works',
  kicker: 'A wall of lights you can only peek at one at a time',
  steps: [
    {
      id: 'story',
      label: 'The light wall',
      title: 'Which column lights up first?',
      tone: 'teal',
      body: [
        'A wall has 4 rows of 5 lights. In every row the lights are [[blue|off (0)]] first and then [[yellow|on (1)]] — never on and then off again.',
        'You can’t see the wall. A robot peeks at one light for you with get(row, col). Find the **leftmost column** with any light on (−1 if none) using as few peeks as you can.',
      ],
      note: 'dimensions() tells the robot the wall is 4 rows by 5 columns.',
      scene: {
        kind: 'story',
        headline: 'Peek as little as possible',
        props: [
          { icon: 'bulb', label: 'Light rows', sub: 'off… then on', tone: 'yellow', badge: '4×5' },
          { icon: 'robot', label: 'Peek robot', sub: 'get(row, col)', tone: 'blue' },
          { icon: 'flag', label: 'Leftmost on', sub: 'which column?', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'one peek', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Every peek costs time, so make each one count.',
      },
    },
    {
      id: 'wall',
      label: 'The hidden wall',
      title: 'Every row: off, then on',
      tone: 'blue',
      body: [
        'Here is the hidden wall (we can see it, the robot can’t). Every row is sorted: once a light is on, everything to its right is on too.',
        'Row 3 switches on earliest, at [[pink|column 1]]. That is the answer we must find — without peeking at all 20 lights.',
      ],
      scene: {
        ...base,
        headline: 'Yellow = on (1)',
        frames: [
          {
            hint: 'Each row is 0s, then 1s. The 1s start at column 3, 2, 4 and 1.',
            marks: [
              { r: 0, c: 3, c2: 4, tone: 'yellow', style: 'fill' },
              { r: 1, c: 2, c2: 4, tone: 'yellow', style: 'fill' },
              { r: 2, c: 4, tone: 'yellow', style: 'fill' },
              { r: 3, c: 1, c2: 4, tone: 'yellow', style: 'fill' },
              { r: 3, c: 1, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'leftmost 1', value: 'column 1', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways',
      title: 'How many peeks does each plan need?',
      tone: 'pink',
      body: [
        'Peeking at every light takes 4 × 5 = 20 peeks. Binary searching each row for its first 1 is better: 2 or 3 peeks per row, 11 on this wall.',
        'The best plan walks a [[green|staircase]] from the top-right corner: every peek moves one step left or one step down, so it takes at most rows + columns peeks.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Peeks on our 4 × 5 wall',
        cards: [
          {
            title: 'Peek at all',
            lines: ['every light', 'row by row', '4 × 5 lights'],
            value: '20',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Search rows',
            lines: ['binary search', 'in each row', '2–3 peeks a row'],
            value: '11',
            tone: 'orange',
            icon: 'chart',
          },
          {
            title: 'Staircase',
            lines: ['start top-right', '1 → step left', '0 → step down'],
            value: '8',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'The staircase needs 8 peeks on this wall.',
      },
    },
    {
      id: 'corner',
      label: 'The corner trick',
      title: 'Start at the top-right corner',
      tone: 'orange',
      body: [
        'If the light is [[yellow|on]], this column has a 1. Remember it, then step **left** to try for an even smaller column.',
        'If the light is [[blue|off]], every light to its left in this row is off too — the row is no use any more. Step **down**. Each peek throws away a whole column or a whole row.',
      ],
      scene: {
        ...base,
        headline: 'On → go left · off → go down',
        frames: [
          {
            hint: 'From the top-right: a 1 says “look left”, a 0 says “this row is done, go down”.',
            marks: [{ r: 0, c: 4, tone: 'purple', style: 'ring' }],
            arrows: [
              { from: [0, 4], to: [0, 3], tone: 'yellow', label: '1: left' },
              { from: [0, 4], to: [1, 4], tone: 'blue', label: '0: down' },
            ],
            board: [
              { label: 'start', value: 'row 0, col 4', tone: 'purple' },
              { label: 'res', value: '−1', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the staircase',
      title: 'Peek, then step left or down',
      tone: 'green',
      body: [
        'Each frame is one peek. A [[yellow|1]] updates res and steps left. A [[blue|0]] steps down.',
        'The walk stops as soon as the robot falls off the wall — off the bottom or off the left side.',
      ],
      note: 'Yellow = peeked and on. Blue = peeked and off. The line is the robot’s path.',
      scene: {
        ...base,
        headline: 'The robot’s staircase walk',
        frames: [
          {
            hint: 'Start at row 0, column 4. No 1 seen yet, so res = −1.',
            marks: [{ r: 0, c: 4, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'at', value: '(0, 4)', tone: 'purple' },
              { label: 'res', value: '−1', tone: 'pink' },
              { label: 'peeks', value: '0', tone: 'teal' },
            ],
          },
          {
            hint: 'get(0, 4) = 1: column 4 has a light on. res = 4, step left.',
            marks: [
              { r: 0, c: 4, tone: 'yellow', style: 'fill' },
              { r: 0, c: 4, tone: 'purple', style: 'ring' },
            ],
            arrows: [{ from: [0, 4], to: [0, 3], tone: 'yellow', label: 'left' }],
            board: [
              { label: 'peek', value: 'get(0, 4) = 1', tone: 'yellow' },
              { label: 'res', value: '4', tone: 'pink' },
              { label: 'peeks', value: '1', tone: 'teal' },
            ],
          },
          {
            hint: 'get(0, 3) = 1: column 3 is on too. res = 3, step left.',
            marks: [
              { r: 0, c: 3, c2: 4, tone: 'yellow', style: 'fill' },
              { r: 0, c: 3, tone: 'purple', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 4],
                [0, 3],
              ],
              tone: 'purple',
            },
            arrows: [{ from: [0, 3], to: [0, 2], tone: 'yellow', label: 'left' }],
            board: [
              { label: 'peek', value: 'get(0, 3) = 1', tone: 'yellow' },
              { label: 'res', value: '3', tone: 'pink' },
              { label: 'peeks', value: '2', tone: 'teal' },
            ],
          },
          {
            hint: 'get(0, 2) = 0: off, so all of row 0 left of here is off. Step down.',
            marks: [
              { r: 0, c: 3, c2: 4, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, tone: 'blue', style: 'fill' },
              { r: 0, c: 2, tone: 'purple', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 4],
                [0, 3],
                [0, 2],
              ],
              tone: 'purple',
            },
            arrows: [{ from: [0, 2], to: [1, 2], tone: 'blue', label: 'down' }],
            board: [
              { label: 'peek', value: 'get(0, 2) = 0', tone: 'blue' },
              { label: 'res', value: '3', tone: 'pink' },
              { label: 'peeks', value: '3', tone: 'teal' },
            ],
          },
          {
            hint: 'get(1, 2) = 1: row 1 is on at column 2. res = 2, step left.',
            marks: [
              { r: 0, c: 3, c2: 4, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'yellow', style: 'fill' },
              { r: 1, c: 2, tone: 'purple', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 4],
                [0, 3],
                [0, 2],
                [1, 2],
              ],
              tone: 'purple',
            },
            arrows: [{ from: [1, 2], to: [1, 1], tone: 'yellow', label: 'left' }],
            board: [
              { label: 'peek', value: 'get(1, 2) = 1', tone: 'yellow' },
              { label: 'res', value: '2', tone: 'pink' },
              { label: 'peeks', value: '4', tone: 'teal' },
            ],
          },
          {
            hint: 'get(1, 1) = 0: off. Step down.',
            marks: [
              { r: 0, c: 3, c2: 4, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'yellow', style: 'fill' },
              { r: 1, c: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 1, tone: 'purple', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 4],
                [0, 3],
                [0, 2],
                [1, 2],
                [1, 1],
              ],
              tone: 'purple',
            },
            arrows: [{ from: [1, 1], to: [2, 1], tone: 'blue', label: 'down' }],
            board: [
              { label: 'peek', value: 'get(1, 1) = 0', tone: 'blue' },
              { label: 'res', value: '2', tone: 'pink' },
              { label: 'peeks', value: '5', tone: 'teal' },
            ],
          },
          {
            hint: 'get(2, 1) = 0: off again. Step down.',
            marks: [
              { r: 0, c: 3, c2: 4, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'yellow', style: 'fill' },
              { r: 1, c: 1, r2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, tone: 'purple', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 4],
                [0, 3],
                [0, 2],
                [1, 2],
                [1, 1],
                [2, 1],
              ],
              tone: 'purple',
            },
            arrows: [{ from: [2, 1], to: [3, 1], tone: 'blue', label: 'down' }],
            board: [
              { label: 'peek', value: 'get(2, 1) = 0', tone: 'blue' },
              { label: 'res', value: '2', tone: 'pink' },
              { label: 'peeks', value: '6', tone: 'teal' },
            ],
          },
          {
            hint: 'get(3, 1) = 1: row 3 is on at column 1! res = 1, step left.',
            marks: [
              { r: 0, c: 3, c2: 4, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'yellow', style: 'fill' },
              { r: 1, c: 1, r2: 2, tone: 'blue', style: 'fill' },
              { r: 3, c: 1, tone: 'yellow', style: 'fill' },
              { r: 3, c: 1, tone: 'purple', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 4],
                [0, 3],
                [0, 2],
                [1, 2],
                [1, 1],
                [2, 1],
                [3, 1],
              ],
              tone: 'purple',
            },
            arrows: [{ from: [3, 1], to: [3, 0], tone: 'yellow', label: 'left' }],
            board: [
              { label: 'peek', value: 'get(3, 1) = 1', tone: 'yellow' },
              { label: 'res', value: '1', tone: 'pink' },
              { label: 'peeks', value: '7', tone: 'teal' },
            ],
          },
          {
            hint: 'get(3, 0) = 0: off. Stepping down makes r = 4 — off the wall. Stop.',
            marks: [
              { r: 0, c: 3, c2: 4, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'yellow', style: 'fill' },
              { r: 1, c: 1, r2: 2, tone: 'blue', style: 'fill' },
              { r: 3, c: 1, tone: 'yellow', style: 'fill' },
              { r: 3, c: 0, tone: 'blue', style: 'fill' },
              { r: 3, c: 0, tone: 'purple', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 4],
                [0, 3],
                [0, 2],
                [1, 2],
                [1, 1],
                [2, 1],
                [3, 1],
                [3, 0],
              ],
              tone: 'purple',
            },
            board: [
              { label: 'peek', value: 'get(3, 0) = 0', tone: 'blue' },
              { label: 'res', value: '1', tone: 'pink' },
              { label: 'peeks', value: '8', tone: 'teal' },
            ],
            say: { text: 'r = 4 is past the last row: the walk ends', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Column 1 is the leftmost lit column',
      tone: 'pink',
      body: [
        'The last 1 the robot saw was at column [[pink|1]], so res = 1. No column to its left can have a 1: the walk proved every row is off there.',
        'It took 8 peeks instead of 20, and 12 lights were never looked at.',
      ],
      note: 'Answer: 1. If the robot had never seen a 1, res would still be −1.',
      scene: {
        ...base,
        headline: 'res = 1',
        frames: [
          {
            hint: 'The staircase ends with res = 1. Column 1 is pink: the leftmost column with a light on.',
            marks: [
              { r: 0, c: 1, r2: 3, tone: 'pink', style: 'fill' },
              { r: 3, c: 1, tone: 'pink', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 4],
                [0, 3],
                [0, 2],
                [1, 2],
                [1, 1],
                [2, 1],
                [3, 1],
                [3, 0],
              ],
              tone: 'purple',
            },
            board: [
              { label: 'answer', value: '1', tone: 'pink' },
              { label: 'peeks', value: '8 of 20', tone: 'green' },
            ],
            say: { text: 'the 1 at row 3, column 1 is the winner ✓', tone: 'green' },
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
        'r and c are the robot’s spot, starting at the top-right. Get is one peek. A 1 updates res and moves left; a 0 moves down.',
      ],
      scene: {
        kind: 'code',
        code: 'type BinaryMatrix struct {\n\tgrid [][]int\n}\n\nfunc (b BinaryMatrix) Get(row, col int) int { return b.grid[row][col] }\nfunc (b BinaryMatrix) Dimensions() []int    { return []int{len(b.grid), len(b.grid[0])} }\n\nfunc leftMostColumnWithOne(bm BinaryMatrix) int {\n\tdims := bm.Dimensions()\n\tm, n := dims[0], dims[1]\n\tr, c := 0, n-1\n\tres := -1\n\tfor r < m && c >= 0 {\n\t\tif bm.Get(r, c) == 1 {\n\t\t\tres = c\n\t\t\tc--\n\t\t} else {\n\t\t\tr++\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'func (b BinaryMatrix) Get(row, col int) int',
            note: 'one peek at one light',
            tone: 'teal',
            role: 'lookup',
            why: 'Every call is one peek — the cost we try to keep small.',
          },
          {
            match: 'dims := bm.Dimensions()',
            note: 'ask the wall its size',
            tone: 'teal',
            role: 'setup',
            why: "The robot can't see the wall, but it can ask how big it is.",
          },
          {
            match: 'm, n := dims[0], dims[1]',
            note: '4 rows, 5 columns',
            tone: 'teal',
            role: 'setup',
            why: 'Needed to start top-right and to know when we fall off.',
          },
          {
            match: 'r, c := 0, n-1',
            note: 'start at the top-right light',
            tone: 'purple',
            role: 'setup',
            why: 'There a 1 says "go left" and a 0 says "go down" — one clear step each time.',
          },
          {
            match: 'res := -1',
            note: 'no 1 seen yet',
            tone: 'pink',
            role: 'setup',
            why: 'If no light is ever on, the answer stays −1.',
          },
          {
            match: 'for r < m && c >= 0',
            note: 'stop when the robot falls off the wall',
            tone: 'purple',
            role: 'loop',
            why: 'Each peek moves left or down, so at most 4 + 5 peeks — 8 here.',
          },
          {
            match: 'if bm.Get(r, c) == 1',
            note: 'peek: is this light on?',
            tone: 'orange',
            role: 'compare',
            why: 'On: this column works, so try one further left. Off: every light left of it in this row is off too, so drop the row.',
          },
          {
            match: 'res = c',
            note: 'this column has a 1',
            tone: 'yellow',
            role: 'update',
            why: 'res goes 4, 3, 2, 1 as the robot moves left.',
          },
          {
            match: 'c--',
            note: 'try one column further left',
            tone: 'yellow',
            role: 'move',
            why: 'A smaller column might also have a 1.',
          },
          {
            match: 'r++',
            note: 'off: this row is done, go down',
            tone: 'blue',
            role: 'move',
            why: "Lights left of an off light are off too, so the row can't help.",
          },
          {
            match: 'return res',
            note: 'column 1 (or −1 if never on)',
            tone: 'pink',
            role: 'result',
            why: 'The walk proved no row has a 1 left of column 1.',
          },
        ],
        cost: {
          time: 'each peek steps left or down → O(m + n)',
          space: 'r, c and res → O(1)',
        },
      },
    },
  ],
};

export default spec;
