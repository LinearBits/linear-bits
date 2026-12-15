import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [3, 1, 4, 3, null, 1, 5] → 4 good nodes.
 *   3 on top; 1 (left) and 4 (right) under it; 3 under the 1 (left);
 *   1 (left) and 5 (right) under the 4.
 * Node ids a–f (values repeat), labelled with their values.
 * Instrumented catalog solution, dfs in visit order:
 *   a 3  maxVal in 3 → good, max 3
 *   b 1  maxVal in 3 → not
 *   d 3  maxVal in 3 → good (3 >= 3), max 3   → d returns 1, b returns 0+1+0 = 1
 *   c 4  maxVal in 3 → good, max 4
 *   e 1  maxVal in 4 → not                      → e returns 0
 *   f 5  maxVal in 4 → good, max 5              → f returns 1, c returns 1+0+1 = 2
 *   a returns 1 + 1 + 2 = 4
 */

const labels = { a: '3', b: '1', c: '4', d: '3', e: '1', f: '5' };

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'a', x: 50, y: 6 },
    { id: 'b', x: 28, y: 44 },
    { id: 'c', x: 72, y: 44 },
    { id: 'd', x: 14, y: 84 },
    { id: 'e', x: 58, y: 84 },
    { id: 'f', x: 86, y: 84 },
  ],
  edges: [
    { from: 'a', to: 'b' },
    { from: 'a', to: 'c' },
    { from: 'b', to: 'd' },
    { from: 'c', to: 'e' },
    { from: 'c', to: 'f' },
  ],
};

/** Good nodes green, not-good red, the one checked now orange (it ends up good or not). */
function check(
  good: string[],
  notGood: string[],
  now: string | null,
  tags: Record<string, string>,
): Pick<GraphFrame, 'nodes' | 'tones' | 'labels' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of good) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  for (const id of notGood) {
    nodes[id] = 'dim';
    tones[id] = 'red';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, labels, tags };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-count-good-nodes-in-binary-tree',
  title: 'How Count Good Nodes works',
  kicker: 'Hikers walk down from the top; who never met anyone taller on the way?',
  steps: [
    {
      id: 'story',
      label: 'Nobody taller above',
      title: 'Count the nodes nobody towers over',
      tone: 'teal',
      body: [
        'A tree of numbers: [[teal|3]] on top, 1 and 4 under it, another 3 under the 1, and 1 and 5 under the 4.',
        'A node is **good** if, on the path from the top down to it, nobody is **bigger** than it. Count the good nodes.',
      ],
      note: 'The top is always good: its path is just itself. Equal is fine: a 3 under a 3 is still good.',
      scene: {
        kind: 'story',
        headline: 'Good = nobody bigger on the way down',
        props: [
          { icon: 'mountain', label: 'Tree', sub: '6 numbers', tone: 'teal', badge: '6' },
          { icon: 'person', label: 'Hiker', sub: 'walks down a path', tone: 'orange' },
          { icon: 'trophy', label: 'Good count', sub: 'none bigger above', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'top down', tone: 'faint' },
          { from: 1, to: 2, label: 'counts', tone: 'faint', dashed: true },
        ],
        footer: 'Answer here: 4 good nodes (3, 3, 4 and 5).',
      },
    },
    {
      id: 'two-ways',
      label: 'Look back up?',
      title: 'Check the whole path every time?',
      tone: 'pink',
      body: [
        'The first idea: for every node, climb back up to the top and look for anything bigger. That re-walks the same paths [[red|again and again]].',
        'Better: walk down once and carry just **one number**: the biggest value seen so far on this path, maxVal.',
      ],
      note: 'A node is good exactly when it is at least as big as maxVal.',
      scene: {
        kind: 'cards',
        headline: 'Climb back up, or carry a note down?',
        cards: [
          {
            title: 'Climb back up',
            lines: ['for each node', 're-read its whole path', 'up to the top'],
            value: 'n × h',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Carry maxVal',
            lines: ['one walk from the top', 'pass the biggest so far', 'good if val ≥ maxVal'],
            value: 'n',
            tone: 'green',
            icon: 'backpack',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'carry',
      label: 'The backpack note',
      title: 'Each path carries its own maxVal',
      tone: 'orange',
      body: [
        'Each node hands maxVal to its children. A good node raises it to its own value first. Tags show the maxVal each node **receives**.',
        'The two sides get their own copies: what happens on the left path never changes the right path’s note.',
      ],
      note: 'In Go, maxVal is a plain int argument, so every call gets its own copy.',
      scene: {
        ...tree,
        headline: 'Tags: the maxVal handed down',
        frames: [
          {
            hint: 'Path 3 → 1 → 3: the 1 receives max 3 (not good); the bottom 3 receives max 3 (good).',
            ...check([], [], null, { a: 'in 3', b: 'in 3', d: 'in 3' }),
            nodes: { a: 'current', b: 'current', d: 'current' },
            tones: { a: 'green', b: 'red', d: 'green' },
            edges: [
              { from: 'a', to: 'b', tone: 'orange', style: 'bold' },
              { from: 'b', to: 'd', tone: 'orange', style: 'bold' },
            ],
          },
          {
            hint: 'Path 3 → 4 → 5: 4 raises the note to 4, so 5 receives max 4. 5 ≥ 4: good.',
            ...check([], [], null, { a: 'in 3', c: 'in 3', f: 'in 4' }),
            nodes: { a: 'current', c: 'current', f: 'current' },
            tones: { a: 'green', c: 'green', f: 'green' },
            edges: [
              { from: 'a', to: 'c', tone: 'orange', style: 'bold' },
              { from: 'c', to: 'f', tone: 'orange', style: 'bold' },
            ],
            say: { text: 'good when val ≥ the maxVal it receives', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'The walk',
      title: 'Walk down, check each node',
      tone: 'blue',
      body: [
        'The walk goes deep, left side first. At each node: is val ≥ maxVal? Then it is [[green|good]] and maxVal becomes val. Otherwise it is [[red|not good]] and maxVal stays.',
      ],
      note: 'The “good” chip counts as we go; the code adds the same 1s up on the way back (next step).',
      scene: {
        ...tree,
        headline: 'Tags: maxVal received → is it good?',
        frames: [
          {
            hint: 'Start: dfs(top, maxVal = 3). The top’s own value is the first maxVal.',
            ...check([], [], 'a', { a: 'in 3' }),
            board: [
              { label: 'maxVal', value: '3' },
              { label: 'good', value: '0' },
            ],
          },
          {
            hint: 'Top 3: 3 ≥ 3, good. maxVal stays 3.',
            ...check(['a'], [], 'a', { a: 'in 3' }),
            tones: { a: 'green' },
            board: [
              { label: 'maxVal', value: '3' },
              { label: 'good', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Left 1: 1 < 3, so 3 towers over it. Not good. It passes maxVal 3 on.',
            ...check(['a'], [], 'b', { a: 'in 3', b: 'in 3' }),
            tones: { a: 'green', b: 'red' },
            edges: [{ from: 'a', to: 'b', tone: 'orange' }],
            board: [
              { label: 'maxVal', value: '3' },
              { label: 'good', value: '1' },
            ],
          },
          {
            hint: 'The bottom 3: 3 ≥ 3, good (a tie is fine). It has no children.',
            ...check(['a', 'd'], ['b'], 'd', { a: 'in 3', b: 'in 3', d: 'in 3' }),
            tones: { a: 'green', b: 'red', d: 'green' },
            edges: [{ from: 'b', to: 'd', tone: 'orange' }],
            board: [
              { label: 'maxVal', value: '3' },
              { label: 'good', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Back up, then right to 4: 4 ≥ 3, good. maxVal becomes 4 for its children.',
            ...check(['a', 'd', 'c'], ['b'], 'c', { a: 'in 3', b: 'in 3', d: 'in 3', c: 'in 3' }),
            tones: { a: 'green', b: 'red', d: 'green', c: 'green' },
            edges: [{ from: 'a', to: 'c', tone: 'orange' }],
            board: [
              { label: 'maxVal', value: '3 → 4', tone: 'orange' },
              { label: 'good', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'Its left 1: 1 < 4. Not good.',
            ...check(['a', 'd', 'c'], ['b'], 'e', {
              a: 'in 3',
              b: 'in 3',
              d: 'in 3',
              c: 'in 3',
              e: 'in 4',
            }),
            tones: { a: 'green', b: 'red', d: 'green', c: 'green', e: 'red' },
            edges: [{ from: 'c', to: 'e', tone: 'orange' }],
            board: [
              { label: 'maxVal', value: '4' },
              { label: 'good', value: '3' },
            ],
          },
          {
            hint: 'Its right 5: 5 ≥ 4, good. maxVal becomes 5, but 5 has no children.',
            ...check(['a', 'd', 'c', 'f'], ['b', 'e'], 'f', {
              a: 'in 3',
              b: 'in 3',
              d: 'in 3',
              c: 'in 3',
              e: 'in 4',
              f: 'in 4',
            }),
            tones: { a: 'green', b: 'red', d: 'green', c: 'green', e: 'red', f: 'green' },
            edges: [{ from: 'c', to: 'f', tone: 'orange' }],
            board: [
              { label: 'maxVal', value: '4 → 5', tone: 'orange' },
              { label: 'good', value: '4', tone: 'green' },
            ],
            say: { text: 'good: 3, 3, 4, 5', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'add-up',
      label: 'Adding on the way up',
      title: 'Each call returns its side’s count',
      tone: 'purple',
      body: [
        'The code doesn’t keep a running chip. Each call returns **its own 1 or 0, plus** what its two children return. A missing child returns 0.',
        'So the counts flow back up the tree and meet at the top: [[purple|1 + 1 + 2 = 4]].',
      ],
      note: 'Tags show what each call returns.',
      scene: {
        ...tree,
        headline: 'Tags: what each dfs call returns',
        frames: [
          {
            hint: 'The leaves first: bottom 3 returns 1, the 1 under 4 returns 0, 5 returns 1.',
            ...check(['d', 'f'], ['e'], null, { d: '1', e: '0', f: '1' }),
          },
          {
            hint: 'Left 1 returns 0 + 1 + 0 = 1. The 4 returns 1 + 0 + 1 = 2.',
            ...check(['d', 'f', 'c'], ['e', 'b'], null, { d: '1', e: '0', f: '1', b: '1', c: '2' }),
            edges: [
              { from: 'b', to: 'd', tone: 'purple', style: 'bold' },
              { from: 'c', to: 'e', tone: 'purple', style: 'bold' },
              { from: 'c', to: 'f', tone: 'purple', style: 'bold' },
            ],
          },
          {
            hint: 'The top returns 1 + 1 + 2 = 4.',
            ...check(['d', 'f', 'c', 'a'], ['e', 'b'], 'a', {
              d: '1',
              e: '0',
              f: '1',
              b: '1',
              c: '2',
              a: '4',
            }),
            tones: { d: 'green', f: 'green', c: 'green', e: 'red', b: 'red', a: 'purple' },
            edges: [
              { from: 'a', to: 'b', tone: 'purple', style: 'bold' },
              { from: 'a', to: 'c', tone: 'purple', style: 'bold' },
            ],
            board: [{ label: 'goodNodes', value: '4', tone: 'purple' }],
            say: { text: '4 good nodes', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'ties',
      label: 'Ties count',
      title: 'Why ≥ and not >',
      tone: 'yellow',
      body: [
        'The bottom-left 3 has another 3 above it. Nobody on its path is **bigger**, so it is good. That is why the check is val [[yellow|≥]] maxVal.',
        'With > instead, that 3 (and even the top, which starts with maxVal = its own value) would wrongly be left out.',
      ],
      note: 'Starting with maxVal = root.Val is safe because the top always passes 3 ≥ 3.',
      scene: {
        kind: 'cards',
        headline: 'The bottom-left 3 under the top 3',
        cards: [
          {
            title: 'val > maxVal',
            lines: ['3 > 3 is false', 'top and tie both missed', 'count: 2'],
            value: 'wrong',
            tone: 'red',
            icon: 'scale',
          },
          {
            title: 'val ≥ maxVal',
            lines: ['3 ≥ 3 is true', 'nobody bigger above', 'count: 4'],
            value: 'right',
            tone: 'green',
            icon: 'scale',
            wins: true,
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
        'dfs carries maxVal down as an argument and sends the count back up as its return value. The top starts with its own value as maxVal.',
      ],
      note: 'Every node is checked once.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc goodNodes(root *TreeNode) int {\n\tvar dfs func(node *TreeNode, maxVal int) int\n\tdfs = func(node *TreeNode, maxVal int) int {\n\t\tif node == nil {\n\t\t\treturn 0\n\t\t}\n\t\tcnt := 0\n\t\tif node.Val >= maxVal {\n\t\t\tcnt = 1\n\t\t\tmaxVal = node.Val\n\t\t}\n\t\treturn cnt + dfs(node.Left, maxVal) + dfs(node.Right, maxVal)\n\t}\n\treturn dfs(root, root.Val)\n}\n',
        notes: [
          {
            match: 'var dfs func(node *TreeNode, maxVal int) int',
            note: 'name the walker first',
            tone: 'blue',
            role: 'setup',
            why: 'Go needs the name declared before the walker can call itself.',
          },
          {
            match: 'dfs = func(node *TreeNode, maxVal int) int {',
            note: 'count good nodes below, given maxVal',
            tone: 'blue',
            role: 'recurse',
            why: "Each path carries its own maxVal as an argument, so the left path never changes the right one's.",
          },
          {
            match: 'if node == nil {',
            note: 'no child here?',
            tone: 'yellow',
            role: 'guard',
            why: 'Missing children (like under the bottom 3) must still answer something.',
          },
          {
            match: 'return 0',
            note: 'missing child: adds 0',
            tone: 'yellow',
            role: 'result',
            why: 'No node means no good nodes to add.',
          },
          {
            match: 'cnt := 0',
            note: 'my own count: 0 or 1',
            tone: 'purple',
            role: 'setup',
            why: 'This node adds 1 only if it turns out good.',
          },
          {
            match: 'if node.Val >= maxVal {',
            note: 'nobody bigger above? (ties ok)',
            tone: 'green',
            role: 'compare',
            why: 'Good means nobody on the path is bigger, so an equal 3 still counts.',
          },
          {
            match: 'cnt = 1',
            note: 'good: count this node',
            tone: 'green',
            role: 'update',
            why: 'This node joins the count: the top 3, the bottom 3, 4 and 5.',
          },
          {
            match: 'maxVal = node.Val',
            note: 'raise the note: 3 → 4 → 5',
            tone: 'orange',
            role: 'update',
            why: 'Children below must now beat this bigger value to be good.',
          },
          {
            match: 'return cnt + dfs(node.Left, maxVal) + dfs(node.Right, maxVal)',
            note: 'own 1/0 + both sides: 1+1+2',
            tone: 'purple',
            role: 'recurse',
            why: 'Counts flow back up: each node adds its own 1 or 0 to what its two sides found.',
          },
          {
            match: 'return dfs(root, root.Val)',
            note: 'the top starts the note',
            tone: 'blue',
            role: 'result',
            why: "Starting maxVal at the top's own value makes the top good; the total, 4, comes back.",
          },
        ],
        cost: {
          time: 'each node checked once → O(n)',
          space: 'one call per level of the path → O(h)',
        },
      },
    },
  ],
};

export default spec;
