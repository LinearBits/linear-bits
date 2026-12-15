import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5] (1 on top, 2 and 3 under it, 4 and 5 under 2).
 * Instrumented variant (stack bottom → top, after each pop and its pushes):
 *   preorder   [1] · pop 1 [3 2] · pop 2 [3 5 4] · pop 4 [3 5] · pop 5 [3] · pop 3 []
 *              → [1, 2, 4, 5, 3]
 *   inorder    push 1, 2, 4 [1 2 4] · pop 4 (right nil) [1 2] · pop 2 → right 5 [1] ·
 *              push 5 [1 5] · pop 5 [1] · pop 1 → right 3 [] · push 3 [3] · pop 3 []
 *              → [4, 2, 5, 1, 3]
 *   postorder  [1] · pop 1 [2 3] · pop 3 [2] · pop 2 [4 5] · pop 5 [4] · pop 4 []
 *              notebook 1 3 2 5 4 · swap 0↔4 → 4 3 2 5 1 · swap 1↔3 → 4 5 2 3 1
 *   levelorder queue 1 → 1 2 3 → 1 2 3 4 5; head 0..4 takes 1 2 3 4 5; head 5 stops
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

/** Written rooms green, rooms on the pile yellow, the room in hand orange. */
function pile(
  written: string[],
  piled: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of written) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  for (const id of piled) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones };
}

const stack = (items: string[]) => ({ label: 'stack', items });

const spec: ScribbleSpec = {
  itemId: 'tree-traversals',
  solution: {
    approachId: 'iterative-stack-and-indexed-queue',
    label: 'Iterative stack and indexed queue',
    file: 'variants/iterative-stack-and-indexed-queue.go',
  },
  title: 'Tree Traversals with a pile and a line',
  kicker: 'Five treehouse rooms, four tours, and no function that calls itself',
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
        footer: 'This time the guide keeps a pile of rooms and a line.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A function that calls itself, or a pile?',
      tone: 'pink',
      body: [
        'The main way writes each walk as a function that **calls itself** for the left side and the right side. The computer quietly remembers the way back up.',
        'This way does that remembering in the open: a [[yellow|pile]] of rooms still to visit (a stack) for the three deep orders, and a [[purple|line]] with a moving head (a queue) for levelorder.',
      ],
      note: 'Same speed: every room once, O(n) time and O(n) space. Nothing calls itself, so a very tall tree can’t run out of call room. Postorder needs one trick.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to remember where to go',
        cards: [
          {
            title: 'Recursive walks',
            lines: ['each walk calls itself', 'write before/between/after', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Pile and line',
            lines: [
              'a stack for deep orders',
              'a queue with a moving head',
              'nothing calls itself',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'plates',
            wins: true,
          },
        ],
        footer: 'Same rooms, same notebooks. We follow the pile and line.',
      },
    },
    {
      id: 'pile',
      label: 'Last on, first off',
      title: 'A pile: the last room on comes off first',
      tone: 'yellow',
      body: [
        'A stack works like a pile of plates: you only ever take the **top** one. For preorder, take the top room, write it, then put its [[orange|right]] room on the pile and then its [[blue|left]] room.',
        'The left room went on last, so it comes off first. The left side is walked before the right, just like the main way.',
      ],
      note: 'Yellow rooms are on the pile, waiting. The top of the pile is the right end of the strip.',
      scene: {
        ...tree,
        headline: 'Push right, then left: left comes off first',
        frames: [
          {
            hint: 'The pile holds room 1 alone. The notebook is empty.',
            ...pile([], ['1'], null),
            strip: stack(['1']),
            board: [{ label: 'out', value: '—' }],
          },
          {
            hint: 'Take 1 off the top and write it. Push its right room, 3, first.',
            ...pile([], ['3'], '1'),
            strip: stack(['3']),
            board: [{ label: 'out', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Then push its left room, 2. Room 2 is now on top, so it comes off next.',
            ...pile(['1'], ['3', '2'], null),
            tags: { '2': 'top' },
            strip: stack(['3', '2']),
            board: [{ label: 'out', value: '1', tone: 'orange' }],
            say: { text: 'right goes on first, so left comes off first', tone: 'yellow' },
          },
        ],
      },
    },
    {
      id: 'preorder',
      label: 'Preorder walk',
      title: 'Preorder: pop, write, push right, left',
      tone: 'orange',
      body: [
        'Keep going until the pile is empty: pop the top room, [[orange|write]] it, push its right room, push its left room. A missing room is simply not pushed.',
      ],
      note: 'Green = already in the notebook. Orange = written just now. Yellow = waiting on the pile.',
      scene: {
        ...tree,
        headline: 'preorder: me, left, right',
        frames: [
          {
            hint: 'The pile starts with room 1. The notebook is empty.',
            ...pile([], ['1'], null),
            strip: stack(['1']),
            board: [{ label: 'out', value: '—' }],
          },
          {
            hint: 'Pop 1 and write it. Push 3, then 2: room 2 is on top.',
            ...pile([], ['3', '2'], '1'),
            strip: stack(['3', '2']),
            board: [{ label: 'out', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Pop 2 and write it. Push 5, then 4: room 4 is on top.',
            ...pile(['1'], ['3', '5', '4'], '2'),
            strip: stack(['3', '5', '4']),
            board: [{ label: 'out', value: '1 2', tone: 'orange' }],
          },
          {
            hint: 'Pop 4 and write it. It has no rooms below, so nothing is pushed.',
            ...pile(['1', '2'], ['3', '5'], '4'),
            strip: stack(['3', '5']),
            board: [{ label: 'out', value: '1 2 4', tone: 'orange' }],
          },
          {
            hint: 'Pop 5 and write it. Nothing to push.',
            ...pile(['1', '2', '4'], ['3'], '5'),
            strip: stack(['3']),
            board: [{ label: 'out', value: '1 2 4 5', tone: 'orange' }],
          },
          {
            hint: 'Pop 3 and write it. The pile is empty, so the tour is over.',
            ...pile(['1', '2', '4', '5'], [], '3'),
            strip: stack([]),
            board: [{ label: 'out', value: '1 2 4 5 3', tone: 'orange' }],
            say: { text: 'preorder: 1 2 4 5 3', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'inorder',
      label: 'Inorder walk',
      title: 'Inorder: slide left, then pop',
      tone: 'blue',
      body: [
        'Inorder can’t write a room on arrival. So the guide [[yellow|slides left]] as far as she can, piling every room on the way.',
        'When there is no more left, she pops the top room, [[blue|writes]] it, and steps to its right room. From there she slides left again.',
      ],
      note: 'A room on the pile is waiting for its left side to finish. That is the same wait the main way’s yellow rooms do.',
      scene: {
        ...tree,
        headline: 'inorder: left, me, right',
        frames: [
          {
            hint: 'Start: current is room 1 and the pile is empty.',
            tags: { '1': 'cur' },
            strip: stack([]),
            board: [{ label: 'out', value: '—' }],
          },
          {
            hint: 'Slide left as far as possible, piling each room on the way: 1, then 2, then 4.',
            ...pile([], ['1', '2', '4'], null),
            strip: stack(['1', '2', '4']),
            board: [{ label: 'out', value: '—' }],
          },
          {
            hint: 'Room 4 has no left room. Pop 4 off the top and write it.',
            ...pile([], ['1', '2'], '4'),
            strip: stack(['1', '2']),
            board: [{ label: 'out', value: '4', tone: 'blue' }],
          },
          {
            hint: '4 has no right room, so pop again: 2. Write it, then step to its right room, 5.',
            ...pile(['4'], ['1'], '2'),
            tags: { '5': 'cur' },
            strip: stack(['1']),
            board: [{ label: 'out', value: '4 2', tone: 'blue' }],
          },
          {
            hint: 'From 5, slide left: pile 5. It has no left room.',
            ...pile(['4', '2'], ['1', '5'], null),
            strip: stack(['1', '5']),
            board: [{ label: 'out', value: '4 2', tone: 'blue' }],
          },
          {
            hint: 'Pop 5 and write it. It has no right room either.',
            ...pile(['4', '2'], ['1'], '5'),
            strip: stack(['1']),
            board: [{ label: 'out', value: '4 2 5', tone: 'blue' }],
          },
          {
            hint: 'Pop 1: its whole left side is done. Write it, then step right to 3.',
            ...pile(['4', '2', '5'], [], '1'),
            tags: { '3': 'cur' },
            strip: stack([]),
            board: [{ label: 'out', value: '4 2 5 1', tone: 'blue' }],
          },
          {
            hint: 'From 3, slide left: pile 3. It has no left room.',
            ...pile(['4', '2', '5', '1'], ['3'], null),
            strip: stack(['3']),
            board: [{ label: 'out', value: '4 2 5 1', tone: 'blue' }],
          },
          {
            hint: 'Pop 3 and write it. No right room and an empty pile: the tour is over.',
            ...pile(['4', '2', '5', '1'], [], '3'),
            strip: stack([]),
            board: [{ label: 'out', value: '4 2 5 1 3', tone: 'blue' }],
            say: { text: 'inorder: 4 2 5 1 3', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'postorder',
      label: 'Postorder walk',
      title: 'Postorder: me, right, left first',
      tone: 'green',
      body: [
        'Postorder writes a room only when leaving it, which is awkward with a pile. The trick: run the preorder pile with the two pushes swapped, [[blue|left]] first and then [[orange|right]].',
        'Now the right room is on top, so the notebook reads **me, right side, left side**. That is postorder exactly backwards!',
      ],
      note: 'Postorder is left, right, me. Read backwards, that is me, right, left.',
      scene: {
        ...tree,
        headline: 'Pop, write, push left, push right',
        frames: [
          {
            hint: 'The pile starts with room 1. The notebook is empty.',
            ...pile([], ['1'], null),
            strip: stack(['1']),
            board: [{ label: 'out', value: '—' }],
          },
          {
            hint: 'Pop 1 and write it. Push 2, then 3: this time the right room is on top.',
            ...pile([], ['2', '3'], '1'),
            strip: stack(['2', '3']),
            board: [{ label: 'out', value: '1', tone: 'green' }],
          },
          {
            hint: 'Pop 3 and write it. It has no rooms below.',
            ...pile(['1'], ['2'], '3'),
            strip: stack(['2']),
            board: [{ label: 'out', value: '1 3', tone: 'green' }],
          },
          {
            hint: 'Pop 2 and write it. Push 4, then 5: room 5 is on top.',
            ...pile(['1', '3'], ['4', '5'], '2'),
            strip: stack(['4', '5']),
            board: [{ label: 'out', value: '1 3 2', tone: 'green' }],
          },
          {
            hint: 'Pop 5 and write it.',
            ...pile(['1', '3', '2'], ['4'], '5'),
            strip: stack(['4']),
            board: [{ label: 'out', value: '1 3 2 5', tone: 'green' }],
          },
          {
            hint: 'Pop 4 and write it. The pile is empty.',
            ...pile(['1', '3', '2', '5'], [], '4'),
            strip: stack([]),
            board: [{ label: 'out', value: '1 3 2 5 4', tone: 'green' }],
            say: { text: 'me, right, left: 1 3 2 5 4 (backwards!)', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'flip',
      label: 'Flip the notebook',
      title: 'Flip it: swap the ends, step inwards',
      tone: 'green',
      body: [
        'To turn the notebook around, put a finger on each end. [[orange|Swap]] the two numbers, step both fingers one box inwards, and repeat until they meet.',
      ],
      note: 'Five boxes need only two swaps: the middle box stays where it is.',
      scene: {
        kind: 'array',
        headline: 'Reverse 1 3 2 5 4',
        rows: [{ label: 'notebook', values: [1, 3, 2, 5, 4] }],
        frames: [
          {
            hint: 'The notebook reads 1 3 2 5 4. left is on the first box, right on the last.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
          },
          {
            hint: 'Swap the two ends: 1 and 4 change places.',
            values: [[4, 3, 2, 5, 1]],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 4, tone: 'orange', both: true }],
          },
          {
            hint: 'Step both fingers inwards and swap again: 3 and 5 change places.',
            values: [[4, 5, 2, 3, 1]],
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 3, tone: 'orange', both: true }],
          },
          {
            hint: 'The fingers meet on the middle box, so the flip is done: 4 5 2 3 1.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            say: { text: 'postorder: 4 5 2 3 1', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'levelorder',
      label: 'Levelorder walk',
      title: 'Levelorder: a line with a moving head',
      tone: 'purple',
      body: [
        'Levelorder uses a [[purple|queue]]: rooms join a line at the back. Instead of cutting the front room off the line, a number called **head** just walks along it.',
        'Everything before head has already been written. When head reaches the end of the line, every room is done.',
      ],
      note: 'The main way cuts the front off with q[1:]. Here nothing is ever removed: the line only grows, and head moves.',
      scene: {
        kind: 'array',
        headline: 'head walks along the queue',
        rows: [
          { label: 'queue', values: [1, '', '', '', ''] },
          { label: 'notebook', values: ['', '', '', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'The queue starts with room 1 alone, and head is 0. The notebook is empty.',
            pointers: [{ at: 0, label: 'head', tone: 'purple' }],
            board: [
              { label: 'head', value: '0', tone: 'purple' },
              { label: 'queue size', value: '1' },
            ],
          },
          {
            hint: 'head 0: take room 1 and write it. Its rooms 2 and 3 join the back.',
            values: [
              [1, 2, 3, '', ''],
              [1, '', '', '', ''],
            ],
            pointers: [{ at: 0, label: 'head', tone: 'purple' }],
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 0, from: 1, to: 2, tone: 'yellow', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'orange' }],
            board: [
              { label: 'head', value: '0', tone: 'purple' },
              { label: 'queue size', value: '3' },
            ],
          },
          {
            hint: 'head 1: take room 2 and write it. Its rooms 4 and 5 join the back.',
            values: [
              [1, 2, 3, 4, 5],
              [1, 2, '', '', ''],
            ],
            pointers: [{ at: 1, label: 'head', tone: 'purple' }],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, tone: 'orange', style: 'ring' },
              { row: 0, from: 3, to: 4, tone: 'yellow', style: 'fill' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'orange' }],
            board: [
              { label: 'head', value: '1', tone: 'purple' },
              { label: 'queue size', value: '5' },
            ],
          },
          {
            hint: 'head 2: take room 3 and write it. No rooms join, and nothing is cut off.',
            values: [
              [1, 2, 3, 4, 5],
              [1, 2, 3, '', ''],
            ],
            pointers: [{ at: 2, label: 'head', tone: 'purple' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
            ],
            links: [{ from: [0, 2], to: [1, 2], tone: 'orange' }],
            board: [
              { label: 'head', value: '2', tone: 'purple' },
              { label: 'queue size', value: '5' },
            ],
          },
          {
            hint: 'head 3: take room 4 and write it. Nothing below it.',
            values: [
              [1, 2, 3, 4, 5],
              [1, 2, 3, 4, ''],
            ],
            pointers: [{ at: 3, label: 'head', tone: 'purple' }],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 0, from: 3, tone: 'orange', style: 'ring' },
            ],
            links: [{ from: [0, 3], to: [1, 3], tone: 'orange' }],
            board: [
              { label: 'head', value: '3', tone: 'purple' },
              { label: 'queue size', value: '5' },
            ],
          },
          {
            hint: 'head 4: take room 5 and write it. Nothing below it.',
            values: [
              [1, 2, 3, 4, 5],
              [1, 2, 3, 4, 5],
            ],
            pointers: [{ at: 4, label: 'head', tone: 'purple' }],
            marks: [
              { row: 0, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 0, from: 4, tone: 'orange', style: 'ring' },
            ],
            links: [{ from: [0, 4], to: [1, 4], tone: 'orange' }],
            board: [
              { label: 'head', value: '4', tone: 'purple' },
              { label: 'queue size', value: '5' },
            ],
          },
          {
            hint: 'head becomes 5, the end of the queue, so the loop stops.',
            pointers: [{ at: 5, label: 'head', tone: 'purple' }],
            marks: [{ row: 0, from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [
              { label: 'head', value: '5', tone: 'purple' },
              { label: 'queue size', value: '5' },
            ],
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
        'Same five rooms, four different notebooks, and exactly the same answers as the main way. The order name picks the row.',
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
        'preorder and postorder are the same pile loop with the two pushes swapped; postorder then flips its notebook. inorder slides left before every pop. levelOrder walks head along a queue that only grows.',
      ],
      note: 'The stack slice is the pile: append puts a room on top, and stack[:len(stack)-1] takes it off.',
      scene: {
        kind: 'code',
        code: 'type Node struct {\n\tVal         int\n\tLeft, Right *Node\n}\n\nfunc preorder(root *Node) []int {\n\toutput := make([]int, 0)\n\tif root == nil {\n\t\treturn output\n\t}\n\tstack := []*Node{root}\n\tfor len(stack) > 0 {\n\t\tcurrent := stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\toutput = append(output, current.Val)\n\t\tif current.Right != nil {\n\t\t\tstack = append(stack, current.Right)\n\t\t}\n\t\tif current.Left != nil {\n\t\t\tstack = append(stack, current.Left)\n\t\t}\n\t}\n\treturn output\n}\n\nfunc inorder(root *Node) []int {\n\toutput := make([]int, 0)\n\tstack := make([]*Node, 0)\n\tcurrent := root\n\tfor current != nil || len(stack) > 0 {\n\t\tfor current != nil {\n\t\t\tstack = append(stack, current)\n\t\t\tcurrent = current.Left\n\t\t}\n\t\tcurrent = stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\toutput = append(output, current.Val)\n\t\tcurrent = current.Right\n\t}\n\treturn output\n}\n\nfunc postorder(root *Node) []int {\n\toutput := make([]int, 0)\n\tif root == nil {\n\t\treturn output\n\t}\n\tstack := []*Node{root}\n\tfor len(stack) > 0 {\n\t\tcurrent := stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\toutput = append(output, current.Val)\n\t\tif current.Left != nil {\n\t\t\tstack = append(stack, current.Left)\n\t\t}\n\t\tif current.Right != nil {\n\t\t\tstack = append(stack, current.Right)\n\t\t}\n\t}\n\tfor left, right := 0, len(output)-1; left < right; left, right = left+1, right-1 {\n\t\toutput[left], output[right] = output[right], output[left]\n\t}\n\treturn output\n}\n\nfunc levelOrder(root *Node) []int {\n\tif root == nil {\n\t\treturn []int{}\n\t}\n\tqueue := []*Node{root}\n\toutput := make([]int, 0)\n\tfor head := 0; head < len(queue); head++ {\n\t\tcurrent := queue[head]\n\t\toutput = append(output, current.Val)\n\t\tif current.Left != nil {\n\t\t\tqueue = append(queue, current.Left)\n\t\t}\n\t\tif current.Right != nil {\n\t\t\tqueue = append(queue, current.Right)\n\t\t}\n\t}\n\treturn output\n}\n\nfunc treeTraversals(root *Node, order string) []int {\n\tswitch order {\n\tcase "preorder":\n\t\treturn preorder(root)\n\tcase "inorder":\n\t\treturn inorder(root)\n\tcase "postorder":\n\t\treturn postorder(root)\n\tcase "levelorder":\n\t\treturn levelOrder(root)\n\tdefault:\n\t\treturn []int{}\n\t}\n}\n',
        notes: [
          {
            match: 'output := make([]int, 0)',
            note: 'pre: the notebook',
            tone: 'orange',
            role: 'setup',
            why: 'Made before the nil check so an empty tree returns [] rather than nil.',
          },
          {
            match: 'if root == nil {',
            note: 'no rooms?',
            tone: 'yellow',
            role: 'guard',
            why: 'The pile starts with the root, so an empty tree stops here.',
          },
          {
            match: 'return output',
            note: 'empty tree: the empty notebook',
            tone: 'yellow',
            role: 'result',
            why: 'output was made before the check, so no rooms gives [] rather than nil, like every other order.',
          },
          {
            match: 'stack := []*Node{root}',
            note: 'the pile starts with room 1',
            tone: 'yellow',
            role: 'setup',
            why: 'The pile does the remembering the main way leaves to recursion.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'until the pile is empty',
            tone: 'yellow',
            role: 'loop',
            why: 'Every room is pushed once and popped once.',
          },
          {
            match: 'current := stack[len(stack)-1]',
            note: 'pre: the room on top of the pile',
            tone: 'orange',
            role: 'lookup',
            why: 'Last on, first off: the left room pushed last comes next.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'off the pile',
            tone: 'orange',
            role: 'pop',
            why: 'Shrinking the slice drops the top without copying.',
          },
          {
            match: 'output = append(output, current.Val)',
            note: 'pre: write me on arrival',
            tone: 'orange',
            role: 'push',
            why: 'Preorder writes a room before its sides, so it is written right away.',
          },
          {
            match: 'if current.Right != nil {',
            note: 'a right room?',
            tone: 'orange',
            role: 'guard',
            why: 'Missing rooms are simply not pushed.',
          },
          {
            match: 'stack = append(stack, current.Right)',
            note: 'pre: push right first…',
            tone: 'orange',
            role: 'push',
            why: 'It waits under the left room, so the right side comes later.',
          },
          {
            match: 'if current.Left != nil {',
            note: 'a left room?',
            tone: 'blue',
            role: 'guard',
            why: 'Each side is checked on its own.',
          },
          {
            match: 'stack = append(stack, current.Left)',
            note: '…so left comes off first',
            tone: 'blue',
            role: 'push',
            why: 'Left on top walks the left side first: 1, 2, 4, 5, 3.',
          },
          {
            match: 'return output',
            note: 'pre: 1, 2, 4, 5, 3',
            tone: 'orange',
            role: 'result',
            why: 'Each room was written the moment it came off the pile, before either of its sides.',
          },
          {
            match: 'output := make([]int, 0)',
            note: 'in: the notebook',
            tone: 'blue',
            role: 'setup',
            why: 'An empty tree skips the loop and returns this empty list.',
          },
          {
            match: 'stack := make([]*Node, 0)',
            note: 'in: rooms waiting for their left side',
            tone: 'yellow',
            role: 'setup',
            why: 'Inorder can’t write on arrival, so rooms wait here.',
          },
          {
            match: 'current := root',
            note: 'start at room 1',
            tone: 'blue',
            role: 'setup',
            why: 'The guide slides left from the top.',
          },
          {
            match: 'for current != nil || len(stack) > 0 {',
            note: 'in: until nothing is left',
            tone: 'blue',
            role: 'loop',
            why: 'Work remains while there is a right side to explore or a room on the pile.',
          },
          {
            match: 'for current != nil {',
            note: 'slide left as far as possible',
            tone: 'yellow',
            role: 'loop',
            why: 'A room’s whole left side is written before the room.',
          },
          {
            match: 'stack = append(stack, current)',
            note: 'pile each room on the way',
            tone: 'yellow',
            role: 'push',
            why: 'Rooms 1, 2, 4 wait for their left sides to finish.',
          },
          {
            match: 'current = current.Left',
            note: 'in: slide left, piling rooms',
            tone: 'yellow',
            role: 'move',
            why: 'Stops when there is no left room: at 4.',
          },
          {
            match: 'current = stack[len(stack)-1]',
            note: 'in: the top room is ready',
            tone: 'blue',
            role: 'lookup',
            why: 'Its left side is done, so it is next in order.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'off the pile',
            tone: 'blue',
            role: 'pop',
            why: 'Shrinking the slice drops it.',
          },
          {
            match: 'output = append(output, current.Val)',
            note: 'in: write it now',
            tone: 'blue',
            role: 'push',
            why: 'Written between its left and right sides: 4, 2, 5, 1, 3.',
          },
          {
            match: 'current = current.Right',
            note: 'in: written, now its right side',
            tone: 'blue',
            role: 'move',
            why: 'From 2 the guide steps to 5 and slides left again.',
          },
          {
            match: 'return output',
            note: 'in: 4, 2, 5, 1, 3',
            tone: 'blue',
            role: 'result',
            why: 'Each room was written after its whole left side and before its right, so the notebook reads in order.',
          },
          {
            match: 'output := make([]int, 0)',
            note: 'post: the notebook',
            tone: 'green',
            role: 'setup',
            why: 'It will first read me, right, left, then get flipped.',
          },
          {
            match: 'if root == nil {',
            note: 'no rooms?',
            tone: 'yellow',
            role: 'guard',
            why: 'The pile needs a root to start.',
          },
          {
            match: 'return output',
            note: 'empty tree: the empty notebook',
            tone: 'yellow',
            role: 'result',
            why: 'Same early stop as preorder: the list made first comes back empty, not nil.',
          },
          {
            match: 'stack := []*Node{root}',
            note: 'post: the pile starts with room 1',
            tone: 'yellow',
            role: 'setup',
            why: 'Same pile loop as preorder, with the pushes swapped.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'until the pile is empty',
            tone: 'yellow',
            role: 'loop',
            why: 'Every room is popped once.',
          },
          {
            match: 'current := stack[len(stack)-1]',
            note: 'post: the room on top',
            tone: 'green',
            role: 'lookup',
            why: 'With right pushed last, right rooms come off first.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'off the pile',
            tone: 'green',
            role: 'pop',
            why: 'Shrinking the slice drops it.',
          },
          {
            match: 'output = append(output, current.Val)',
            note: 'post: write me, right, left',
            tone: 'green',
            role: 'push',
            why: 'The notebook reads 1, 3, 2, 5, 4: postorder backwards.',
          },
          {
            match: 'if current.Left != nil {',
            note: 'a left room?',
            tone: 'green',
            role: 'guard',
            why: 'Missing rooms are not pushed.',
          },
          {
            match: 'stack = append(stack, current.Left)',
            note: 'post: left first, so right is on top',
            tone: 'green',
            role: 'push',
            why: 'Swapping the pushes is the whole trick: it turns preorder into reversed postorder.',
          },
          {
            match: 'if current.Right != nil {',
            note: 'a right room?',
            tone: 'orange',
            role: 'guard',
            why: 'Each side is checked on its own.',
          },
          {
            match: 'stack = append(stack, current.Right)',
            note: 'right on top: next',
            tone: 'orange',
            role: 'push',
            why: 'From room 1, room 3 is popped before room 2.',
          },
          {
            match:
              'for left, right := 0, len(output)-1; left < right; left, right = left+1, right-1 {',
            note: 'two fingers walk inwards',
            tone: 'green',
            role: 'loop',
            why: 'Reversing the notebook turns me, right, left into left, right, me.',
          },
          {
            match: 'output[left], output[right] = output[right], output[left]',
            note: 'flip the notebook: swap the ends',
            tone: 'green',
            role: 'move',
            why: 'Two swaps turn 1 3 2 5 4 into 4 5 2 3 1.',
          },
          {
            match: 'return output',
            note: 'post: 4, 5, 2, 3, 1',
            tone: 'green',
            role: 'result',
            why: 'After the flip every room sits after both of its sides, which is postorder.',
          },
          {
            match: 'if root == nil {',
            note: 'no rooms?',
            tone: 'yellow',
            role: 'guard',
            why: 'The line needs a root to start.',
          },
          {
            match: 'return []int{}',
            note: 'empty tree: []',
            tone: 'yellow',
            role: 'result',
            why: 'An empty list, not nil, so every order answers the same way for no rooms.',
          },
          {
            match: 'queue := []*Node{root}',
            note: 'level: the line starts with room 1',
            tone: 'purple',
            role: 'setup',
            why: 'A queue serves rooms in the order they joined: floor by floor.',
          },
          {
            match: 'output := make([]int, 0)',
            note: 'level: the notebook',
            tone: 'purple',
            role: 'setup',
            why: 'Rooms are written as head reaches them.',
          },
          {
            match: 'for head := 0; head < len(queue); head++ {',
            note: 'head walks along; nothing is cut off',
            tone: 'purple',
            role: 'loop',
            why: 'Moving head replaces the main way’s q[1:]; the line only grows.',
          },
          {
            match: 'current := queue[head]',
            note: 'the room at head',
            tone: 'purple',
            role: 'lookup',
            why: 'Everything before head is already written.',
          },
          {
            match: 'output = append(output, current.Val)',
            note: 'level: write it',
            tone: 'purple',
            role: 'push',
            why: 'Rooms come out 1, 2, 3, 4, 5.',
          },
          {
            match: 'if current.Left != nil {',
            note: 'a left room?',
            tone: 'purple',
            role: 'guard',
            why: 'Only real rooms join the line.',
          },
          {
            match: 'queue = append(queue, current.Left)',
            note: 'its rooms join the back',
            tone: 'purple',
            role: 'push',
            why: 'They wait behind every room already in line.',
          },
          {
            match: 'if current.Right != nil {',
            note: 'a right room?',
            tone: 'purple',
            role: 'guard',
            why: 'Each side is checked on its own.',
          },
          {
            match: 'queue = append(queue, current.Right)',
            note: 'right joins after left',
            tone: 'purple',
            role: 'push',
            why: 'Keeps each floor left to right.',
          },
          {
            match: 'return output',
            note: 'level: 1, 2, 3, 4, 5',
            tone: 'purple',
            role: 'result',
            why: 'head reached the end of the line, so every room has been written, floor by floor.',
          },
          {
            match: 'switch order {',
            note: 'the order name picks the walk',
            tone: 'pink',
            role: 'branch',
            why: 'One entry point, four walks: the name decides which notebook is written.',
          },
          {
            match: 'case "preorder":',
            note: 'preorder?',
            tone: 'orange',
            role: 'branch',
            why: 'Me first, then left, then right.',
          },
          {
            match: 'return preorder(root)',
            note: '→ [1, 2, 4, 5, 3]',
            tone: 'orange',
            role: 'result',
            why: 'The pile loop with right pushed first.',
          },
          {
            match: 'case "inorder":',
            note: 'inorder?',
            tone: 'blue',
            role: 'branch',
            why: 'Left, then me, then right.',
          },
          {
            match: 'return inorder(root)',
            note: '→ [4, 2, 5, 1, 3]',
            tone: 'blue',
            role: 'result',
            why: 'Slide left, pop, step right.',
          },
          {
            match: 'case "postorder":',
            note: 'postorder?',
            tone: 'green',
            role: 'branch',
            why: 'Left, then right, then me.',
          },
          {
            match: 'return postorder(root)',
            note: '→ [4, 5, 2, 3, 1]',
            tone: 'green',
            role: 'result',
            why: 'Me, right, left, flipped.',
          },
          {
            match: 'case "levelorder":',
            note: 'levelorder?',
            tone: 'purple',
            role: 'branch',
            why: 'Floor by floor, left to right.',
          },
          {
            match: 'return levelOrder(root)',
            note: '→ [1, 2, 3, 4, 5]',
            tone: 'purple',
            role: 'result',
            why: 'head walks along the growing line.',
          },
          {
            match: 'return []int{}',
            note: 'unknown order: empty',
            tone: 'red',
            role: 'result',
            why: 'A name that matches no walk gets an empty notebook.',
          },
        ],
        cost: {
          time: 'every room is pushed and taken once → O(n)',
          space: 'the pile or the queue holds up to n rooms → O(n)',
        },
      },
    },
  ],
};

export default spec;
