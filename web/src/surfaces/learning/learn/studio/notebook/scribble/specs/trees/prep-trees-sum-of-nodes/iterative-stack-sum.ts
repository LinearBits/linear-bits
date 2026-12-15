import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5, null, 6] → 21. An empty tree gives 0.
 * (1 on top; 2 and 3 under it; 4 and 5 under 2; 3 has only a right child, 6.)
 * Instrumented stack variant (pop → total; stack after, top last):
 *   start [1] total 0
 *   pop 1 → 1   [2 3]
 *   pop 3 → 4   [2 6]     (3 has no left child: only 6 is pushed)
 *   pop 6 → 10  [2]
 *   pop 2 → 12  [4 5]
 *   pop 5 → 17  [4]
 *   pop 4 → 21  []        → return 21. The stack never held more than 2 baskets.
 * Node "nil" is 3's empty left spot, drawn dim.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 28, y: 40 },
    { id: '3', x: 72, y: 40 },
    { id: '4', x: 14, y: 76 },
    { id: '5', x: 40, y: 76 },
    { id: 'nil', x: 60, y: 76 },
    { id: '6', x: 86, y: 76 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
    { from: '3', to: 'nil' },
    { from: '3', to: '6' },
  ],
};

const EMPTY = { nil: '—' };
const POPS = ['1', '3', '6', '2', '5', '4'];
const TOTALS = [1, 4, 10, 12, 17, 21];

/** After popping the k-th basket (1-based): counted baskets green, the pile still waiting. */
function popped(
  k: number,
  stack: string[],
  hint: string,
  sum: string,
  extra: Pick<GraphFrame, 'say' | 'edges'> = {},
): GraphFrame {
  const nodes: NonNullable<GraphFrame['nodes']> = { nil: 'dim' };
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  POPS.slice(0, k).forEach((id, i) => {
    nodes[id] = i === k - 1 ? 'current' : 'done';
    tones[id] = i === k - 1 ? 'orange' : 'green';
    tags[id] = String(TOTALS[i]);
  });
  for (const id of stack) nodes[id] = 'frontier';
  return {
    hint,
    nodes,
    tones,
    tags,
    labels: EMPTY,
    strip: { label: 'stack', items: stack },
    board: [
      { label: 'pop', value: POPS[k - 1] ?? '-', tone: 'orange' },
      { label: 'total', value: sum, tone: 'green' },
    ],
    ...extra,
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-sum-of-nodes',
  solution: {
    approachId: 'iterative-stack-sum',
    label: 'Iterative stack sum',
    file: 'variants/iterative-stack.go',
  },
  title: 'Sum of Nodes with a to-do pile',
  kicker: 'One climber, one running total, and a pile of baskets still to visit',
  steps: [
    {
      id: 'story',
      label: 'Apple baskets',
      title: 'How many apples on the tree?',
      tone: 'teal',
      body: [
        'Six baskets hang on a tree, each with a number of [[green|apples]] written on it. Every basket hangs from one above, and holds up at most two below.',
        'How many apples are there **in total**? If there is no tree at all, the answer is 0.',
      ],
      note: 'The numbers are the node values. Here they add up to 21, but the walk must find that out.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, 4, 5, -, 6]',
        props: [
          { icon: 'tree', label: 'Basket tree', sub: '6 baskets', tone: 'teal', badge: '6' },
          { icon: 'box', label: 'Each basket', sub: 'a few apples', tone: 'green' },
          { icon: 'trophy', label: 'Total', sub: 'all apples', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint' },
          { from: 1, to: 2, label: 'add up', tone: 'faint' },
        ],
        footer: 'This time: one climber with a to-do pile of baskets.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Many helpers, or one climber?',
      tone: 'pink',
      body: [
        'The main way makes every basket a helper: it asks its two children for their totals and adds its own apples. That is recursion, and the computer keeps the waiting helpers for you.',
        'This way, a single [[orange|climber]] keeps one running total and a [[purple|to-do pile]] of baskets not counted yet. Take one off the top, add its apples, put its children on the pile.',
      ],
      note: 'Same work, same O(n) time and O(h) memory. The pile is just written out by hand instead of hidden in function calls.',
      scene: {
        kind: 'cards',
        headline: 'Both look at every basket once',
        cards: [
          {
            title: 'Many helpers',
            lines: ['each basket asks two', 'and adds its own apples', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'robot',
          },
          {
            title: 'One climber',
            lines: ['one running total', 'a pile of baskets to do', 'pop, add, push children'],
            value: 'O(n)',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'Here we follow the climber and the pile.',
      },
    },
    {
      id: 'idea',
      label: 'Pop, add, push',
      title: 'Take the top basket, add, pile its kids',
      tone: 'orange',
      body: [
        'The pile is a [[purple|stack]]: the last basket put on is the first one taken off, like a stack of plates.',
        'Each move: take the top basket, add its apples to the [[green|total]], then put its left child and then its right child on the pile. Empty spots never go on.',
      ],
      note: 'When the pile is empty, every basket has been counted exactly once.',
      scene: {
        ...tree,
        headline: 'One move of the climber',
        frames: [
          {
            hint: 'The pile starts with the top basket, 1. The total is 0.',
            nodes: { '1': 'frontier', nil: 'dim' },
            labels: EMPTY,
            strip: { label: 'stack', items: ['1'] },
            board: [{ label: 'total', value: '0', tone: 'green' }],
          },
          {
            hint: 'Take 1 off the pile: total 0 + 1 = 1. Put 2 on, then 3. Now 3 is on top.',
            nodes: { '1': 'current', '2': 'frontier', '3': 'frontier', nil: 'dim' },
            tones: { '1': 'orange' },
            labels: EMPTY,
            edges: [
              { from: '1', to: '2', tone: 'purple', style: 'dashed' },
              { from: '1', to: '3', tone: 'purple', style: 'dashed' },
            ],
            strip: { label: 'stack', items: ['2', '3'] },
            board: [{ label: 'total', value: '0 + 1 = 1', tone: 'green' }],
            say: { text: 'last on, first off: 3 is next', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Climb and count',
      title: 'Pop, add, push until the pile is empty',
      tone: 'green',
      body: [
        'Orange is the basket just taken; green ones are counted; dashed rings wait on the pile. Each tag is the running total right after that basket.',
        'Because the right child goes on last, the climber counts the [[blue|right side first]].',
      ],
      note: 'Basket 3 has an empty left spot. Nothing goes on the pile for it: only 6.',
      scene: {
        ...tree,
        headline: 'Tags = running total after each basket',
        frames: [
          {
            hint: 'Start: the pile holds basket 1, the total is 0.',
            nodes: { '1': 'frontier', nil: 'dim' },
            labels: EMPTY,
            strip: { label: 'stack', items: ['1'] },
            board: [{ label: 'total', value: '0', tone: 'green' }],
          },
          popped(1, ['2', '3'], 'Take 1: total 1. Put 2, then 3, on the pile.', '0 + 1 = 1'),
          popped(
            2,
            ['2', '6'],
            'Take 3 from the top: total 4. Its left is empty, so only 6 goes on.',
            '1 + 3 = 4',
          ),
          popped(3, ['2'], 'Take 6: total 10. No children.', '4 + 6 = 10'),
          popped(4, ['4', '5'], 'Take 2: total 12. Put 4, then 5, on the pile.', '10 + 2 = 12'),
          popped(5, ['4'], 'Take 5: total 17. No children.', '12 + 5 = 17'),
          popped(
            6,
            [],
            'Take 4: total 21. The pile is empty: every basket is counted.',
            '17 + 4 = 21',
            {
              say: { text: 'empty pile → the total is the answer', tone: 'green' },
            },
          ),
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: '21 apples in all',
      tone: 'pink',
      body: [
        'The climber counted the baskets in the order 1, 3, 6, 2, 5, 4: a different order from the helpers, but adding does not care about order.',
        'The last running total is the answer: **21**. Check it: 1 + 2 + 3 + 4 + 5 + 6 = 21.',
      ],
      note: 'sumOfNodes(nil) returns 0 before the pile is even made.',
      scene: {
        kind: 'array',
        headline: 'Baskets in the order they were taken',
        rows: [
          { label: 'basket', values: [1, 3, 6, 2, 5, 4] },
          { label: 'total', values: ['', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'The six pops, in order: 1, 3, 6, 2, 5, 4.',
            marks: [{ row: 0, from: 0, to: 5, tone: 'orange', style: 'bracket' }],
          },
          {
            hint: 'The running total after each one: 1, 4, 10, 12, 17, 21.',
            values: [
              [1, 3, 6, 2, 5, 4],
              [1, 4, 10, 12, 17, 21],
            ],
            marks: [
              { row: 1, from: 0, to: 4, tone: 'green', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'baskets', value: '6' },
              { label: 'total', value: '21', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How tall a pile?',
      title: 'The pile stays small',
      tone: 'purple',
      body: [
        'Each basket goes on the pile once and comes off once, so the work is **O(n)**.',
        'Here the pile never held more than **2** baskets. It only keeps the children still waiting on the way down, about one per level: **O(h)**, the same as the helpers’ chain.',
      ],
      note: 'The difference: the pile is an ordinary slice, so a very tall tree cannot run out of room for function calls.',
      scene: {
        kind: 'cards',
        headline: 'Memory on the six-basket tree',
        cards: [
          {
            title: 'Helpers',
            lines: ['waiting function calls', 'one per level', 'hidden by the computer'],
            value: 'O(h)',
            tone: 'blue',
            icon: 'robot',
          },
          {
            title: 'The pile',
            lines: ['at most 2 baskets here', 'a slice you can see', 'no function calls'],
            value: 'O(h)',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
        footer: 'Same size, but the pile is out in the open.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'An empty tree answers 0. Otherwise the loop takes the top basket off the stack, adds its value to total, and pushes its children that exist: left first, so right comes off first.',
      ],
      note: 'stack[:last] drops the top item without copying the rest of the pile.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc sumOfNodes(root *TreeNode) int {\n\tif root == nil {\n\t\treturn 0\n\t}\n\ttotal := 0\n\tstack := []*TreeNode{root}\n\tfor len(stack) > 0 {\n\t\tlast := len(stack) - 1\n\t\tnode := stack[last]\n\t\tstack = stack[:last]\n\t\ttotal += node.Val\n\t\tif node.Left != nil {\n\t\t\tstack = append(stack, node.Left)\n\t\t}\n\t\tif node.Right != nil {\n\t\t\tstack = append(stack, node.Right)\n\t\t}\n\t}\n\treturn total\n}',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree → 0 apples',
            tone: 'blue',
            role: 'guard',
            why: 'The pile starts with the root, so an empty tree is answered before the pile is made.',
          },
          {
            match: 'return 0',
            note: 'nothing to count',
            tone: 'blue',
            role: 'result',
            why: 'No baskets, no apples.',
          },
          {
            match: 'total := 0',
            note: 'one running total',
            tone: 'green',
            role: 'setup',
            why: 'One climber keeps one total, instead of every helper adding its own.',
          },
          {
            match: 'stack := []*TreeNode{root}',
            note: 'the pile starts with the top',
            tone: 'purple',
            role: 'setup',
            why: 'The hand-kept pile replaces the waiting helper calls of the recursive way.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'until the pile is empty',
            tone: 'purple',
            role: 'loop',
            why: 'Each basket goes on once and comes off once, so an empty pile means all are counted.',
          },
          {
            match: 'last := len(stack) - 1',
            note: 'where the top is',
            tone: 'orange',
            role: 'setup',
            why: 'The top of the pile is the end of the slice.',
          },
          {
            match: 'node := stack[last]',
            note: 'the top basket…',
            tone: 'orange',
            role: 'lookup',
            why: 'Last on, first off: the order does not matter for adding, only that each is taken once.',
          },
          {
            match: 'stack = stack[:last]',
            note: '…off the pile',
            tone: 'orange',
            role: 'pop',
            why: 'Shrinking the slice drops the top without copying the rest of the pile.',
          },
          {
            match: 'total += node.Val',
            note: 'add its apples',
            tone: 'green',
            role: 'update',
            why: 'The total climbs 1, 4, 10, 12, 17, 21.',
          },
          {
            match: 'if node.Left != nil {',
            note: 'a left child?',
            tone: 'purple',
            role: 'guard',
            why: 'Empty spots never go on the pile; 3’s empty left adds nothing.',
          },
          {
            match: 'stack = append(stack, node.Left)',
            note: 'left child onto the pile',
            tone: 'purple',
            role: 'push',
            why: 'It waits under its right sibling.',
          },
          {
            match: 'if node.Right != nil {',
            note: 'a right child?',
            tone: 'purple',
            role: 'guard',
            why: 'Each side is checked on its own.',
          },
          {
            match: 'stack = append(stack, node.Right)',
            note: 'right child on top: taken next',
            tone: 'purple',
            role: 'push',
            why: 'Pushed last, so the climber counts the right side first: 1, 3, 6, then 2.',
          },
          {
            match: 'return total',
            note: 'pile empty: the total, 21',
            tone: 'pink',
            role: 'result',
            why: 'Every basket was added exactly once: 1 + 2 + 3 + 4 + 5 + 6.',
          },
        ],
        cost: {
          time: 'each basket pushed and popped once → O(n)',
          space: 'the pile holds about one basket per level → O(h)',
        },
      },
    },
  ],
};

export default spec;
