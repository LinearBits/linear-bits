import type { SpecStep } from '../../../../spec/scribbleSpec';
import { base } from './stepsShared';

export const stepsPart2: SpecStep[] = [
  {
    id: 'walk-20',
    label: 'Look for 20',
    title: 'What if the number is missing?',
    tone: 'purple',
    body: [
      'Now look for **20**, which is not on the wall. The walk zigzags down and left, crossing out lines, until it [[red|falls off the wall]].',
      'Falling off means every row or every column has been ruled out — 20 is nowhere.',
    ],
    note: 'The loop stops when the row runs past the bottom or the column runs past the left edge.',
    scene: {
      ...base,
      headline: 'Looking for 20',
      frames: [
        {
          hint: 'Start at [0, 4]: 15 < 20, too small → go down.',
          marks: [{ r: 0, c: 4, tone: 'blue', style: 'ring' }],
          path: { cells: [[0, 4]], tone: 'purple' },
          board: [
            { label: 'key', value: '20', tone: 'pink' },
            { label: 'look', value: '15 < 20 → down', tone: 'blue' },
          ],
        },
        {
          hint: 'Row 0 is out. At [1, 4]: 19 < 20 → go down.',
          marks: [
            { r: 0, c: 0, c2: 4, tone: 'faint', style: 'cross' },
            { r: 1, c: 4, tone: 'blue', style: 'ring' },
          ],
          path: {
            cells: [
              [0, 4],
              [1, 4],
            ],
            tone: 'purple',
          },
          board: [
            { label: 'key', value: '20', tone: 'pink' },
            { label: 'look', value: '19 < 20 → down', tone: 'blue' },
          ],
        },
        {
          hint: 'Row 1 is out. At [2, 4]: 22 > 20, too big → go left.',
          marks: [
            { r: 0, c: 0, r2: 1, c2: 4, tone: 'faint', style: 'cross' },
            { r: 2, c: 4, tone: 'orange', style: 'ring' },
          ],
          path: {
            cells: [
              [0, 4],
              [1, 4],
              [2, 4],
            ],
            tone: 'purple',
          },
          board: [
            { label: 'key', value: '20', tone: 'pink' },
            { label: 'look', value: '22 > 20 → left', tone: 'orange' },
          ],
        },
        {
          hint: 'Column 4 is out. At [2, 3]: 16 < 20 → go down.',
          marks: [
            { r: 0, c: 0, r2: 1, c2: 4, tone: 'faint', style: 'cross' },
            { r: 2, c: 4, r2: 4, tone: 'faint', style: 'cross' },
            { r: 2, c: 3, tone: 'blue', style: 'ring' },
          ],
          path: {
            cells: [
              [0, 4],
              [1, 4],
              [2, 4],
              [2, 3],
            ],
            tone: 'purple',
          },
          board: [
            { label: 'key', value: '20', tone: 'pink' },
            { label: 'look', value: '16 < 20 → down', tone: 'blue' },
          ],
        },
        {
          hint: 'Row 2 is out. At [3, 3]: 17 < 20 → go down.',
          marks: [
            { r: 0, c: 0, r2: 2, c2: 4, tone: 'faint', style: 'cross' },
            { r: 3, c: 4, r2: 4, tone: 'faint', style: 'cross' },
            { r: 3, c: 3, tone: 'blue', style: 'ring' },
          ],
          path: {
            cells: [
              [0, 4],
              [1, 4],
              [2, 4],
              [2, 3],
              [3, 3],
            ],
            tone: 'purple',
          },
          board: [
            { label: 'key', value: '20', tone: 'pink' },
            { label: 'look', value: '17 < 20 → down', tone: 'blue' },
          ],
        },
        {
          hint: 'Row 3 is out. At [4, 3]: 26 > 20 → go left.',
          marks: [
            { r: 0, c: 0, r2: 3, c2: 4, tone: 'faint', style: 'cross' },
            { r: 4, c: 4, tone: 'faint', style: 'cross' },
            { r: 4, c: 3, tone: 'orange', style: 'ring' },
          ],
          path: {
            cells: [
              [0, 4],
              [1, 4],
              [2, 4],
              [2, 3],
              [3, 3],
              [4, 3],
            ],
            tone: 'purple',
          },
          board: [
            { label: 'key', value: '20', tone: 'pink' },
            { label: 'look', value: '26 > 20 → left', tone: 'orange' },
          ],
        },
        {
          hint: 'At [4, 2]: 23 > 20 → go left.',
          marks: [
            { r: 0, c: 0, r2: 3, c2: 4, tone: 'faint', style: 'cross' },
            { r: 4, c: 3, c2: 4, tone: 'faint', style: 'cross' },
            { r: 4, c: 2, tone: 'orange', style: 'ring' },
          ],
          path: {
            cells: [
              [0, 4],
              [1, 4],
              [2, 4],
              [2, 3],
              [3, 3],
              [4, 3],
              [4, 2],
            ],
            tone: 'purple',
          },
          board: [
            { label: 'key', value: '20', tone: 'pink' },
            { label: 'look', value: '23 > 20 → left', tone: 'orange' },
          ],
        },
        {
          hint: 'At [4, 1]: 21 > 20 → go left.',
          marks: [
            { r: 0, c: 0, r2: 3, c2: 4, tone: 'faint', style: 'cross' },
            { r: 4, c: 2, c2: 4, tone: 'faint', style: 'cross' },
            { r: 4, c: 1, tone: 'orange', style: 'ring' },
          ],
          path: {
            cells: [
              [0, 4],
              [1, 4],
              [2, 4],
              [2, 3],
              [3, 3],
              [4, 3],
              [4, 2],
              [4, 1],
            ],
            tone: 'purple',
          },
          board: [
            { label: 'key', value: '20', tone: 'pink' },
            { label: 'look', value: '21 > 20 → left', tone: 'orange' },
          ],
        },
        {
          hint: 'At [4, 0]: 18 < 20 → go down… but row 4 is the last row.',
          marks: [
            { r: 0, c: 0, r2: 3, c2: 4, tone: 'faint', style: 'cross' },
            { r: 4, c: 1, c2: 4, tone: 'faint', style: 'cross' },
            { r: 4, c: 0, tone: 'blue', style: 'ring' },
          ],
          path: {
            cells: [
              [0, 4],
              [1, 4],
              [2, 4],
              [2, 3],
              [3, 3],
              [4, 3],
              [4, 2],
              [4, 1],
              [4, 0],
            ],
            tone: 'purple',
          },
          board: [
            { label: 'key', value: '20', tone: 'pink' },
            { label: 'look', value: '18 < 20 → down', tone: 'blue' },
          ],
        },
        {
          hint: 'The row becomes 5 — off the bottom of the wall. Every locker is ruled out.',
          marks: [{ r: 0, c: 0, r2: 4, c2: 4, tone: 'faint', style: 'cross' }],
          path: {
            cells: [
              [0, 4],
              [1, 4],
              [2, 4],
              [2, 3],
              [3, 3],
              [4, 3],
              [4, 2],
              [4, 1],
              [4, 0],
            ],
            tone: 'purple',
          },
          board: [
            { label: 'key', value: '20', tone: 'pink' },
            { label: 'looks', value: '9', tone: 'purple' },
            { label: 'answer', value: '[-1, -1]', tone: 'red' },
          ],
          say: { text: '20 is not on the wall', tone: 'red' },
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
      'Locker 9 is in [[green|row 2, column 2]], so the answer is [2, 2], found after 5 looks. Locker 20 does not exist, so the answer is [[red|not found]]: [-1, -1], after 9 looks.',
      'Both walks only went left and down, starting from the top-right corner.',
    ],
    note: 'Answers: key 9 → [2, 2]; key 20 → [-1, -1].',
    scene: {
      ...base,
      headline: 'Two walks, two answers',
      frames: [
        {
          hint: 'The walk for 9 (orange) stops on [2, 2].',
          marks: [
            { r: 2, c: 2, tone: 'green', style: 'fill' },
            { r: 2, c: 2, tone: 'green', style: 'ring' },
          ],
          path: {
            cells: [
              [0, 4],
              [0, 3],
              [0, 2],
              [1, 2],
              [2, 2],
            ],
            tone: 'orange',
          },
          board: [
            { label: 'key 9', value: '[2, 2]', tone: 'green' },
            { label: 'looks', value: '5', tone: 'orange' },
          ],
        },
        {
          hint: 'The walk for 20 (purple) runs off the bottom after [4, 0].',
          marks: [{ r: 4, c: 0, tone: 'red', style: 'ring' }],
          path: {
            cells: [
              [0, 4],
              [1, 4],
              [2, 4],
              [2, 3],
              [3, 3],
              [4, 3],
              [4, 2],
              [4, 1],
              [4, 0],
            ],
            tone: 'purple',
          },
          board: [
            { label: 'key 20', value: '[-1, -1]', tone: 'red' },
            { label: 'looks', value: '9', tone: 'purple' },
          ],
        },
      ],
    },
  },
  {
    id: 'how-fast',
    label: 'How many looks?',
    title: 'At most one look per line',
    tone: 'blue',
    body: [
      'Every look rules out a row or a column, so the walk can make at most rows + columns − 1 looks. On a big wall, that is tiny compared with opening every locker.',
    ],
    note: 'A 5 × 5 wall: at most 9 looks — exactly what the search for 20 used.',
    scene: {
      kind: 'growth',
      headline: 'Most looks the corner walk needs',
      icon: 'magnifier',
      mood: 'happy',
      rows: [
        { left: '5 × 5', right: '9, not 25' },
        { left: '100 × 100', right: '199, not 10,000' },
        { left: '1000 × 1000', right: '1,999 looks' },
      ],
      footer: 'Opening every locker in a 1000 × 1000 wall: 1,000,000 looks.',
    },
  },
  {
    id: 'code',
    label: 'Doodles → code',
    title: 'From doodles to Go',
    tone: 'blue',
    body: [
      'Two numbers, i (row) and j (column), start at the top-right. One loop: equal → done, too big → j--, too small → i++.',
    ],
    note: 'If the loop ends without finding the key, it walked off the wall.',
    scene: {
      kind: 'code',
      code: 'func searchInSortedMatrix(mat [][]int, key int) [2]int {\n\tif len(mat) == 0 {\n\t\treturn [2]int{-1, -1}\n\t}\n\ti, j := 0, len(mat[0])-1\n\tfor i < len(mat) && j >= 0 {\n\t\tif mat[i][j] == key {\n\t\t\treturn [2]int{i, j}\n\t\t}\n\t\tif mat[i][j] > key {\n\t\t\tj--\n\t\t} else {\n\t\t\ti++\n\t\t}\n\t}\n\treturn [2]int{-1, -1}\n}\n',
      notes: [
        {
          match: 'if len(mat) == 0',
          note: 'an empty wall?',
          tone: 'red',
          role: 'guard',
          why: 'With no lockers there is no mat[0] to find the top-right corner of.',
        },
        {
          match: 'return [2]int{-1, -1}',
          note: 'no lockers at all: nothing to find',
          tone: 'red',
          role: 'result',
          why: '[-1, -1] is the "not found" answer.',
        },
        {
          match: 'i, j := 0, len(mat[0])-1',
          note: 'start at the top-right corner',
          tone: 'orange',
          role: 'setup',
          why: 'There left is always smaller and down always bigger, so every look points one way.',
        },
        {
          match: 'for i < len(mat) && j >= 0',
          note: 'until we fall off the wall',
          tone: 'purple',
          role: 'loop',
          why: 'Each look rules out a line, so at most 5 + 5 − 1 = 9 looks.',
        },
        {
          match: 'if mat[i][j] == key',
          note: 'equal: found the locker',
          tone: 'green',
          role: 'compare',
          why: 'For key 9 the fifth look, at (2, 2), matches.',
        },
        {
          match: 'return [2]int{i, j}',
          note: 'answer: row and column',
          tone: 'green',
          role: 'result',
          why: 'Key 9 gives [2, 2].',
        },
        {
          match: 'if mat[i][j] > key',
          note: 'too big: this column is out…',
          tone: 'orange',
          role: 'compare',
          why: 'Everything below is even bigger, so the whole column is useless: 15, 11.',
        },
        {
          match: 'j--',
          note: '…step left',
          tone: 'orange',
          role: 'move',
          why: 'Crosses out one column.',
        },
        {
          match: 'i++',
          note: 'too small: row is out, step down',
          tone: 'blue',
          role: 'move',
          why: 'Everything to the left is even smaller: 7, 8 send us down.',
        },
        {
          match: 'return [2]int{-1, -1}',
          note: 'walked off: the key is missing',
          tone: 'red',
          role: 'result',
          why: 'Key 20 falls off the bottom after 9 looks.',
        },
      ],
      cost: {
        time: 'each look drops a row or column → O(m + n)',
        space: 'just i and j → O(1)',
      },
    },
  },
];
