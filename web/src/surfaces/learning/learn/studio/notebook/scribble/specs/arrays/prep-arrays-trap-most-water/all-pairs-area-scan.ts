import type { ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: height = [3, 8, 6, 9, 4, 7, 2] → 28 (boards 1 and 5: width 4 × height 7).
 * Every pair left < right, area = (right − left) × min(h[left], h[right]):
 *   left 0: 3 6 9 12 15 12 (best 3 → 6 → 9 → 12 → 15)
 *   left 1: 6 16 12 28 10 (best 16, then 28)
 *   left 2: 6 8 18 8 · left 3: 4 14 6 · left 4: 4 4 · left 5: 2
 *   21 pools measured, best = 28.
 */

const boards = [3, 8, 6, 9, 4, 7, 2];
const _ = '';

/* Rows = left wall 0..5, columns = right wall 1..6; blank where right ≤ left. */
const table: SpecCell[][] = [
  [3, 6, 9, 12, 15, 12],
  [_, 6, 16, 12, 28, 10],
  [_, _, 6, 8, 18, 8],
  [_, _, _, 4, 14, 6],
  [_, _, _, _, 4, 4],
  [_, _, _, _, _, 2],
];
const blankRow: SpecCell[] = [_, _, _, _, _, _];
const upTo = (rows: number) => table.map((row, r) => (r < rows ? row : blankRow));

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-trap-most-water',
  solution: {
    approachId: 'all-pairs-area-scan',
    label: 'All-pairs area scan',
    file: 'variants/all-pairs-area-scan.go',
  },
  title: 'Trap Most Water by trying every pair',
  kicker: 'Seven boards, 21 possible pools, and a tape measure for every single one',
  steps: [
    {
      id: 'story',
      label: 'The beach pool',
      title: 'Build the biggest pool',
      tone: 'teal',
      body: [
        'Seven wooden boards stand in a row on the beach, with heights 3, 8, 6, 9, 4, 7, 2. Pick **two** of them to be the walls of a paddling pool.',
        'Water fills up to the top of the [[blue|shorter wall]] — any higher and it spills. Which two walls hold the [[pink|most water]]?',
      ],
      note: 'The boards in between don’t get in the way: only the two walls matter.',
      scene: {
        kind: 'story',
        headline: 'Which two boards hold the most water?',
        props: [
          { icon: 'chart', label: 'Seven boards', sub: '3 8 6 9 4 7 2', tone: 'orange' },
          { icon: 'water', label: 'Pick two walls', sub: 'water in between', tone: 'blue' },
          { icon: 'trophy', label: 'Most water', sub: 'which pair?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: measure every possible pool, one by one.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Walk inward, or try every pair?',
      tone: 'pink',
      body: [
        'The main way starts with the widest pool and keeps moving the **shorter wall** inward — it needs a clever reason why that never skips the best pool.',
        'This way needs no clever reason at all: [[green|measure every pair]] of boards and keep the biggest. It is easy to trust, but 7 boards already make 21 pools, and the count grows like n × n.',
      ],
      note: 'Same boards, same answer — far more measuring.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the best pool',
        cards: [
          {
            title: 'Walk inward',
            lines: ['start at both ends', 'move the shorter wall in', 'at most n − 1 pools'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'water',
          },
          {
            title: 'Every pair',
            lines: [
              'each board as the left wall',
              'with each board to its right',
              'measure, keep the best',
            ],
            value: 'O(n²)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow every pair: all 21 pools.',
      },
    },
    {
      id: 'formula',
      label: 'Width × height',
      title: 'Water = width × shorter wall',
      tone: 'blue',
      body: [
        'Every pool is measured the same way: its [[teal|width]] (how many steps apart the walls are) times its height — and the height is the [[blue|shorter wall]].',
        'The code starts with the left wall’s height, then swaps in the right wall’s if that one is shorter.',
      ],
      note: 'area = (right − left) × the shorter of height[left] and height[right]',
      scene: {
        kind: 'array',
        headline: 'Wide but short, or tall but narrow?',
        display: 'bars',
        rows: [{ values: boards }],
        frames: [
          {
            hint: 'Boards 0 and 6: 6 steps wide, but the shorter wall is only 2. Water: 6 × 2 = 12.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 6, tone: 'teal', style: 'fill', level: 2 },
              { from: 6, tone: 'blue', style: 'ring' },
            ],
            board: [{ label: 'water', value: '6 × 2 = 12', tone: 'teal' }],
          },
          {
            hint: 'Boards 1 and 3: walls 8 and 9, but only 2 steps apart. Water: 2 × 8 = 16.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 3, tone: 'teal', style: 'fill', level: 8 },
              { from: 1, tone: 'blue', style: 'ring' },
            ],
            board: [{ label: 'water', value: '2 × 8 = 16', tone: 'teal' }],
          },
        ],
      },
    },
    {
      id: 'left-0',
      label: 'Left wall 0',
      title: 'Board 0 tries every partner',
      tone: 'green',
      body: [
        'Fix the [[blue|left]] wall on board 0 (height 3). The [[orange|right]] wall then visits every board after it, one by one, and each pool is measured.',
        'The record [[pink|best]] only changes when a pool beats it.',
      ],
      note: 'With a 3 as one wall, the water can never rise above 3.',
      scene: {
        kind: 'array',
        headline: 'left = 0, right walks to the end',
        display: 'bars',
        rows: [{ values: boards }],
        frames: [
          {
            hint: 'right = 1: 1 step × shorter wall 3 = 3. First pool, so best = 3.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 1, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 1, tone: 'teal', style: 'fill', level: 3 }],
            board: [
              { label: 'water', value: '1 × 3 = 3', tone: 'teal' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'right = 2: 2 × 3 = 6. New best.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 2, tone: 'teal', style: 'fill', level: 3 }],
            board: [
              { label: 'water', value: '2 × 3 = 6', tone: 'teal' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'right = 3: 3 × 3 = 9. New best.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 3, tone: 'teal', style: 'fill', level: 3 }],
            board: [
              { label: 'water', value: '3 × 3 = 9', tone: 'teal' },
              { label: 'best', value: '9', tone: 'pink' },
            ],
          },
          {
            hint: 'right = 4: 4 × 3 = 12. New best.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'teal', style: 'fill', level: 3 }],
            board: [
              { label: 'water', value: '4 × 3 = 12', tone: 'teal' },
              { label: 'best', value: '12', tone: 'pink' },
            ],
          },
          {
            hint: 'right = 5: 5 × 3 = 15. New best.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 5, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 5, tone: 'teal', style: 'fill', level: 3 }],
            board: [
              { label: 'water', value: '5 × 3 = 15', tone: 'teal' },
              { label: 'best', value: '15', tone: 'pink' },
            ],
          },
          {
            hint: 'right = 6: the 2 is shorter, so 6 × 2 = 12. Not better — best stays 15.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 6, tone: 'teal', style: 'fill', level: 2 },
              { from: 6, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'water', value: '6 × 2 = 12', tone: 'teal' },
              { label: 'best', value: '15', tone: 'pink' },
            ],
            say: { text: 'board 0 has tried all 6 partners', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'left-1',
      label: 'Left wall 1',
      title: 'Board 1 tries every partner',
      tone: 'orange',
      body: [
        'Now the [[blue|left]] wall moves to board 1 (height 8), and the right wall starts again just after it, at board 2.',
        'Board 0 is not paired again: the pool 0–1 was already measured from board 0’s side.',
      ],
      note: 'Each pair is measured exactly once, always with left < right.',
      scene: {
        kind: 'array',
        headline: 'left = 1, right walks to the end',
        display: 'bars',
        rows: [{ values: boards }],
        frames: [
          {
            hint: 'right = 2: the 6 is shorter, 1 × 6 = 6. best stays 15.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 2, tone: 'teal', style: 'fill', level: 6 },
              { from: 0, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'water', value: '1 × 6 = 6', tone: 'teal' },
              { label: 'best', value: '15', tone: 'pink' },
            ],
          },
          {
            hint: 'right = 3: 8 is the shorter wall, 2 × 8 = 16. New best.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 3, tone: 'teal', style: 'fill', level: 8 },
              { from: 0, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'water', value: '2 × 8 = 16', tone: 'teal' },
              { label: 'best', value: '16', tone: 'pink' },
            ],
          },
          {
            hint: 'right = 4: the 4 is shorter, 3 × 4 = 12. best stays 16.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 4, tone: 'teal', style: 'fill', level: 4 },
              { from: 0, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'water', value: '3 × 4 = 12', tone: 'teal' },
              { label: 'best', value: '16', tone: 'pink' },
            ],
          },
          {
            hint: 'right = 5: the 7 is shorter, 4 × 7 = 28. New best!',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 5, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 5, tone: 'pink', style: 'fill', level: 7 },
              { from: 0, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'water', value: '4 × 7 = 28', tone: 'teal' },
              { label: 'best', value: '28', tone: 'pink' },
            ],
            say: { text: '28 — the record nothing will beat', tone: 'pink' },
          },
          {
            hint: 'right = 6: the 2 is shorter, 5 × 2 = 10. best stays 28.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 6, tone: 'teal', style: 'fill', level: 2 },
              { from: 0, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'water', value: '5 × 2 = 10', tone: 'teal' },
              { label: 'best', value: '28', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'table',
      label: 'All 21 pools',
      title: 'A table of every pool',
      tone: 'purple',
      body: [
        'Write every pool in a table: a row for each [[blue|left]] wall, a column for each [[orange|right]] wall. Only right > left counts, so the table is a triangle.',
        'The scan fills it row by row. Rows 0 and 1 are the walks you just watched.',
      ],
      note: 'Board 6 never gets a row: nothing stands to its right, so its inner loop does nothing.',
      scene: {
        kind: 'grid',
        headline: 'Rows: left wall · columns: right wall',
        rowLabels: ['l=0', 'l=1', 'l=2', 'l=3', 'l=4', 'l=5'],
        colLabels: ['r=1', 'r=2', 'r=3', 'r=4', 'r=5', 'r=6'],
        cells: upTo(2),
        frames: [
          {
            hint: 'Rows 0 and 1: 11 pools so far. The best is 28, at left 1, right 5.',
            marks: [{ r: 1, c: 4, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'pools', value: '11', tone: 'purple' },
              { label: 'best', value: '28', tone: 'pink' },
            ],
          },
          {
            hint: 'left = 2 (height 6): 6, 8, 18, 8. None beats 28.',
            values: upTo(3),
            marks: [
              { r: 2, c: 2, c2: 5, tone: 'purple', style: 'fill' },
              { r: 1, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'pools', value: '15', tone: 'purple' },
              { label: 'best', value: '28', tone: 'pink' },
            ],
          },
          {
            hint: 'left = 3 (height 9, the tallest!): 4, 14, 6. Still nothing beats 28.',
            values: upTo(4),
            marks: [
              { r: 3, c: 3, c2: 5, tone: 'purple', style: 'fill' },
              { r: 1, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'pools', value: '18', tone: 'purple' },
              { label: 'best', value: '28', tone: 'pink' },
            ],
          },
          {
            hint: 'left = 4 (height 4): 4, 4.',
            values: upTo(5),
            marks: [
              { r: 4, c: 4, c2: 5, tone: 'purple', style: 'fill' },
              { r: 1, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'pools', value: '20', tone: 'purple' },
              { label: 'best', value: '28', tone: 'pink' },
            ],
          },
          {
            hint: 'left = 5 (height 7): one pool with the 2, 1 × 2 = 2. All 21 measured — best is 28.',
            values: upTo(6),
            marks: [
              { r: 5, c: 5, tone: 'purple', style: 'fill' },
              { r: 1, c: 4, tone: 'pink', style: 'fill' },
              { r: 1, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'pools', value: '21', tone: 'purple' },
              { label: 'best', value: '28', tone: 'pink' },
            ],
            say: { text: 'every pool measured: return 28', tone: 'pink' },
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
        'The best pool uses the boards of height [[pink|8 and 7]], four steps apart: 4 × 7 = **28** — the same as the main way.',
        'This way measured all 21 pools to be sure. The walk inward measured just 6.',
      ],
      note: 'Answer: 28.',
      scene: {
        kind: 'array',
        headline: 'Walls 8 and 7, four steps apart',
        display: 'bars',
        rows: [{ values: boards }],
        frames: [
          {
            hint: 'Boards 1 and 5: width 4 × shorter wall 7 = 28.',
            marks: [{ from: 1, to: 5, tone: 'pink', style: 'fill', level: 7 }],
            board: [
              { label: 'water', value: '4 × 7 = 28', tone: 'teal' },
              { label: 'pools tried', value: '21', tone: 'purple' },
              { label: 'answer', value: '28', tone: 'pink' },
            ],
            say: { text: 'the most water ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Pools pile up',
      title: 'Pairs grow like n × n',
      tone: 'red',
      body: [
        'With n boards there are n × (n − 1) ÷ 2 pairs. Double the boards and the pools to measure roughly **quadruple**.',
      ],
      note: 'Fine for a handful of boards; hopeless for a million.',
      scene: {
        kind: 'growth',
        headline: 'Pools the every-pair scan measures',
        rows: [
          { left: '7 boards', right: '21 pools' },
          { left: '1,000 boards', right: '~500,000 pools' },
          { left: '1 million', right: '~500 billion pools' },
        ],
        mood: 'dizzy',
        footer: 'Walking inward: at most 6, 999 or 999,999 pools.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Two loops: the outer one picks the left wall, the inner one every right wall after it. Each turn measures one pool and keeps the record.',
      ],
      note: 'No pointer reasoning at all — just the area formula, 21 times.',
      scene: {
        kind: 'code',
        code: 'func trapMostWater(height []int) int {\n\tbest := 0\n\tfor left := 0; left < len(height); left++ {\n\t\tfor right := left + 1; right < len(height); right++ {\n\t\t\twall := height[left]\n\t\t\tif height[right] < wall {\n\t\t\t\twall = height[right]\n\t\t\t}\n\t\t\tarea := (right - left) * wall\n\t\t\tif area > best {\n\t\t\t\tbest = area\n\t\t\t}\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'best := 0',
            note: 'no pool measured yet',
            tone: 'pink',
            role: 'setup',
            why: 'Any real pool holds 0 or more water, so 0 is a safe record to start beating.',
          },
          {
            match: 'left := 0; left < len(height)',
            note: 'each board as the left wall',
            tone: 'blue',
            role: 'loop',
            why: 'No clever reasoning needed: every board gets a turn as the left wall.',
          },
          {
            match: 'right := left + 1; right < len(height)',
            note: 'every board to its right',
            tone: 'orange',
            role: 'loop',
            why: 'Starting just after left measures each pair once — 21 pools for 7 boards, against 6 for the walk inward.',
          },
          {
            match: 'wall := height[left]',
            note: 'height: start with the left wall…',
            tone: 'blue',
            role: 'setup',
            why: 'Water stops at the shorter wall, so start with one wall and swap in the other if it is lower.',
          },
          {
            match: 'if height[right] < wall',
            note: '…the right one is shorter? use it',
            tone: 'orange',
            role: 'compare',
            why: 'Any higher than the shorter wall and the water would spill over it.',
          },
          {
            match: 'wall = height[right]',
            note: 'the shorter wall sets the height',
            tone: 'orange',
            role: 'update',
            why: 'For boards 1 (8) and 5 (7), the 7 is shorter, so the water stands 7 high.',
          },
          {
            match: 'area := (right - left) * wall',
            note: 'width × shorter wall',
            tone: 'teal',
            role: 'update',
            why: 'Boards 1 and 5 are 4 steps apart, so that pool holds 4 × 7 = 28.',
          },
          {
            match: 'if area > best',
            note: 'more water than the record?',
            tone: 'pink',
            role: 'compare',
            why: 'Only a bigger pool replaces the record, so best only ever grows.',
          },
          {
            match: 'best = area',
            note: 'new record pool',
            tone: 'pink',
            role: 'update',
            why: 'Row 1 lifts the record from 15 to 16, then to 28.',
          },
          {
            match: 'return best',
            note: 'the most water of every pool',
            tone: 'pink',
            role: 'result',
            why: 'Every pair was measured, so 28 is certainly the biggest pool.',
          },
        ],
        cost: {
          time: 'every pair of boards → O(n²)',
          space: 'just left, right and best → O(1)',
        },
      },
    },
  ],
};

export default spec;
