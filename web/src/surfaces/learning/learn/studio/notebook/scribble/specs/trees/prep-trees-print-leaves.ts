import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, null, 5, 6, null, 7] → [7, 5, 6].
 * (1 on top; 2 and 3 under it; 4 is 2's only (left) child; 5 and 6 under 3;
 *  7 is 4's only (right) child.)
 * Instrumented catalog solution (left before right):
 *   visit 1 inner · visit 2 inner · visit 4 inner · 4.left nil
 *   visit 7 leaf → out [7] · 2.right nil
 *   visit 3 inner · visit 5 leaf → out [7 5] · visit 6 leaf → out [7 5 6]
 * Floor-by-floor (for the cards): floor 2 = 4, 5, 6 → leaves 5, 6; floor 3 = 7 → 5, 6, 7.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 28, y: 34 },
    { id: '3', x: 72, y: 34 },
    { id: '4', x: 16, y: 62 },
    { id: '5', x: 60, y: 62 },
    { id: '6', x: 86, y: 62 },
    { id: '7', x: 28, y: 90 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '3', to: '5' },
    { from: '3', to: '6' },
    { from: '4', to: '7' },
  ],
};

const PARENT: Record<string, string> = {
  '2': '1',
  '3': '1',
  '4': '2',
  '5': '3',
  '6': '3',
  '7': '4',
};

/** Branches passed through yellow, picked fruit green, the node in hand orange. */
function pick(
  passed: string[],
  picked: string[],
  now: string | null,
  leaf = false,
): Pick<GraphFrame, 'nodes' | 'tones' | 'edges'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of passed) {
    nodes[id] = 'visited';
    tones[id] = 'yellow';
  }
  for (const id of picked) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  const edges: NonNullable<GraphFrame['edges']> = [];
  if (now) {
    nodes[now] = 'current';
    tones[now] = leaf ? 'green' : 'orange';
    const parent = PARENT[now];
    if (parent) edges.push({ from: parent, to: now, tone: 'orange' });
  }
  return { nodes, tones, edges };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-print-leaves',
  title: 'How Print Leaves works',
  kicker: 'Pick the fruit at every branch tip, sweeping the tree from left to right',
  steps: [
    {
      id: 'story',
      label: 'Fruit at the tips',
      title: 'Pick only the fruit at the tips',
      tone: 'teal',
      body: [
        'Seven numbered knots sit on a tree. Fruit only grows at a **tip**: a knot with no branch going on, to the left or to the right.',
        'Pick every tip and drop its number in the basket, sweeping the tree from [[teal|left to right]].',
      ],
      note: 'A tip is called a leaf. An empty tree has no leaves: the answer is [].',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, 4, -, 5, 6, -, 7]',
        props: [
          { icon: 'tree', label: 'Fruit tree', sub: '7 knots', tone: 'teal', badge: '7' },
          { icon: 'person', label: 'Picker', sub: 'left to right', tone: 'orange' },
          { icon: 'backpack', label: 'Basket', sub: 'tip numbers', tone: 'green' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'climbs', tone: 'faint' },
          { from: 1, to: 2, label: 'drops in', tone: 'faint', dashed: true },
        ],
        footer: 'Inner knots carry branches, not fruit: skip them.',
      },
    },
    {
      id: 'tips',
      label: 'Spot the tips',
      title: 'A tip has no left and no right',
      tone: 'blue',
      body: [
        'Knots 5, 6 and 7 have no branches below them: they are the [[green|leaves]].',
        'Knot 4 is the tricky one. It has no left branch, but it still has a right branch down to 7, so it is **not** a leaf. Same for 2: it holds 4.',
      ],
      note: 'The test is “left is nil AND right is nil”. One missing side is not enough.',
      scene: {
        ...tree,
        headline: 'Green = leaf, red = only one branch',
        frames: [
          {
            hint: 'Leaves: 5, 6, 7. Knots 2 and 4 each still hold one branch.',
            nodes: { '5': 'done', '6': 'done', '7': 'done', '2': 'current', '4': 'current' },
            tones: { '5': 'green', '6': 'green', '7': 'green', '2': 'red', '4': 'red' },
            tags: { '2': '1 kid', '4': '1 kid' },
          },
        ],
      },
    },
    {
      id: 'which-order',
      label: 'Which left to right?',
      title: 'Floor by floor gets the order wrong',
      tone: 'pink',
      body: [
        'Reading floor by floor finds 5 and 6 on floor 2, then 7 on floor 3: 5, 6, 7. But 7 hangs under the **left** half of the tree.',
        'Sweeping left to right means: everything under the left side comes before everything under the right. That is a deep walk that always tries [[green|left first]]: 7, 5, 6.',
      ],
      note: 'Picture the tips along the tree’s outline, from its left edge round to its right edge.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to sweep',
        cards: [
          {
            title: 'Floor by floor',
            lines: [
              'read floor 2, then floor 3',
              '7 is low, so it comes last',
              'but 7 is on the left',
            ],
            value: '5 6 7',
            tone: 'red',
            icon: 'building',
          },
          {
            title: 'Deep, left first',
            lines: ['finish the left side', 'then the right side', 'tips in left-right order'],
            value: '7 5 6',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'The deep walk needs no queue: recursion keeps the place.',
      },
    },
    {
      id: 'halves',
      label: 'Left half, right half',
      title: 'The left family goes first',
      tone: 'orange',
      body: [
        'Split the tree at the top. Everything under 2 is the [[blue|left family]]; everything under 3 is the [[purple|right family]].',
        'Do the whole left family first, then the right, and do the same inside each family. The tips come out in sweep order.',
      ],
      note: 'This is the same rule at every knot, which is why a short recursive function is enough.',
      scene: {
        ...tree,
        headline: 'Blue = under 2, purple = under 3',
        frames: [
          {
            hint: 'The left family holds tip 7; the right family holds tips 5 and 6.',
            nodes: {
              '2': 'visited',
              '4': 'visited',
              '7': 'done',
              '3': 'visited',
              '5': 'done',
              '6': 'done',
            },
            tones: {
              '2': 'blue',
              '4': 'blue',
              '7': 'blue',
              '3': 'purple',
              '5': 'purple',
              '6': 'purple',
            },
            say: { text: 'left family’s tips first: 7, then 5, 6', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Climb and pick',
      title: 'Visit, check, go left, go right',
      tone: 'green',
      body: [
        'At each knot: nothing there? Go back. A tip? [[green|Pick it]] and go back. Otherwise climb its left branch, then its right branch.',
      ],
      note: 'Yellow = knots passed through. Green = picked. Orange = the knot in hand.',
      scene: {
        ...tree,
        headline: 'The basket fills as tips are found',
        frames: [
          {
            hint: 'Start at the top knot with an empty basket.',
            ...pick([], [], null),
            strip: { label: 'basket', items: [] },
          },
          {
            hint: 'Knot 1 has branches: not a tip. Go left first.',
            ...pick([], [], '1'),
            strip: { label: 'basket', items: [] },
          },
          {
            hint: 'Knot 2 has a branch: not a tip. Go left.',
            ...pick(['1'], [], '2'),
            strip: { label: 'basket', items: [] },
          },
          {
            hint: 'Knot 4: not a tip either. Its left is nil, which returns at once. Go right.',
            ...pick(['1', '2'], [], '4'),
            strip: { label: 'basket', items: [] },
            board: [{ label: '4.Left', value: 'nil → return' }],
          },
          {
            hint: 'Knot 7 has no branches: a tip! Pick 7.',
            ...pick(['1', '2', '4'], [], '7', true),
            strip: { label: 'basket', items: ['7'] },
          },
          {
            hint: 'Back at 2, its right is nil. Back at 1, now go right to 3: not a tip.',
            ...pick(['1', '2', '4'], ['7'], '3'),
            strip: { label: 'basket', items: ['7'] },
            board: [{ label: '2.Right', value: 'nil → return' }],
          },
          {
            hint: '3’s left, knot 5: a tip! Pick 5.',
            ...pick(['1', '2', '4', '3'], ['7'], '5', true),
            strip: { label: 'basket', items: ['7', '5'] },
          },
          {
            hint: '3’s right, knot 6: a tip! Pick 6. Every knot is visited.',
            ...pick(['1', '2', '4', '3'], ['7', '5'], '6', true),
            strip: { label: 'basket', items: ['7', '5', '6'] },
            say: { text: 'three tips, picked in sweep order', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The basket reads 7, 5, 6',
      tone: 'pink',
      body: [
        'The leaves are [[pink|7, 5, 6]]. 7 comes first even though it hangs lowest, because it is in the left family.',
      ],
      note: 'printLeaves([1, 2, 3, 4, null, 5, 6, null, 7]) → [7, 5, 6].',
      scene: {
        kind: 'array',
        headline: 'out, in the order the tips were picked',
        rows: [{ label: 'out', values: [7, 5, 6] }],
        frames: [
          {
            hint: 'Box 0 is from the left family, boxes 1 and 2 from the right family.',
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 1, to: 2, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'knots', value: '7' },
              { label: 'leaves', value: '3' },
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
        'A tiny deep walk. The leaf test comes before the two calls, so a tip is picked and the walk turns back right away.',
      ],
      note: 'Swap the two calls and the basket would read right to left: 6, 5, 7.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc printLeaves(root *TreeNode) []int {\n\tout := []int{}\n\tvar dfs func(*TreeNode)\n\tdfs = func(node *TreeNode) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tif node.Left == nil && node.Right == nil {\n\t\t\tout = append(out, node.Val)\n\t\t\treturn\n\t\t}\n\t\tdfs(node.Left)\n\t\tdfs(node.Right)\n\t}\n\tdfs(root)\n\treturn out\n}\n',
        notes: [
          {
            match: 'out := []int{}',
            note: 'the empty basket',
            tone: 'green',
            role: 'setup',
            why: 'Tips are dropped in here in the order the sweep reaches them.',
          },
          {
            match: 'var dfs func(*TreeNode)',
            note: 'name the walker first',
            tone: 'blue',
            role: 'setup',
            why: 'Go needs the name declared before the walker can call itself.',
          },
          {
            match: 'dfs = func(node *TreeNode) {',
            note: 'sweep from this knot',
            tone: 'blue',
            role: 'recurse',
            why: 'A deep walk finishes the whole left family before the right, giving sweep order.',
          },
          {
            match: 'if node == nil {',
            note: 'no knot here: go back',
            tone: 'yellow',
            role: 'guard',
            why: "Knot 4's missing left branch leads nowhere, and isn't a tip.",
          },
          {
            match: 'return',
            note: 'nothing to pick',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty spot has no fruit.',
          },
          {
            match: 'if node.Left == nil && node.Right == nil {',
            note: 'no left and no right: a tip',
            tone: 'green',
            role: 'compare',
            why: 'Only knots with no branch on either side are tips: 7, 5, 6, but not 4.',
          },
          {
            match: 'out = append(out, node.Val)',
            note: 'pick it',
            tone: 'pink',
            role: 'push',
            why: '7 is picked first because it sits in the left family.',
          },
          {
            match: 'return',
            note: 'nothing below a tip',
            tone: 'pink',
            role: 'guard',
            why: 'A tip has no branches left to climb.',
          },
          {
            match: 'dfs(node.Left)',
            note: 'left family first…',
            tone: 'blue',
            role: 'recurse',
            why: 'Everything under the left side comes before everything under the right.',
          },
          {
            match: 'dfs(node.Right)',
            note: '…then the right family',
            tone: 'purple',
            role: 'recurse',
            why: 'Knot 4 has only a right branch, which leads to 7.',
          },
          {
            match: 'dfs(root)',
            note: 'sweep the whole tree',
            tone: 'blue',
            role: 'recurse',
            why: 'One walk from the top visits every knot.',
          },
          {
            match: 'return out',
            note: 'the basket: 7, 5, 6',
            tone: 'pink',
            role: 'result',
            why: 'Tips in left-to-right sweep order.',
          },
        ],
        cost: {
          time: 'every knot visited once → O(n)',
          space: 'recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
