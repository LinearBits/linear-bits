import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [3, 9, 20, null, null, 15, 7] → [[9], [3, 15], [20], [7]].
 * (3 on top; 9 and 20 under it; 15 and 7 under 20.)
 * Instrumented alternate, labels (column, row, order) in visit order (left before right):
 *   3 → (0, 0, #0) · 9 → (-1, 1, #1) · 20 → (1, 1, #2) · 15 → (0, 2, #3) · 7 → (2, 2, #4)
 * After the sort (column, then row, then order):
 *   (-1,1,#1) 9 · (0,0,#0) 3 · (0,2,#3) 15 · (1,1,#2) 20 · (2,2,#4) 7
 * Grouping: take 9 → [9]; column 0 → close [9]; 3 → [3]; 15 → [3 15]; column 1 → close [3 15];
 *   20 → [20]; column 2 → close [20]; 7 → [7]; after the loop close [7] → [[9] [3 15] [20] [7]].
 * On this tree no two coins share a column and row, so the order key never decides anything.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '3', x: 50, y: 8 },
    { id: '9', x: 26, y: 46 },
    { id: '20', x: 74, y: 46 },
    { id: '15', x: 56, y: 86 },
    { id: '7', x: 92, y: 86 },
  ],
  edges: [
    { from: '3', to: '9' },
    { from: '3', to: '20' },
    { from: '20', to: '15' },
    { from: '20', to: '7' },
  ],
};

/** column,row for each coin. */
const SPOT: Record<string, string> = {
  '3': '0,0',
  '9': '-1,1',
  '20': '1,1',
  '15': '0,2',
  '7': '2,2',
};

const PARENT: Record<string, string> = { '9': '3', '20': '3', '15': '20', '7': '20' };

/** Labelled coins green with their column,row tag; the coin in hand orange. */
function label(
  done: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags' | 'edges'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  for (const id of done) {
    nodes[id] = 'done';
    tones[id] = 'green';
    tags[id] = SPOT[id] ?? '';
  }
  const edges: NonNullable<GraphFrame['edges']> = [];
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
    tags[now] = SPOT[now] ?? '';
    const parent = PARENT[now];
    if (parent) edges.push({ from: parent, to: now, tone: 'orange', style: 'bold' });
  }
  return { nodes, tones, tags, edges };
}

const SORTED = [
  [-1, 1, 1, 9],
  [0, 0, 0, 3],
  [0, 2, 3, 15],
  [1, 1, 2, 20],
  [2, 2, 4, 7],
];

const labels = {
  kind: 'grid' as const,
  colLabels: ['col', 'row', '#', 'coin'],
  cells: SORTED,
};

const spec: ScribbleSpec = {
  itemId: 'prep-trees-print-vertical',
  solution: {
    approachId: 'depth-first-global-coordinate-sort',
    label: 'Depth-first global coordinate sort',
    file: 'variants/depth-first-global-coordinate-sort.go',
  },
  title: 'Print Vertical by sorting labels',
  kicker: 'Tag every coin with its column and row, sort all the tags, then cut into slots',
  steps: [
    {
      id: 'story',
      label: 'Coin slots',
      title: 'Drop every coin into its slot',
      tone: 'teal',
      body: [
        'Five numbered coins hang on a tree. Under the tree is a row of [[teal|slots]], one per column. Each coin drops straight down into the slot under it.',
        'Read the slots from left to right. Inside a slot, coins go **top to bottom**; two coins on the same row and slot go left to right.',
      ],
      note: 'The top coin is column 0. A left child sits one column to the left (−1), a right child one to the right (+1).',
      scene: {
        kind: 'story',
        headline: 'Tree [3, 9, 20, -, -, 15, 7]',
        props: [
          { icon: 'tree', label: 'Coin tree', sub: '5 coins', tone: 'teal', badge: '5' },
          { icon: 'box', label: 'Slots', sub: 'one per column', tone: 'orange' },
          { icon: 'scroll', label: 'Answer', sub: 'slots left → right', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'drop down', tone: 'faint' },
          { from: 1, to: 2, label: 'read out', tone: 'faint', dashed: true },
        ],
        footer: 'This time: label every coin, then sort all the labels.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Walk in order, or sort afterwards?',
      tone: 'pink',
      body: [
        'The main way walks row by row with a queue, so coins arrive in slot order and are just appended.',
        'This way walks in **any** order, here a deep walk, left first. Each coin gets a [[pink|label]]: its column, its row and a visit number. Then one [[green|sort]] puts every label in place. Easy to get right, but sorting n labels is slower than n appends.',
      ],
      note: 'No queue and no map: one list of labels, sorted once.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill the slots',
        cards: [
          {
            title: 'Row by row',
            lines: ['queue: top row first', 'append to the slot', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'building',
          },
          {
            title: 'Label and sort',
            lines: [
              'deep walk labels coins',
              'sort: column, row, visit #',
              'cut where columns change',
            ],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow label and sort. n = number of coins.',
      },
    },
    {
      id: 'idea',
      label: 'Column, then row',
      title: 'A label says where a coin hangs',
      tone: 'orange',
      body: [
        'Going down-left: row + 1, column − 1. Going down-right: row + 1, column + 1. The tags show [[orange|column,row]].',
        'Sorting by column first groups each slot together. Inside a slot, the smaller row is higher up, so it comes first.',
      ],
      note: 'Two coins with the same column and row are put left before right by their visit number: the deep walk meets the left one first.',
      scene: {
        ...tree,
        headline: 'Tags = column,row',
        frames: [
          {
            hint: 'Every coin’s column,row. The top coin 3 is at 0,0.',
            tags: SPOT,
          },
          {
            hint: 'Column 0 holds 3 (row 0) and 15 (row 2): row 0 is higher, so 3 goes first.',
            tags: SPOT,
            nodes: { '3': 'current', '15': 'current' },
            tones: { '3': 'purple', '15': 'purple' },
            edges: [
              { from: '3', to: '20', tone: 'purple' },
              { from: '20', to: '15', tone: 'purple' },
            ],
            say: { text: 'same column: the smaller row wins', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Label every coin',
      title: 'A deep walk writes the labels',
      tone: 'green',
      body: [
        'visit(node, row, column) writes a label for the coin, adds 1 to order, then visits the left child and the right child, one row down.',
        'The deep walk meets the coins as 3, 9, 20, 15, 7. That order does not matter: the sort fixes it.',
      ],
      note: 'Green = labelled. Orange = the coin in hand. Tags = column,row.',
      scene: {
        ...tree,
        headline: 'Labels written in visit order',
        frames: [
          {
            hint: 'Start: visit(3, row 0, column 0) with order = 0 and no labels.',
            ...label([], null),
            board: [{ label: 'labels', value: '0' }],
          },
          {
            hint: 'Coin 3: label column 0, row 0, #0. Then go left.',
            ...label([], '3'),
            board: [
              { label: 'label', value: 'col 0 · row 0 · #0', tone: 'orange' },
              { label: 'labels', value: '1' },
            ],
          },
          {
            hint: 'Coin 9: column −1, row 1, #1. It has no kids, so go back up.',
            ...label(['3'], '9'),
            board: [
              { label: 'label', value: 'col -1 · row 1 · #1', tone: 'orange' },
              { label: 'labels', value: '2' },
            ],
          },
          {
            hint: 'Then 3’s right: coin 20 gets column 1, row 1, #2. Go left.',
            ...label(['3', '9'], '20'),
            board: [
              { label: 'label', value: 'col 1 · row 1 · #2', tone: 'orange' },
              { label: 'labels', value: '3' },
            ],
          },
          {
            hint: 'Coin 15: column 0, row 2, #3.',
            ...label(['3', '9', '20'], '15'),
            board: [
              { label: 'label', value: 'col 0 · row 2 · #3', tone: 'orange' },
              { label: 'labels', value: '4' },
            ],
          },
          {
            hint: 'Coin 7: column 2, row 2, #4. Five labels, one per coin.',
            ...label(['3', '9', '20', '15'], '7'),
            board: [
              { label: 'label', value: 'col 2 · row 2 · #4', tone: 'orange' },
              { label: 'labels', value: '5', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Sort the labels',
      title: 'One sort puts every coin in place',
      tone: 'purple',
      body: [
        'sort.Slice compares two labels by **column**; if those tie, by **row**; if those tie too, by visit number.',
        'After the sort, each slot’s coins sit next to each other, top to bottom: [[purple|3 before 15]].',
      ],
      note: 'One label per line: col, row, visit #, then the coin.',
      scene: {
        ...labels,
        headline: 'The list of labels',
        cells: [
          [0, 0, 0, 3],
          [-1, 1, 1, 9],
          [1, 1, 2, 20],
          [0, 2, 3, 15],
          [2, 2, 4, 7],
        ],
        frames: [
          {
            hint: 'Before the sort: labels in visit order, 3, 9, 20, 15, 7.',
            marks: [{ r: 0, c: 2, r2: 4, tone: 'yellow', style: 'fill' }],
            board: [{ label: 'order', value: 'visit order' }],
          },
          {
            hint: 'After the sort: columns −1, 0, 0, 1, 2 from top to bottom.',
            values: SORTED,
            fresh: true,
            marks: [{ r: 0, c: 0, r2: 4, tone: 'blue', style: 'fill' }],
            board: [{ label: 'sorted by', value: 'col → row → #', tone: 'blue' }],
          },
          {
            hint: 'Column 0 is a tie: row 0 (coin 3) comes before row 2 (coin 15).',
            marks: [
              { r: 1, c: 0, r2: 2, c2: 3, tone: 'purple', style: 'fill' },
              { r: 1, c: 1, r2: 2, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'column 0', value: '3, then 15', tone: 'purple' }],
          },
        ],
      },
    },
    {
      id: 'group',
      label: 'Cut into slots',
      title: 'Cut the list where the column changes',
      tone: 'green',
      body: [
        'Walk the sorted labels, adding each coin to a current list. When the column changes, the current list is a finished slot: [[green|close it]] into result and start a new one.',
        'After the loop, the last list is closed too.',
      ],
      note: 'currentColumn starts as the first label’s column, so the first coin never closes an empty list.',
      scene: {
        ...labels,
        headline: 'Sorted labels, read top to bottom',
        frames: [
          {
            hint: 'Start: currentColumn = −1 (the first label’s column), current list empty.',
            board: [
              { label: 'column', value: '-1' },
              { label: 'current', value: '[]' },
              { label: 'lists', value: '0' },
            ],
          },
          {
            hint: 'Coin 9, column −1: the same column. current = [9].',
            marks: [{ r: 0, c: 0, c2: 3, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'column', value: '-1' },
              { label: 'current', value: '[9]', tone: 'pink' },
              { label: 'lists', value: '0' },
            ],
          },
          {
            hint: 'Coin 3 is in column 0, a new column: close [9] into result. current = [3].',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'faint', style: 'done' },
              { r: 1, c: 0, c2: 3, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'column', value: '0', tone: 'orange' },
              { label: 'current', value: '[3]', tone: 'pink' },
              { label: 'lists', value: '1' },
            ],
          },
          {
            hint: 'Coin 15, column 0 again: current = [3, 15].',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'faint', style: 'done' },
              { r: 1, c: 0, r2: 2, c2: 3, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'column', value: '0' },
              { label: 'current', value: '[3 15]', tone: 'pink' },
              { label: 'lists', value: '1' },
            ],
          },
          {
            hint: 'Coin 20, column 1: close [3, 15]. current = [20].',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 3, tone: 'faint', style: 'done' },
              { r: 3, c: 0, c2: 3, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'column', value: '1', tone: 'orange' },
              { label: 'current', value: '[20]', tone: 'pink' },
              { label: 'lists', value: '2' },
            ],
          },
          {
            hint: 'Coin 7, column 2: close [20]. current = [7].',
            marks: [
              { r: 0, c: 0, r2: 3, c2: 3, tone: 'faint', style: 'done' },
              { r: 4, c: 0, c2: 3, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'column', value: '2', tone: 'orange' },
              { label: 'current', value: '[7]', tone: 'pink' },
              { label: 'lists', value: '3' },
            ],
          },
          {
            hint: 'No labels left: the loop ends, and the last list [7] is closed too.',
            marks: [{ r: 0, c: 0, r2: 4, c2: 3, tone: 'faint', style: 'done' }],
            board: [
              { label: 'column', value: '2' },
              { label: 'current', value: '[7] → closed' },
              { label: 'lists', value: '4', tone: 'green' },
            ],
            say: { text: 'four columns, four lists', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the slots from left to right',
      tone: 'pink',
      body: [
        'The four lists are the slots from column −1 to column 2: **9 | 3, 15 | 20 | 7**. Slot 0 reads [[pink|3 above 15]], as the row key promised.',
      ],
      note: 'printVertical([3, 9, 20, null, null, 15, 7]) → [ [9], [3, 15], [20], [7] ].',
      scene: {
        kind: 'grid',
        headline: 'Slots: one column each, top to bottom',
        rowLabels: ['1st', '2nd'],
        colLabels: ['-1', '0', '1', '2'],
        cells: [
          [9, 3, 20, 7],
          ['', 15, '', ''],
        ],
        frames: [
          {
            hint: 'One list per slot, left to right. Slot 0 holds two coins, top to bottom.',
            marks: [
              { r: 0, c: 0, r2: 0, c2: 3, tone: 'pink', style: 'fill' },
              { r: 1, c: 1, tone: 'pink', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '9 | 3 15 | 20 | 7', tone: 'pink' }],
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
        'visit writes one verticalEntry per coin. sort.Slice orders them by column, row and visit order. The last loop cuts the sorted list into one slice per column.',
      ],
      note: 'The final append after the loop closes the last column, which no later column change would close.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\ntype verticalEntry struct {\n\tcolumn int\n\trow    int\n\torder  int\n\tvalue  int\n}\n\nfunc printVertical(root *TreeNode) [][]int {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tentries := make([]verticalEntry, 0)\n\torder := 0\n\tvar visit func(*TreeNode, int, int)\n\tvisit = func(node *TreeNode, row int, column int) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tentries = append(entries, verticalEntry{column, row, order, node.Val})\n\t\torder++\n\t\tvisit(node.Left, row+1, column-1)\n\t\tvisit(node.Right, row+1, column+1)\n\t}\n\tvisit(root, 0, 0)\n\tsort.Slice(entries, func(i, j int) bool {\n\t\tif entries[i].column != entries[j].column {\n\t\t\treturn entries[i].column < entries[j].column\n\t\t}\n\t\tif entries[i].row != entries[j].row {\n\t\t\treturn entries[i].row < entries[j].row\n\t\t}\n\t\treturn entries[i].order < entries[j].order\n\t})\n\tresult := make([][]int, 0)\n\tcurrentColumn := entries[0].column\n\tcurrentValues := make([]int, 0)\n\tfor _, entry := range entries {\n\t\tif entry.column != currentColumn {\n\t\t\tresult = append(result, currentValues)\n\t\t\tcurrentColumn = entry.column\n\t\t\tcurrentValues = make([]int, 0)\n\t\t}\n\t\tcurrentValues = append(currentValues, entry.value)\n\t}\n\tresult = append(result, currentValues)\n\treturn result\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree?',
            tone: 'yellow',
            role: 'guard',
            why: 'The grouping below reads entries[0], so an empty tree must stop here.',
          },
          {
            match: 'return nil',
            note: 'no slots',
            tone: 'yellow',
            role: 'result',
            why: 'No coins to drop.',
          },
          {
            match: 'entries := make([]verticalEntry, 0)',
            note: 'one list of labels',
            tone: 'green',
            role: 'setup',
            why: 'No queue and no map: every coin’s label goes in one list, sorted once at the end.',
          },
          {
            match: 'order := 0',
            note: 'the visit counter',
            tone: 'yellow',
            role: 'setup',
            why: 'Breaks ties between coins on the same column and row, left before right.',
          },
          {
            match: 'var visit func(*TreeNode, int, int)',
            note: 'name the deep walk',
            tone: 'orange',
            role: 'setup',
            why: 'Declaring visit first lets the closure call itself.',
          },
          {
            match: 'visit = func(node *TreeNode, row int, column int) {',
            note: 'visit: label, then left, then right',
            tone: 'orange',
            role: 'recurse',
            why: 'Any walk order works, because the sort fixes it afterwards.',
          },
          {
            match: 'if node == nil {',
            note: 'no coin here',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty spot writes no label.',
          },
          {
            match: 'return',
            note: 'back up',
            tone: 'yellow',
            role: 'guard',
            why: 'Nothing below an empty spot.',
          },
          {
            match: 'entries = append(entries, verticalEntry{column, row, order, node.Val})',
            note: 'write this coin’s label',
            tone: 'green',
            role: 'push',
            why: 'The label holds everything the sort needs: 15 gets (0, 2, #3).',
          },
          {
            match: 'order++',
            note: 'the next coin gets the next #',
            tone: 'yellow',
            role: 'update',
            why: 'Left is visited before right, so smaller numbers mean further left.',
          },
          {
            match: 'visit(node.Left, row+1, column-1)',
            note: 'left: a row down, a column left',
            tone: 'orange',
            role: 'recurse',
            why: '9 hangs at column −1, row 1.',
          },
          {
            match: 'visit(node.Right, row+1, column+1)',
            note: 'right: a row down, a column right',
            tone: 'orange',
            role: 'recurse',
            why: '20 hangs at column 1, row 1.',
          },
          {
            match: 'visit(root, 0, 0)',
            note: 'top coin: column 0, row 0',
            tone: 'orange',
            role: 'recurse',
            why: 'One walk labels all 5 coins, in the order 3, 9, 20, 15, 7.',
          },
          {
            match: 'sort.Slice(entries, func(i, j int) bool {',
            note: 'sort every label at once',
            tone: 'purple',
            role: 'sort',
            why: 'One sort of n labels, n log n, replaces walking in the right order.',
          },
          {
            match: 'if entries[i].column != entries[j].column {',
            note: 'different slots?',
            tone: 'blue',
            role: 'compare',
            why: 'Column decides first, so each slot’s coins end up side by side.',
          },
          {
            match: 'return entries[i].column < entries[j].column',
            note: 'column first…',
            tone: 'blue',
            role: 'compare',
            why: 'Slots are read from left to right.',
          },
          {
            match: 'if entries[i].row != entries[j].row {',
            note: 'same slot, different rows?',
            tone: 'purple',
            role: 'compare',
            why: 'Inside a slot, higher coins come first.',
          },
          {
            match: 'return entries[i].row < entries[j].row',
            note: '…then row…',
            tone: 'purple',
            role: 'compare',
            why: '3 (row 0) goes before 15 (row 2) in slot 0.',
          },
          {
            match: 'return entries[i].order < entries[j].order',
            note: '…then visit order',
            tone: 'yellow',
            role: 'compare',
            why: 'Same slot and row: left before right. On this tree it never decides.',
          },
          {
            match: 'result := make([][]int, 0)',
            note: 'the slots, none yet',
            tone: 'pink',
            role: 'setup',
            why: 'One list per column, closed as the column changes.',
          },
          {
            match: 'currentColumn := entries[0].column',
            note: 'start in the first label’s slot',
            tone: 'pink',
            role: 'setup',
            why: 'Starting here means the first coin never closes an empty list.',
          },
          {
            match: 'currentValues := make([]int, 0)',
            note: 'the slot being filled',
            tone: 'green',
            role: 'setup',
            why: 'Coins collect here until the column changes.',
          },
          {
            match: 'for _, entry := range entries {',
            note: 'walk the sorted labels',
            tone: 'green',
            role: 'loop',
            why: 'After the sort, one pass is enough to cut the slots apart.',
          },
          {
            match: 'if entry.column != currentColumn {',
            note: 'a new column starts here',
            tone: 'pink',
            role: 'compare',
            why: 'The sort put each column’s coins together, so a change means the old slot is done.',
          },
          {
            match: 'result = append(result, currentValues)',
            note: 'close the finished column',
            tone: 'pink',
            role: 'push',
            why: '[9] closes when 3 arrives in column 0.',
          },
          {
            match: 'currentColumn = entry.column',
            note: 'move to the new slot',
            tone: 'pink',
            role: 'update',
            why: 'Later coins are compared with this column.',
          },
          {
            match: 'currentValues = make([]int, 0)',
            note: 'a fresh list',
            tone: 'green',
            role: 'setup',
            why: 'A new slice, so the closed slot is not changed by later appends.',
          },
          {
            match: 'currentValues = append(currentValues, entry.value)',
            note: 'add the coin to the current list',
            tone: 'green',
            role: 'push',
            why: 'Coins arrive top to bottom, so 3 then 15.',
          },
          {
            match: 'result = append(result, currentValues)',
            note: 'after the loop: close the last column',
            tone: 'pink',
            role: 'push',
            why: 'No later column change would close [7], so it is closed here.',
          },
          {
            match: 'return result',
            note: 'slots, left to right',
            tone: 'pink',
            role: 'result',
            why: 'Four slots: 9 | 3, 15 | 20 | 7.',
          },
        ],
        cost: {
          time: 'sorting all n labels → O(n log n)',
          space: 'one label per coin, plus the lists → O(n)',
        },
      },
    },
  ],
};

export default spec;
