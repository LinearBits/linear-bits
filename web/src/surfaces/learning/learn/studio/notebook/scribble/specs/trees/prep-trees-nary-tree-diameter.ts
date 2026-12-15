import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the n-ary tree 1 → (2), 2 → (3, 4, 5), 3 → (6), 4 → (7), 6 → (8); diameter 5
 * (the path 8 – 6 – 3 – 2 – 4 – 7).
 * Heights from get_height (empty = -1, so a node with no children is 0):
 *   1: 4 · 2: 3 · 3: 2 · 4: 1 · 5: 0 · 6: 1 · 7: 0 · 8: 0
 * Instrumented get_diameter (own bend first, then each child's diameter):
 *   1: child 2 h 3 → max1 3, max2 -1 → one child: 3 + 1 = 4
 *     2: 3 h 2 → max1 2 · 4 h 1 → max2 1 · 5 h 0 → no change → 2 + 1 + 2 = 5
 *       3: child 6 h 1 → 1 + 1 = 2
 *         6: child 8 h 0 → 0 + 1 = 1
 *           8: no children → 0
 *         6 returns 1 · 3 returns 2
 *       4: child 7 h 0 → 1 · 7 → 0 · 4 returns 1
 *       5: no children → 0
 *     2: no child beats 5 → returns 5
 *   1: child 2's diameter 5 beats 4 → returns 5.
 *   get_diameter = 5.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 4 },
    { id: '2', x: 50, y: 27 },
    { id: '3', x: 22, y: 50 },
    { id: '4', x: 50, y: 50 },
    { id: '5', x: 78, y: 50 },
    { id: '6', x: 22, y: 73 },
    { id: '7', x: 50, y: 73 },
    { id: '8', x: 22, y: 96 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
    { from: '3', to: '6' },
    { from: '4', to: '7' },
    { from: '6', to: '8' },
  ],
};

const HEIGHTS = {
  '1': 'h4',
  '2': 'h3',
  '3': 'h2',
  '4': 'h1',
  '5': 'h0',
  '6': 'h1',
  '7': 'h0',
  '8': 'h0',
};

const BEST: NonNullable<GraphFrame['edges']> = [
  { from: '6', to: '8', tone: 'pink', style: 'bold' },
  { from: '3', to: '6', tone: 'pink', style: 'bold' },
  { from: '2', to: '3', tone: 'pink', style: 'bold' },
  { from: '2', to: '4', tone: 'pink', style: 'bold' },
  { from: '4', to: '7', tone: 'pink', style: 'bold' },
];

/** Finished calls green with the diameter they returned; waiting calls visited; the current call orange. */
function calls(
  returned: Record<string, string>,
  now: string | null,
  waiting: string[] = [],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of waiting) nodes[id] = 'visited';
  for (const id of Object.keys(returned)) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, tags: returned };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-nary-tree-diameter',
  title: 'How N-ary Tree Diameter works',
  kicker: 'An ant nest of chambers and tunnels: what is the longest walk inside it?',
  steps: [
    {
      id: 'story',
      label: 'The ant nest',
      title: 'The longest walk in an ant nest',
      tone: 'teal',
      body: [
        'An ant nest has 8 chambers joined by tunnels. Chamber 1 is at the top, and a chamber can have **any number** of tunnels leading down.',
        'An ant walks from one chamber to another, never using a tunnel twice. What is the most tunnels it can walk through? That is the nest’s [[pink|diameter]].',
      ],
      note: 'We count tunnels (edges). One chamber alone, or no nest, has diameter 0.',
      scene: {
        kind: 'story',
        headline: 'Tree 1 → 2 → (3, 4, 5), 3 → 6 → 8, 4 → 7',
        props: [
          { icon: 'mountain', label: 'Ant nest', sub: '8 chambers', tone: 'teal', badge: '8' },
          { icon: 'map', label: 'Tunnels', sub: 'many per chamber', tone: 'orange' },
          { icon: 'trophy', label: 'Longest walk', sub: 'count tunnels', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Any two chambers can be the two ends of the walk.',
      },
    },
    {
      id: 'heights',
      label: 'How deep below?',
      title: 'Height: tunnels down to the deepest',
      tone: 'blue',
      body: [
        'A chamber’s **height** is the most tunnels you can walk straight down from it. A dead end has height 0; a parent is 1 + its tallest child.',
        'The Go code gives an empty spot height -1, so a [[blue|dead end]] comes out as -1 + 1 = 0.',
      ],
      note: 'Chamber 1 is 4 tunnels above chamber 8: 1 → 2 → 3 → 6 → 8.',
      scene: {
        ...tree,
        headline: 'Tags = height of each chamber',
        frames: [
          {
            hint: 'Dead ends 5, 7, 8 are 0. 6 and 4 are 1. 3 is 2. 2 is 3. 1 is 4.',
            tags: HEIGHTS,
            tones: { '5': 'blue', '7': 'blue', '8': 'blue' },
          },
        ],
      },
    },
    {
      id: 'through-top',
      label: 'Through the top?',
      title: 'Does the longest walk start at the top?',
      tone: 'pink',
      body: [
        'Tempting: start at chamber 1 and go as deep as you can: 1 → 2 → 3 → 6 → 8 is **4** tunnels.',
        'But 8 → 6 → 3 → 2 → 4 → 7 is [[green|5]] tunnels and never visits chamber 1. It **bends** at chamber 2: down one branch, back up, down another.',
      ],
      note: 'Every walk has one highest chamber, where it bends. The best bend can be anywhere.',
      scene: {
        kind: 'cards',
        headline: 'Where does the longest walk bend?',
        cards: [
          {
            title: 'From the top',
            lines: ['1 has only one child', 'go straight down: 3 + 1', 'misses the side branch'],
            value: '4',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Bend anywhere',
            lines: ['try every chamber as bend', 'at 2: two tallest children', 'keep the best'],
            value: '5',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'So each chamber works out its own best bend.',
      },
    },
    {
      id: 'idea',
      label: 'Two tallest children',
      title: 'A bend uses the two tallest children',
      tone: 'purple',
      body: [
        'A walk bending at a chamber goes down into **two** different children. Pick the two [[purple|tallest]]: their heights plus 2 (one tunnel down to each).',
        'With only one child, the walk can only go down one way: that child’s height + 1. With none, the bend is 0.',
      ],
      note: 'The code keeps max1 (tallest) and max2 (second tallest) while it scans the children.',
      scene: {
        ...tree,
        headline: 'Bends at chamber 2 and chamber 1',
        frames: [
          {
            hint: 'At 2, the children have heights 2, 1 and 0. The two tallest: 3 (h2) and 4 (h1).',
            nodes: { '2': 'current', '3': 'done', '4': 'done', '5': 'dim' },
            tones: { '2': 'orange', '3': 'purple', '4': 'purple' },
            tags: { '3': 'h2', '4': 'h1', '5': 'h0' },
          },
          {
            hint: 'Bend at 2: 2 + 1 + 2 = 5 tunnels: 8 → 6 → 3 → 2 → 4 → 7.',
            nodes: {
              '2': 'current',
              '3': 'done',
              '4': 'done',
              '6': 'done',
              '7': 'done',
              '8': 'done',
              '5': 'dim',
            },
            tones: {
              '2': 'orange',
              '3': 'pink',
              '4': 'pink',
              '6': 'pink',
              '7': 'pink',
              '8': 'pink',
            },
            tags: { '3': 'h2', '4': 'h1' },
            edges: BEST,
            board: [{ label: 'bend at 2', value: '2 + 1 + 2 = 5', tone: 'pink' }],
          },
          {
            hint: 'At 1 there is only one child, 2 (h3). The walk just goes down: 3 + 1 = 4.',
            nodes: { '1': 'current', '2': 'done' },
            tones: { '1': 'orange', '2': 'purple' },
            tags: { '2': 'h3' },
            edges: [{ from: '1', to: '2', tone: 'purple', style: 'bold' }],
            board: [{ label: 'bend at 1', value: '3 + 1 = 4', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Ask every chamber',
      title: 'My bend, then my children’s best',
      tone: 'green',
      body: [
        'getDiameter works out the bend at a chamber first, then asks each child for **its** diameter, and keeps whichever is biggest.',
        'The tags show the diameter each finished chamber [[green|handed back]].',
      ],
      note: 'To find each child’s height, the code calls getHeight again: heights are recounted at every level.',
      scene: {
        ...tree,
        headline: 'Tags = diameter each call handed back',
        frames: [
          {
            hint: 'Start at 1. First: the best walk that bends at 1.',
            ...calls({}, '1'),
          },
          {
            hint: '1 has one child, 2, of height 3. One child: 3 + 1 = 4.',
            ...calls({}, '1'),
            board: [
              { label: 'max1', value: '3 (from 2)' },
              { label: 'bend at 1', value: '3 + 1 = 4', tone: 'orange' },
            ],
          },
          {
            hint: 'Now ask 2. Heights: 3 → max1 = 2, 4 → max2 = 1, 5 (0) is too short.',
            ...calls({}, '2', ['1']),
            board: [
              { label: 'max1', value: '2 (from 3)' },
              { label: 'max2', value: '1 (from 4)' },
              { label: 'bend at 2', value: '2 + 1 + 2 = 5', tone: 'pink' },
            ],
          },
          {
            hint: '2 asks 3. One child, 6, of height 1: bend 1 + 1 = 2.',
            ...calls({}, '3', ['1', '2']),
            board: [{ label: 'bend at 3', value: '1 + 1 = 2' }],
          },
          {
            hint: '3 asks 6: one child of height 0, bend 1. 6 asks 8: no children, 0.',
            ...calls({ '8': 'd0', '6': 'd1', '3': 'd2' }, null, ['1', '2']),
            board: [{ label: '3 hands back', value: '2' }],
          },
          {
            hint: '2 asks 4: one child, 7, bend 0 + 1 = 1. 7 gives 0. 4 hands back 1.',
            ...calls({ '8': 'd0', '6': 'd1', '3': 'd2', '7': 'd0', '4': 'd1' }, null, ['1', '2']),
            board: [{ label: '4 hands back', value: '1' }],
          },
          {
            hint: '2 asks 5: no children, so 5 hands back 0.',
            ...calls({ '8': 'd0', '6': 'd1', '3': 'd2', '7': 'd0', '4': 'd1', '5': 'd0' }, null, [
              '1',
              '2',
            ]),
            board: [{ label: '5 hands back', value: '0' }],
          },
          {
            hint: 'Back at 2: its children gave 2, 1, 0. None beats its own bend 5. 2 hands back 5.',
            ...calls(
              { '8': 'd0', '6': 'd1', '3': 'd2', '7': 'd0', '4': 'd1', '5': 'd0', '2': 'd5' },
              '2',
              ['1'],
            ),
            board: [{ label: '2 hands back', value: '5', tone: 'pink' }],
          },
          {
            hint: 'Back at 1: its own bend was 4, but child 2 handed back 5. 5 wins.',
            ...calls(
              {
                '8': 'd0',
                '6': 'd1',
                '3': 'd2',
                '7': 'd0',
                '4': 'd1',
                '5': 'd0',
                '2': 'd5',
                '1': 'd5',
              },
              '1',
            ),
            board: [
              { label: 'bend at 1', value: '4' },
              { label: 'from 2', value: '5', tone: 'pink' },
              { label: 'answer', value: '5', tone: 'pink' },
            ],
            say: { text: 'a child’s best walk can beat my own bend', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The diameter is 5',
      tone: 'pink',
      body: [
        'The longest walk is 8 → 6 → 3 → 2 → 4 → 7: [[pink|5]] tunnels, bending at chamber 2.',
        'It never visits chamber 1 or chamber 5. Going straight down from the top only gives 4.',
      ],
      note: 'getDiameter(root 1) → 5.',
      scene: {
        ...tree,
        headline: '8 – 6 – 3 – 2 – 4 – 7',
        frames: [
          {
            hint: 'Five pink tunnels: down 3’s branch to 8, and down 4’s branch to 7.',
            nodes: {
              '8': 'done',
              '6': 'done',
              '3': 'done',
              '2': 'done',
              '4': 'done',
              '7': 'done',
              '1': 'dim',
              '5': 'dim',
            },
            tones: { '8': 'pink', '6': 'pink', '3': 'pink', '2': 'pink', '4': 'pink', '7': 'pink' },
            edges: BEST,
            board: [
              { label: 'diameter', value: '5', tone: 'pink' },
              { label: 'from the top', value: '4', tone: 'red' },
            ],
            say: { text: 'longest walk: 5 tunnels', tone: 'pink' },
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
        'getHeight counts tunnels down to the deepest chamber. getDiameter keeps the two tallest child heights for its own bend, then lets each child’s diameter try to beat it.',
      ],
      note: 'getHeight runs again for every chamber on the way down, so the work grows with n × height.',
      scene: {
        kind: 'code',
        code: 'type NaryNode struct {\n\tVal      int\n\tChildren []*NaryNode\n}\n\nfunc getHeight(root *NaryNode) int {\n\tif root == nil {\n\t\treturn -1\n\t}\n\tmaxChild := -1\n\tfor _, child := range root.Children {\n\t\tif h := getHeight(child); h > maxChild {\n\t\t\tmaxChild = h\n\t\t}\n\t}\n\treturn maxChild + 1\n}\n\nfunc getDiameter(root *NaryNode) int {\n\tif root == nil {\n\t\treturn 0\n\t}\n\tmax1, max2 := -1, -1\n\tfor _, child := range root.Children {\n\t\th := getHeight(child)\n\t\tif h > max1 {\n\t\t\tmax2 = max1\n\t\t\tmax1 = h\n\t\t} else if h > max2 {\n\t\t\tmax2 = h\n\t\t}\n\t}\n\tdiameter := 0\n\tif max1 >= 0 && max2 >= 0 {\n\t\tdiameter = max1 + max2 + 2\n\t} else if max1 >= 0 {\n\t\tdiameter = max1 + 1\n\t}\n\tfor _, child := range root.Children {\n\t\tif d := getDiameter(child); d > diameter {\n\t\t\tdiameter = d\n\t\t}\n\t}\n\treturn diameter\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no chamber here?',
            tone: 'yellow',
            role: 'guard',
            why: 'The height helper must answer for an empty spot too.',
          },
          {
            match: 'return -1',
            note: 'empty spot: -1, so a dead end is 0',
            tone: 'yellow',
            role: 'result',
            why: 'With -1 for nothing, a dead end comes out as -1 + 1 = 0 tunnels.',
          },
          {
            match: 'maxChild := -1',
            note: 'tallest child so far: none',
            tone: 'blue',
            role: 'setup',
            why: 'A chamber with no children should end up height 0, so start at -1.',
          },
          {
            match: 'for _, child := range root.Children {',
            note: 'look at every child',
            tone: 'blue',
            role: 'loop',
            why: 'A chamber can have any number of children, so each is checked.',
          },
          {
            match: 'if h := getHeight(child); h > maxChild {',
            note: 'keep the tallest child',
            tone: 'blue',
            role: 'compare',
            why: 'The longest way down goes through the tallest child.',
          },
          {
            match: 'maxChild = h',
            note: 'new tallest child',
            tone: 'blue',
            role: 'update',
            why: "At chamber 2, child 3's height 2 wins.",
          },
          {
            match: 'return maxChild + 1',
            note: 'height = tallest child + 1',
            tone: 'blue',
            role: 'result',
            why: 'One tunnel down to the tallest child, plus its height.',
          },
          {
            match: 'if root == nil {',
            note: 'empty nest?',
            tone: 'yellow',
            role: 'guard',
            why: 'No chambers means no tunnels to walk.',
          },
          {
            match: 'return 0',
            note: 'no walk at all',
            tone: 'yellow',
            role: 'result',
            why: 'The diameter of nothing is 0.',
          },
          {
            match: 'max1, max2 := -1, -1',
            note: 'two tallest children: none yet',
            tone: 'purple',
            role: 'setup',
            why: 'A bend uses the two tallest children; -1 means "no such child".',
          },
          {
            match: 'for _, child := range root.Children {',
            note: "rank each child's height",
            tone: 'orange',
            role: 'loop',
            why: 'Every child could be one of the two tallest.',
          },
          {
            match: 'h := getHeight(child)',
            note: 'each child’s height (counted again)',
            tone: 'orange',
            role: 'recurse',
            why: "The bend needs each child's height; it is measured again here, not stored.",
          },
          {
            match: 'if h > max1 {',
            note: 'taller than the tallest?',
            tone: 'purple',
            role: 'compare',
            why: 'The new height may push the old tallest down to second.',
          },
          {
            match: 'max2 = max1',
            note: 'new tallest: old tallest drops to 2nd',
            tone: 'purple',
            role: 'update',
            why: "The old tallest is still the second tallest, so it isn't lost.",
          },
          {
            match: 'max1 = h',
            note: 'the new tallest',
            tone: 'purple',
            role: 'update',
            why: 'At chamber 2, child 3 with height 2 becomes max1.',
          },
          {
            match: '} else if h > max2 {',
            note: 'or the new second tallest?',
            tone: 'purple',
            role: 'compare',
            why: 'Child 4 (height 1) is not tallest but beats the empty second slot.',
          },
          {
            match: 'max2 = h',
            note: 'new second tallest',
            tone: 'purple',
            role: 'update',
            why: "Chamber 2 ends with max1 2 and max2 1; child 5's 0 changes nothing.",
          },
          {
            match: 'diameter := 0',
            note: 'no bend yet',
            tone: 'pink',
            role: 'setup',
            why: 'A dead end has no walk through it, so its bend is 0.',
          },
          {
            match: 'if max1 >= 0 && max2 >= 0 {',
            note: 'two children or more?',
            tone: 'pink',
            role: 'branch',
            why: 'A walk can only go down two ways if there are two children.',
          },
          {
            match: 'diameter = max1 + max2 + 2',
            note: 'two tallest + 2 tunnels: 2 + 1 + 2 = 5',
            tone: 'pink',
            role: 'update',
            why: "Down to each child is one tunnel, then each child's height below it.",
          },
          {
            match: '} else if max1 >= 0 {',
            note: 'just one child?',
            tone: 'orange',
            role: 'branch',
            why: 'With one child the walk can only go straight down.',
          },
          {
            match: 'diameter = max1 + 1',
            note: 'one child: 3 + 1 = 4 at chamber 1',
            tone: 'orange',
            role: 'update',
            why: 'One tunnel to the child plus its height.',
          },
          {
            match: 'for _, child := range root.Children {',
            note: 'ask each child for its best',
            tone: 'green',
            role: 'loop',
            why: 'The longest walk may bend lower down, not at this chamber.',
          },
          {
            match: 'if d := getDiameter(child); d > diameter {',
            note: 'a child’s best can win: 5 beats 4',
            tone: 'green',
            role: 'recurse',
            why: 'Chamber 1 only gets 4 itself, but chamber 2 below it finds 5.',
          },
          {
            match: 'diameter = d',
            note: 'keep the bigger walk',
            tone: 'green',
            role: 'update',
            why: 'The best walk anywhere in the nest is carried up.',
          },
          {
            match: 'return diameter',
            note: 'the longest walk: 5',
            tone: 'pink',
            role: 'result',
            why: 'Chamber 1 hands back 5, found bending at chamber 2.',
          },
        ],
        cost: {
          time: 'heights recounted per level → O(n·h), O(n²) on a chain',
          space: 'recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
