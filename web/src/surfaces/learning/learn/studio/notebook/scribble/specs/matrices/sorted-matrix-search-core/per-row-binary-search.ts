import type { GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the classic 5 × 5 matrix
 *    1  4  7 11 15
 *    2  5  8 12 19
 *    3  6  9 16 22
 *   10 13 14 17 24
 *   18 21 23 26 30
 * key 9  → [2, 2]
 * key 20 → [-1, -1]
 *
 * Instrumented trace of variants/per-row-binary-search.go ("peek" = one middle check):
 *   key 9:  row 0 (1..15) fits: mid 2 = 7 < 9 → left 3 · mid 3 = 11 > 9 → right 2 · stop
 *           row 1 (2..19) fits: mid 2 = 8 < 9 → left 3 · mid 3 = 12 > 9 → right 2 · stop
 *           row 2 (3..22) fits: mid 2 = 9 → found [2, 2]. 5 peeks.
 *   key 20: row 0 ends at 15 < 20 → skip · row 1 ends at 19 < 20 → skip
 *           row 2 (3..22): 9 < 20 → left 3 · 16 < 20 → left 4 · 22 > 20 → right 3 · stop
 *           row 3 (10..24): 14 → left 3 · 17 → left 4 · 24 > 20 → right 3 · stop
 *           row 4 (18..30): 23 > 20 → right 1 · 18 < 20 → left 1 · 21 > 20 → right 0 · stop
 *           → [-1, -1]. 9 peeks.
 */

const wall = [
  [1, 4, 7, 11, 15],
  [2, 5, 8, 12, 19],
  [3, 6, 9, 16, 22],
  [10, 13, 14, 17, 24],
  [18, 21, 23, 26, 30],
];

const base: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3', '4'],
  colLabels: ['0', '1', '2', '3', '4'],
  cells: wall,
};

const spec: ScribbleSpec = {
  itemId: 'sorted-matrix-search-core',
  solution: {
    approachId: 'per-row-binary-search',
    label: 'Per-row binary search',
    file: 'variants/per-row-binary-search.go',
  },
  title: 'Sorted Matrix, one row at a time',
  kicker: 'Skip the rows that cannot hold the key, then halve the rest like a dictionary',
  steps: [
    {
      id: 'story',
      label: 'The locker wall',
      title: 'Find locker 9',
      tone: 'teal',
      body: [
        'A school hallway has a wall of lockers in 5 rows and 5 columns. The numbers always [[green|grow to the right]] and [[blue|grow going down]].',
        'Your friend left a note in locker **9**. Where is it? If a number is not on the wall at all, the answer is [-1, -1].',
      ],
      note: 'A spot is written [row, column], counting from 0.',
      scene: {
        kind: 'story',
        headline: 'Bigger to the right, bigger going down',
        props: [
          { icon: 'lock', label: 'Locker wall', sub: '5 rows × 5 columns', tone: 'teal' },
          { icon: 'envelope', label: 'The note', sub: 'inside locker 9', tone: 'pink', badge: '9' },
          { icon: 'magnifier', label: 'Where is it?', sub: '[row, column]', tone: 'orange' },
        ],
        arrows: [{ from: 0, to: 1, tone: 'faint', dashed: true }],
        footer: 'This time: try each row, halving it in the middle.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Walk from a corner, or halve each row?',
      tone: 'pink',
      body: [
        'The main way starts at the top-right corner and steps left or down, ruling out a whole row or column with every look.',
        'This way only uses the fact that each **row** is sorted. Row by row: if the key is outside the row’s two ends, [[red|skip the row]]. Otherwise [[green|halve it]]: peek at the middle and throw away the half that cannot hold the key.',
      ],
      note: 'The columns being sorted is never used here — only the rows.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to search the wall',
        cards: [
          {
            title: 'Corner walk',
            lines: ['start top-right', 'too big ←, too small ↓', 'the main way'],
            value: 'O(m + n)',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'Halve each row',
            lines: ['check the row’s two ends', 'halve the rows that fit', 'uses only row order'],
            value: 'O(m log n)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Square wall: the corner wins. Few long rows: this way wins.',
      },
    },
    {
      id: 'idea',
      label: 'Two ends, then halve',
      title: 'A row’s ends say “maybe” or “no”',
      tone: 'orange',
      body: [
        'A sorted row starts with its smallest locker and ends with its biggest. A key below the first or above the last [[red|cannot be in that row]] — no need to look inside.',
        'If the key falls between the ends, it **might** be there. A halving search finds out: peek at the middle, keep only the half that can still hold the key.',
      ],
      note: 'Halving a row of 5 lockers takes at most 3 peeks.',
      scene: {
        ...base,
        headline: 'Looking for 20: which rows can hold it?',
        frames: [
          {
            hint: 'Row 0 runs from 1 to 15. 20 is bigger than its last locker.',
            marks: [
              { r: 0, c: 0, tone: 'blue', style: 'ring' },
              { r: 0, c: 4, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '20', tone: 'pink' },
              { label: 'row 0', value: '1 … 15' },
            ],
          },
          {
            hint: 'So 20 is nowhere in row 0: skip the whole row without a single peek.',
            marks: [
              { r: 0, c: 0, c2: 4, tone: 'faint', style: 'cross' },
              { r: 0, c: 4, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '20', tone: 'pink' },
              { label: 'row 0', value: 'skip', tone: 'red' },
            ],
            say: { text: 'one glance at the ends rules out 5 lockers', tone: 'red' },
          },
          {
            hint: 'Row 1 (2 to 19) is skipped the same way. Row 2 runs 3 to 22: 20 might be inside.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 4, tone: 'faint', style: 'cross' },
              { r: 2, c: 0, c2: 4, tone: 'teal', style: 'fill' },
              { r: 2, c: 0, tone: 'green', style: 'ring' },
              { r: 2, c: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '20', tone: 'pink' },
              { label: 'row 2', value: '3 … 22: maybe', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-9',
      label: 'Look for 9',
      title: 'Halve the rows for 9',
      tone: 'green',
      body: [
        'Go row by row. 9 fits between the ends of rows 0, 1 and 2, so each gets halved: **left** and **right** mark the columns still in play.',
        'Too small → the key is to the [[blue|right]]: left = middle + 1. Too big → it is to the [[orange|left]]: right = middle − 1. When left passes right, the row is done.',
      ],
      note: 'The halving checks only the middle locker each time, never the ones it throws away.',
      scene: {
        ...base,
        headline: 'Looking for 9',
        frames: [
          {
            hint: 'Row 0 runs 1 to 15: 9 fits between. Halve row 0, columns 0 to 4.',
            marks: [{ r: 0, c: 0, c2: 4, tone: 'teal', style: 'fill' }],
            board: [
              { label: 'key', value: '9', tone: 'pink' },
              { label: 'left/right', value: '0 / 4' },
            ],
          },
          {
            hint: 'Middle of 0..4 is column 2: 7. Too small, so 9 is further right: left = 3.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'faint', style: 'cross' },
              { r: 0, c: 3, c2: 4, tone: 'teal', style: 'fill' },
              { r: 0, c: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '9', tone: 'pink' },
              { label: 'peek', value: '7 < 9 → right', tone: 'blue' },
              { label: 'left/right', value: '3 / 4' },
            ],
          },
          {
            hint: 'Middle of 3..4 is column 3: 11. Too big: right = 2. left passed right: not in row 0.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'faint', style: 'cross' },
              { r: 0, c: 3, c2: 4, tone: 'red', style: 'cross' },
              { r: 0, c: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '9', tone: 'pink' },
              { label: 'peek', value: '11 > 9 → left', tone: 'orange' },
              { label: 'left/right', value: '3 / 2', tone: 'red' },
            ],
          },
          {
            hint: 'Row 1 runs 2 to 19: 9 fits. Middle column 2: 8, too small → left = 3.',
            marks: [
              { r: 0, c: 0, c2: 4, tone: 'faint', style: 'cross' },
              { r: 1, c: 0, c2: 2, tone: 'faint', style: 'cross' },
              { r: 1, c: 3, c2: 4, tone: 'teal', style: 'fill' },
              { r: 1, c: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '9', tone: 'pink' },
              { label: 'peek', value: '8 < 9 → right', tone: 'blue' },
              { label: 'left/right', value: '3 / 4' },
            ],
          },
          {
            hint: 'Middle of 3..4 is column 3: 12. Too big: right = 2. Not in row 1 either.',
            marks: [
              { r: 0, c: 0, c2: 4, tone: 'faint', style: 'cross' },
              { r: 1, c: 0, c2: 2, tone: 'faint', style: 'cross' },
              { r: 1, c: 3, c2: 4, tone: 'red', style: 'cross' },
              { r: 1, c: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '9', tone: 'pink' },
              { label: 'peek', value: '12 > 9 → left', tone: 'orange' },
              { label: 'left/right', value: '3 / 2', tone: 'red' },
            ],
          },
          {
            hint: 'Row 2 runs 3 to 22: 9 fits. Middle column 2: 9 = 9. Found it at [2, 2]!',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 4, tone: 'faint', style: 'cross' },
              { r: 2, c: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '9', tone: 'pink' },
              { label: 'peek', value: '9 = 9 → found', tone: 'green' },
              { label: 'answer', value: '[2, 2]', tone: 'green' },
            ],
            say: { text: '3 rows halved, 5 peeks in all', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-20',
      label: 'Look for 20',
      title: 'What if the number is missing?',
      tone: 'purple',
      body: [
        'Now look for **20**, which is not on the wall. Rows 0 and 1 are [[red|skipped]] by their ends alone. Rows 2, 3 and 4 might hold it, so each one is halved — and each comes up empty.',
      ],
      note: 'Row 3 is halved exactly like row 2: its peeks 14 and 17 are too small, then 24 is too big.',
      scene: {
        ...base,
        headline: 'Looking for 20',
        frames: [
          {
            hint: 'Row 0 ends at 15 and row 1 at 19: both smaller than 20. Skip both, no peeks.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 4, tone: 'faint', style: 'cross' },
              { r: 0, c: 4, tone: 'red', style: 'ring' },
              { r: 1, c: 4, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '20', tone: 'pink' },
              { label: 'skipped', value: 'rows 0 and 1', tone: 'red' },
            ],
          },
          {
            hint: 'Row 2 runs 3 to 22: 20 fits. Middle of 0..4 is 9: too small → left = 3.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 4, tone: 'faint', style: 'cross' },
              { r: 2, c: 0, c2: 2, tone: 'faint', style: 'cross' },
              { r: 2, c: 3, c2: 4, tone: 'teal', style: 'fill' },
              { r: 2, c: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '20', tone: 'pink' },
              { label: 'peek', value: '9 < 20 → right', tone: 'blue' },
              { label: 'left/right', value: '3 / 4' },
            ],
          },
          {
            hint: 'Middle of 3..4 is column 3: 16. Too small → left = 4.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 4, tone: 'faint', style: 'cross' },
              { r: 2, c: 0, c2: 3, tone: 'faint', style: 'cross' },
              { r: 2, c: 4, tone: 'teal', style: 'fill' },
              { r: 2, c: 3, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '20', tone: 'pink' },
              { label: 'peek', value: '16 < 20 → right', tone: 'blue' },
              { label: 'left/right', value: '4 / 4' },
            ],
          },
          {
            hint: 'Only column 4 is left: 22. Too big → right = 3. 20 is not in row 2.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 4, tone: 'faint', style: 'cross' },
              { r: 2, c: 0, c2: 3, tone: 'faint', style: 'cross' },
              { r: 2, c: 4, tone: 'red', style: 'cross' },
              { r: 2, c: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '20', tone: 'pink' },
              { label: 'peek', value: '22 > 20 → left', tone: 'orange' },
              { label: 'left/right', value: '4 / 3', tone: 'red' },
            ],
          },
          {
            hint: 'Row 3 runs 10 to 24: 20 fits. Peeks 14 and 17 are too small, then 24 too big.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 4, tone: 'faint', style: 'cross' },
              { r: 3, c: 0, c2: 4, tone: 'faint', style: 'cross' },
              { r: 3, c: 2, c2: 3, tone: 'blue', style: 'ring' },
              { r: 3, c: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '20', tone: 'pink' },
              { label: 'peeks', value: '14, 17, 24', tone: 'purple' },
              { label: 'left/right', value: '4 / 3', tone: 'red' },
            ],
            say: { text: '20 would sit between 17 and 24 — no locker there', tone: 'purple' },
          },
          {
            hint: 'Row 4 runs 18 to 30: 20 fits. Middle of 0..4 is 23: too big → right = 1.',
            marks: [
              { r: 0, c: 0, r2: 3, c2: 4, tone: 'faint', style: 'cross' },
              { r: 4, c: 2, c2: 4, tone: 'faint', style: 'cross' },
              { r: 4, c: 0, c2: 1, tone: 'teal', style: 'fill' },
              { r: 4, c: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '20', tone: 'pink' },
              { label: 'peek', value: '23 > 20 → left', tone: 'orange' },
              { label: 'left/right', value: '0 / 1' },
            ],
          },
          {
            hint: 'Middle of 0..1 is column 0: 18. Too small → left = 1.',
            marks: [
              { r: 0, c: 0, r2: 3, c2: 4, tone: 'faint', style: 'cross' },
              { r: 4, c: 0, tone: 'faint', style: 'cross' },
              { r: 4, c: 2, c2: 4, tone: 'faint', style: 'cross' },
              { r: 4, c: 1, tone: 'teal', style: 'fill' },
              { r: 4, c: 0, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '20', tone: 'pink' },
              { label: 'peek', value: '18 < 20 → right', tone: 'blue' },
              { label: 'left/right', value: '1 / 1' },
            ],
          },
          {
            hint: 'Only column 1 is left: 21. Too big → right = 0. 20 is not in row 4.',
            marks: [
              { r: 0, c: 0, r2: 3, c2: 4, tone: 'faint', style: 'cross' },
              { r: 4, c: 0, tone: 'faint', style: 'cross' },
              { r: 4, c: 2, c2: 4, tone: 'faint', style: 'cross' },
              { r: 4, c: 1, tone: 'red', style: 'cross' },
              { r: 4, c: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '20', tone: 'pink' },
              { label: 'peek', value: '21 > 20 → left', tone: 'orange' },
              { label: 'left/right', value: '1 / 0', tone: 'red' },
            ],
          },
          {
            hint: 'No rows are left to try: 20 is not on the wall. The answer is [-1, -1].',
            marks: [{ r: 0, c: 0, r2: 4, c2: 4, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'key', value: '20', tone: 'pink' },
              { label: 'peeks', value: '9', tone: 'purple' },
              { label: 'answer', value: '[-1, -1]', tone: 'red' },
            ],
            say: { text: '2 rows skipped, 3 rows halved, no 20', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'Read the answers',
      tone: 'pink',
      body: [
        'Locker 9 is in [[green|row 2, column 2]], so the answer is [2, 2], found after 5 peeks. Locker 20 does not exist, so the answer is [[red|not found]]: [-1, -1], after 9 peeks.',
        'Both searches went down the rows in order, top to bottom, and halved only the rows whose ends allowed the key.',
      ],
      note: 'Answers: key 9 → [2, 2]; key 20 → [-1, -1].',
      scene: {
        ...base,
        headline: 'Two searches, two answers',
        frames: [
          {
            hint: 'Key 9: rows 0 and 1 came up empty, then row 2’s first peek hit [2, 2].',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 4, tone: 'faint', style: 'cross' },
              { r: 2, c: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'key 9', value: '[2, 2]', tone: 'green' },
              { label: 'peeks', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'Key 20: rows 0 and 1 skipped by their ends; rows 2, 3 and 4 halved, all empty.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 4, tone: 'red', style: 'cross' },
              { r: 2, c: 0, r2: 4, c2: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'key 20', value: '[-1, -1]', tone: 'red' },
              { label: 'peeks', value: '9', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'how-fast',
      label: 'Which is faster?',
      title: 'It depends on the shape of the wall',
      tone: 'blue',
      body: [
        'Halving a row of n lockers takes about log n peeks, and there are m rows: about **m × log n** peeks. The corner walk takes at most **m + n − 1** looks.',
        'So on a big square wall the [[blue|corner walk]] wins. On a wall with a few very long rows, [[green|halving each row]] wins by miles.',
      ],
      note: 'Peeks count the middle checks. Each row also costs a glance at its two ends.',
      scene: {
        kind: 'cards',
        headline: 'Most looks each way can need',
        cards: [
          {
            title: 'Square wall',
            lines: ['1000 × 1000 lockers', 'rows: up to 10,000 peeks', 'corner: up to 1,999'],
            value: 'corner',
            tone: 'blue',
            icon: 'building',
          },
          {
            title: 'Long, flat wall',
            lines: ['3 × 1,000,000 lockers', 'rows: up to 60 peeks', 'corner: up to 1,000,002'],
            value: 'rows',
            tone: 'green',
            icon: 'shelf',
          },
        ],
        footer: 'Our 5 × 5 wall: up to 15 peeks by rows, 9 looks by corner.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop takes the rows top to bottom. The if skips a row whose ends rule the key out; the inner loop is the halving search with left, right and middle.',
      ],
      note: 'A row that comes up empty just lets the outer loop move on to the next row.',
      scene: {
        kind: 'code',
        code: 'func searchInSortedMatrix(mat [][]int, key int) [2]int {\n\tfor rowIndex, row := range mat {\n\t\tif len(row) == 0 || key < row[0] || key > row[len(row)-1] {\n\t\t\tcontinue\n\t\t}\n\t\tleft, right := 0, len(row)-1\n\t\tfor left <= right {\n\t\t\tmiddle := left + (right-left)/2\n\t\t\tif row[middle] == key {\n\t\t\t\treturn [2]int{rowIndex, middle}\n\t\t\t}\n\t\t\tif row[middle] < key {\n\t\t\t\tleft = middle + 1\n\t\t\t} else {\n\t\t\t\tright = middle - 1\n\t\t\t}\n\t\t}\n\t}\n\treturn [2]int{-1, -1}\n}\n',
        notes: [
          {
            match: 'for rowIndex, row := range mat',
            note: 'one row at a time, top to bottom',
            tone: 'purple',
            role: 'loop',
            why: 'Each sorted row is searched on its own, like looking up a word page by page.',
          },
          {
            match: 'if len(row) == 0',
            note: 'key outside the row’s ends: skip it',
            tone: 'red',
            role: 'guard',
            why: 'A row runs from row[0] up to its last value, so a key outside that range cannot be in it.',
          },
          {
            match: 'continue',
            note: 'on to the next row',
            tone: 'red',
            role: 'guard',
            why: 'Skipping costs no peeks: for key 20, rows 0 and 1 end too low and are passed straight by.',
          },
          {
            match: 'left, right := 0',
            note: 'the whole row is in play',
            tone: 'teal',
            role: 'setup',
            why: 'The binary search starts with every locker of the row as a candidate.',
          },
          {
            match: 'for left <= right',
            note: 'columns still in play?',
            tone: 'teal',
            role: 'loop',
            why: 'Each peek halves what is left, so a row of 5 needs at most 3 peeks.',
          },
          {
            match: 'middle := left',
            note: 'peek at the middle locker',
            tone: 'purple',
            role: 'setup',
            why: 'Writing it as left + half the gap avoids overflow on huge rows.',
          },
          {
            match: 'if row[middle] == key',
            note: 'equal: found the locker',
            tone: 'green',
            role: 'compare',
            why: 'For key 9 this hits in row 2 at column 2, after 5 peeks in all.',
          },
          {
            match: 'return [2]int{rowIndex, middle}',
            note: '[row, column] of the key',
            tone: 'green',
            role: 'result',
            why: 'The first hit is the answer, so later rows are never searched.',
          },
          {
            match: 'if row[middle] < key',
            note: 'too small?',
            tone: 'blue',
            role: 'compare',
            why: 'The row is sorted, so a small middle means the key can only be to its right.',
          },
          {
            match: 'left = middle + 1',
            note: 'too small: drop the left half',
            tone: 'blue',
            role: 'move',
            why: 'Everything up to the middle is too small, like 7 in row 0 for key 9.',
          },
          {
            match: 'right = middle - 1',
            note: 'too big: drop the right half',
            tone: 'orange',
            role: 'move',
            why: 'Everything from the middle on is too big, like 11 in row 0 for key 9.',
          },
          {
            match: 'return [2]int{-1, -1}',
            note: 'no row held the key',
            tone: 'red',
            role: 'result',
            why: 'Every row was skipped or searched in full. Cost: O(R log C), against the staircase’s O(R + C).',
          },
        ],
        cost: {
          time: 'a halving search in each row → O(m log n)',
          space: 'just left, right and middle → O(1)',
        },
      },
    },
  ],
};

export default spec;
