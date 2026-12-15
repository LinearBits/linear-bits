import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [5, 3, 8, 1, 4, 7] → in-order [1, 3, 4, 5, 7, 8].
 * (5 on top; 3 and 8 under it; 1 and 4 under 3; 7 is 8's left child.)
 * Instrumented Go (a thread is a predecessor's Right pointed back up at current):
 *   at 5: pred 3 → 4, 4.Right nil → tie 4→5, go left to 3
 *   at 3: pred 1, 1.Right nil → tie 1→3, go left to 1
 *   at 1: no left → write 1, go right along the thread to 3
 *   at 3: pred 1, 1.Right == 3 → cut 1→3, write 3, go right to 4
 *   at 4: no left → write 4, go right along the thread to 5
 *   at 5: pred 3 → 4, 4.Right == 5 → cut 4→5, write 5, go right to 8
 *   at 8: pred 7, 7.Right nil → tie 7→8, go left to 7
 *   at 7: no left → write 7, go right along the thread to 8
 *   at 8: pred 7, 7.Right == 8 → cut 7→8, write 8, go right to nil → done.
 *   out = [1 3 4 5 7 8]; afterwards 1.Right, 4.Right, 7.Right are nil again.
 */

const THREADS: Record<string, GraphScene['edges'][number]> = {
  '4→5': { from: '4', to: '5', hidden: true, directed: true },
  '1→3': { from: '1', to: '3', hidden: true, directed: true },
  '7→8': { from: '7', to: '8', hidden: true, directed: true },
};

/** The tree, plus (hidden until a frame draws them) only the threads this scene ties. */
function tree(...threads: string[]): Omit<GraphScene, 'frames' | 'headline'> {
  return {
    ...bare,
    edges: [...bare.edges, ...threads.flatMap((id) => (THREADS[id] ? [THREADS[id]] : []))],
  };
}

const bare: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '5', x: 50, y: 6 },
    { id: '3', x: 28, y: 42 },
    { id: '8', x: 72, y: 42 },
    { id: '1', x: 14, y: 80 },
    { id: '4', x: 40, y: 80 },
    { id: '7', x: 62, y: 80 },
  ],
  edges: [
    { from: '5', to: '3' },
    { from: '5', to: '8' },
    { from: '3', to: '1' },
    { from: '3', to: '4' },
    { from: '8', to: '7' },
  ],
};

/** Written boxes green, the box current points at orange. */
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
  itemId: 'prep-trees-binary-tree-traversal-iteratively',
  solution: {
    approachId: 'morris-inorder',
    label: 'Morris inorder traversal',
    file: 'variants/morris-inorder.go',
  },
  title: 'In-order with Morris threads',
  kicker: 'No pile at all: tie a thread back up, follow it later, then untie it',
  steps: [
    {
      id: 'story',
      label: 'Left, me, right',
      title: 'In-order, but with no recursion',
      tone: 'teal',
      body: [
        'Six numbered boxes hang in a tree. Read them **in-order**: for every box, first all of its left side, then the box, then all of its right side.',
        'The catch: no function may call itself. After finishing a left side, you must find your own [[pink|way back up]] to the box above it.',
      ],
      note: 'This tree is a search tree (small on the left), so in-order reads it sorted. In-order works the same on any binary tree.',
      scene: {
        kind: 'story',
        headline: 'Tree [5, 3, 8, 1, 4, 7]',
        props: [
          { icon: 'tree', label: 'Box tree', sub: '6 boxes', tone: 'teal', badge: '6' },
          { icon: 'chain', label: 'Way back up', sub: 'no recursion', tone: 'pink' },
          { icon: 'scroll', label: 'out', sub: 'left, me, right', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'write', tone: 'faint', dashed: true },
        ],
        footer: 'This time: no pile at all, just threads you tie and untie.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Keep a pile, or tie threads?',
      tone: 'pink',
      body: [
        'The main way keeps a [[yellow|pile]] of boxes it passed on the way down. On a tall tree that pile grows as tall as the tree.',
        'This way keeps **no pile**. Before going down a left side, it ties a [[pink|thread]] from that side’s last box back up to the box it left. Later it follows the thread home and unties it.',
      ],
      note: 'The tree is borrowed: it is changed for a moment and handed back exactly as it was. Some links get walked two or three times, still O(n).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the way back up',
        cards: [
          {
            title: 'Own stack',
            lines: ['push the left spine', 'pop a box to write it', 'the main way'],
            value: 'O(h) pile',
            tone: 'blue',
            icon: 'plates',
          },
          {
            title: 'Morris threads',
            lines: ['tie a thread back up', 'follow it, then untie', 'no pile at all'],
            value: 'O(1) extra',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
        footer: 'Both write the same boxes in the same order.',
      },
    },
    {
      id: 'idea',
      label: 'The thread',
      title: 'Who is written just before me?',
      tone: 'orange',
      body: [
        'In-order, the box written just before 5 is the **last** box of 5’s left side: step left once, then right as far as you can. That box is 5’s [[orange|predecessor]].',
        'Its right is always empty. So borrow it: point it back up at 5. That [[pink|thread]] is the way home.',
      ],
      note: 'Pink dashed arrow = a thread. It is a real Right pointer, just pointing back up for a while.',
      scene: {
        ...tree('4→5'),
        headline: 'Who comes just before 5?',
        frames: [
          {
            hint: 'From 5 step left to 3, then right as far as you can: 4. 4 is written just before 5.',
            ...walk([], '5'),
            tags: { '4': 'pred' },
            edges: [
              { from: '5', to: '3', tone: 'orange', style: 'bold' },
              { from: '3', to: '4', tone: 'orange', style: 'bold' },
            ],
          },
          {
            hint: '4’s right is empty. Point it at 5: once 4 is written, the thread leads back to 5.',
            ...walk([], '5'),
            tags: { '4': 'pred' },
            edges: [{ from: '4', to: '5', tone: 'pink', style: 'dashed' }],
            say: { text: 'a thread replaces the pile', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'tie',
      label: 'Tie threads going down',
      title: 'Going down: tie, then step left',
      tone: 'green',
      body: [
        'At each box with a left side, find its predecessor. If the predecessor’s right is empty, this is the first visit: [[pink|tie a thread]] to the box, then step left.',
      ],
      note: 'current is the box in hand, drawn orange. Going down, nothing is written yet.',
      scene: {
        ...tree('4→5', '1→3'),
        headline: 'Tie a thread, step left',
        frames: [
          {
            hint: 'Start: current = 5. Nothing is written, no threads yet.',
            ...walk([], '5'),
            board: [
              { label: 'current', value: '5', tone: 'orange' },
              { label: 'out', value: '—' },
              { label: 'threads', value: 'none', tone: 'pink' },
            ],
          },
          {
            hint: '5’s predecessor is 4 (left to 3, right to 4). 4’s right is empty: tie 4 → 5, go left to 3.',
            ...walk([], '3'),
            tags: { '4': 'pred' },
            edges: [
              { from: '4', to: '5', tone: 'pink', style: 'dashed' },
              { from: '5', to: '3', tone: 'orange', style: 'bold' },
            ],
            board: [
              { label: 'current', value: '3', tone: 'orange' },
              { label: 'out', value: '—' },
              { label: 'threads', value: '4→5', tone: 'pink' },
            ],
          },
          {
            hint: '3’s predecessor is 1, and 1’s right is empty. Tie 1 → 3, go left to 1.',
            ...walk([], '1'),
            tags: { '1': 'pred' },
            edges: [
              { from: '4', to: '5', tone: 'pink', style: 'dashed' },
              { from: '1', to: '3', tone: 'pink', style: 'dashed' },
              { from: '3', to: '1', tone: 'orange', style: 'bold' },
            ],
            board: [
              { label: 'current', value: '1', tone: 'orange' },
              { label: 'out', value: '—' },
              { label: 'threads', value: '4→5, 1→3', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'follow',
      label: 'Follow, write, cut',
      title: 'Coming back: follow, write, cut',
      tone: 'blue',
      body: [
        'A box with no left side is written at once, then current goes right. Sometimes that right is a [[pink|thread]], and it carries current back up.',
        'Back at a box, the predecessor search finds the thread pointing at it: this is the second visit. [[red|Cut]] the thread, write the box, go right.',
      ],
      note: 'The code tells first and second visits apart only by the thread: empty right = first, right pointing at me = second. Green = written.',
      scene: {
        ...tree('4→5', '1→3'),
        headline: 'Follow the thread home, then cut it',
        frames: [
          {
            hint: '1 has no left side, so write 1. Its right is the thread: follow it back up to 3.',
            ...walk(['1'], '3'),
            edges: [
              { from: '4', to: '5', tone: 'pink', style: 'dashed' },
              { from: '1', to: '3', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'current', value: '3', tone: 'orange' },
              { label: 'out', value: '1', tone: 'green' },
              { label: 'threads', value: '4→5, 1→3', tone: 'pink' },
            ],
          },
          {
            hint: 'At 3 again: predecessor 1 already points at 3. Cut that thread, write 3, go right to 4.',
            ...walk(['1', '3'], '4'),
            edges: [
              { from: '4', to: '5', tone: 'pink', style: 'dashed' },
              { from: '1', to: '3', tone: 'red', style: 'cross' },
              { from: '3', to: '4', tone: 'orange', style: 'bold' },
            ],
            board: [
              { label: 'current', value: '4', tone: 'orange' },
              { label: 'out', value: '1 3', tone: 'green' },
              { label: 'threads', value: '4→5', tone: 'pink' },
            ],
          },
          {
            hint: '4 has no left side: write 4. Its right is the thread: follow it up to 5.',
            ...walk(['1', '3', '4'], '5'),
            edges: [{ from: '4', to: '5', tone: 'green', style: 'bold' }],
            board: [
              { label: 'current', value: '5', tone: 'orange' },
              { label: 'out', value: '1 3 4', tone: 'green' },
              { label: 'threads', value: '4→5', tone: 'pink' },
            ],
          },
          {
            hint: 'At 5 again: search 3 → 4, and 4 points at 5. Cut that thread, write 5, go right to 8.',
            ...walk(['1', '3', '4', '5'], '8'),
            edges: [
              { from: '4', to: '5', tone: 'red', style: 'cross' },
              { from: '5', to: '8', tone: 'orange', style: 'bold' },
            ],
            board: [
              { label: 'current', value: '8', tone: 'orange' },
              { label: 'out', value: '1 3 4 5', tone: 'green' },
              { label: 'threads', value: 'none', tone: 'pink' },
            ],
            say: { text: 'the whole left side is done, and untied', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'right-side',
      label: 'The right side',
      title: 'The right side, the same way',
      tone: 'purple',
      body: [
        'Box 8 has a left side, so the same three moves happen again: tie [[pink|7 → 8]], go down, write 7, follow the thread home, cut it, write 8.',
      ],
      note: 'current = nil at the very end means you ran off the tree’s right edge: everything is written.',
      scene: {
        ...tree('7→8'),
        headline: 'Tie, follow, cut — once more',
        frames: [
          {
            hint: 'At 8: its predecessor is 7, whose right is empty. Tie 7 → 8, go left to 7.',
            ...walk(['1', '3', '4', '5'], '7'),
            tags: { '7': 'pred' },
            edges: [
              { from: '7', to: '8', tone: 'pink', style: 'dashed' },
              { from: '8', to: '7', tone: 'orange', style: 'bold' },
            ],
            board: [
              { label: 'current', value: '7', tone: 'orange' },
              { label: 'out', value: '1 3 4 5', tone: 'green' },
              { label: 'threads', value: '7→8', tone: 'pink' },
            ],
          },
          {
            hint: '7 has no left side: write 7. Follow the thread up to 8.',
            ...walk(['1', '3', '4', '5', '7'], '8'),
            edges: [{ from: '7', to: '8', tone: 'green', style: 'bold' }],
            board: [
              { label: 'current', value: '8', tone: 'orange' },
              { label: 'out', value: '1 3 4 5 7', tone: 'green' },
              { label: 'threads', value: '7→8', tone: 'pink' },
            ],
          },
          {
            hint: 'At 8 again: 7 points at 8. Cut it, write 8, go right: nothing there. current = nil.',
            ...walk(['1', '3', '4', '5', '7', '8'], null),
            edges: [{ from: '7', to: '8', tone: 'red', style: 'cross' }],
            board: [
              { label: 'current', value: 'nil' },
              { label: 'out', value: '1 3 4 5 7 8', tone: 'green' },
              { label: 'threads', value: 'none', tone: 'pink' },
            ],
            say: { text: 'every thread is cut: the tree is back as it was', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Left, me, right — with no pile',
      tone: 'pink',
      body: [
        'out is [[pink|1, 3, 4, 5, 7, 8]], the same as the main way. Three threads were tied, and all three were cut again.',
        'Apart from the answer list, the walk only ever kept two box pointers: current and predecessor.',
      ],
      note: 'binaryTreeTraversalIteratively([5, 3, 8, 1, 4, 7]) → [1, 3, 4, 5, 7, 8].',
      scene: {
        kind: 'array',
        headline: 'out',
        rows: [{ label: 'out', values: [1, 3, 4, 5, 7, 8] }],
        frames: [
          {
            hint: '5’s left side (1, 3, 4) comes before it, its right side (7, 8) after.',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'orange', style: 'ring' },
              { from: 4, to: 5, tone: 'purple', style: 'bracket' },
            ],
            board: [
              { label: 'threads tied', value: '3', tone: 'pink' },
              { label: 'threads left', value: '0', tone: 'green' },
              { label: 'pile', value: 'none' },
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
        'No left side: write and go right. Otherwise find the predecessor. Its right is empty? Tie the thread and go left. It points at me? Cut it, write me, go right.',
      ],
      note: 'The inner loop stops at the thread too, so it never runs back up into current.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n    Val         int\n    Left, Right *TreeNode\n}\n\nfunc binaryTreeTraversalIteratively(root *TreeNode) []int {\n    result := []int{}\n    current := root\n    for current != nil {\n        if current.Left == nil {\n            result = append(result, current.Val)\n            current = current.Right\n            continue\n        }\n        predecessor := current.Left\n        for predecessor.Right != nil && predecessor.Right != current {\n            predecessor = predecessor.Right\n        }\n        if predecessor.Right == nil {\n            predecessor.Right = current\n            current = current.Left\n        } else {\n            predecessor.Right = nil\n            result = append(result, current.Val)\n            current = current.Right\n        }\n    }\n    return result\n}',
        notes: [
          {
            match: 'result := []int{}',
            note: 'the boxes written so far',
            tone: 'green',
            role: 'setup',
            why: 'The answer list is the only memory that grows; the walk itself keeps no pile.',
          },
          {
            match: 'current := root',
            note: 'the box in hand starts at the top',
            tone: 'orange',
            role: 'setup',
            why: 'One pointer replaces the main way’s whole pile of boxes passed on the way down.',
          },
          {
            match: 'for current != nil {',
            note: 'until current runs off the tree',
            tone: 'blue',
            role: 'loop',
            why: 'Threads always lead back up, so current only becomes nil after running off the far right edge.',
          },
          {
            match: 'if current.Left == nil {',
            note: 'no left side: write me now',
            tone: 'green',
            role: 'branch',
            why: 'With nothing smaller below me on the left, in-order says this box comes next.',
          },
          {
            match: 'result = append(result, current.Val)',
            note: 'write me',
            tone: 'green',
            role: 'push',
            why: 'Boxes 1, 4 and 7 are written here, as soon as they are reached.',
          },
          {
            match: 'current = current.Right',
            note: 'go right (maybe along a thread)',
            tone: 'green',
            role: 'move',
            why: 'This Right may be a borrowed thread, which carries current back up to the box waiting above.',
          },
          {
            match: 'continue',
            note: 'next box',
            tone: 'green',
            role: 'guard',
            why: 'This box is done; no predecessor search is needed when there is no left side.',
          },
          {
            match: 'predecessor := current.Left',
            note: 'find who is written just before me',
            tone: 'orange',
            role: 'setup',
            why: 'The box written just before me is the last one of my left side: one step left, then far right.',
          },
          {
            match: 'for predecessor.Right != nil && predecessor.Right != current {',
            note: 'step right until empty or my thread',
            tone: 'orange',
            role: 'loop',
            why: 'Stopping at my own thread keeps the search from running back up into me on the second visit.',
          },
          {
            match: 'predecessor = predecessor.Right',
            note: 'one step further right',
            tone: 'orange',
            role: 'move',
            why: 'From 3, the walk reaches 4: the last box of 5’s left side.',
          },
          {
            match: 'if predecessor.Right == nil {',
            note: 'empty right? first visit',
            tone: 'pink',
            role: 'branch',
            why: 'The thread is the only memory: an empty right means I have not been here yet.',
          },
          {
            match: 'predecessor.Right = current',
            note: 'first visit: tie the thread',
            tone: 'pink',
            role: 'move',
            why: 'The thread is the way home after the left side is written, so no pile is needed.',
          },
          {
            match: 'current = current.Left',
            note: 'then go down the left side',
            tone: 'yellow',
            role: 'move',
            why: 'Everything on the left must be written before me, so go there first.',
          },
          {
            match: 'predecessor.Right = nil',
            note: 'second visit: cut the thread',
            tone: 'red',
            role: 'move',
            why: 'Untying hands the tree back exactly as it was; all three threads end up cut.',
          },
          {
            match: 'result = append(result, current.Val)',
            note: 'my left side is done: write me',
            tone: 'green',
            role: 'push',
            why: 'Coming back along the thread means my whole left side is written, so 3, 5 and 8 go here.',
          },
          {
            match: 'current = current.Right',
            note: 'then go right',
            tone: 'green',
            role: 'move',
            why: 'After me, in-order moves on to my right side.',
          },
          {
            match: 'return result',
            note: 'in-order: 1 3 4 5 7 8',
            tone: 'pink',
            role: 'result',
            why: 'Every box written once, with only two pointers of extra memory.',
          },
        ],
        cost: {
          time: 'each link walked a few times at most → O(n)',
          space: 'no pile, just two pointers → O(1) + the output',
        },
      },
    },
  ],
};

export default spec;
