import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [3, 9, 20, null, null, 15, 7] (3 on top, 9 and 20 under it,
 * 15 and 7 under 20) → [[3], [20, 9], [15, 7]].
 * Instrumented variant, depth-first and left child first:
 *   visit 3  depth 0: new row 0 → [[3]]
 *   visit 9  depth 1: new row 1 → [[3] [9]]          (9's two children are nil)
 *   visit 20 depth 1:             → [[3] [9 20]]
 *   visit 15 depth 2: new row 2 → [[3] [9 20] [15]]
 *   visit 7  depth 2:             → [[3] [9 20] [15 7]]
 * Flip odd rows: depth 1, left 0 / right 1 → swap 9 and 20 → [20 9]; depth 3 is
 * past the last row, so the loop stops. Result [[3] [20 9] [15 7]].
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '3', x: 50, y: 6 },
    { id: '9', x: 26, y: 44 },
    { id: '20', x: 74, y: 44 },
    { id: '15', x: 58, y: 84 },
    { id: '7', x: 90, y: 84 },
  ],
  edges: [
    { from: '3', to: '9' },
    { from: '3', to: '20' },
    { from: '20', to: '15' },
    { from: '20', to: '7' },
  ],
};

const DEPTHS = { '3': 'd 0', '9': 'd 1', '20': 'd 1', '15': 'd 2', '7': 'd 2' };

/** Written rooms green, the one visited now orange. */
function walk(written: string[], now: string | null): Pick<GraphFrame, 'nodes' | 'tones'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of written) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-binary-tree-zigzag-level-order-traversal',
  solution: {
    approachId: 'recursive-depth-first',
    label: 'Recursive depth-first traversal',
    file: 'variants/recursive-depth-first.go',
  },
  title: 'Zigzag by depth rows, then flips',
  kicker: 'Walk the tree deep, write each room on its floor’s row, then flip every odd row',
  steps: [
    {
      id: 'story',
      label: 'Zigzag the floors',
      title: 'Read each floor, turning around',
      tone: 'teal',
      body: [
        'A tree has floors. Floor 0 is room [[teal|3]]. Floor 1 is rooms 9 and 20. Floor 2 is rooms 15 and 7 (they hang under 20).',
        'Write one notebook row per floor, zigzag style: floor 0 **left to right**, floor 1 **right to left**, floor 2 left to right again, and so on.',
      ],
      note: 'So the answer here is three rows: [3], then [20, 9], then [15, 7]. An empty tree gives an empty list.',
      scene: {
        kind: 'story',
        headline: 'One row per floor, back and forth',
        props: [
          { icon: 'tree', label: 'Tree', sub: '3 floors, 5 rooms', tone: 'teal', badge: '5' },
          { icon: 'book', label: 'Notebook', sub: 'one row a floor', tone: 'orange' },
          { icon: 'roller', label: 'Zigzag rows', sub: '→ then ← then →', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'deep walk', tone: 'faint' },
          { from: 1, to: 2, label: 'flip odd rows', tone: 'faint', dashed: true },
        ],
        footer: 'This time: write every row left to right, then flip some.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Slot straight in, or flip later?',
      tone: 'pink',
      body: [
        'The main way reads the tree floor by floor with a queue and drops each value straight into its final slot.',
        'This way needs [[green|no queue]]: a deep walk, left child first, writes each room at the end of its floor’s row. Every row comes out left to right, so afterwards each odd row gets [[orange|reversed]].',
      ],
      note: 'Both cost O(n). Odd rows are handled twice here, and the walk’s calls pile up as deep as the tree is tall.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to zigzag',
        cards: [
          {
            title: 'Slot straight in',
            lines: ['a queue, one floor a round', 'value → its final slot', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'Deep walk + flip',
            lines: ['left child first', 'append to its depth’s row', 'flip rows 1, 3, 5…'],
            value: 'O(n)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the deep walk.',
      },
    },
    {
      id: 'depth-row',
      label: 'Depth = row',
      title: 'A room’s depth is its row',
      tone: 'orange',
      body: [
        'Count floors from the top: the root has depth 0, its kids depth 1, theirs depth 2. A room’s depth is the [[blue|row]] it belongs in.',
        'Visit the left child before the right one, and each floor’s rooms are met **left to right**: 9 before 20, 15 before 7.',
      ],
      note: 'Between them the walk climbs back up (from 9 to 3, then down to 20), but on each floor the order stays left to right.',
      scene: {
        ...tree,
        headline: 'Tags = depth',
        frames: [
          {
            hint: 'Tags are depths. Depth 1 holds 9 and 20; depth 2 holds 15 and 7.',
            tags: DEPTHS,
          },
          {
            hint: 'Left before right: on each floor the walk meets rooms left to right, 9 then 20.',
            tags: DEPTHS,
            nodes: { '9': 'current', '20': 'current' },
            tones: { '9': 'purple', '20': 'purple' },
            say: { text: 'every row comes out left to right', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Write the rows',
      title: 'Each visit writes at its row’s end',
      tone: 'blue',
      body: [
        'visit(room, depth): if depth equals the number of rows so far, this is the first room that deep, so [[purple|open a new row]]. Then write the room at the end of row depth.',
        'Then visit the left child and the right child, both with depth + 1.',
      ],
      note: 'Orange = visited now, green = already written.',
      scene: {
        ...tree,
        headline: 'Open a row if needed, then append',
        frames: [
          {
            hint: 'Start: result has no rows. The walk begins at 3 with depth 0.',
            board: [{ label: 'rows', value: '0' }],
          },
          {
            ...walk([], '3'),
            hint: 'Depth 0 equals the row count (0): open row 0 and write 3.',
            tags: { '3': 'd 0' },
            board: [
              { label: 'depth', value: '0' },
              { label: 'row 0', value: '[3]', tone: 'orange' },
              { label: 'rows', value: '1' },
            ],
          },
          {
            ...walk(['3'], '9'),
            hint: 'Left child 9, depth 1. The row count is 1: open row 1 and write 9. 9 has no kids.',
            tags: { '9': 'd 1' },
            board: [
              { label: 'depth', value: '1' },
              { label: 'row 1', value: '[9]', tone: 'orange' },
              { label: 'rows', value: '2' },
            ],
          },
          {
            ...walk(['3', '9'], '20'),
            hint: 'Back to 3, then its right child 20, depth 1. Row 1 exists, so 20 goes at its end.',
            tags: { '20': 'd 1' },
            board: [
              { label: 'depth', value: '1' },
              { label: 'row 1', value: '[9, 20]', tone: 'orange' },
              { label: 'rows', value: '2' },
            ],
          },
          {
            ...walk(['3', '9', '20'], '15'),
            hint: 'Left child 15, depth 2. The row count is 2: open row 2 and write 15.',
            tags: { '15': 'd 2' },
            board: [
              { label: 'depth', value: '2' },
              { label: 'row 2', value: '[15]', tone: 'orange' },
              { label: 'rows', value: '3' },
            ],
          },
          {
            ...walk(['3', '9', '20', '15'], '7'),
            hint: 'Right child 7, depth 2, joins the end of row 2. The walk is over.',
            tags: { '7': 'd 2' },
            board: [
              { label: 'depth', value: '2' },
              { label: 'row 2', value: '[15, 7]', tone: 'orange' },
              { label: 'rows', value: '3' },
            ],
            say: { text: 'rows: [3], [9, 20], [15, 7]', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'flip',
      label: 'Flip odd rows',
      title: 'Turn every odd row around',
      tone: 'purple',
      body: [
        'Rows 1, 3, 5… must read right to left. For each one, put a [[blue|left]] finger on its first slot and a [[orange|right]] finger on its last. Swap the two values, step both fingers inwards, and stop when they meet or cross.',
      ],
      note: 'depth starts at 1 and jumps by 2, so rows 0 and 2 are never touched.',
      scene: {
        kind: 'array',
        headline: 'result after the walk',
        rows: [
          { label: 'row 0', values: [3] },
          { label: 'row 1', values: [9, 20] },
          { label: 'row 2', values: [15, 7] },
        ],
        frames: [
          {
            hint: 'Every row reads left to right. Only row 1 is odd here.',
            marks: [{ row: 1, from: 0, to: 1, tone: 'orange', style: 'ring' }],
          },
          {
            hint: 'depth = 1: left = 0, right = 1. left < right, so swap 9 and 20.',
            values: [[3], [20, 9], [15, 7]],
            pointers: [
              { row: 1, at: 0, label: 'left', tone: 'blue' },
              { row: 1, at: 1, label: 'right', tone: 'orange' },
            ],
            hops: [{ row: 1, from: 0, to: 1, tone: 'orange', both: true }],
          },
          {
            hint: 'Now left = 1, right = 0: they crossed, so row 1 is done. depth = 3 is past the end.',
            pointers: [
              { row: 1, at: 0, label: 'right', tone: 'orange' },
              { row: 1, at: 1, label: 'left', tone: 'blue' },
            ],
            marks: [{ row: 1, from: 0, to: 1, tone: 'green', style: 'done' }],
            say: { text: 'no row 3: the flipping is over', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'Read the rows',
      title: 'Three rows, back and forth',
      tone: 'green',
      body: [
        'One row per floor. Row 1 runs [[orange|backwards]]: 20 is to the right of 9 in the tree, but comes first in the row.',
      ],
      note: 'zigzagLevelOrder returns the three rows [3], [20, 9] and [15, 7].',
      scene: {
        kind: 'array',
        headline: 'result, one row per floor',
        showIndex: false,
        rows: [
          { label: 'floor 0 →', values: [3] },
          { label: 'floor 1 ←', values: [20, 9] },
          { label: 'floor 2 →', values: [15, 7] },
        ],
        frames: [
          {
            hint: 'Rows 0 and 2 were written left to right; row 1 was flipped to read right to left.',
            marks: [
              { row: 0, from: 0, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'orange', style: 'fill' },
              { row: 2, from: 0, to: 1, tone: 'purple', style: 'fill' },
            ],
            say: { text: '[[3], [20, 9], [15, 7]]', tone: 'green' },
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
        'visit is the deep walk: it opens a row the first time a depth shows up, appends the room, then visits left before right. The loop after it reverses rows 1, 3, 5… with two fingers.',
      ],
      note: 'No queue anywhere: the calls themselves remember where to go back to.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc zigzagLevelOrder(root *TreeNode) [][]int {\n\tif root == nil {\n\t\treturn [][]int{}\n\t}\n\tresult := [][]int{}\n\tvar visit func(*TreeNode, int)\n\tvisit = func(node *TreeNode, depth int) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tif depth == len(result) {\n\t\t\tresult = append(result, []int{})\n\t\t}\n\t\tresult[depth] = append(result[depth], node.Val)\n\t\tvisit(node.Left, depth+1)\n\t\tvisit(node.Right, depth+1)\n\t}\n\tvisit(root, 0)\n\tfor depth := 1; depth < len(result); depth += 2 {\n\t\tlevel := result[depth]\n\t\tfor left, right := 0, len(level)-1; left < right; left, right = left+1, right-1 {\n\t\t\tlevel[left], level[right] = level[right], level[left]\n\t\t}\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree?',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty tree has no floors, so there are no rows to write or flip.',
          },
          {
            match: 'return [][]int{}',
            note: 'empty tree: empty list',
            tone: 'yellow',
            role: 'result',
            why: 'An empty slice, not nil, so the caller always gets a real list.',
          },
          {
            match: 'result := [][]int{}',
            note: 'one row per depth, none yet',
            tone: 'blue',
            role: 'setup',
            why: 'Rows are opened lazily by the deep walk, the first time each depth shows up.',
          },
          {
            match: 'var visit func(*TreeNode, int)',
            note: 'name the deep walker',
            tone: 'green',
            role: 'setup',
            why: 'Declaring visit first lets the closure call itself.',
          },
          {
            match: 'visit = func(node *TreeNode, depth int) {',
            note: 'visit: a room and its floor',
            tone: 'green',
            role: 'recurse',
            why: 'Passing depth down replaces the main way’s queue: each call knows its row without any waiting line.',
          },
          {
            match: 'if node == nil {',
            note: 'an empty spot',
            tone: 'teal',
            role: 'guard',
            why: '9 has two nil children; those calls just stop.',
          },
          {
            match: 'return',
            note: 'go back up',
            tone: 'teal',
            role: 'guard',
            why: 'Nothing to write below an empty spot.',
          },
          {
            match: 'if depth == len(result) {',
            note: 'first room this deep: open a new row',
            tone: 'purple',
            role: 'compare',
            why: 'A deep walk reaches a new floor only from the floor above, so the new row is always the next index.',
          },
          {
            match: 'result = append(result, []int{})',
            note: 'an empty row for this floor',
            tone: 'purple',
            role: 'push',
            why: 'Row 2 is opened when 15 is visited, the first room at depth 2.',
          },
          {
            match: 'result[depth] = append(result[depth], node.Val)',
            note: 'write at the end of its row',
            tone: 'orange',
            role: 'push',
            why: 'Left-first visits meet each floor left to right, so every row is built left to right.',
          },
          {
            match: 'visit(node.Left, depth+1)',
            note: 'left child first, one floor down',
            tone: 'green',
            role: 'recurse',
            why: 'Going left first is what makes 9 land before 20 in row 1.',
          },
          {
            match: 'visit(node.Right, depth+1)',
            note: 'then the right child',
            tone: 'green',
            role: 'recurse',
            why: 'The right child is written after the whole left branch, still in the right spot of its row.',
          },
          {
            match: 'visit(root, 0)',
            note: 'start at the top, row 0',
            tone: 'green',
            role: 'recurse',
            why: 'One deep walk fills every row before any flipping happens.',
          },
          {
            match: 'for depth := 1; depth < len(result); depth += 2 {',
            note: 'only odd rows: 1, 3, 5…',
            tone: 'pink',
            role: 'loop',
            why: 'This is the extra pass the deep walk costs: rows came out left to right, so odd ones must be turned.',
          },
          {
            match: 'level := result[depth]',
            note: 'the row to turn around',
            tone: 'pink',
            role: 'lookup',
            why: 'The slice shares memory with result, so swapping inside it changes the answer directly.',
          },
          {
            match:
              'for left, right := 0, len(level)-1; left < right; left, right = left+1, right-1 {',
            note: 'two fingers walk inwards',
            tone: 'blue',
            role: 'loop',
            why: 'Swapping ends until the fingers meet reverses the row in place, no new slice needed.',
          },
          {
            match: 'level[left], level[right] = level[right], level[left]',
            note: 'swap the ends, step inwards: 9 ⇄ 20',
            tone: 'orange',
            role: 'move',
            why: 'Row 1 turns from [9, 20] into [20, 9], reading right to left.',
          },
          {
            match: 'return result',
            note: 'zigzag rows',
            tone: 'pink',
            role: 'result',
            why: 'Rows [3], [20, 9], [15, 7]: odd rows reversed, even rows untouched.',
          },
        ],
        cost: {
          time: 'each room written once, odd rows flipped once → O(n)',
          space: 'the rows hold n values; calls go as deep as the tree → O(n)',
        },
      },
    },
  ],
};

export default spec;
