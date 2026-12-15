import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [3, 9, 20, null, null, 15, 7] → [[3], [9, 20], [15, 7]].
 * (3 on top; 9 left, 20 right; 15 and 7 are 20's children.)
 * Instrumented catalog solution:
 *   round q=[3]  sz 1: pop 3 → level [3],  q [9 20]
 *   round q=[9 20] sz 2: pop 9 → level [9 _], q [20]
 *                        pop 20 → level [9 20], q [15 7]
 *   round q=[15 7] sz 2: pop 15 → level [15 _], q [7]
 *                        pop 7 → level [15 7], q []
 *   out [[3] [9 20] [15 7]]
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '3', x: 50, y: 6 },
    { id: '9', x: 26, y: 46 },
    { id: '20', x: 74, y: 46 },
    { id: '15', x: 58, y: 88 },
    { id: '7', x: 90, y: 88 },
  ],
  edges: [
    { from: '3', to: '9' },
    { from: '3', to: '20' },
    { from: '20', to: '15' },
    { from: '20', to: '7' },
  ],
};

const FLOOR: Record<string, 'pink' | 'blue' | 'green'> = {
  '3': 'pink',
  '9': 'blue',
  '20': 'blue',
  '15': 'green',
  '7': 'green',
};

/** Photographed nodes in their floor colour, waiting ones as frontier, the one served now orange. */
function serve(
  done: string[],
  waiting: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of done) {
    nodes[id] = 'done';
    const tone = FLOOR[id];
    if (tone) tones[id] = tone;
  }
  for (const id of waiting) nodes[id] = 'frontier';
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-level-order',
  title: 'How Level Order works',
  kicker: 'Photograph a tree floor by floor, left to right, one photo per floor',
  steps: [
    {
      id: 'story',
      label: 'Floor photos',
      title: 'One photo for every floor',
      tone: 'teal',
      body: [
        'A tree of numbers stands like a building: 3 on the top floor, 9 and 20 on the next, 15 and 7 at the bottom.',
        'Take one photo per floor, reading each floor [[teal|left to right]], and stack the photos top to bottom. That stack is the answer.',
      ],
      note: 'An empty tree has no floors: the Go code returns nil.',
      scene: {
        kind: 'story',
        headline: 'Tree [3, 9, 20, -, -, 15, 7]',
        props: [
          { icon: 'tree', label: 'Number tree', sub: '5 nodes', tone: 'teal', badge: '5' },
          { icon: 'camera', label: 'Camera', sub: 'one floor a shot', tone: 'orange' },
          { icon: 'book', label: 'Photo album', sub: 'top floor first', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'shoots', tone: 'faint' },
          { from: 1, to: 2, label: 'files', tone: 'faint', dashed: true },
        ],
        footer: 'Each node only knows its own left and right child.',
      },
    },
    {
      id: 'one-line',
      label: 'One long line?',
      title: 'A waiting line gives the order…',
      tone: 'pink',
      body: [
        'A waiting line (a **queue**) visits nodes in the right order: serve the front, send its kids to the back. Here that gives 3, 9, 20, 15, 7.',
        'But the answer wants **floors**, and one long line forgets where each floor ends. We need to know when to start a new photo.',
      ],
      note: 'The order is already right. Only the floor breaks are missing.',
      scene: {
        kind: 'cards',
        headline: 'Same visit order, different shape',
        cards: [
          {
            title: 'Plain queue',
            lines: [
              'serve front, kids join back',
              'order 3, 9, 20, 15, 7',
              'no idea where floors end',
            ],
            value: '3 9 20 15 7',
            tone: 'red',
            icon: 'ticket',
          },
          {
            title: 'Queue + count',
            lines: ['count the line first', 'serve exactly that many', 'they are one floor'],
            value: '3|9 20|15 7',
            tone: 'green',
            icon: 'camera',
            wins: true,
          },
        ],
        footer: 'Counting the line at the start of a round marks the floor.',
      },
    },
    {
      id: 'count-line',
      label: 'Count the line',
      title: 'Count the line before each round',
      tone: 'orange',
      body: [
        'The tape shows everyone who ever joins the line, in order. At the start of a round, the line holds **exactly one floor**: count it, that is sz.',
        'Serve sz nodes. Their kids join the back, behind the bracket, and wait for the [[orange|next]] round.',
      ],
      note: 'sz is counted once, before serving. Kids who arrive later are not part of this floor.',
      scene: {
        kind: 'array',
        headline: 'Everyone who joins the line, in order',
        rows: [{ label: 'line', values: [3, 9, 20, 15, 7] }],
        showIndex: false,
        frames: [
          {
            hint: 'Round 1: the line holds only 3. sz = 1: this photo is just [3].',
            marks: [
              { from: 0, tone: 'pink', style: 'bracket' },
              { from: 1, to: 4, tone: 'faint', style: 'fill' },
            ],
            pointers: [{ at: 0, label: 'front', tone: 'orange' }],
            board: [{ label: 'sz', value: '1', tone: 'pink' }],
          },
          {
            hint: '3 is served; its kids 9 and 20 joined. Round 2: the line holds 2. sz = 2.',
            marks: [
              { from: 0, tone: 'pink', style: 'done' },
              { from: 1, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, to: 4, tone: 'faint', style: 'fill' },
            ],
            pointers: [{ at: 1, label: 'front', tone: 'orange' }],
            board: [{ label: 'sz', value: '2', tone: 'blue' }],
          },
          {
            hint: 'Serving 20 brings 15 and 7 to the back, outside the bracket. They wait.',
            marks: [
              { from: 0, tone: 'pink', style: 'done' },
              { from: 1, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, to: 4, tone: 'green', style: 'ring' },
            ],
            pointers: [{ at: 2, label: 'front', tone: 'orange' }],
            board: [
              { label: 'sz', value: '2', tone: 'blue' },
              { label: 'served', value: '2 of 2' },
            ],
          },
          {
            hint: 'Round 3: the line holds 15 and 7. sz = 2: the last photo.',
            marks: [
              { from: 0, tone: 'pink', style: 'done' },
              { from: 1, to: 2, tone: 'blue', style: 'done' },
              { from: 3, to: 4, tone: 'green', style: 'bracket' },
            ],
            pointers: [{ at: 3, label: 'front', tone: 'orange' }],
            board: [{ label: 'sz', value: '2', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Serve the line',
      title: 'Serve one floor per round',
      tone: 'green',
      body: [
        'Now on the tree. Each round: count the queue (sz), then pop sz nodes, writing each into this floor’s photo and pushing its left kid, then its right kid.',
        'Orange = served now. Dashed = waiting in the queue. Coloured = already in a photo.',
      ],
      note: 'The queue strip shows who is waiting, front first.',
      scene: {
        ...tree,
        headline: 'Pink = floor 0, blue = floor 1, green = floor 2',
        frames: [
          {
            hint: 'Start: the queue holds the root. Round 1 counts it: sz = 1.',
            ...serve([], ['3'], null),
            strip: { label: 'queue', items: ['3'] },
            board: [
              { label: 'sz', value: '1' },
              { label: 'level', value: '[_]' },
            ],
          },
          {
            hint: 'Pop 3 into the photo. Push its kids 9 and 20. One served of one: photo [3] done.',
            ...serve([], ['9', '20'], '3'),
            edges: [
              { from: '3', to: '9', tone: 'orange' },
              { from: '3', to: '20', tone: 'orange' },
            ],
            strip: { label: 'queue', items: ['9', '20'] },
            board: [
              { label: 'sz', value: '1' },
              { label: 'level', value: '[3]', tone: 'pink' },
              { label: 'out rows', value: '1' },
            ],
          },
          {
            hint: 'Round 2 counts the queue: sz = 2. Pop 9; it has no kids.',
            ...serve(['3'], ['20'], '9'),
            strip: { label: 'queue', items: ['20'] },
            board: [
              { label: 'sz', value: '2' },
              { label: 'level', value: '[9, _]' },
              { label: 'out rows', value: '1' },
            ],
          },
          {
            hint: 'Pop 20, push 15 and 7. Two served of two: photo [9, 20] done.',
            ...serve(['3', '9'], ['15', '7'], '20'),
            edges: [
              { from: '20', to: '15', tone: 'orange' },
              { from: '20', to: '7', tone: 'orange' },
            ],
            strip: { label: 'queue', items: ['15', '7'] },
            board: [
              { label: 'sz', value: '2' },
              { label: 'level', value: '[9, 20]', tone: 'blue' },
              { label: 'out rows', value: '2' },
            ],
            say: { text: '15 and 7 wait for the next round', tone: 'green' },
          },
          {
            hint: 'Round 3 counts the queue: sz = 2. Pop 15; no kids.',
            ...serve(['3', '9', '20'], ['7'], '15'),
            strip: { label: 'queue', items: ['7'] },
            board: [
              { label: 'sz', value: '2' },
              { label: 'level', value: '[15, _]' },
              { label: 'out rows', value: '2' },
            ],
          },
          {
            hint: 'Pop 7; no kids. Photo [15, 7] done. The queue is empty, so the loop stops.',
            ...serve(['3', '9', '20', '15'], [], '7'),
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'sz', value: '2' },
              { label: 'level', value: '[15, 7]', tone: 'green' },
              { label: 'out rows', value: '3' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three floors, three photos',
      tone: 'pink',
      body: [
        'Stack the photos top to bottom: [[pink|3]], then [[blue|9, 20]], then [[green|15, 7]].',
        'Every node was served exactly once, and each round served exactly one floor.',
      ],
      note: 'levelOrder([3, 9, 20, null, null, 15, 7]) gives three rows: (3), (9, 20), (15, 7).',
      scene: {
        kind: 'array',
        headline: 'out, one row per floor',
        rows: [
          { label: 'floor 0', values: [3] },
          { label: 'floor 1', values: [9, 20] },
          { label: 'floor 2', values: [15, 7] },
        ],
        frames: [
          {
            hint: 'Row lengths 1, 2, 2 are the sz counted at the start of each round.',
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'blue', style: 'fill' },
              { row: 2, from: 0, to: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'rounds', value: '3' },
              { label: 'pops', value: '5' },
            ],
          },
        ],
      },
    },
    {
      id: 'empty',
      label: 'An empty tree',
      title: 'No root, no photos',
      tone: 'yellow',
      body: [
        'If the tree is empty there is nothing to put in the queue. The Go code checks that first and returns [[yellow|nil]] straight away.',
        'Otherwise the queue starts with the root, and the rounds run until nobody is waiting.',
      ],
      note: 'The loop needs the root in the queue to start, so the empty case is handled before it.',
      scene: {
        kind: 'cards',
        headline: 'Two ways the walk can start',
        cards: [
          {
            title: 'root == nil',
            lines: ['nothing to queue', 'return nil at once'],
            value: 'nil',
            tone: 'yellow',
            icon: 'box',
          },
          {
            title: 'root exists',
            lines: ['queue = [root]', 'one round per floor'],
            value: '3 rounds',
            tone: 'green',
            icon: 'tree',
          },
        ],
        footer: 'Our example tree has a root, so it takes 3 rounds.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'One queue, one count per round. sz := len(q) freezes the size of this floor before any kid joins, so the inner loop pops exactly one floor.',
      ],
      note: 'q = q[1:] is “serve the front”; append is “join the back”.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc levelOrder(root *TreeNode) [][]int {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tout := [][]int{}\n\tq := []*TreeNode{root}\n\tfor len(q) > 0 {\n\t\tsz := len(q)\n\t\tlevel := make([]int, sz)\n\t\tfor i := 0; i < sz; i++ {\n\t\t\tnode := q[0]\n\t\t\tq = q[1:]\n\t\t\tlevel[i] = node.Val\n\t\t\tif node.Left != nil {\n\t\t\t\tq = append(q, node.Left)\n\t\t\t}\n\t\t\tif node.Right != nil {\n\t\t\t\tq = append(q, node.Right)\n\t\t\t}\n\t\t}\n\t\tout = append(out, level)\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree?',
            tone: 'yellow',
            role: 'guard',
            why: 'With no root there is nothing to put in the queue.',
          },
          {
            match: 'return nil',
            note: 'empty tree: no photos',
            tone: 'yellow',
            role: 'result',
            why: 'No floors means no photos.',
          },
          {
            match: 'out := [][]int{}',
            note: 'the stack of photos',
            tone: 'pink',
            role: 'setup',
            why: 'One photo per floor goes here, top floor first.',
          },
          {
            match: 'q := []*TreeNode{root}',
            note: 'the line starts with the root',
            tone: 'orange',
            role: 'setup',
            why: 'A queue serves nodes floor by floor, left to right.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'one round per floor',
            tone: 'orange',
            role: 'loop',
            why: 'Each round serves exactly one floor; when the line is empty, all floors are photographed.',
          },
          {
            match: 'sz := len(q)',
            note: 'count the line: this is one floor',
            tone: 'pink',
            role: 'setup',
            why: 'At the start of a round the line holds exactly one floor: 9 and 20 make sz 2.',
          },
          {
            match: 'level := make([]int, sz)',
            note: 'an empty photo with sz spots',
            tone: 'blue',
            role: 'setup',
            why: 'The floor size is known, so the photo is made the right size up front.',
          },
          {
            match: 'for i := 0; i < sz; i++ {',
            note: 'serve exactly sz nodes',
            tone: 'orange',
            role: 'loop',
            why: 'Kids pushed during the round belong to the next floor, so stop after sz.',
          },
          {
            match: 'node := q[0]',
            note: 'the front of the line',
            tone: 'orange',
            role: 'lookup',
            why: 'The line hands out each floor left to right.',
          },
          {
            match: 'q = q[1:]',
            note: 'serve the front of the line',
            tone: 'orange',
            role: 'pop',
            why: 'A served node leaves the line for good.',
          },
          {
            match: 'level[i] = node.Val',
            note: 'write it into this floor’s photo',
            tone: 'blue',
            role: 'store',
            why: 'The i-th node served on this floor is the i-th from the left.',
          },
          {
            match: 'if node.Left != nil {',
            note: 'has a left kid?',
            tone: 'green',
            role: 'guard',
            why: 'Only real nodes join the line; 9 has no kids.',
          },
          {
            match: 'q = append(q, node.Left)',
            note: 'kids join the back, left first',
            tone: 'green',
            role: 'push',
            why: 'Left before right keeps the next floor in left-to-right order: 15 before 7.',
          },
          {
            match: 'if node.Right != nil {',
            note: 'has a right kid?',
            tone: 'green',
            role: 'guard',
            why: 'Same check for the right kid.',
          },
          {
            match: 'q = append(q, node.Right)',
            note: 'then the right kid',
            tone: 'green',
            role: 'push',
            why: 'It waits behind the bracket for the next round.',
          },
          {
            match: 'out = append(out, level)',
            note: 'file the photo',
            tone: 'pink',
            role: 'push',
            why: 'The floor is complete once all sz nodes were written.',
          },
          {
            match: 'return out',
            note: '[3] [9 20] [15 7]',
            tone: 'pink',
            role: 'result',
            why: 'The photos stacked top to bottom.',
          },
        ],
        cost: {
          time: 'every node joins and leaves the line once → O(n)',
          space: 'the line holds at most one floor plus kids → O(w)',
        },
      },
    },
  ],
};

export default spec;
