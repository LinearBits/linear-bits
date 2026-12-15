import type { GraphScene, GridFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 6, 5, 7] → [[4], [2], [1, 5, 6], [3], [7]].
 * (1 on top; 2 and 3 under it; 4, 6 under 2; 5, 7 under 3.)
 * Instrumented depth-first variant, visits (value row col), the call chain, minC..maxC after:
 *   1 r0 c0    [1]       0..0     col 0 = (0,1)
 *   2 r1 c-1   [1 2]     -1..0
 *   4 r2 c-2   [1 2 4]   -2..0
 *   6 r2 c0    [1 2 6]   -2..0    col 0 = (0,1) (2,6)
 *   3 r1 c1    [1 3]     -2..1    (row 1 arrives after two row-2 lanterns)
 *   5 r2 c0    [1 3 5]   -2..1    col 0 = (0,1) (2,6) (2,5)
 *   7 r2 c2    [1 3 7]   -2..2
 * Sort each column by (row, value): col 0 → (0,1) (2,5) (2,6); the others hold one entry.
 * Result [[4] [2] [1 5 6] [3] [7]]. Go's sort.Slice agrees: no two entries share (row, value).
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

const VISIT = { '1': '#1', '2': '#2', '4': '#3', '6': '#4', '3': '#5', '5': '#6', '7': '#7' };

const _ = '';

const bucketLabels = {
  rowLabels: ['1st', '2nd', '3rd'],
  colLabels: ['-2', '-1', '0', '1', '2'],
};

function buckets(
  hint: string,
  values: (number | string)[][],
  chain: string[],
  minMax: string,
  took: string | null,
  extra: Omit<GridFrame, 'hint' | 'values' | 'strip' | 'board'> = {},
): GridFrame {
  return {
    hint,
    values,
    ...extra,
    strip: { label: 'stack', items: chain },
    board: [
      ...(took ? [{ label: 'visit', value: took, tone: 'orange' as const }] : []),
      { label: 'minC..maxC', value: minMax, tone: 'blue' },
    ],
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-vertical-order-traversal-of-a-binary-tree',
  solution: {
    approachId: 'depth-first-coordinate-sorting',
    label: 'Depth-first coordinate sorting',
    file: 'variants/depth-first-coordinate-sorting.go',
  },
  title: 'Vertical Traversal by diving first',
  kicker: 'Dive down each branch, drop every lantern in its bucket, then sort the buckets',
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
        footer: 'This time: dive down each branch, then sort every bucket.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Floor by floor, or dive first?',
      tone: 'pink',
      body: [
        'The main way walks the tree **floor by floor** with a queue, so each bucket fills from the top down; the sort at the end mostly settles ties.',
        'This way walks with a recursive dive: me, then my whole left side, then my right side, carrying each lantern’s row and column. Rows can now arrive in any order, so the [[purple|sort by (row, value)]] does all the ordering.',
      ],
      note: 'Both sort the buckets, so both cost O(n log n). The dive needs no queue, only the chain of calls.',
      scene: {
        kind: 'cards',
        headline: 'Two walks, the same sort',
        cards: [
          {
            title: 'Floor by floor',
            lines: ['a queue, row by row', 'then sort each bucket', 'the main way'],
            value: 'O(n log n)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Dive first',
            lines: [
              'me, left side, right side',
              'note (row, value) per bucket',
              'sort decides the order',
            ],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the dive.',
      },
    },
    {
      id: 'dive',
      label: 'Spots and the dive',
      title: 'Every lantern gets a spot',
      tone: 'blue',
      body: [
        'Each lantern gets a row r (how far down) and a column c: down-left is c − 1, down-right is c + 1. [[red|6]] and [[red|5]] both land on **row 2, column 0**.',
        'The dive visits 1, 2, 4, 6, then 3, 5, 7. Lanterns 4 and 6 on row 2 come **before** 3 on row 1, so the visit order is not top to bottom.',
      ],
      note: 'In this tree each bucket still happens to fill top down, but the dive does not promise that. The sort checks rows first.',
      scene: {
        ...tree,
        headline: 'Row and column, then visit order',
        frames: [
          {
            hint: 'Each tag reads row then column: 6 sits at r2c0, row 2 and column 0.',
            tags: SPOTS,
            nodes: { '6': 'current', '5': 'current' },
            tones: { '6': 'red', '5': 'red' },
            say: { text: '6 and 5: same row, same column', tone: 'red' },
          },
          {
            hint: 'Tags = visit order: dive left first. 4 (#3) and 6 (#4) are visited before 3 (#5).',
            tags: VISIT,
            nodes: { '4': 'visited', '6': 'visited', '3': 'current' },
            tones: { '3': 'orange' },
            edges: [
              { from: '1', to: '2', tone: 'blue', style: 'bold' },
              { from: '2', to: '4', tone: 'blue', style: 'bold' },
              { from: '2', to: '6', tone: 'blue', style: 'bold' },
            ],
            say: { text: 'row 2 shows up before row 1', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fill the buckets',
      title: 'Dive down, drop each lantern in',
      tone: 'green',
      body: [
        'At each lantern: drop a (row, value) note into its column’s bucket, stretch [[blue|minC..maxC]] if the column is new, then dive into the left child (c − 1) and then the right child (c + 1).',
        'The [[purple|stack]] is the chain of calls still open, from the top lantern down.',
      ],
      note: 'Grid columns are buckets −2..2. Each bucket fills in the order the dive reaches it.',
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
            'Start: empty buckets. The dive begins at lantern 1, row 0, column 0.',
            [
              [_, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            [],
            '0..0',
            null,
          ),
          buckets(
            'Visit 1 (r0 c0): into bucket 0. Then dive left.',
            [
              [_, _, 1, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            ['1'],
            '0..0',
            '1 r0 c0',
            { marks: [{ r: 0, c: 2, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Visit 2 (r1 c−1): into bucket −1. Dive left again.',
            [
              [_, 2, 1, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            ['1', '2'],
            '-1..0',
            '2 r1 c-1',
            { marks: [{ r: 0, c: 1, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Visit 4 (r2 c−2): bucket −2, the leftmost so far. 4 has no children: back up to 2.',
            [
              [4, 2, 1, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            ['1', '2', '4'],
            '-2..0',
            '4 r2 c-2',
            { marks: [{ r: 0, c: 0, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Visit 6, 2’s right child (r2 c0). Bucket 0 already holds 1, so 6 goes 2nd.',
            [
              [4, 2, 1, _, _],
              [_, _, 6, _, _],
              [_, _, _, _, _],
            ],
            ['1', '2', '6'],
            '-2..0',
            '6 r2 c0',
            { marks: [{ r: 1, c: 2, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Left side done. Visit 3 (r1 c1): bucket +1. A row-1 lantern, after two from row 2.',
            [
              [4, 2, 1, 3, _],
              [_, _, 6, _, _],
              [_, _, _, _, _],
            ],
            ['1', '3'],
            '-2..1',
            '3 r1 c1',
            { marks: [{ r: 0, c: 3, tone: 'orange', style: 'ring' }] },
          ),
          buckets(
            'Visit 5 (r2 c0): bucket 0 again, after 6. Same row as 6, but 5 is smaller.',
            [
              [4, 2, 1, 3, _],
              [_, _, 6, _, _],
              [_, _, 5, _, _],
            ],
            ['1', '3', '5'],
            '-2..1',
            '5 r2 c0',
            {
              marks: [
                { r: 2, c: 2, tone: 'orange', style: 'ring' },
                { r: 1, c: 2, r2: 2, tone: 'red', style: 'fill' },
              ],
            },
          ),
          buckets(
            'Visit 7 (r2 c2): bucket +2, the rightmost. The dive is over.',
            [
              [4, 2, 1, 3, 7],
              [_, _, 6, _, _],
              [_, _, 5, _, _],
            ],
            ['1', '3', '7'],
            '-2..2',
            '7 r2 c2',
            { marks: [{ r: 0, c: 4, tone: 'orange', style: 'ring' }] },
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
        'For c from minC to maxC, sort that bucket’s notes: smaller **row** first; same row, smaller **value** first.',
        'Buckets −2, −1, +1 and +2 hold one lantern each, so nothing moves. Only bucket 0 changes.',
      ],
      note: 'The row in each note is what makes the dive safe: any lantern that arrived too early is put back in its place.',
      scene: {
        kind: 'array',
        headline: 'Bucket 0 as (row, value) notes',
        rows: [
          { label: 'row', values: [0, 2, 2] },
          { label: 'value', values: [1, 6, 5] },
        ],
        frames: [
          {
            hint: 'Bucket 0 in visit order: (0, 1), (2, 6), (2, 5).',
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
        'The same answer as the floor-by-floor walk: the sort makes the visit order not matter.',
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
        'visit drops a (row, value) note into its column’s bucket, stretches minColumn..maxColumn, then dives left and right. The last loop sorts each bucket and copies out the values.',
      ],
      note: 'A Go map has no order, so the code walks the columns from minColumn to maxColumn instead of ranging over the map.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\ntype coordinateEntry struct {\n\trow   int\n\tvalue int\n}\n\nfunc verticalTraversal(root *TreeNode) [][]int {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tcolumns := map[int][]coordinateEntry{}\n\tminColumn, maxColumn := 0, 0\n\tvar visit func(*TreeNode, int, int)\n\tvisit = func(node *TreeNode, row int, column int) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tcolumns[column] = append(columns[column], coordinateEntry{row, node.Val})\n\t\tif column < minColumn {\n\t\t\tminColumn = column\n\t\t}\n\t\tif column > maxColumn {\n\t\t\tmaxColumn = column\n\t\t}\n\t\tvisit(node.Left, row+1, column-1)\n\t\tvisit(node.Right, row+1, column+1)\n\t}\n\tvisit(root, 0, 0)\n\tresult := make([][]int, 0, maxColumn-minColumn+1)\n\tfor column := minColumn; column <= maxColumn; column++ {\n\t\tentries := columns[column]\n\t\tsort.Slice(entries, func(i, j int) bool {\n\t\t\tif entries[i].row != entries[j].row {\n\t\t\t\treturn entries[i].row < entries[j].row\n\t\t\t}\n\t\t\treturn entries[i].value < entries[j].value\n\t\t})\n\t\tvalues := make([]int, len(entries))\n\t\tfor i, entry := range entries {\n\t\t\tvalues[i] = entry.value\n\t\t}\n\t\tresult = append(result, values)\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree?',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty tree has no lanterns to drop.',
          },
          {
            match: 'return nil',
            note: 'empty tree: nil',
            tone: 'yellow',
            role: 'result',
            why: 'No buckets at all.',
          },
          {
            match: 'columns := map[int][]coordinateEntry{}',
            note: 'buckets: column → (row, value) notes',
            tone: 'orange',
            role: 'setup',
            why: 'Columns can be negative, so a map holds the buckets; each note keeps its row for the sort.',
          },
          {
            match: 'minColumn, maxColumn := 0, 0',
            note: 'leftmost and rightmost bucket',
            tone: 'blue',
            role: 'setup',
            why: 'The map has no order, so the column range is tracked for the read-out.',
          },
          {
            match: 'var visit func(*TreeNode, int, int)',
            note: 'name the dive',
            tone: 'green',
            role: 'setup',
            why: 'Declaring visit first lets the closure call itself.',
          },
          {
            match: 'visit = func(node *TreeNode, row int, column int) {',
            note: 'visit: me, then left, then right',
            tone: 'green',
            role: 'recurse',
            why: 'The dive needs no queue, but rows arrive out of order, so the sort must fix them.',
          },
          {
            match: 'if node == nil {',
            note: 'no lantern here',
            tone: 'yellow',
            role: 'guard',
            why: 'Empty spots drop nothing.',
          },
          {
            match: 'return',
            note: 'back up',
            tone: 'yellow',
            role: 'guard',
            why: 'Nothing below an empty spot.',
          },
          {
            match: 'columns[column] = append(columns[column], coordinateEntry{row, node.Val})',
            note: 'drop it in its bucket, with its row',
            tone: 'orange',
            role: 'push',
            why: '4 and 6 (row 2) are dropped before 3 (row 1); the saved row lets the sort reorder them.',
          },
          {
            match: 'if column < minColumn {',
            note: 'a new leftmost bucket',
            tone: 'blue',
            role: 'compare',
            why: 'Lantern 4 stretches the range to −2.',
          },
          {
            match: 'minColumn = column',
            note: 'stretch left',
            tone: 'blue',
            role: 'update',
            why: 'The read-out starts here.',
          },
          {
            match: 'if column > maxColumn {',
            note: 'a new rightmost bucket',
            tone: 'blue',
            role: 'compare',
            why: 'Lantern 7 stretches the range to 2.',
          },
          {
            match: 'maxColumn = column',
            note: 'stretch right',
            tone: 'blue',
            role: 'update',
            why: 'The read-out stops here.',
          },
          {
            match: 'visit(node.Left, row+1, column-1)',
            note: 'dive left: down one, left one',
            tone: 'green',
            role: 'recurse',
            why: 'The whole left side is visited before the right.',
          },
          {
            match: 'visit(node.Right, row+1, column+1)',
            note: 'then right: down one, right one',
            tone: 'green',
            role: 'recurse',
            why: '5 lands on row 2, column 0, the same spot as 6.',
          },
          {
            match: 'visit(root, 0, 0)',
            note: 'start at the top: row 0, column 0',
            tone: 'teal',
            role: 'recurse',
            why: 'One dive fills every bucket before any sorting.',
          },
          {
            match: 'result := make([][]int, 0, maxColumn-minColumn+1)',
            note: 'room for every bucket',
            tone: 'pink',
            role: 'setup',
            why: 'The range is known now: 5 buckets.',
          },
          {
            match: 'for column := minColumn; column <= maxColumn; column++ {',
            note: 'buckets −2 … 2 in order',
            tone: 'pink',
            role: 'loop',
            why: 'A Go map has no order, so the columns are counted through by hand.',
          },
          {
            match: 'entries := columns[column]',
            note: 'this bucket’s notes',
            tone: 'orange',
            role: 'lookup',
            why: 'They sit in dive order, not top to bottom.',
          },
          {
            match: 'sort.Slice(entries, func(i, j int) bool {',
            note: 'sort the bucket by (row, value)',
            tone: 'purple',
            role: 'sort',
            why: 'Here the sort does all the ordering, O(n log n) like the main way.',
          },
          {
            match: 'if entries[i].row != entries[j].row {',
            note: 'different rows?',
            tone: 'blue',
            role: 'compare',
            why: 'The dive does not promise top-down order, so rows are checked first.',
          },
          {
            match: 'return entries[i].row < entries[j].row',
            note: 'the upper row first',
            tone: 'blue',
            role: 'compare',
            why: 'Lantern 1 (row 0) goes before 5 and 6.',
          },
          {
            match: 'return entries[i].value < entries[j].value',
            note: 'same row: smaller value first (5 < 6)',
            tone: 'purple',
            role: 'compare',
            why: '6 was dropped before 5, so this tie-break moves 5 ahead.',
          },
          {
            match: 'values := make([]int, len(entries))',
            note: 'a plain list for this bucket',
            tone: 'pink',
            role: 'setup',
            why: 'The answer wants values only.',
          },
          {
            match: 'for i, entry := range entries {',
            note: 'copy each note’s value',
            tone: 'pink',
            role: 'loop',
            why: 'The notes are sorted, so copying keeps the order.',
          },
          {
            match: 'values[i] = entry.value',
            note: 'keep just the lantern',
            tone: 'pink',
            role: 'store',
            why: 'The row was only needed for the sort.',
          },
          {
            match: 'result = append(result, values)',
            note: 'add the bucket',
            tone: 'pink',
            role: 'push',
            why: 'Buckets are added left to right.',
          },
          {
            match: 'return result',
            note: 'buckets, left to right',
            tone: 'pink',
            role: 'result',
            why: 'Five buckets: 4 | 2 | 1, 5, 6 | 3 | 7.',
          },
        ],
        cost: {
          time: 'the dive O(n) + sorting the buckets → O(n log n)',
          space: 'the buckets O(n) + the chain of calls O(h)',
        },
      },
    },
  ],
};

export default spec;
