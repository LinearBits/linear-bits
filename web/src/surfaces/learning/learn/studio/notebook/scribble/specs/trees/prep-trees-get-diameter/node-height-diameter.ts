import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, null, 3, 4, 5, null, null, 6] → 4 (same as the reference;
 * the path 5 – 3 – 2 – 4 – 6 touches 5 nodes and runs over 4 branches).
 * Instrumented Go (node-height-diameter.go), post-order, empty child = 0 nodes:
 *   5: l 0, r 0  bend 1 > 0 → best 1   returns 1
 *   3: l 1, r 0  bend 2 > 1 → best 2   returns 2
 *   6: l 0, r 0  bend 1 (not > 2)      returns 1
 *   4: l 0, r 1  bend 2 (not > 2)      returns 2
 *   2: l 2, r 2  bend 5 > 2 → best 5   returns 3
 *   1: l 3, r 0  bend 4 (not > 5)      returns 4
 *   best = 5 nodes → getDiameter = 5 − 1 = 4.
 * Single node: best 1 → 0. Empty tree: the guard returns 0 (without it, best stays 0 → −1).
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 56, y: 6 },
    { id: '2', x: 36, y: 32 },
    { id: '3', x: 20, y: 58 },
    { id: '4', x: 54, y: 58 },
    { id: '5', x: 8, y: 86 },
    { id: '6', x: 68, y: 86 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '2', to: '4' },
    { from: '3', to: '5' },
    { from: '4', to: '6' },
  ],
};

/** Finished nodes green with the height (in nodes) they sent up; the current node orange. */
function post(
  sent: Record<string, string>,
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of Object.keys(sent)) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, tags: sent };
}

const PATH: NonNullable<GraphFrame['edges']> = [
  { from: '3', to: '5', tone: 'pink', style: 'bold' },
  { from: '2', to: '3', tone: 'pink', style: 'bold' },
  { from: '2', to: '4', tone: 'pink', style: 'bold' },
  { from: '4', to: '6', tone: 'pink', style: 'bold' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-trees-get-diameter',
  solution: {
    approachId: 'node-height-diameter',
    label: 'Node-height diameter',
    file: 'variants/node-height-diameter.go',
  },
  title: 'Tree Diameter by counting nodes',
  kicker: 'Count the nodes the longest string touches, then take one away',
  steps: [
    {
      id: 'story',
      label: 'The longest string',
      title: 'The longest string along the branches',
      tone: 'teal',
      body: [
        'A tree has 6 nodes joined by branches. Pick any two nodes and stretch a string between them, **along the branches**.',
        'Count how many branches the string runs over. The longest possible string is the tree’s [[pink|diameter]].',
      ],
      note: 'The answer counts branches (edges). One node alone, or an empty tree, has diameter 0.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, -, 3, 4, 5, -, -, 6]',
        props: [
          { icon: 'tree', label: 'Branchy tree', sub: '6 nodes', tone: 'teal', badge: '6' },
          { icon: 'chain', label: 'A string', sub: 'node to node', tone: 'orange' },
          { icon: 'trophy', label: 'Longest one', sub: 'count the edges', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: count the nodes on the string, then subtract 1.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count branches, or count nodes?',
      tone: 'pink',
      body: [
        'Both ways try every node as the **bend** of the string, in one bottom-up walk. The main way measures each bend in branches: left height + right height.',
        'This way counts the [[orange|nodes]] on each bend instead: left + right + 1 for the bend node itself, and turns nodes into branches once, at the end. Same O(n) time and O(h) recursion; it just needs an empty-tree check.',
      ],
      note: 'Same tree, same answer: 4.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to measure a bend',
        cards: [
          {
            title: 'Count branches',
            lines: ['bend = L + R branches', 'best is the answer', 'the main way'],
            value: 'L + R',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Count nodes',
            lines: ['bend = L + R + 1 nodes', 'answer = best − 1', 'guard the empty tree'],
            value: 'L + R + 1',
            tone: 'green',
            icon: 'tree',
            wins: true,
          },
        ],
        footer: 'Here we follow the node count.',
      },
    },
    {
      id: 'fence',
      label: 'Posts and rails',
      title: 'Five nodes, four branches',
      tone: 'purple',
      body: [
        'Think of a fence: 5 posts need only 4 rails between them. A string through **5 nodes** runs over **4 branches**. Always one fewer.',
        'At the bend node, the left side brings L nodes, the right side brings R nodes, and the bend adds [[orange|itself]]: L + R + 1.',
      ],
      note: 'A child’s height here counts nodes: a leaf sends up 1, an empty spot sends up 0.',
      scene: {
        ...tree,
        headline: 'The longest string, bending at 2',
        frames: [
          {
            hint: 'Count the nodes the string touches: 5, 3, 2, 4, 6. That is 5 nodes.',
            nodes: { '5': 'done', '3': 'done', '2': 'current', '4': 'done', '6': 'done' },
            tones: { '5': 'pink', '3': 'pink', '2': 'orange', '4': 'pink', '6': 'pink' },
            tags: { '5': '1', '3': '2', '2': '3', '4': '4', '6': '5' },
            edges: PATH,
            board: [{ label: 'nodes', value: '5', tone: 'pink' }],
          },
          {
            hint: 'At the bend 2: 2 nodes on the left, 2 on the right, plus 2 itself.',
            nodes: { '5': 'done', '3': 'done', '2': 'current', '4': 'done', '6': 'done' },
            tones: { '5': 'blue', '3': 'blue', '2': 'orange', '4': 'teal', '6': 'teal' },
            tags: { '3': 'L 2', '4': 'R 2', '2': '+1' },
            edges: PATH,
            board: [
              { label: 'nodes', value: '2 + 2 + 1 = 5', tone: 'pink' },
              { label: 'branches', value: '5 − 1 = 4', tone: 'purple' },
            ],
            say: { text: 'branches = nodes − 1', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Bottom-up walk',
      title: 'Children first, then the parent',
      tone: 'green',
      body: [
        'Visit **left, right, then me** (post-order), so both heights are ready. Each node checks its bend, L + R + 1 nodes, and sends up 1 + the taller side.',
        'The board keeps [[pink|best]], the most nodes on any bend so far. Tags show the height each node sent up.',
      ],
      note: 'best only changes when a bend is strictly bigger: node 4’s bend of 2 ties and is skipped.',
      scene: {
        ...tree,
        headline: 'Tags = height (in nodes) sent up',
        frames: [
          {
            hint: 'Start: best = 0. Go down the left sides first, to node 5.',
            nodes: { '1': 'visited', '2': 'visited', '3': 'visited', '5': 'current' },
            tones: { '5': 'orange' },
            board: [{ label: 'best', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Node 5: both sides empty. Bend 0 + 0 + 1 = 1 beats 0: best = 1. Sends up 1.',
            ...post({ '5': '↑1' }, '5'),
            board: [
              { label: 'bend', value: '0 + 0 + 1 = 1' },
              { label: 'best', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Node 3: left 1, right 0. Bend 2 beats 1: best = 2. Sends up 1 + 1 = 2.',
            ...post({ '5': '↑1', '3': '↑2' }, '3'),
            board: [
              { label: 'bend', value: '1 + 0 + 1 = 2' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Node 6: a leaf. Bend 1 is not bigger than 2. Sends up 1.',
            ...post({ '5': '↑1', '3': '↑2', '6': '↑1' }, '6'),
            board: [
              { label: 'bend', value: '0 + 0 + 1 = 1' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Node 4: left 0, right 1. Bend 2 only ties best, so best stays 2. Sends up 2.',
            ...post({ '5': '↑1', '3': '↑2', '6': '↑1', '4': '↑2' }, '4'),
            board: [
              { label: 'bend', value: '0 + 1 + 1 = 2' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Node 2: left 2, right 2. Bend 5 beats 2: best = 5. Sends up 3.',
            ...post({ '5': '↑1', '3': '↑2', '6': '↑1', '4': '↑2', '2': '↑3' }, '2'),
            edges: PATH,
            board: [
              { label: 'bend', value: '2 + 2 + 1 = 5' },
              { label: 'best', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'Node 1: left 3, right 0. Bend 4 is smaller than 5: best stays 5.',
            ...post({ '5': '↑1', '3': '↑2', '6': '↑1', '4': '↑2', '2': '↑3', '1': '↑4' }, '1'),
            board: [
              { label: 'bend', value: '3 + 0 + 1 = 4' },
              { label: 'best', value: '5', tone: 'pink' },
            ],
            say: { text: 'bending at the top is not the longest here', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Five nodes, so the diameter is 4',
      tone: 'pink',
      body: [
        'The best bend holds 5 nodes: 5, 3, 2, 4, 6. Between 5 nodes there are [[pink|4]] branches, so the code returns best − 1 = 4.',
      ],
      note: 'getDiameter([1, 2, null, 3, 4, 5, null, null, 6]) → 4.',
      scene: {
        ...tree,
        headline: '5 – 3 – 2 – 4 – 6',
        frames: [
          {
            hint: 'Five pink nodes, four pink branches, bending at node 2. Node 1 is off to the side.',
            nodes: { '5': 'done', '3': 'done', '2': 'done', '4': 'done', '6': 'done', '1': 'dim' },
            tones: { '5': 'pink', '3': 'pink', '2': 'pink', '4': 'pink', '6': 'pink' },
            edges: PATH,
            board: [
              { label: 'best', value: '5 nodes' },
              { label: 'diameter', value: '5 − 1 = 4', tone: 'pink' },
            ],
            say: { text: 'longest string: 4 branches', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'tiny',
      label: 'Tiny trees',
      title: 'Why the empty-tree check?',
      tone: 'yellow',
      body: [
        'One node alone: its bend is 0 + 0 + 1 = 1 node, and 1 − 1 = 0. Right.',
        'An empty tree has no node to bend at, so best would stay 0, and best − 1 would say [[red|−1]]. That is why the code returns 0 for an empty tree before walking at all.',
      ],
      note: 'Counting branches never needs this check: an empty tree already gives 0.',
      scene: {
        kind: 'cards',
        headline: 'The two smallest trees',
        cards: [
          {
            title: 'One node',
            lines: ['bend = 0 + 0 + 1 = 1', 'best − 1 = 0'],
            value: '0',
            tone: 'green',
            icon: 'tree',
          },
          {
            title: 'Empty tree',
            lines: ['no bend at all: best = 0', 'so return 0 straight away'],
            value: '0, not −1',
            tone: 'yellow',
            icon: 'box',
          },
        ],
        footer: 'Both have diameter 0.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'One post-order function, nodes, returns how many nodes are on the longest way down. On the way it checks whether the bend here holds more nodes than best.',
      ],
      note: 'best counts nodes, so the last line turns it into branches.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc getDiameter(root *TreeNode) int {\n\tbest := 0\n\tvar nodes func(*TreeNode) int\n\tnodes = func(node *TreeNode) int {\n\t\tif node == nil {\n\t\t\treturn 0\n\t\t}\n\t\tleft, right := nodes(node.Left), nodes(node.Right)\n\t\tif left+right+1 > best {\n\t\t\tbest = left + right + 1\n\t\t}\n\t\tif left > right {\n\t\t\treturn left + 1\n\t\t}\n\t\treturn right + 1\n\t}\n\tif root == nil {\n\t\treturn 0\n\t}\n\tnodes(root)\n\treturn best - 1\n}\n',
        notes: [
          {
            match: 'best := 0',
            note: 'most nodes on a bend so far',
            tone: 'pink',
            role: 'setup',
            why: 'This way counts nodes, not branches, so best is one more than the answer.',
          },
          {
            match: 'var nodes func(*TreeNode) int',
            note: 'name the height counter',
            tone: 'green',
            role: 'setup',
            why: 'Declaring nodes first lets the closure call itself.',
          },
          {
            match: 'nodes = func(node *TreeNode) int {',
            note: 'nodes on the longest way down',
            tone: 'green',
            role: 'recurse',
            why: 'A closure can update best directly while it returns heights.',
          },
          {
            match: 'if node == nil {',
            note: 'empty child?',
            tone: 'yellow',
            role: 'guard',
            why: 'Counting nodes, an empty spot brings 0 nodes to a bend.',
          },
          {
            match: 'return 0',
            note: 'empty child: 0 nodes',
            tone: 'yellow',
            role: 'result',
            why: 'So a leaf’s bend is 0 + 0 + 1 = 1 node.',
          },
          {
            match: 'left, right := nodes(node.Left), nodes(node.Right)',
            note: 'children first (post-order)',
            tone: 'green',
            role: 'recurse',
            why: 'Both heights must be known before this node can measure its bend.',
          },
          {
            match: 'if left+right+1 > best {',
            note: 'bend here: L + R + 1 (2 + 2 + 1 = 5)',
            tone: 'purple',
            role: 'compare',
            why: 'The +1 counts the bend node itself; node 2’s bend holds 5 nodes, the most anywhere.',
          },
          {
            match: 'best = left + right + 1',
            note: 'a new longest bend',
            tone: 'pink',
            role: 'update',
            why: 'Best grows 1 → 2 → 5; a tie, like node 4’s 2, does not change it.',
          },
          {
            match: 'if left > right {',
            note: 'which side is taller?',
            tone: 'orange',
            role: 'compare',
            why: 'A string going on up to the parent can only bring one side.',
          },
          {
            match: 'return left + 1',
            note: 'send up 1 + the taller side',
            tone: 'orange',
            role: 'result',
            why: 'Node 1 receives 3 from node 2 this way.',
          },
          {
            match: 'return right + 1',
            note: 'or 1 + the right side',
            tone: 'orange',
            role: 'result',
            why: 'On a tie either side works; the right one is used.',
          },
          {
            match: 'if root == nil {',
            note: 'empty tree: 0, not −1',
            tone: 'red',
            role: 'guard',
            why: 'With no node to bend at, best would stay 0 and best − 1 would wrongly say −1.',
          },
          {
            match: 'return 0',
            note: 'no string at all',
            tone: 'red',
            role: 'result',
            why: 'This check is the extra cost of counting nodes instead of branches.',
          },
          {
            match: 'nodes(root)',
            note: 'walk the whole tree once',
            tone: 'green',
            role: 'recurse',
            why: 'The height it returns is not needed; the walk is run for the best it leaves behind.',
          },
          {
            match: 'return best - 1',
            note: 'nodes → branches: 5 − 1 = 4',
            tone: 'pink',
            role: 'result',
            why: 'Like fence posts and rails: 5 nodes on a string have 4 branches between them.',
          },
        ],
        cost: {
          time: 'every node visited once → O(n)',
          space: 'recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
