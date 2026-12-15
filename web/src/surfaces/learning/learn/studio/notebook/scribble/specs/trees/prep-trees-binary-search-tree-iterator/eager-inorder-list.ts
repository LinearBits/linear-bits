import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the BST [7, 3, 15, null, null, 9, 20]; the test calls next() while hasNext().
 * Instrumented Go:
 *   Constructor: visit(7) → visit(3) → nil, append 3, nil → append 7 → visit(15) → visit(9) → nil,
 *     append 9, nil → append 15 → visit(20) → nil, append 20, nil.  values = [3 7 9 15 20], index 0.
 *   hasNext (0 < 5) true · next → 3, index 1 · hasNext true · next → 7, index 2 · hasNext true ·
 *   next → 9, index 3 · hasNext true · next → 15, index 4 · hasNext true · next → 20, index 5 ·
 *   hasNext (5 < 5) false.  Values produced: [3, 7, 9, 15, 20]. The list holds all 5 at once.
 */

const bst: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '7', x: 50, y: 6 },
    { id: '3', x: 26, y: 42 },
    { id: '15', x: 74, y: 42 },
    { id: '9', x: 60, y: 80 },
    { id: '20', x: 88, y: 80 },
  ],
  edges: [
    { from: '7', to: '3' },
    { from: '7', to: '15' },
    { from: '15', to: '9' },
    { from: '15', to: '20' },
  ],
};

/** Written-down tags green, waiting-for-their-left-side tags yellow, the tag just written orange. */
function copied(
  written: string[],
  waiting: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of written) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  for (const id of waiting) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones };
}

const list = [3, 7, 9, 15, 20];

const spec: ScribbleSpec = {
  itemId: 'prep-trees-binary-search-tree-iterator',
  solution: {
    approachId: 'eager-inorder-list',
    label: 'Eager inorder list',
    file: 'variants/eager-inorder-list.go',
  },
  title: 'BST Iterator by listing it all first',
  kicker: 'Copy every tag onto a sorted list once, then each press reads the next one',
  steps: [
    {
      id: 'story',
      label: 'The number machine',
      title: 'Smallest first, one at a time',
      tone: 'teal',
      body: [
        'Five number tags hang on a [[teal|search tree]]: smaller numbers always hang to the **left**, bigger ones to the **right**.',
        'Build a machine on top of it. Every press of its button hands out the **next smallest** tag: 3, then 7, then 9…',
      ],
      note: 'Search-tree rule: everything left of a node is smaller than it, everything right is bigger.',
      scene: {
        kind: 'story',
        headline: 'Hand out 3, 7, 9, 15, 20 in order',
        props: [
          { icon: 'tree', label: 'Search tree', sub: 'small ←, big →', tone: 'teal', badge: '5' },
          { icon: 'robot', label: 'Machine', sub: 'two buttons', tone: 'orange' },
          { icon: 'ticket', label: 'Next number', sub: 'smallest left', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'reads', tone: 'faint' },
          { from: 1, to: 2, label: 'next()', tone: 'faint', dashed: true },
        ],
        footer: 'This time the machine writes every tag down first.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The machine has two buttons',
      tone: 'blue',
      body: [
        '[[blue|next()]] hands out the next smallest number that hasn’t been given yet.',
        '[[green|hasNext()]] lights up (true) if at least one number is still waiting, and stays dark (false) when all are given.',
      ],
      note: 'The machine is built once from the tree’s root: that is the Constructor.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the machine answers',
        cards: [
          {
            title: 'next()',
            lines: ['give the next smallest', 'number not given yet'],
            tone: 'blue',
            icon: 'ticket',
          },
          {
            title: 'hasNext()',
            lines: ['any numbers left?', 'true or false'],
            tone: 'green',
            icon: 'bulb',
          },
        ],
        footer: 'Here both buttons are always instant.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A short stack, or the whole list?',
      tone: 'pink',
      body: [
        'The main way keeps only one path down the tree on a stack, and refills it a little on each press.',
        'This way does all the work up front: while the machine is built, it walks the whole tree and writes [[green|every tag]] on a sorted list. After that, each press just reads the next box. The price: the list holds every tag at once.',
      ],
      note: 'n = number of tags, h = height of the tree. Here n = 5 and h = 3.',
      scene: {
        kind: 'cards',
        headline: 'What the machine must remember',
        cards: [
          {
            title: 'Left-path stack',
            lines: ['one path down the tree', 'refill on each next()', 'the main way'],
            value: 'h slots',
            tone: 'blue',
            icon: 'plates',
          },
          {
            title: 'Eager list',
            lines: ['walk the tree once', 'write a sorted list', 'next() reads the list'],
            value: 'n slots',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Every press is instant, but setup reads the whole tree.',
      },
    },
    {
      id: 'idea',
      label: 'Left, me, right',
      title: 'In-order writes them sorted',
      tone: 'orange',
      body: [
        'Visit a tag like this: first its whole **left** side, then write the tag, then its whole **right** side. That order is called in-order.',
        'On a search tree, everything on the left is smaller and everything on the right is bigger, so in-order writes the tags [[green|smallest first]].',
      ],
      note: 'One walk, done once, while the machine is being built.',
      scene: {
        ...bst,
        headline: 'Tags = the order in-order writes them',
        frames: [
          {
            hint: 'Left side, me, right side: 3, then 7, then 9, 15, 20. Exactly sorted.',
            nodes: { '3': 'done', '7': 'done', '9': 'done', '15': 'done', '20': 'done' },
            tones: { '3': 'green', '7': 'green', '9': 'green', '15': 'green', '20': 'green' },
            tags: { '3': '1st', '7': '2nd', '9': '3rd', '15': '4th', '20': '5th' },
            say: { text: 'in-order on a search tree = sorted', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Build the list',
      title: 'Build: copy the tree in order',
      tone: 'green',
      body: [
        'The Constructor calls [[orange|visit]] on the root. Each visit goes left first, writes its own tag on the [[green|list]], then goes right.',
        'Yellow tags are waiting for their left side to finish. Orange is the tag just written; green ones were written earlier.',
      ],
      note: 'An empty child (nil) makes visit return at once.',
      scene: {
        ...bst,
        headline: 'visit: left, write me, right',
        frames: [
          {
            hint: 'visit(7) starts at the top. Before writing 7 it must finish 7’s left side.',
            ...copied([], ['7'], null),
            strip: { label: 'list', items: [] },
            board: [{ label: 'call', value: 'new(root 7)' }],
          },
          {
            hint: 'Go left to 3. Its left is empty, so write 3. Its right is empty too.',
            ...copied([], ['7'], '3'),
            edges: [{ from: '7', to: '3', tone: 'orange', style: 'bold' }],
            strip: { label: 'list', items: ['3'] },
            board: [{ label: 'write', value: '3', tone: 'orange' }],
          },
          {
            hint: 'Back at 7: its left side is finished, so write 7. Now go right, to 15.',
            ...copied(['3'], [], '7'),
            edges: [{ from: '7', to: '15', tone: 'orange' }],
            strip: { label: 'list', items: ['3', '7'] },
            board: [{ label: 'write', value: '7', tone: 'orange' }],
          },
          {
            hint: '15 waits for its left side: 9. 9 has no children, so write 9.',
            ...copied(['3', '7'], ['15'], '9'),
            edges: [{ from: '15', to: '9', tone: 'orange', style: 'bold' }],
            strip: { label: 'list', items: ['3', '7', '9'] },
            board: [{ label: 'write', value: '9', tone: 'orange' }],
          },
          {
            hint: 'Back at 15: left side done, write 15. Then go right, to 20.',
            ...copied(['3', '7', '9'], [], '15'),
            edges: [{ from: '15', to: '20', tone: 'orange' }],
            strip: { label: 'list', items: ['3', '7', '9', '15'] },
            board: [{ label: 'write', value: '15', tone: 'orange' }],
          },
          {
            hint: '20 has no children: write 20. Every tag is on the list, sorted. index = 0.',
            ...copied(['3', '7', '9', '15'], [], '20'),
            strip: { label: 'list', items: ['3', '7', '9', '15', '20'] },
            board: [
              { label: 'write', value: '20', tone: 'orange' },
              { label: 'index', value: '0', tone: 'purple' },
            ],
            say: { text: 'the list is ready before any press', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'press',
      label: 'Press the buttons',
      title: 'Each press reads one box',
      tone: 'blue',
      body: [
        'The tree is never looked at again. A finger called [[purple|index]] points at the next box to hand out.',
        'next() reads that box and moves the finger one box right. hasNext() asks: is the finger still on a box?',
      ],
      note: 'When index runs past the last box, hasNext() says false.',
      scene: {
        kind: 'array',
        headline: 'next() while hasNext()',
        rows: [{ label: 'values', values: list }],
        frames: [
          {
            hint: 'The machine is built: the list is full, index = 0.',
            pointers: [{ at: 0, label: 'index', tone: 'purple' }],
            board: [
              { label: 'call', value: 'new(root 7)' },
              { label: 'gives', value: '—' },
              { label: 'index', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: 'hasNext(): is 0 < 5? Yes, so true.',
            pointers: [{ at: 0, label: 'index', tone: 'purple' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'check', value: '0 < 5' },
            ],
          },
          {
            hint: 'next(): read box 0, which is 3. index moves to 1.',
            pointers: [{ at: 1, label: 'index', tone: 'purple' }],
            marks: [{ from: 0, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: '3', tone: 'orange' },
              { label: 'index', value: '0 → 1', tone: 'purple' },
            ],
          },
          {
            hint: 'hasNext(): 1 < 5, so true.',
            pointers: [{ at: 1, label: 'index', tone: 'purple' }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'check', value: '1 < 5' },
            ],
          },
          {
            hint: 'next(): read box 1, which is 7. index moves to 2.',
            pointers: [{ at: 2, label: 'index', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: '7', tone: 'orange' },
              { label: 'index', value: '1 → 2', tone: 'purple' },
            ],
          },
          {
            hint: 'hasNext(): 2 < 5, so true.',
            pointers: [{ at: 2, label: 'index', tone: 'purple' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'check', value: '2 < 5' },
            ],
          },
          {
            hint: 'next(): read box 2, which is 9. index moves to 3.',
            pointers: [{ at: 3, label: 'index', tone: 'purple' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: '9', tone: 'orange' },
              { label: 'index', value: '2 → 3', tone: 'purple' },
            ],
          },
          {
            hint: 'hasNext(): 3 < 5, so true.',
            pointers: [{ at: 3, label: 'index', tone: 'purple' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'check', value: '3 < 5' },
            ],
          },
          {
            hint: 'next(): read box 3, which is 15. index moves to 4.',
            pointers: [{ at: 4, label: 'index', tone: 'purple' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: '15', tone: 'orange' },
              { label: 'index', value: '3 → 4', tone: 'purple' },
            ],
          },
          {
            hint: 'hasNext(): 4 < 5, so true.',
            pointers: [{ at: 4, label: 'index', tone: 'purple' }],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'check', value: '4 < 5' },
            ],
          },
          {
            hint: 'next(): read box 4, which is 20. index moves to 5, past the last box.',
            pointers: [{ at: 5, label: 'index', tone: 'purple' }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: '20', tone: 'orange' },
              { label: 'index', value: '4 → 5', tone: 'purple' },
            ],
          },
          {
            hint: 'hasNext(): is 5 < 5? No, so false. The test stops pressing.',
            pointers: [{ at: 5, label: 'index', tone: 'purple' }],
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'false', tone: 'red' },
              { label: 'check', value: '5 < 5: no' },
            ],
            say: { text: 'next() gave 3, 7, 9, 15, 20', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Every number, smallest first',
      tone: 'pink',
      body: [
        'The five next() presses gave [[pink|3, 7, 9, 15, 20]]: every tag once, in sorted order — the same as the main way.',
        'Every press was instant. But the list held all **5** tags from the start, where the main way’s stack never held more than 2.',
      ],
      note: 'All the tree work happened once, inside the Constructor.',
      scene: {
        kind: 'array',
        headline: 'What next() handed out',
        rows: [{ label: 'next()', values: list }],
        frames: [
          {
            hint: 'Sorted, with no tag missing and no tag twice.',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [
              { label: 'presses', value: '5 next, 6 hasNext' },
              { label: 'list size', value: '5 (every tag)', tone: 'green' },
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
        'The machine is a list and a finger. The Constructor fills the list with one in-order visit; Next reads a box and moves the finger; HasNext checks the finger is still on a box.',
      ],
      note: 'No pointers into the tree are kept once the list is built.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\ntype BSTIterator struct {\n\tvalues []int\n\tindex  int\n}\n\nfunc Constructor(root *TreeNode) BSTIterator {\n\titerator := BSTIterator{}\n\tvar visit func(*TreeNode)\n\tvisit = func(node *TreeNode) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tvisit(node.Left)\n\t\titerator.values = append(iterator.values, node.Val)\n\t\tvisit(node.Right)\n\t}\n\tvisit(root)\n\treturn iterator\n}\n\nfunc (it *BSTIterator) Next() int {\n\tvalue := it.values[it.index]\n\tit.index++\n\treturn value\n}\n\nfunc (it *BSTIterator) HasNext() bool {\n\treturn it.index < len(it.values)\n}\n',
        notes: [
          {
            match: 'values []int',
            note: 'the sorted list of every tag',
            tone: 'green',
            role: 'setup',
            why: 'The whole answer is stored up front, so the machine never has to look at the tree again.',
          },
          {
            match: 'index  int',
            note: 'the finger: next box to hand out',
            tone: 'purple',
            role: 'setup',
            why: 'One number is all the state a press needs once the list exists: where to read next.',
          },
          {
            match: 'iterator := BSTIterator{}',
            note: 'an empty list, finger at 0',
            tone: 'green',
            role: 'setup',
            why: 'The machine starts blank; the in-order walk below fills its list before anyone presses a button.',
          },
          {
            match: 'var visit func(*TreeNode)',
            note: 'name the walker first',
            tone: 'yellow',
            role: 'setup',
            why: 'Go needs the name declared before the function body so visit can call itself.',
          },
          {
            match: 'visit = func(node *TreeNode) {',
            note: 'visit: left, me, right',
            tone: 'yellow',
            role: 'recurse',
            why: 'A closure can append straight into iterator.values, so no list has to be passed around.',
          },
          {
            match: 'if node == nil {',
            note: 'an empty spot: nothing to write',
            tone: 'teal',
            role: 'guard',
            why: 'Every leaf has two nil children; stopping here is what ends each branch of the walk.',
          },
          {
            match: 'return',
            note: 'go back up',
            tone: 'teal',
            role: 'guard',
            why: 'Nothing to copy below an empty spot, so this visit ends at once.',
          },
          {
            match: 'visit(node.Left)',
            note: 'left side first…',
            tone: 'yellow',
            role: 'recurse',
            why: 'Everything on the left is smaller, so it must be written before this tag: 3 before 7.',
          },
          {
            match: 'iterator.values = append(iterator.values, node.Val)',
            note: '…then write me…',
            tone: 'orange',
            role: 'push',
            why: 'Writing the tag between its two sides is what makes the list come out sorted: 3, 7, 9, 15, 20.',
          },
          {
            match: 'visit(node.Right)',
            note: '…then the right side',
            tone: 'yellow',
            role: 'recurse',
            why: 'The bigger tags go after this one, so the right side is copied last.',
          },
          {
            match: 'visit(root)',
            note: 'build: copy the whole tree once',
            tone: 'green',
            role: 'recurse',
            why: 'All the tree work happens here, once; this is the O(n) price paid before the first press.',
          },
          {
            match: 'return iterator',
            note: 'the machine, list full',
            tone: 'green',
            role: 'result',
            why: 'The machine leaves the Constructor holding all 5 tags, finger on the first box.',
          },
          {
            match: 'value := it.values[it.index]',
            note: 'read the box under the finger',
            tone: 'orange',
            role: 'lookup',
            why: 'The list is already sorted, so the next smallest tag is simply the next box: an O(1) press.',
          },
          {
            match: 'it.index++',
            note: 'move the finger one box right',
            tone: 'purple',
            role: 'move',
            why: 'Moving the finger means the same tag is never handed out twice.',
          },
          {
            match: 'return value',
            note: 'hand out the tag',
            tone: 'blue',
            role: 'result',
            why: 'next() gives back the tag it read: 3, then 7, then 9…',
          },
          {
            match: 'return it.index < len(it.values)',
            note: 'finger still on a box? then true',
            tone: 'green',
            role: 'compare',
            why: 'With the list in hand, "anything left?" is just a comparison: at index 5 of 5 it says false.',
          },
        ],
        cost: {
          time: 'one walk to build → O(n); every press → O(1)',
          space: 'the list holds every tag → O(n)',
        },
      },
    },
  ],
};

export default spec;
