import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [5, 3, 8, 1, 4, 7] → in-order [1, 3, 4, 5, 7, 8].
 * (5 on top; 3 and 8 under it; 1 and 4 under 3; 7 is 8's left child.)
 * Instrumented catalog solution (stack bottom → top):
 *   push 5, 3, 1           [5 3 1]
 *   pop 1, write  → cur nil   [5 3]   out [1]
 *   pop 3, write  → cur 4     [5]     out [1 3]
 *   push 4                 [5 4]
 *   pop 4, write  → cur nil   [5]     out [1 3 4]
 *   pop 5, write  → cur 8     []      out [1 3 4 5]
 *   push 8, 7              [8 7]
 *   pop 7, write  → cur nil   [8]     out [1 3 4 5 7]
 *   pop 8, write  → cur nil   []      out [1 3 4 5 7 8]  — loop ends
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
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

/** Written nodes green, piled nodes yellow, the node in hand orange. */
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

const spec: ScribbleSpec = {
  itemId: 'prep-trees-binary-tree-traversal-iteratively',
  title: 'How iterative in-order works',
  kicker: 'Read a tree left, middle, right, keeping your own pile of “come back here” notes',
  steps: [
    {
      id: 'story',
      label: 'Left, me, right',
      title: 'In-order, but with no recursion',
      tone: 'teal',
      body: [
        'Six numbered boxes hang in a tree. Read them **in-order**: for every box, first all of its left side, then the box, then all of its right side.',
        'The catch: no function may call itself. You keep track of where to come back to yourself, with a [[yellow|pile]] of notes.',
      ],
      note: 'This tree is a search tree (small on the left), so in-order reads it sorted. In-order works the same on any binary tree.',
      scene: {
        kind: 'story',
        headline: 'Tree [5, 3, 8, 1, 4, 7]',
        props: [
          { icon: 'tree', label: 'Box tree', sub: '6 boxes', tone: 'teal', badge: '6' },
          { icon: 'plates', label: 'Note pile', sub: 'come back here', tone: 'yellow' },
          { icon: 'scroll', label: 'out', sub: 'left, me, right', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'push', tone: 'faint' },
          { from: 1, to: 2, label: 'pop, write', tone: 'faint', dashed: true },
        ],
        footer: 'An empty tree gives [].',
      },
    },
    {
      id: 'why-pile',
      label: 'Who remembers?',
      title: 'Who remembers the way back?',
      tone: 'pink',
      body: [
        'With recursion the computer quietly keeps a pile of half-finished calls for you. A very tall tree makes that hidden pile overflow, and here it isn’t allowed anyway.',
        'So hold the pile yourself: a [[yellow|stack]] of boxes you have passed on the way down but not written yet.',
      ],
      note: 'A stack is a pile of plates: you add and take at the top only.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to come back up',
        cards: [
          {
            title: 'Recursion',
            lines: ['hidden call pile', 'can overflow if tall', 'not allowed here'],
            tone: 'red',
            icon: 'robot',
          },
          {
            title: 'Your own stack',
            lines: ['a pile you can see', 'push on the way down', 'pop to write'],
            tone: 'green',
            icon: 'plates',
            wins: true,
          },
        ],
        footer: 'Same order of boxes; you just see the pile now.',
      },
    },
    {
      id: 'moves',
      label: 'Three moves',
      title: 'Three moves, repeated',
      tone: 'blue',
      body: [
        'Keep a finger on the box in hand, **cur**. Then loop: **dive left** (push cur and step left until there is nothing), **pop and write** the top of the pile, and **turn right** (cur = its right child).',
        'Stop when your hand is empty and the pile is empty.',
      ],
      note: 'The left spine goes on the pile first, so the deepest-left box is popped first.',
      scene: {
        kind: 'cards',
        headline: 'dive left · pop and write · turn right',
        cards: [
          {
            title: 'Dive left',
            lines: ['push cur', 'step to its left', 'until nothing'],
            tone: 'yellow',
            icon: 'stairs',
          },
          {
            title: 'Pop + write',
            lines: ['take the top box', 'write it in out'],
            tone: 'green',
            icon: 'scroll',
          },
          {
            title: 'Turn right',
            lines: ['cur = its right', 'maybe nothing', 'then loop again'],
            tone: 'orange',
            icon: 'map',
          },
        ],
        footer: 'Each box is pushed once and popped once.',
      },
    },
    {
      id: 'idea',
      label: 'The left spine',
      title: 'Dive left: the left spine',
      tone: 'orange',
      body: [
        'The very first dive from 5 pushes [[yellow|5, 3, 1]]: the whole path down the left edge. 1 has no left child, so it is the first box to write.',
        'Every box on the pile is waiting for its left side to finish. The top one has nothing left of it.',
      ],
      note: 'Yellow = on the pile, waiting to be written.',
      scene: {
        ...tree,
        headline: 'Push 5, 3, 1',
        frames: [
          {
            hint: 'Dive left from 5: push 5, step left to 3, push 3, step left to 1, push 1.',
            ...pile([], ['5', '3', '1'], null),
            edges: [
              { from: '5', to: '3', tone: 'yellow', style: 'bold' },
              { from: '3', to: '1', tone: 'yellow', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['5', '3', '1'] },
            say: { text: 'the top of the pile, 1, has no left side', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Run the loop',
      title: 'Dive, pop, turn right… again',
      tone: 'green',
      body: [
        'Watch the [[yellow|pile]], the box in your hand (orange) and the written boxes (green). The **cur** chip shows where your hand goes next.',
      ],
      note: 'A turn right onto nothing means: just pop the next box from the pile.',
      scene: {
        ...tree,
        headline: 'In-order without recursion',
        frames: [
          {
            hint: 'Start: cur is the top box, 5. The pile and out are empty.',
            ...pile([], [], '5'),
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'cur', value: '5' },
              { label: 'out', value: '—' },
            ],
          },
          {
            hint: 'Dive left: push 5, 3, 1. 1 has no left, so cur becomes nothing.',
            ...pile([], ['5', '3', '1'], null),
            edges: [
              { from: '5', to: '3', tone: 'yellow', style: 'bold' },
              { from: '3', to: '1', tone: 'yellow', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['5', '3', '1'] },
            board: [
              { label: 'cur', value: 'nil' },
              { label: 'out', value: '—' },
            ],
          },
          {
            hint: 'Pop 1 and write it. Turn right: 1 has no right child, cur = nothing.',
            ...pile([], ['5', '3'], '1'),
            strip: { label: 'stack', items: ['5', '3'] },
            board: [
              { label: 'cur', value: 'nil' },
              { label: 'out', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Nothing to dive into. Pop 3 and write it. Turn right: cur = 4.',
            ...pile(['1'], ['5'], '3'),
            edges: [{ from: '3', to: '4', tone: 'orange' }],
            strip: { label: 'stack', items: ['5'] },
            board: [
              { label: 'cur', value: '4' },
              { label: 'out', value: '1 3', tone: 'green' },
            ],
          },
          {
            hint: 'Dive left from 4: push 4. It has no left child, so cur = nothing.',
            ...pile(['1', '3'], ['5', '4'], null),
            strip: { label: 'stack', items: ['5', '4'] },
            board: [
              { label: 'cur', value: 'nil' },
              { label: 'out', value: '1 3', tone: 'green' },
            ],
          },
          {
            hint: 'Pop 4 and write it. No right child: cur = nothing.',
            ...pile(['1', '3'], ['5'], '4'),
            strip: { label: 'stack', items: ['5'] },
            board: [
              { label: 'cur', value: 'nil' },
              { label: 'out', value: '1 3 4', tone: 'green' },
            ],
          },
          {
            hint: 'Pop 5: its whole left side is written, so write 5. Turn right: cur = 8.',
            ...pile(['1', '3', '4'], [], '5'),
            edges: [{ from: '5', to: '8', tone: 'orange' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'cur', value: '8' },
              { label: 'out', value: '1 3 4 5', tone: 'green' },
            ],
          },
          {
            hint: 'The pile is empty but cur isn’t, so keep going. Dive left: push 8, then 7.',
            ...pile(['1', '3', '4', '5'], ['8', '7'], null),
            edges: [{ from: '8', to: '7', tone: 'yellow', style: 'bold' }],
            strip: { label: 'stack', items: ['8', '7'] },
            board: [
              { label: 'cur', value: 'nil' },
              { label: 'out', value: '1 3 4 5', tone: 'green' },
            ],
          },
          {
            hint: 'Pop 7 and write it. No right child: cur = nothing.',
            ...pile(['1', '3', '4', '5'], ['8'], '7'),
            strip: { label: 'stack', items: ['8'] },
            board: [
              { label: 'cur', value: 'nil' },
              { label: 'out', value: '1 3 4 5 7', tone: 'green' },
            ],
          },
          {
            hint: 'Pop 8 and write it. No right child. Hand empty, pile empty: the loop ends.',
            ...pile(['1', '3', '4', '5', '7'], [], '8'),
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'cur', value: 'nil' },
              { label: 'out', value: '1 3 4 5 7 8', tone: 'green' },
            ],
            say: { text: 'in-order: 1 3 4 5 7 8', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Left, me, right, everywhere',
      tone: 'pink',
      body: [
        'out is [[pink|1, 3, 4, 5, 7, 8]]. Check any box: everything written before it in its subtree is on its left, everything after is on its right.',
        'The pile never held more than 3 boxes, the length of the longest left dive.',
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
              { label: 'pushes', value: '6' },
              { label: 'pops', value: '6' },
              { label: 'max pile', value: '3', tone: 'yellow' },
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
        'The outer loop runs while there is a box in hand or on the pile. Inside: the dive-left loop, one pop and write, one turn right.',
      ],
      note: 'Each box is pushed once and popped once.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc binaryTreeTraversalIteratively(root *TreeNode) []int {\n\tout := []int{}\n\tstack := []*TreeNode{}\n\tcur := root\n\tfor cur != nil || len(stack) > 0 {\n\t\tfor cur != nil {\n\t\t\tstack = append(stack, cur)\n\t\t\tcur = cur.Left\n\t\t}\n\t\tcur = stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\tout = append(out, cur.Val)\n\t\tcur = cur.Right\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'out := []int{}',
            note: 'the written boxes',
            tone: 'green',
            role: 'setup',
            why: 'Boxes are written here in the order they are popped, which is the in-order order.',
          },
          {
            match: 'stack := []*TreeNode{}',
            note: 'the pile of waiting boxes',
            tone: 'yellow',
            role: 'setup',
            why: 'The pile replaces recursion: it remembers boxes whose left side is not finished yet.',
          },
          {
            match: 'cur := root',
            note: 'the box in hand starts at the top',
            tone: 'orange',
            role: 'setup',
            why: 'The first dive must start at the top box, 5.',
          },
          {
            match: 'for cur != nil || len(stack) > 0 {',
            note: 'a box in hand or on the pile? go on',
            tone: 'blue',
            role: 'loop',
            why: 'Work is left while there is a box in hand to dive from or a waiting box to write.',
          },
          {
            match: 'for cur != nil {',
            note: 'dive left until nothing',
            tone: 'yellow',
            role: 'loop',
            why: "Everything on a box's left must be written first, so dive down the left edge: 5, 3, 1.",
          },
          {
            match: 'stack = append(stack, cur)',
            note: 'dive left: push…',
            tone: 'yellow',
            role: 'push',
            why: 'A box passed on the way down is written later, after its left side, so it waits on the pile.',
          },
          {
            match: 'cur = cur.Left',
            note: '…and step left',
            tone: 'yellow',
            role: 'move',
            why: 'Keep going left until there is no smaller box below.',
          },
          {
            match: 'cur = stack[len(stack)-1]',
            note: 'the top of the pile is next',
            tone: 'green',
            role: 'lookup',
            why: 'The top box has nothing unwritten on its left, so it is next: 1 first.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'off the pile',
            tone: 'green',
            role: 'pop',
            why: 'The box is about to be written, so it stops waiting.',
          },
          {
            match: 'out = append(out, cur.Val)',
            note: 'write it',
            tone: 'green',
            role: 'push',
            why: 'Left side done, now the box itself: left, me, right.',
          },
          {
            match: 'cur = cur.Right',
            note: 'turn right (maybe onto nothing)',
            tone: 'orange',
            role: 'move',
            why: 'The right side comes after the box; if it is empty, the next pop goes back up the pile.',
          },
          {
            match: 'return out',
            note: '1, 3, 4, 5, 7, 8',
            tone: 'pink',
            role: 'result',
            why: 'Every box was written exactly once, in in-order.',
          },
        ],
        cost: {
          time: 'each box pushed and popped once → O(n)',
          space: 'the pile holds one path down the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
