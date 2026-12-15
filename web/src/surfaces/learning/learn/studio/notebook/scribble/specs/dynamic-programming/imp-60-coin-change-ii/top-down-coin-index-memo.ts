import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: n = 5, coins [1, 2, 5] → 4 handfuls, the reference example.
 * count(index, left): index 0 = all jars open, 1 = 2s and 5s, 2 = only 5s, 3 = none.
 * Instrumented trace — the 15 notebook writes, in the order the code makes them
 * (skip = the box below, take = same row, one coin to the left):
 *   (5s,5)=0+1=1  (5s,3)=0+0=0  (5s,1)=0+0=0  (2s5s,1)=0+0=0  (2s5s,3)=0+0=0  (2s5s,5)=1+0=1
 *   (5s,4)=0      (5s,2)=0      (2s5s,2)=0+1=1  (2s5s,4)=0+1=1
 *   (all,1)=0+1=1  (all,2)=1+1=2  (all,3)=0+2=2  (all,4)=1+2=3  (all,5)=1+3=4
 * Notebook reads: (2s5s,3), (2s5s,2), (2s5s,1) — asked by (all,3), (all,2), (all,1).
 * 31 calls in all. Trying every coin next (orders) would give 9.
 */

const e = '';

const writes: [number, number, number][] = [
  [2, 5, 1],
  [2, 3, 0],
  [2, 1, 0],
  [1, 1, 0],
  [1, 3, 0],
  [1, 5, 1],
  [2, 4, 0],
  [2, 2, 0],
  [1, 2, 1],
  [1, 4, 1],
  [0, 1, 1],
  [0, 2, 2],
  [0, 3, 2],
  [0, 4, 3],
  [0, 5, 4],
];

/** The notebook after the first `k` writes. */
const after = (k: number): SpecCell[][] => {
  const grid: SpecCell[][] = [
    [1, e, e, e, e, e],
    [1, e, e, e, e, e],
    [1, e, e, e, e, e],
    [1, 0, 0, 0, 0, 0],
  ];
  for (const [r, c, v] of writes.slice(0, k)) grid[r]![c] = v;
  return grid;
};

const board = (cells: SpecCell[][]): Omit<GridScene, 'frames' | 'headline'> => ({
  kind: 'grid',
  rowLabels: ['all', '2,5', '5', 'none'],
  colLabels: ['0', '1', '2', '3', '4', '5'],
  cells,
});

const spec: ScribbleSpec = {
  itemId: 'imp-60-coin-change-ii',
  solution: {
    approachId: 'top-down-coin-index-memo',
    label: 'Top-down coin-index memo',
    file: 'variants/top-down-coin-index.go',
  },
  title: 'Coin Change II by skip or take',
  kicker: 'At each jar: close it for good, or take one more coin — and note every answer',
  steps: [
    {
      id: 'story',
      label: 'The sticker machine',
      title: 'How many different handfuls?',
      tone: 'teal',
      body: [
        'A sticker machine takes exactly [[orange|5 coins’ worth]]. You have jars full of [[teal|1-, 2- and 5-coins]] — as many as you want of each.',
        'You grab a handful and drop it in. How many **different handfuls** add up to exactly 5?',
      ],
      note: 'A handful is a bunch of coins. The order you drop them in doesn’t matter.',
      scene: {
        kind: 'story',
        headline: 'How many handfuls make exactly 5?',
        props: [
          { icon: 'coin', label: 'Coin jars', sub: '1, 2 and 5', tone: 'teal' },
          { icon: 'magnifier', label: 'Handfuls', sub: 'how many kinds?', tone: 'pink' },
          { icon: 'gift', label: 'Sticker', sub: 'costs exactly 5', tone: 'orange', badge: '5' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'grab', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'drop in', tone: 'faint', dashed: true },
        ],
        footer: 'This time: at each jar, close it or take one more coin.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Fill boxes, or ask a question?',
      tone: 'pink',
      body: [
        'The main way opens the jars one at a time and fills one row of boxes from 0 up to 5.',
        'This way starts from the **question**: how many handfuls make 5 from these jars? At the first jar you either [[orange|close it for good]] or [[green|take one more coin]] from it. Every answer goes in a notebook with a box for each jar and amount.',
      ],
      note: 'Same number of checks. The notebook is bigger, though: jars × amounts boxes instead of one row.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count handfuls of 5',
        cards: [
          {
            title: 'Jar by jar',
            lines: ['one row of boxes, 0 to 5', 'add the box one coin back', 'the main way'],
            value: 'O(A·C)',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Skip or take',
            lines: [
              'ask about 5, all jars open',
              'close a jar, or take a coin',
              'note every answer',
            ],
            value: 'O(A·C)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'A = the amount, C = kinds of coin. We follow skip or take.',
      },
    },
    {
      id: 'skip-or-take',
      label: 'Skip or take',
      title: 'Close the jar, or take a coin',
      tone: 'orange',
      body: [
        'A box answers: how many handfuls pay the [[teal|amount left]] (the column) using only the [[purple|jars still open]] (the row)? Row “2,5” means the 1-jar is closed.',
        'Each box = **skip** (close this jar: the box below) + **take** (one coin from it: same row, that many columns left).',
      ],
      note: 'Once a jar is closed it stays closed. That is why no handful gets counted twice.',
      scene: {
        ...board(after(0)),
        headline: 'Box = box below + box one coin left',
        frames: [
          {
            hint: 'Column 0: nothing left to pay — the handful is done, 1 way. Row none: no jars, 0 ways.',
            marks: [
              { r: 0, c: 0, r2: 3, tone: 'green', style: 'fill' },
              { r: 3, c: 1, c2: 5, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: '0 left', value: '1 way: done', tone: 'green' },
              { label: 'no jars', value: '0 ways', tone: 'red' },
              { label: 'overshoot', value: '0 ways', tone: 'red' },
            ],
          },
          {
            hint: 'The question: all jars, 5 left. Close the 1-jar (below), or take a 1 (one box left).',
            marks: [
              { r: 0, c: 0, r2: 3, tone: 'green', style: 'fill' },
              { r: 3, c: 1, c2: 5, tone: 'red', style: 'fill' },
              { r: 0, c: 5, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [1, 5], to: [0, 5], tone: 'orange', label: 'skip' },
              { from: [0, 4], to: [0, 5], tone: 'green', label: 'take a 1' },
            ],
            say: { text: 'handfuls = skip + take', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'close-the-1s',
      label: 'Close the 1-jar',
      title: 'First: close the 1-jar',
      tone: 'blue',
      body: [
        'The code always tries **skip** first. So the top question closes the 1-jar, then the 2-jar, and lands on “only 5s, 5 left”.',
        'Answers come back from the bottom up, and each one is [[green|written down]] before it is handed back.',
      ],
      note: 'An overshoot (a coin bigger than what is left) counts 0 and gets no box.',
      scene: {
        ...board(after(0)),
        headline: 'Handfuls with no 1-coins',
        frames: [
          {
            hint: 'All jars, 5 left → skip → 2s and 5s, 5 left → skip → only 5s, 5 left. Nothing written yet.',
            marks: [
              { r: 0, c: 5, tone: 'pink', style: 'ring' },
              { r: 1, c: 5, tone: 'pink', style: 'ring' },
              { r: 2, c: 5, tone: 'pink', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 5],
                [1, 5],
                [2, 5],
              ],
              tone: 'pink',
            },
          },
          {
            hint: 'Only 5s, 5 left: skip → none (0). Take a 5 → 0 left (1). Write 1.',
            values: after(1),
            marks: [{ r: 2, c: 5, tone: 'green', style: 'fill' }],
            arrows: [
              { from: [3, 5], to: [2, 5], tone: 'orange', label: 'skip' },
              { from: [2, 0], to: [2, 5], tone: 'green', label: '+ a 5' },
            ],
            board: [
              { label: 'skip', value: '0', tone: 'orange' },
              { label: 'take', value: '1', tone: 'green' },
              { label: 'write', value: '0 + 1 = 1' },
            ],
          },
          {
            hint: 'Back in 2s and 5s, 5 left: take a 2 → 3 left. That skips first: only 5s, 3 left.',
            marks: [
              { r: 1, c: 5, tone: 'pink', style: 'ring' },
              { r: 1, c: 3, tone: 'pink', style: 'ring' },
              { r: 2, c: 3, tone: 'pink', style: 'ring' },
            ],
            path: {
              cells: [
                [1, 5],
                [1, 3],
                [2, 3],
              ],
              tone: 'pink',
            },
          },
          {
            hint: 'Only 5s, 3 left: skip → none (0). A 5 overshoots (0). Write 0.',
            values: after(2),
            marks: [{ r: 2, c: 3, tone: 'green', style: 'fill' }],
            arrows: [{ from: [3, 3], to: [2, 3], tone: 'orange', label: 'skip' }],
            board: [
              { label: 'skip', value: '0', tone: 'orange' },
              { label: 'take', value: 'overshoot: 0', tone: 'red' },
              { label: 'write', value: '0 + 0 = 0' },
            ],
          },
          {
            hint: '2s and 5s, 3 left takes a 2 → 1 left. That skips: only 5s, 1 left → 0 + overshoot. 0.',
            values: after(3),
            marks: [{ r: 2, c: 1, tone: 'green', style: 'fill' }],
            arrows: [{ from: [3, 1], to: [2, 1], tone: 'orange', label: 'skip' }],
            board: [
              { label: 'skip', value: '0', tone: 'orange' },
              { label: 'take', value: 'overshoot: 0', tone: 'red' },
              { label: 'write', value: '0 + 0 = 0' },
            ],
          },
          {
            hint: '2s and 5s, 1 left: skip → 0. A 2 overshoots → 0. Write 0.',
            values: after(4),
            marks: [{ r: 1, c: 1, tone: 'green', style: 'fill' }],
            arrows: [{ from: [2, 1], to: [1, 1], tone: 'orange', label: 'skip' }],
            board: [
              { label: 'skip', value: '0', tone: 'orange' },
              { label: 'take', value: 'overshoot: 0', tone: 'red' },
              { label: 'write', value: '0 + 0 = 0' },
            ],
          },
          {
            hint: '2s and 5s, 3 left: skip → 0, take a 2 → box 1 (0). Write 0.',
            values: after(5),
            marks: [{ r: 1, c: 3, tone: 'green', style: 'fill' }],
            arrows: [
              { from: [2, 3], to: [1, 3], tone: 'orange', label: 'skip' },
              { from: [1, 1], to: [1, 3], tone: 'green', label: '+ a 2' },
            ],
            board: [
              { label: 'skip', value: '0', tone: 'orange' },
              { label: 'take', value: '0', tone: 'green' },
              { label: 'write', value: '0 + 0 = 0' },
            ],
          },
          {
            hint: '2s and 5s, 5 left: skip → 1, take a 2 → box 3 (0). Write 1: the lone 5-coin.',
            values: after(6),
            marks: [
              { r: 1, c: 5, tone: 'green', style: 'fill' },
              { r: 1, c: 5, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [2, 5], to: [1, 5], tone: 'orange', label: 'skip' },
              { from: [1, 3], to: [1, 5], tone: 'green', label: '+ a 2' },
            ],
            board: [
              { label: 'skip', value: '1', tone: 'orange' },
              { label: 'take', value: '0', tone: 'green' },
              { label: 'write', value: '1 + 0 = 1' },
            ],
            say: { text: 'no 1-coins: just one handful, a single 5', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'take-a-1',
      label: 'Take a 1',
      title: 'Then: take a 1, with 4 left',
      tone: 'green',
      body: [
        'Now the top question tries **take**: one 1-coin, so 4 is left with every jar still open. That question tries skip first too: 2s and 5s, 4 left.',
      ],
      note: '2s and 5s can pay 4 only one way: 2 + 2.',
      scene: {
        ...board(after(6)),
        headline: 'All jars, 4 left: close the 1-jar first',
        frames: [
          {
            hint: 'All jars, 5 left → take a 1 → all jars, 4 left → skip → 2s and 5s → skip → only 5s.',
            marks: [
              { r: 0, c: 4, tone: 'pink', style: 'ring' },
              { r: 1, c: 4, tone: 'pink', style: 'ring' },
              { r: 2, c: 4, tone: 'pink', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 5],
                [0, 4],
                [1, 4],
                [2, 4],
              ],
              tone: 'pink',
            },
          },
          {
            hint: 'Only 5s, 4 left: skip → 0, a 5 overshoots. Write 0.',
            values: after(7),
            marks: [{ r: 2, c: 4, tone: 'green', style: 'fill' }],
            arrows: [{ from: [3, 4], to: [2, 4], tone: 'orange', label: 'skip' }],
            board: [
              { label: 'skip', value: '0', tone: 'orange' },
              { label: 'take', value: 'overshoot: 0', tone: 'red' },
              { label: 'write', value: '0 + 0 = 0' },
            ],
          },
          {
            hint: '2s and 5s, 4 left takes a 2 → 2 left. That skips: only 5s, 2 left → 0 + overshoot. 0.',
            values: after(8),
            marks: [{ r: 2, c: 2, tone: 'green', style: 'fill' }],
            arrows: [{ from: [3, 2], to: [2, 2], tone: 'orange', label: 'skip' }],
            board: [
              { label: 'skip', value: '0', tone: 'orange' },
              { label: 'take', value: 'overshoot: 0', tone: 'red' },
              { label: 'write', value: '0 + 0 = 0' },
            ],
          },
          {
            hint: '2s and 5s, 2 left: skip → 0. Take a 2 → 0 left: done, 1 way. Write 1.',
            values: after(9),
            marks: [{ r: 1, c: 2, tone: 'green', style: 'fill' }],
            arrows: [
              { from: [2, 2], to: [1, 2], tone: 'orange', label: 'skip' },
              { from: [1, 0], to: [1, 2], tone: 'green', label: '+ a 2' },
            ],
            board: [
              { label: 'skip', value: '0', tone: 'orange' },
              { label: 'take', value: '1', tone: 'green' },
              { label: 'write', value: '0 + 1 = 1' },
            ],
          },
          {
            hint: '2s and 5s, 4 left: skip → 0, take a 2 → box 2 (1). Write 1: that is 2 + 2.',
            values: after(10),
            marks: [{ r: 1, c: 4, tone: 'green', style: 'fill' }],
            arrows: [
              { from: [2, 4], to: [1, 4], tone: 'orange', label: 'skip' },
              { from: [1, 2], to: [1, 4], tone: 'green', label: '+ a 2' },
            ],
            board: [
              { label: 'skip', value: '0', tone: 'orange' },
              { label: 'take', value: '1', tone: 'green' },
              { label: 'write', value: '0 + 1 = 1' },
            ],
          },
        ],
      },
    },
    {
      id: 'notebook',
      label: 'The notebook pays off',
      title: 'The top row reads the notebook',
      tone: 'purple',
      body: [
        'All jars, 4 left now takes more 1-coins: 3 left, then 2, then 1, then 0 (done). Each of 3, 2 and 1 left first asks **skip** — and lands on a box in row 2,5 that is [[purple|already written]]. One look, no new work.',
      ],
      note: 'Purple rings are notebook reads: three of them. 31 calls in all for this little sticker.',
      scene: {
        ...board(after(10)),
        headline: 'Purple ring = read from the notebook',
        frames: [
          {
            hint: 'All jars, 1 left: skip reads 2s and 5s, 1 left (0). Take a 1 → 0 left (1). Write 1.',
            values: after(11),
            marks: [
              { r: 0, c: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 1, tone: 'purple', style: 'ring' },
            ],
            arrows: [
              { from: [1, 1], to: [0, 1], tone: 'purple', label: 'read' },
              { from: [0, 0], to: [0, 1], tone: 'green', label: '+ a 1' },
            ],
            board: [
              { label: 'skip', value: '0 (read)', tone: 'purple' },
              { label: 'take', value: '1', tone: 'green' },
              { label: 'write', value: '0 + 1 = 1' },
            ],
          },
          {
            hint: 'All jars, 2 left: skip reads 2s and 5s, 2 left (1). Take a 1 → box 1 (1). Write 2.',
            values: after(12),
            marks: [
              { r: 0, c: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 2, tone: 'purple', style: 'ring' },
            ],
            arrows: [
              { from: [1, 2], to: [0, 2], tone: 'purple', label: 'read' },
              { from: [0, 1], to: [0, 2], tone: 'green', label: '+ a 1' },
            ],
            board: [
              { label: 'skip', value: '1 (read)', tone: 'purple' },
              { label: 'take', value: '1', tone: 'green' },
              { label: 'write', value: '1 + 1 = 2' },
            ],
          },
          {
            hint: 'All jars, 3 left: skip reads 2s and 5s, 3 left (0). Take a 1 → box 2 (2). Write 2.',
            values: after(13),
            marks: [
              { r: 0, c: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'purple', style: 'ring' },
            ],
            arrows: [
              { from: [1, 3], to: [0, 3], tone: 'purple', label: 'read' },
              { from: [0, 2], to: [0, 3], tone: 'green', label: '+ a 1' },
            ],
            board: [
              { label: 'skip', value: '0 (read)', tone: 'purple' },
              { label: 'take', value: '2', tone: 'green' },
              { label: 'write', value: '0 + 2 = 2' },
            ],
          },
          {
            hint: 'All jars, 4 left: skip → 1, worked out a moment ago. Take a 1 → box 3 (2). Write 3.',
            values: after(14),
            marks: [{ r: 0, c: 4, tone: 'green', style: 'fill' }],
            arrows: [
              { from: [1, 4], to: [0, 4], tone: 'orange', label: 'skip' },
              { from: [0, 3], to: [0, 4], tone: 'green', label: '+ a 1' },
            ],
            board: [
              { label: 'skip', value: '1', tone: 'orange' },
              { label: 'take', value: '2', tone: 'green' },
              { label: 'write', value: '1 + 2 = 3' },
            ],
          },
          {
            hint: 'Back at the top, all jars, 5 left: skip gave 1, take a 1 gave 3. Write 4!',
            values: after(15),
            marks: [
              { r: 0, c: 5, tone: 'pink', style: 'fill' },
              { r: 0, c: 5, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [1, 5], to: [0, 5], tone: 'orange', label: 'skip' },
              { from: [0, 4], to: [0, 5], tone: 'green', label: '+ a 1' },
            ],
            board: [
              { label: 'skip', value: '1', tone: 'orange' },
              { label: 'take', value: '3', tone: 'green' },
              { label: 'write', value: '1 + 3 = 4' },
            ],
            say: { text: '4 different handfuls make 5', tone: 'pink' },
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
        'The top-right box says [[pink|4]]. Its **skip** part (1) is the handful with no 1-coins: **5**. Its **take** part (3) is a 1-coin on top of every handful of 4: 2 + 2, 2 + 1 + 1 and 1 + 1 + 1 + 1.',
      ],
      note: 'Answer: 4 handfuls — 5 · 2+2+1 · 2+1+1+1 · 1+1+1+1+1.',
      scene: {
        ...board(after(15)),
        headline: 'All jars, 5 left: 1 + 3 = 4',
        frames: [
          {
            hint: 'Skip the 1s → 1 handful (a 5). Take a 1 → 3 handfuls of 4, plus that 1.',
            marks: [
              { r: 0, c: 5, tone: 'pink', style: 'fill' },
              { r: 0, c: 5, tone: 'pink', style: 'ring' },
              { r: 1, c: 5, tone: 'orange', style: 'ring' },
              { r: 0, c: 4, tone: 'green', style: 'ring' },
            ],
            arrows: [
              { from: [1, 5], to: [0, 5], tone: 'orange', label: 'no 1s' },
              { from: [0, 4], to: [0, 5], tone: 'green', label: '+ a 1' },
            ],
            board: [
              { label: 'answer', value: '4', tone: 'pink' },
              { label: 'no 1s', value: '5', tone: 'orange' },
              { label: 'with a 1', value: '3 handfuls', tone: 'green' },
            ],
            say: { text: '5  ·  2+2+1  ·  2+1+1+1  ·  1+1+1+1+1', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'why-once',
      label: 'Why each counts once',
      title: 'Why a closed jar stays closed',
      tone: 'purple',
      body: [
        'Closing a jar for good means every handful is picked in one fixed order: its [[blue|1s]], then its [[orange|2s]], then its [[purple|5s]]. So 2 + 2 + 1 is found exactly once.',
        'If every box tried **any coin next**, 2 + 1 and 1 + 2 would both count, and 5 would give [[red|9]] — orders, not handfuls.',
      ],
      note: 'The row number (which jar we are on) is what keeps the count honest.',
      scene: {
        kind: 'cards',
        headline: 'Remember the jar, or forget it?',
        cards: [
          {
            title: 'Skip or take',
            lines: ['closed jars stay closed', '1s, then 2s, then 5s', 'counts handfuls'],
            value: '4 ✓',
            tone: 'green',
            icon: 'coin',
            wins: true,
          },
          {
            title: 'Any coin next',
            lines: ['every coin, every time', '2+1 and 1+2 both count', 'counts orders'],
            value: '9 ✗',
            tone: 'red',
            icon: 'cards',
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
        'After three quick edge cases, count(index, remaining) is one box of the notebook: index is the jar we are on, remaining is the column. The memo map is the notebook.',
      ],
      note: 'count(index+1, …) closes the jar; count(index, … − coin) takes one more coin.',
      scene: {
        kind: 'code',
        code: 'func makeChange(n int, coins []int) int64 {\n\tif n < 0 {\n\t\treturn 0\n\t}\n\tif n == 0 {\n\t\treturn 1\n\t}\n\tif len(coins) == 0 {\n\t\treturn 0\n\t}\n\tmemo := make(map[[2]int]int64)\n\tvar count func(index, remaining int) int64\n\tcount = func(index, remaining int) int64 {\n\t\tif remaining == 0 {\n\t\t\treturn 1\n\t\t}\n\t\tif remaining < 0 || index == len(coins) {\n\t\t\treturn 0\n\t\t}\n\t\tkey := [2]int{index, remaining}\n\t\tif cached, ok := memo[key]; ok {\n\t\t\treturn cached\n\t\t}\n\t\tmemo[key] = count(index+1, remaining) + count(index, remaining-coins[index])\n\t\treturn memo[key]\n\t}\n\treturn count(0, n)\n}\n',
        notes: [
          {
            match: 'if n < 0',
            note: 'a negative amount: no handful works',
            tone: 'red',
            role: 'guard',
            why: 'A negative total cannot be paid with coins, so the answer is 0 before any notebook is made.',
          },
          {
            match: 'return 0',
            note: 'no handful pays a negative amount',
            tone: 'red',
            role: 'result',
            why: 'Coins only add up, so a negative amount has 0 ways; answering here means the notebook is never built for it.',
          },
          {
            match: 'if n == 0',
            note: 'amount 0: just the empty handful',
            tone: 'green',
            role: 'guard',
            why: 'Paying nothing has exactly one way — take no coins — so the answer is 1.',
          },
          {
            match: 'return 1',
            note: 'one way: the empty handful',
            tone: 'green',
            role: 'result',
            why: 'Amount 0 is paid by taking no coins — exactly 1 way — so the caller gets 1 without any jar being looked at.',
          },
          {
            match: 'if len(coins) == 0',
            note: 'no jars at all: nothing works',
            tone: 'red',
            role: 'guard',
            why: 'A positive amount with no coins can never be reached, so 0 ways.',
          },
          {
            match: 'return 0',
            note: 'no jars, no ways',
            tone: 'red',
            role: 'result',
            why: 'With no coins a positive amount can never be reached, so there are 0 handfuls and the helper is never called.',
          },
          {
            match: 'memo := make(map[[2]int]int64)',
            note: 'the notebook: (jar, amount left) → ways',
            tone: 'purple',
            role: 'setup',
            why: 'The jar index is part of the key: that is what stops 1+2 and 2+1 counting twice — handfuls, not orders (9 vs 4).',
          },
          {
            match: 'var count func(index, remaining int) int64',
            note: 'name the helper first',
            tone: 'purple',
            role: 'setup',
            why: 'Go needs the name declared before the closure can call itself.',
          },
          {
            match: 'count = func(index, remaining int) int64',
            note: 'ways using jars index.. for remaining',
            tone: 'purple',
            role: 'recurse',
            why: 'A closure sees coins and memo directly, so each call only passes the two numbers that change.',
          },
          {
            match: 'if remaining == 0',
            note: 'column 0: paid exactly, 1 way',
            tone: 'green',
            role: 'guard',
            why: 'Landing exactly on 0 means the coins taken so far make one complete handful.',
          },
          {
            match: 'return 1',
            note: 'paid exactly: one handful',
            tone: 'green',
            role: 'result',
            why: 'Reaching 0 left means the coins taken make one full handful — (5s, 5) takes a 5 and lands here — so this path counts 1.',
          },
          {
            match: 'if remaining < 0 || index == len(coins)',
            note: 'overshoot, or row none: 0 ways',
            tone: 'red',
            role: 'guard',
            why: 'Taking a coin past 0, or running out of jars before 0, is a dead end worth nothing.',
          },
          {
            match: 'return 0',
            note: 'dead end: 0 handfuls',
            tone: 'red',
            role: 'result',
            why: '(5s, 3) either takes a 5 and lands on −2 or skips to no jars: neither pays 3, so this path adds 0 to the count.',
          },
          {
            match: 'key := [2]int{index, remaining}',
            note: 'the box’s name: row, column',
            tone: 'purple',
            role: 'setup',
            why: 'Jar row and amount column together pick one box of the table.',
          },
          {
            match: 'if cached, ok := memo[key]',
            note: 'written already? read it',
            tone: 'purple',
            role: 'lookup',
            why: 'Boxes like (2s5s, 3) are asked from (all, 3) a second time; the read saves re-exploring that branch.',
          },
          {
            match: 'return cached',
            note: 'hand back the written ways',
            tone: 'purple',
            role: 'result',
            why: 'A hit returns at once: (all, 3) skipping to (2s5s, 3) reads 0 instead of trying the 2s and 5s again.',
          },
          {
            match: 'memo[key] = count(index+1, remaining) + count(index, remaining-coins[index])',
            note: 'skip (box below) + take (one coin left)',
            tone: 'orange',
            role: 'store',
            why: 'Every handful either never uses this jar or uses it at least once more; the two sets never overlap, so their counts add.',
          },
          {
            match: 'return memo[key]',
            note: 'hand the saved ways back up',
            tone: 'orange',
            role: 'result',
            why: 'Each box hands its count to the box that asked; (all, 5) returns 1 + 3 = 4 to the top, already saved for any later ask.',
          },
          {
            match: 'return count(0, n)',
            note: 'the top question: all jars, n left',
            tone: 'pink',
            role: 'result',
            why: 'Box (all, 5) holds the answer — [[pink|4]] handfuls — and top-down fills only 15 boxes to get it.',
          },
        ],
        cost: {
          time: 'each (jar, amount) box is worked out once → O(A·C)',
          space: 'a notebook box per jar and amount → O(A·C)',
        },
      },
    },
  ],
};

export default spec;
