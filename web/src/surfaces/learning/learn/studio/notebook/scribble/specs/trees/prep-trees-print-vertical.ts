import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [3, 9, 20, null, null, 15, 7] → [[9], [3, 15], [20], [7]].
 * (3 on top; 9 and 20 under it; 15 and 7 under 20.)
 * Instrumented catalog solution, BFS pops (value:col) and the queue after children join:
 *   pop 3:0    q [9:-1 20:1]   cols {0:[3]}                     minC..maxC 0..0
 *   pop 9:-1   q [20:1]        cols {-1:[9]}                    -1..0
 *   pop 20:1   q [15:0 7:2]    cols {1:[20]}                    -1..1
 *   pop 15:0   q [7:2]         cols {0:[3 15]}                  -1..1
 *   pop 7:2    q []            cols {2:[7]}                     -1..2
 *   c = -1..2 → [[9] [3 15] [20] [7]]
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

const COLS = { '3': '0', '9': '-1', '20': '+1', '15': '0', '7': '+2' };

/** Dropped coins green, coins waiting in line yellow, the coin in hand orange. Tags = column. */
function drop(
  dropped: string[],
  waiting: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of waiting) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
  for (const id of dropped) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, tags: COLS };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-print-vertical',
  title: 'How Print Vertical works',
  kicker: 'Coins hang on a tree; each one drops straight down into the slot below it',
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
        footer: 'An empty tree gives nil.',
      },
    },
    {
      id: 'columns',
      label: 'Number the columns',
      title: 'Every coin gets a column',
      tone: 'blue',
      body: [
        'Start with [[blue|0]] at the top. Going down-left subtracts 1, going down-right adds 1. The tags show each coin’s column.',
        'Coin 15 is 20’s left child: +1 − 1 = 0. So 15 lands in the **same slot** as the top coin 3, underneath it.',
      ],
      note: 'Columns here run from −1 to +2: four slots.',
      scene: {
        ...tree,
        headline: 'Tags = column (top coin = 0)',
        frames: [
          {
            hint: 'Left child: column − 1. Right child: column + 1.',
            tags: COLS,
          },
          {
            hint: 'Column 0 holds 3 and 15: 3 on the top row, 15 two rows lower.',
            tags: COLS,
            nodes: { '3': 'current', '15': 'current' },
            tones: { '3': 'purple', '15': 'purple' },
            edges: [
              { from: '3', to: '20', tone: 'purple' },
              { from: '20', to: '15', tone: 'purple' },
            ],
            say: { text: 'slot 0 must read 3, then 15', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'floor-by-floor',
      label: 'Row by row',
      title: 'Visit the coins top row first',
      tone: 'pink',
      body: [
        'A **deep** walk (all the way down one side first) can reach a low coin before a higher coin of the same column, on bigger trees. Then every slot needs sorting.',
        'A **row-by-row** walk, top row first and left to right, meets the coins in exactly slot order. It uses a [[purple|queue]]: join at the back, leave from the front.',
      ],
      note: 'In this small tree both walks happen to agree; on taller trees they don’t.',
      scene: {
        kind: 'cards',
        headline: 'In a slot: top to bottom, left to right',
        cards: [
          {
            title: 'Deep walk',
            lines: ['may find low coins first', 'needs a sort afterwards'],
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Row by row',
            lines: ['top row first', 'left to right in a row', 'just append to the slot'],
            tone: 'green',
            icon: 'building',
            wins: true,
          },
        ],
        footer: 'Each queue entry holds a coin and its column, like 9:-1.',
      },
    },
    {
      id: 'walk',
      label: 'Drop the coins',
      title: 'Take from the front, drop in the slot',
      tone: 'green',
      body: [
        'Each step: take the front of the queue, written coin:column. Append the coin to that column’s slot, cols[col]. Then its left child joins with column − 1, its right child with column + 1.',
        'Also keep the smallest and biggest column seen: [[blue|minC]] and [[blue|maxC]].',
      ],
      note: 'Green = dropped into its slot. Yellow = waiting in the queue. Tags = column.',
      scene: {
        ...tree,
        headline: 'Tags = column',
        frames: [
          {
            hint: 'Start: the queue holds the top coin, 3, in column 0.',
            ...drop([], ['3'], null),
            strip: { label: 'queue', items: ['3:0'] },
            board: [{ label: 'minC..maxC', value: '0..0' }],
          },
          {
            hint: 'Take 3:0, drop 3 in slot 0. Its children join: 9 at −1, 20 at +1.',
            ...drop([], ['9', '20'], '3'),
            strip: { label: 'queue', items: ['9:-1', '20:1'] },
            board: [
              { label: 'cols[0]', value: '[3]', tone: 'orange' },
              { label: 'minC..maxC', value: '0..0' },
            ],
          },
          {
            hint: 'Take 9:-1, drop 9 in slot −1. It has no children. minC becomes −1.',
            ...drop(['3'], ['20'], '9'),
            strip: { label: 'queue', items: ['20:1'] },
            board: [
              { label: 'cols[-1]', value: '[9]', tone: 'orange' },
              { label: 'minC..maxC', value: '-1..0', tone: 'blue' },
            ],
          },
          {
            hint: 'Take 20:1, drop it in slot +1; maxC is 1. Its children join: 15 at 0, 7 at +2.',
            ...drop(['3', '9'], ['15', '7'], '20'),
            strip: { label: 'queue', items: ['15:0', '7:2'] },
            board: [
              { label: 'cols[1]', value: '[20]', tone: 'orange' },
              { label: 'minC..maxC', value: '-1..1', tone: 'blue' },
            ],
          },
          {
            hint: 'Take 15:0, append it to slot 0, under the 3 already there.',
            ...drop(['3', '9', '20'], ['7'], '15'),
            strip: { label: 'queue', items: ['7:2'] },
            board: [
              { label: 'cols[0]', value: '[3 15]', tone: 'orange' },
              { label: 'minC..maxC', value: '-1..1' },
            ],
            say: { text: '3 was dropped first, so it stays on top', tone: 'purple' },
          },
          {
            hint: 'Take 7:2, drop it in slot +2; maxC is 2. The queue is empty.',
            ...drop(['3', '9', '20', '15'], [], '7'),
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'cols[2]', value: '[7]', tone: 'orange' },
              { label: 'minC..maxC', value: '-1..2', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'min-max',
      label: 'Why minC and maxC?',
      title: 'A Go map forgets its order',
      tone: 'purple',
      body: [
        'The slots live in a map, cols, from column number to list. Ranging over a Go map gives the keys in a **random** order, so we can’t just loop over it.',
        'Instead we remembered the edges, [[purple|minC = −1]] and [[blue|maxC = 2]], and count c up from one to the other. That reads the slots left to right.',
      ],
      note: 'The ok check skips a column with no slot (it can’t happen in a tree, but it is cheap).',
      scene: {
        kind: 'array',
        headline: 'Columns seen, as the walk widened',
        rows: [{ label: 'column', values: [-1, 0, 1, 2] }],
        showIndex: false,
        frames: [
          {
            hint: 'After coin 3: only column 0 has been seen, so minC and maxC both sit there.',
            pointers: [{ at: 1, label: 'both', tone: 'purple' }],
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Coin 9 is in column −1: minC moves left.',
            pointers: [
              { at: 0, label: 'minC', tone: 'purple' },
              { at: 1, label: 'maxC', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Coin 20 is in column 1: maxC moves right.',
            pointers: [
              { at: 0, label: 'minC', tone: 'purple' },
              { at: 2, label: 'maxC', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Coin 7 is in column 2: maxC moves right again. The edges are −1 and 2.',
            pointers: [
              { at: 0, label: 'minC', tone: 'purple' },
              { at: 3, label: 'maxC', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'fill' }],
            say: { text: 'loop c = minC .. maxC', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'read-out',
      label: 'Read the slots',
      title: 'Read the slots from left to right',
      tone: 'pink',
      body: [
        'Count c from −1 up to 2 and copy each slot into the answer. Slot 0 keeps its order: [[pink|3 above 15]].',
        'The answer is four lists, one per slot: **9 | 3, 15 | 20 | 7**.',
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
            hint: 'All five coins sit in their slots. Now read from c = minC = −1.',
            board: [{ label: 'out', value: '[]' }],
          },
          {
            hint: 'c = −1: slot holds 9. out gets [9].',
            marks: [{ r: 0, c: 0, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'c', value: '-1' },
              { label: 'lists in out', value: '1' },
            ],
          },
          {
            hint: 'c = 0: slot holds 3 then 15. out gets [3, 15].',
            marks: [
              { r: 0, c: 0, tone: 'faint', style: 'done' },
              { r: 0, c: 1, r2: 1, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'c', value: '0' },
              { label: 'lists in out', value: '2' },
            ],
          },
          {
            hint: 'c = 1: slot holds 20. out gets [20].',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 1, tone: 'faint', style: 'done' },
              { r: 0, c: 2, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'c', value: '1' },
              { label: 'lists in out', value: '3' },
            ],
          },
          {
            hint: 'c = 2 = maxC: slot holds 7. out gets [7] and the loop ends.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 2, tone: 'faint', style: 'done' },
              { r: 0, c: 3, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'c', value: '2' },
              { label: 'lists in out', value: '4', tone: 'green' },
            ],
            say: { text: 'answer: 9 | 3 15 | 20 | 7', tone: 'pink' },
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
        'A queue of (coin, column) pairs walks the tree row by row. Each coin is appended to its column’s list, and minC/maxC let the last loop read the columns in order.',
      ],
      note: 'Appending keeps each list in the order the queue served it: top to bottom, left to right.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc printVertical(root *TreeNode) [][]int {\n\tif root == nil {\n\t\treturn nil\n\t}\n\ttype pair struct {\n\t\tnode *TreeNode\n\t\tcol  int\n\t}\n\tcols := map[int][]int{}\n\tminC, maxC := 0, 0\n\tq := []pair{{root, 0}}\n\tfor len(q) > 0 {\n\t\tp := q[0]\n\t\tq = q[1:]\n\t\tcols[p.col] = append(cols[p.col], p.node.Val)\n\t\tif p.col < minC {\n\t\t\tminC = p.col\n\t\t}\n\t\tif p.col > maxC {\n\t\t\tmaxC = p.col\n\t\t}\n\t\tif p.node.Left != nil {\n\t\t\tq = append(q, pair{p.node.Left, p.col - 1})\n\t\t}\n\t\tif p.node.Right != nil {\n\t\t\tq = append(q, pair{p.node.Right, p.col + 1})\n\t\t}\n\t}\n\tout := [][]int{}\n\tfor c := minC; c <= maxC; c++ {\n\t\tif v, ok := cols[c]; ok {\n\t\t\tout = append(out, v)\n\t\t}\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree?',
            tone: 'yellow',
            role: 'guard',
            why: 'With no coins there are no slots to fill.',
          },
          {
            match: 'return nil',
            note: 'no slots',
            tone: 'yellow',
            role: 'result',
            why: 'An empty tree gives an empty answer.',
          },
          {
            match: 'cols := map[int][]int{}',
            note: 'the slots: column → coins',
            tone: 'teal',
            role: 'setup',
            why: 'Columns can be negative, like -1, so a map holds the slots.',
          },
          {
            match: 'minC, maxC := 0, 0',
            note: 'leftmost and rightmost slot',
            tone: 'blue',
            role: 'setup',
            why: 'Go maps forget order, so remember the edges to read the slots left to right later.',
          },
          {
            match: 'q := []pair{{root, 0}}',
            note: 'top coin, column 0',
            tone: 'yellow',
            role: 'setup',
            why: 'A row-by-row walk meets the coins in slot order; the top coin is column 0.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'until every coin dropped',
            tone: 'yellow',
            role: 'loop',
            why: 'Each coin leaves the queue once and lands in its slot.',
          },
          {
            match: 'p := q[0]',
            note: 'the front coin',
            tone: 'orange',
            role: 'lookup',
            why: 'The front is the highest, leftmost coin not yet dropped.',
          },
          {
            match: 'q = q[1:]',
            note: 'take the front of the queue',
            tone: 'orange',
            role: 'pop',
            why: 'Taking from the front keeps top-to-bottom order.',
          },
          {
            match: 'cols[p.col] = append(cols[p.col], p.node.Val)',
            note: 'drop it into its slot',
            tone: 'green',
            role: 'store',
            why: '3 lands in slot 0 before 15, so the slot reads 3 above 15.',
          },
          {
            match: 'if p.col < minC {',
            note: 'further left than before?',
            tone: 'purple',
            role: 'compare',
            why: 'The leftmost slot is where reading starts.',
          },
          {
            match: 'minC = p.col',
            note: 'widen the left edge',
            tone: 'purple',
            role: 'update',
            why: 'Coin 9 makes minC -1.',
          },
          {
            match: 'if p.col > maxC {',
            note: 'further right than before?',
            tone: 'blue',
            role: 'compare',
            why: 'The rightmost slot is where reading stops.',
          },
          {
            match: 'maxC = p.col',
            note: 'widen the right edge',
            tone: 'blue',
            role: 'update',
            why: 'Coin 7 makes maxC 2.',
          },
          {
            match: 'if p.node.Left != nil {',
            note: 'has a left child?',
            tone: 'orange',
            role: 'guard',
            why: 'Only real coins join the queue.',
          },
          {
            match: 'q = append(q, pair{p.node.Left, p.col - 1})',
            note: 'left child: column − 1',
            tone: 'orange',
            role: 'push',
            why: 'Going down-left moves one slot left: 15 under 20 gets 0.',
          },
          {
            match: 'if p.node.Right != nil {',
            note: 'has a right child?',
            tone: 'orange',
            role: 'guard',
            why: 'Same check for the right child.',
          },
          {
            match: 'q = append(q, pair{p.node.Right, p.col + 1})',
            note: 'right child: column + 1',
            tone: 'orange',
            role: 'push',
            why: 'Going down-right moves one slot right: 7 under 20 gets 2.',
          },
          {
            match: 'out := [][]int{}',
            note: 'the answer, slot by slot',
            tone: 'pink',
            role: 'setup',
            why: 'Slots are copied here left to right.',
          },
          {
            match: 'for c := minC; c <= maxC; c++ {',
            note: 'read slots left to right',
            tone: 'pink',
            role: 'loop',
            why: "Counting c from -1 to 2 fixes the map's random order.",
          },
          {
            match: 'if v, ok := cols[c]; ok {',
            note: 'does this slot have coins?',
            tone: 'pink',
            role: 'lookup',
            why: 'Only filled slots go in the answer.',
          },
          {
            match: 'out = append(out, v)',
            note: 'copy the slot',
            tone: 'pink',
            role: 'push',
            why: 'Each slot is already top to bottom.',
          },
          {
            match: 'return out',
            note: '9 | 3, 15 | 20 | 7',
            tone: 'pink',
            role: 'result',
            why: 'Four slots, left to right.',
          },
        ],
        cost: {
          time: 'each coin queued once, then one pass over columns → O(n)',
          space: 'queue + slots hold every coin → O(n)',
        },
      },
    },
  ],
};

export default spec;
