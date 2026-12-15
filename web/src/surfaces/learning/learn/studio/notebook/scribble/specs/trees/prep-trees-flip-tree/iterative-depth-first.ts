import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [4, 2, 7, 1, 3, 6, 9] → [4, 7, 2, 9, 6, 3, 1] (same as the reference).
 * Instrumented Go (iterative-dfs.go): pop, swap, push the new Left then the new Right.
 *   start pile [4]
 *   pop 4, swap → [4 7 2 6 9 1 3], pile [7 2]
 *   pop 2, swap → [4 7 2 6 9 3 1], pile [7 3 1]
 *   pop 1 (leaf), pile [7 3]
 *   pop 3 (leaf), pile [7]
 *   pop 7, swap → [4 7 2 9 6 3 1], pile [9 6]
 *   pop 6 (leaf), pile [9]
 *   pop 9 (leaf), pile []
 * Swap order 4, 2, 1, 3, 7, 6, 9 (top-down); the recursive reference swaps 9, 6, 7, 3, 1, 2, 4.
 *
 * The drawing keeps fixed slots (top, left, right, …) and writes the value that sits in each slot,
 * so a swap shows up as numbers trading places.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'r', x: 50, y: 6 },
    { id: 'L', x: 28, y: 40 },
    { id: 'R', x: 72, y: 40 },
    { id: 'LL', x: 14, y: 80 },
    { id: 'LR', x: 40, y: 80 },
    { id: 'RL', x: 60, y: 80 },
    { id: 'RR', x: 86, y: 80 },
  ],
  edges: [
    { from: 'r', to: 'L' },
    { from: 'r', to: 'R' },
    { from: 'L', to: 'LL' },
    { from: 'L', to: 'LR' },
    { from: 'R', to: 'RL' },
    { from: 'R', to: 'RR' },
  ],
};

type Slot = 'r' | 'L' | 'R' | 'LL' | 'LR' | 'RL' | 'RR';
type Slots = Record<Slot, string>;

const START: Slots = { r: '4', L: '2', R: '7', LL: '1', LR: '3', RL: '6', RR: '9' };
const AFTER_4: Slots = { r: '4', L: '7', R: '2', LL: '6', LR: '9', RL: '1', RR: '3' };
const AFTER_2: Slots = { ...AFTER_4, RL: '3', RR: '1' };
const FINAL: Slots = { ...AFTER_2, LL: '9', LR: '6' };

/** Values in the slots; swapped nodes green, nodes waiting in the pile dashed, the popped one orange. */
function at(
  slots: Slots,
  now: Slot | null,
  swapped: Slot[] = [],
  waiting: Slot[] = [],
): Pick<GraphFrame, 'nodes' | 'tones' | 'labels'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of waiting) {
    nodes[id] = 'frontier';
    tones[id] = 'blue';
  }
  for (const id of swapped) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, labels: slots };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-flip-tree',
  solution: {
    approachId: 'iterative-depth-first',
    label: 'Iterative depth-first traversal',
    file: 'variants/iterative-dfs.go',
  },
  title: 'Flip Tree with a to-do pile',
  kicker: 'Pop a node, swap its two children, and put the children on the pile for later',
  steps: [
    {
      id: 'story',
      label: 'The mirror lake',
      title: 'A tree and its reflection',
      tone: 'teal',
      body: [
        'A tree of 7 numbers stands next to a still lake. In the water you see its [[teal|mirror image]]: what was on the left is now on the right.',
        'Turn the real tree into its reflection, **in place**: at every node, the left child and the right child trade places.',
      ],
      note: 'Nothing is copied: we move the same nodes around and return the same root.',
      scene: {
        kind: 'story',
        headline: 'Tree [4, 2, 7, 1, 3, 6, 9]',
        props: [
          { icon: 'tree', label: 'The tree', sub: '[4,2,7,1,3,6,9]', tone: 'green' },
          { icon: 'water', label: 'Mirror lake', sub: 'left ↔ right', tone: 'blue' },
          { icon: 'tree', label: 'Reflection', sub: 'every side swapped', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint' },
          { from: 1, to: 2, tone: 'faint' },
        ],
        footer: 'This time: a to-do pile of nodes, swapped one at a time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Let Go remember, or keep a to-do pile?',
      tone: 'pink',
      body: [
        'The main way is recursive: each node flips its two sides first, then trades them, and Go keeps track of every call that is still waiting.',
        'This way keeps its own [[orange|to-do pile]] of nodes. Pop one, swap its two children at once, then push the children so they get their turn later. Same O(n) swaps, and the pile stays about as tall as the tree: O(h).',
      ],
      note: 'Same tree, same mirror at the end.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to swap every node',
        cards: [
          {
            title: 'Recursive flip',
            lines: ['flip right, flip left', 'then trade them', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'water',
          },
          {
            title: 'To-do pile',
            lines: [
              'pop a node, swap its kids',
              'push the kids for later',
              'one loop, no recursion',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the to-do pile.',
      },
    },
    {
      id: 'idea',
      label: 'Swap first',
      title: 'Swap now, fix the inside later',
      tone: 'purple',
      body: [
        'Swapping 4’s two children moves their **whole sides**: 7 goes left with 6 and 9 still under it, and 2 goes right with 1 and 3.',
        'Inside those sides nothing is mirrored yet, and that is fine: 7 and 2 just go on the pile. When their turn comes, they do the same swap.',
      ],
      note: 'A swap only touches one node’s two links, so it never undoes another swap.',
      scene: {
        ...tree,
        headline: 'The swap at node 4',
        frames: [
          {
            hint: 'Before: 2 on the left (with 1, 3), 7 on the right (with 6, 9).',
            ...at(START, 'r'),
            edges: [
              { from: 'r', to: 'L', tone: 'orange', style: 'bold' },
              { from: 'r', to: 'R', tone: 'orange', style: 'bold' },
            ],
          },
          {
            hint: 'After one swap: 7 is on the left, 2 on the right. Under 7, 6 is still left of 9.',
            ...at(AFTER_4, 'r', [], ['L', 'R']),
            edges: [
              { from: 'r', to: 'L', tone: 'green', style: 'bold' },
              { from: 'r', to: 'R', tone: 'green', style: 'bold' },
            ],
            board: [{ label: 'to do', value: '7 and 2', tone: 'blue' }],
            say: { text: 'the insides wait on the pile', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Pop, swap, push',
      title: 'Pop, swap, push, until the pile is empty',
      tone: 'green',
      body: [
        'Each turn: **pop** the top node, swap its children, then push its new left child and its new right child. The right one is pushed last, so it sits on top and goes next.',
        'Dashed rings are nodes waiting on the pile; [[green|green]] ones are already swapped.',
      ],
      note: 'The circles are fixed spots; the numbers in them move when a swap happens.',
      scene: {
        ...tree,
        headline: 'The strip is the pile; its top is on the right',
        frames: [
          {
            hint: 'Start: the pile holds just the root, 4.',
            ...at(START, null, [], ['r']),
            strip: { label: 'stack', items: ['4'] },
            board: [{ label: 'swaps', value: '0' }],
          },
          {
            hint: 'Pop 4 and swap: 7 moves left, 2 moves right. Push 7, then 2.',
            ...at(AFTER_4, 'r', [], ['L', 'R']),
            edges: [
              { from: 'r', to: 'L', tone: 'orange', style: 'bold' },
              { from: 'r', to: 'R', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['7', '2'] },
            board: [{ label: 'swaps', value: '1' }],
          },
          {
            hint: 'Pop 2 off the top and swap: 3 moves left, 1 moves right. Push 3, then 1.',
            ...at(AFTER_2, 'R', ['r'], ['L', 'RL', 'RR']),
            edges: [
              { from: 'R', to: 'RL', tone: 'orange', style: 'bold' },
              { from: 'R', to: 'RR', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['7', '3', '1'] },
            board: [{ label: 'swaps', value: '2' }],
          },
          {
            hint: 'Pop 1: a leaf. Swapping its two empty spots changes nothing.',
            ...at(AFTER_2, 'RR', ['r', 'R'], ['L', 'RL']),
            strip: { label: 'stack', items: ['7', '3'] },
            board: [{ label: 'swaps', value: '3' }],
          },
          {
            hint: 'Pop 3: also a leaf, nothing to trade.',
            ...at(AFTER_2, 'RL', ['r', 'R', 'RR'], ['L']),
            strip: { label: 'stack', items: ['7'] },
            board: [{ label: 'swaps', value: '4' }],
          },
          {
            hint: 'Pop 7 and swap: 9 moves left, 6 moves right. Push 9, then 6.',
            ...at(FINAL, 'L', ['r', 'R', 'RR', 'RL'], ['LL', 'LR']),
            edges: [
              { from: 'L', to: 'LL', tone: 'orange', style: 'bold' },
              { from: 'L', to: 'LR', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['9', '6'] },
            board: [{ label: 'swaps', value: '5' }],
          },
          {
            hint: 'Pop 6: a leaf.',
            ...at(FINAL, 'LR', ['r', 'R', 'RR', 'RL', 'L'], ['LL']),
            strip: { label: 'stack', items: ['9'] },
            board: [{ label: 'swaps', value: '6' }],
          },
          {
            hint: 'Pop 9: a leaf. The pile is empty: every node was swapped exactly once.',
            ...at(FINAL, 'LL', ['r', 'R', 'RR', 'RL', 'L', 'LR']),
            strip: { label: 'stack', items: [] },
            board: [{ label: 'swaps', value: '7', tone: 'green' }],
            say: { text: '7 nodes, 7 swaps', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'order',
      label: 'Top-down order',
      title: 'Top-down swaps, same mirror',
      tone: 'yellow',
      body: [
        'The recursive way swaps **bottom-up**: children before their parent. The pile swaps **top-down**: a parent first, its children later.',
        'Both end on the same mirror, because each swap only trades one node’s own two links.',
      ],
      note: 'So the order you visit the nodes in does not matter, as long as each one is swapped once.',
      scene: {
        kind: 'cards',
        headline: 'In which order were the nodes swapped?',
        cards: [
          {
            title: 'Recursive',
            lines: ['swaps 9 6 7 3 1 2 4', 'children before parent'],
            value: 'mirror',
            tone: 'blue',
            icon: 'water',
          },
          {
            title: 'To-do pile',
            lines: ['swaps 4 2 1 3 7 6 9', 'parent before children'],
            value: 'mirror',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Any order works: every node gets exactly one swap.',
      },
    },
    {
      id: 'answer',
      label: 'The mirrored tree',
      title: 'The tree is now its own reflection',
      tone: 'pink',
      body: [
        'Every node was popped and swapped once: 4, 2, 1, 3, 7, 6, 9. Read top to bottom, left to right, the tree is now [[pink|4, 7, 2, 9, 6, 3, 1]].',
      ],
      note: 'flipTree returns the same root, 4: the tree was changed in place.',
      scene: {
        ...tree,
        headline: 'After flipTree',
        frames: [
          {
            hint: '4 on top; 7 on the left with 9 and 6; 2 on the right with 3 and 1.',
            ...at(FINAL, null, ['r', 'L', 'R', 'LL', 'LR', 'RL', 'RR']),
            tones: {
              r: 'pink',
              L: 'purple',
              LL: 'purple',
              LR: 'purple',
              R: 'teal',
              RL: 'teal',
              RR: 'teal',
            },
            board: [{ label: 'result', value: '[4,7,2,9,6,3,1]', tone: 'pink' }],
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
        'The stack slice is the to-do pile. Each loop pops the last node, swaps its children in one assignment, and pushes whichever children exist.',
      ],
      note: 'Go swaps both fields in one go, so neither child is lost mid-swap.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc flipTree(root *TreeNode) *TreeNode {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tstack := []*TreeNode{root}\n\tfor len(stack) > 0 {\n\t\tlast := len(stack) - 1\n\t\tnode := stack[last]\n\t\tstack = stack[:last]\n\t\tnode.Left, node.Right = node.Right, node.Left\n\t\tif node.Left != nil {\n\t\t\tstack = append(stack, node.Left)\n\t\t}\n\t\tif node.Right != nil {\n\t\t\tstack = append(stack, node.Right)\n\t\t}\n\t}\n\treturn root\n}',
        notes: [
          {
            match: 'if root == nil {',
            note: 'empty tree: nothing to flip',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty tree has no root to put on the pile.',
          },
          {
            match: 'return nil',
            note: 'hand back nil',
            tone: 'yellow',
            role: 'result',
            why: 'The mirror of nothing is nothing.',
          },
          {
            match: 'stack := []*TreeNode{root}',
            note: 'the pile starts with the root',
            tone: 'blue',
            role: 'setup',
            why: 'Our own to-do pile replaces the waiting calls Go keeps for the recursive way.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'until the pile is empty',
            tone: 'blue',
            role: 'loop',
            why: 'Every node goes on the pile once, so an empty pile means every node was swapped.',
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
            note: 'read the top node…',
            tone: 'orange',
            role: 'lookup',
            why: 'Any order works for mirroring; taking the top keeps the pile about as tall as the tree.',
          },
          {
            match: 'stack = stack[:last]',
            note: '…and remove it from the pile',
            tone: 'orange',
            role: 'pop',
            why: 'Shrinking the slice drops it without copying the rest.',
          },
          {
            match: 'node.Left, node.Right = node.Right, node.Left',
            note: 'swap its two children at once',
            tone: 'green',
            role: 'move',
            why: 'Swapping first, top-down, is fine: it moves whole sides, and their insides get fixed when popped.',
          },
          {
            match: 'if node.Left != nil {',
            note: 'push the new left child…',
            tone: 'purple',
            role: 'guard',
            why: 'Only real children go on the pile; leaves like 1 and 3 add nothing.',
          },
          {
            match: 'stack = append(stack, node.Left)',
            note: 'its own swap comes later',
            tone: 'purple',
            role: 'push',
            why: 'After 4’s swap, 7 is the new left; it waits on the pile with 6 and 9 still unmirrored.',
          },
          {
            match: 'if node.Right != nil {',
            note: '…then the new right: it pops first',
            tone: 'teal',
            role: 'guard',
            why: 'Checked on its own: a node may have only one child.',
          },
          {
            match: 'stack = append(stack, node.Right)',
            note: 'on top: next to be swapped',
            tone: 'teal',
            role: 'push',
            why: 'Pushed last, 2 comes off next, so the swap order is 4, 2, 1, 3, 7, 6, 9.',
          },
          {
            match: 'return root',
            note: 'same root, now mirrored',
            tone: 'pink',
            role: 'result',
            why: 'Nothing was copied, so the same root 4 now tops the mirror image.',
          },
        ],
        cost: {
          time: 'each node popped and swapped once → O(n)',
          space: 'the pile stays about as tall as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
