import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, null, 3, 4, 5, null, null, 6] → 4 (the path 5 – 3 – 2 – 4 – 6).
 * (1 on top with only a left child 2; 3 and 4 under 2; 5 is 3's left child; 6 is 4's right child.)
 * Instrumented catalog solution, post-order (empty child = height 0):
 *   5: l 0, r 0  bend 0             returns 1
 *   3: l 1, r 0  bend 1 > 0 → best 1  returns 2
 *   6: l 0, r 0  bend 0             returns 1
 *   4: l 0, r 1  bend 1 (not > 1)    returns 2
 *   2: l 2, r 2  bend 4 > 1 → best 4  returns 3
 *   1: l 3, r 0  bend 3 (not > 4)    returns 4
 *   get_diameter = 4. The longest path skips the root: bending at 1 gives only 3.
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

/** Finished nodes green with the height they sent up; the current node orange. */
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
  title: 'How Tree Diameter works',
  kicker: 'Stretch a string along the branches: how long can it get?',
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
      note: 'We count branches (edges), not nodes. One node alone, or an empty tree, has diameter 0.',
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
        footer: 'The string may never use a branch twice.',
      },
    },
    {
      id: 'every-pair',
      label: 'Try every pair?',
      title: 'Measure every pair of nodes?',
      tone: 'pink',
      body: [
        'Every string has two end nodes. We could try all pairs and measure each one.',
        'That is about n × n / 2 pairs, and each one takes a walk to measure. Far too slow on a big tree.',
      ],
      note: 'We want one trip through the tree that does all the measuring as it goes.',
      scene: {
        kind: 'growth',
        headline: 'Pairs of end nodes to measure',
        rows: [
          { left: '6 nodes', right: '15 pairs' },
          { left: '1,000 nodes', right: '499,500 pairs' },
          { left: '100,000 nodes', right: '5 billion pairs' },
        ],
        mood: 'worried',
        footer: 'And every pair still has to be walked to be measured.',
      },
    },
    {
      id: 'through-top',
      label: 'Through the top?',
      title: 'Does the longest string touch the top?',
      tone: 'orange',
      body: [
        'Tempting: the longest string must pass the top node 1. From 1, the deepest way down is 1 – 2 – 3 – 5: **3** branches. Node 1 has no right side to add.',
        'But the string 5 – 3 – 2 – 4 – 6 is [[green|4]] branches long, and it never touches node 1. It **bends** at node 2.',
      ],
      note: 'The longest string can bend at any node, so every node must be checked as the bend.',
      scene: {
        kind: 'cards',
        headline: 'Where does the longest string bend?',
        cards: [
          {
            title: 'Bend at the top',
            lines: ['left side: 3 down', 'right side: empty', '3 + 0'],
            value: '3',
            tone: 'red',
            icon: 'mountain',
          },
          {
            title: 'Bend at any node',
            lines: ['try every node as the bend', 'at node 2: 2 + 2', 'keep the best'],
            value: '4',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
        footer: 'Each string has one highest node: the node where it bends.',
      },
    },
    {
      id: 'idea',
      label: 'Bend = L + R',
      title: 'Each node asks its two children',
      tone: 'purple',
      body: [
        'Each child reports its **height**: how many nodes on the longest way down from it. An empty child reports 0. That is also how many branches I can go down that side.',
        'So a string bending at me is [[purple|L + R]] branches. And I report 1 + the taller side to my own parent.',
      ],
      note: 'Two numbers per node: the bend (maybe the answer) and the height (for the parent).',
      scene: {
        ...tree,
        headline: 'Node 2 hears 2 and 2',
        frames: [
          {
            hint: 'Node 3 reports height 2 (3, 5). Node 4 reports height 2 (4, 6).',
            nodes: { '2': 'current', '3': 'done', '4': 'done', '5': 'done', '6': 'done' },
            tones: { '2': 'orange', '3': 'green', '4': 'green' },
            tags: { '3': '↑2', '4': '↑2' },
          },
          {
            hint: 'Bend at 2: 2 branches down the left + 2 down the right = 4.',
            nodes: { '2': 'current', '3': 'done', '4': 'done', '5': 'done', '6': 'done' },
            tones: { '2': 'orange', '3': 'pink', '4': 'pink', '5': 'pink', '6': 'pink' },
            tags: { '3': '↑2', '4': '↑2', '2': '2+2' },
            edges: PATH,
            board: [{ label: 'bend at 2', value: '2 + 2 = 4', tone: 'pink' }],
          },
          {
            hint: 'Report to node 1: 1 + the taller side = 1 + 2 = 3.',
            nodes: {
              '2': 'current',
              '3': 'done',
              '4': 'done',
              '5': 'done',
              '6': 'done',
              '1': 'frontier',
            },
            tones: { '2': 'orange', '3': 'green', '4': 'green' },
            tags: { '3': '↑2', '4': '↑2', '2': '↑3' },
            edges: [{ from: '1', to: '2', tone: 'orange', style: 'bold' }],
            board: [{ label: 'report up', value: '1 + 2 = 3', tone: 'orange' }],
            say: { text: 'bend → maybe the answer; height → for the parent', tone: 'purple' },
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
        'Visit **left, right, then me** (post-order), so both heights are ready. The tag on a finished node is the height it sent up.',
        'The board keeps [[pink|best]], the longest bend seen so far.',
      ],
      note: 'best only changes when a bend is strictly longer: node 4’s bend of 1 ties and is skipped.',
      scene: {
        ...tree,
        headline: 'Tags = height sent up to the parent',
        frames: [
          {
            hint: 'Start: best = 0. Go down the left sides first, to node 5.',
            nodes: { '1': 'visited', '2': 'visited', '3': 'visited', '5': 'current' },
            tones: { '5': 'orange' },
            board: [{ label: 'best', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Node 5: both sides empty, bend 0 + 0 = 0. Not longer than 0. Sends up 1.',
            ...post({ '5': '↑1' }, '5'),
            board: [
              { label: 'bend', value: '0 + 0 = 0' },
              { label: 'best', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Node 3: left 1, right 0. Bend 1 beats 0: best = 1. Sends up 1 + 1 = 2.',
            ...post({ '5': '↑1', '3': '↑2' }, '3'),
            board: [
              { label: 'bend', value: '1 + 0 = 1' },
              { label: 'best', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Node 6: a leaf. Bend 0. Sends up 1.',
            ...post({ '5': '↑1', '3': '↑2', '6': '↑1' }, '6'),
            board: [
              { label: 'bend', value: '0 + 0 = 0' },
              { label: 'best', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Node 4: left 0, right 1. Bend 1 only ties best, so best stays 1. Sends up 2.',
            ...post({ '5': '↑1', '3': '↑2', '6': '↑1', '4': '↑2' }, '4'),
            board: [
              { label: 'bend', value: '0 + 1 = 1' },
              { label: 'best', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Node 2: left 2, right 2. Bend 4 beats 1: best = 4. Sends up 3.',
            ...post({ '5': '↑1', '3': '↑2', '6': '↑1', '4': '↑2', '2': '↑3' }, '2'),
            edges: PATH,
            board: [
              { label: 'bend', value: '2 + 2 = 4' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Node 1: left 3, right 0. Bend 3 is shorter than 4: best stays 4.',
            ...post({ '5': '↑1', '3': '↑2', '6': '↑1', '4': '↑2', '2': '↑3', '1': '↑4' }, '1'),
            board: [
              { label: 'bend', value: '3 + 0 = 3' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
            say: { text: 'bending at the top is not the longest here', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The diameter is 4',
      tone: 'pink',
      body: [
        'The longest string runs 5 – 3 – 2 – 4 – 6: [[pink|4]] branches, bending at node 2.',
        'The top node 1 is not on it at all. That is why every node gets its turn as the bend.',
      ],
      note: 'getDiameter([1, 2, null, 3, 4, 5, null, null, 6]) → 4.',
      scene: {
        ...tree,
        headline: '5 – 3 – 2 – 4 – 6',
        frames: [
          {
            hint: 'Four pink branches, bending at node 2. Node 1 sits off to the side.',
            nodes: { '5': 'done', '3': 'done', '2': 'done', '4': 'done', '6': 'done', '1': 'dim' },
            tones: { '5': 'pink', '3': 'pink', '2': 'pink', '4': 'pink', '6': 'pink' },
            edges: PATH,
            board: [
              { label: 'diameter', value: '4', tone: 'pink' },
              { label: 'via the top', value: '3', tone: 'red' },
            ],
            say: { text: 'longest string: 4 branches', tone: 'pink' },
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
        'One post-order height function. Each call returns its height, and on the way it checks whether bending here beats best.',
      ],
      note: 'The answer is best, not the height of the root: here the root’s height is 4 but best is the bend at 2.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc getDiameter(root *TreeNode) int {\n\tbest := 0\n\tvar height func(*TreeNode) int\n\theight = func(node *TreeNode) int {\n\t\tif node == nil {\n\t\t\treturn 0\n\t\t}\n\t\tl := height(node.Left)\n\t\tr := height(node.Right)\n\t\tif l+r > best {\n\t\t\tbest = l + r\n\t\t}\n\t\tif l > r {\n\t\t\treturn l + 1\n\t\t}\n\t\treturn r + 1\n\t}\n\theight(root)\n\treturn best\n}\n',
        notes: [
          {
            match: 'best := 0',
            note: 'longest bend so far',
            tone: 'pink',
            role: 'setup',
            why: 'The longest string may bend anywhere, so the best is kept outside the recursion.',
          },
          {
            match: 'var height func(*TreeNode) int',
            note: 'name the helper first',
            tone: 'green',
            role: 'setup',
            why: 'Go needs the name declared before the helper can call itself.',
          },
          {
            match: 'height = func(node *TreeNode) int {',
            note: 'height, and check the bend here',
            tone: 'green',
            role: 'recurse',
            why: "One walk gives each node's height and tries it as the bend point at the same time.",
          },
          {
            match: 'if node == nil {',
            note: 'no child here?',
            tone: 'yellow',
            role: 'guard',
            why: 'Empty children appear at every leaf and must report something.',
          },
          {
            match: 'return 0',
            note: 'empty child: height 0',
            tone: 'yellow',
            role: 'result',
            why: 'No nodes means no branches to go down that side.',
          },
          {
            match: 'l := height(node.Left)',
            note: 'children first (post-order)',
            tone: 'green',
            role: 'recurse',
            why: "A bend at this node needs both children's heights first.",
          },
          {
            match: 'r := height(node.Right)',
            note: 'then the right side',
            tone: 'green',
            role: 'recurse',
            why: 'At node 2 the left says 2 and the right says 2.',
          },
          {
            match: 'if l+r > best {',
            note: 'bend here: L + R branches (2 + 2 = 4)',
            tone: 'purple',
            role: 'compare',
            why: 'A string bending here goes down l branches one way and r the other.',
          },
          {
            match: 'best = l + r',
            note: 'new longest string',
            tone: 'pink',
            role: 'update',
            why: "Node 2's bend of 4 beats node 3's 1; node 1's 3 does not beat it later.",
          },
          {
            match: 'if l > r {',
            note: 'which side is taller?',
            tone: 'orange',
            role: 'compare',
            why: 'A string going on to the parent can use only one side, the longer one.',
          },
          {
            match: 'return l + 1',
            note: 'send up 1 + the taller side',
            tone: 'orange',
            role: 'result',
            why: 'Node 1 hears 3 and 0 and sends up 4.',
          },
          {
            match: 'return r + 1',
            note: 'right taller, or a tie',
            tone: 'orange',
            role: 'result',
            why: 'Node 2 hears 2 and 2, a tie, and sends up 3.',
          },
          {
            match: 'height(root)',
            note: 'walk the whole tree',
            tone: 'green',
            role: 'recurse',
            why: "Only best matters; the top's height is thrown away.",
          },
          {
            match: 'return best',
            note: 'the longest bend anywhere: 4',
            tone: 'pink',
            role: 'result',
            why: 'The answer bends at node 2 and never touches the top node 1.',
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
