import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [-10, -3, 0, 5, 9] → the tree 0 (left -3 with left child -10,
 * right 9 with left child 5). Instrumented variant, middle = left + (right-left+1)/2:
 *   build(0,4) middle 2 → 0
 *     build(0,1) middle 1 → -3
 *       build(0,0) middle 0 → -10
 *         build(0,-1) nil   build(1,0) nil
 *       build(2,1) nil
 *     build(3,4) middle 4 → 9
 *       build(3,3) middle 3 → 5
 *         build(3,2) nil   build(4,3) nil
 *       build(5,4) nil
 * Nodes are made in the order 0, -3, -10, 9, 5. Heights: -10 and 5 are 1,
 * -3 and 9 are 2, 0 is 3. (The reference's lower middle gives -10 with -3 on its right.)
 */

const nums = [-10, -3, 0, 5, 9];

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 50, y: 6 },
    { id: '-3', x: 26, y: 44 },
    { id: '9', x: 74, y: 44 },
    { id: '-10', x: 12, y: 84 },
    { id: '5', x: 60, y: 84 },
  ],
  edges: [
    { from: '0', to: '-3' },
    { from: '0', to: '9' },
    { from: '-3', to: '-10' },
    { from: '9', to: '5' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-trees-convert-sorted-array-to-bst',
  solution: {
    approachId: 'upper-midpoint-builder',
    label: 'Upper-midpoint builder',
    file: 'variants/upper-midpoint-builder.go',
  },
  title: 'Sorted Array to BST, upper middle',
  kicker: 'The same balanced mobile, but a part with two middles hangs the right one on top',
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
        footer: 'This time: when there are two middles, take the right one.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Lower middle, or upper middle?',
      tone: 'pink',
      body: [
        'The main way hangs the middle weight of each shelf part on top. A part with an **even** number of weights has two middles, and the main way takes the [[blue|lower]] (left) one.',
        'This way takes the [[green|upper]] (right) one instead. Odd parts have a single middle, so nothing changes there. The halves still differ by at most one weight, so the tree is just as balanced, and the cost is the same.',
      ],
      note: 'Only the tie-break changes, so the tree can come out a little different. Both trees are accepted.',
      scene: {
        kind: 'cards',
        headline: 'Which middle goes on top?',
        cards: [
          {
            title: 'Lower middle',
            lines: ['m = (l + r) / 2', 'two middles: the left one', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Upper middle',
            lines: [
              'm = l + (r − l + 1) / 2',
              'two middles: the right one',
              'halves still ≤ 1 apart',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Here we follow the upper middle.',
      },
    },
    {
      id: 'two-middles',
      label: 'Two middles',
      title: 'An even part has two middles',
      tone: 'orange',
      body: [
        'For the part from [[blue|l]] to [[orange|r]], the upper middle is **m = l + (r − l + 1) / 2**, rounding down. With an odd count of weights it lands on the only middle.',
        'With an even count, the +1 tips it onto the [[green|right]] one of the two middles.',
      ],
      note: 'l, m and r stand for left, middle and right in the code.',
      scene: {
        kind: 'array',
        headline: 'm = l + (r − l + 1) / 2',
        rows: [{ label: 'nums', values: nums }],
        frames: [
          {
            hint: 'The whole shelf 0..4 holds 5 weights: one true middle, index 2.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 2, label: 'm', tone: 'green' },
              { at: 4, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 4, tone: 'faint', style: 'bracket' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'm', value: '0 + 5 / 2 = 2', tone: 'green' }],
          },
          {
            hint: 'The part 0..1 holds 2 weights, so it has two middles: −10 and −3.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 1, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'bracket' },
              { from: 0, to: 1, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: 'Lower middle would be (0 + 1) / 2 = 0. Upper middle is 0 + 2 / 2 = 1: −3 goes on top.',
            pointers: [
              { at: 0, label: 'lower', tone: 'blue' },
              { at: 1, label: 'upper', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'bracket' },
              { from: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'lower', value: '(0 + 1) / 2 = 0', tone: 'blue' },
              { label: 'upper', value: '0 + 2 / 2 = 1', tone: 'green' },
            ],
            say: { text: 'the +1 tips the tie to the right', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'split-walk',
      label: 'Split, split, split',
      title: 'Each call takes its upper middle',
      tone: 'blue',
      body: [
        'Follow the calls. **build(l, r)** takes the upper middle of shelf part l..r, then builds the left half, then the right half.',
        'When l passes r, the part is [[red|empty]]: that spot under a weight stays nil.',
      ],
      note: 'Green ticks = weights already hung on the tree.',
      scene: {
        kind: 'array',
        headline: 'build(l, r): middle on top, then the halves',
        rows: [{ label: 'nums', values: nums }],
        frames: [
          {
            hint: 'build(0, 4): m = 0 + 5 / 2 = 2. Make weight 0, the top of the tree.',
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
            hint: 'Left half, build(0, 1): m = 0 + 2 / 2 = 1. Make −3, left of 0.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 1, label: 'm r', tone: 'green' },
            ],
            marks: [
              { from: 2, tone: 'green', style: 'done' },
              { from: 0, to: 1, tone: 'faint', style: 'bracket' },
              { from: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'build(0, 1)' },
              { label: 'node', value: '-3', tone: 'green' },
            ],
          },
          {
            hint: 'Left of −3, build(0, 0): m = 0 + 1 / 2 = 0. Make −10, left of −3.',
            pointers: [{ at: 0, label: 'l m r', tone: 'green' }],
            marks: [
              { from: 1, to: 2, tone: 'green', style: 'done' },
              { from: 0, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'build(0, 0)' },
              { label: 'node', value: '-10', tone: 'green' },
            ],
          },
          {
            hint: 'Under −10: build(0, −1) and build(1, 0) are both empty. −10 is a leaf.',
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'calls', value: 'build(0,-1) (1,0)' },
              { label: 'gives', value: 'nil, nil', tone: 'red' },
            ],
          },
          {
            hint: 'Right of −3: build(2, 1). l passed r, so it is empty: nil. 0’s left side is done.',
            pointers: [
              { at: 1, label: 'r', tone: 'orange' },
              { at: 2, label: 'l', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'call', value: 'build(2, 1)' },
              { label: 'gives', value: 'nil', tone: 'red' },
            ],
          },
          {
            hint: 'Right half, build(3, 4): m = 3 + 2 / 2 = 4. Make 9, right of 0.',
            pointers: [
              { at: 3, label: 'l', tone: 'blue' },
              { at: 4, label: 'm r', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'faint', style: 'bracket' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'build(3, 4)' },
              { label: 'node', value: '9', tone: 'green' },
            ],
          },
          {
            hint: 'Left of 9, build(3, 3): m = 3 + 1 / 2 = 3. Make 5, left of 9.',
            pointers: [{ at: 3, label: 'l m r', tone: 'green' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
              { from: 3, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'build(3, 3)' },
              { label: 'node', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'Under 5: build(3, 2) and build(4, 3) are empty. Right of 9: build(5, 4) is empty.',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [
              { label: 'calls', value: '(3,2) (4,3) (5,4)' },
              { label: 'gives', value: 'nil × 3', tone: 'red' },
            ],
          },
          {
            hint: 'Every weight is hung. build(0, 4) returns weight 0, the top.',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'returns', value: '0', tone: 'green' }],
            say: { text: 'made in the order 0, −3, −10, 9, 5', tone: 'blue' },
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
      note: 'Tags show the shelf part l..r each weight was picked from.',
      scene: {
        ...tree,
        headline: 'One weight per call',
        frames: [
          {
            hint: 'build(0, 4) hangs 0 at the top.',
            nodes: { '0': 'current' },
            tones: { '0': 'orange' },
            tags: { '0': '0..4' },
            hide: ['-3', '9', '-10', '5'],
          },
          {
            hint: 'build(0, 1) hangs −3 as 0’s left side.',
            nodes: { '0': 'done', '-3': 'current' },
            tones: { '0': 'green', '-3': 'orange' },
            tags: { '-3': '0..1' },
            hide: ['9', '-10', '5'],
            edges: [{ from: '0', to: '-3', tone: 'blue', style: 'bold' }],
          },
          {
            hint: 'build(0, 0) hangs −10 as −3’s left side. Nothing goes right of −3.',
            nodes: { '0': 'done', '-3': 'done', '-10': 'current' },
            tones: { '0': 'green', '-3': 'green', '-10': 'orange' },
            tags: { '-3': 'R nil', '-10': '0..0' },
            hide: ['9', '5'],
            edges: [{ from: '-3', to: '-10', tone: 'blue', style: 'bold' }],
          },
          {
            hint: 'Back up at 0: build(3, 4) hangs 9 as 0’s right side.',
            nodes: { '0': 'done', '-3': 'done', '-10': 'done', '9': 'current' },
            tones: { '0': 'green', '-3': 'green', '-10': 'green', '9': 'orange' },
            tags: { '9': '3..4' },
            hide: ['5'],
            edges: [{ from: '0', to: '9', tone: 'orange', style: 'bold' }],
          },
          {
            hint: 'build(3, 3) hangs 5 as 9’s left side. Nothing goes right of 9. Done!',
            nodes: { '0': 'done', '-3': 'done', '-10': 'done', '9': 'done', '5': 'current' },
            tones: { '0': 'green', '-3': 'green', '-10': 'green', '9': 'green', '5': 'orange' },
            tags: { '9': 'R nil', '5': '3..3' },
            edges: [{ from: '9', to: '5', tone: 'blue', style: 'bold' }],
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
        'Each tag is the **height** of the part hanging from that weight, counting itself. At 0, both sides are 2 tall. At −3 and at 9, the left side is 1 tall and the right side empty (0).',
        'No side differs by more than 1, and reading inorder gives back [[green|−10, −3, 0, 5, 9]].',
      ],
      note: 'convertSortedArrayToBst returns weight 0.',
      scene: {
        ...tree,
        headline: 'Heights differ by at most 1 everywhere',
        frames: [
          {
            hint: 'Tags show heights. 0 sees 2 and 2; −3 sees 1 and 0; 9 sees 1 and 0.',
            nodes: { '0': 'done', '-3': 'done', '9': 'done', '-10': 'done', '5': 'done' },
            tones: { '0': 'green', '-3': 'green', '9': 'green', '-10': 'green', '5': 'green' },
            tags: { '0': 'h 3', '-3': 'h 2', '9': 'h 2', '-10': 'h 1', '5': 'h 1' },
            say: { text: 'balanced: the mobile does not droop', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'two-trees',
      label: 'Two good trees',
      title: 'A different tree, just as good',
      tone: 'yellow',
      body: [
        'The main way’s lower middle hangs −3 to the **right** of −10. The upper middle flips both small parts: −10 hangs to the [[green|left]] of −3, and 5 to the left of 9.',
        'Both are balanced search trees with exactly these numbers, so either answer is accepted.',
      ],
      note: 'Only the parts with two middles (0..1 and 3..4) come out different; the top, 0, is the same.',
      scene: {
        kind: 'cards',
        headline: 'Same top, mirrored small parts',
        cards: [
          {
            title: 'Lower middle',
            lines: ['top: 0', '−10, with −3 on its right', '5, with 9 on its right'],
            value: '3 tall',
            tone: 'blue',
            icon: 'tree',
          },
          {
            title: 'Upper middle',
            lines: ['top: 0', '−3, with −10 on its left', '9, with 5 on its left'],
            value: '3 tall',
            tone: 'green',
            icon: 'tree',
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
        'build(left, right) is the doodle: an empty part gives nil; otherwise the upper middle weight goes on top, and the two halves build its sides.',
      ],
      note: 'Each number is picked by exactly one call, the one that makes its node.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc convertSortedArrayToBst(nums []int) *TreeNode {\n\tvar build func(int, int) *TreeNode\n\tbuild = func(left int, right int) *TreeNode {\n\t\tif left > right {\n\t\t\treturn nil\n\t\t}\n\t\tmiddle := left + (right-left+1)/2\n\t\tnode := &TreeNode{Val: nums[middle]}\n\t\tnode.Left = build(left, middle-1)\n\t\tnode.Right = build(middle+1, right)\n\t\treturn node\n\t}\n\treturn build(0, len(nums)-1)\n}\n',
        notes: [
          {
            match: 'var build func(int, int) *TreeNode',
            note: 'name the builder first',
            tone: 'purple',
            role: 'setup',
            why: 'Declaring build before its body lets it call itself on each half of the shelf.',
          },
          {
            match: 'build = func(left int, right int) *TreeNode {',
            note: 'build(l, r): one shelf part',
            tone: 'purple',
            role: 'recurse',
            why: 'Two indexes describe a shelf part, so no smaller slices are ever copied.',
          },
          {
            match: 'if left > right {',
            note: 'left passed right: empty part, nil',
            tone: 'red',
            role: 'guard',
            why: 'An empty part has no weight to hang, which is how the spots under -10 and 5 end up empty.',
          },
          {
            match: 'return nil',
            note: 'nothing hangs here',
            tone: 'red',
            role: 'result',
            why: 'A nil child marks the bottom of a branch.',
          },
          {
            match: 'middle := left + (right-left+1)/2',
            note: 'upper middle: 2, then 1, 0, 4, 3',
            tone: 'green',
            role: 'setup',
            why: 'The +1 is the only change from the main way: on an even part it picks the right middle, like -3 in 0..1.',
          },
          {
            match: 'node := &TreeNode{Val: nums[middle]}',
            note: 'hang the middle weight on top',
            tone: 'green',
            role: 'setup',
            why: 'The middle splits the part into halves that differ by at most one weight, which keeps the tree balanced.',
          },
          {
            match: 'node.Left = build(left, middle-1)',
            note: 'left half → left side',
            tone: 'blue',
            role: 'recurse',
            why: 'Every weight left of the middle is smaller, so the left half becomes the left side.',
          },
          {
            match: 'node.Right = build(middle+1, right)',
            note: 'right half → right side',
            tone: 'orange',
            role: 'recurse',
            why: 'The bigger weights go right, keeping the search-tree rule.',
          },
          {
            match: 'return node',
            note: 'this part’s little tree',
            tone: 'green',
            role: 'result',
            why: 'Each call hands its subtree up to the caller, which hangs it as a side.',
          },
          {
            match: 'return build(0, len(nums)-1)',
            note: 'start with the whole shelf',
            tone: 'purple',
            role: 'result',
            why: 'The first call covers every weight, so its node, 0, is the root; an empty shelf gives nil.',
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
