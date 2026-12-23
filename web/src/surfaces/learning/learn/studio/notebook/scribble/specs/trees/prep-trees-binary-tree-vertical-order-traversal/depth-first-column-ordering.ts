import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-trees-binary-tree-vertical-order-traversal/depth-first-column-orderingPart2';

/*
 * Example: the reference tree [3, 9, 8, 4, 0, 1, 7] plus one apple, 2, hanging
 * down-right from 0 (row 3, column +1). Why the extra apple: on the reference
 * tree the deep walk happens to meet every column top-down, so the sort would
 * change nothing; with 2 the walk meets a low apple before a high one.
 * Instrumented variant, visits (value row col order) in depth-first, left-first order:
 *   3 r0 c0 #0   9 r1 c-1 #1   4 r2 c-2 #2   0 r2 c0 #3
 *   2 r3 c+1 #4  8 r1 c+1 #5   1 r2 c0 #6    7 r2 c+2 #7
 *   min..max after each visit: 0..0, -1..0, -2..0, -2..0, -2..1, -2..1, -2..1, -2..2
 * Buckets before the sort: -2 [4] · -1 [9] · 0 [3 0 1] · +1 [2 8] · +2 [7]
 * Sort by (row, order): only bucket +1 changes, to [8 2]; in bucket 0 the row-2
 * tie 0 (#3) vs 1 (#6) keeps 0 first.
 * Result: [[4] [9] [3 0 1] [8 2] [7]].
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '3', x: 50, y: 6 },
    { id: '9', x: 30, y: 32 },
    { id: '8', x: 70, y: 32 },
    { id: '4', x: 10, y: 58 },
    { id: '0', x: 42, y: 58 },
    { id: '1', x: 58, y: 58 },
    { id: '7', x: 90, y: 58 },
    { id: '2', x: 66, y: 88 },
  ],
  edges: [
    { from: '3', to: '9' },
    { from: '3', to: '8' },
    { from: '9', to: '4' },
    { from: '9', to: '0' },
    { from: '8', to: '1' },
    { from: '8', to: '7' },
    { from: '0', to: '2' },
  ],
};

const COLS = {
  '3': '0',
  '9': '-1',
  '8': '+1',
  '4': '-2',
  '0': '0',
  '1': '0',
  '7': '+2',
  '2': '+1',
};

/** Depth-first, left-first visit order. */
const ORDER = ['3', '9', '4', '0', '2', '8', '1', '7'];

/** After `k` visits: visited apples green with their visit number, the newest orange. */
function deep(k: number): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: Record<string, string> = {};
  ORDER.slice(0, k).forEach((id, i) => {
    const now = i === k - 1;
    nodes[id] = now ? 'current' : 'done';
    tones[id] = now ? 'orange' : 'green';
    tags[id] = `#${i}`;
  });
  return { nodes, tones, tags };
}

const _ = '';

const bucketLabels = {
  rowLabels: ['1st', '2nd', '3rd'],
  colLabels: ['-2', '-1', '0', '+1', '+2'],
};

const spec: ScribbleSpec = {
  itemId: 'prep-trees-binary-tree-vertical-order-traversal',
  solution: {
    approachId: 'depth-first-column-ordering',
    label: 'Depth-first column ordering',
    file: 'variants/depth-first-column-ordering.go',
  },
  title: 'Vertical Order by deep walk and sort',
  kicker: 'Climb down each branch first, give every apple a ticket, then sort each bucket',
  steps: [
    {
      id: 'story',
      label: 'Column buckets',
      title: 'Sort the tree into columns',
      tone: 'teal',
      body: [
        'Eight numbered apples hang on a tree: the seven from the main way, plus apple [[teal|2]] hanging down-right from 0. Below sits a row of [[teal|buckets]], one per column. Every apple falls straight down into the bucket under it.',
        'List the buckets from left to right. Inside a bucket, apples go **top to bottom**, and two apples on the same floor and column go **left to right**.',
      ],
      note: 'The top apple is column 0. A left child is one column to the left (−1), a right child one to the right (+1).',
      scene: {
        kind: 'story',
        headline: 'Eight apples, five column buckets',
        props: [
          { icon: 'tree', label: 'Apple tree', sub: '8 apples', tone: 'teal', badge: '8' },
          { icon: 'box', label: 'Buckets', sub: 'one per column', tone: 'orange' },
          { icon: 'scroll', label: 'Answer', sub: 'buckets left→right', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'fall down', tone: 'faint' },
          { from: 1, to: 2, label: 'read out', tone: 'faint', dashed: true },
        ],
        footer: 'This time: climb down deep first, then sort each bucket.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Floor by floor, or deep first?',
      tone: 'pink',
      body: [
        'The main way walks the tree **floor by floor** with a queue, so apples reach their buckets already in the right order.',
        'This way climbs [[green|deep first]]: a whole left branch, then the right. It needs no queue, but a deep apple can reach a bucket before a higher one. So every apple gets a ticket, and each bucket is **sorted** at the end.',
      ],
      note: 'Same buckets, same answer. The sort makes it a little slower: n log n instead of n.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill the buckets',
        cards: [
          {
            title: 'Floor by floor',
            lines: ['a queue, top floor first', 'left to right on a floor', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'building',
          },
          {
            title: 'Deep, then sort',
            lines: ['whole left branch first', 'ticket: row + visit no.', 'sort every bucket'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the deep walk.',
      },
    },
    {
      id: 'ticket',
      label: 'Why tickets?',
      title: 'A deep walk meets 2 before 8',
      tone: 'orange',
      body: [
        'Climbing deep, the walk goes 3, 9, 4, then 0, then **down to 2**, before it ever comes back up for 8. But 2 and 8 share column [[purple|+1]], and 8 hangs higher.',
        'The fix: every apple gets a [[orange|ticket]] with its row (its floor) and its visit number. Sort each bucket by row; on a tie, by visit number.',
      ],
      note: 'Row 0 is the top. Visit numbers just count 0, 1, 2… as the walk reaches apples.',
      scene: {
        ...tree,
        headline: 'Bucket +1: who comes first?',
        frames: [
          {
            hint: 'Tags are columns. Left child: column − 1, right child: column + 1. 8 and 2 share +1.',
            tags: COLS,
            nodes: { '8': 'current', '2': 'current' },
            tones: { '8': 'purple', '2': 'purple' },
          },
          {
            hint: 'Deep first: 3, 9, 4, 0, then 2. Only after that does the walk climb back up to 8.',
            nodes: {
              '3': 'done',
              '9': 'done',
              '4': 'done',
              '0': 'done',
              '2': 'current',
              '8': 'frontier',
            },
            tones: { '3': 'green', '9': 'green', '4': 'green', '0': 'green', '2': 'orange' },
            tags: { '2': 'row 3', '8': 'row 1' },
            edges: [
              { from: '3', to: '9', tone: 'orange', style: 'bold' },
              { from: '9', to: '4', tone: 'orange', style: 'bold' },
              { from: '9', to: '0', tone: 'orange', style: 'bold' },
              { from: '0', to: '2', tone: 'orange', style: 'bold' },
            ],
            say: { text: 'bucket +1 gets 2 first, then 8', tone: 'red' },
          },
          {
            hint: 'So each apple carries a ticket: row and visit number. Sorting puts 8 above 2.',
            nodes: { '8': 'current', '2': 'current' },
            tones: { '8': 'purple', '2': 'purple' },
            tags: { '2': '#4', '8': '#5' },
            board: [
              { label: 'ticket of 8', value: 'row 1, visit 5', tone: 'purple' },
              { label: 'ticket of 2', value: 'row 3, visit 4', tone: 'orange' },
            ],
            say: { text: 'row 1 comes before row 3', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'deep-walk',
      label: 'The deep walk',
      title: 'Visit, give a ticket, go left first',
      tone: 'blue',
      body: [
        'Each visit drops the apple’s ticket in its column’s bucket, adds 1 to the visit counter, and stretches [[blue|min..max]], the leftmost and rightmost columns seen.',
        'Then it visits the left child (row + 1, column − 1), and only after that whole branch, the right child (row + 1, column + 1).',
      ],
      note: 'Tags show visit numbers. A missing child is nil: that call just returns.',
      scene: {
        ...tree,
        headline: 'Depth first, left before right',
        frames: [
          {
            hint: 'Start: visit 3 at row 0, column 0. The counter is 0 and every bucket is empty.',
            nodes: { '3': 'frontier' },
            tones: { '3': 'yellow' },
            board: [
              { label: 'counter', value: '0' },
              { label: 'min..max', value: '0..0', tone: 'blue' },
            ],
          },
          {
            ...deep(1),
            hint: '3 gets ticket (row 0, visit 0) in bucket 0. Now its left child: row 1, column −1.',
            board: [
              { label: 'ticket', value: 'row 0, visit 0', tone: 'orange' },
              { label: 'bucket 0', value: '3' },
              { label: 'min..max', value: '0..0', tone: 'blue' },
            ],
          },
          {
            ...deep(2),
            hint: '9 goes in bucket −1 with visit 1. Keep going left.',
            board: [
              { label: 'ticket', value: 'row 1, visit 1', tone: 'orange' },
              { label: 'bucket -1', value: '9' },
              { label: 'min..max', value: '-1..0', tone: 'blue' },
            ],
          },
          {
            ...deep(3),
            hint: '4 goes in bucket −2. It has no children, so the walk climbs back to 9 and goes right.',
            board: [
              { label: 'ticket', value: 'row 2, visit 2', tone: 'orange' },
              { label: 'bucket -2', value: '4' },
              { label: 'min..max', value: '-2..0', tone: 'blue' },
            ],
          },
          {
            ...deep(4),
            hint: '0 is row 2, column 0: bucket 0 now holds 3, 0. 0 has no left child, so go right.',
            board: [
              { label: 'ticket', value: 'row 2, visit 3', tone: 'orange' },
              { label: 'bucket 0', value: '3, 0' },
              { label: 'min..max', value: '-2..0', tone: 'blue' },
            ],
          },
          {
            ...deep(5),
            hint: 'Down-right again: 2 is row 3, column +1. It is the first apple in bucket +1.',
            board: [
              { label: 'ticket', value: 'row 3, visit 4', tone: 'orange' },
              { label: 'bucket +1', value: '2' },
              { label: 'min..max', value: '-2..1', tone: 'blue' },
            ],
          },
          {
            ...deep(6),
            hint: 'Only now does the walk reach 8: row 1, column +1. Bucket +1 reads 2, 8.',
            board: [
              { label: 'ticket', value: 'row 1, visit 5', tone: 'orange' },
              { label: 'bucket +1', value: '2, 8', tone: 'red' },
              { label: 'min..max', value: '-2..1', tone: 'blue' },
            ],
            say: { text: 'bucket +1 lists row 3 before row 1', tone: 'red' },
          },
          {
            ...deep(7),
            hint: '1 is row 2, column 0, visit 6: bucket 0 holds 3, 0, 1.',
            board: [
              { label: 'ticket', value: 'row 2, visit 6', tone: 'orange' },
              { label: 'bucket 0', value: '3, 0, 1' },
              { label: 'min..max', value: '-2..1', tone: 'blue' },
            ],
          },
          {
            ...deep(8),
            hint: '7 is row 2, column +2: the rightmost bucket. Every apple has a ticket now.',
            board: [
              { label: 'ticket', value: 'row 2, visit 7', tone: 'orange' },
              { label: 'bucket +2', value: '7' },
              { label: 'min..max', value: '-2..2', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Sort each bucket',
      title: 'Sort each bucket by row, then visit',
      tone: 'purple',
      body: [
        'After the walk, each bucket holds its apples in **visit order**. Now sort each one: smaller [[purple|row]] first; on the same row, smaller [[orange|visit number]] first.',
      ],
      note: 'Visit numbers settle ties left to right: a left branch is always walked before the right one.',
      scene: {
        kind: 'grid',
        headline: 'Buckets −2 … +2, top row first',
        ...bucketLabels,
        cells: [
          [4, 9, 3, 2, 7],
          [_, _, 0, 8, _],
          [_, _, 1, _, _],
        ],
        frames: [
          {
            hint: 'After the walk each bucket is in visit order. Bucket +1 has 2 above 8.',
            marks: [{ r: 0, c: 3, r2: 1, tone: 'red', style: 'ring' }],
            board: [{ label: 'min..max', value: '-2..2', tone: 'blue' }],
          },
          {
            hint: 'Buckets −2 and −1 hold one apple each: sorting changes nothing.',
            marks: [{ r: 0, c: 0, c2: 1, tone: 'green', style: 'done' }],
            board: [{ label: 'sorted', value: 'buckets -2, -1', tone: 'green' }],
          },
          {
            hint: 'Bucket 0: 3 is row 0. 0 and 1 tie on row 2; visit 3 beats visit 6, so 0 stays first.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'green', style: 'done' },
              { r: 0, c: 2, r2: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: '3', value: 'row 0, visit 0' },
              { label: 'tie', value: 'visit 3 < visit 6', tone: 'orange' },
            ],
          },
          {
            hint: 'Bucket +1: 8 is row 1, 2 is row 3. The lower row goes first, so they swap.',
            values: [
              [4, 9, 3, 8, 7],
              [_, _, 0, 2, _],
              [_, _, 1, _, _],
            ],
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'green', style: 'done' },
              { r: 0, c: 2, r2: 2, tone: 'green', style: 'done' },
              { r: 0, c: 3, r2: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: '8', value: 'row 1, visit 5', tone: 'purple' },
              { label: '2', value: 'row 3, visit 4', tone: 'orange' },
            ],
          },
          {
            hint: 'Bucket +2 holds just 7. Every bucket now reads top to bottom.',
            marks: [
              { r: 0, c: 0, c2: 4, tone: 'green', style: 'done' },
              { r: 1, c: 2, c2: 3, tone: 'green', style: 'done' },
              { r: 2, c: 2, tone: 'green', style: 'done' },
            ],
            say: { text: 'sorted: ready to read out', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the buckets left to right',
      tone: 'pink',
      body: [
        'Walk column from minColumn = −2 to maxColumn = 2 and copy each bucket top to bottom: **[4], [9], [3, 0, 1], [8, 2], [7]**.',
      ],
      note: 'verticalOrder gives five lists: [4], [9], [3, 0, 1], [8, 2] and [7].',
      scene: {
        kind: 'grid',
        headline: 'Five buckets, from −2 to +2',
        ...bucketLabels,
        cells: [
          [4, 9, 3, 8, 7],
          [_, _, 0, 2, _],
          [_, _, 1, _, _],
        ],
        frames: [
          {
            hint: 'One list per bucket, read top to bottom, from column −2 to column +2.',
            marks: [
              { r: 0, c: 0, tone: 'pink', style: 'fill' },
              { r: 0, c: 1, tone: 'blue', style: 'fill' },
              { r: 0, c: 2, r2: 2, tone: 'purple', style: 'fill' },
              { r: 0, c: 3, r2: 1, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'buckets', value: '5' },
              { label: 'bucket +1', value: '[8, 2]', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'What the sort costs',
      title: 'The sort is the extra work',
      tone: 'yellow',
      body: [
        'The deep walk and the read-out each touch every apple once. The sort is the extra: a bucket of k apples costs about k log k, and all buckets together at most **n log n**.',
        'The queue way never sorts, because it already meets apples top to bottom.',
      ],
      note: 'On a bushy tree the buckets stay small, so the sort is quick in practice.',
      scene: {
        kind: 'growth',
        headline: 'Work for a tree of n apples',
        rows: [
          { left: 'deep walk', right: 'one visit per apple' },
          { left: 'sort buckets', right: 'up to n log n' },
          { left: 'read out', right: 'one copy per apple' },
        ],
        mood: 'happy',
        footer: 'The queue way: just the walk and the read-out.',
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
