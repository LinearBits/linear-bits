import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums [1, 2, 3] → 6 orders, in the order this method builds them:
 *   [3 2 1] [2 3 1] [2 1 3] [3 1 2] [1 3 2] [1 2 3].
 * Instrumented trace of variants/iterative-insertion-build.go (friends arrive one by one,
 * each newcomer goes into every gap of every line from the round before):
 *   start: [ [] ]
 *   value 1: [] gap 0 → [1]
 *   value 2: [1] gap 0 → [2 1], gap 1 → [1 2]
 *   value 3: [2 1] gap 0 → [3 2 1], gap 1 → [2 3 1], gap 2 → [2 1 3]
 *            [1 2] gap 0 → [3 1 2], gap 1 → [1 3 2], gap 2 → [1 2 3]
 */

type Links = NonNullable<ArrayFrame['links']>;
const copied = (...pairs: [number, number][]): Links =>
  pairs.map(([from, to]) => ({ from: [0, from], to: [1, to], tone: 'blue' }));
const pos = (at: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 1, at, label: 'pos', tone: 'orange' },
];
const lands = (at: number): NonNullable<ArrayFrame['marks']> => [
  { row: 1, from: at, tone: 'orange', style: 'ring' },
];
const next = (...items: string[]) => ({ label: 'next', items });

const leaves = ['321', '231', '213', '312', '132', '123'];

const spec: ScribbleSpec = {
  itemId: 'imp-41-permutations',
  solution: {
    approachId: 'iterative-insertion-build',
    label: 'Iterative insertion build',
    file: 'variants/iterative-insertion-build.go',
  },
  title: 'Permutations by squeezing in',
  kicker: 'Friends arrive one at a time, and each newcomer tries every gap in the line',
  steps: [
    {
      id: 'story',
      label: 'The photo bench',
      title: 'Every way to line up',
      tone: 'teal',
      body: [
        'Three friends wear shirts with the numbers [[blue|1]], [[pink|2]] and [[orange|3]]. They sit on a bench with three seats for a photo.',
        'They want a photo of **every** different order: 1 2 3, then 1 3 2, and so on. How do we list every order, each one exactly once?',
      ],
      note: 'An order like this is called a **permutation**. The numbers are all different.',
      scene: {
        kind: 'story',
        headline: 'List every seating order',
        props: [
          { icon: 'person', label: 'Friend 1', tone: 'blue', badge: '1' },
          { icon: 'person', label: 'Friend 2', tone: 'pink', badge: '2' },
          { icon: 'person', label: 'Friend 3', tone: 'orange', badge: '3' },
          { icon: 'camera', label: 'Photo', sub: 'one per order', tone: 'teal' },
        ],
        arrows: [{ from: 2, to: 3, tone: 'faint', dashed: true }],
        footer: 'This time the friends arrive one at a time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Swap seats, or squeeze in?',
      tone: 'pink',
      body: [
        'The main way keeps **one** bench: swap a friend into a seat, fill the other seats, then swap back.',
        'This way is different: the friends arrive [[green|one at a time]], and each newcomer squeezes into [[orange|every gap]] of every line made so far. No swapping back and no calls inside calls, but a whole round of lines is kept in memory.',
      ],
      note: 'Same six photos either way. Here we follow the newcomers.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to make every order',
        cards: [
          {
            title: 'Swap, go, undo',
            lines: ['one bench, swap a friend in', 'fill the other seats', 'swap back afterwards'],
            value: 'O(n·n!)',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Insertion build',
            lines: [
              'friends arrive one by one',
              'newcomer tries every gap',
              'keeps a whole round of lines',
            ],
            value: 'O(n·n!)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Same speed: both must write all n! orders.',
      },
    },
    {
      id: 'every-gap',
      label: 'Every gap',
      title: 'Each newcomer tries every gap',
      tone: 'orange',
      body: [
        'Start with an **empty** line. Friend 1 arrives: there is one place to stand. Friend 2 arrives: [[orange|in front of]] 1 or [[orange|behind]] 1.',
        'Friend 3 squeezes into each of the **3 gaps** of each of those two lines. A line of k friends always has k + 1 gaps.',
      ],
      note: 'The rounds grow 1 → 2 → 6 lines: that is 1, then 1 × 2, then 1 × 2 × 3.',
      scene: {
        kind: 'graph',
        headline: 'One round per newcomer',
        nodes: [
          { id: 'r', x: 50, y: 0 },
          { id: '1', x: 50, y: 30 },
          { id: '21', x: 25, y: 62 },
          { id: '12', x: 75, y: 62 },
          { id: '321', x: 6, y: 96 },
          { id: '231', x: 23, y: 96 },
          { id: '213', x: 40, y: 96 },
          { id: '312', x: 60, y: 96 },
          { id: '132', x: 77, y: 96 },
          { id: '123', x: 94, y: 96 },
        ],
        edges: [
          { from: 'r', to: '1' },
          { from: '1', to: '21' },
          { from: '1', to: '12' },
          { from: '21', to: '321' },
          { from: '21', to: '231' },
          { from: '21', to: '213' },
          { from: '12', to: '312' },
          { from: '12', to: '132' },
          { from: '12', to: '123' },
        ],
        frames: [
          {
            hint: 'Before anyone arrives there is one line, and it is empty.',
            hide: ['1', '21', '12', ...leaves],
            labels: { r: '[ ]' },
            nodes: { r: 'current' },
            strip: { label: 'lines', items: ['[ ]'] },
          },
          {
            hint: 'Friend 1 arrives. An empty line has just one gap, so the only line is 1.',
            hide: ['21', '12', ...leaves],
            labels: { r: '[ ]' },
            nodes: { r: 'visited', '1': 'current' },
            edges: [{ from: 'r', to: '1', tone: 'green' }],
            strip: { label: 'lines', items: ['1'] },
          },
          {
            hint: 'Friend 2 arrives: in front of 1 gives 21, behind 1 gives 12.',
            hide: leaves,
            labels: { r: '[ ]' },
            nodes: { r: 'visited', '1': 'visited', '21': 'current', '12': 'current' },
            edges: [
              { from: '1', to: '21', tone: 'green' },
              { from: '1', to: '12', tone: 'green' },
            ],
            strip: { label: 'lines', items: ['21', '12'] },
          },
          {
            hint: 'Friend 3 goes into the 3 gaps of 21: 321, 231, 213.',
            hide: ['312', '132', '123'],
            labels: { r: '[ ]' },
            nodes: {
              r: 'visited',
              '1': 'visited',
              '21': 'current',
              '12': 'visited',
              '321': 'done',
              '231': 'done',
              '213': 'done',
            },
            edges: [
              { from: '21', to: '321', tone: 'green' },
              { from: '21', to: '231', tone: 'green' },
              { from: '21', to: '213', tone: 'green' },
            ],
            strip: next('321', '231', '213'),
          },
          {
            hint: 'Then into the 3 gaps of 12: 312, 132, 123. Six lines, and none repeats.',
            labels: { r: '[ ]' },
            nodes: {
              r: 'visited',
              '1': 'visited',
              '21': 'visited',
              '12': 'current',
              '321': 'done',
              '231': 'done',
              '213': 'done',
              '312': 'done',
              '132': 'done',
              '123': 'done',
            },
            edges: [
              { from: '12', to: '312', tone: 'green' },
              { from: '12', to: '132', tone: 'green' },
              { from: '12', to: '123', tone: 'green' },
            ],
            strip: { label: 'lines', items: leaves },
            say: { text: '1 × 2 × 3 = 6 lines', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'round-2',
      label: 'Round 2',
      title: 'Round 2: friend 2 squeezes in',
      tone: 'blue',
      body: [
        'After round 1 the list holds one line: 1. Friend 2 is the newcomer. Each new line is a **brand-new** row, one box longer than the old line.',
        '[[orange|pos]] is the gap the newcomer takes. The [[blue|blue]] arrows show old friends being copied across.',
      ],
      scene: {
        kind: 'array',
        headline: 'Old line 1, newcomer 2',
        rows: [
          { label: 'old', values: [1] },
          { label: 'new', values: ['', ''] },
        ],
        frames: [
          {
            hint: 'The only old line is 1. Its gaps: in front (pos 0) and behind (pos 1).',
            strip: next(),
            board: [{ label: 'newcomer', value: '2', tone: 'orange' }],
          },
          {
            hint: 'pos 0: friend 2 takes box 0, and friend 1 is copied one box to the right.',
            values: [[1], [2, 1]],
            pointers: pos(0),
            marks: lands(0),
            links: copied([0, 1]),
            strip: next('21'),
            board: [{ label: 'newcomer', value: '2', tone: 'orange' }],
          },
          {
            hint: 'pos 1: friend 1 is copied first, then friend 2 stands behind. Round 2 is done.',
            values: [[1], [1, 2]],
            fresh: true,
            pointers: pos(1),
            marks: lands(1),
            links: copied([0, 0]),
            strip: next('21', '12'),
            board: [{ label: 'newcomer', value: '2', tone: 'orange' }],
            say: { text: 'the new lines replace the old: 21, 12', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'box-by-box',
      label: 'Box by box',
      title: 'One squeeze, box by box',
      tone: 'purple',
      body: [
        'Round 3 starts with the old line 2 1. Watch friend 3 go into gap 1, the gap between 2 and 1.',
        'Three moves: copy the friends [[blue|before the gap]], put the [[orange|newcomer]] in the gap, copy the friends [[blue|after it]] one box further right.',
      ],
      note: 'The old line is never changed. The next gap starts again from the same 2 1.',
      scene: {
        kind: 'array',
        headline: 'Friend 3 into gap 1 of 2 1',
        rows: [
          { label: 'old', values: [2, 1] },
          { label: 'row', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'A new row of 3 empty boxes: one more than the old line.',
            pointers: pos(1),
            board: [
              { label: 'newcomer', value: '3', tone: 'orange' },
              { label: 'pos', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Copy the part before the gap: the 2 in old box 0 goes to row box 0.',
            values: [
              [2, 1],
              [2, '', ''],
            ],
            pointers: pos(1),
            marks: [{ row: 0, from: 0, tone: 'blue', style: 'bracket' }],
            links: copied([0, 0]),
            board: [
              { label: 'newcomer', value: '3', tone: 'orange' },
              { label: 'pos', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'The newcomer takes the gap: row box 1 = 3.',
            values: [
              [2, 1],
              [2, 3, ''],
            ],
            pointers: pos(1),
            marks: lands(1),
            board: [
              { label: 'newcomer', value: '3', tone: 'orange' },
              { label: 'pos', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Copy the rest: the 1 in old box 1 goes to row box 2. The new line is 2 3 1.',
            values: [
              [2, 1],
              [2, 3, 1],
            ],
            pointers: pos(1),
            marks: [{ row: 0, from: 1, tone: 'blue', style: 'bracket' }],
            links: copied([1, 2]),
            board: [
              { label: 'newcomer', value: '3', tone: 'orange' },
              { label: 'new line', value: '2 3 1', tone: 'green' },
            ],
            say: { text: 'after the gap, everyone moves one box right', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'round-3',
      label: 'Round 3',
      title: 'Round 3: six new lines',
      tone: 'green',
      body: [
        'Now the whole round. For each old line, friend 3 takes gap 0, then gap 1, then gap 2, the one behind the end.',
        'Every new line goes onto the [[green|next]] list. When both old lines are done, that list is the answer.',
      ],
      note: 'Each new row is made from scratch, so nothing is crossed out: a fresh row every time.',
      scene: {
        kind: 'array',
        headline: 'Old lines 21 and 12, newcomer 3',
        rows: [
          { label: 'old', values: [2, 1] },
          { label: 'new', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'Round 3 begins with the first old line, 2 1.',
            strip: next(),
            board: [{ label: 'newcomer', value: '3', tone: 'orange' }],
          },
          {
            hint: 'pos 0: 3 stands in front of everyone → 3 2 1.',
            values: [
              [2, 1],
              [3, 2, 1],
            ],
            pointers: pos(0),
            marks: lands(0),
            links: copied([0, 1], [1, 2]),
            strip: next('321'),
          },
          {
            hint: 'pos 1: 3 squeezes between 2 and 1 → 2 3 1.',
            values: [
              [2, 1],
              [2, 3, 1],
            ],
            fresh: true,
            pointers: pos(1),
            marks: lands(1),
            links: copied([0, 0], [1, 2]),
            strip: next('321', '231'),
          },
          {
            hint: 'pos 2, behind the end: 2 1 3. That old line is used up.',
            values: [
              [2, 1],
              [2, 1, 3],
            ],
            fresh: true,
            pointers: pos(2),
            marks: lands(2),
            links: copied([0, 0], [1, 1]),
            strip: next('321', '231', '213'),
          },
          {
            hint: 'Next old line: 1 2. pos 0 → 3 1 2.',
            values: [
              [1, 2],
              [3, 1, 2],
            ],
            fresh: true,
            pointers: pos(0),
            marks: lands(0),
            links: copied([0, 1], [1, 2]),
            strip: next('321', '231', '213', '312'),
          },
          {
            hint: 'pos 1 → 1 3 2.',
            values: [
              [1, 2],
              [1, 3, 2],
            ],
            fresh: true,
            pointers: pos(1),
            marks: lands(1),
            links: copied([0, 0], [1, 2]),
            strip: next('321', '231', '213', '312', '132'),
          },
          {
            hint: 'pos 2 → 1 2 3. Six new lines: round 3 is done, and so is the list.',
            values: [
              [1, 2],
              [1, 2, 3],
            ],
            fresh: true,
            pointers: pos(2),
            marks: lands(2),
            links: copied([0, 0], [1, 1]),
            strip: next(...leaves),
            say: { text: '2 old lines × 3 gaps = 6 new lines', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Six photos, built round by round',
      tone: 'pink',
      body: [
        'Each row is one photo, in the order the build made it. Every friend sits in every seat exactly twice, and no row repeats.',
      ],
      note: 'Any order of the rows is a correct answer. This build makes 321 first; the swap way makes 123 first.',
      scene: {
        kind: 'grid',
        headline: 'All 3! = 6 orders',
        colLabels: ['s0', 's1', 's2'],
        rowLabels: ['1st', '2nd', '3rd', '4th', '5th', '6th'],
        cells: [
          [3, 2, 1],
          [2, 3, 1],
          [2, 1, 3],
          [3, 1, 2],
          [1, 3, 2],
          [1, 2, 3],
        ],
        frames: [
          {
            hint: 'The first three grew from 2 1, the last three from 1 2. Friend 3 walks down each group.',
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 3, c: 0, tone: 'orange', style: 'ring' },
              { r: 4, c: 1, tone: 'orange', style: 'ring' },
              { r: 5, c: 2, tone: 'orange', style: 'ring' },
              { r: 0, c: 0, r2: 2, c2: 2, tone: 'pink', style: 'fill' },
              { r: 3, c: 0, r2: 5, c2: 2, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '6 orders', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How much is kept',
      title: 'A whole round sits in memory',
      tone: 'purple',
      body: [
        'Round k makes k! lines, each k friends long. The last round **is** the answer, so every method needs that much room.',
        'The extra cost: while a round is being built, the round before it is still held. The swap way only ever keeps one bench besides the answer.',
      ],
      note: 'When a round is done, its old lines are thrown away.',
      scene: {
        kind: 'growth',
        headline: 'Lines held after each round',
        rows: [
          { left: 'round 1', right: '1 line' },
          { left: 'round 2', right: '2 lines' },
          { left: 'round 3', right: '6 lines' },
          { left: 'round 10', right: '3,628,800 lines' },
        ],
        mood: 'worried',
        footer: 'Each round multiplies the lines by the new line length.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop is one round per newcomer. Inside, every old line and every gap gets a brand-new row: copy the front, drop in the newcomer, copy the back.',
      ],
      note: 'next is sized up front: old lines × (n + 1) is room enough for every new line.',
      scene: {
        kind: 'code',
        code: 'func permArray(values []int) [][]int {\n\tpermutations := [][]int{{}}\n\tfor _, value := range values {\n\t\tnext := make([][]int, 0, len(permutations)*(len(values)+1))\n\t\tfor _, permutation := range permutations {\n\t\t\tfor position := 0; position <= len(permutation); position++ {\n\t\t\t\trow := make([]int, len(permutation)+1)\n\t\t\t\tcopy(row[:position], permutation[:position])\n\t\t\t\trow[position] = value\n\t\t\t\tcopy(row[position+1:], permutation[position:])\n\t\t\t\tnext = append(next, row)\n\t\t\t}\n\t\t}\n\t\tpermutations = next\n\t}\n\treturn permutations\n}\n',
        notes: [
          {
            match: 'permutations := [][]int{{}}',
            note: 'start: one empty line',
            tone: 'purple',
            role: 'setup',
            why: 'An empty line is the seed: the first friend has exactly one place to stand.',
          },
          {
            match: 'for _, value := range values',
            note: 'one round per newcomer',
            tone: 'orange',
            role: 'loop',
            why: 'Friends arrive one at a time: 1, then 2, then 3.',
          },
          {
            match: 'next := make([][]int, 0',
            note: 'the new round’s lines',
            tone: 'green',
            role: 'setup',
            why: 'Each old line grows into (length + 1) new ones, so the room is known ahead.',
          },
          {
            match: 'for _, permutation := range permutations',
            note: 'every old line…',
            tone: 'blue',
            role: 'loop',
            why: 'Every line from the last round gets the newcomer, so none is missed.',
          },
          {
            match: 'position <= len(permutation)',
            note: '…and every gap, behind the end too',
            tone: 'orange',
            role: 'loop',
            why: 'A line of 2 has 3 gaps: front, middle and back. Each gap gives a different order.',
          },
          {
            match: 'row := make([]int',
            note: 'a fresh row, one box longer',
            tone: 'purple',
            role: 'setup',
            why: 'A brand-new slice per line, so no two lines share memory.',
          },
          {
            match: 'copy(row[:position]',
            note: 'copy the friends before the gap',
            tone: 'blue',
            role: 'store',
            why: 'Friends in front of the gap keep their places.',
          },
          {
            match: 'row[position] = value',
            note: 'the newcomer takes the gap',
            tone: 'orange',
            role: 'store',
            why: '3 into gap 1 of [2 1] gives [2 3 1].',
          },
          {
            match: 'copy(row[position+1:]',
            note: 'the rest slides one box right',
            tone: 'blue',
            role: 'store',
            why: 'Everyone after the gap moves one place to make room.',
          },
          {
            match: 'next = append(next, row)',
            note: 'keep the new line',
            tone: 'green',
            role: 'push',
            why: 'Each new line is a different order, and no order is made twice.',
          },
          {
            match: 'permutations = next',
            note: 'round done: new lines replace old',
            tone: 'pink',
            role: 'update',
            why: 'The shorter lines are done with once each has grown.',
          },
          {
            match: 'return permutations',
            note: 'all 6 orders',
            tone: 'green',
            role: 'result',
            why: '[3 2 1] [2 3 1] [2 1 3] [3 1 2] [1 3 2] [1 2 3]: the order the gaps were filled in.',
          },
        ],
        cost: {
          time: 'n! lines, each built in n steps → O(n · n!)',
          space: 'n! lines of n numbers, plus the round before',
        },
      },
    },
  ],
};

export default spec;
