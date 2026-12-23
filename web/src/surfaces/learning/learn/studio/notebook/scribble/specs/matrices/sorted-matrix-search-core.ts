import type { ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/sorted-matrix-search-core/stepsPart2';
import { base } from './_parts/sorted-matrix-search-core/stepsShared';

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
 * Instrumented trace (pythonSolution, same as the Go):
 *   key 9:  (0,4)=15 > left · (0,3)=11 > left · (0,2)=7 < down · (1,2)=8 < down · (2,2)=9 found
 *   key 20: (0,4)=15 < down · (1,4)=19 < down · (2,4)=22 > left · (2,3)=16 < down ·
 *           (3,3)=17 < down · (4,3)=26 > left · (4,2)=23 > left · (4,1)=21 > left ·
 *           (4,0)=18 < down → i = 5, off the bottom → [-1, -1]
 */

const spec: ScribbleSpec = {
  itemId: 'sorted-matrix-search-core',
  title: 'How Search a Sorted Matrix works',
  kicker: 'A wall of numbered lockers, and one corner that always knows the way',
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
        footer: 'Not on the wall? Answer [-1, -1].',
      },
    },
    {
      id: 'where-to-start',
      label: 'Where to start?',
      title: 'Which locker do we open first?',
      tone: 'pink',
      body: [
        'We could open every locker: 25 looks. From the **top-left** (1), both right and down are bigger, so a too-small number gives no direction.',
        'From the [[green|top-right]] (15) it is different: left is always **smaller**, down is always **bigger**. Every look tells us exactly one way to go.',
      ],
      note: 'The bottom-left corner works too: up is smaller, right is bigger.',
      scene: {
        kind: 'cards',
        headline: 'Pick a corner with one smaller, one bigger',
        cards: [
          {
            title: 'Every locker',
            lines: ['open all of them', 'row by row', 'no use of order'],
            value: '25',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Top-left',
            lines: ['right is bigger', 'down is bigger', 'too small: which?'],
            value: '?',
            tone: 'orange',
            icon: 'flag',
          },
          {
            title: 'Top-right',
            lines: ['left is smaller', 'down is bigger', 'one way to go'],
            value: '≤ 9',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'One look, one line',
      title: 'Each look throws away a whole line',
      tone: 'orange',
      body: [
        'Standing at 15 and looking for 9: 15 is **too big**. Everything below 15 in its column is even bigger, so that **whole column** is useless. Step [[orange|left]].',
        'If the number is **too small**, everything to its left in that row is even smaller, so that whole row goes. Step [[blue|down]].',
      ],
      note: 'Too big → go left. Too small → go down. Equal → found it.',
      scene: {
        ...base,
        headline: 'Too big → left · too small → down',
        frames: [
          {
            hint: 'At the top-right corner: left is smaller, down is bigger.',
            marks: [{ r: 0, c: 4, tone: 'orange', style: 'ring' }],
            arrows: [
              { from: [0, 4], to: [0, 3], tone: 'orange', label: 'smaller' },
              { from: [0, 4], to: [1, 4], tone: 'blue', label: 'bigger' },
            ],
          },
          {
            hint: '15 > 9, and 19, 22, 24, 30 below it are even bigger: the whole column is out.',
            marks: [
              { r: 0, c: 4, r2: 4, tone: 'faint', style: 'cross' },
              { r: 0, c: 4, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [0, 4], to: [0, 3], tone: 'orange', label: 'left' }],
            say: { text: 'one look, five lockers ruled out', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk-9',
      label: 'Look for 9',
      title: 'Walk the wall for 9',
      tone: 'green',
      body: [
        'Start at the top-right. Each look either crosses out a **column** ([[orange|too big]], go left) or a **row** ([[blue|too small]], go down).',
      ],
      note: 'The walk only ever moves left or down — it never comes back.',
      scene: {
        ...base,
        headline: 'Looking for 9',
        frames: [
          {
            hint: 'Start at [0, 4]: 15. 15 > 9, too big → go left.',
            marks: [{ r: 0, c: 4, tone: 'orange', style: 'ring' }],
            path: { cells: [[0, 4]], tone: 'orange' },
            board: [
              { label: 'key', value: '9', tone: 'pink' },
              { label: 'look', value: '15 > 9 → left', tone: 'orange' },
            ],
          },
          {
            hint: 'Column 4 is out. At [0, 3]: 11. 11 > 9, too big → go left.',
            marks: [
              { r: 0, c: 4, r2: 4, tone: 'faint', style: 'cross' },
              { r: 0, c: 3, tone: 'orange', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 4],
                [0, 3],
              ],
              tone: 'orange',
            },
            board: [
              { label: 'key', value: '9', tone: 'pink' },
              { label: 'look', value: '11 > 9 → left', tone: 'orange' },
            ],
          },
          {
            hint: 'Columns 3 and 4 are out. At [0, 2]: 7. 7 < 9, too small → go down.',
            marks: [
              { r: 0, c: 3, r2: 4, c2: 4, tone: 'faint', style: 'cross' },
              { r: 0, c: 2, tone: 'blue', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 4],
                [0, 3],
                [0, 2],
              ],
              tone: 'orange',
            },
            board: [
              { label: 'key', value: '9', tone: 'pink' },
              { label: 'look', value: '7 < 9 → down', tone: 'blue' },
            ],
          },
          {
            hint: 'Row 0 is out too (1, 4, 7 are all too small). At [1, 2]: 8 < 9 → go down.',
            marks: [
              { r: 0, c: 3, r2: 4, c2: 4, tone: 'faint', style: 'cross' },
              { r: 0, c: 0, c2: 2, tone: 'faint', style: 'cross' },
              { r: 1, c: 2, tone: 'blue', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 4],
                [0, 3],
                [0, 2],
                [1, 2],
              ],
              tone: 'orange',
            },
            board: [
              { label: 'key', value: '9', tone: 'pink' },
              { label: 'look', value: '8 < 9 → down', tone: 'blue' },
            ],
          },
          {
            hint: 'Row 1 is out. At [2, 2]: 9 = 9. Found it!',
            marks: [
              { r: 0, c: 3, r2: 4, c2: 4, tone: 'faint', style: 'cross' },
              { r: 0, c: 0, r2: 1, c2: 2, tone: 'faint', style: 'cross' },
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
              { label: 'key', value: '9', tone: 'pink' },
              { label: 'look', value: '9 = 9 → found', tone: 'green' },
              { label: 'answer', value: '[2, 2]', tone: 'green' },
            ],
            say: { text: '5 looks instead of 25', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
