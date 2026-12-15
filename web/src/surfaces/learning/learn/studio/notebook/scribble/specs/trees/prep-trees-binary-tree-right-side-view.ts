import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, null, 5, null, 4, 7] → [1, 3, 4, 7].
 * (1 on top; 2 left, 3 right; 5 is 2's right child; 4 is 3's right child; 7 is 5's left child.)
 * Instrumented catalog solution, right child before left:
 *   visit 1 depth 0, len(res) 0 → add  [1]
 *   visit 3 depth 1, len 1 → add       [1 3]
 *   visit 4 depth 2, len 2 → add       [1 3 4]
 *   visit 2 depth 1, len 3 → skip
 *   visit 5 depth 2, len 3 → skip
 *   visit 7 depth 3, len 3 → add       [1 3 4 7]
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 4 },
    { id: '2', x: 28, y: 32 },
    { id: '3', x: 72, y: 32 },
    { id: '5', x: 42, y: 60 },
    { id: '4', x: 88, y: 60 },
    { id: '7', x: 30, y: 88 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '5' },
    { from: '3', to: '4' },
    { from: '5', to: '7' },
  ],
};

const DEPTH = { '1': 'd0', '2': 'd1', '3': 'd1', '5': 'd2', '4': 'd2', '7': 'd3' };

/** Seen-from-the-right nodes pink, skipped ones plain visited, the current one orange. */
function look(
  seen: string[],
  skipped: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of skipped) nodes[id] = 'visited';
  for (const id of seen) {
    nodes[id] = 'done';
    tones[id] = 'pink';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, tags: DEPTH };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-binary-tree-right-side-view',
  title: 'How Right Side View works',
  kicker: 'Stand to the right of a tree of lanterns: on each floor, only one lantern shows',
  steps: [
    {
      id: 'story',
      label: 'Lanterns on a tree',
      title: 'What can you see from the right?',
      tone: 'teal',
      body: [
        'Six lanterns hang on a tree, floor by floor. You stand far off to the [[teal|right]] and look at it.',
        'On each floor you only see the lantern nearest to you, the **rightmost** one. The others hide behind it. List what you see, top floor to bottom.',
      ],
      note: 'A floor with only one lantern shows that lantern, even if it hangs far to the left.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, -, 5, -, 4, 7]',
        props: [
          { icon: 'tree', label: 'Lantern tree', sub: '6 lanterns', tone: 'teal', badge: '6' },
          { icon: 'person', label: 'You', sub: 'on the right side', tone: 'orange' },
          { icon: 'book', label: 'Your list', sub: 'one per floor', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'looks at', tone: 'faint' },
          { from: 1, to: 2, label: 'writes', tone: 'faint', dashed: true },
        ],
        footer: 'An empty tree shows nothing: [].',
      },
    },
    {
      id: 'only-right',
      label: 'Just go right?',
      title: 'Just follow the right ladders?',
      tone: 'pink',
      body: [
        'Tempting: start at the top and keep stepping to the **right** child. That gives 1, 3, 4 and then 4 has no children, so you stop.',
        'But the bottom floor has lantern [[red|7]], hanging under the left side. Nothing is in front of it, so you **do** see it. Following right ladders misses it.',
      ],
      note: 'The rightmost lantern of a floor can live on the left side of the tree.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to make the list',
        cards: [
          {
            title: 'Right ladders',
            lines: ['1 → 3 → 4, then stuck', 'never visits 2, 5 or 7', 'misses the bottom floor'],
            value: '1 3 4',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Right side first',
            lines: [
              'look at every lantern',
              'try the right side first',
              'keep the first per floor',
            ],
            value: '1 3 4 7',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'The second way can’t miss a floor: it visits every lantern.',
      },
    },
    {
      id: 'floors',
      label: 'Number the floors',
      title: 'Every lantern sits on a floor',
      tone: 'blue',
      body: [
        'Call the top floor **depth 0**; each step down a ladder adds 1. The tags show each lantern’s depth.',
        'Your answer needs exactly one lantern per floor, so it has as many numbers as there are floors: here 4.',
      ],
      note: 'Depth 3 has only lantern 7, so 7 must be in the answer.',
      scene: {
        ...tree,
        headline: 'Tags = depth (d0 is the top floor)',
        frames: [
          {
            hint: 'Four floors: d0 has 1; d1 has 2 and 3; d2 has 5 and 4; d3 has only 7.',
            tags: DEPTH,
            tones: { '7': 'red' },
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Right side first',
      title: 'First one on a floor wins',
      tone: 'orange',
      body: [
        'Walk the whole tree deep, but always visit the [[orange|right]] child before the left. Then on every floor, the first lantern you reach is the one nearest to you.',
        'So keep a list. Reaching a floor for the first time? Add the lantern. Already have that floor? Skip it: it hides behind.',
      ],
      note: 'The list length tells you which floors are done: depth == len(res) means “first visit to this floor”.',
      scene: {
        ...tree,
        headline: 'Tags = the order a right-first walk visits',
        frames: [
          {
            hint: 'Right-first visits: 1, 3, 4, then 2, 5, 7. The pink ones are each floor’s first.',
            nodes: { '1': 'done', '3': 'done', '4': 'done', '7': 'done' },
            tones: { '1': 'pink', '3': 'pink', '4': 'pink', '7': 'pink' },
            tags: { '1': '1st', '3': '2nd', '4': '3rd', '2': '4th', '5': '5th', '7': '6th' },
            say: { text: 'first on its floor = the one you see', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Right-first walk',
      title: 'Walk right-first, keep the firsts',
      tone: 'green',
      body: [
        'Each step: at depth d, if the list has exactly d numbers, this floor is new, so [[pink|add]] the lantern. Then visit the right child, then the left, both at depth d + 1.',
      ],
      note: 'Pink = in the list. Grey = visited but hidden behind a pink one.',
      scene: {
        ...tree,
        headline: 'Tags = depth',
        frames: [
          {
            hint: 'Start at the top lantern with an empty list.',
            ...look([], [], null),
            strip: { label: 'seen', items: [] },
            board: [{ label: 'len(res)', value: '0' }],
          },
          {
            hint: 'Lantern 1, depth 0. The list has 0 numbers: new floor, add 1.',
            ...look([], [], '1'),
            strip: { label: 'seen', items: ['1'] },
            board: [
              { label: 'depth', value: '0' },
              { label: 'len(res)', value: '0 → add', tone: 'pink' },
            ],
          },
          {
            hint: 'Right child first: lantern 3, depth 1. The list has 1 number: new floor, add 3.',
            ...look(['1'], [], '3'),
            edges: [{ from: '1', to: '3', tone: 'orange' }],
            strip: { label: 'seen', items: ['1', '3'] },
            board: [
              { label: 'depth', value: '1' },
              { label: 'len(res)', value: '1 → add', tone: 'pink' },
            ],
          },
          {
            hint: '3’s right child: lantern 4, depth 2. The list has 2: new floor, add 4.',
            ...look(['1', '3'], [], '4'),
            edges: [{ from: '3', to: '4', tone: 'orange' }],
            strip: { label: 'seen', items: ['1', '3', '4'] },
            board: [
              { label: 'depth', value: '2' },
              { label: 'len(res)', value: '2 → add', tone: 'pink' },
            ],
          },
          {
            hint: '4 and 3 have nothing more. Back at 1, now the left: lantern 2, depth 1. List has 3: skip.',
            ...look(['1', '3', '4'], [], '2'),
            edges: [{ from: '1', to: '2', tone: 'orange' }],
            strip: { label: 'seen', items: ['1', '3', '4'] },
            board: [
              { label: 'depth', value: '1' },
              { label: 'len(res)', value: '3 → skip' },
            ],
          },
          {
            hint: '2’s right child: lantern 5, depth 2. Floor 2 already has 4: skip.',
            ...look(['1', '3', '4'], ['2'], '5'),
            edges: [{ from: '2', to: '5', tone: 'orange' }],
            strip: { label: 'seen', items: ['1', '3', '4'] },
            board: [
              { label: 'depth', value: '2' },
              { label: 'len(res)', value: '3 → skip' },
            ],
          },
          {
            hint: '5 has no right child. Its left: lantern 7, depth 3. The list has 3: new floor, add 7!',
            ...look(['1', '3', '4'], ['2', '5'], '7'),
            edges: [{ from: '5', to: '7', tone: 'orange' }],
            strip: { label: 'seen', items: ['1', '3', '4', '7'] },
            board: [
              { label: 'depth', value: '3' },
              { label: 'len(res)', value: '3 → add', tone: 'pink' },
            ],
            say: { text: '7 hangs on the left, but nothing hides it', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'One lantern per floor',
      tone: 'pink',
      body: [
        'From the right you see [[pink|1, 3, 4, 7]]: one lantern for each of the four floors, top to bottom.',
        'Lanterns 2 and 5 were visited too, but each one’s floor already had a lantern in front of it.',
      ],
      note: 'rightSideView([1, 2, 3, null, 5, null, 4, 7]) → [1, 3, 4, 7].',
      scene: {
        kind: 'array',
        headline: 'res, one box per depth',
        rows: [{ label: 'res', values: [1, 3, 4, 7] }],
        frames: [
          {
            hint: 'Box number = depth. Box 3 is lantern 7, found last by the walk.',
            marks: [
              { from: 0, to: 2, tone: 'pink', style: 'fill' },
              { from: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'floors', value: '4' },
              { label: 'hidden', value: '2 and 5' },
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
        'One deep walk that carries the depth. The check depth == len(res) is “first lantern on this floor”, and calling Right before Left makes that first one the rightmost.',
      ],
      note: 'Swap the two calls and you get the view from the left instead.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc rightSideView(root *TreeNode) []int {\n\tres := []int{}\n\tvar dfs func(node *TreeNode, depth int)\n\tdfs = func(node *TreeNode, depth int) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tif depth == len(res) {\n\t\t\tres = append(res, node.Val)\n\t\t}\n\t\tdfs(node.Right, depth+1)\n\t\tdfs(node.Left, depth+1)\n\t}\n\tdfs(root, 0)\n\treturn res\n}\n',
        notes: [
          {
            match: 'res := []int{}',
            note: 'the list: one lantern per floor',
            tone: 'pink',
            role: 'setup',
            why: 'Slot d of the list holds the lantern seen on floor d, so its length says how many floors are already done.',
          },
          {
            match: 'var dfs func(node *TreeNode, depth int)',
            note: 'name the walker first',
            tone: 'green',
            role: 'setup',
            why: 'Go needs the name declared before the walker can call itself.',
          },
          {
            match: 'dfs = func(node *TreeNode, depth int) {',
            note: 'visit a lantern on floor depth',
            tone: 'green',
            role: 'recurse',
            why: 'Carrying the depth along lets each lantern know its floor without any extra map.',
          },
          {
            match: 'if node == nil {',
            note: 'no lantern here: go back',
            tone: 'yellow',
            role: 'guard',
            why: 'Missing children are everywhere (3 has no left); the walk just turns around.',
          },
          {
            match: 'return',
            note: 'nothing to see',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty spot adds no lantern and has no children to visit.',
          },
          {
            match: 'if depth == len(res) {',
            note: 'first visit to this floor?',
            tone: 'orange',
            role: 'compare',
            why: 'Right goes first, so the first lantern reached on a floor is the one nearest you, like 3 before 2.',
          },
          {
            match: 'res = append(res, node.Val)',
            note: 'yes: this is the one you see',
            tone: 'pink',
            role: 'push',
            why: 'Adding at exactly index depth keeps the list in floor order: 1, 3, 4, then 7.',
          },
          {
            match: 'dfs(node.Right, depth+1)',
            note: 'right side first…',
            tone: 'green',
            role: 'recurse',
            why: 'Visiting right before left means the nearest lantern claims each floor before the hidden ones.',
          },
          {
            match: 'dfs(node.Left, depth+1)',
            note: '…then the left, for floors still empty',
            tone: 'green',
            role: 'recurse',
            why: 'The left side can still fill a deeper floor nobody claimed, which is how 7 gets seen.',
          },
          {
            match: 'dfs(root, 0)',
            note: 'top floor is depth 0',
            tone: 'blue',
            role: 'recurse',
            why: 'Starting at depth 0 makes floor numbers match list positions.',
          },
          {
            match: 'return res',
            note: 'what you see: 1, 3, 4, 7',
            tone: 'pink',
            role: 'result',
            why: 'The list now has one lantern per floor, top to bottom.',
          },
        ],
        cost: {
          time: 'every lantern visited once → O(n)',
          space: 'recursion as deep as the tree, plus the list → O(h)',
        },
      },
    },
  ],
};

export default spec;
