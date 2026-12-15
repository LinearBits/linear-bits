import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the list -10 → -3 → 0 → 5 → 9 → the tree 0 (left -10 with right
 * child -3, right 5 with right child 9). Instrumented catalog solution:
 *   count: n = 5; cur = -10
 *   build(0,4) m=2 → build left first
 *     build(0,1) m=0 → build(0,-1) nil; take cur -10 (cur → -3)
 *       build(1,1) m=1 → build(1,0) nil; take cur -3 (cur → 0); build(2,1) nil
 *   back in build(0,4): take cur 0 (cur → 5), left = -10
 *     build(3,4) m=3 → build(3,2) nil; take cur 5 (cur → 9)
 *       build(4,4) m=4 → build(4,3) nil; take cur 9 (cur → nil); build(5,4) nil
 * Nodes are made in list order: -10, -3, 0, 5, 9. A "?" is a call still
 * waiting for its left side before it can take a value.
 */

const tree = ['0', '-10', '5', '-3', '9'];
const parent: Record<string, string> = { '-10': '0', '5': '0', '-3': '-10', '9': '5' };
const listLabels = { 'L-10': '-10', 'L-3': '-3', L0: '0', L5: '5', L9: '9' };

const scene: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 50, y: 4 },
    { id: '-10', x: 28, y: 30 },
    { id: '5', x: 72, y: 30 },
    { id: '-3', x: 40, y: 56 },
    { id: '9', x: 86, y: 56 },
    { id: 'L-10', x: 6, y: 92 },
    { id: 'L-3', x: 24, y: 92 },
    { id: 'L0', x: 42, y: 92 },
    { id: 'L5', x: 60, y: 92 },
    { id: 'L9', x: 78, y: 92 },
    { id: 'nil', x: 96, y: 92 },
  ],
  edges: [
    { from: '0', to: '-10' },
    { from: '0', to: '5' },
    { from: '-10', to: '-3' },
    { from: '5', to: '9' },
    { from: 'L-10', to: 'L-3', directed: true },
    { from: 'L-3', to: 'L0', directed: true },
    { from: 'L0', to: 'L5', directed: true },
    { from: 'L5', to: 'L9', directed: true },
    { from: 'L9', to: 'nil', directed: true },
  ],
};

/**
 * made: tree nodes already holding a value (the last one is the newest);
 * waiting: calls drawn as "?" that still wait for their left side; cur: list node id.
 */
function state(made: string[], waiting: string[], cur: string): Omit<GraphFrame, 'hint'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const labels: Record<string, string> = { ...listLabels };
  const edges: NonNullable<GraphFrame['edges']> = [];
  const newest = made.at(-1);
  for (const id of waiting) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
    labels[id] = '?';
  }
  for (const id of made) {
    nodes[id] = id === newest ? 'current' : 'done';
    tones[id] = id === newest ? 'orange' : 'green';
    const above = parent[id];
    if (above && (made.includes(above) || waiting.includes(above))) {
      edges.push(
        made.includes(above)
          ? { from: above, to: id, tone: 'green', style: 'bold' }
          : { from: above, to: id, tone: 'yellow', style: 'dashed' },
      );
    }
  }
  const order = ['L-10', 'L-3', 'L0', 'L5', 'L9', 'nil'];
  for (const id of order.slice(0, order.indexOf(cur))) {
    nodes[id] = 'dim';
  }
  nodes[cur] = 'current';
  tones[cur] = 'blue';
  return {
    nodes,
    tones,
    labels,
    edges,
    tags: { [cur]: 'cur' },
    hide: tree.filter((id) => !made.includes(id) && !waiting.includes(id)),
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-convert-sorted-linked-list-to-bst',
  title: 'How Sorted List to BST works',
  kicker: 'A conveyor belt hands out sorted numbers; the tree takes them in order',
  steps: [
    {
      id: 'story',
      label: 'Belt into a tree',
      title: 'Hang a sorted belt on a balanced tree',
      tone: 'teal',
      body: [
        'Numbers ride a conveyor belt in sorted order: [[teal|−10 → −3 → 0 → 5 → 9]]. You can only take the one at the **front** of the belt.',
        'Hang them all on a search tree (smaller left, bigger right) that is **balanced**: at every node, the two sides differ in height by at most 1.',
      ],
      note: 'A belt is a linked list: no jumping to the middle, only stepping to the next. An empty belt gives an empty tree (nil).',
      scene: {
        kind: 'story',
        headline: 'Front of the belt only',
        props: [
          { icon: 'chain', label: 'Sorted belt', sub: '−10 −3 0 5 9', tone: 'teal', badge: '5' },
          { icon: 'robot', label: 'Builder', sub: 'takes the front', tone: 'orange' },
          { icon: 'tree', label: 'Balanced tree', sub: 'sides differ ≤ 1', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'one by one', tone: 'faint' },
          { from: 1, to: 2, label: 'hang', tone: 'faint', dashed: true },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Hunt for the middle?',
      title: 'Walk to the middle every time?',
      tone: 'pink',
      body: [
        'With an array you would grab the middle number for the top. On a belt, reaching the middle means [[red|walking half the belt]], and again for every smaller part.',
        'The trick: don’t hunt. Build the tree in **sorted order**, so the next number it needs is always the one at the front.',
      ],
      note: 'Hunting costs about n log n steps in all. Taking the front costs one step per node.',
      scene: {
        kind: 'cards',
        headline: 'Find the middle, or take the front?',
        cards: [
          {
            title: 'Hunt the middle',
            lines: ['walk to the middle', 'split, then walk again', 'in each half'],
            value: 'n log n',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Take the front',
            lines: ['count the belt once', 'fill the tree inorder', 'cur steps once a node'],
            value: 'n',
            tone: 'green',
            icon: 'robot',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'shape-first',
      label: 'Shape from counting',
      title: 'The shape comes from counting',
      tone: 'orange',
      body: [
        'Count the belt: n = 5. Now split the **positions** 0..4 exactly like a sorted array: middle position 2 on top, then 0 and 3, then 1 and 4.',
        'Read the shape **inorder** (left, me, right): positions 0, 1, 2, 3, 4. That is belt order! So the k-th node inorder takes the [[orange|k-th number on the belt]].',
      ],
      note: 'Tags are positions m. Nothing is built yet: each “?” is only a planned spot. Go has made no tree node there.',
      scene: {
        ...scene,
        headline: 'Positions 0..4, split in the middle',
        frames: [
          {
            hint: 'Count the belt: 5 numbers. Split positions 0..4: m = 2 on top.',
            ...state([], ['0', '-10', '5', '-3', '9'], 'L-10'),
            tags: { '0': 'm 2', '-10': 'm 0', '5': 'm 3', '-3': 'm 1', '9': 'm 4', 'L-10': 'cur' },
            board: [{ label: 'n', value: '5', tone: 'orange' }],
          },
          {
            hint: 'Inorder visits m 0, 1, 2, 3, 4: the same order as the belt.',
            ...state([], ['0', '-10', '5', '-3', '9'], 'L-10'),
            tags: { '0': '3rd', '-10': '1st', '5': '4th', '-3': '2nd', '9': '5th', 'L-10': 'cur' },
            board: [{ label: 'n', value: '5', tone: 'orange' }],
            say: { text: '1st inorder gets −10, 2nd gets −3, …', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'fill-walk',
      label: 'Fill in inorder',
      title: 'Left side first, then take the front',
      tone: 'blue',
      body: [
        'build(l, r) picks m, then: build the **left side**, take the number at [[blue|cur]] for this node, step cur forward, build the right side.',
        'A yellow “?” is a call still waiting for its left side: Go has **not made its node yet**, so it holds no value. An empty part (l > r) gives nil.',
      ],
      note: 'Grey belt numbers are already used. cur only ever moves forward.',
      scene: {
        ...scene,
        headline: 'build left · take cur · build right',
        frames: [
          {
            hint: 'Start: n = 5, cur at −10. build(0, 4): m = 2, but its left side comes first.',
            ...state([], ['0'], 'L-10'),
            board: [
              { label: 'call', value: 'build(0, 4)' },
              { label: 'cur', value: '-10', tone: 'blue' },
            ],
          },
          {
            hint: 'build(0, 1): m = 0. Its left part (0, −1) is empty. Take −10; cur → −3.',
            ...state(['-10'], ['0'], 'L-3'),
            board: [
              { label: 'call', value: 'build(0, 1)' },
              { label: 'took', value: '-10', tone: 'orange' },
              { label: 'cur', value: '-3', tone: 'blue' },
            ],
          },
          {
            hint: 'Right of −10: build(1, 1). Left (1, 0) empty. Take −3; cur → 0. Right (2, 1) empty.',
            ...state(['-10', '-3'], ['0'], 'L0'),
            board: [
              { label: 'call', value: 'build(1, 1)' },
              { label: 'took', value: '-3', tone: 'orange' },
              { label: 'cur', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'build(0, 4)’s left side is done. Now it takes 0; cur → 5.',
            ...state(['-10', '-3', '0'], [], 'L5'),
            board: [
              { label: 'call', value: 'build(0, 4)' },
              { label: 'took', value: '0', tone: 'orange' },
              { label: 'cur', value: '5', tone: 'blue' },
            ],
          },
          {
            hint: 'build(3, 4): m = 3. Left (3, 2) empty. Take 5; cur → 9.',
            ...state(['-10', '-3', '0', '5'], [], 'L9'),
            board: [
              { label: 'call', value: 'build(3, 4)' },
              { label: 'took', value: '5', tone: 'orange' },
              { label: 'cur', value: '9', tone: 'blue' },
            ],
          },
          {
            hint: 'build(4, 4): left (4, 3) empty. Take 9; cur → nil. Right (5, 4) empty.',
            ...state(['-10', '-3', '0', '5', '9'], [], 'nil'),
            board: [
              { label: 'call', value: 'build(4, 4)' },
              { label: 'took', value: '9', tone: 'orange' },
              { label: 'cur', value: 'nil', tone: 'blue' },
            ],
            say: { text: 'belt used up, tree full: return 0', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'order-matters',
      label: 'Why left first?',
      title: 'Take the front too early and it breaks',
      tone: 'red',
      body: [
        'What if build(0, 4) took the front number **before** building its left side? The top would get −10, the smallest number, and its left side would get −3 and 0.',
        'But the left must be smaller than −10, and −3, 0 are bigger. [[red|Not a search tree.]] Waiting for the left side is what lines the belt up with inorder.',
      ],
      note: 'Inorder = sorted order. Filling in any other order hands out the wrong numbers.',
      scene: {
        kind: 'cards',
        headline: 'build(0, 4): take cur when?',
        cards: [
          {
            title: 'Take, then left',
            lines: ['top gets −10', 'left side gets −3, 0', '−3 > −10: broken'],
            value: 'wrong',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Left, then take',
            lines: ['left side uses −10, −3', 'top gets 0', 'small left, big right'],
            value: 'right',
            tone: 'green',
            icon: 'tree',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The finished tree',
      title: 'A balanced search tree, no hunting',
      tone: 'green',
      body: [
        'The tree is 0 on top, −10 and 5 under it, −3 right of −10 and 9 right of 5. Inorder reads [[green|−10, −3, 0, 5, 9]], the belt order.',
        'Heights: at 0 both sides are 2 tall; at −10 and 5 the sides are 0 and 1. Balanced.',
      ],
      note: 'convertSortedLinkedListToBst returns node 0. Same tree as the sorted-array version, built bottom-left first.',
      scene: {
        ...scene,
        headline: 'Every belt number used once, in order',
        frames: [
          {
            hint: 'Tags show heights: 3 at the top, 2 under it, 1 at the bottom.',
            ...state(['-10', '-3', '0', '5', '9'], [], 'nil'),
            nodes: {
              '0': 'done',
              '-10': 'done',
              '5': 'done',
              '-3': 'done',
              '9': 'done',
              'L-10': 'dim',
              'L-3': 'dim',
              L0: 'dim',
              L5: 'dim',
              L9: 'dim',
            },
            tones: { '0': 'green', '-10': 'green', '5': 'green', '-3': 'green', '9': 'green' },
            tags: { '0': 'h 3', '-10': 'h 2', '5': 'h 2', '-3': 'h 1', '9': 'h 1' },
            say: { text: 'balanced, and inorder matches the belt', tone: 'green' },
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
        'Count first. Then build(l, r) splits positions like an array, but takes its value from the belt **between** the two halves, so values arrive in inorder.',
      ],
      note: 'cur lives outside build, so every call sees it move.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\ntype ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc convertSortedLinkedListToBst(head *ListNode) *TreeNode {\n\tn := 0\n\tfor cur := head; cur != nil; cur = cur.Next {\n\t\tn++\n\t}\n\tcur := head\n\tvar build func(l, r int) *TreeNode\n\tbuild = func(l, r int) *TreeNode {\n\t\tif l > r {\n\t\t\treturn nil\n\t\t}\n\t\tm := (l + r) / 2\n\t\tleft := build(l, m-1)\n\t\tnode := &TreeNode{Val: cur.Val}\n\t\tcur = cur.Next\n\t\tnode.Left = left\n\t\tnode.Right = build(m+1, r)\n\t\treturn node\n\t}\n\treturn build(0, n-1)\n}\n',
        notes: [
          {
            match: 'n := 0',
            note: 'belt length, counted next',
            tone: 'orange',
            role: 'setup',
            why: "The tree's shape depends only on how many numbers ride the belt, so count them first.",
          },
          {
            match: 'for cur := head; cur != nil; cur = cur.Next {',
            note: 'count the belt: n = 5',
            tone: 'orange',
            role: 'loop',
            why: 'One walk along the belt gives n, so positions 0..n-1 can be split like an array.',
          },
          {
            match: 'n++',
            note: 'one more number',
            tone: 'orange',
            role: 'update',
            why: 'After the walk n is 5.',
          },
          {
            match: 'cur := head',
            note: 'cur starts at the front, −10',
            tone: 'blue',
            role: 'setup',
            why: "The belt's front is always the next number inorder needs, starting with the smallest.",
          },
          {
            match: 'var build func(l, r int) *TreeNode',
            note: 'name the builder first',
            tone: 'blue',
            role: 'setup',
            why: 'Go needs the name declared before the builder can call itself.',
          },
          {
            match: 'build = func(l, r int) *TreeNode {',
            note: 'build positions l..r',
            tone: 'blue',
            role: 'recurse',
            why: 'Each call builds one balanced part, made in inorder so it matches the belt order.',
          },
          {
            match: 'if l > r {',
            note: 'empty part: nil',
            tone: 'red',
            role: 'guard',
            why: 'No positions left means that side of the node is empty.',
          },
          {
            match: 'return nil',
            note: 'nothing to take',
            tone: 'red',
            role: 'result',
            why: 'An empty part takes no number off the belt.',
          },
          {
            match: 'm := (l + r) / 2',
            note: 'split positions like an array',
            tone: 'orange',
            role: 'setup',
            why: 'The middle position goes on top, so both sides get nearly half the positions.',
          },
          {
            match: 'left := build(l, m-1)',
            note: 'left side first (the yellow “?”)',
            tone: 'yellow',
            role: 'recurse',
            why: "The smaller numbers must come off the belt before this node's own number.",
          },
          {
            match: 'node := &TreeNode{Val: cur.Val}',
            note: 'take the front number',
            tone: 'green',
            role: 'setup',
            why: "After the left side is done, the front of the belt is exactly this node's value: 0 at the top.",
          },
          {
            match: 'cur = cur.Next',
            note: 'step the belt forward',
            tone: 'blue',
            role: 'move',
            why: 'The next node inorder will need the next number.',
          },
          {
            match: 'node.Left = left',
            note: 'hang the finished left side',
            tone: 'yellow',
            role: 'move',
            why: 'The left side was built before the node existed, so it is attached now.',
          },
          {
            match: 'node.Right = build(m+1, r)',
            note: 'then the right side',
            tone: 'purple',
            role: 'recurse',
            why: 'The bigger numbers still on the belt fill the right side: 5, then 9.',
          },
          {
            match: 'return node',
            note: "this part's tree",
            tone: 'green',
            role: 'result',
            why: 'The node with both sides goes back to its parent call.',
          },
          {
            match: 'return build(0, n-1)',
            note: 'build all 5 positions',
            tone: 'purple',
            role: 'result',
            why: 'One call over every position builds the whole balanced tree with 0 on top.',
          },
        ],
        cost: {
          time: 'count once, then one belt step per node → O(n)',
          space: 'n tree nodes; the calls go only log n deep → O(n)',
        },
      },
    },
  ],
};

export default spec;
