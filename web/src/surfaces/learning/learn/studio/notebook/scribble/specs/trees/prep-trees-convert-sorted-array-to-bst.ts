import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: nums = [-10, -3, 0, 5, 9] → the tree 0 (left -10 with right child -3,
 * right 5 with right child 9). Instrumented catalog solution:
 *   build(0,4) m=2 node 0
 *     build(0,1) m=0 node -10
 *       build(0,-1) → nil
 *       build(1,1) m=1 node -3
 *         build(1,0) → nil   build(2,1) → nil
 *     build(3,4) m=3 node 5
 *       build(3,2) → nil
 *       build(4,4) m=4 node 9
 *         build(4,3) → nil   build(5,4) → nil
 * Nodes are made in the order 0, -10, -3, 5, 9. Heights: -3 and 9 are 1,
 * -10 and 5 are 2, 0 is 3; every node's sides differ by at most 1.
 */

const nums = [-10, -3, 0, 5, 9];

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 50, y: 6 },
    { id: '-10', x: 26, y: 44 },
    { id: '5', x: 74, y: 44 },
    { id: '-3', x: 40, y: 84 },
    { id: '9', x: 88, y: 84 },
  ],
  edges: [
    { from: '0', to: '-10' },
    { from: '0', to: '5' },
    { from: '-10', to: '-3' },
    { from: '5', to: '9' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-trees-convert-sorted-array-to-bst',
  title: 'How Sorted Array to BST works',
  kicker: 'Hang five sorted weights on a mobile so that no side droops',
  steps: [
    {
      id: 'story',
      label: 'A balanced mobile',
      title: 'Hang sorted numbers on a balanced tree',
      tone: 'teal',
      body: [
        'Five weights sit on a shelf in order: [[teal|−10, −3, 0, 5, 9]]. Hang them all on a search tree: smaller ones to the left of a weight, bigger ones to the right.',
        'And keep it **balanced**, like a mobile that doesn’t droop: at every weight, the two sides may differ in height by at most 1.',
      ],
      note: 'Many trees are allowed; any balanced search tree with exactly these numbers wins. An empty shelf gives an empty tree (nil).',
      scene: {
        kind: 'story',
        headline: 'Sorted shelf → balanced search tree',
        props: [
          { icon: 'shelf', label: 'Sorted shelf', sub: '−10 −3 0 5 9', tone: 'teal', badge: '5' },
          { icon: 'scale', label: 'No drooping', sub: 'sides differ ≤ 1', tone: 'orange' },
          { icon: 'tree', label: 'Search tree', sub: 'small ← · big →', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'hang', tone: 'faint', dashed: true },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Who goes on top?',
      title: 'Start from the end, or the middle?',
      tone: 'pink',
      body: [
        'The obvious way: hang the weights one by one, left to right. But each new weight is bigger than all before, so it always goes [[red|right]]. You get a droopy stick, 5 tall.',
        'Put the **middle** weight on top instead. Half the weights are smaller and go left, half are bigger and go right.',
      ],
      note: 'A stick still is a search tree, but it is as slow to search as the shelf itself.',
      scene: {
        kind: 'cards',
        headline: 'Which weight hangs at the very top?',
        cards: [
          {
            title: 'First on top',
            lines: ['−10, then −3 to its right', 'then 0 to the right…', 'one long droopy stick'],
            value: '5 tall',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Middle on top',
            lines: ['0 on top', '−10, −3 go left', '5, 9 go right'],
            value: '3 tall',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'middle',
      label: 'Middle splits it',
      title: 'The middle splits the shelf in two',
      tone: 'orange',
      body: [
        'For the shelf part from [[blue|l]] to [[orange|r]], the middle is **m = (l + r) / 2**. Its weight goes on top.',
        'Everything left of m is a smaller shelf for the left side; everything right of m for the right side. Do the same thing again on each half.',
      ],
      note: 'The two halves differ in size by at most one weight, which keeps the sides balanced.',
      scene: {
        kind: 'array',
        headline: 'build(0, 4): m = (0 + 4) / 2 = 2',
        rows: [{ label: 'nums', values: nums }],
        frames: [
          {
            hint: 'The whole shelf: l = 0, r = 4.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 4, label: 'r', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'faint', style: 'bracket' }],
          },
          {
            hint: 'm = 2: weight 0 goes on top. −10, −3 make the left shelf; 5, 9 the right one.',
            pointers: [{ at: 2, label: 'm', tone: 'green' }],
            marks: [
              { from: 2, tone: 'green', style: 'ring' },
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 3, to: 4, tone: 'orange', style: 'bracket' },
            ],
            say: { text: 'left half → left side, right half → right side', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'split-walk',
      label: 'Split, split, split',
      title: 'Each call takes the middle of its part',
      tone: 'blue',
      body: [
        'Follow the calls. **build(l, r)** takes the middle of shelf part l..r, then builds the left half, then the right half.',
        'When l passes r, the part is [[red|empty]]: that spot under a weight stays nil.',
      ],
      note: 'Green ticks = weights already hung on the tree.',
      scene: {
        kind: 'array',
        headline: 'build(l, r): middle on top, then the halves',
        rows: [{ label: 'nums', values: nums }],
        frames: [
          {
            hint: 'build(0, 4): m = 2. Make weight 0, the top of the tree.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 2, label: 'm', tone: 'green' },
              { at: 4, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 4, tone: 'faint', style: 'bracket' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'build(0, 4)' },
              { label: 'node', value: '0', tone: 'green' },
            ],
          },
          {
            hint: 'Left half, build(0, 1): m = (0 + 1) / 2 = 0. Make −10, left of 0.',
            pointers: [
              { at: 0, label: 'l m', tone: 'green' },
              { at: 1, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 2, tone: 'green', style: 'done' },
              { from: 0, to: 1, tone: 'faint', style: 'bracket' },
              { from: 0, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'build(0, 1)' },
              { label: 'node', value: '-10', tone: 'green' },
            ],
          },
          {
            hint: 'Left of −10: build(0, −1). l passed r, so the part is empty: nil.',
            pointers: [
              { at: -1, label: 'r', tone: 'orange' },
              { at: 0, label: 'l', tone: 'blue' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 2, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'call', value: 'build(0, -1)' },
              { label: 'gives', value: 'nil', tone: 'red' },
            ],
          },
          {
            hint: 'Right of −10: build(1, 1): m = 1. Make −3, right of −10.',
            pointers: [{ at: 1, label: 'l m r', tone: 'green' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 2, tone: 'green', style: 'done' },
              { from: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'build(1, 1)' },
              { label: 'node', value: '-3', tone: 'green' },
            ],
          },
          {
            hint: 'Under −3: build(1, 0) and build(2, 1) are both empty. −3 is a leaf.',
            pointers: [
              { at: 0, label: 'r', tone: 'orange' },
              { at: 1, label: 'l', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'calls', value: 'build(1,0) (2,1)' },
              { label: 'gives', value: 'nil, nil', tone: 'red' },
            ],
          },
          {
            hint: 'The left side of 0 is done. Right half, build(3, 4): m = 3. Make 5.',
            pointers: [
              { at: 3, label: 'l m', tone: 'green' },
              { at: 4, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'faint', style: 'bracket' },
              { from: 3, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'build(3, 4)' },
              { label: 'node', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'Left of 5: build(3, 2) is empty, nil.',
            pointers: [
              { at: 2, label: 'r', tone: 'orange' },
              { at: 3, label: 'l', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [
              { label: 'call', value: 'build(3, 2)' },
              { label: 'gives', value: 'nil', tone: 'red' },
            ],
          },
          {
            hint: 'Right of 5: build(4, 4): m = 4. Make 9. Its two halves are empty.',
            pointers: [{ at: 4, label: 'l m r', tone: 'green' }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'build(4, 4)' },
              { label: 'node', value: '9', tone: 'green' },
            ],
          },
          {
            hint: 'Every weight is hung. build(0, 4) returns weight 0, the top.',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'returns', value: '0', tone: 'green' }],
            say: { text: 'made in the order 0, −10, −3, 5, 9', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'tree-grows',
      label: 'The tree grows',
      title: 'The same calls, seen as a tree',
      tone: 'purple',
      body: [
        'Each call hangs one weight. Its left half becomes the weight’s [[blue|left side]], its right half the [[orange|right side]].',
      ],
      note: 'The weights appear top-down, left side before right side.',
      scene: {
        ...tree,
        headline: 'One weight per call',
        frames: [
          {
            hint: 'build(0, 4) hangs 0 at the top.',
            nodes: { '0': 'current' },
            tones: { '0': 'orange' },
            tags: { '0': '0..4' },
            hide: ['-10', '5', '-3', '9'],
          },
          {
            hint: 'build(0, 1) hangs −10 as 0’s left side.',
            nodes: { '0': 'done', '-10': 'current' },
            tones: { '0': 'green', '-10': 'orange' },
            tags: { '-10': '0..1' },
            hide: ['5', '-3', '9'],
            edges: [{ from: '0', to: '-10', tone: 'blue', style: 'bold' }],
          },
          {
            hint: 'Nothing left of −10. build(1, 1) hangs −3 as its right side.',
            nodes: { '0': 'done', '-10': 'done', '-3': 'current' },
            tones: { '0': 'green', '-10': 'green', '-3': 'orange' },
            tags: { '-10': 'L nil', '-3': '1..1' },
            hide: ['5', '9'],
            edges: [{ from: '-10', to: '-3', tone: 'orange', style: 'bold' }],
          },
          {
            hint: 'Back up at 0: build(3, 4) hangs 5 as 0’s right side.',
            nodes: { '0': 'done', '-10': 'done', '-3': 'done', '5': 'current' },
            tones: { '0': 'green', '-10': 'green', '-3': 'green', '5': 'orange' },
            tags: { '5': '3..4' },
            hide: ['9'],
            edges: [{ from: '0', to: '5', tone: 'orange', style: 'bold' }],
          },
          {
            hint: 'Nothing left of 5. build(4, 4) hangs 9 as its right side. Done!',
            nodes: { '0': 'done', '-10': 'done', '-3': 'done', '5': 'done', '9': 'current' },
            tones: { '0': 'green', '-10': 'green', '-3': 'green', '5': 'green', '9': 'orange' },
            tags: { '5': 'L nil', '9': '4..4' },
            edges: [{ from: '5', to: '9', tone: 'orange', style: 'bold' }],
            say: { text: 'return 0, the top weight', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'Check the balance',
      title: 'Search tree? Balanced? Yes and yes',
      tone: 'green',
      body: [
        'Each tag is the **height** of the part hanging from that weight, counting itself. At 0, the left side is 2 tall and the right side 2 tall. At −10 and at 5, one side is 1 tall and the other empty (0).',
        'No side differs by more than 1, and reading inorder gives back [[green|−10, −3, 0, 5, 9]].',
      ],
      note: 'Picking the lower middle each time is why −3 hangs to the RIGHT of −10. Upper middle would flip it; both are fine.',
      scene: {
        ...tree,
        headline: 'Heights differ by at most 1 everywhere',
        frames: [
          {
            hint: 'Tags show heights. 0 sees 2 and 2; −10 sees 0 and 1; 5 sees 0 and 1.',
            nodes: { '0': 'done', '-10': 'done', '-3': 'done', '5': 'done', '9': 'done' },
            tones: { '0': 'green', '-10': 'green', '-3': 'green', '5': 'green', '9': 'green' },
            tags: { '0': 'h 3', '-10': 'h 2', '5': 'h 2', '-3': 'h 1', '9': 'h 1' },
            say: { text: 'balanced: the mobile does not droop', tone: 'green' },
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
        'build(l, r) is the doodle: an empty part gives nil; otherwise the middle weight goes on top, and the two halves build its sides.',
      ],
      note: 'Each number is visited by exactly one call that makes its node.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc convertSortedArrayToBst(nums []int) *TreeNode {\n\tvar build func(l, r int) *TreeNode\n\tbuild = func(l, r int) *TreeNode {\n\t\tif l > r {\n\t\t\treturn nil\n\t\t}\n\t\tm := (l + r) / 2\n\t\tnode := &TreeNode{Val: nums[m]}\n\t\tnode.Left = build(l, m-1)\n\t\tnode.Right = build(m+1, r)\n\t\treturn node\n\t}\n\treturn build(0, len(nums)-1)\n}\n',
        notes: [
          {
            match: 'var build func(l, r int) *TreeNode',
            note: 'name the builder first',
            tone: 'blue',
            role: 'setup',
            why: 'Go needs the name declared before the builder can call itself.',
          },
          {
            match: 'build = func(l, r int) *TreeNode {',
            note: 'build the shelf part l..r',
            tone: 'blue',
            role: 'recurse',
            why: 'Each part of the shelf becomes its own balanced little tree.',
          },
          {
            match: 'if l > r {',
            note: 'l passed r: empty part, nil',
            tone: 'red',
            role: 'guard',
            why: 'An empty shelf part means that spot under a weight stays empty.',
          },
          {
            match: 'return nil',
            note: 'nothing to hang',
            tone: 'red',
            role: 'result',
            why: "nil marks the empty side, like -10's left.",
          },
          {
            match: 'm := (l + r) / 2',
            note: 'the middle: 2, then 0, 1, 3, 4',
            tone: 'green',
            role: 'setup',
            why: 'The middle splits the part in half, so both sides get nearly the same number of weights.',
          },
          {
            match: 'node := &TreeNode{Val: nums[m]}',
            note: 'hang the middle weight on top',
            tone: 'green',
            role: 'setup',
            why: 'Smaller weights are left of m and bigger ones right, so the search-tree rule holds.',
          },
          {
            match: 'node.Left = build(l, m-1)',
            note: 'left half → left side',
            tone: 'blue',
            role: 'recurse',
            why: 'All weights left of the middle are smaller, so they make the left side.',
          },
          {
            match: 'node.Right = build(m+1, r)',
            note: 'right half → right side',
            tone: 'orange',
            role: 'recurse',
            why: 'All weights right of the middle are bigger, so they make the right side.',
          },
          {
            match: 'return node',
            note: "this part's tree",
            tone: 'green',
            role: 'result',
            why: 'The weight with both sides hung is handed to its parent call.',
          },
          {
            match: 'return build(0, len(nums)-1)',
            note: 'start with the whole shelf',
            tone: 'purple',
            role: 'result',
            why: 'The first call covers every weight; its middle, 0, becomes the top.',
          },
        ],
        cost: {
          time: 'one call per number (plus empty ones) → O(n)',
          space: 'n nodes; the calls go only log n deep → O(n)',
        },
      },
    },
  ],
};

export default spec;
