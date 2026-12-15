import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [3, 9, 20, null, null, 15, 7] (3 on top, 9 and 20 under it,
 * 15 and 7 under 20) → [[3], [20, 9], [15, 7]].
 * Instrumented catalog solution, one line per pop (q after the pop and pushes):
 *   floor 0 ltr  sz 1: pop 3  i 0 idx 0 level [3]       q [9 20]
 *   floor 1 rtl  sz 2: pop 9  i 0 idx 1 level [0 9]     q [20]
 *                      pop 20 i 1 idx 0 level [20 9]    q [15 7]
 *   floor 2 ltr  sz 2: pop 15 i 0 idx 0 level [15 0]    q [7]
 *                      pop 7  i 1 idx 1 level [15 7]    q []
 *   res [[3], [20, 9], [15, 7]]. An empty tree gives [].
 * Go's make([]int, sz) starts every slot at 0; the doodles draw an unfilled slot as "_".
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

/** Written rooms green, the one popped now orange, rooms waiting in the queue yellow. */
function walk(
  written: string[],
  now: string | null,
  queued: string[],
): Pick<GraphFrame, 'nodes' | 'tones'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of queued) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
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
  title: 'How Zigzag Level Order works',
  kicker: 'A lawnmower reads a tree floor by floor, turning around at every floor',
  steps: [
    {
      id: 'story',
      label: 'Mow the floors',
      title: 'Read each floor, turning around',
      tone: 'teal',
      body: [
        'A tree has floors. Floor 0 is room [[teal|3]]. Floor 1 is rooms 9 and 20. Floor 2 is rooms 15 and 7 (they hang under 20).',
        'Write one notebook row per floor, like a lawnmower: floor 0 **left to right**, floor 1 **right to left**, floor 2 left to right again, and so on.',
      ],
      note: 'So the answer here is three rows: [3], then [20, 9], then [15, 7]. An empty tree gives an empty list.',
      scene: {
        kind: 'story',
        headline: 'Floor by floor, back and forth',
        props: [
          { icon: 'tree', label: 'Tree', sub: '3 floors, 5 rooms', tone: 'teal', badge: '5' },
          { icon: 'roller', label: 'Lawnmower', sub: '→ then ← then →', tone: 'orange' },
          { icon: 'book', label: 'Notebook', sub: 'one row a floor', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'floor by floor', tone: 'faint' },
          { from: 1, to: 2, label: 'writes', tone: 'faint', dashed: true },
        ],
        footer: 'Floor 1 is read backwards: 20 before 9.',
      },
    },
    {
      id: 'two-ways',
      label: 'Flip later or not',
      title: 'Read normally, then flip the row?',
      tone: 'pink',
      body: [
        'The first idea: read every floor left to right like a normal level walk, then [[red|reverse]] every second row afterwards. It works, but each backwards row gets handled twice.',
        'Better: the floor size is known **before** reading it. So each value can be dropped straight into its final slot.',
      ],
      note: 'Both ways cost O(n). The slot trick just skips the extra flipping pass.',
      scene: {
        kind: 'cards',
        headline: 'Floor 1 is [9, 20] read left to right',
        cards: [
          {
            title: 'Flip later',
            lines: ['read 9, 20 → [9, 20]', 'then reverse the row', 'every value moved twice'],
            value: '[20, 9]',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Slot straight in',
            lines: ['2 slots ready: [_, _]', '9 goes to slot 1', '20 goes to slot 0'],
            value: '[20, 9]',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'slot-rule',
      label: 'The slot rule',
      title: 'i-th value, which slot?',
      tone: 'orange',
      body: [
        'The queue always hands out a floor **left to right**. Only the writing changes. On a → floor, the i-th value goes to slot [[blue|i]].',
        'On a ← floor of size sz, it goes to slot [[orange|sz − 1 − i]]: the first value to the last slot, the last value to slot 0.',
      ],
      note: 'The children still join the queue left kid first, so the next floor comes out left to right again.',
      scene: {
        kind: 'array',
        headline: 'Floor 1: sz = 2, read ←',
        showIndex: true,
        rows: [
          { label: 'queue', values: [9, 20] },
          { label: 'level', values: ['_', '_'] },
        ],
        frames: [
          {
            hint: 'The queue gives 9 first (i = 0), then 20 (i = 1). Two empty slots wait.',
            pointers: [{ row: 0, at: 0, label: 'i=0', tone: 'blue' }],
          },
          {
            hint: 'i = 0: slot 2 − 1 − 0 = 1. So 9 lands in the last slot.',
            values: [
              [9, 20],
              ['_', 9],
            ],
            pointers: [{ row: 0, at: 0, label: 'i=0', tone: 'blue' }],
            links: [{ from: [0, 0], to: [1, 1], tone: 'orange' }],
            board: [{ label: 'slot', value: '2 − 1 − 0 = 1', tone: 'orange' }],
          },
          {
            hint: 'i = 1: slot 2 − 1 − 1 = 0. So 20 lands in the first slot.',
            values: [
              [9, 20],
              [20, 9],
            ],
            pointers: [{ row: 0, at: 1, label: 'i=1', tone: 'blue' }],
            links: [{ from: [0, 1], to: [1, 0], tone: 'orange' }],
            board: [{ label: 'slot', value: '2 − 1 − 1 = 0', tone: 'orange' }],
            marks: [{ row: 1, from: 0, to: 1, tone: 'green', style: 'done' }],
            say: { text: 'read left to right, written right to left', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'floors-0-1',
      label: 'Floors 0 and 1',
      title: 'Floor 0 forwards, floor 1 backwards',
      tone: 'blue',
      body: [
        'Each round, count the queue: that is the floor size [[blue|sz]]. Make sz empty slots, pop sz rooms, drop each value in its slot, and push its kids to the back.',
        'When the floor is done, save the row and flip the direction.',
      ],
      note: 'Orange = popped now, green = written, yellow = waiting in the queue.',
      scene: {
        ...tree,
        headline: 'Pop sz rooms, slot each value',
        frames: [
          {
            hint: 'Start: the queue holds the root 3. Direction is → (ltr is true).',
            ...walk([], null, ['3']),
            strip: { label: 'queue', items: ['3'] },
            board: [
              { label: 'dir', value: '→' },
              { label: 'res', value: '[]' },
            ],
          },
          {
            hint: 'Floor 0: sz = 1. Pop 3, slot i = 0. Its kids 9 and 20 join the back.',
            ...walk([], '3', ['9', '20']),
            tags: { '3': 'slot0' },
            strip: { label: 'queue', items: ['9', '20'] },
            board: [
              { label: 'dir', value: '→' },
              { label: 'level', value: '[3]', tone: 'blue' },
            ],
          },
          {
            hint: 'Floor 0 is saved. Flip: direction is now ←. Floor 1 has sz = 2 slots.',
            ...walk(['3'], null, ['9', '20']),
            strip: { label: 'queue', items: ['9', '20'] },
            board: [
              { label: 'dir', value: '←', tone: 'orange' },
              { label: 'level', value: '[_, _]' },
              { label: 'res', value: '[[3]]' },
            ],
          },
          {
            hint: 'Pop 9 (i = 0): slot 2 − 1 − 0 = 1. 9 has no kids.',
            ...walk(['3'], '9', ['20']),
            tags: { '9': 'slot1' },
            strip: { label: 'queue', items: ['20'] },
            board: [
              { label: 'dir', value: '←', tone: 'orange' },
              { label: 'level', value: '[_, 9]', tone: 'orange' },
            ],
          },
          {
            hint: 'Pop 20 (i = 1): slot 2 − 1 − 1 = 0. Its kids 15 and 7 join the back.',
            ...walk(['3', '9'], '20', ['15', '7']),
            tags: { '9': 'slot1', '20': 'slot0' },
            strip: { label: 'queue', items: ['15', '7'] },
            board: [
              { label: 'dir', value: '←', tone: 'orange' },
              { label: 'level', value: '[20, 9]', tone: 'orange' },
            ],
          },
          {
            hint: 'Floor 1 is saved as [20, 9]. Flip again: direction is → for floor 2.',
            ...walk(['3', '9', '20'], null, ['15', '7']),
            strip: { label: 'queue', items: ['15', '7'] },
            board: [
              { label: 'dir', value: '→' },
              { label: 'res', value: '[[3], [20, 9]]', tone: 'green' },
            ],
            say: { text: 'the queue still holds 15 before 7', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'floor-2',
      label: 'Floor 2',
      title: 'Floor 2 forwards again',
      tone: 'purple',
      body: [
        'Floor 2 has sz = 2 again, and the direction is →, so the i-th value goes to slot [[purple|i]].',
        'After 7 the queue is empty, so the walk is over.',
      ],
      note: 'A floor’s size is fixed the moment it starts: kids pushed during the floor wait for the next round.',
      scene: {
        ...tree,
        headline: 'Direction → : slot i',
        frames: [
          {
            hint: 'Floor 2: sz = 2, two empty slots. Direction →.',
            ...walk(['3', '9', '20'], null, ['15', '7']),
            strip: { label: 'queue', items: ['15', '7'] },
            board: [
              { label: 'dir', value: '→' },
              { label: 'level', value: '[_, _]' },
            ],
          },
          {
            hint: 'Pop 15 (i = 0): slot 0. 15 has no kids.',
            ...walk(['3', '9', '20'], '15', ['7']),
            tags: { '15': 'slot0' },
            strip: { label: 'queue', items: ['7'] },
            board: [
              { label: 'dir', value: '→' },
              { label: 'level', value: '[15, _]', tone: 'purple' },
            ],
          },
          {
            hint: 'Pop 7 (i = 1): slot 1. No kids, and the queue is now empty.',
            ...walk(['3', '9', '20', '15'], '7', []),
            tags: { '15': 'slot0', '7': 'slot1' },
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'dir', value: '→' },
              { label: 'level', value: '[15, 7]', tone: 'purple' },
            ],
          },
          {
            hint: 'Floor 2 is saved. The queue is empty, so the loop stops and res is returned.',
            ...walk(['3', '9', '20', '15', '7'], null, []),
            strip: { label: 'queue', items: [] },
            board: [{ label: 'rows', value: '3', tone: 'green' }],
            say: { text: '[[3], [20, 9], [15, 7]]', tone: 'green' },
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
        headline: 'res, one row per floor',
        showIndex: false,
        rows: [
          { label: 'floor 0 →', values: [3] },
          { label: 'floor 1 ←', values: [20, 9] },
          { label: 'floor 2 →', values: [15, 7] },
        ],
        frames: [
          {
            hint: 'Floors 0 and 2 read left to right; floor 1 reads right to left.',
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
        'A normal level walk with a queue. The only twist is which slot of level each value goes into, and one flag that flips after every floor.',
      ],
      note: 'make([]int, sz) gives sz slots filled with 0; the doodles drew them as _.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc zigzagLevelOrder(root *TreeNode) [][]int {\n\tif root == nil {\n\t\treturn [][]int{}\n\t}\n\tvar res [][]int\n\tq := []*TreeNode{root}\n\tltr := true\n\tfor len(q) > 0 {\n\t\tsz := len(q)\n\t\tlevel := make([]int, sz)\n\t\tfor i := 0; i < sz; i++ {\n\t\t\tnode := q[0]\n\t\t\tq = q[1:]\n\t\t\tidx := i\n\t\t\tif !ltr {\n\t\t\t\tidx = sz - 1 - i\n\t\t\t}\n\t\t\tlevel[idx] = node.Val\n\t\t\tif node.Left != nil {\n\t\t\t\tq = append(q, node.Left)\n\t\t\t}\n\t\t\tif node.Right != nil {\n\t\t\t\tq = append(q, node.Right)\n\t\t\t}\n\t\t}\n\t\tres = append(res, level)\n\t\tltr = !ltr\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree?',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty tree has no floors; without this the queue would start with nil.',
          },
          {
            match: 'return [][]int{}',
            note: 'empty tree: empty list',
            tone: 'yellow',
            role: 'result',
            why: 'The expected answer for no rooms is an empty list of rows.',
          },
          {
            match: 'var res [][]int',
            note: 'the notebook: one row per floor',
            tone: 'green',
            role: 'setup',
            why: 'Each finished floor becomes one row here, top floor first.',
          },
          {
            match: 'q := []*TreeNode{root}',
            note: 'the queue starts with the root',
            tone: 'blue',
            role: 'setup',
            why: 'A queue hands out rooms floor by floor, left to right: 3, then 9, 20, then 15, 7.',
          },
          {
            match: 'ltr := true',
            note: 'floor 0 reads →',
            tone: 'blue',
            role: 'setup',
            why: 'Only the writing direction flips between floors; this flag remembers which way the current floor goes.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'one round per floor',
            tone: 'blue',
            role: 'loop',
            why: 'Each round empties exactly one floor from the queue; when the queue is empty all floors are done.',
          },
          {
            match: 'sz := len(q)',
            note: 'floor size, fixed before popping',
            tone: 'purple',
            role: 'setup',
            why: 'Right now the queue holds exactly this floor, so its length is the floor size: 2 on floor 1.',
          },
          {
            match: 'level := make([]int, sz)',
            note: 'sz empty slots: [_, _]',
            tone: 'purple',
            role: 'setup',
            why: 'Knowing the size first lets each value drop straight into its final slot, no flipping later.',
          },
          {
            match: 'for i := 0; i < sz; i++ {',
            note: "pop this floor's sz rooms",
            tone: 'blue',
            role: 'loop',
            why: 'Kids pushed during this loop belong to the next floor, so stop after exactly sz pops.',
          },
          {
            match: 'node := q[0]',
            note: 'the front room',
            tone: 'blue',
            role: 'lookup',
            why: 'The queue always gives the floor left to right: 9 before 20.',
          },
          {
            match: 'q = q[1:]',
            note: 'take it off the front',
            tone: 'blue',
            role: 'pop',
            why: 'A room is read once, then leaves the line.',
          },
          {
            match: 'idx := i',
            note: '→ floor: i-th value, slot i',
            tone: 'blue',
            role: 'setup',
            why: 'Reading forwards, the i-th room lands in slot i.',
          },
          {
            match: 'if !ltr {',
            note: 'a ← floor?',
            tone: 'orange',
            role: 'branch',
            why: 'On backwards floors the slot is mirrored instead of reversing the row afterwards.',
          },
          {
            match: 'idx = sz - 1 - i',
            note: '← floor: 9 → slot 1, 20 → slot 0',
            tone: 'orange',
            role: 'update',
            why: 'The first room read goes to the last slot, so 20 ends up before 9.',
          },
          {
            match: 'level[idx] = node.Val',
            note: 'drop the value in its slot',
            tone: 'orange',
            role: 'store',
            why: 'Each value is written once, already in its zigzag place.',
          },
          {
            match: 'if node.Left != nil {',
            note: 'has a left kid?',
            tone: 'yellow',
            role: 'guard',
            why: 'Only real rooms join the queue; 9 has no kids, 20 has two.',
          },
          {
            match: 'q = append(q, node.Left)',
            note: 'kids join the back, left first',
            tone: 'yellow',
            role: 'push',
            why: 'Left before right keeps the next floor in left-to-right order for the queue.',
          },
          {
            match: 'if node.Right != nil {',
            note: 'has a right kid?',
            tone: 'yellow',
            role: 'guard',
            why: 'Same check on the right side before queueing it.',
          },
          {
            match: 'q = append(q, node.Right)',
            note: 'then the right kid',
            tone: 'yellow',
            role: 'push',
            why: '7 joins after 15, so floor 2 comes out 15, 7.',
          },
          {
            match: 'res = append(res, level)',
            note: 'save the finished row',
            tone: 'green',
            role: 'push',
            why: 'The row is complete once all sz rooms were placed.',
          },
          {
            match: 'ltr = !ltr',
            note: 'turn around for the next floor',
            tone: 'green',
            role: 'update',
            why: 'Like a lawnmower, every floor goes the opposite way from the one above.',
          },
          {
            match: 'return res',
            note: '[3] [20 9] [15 7]',
            tone: 'green',
            role: 'result',
            why: 'One row per floor, every second row backwards.',
          },
        ],
        cost: {
          time: 'every room is popped and written once → O(n)',
          space: 'the queue holds up to one floor, plus res → O(n)',
        },
      },
    },
  ],
};

export default spec;
