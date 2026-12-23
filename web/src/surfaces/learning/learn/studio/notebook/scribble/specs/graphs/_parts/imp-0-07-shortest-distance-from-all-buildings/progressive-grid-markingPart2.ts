import type { GridFrame, ScribbleSpec, SpecCell, SpecTone } from '../../../../spec/scribbleSpec';

export const e = '';

export const snap = {
  start: [
    ['A', 0, '~', 0, 'B', 'A', 0, '~', 0, 'B'],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 'C', 0, 0, 0, 0, 'C', 0, 0],
  ],
  a1: [
    ['A', -1, '~', 0, 'B', 'A', 1, '~', 0, 'B'],
    [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0],
    [0, 0, 'C', 0, 0, 0, 0, 'C', 0, 0],
  ],
  a2: [
    ['A', -1, '~', 0, 'B', 'A', 1, '~', 0, 'B'],
    [-1, -1, 0, 0, 0, 1, 2, 0, 0, 0],
    [-1, 0, 'C', 0, 0, 2, 0, 'C', 0, 0],
  ],
  a3: [
    ['A', -1, '~', 0, 'B', 'A', 1, '~', 0, 'B'],
    [-1, -1, -1, 0, 0, 1, 2, 3, 0, 0],
    [-1, -1, 'C', 0, 0, 2, 3, 'C', 0, 0],
  ],
  a4: [
    ['A', -1, '~', 0, 'B', 'A', 1, '~', 0, 'B'],
    [-1, -1, -1, -1, 0, 1, 2, 3, 4, 0],
    [-1, -1, 'C', 0, 0, 2, 3, 'C', 0, 0],
  ],
  a5: [
    ['A', -1, '~', -1, 'B', 'A', 1, '~', 5, 'B'],
    [-1, -1, -1, -1, -1, 1, 2, 3, 4, 5],
    [-1, -1, 'C', -1, 0, 2, 3, 'C', 5, 0],
  ],
  a6: [
    ['A', -1, '~', -1, 'B', 'A', 1, '~', 5, 'B'],
    [-1, -1, -1, -1, -1, 1, 2, 3, 4, 5],
    [-1, -1, 'C', -1, -1, 2, 3, 'C', 5, 6],
  ],
  b2: [
    ['A', -1, '~', -2, 'B', 'A', 1, '~', 6, 'B'],
    [-1, -1, -1, -2, -2, 1, 2, 3, 6, 6],
    [-1, -1, 'C', -1, -2, 2, 3, 'C', 5, 8],
  ],
  b4: [
    ['A', -1, '~', -2, 'B', 'A', 1, '~', 6, 'B'],
    [-1, -2, -2, -2, -2, 1, 6, 6, 6, 6],
    [-1, -1, 'C', -2, -2, 2, 3, 'C', 8, 8],
  ],
  b6: [
    ['A', -2, '~', -2, 'B', 'A', 6, '~', 6, 'B'],
    [-2, -2, -2, -2, -2, 6, 6, 6, 6, 6],
    [-2, -2, 'C', -2, -2, 8, 8, 'C', 8, 8],
  ],
  c1: [
    ['A', -2, '~', -2, 'B', 'A', 6, '~', 6, 'B'],
    [-2, -2, -3, -2, -2, 6, 6, 7, 6, 6],
    [-2, -3, 'C', -3, -2, 8, 9, 'C', 9, 8],
  ],
  c2: [
    ['A', -2, '~', -2, 'B', 'A', 6, '~', 6, 'B'],
    [-2, -3, -3, -3, -2, 6, 8, 7, 8, 6],
    [-3, -3, 'C', -3, -3, 10, 9, 'C', 9, 10],
  ],
  c3: [
    ['A', -3, '~', -3, 'B', 'A', 9, '~', 9, 'B'],
    [-3, -3, -3, -3, -3, 9, 8, 7, 8, 9],
    [-3, -3, 'C', -3, -3, 10, 9, 'C', 9, 10],
  ],
  tiny0: [['A', 0, '~', 0, 'B', 'A', 0, '~', 0, 'B']],
  tiny1: [['A', -1, '~', 0, 'B', 'A', 1, '~', 0, 'B']],
} satisfies Record<string, SpecCell[][]>;

export const ring = {
  a1: [
    [0, 1],
    [1, 0],
  ],
  a2: [
    [1, 1],
    [2, 0],
  ],
  a3: [
    [1, 2],
    [2, 1],
  ],
  a4: [[1, 3]],
  a5: [
    [1, 4],
    [2, 3],
    [0, 3],
  ],
  a6: [[2, 4]],
  b1: [
    [0, 3],
    [1, 4],
  ],
  b2: [
    [1, 3],
    [2, 4],
  ],
  b3: [
    [1, 2],
    [2, 3],
  ],
  b4: [[1, 1]],
  b5: [
    [1, 0],
    [2, 1],
    [0, 1],
  ],
  b6: [[2, 0]],
  c1: [
    [2, 3],
    [2, 1],
    [1, 2],
  ],
  c2: [
    [2, 4],
    [1, 3],
    [2, 0],
    [1, 1],
  ],
  c3: [
    [1, 4],
    [0, 3],
    [1, 0],
    [0, 1],
  ],
  tiny1: [[0, 1]],
} satisfies Record<string, [number, number][]>;

export const panels = [e, e, 'mark', e, e, e, e, 'sum', e, e];

type Mark = NonNullable<GridFrame['marks']>[number];

export const lots = (cells: [number, number][], tone: SpecTone): Mark[] =>
  cells.flatMap(([r, c]): Mark[] => [
    { r, c, tone, style: 'fill' },
    { r, c: c + 5, tone, style: 'fill' },
  ]);

export const house = (r: number, c: number, tone: SpecTone): Mark[] => [
  { r, c, tone, style: 'ring' },
  { r, c: c + 5, tone, style: 'ring' },
];

export const stepsPart2: ScribbleSpec['steps'] = [
  {
    id: 'ripple-c',
    label: 'Ripple from C',
    title: 'House C: walk on −2s, write −3',
    tone: 'green',
    body: [
      'C’s ripple looks for [[green|−2]]: lots both A and B reached. C sits in the middle, so it needs just 3 rings.',
    ],
    note: 'After C, a lot showing −3 has been reached by all three houses.',
    scene: {
      kind: 'grid',
      headline: 'Left: the marks · right: total steps',
      colLabels: panels,
      gaps: { cols: [4] },
      cells: snap.b6,
      frames: [
        {
          hint: 'House C, mark −2: it only steps on lots both A and B reached.',
          marks: house(2, 2, 'green'),
          board: [{ label: 'mark', value: '−2', tone: 'green' }],
        },
        {
          hint: 'Ring 1: the three lots next to C drop to −3 and get +1.',
          values: snap.c1,
          marks: [...house(2, 2, 'green'), ...lots(ring.c1, 'green')],
          board: [{ label: 'mark', value: '−2', tone: 'green' }],
        },
        {
          hint: 'Ring 2: four more lots drop to −3, +2 each.',
          values: snap.c2,
          marks: lots(ring.c2, 'green'),
          board: [{ label: 'mark', value: '−2', tone: 'green' }],
        },
        {
          hint: 'Ring 3: the last four lots, +3 each. Ring 4 finds nothing: C is done.',
          values: snap.c3,
          marks: lots(ring.c3, 'green'),
          board: [{ label: 'mark', value: '−2 → −3', tone: 'green' }],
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
      'Scan the map for lots showing the final mark, [[green|−3]]: reached by all three houses. Here that is all 11 lots.',
      'The smallest total among them is [[pink|7]], the middle lot: A walks 3, B walks 3, C walks 1. Same spot as the main way.',
    ],
    note: 'Answer: 7',
    scene: {
      kind: 'grid',
      headline: 'Build the treehouse here',
      colLabels: panels,
      gaps: { cols: [4] },
      cells: snap.c3,
      frames: [
        {
          hint: 'Among the lots showing −3, the middle one has the smallest total: 7.',
          marks: [
            { r: 1, c: 2, tone: 'pink', style: 'ring' },
            { r: 1, c: 7, tone: 'pink', style: 'fill' },
            { r: 1, c: 7, tone: 'pink', style: 'ring' },
          ],
          board: [
            { label: 'final mark', value: '−3', tone: 'green' },
            { label: 'answer', value: '7', tone: 'pink' },
          ],
          say: { text: '3 + 3 + 1 = 7', tone: 'pink' },
        },
      ],
    },
  },
  {
    id: 'cut-off',
    label: 'A cut-off lot',
    title: 'Why the falling mark matters',
    tone: 'red',
    body: [
      'On our map every lot was reached by every house. Here is a tiny map where the [[blue|pond]] cuts the lots apart.',
      'A reaches only the left lot. B looks for −1, but its neighbour still shows 0 — so B won’t even step on it. The main way would walk it and rule it out at the end; the mark skips it straight away.',
    ],
    note: 'No lot shows the final mark, −2, so the answer is −1.',
    scene: {
      kind: 'grid',
      headline: 'House, lot, pond, lot, house',
      colLabels: panels,
      gaps: { cols: [4] },
      cells: snap.tiny0,
      frames: [
        {
          hint: 'Both lots start at 0. House A goes first, with mark 0.',
          marks: house(0, 0, 'orange'),
          board: [{ label: 'mark', value: '0', tone: 'orange' }],
        },
        {
          hint: 'A’s ring 1: the left lot drops to −1, 1 step. The pond stops the ripple there.',
          values: snap.tiny1,
          marks: [...house(0, 0, 'orange'), ...lots(ring.tiny1, 'orange')],
          board: [{ label: 'mark', value: '0 → −1', tone: 'orange' }],
        },
        {
          hint: 'B looks for −1, but its only neighbour still shows 0. B can’t step anywhere.',
          marks: [...house(0, 4, 'purple'), { r: 0, c: 3, tone: 'red', style: 'cross' }],
          board: [{ label: 'mark', value: '−1 → −2', tone: 'purple' }],
        },
        {
          hint: 'No lot shows the final mark, −2: none reaches both houses. Return −1.',
          marks: [
            { r: 0, c: 1, tone: 'faint', style: 'cross' },
            { r: 0, c: 3, tone: 'faint', style: 'cross' },
          ],
          board: [{ label: 'answer', value: '−1', tone: 'red' }],
          say: { text: 'lots A missed are never walked again', tone: 'red' },
        },
      ],
    },
  },
];
