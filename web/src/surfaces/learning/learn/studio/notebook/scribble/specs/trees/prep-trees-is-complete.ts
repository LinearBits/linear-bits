import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5, null, 7] → false.
 * (1 on top; 2 left, 3 right; 4 and 5 under 2; 3 has no left child, only a right child 7.)
 * Instrumented catalog solution (queue shown front first):
 *   pop 1 push 2, 3        q = [2, 3]
 *   pop 2 push 4, 5        q = [3, 4, 5]
 *   pop 3 push nil, 7      q = [4, 5, nil, 7]
 *   pop 4 push nil, nil    q = [5, nil, 7, nil, nil]
 *   pop 5 push nil, nil    q = [nil, 7, nil, nil, nil, nil]
 *   pop nil → end = true   q = [7, nil, nil, nil, nil]
 *   pop 7 after the gap → false
 * Contrast [1, 2, 3, 4, 5, 6] → true: pops 1 2 3 4 5 6, then only nils (seven of them).
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 4 },
    { id: '2', x: 28, y: 32 },
    { id: '3', x: 72, y: 32 },
    { id: '4', x: 16, y: 60 },
    { id: '5', x: 40, y: 60 },
    { id: 'nil', x: 62, y: 60 },
    { id: '7', x: 84, y: 60 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
    { from: '3', to: 'nil' },
    { from: '3', to: '7' },
  ],
};

const GAP_EDGE = { from: '3', to: 'nil', tone: 'faint', style: 'dashed' } as const;

/** Served nodes done (a served nil stays orange), queued ones frontier, the popped one orange; nil shows once queued. */
function bfs(
  served: string[],
  queued: string[],
  now: string | null,
  nilShown: boolean,
): Pick<GraphFrame, 'nodes' | 'tones' | 'hide'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of queued) nodes[id] = 'frontier';
  for (const id of served) {
    nodes[id] = 'done';
    tones[id] = id === 'nil' ? 'orange' : 'green';
  }
  if (nilShown && nodes.nil === undefined) nodes.nil = 'dim';
  if (now) {
    nodes[now] = 'current';
    tones[now] = now === '7' ? 'red' : 'orange';
  }
  return nilShown ? { nodes, tones } : { nodes, tones, hide: ['nil'] };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-is-complete',
  title: 'How Is Complete works',
  kicker: 'Fill the seats row by row, left to right: is there a hole before the last kid?',
  steps: [
    {
      id: 'story',
      label: 'Cinema seats',
      title: 'Did the kids fill the seats in order?',
      tone: 'teal',
      body: [
        'Kids walk into a cinema shaped like a tree: 1 seat in the top row, 2 in the next, then 4. The usher’s rule: fill each row **left to right**, and only start a new row when the one above is full.',
        'A tree that follows the rule is [[teal|complete]]. Only the last row may be unfinished, and its kids must sit as far left as they can.',
      ],
      note: 'An empty cinema counts as complete.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, 4, 5, -, 7]',
        props: [
          { icon: 'person', label: 'Kids', sub: '6 of them', tone: 'teal', badge: '6' },
          { icon: 'tree', label: 'Seat tree', sub: 'rows of 1, 2, 4', tone: 'green' },
          { icon: 'flag', label: 'Complete?', sub: 'no hole, then kid', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'sit in', tone: 'faint' },
          { from: 1, to: 2, label: 'check', tone: 'faint', dashed: true },
        ],
        footer: 'In the list form, “-” is an empty seat.',
      },
    },
    {
      id: 'shapes',
      label: 'Complete or not',
      title: 'One empty seat in the wrong place',
      tone: 'pink',
      body: [
        'Tree [1, 2, 3, 4, 5, 6] is complete: the last row has 4, 5, 6 packed to the left.',
        'Our tree [1, 2, 3, 4, 5, -, 7] is **not**: the seat under 3 on the left is empty, yet kid 7 sits to its right.',
      ],
      note: 'The rule is about order: no empty seat may come before a filled one.',
      scene: {
        kind: 'cards',
        headline: 'Reading seats row by row, left to right',
        cards: [
          {
            title: 'Tree 1..6',
            lines: ['last row: 4 5 6 then empty', 'all holes at the very end'],
            value: 'complete',
            tone: 'green',
            icon: 'house',
          },
          {
            title: 'Our tree',
            lines: ['last row: 4 5 _ 7', 'a hole, then kid 7'],
            value: 'not',
            tone: 'red',
            icon: 'bomb',
          },
        ],
        footer: 'So: read the seats in order and look for a kid after a hole.',
      },
    },
    {
      id: 'why-nils',
      label: 'Keep the holes',
      title: 'Write down the empty seats too',
      tone: 'purple',
      body: [
        'A normal level-by-level walk only lists the kids: 1 2 3 4 5 7. The hole is invisible!',
        'So this walk also puts every [[purple|empty seat]] (nil) in the queue. Now the list reads 1 2 3 4 5 nil 7, and the hole shows up right where it is.',
      ],
      note: 'Every kid adds both of its seats below it to the queue, filled or empty.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to list the seats',
        cards: [
          {
            title: 'Skip holes',
            lines: ['1 2 3 4 5 7', 'looks perfect', 'hole is lost'],
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Keep holes',
            lines: ['1 2 3 4 5 nil 7', 'hole before 7', 'easy to spot'],
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
        footer: 'Once a nil comes out of the queue, only nils may follow.',
      },
    },
    {
      id: 'idea',
      label: 'Hole, then a kid',
      title: 'After the first hole: only holes',
      tone: 'orange',
      body: [
        'Line up the seats in reading order. In a complete tree, all the kids come first and all the holes come after.',
        'Raise a flag ([[orange|end]]) at the first hole. Any kid after the flag means [[red|not complete]].',
      ],
      note: 'The complete tree’s row continues with nils only, so its flag never catches a kid.',
      scene: {
        kind: 'array',
        headline: 'Seats in reading order (first 7)',
        rows: [
          { label: 'ours', values: [1, 2, 3, 4, 5, 'nil', 7] },
          { label: '1..6', values: [1, 2, 3, 4, 5, 6, 'nil'] },
        ],
        frames: [
          {
            hint: 'Two reading orders, empty seats included.',
          },
          {
            hint: 'Ours: the hole comes before kid 7, so not complete. 1..6: the first hole is the last box.',
            marks: [
              { row: 0, from: 5, tone: 'orange', style: 'fill' },
              { row: 0, from: 6, tone: 'red', style: 'ring' },
              { row: 1, from: 0, to: 5, tone: 'green', style: 'done' },
              { row: 1, from: 6, tone: 'orange', style: 'fill' },
            ],
            pointers: [
              { row: 0, at: 5, label: 'end', tone: 'orange' },
              { row: 1, at: 6, label: 'end', tone: 'orange' },
            ],
            say: { text: 'a kid after the flag = a hole in the wrong place', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Queue walk',
      title: 'Serve the queue, holes included',
      tone: 'green',
      body: [
        'Take the front of the queue. A kid? Put its two seats below (filled or nil) at the back. A nil? Raise the **end** flag.',
        'If a kid comes out while the flag is up, stop: [[red|false]]. Blue = waiting in the queue, green = served.',
      ],
      note: 'Kids 4 and 5 add two nils each: their seats below are empty.',
      scene: {
        ...tree,
        headline: 'Breadth-first, nils included',
        frames: [
          {
            hint: 'Start: only seat 1 is in the queue. The flag is down.',
            ...bfs([], ['1'], null, false),
            strip: { label: 'queue', items: ['1'] },
            board: [{ label: 'end', value: 'false' }],
          },
          {
            hint: 'Serve 1: a kid. Add its seats 2 and 3.',
            ...bfs([], ['2', '3'], '1', false),
            strip: { label: 'queue', items: ['2', '3'] },
            board: [
              { label: 'pop', value: '1' },
              { label: 'end', value: 'false' },
            ],
          },
          {
            hint: 'Serve 2: a kid. Add its seats 4 and 5.',
            ...bfs(['1'], ['3', '4', '5'], '2', false),
            strip: { label: 'queue', items: ['3', '4', '5'] },
            board: [
              { label: 'pop', value: '2' },
              { label: 'end', value: 'false' },
            ],
          },
          {
            hint: 'Serve 3: a kid. Its left seat is empty: add nil, then 7.',
            ...bfs(['1', '2'], ['4', '5', 'nil', '7'], '3', true),
            edges: [GAP_EDGE],
            strip: { label: 'queue', items: ['4', '5', 'nil', '7'] },
            board: [
              { label: 'pop', value: '3' },
              { label: 'end', value: 'false' },
            ],
          },
          {
            hint: 'Serve 4: a kid with no seats below. Add nil, nil.',
            ...bfs(['1', '2', '3'], ['5', 'nil', '7'], '4', true),
            edges: [GAP_EDGE],
            strip: { label: 'queue', items: ['5', 'nil', '7', 'nil', 'nil'] },
            board: [
              { label: 'pop', value: '4' },
              { label: 'end', value: 'false' },
            ],
          },
          {
            hint: 'Serve 5: also no seats below. Add nil, nil.',
            ...bfs(['1', '2', '3', '4'], ['nil', '7'], '5', true),
            edges: [GAP_EDGE],
            strip: { label: 'queue', items: ['nil', '7', 'nil', 'nil', 'nil', 'nil'] },
            board: [
              { label: 'pop', value: '5' },
              { label: 'end', value: 'false' },
            ],
          },
          {
            hint: 'Serve a nil: the empty seat under 3. Raise the flag: end = true.',
            ...bfs(['1', '2', '3', '4', '5'], ['7'], 'nil', true),
            edges: [GAP_EDGE],
            strip: { label: 'queue', items: ['7', 'nil', 'nil', 'nil', 'nil'] },
            board: [
              { label: 'pop', value: 'nil' },
              { label: 'end', value: 'true', tone: 'orange' },
            ],
          },
          {
            hint: 'Serve 7: a kid, but the flag is up! A kid after a hole: return false.',
            ...bfs(['1', '2', '3', '4', '5', 'nil'], [], '7', true),
            edges: [GAP_EDGE, { from: '3', to: '7', tone: 'red', style: 'bold' }],
            strip: { label: 'queue', items: ['nil', 'nil', 'nil', 'nil'] },
            board: [
              { label: 'pop', value: '7' },
              { label: 'end', value: 'true', tone: 'orange' },
              { label: 'returns', value: 'false', tone: 'red' },
            ],
            say: { text: 'kid 7 came after the empty seat', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Not complete: a hole before kid 7',
      tone: 'pink',
      body: [
        'The walk returned [[red|false]]. The empty seat under 3 on the left came out of the queue **before** kid 7.',
        'Move kid 7 into that empty seat and the tree becomes [1, 2, 3, 4, 5, 7]: complete.',
      ],
      note: 'isComplete([1, 2, 3, 4, 5, null, 7]) → false.',
      scene: {
        ...tree,
        headline: 'The hole and the kid after it',
        frames: [
          {
            hint: 'The orange empty seat comes first in reading order, then red kid 7.',
            nodes: {
              nil: 'current',
              '7': 'current',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'done',
            },
            tones: { nil: 'orange', '7': 'red' },
            edges: [GAP_EDGE, { from: '3', to: '7', tone: 'red', style: 'bold' }],
            board: [{ label: 'isComplete', value: 'false', tone: 'red' }],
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
        'A plain queue walk, except both children always go in, nil or not. The end flag goes up at the first nil, and a real node after it means false.',
      ],
      note: 'If the queue runs dry with no kid after the flag, the tree is complete.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc isComplete(root *TreeNode) bool {\n\tif root == nil {\n\t\treturn true\n\t}\n\tq := []*TreeNode{root}\n\tend := false\n\tfor len(q) > 0 {\n\t\tnode := q[0]\n\t\tq = q[1:]\n\t\tif node == nil {\n\t\t\tend = true\n\t\t} else {\n\t\t\tif end {\n\t\t\t\treturn false\n\t\t\t}\n\t\t\tq = append(q, node.Left, node.Right)\n\t\t}\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no seats at all?',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty cinema breaks no seating rule.',
          },
          {
            match: 'return true',
            note: 'empty tree is complete',
            tone: 'yellow',
            role: 'result',
            why: 'Nobody sits in the wrong place when nobody sits at all.',
          },
          {
            match: 'q := []*TreeNode{root}',
            note: 'the queue starts with seat 1',
            tone: 'blue',
            role: 'setup',
            why: "A queue visits seats row by row, left to right: the usher's reading order.",
          },
          {
            match: 'end := false',
            note: 'the flag is down',
            tone: 'orange',
            role: 'setup',
            why: 'The flag goes up at the first empty seat; after that only empty seats are allowed.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'serve until the queue is empty',
            tone: 'blue',
            role: 'loop',
            why: 'Every seat, filled or empty, comes out of the queue in reading order.',
          },
          {
            match: 'node := q[0]',
            note: 'serve the front',
            tone: 'green',
            role: 'lookup',
            why: 'The front is the next seat in reading order.',
          },
          {
            match: 'q = q[1:]',
            note: 'take it out of the queue',
            tone: 'green',
            role: 'pop',
            why: 'Each seat is served once.',
          },
          {
            match: 'if node == nil {',
            note: 'an empty seat?',
            tone: 'orange',
            role: 'branch',
            why: 'Holes are in the queue on purpose, so the walk can spot them.',
          },
          {
            match: 'end = true',
            note: 'first empty seat: raise the flag',
            tone: 'orange',
            role: 'update',
            why: 'The empty seat under 3 on the left raises the flag.',
          },
          {
            match: 'if end {',
            note: 'a kid after the flag?',
            tone: 'red',
            role: 'guard',
            why: 'In a complete tree every kid comes before every hole.',
          },
          {
            match: 'return false',
            note: 'a kid after the flag: kid 7',
            tone: 'red',
            role: 'result',
            why: 'Kid 7 comes out after the hole, so the seating is wrong.',
          },
          {
            match: 'q = append(q, node.Left, node.Right)',
            note: 'both seats go in, even nil',
            tone: 'purple',
            role: 'push',
            why: 'Queueing empty seats too is what makes a hole show up in the right place.',
          },
          {
            match: 'return true',
            note: 'no kid after a hole',
            tone: 'green',
            role: 'result',
            why: 'Only reached when all kids came before all holes, like [1, 2, 3, 4, 5, 6].',
          },
        ],
        cost: {
          time: 'each node and each nil seat served once → O(n)',
          space: 'the queue holds about one row → O(n)',
        },
      },
    },
  ],
};

export default spec;
