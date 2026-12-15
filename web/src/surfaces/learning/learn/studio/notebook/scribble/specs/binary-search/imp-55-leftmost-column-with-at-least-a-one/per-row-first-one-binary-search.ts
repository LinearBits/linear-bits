import type { GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same wall as the reference): 4 × 5 matrix
 *   0 0 0 1 1
 *   0 0 1 1 1
 *   0 0 0 0 1
 *   0 1 1 1 1   → 1.
 * Trace of variants/per-row-first-one-binary-search.go (instrumented), answer starts at 5:
 *   row 0: get(0,2)=0 low 3 · get(0,3)=1 first 3 high 2          → answer 3
 *   row 1: get(1,2)=1 first 2 high 1 · get(1,0)=0 low 1 · get(1,1)=0 low 2 → answer 2
 *   row 2: get(2,2)=0 low 3 · get(2,3)=0 low 4 · get(2,4)=1 first 4 high 3 → answer 2
 *   row 3: get(3,2)=1 first 2 high 1 · get(3,0)=0 low 1 · get(3,1)=1 first 1 high 0 → answer 1
 *   2 + 3 + 3 + 3 = 11 peeks, answer 1 ≠ 5, return 1.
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

/* Peeked lights: yellow = on, blue = off. */
const row0 = [
  { r: 0, c: 2, tone: 'blue', style: 'fill' },
  { r: 0, c: 3, tone: 'yellow', style: 'fill' },
] as const;
const row1 = [
  { r: 1, c: 0, c2: 1, tone: 'blue', style: 'fill' },
  { r: 1, c: 2, tone: 'yellow', style: 'fill' },
] as const;
const row2 = [
  { r: 2, c: 2, c2: 3, tone: 'blue', style: 'fill' },
  { r: 2, c: 4, tone: 'yellow', style: 'fill' },
] as const;

const spec: ScribbleSpec = {
  itemId: 'imp-55-leftmost-column-with-at-least-a-one',
  solution: {
    approachId: 'per-row-first-one-binary-search',
    label: 'Per-row first-one binary search',
    file: 'variants/per-row-first-one-binary-search.go',
  },
  title: 'Leftmost Column by row search',
  kicker: 'Halve every row to find where its lights switch on',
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
        footer: 'This time: find where each row switches on, row by row.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Staircase, or search every row?',
      tone: 'pink',
      body: [
        'The main way walks a staircase from the top-right corner: a 1 steps left, a 0 steps down. On this wall that is 8 peeks.',
        'This way treats every row on its own: [[orange|halve the row]] to find its first 1, and keep the [[pink|smallest column]] any row gives. It needs 11 peeks here — but on a wall with few, very long rows it needs far fewer.',
      ],
      note: 'Same wall, same answer — a different way to look.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the leftmost 1',
        cards: [
          {
            title: 'Staircase',
            lines: ['start top-right', '1 → left, 0 → down', 'the main way'],
            value: 'O(R + C)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Search each row',
            lines: ['halve every row', 'find its first 1', 'keep the smallest'],
            value: 'O(R log C)',
            tone: 'orange',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the row search. R = rows, C = columns.',
      },
    },
    {
      id: 'halve',
      label: 'Halve a row',
      title: 'One peek throws away half a row',
      tone: 'orange',
      body: [
        'Peek at the [[purple|middle]] light of the part still in play. If it is [[yellow|on]], the row’s first 1 is right here or further left — the right part can go.',
        'If it is [[blue|off]], everything to its left is off too, so the first 1 must be to the **right**.',
      ],
      note: 'low and high mark the part of the row still in play; middle sits halfway.',
      scene: {
        kind: 'array',
        headline: 'The first peek in two of the rows',
        rows: [
          { label: 'row 3', values: wall[3]! },
          { label: 'row 2', values: wall[2]! },
        ],
        showIndex: true,
        frames: [
          {
            hint: 'Row 3: the middle light (column 2) is on. Its first 1 is at column 2 or further left.',
            pointers: [{ row: 0, at: 2, label: 'mid', tone: 'purple' }],
            marks: [
              { row: 0, from: 2, tone: 'yellow', style: 'fill' },
              { row: 0, from: 0, to: 1, tone: 'teal', style: 'bracket' },
              { row: 0, from: 3, to: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'saw', value: '1 (on)', tone: 'yellow' },
              { label: 'first 1', value: 'column 2 so far', tone: 'pink' },
              { label: 'next', value: 'high = 1', tone: 'teal' },
            ],
          },
          {
            hint: 'Row 2: the middle light is off. Columns 0 to 2 are all off, so look right of it.',
            pointers: [{ row: 1, at: 2, label: 'mid', tone: 'purple' }],
            marks: [
              { row: 1, from: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 3, to: 4, tone: 'teal', style: 'bracket' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'saw', value: '0 (off)', tone: 'blue' },
              { label: 'first 1', value: 'none yet', tone: 'pink' },
              { label: 'next', value: 'low = 3', tone: 'teal' },
            ],
            say: { text: 'each peek halves what is left of the row', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'rows-0-1',
      label: 'Rows 0 and 1',
      title: 'Search row 0, then row 1',
      tone: 'green',
      body: [
        'Each frame is one peek. The [[teal|teal ring]] is the part of the row still in play (low to high). A row is done when nothing is left in play.',
        'answer starts at **5** — one past the last column — meaning “no 1 found yet”. After each row it keeps the smaller of itself and the row’s first 1.',
      ],
      note: 'Yellow = peeked and on. Blue = peeked and off. Purple ring = this peek.',
      scene: {
        ...base,
        headline: 'Halving rows 0 and 1',
        frames: [
          {
            hint: 'Row 0 first. All 5 lights are in play: low = 0, high = 4. answer = 5 (none yet).',
            marks: [{ r: 0, c: 0, c2: 4, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'in play', value: 'low 0 · high 4', tone: 'teal' },
              { label: 'first 1', value: 'none yet', tone: 'pink' },
              { label: 'answer', value: '5', tone: 'purple' },
            ],
          },
          {
            hint: 'get(0, 2) = 0: off. The first 1 is to its right, so low = 3.',
            marks: [
              { r: 0, c: 2, tone: 'blue', style: 'fill' },
              { r: 0, c: 2, tone: 'purple', style: 'ring' },
              { r: 0, c: 3, c2: 4, tone: 'teal', style: 'ring' },
            ],
            board: [
              { label: 'peek 1', value: 'get(0, 2) = 0', tone: 'blue' },
              { label: 'first 1', value: 'none yet', tone: 'pink' },
              { label: 'answer', value: '5', tone: 'purple' },
            ],
          },
          {
            hint: 'get(0, 3) = 1: on! firstOne = 3, high = 2. Nothing left in play: row 0 is done.',
            marks: [...row0, { r: 0, c: 3, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'peek 2', value: 'get(0, 3) = 1', tone: 'yellow' },
              { label: 'first 1', value: '3', tone: 'pink' },
              { label: 'answer', value: '3', tone: 'purple' },
            ],
            say: { text: 'row 0 done: answer = smaller of 5 and 3 = 3', tone: 'purple' },
          },
          {
            hint: 'Row 1, all in play again. get(1, 2) = 1: on. firstOne = 2, high = 1.',
            marks: [
              ...row0,
              { r: 1, c: 2, tone: 'yellow', style: 'fill' },
              { r: 1, c: 2, tone: 'purple', style: 'ring' },
              { r: 1, c: 0, c2: 1, tone: 'teal', style: 'ring' },
            ],
            board: [
              { label: 'peek 3', value: 'get(1, 2) = 1', tone: 'yellow' },
              { label: 'first 1', value: '2', tone: 'pink' },
              { label: 'answer', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: 'get(1, 0) = 0: off. Maybe column 1? low = 1.',
            marks: [
              ...row0,
              { r: 1, c: 0, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'yellow', style: 'fill' },
              { r: 1, c: 0, tone: 'purple', style: 'ring' },
              { r: 1, c: 1, tone: 'teal', style: 'ring' },
            ],
            board: [
              { label: 'peek 4', value: 'get(1, 0) = 0', tone: 'blue' },
              { label: 'first 1', value: '2', tone: 'pink' },
              { label: 'answer', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: 'get(1, 1) = 0: off too. low = 2 passes high = 1, so row 1’s first 1 is column 2.',
            marks: [...row0, ...row1, { r: 1, c: 1, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'peek 5', value: 'get(1, 1) = 0', tone: 'blue' },
              { label: 'first 1', value: '2', tone: 'pink' },
              { label: 'answer', value: '2', tone: 'purple' },
            ],
            say: { text: 'row 1 done: answer = smaller of 3 and 2 = 2', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'rows-2-3',
      label: 'Rows 2 and 3',
      title: 'Search row 2, then row 3',
      tone: 'green',
      body: [
        'The same halving runs on the last two rows. Row 2 switches on late, at column 4 — no better than the answer we already hold.',
        'Row 3 switches on at [[pink|column 1]], the smallest of all.',
      ],
      scene: {
        ...base,
        headline: 'Halving rows 2 and 3',
        frames: [
          {
            hint: 'Rows 0 and 1 are done after 5 peeks: answer = 2. Row 2: low = 0, high = 4.',
            marks: [...row0, ...row1, { r: 2, c: 0, c2: 4, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'in play', value: 'low 0 · high 4', tone: 'teal' },
              { label: 'first 1', value: 'none yet', tone: 'pink' },
              { label: 'answer', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'get(2, 2) = 0: off. low = 3.',
            marks: [
              ...row0,
              ...row1,
              { r: 2, c: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 2, tone: 'purple', style: 'ring' },
              { r: 2, c: 3, c2: 4, tone: 'teal', style: 'ring' },
            ],
            board: [
              { label: 'peek 6', value: 'get(2, 2) = 0', tone: 'blue' },
              { label: 'first 1', value: 'none yet', tone: 'pink' },
              { label: 'answer', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'get(2, 3) = 0: still off. low = 4.',
            marks: [
              ...row0,
              ...row1,
              { r: 2, c: 2, c2: 3, tone: 'blue', style: 'fill' },
              { r: 2, c: 3, tone: 'purple', style: 'ring' },
              { r: 2, c: 4, tone: 'teal', style: 'ring' },
            ],
            board: [
              { label: 'peek 7', value: 'get(2, 3) = 0', tone: 'blue' },
              { label: 'first 1', value: 'none yet', tone: 'pink' },
              { label: 'answer', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'get(2, 4) = 1: on. firstOne = 4, row 2 is done — but 4 is not smaller than 2.',
            marks: [...row0, ...row1, ...row2, { r: 2, c: 4, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'peek 8', value: 'get(2, 4) = 1', tone: 'yellow' },
              { label: 'first 1', value: '4', tone: 'pink' },
              { label: 'answer', value: '2', tone: 'purple' },
            ],
            say: { text: 'row 2 done: answer stays 2', tone: 'purple' },
          },
          {
            hint: 'Row 3, all in play. get(3, 2) = 1: on. firstOne = 2, high = 1.',
            marks: [
              ...row0,
              ...row1,
              ...row2,
              { r: 3, c: 2, tone: 'yellow', style: 'fill' },
              { r: 3, c: 2, tone: 'purple', style: 'ring' },
              { r: 3, c: 0, c2: 1, tone: 'teal', style: 'ring' },
            ],
            board: [
              { label: 'peek 9', value: 'get(3, 2) = 1', tone: 'yellow' },
              { label: 'first 1', value: '2', tone: 'pink' },
              { label: 'answer', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'get(3, 0) = 0: off. low = 1.',
            marks: [
              ...row0,
              ...row1,
              ...row2,
              { r: 3, c: 0, tone: 'blue', style: 'fill' },
              { r: 3, c: 2, tone: 'yellow', style: 'fill' },
              { r: 3, c: 0, tone: 'purple', style: 'ring' },
              { r: 3, c: 1, tone: 'teal', style: 'ring' },
            ],
            board: [
              { label: 'peek 10', value: 'get(3, 0) = 0', tone: 'blue' },
              { label: 'first 1', value: '2', tone: 'pink' },
              { label: 'answer', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'get(3, 1) = 1: on! firstOne = 1, high = 0. Row 3 is done, and so is the wall.',
            marks: [
              ...row0,
              ...row1,
              ...row2,
              { r: 3, c: 0, tone: 'blue', style: 'fill' },
              { r: 3, c: 1, c2: 2, tone: 'yellow', style: 'fill' },
              { r: 3, c: 1, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'peek 11', value: 'get(3, 1) = 1', tone: 'yellow' },
              { label: 'first 1', value: '1', tone: 'pink' },
              { label: 'answer', value: '1', tone: 'purple' },
            ],
            say: { text: 'row 3 done: answer = smaller of 2 and 1 = 1', tone: 'purple' },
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
        'Every row has been searched, and the smallest first 1 is at column [[pink|1]] (row 3). answer is 1, not 5, so the code returns **1**.',
        'It took 11 peeks — 2, 3, 3 and 3 in the four rows — and 9 lights were never looked at.',
      ],
      note: 'Answer: 1. Had no row shown a 1, answer would still be 5, and the code would return −1.',
      scene: {
        ...base,
        headline: 'answer = 1',
        frames: [
          {
            hint: 'Each row’s first 1: columns 3, 2, 4 and 1. The smallest is column 1.',
            marks: [
              { r: 0, c: 3, tone: 'yellow', style: 'fill' },
              { r: 1, c: 2, tone: 'yellow', style: 'fill' },
              { r: 2, c: 4, tone: 'yellow', style: 'fill' },
              { r: 3, c: 1, tone: 'pink', style: 'fill' },
              { r: 3, c: 1, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '1', tone: 'pink' },
              { label: 'peeks', value: '11 of 20', tone: 'green' },
            ],
            say: { text: 'row 3 switches on first, at column 1 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many peeks',
      title: 'When does the row search win?',
      tone: 'purple',
      body: [
        'Each row costs about **log C** peeks, so the whole wall costs R × log C. The staircase costs up to R + C.',
        'On square walls the staircase wins. On a wall with a few very long rows, halving each row is far cheaper.',
      ],
      note: 'Halving a row of 1 million lights takes only 20 peeks.',
      scene: {
        kind: 'growth',
        headline: 'Peeks: row search vs staircase',
        rows: [
          { left: 'our 4 × 5 wall', right: '11 vs 8' },
          { left: '1,000 × 1,000', right: '10,000 vs 1,999' },
          { left: '10 × 1 million', right: '200 vs 1,000,009' },
        ],
        footer: 'Few long rows? Search each row. Square wall? Staircase.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop takes one row at a time. Inside, low and high are the part in play and middle is the peek. answer keeps the smallest first 1, starting at columns (5).',
      ],
      note: 'Get is the only way to see a light, so peeks are what we count.',
      scene: {
        kind: 'code',
        code: 'type BinaryMatrix struct {\n\tgrid [][]int\n}\n\nfunc (b BinaryMatrix) Get(row int, col int) int {\n\treturn b.grid[row][col]\n}\n\nfunc (b BinaryMatrix) Dimensions() []int {\n\treturn []int{len(b.grid), len(b.grid[0])}\n}\n\nfunc leftMostColumnWithOne(matrix BinaryMatrix) int {\n\tdimensions := matrix.Dimensions()\n\trows, columns := dimensions[0], dimensions[1]\n\tanswer := columns\n\tfor row := 0; row < rows; row++ {\n\t\tlow, high := 0, columns-1\n\t\tfirstOne := columns\n\t\tfor low <= high {\n\t\t\tmiddle := low + (high-low)/2\n\t\t\tif matrix.Get(row, middle) == 1 {\n\t\t\t\tfirstOne = middle\n\t\t\t\thigh = middle - 1\n\t\t\t} else {\n\t\t\t\tlow = middle + 1\n\t\t\t}\n\t\t}\n\t\tif firstOne < answer {\n\t\t\tanswer = firstOne\n\t\t}\n\t}\n\tif answer == columns {\n\t\treturn -1\n\t}\n\treturn answer\n}\n',
        notes: [
          {
            match: 'func (b BinaryMatrix) Get',
            note: 'one peek at one light',
            tone: 'yellow',
            role: 'lookup',
            why: 'Peeks are what the problem counts, so every Get is one unit of cost.',
          },
          {
            match: 'return b.grid[row][col]',
            note: 'the light: 1 on, 0 off',
            tone: 'yellow',
            role: 'result',
            why: 'Get hands back one cell of the hidden wall; on the example get(0,3) returns 1, the first on light of row 0.',
          },
          {
            match: 'return []int{len(b.grid), len(b.grid[0])}',
            note: 'rows and columns',
            tone: 'blue',
            role: 'result',
            why: 'The wall’s size is all the search needs to set its bounds.',
          },
          {
            match: 'dimensions := matrix.Dimensions()',
            note: 'ask the wall its size',
            tone: 'blue',
            role: 'lookup',
            why: 'The size comes from the matrix itself, not from reading lights.',
          },
          {
            match: 'rows, columns := dimensions[0], dimensions[1]',
            note: '4 rows, 5 columns',
            tone: 'blue',
            role: 'setup',
            why: 'Rows bound the outer loop, columns bound each row’s search.',
          },
          {
            match: 'answer := columns',
            note: '5 means “no 1 found yet”',
            tone: 'orange',
            role: 'setup',
            why: 'A column past the last one beats nothing, so any real 1 replaces it.',
          },
          {
            match: 'for row := 0; row < rows',
            note: 'search every row on its own',
            tone: 'purple',
            role: 'loop',
            why: 'This method binary-searches each row separately: O(rows × log columns) — 11 peeks here.',
          },
          {
            match: 'low, high := 0, columns-1',
            note: 'the whole row is in play',
            tone: 'blue',
            role: 'setup',
            why: 'Each row starts fresh; it does not reuse what earlier rows found.',
          },
          {
            match: 'firstOne := columns',
            note: 'no 1 in this row yet',
            tone: 'orange',
            role: 'setup',
            why: 'A row of all 0s leaves this at 5, which never beats the answer.',
          },
          {
            match: 'for low <= high',
            note: 'halve the row until empty',
            tone: 'purple',
            role: 'loop',
            why: 'Each row is sorted 0s then 1s, so halving finds the first 1 in about log 5 peeks.',
          },
          {
            match: 'middle := low + (high-low)/2',
            note: 'peek at the middle light',
            tone: 'blue',
            role: 'setup',
            why: 'The safe middle formula; column 2 is always the first peek.',
          },
          {
            match: 'if matrix.Get(row, middle) == 1',
            note: 'is the middle light on?',
            tone: 'yellow',
            role: 'compare',
            why: 'On means the first 1 is here or further left; off means it is further right.',
          },
          {
            match: 'firstOne = middle',
            note: 'on: first 1 is here or left',
            tone: 'yellow',
            role: 'update',
            why: 'This 1 might be the first, so it is remembered before looking left.',
          },
          {
            match: 'high = middle - 1',
            note: 'keep looking further left',
            tone: 'yellow',
            role: 'move',
            why: 'A 1 further left would be an even better column.',
          },
          {
            match: 'low = middle + 1',
            note: 'off: the first 1 is to the right',
            tone: 'blue',
            role: 'move',
            why: 'Everything up to an off light is off too, so the left part is dropped.',
          },
          {
            match: 'if firstOne < answer',
            note: 'keep the smallest column',
            tone: 'green',
            role: 'compare',
            why: 'The leftmost column over all rows wins: 3, then 2, then 1 from row 3.',
          },
          {
            match: 'answer = firstOne',
            note: 'a new leftmost column',
            tone: 'green',
            role: 'update',
            why: 'Row 3’s first 1 at column 1 gives the final answer.',
          },
          {
            match: 'if answer == columns',
            note: 'never saw a 1 → −1',
            tone: 'red',
            role: 'guard',
            why: 'Still 5 means no row had a 1 at all.',
          },
          {
            match: 'return -1',
            note: 'no column has a 1',
            tone: 'red',
            role: 'result',
            why: 'An all-dark wall has no answer column.',
          },
          {
            match: 'return answer',
            note: 'column 1, found in row 3',
            tone: 'pink',
            role: 'result',
            why: 'The smallest first-1 column over all rows is the answer — the same 1 as the main way, after 11 peeks instead of 8.',
          },
        ],
        cost: {
          time: 'a halving search per row → O(R log C) peeks',
          space: 'a few numbers, no copy of the wall → O(1)',
        },
      },
    },
  ],
};

export default spec;
