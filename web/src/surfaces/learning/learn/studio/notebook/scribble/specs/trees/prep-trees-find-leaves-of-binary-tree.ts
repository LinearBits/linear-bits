import type { GraphFrame, GraphScene, ScribbleSpec, SpecBoardChip } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5] → [[4, 5, 3], [2], [1]].
 * (1 on top; 2 left, 3 right; 4 and 5 under 2.)
 * Instrumented catalog solution (post-order, empty child = -1):
 *   node 4: h 0  res [[4]]
 *   node 5: h 0  res [[4 5]]
 *   node 2: h 1  res [[4 5] [2]]        (h == len(res) → new list)
 *   node 3: h 0  res [[4 5 3] [2]]
 *   node 1: h 2  res [[4 5 3] [2] [1]]
 *   findLeaves = [[4, 5, 3], [2], [1]].
 * Round-by-round plucking (step 2) gives the same groups: {4, 5, 3}, then {2}, then {1}.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 28, y: 42 },
    { id: '3', x: 72, y: 42 },
    { id: '4', x: 14, y: 82 },
    { id: '5', x: 42, y: 82 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
  ],
};

const ROUND_TONE = ['green', 'orange', 'purple'] as const;
const HEIGHT: Record<string, number> = { '4': 0, '5': 0, '2': 1, '3': 0, '1': 2 };

/** Placed nodes coloured by their list (h0 green, h1 orange, h2 purple) with an h tag; current node ringed. */
function placed(ids: string[], now: string | null): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  for (const id of ids) {
    const h = HEIGHT[id] ?? 0;
    nodes[id] = id === now ? 'current' : 'done';
    tones[id] = ROUND_TONE[h] ?? 'green';
    tags[id] = `h${h}`;
  }
  if (now && !ids.includes(now)) nodes[now] = 'current';
  return { nodes, tones, tags };
}

function lists(res: string[]): SpecBoardChip[] {
  if (res.length === 0) return [{ label: 'res', value: '[ ]' }];
  return res.map((value, h) => ({ label: `res[${h}]`, value, tone: ROUND_TONE[h] ?? 'green' }));
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-find-leaves-of-binary-tree',
  title: 'How Find Leaves works',
  kicker: 'Pluck every leaf, again and again, until the tree is gone: who falls when?',
  steps: [
    {
      id: 'story',
      label: 'Pluck the leaves',
      title: 'Pluck the leaves, round after round',
      tone: 'teal',
      body: [
        'A little tree has 5 nodes. A **leaf** is a node with no children hanging under it.',
        'Each round, pluck [[green|every leaf]] at once and drop them in that round’s basket. New leaves appear, so repeat until the tree is empty. What is in each basket?',
      ],
      note: 'Inside one basket the order doesn’t matter. An empty tree gives no baskets: [].',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, 4, 5]',
        props: [
          { icon: 'tree', label: 'Little tree', sub: '5 nodes', tone: 'teal', badge: '5' },
          { icon: 'calendar', label: 'Round by round', sub: 'pluck all leaves', tone: 'orange' },
          { icon: 'box', label: 'Baskets', sub: 'one per round', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Plucking a leaf can turn its parent into a new leaf.',
      },
    },
    {
      id: 'rounds',
      label: 'Watch it happen',
      title: 'Three rounds of plucking',
      tone: 'green',
      body: [
        'Round 1: 4, 5 and 3 have no children, so they go. Now 2 has nothing under it: it is a leaf in [[orange|round 2]]. Then 1 is all alone for [[purple|round 3]].',
      ],
      note: 'Node 3 is a leaf from the start, even though it hangs higher than 4 and 5.',
      scene: {
        ...tree,
        headline: 'Pluck every leaf, then look again',
        frames: [
          {
            hint: 'Start: the whole tree. Which nodes have nothing under them?',
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '3': 'visited',
              '4': 'visited',
              '5': 'visited',
            },
            board: [{ label: 'baskets', value: 'none yet' }],
          },
          {
            hint: 'Round 1: 4, 5 and 3 are leaves. Pluck all three.',
            nodes: {
              '4': 'current',
              '5': 'current',
              '3': 'current',
              '1': 'visited',
              '2': 'visited',
            },
            tones: { '4': 'green', '5': 'green', '3': 'green' },
            board: [{ label: 'round 1', value: '4, 5, 3', tone: 'green' }],
          },
          {
            hint: 'Round 2: with 4 and 5 gone, 2 is a leaf now. Pluck it.',
            hide: ['4', '5', '3'],
            nodes: { '2': 'current', '1': 'visited' },
            tones: { '2': 'orange' },
            board: [
              { label: 'round 1', value: '4, 5, 3', tone: 'green' },
              { label: 'round 2', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'Round 3: only 1 is left, and it is a leaf. Pluck it: the tree is empty.',
            hide: ['4', '5', '3', '2'],
            nodes: { '1': 'current' },
            tones: { '1': 'purple' },
            board: [
              { label: 'round 1', value: '4, 5, 3', tone: 'green' },
              { label: 'round 2', value: '2', tone: 'orange' },
              { label: 'round 3', value: '1', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'slow',
      label: 'Really pluck?',
      title: 'Search the whole tree every round?',
      tone: 'pink',
      body: [
        'Doing it for real means: walk the tree to find the leaves, cut them off, walk it again…',
        'On a tree shaped like a long chain, only **one** node goes per round. That is n rounds, and each walk looks at what is left: about n × n / 2 looks.',
      ],
      note: 'Could each node know its round number without any plucking at all?',
      scene: {
        kind: 'growth',
        headline: 'A chain of n nodes, plucked for real',
        rows: [
          { left: 'chain of 5', right: '5 rounds, 15 looks' },
          { left: 'chain of 1,000', right: '500,500 looks' },
          { left: 'chain of 100k', right: '5 billion looks' },
        ],
        mood: 'worried',
        footer: 'The same top nodes get looked at again in every round.',
      },
    },
    {
      id: 'height',
      label: 'Round = height',
      title: 'A node’s round is its height + 1',
      tone: 'purple',
      body: [
        'A node can only fall once **everything** under it has fallen. So it waits for its tallest branch.',
        'Call a leaf’s **height** 0, and a parent’s height 1 + its taller child’s height. Then a node falls in round h + 1: height 0 in round 1, height 1 in round 2… The answer list is just res[h].',
      ],
      note: 'Height = how many steps down to the farthest leaf below you.',
      scene: {
        ...tree,
        headline: 'Tags = height (steps to the farthest leaf)',
        frames: [
          {
            hint: '4, 5, 3: height 0. 2: height 1. 1: its taller child 2 has height 1, so 1 + 1 = 2.',
            ...placed(['4', '5', '3', '2', '1'], null),
            board: [
              { label: 'h0', value: 'round 1', tone: 'green' },
              { label: 'h1', value: 'round 2', tone: 'orange' },
              { label: 'h2', value: 'round 3', tone: 'purple' },
            ],
            say: { text: 'same colour = same round as the plucking', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Children first',
      title: 'Work out heights bottom-up',
      tone: 'orange',
      body: [
        'Visit **left, right, then me** (post-order), so both children’s heights are ready. An empty child says -1, so a leaf gets -1 + 1 = 0.',
        'Drop each node into res[h]. If h equals the number of lists so far, that list doesn’t exist yet: **start a new one**.',
      ],
      note: 'Node 3 lands in res[0] after 2 is already in res[1]: lists grow in any order.',
      scene: {
        ...tree,
        headline: 'Tags = height; board = res',
        frames: [
          {
            hint: 'Start at 1. Children first, so go down the left side all the way to 4.',
            nodes: { '1': 'visited', '2': 'visited', '4': 'current' },
            board: lists([]),
          },
          {
            hint: '4: both children empty (-1), so h = 0. res has no lists: start res[0] = [4].',
            ...placed(['4'], '4'),
            board: lists(['4']),
          },
          {
            hint: '5: h = 0 too. res[0] already exists: add 5 to it.',
            ...placed(['4', '5'], '5'),
            board: lists(['4, 5']),
          },
          {
            hint: '2 hears 0 and 0: h = 0 + 1 = 1. res has 1 list, so start res[1] = [2].',
            ...placed(['4', '5', '2'], '2'),
            board: lists(['4, 5', '2']),
          },
          {
            hint: '3: no children, h = 0. Add it to res[0]: [4, 5, 3].',
            ...placed(['4', '5', '2', '3'], '3'),
            board: lists(['4, 5, 3', '2']),
          },
          {
            hint: '1 hears 1 (from 2) and 0 (from 3). Taller is 1, so h = 2. Start res[2] = [1].',
            ...placed(['4', '5', '2', '3', '1'], '1'),
            board: lists(['4, 5, 3', '2', '1']),
            say: { text: 'each node visited once, no plucking needed', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three baskets: [4, 5, 3], [2], [1]',
      tone: 'pink',
      body: [
        'res[h] is exactly the basket for round h + 1: [[green|4, 5, 3]] first, then [[orange|2]], then [[purple|1]].',
        'Same groups the real plucking gave, but found in one walk.',
      ],
      note: 'findLeaves([1, 2, 3, 4, 5]) → [ [4, 5, 3], [2], [1] ].',
      scene: {
        kind: 'array',
        headline: 'res, one row per height',
        showIndex: false,
        rows: [
          { label: 'res[0]', values: [4, 5, 3] },
          { label: 'res[1]', values: [2] },
          { label: 'res[2]', values: [1] },
        ],
        frames: [
          {
            hint: 'Height 0 falls first, then height 1, then height 2.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
              { row: 2, from: 0, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'round 1', value: '4, 5, 3', tone: 'green' },
              { label: 'round 2', value: '2', tone: 'orange' },
              { label: 'round 3', value: '1', tone: 'purple' },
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
        'One post-order dfs returns each node’s height and drops the node into res[h] on the way back up.',
      ],
      note: 'A node of height h always comes after a child of height h − 1, so res never skips a list.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc findLeaves(root *TreeNode) [][]int {\n\tres := [][]int{}\n\tvar dfs func(node *TreeNode) int\n\tdfs = func(node *TreeNode) int {\n\t\tif node == nil {\n\t\t\treturn -1\n\t\t}\n\t\th := dfs(node.Left)\n\t\tif r := dfs(node.Right); r > h {\n\t\t\th = r\n\t\t}\n\t\th++\n\t\tif h == len(res) {\n\t\t\tres = append(res, []int{})\n\t\t}\n\t\tres[h] = append(res[h], node.Val)\n\t\treturn h\n\t}\n\tdfs(root)\n\treturn res\n}\n',
        notes: [
          {
            match: 'res := [][]int{}',
            note: 'the baskets: res[h] = round h + 1',
            tone: 'pink',
            role: 'setup',
            why: "A node's height says which round it falls in, so baskets are indexed by height.",
          },
          {
            match: 'var dfs func(node *TreeNode) int',
            note: 'name the walker first',
            tone: 'orange',
            role: 'setup',
            why: 'Go needs the name declared before the walker can call itself.',
          },
          {
            match: 'dfs = func(node *TreeNode) int {',
            note: "returns this node's height",
            tone: 'orange',
            role: 'recurse',
            why: 'One walk works out every height instead of re-searching the tree each round.',
          },
          {
            match: 'if node == nil {',
            note: 'no child here?',
            tone: 'yellow',
            role: 'guard',
            why: 'Empty children need a height that makes a leaf come out as 0.',
          },
          {
            match: 'return -1',
            note: 'empty child: -1, so a leaf gets 0',
            tone: 'yellow',
            role: 'result',
            why: 'With -1 for nothing, a leaf is -1 + 1 = 0 and lands in basket 0, round 1.',
          },
          {
            match: 'h := dfs(node.Left)',
            note: 'children first (post-order)',
            tone: 'orange',
            role: 'recurse',
            why: "A node falls only after everything under it, so both children's heights come first.",
          },
          {
            match: 'if r := dfs(node.Right); r > h {',
            note: 'keep the taller child',
            tone: 'orange',
            role: 'compare',
            why: 'The node waits for its tallest branch: 2 waits for 4 and 5, both height 0.',
          },
          {
            match: 'h = r',
            note: 'the right side is taller',
            tone: 'orange',
            role: 'update',
            why: "h now holds the taller child's height.",
          },
          {
            match: 'h++',
            note: 'my height = taller child + 1',
            tone: 'purple',
            role: 'update',
            why: 'One step above the taller child: 2 gets 1, 1 gets 2.',
          },
          {
            match: 'if h == len(res) {',
            note: 'first node this tall: new list',
            tone: 'green',
            role: 'compare',
            why: 'Heights grow one at a time in post-order, so a missing basket is always the next one.',
          },
          {
            match: 'res = append(res, []int{})',
            note: 'add an empty basket',
            tone: 'green',
            role: 'push',
            why: 'Node 2 is the first of height 1, so basket 1 is made for it.',
          },
          {
            match: 'res[h] = append(res[h], node.Val)',
            note: 'drop me in basket h',
            tone: 'pink',
            role: 'store',
            why: 'Post-order meets 4, 5, then 3, so basket 0 reads 4, 5, 3.',
          },
          {
            match: 'return h',
            note: 'tell my parent my height',
            tone: 'purple',
            role: 'result',
            why: 'The parent needs this to work out its own round.',
          },
          {
            match: 'dfs(root)',
            note: 'walk the whole tree',
            tone: 'orange',
            role: 'recurse',
            why: "Only the baskets matter; the top's height, 2, is not needed.",
          },
          {
            match: 'return res',
            note: '[4 5 3] [2] [1]',
            tone: 'pink',
            role: 'result',
            why: 'The baskets in order are exactly the plucking rounds.',
          },
        ],
        cost: {
          time: 'every node visited once → O(n)',
          space: 'res holds n values; recursion O(h)',
        },
      },
    },
  ],
};

export default spec;
