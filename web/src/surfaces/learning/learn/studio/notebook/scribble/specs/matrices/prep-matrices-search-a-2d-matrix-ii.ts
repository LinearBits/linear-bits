import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: matrix =
 *    1  4  7 11 15
 *    2  5  8 12 19
 *    3  6  9 16 22
 *   10 13 14 17 24
 *   18 21 23 26 30     target = 14 → true.
 *
 * Instrumented trace of the reference solution (r, c start at 0, 4):
 *   1 (0,4) 15 > 14 → c-- (left)
 *   2 (0,3) 11 < 14 → r++ (down)
 *   3 (1,3) 12 < 14 → r++
 *   4 (2,3) 16 > 14 → c--
 *   5 (2,2)  9 < 14 → r++
 *   6 (3,2) 14 == 14 → true (6 checks)
 * (target 20 instead: 9 checks, then r = 5 walks off the bottom → false.)
 */

const box: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3', '4'],
  colLabels: ['0', '1', '2', '3', '4'],
  cells: [
    [1, 4, 7, 11, 15],
    [2, 5, 8, 12, 19],
    [3, 6, 9, 16, 22],
    [10, 13, 14, 17, 24],
    [18, 21, 23, 26, 30],
  ],
};

/* Cells ruled out after each check, as faint fills. */
const outCol4 = { r: 0, c: 4, r2: 4, tone: 'faint', style: 'fill' } as const;
const outRow0 = { r: 0, c: 0, c2: 3, tone: 'faint', style: 'fill' } as const;
const outRow1 = { r: 1, c: 0, c2: 3, tone: 'faint', style: 'fill' } as const;
const outCol3 = { r: 2, c: 3, r2: 4, tone: 'faint', style: 'fill' } as const;
const outRow2 = { r: 2, c: 0, c2: 2, tone: 'faint', style: 'fill' } as const;

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-search-a-2d-matrix-ii',
  title: 'How Search a 2D Matrix II works',
  kicker: 'A box of chocolates sorted two ways, and a staircase walk to the one you want',
  steps: [
    {
      id: 'story',
      label: 'The chocolate box',
      title: 'Find the chocolate marked 14',
      tone: 'teal',
      body: [
        'A box holds 25 chocolates in a 5 × 5 grid, each with a sweetness number. Every [[blue|row]] gets sweeter to the **right**, and every [[pink|column]] gets sweeter going **down**.',
        'Is there a chocolate with sweetness exactly [[orange|14]]? Find it with as few peeks as you can.',
      ],
      note: 'Sorted both ways — but the rows do not carry on from each other: row 1 starts at 2, smaller than 15.',
      scene: {
        kind: 'story',
        headline: 'Is 14 somewhere in the box?',
        props: [
          {
            icon: 'box',
            label: 'Chocolate box',
            sub: '5 × 5, sorted',
            tone: 'orange',
            badge: '25',
          },
          { icon: 'chart', label: 'Sweeter →', sub: 'and sweeter ↓', tone: 'blue' },
          { icon: 'magnifier', label: 'Find 14', sub: 'few peeks', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Answer yes or no: is 14 in the box?',
      },
    },
    {
      id: 'three-ways',
      label: 'Three plans',
      title: 'Peek everywhere, or be clever?',
      tone: 'pink',
      body: [
        'Peeking at all 25 chocolates works but wastes time. Binary search in each row is better, but still searches **every** row.',
        'The best plan walks a [[green|staircase]]: every peek throws away a whole row or a whole column. At most 5 + 5 − 1 = 9 peeks.',
      ],
      note: 'm rows + n columns: each peek removes one of them.',
      scene: {
        kind: 'cards',
        headline: 'How many peeks for a 5 × 5 box?',
        cards: [
          {
            title: 'Peek at all',
            lines: ['check every cell', 'ignores the order', 'm × n peeks'],
            value: '25',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Halve rows',
            lines: ['binary search', 'inside each row', 'm × log n'],
            value: '≤ 15',
            tone: 'orange',
            icon: 'book',
          },
          {
            title: 'Staircase',
            lines: ['start top-right', 'each peek drops', 'a row or column'],
            value: '≤ 9',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Which corner?',
      title: 'Start in the top-right corner',
      tone: 'orange',
      body: [
        'At the top-left 1, both right and down are **sweeter**. If 1 is too small, which way? No clue.',
        'At the top-right 15, [[blue|left]] is less sweet and [[pink|down]] is sweeter. Too sweet? Go left. Not sweet enough? Go down. One clear choice every time.',
      ],
      note: '15 is the smallest in its column and the biggest in its row.',
      scene: {
        ...box,
        headline: 'A corner with one clear way to go',
        frames: [
          {
            hint: 'Top-left 1: right and down are both bigger. Two ways, no clue which.',
            marks: [
              { r: 0, c: 0, tone: 'red', style: 'ring' },
              { r: 0, c: 1, c2: 4, tone: 'pink', style: 'fill' },
              { r: 1, c: 0, r2: 4, tone: 'pink', style: 'fill' },
            ],
            arrows: [
              { from: [0, 0], to: [0, 1], tone: 'pink', label: 'bigger' },
              { from: [0, 0], to: [1, 0], tone: 'pink', label: 'bigger' },
            ],
          },
          {
            hint: 'Top-right 15: left is smaller (blue), down is bigger (pink). One way each time.',
            marks: [
              { r: 0, c: 4, tone: 'green', style: 'ring' },
              { r: 0, c: 0, c2: 3, tone: 'blue', style: 'fill' },
              { r: 1, c: 4, r2: 4, tone: 'pink', style: 'fill' },
            ],
            arrows: [
              { from: [0, 4], to: [0, 3], tone: 'blue', label: 'smaller' },
              { from: [0, 4], to: [1, 4], tone: 'pink', label: 'bigger' },
            ],
            say: { text: 'too big → go left · too small → go down', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-down',
      label: 'Left, then down',
      title: 'Each peek throws a line away',
      tone: 'green',
      body: [
        '15 is too sweet, and it is the **least** sweet in its column — so the whole column is too sweet. Step left.',
        '11 is not sweet enough, and it is the **sweetest** of what is left in its row — so that row is out. Step down.',
      ],
      note: 'Greyed squares are thrown away without ever being looked at.',
      scene: {
        ...box,
        headline: 'Looking for 14',
        frames: [
          {
            hint: 'Start at the top-right: r = 0, c = 4. The first peek will be 15.',
            marks: [{ r: 0, c: 4, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'r, c', value: '0, 4' },
              { label: 'peeks', value: '0' },
            ],
          },
          {
            hint: '15 > 14: the whole column under it is bigger too. Cross it out, c-- to column 3.',
            marks: [outCol4, { r: 0, c: 3, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [0, 4], to: [0, 3], tone: 'blue', label: 'left' }],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'r, c', value: '0, 3' },
              { label: 'peeks', value: '1' },
            ],
          },
          {
            hint: '11 < 14: the rest of row 0 is smaller still. Cross it out, r++ to row 1.',
            marks: [outCol4, outRow0, { r: 1, c: 3, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [0, 3], to: [1, 3], tone: 'pink', label: 'down' }],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'r, c', value: '1, 3' },
              { label: 'peeks', value: '2' },
            ],
          },
          {
            hint: '12 < 14: row 1 is out as well. r++ to row 2.',
            marks: [outCol4, outRow0, outRow1, { r: 2, c: 3, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [1, 3], to: [2, 3], tone: 'pink', label: 'down' }],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'r, c', value: '2, 3' },
              { label: 'peeks', value: '3' },
            ],
            say: { text: '3 peeks, 13 squares already ruled out', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-found',
      label: 'Down the stairs',
      title: 'Down the staircase to 14',
      tone: 'purple',
      body: [
        'The same two rules keep going. Each step is left or down, never back — so the walk looks like a [[purple|staircase]].',
      ],
      note: 'r only grows and c only shrinks, so the walk can never loop.',
      scene: {
        ...box,
        headline: 'Looking for 14',
        frames: [
          {
            hint: '16 > 14: what is left of column 3 is even bigger. Cross it out, c-- to column 2.',
            marks: [
              outCol4,
              outRow0,
              outRow1,
              outCol3,
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [2, 3], to: [2, 2], tone: 'blue', label: 'left' }],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'r, c', value: '2, 2' },
              { label: 'peeks', value: '4' },
            ],
          },
          {
            hint: '9 < 14: the rest of row 2 is smaller still. r++ to row 3.',
            marks: [
              outCol4,
              outRow0,
              outRow1,
              outCol3,
              outRow2,
              { r: 3, c: 2, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [2, 2], to: [3, 2], tone: 'pink', label: 'down' }],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'r, c', value: '3, 2' },
              { label: 'peeks', value: '5' },
            ],
          },
          {
            hint: '14 == 14: found it! Return true.',
            marks: [
              outCol4,
              outRow0,
              outRow1,
              outCol3,
              outRow2,
              { r: 3, c: 2, tone: 'green', style: 'fill' },
              { r: 3, c: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'r, c', value: '3, 2' },
              { label: 'found', value: 'true', tone: 'green' },
              { label: 'peeks', value: '6' },
            ],
            say: { text: 'found after 6 peeks out of 25', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The staircase we walked',
      tone: 'pink',
      body: [
        'The path: 15 → 11 → 12 → 16 → 9 → [[green|14]]. Six peeks, and the answer is [[green|true]].',
        'If the target were missing, the walk would run off the bottom or the left edge and return false.',
      ],
      note: 'With target 20 the walk takes 9 peeks, then steps off the bottom → false.',
      scene: {
        ...box,
        headline: '6 peeks: left, down, down, left, down',
        frames: [
          {
            hint: 'The staircase from the top-right corner down to 14 at (3, 2).',
            path: {
              cells: [
                [0, 4],
                [0, 3],
                [1, 3],
                [2, 3],
                [2, 2],
                [3, 2],
              ],
              tone: 'purple',
            },
            marks: [{ r: 3, c: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'peeks', value: '6 of 25' },
              { label: 'answer', value: 'true', tone: 'green' },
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
        'Two numbers mark where we stand. Too big: c-- (throw away the column). Too small: r++ (throw away the row). The loop ends when we find it or walk off the box.',
      ],
      note: 'Each step removes a row or a column, so at most m + n steps.',
      scene: {
        kind: 'code',
        code: 'func searchMatrix(matrix [][]int, target int) bool {\n\tm, n := len(matrix), len(matrix[0])\n\tr, c := 0, n-1\n\tfor r < m && c >= 0 {\n\t\tif matrix[r][c] == target {\n\t\t\treturn true\n\t\t}\n\t\tif matrix[r][c] > target {\n\t\t\tc--\n\t\t} else {\n\t\t\tr++\n\t\t}\n\t}\n\treturn false\n}\n',
        notes: [
          {
            match: 'm, n := len(matrix)',
            note: 'box size',
            tone: 'teal',
            role: 'setup',
            why: 'The walk stops when it leaves the box at the bottom (m) or the left.',
          },
          {
            match: 'r, c := 0, n-1',
            note: 'start in the top-right corner',
            tone: 'orange',
            role: 'setup',
            why: 'There left is less sweet and down is sweeter, so every peek has one clear direction.',
          },
          {
            match: 'for r < m && c >= 0',
            note: 'still inside the box?',
            tone: 'purple',
            role: 'loop',
            why: 'Each step goes left or down, so the walk takes at most 5 + 5 − 1 = 9 peeks.',
          },
          {
            match: 'if matrix[r][c] == target',
            note: 'peek: is it 14?',
            tone: 'green',
            role: 'compare',
            why: 'The sixth peek, at (3, 2), finds 14.',
          },
          {
            match: 'return true',
            note: 'found it',
            tone: 'green',
            role: 'result',
            why: 'No need to walk further.',
          },
          {
            match: 'if matrix[r][c] > target',
            note: 'too big: this column is out',
            tone: 'blue',
            role: 'compare',
            why: '15 is the least sweet in its column, so the whole column is too sweet.',
          },
          {
            match: 'c--',
            note: 'step left',
            tone: 'blue',
            role: 'move',
            why: 'Throws the column away: 15 → 11, and 16 → 9.',
          },
          {
            match: 'r++',
            note: 'too small: row out, step down',
            tone: 'pink',
            role: 'move',
            why: '11 is the sweetest left in its row, so that row is out: 11 → 12 → 16.',
          },
          {
            match: 'return false',
            note: 'walked off the box: not there',
            tone: 'red',
            role: 'result',
            why: 'Every row or column was thrown away without seeing the target.',
          },
        ],
        cost: {
          time: 'each step drops a row or a column → O(m + n)',
          space: 'just r and c → O(1)',
        },
      },
    },
  ],
};

export default spec;
