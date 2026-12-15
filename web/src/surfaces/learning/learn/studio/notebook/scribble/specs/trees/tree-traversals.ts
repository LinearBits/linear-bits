import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5] (1 on top, 2 and 3 under it, 4 and 5 under 2).
 * Instrumented catalog solution, the moment each value is appended to out:
 *   preorder   1 | 2 | 4 | 5 | 3          → [1, 2, 4, 5, 3]
 *   inorder    4 | 2 | 5 | 1 | 3          → [4, 2, 5, 1, 3]
 *   postorder  4 | 5 | 2 | 3 | 1          → [4, 5, 2, 3, 1]
 *   levelorder pop 1 q[2 3] · pop 2 q[3 4 5] · pop 3 q[4 5] · pop 4 q[5] · pop 5 q[]
 *              → [1, 2, 3, 4, 5]
 * An empty tree gives [].
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 28, y: 42 },
    { id: '3', x: 72, y: 42 },
    { id: '4', x: 14, y: 80 },
    { id: '5', x: 42, y: 80 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
  ],
};

/** Written nodes green, the one written now orange, open-but-unwritten ones yellow. */
function walk(
  written: string[],
  now: string | null,
  open: string[],
): Pick<GraphFrame, 'nodes' | 'tones'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of open) {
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
  itemId: 'tree-traversals',
  title: 'How Tree Traversals work',
  kicker: 'Five rooms in a treehouse, one guide, and four ways to write the tour',
  steps: [
    {
      id: 'story',
      label: 'The treehouse tour',
      title: 'Visit every room, in a set order',
      tone: 'teal',
      body: [
        'A treehouse has five rooms joined by ladders. Room [[teal|1]] is on top; rooms 2 and 3 hang under it; rooms 4 and 5 hang under room 2.',
        'A guide visits every room and writes its number in a notebook. The **order name** says when to write: preorder, inorder, postorder or levelorder.',
      ],
      note: 'Every room hangs from one room above it and has at most two rooms below: a left one and a right one. That is a binary tree.',
      scene: {
        kind: 'story',
        headline: 'Same rooms, different notebook orders',
        props: [
          { icon: 'tree', label: 'Treehouse', sub: '5 rooms, ladders', tone: 'teal', badge: '5' },
          { icon: 'person', label: 'Guide', sub: 'visits every room', tone: 'orange' },
          { icon: 'book', label: 'Notebook', sub: 'room numbers', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'walks', tone: 'faint' },
          { from: 1, to: 2, label: 'writes', tone: 'faint', dashed: true },
        ],
        footer: 'An empty treehouse gives an empty notebook: [].',
      },
    },
    {
      id: 'orders',
      label: 'Three deep orders',
      title: 'When do you write the room down?',
      tone: 'blue',
      body: [
        'Three orders walk **deep**: go all the way down one side before trying the other. They only differ in **when** the room itself is written: before both sides, between them, or after both.',
        'The fourth, [[purple|levelorder]], walks **wide** instead: floor by floor, left to right.',
      ],
      note: '“Pre” means before, “in” means in between, “post” means after. Always about the room versus its two sides.',
      scene: {
        kind: 'cards',
        headline: 'Me, my left side, my right side',
        cards: [
          {
            title: 'preorder',
            lines: ['me first', 'then left side', 'then right side'],
            tone: 'orange',
            icon: 'flag',
          },
          {
            title: 'inorder',
            lines: ['left side first', 'then me', 'then right side'],
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'postorder',
            lines: ['left side first', 'then right side', 'me last'],
            tone: 'green',
            icon: 'trophy',
          },
        ],
        footer: 'A “side” is a whole little tree, walked the same way.',
      },
    },
    {
      id: 'three-visits',
      label: 'Passed three times',
      title: 'The guide passes room 2 three times',
      tone: 'orange',
      body: [
        'Follow the guide around room 2. She **arrives** from above, goes down to 4 and comes back, goes down to 5 and comes back, then **leaves** upward.',
        'So she stands at room 2 three times. Preorder writes at the 1st, inorder at the 2nd, postorder at the 3rd. Same walk every time!',
      ],
      note: 'This is why one recursive function shape fits all three orders: only the line that writes moves.',
      scene: {
        ...tree,
        headline: 'Arrive · between · leave',
        frames: [
          {
            hint: '1st time at room 2: she just arrived from room 1. Preorder writes 2 now.',
            nodes: { '2': 'current' },
            tones: { '2': 'orange' },
            tags: { '2': '1st' },
            edges: [{ from: '1', to: '2', tone: 'orange' }],
          },
          {
            hint: '2nd time: back from room 4, before going to 5. Inorder writes 2 now.',
            nodes: { '2': 'current', '4': 'done' },
            tones: { '2': 'blue', '4': 'green' },
            tags: { '2': '2nd' },
            edges: [{ from: '2', to: '4', tone: 'blue' }],
          },
          {
            hint: '3rd time: back from room 5, about to leave. Postorder writes 2 now.',
            nodes: { '2': 'current', '4': 'done', '5': 'done' },
            tones: { '2': 'green', '4': 'green', '5': 'green' },
            tags: { '2': '3rd' },
            edges: [
              { from: '2', to: '5', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
            ],
            say: { text: 'write at the 1st, 2nd or 3rd pass', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'preorder',
      label: 'Preorder walk',
      title: 'Preorder: write on arrival',
      tone: 'orange',
      body: [
        'The rule: arrive, [[orange|write]], then walk the left side, then the right side. An empty spot (no room there) just sends you back.',
      ],
      note: 'Green = already in the notebook. Orange = written just now.',
      scene: {
        ...tree,
        headline: 'preorder: me, left, right',
        frames: [
          {
            hint: 'Start above room 1. The notebook is empty.',
            strip: { label: 'out', items: [] },
          },
          {
            hint: 'Arrive at 1: write it, then go left.',
            ...walk([], '1', []),
            strip: { label: 'out', items: ['1'] },
          },
          {
            hint: 'Arrive at 2: write it, then go left again.',
            ...walk(['1'], '2', []),
            edges: [{ from: '1', to: '2', tone: 'orange' }],
            strip: { label: 'out', items: ['1', '2'] },
          },
          {
            hint: 'Arrive at 4: write it. Both its spots are empty, so climb back to 2.',
            ...walk(['1', '2'], '4', []),
            edges: [{ from: '2', to: '4', tone: 'orange' }],
            strip: { label: 'out', items: ['1', '2', '4'] },
          },
          {
            hint: 'Room 2’s right side: arrive at 5 and write it.',
            ...walk(['1', '2', '4'], '5', []),
            edges: [{ from: '2', to: '5', tone: 'orange' }],
            strip: { label: 'out', items: ['1', '2', '4', '5'] },
          },
          {
            hint: 'Room 2 is finished. Back at 1, go right: arrive at 3 and write it.',
            ...walk(['1', '2', '4', '5'], '3', []),
            edges: [{ from: '1', to: '3', tone: 'orange' }],
            strip: { label: 'out', items: ['1', '2', '4', '5', '3'] },
            say: { text: 'preorder: 1 2 4 5 3', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'inorder',
      label: 'Inorder walk',
      title: 'Inorder: left side first',
      tone: 'blue',
      body: [
        'The rule: walk the whole left side, then [[blue|write]] the room, then walk the right side. A room has to wait (yellow) until its left side is done.',
      ],
      note: 'In a binary search tree (smaller on the left), inorder writes the numbers sorted.',
      scene: {
        ...tree,
        headline: 'inorder: left, me, right',
        frames: [
          {
            hint: 'Arrive at 1, but don’t write yet: its left side comes first.',
            ...walk([], null, ['1']),
            strip: { label: 'out', items: [] },
          },
          {
            hint: 'Down to 2 (waits too), down to 4. 4 has no left side: write 4.',
            ...walk([], '4', ['1', '2']),
            edges: [
              { from: '1', to: '2', tone: 'yellow' },
              { from: '2', to: '4', tone: 'orange' },
            ],
            strip: { label: 'out', items: ['4'] },
          },
          {
            hint: '4 has no right side. Back at 2: its left side is done, so write 2.',
            ...walk(['4'], '2', ['1']),
            strip: { label: 'out', items: ['4', '2'] },
          },
          {
            hint: 'Room 2’s right side: down to 5. No left side: write 5.',
            ...walk(['4', '2'], '5', ['1']),
            edges: [{ from: '2', to: '5', tone: 'orange' }],
            strip: { label: 'out', items: ['4', '2', '5'] },
          },
          {
            hint: 'Room 1’s whole left side is done. Now write 1.',
            ...walk(['4', '2', '5'], '1', []),
            strip: { label: 'out', items: ['4', '2', '5', '1'] },
          },
          {
            hint: 'Room 1’s right side: down to 3. No left side: write 3.',
            ...walk(['4', '2', '5', '1'], '3', []),
            edges: [{ from: '1', to: '3', tone: 'orange' }],
            strip: { label: 'out', items: ['4', '2', '5', '1', '3'] },
            say: { text: 'inorder: 4 2 5 1 3', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'postorder',
      label: 'Postorder walk',
      title: 'Postorder: write when leaving',
      tone: 'green',
      body: [
        'The rule: walk the left side, walk the right side, and only then [[green|write]] the room, just before leaving it for good.',
      ],
      note: 'The top room is always written last in postorder.',
      scene: {
        ...tree,
        headline: 'postorder: left, right, me',
        frames: [
          {
            hint: 'Arrive at 1. It waits until both of its sides are done.',
            ...walk([], null, ['1']),
            strip: { label: 'out', items: [] },
          },
          {
            hint: 'Down to 2 (waits), down to 4. 4 has no sides at all: write 4.',
            ...walk([], '4', ['1', '2']),
            edges: [
              { from: '1', to: '2', tone: 'yellow' },
              { from: '2', to: '4', tone: 'orange' },
            ],
            strip: { label: 'out', items: ['4'] },
          },
          {
            hint: 'Back at 2, go right to 5. No sides: write 5.',
            ...walk(['4'], '5', ['1', '2']),
            edges: [{ from: '2', to: '5', tone: 'orange' }],
            strip: { label: 'out', items: ['4', '5'] },
          },
          {
            hint: 'Both of room 2’s sides are done: write 2 as she leaves it.',
            ...walk(['4', '5'], '2', ['1']),
            strip: { label: 'out', items: ['4', '5', '2'] },
          },
          {
            hint: 'Back at 1, go right to 3. No sides: write 3.',
            ...walk(['4', '5', '2'], '3', ['1']),
            edges: [{ from: '1', to: '3', tone: 'orange' }],
            strip: { label: 'out', items: ['4', '5', '2', '3'] },
          },
          {
            hint: 'Both of room 1’s sides are done: write 1, last of all.',
            ...walk(['4', '5', '2', '3'], '1', []),
            strip: { label: 'out', items: ['4', '5', '2', '3', '1'] },
            say: { text: 'postorder: 4 5 2 3 1', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'levelorder',
      label: 'Levelorder walk',
      title: 'Levelorder: floor by floor',
      tone: 'purple',
      body: [
        'Levelorder can’t walk deep: it needs a waiting line, a [[purple|queue]]. Take the room at the **front**, write it, and put its left and right rooms at the **back**.',
        'Rooms join the line floor by floor, so they leave it floor by floor too.',
      ],
      note: 'A queue is first in, first out, like a line at a shop.',
      scene: {
        ...tree,
        headline: 'Front of the queue is written next',
        frames: [
          {
            hint: 'The queue starts with the top room, 1. The notebook is empty.',
            ...walk([], null, ['1']),
            strip: { label: 'queue', items: ['1'] },
            board: [{ label: 'out', value: '—' }],
          },
          {
            hint: 'Take 1 from the front and write it. Its rooms 2 and 3 join the back.',
            ...walk([], '1', ['2', '3']),
            strip: { label: 'queue', items: ['2', '3'] },
            board: [{ label: 'out', value: '1', tone: 'purple' }],
          },
          {
            hint: 'Take 2 and write it. Its rooms 4 and 5 join the back, behind 3.',
            ...walk(['1'], '2', ['3', '4', '5']),
            strip: { label: 'queue', items: ['3', '4', '5'] },
            board: [{ label: 'out', value: '1 2', tone: 'purple' }],
          },
          {
            hint: 'Take 3 and write it. No rooms below it, so nobody joins.',
            ...walk(['1', '2'], '3', ['4', '5']),
            strip: { label: 'queue', items: ['4', '5'] },
            board: [{ label: 'out', value: '1 2 3', tone: 'purple' }],
          },
          {
            hint: 'Take 4 and write it. Nothing below.',
            ...walk(['1', '2', '3'], '4', ['5']),
            strip: { label: 'queue', items: ['5'] },
            board: [{ label: 'out', value: '1 2 3 4', tone: 'purple' }],
          },
          {
            hint: 'Take 5 and write it. The queue is empty, so the tour is over.',
            ...walk(['1', '2', '3', '4'], '5', []),
            strip: { label: 'queue', items: [] },
            board: [{ label: 'out', value: '1 2 3 4 5', tone: 'purple' }],
            say: { text: 'levelorder: 1 2 3 4 5', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'Four notebooks',
      title: 'Read the four notebooks',
      tone: 'pink',
      body: [
        'Same five rooms, four different notebooks. The order name picks the row.',
        'Notice room 1: first in preorder and levelorder, in the middle for inorder, last for postorder.',
      ],
      note: 'preorder [1,2,4,5,3] · inorder [4,2,5,1,3] · postorder [4,5,2,3,1] · levelorder [1,2,3,4,5].',
      scene: {
        kind: 'grid',
        headline: 'One tree, four orders',
        rowLabels: ['pre', 'in', 'post', 'lvl'],
        cells: [
          [1, 2, 4, 5, 3],
          [4, 2, 5, 1, 3],
          [4, 5, 2, 3, 1],
          [1, 2, 3, 4, 5],
        ],
        frames: [
          {
            hint: 'Each row is what treeTraversals returns for that order name.',
            marks: [
              { r: 0, c: 0, c2: 4, tone: 'orange', style: 'fill' },
              { r: 1, c: 0, c2: 4, tone: 'blue', style: 'fill' },
              { r: 2, c: 0, c2: 4, tone: 'green', style: 'fill' },
              { r: 3, c: 0, c2: 4, tone: 'purple', style: 'fill' },
            ],
          },
          {
            hint: 'Room 1 (circled) moves around: first, middle, last, first.',
            marks: [
              { r: 0, c: 0, tone: 'pink', style: 'ring' },
              { r: 1, c: 3, tone: 'pink', style: 'ring' },
              { r: 2, c: 4, tone: 'pink', style: 'ring' },
              { r: 3, c: 0, tone: 'pink', style: 'ring' },
            ],
            say: { text: 'the order name decides where the room lands', tone: 'pink' },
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
        'The three deep walks are the same function with the write line moved: before both calls, between them, or after both. Levelorder drains a queue instead.',
      ],
      note: 'The recursion remembers the way back up, like the yellow rooms waiting their turn.',
      scene: {
        kind: 'code',
        code: 'type Node struct {\n\tVal         int\n\tLeft, Right *Node\n}\n\nfunc preorder(n *Node, out *[]int) {\n\tif n == nil {\n\t\treturn\n\t}\n\t*out = append(*out, n.Val)\n\tpreorder(n.Left, out)\n\tpreorder(n.Right, out)\n}\n\nfunc inorder(n *Node, out *[]int) {\n\tif n == nil {\n\t\treturn\n\t}\n\tinorder(n.Left, out)\n\t*out = append(*out, n.Val)\n\tinorder(n.Right, out)\n}\n\nfunc postorder(n *Node, out *[]int) {\n\tif n == nil {\n\t\treturn\n\t}\n\tpostorder(n.Left, out)\n\tpostorder(n.Right, out)\n\t*out = append(*out, n.Val)\n}\n\nfunc levelOrder(root *Node) []int {\n\tout := []int{}\n\tif root == nil {\n\t\treturn out\n\t}\n\tq := []*Node{root}\n\tfor len(q) > 0 {\n\t\tn := q[0]\n\t\tq = q[1:]\n\t\tout = append(out, n.Val)\n\t\tif n.Left != nil {\n\t\t\tq = append(q, n.Left)\n\t\t}\n\t\tif n.Right != nil {\n\t\t\tq = append(q, n.Right)\n\t\t}\n\t}\n\treturn out\n}\n\nfunc treeTraversals(root *Node, order string) []int {\n\tout := []int{}\n\tswitch order {\n\tcase "preorder":\n\t\tpreorder(root, &out)\n\tcase "inorder":\n\t\tinorder(root, &out)\n\tcase "postorder":\n\t\tpostorder(root, &out)\n\tcase "levelorder":\n\t\tout = levelOrder(root)\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'if n == nil {',
            note: 'empty spot: go back up',
            tone: 'yellow',
            role: 'guard',
            why: 'Every deep walk ends at empty spots below the bottom rooms.',
          },
          {
            match: 'return',
            note: 'nothing to write',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty spot has no number.',
          },
          {
            match: '*out = append(*out, n.Val)',
            note: 'pre: write on arrival',
            tone: 'orange',
            role: 'push',
            why: 'Writing before either side puts each room before its family: 1, 2, 4, 5, 3.',
          },
          {
            match: 'preorder(n.Left, out)',
            note: 'then the left side',
            tone: 'orange',
            role: 'recurse',
            why: 'The whole left side is finished before the right.',
          },
          {
            match: 'preorder(n.Right, out)',
            note: 'then the right side',
            tone: 'orange',
            role: 'recurse',
            why: "Room 3 comes after all of room 2's family.",
          },
          {
            match: 'if n == nil {',
            note: 'empty spot: go back up',
            tone: 'yellow',
            role: 'guard',
            why: 'Same stopping rule for inorder.',
          },
          {
            match: 'return',
            note: 'nothing to write',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty spot has no number.',
          },
          {
            match: 'inorder(n.Left, out)',
            note: 'left side first',
            tone: 'blue',
            role: 'recurse',
            why: 'A room waits until its whole left side is written.',
          },
          {
            match: '*out = append(*out, n.Val)',
            note: 'in: write between the sides',
            tone: 'blue',
            role: 'push',
            why: 'Room 2 is written after 4 and before 5: 4, 2, 5, 1, 3.',
          },
          {
            match: 'inorder(n.Right, out)',
            note: 'then the right side',
            tone: 'blue',
            role: 'recurse',
            why: 'The right side comes after the room itself.',
          },
          {
            match: 'if n == nil {',
            note: 'empty spot: go back up',
            tone: 'yellow',
            role: 'guard',
            why: 'Same stopping rule for postorder.',
          },
          {
            match: 'return',
            note: 'nothing to write',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty spot has no number.',
          },
          {
            match: 'postorder(n.Left, out)',
            note: 'left side first',
            tone: 'green',
            role: 'recurse',
            why: 'Both sides must finish before the room is written.',
          },
          {
            match: 'postorder(n.Right, out)',
            note: 'then the right side',
            tone: 'green',
            role: 'recurse',
            why: 'Room 2 waits for 4 and 5.',
          },
          {
            match: '*out = append(*out, n.Val)',
            note: 'post: write when leaving',
            tone: 'green',
            role: 'push',
            why: 'Writing last puts each room after its family: 4, 5, 2, 3, 1.',
          },
          {
            match: 'out := []int{}',
            note: 'the levelorder notebook',
            tone: 'purple',
            role: 'setup',
            why: 'Starting non-nil makes an empty tree give [] instead of nil.',
          },
          {
            match: 'if root == nil {',
            note: 'no tree?',
            tone: 'yellow',
            role: 'guard',
            why: "The queue can't start with nothing.",
          },
          {
            match: 'return out',
            note: 'empty notebook',
            tone: 'yellow',
            role: 'result',
            why: 'An empty tree gives [].',
          },
          {
            match: 'q := []*Node{root}',
            note: 'the queue starts with the top room',
            tone: 'purple',
            role: 'setup',
            why: 'A wide walk needs a waiting line, not recursion.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'until nobody is waiting',
            tone: 'purple',
            role: 'loop',
            why: 'Every room joins the line once and leaves once.',
          },
          {
            match: 'n := q[0]',
            note: 'the front room',
            tone: 'purple',
            role: 'lookup',
            why: 'Rooms leave the line in the order they joined: floor by floor.',
          },
          {
            match: 'q = q[1:]',
            note: 'take the room at the front',
            tone: 'purple',
            role: 'pop',
            why: 'A room is written once.',
          },
          {
            match: 'out = append(out, n.Val)',
            note: 'write it',
            tone: 'purple',
            role: 'push',
            why: '1, then 2, 3, then 4, 5.',
          },
          {
            match: 'if n.Left != nil {',
            note: 'has a left room?',
            tone: 'purple',
            role: 'guard',
            why: 'Only real rooms join the line.',
          },
          {
            match: 'q = append(q, n.Left)',
            note: 'its rooms join the back',
            tone: 'purple',
            role: 'push',
            why: 'Left before right keeps each floor left to right.',
          },
          {
            match: 'if n.Right != nil {',
            note: 'has a right room?',
            tone: 'purple',
            role: 'guard',
            why: 'Same check for the right room.',
          },
          {
            match: 'q = append(q, n.Right)',
            note: 'then the right room',
            tone: 'purple',
            role: 'push',
            why: 'It waits behind everyone already in line.',
          },
          {
            match: 'return out',
            note: '1, 2, 3, 4, 5',
            tone: 'purple',
            role: 'result',
            why: 'Floor by floor, left to right.',
          },
          {
            match: 'out := []int{}',
            note: 'the notebook to fill',
            tone: 'pink',
            role: 'setup',
            why: 'Deep walks append into this list through a pointer.',
          },
          {
            match: 'switch order {',
            note: 'the order name picks the walk',
            tone: 'pink',
            role: 'branch',
            why: 'Same rooms, four orders: the name decides which walk fills the notebook.',
          },
          {
            match: 'case "preorder":',
            note: 'write on arrival',
            tone: 'orange',
            role: 'branch',
            why: 'Gives [1, 2, 4, 5, 3].',
          },
          {
            match: 'preorder(root, &out)',
            note: 'fill it preorder',
            tone: 'orange',
            role: 'recurse',
            why: 'The walk appends straight into out.',
          },
          {
            match: 'case "inorder":',
            note: 'write between the sides',
            tone: 'blue',
            role: 'branch',
            why: 'Gives [4, 2, 5, 1, 3].',
          },
          {
            match: 'inorder(root, &out)',
            note: 'fill it inorder',
            tone: 'blue',
            role: 'recurse',
            why: 'The walk appends straight into out.',
          },
          {
            match: 'case "postorder":',
            note: 'write when leaving',
            tone: 'green',
            role: 'branch',
            why: 'Gives [4, 5, 2, 3, 1].',
          },
          {
            match: 'postorder(root, &out)',
            note: 'fill it postorder',
            tone: 'green',
            role: 'recurse',
            why: 'The walk appends straight into out.',
          },
          {
            match: 'case "levelorder":',
            note: 'floor by floor',
            tone: 'purple',
            role: 'branch',
            why: 'Gives [1, 2, 3, 4, 5].',
          },
          {
            match: 'out = levelOrder(root)',
            note: 'use the queue walk',
            tone: 'purple',
            role: 'recurse',
            why: 'Levelorder builds and returns its own list.',
          },
          {
            match: 'return out',
            note: 'the chosen notebook',
            tone: 'pink',
            role: 'result',
            why: 'An unknown order name leaves it empty.',
          },
        ],
        cost: {
          time: 'every room is written once → O(n)',
          space: 'recursion as deep as the tree, or a queue → O(n)',
        },
      },
    },
  ],
};

export default spec;
