import type { GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the reference's): matrix =
 *    1  4  7 11 15
 *    2  5  8 12 19
 *    3  6  9 16 22
 *   10 13 14 17 24
 *   18 21 23 26 30     target = 14 → true.
 *
 * Instrumented trace of the row-binary-search Go:
 *   row 0 [1..15] search: l0 r4 mid 2 = 7 < 14 → l3 · mid 3 = 11 < 14 → l4 ·
 *                          mid 4 = 15 > 14 → r3 · l4 > r3, done (peeks 1–3)
 *   row 1 [2..19] search: mid 2 = 8 → l3 · mid 3 = 12 → l4 · mid 4 = 19 → r3 (peeks 4–6)
 *   row 2 [3..22] search: mid 2 = 9 → l3 · mid 3 = 16 > 14 → r2 · done (peeks 7–8)
 *   row 3 [10..24] search: mid 2 = 14 == 14 → true (peek 9)
 *   Row 4 is never reached. The staircase needs 6 peeks on the same box.
 * (target 20 instead: rows 0 and 1 are skipped by their ends, 9 peeks in rows 2–4 → false.)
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

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-search-a-2d-matrix-ii',
  solution: {
    approachId: 'row-wise-binary-search',
    label: 'Row-wise binary search',
    file: 'variants/row-binary-search.go',
  },
  title: 'Search a 2D Matrix II row by row',
  kicker: 'Glance at each row’s ends, then halve the row to hunt for the chocolate',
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
        footer: 'This time: search the rows one by one, halving each.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Staircase, or halve each row?',
      tone: 'pink',
      body: [
        'The main way walks a [[blue|staircase]] from the top-right corner: every peek throws away a whole row or a whole column, so at most m + n − 1 peeks.',
        'This way only uses the fact that each **row** is sorted. It skips a row whose ends cannot hold 14 and [[green|halves]] the others. It needs no extra memory, but it may search every row: O(R log C) peeks against the staircase’s O(R + C).',
      ],
      note: 'Same box, same answer — usually a few more peeks.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find 14',
        cards: [
          {
            title: 'Staircase',
            lines: ['start top-right', 'each peek drops', 'a row or a column'],
            value: 'O(R + C)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Halve each row',
            lines: ['skip rows that can’t hold it', 'halve the rest', 'one row at a time'],
            value: 'O(R log C)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the row-by-row halving.',
      },
    },
    {
      id: 'ends',
      label: 'Check the ends',
      title: 'Glance at both ends of a row',
      tone: 'orange',
      body: [
        'Each row is sorted, so its [[blue|left end]] is its smallest and its [[pink|right end]] its biggest. If 14 is outside that range, the row is skipped without a single peek inside.',
        'Otherwise, search the row by **halving**: peek at the middle, then throw away the half that cannot hold 14.',
      ],
      note: 'We find 14 in row 3, before row 4 is even reached, so no row actually gets skipped here. Looking for 20 would skip rows 0 and 1.',
      scene: {
        ...box,
        headline: 'Smallest on the left, biggest on the right',
        frames: [
          {
            hint: 'Left ends (blue) are each row’s smallest, right ends (pink) its biggest.',
            marks: [
              { r: 0, c: 0, r2: 4, tone: 'blue', style: 'fill' },
              { r: 0, c: 4, r2: 4, tone: 'pink', style: 'fill' },
            ],
          },
          {
            hint: 'Rows 0 to 3 start below 14 and end above it. Row 4 starts at 18 > 14: it can’t hold 14.',
            marks: [
              { r: 0, c: 0, r2: 4, tone: 'blue', style: 'fill' },
              { r: 0, c: 4, r2: 4, tone: 'pink', style: 'fill' },
              { r: 0, c: 0, r2: 3, c2: 4, tone: 'green', style: 'ring' },
              { r: 4, c: 0, c2: 4, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'could hold', value: 'rows 0 to 3', tone: 'green' },
              { label: 'would skip', value: 'row 4: 18 > 14', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'rows-0-1',
      label: 'Rows 0 and 1',
      title: 'Halve row 0, then row 1',
      tone: 'green',
      body: [
        'left and right mark the part of the row still in play. Peek at the [[purple|middle]]: too small? Drop it and everything left of it. Too big? Drop it and everything right of it.',
        'When left passes right, the row is used up — no 14 in it.',
      ],
      note: 'Rows 0 and 1 pass the ends check but hold no 14: three peeks wasted in each.',
      scene: {
        kind: 'array',
        headline: 'Looking for 14 in rows 0 and 1',
        rows: [
          { label: 'row 0', values: [1, 4, 7, 11, 15] },
          { label: 'row 1', values: [2, 5, 8, 12, 19] },
        ],
        frames: [
          {
            hint: 'Row 0 runs from 1 to 15, so 14 could be in it. left = 0, right = 4.',
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'blue' },
              { row: 0, at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 0, to: 4, tone: 'teal', style: 'bracket' }],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'peeks', value: '0' },
            ],
          },
          {
            hint: 'middle = 2: 7 < 14, so 14 must be to its right. left = 3.',
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'blue' },
              { row: 0, at: 2, label: 'mid', tone: 'purple' },
              { row: 0, at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 0, to: 2, tone: 'red', style: 'cross' }],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'peek', value: '7', tone: 'purple' },
              { label: 'peeks', value: '1' },
            ],
            say: { text: 'too small → left = 3', tone: 'blue' },
          },
          {
            hint: 'middle of 3..4 = 3: 11 < 14. left = 4.',
            pointers: [
              { row: 0, at: 3, label: 'left', tone: 'blue' },
              { row: 0, at: 3, label: 'mid', tone: 'purple' },
              { row: 0, at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'peek', value: '11', tone: 'purple' },
              { label: 'peeks', value: '2' },
            ],
            say: { text: 'too small → left = 4', tone: 'blue' },
          },
          {
            hint: 'middle of 4..4 = 4: 15 > 14. right = 3.',
            pointers: [
              { row: 0, at: 4, label: 'left', tone: 'blue' },
              { row: 0, at: 4, label: 'mid', tone: 'purple' },
              { row: 0, at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 3, tone: 'faint', style: 'cross' },
              { row: 0, from: 4, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'peek', value: '15', tone: 'purple' },
              { label: 'peeks', value: '3' },
            ],
            say: { text: 'too big → right = 3', tone: 'orange' },
          },
          {
            hint: 'left 4 has passed right 3: no 14 in row 0. On to row 1.',
            pointers: [
              { row: 0, at: 3, label: 'right', tone: 'orange' },
              { row: 0, at: 4, label: 'left', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 4, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'peeks', value: '3' },
            ],
          },
          {
            hint: 'Row 1 runs from 2 to 19: search it. middle = 2: 8 < 14. left = 3.',
            pointers: [
              { row: 1, at: 0, label: 'left', tone: 'blue' },
              { row: 1, at: 2, label: 'mid', tone: 'purple' },
              { row: 1, at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'peek', value: '8', tone: 'purple' },
              { label: 'peeks', value: '4' },
            ],
            say: { text: 'too small → left = 3', tone: 'blue' },
          },
          {
            hint: 'middle of 3..4 = 3: 12 < 14. left = 4.',
            pointers: [
              { row: 1, at: 3, label: 'left', tone: 'blue' },
              { row: 1, at: 3, label: 'mid', tone: 'purple' },
              { row: 1, at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 3, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'peek', value: '12', tone: 'purple' },
              { label: 'peeks', value: '5' },
            ],
            say: { text: 'too small → left = 4', tone: 'blue' },
          },
          {
            hint: 'middle of 4..4 = 4: 19 > 14. right = 3.',
            pointers: [
              { row: 1, at: 4, label: 'left', tone: 'blue' },
              { row: 1, at: 4, label: 'mid', tone: 'purple' },
              { row: 1, at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 3, tone: 'faint', style: 'cross' },
              { row: 1, from: 4, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'peek', value: '19', tone: 'purple' },
              { label: 'peeks', value: '6' },
            ],
            say: { text: 'too big → right = 3', tone: 'orange' },
          },
          {
            hint: 'left 4 has passed right 3: no 14 in row 1 either. 6 peeks so far.',
            pointers: [
              { row: 1, at: 3, label: 'right', tone: 'orange' },
              { row: 1, at: 4, label: 'left', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'peeks', value: '6' },
            ],
            say: { text: 'two rows used up, no 14 yet', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'rows-2-3',
      label: 'Rows 2 and 3',
      title: 'Halve row 2, then find 14 in row 3',
      tone: 'purple',
      body: [
        'Row 2 runs from 3 to 22, so it gets searched too. This time a peek is [[orange|too big]] early, and the row runs out after two peeks.',
        'Row 3 runs from 10 to 24. Its very first middle peek is [[green|14]].',
      ],
      note: 'Row 4 is never even glanced at: the search returns as soon as 14 turns up.',
      scene: {
        kind: 'array',
        headline: 'Looking for 14 in rows 2 and 3',
        rows: [
          { label: 'row 2', values: [3, 6, 9, 16, 22] },
          { label: 'row 3', values: [10, 13, 14, 17, 24] },
        ],
        frames: [
          {
            hint: 'Row 2 runs from 3 to 22: search it. middle = 2: 9 < 14. left = 3.',
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'blue' },
              { row: 0, at: 2, label: 'mid', tone: 'purple' },
              { row: 0, at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 0, to: 2, tone: 'red', style: 'cross' }],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'peek', value: '9', tone: 'purple' },
              { label: 'peeks', value: '7' },
            ],
            say: { text: 'too small → left = 3', tone: 'blue' },
          },
          {
            hint: 'middle of 3..4 = 3: 16 > 14. right = 2.',
            pointers: [
              { row: 0, at: 3, label: 'left', tone: 'blue' },
              { row: 0, at: 3, label: 'mid', tone: 'purple' },
              { row: 0, at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, to: 4, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'peek', value: '16', tone: 'purple' },
              { label: 'peeks', value: '8' },
            ],
            say: { text: 'too big → right = 2', tone: 'orange' },
          },
          {
            hint: 'left 3 has passed right 2: no 14 in row 2. 8 peeks so far.',
            pointers: [
              { row: 0, at: 2, label: 'right', tone: 'orange' },
              { row: 0, at: 3, label: 'left', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 4, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'peeks', value: '8' },
            ],
          },
          {
            hint: 'Row 3 runs from 10 to 24. middle = 2: 14 == 14. Found it: return true!',
            pointers: [
              { row: 1, at: 0, label: 'left', tone: 'blue' },
              { row: 1, at: 2, label: 'mid', tone: 'purple' },
              { row: 1, at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'target', value: '14', tone: 'orange' },
              { label: 'peek', value: '14', tone: 'green' },
              { label: 'found', value: 'true', tone: 'green' },
              { label: 'peeks', value: '9' },
            ],
            say: { text: 'found after 9 peeks', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Every peek we made',
      tone: 'pink',
      body: [
        'The peeks: 7, 11, 15 in row 0; 8, 12, 19 in row 1; 9, 16 in row 2; then [[green|14]] in row 3. Nine peeks, and the answer is [[green|true]].',
        'If 14 were missing, every row would be skipped or used up, and the code would return false.',
      ],
      note: 'The staircase found the same 14 in 6 peeks: it also uses the columns’ order.',
      scene: {
        ...box,
        headline: '9 peeks across four rows',
        frames: [
          {
            hint: 'Ringed: the 9 peeks. Rows 0 to 2 were used up; 14 sits at (3, 2).',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 4, tone: 'faint', style: 'fill' },
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
              { r: 0, c: 3, tone: 'orange', style: 'ring' },
              { r: 0, c: 4, tone: 'orange', style: 'ring' },
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 3, tone: 'orange', style: 'ring' },
              { r: 1, c: 4, tone: 'orange', style: 'ring' },
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 2, c: 3, tone: 'orange', style: 'ring' },
              { r: 3, c: 2, tone: 'green', style: 'fill' },
              { r: 3, c: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'peeks', value: '9 of 25' },
              { label: 'staircase', value: '6 peeks', tone: 'blue' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many peeks',
      title: 'When does halving rows win?',
      tone: 'purple',
      body: [
        'Halving a row of n chocolates takes about **log n** peeks, and it may happen in every row. The staircase takes at most m + n − 1 peeks in all.',
        'On a square box the staircase wins. On a box with few rows and very long ones, halving each row wins easily.',
      ],
      note: 'Halving a row of 1 million takes only 20 peeks.',
      scene: {
        kind: 'growth',
        headline: 'Most peeks: halving rows vs staircase',
        rows: [
          { left: '5 × 5', right: '15 vs 9' },
          { left: '1000 × 1000', right: '10,000 vs 1,999' },
          { left: '2 × 1 million', right: '40 vs 1,000,001' },
        ],
        mood: 'happy',
        footer: 'Short, wide boxes favour halving; square ones, the stairs.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop takes one row at a time and skips it if 14 is outside its ends. The inner loop is an ordinary binary search with left, right and middle.',
      ],
      note: 'The search never looks down a column: it only trusts each row’s order.',
      scene: {
        kind: 'code',
        code: 'func searchMatrix(matrix [][]int, target int) bool {\n\tfor _, row := range matrix {\n\t\tif len(row) == 0 || target < row[0] || target > row[len(row)-1] {\n\t\t\tcontinue\n\t\t}\n\t\tleft, right := 0, len(row)-1\n\t\tfor left <= right {\n\t\t\tmiddle := left + (right-left)/2\n\t\t\tif row[middle] == target {\n\t\t\t\treturn true\n\t\t\t}\n\t\t\tif row[middle] < target {\n\t\t\t\tleft = middle + 1\n\t\t\t} else {\n\t\t\t\tright = middle - 1\n\t\t\t}\n\t\t}\n\t}\n\treturn false\n}\n',
        notes: [
          {
            match: 'for _, row := range matrix',
            note: 'one row at a time',
            tone: 'orange',
            role: 'loop',
            why: 'This method treats each sorted row on its own instead of walking a staircase.',
          },
          {
            match: 'if len(row) == 0',
            note: 'outside the row’s ends? skip it',
            tone: 'red',
            role: 'guard',
            why: 'A row sorted from row[0] to its last value cannot hold a target outside that range.',
          },
          {
            match: 'continue',
            note: 'on to the next row',
            tone: 'red',
            role: 'guard',
            why: 'Skipping is free: no peeks are spent on a row that cannot hold the target.',
          },
          {
            match: 'left, right := 0',
            note: 'the whole row is in play',
            tone: 'teal',
            role: 'setup',
            why: 'The binary search starts with every slot of the row as a candidate.',
          },
          {
            match: 'for left <= right',
            note: 'still something to search',
            tone: 'purple',
            role: 'loop',
            why: 'Each round halves the candidates, so a row of 5 takes at most 3 peeks.',
          },
          {
            match: 'middle := left',
            note: 'peek at the middle',
            tone: 'purple',
            role: 'setup',
            why: 'Writing it as left + half the gap avoids overflow on huge rows.',
          },
          {
            match: 'if row[middle] == target',
            note: 'is it 14?',
            tone: 'green',
            role: 'compare',
            why: 'Row 3 finds 14 right at its middle on the first peek.',
          },
          {
            match: 'return true',
            note: 'found it',
            tone: 'green',
            role: 'result',
            why: 'One hit is enough; row 4 is never searched.',
          },
          {
            match: 'if row[middle] < target',
            note: 'too small?',
            tone: 'blue',
            role: 'compare',
            why: 'The row is sorted, so a small middle means the target can only be to its right.',
          },
          {
            match: 'left = middle + 1',
            note: 'too small: drop the left part',
            tone: 'blue',
            role: 'move',
            why: 'Everything up to the middle is too small, like 7 then 11 in row 0.',
          },
          {
            match: 'right = middle - 1',
            note: 'too big: drop the right part',
            tone: 'orange',
            role: 'move',
            why: 'Everything from the middle on is too big, like 15 in row 0.',
          },
          {
            match: 'return false',
            note: 'no row held it',
            tone: 'red',
            role: 'result',
            why: 'Every row was skipped or searched in full. Cost: O(R log C), vs the staircase’s O(R + C).',
          },
        ],
        cost: {
          time: 'a halving search per row → O(R log C)',
          space: 'just left, right and middle → O(1)',
        },
      },
    },
  ],
};

export default spec;
