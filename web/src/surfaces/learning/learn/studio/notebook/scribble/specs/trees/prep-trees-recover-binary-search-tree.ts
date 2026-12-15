import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the BST [4, 2, 6, 1, 3, 5, 7] with 2 and 6 swapped → [4, 6, 2, 1, 3, 5, 7].
 * recoverTree fixes it back to [4, 2, 6, 1, 3, 5, 7].
 * Instrumented catalog solution, one line per in-order visit:
 *   #1 node 1  prev -   ok                first -  second -
 *   #2 node 6  prev 1   ok                first -  second -
 *   #3 node 3  prev 6   dip (6 > 3)       first 6  second 3
 *   #4 node 4  prev 3   ok                first 6  second 3
 *   #5 node 5  prev 4   ok                first 6  second 3
 *   #6 node 2  prev 5   dip (5 > 2)       first 6  second 2
 *   #7 node 7  prev 2   ok                first 6  second 2
 *   swap first and second → 6 and 2 trade numbers.
 * Neighbour swap check ([3, 2, 6, 1, 4, 5, 7], 3 and 4 swapped): in-order 1 2 4 3 5 6 7,
 *   one dip 4 > 3 → first 4, second 3, swap → [4, 2, 6, 1, 3, 5, 7].
 * Node ids are the numbers on the broken tree; the last frames relabel 6 and 2 after the swap.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '4', x: 50, y: 6 },
    { id: '6', x: 28, y: 42 },
    { id: '2', x: 72, y: 42 },
    { id: '1', x: 14, y: 80 },
    { id: '3', x: 40, y: 80 },
    { id: '5', x: 60, y: 80 },
    { id: '7', x: 86, y: 80 },
  ],
  edges: [
    { from: '4', to: '6' },
    { from: '4', to: '2' },
    { from: '6', to: '1' },
    { from: '6', to: '3' },
    { from: '2', to: '5' },
    { from: '2', to: '7' },
  ],
};

const ORDER = ['1', '6', '3', '4', '5', '2', '7'];

/** In-order visit number k (1-based): earlier nodes done with their visit tag, node k current. */
function visit(
  k: number,
  hint: string,
  prev: string,
  first: string,
  second: string,
  extra: Pick<GraphFrame, 'say' | 'edges'> = {},
): GraphFrame {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  ORDER.slice(0, k).forEach((id, i) => {
    nodes[id] = i === k - 1 ? 'current' : 'done';
    tags[id] = `#${i + 1}`;
  });
  if (first !== '-') tones[first] = 'red';
  if (second !== '-') tones[second] = 'orange';
  return {
    hint,
    nodes,
    tags,
    tones,
    ...extra,
    board: [
      { label: 'now', value: ORDER[k - 1] ?? '-' },
      { label: 'prev', value: prev },
      { label: 'first', value: first, tone: 'red' },
      { label: 'second', value: second, tone: 'orange' },
    ],
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-recover-binary-search-tree',
  title: 'How Recover BST works',
  kicker: 'A prankster swapped two number tags. Walk the tree in order and spot the dips',
  steps: [
    {
      id: 'story',
      label: 'Two swapped tags',
      title: 'Someone swapped two tags',
      tone: 'teal',
      body: [
        'A tidy number tree keeps a rule: everything down-left of a tag is **smaller**, everything down-right is **bigger**. That is a binary search tree.',
        'Last night a prankster swapped [[red|two tags]]. Find them and swap them back, without moving a single branch.',
      ],
      note: 'Exactly two tags were swapped, and every number on the tree is different.',
      scene: {
        kind: 'story',
        headline: 'Tree [4, 6, 2, 1, 3, 5, 7]',
        props: [
          { icon: 'tree', label: 'Number tree', sub: '7 tags', tone: 'teal', badge: '7' },
          { icon: 'person', label: 'Prankster', sub: 'swapped 2 tags', tone: 'red' },
          { icon: 'magnifier', label: 'You', sub: 'find and fix', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'swap!', tone: 'red', dashed: true },
          { from: 2, to: 0, label: 'fix it', tone: 'faint' },
        ],
        footer: 'The branches stay put. Only two numbers move.',
      },
    },
    {
      id: 'sorted-line',
      label: 'The sorted line',
      title: 'Read the tree left to right',
      tone: 'blue',
      body: [
        'Read a tidy tree **in order**: left side, then the tag, then the right side. The numbers come out sorted: 1, 2, 3, 4, 5, 6, 7.',
        'Swap 2 and 6 and read again. Now the line has [[red|dips]]: places where a bigger number comes right before a smaller one.',
      ],
      note: 'A dip is the only clue we need. A sorted line has none.',
      scene: {
        kind: 'array',
        headline: 'The tree read in order',
        rows: [{ label: 'in order', values: [1, 2, 3, 4, 5, 6, 7] }],
        frames: [
          {
            hint: 'The tidy tree [4, 2, 6, 1, 3, 5, 7] reads 1 to 7, always going up.',
            marks: [{ from: 0, to: 6, tone: 'green', style: 'done' }],
          },
          {
            hint: 'The prankster swaps 2 and 6. The broken tree reads 1, 6, 3, 4, 5, 2, 7.',
            values: [[1, 6, 3, 4, 5, 2, 7]],
            marks: [
              { from: 1, tone: 'red', style: 'ring' },
              { from: 5, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 1, to: 5, tone: 'red', label: 'swapped', both: true }],
          },
          {
            hint: 'Two dips: 6 before 3, and 5 before 2. The swapped tags hide inside them.',
            marks: [
              { from: 1, to: 2, tone: 'orange', style: 'bracket' },
              { from: 4, to: 5, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'dip 1', value: '6 > 3', tone: 'orange' },
              { label: 'dip 2', value: '5 > 2', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'obvious',
      label: 'Copy and sort?',
      title: 'Copy, sort, write back?',
      tone: 'pink',
      body: [
        'One fix: copy all seven numbers into a list, sort it, and write them back in order. It works, but it needs a whole extra list and a sort.',
        'Smarter: walk the tree in order once and keep three bookmarks: [[blue|prev]] (the last tag seen), [[red|first]] and [[orange|second]].',
      ],
      note: 'The dips tell us exactly which two tags to trade. Nothing else needs touching.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fix the tree',
        cards: [
          {
            title: 'Copy and sort',
            lines: ['list every number', 'sort the list', 'write all back'],
            value: 'n log n',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Spot the dips',
            lines: ['one in-order walk', 'three bookmarks', 'swap just two tags'],
            value: 'n',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Both visit every tag; only one needs no extra list.',
      },
    },
    {
      id: 'dip-rule',
      label: 'The dip rule',
      title: 'Big one from the first dip',
      tone: 'orange',
      body: [
        'In dip 1 (6 > 3) the too-big number 6 jumped **left**, so the culprit is the bigger one: [[red|first = prev]].',
        'In dip 2 (5 > 2) the too-small 2 jumped **right**, so the culprit is the smaller one: [[orange|second = node]]. Set second at **every** dip; the last one wins.',
      ],
      note: 'Why every dip? If the two swapped tags sit side by side in the line, there is only one dip.',
      scene: {
        kind: 'cards',
        headline: 'Two dips, or just one',
        cards: [
          {
            title: '2 and 6 swapped',
            lines: ['line 1 6 3 4 5 2 7', 'dips 6>3 and 5>2', 'first 6, second 2'],
            tone: 'orange',
            icon: 'tree',
          },
          {
            title: '3 and 4 swapped',
            lines: ['line 1 2 4 3 5 6 7', 'one dip: 4 > 3', 'first 4, second 3'],
            tone: 'purple',
            icon: 'tree',
          },
        ],
        footer: 'One dip: both culprits are in it, side by side.',
      },
    },
    {
      id: 'walk',
      label: 'The in-order walk',
      title: 'Walk the tree, watch for dips',
      tone: 'green',
      body: [
        'Go left as far as you can, visit the tag, then go right. Tags show the visit number. At each visit compare with [[blue|prev]]: bigger than prev is fine, smaller is a dip.',
        'After the visit, prev moves to this tag.',
      ],
      note: 'The walk is a recursive function: inorder(left), visit, inorder(right).',
      scene: {
        ...tree,
        headline: 'Tags = in-order visit number',
        frames: [
          {
            hint: 'Start: no tag visited yet. All three bookmarks are empty.',
            board: [
              { label: 'prev', value: '-' },
              { label: 'first', value: '-', tone: 'red' },
              { label: 'second', value: '-', tone: 'orange' },
            ],
          },
          visit(1, 'Go left from 4 to 6 to 1. Visit 1: nothing before it, no dip.', '-', '-', '-'),
          visit(2, 'Back up to 6. prev is 1, and 1 < 6: still going up.', '1', '-', '-'),
          visit(
            3,
            'Visit 3: prev is 6, and 6 > 3. First dip! first = 6, second = 3.',
            '6',
            '6',
            '3',
            {
              edges: [{ from: '6', to: '3', tone: 'red', style: 'bold' }],
            },
          ),
          visit(4, 'Up to the top, 4. prev is 3, and 3 < 4: fine.', '3', '6', '3'),
          visit(5, 'Over to the right side, down to 5. prev 4 < 5: fine.', '4', '6', '3'),
          visit(6, 'Visit 2: prev is 5, and 5 > 2. Second dip! second becomes 2.', '5', '6', '2', {
            edges: [{ from: '2', to: '5', tone: 'orange', style: 'bold' }],
            say: { text: 'first stays 6; second moves from 3 to 2', tone: 'orange' },
          }),
          visit(7, 'Visit 7: prev 2 < 7, fine. The walk is over.', '2', '6', '2'),
        ],
      },
    },
    {
      id: 'answer',
      label: 'Swap them back',
      title: 'Trade the numbers of first and second',
      tone: 'pink',
      body: [
        'first is the tag reading 6, second is the tag reading 2. Swap just their **numbers**: the branches never move.',
        'The tree is **[4, 2, 6, 1, 3, 5, 7]** again, and reads 1 to 7 in order.',
      ],
      note: 'recoverTree returns nothing: it fixes the tree in place.',
      scene: {
        ...tree,
        headline: 'Swap the numbers, keep the branches',
        frames: [
          {
            hint: 'first (red) reads 6, second (orange) reads 2.',
            nodes: { '6': 'current', '2': 'current' },
            tones: { '6': 'red', '2': 'orange' },
            board: [
              { label: 'first', value: '6', tone: 'red' },
              { label: 'second', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'Swap: the left tag now reads 2, the right one 6. Every rule holds again.',
            nodes: {
              '4': 'done',
              '6': 'done',
              '2': 'done',
              '1': 'done',
              '3': 'done',
              '5': 'done',
              '7': 'done',
            },
            tones: { '6': 'green', '2': 'green' },
            labels: { '6': '2', '2': '6' },
            board: [
              { label: 'tree', value: '[4,2,6,1,3,5,7]', tone: 'green' },
              { label: 'in order', value: '1 2 3 4 5 6 7' },
            ],
            say: { text: '2 < 4 < 6: left smaller, right bigger', tone: 'green' },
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
        'A recursive in-order walk with three bookmarks. The dip test is one comparison with prev; the fix is one swap at the end.',
      ],
      note: 'Only the recursion uses memory: one frame per level of the tree.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc recoverTree(root *TreeNode) {\n\tvar first, second, prev *TreeNode\n\tvar inorder func(node *TreeNode)\n\tinorder = func(node *TreeNode) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tinorder(node.Left)\n\t\tif prev != nil && prev.Val > node.Val {\n\t\t\tif first == nil {\n\t\t\t\tfirst = prev\n\t\t\t}\n\t\t\tsecond = node\n\t\t}\n\t\tprev = node\n\t\tinorder(node.Right)\n\t}\n\tinorder(root)\n\tfirst.Val, second.Val = second.Val, first.Val\n}\n',
        notes: [
          {
            match: 'var first, second, prev *TreeNode',
            note: 'three bookmarks, all empty',
            tone: 'blue',
            role: 'setup',
            why: 'Fixing the tree only needs the two culprits and the last tag seen, not a copied list.',
          },
          {
            match: 'var inorder func(node *TreeNode)',
            note: 'name the walker first',
            tone: 'green',
            role: 'setup',
            why: 'Go needs the name declared before the walker can call itself.',
          },
          {
            match: 'inorder = func(node *TreeNode) {',
            note: 'visit tags left to right',
            tone: 'green',
            role: 'recurse',
            why: 'An in-order walk of a tidy tree reads sorted numbers, so a swap shows up as dips.',
          },
          {
            match: 'if node == nil {',
            note: 'no tag here?',
            tone: 'yellow',
            role: 'guard',
            why: 'Empty spots under the bottom tags end that branch.',
          },
          {
            match: 'return',
            note: 'go back',
            tone: 'yellow',
            role: 'guard',
            why: 'Nothing to compare at an empty spot.',
          },
          {
            match: 'inorder(node.Left)',
            note: 'left side first: the smaller tags',
            tone: 'green',
            role: 'recurse',
            why: 'Smaller tags must be read before this one.',
          },
          {
            match: 'if prev != nil && prev.Val > node.Val',
            note: 'a dip: bigger before smaller',
            tone: 'orange',
            role: 'compare',
            why: 'In sorted order each number beats the one before; 6 before 3 breaks that.',
          },
          {
            match: 'if first == nil {',
            note: 'the first dip?',
            tone: 'red',
            role: 'guard',
            why: 'Only the first dip names the too-big culprit; later dips must not overwrite it.',
          },
          {
            match: 'first = prev',
            note: 'first dip: the big one (6)',
            tone: 'red',
            role: 'store',
            why: 'The too-big 6 jumped left, so it is the bigger number of dip 1.',
          },
          {
            match: 'second = node',
            note: 'every dip: the small one (3, then 2)',
            tone: 'orange',
            role: 'store',
            why: 'The last dip names the too-small 2; with neighbours swapped there is only one dip, and 3 stays.',
          },
          {
            match: 'prev = node',
            note: 'move the prev bookmark',
            tone: 'blue',
            role: 'update',
            why: 'The next tag is compared with this one.',
          },
          {
            match: 'inorder(node.Right)',
            note: 'then the bigger tags',
            tone: 'green',
            role: 'recurse',
            why: 'Tags on the right come after this one in order.',
          },
          {
            match: 'inorder(root)',
            note: 'walk the whole tree',
            tone: 'green',
            role: 'recurse',
            why: 'One walk finds both culprits.',
          },
          {
            match: 'first.Val, second.Val = second.Val, first.Val',
            note: 'swap the two numbers back',
            tone: 'pink',
            role: 'move',
            why: 'Only the numbers were swapped, so trading them back fixes the tree without moving a branch.',
          },
        ],
        cost: {
          time: 'every tag visited once → O(n)',
          space: 'the recursion, one call per level → O(h)',
        },
      },
    },
  ],
};

export default spec;
