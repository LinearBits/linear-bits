import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-math-k-closest-points-to-origin/quickselect-frontierPart2';

/*
 * Example: points [[3, 3], [5, -1], [-2, 4]], k = 2 → [[3, 3], [-2, 4]] (the reference spec's camp).
 * Scores: A (3, 3) 18, B (5, -1) 26, C (-2, 4) 20. target = k - 1 = 1.
 * Trace from a Go run of the alternate (instrumented partitionClosest / kClosest):
 *   partition [0..2], pivot C 20: index 0 A 18 ≤ 20 → swap with store 0, store 1;
 *     index 1 B 26 > 20 → skip; pivot into 1 → [A, C, B]; pivot 1 == target → break.
 *   sort.Slice(points[:2]): A 18 before C 20, nothing moves → [[3, 3], [-2, 4]].
 * Second walk (same three tents, listed C, B, A) shows a miss, which the camp order never hits:
 *   partition [0..2], pivot A 18: C 20 skip, B 26 skip; pivot into 0 → [A, B, C];
 *     0 < target → left = 1.
 *   partition [1..2], pivot C 20: B 26 skip; pivot into 1 → [A, C, B]; 1 == target → break.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-k-closest-points-to-origin',
  solution: {
    approachId: 'quickselect-frontier',
    label: 'Quickselect frontier',
    file: 'variants/quickselect-frontier.go',
  },
  title: 'K Closest Points by quickselect',
  kicker: 'Split the camp around a pivot tent until the near two sit up front',
  steps: [
    {
      id: 'story',
      label: 'The campfire',
      title: 'Which tents are nearest the fire?',
      tone: 'teal',
      body: [
        'You sit at the campfire, the spot (0, 0). Three friends pitched tents nearby: A at (3, 3), B at (5, −1) and C at (−2, 4).',
        'Your walkie-talkie only reaches **k = 2** tents. Which two are [[green|closest]] to the fire?',
      ],
      note: 'The first number is steps east (right), the second is steps north (up). Minus means west or south.',
      scene: {
        kind: 'story',
        headline: 'The 2 tents nearest (0, 0)?',
        props: [
          { icon: 'person', label: 'You', sub: 'at (0, 0)', tone: 'orange' },
          { icon: 'house', label: 'Tent A', sub: '(3, 3)', tone: 'blue' },
          { icon: 'house', label: 'Tent B', sub: '(5, −1)', tone: 'purple' },
          { icon: 'house', label: 'Tent C', sub: '(−2, 4)', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 0, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'This time: split the tents around one, not sort them all.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Sort them all, or split around one?',
      tone: 'pink',
      body: [
        'The main way sorts **every** tent by x² + y² and keeps the first k.',
        'Quickselect only needs the [[green|nearest k]] up front. It picks a pivot tent, moves every tent no farther than it to its left, and repeats on one side only. At the end it sorts just those k tents.',
      ],
      note: 'About n + k log k steps on average. The pivot is always the last tent, so an unlucky order can cost about n² instead.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the 2 nearest',
        cards: [
          {
            title: 'Sort them all',
            lines: ['score every tent', 'sort the whole list', 'the main way'],
            value: 'O(n log n)',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Quickselect',
            lines: ['split around a pivot', 'keep only one side', 'sort just the first k'],
            value: 'O(n) avg',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Here we follow quickselect.',
      },
    },
    {
      id: 'score',
      label: 'Score each tent',
      title: 'Give every tent its x² + y²',
      tone: 'purple',
      body: [
        'Like the main way, compare **squared** distances, x² + y²: a bigger square always has a bigger root, so no square roots are needed.',
        'Minus signs vanish when you square: (−2)² = 4.',
      ],
      note: 'A: 9 + 9 = 18. B: 25 + 1 = 26. C: 4 + 16 = 20.',
      scene: {
        kind: 'array',
        headline: 'x² + y² for each tent',
        showIndex: false,
        rows: [
          { label: 'tent', values: ['A', 'B', 'C'] },
          { label: 'x, y', values: ['3,3', '5,-1', '-2,4'] },
          { label: 'x² + y²', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'Three tents, no scores yet.',
          },
          {
            hint: 'A: 9 + 9 = 18. B: 25 + 1 = 26. C: 4 + 16 = 20.',
            values: [
              ['A', 'B', 'C'],
              ['3,3', '5,-1', '-2,4'],
              [18, 26, 20],
            ],
            marks: [
              { row: 2, from: 0, tone: 'blue', style: 'fill' },
              { row: 2, from: 1, tone: 'purple', style: 'fill' },
              { row: 2, from: 2, tone: 'pink', style: 'fill' },
            ],
            say: { text: 'smaller score = nearer tent', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'Where the pivot lands',
      title: 'The pivot lands where sorting would',
      tone: 'orange',
      body: [
        'Split the list around a [[purple|pivot]] tent: tents no farther than it go to its left, the rest go to its right. The pivot then sits on the very spot a full sort would give it.',
        'Compare that spot with the **frontier**, spot k − 1 (spot 1 when k = 2), and you know which side to keep.',
      ],
      note: 'Spots count from 0, so the k nearest fill spots 0 to k − 1.',
      scene: {
        kind: 'cards',
        headline: 'Where did the pivot land?',
        cards: [
          {
            title: 'On k − 1',
            lines: ['spots 0 to k − 1', 'are the k nearest'],
            value: 'stop',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
          {
            title: 'Before k − 1',
            lines: ['too few up front', 'split the right'],
            value: 'go right',
            tone: 'blue',
          },
          {
            title: 'After k − 1',
            lines: ['too many up front', 'split the left'],
            value: 'go left',
            tone: 'orange',
          },
        ],
      },
    },
    {
      id: 'split',
      label: 'Split around C',
      title: 'Split the camp around tent C',
      tone: 'green',
      body: [
        'The pivot is the **last** tent of the range: C, score 20. [[blue|store]] marks the spot where the next near tent goes.',
        '[[orange|index]] walks the range. A tent with score ≤ 20 swaps into store’s spot, and store moves on. At the end the pivot swaps into store’s spot.',
      ],
      scene: {
        kind: 'array',
        headline: 'Range 0 to 2, pivot C (20)',
        rows: [
          { label: 'tent', values: ['A', 'B', 'C'] },
          { label: 'x² + y²', values: [18, 26, 20] },
        ],
        frames: [
          {
            hint: 'Pivot = the last tent, C (20). store = 0. The frontier is spot k − 1 = 1.',
            pointers: [{ row: 1, at: 0, label: 'store', tone: 'blue' }],
            marks: [{ row: 1, from: 2, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'pivot', value: 'C = 20', tone: 'purple' },
              { label: 'frontier', value: 'spot 1', tone: 'green' },
            ],
          },
          {
            hint: 'index 0: A (18) ≤ 20. Swap A with spot 0, itself. store moves to 1.',
            pointers: [
              { row: 1, at: 0, label: 'index', tone: 'orange' },
              { row: 1, at: 1, label: 'store', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'pivot', value: 'C = 20', tone: 'purple' },
              { label: '18 ≤ 20', value: 'near side', tone: 'green' },
            ],
          },
          {
            hint: 'index 1: B (26) > 20. Leave it where it is; store stays 1.',
            pointers: [
              { row: 1, at: 1, label: 'index', tone: 'orange' },
              { row: 1, at: 1, label: 'store', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'pivot', value: 'C = 20', tone: 'purple' },
              { label: '26 > 20', value: 'far side', tone: 'red' },
            ],
          },
          {
            hint: 'Scan done. Swap the pivot C into store’s spot 1; B moves to the end.',
            values: [
              ['A', 'C', 'B'],
              [18, 20, 26],
            ],
            pointers: [{ row: 1, at: 1, label: 'store', tone: 'blue' }],
            hops: [{ row: 1, from: 1, to: 2, tone: 'purple', both: true, label: 'swap' }],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'fill' }],
            board: [{ label: 'pivot at', value: 'spot 1', tone: 'purple' }],
          },
          {
            hint: 'C landed on spot 1, the frontier. Everything up to it is nearer: stop!',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'bracket' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'pivot at', value: 'spot 1', tone: 'purple' },
              { label: 'frontier', value: 'spot 1', tone: 'green' },
            ],
            say: { text: 'one split was enough', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'miss',
      label: 'A pivot that misses',
      title: 'When the pivot misses the frontier',
      tone: 'blue',
      body: [
        'The camp order got lucky. Say the same tents were listed [[blue|C, B, A]]: now A, the nearest tent, is the pivot, and it lands on spot 0, short of the frontier.',
        'Too few tents up front, so left jumps to 1 and only spots 1 to 2 get split again. Spot 0 is settled and never split again.',
      ],
      note: 'Each miss throws away the side that cannot hold the frontier.',
      scene: {
        kind: 'array',
        headline: 'Listed C, B, A',
        rows: [
          { label: 'tent', values: ['C', 'B', 'A'] },
          { label: 'x² + y²', values: [20, 26, 18] },
        ],
        frames: [
          {
            hint: 'Range 0 to 2. Pivot = the last tent, A (18). store = 0.',
            pointers: [{ row: 1, at: 0, label: 'store', tone: 'blue' }],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'teal', style: 'bracket' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'range', value: '0 to 2', tone: 'teal' },
              { label: 'pivot', value: 'A = 18', tone: 'purple' },
            ],
          },
          {
            hint: 'index 0: C (20) > 18. Leave it.',
            pointers: [
              { row: 1, at: 0, label: 'index', tone: 'orange' },
              { row: 1, at: 0, label: 'store', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 0, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'pivot', value: 'A = 18', tone: 'purple' }],
          },
          {
            hint: 'index 1: B (26) > 18. Leave it too; store is still 0.',
            pointers: [
              { row: 1, at: 1, label: 'index', tone: 'orange' },
              { row: 1, at: 0, label: 'store', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'pivot', value: 'A = 18', tone: 'purple' }],
          },
          {
            hint: 'Swap A into spot 0. It landed on 0, before the frontier 1: left = 1.',
            values: [
              ['A', 'B', 'C'],
              [18, 26, 20],
            ],
            pointers: [{ row: 1, at: 1, label: 'left', tone: 'teal' }],
            hops: [{ row: 1, from: 0, to: 2, tone: 'purple', both: true, label: 'swap' }],
            board: [
              { label: 'pivot at', value: 'spot 0', tone: 'purple' },
              { label: 'frontier', value: 'spot 1', tone: 'green' },
            ],
            say: { text: 'too few up front → split the right side', tone: 'blue' },
          },
          {
            hint: 'Range 1 to 2. Pivot = C (20), store = 1. index 1: B (26) > 20, leave it.',
            pointers: [
              { row: 1, at: 1, label: 'index', tone: 'orange' },
              { row: 1, at: 1, label: 'store', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'teal', style: 'bracket' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'range', value: '1 to 2', tone: 'teal' },
              { label: 'pivot', value: 'C = 20', tone: 'purple' },
            ],
          },
          {
            hint: 'Swap C into spot 1. It landed on the frontier: stop!',
            values: [
              ['A', 'C', 'B'],
              [18, 20, 26],
            ],
            hops: [{ row: 1, from: 1, to: 2, tone: 'purple', both: true, label: 'swap' }],
            marks: [{ row: 1, from: 0, to: 1, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'pivot at', value: 'spot 1', tone: 'purple' },
              { label: 'frontier', value: 'spot 1', tone: 'green' },
            ],
            say: { text: 'two splits, same near pair: A and C', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
