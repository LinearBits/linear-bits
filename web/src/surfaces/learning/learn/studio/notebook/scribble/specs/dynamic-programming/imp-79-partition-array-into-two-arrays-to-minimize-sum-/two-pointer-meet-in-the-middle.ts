import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-79-partition-array-into-two-arrays-to-minimize-sum-/two-pointer-meet-in-the-middlePart2';

/*
 * Example: nums = [5, 2, 8, 1, 6, 4] → 0 (team 8 + 1 + 4 = 13 vs 5 + 2 + 6 = 13), as in the
 * main explainer. total = 26. Grid row k: left sums using k kids | right sums using 3 − k kids,
 * both sorted. Two fingers per row (left from the smallest, right from the biggest):
 *   0+3: 0+11=11 gap 4 (best 4) → left steps off
 *   1+2: 2+10=12 gap 2 (best 2) up · 5+10=15 gap 4 down · 5+7=12 gap 2 up ·
 *        8+7=15 gap 4 down · 8+5=13 gap 0 (best 0) up → off
 *   2+1: 7+6=13 gap 0 up · 10+6=16 gap 6 down · 10+4=14 gap 2 down ·
 *        10+1=11 gap 4 up · 13+1=14 gap 2 down → off
 *   3+0: 15+0=15 gap 4 down → off.  Return best = 0.
 */

const e = '';
const kids = [5, 2, 8, 1, 6, 4];

const leftOnly: SpecCell[][] = [
  [0, e, e, '+', e, e, e],
  [5, 2, 8, '+', e, e, e],
  [7, 13, 10, '+', e, e, e],
  [15, e, e, '+', e, e, e],
];
const unsorted: SpecCell[][] = [
  [0, e, e, '+', 11, e, e],
  [5, 2, 8, '+', 7, 5, 10],
  [7, 13, 10, '+', 1, 6, 4],
  [15, e, e, '+', 0, e, e],
];
const sorted: SpecCell[][] = [
  [0, e, e, '+', 11, e, e],
  [2, 5, 8, '+', 5, 7, 10],
  [7, 10, 13, '+', 1, 4, 6],
  [15, e, e, '+', 0, e, e],
];
const emptyLists: SpecCell[][] = sorted.map((row) => row.map((v) => (v === '+' ? '+' : e)));

const lists: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0+3', '1+2', '2+1', '3+0'],
  colLabels: ['L', 'L', 'L', e, 'R', 'R', 'R'],
};

/** Ring the two fingers: blue on a left sum, orange on a right sum. */
const fingers = (r: number, left: number, right: number) => [
  { r, c: left, tone: 'blue' as const, style: 'ring' as const },
  { r, c: right, tone: 'orange' as const, style: 'ring' as const },
];
const gone = (r: number, c: number, c2?: number) => ({
  r,
  c,
  ...(c2 === undefined ? {} : { c2 }),
  tone: 'faint' as const,
  style: 'cross' as const,
});
const rowDone = (r: number, left: number[], right: number[]) => [
  ...left.map((c) => ({ r, c, tone: 'faint' as const, style: 'done' as const })),
  ...right.map((c) => ({ r, c, tone: 'faint' as const, style: 'done' as const })),
];

const spec: ScribbleSpec = {
  itemId: 'imp-79-partition-array-into-two-arrays-to-minimize-sum-',
  solution: {
    approachId: 'two-pointer-meet-in-the-middle',
    label: 'Two-pointer meet in the middle',
    file: 'variants/two-pointer-meet-in-the-middle.go',
  },
  title: 'Fair teams with two walking fingers',
  kicker: 'Two sorted lists of sums, one finger climbing up and one climbing down',
  steps: [
    {
      id: 'story',
      label: 'Tug-of-war',
      title: 'Make the teams fair',
      tone: 'teal',
      body: [
        'Six kids want a tug-of-war. Their strengths are [[blue|5, 2, 8, 1, 6, 4]]. Split them into two teams of **exactly three**.',
        'Make the two teams’ total strengths as close as possible. What is the smallest gap?',
      ],
      note: 'All six add up to 26, so a perfect split would be 13 vs 13.',
      scene: {
        kind: 'story',
        headline: 'Two teams of three, as even as possible',
        props: [
          { icon: 'person', label: 'Six kids', sub: '5 2 8 1 6 4', tone: 'blue' },
          { icon: 'flag', label: 'Two teams', sub: 'three kids each', tone: 'orange' },
          { icon: 'magnifier', label: 'Smallest gap', sub: '|team A − team B|', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'split', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: two fingers walk toward a team of 13.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Binary search, or two fingers?',
      tone: 'pink',
      body: [
        'Both ways cut the line of kids in half and list every sum each half can make. The main way then [[blue|binary-searches]] a partner for every left sum.',
        'This way sorts **both** lists and walks [[green|two fingers]] toward each other — one up the left list, one down the right — never looking back.',
      ],
      note: 'Same speed on paper: O(n · 2^n) time and O(2^n) space, where n is half the kids.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pair the sums',
        cards: [
          {
            title: 'Binary search',
            lines: ['sort the right lists', 'for every left sum,', 'search for its partner'],
            value: 'O(n·2^n)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Two fingers',
            lines: ['sort both lists', 'one finger up, one down', 'aim for half: 13'],
            value: 'O(n·2^n)',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'Here we follow the two fingers.',
      },
    },
    {
      id: 'lists',
      label: 'List each half',
      title: 'List every sum, by team size',
      tone: 'blue',
      body: [
        'Cut the line in half: [[blue|5 2 8]] and [[orange|1 6 4]]. For each half, add up every possible pick and file the sum by **how many kids** it uses.',
        'Row k pairs left sums with k kids and right sums with 3 − k kids, so every pair in a row is a team of exactly three.',
      ],
      note: 'Each half has only 2³ = 8 picks — two small lists instead of 20 whole teams.',
      scene: {
        ...lists,
        headline: 'left sums  +  right sums',
        cells: emptyLists,
        frames: [
          {
            hint: 'Left half 5 2 8: pick 0 kids → 0; 1 kid → 5, 2, 8; 2 kids → 7, 13, 10; all 3 → 15.',
            values: leftOnly,
            marks: [{ r: 0, c: 0, r2: 3, c2: 2, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'Right half 1 6 4, filed in reverse: row 1 gets the 2-kid sums 7, 5, 10.',
            values: unsorted,
            marks: [{ r: 0, c: 4, r2: 3, c2: 6, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'Before walking a row, the code sorts both of its lists, smallest first.',
            values: sorted,
            fresh: true,
            marks: [
              { r: 1, c: 0, c2: 2, tone: 'blue', style: 'ring' },
              { r: 2, c: 0, c2: 2, tone: 'blue', style: 'ring' },
              { r: 1, c: 4, c2: 6, tone: 'orange', style: 'ring' },
              { r: 2, c: 4, c2: 6, tone: 'orange', style: 'ring' },
            ],
            say: { text: 'both sides sorted', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'two-fingers',
      label: 'Two fingers',
      title: 'Too weak? Step up. Too strong? Step down.',
      tone: 'orange',
      body: [
        'Put a [[blue|left finger]] on the smallest left sum and a [[orange|right finger]] on the biggest right sum. Together they are team A.',
        'Team stronger than 13? Only a smaller right sum can help: [[orange|right steps down]]. Otherwise only a bigger left sum can help: [[blue|left steps up]]. Each step throws one sum away for good.',
      ],
      note: 'The fingers never turn back, so two lists of 3 need at most 5 looks.',
      scene: {
        kind: 'array',
        headline: 'Row 1+2: 1 kid from the left, 2 from the right',
        rows: [
          { label: 'left', values: [2, 5, 8] },
          { label: 'right', values: [5, 7, 10] },
        ],
        frames: [
          {
            hint: 'Left finger on 2, the smallest left sum. Right finger on 10, the biggest right sum.',
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'blue' },
              { row: 1, at: 2, label: 'right', tone: 'orange' },
            ],
            board: [
              { label: 'team', value: '2 + 10 = 12', tone: 'teal' },
              { label: 'aim', value: '13', tone: 'green' },
            ],
          },
          {
            hint: '12 is not above 13. Even 10, the biggest partner, can’t lift 2 enough — 2 is done.',
            pointers: [
              { row: 0, at: 1, label: 'left', tone: 'blue' },
              { row: 1, at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 0, tone: 'red', style: 'cross' }],
            hops: [{ row: 0, from: 0, to: 1, tone: 'blue', label: 'up' }],
            board: [
              { label: 'team', value: '2 + 10 = 12', tone: 'teal' },
              { label: 'aim', value: '13', tone: 'green' },
            ],
            say: { text: 'too weak → left steps up', tone: 'blue' },
          },
          {
            hint: '5 + 10 = 15 is above 13. Even 5, the smallest left sum still in play, is too much with 10.',
            pointers: [
              { row: 0, at: 1, label: 'left', tone: 'blue' },
              { row: 1, at: 1, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
            ],
            hops: [{ row: 1, from: 2, to: 1, tone: 'orange', label: 'down' }],
            board: [
              { label: 'team', value: '5 + 10 = 15', tone: 'teal' },
              { label: 'aim', value: '13', tone: 'green' },
            ],
            say: { text: 'too strong → right steps down', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk-first',
      label: 'Rows 0+3 and 1+2',
      title: 'Walk the fingers, row by row',
      tone: 'green',
      body: [
        'Every look gives a team A. Its gap is |26 − 2 × team|; keep the [[pink|smallest gap]] seen.',
        '[[blue|Blue ring]]: left finger. [[orange|Orange ring]]: right finger. Crossed: sums already thrown away.',
      ],
      note: 'A row ends as soon as either finger walks off the end of its list.',
      scene: {
        ...lists,
        headline: 'team = left + right, aim 13',
        cells: sorted,
        frames: [
          {
            hint: 'Row 0+3: 0 + 11 = 11, gap 4. Not above 13, so left steps up — off its list. Row done.',
            marks: fingers(0, 0, 4),
            board: [
              { label: 'team', value: '0 + 11 = 11', tone: 'teal' },
              { label: 'gap', value: '|26 − 22| = 4', tone: 'green' },
              { label: 'best gap', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 1+2: 2 + 10 = 12, gap 2. Not above 13: left steps up.',
            marks: [...rowDone(0, [0], [4]), ...fingers(1, 0, 6)],
            board: [
              { label: 'team', value: '2 + 10 = 12', tone: 'teal' },
              { label: 'gap', value: '|26 − 24| = 2', tone: 'green' },
              { label: 'best gap', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: '5 + 10 = 15, gap 4. Above 13: right steps down.',
            marks: [...rowDone(0, [0], [4]), gone(1, 0), ...fingers(1, 1, 6)],
            board: [
              { label: 'team', value: '5 + 10 = 15', tone: 'teal' },
              { label: 'gap', value: '|26 − 30| = 4', tone: 'green' },
              { label: 'best gap', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: '5 + 7 = 12, gap 2. Not above 13: left steps up.',
            marks: [...rowDone(0, [0], [4]), gone(1, 0), gone(1, 6), ...fingers(1, 1, 5)],
            board: [
              { label: 'team', value: '5 + 7 = 12', tone: 'teal' },
              { label: 'gap', value: '|26 − 24| = 2', tone: 'green' },
              { label: 'best gap', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: '8 + 7 = 15, gap 4. Above 13: right steps down.',
            marks: [...rowDone(0, [0], [4]), gone(1, 0, 1), gone(1, 6), ...fingers(1, 2, 5)],
            board: [
              { label: 'team', value: '8 + 7 = 15', tone: 'teal' },
              { label: 'gap', value: '|26 − 30| = 4', tone: 'green' },
              { label: 'best gap', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: '8 + 5 = 13, gap 0 — perfect! Not above 13, so left steps up and off. Row done.',
            marks: [
              ...rowDone(0, [0], [4]),
              gone(1, 0, 1),
              gone(1, 5, 6),
              { r: 1, c: 2, tone: 'pink', style: 'fill' },
              { r: 1, c: 4, tone: 'pink', style: 'fill' },
              ...fingers(1, 2, 4),
            ],
            board: [
              { label: 'team', value: '8 + 5 = 13', tone: 'pink' },
              { label: 'gap', value: '|26 − 26| = 0', tone: 'green' },
              { label: 'best gap', value: '0', tone: 'pink' },
            ],
            say: { text: 'gap 0: a perfect split!', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'walk-rest',
      label: 'Rows 2+1 and 3+0',
      title: 'Keep walking to the last row',
      tone: 'purple',
      body: [
        'The code doesn’t stop at gap 0 — it walks every row to the end. Nothing beats 0, so [[pink|best gap]] stays 0.',
      ],
      note: 'In row 2+1 the right finger runs off first, after five looks.',
      scene: {
        ...lists,
        headline: 'team = left + right, aim 13',
        cells: sorted,
        frames: [
          {
            hint: 'Row 2+1: 7 + 6 = 13, gap 0 again. Not above 13: left steps up.',
            marks: [
              ...rowDone(0, [0], [4]),
              ...rowDone(1, [0, 1, 2], [4, 5, 6]),
              ...fingers(2, 0, 6),
            ],
            board: [
              { label: 'team', value: '7 + 6 = 13', tone: 'teal' },
              { label: 'gap', value: '|26 − 26| = 0', tone: 'green' },
              { label: 'best gap', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: '10 + 6 = 16, gap 6. Above 13: right steps down.',
            marks: [
              ...rowDone(0, [0], [4]),
              ...rowDone(1, [0, 1, 2], [4, 5, 6]),
              gone(2, 0),
              ...fingers(2, 1, 6),
            ],
            board: [
              { label: 'team', value: '10 + 6 = 16', tone: 'teal' },
              { label: 'gap', value: '|26 − 32| = 6', tone: 'green' },
              { label: 'best gap', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: '10 + 4 = 14, gap 2. Still above 13: right steps down.',
            marks: [
              ...rowDone(0, [0], [4]),
              ...rowDone(1, [0, 1, 2], [4, 5, 6]),
              gone(2, 0),
              gone(2, 6),
              ...fingers(2, 1, 5),
            ],
            board: [
              { label: 'team', value: '10 + 4 = 14', tone: 'teal' },
              { label: 'gap', value: '|26 − 28| = 2', tone: 'green' },
              { label: 'best gap', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: '10 + 1 = 11, gap 4. Not above 13: left steps up.',
            marks: [
              ...rowDone(0, [0], [4]),
              ...rowDone(1, [0, 1, 2], [4, 5, 6]),
              gone(2, 0),
              gone(2, 5, 6),
              ...fingers(2, 1, 4),
            ],
            board: [
              { label: 'team', value: '10 + 1 = 11', tone: 'teal' },
              { label: 'gap', value: '|26 − 22| = 4', tone: 'green' },
              { label: 'best gap', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: '13 + 1 = 14, gap 2. Above 13: right steps down — off its list. Row done.',
            marks: [
              ...rowDone(0, [0], [4]),
              ...rowDone(1, [0, 1, 2], [4, 5, 6]),
              gone(2, 0, 1),
              gone(2, 5, 6),
              ...fingers(2, 2, 4),
            ],
            board: [
              { label: 'team', value: '13 + 1 = 14', tone: 'teal' },
              { label: 'gap', value: '|26 − 28| = 2', tone: 'green' },
              { label: 'best gap', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 3+0: 15 + 0 = 15, gap 4. Above 13: right steps off. Every row is walked.',
            marks: [
              ...rowDone(0, [0], [4]),
              ...rowDone(1, [0, 1, 2], [4, 5, 6]),
              ...rowDone(2, [0, 1, 2], [4, 5, 6]),
              ...fingers(3, 0, 4),
            ],
            board: [
              { label: 'team', value: '15 + 0 = 15', tone: 'teal' },
              { label: 'gap', value: '|26 − 30| = 4', tone: 'green' },
              { label: 'best gap', value: '0', tone: 'pink' },
            ],
            say: { text: 'smallest gap seen: 0', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The gap 0 first showed up in row 1+2: left sum 8 (the kid with 8) plus right sum 5 (the kids with 1 and 4) makes [[teal|13]]. The other three, 5 + 2 + 6, also make [[orange|13]].',
        'The gap is |13 − 13| = [[pink|0]] — a perfectly fair tug-of-war.',
      ],
      note: 'Answer: 0. The code returns only the gap; we traced the teams by hand.',
      scene: {
        kind: 'array',
        headline: 'Team A: 8, 1, 4 — team B: 5, 2, 6',
        rows: [{ label: 'kids', values: kids }],
        frames: [
          {
            hint: 'Team A = 8 + 1 + 4 = 13. Team B = 5 + 2 + 6 = 13.',
            marks: [
              { from: 2, tone: 'teal', style: 'fill' },
              { from: 3, tone: 'teal', style: 'fill' },
              { from: 5, tone: 'teal', style: 'fill' },
              { from: 0, to: 1, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'team A', value: '13', tone: 'teal' },
              { label: 'team B', value: '13', tone: 'orange' },
              { label: 'answer', value: '0', tone: 'pink' },
            ],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
