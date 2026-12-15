import type { GraphScene, GridFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 6, 5, 7] → [[4], [2], [1, 5, 6], [3], [7]].
 * (1 on top; 2 and 3 under it; 4, 6 under 2; 5, 7 under 3.)
 * Instrumented catalog solution, BFS pops (value row col) and the queue (value:col) after:
 *   pop 1 r0 c0    q [2:-1 3:1]           min..max 0..0
 *   pop 2 r1 c-1   q [3:1 4:-2 6:0]       -1..0
 *   pop 3 r1 c1    q [4:-2 6:0 5:0 7:2]   -1..1
 *   pop 4 r2 c-2   q [6:0 5:0 7:2]        -2..1
 *   pop 6 r2 c0    q [5:0 7:2]            col 0 = (0,1) (2,6)
 *   pop 5 r2 c0    q [7:2]                col 0 = (0,1) (2,6) (2,5)
 *   pop 7 r2 c2    q []                   -2..2
 * Sort each column by (row, value): col 0 (0,1) (2,6) (2,5) → (0,1) (2,5) (2,6); others have one entry.
 * Result [[4] [2] [1 5 6] [3] [7]]. Go's sort.Slice gives the same: no two entries share (row, value).
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 28, y: 42 },
    { id: '3', x: 72, y: 42 },
    { id: '4', x: 12, y: 80 },
    { id: '6', x: 42, y: 80 },
    { id: '5', x: 58, y: 80 },
    { id: '7', x: 88, y: 80 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '6' },
    { from: '3', to: '5' },
    { from: '3', to: '7' },
  ],
};

const SPOTS = {
  '1': 'r0c0',
  '2': 'r1c-1',
  '3': 'r1c1',
  '4': 'r2c-2',
  '6': 'r2c0',
  '5': 'r2c0',
  '7': 'r2c2',
};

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
  itemId: 'prep-trees-vertical-order-traversal-of-a-binary-tree',
  title: 'How Vertical Traversal works',
  kicker: 'Drop every lantern into its column bucket, then settle the ties by size',
  steps: [
    {
      id: 'story',
      label: 'Lantern columns',
      title: 'Sort the lanterns into columns',
      tone: 'teal',
      body: [
        'Seven numbered lanterns hang on a tree. Below sits a row of [[teal|buckets]], one per column, and each lantern drops straight down into the bucket under it.',
        'Read the buckets left to right. Inside a bucket, higher lanterns come first. Two lanterns at the **same spot** go **smaller number first**.',
      ],
      note: 'The top lantern is row 0, column 0. A left child is one row down and one column left; a right child one row down and one column right.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, 4, 6, 5, 7]',
        props: [
          { icon: 'tree', label: 'Lantern tree', sub: '7 lanterns', tone: 'teal', badge: '7' },
          { icon: 'box', label: 'Buckets', sub: 'one per column', tone: 'orange' },
          { icon: 'scale', label: 'Tie rule', sub: 'same spot: smaller', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'drop down', tone: 'faint' },
          { from: 2, to: 1, label: 'order inside', tone: 'faint', dashed: true },
        ],
        footer: 'Answer: one list per bucket, buckets left to right.',
      },
    },
    {
      id: 'spots',
      label: 'Row and column',
      title: 'Every lantern gets a spot',
      tone: 'blue',
      body: [
        'Give each lantern a row r (how far down) and a column c. Going down-left: c − 1. Going down-right: c + 1.',
        'Look at [[red|6]] and [[red|5]]: 6 is 2’s right child, 5 is 3’s left child. Both land on **row 2, column 0**: the very same spot!',
      ],
      note: 'Columns run from −2 to +2 here, so there are 5 buckets.',
      scene: {
        ...tree,
        headline: 'Tags = row and column',
        frames: [
          {
            hint: 'Each tag reads row then column: 6 sits at r2c0, row 2 and column 0.',
            tags: SPOTS,
          },
          {
            hint: 'Column 0 holds 1 on row 0, then 6 and 5 sharing row 2.',
            tags: SPOTS,
            nodes: { '1': 'current', '6': 'current', '5': 'current' },
            tones: { '1': 'purple', '6': 'red', '5': 'red' },
            say: { text: '6 and 5: same row, same column. Who goes first?', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'tie',
      label: 'Who goes first?',
      title: 'Floor-by-floor order is not enough',
      tone: 'pink',
      body: [
        'Walk floor by floor, left to right, with a [[purple|queue]]. That gives top-to-bottom for free. But on row 2 it meets **6 before 5**, because 6’s parent 2 sits left of 5’s parent 3.',
        'The rule wants the [[green|smaller number first]]: 5, then 6. So each bucket keeps (row, value) pairs and gets **sorted** at the end.',
      ],
      note: 'Sort by row first; only when two rows match, compare the values.',
      scene: {
        kind: 'cards',
        headline: 'Bucket 0 after the walk',
        cards: [
          {
            title: 'Walk order',
            lines: ['1, then 6, then 5', '6 was queued first', 'breaks the tie rule'],
            value: '1, 6, 5',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Sort (row, val)',
            lines: ['row 0 first: 1', 'row 2 tie: 5 < 6', 'so 5 before 6'],
            value: '1, 5, 6',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'The queue entry carries the lantern, its row and its column.',
      },
    },
    {
      id: 'walk',
      label: 'Fill the buckets',
      title: 'Take from the front, drop in a bucket',
      tone: 'green',
      body: [
        'Each step: take the front of the queue (written value:column), drop the lantern into its column’s bucket with its row, then add its left child (c − 1) and right child (c + 1) to the back.',
        'Keep the leftmost and rightmost column seen: [[blue|minC]] and [[blue|maxC]].',
      ],
      note: 'Grid columns are buckets −2..2. Each bucket fills from its top row down, in the order the walk meets them.',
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
            'The queue starts with the top lantern 1, at row 0, column 0.',
            [
              [_, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            ['1:0'],
            '0..0',
          ),
          buckets(
            'Take 1 (r0 c0) into bucket 0. Its children join: 2 at c −1, 3 at c +1.',
            [
              [_, _, 1, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            ['2:-1', '3:1'],
            '0..0',
            { took: '1 r0 c0', marks: [{ r: 0, c: 2, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Take 2 (r1 c−1) into bucket −1. Its children join: 4 at −2, 6 at 0.',
            [
              [_, 2, 1, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            ['3:1', '4:-2', '6:0'],
            '-1..0',
            { took: '2 r1 c-1', marks: [{ r: 0, c: 1, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Take 3 (r1 c1) into bucket +1. Its children join behind 2’s: 5 at 0, 7 at +2.',
            [
              [_, 2, 1, 3, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            ['4:-2', '6:0', '5:0', '7:2'],
            '-1..1',
            { took: '3 r1 c1', marks: [{ r: 0, c: 3, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Take 4 (r2 c−2) into bucket −2, the leftmost so far.',
            [
              [4, 2, 1, 3, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            ['6:0', '5:0', '7:2'],
            '-2..1',
            { took: '4 r2 c-2', marks: [{ r: 0, c: 0, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Take 6 (r2 c0). Bucket 0 already holds 1, so 6 goes in its 2nd row.',
            [
              [4, 2, 1, 3, _],
              [_, _, 6, _, _],
              [_, _, _, _, _],
            ],
            ['5:0', '7:2'],
            '-2..1',
            { took: '6 r2 c0', marks: [{ r: 1, c: 2, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Take 5 (r2 c0): same bucket, 3rd row, after 6. A tie on row 2 that breaks the rule.',
            [
              [4, 2, 1, 3, _],
              [_, _, 6, _, _],
              [_, _, 5, _, _],
            ],
            ['7:2'],
            '-2..1',
            {
              took: '5 r2 c0',
              marks: [
                { r: 2, c: 2, tone: 'orange', style: 'ring' },
                { r: 1, c: 2, r2: 2, tone: 'red', style: 'fill' },
              ],
            },
          ),
          buckets(
            'Take 7 (r2 c2) into bucket +2, the rightmost. The queue is empty.',
            [
              [4, 2, 1, 3, 7],
              [_, _, 6, _, _],
              [_, _, 5, _, _],
            ],
            [],
            '-2..2',
            { took: '7 r2 c2', marks: [{ r: 0, c: 4, tone: 'orange', style: 'ring' }] },
          ),
        ],
      },
    },
    {
      id: 'sort',
      label: 'Sort the buckets',
      title: 'Sort each bucket by (row, value)',
      tone: 'purple',
      body: [
        'For c from minC to maxC, sort that bucket’s pairs: smaller **row** first; same row, smaller **value** first.',
        'Buckets −2, −1, +1 and +2 hold one lantern each, so nothing moves. Only bucket 0 changes.',
      ],
      note: 'Keeping the row in each pair is what lets the sort keep top-to-bottom order.',
      scene: {
        kind: 'array',
        headline: 'Bucket 0 as (row, value) pairs',
        rows: [
          { label: 'row', values: [0, 2, 2] },
          { label: 'value', values: [1, 6, 5] },
        ],
        frames: [
          {
            hint: 'Bucket 0 in walk order: (0, 1), (2, 6), (2, 5).',
            marks: [{ row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' }],
          },
          {
            hint: 'Row 0 is smallest, so 1 stays first. 6 and 5 tie on row 2.',
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, to: 2, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'Tie on the row: compare values. 5 < 6, so they swap.',
            values: [
              [0, 2, 2],
              [1, 5, 6],
            ],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
            ],
            hops: [{ row: 1, from: 1, to: 2, tone: 'purple', label: 'swap', both: true }],
            board: [{ label: 'bucket 0', value: '[1, 5, 6]', tone: 'purple' }],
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
        'Walk c from minC = −2 to maxC = 2 and read each sorted bucket top to bottom: **[4], [2], [1, 5, 6], [3], [7]**.',
      ],
      note: 'verticalTraversal returns nil for an empty tree.',
      scene: {
        kind: 'grid',
        headline: 'Five sorted buckets, −2 to +2',
        ...bucketLabels,
        cells: [
          [4, 2, 1, 3, 7],
          [_, _, 5, _, _],
          [_, _, 6, _, _],
        ],
        frames: [
          {
            hint: 'One list per bucket. Bucket 0 now reads 1, 5, 6.',
            marks: [
              { r: 0, c: 0, tone: 'pink', style: 'fill' },
              { r: 0, c: 1, tone: 'blue', style: 'fill' },
              { r: 0, c: 2, r2: 2, tone: 'purple', style: 'fill' },
              { r: 0, c: 3, tone: 'blue', style: 'fill' },
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'buckets', value: '5' },
              { label: 'bucket 0', value: '[1, 5, 6]', tone: 'purple' },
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
        'The queue holds (node, row, column). Each pop appends a (row, value) pair to its column’s bucket and stretches minC..maxC. The last loop sorts each bucket and copies out the values.',
      ],
      note: 'A Go map has no order, so the code walks c from minC to maxC instead of ranging over the map.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\ntype pt struct{ row, val int }\n\nfunc verticalTraversal(root *TreeNode) [][]int {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tcols := map[int][]pt{}\n\tminC, maxC := 0, 0\n\ttype item struct {\n\t\tnode *TreeNode\n\t\tr, c int\n\t}\n\tq := []item{{root, 0, 0}}\n\tfor len(q) > 0 {\n\t\tcur := q[0]\n\t\tq = q[1:]\n\t\tcols[cur.c] = append(cols[cur.c], pt{cur.r, cur.node.Val})\n\t\tif cur.c < minC {\n\t\t\tminC = cur.c\n\t\t}\n\t\tif cur.c > maxC {\n\t\t\tmaxC = cur.c\n\t\t}\n\t\tif cur.node.Left != nil {\n\t\t\tq = append(q, item{cur.node.Left, cur.r + 1, cur.c - 1})\n\t\t}\n\t\tif cur.node.Right != nil {\n\t\t\tq = append(q, item{cur.node.Right, cur.r + 1, cur.c + 1})\n\t\t}\n\t}\n\tvar res [][]int\n\tfor c := minC; c <= maxC; c++ {\n\t\tpts := cols[c]\n\t\tsort.Slice(pts, func(i, j int) bool {\n\t\t\tif pts[i].row == pts[j].row {\n\t\t\t\treturn pts[i].val < pts[j].val\n\t\t\t}\n\t\t\treturn pts[i].row < pts[j].row\n\t\t})\n\t\tvals := make([]int, len(pts))\n\t\tfor i, p := range pts {\n\t\t\tvals[i] = p.val\n\t\t}\n\t\tres = append(res, vals)\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'type pt struct{ row, val int }',
            note: "a lantern's row and number",
            tone: 'orange',
            role: 'setup',
            why: 'Two lanterns in one spot are ordered by number, so each bucket entry keeps its row and value.',
          },
          {
            match: 'if root == nil {',
            note: 'no tree?',
            tone: 'yellow',
            role: 'guard',
            why: 'No lanterns means no buckets.',
          },
          {
            match: 'return nil',
            note: 'nothing to sort',
            tone: 'yellow',
            role: 'result',
            why: 'An empty tree gives an empty answer.',
          },
          {
            match: 'cols := map[int][]pt{}',
            note: 'buckets: column → (row, value) pairs',
            tone: 'orange',
            role: 'setup',
            why: 'Columns can be negative, like -2, so a map holds the buckets.',
          },
          {
            match: 'minC, maxC := 0, 0',
            note: 'leftmost and rightmost bucket',
            tone: 'blue',
            role: 'setup',
            why: 'Map keys come back in random order, so remember the edges to read left to right.',
          },
          {
            match: 'q := []item{{root, 0, 0}}',
            note: 'the queue starts with 1 at r0 c0',
            tone: 'purple',
            role: 'setup',
            why: 'A floor-by-floor walk gives each lantern its row and meets them top to bottom.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'until every lantern is dropped',
            tone: 'purple',
            role: 'loop',
            why: 'Each lantern leaves the queue once.',
          },
          {
            match: 'cur := q[0]',
            note: 'the front lantern',
            tone: 'purple',
            role: 'lookup',
            why: 'The front is the highest, leftmost lantern not yet dropped.',
          },
          {
            match: 'q = q[1:]',
            note: 'take it off the front',
            tone: 'purple',
            role: 'pop',
            why: 'Each lantern is dropped once.',
          },
          {
            match: 'cols[cur.c] = append(cols[cur.c], pt{cur.r, cur.node.Val})',
            note: 'drop it in its bucket, with its row',
            tone: 'orange',
            role: 'store',
            why: 'The row is kept so the bucket can be sorted later: 6 and 5 share row 2, column 0.',
          },
          {
            match: 'if cur.c < minC {',
            note: 'further left than before?',
            tone: 'blue',
            role: 'compare',
            why: 'The leftmost bucket is where reading starts.',
          },
          {
            match: 'minC = cur.c',
            note: 'new leftmost bucket',
            tone: 'blue',
            role: 'update',
            why: 'Lantern 4 makes it -2.',
          },
          {
            match: 'if cur.c > maxC {',
            note: 'further right than before?',
            tone: 'blue',
            role: 'compare',
            why: 'The rightmost bucket is where reading stops.',
          },
          {
            match: 'maxC = cur.c',
            note: 'new rightmost bucket',
            tone: 'blue',
            role: 'update',
            why: 'Lantern 7 makes it 2.',
          },
          {
            match: 'if cur.node.Left != nil {',
            note: 'has a left child?',
            tone: 'green',
            role: 'guard',
            why: 'Only real lanterns join the queue.',
          },
          {
            match: 'q = append(q, item{cur.node.Left, cur.r + 1, cur.c - 1})',
            note: 'left child: down one, left one',
            tone: 'green',
            role: 'push',
            why: 'Going down-left is one row lower and one column left.',
          },
          {
            match: 'if cur.node.Right != nil {',
            note: 'has a right child?',
            tone: 'green',
            role: 'guard',
            why: 'Same check for the right child.',
          },
          {
            match: 'q = append(q, item{cur.node.Right, cur.r + 1, cur.c + 1})',
            note: 'right child: down one, right one',
            tone: 'green',
            role: 'push',
            why: '5 under 3 lands at row 2, column 0, the same spot as 6.',
          },
          {
            match: 'var res [][]int',
            note: 'the answer, bucket by bucket',
            tone: 'pink',
            role: 'setup',
            why: 'Sorted buckets are added here left to right.',
          },
          {
            match: 'for c := minC; c <= maxC; c++ {',
            note: 'buckets −2 … 2 in order',
            tone: 'pink',
            role: 'loop',
            why: "Counting c up fixes the map's random order.",
          },
          {
            match: 'pts := cols[c]',
            note: "this bucket's lanterns",
            tone: 'orange',
            role: 'lookup',
            why: 'The pairs for one column, in queue order.',
          },
          {
            match: 'sort.Slice(pts, func(i, j int) bool {',
            note: 'sort the bucket',
            tone: 'purple',
            role: 'sort',
            why: 'The queue met 6 before 5 on row 2, but the rule wants the smaller number first.',
          },
          {
            match: 'if pts[i].row == pts[j].row {',
            note: 'same row?',
            tone: 'purple',
            role: 'compare',
            why: 'Only lanterns in the very same spot are ordered by number.',
          },
          {
            match: 'return pts[i].val < pts[j].val',
            note: 'same row: smaller value first (5 < 6)',
            tone: 'purple',
            role: 'compare',
            why: '5 and 6 share a spot, so 5 goes first.',
          },
          {
            match: 'return pts[i].row < pts[j].row',
            note: 'otherwise the upper row first',
            tone: 'blue',
            role: 'compare',
            why: 'Higher lanterns come first inside a bucket: 1 before 5 and 6.',
          },
          {
            match: 'vals := make([]int, len(pts))',
            note: 'just the numbers',
            tone: 'pink',
            role: 'setup',
            why: 'The answer wants values, not (row, value) pairs.',
          },
          {
            match: 'for i, p := range pts {',
            note: 'each sorted pair',
            tone: 'pink',
            role: 'loop',
            why: 'Copy the numbers in sorted order.',
          },
          {
            match: 'vals[i] = p.val',
            note: 'keep only the number',
            tone: 'pink',
            role: 'store',
            why: 'Bucket 0 becomes 1, 5, 6.',
          },
          {
            match: 'res = append(res, vals)',
            note: 'add this bucket',
            tone: 'pink',
            role: 'push',
            why: 'Buckets go in left to right.',
          },
          {
            match: 'return res',
            note: '[4] [2] [1 5 6] [3] [7]',
            tone: 'pink',
            role: 'result',
            why: 'Buckets left to right, each sorted top to bottom, ties by number.',
          },
        ],
        cost: {
          time: 'walk O(n) + sorting the buckets → O(n log n)',
          space: 'the queue and the buckets → O(n)',
        },
      },
    },
  ],
};

export default spec;
