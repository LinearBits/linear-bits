import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5] → [ [4, 5, 3], [2], [1] ] (same as the reference).
 * (1 on top; 2 left, 3 right; 4 and 5 under 2.)
 * Instrumented Go (successive-leaf-pruning.go), node visits counted as "looks":
 *   round 1: trim 1 (not leaf) → trim 2 (not leaf) → 4 leaf, 2.Left = nil → 5 leaf, 2.Right = nil
 *            → 2 stays → 3 leaf, 1.Right = nil → 1 stays.   basket [4 5 3], 5 looks
 *   round 2: trim 1 (has 2) → 2 leaf now, 1.Left = nil → 1.Right is nil already.  basket [2], 7 looks
 *   round 3: trim 1 → leaf, root = nil.   basket [1], 8 looks
 *   findLeaves = [ [4 5 3], [2], [1] ]; the caller's node 1 is left with no children.
 * A chain of 5 nodes takes 5 rounds and 15 looks (5 + 4 + 3 + 2 + 1).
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

type Edge = NonNullable<GraphFrame['edges']>[number];
const cut = (from: string, to: string): Edge => ({ from, to, tone: 'red', style: 'cross' });

const spec: ScribbleSpec = {
  itemId: 'prep-trees-find-leaves-of-binary-tree',
  solution: {
    approachId: 'successive-leaf-pruning',
    label: 'Successive leaf pruning',
    file: 'variants/successive-leaf-pruning.go',
  },
  title: 'Find Leaves by really plucking',
  kicker: 'Walk the tree, snip every leaf, and walk it again until nothing is left',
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
        footer: 'This time we do exactly that: really pluck, round by round.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Work out heights, or really pluck?',
      tone: 'pink',
      body: [
        'The main way never cuts anything: one bottom-up walk works out each node’s **height**, and the height says which basket the node belongs in.',
        'This way does just what the story says: walk the tree, [[orange|snip off]] every leaf, and walk it again until nothing is left. Easy to trust, but the top nodes get walked every round, up to h rounds: O(n·h). And it cuts up the tree.',
      ],
      note: 'Same baskets either way: [4, 5, 3], then [2], then [1].',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill the baskets',
        cards: [
          {
            title: 'Height walk',
            lines: ['one walk, bottom-up', 'leaf h0, parent h1…', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Really pluck',
            lines: ['walk the tree, snip leaves', 'repeat until it is empty', 'cuts up the tree'],
            value: 'O(n·h)',
            tone: 'green',
            icon: 'tree',
            wins: true,
          },
        ],
        footer: 'Here we follow the real plucking.',
      },
    },
    {
      id: 'trim',
      label: 'One trim',
      title: 'A leaf answers “nil”, and its link is cut',
      tone: 'orange',
      body: [
        'trim(node) gives back what should still hang in that spot **after** this round. A leaf drops into the basket and gives back [[red|nil]], so its parent’s link is cut.',
        'Any other node trims both children, keeps whatever they give back, and gives back **itself**: “I am still here.”',
      ],
      note: 'The parent writes the answer straight into its link: node.Left = trim(node.Left, …).',
      scene: {
        ...tree,
        headline: 'Zoom in: trim(2) in round 1',
        frames: [
          {
            hint: 'trim(2): 2 has children, so it is not a leaf. It trims each child in turn.',
            nodes: { '2': 'current', '4': 'frontier', '5': 'frontier' },
            tones: { '2': 'orange', '4': 'orange', '5': 'orange' },
          },
          {
            hint: '4 has no children: into the basket. It answers nil, so 2.Left = nil.',
            nodes: { '2': 'current', '4': 'done', '5': 'frontier' },
            tones: { '2': 'orange', '4': 'green', '5': 'orange' },
            edges: [cut('2', '4')],
            board: [{ label: 'basket', value: '4', tone: 'green' }],
          },
          {
            hint: '5 too: basket, nil, 2.Right = nil. 2 gives back itself: it stays, now a bare node.',
            hide: ['4'],
            nodes: { '2': 'current', '5': 'done' },
            tones: { '2': 'orange', '5': 'green' },
            edges: [cut('2', '5')],
            board: [{ label: 'basket', value: '4, 5', tone: 'green' }],
            say: { text: 'nil = snipped; itself = stays', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'round-1',
      label: 'Round 1',
      title: 'Round 1: snip 4, 5 and 3',
      tone: 'green',
      body: [
        'trim(1) walks the whole tree, left side first. Every node it **looks at** is counted on the board: that count is the real cost of this method.',
      ],
      note: 'The strip is this round’s basket.',
      scene: {
        ...tree,
        headline: 'Round 1: trim(1)',
        frames: [
          {
            hint: 'trim(1): not a leaf. Trim its left side first: 2.',
            nodes: { '1': 'current' },
            tones: { '1': 'orange' },
            strip: { label: 'basket', items: [] },
            board: [
              { label: 'round', value: '1' },
              { label: 'looks', value: '1' },
            ],
          },
          {
            hint: 'trim(2): not a leaf either. Trim its left: 4.',
            nodes: { '1': 'visited', '2': 'current' },
            tones: { '2': 'orange' },
            strip: { label: 'basket', items: [] },
            board: [
              { label: 'round', value: '1' },
              { label: 'looks', value: '2' },
            ],
          },
          {
            hint: '4 is a leaf: into the basket. It answers nil, so 2.Left = nil.',
            nodes: { '1': 'visited', '2': 'visited', '4': 'current' },
            tones: { '4': 'green' },
            edges: [cut('2', '4')],
            strip: { label: 'basket', items: ['4'] },
            board: [
              { label: 'round', value: '1' },
              { label: 'looks', value: '3' },
            ],
          },
          {
            hint: '5 is a leaf: into the basket, and 2.Right = nil. 2 stays.',
            hide: ['4'],
            nodes: { '1': 'visited', '2': 'visited', '5': 'current' },
            tones: { '5': 'green' },
            edges: [cut('2', '5')],
            strip: { label: 'basket', items: ['4', '5'] },
            board: [
              { label: 'round', value: '1' },
              { label: 'looks', value: '4' },
            ],
          },
          {
            hint: 'Back at 1, trim its right: 3 is a leaf. Into the basket, and 1.Right = nil.',
            hide: ['4', '5'],
            nodes: { '1': 'visited', '2': 'visited', '3': 'current' },
            tones: { '3': 'green' },
            edges: [cut('1', '3')],
            strip: { label: 'basket', items: ['4', '5', '3'] },
            board: [
              { label: 'round', value: '1' },
              { label: 'looks', value: '5' },
            ],
          },
          {
            hint: 'Round 1 done: basket [4, 5, 3]. What is left is 1 with 2 hanging under it.',
            hide: ['4', '5', '3'],
            nodes: { '1': 'visited', '2': 'visited' },
            strip: { label: 'basket', items: ['4', '5', '3'] },
            board: [
              { label: 'round', value: '1' },
              { label: 'looks', value: '5' },
            ],
            say: { text: 'basket 1: 4, 5, 3', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'rounds-2-3',
      label: 'Rounds 2 and 3',
      title: 'Walk again: 2 is a leaf now, then 1',
      tone: 'purple',
      body: [
        'The loop runs trim(1) again on what is left. Node 1 gets [[purple|looked at again]] every round, even though it only falls in the last one.',
      ],
      note: 'The looks keep adding up: 5 in round 1, 2 in round 2, 1 in round 3.',
      scene: {
        ...tree,
        headline: 'Rounds 2 and 3',
        frames: [
          {
            hint: 'Round 2: trim(1). 1 still has 2 under it, so it is not a leaf. Trim its left: 2.',
            hide: ['4', '5', '3'],
            nodes: { '1': 'current', '2': 'visited' },
            tones: { '1': 'orange' },
            strip: { label: 'basket', items: [] },
            board: [
              { label: 'round', value: '2' },
              { label: 'looks', value: '6' },
            ],
          },
          {
            hint: '2 has nothing under it now: a leaf! Into the basket, and 1.Left = nil.',
            hide: ['4', '5', '3'],
            nodes: { '1': 'visited', '2': 'current' },
            tones: { '2': 'orange' },
            edges: [cut('1', '2')],
            strip: { label: 'basket', items: ['2'] },
            board: [
              { label: 'round', value: '2' },
              { label: 'looks', value: '7' },
            ],
          },
          {
            hint: '1’s right is already empty: trim(nil) just answers nil. Round 2 basket: [2].',
            hide: ['4', '5', '3', '2'],
            nodes: { '1': 'visited' },
            strip: { label: 'basket', items: ['2'] },
            board: [
              { label: 'round', value: '2' },
              { label: 'looks', value: '7' },
            ],
            say: { text: 'basket 2: 2', tone: 'orange' },
          },
          {
            hint: 'Round 3: trim(1). No children now: a leaf. Into the basket, and root becomes nil.',
            hide: ['4', '5', '3', '2'],
            nodes: { '1': 'current' },
            tones: { '1': 'purple' },
            strip: { label: 'basket', items: ['1'] },
            board: [
              { label: 'round', value: '3' },
              { label: 'looks', value: '8' },
            ],
            say: { text: 'root is nil: the loop stops', tone: 'purple' },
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
        'The baskets, first round first: [[green|4, 5, 3]], then [[orange|2]], then [[purple|1]]. The same groups the height walk finds.',
        'But the tree paid for it: every link was cut, so the caller’s node 1 now has no children at all.',
      ],
      note: 'findLeaves([1, 2, 3, 4, 5]) → [ [4, 5, 3], [2], [1] ].',
      scene: {
        kind: 'array',
        headline: 'result, one row per round',
        showIndex: false,
        rows: [
          { label: 'round 1', values: [4, 5, 3] },
          { label: 'round 2', values: [2] },
          { label: 'round 3', values: [1] },
        ],
        frames: [
          {
            hint: 'One basket per trip through the tree, in the order the rounds ran.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
              { row: 2, from: 0, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'rounds', value: '3' },
              { label: 'looks', value: '8' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many looks',
      title: 'Long chains make it slow',
      tone: 'yellow',
      body: [
        'Each round walks everything still in the tree. A bushy tree loses many leaves per round, so it needs few rounds. A long **chain** loses one node per round: n rounds, about n × n / 2 looks.',
        'The height walk looks at each node once: 5 looks here, 1,000 for a chain of 1,000.',
      ],
      note: 'Rounds = height + 1, so the cost is about n × h.',
      scene: {
        kind: 'growth',
        headline: 'Looks at nodes when we really pluck',
        rows: [
          { left: 'this tree', right: '5 + 2 + 1 = 8 looks' },
          { left: 'chain of 5', right: '5+4+3+2+1 = 15' },
          { left: 'chain of 1,000', right: '500,500 looks' },
          { left: 'chain of 100k', right: '~5 billion looks' },
        ],
        mood: 'worried',
        footer: 'Height walk: 5, 5, 1,000 and 100,000 looks.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'trim snips this round’s leaves and gives back what is left. The loop calls it on the root until the root itself comes back nil, saving one basket per round.',
      ],
      note: 'node.Left = trim(node.Left, …) is the snip: a plucked leaf’s spot becomes nil.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc findLeaves(root *TreeNode) [][]int {\n\tresult := [][]int{}\n\tvar trim func(*TreeNode, *[]int) *TreeNode\n\ttrim = func(node *TreeNode, leaves *[]int) *TreeNode {\n\t\tif node == nil {\n\t\t\treturn nil\n\t\t}\n\t\tif node.Left == nil && node.Right == nil {\n\t\t\t*leaves = append(*leaves, node.Val)\n\t\t\treturn nil\n\t\t}\n\t\tnode.Left = trim(node.Left, leaves)\n\t\tnode.Right = trim(node.Right, leaves)\n\t\treturn node\n\t}\n\tfor root != nil {\n\t\tlayer := []int{}\n\t\troot = trim(root, &layer)\n\t\tresult = append(result, layer)\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'result := [][]int{}',
            note: 'the list of baskets',
            tone: 'blue',
            role: 'setup',
            why: 'One basket per round, added in the order the rounds happen.',
          },
          {
            match: 'var trim func(*TreeNode, *[]int) *TreeNode',
            note: 'name the snipper first',
            tone: 'orange',
            role: 'setup',
            why: 'Declaring trim before its body lets it call itself on each child.',
          },
          {
            match: 'trim = func(node *TreeNode, leaves *[]int) *TreeNode {',
            note: 'trim: what still hangs here?',
            tone: 'orange',
            role: 'recurse',
            why: 'Returning the node or nil lets the parent cut the link by just storing the answer.',
          },
          {
            match: 'if node == nil {',
            note: 'nothing here?',
            tone: 'yellow',
            role: 'guard',
            why: 'Snipped spots stay nil; trim must not look inside them.',
          },
          {
            match: 'return nil',
            note: 'empty spot stays empty',
            tone: 'yellow',
            role: 'result',
            why: 'An empty spot has nothing to pluck.',
          },
          {
            match: 'if node.Left == nil && node.Right == nil {',
            note: 'a leaf right now?',
            tone: 'green',
            role: 'compare',
            why: 'A node is a leaf only after this round’s snips below it, like 2 in round 2.',
          },
          {
            match: '*leaves = append(*leaves, node.Val)',
            note: 'into this round’s basket',
            tone: 'green',
            role: 'push',
            why: 'Every leaf of this round lands in the same basket: 4, 5, 3.',
          },
          {
            match: 'return nil',
            note: 'snipped: the parent gets nil',
            tone: 'red',
            role: 'result',
            why: 'The parent stores this nil in its link, so the leaf is really cut off the tree.',
          },
          {
            match: 'node.Left = trim(node.Left, leaves)',
            note: 'trim the left, keep what is left',
            tone: 'orange',
            role: 'recurse',
            why: 'Storing the answer is the snip: the caller’s tree is changed for good.',
          },
          {
            match: 'node.Right = trim(node.Right, leaves)',
            note: 'then the right',
            tone: 'orange',
            role: 'recurse',
            why: 'Both sides get trimmed in the same round, so 3 joins 4 and 5.',
          },
          {
            match: 'return node',
            note: 'not a leaf: I stay',
            tone: 'purple',
            role: 'result',
            why: 'This node waits for a later round, but it is looked at again every time: O(n·h).',
          },
          {
            match: 'for root != nil {',
            note: 'one round per loop, until empty',
            tone: 'blue',
            role: 'loop',
            why: 'Each round walks everything still left, so the top nodes are walked again and again.',
          },
          {
            match: 'layer := []int{}',
            note: 'a fresh basket',
            tone: 'pink',
            role: 'setup',
            why: 'Each round gets its own basket.',
          },
          {
            match: 'root = trim(root, &layer)',
            note: 'snip every current leaf',
            tone: 'green',
            role: 'recurse',
            why: 'When the root itself is a leaf, trim gives back nil and the loop ends.',
          },
          {
            match: 'result = append(result, layer)',
            note: 'save this round’s basket',
            tone: 'pink',
            role: 'push',
            why: 'Baskets come out in round order: [4 5 3], [2], [1].',
          },
          {
            match: 'return result',
            note: 'baskets, first round first',
            tone: 'pink',
            role: 'result',
            why: 'The same groups the height walk finds, but the tree has been cut apart.',
          },
        ],
        cost: {
          time: 'up to h + 1 rounds, each walks what is left → O(n·h)',
          space: 'n values in the baskets, plus recursion → O(n)',
        },
      },
    },
  ],
};

export default spec;
