import type { GraphScene, GridFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [3, 9, 8, 4, 0, 1, 7] → [[4], [9], [3, 0, 1], [8], [7]].
 * (3 on top; 9 and 8 under it; 4, 0 under 9; 1, 7 under 8.)
 * Instrumented catalog solution, BFS pops (value:col) and the queue after children are added:
 *   pop 3:0   q [9:-1 8:1]            cols {0:[3]}
 *   pop 9:-1  q [8:1 4:-2 0:0]        cols {-1:[9]}
 *   pop 8:1   q [4:-2 0:0 1:0 7:2]    cols {1:[8]}
 *   pop 4:-2  q [0:0 1:0 7:2]         minC -2
 *   pop 0:0   q [1:0 7:2]             cols {0:[3 0]}
 *   pop 1:0   q [7:2]                 cols {0:[3 0 1]}
 *   pop 7:2   q []                    maxC 2
 *   minC -2, maxC 2 → [[4] [9] [3 0 1] [8] [7]]
 * The bucket grid: one column per tree column -2..2, rows = 1st/2nd/3rd value in that bucket.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '3', x: 50, y: 6 },
    { id: '9', x: 30, y: 42 },
    { id: '8', x: 70, y: 42 },
    { id: '4', x: 10, y: 80 },
    { id: '0', x: 44, y: 80 },
    { id: '1', x: 56, y: 80 },
    { id: '7', x: 90, y: 80 },
  ],
  edges: [
    { from: '3', to: '9' },
    { from: '3', to: '8' },
    { from: '9', to: '4' },
    { from: '9', to: '0' },
    { from: '8', to: '1' },
    { from: '8', to: '7' },
  ],
};

const COLS = { '3': '0', '9': '-1', '8': '+1', '4': '-2', '0': '0', '1': '0', '7': '+2' };

const _ = '';

const bucketLabels = {
  rowLabels: ['1st', '2nd', '3rd'],
  colLabels: ['-2', '-1', '0', '1', '2'],
};

function buckets(
  hint: string,
  values: (number | string)[][],
  queue: string[],
  minMax: string,
  extra: Omit<GridFrame, 'hint' | 'values' | 'strip' | 'board'> & { took?: string } = {},
): GridFrame {
  const { took, ...rest } = extra;
  return {
    hint,
    values,
    ...rest,
    strip: { label: 'queue', items: queue },
    board: [
      ...(took ? [{ label: 'took', value: took, tone: 'orange' as const }] : []),
      { label: 'minC..maxC', value: minMax, tone: 'blue' },
    ],
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-binary-tree-vertical-order-traversal',
  title: 'How Vertical Order works',
  kicker: 'Drop every node straight down into its column bucket, top floor first',
  steps: [
    {
      id: 'story',
      label: 'Column buckets',
      title: 'Sort the tree into columns',
      tone: 'teal',
      body: [
        'Seven numbered apples hang on a tree. Below it sits a row of [[teal|buckets]], one for each column. Every apple falls straight down into the bucket under it.',
        'List the buckets from left to right. Inside a bucket, apples go **top to bottom**, and two apples on the same floor and column go **left to right**.',
      ],
      note: 'The top apple is column 0. A left child is one column to the left (−1), a right child one to the right (+1).',
      scene: {
        kind: 'story',
        headline: 'Tree [3, 9, 8, 4, 0, 1, 7]',
        props: [
          { icon: 'tree', label: 'Apple tree', sub: '7 apples', tone: 'teal', badge: '7' },
          { icon: 'box', label: 'Buckets', sub: 'one per column', tone: 'orange' },
          { icon: 'scroll', label: 'Answer', sub: 'buckets left→right', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'fall down', tone: 'faint' },
          { from: 1, to: 2, label: 'read out', tone: 'faint', dashed: true },
        ],
        footer: 'An empty tree gives [].',
      },
    },
    {
      id: 'columns',
      label: 'Number the columns',
      title: 'Every apple gets a column number',
      tone: 'blue',
      body: [
        'Start with [[blue|0]] at the top. Going down-left subtracts 1; going down-right adds 1. The tags show each apple’s column.',
        'Look at 0 and 1: 0 is 9’s right child (−1 + 1 = 0), 1 is 8’s left child (+1 − 1 = 0). Same floor, same column: they share bucket 0!',
      ],
      note: 'Columns here run from −2 to +2, so there are 5 buckets.',
      scene: {
        ...tree,
        headline: 'Tags = column (top apple = 0)',
        frames: [
          {
            hint: 'Left child: column − 1. Right child: column + 1.',
            tags: COLS,
          },
          {
            hint: 'Column 0 holds three apples: 3 on the top floor, then 0 and 1 side by side.',
            tags: COLS,
            nodes: { '3': 'current', '0': 'current', '1': 'current' },
            tones: { '3': 'purple', '0': 'purple', '1': 'purple' },
            say: { text: 'bucket 0 must read 3, 0, 1', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'deep-or-wide',
      label: 'Deep or wide?',
      title: 'Which walk keeps the order?',
      tone: 'pink',
      body: [
        'A **deep** walk (down one side all the way, then the other) can reach a low apple before a high one in the same column. Then you must sort the buckets by floor afterwards.',
        'A **wide** walk, floor by floor and left to right, meets apples in exactly the order each bucket wants. That walk uses a [[purple|queue]].',
      ],
      note: 'A queue is a waiting line: join at the back, leave from the front.',
      scene: {
        kind: 'cards',
        headline: 'Inside a bucket: top to bottom, left to right',
        cards: [
          {
            title: 'Deep walk',
            lines: ['may meet low apples first', 'needs sorting afterwards'],
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Floor by floor',
            lines: ['top floor first', 'left to right on a floor', 'just append to buckets'],
            tone: 'green',
            icon: 'building',
            wins: true,
          },
        ],
        footer: 'Each queue entry holds an apple and its column, like 9:-1.',
      },
    },
    {
      id: 'walk',
      label: 'Fill the buckets',
      title: 'Take from the front, drop in the bucket',
      tone: 'green',
      body: [
        'Each step: take the front of the queue, written apple:column. Drop the apple into that column’s bucket (the next free row), then add its left child (column − 1) and right child (column + 1) to the back.',
        'Keep the smallest and biggest column seen: [[blue|minC]] and [[blue|maxC]].',
      ],
      note: 'Grid columns are the buckets −2..2; a bucket fills from its top row down.',
      scene: {
        kind: 'grid',
        headline: 'Buckets, one column each',
        ...bucketLabels,
        cells: [
          [_, _, _, _, _],
          [_, _, _, _, _],
          [_, _, _, _, _],
        ],
        frames: [
          buckets(
            'The queue starts with the top apple, 3, in column 0. All buckets are empty.',
            [
              [_, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            ['3:0'],
            '0..0',
          ),
          buckets(
            'Take 3:0, drop 3 in bucket 0. Its children join: 9 in column −1, 8 in column +1.',
            [
              [_, _, 3, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            ['9:-1', '8:1'],
            '0..0',
            { took: '3:0', marks: [{ r: 0, c: 2, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Take 9:-1, drop it in bucket −1. Its children join: 4 at −2, 0 at 0.',
            [
              [_, 9, 3, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            ['8:1', '4:-2', '0:0'],
            '-1..0',
            { took: '9:-1', marks: [{ r: 0, c: 1, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Take 8:1, drop it in bucket +1. Its children join behind 9’s: 1 at 0, 7 at +2.',
            [
              [_, 9, 3, 8, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            ['4:-2', '0:0', '1:0', '7:2'],
            '-1..1',
            { took: '8:1', marks: [{ r: 0, c: 3, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Take 4:-2, drop it in bucket −2: the leftmost so far. No children.',
            [
              [4, 9, 3, 8, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            ['0:0', '1:0', '7:2'],
            '-2..1',
            { took: '4:-2', marks: [{ r: 0, c: 0, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Take 0:0. Bucket 0 already holds 3, so 0 goes in its 2nd row.',
            [
              [4, 9, 3, 8, _],
              [_, _, 0, _, _],
              [_, _, _, _, _],
            ],
            ['1:0', '7:2'],
            '-2..1',
            { took: '0:0', marks: [{ r: 1, c: 2, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Take 1:0: same bucket, 3rd row. It was queued after 0, so it lands after 0.',
            [
              [4, 9, 3, 8, _],
              [_, _, 0, _, _],
              [_, _, 1, _, _],
            ],
            ['7:2'],
            '-2..1',
            { took: '1:0', marks: [{ r: 2, c: 2, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Take 7:2, drop it in bucket +2: the rightmost. The queue is empty.',
            [
              [4, 9, 3, 8, 7],
              [_, _, 0, _, _],
              [_, _, 1, _, _],
            ],
            [],
            '-2..2',
            { took: '7:2', marks: [{ r: 0, c: 4, tone: 'orange', style: 'ring' }] },
          ),
        ],
      },
    },
    {
      id: 'tie',
      label: 'The tie: 0 and 1',
      title: 'Why 0 comes before 1',
      tone: 'purple',
      body: [
        '0 and 1 sit on the same floor in the same column. The rule says left to right, so 0 first.',
        'The queue does that for free: 9 is taken before 8, so 9’s children (including 0) join the line before 8’s children (including 1).',
      ],
      note: 'A floor’s apples always join the queue left to right, because their parents left it left to right.',
      scene: {
        ...tree,
        headline: '9 left the queue before 8',
        frames: [
          {
            hint: '9 is taken first and queues 4 and 0.',
            tags: COLS,
            nodes: { '9': 'current', '4': 'frontier', '0': 'frontier' },
            tones: { '9': 'orange', '0': 'purple' },
            edges: [
              { from: '9', to: '4', tone: 'orange' },
              { from: '9', to: '0', tone: 'purple', style: 'bold' },
            ],
          },
          {
            hint: 'Then 8 is taken and queues 1 and 7, behind 0. So bucket 0 reads 3, 0, 1.',
            tags: COLS,
            nodes: { '8': 'current', '1': 'frontier', '7': 'frontier', '0': 'frontier' },
            tones: { '8': 'orange', '0': 'purple', '1': 'purple' },
            edges: [
              { from: '8', to: '1', tone: 'purple', style: 'bold' },
              { from: '8', to: '7', tone: 'orange' },
            ],
            say: { text: 'queue order = left to right on each floor', tone: 'purple' },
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
        'Walk c from minC = −2 to maxC = 2 and read each bucket top to bottom: **[4], [9], [3, 0, 1], [8], [7]**.',
      ],
      note: 'verticalOrder([3, 9, 8, 4, 0, 1, 7]) gives five lists: [4], [9], [3, 0, 1], [8] and [7].',
      scene: {
        kind: 'grid',
        headline: 'Five buckets, from −2 to +2',
        ...bucketLabels,
        cells: [
          [4, 9, 3, 8, 7],
          [_, _, 0, _, _],
          [_, _, 1, _, _],
        ],
        frames: [
          {
            hint: 'One list per bucket, read top to bottom.',
            marks: [
              { r: 0, c: 0, tone: 'pink', style: 'fill' },
              { r: 0, c: 1, tone: 'blue', style: 'fill' },
              { r: 0, c: 2, r2: 2, tone: 'purple', style: 'fill' },
              { r: 0, c: 3, tone: 'blue', style: 'fill' },
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'buckets', value: '5' },
              { label: 'biggest', value: '[3, 0, 1]', tone: 'purple' },
            ],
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
        'The queue holds (node, column) pairs. Each pop appends the value to its column’s list in a map and stretches minC..maxC. The last loop reads the buckets in column order.',
      ],
      note: 'A Go map has no order, so the code walks c from minC to maxC instead of ranging over the map.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc verticalOrder(root *TreeNode) [][]int {\n\tif root == nil {\n\t\treturn [][]int{}\n\t}\n\tcols := map[int][]int{}\n\tminC, maxC := 0, 0\n\ttype item struct {\n\t\tnode *TreeNode\n\t\tcol  int\n\t}\n\tq := []item{{root, 0}}\n\tfor len(q) > 0 {\n\t\tcur := q[0]\n\t\tq = q[1:]\n\t\tcols[cur.col] = append(cols[cur.col], cur.node.Val)\n\t\tif cur.col < minC {\n\t\t\tminC = cur.col\n\t\t}\n\t\tif cur.col > maxC {\n\t\t\tmaxC = cur.col\n\t\t}\n\t\tif cur.node.Left != nil {\n\t\t\tq = append(q, item{cur.node.Left, cur.col - 1})\n\t\t}\n\t\tif cur.node.Right != nil {\n\t\t\tq = append(q, item{cur.node.Right, cur.col + 1})\n\t\t}\n\t}\n\tres := make([][]int, 0, maxC-minC+1)\n\tfor c := minC; c <= maxC; c++ {\n\t\tres = append(res, cols[c])\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree?',
            tone: 'yellow',
            role: 'guard',
            why: 'With no apples there are no buckets; the queue below needs a real first apple.',
          },
          {
            match: 'return [][]int{}',
            note: 'no buckets at all',
            tone: 'yellow',
            role: 'result',
            why: 'An empty list, not nil, is the expected answer for an empty tree.',
          },
          {
            match: 'cols := map[int][]int{}',
            note: 'the buckets: column → apples',
            tone: 'orange',
            role: 'setup',
            why: 'Columns can be negative, like -2, so a map holds the buckets instead of a slice.',
          },
          {
            match: 'minC, maxC := 0, 0',
            note: 'leftmost and rightmost bucket',
            tone: 'blue',
            role: 'setup',
            why: 'Map keys come back in random order, so remember the range to read the buckets left to right later.',
          },
          {
            match: 'q := []item{{root, 0}}',
            note: 'queue starts with 3:0',
            tone: 'purple',
            role: 'setup',
            why: 'A floor-by-floor walk needs a [[purple|queue]]; the top apple starts in column 0.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'until the line is empty',
            tone: 'purple',
            role: 'loop',
            why: 'Each apple is taken once; when the queue empties every apple is in a bucket.',
          },
          {
            match: 'cur := q[0]',
            note: 'the front apple',
            tone: 'purple',
            role: 'lookup',
            why: 'The front is the highest, leftmost apple not yet dropped, which is the order each bucket wants.',
          },
          {
            match: 'q = q[1:]',
            note: 'take from the front',
            tone: 'purple',
            role: 'pop',
            why: 'Taking from the front keeps floor-by-floor, left-to-right order.',
          },
          {
            match: 'cols[cur.col] = append(cols[cur.col], cur.node.Val)',
            note: 'drop it in its bucket, next row down',
            tone: 'orange',
            role: 'store',
            why: 'Apples arrive top to bottom, so appending already puts each bucket in the right order: 3, 0, 1.',
          },
          {
            match: 'if cur.col < minC {',
            note: 'further left than before?',
            tone: 'blue',
            role: 'compare',
            why: 'The leftmost bucket is needed to start reading; 4 at column -2 sets it.',
          },
          {
            match: 'minC = cur.col',
            note: 'new leftmost bucket',
            tone: 'blue',
            role: 'update',
            why: 'minC ends at -2.',
          },
          {
            match: 'if cur.col > maxC {',
            note: 'further right than before?',
            tone: 'blue',
            role: 'compare',
            why: 'The rightmost bucket is where reading stops; 7 at column 2 sets it.',
          },
          {
            match: 'maxC = cur.col',
            note: 'new rightmost bucket',
            tone: 'blue',
            role: 'update',
            why: 'maxC ends at 2.',
          },
          {
            match: 'if cur.node.Left != nil {',
            note: 'has a left child?',
            tone: 'green',
            role: 'guard',
            why: 'Only real apples join the queue; an empty spot has no column to fill.',
          },
          {
            match: 'q = append(q, item{cur.node.Left, cur.col - 1})',
            note: 'left child: one column left',
            tone: 'green',
            role: 'push',
            why: 'Going down-left subtracts 1: 9 under 3 gets column -1.',
          },
          {
            match: 'if cur.node.Right != nil {',
            note: 'has a right child?',
            tone: 'green',
            role: 'guard',
            why: 'Same check on the right before it joins the line.',
          },
          {
            match: 'q = append(q, item{cur.node.Right, cur.col + 1})',
            note: 'right child: one column right',
            tone: 'green',
            role: 'push',
            why: 'Left joins before right, so 0 lines up ahead of 1 in shared bucket 0.',
          },
          {
            match: 'res := make([][]int, 0, maxC-minC+1)',
            note: 'room for 5 buckets',
            tone: 'pink',
            role: 'setup',
            why: 'There are exactly maxC - minC + 1 columns, so the answer list is sized once.',
          },
          {
            match: 'for c := minC; c <= maxC; c++ {',
            note: 'read buckets −2 … 2 in order',
            tone: 'pink',
            role: 'loop',
            why: 'Walking the column numbers in order fixes the random order of the map.',
          },
          {
            match: 'res = append(res, cols[c])',
            note: 'add this bucket',
            tone: 'pink',
            role: 'push',
            why: 'Each bucket goes in whole, already top to bottom.',
          },
          {
            match: 'return res',
            note: '[4] [9] [3 0 1] [8] [7]',
            tone: 'pink',
            role: 'result',
            why: 'Buckets left to right, apples top to bottom inside each.',
          },
        ],
        cost: {
          time: 'every apple queued and taken once → O(n)',
          space: 'the queue and the buckets → O(n)',
        },
      },
    },
  ],
};

export default spec;
