import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [3, 1, 4, 3, null, 1, 5] → 4 good nodes (same as the reference).
 *   3 on top; 1 (left) and 4 (right) under it; 3 under the 1 (left);
 *   1 (left) and 5 (right) under the 4. Node ids a–f, labelled with their values.
 * A card "v:m" = a stack entry: node v carrying path max m.
 * Instrumented Go (iterative-depth-first.go):
 *   start                      pile [3:3]
 *   pop a 3:3  good  count 1   push right 4:3, left 1:3   pile [4:3 1:3]
 *   pop b 1:3  not   count 1   push left 3:3              pile [4:3 3:3]
 *   pop d 3:3  good  count 2   no children                pile [4:3]
 *   pop c 4:3  good  count 3   max 4; push 5:4, 1:4       pile [5:4 1:4]
 *   pop e 1:4  not   count 3                              pile [5:4]
 *   pop f 5:4  good  count 4                              pile []
 *   goodNodes = 4. (Pushing left before right instead pops 3, 4, 5, 1, 1, 3 and still counts 4.)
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

/**
 * Popped-and-good nodes green, popped-and-not-good red, cards waiting in the
 * pile dashed; the card popped now ringed in its verdict colour.
 */
function pile(
  good: string[],
  notGood: string[],
  waiting: string[],
  now: { id: string; good: boolean } | null,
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
  for (const id of waiting) {
    nodes[id] = 'frontier';
    tones[id] = 'orange';
  }
  if (now) {
    nodes[now.id] = 'current';
    tones[now.id] = now.good ? 'green' : 'red';
  }
  return { nodes, tones, labels, tags };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-count-good-nodes-in-binary-tree',
  solution: {
    approachId: 'iterative-depth-first',
    label: 'Iterative depth-first stack',
    file: 'variants/iterative-depth-first.go',
  },
  title: 'Good Nodes with a pile of cards',
  kicker: 'Each path’s biggest number rides on a card: pop it, check it, pass it on',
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
        footer: 'This time: the path’s max rides along on cards in a pile.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Let Go remember, or keep your own pile?',
      tone: 'pink',
      body: [
        'The main way is a recursive dfs: each call gets maxVal as an argument, and Go quietly remembers every call that is waiting to finish.',
        'This way keeps that to-do pile **ourselves**: a stack of [[orange|cards]], each one a node plus the biggest value on the path above it. Same O(n) work, same O(h) pile. Only who keeps the pile changes.',
      ],
      note: 'Same tree, same answer: 4 good nodes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to walk down every path',
        cards: [
          {
            title: 'Recursive dfs',
            lines: ['dfs(node, maxVal)', 'Go keeps the waiting calls', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Pile of cards',
            lines: [
              'card = node + path max',
              'pop, check, push children',
              'one loop, no recursion',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the pile of cards.',
      },
    },
    {
      id: 'card',
      label: 'One card',
      title: 'A card carries its path’s max',
      tone: 'orange',
      body: [
        'A card says two things: **which node**, and the [[orange|biggest value]] on the path above it. Pop a card: if the node is at least that big, it is good, and the max rises to its value.',
        'Then each child gets a **new card** with that max. Nobody has to climb back up the tree.',
      ],
      note: 'A card written 4:3 means node 4, carrying path max 3.',
      scene: {
        ...tree,
        headline: 'Zoom in: the card 4:3',
        frames: [
          {
            hint: 'Card 4:3 comes off the pile: node 4, and the biggest value above it is 3.',
            nodes: { c: 'current' },
            tones: { c: 'orange' },
            labels,
            tags: { c: 'in 3' },
            edges: [{ from: 'a', to: 'c', tone: 'orange', style: 'bold' }],
            board: [{ label: 'card', value: '4:3', tone: 'orange' }],
          },
          {
            hint: '4 ≥ 3, so 4 is good. The max on this path rises from 3 to 4.',
            nodes: { c: 'current' },
            tones: { c: 'green' },
            labels,
            tags: { c: 'in 3' },
            edges: [{ from: 'a', to: 'c', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'card', value: '4:3', tone: 'orange' },
              { label: 'check', value: '4 ≥ 3 → good', tone: 'green' },
              { label: 'max', value: '3 → 4', tone: 'orange' },
            ],
          },
          {
            hint: 'Its children get fresh cards, 5:4 and 1:4. Both carry the new max, 4.',
            nodes: { c: 'done', e: 'frontier', f: 'frontier' },
            tones: { c: 'green', e: 'orange', f: 'orange' },
            labels,
            tags: { c: 'in 3', e: 'in 4', f: 'in 4' },
            edges: [
              { from: 'c', to: 'e', tone: 'orange', style: 'bold' },
              { from: 'c', to: 'f', tone: 'orange', style: 'bold' },
            ],
            board: [{ label: 'new cards', value: '5:4 and 1:4', tone: 'orange' }],
            say: { text: 'the max rides down on the card', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Pop, check, push',
      title: 'Pop a card, check it, push the children',
      tone: 'blue',
      body: [
        'Start with one card: the top node, with its own value as the max. Then repeat: **pop** the top card, check its node, and **push** a card for each child, right child first, then left.',
        'So the left card lands on top and the left side goes first. Tags show the max on each node’s card.',
      ],
      note: 'Dashed ring = a card waiting in the pile. Green = good, red = not good.',
      scene: {
        ...tree,
        headline: 'The strip is the pile; its top is on the right',
        frames: [
          {
            hint: 'Start: one card, 3:3. The top node carries its own value as the max.',
            ...pile([], [], ['a'], null, { a: 'in 3' }),
            strip: { label: 'stack', items: ['3:3'] },
            board: [{ label: 'good', value: '0' }],
          },
          {
            hint: 'Pop 3:3. 3 ≥ 3: good! Push the right child as 4:3, then the left child as 1:3.',
            ...pile(
              [],
              [],
              ['b', 'c'],
              { id: 'a', good: true },
              { a: 'in 3', b: 'in 3', c: 'in 3' },
            ),
            strip: { label: 'stack', items: ['4:3', '1:3'] },
            board: [
              { label: 'popped', value: '3:3' },
              { label: 'good', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Pop 1:3 off the top. 1 < 3: not good. Push its only child as 3:3.',
            ...pile(
              ['a'],
              [],
              ['c', 'd'],
              { id: 'b', good: false },
              {
                a: 'in 3',
                b: 'in 3',
                c: 'in 3',
                d: 'in 3',
              },
            ),
            strip: { label: 'stack', items: ['4:3', '3:3'] },
            board: [
              { label: 'popped', value: '1:3' },
              { label: 'good', value: '1' },
            ],
          },
          {
            hint: 'Pop 3:3. 3 ≥ 3: good, a tie counts. It has no children to push.',
            ...pile(
              ['a'],
              ['b'],
              ['c'],
              { id: 'd', good: true },
              {
                a: 'in 3',
                b: 'in 3',
                c: 'in 3',
                d: 'in 3',
              },
            ),
            strip: { label: 'stack', items: ['4:3'] },
            board: [
              { label: 'popped', value: '3:3' },
              { label: 'good', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Pop 4:3. 4 ≥ 3: good, and the max becomes 4. Push 5:4, then 1:4.',
            ...pile(
              ['a', 'd'],
              ['b'],
              ['e', 'f'],
              { id: 'c', good: true },
              {
                a: 'in 3',
                b: 'in 3',
                c: 'in 3',
                d: 'in 3',
                e: 'in 4',
                f: 'in 4',
              },
            ),
            strip: { label: 'stack', items: ['5:4', '1:4'] },
            board: [
              { label: 'popped', value: '4:3' },
              { label: 'max', value: '3 → 4', tone: 'orange' },
              { label: 'good', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'Pop 1:4. 1 < 4: not good. No children.',
            ...pile(
              ['a', 'd', 'c'],
              ['b'],
              ['f'],
              { id: 'e', good: false },
              {
                a: 'in 3',
                b: 'in 3',
                c: 'in 3',
                d: 'in 3',
                e: 'in 4',
                f: 'in 4',
              },
            ),
            strip: { label: 'stack', items: ['5:4'] },
            board: [
              { label: 'popped', value: '1:4' },
              { label: 'good', value: '3' },
            ],
          },
          {
            hint: 'Pop 5:4. 5 ≥ 4: good. The pile is empty, so the loop ends.',
            ...pile(
              ['a', 'd', 'c'],
              ['b', 'e'],
              [],
              { id: 'f', good: true },
              {
                a: 'in 3',
                b: 'in 3',
                c: 'in 3',
                d: 'in 3',
                e: 'in 4',
                f: 'in 4',
              },
            ),
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'popped', value: '5:4' },
              { label: 'good', value: '4', tone: 'green' },
            ],
            say: { text: 'good: 3, 3, 4, 5', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Four nodes passed their card’s check',
      tone: 'green',
      body: [
        'Here are the six cards in the order they came off the pile. Each node was checked against the max on **its own** card, and [[green|4]] of them passed.',
      ],
      note: 'goodNodes returns count = 4.',
      scene: {
        kind: 'array',
        headline: 'Cards in the order they were popped',
        showIndex: false,
        rows: [
          { label: 'node', values: [3, 1, 3, 4, 1, 5] },
          { label: 'card max', values: [3, 3, 3, 3, 4, 4] },
        ],
        frames: [
          {
            hint: 'The left side came off first (3, 1, 3), then the right side (4, 1, 5).',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { row: 0, from: 3, to: 5, tone: 'purple', style: 'bracket' },
            ],
          },
          {
            hint: 'Good when node ≥ card max: 3, 3, 4 and 5 pass. Both 1s fail.',
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'fill' },
              { row: 0, from: 2, to: 3, tone: 'green', style: 'fill' },
              { row: 0, from: 5, tone: 'green', style: 'fill' },
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 0, from: 4, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'count', value: '4', tone: 'green' }],
            say: { text: '4 good nodes', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'push-order',
      label: 'Right child first?',
      title: 'Does the push order matter?',
      tone: 'purple',
      body: [
        'The code pushes the right child first so the [[blue|left]] card sits on top. Then the cards come off in the same order the recursive walk visits: 3, 1, 3, 4, 1, 5.',
        'For the **count** it does not matter. Every card carries its own max, so pushing left first still finds 4.',
      ],
      note: 'A card never looks at the other cards in the pile, only at its own max.',
      scene: {
        kind: 'cards',
        headline: 'Same pile, two push orders',
        cards: [
          {
            title: 'Right, then left',
            lines: ['left card on top', 'pops 3 1 3 4 1 5', 'what the code does'],
            value: '4 good',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
          {
            title: 'Left, then right',
            lines: ['right card on top', 'pops 3 4 5 1 1 3', 'right side first'],
            value: '4 good',
            tone: 'purple',
            icon: 'cards',
          },
        ],
        footer: 'The order changes; the count does not.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'An entry is a card: node plus maxVal. The loop pops the top card, counts the node if it reaches the max, and pushes a card for each child with nextMax.',
      ],
      note: 'nextMax is a fresh copy per card, so one path never changes another path’s max.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc goodNodes(root *TreeNode) int {\n\tif root == nil {\n\t\treturn 0\n\t}\n\ttype entry struct {\n\t\tnode   *TreeNode\n\t\tmaxVal int\n\t}\n\tcount := 0\n\tstack := []entry{{node: root, maxVal: root.Val}}\n\tfor len(stack) > 0 {\n\t\tcurrent := stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\tnextMax := current.maxVal\n\t\tif current.node.Val >= nextMax {\n\t\t\tcount++\n\t\t\tnextMax = current.node.Val\n\t\t}\n\t\tif current.node.Right != nil {\n\t\t\tstack = append(stack, entry{node: current.node.Right, maxVal: nextMax})\n\t\t}\n\t\tif current.node.Left != nil {\n\t\t\tstack = append(stack, entry{node: current.node.Left, maxVal: nextMax})\n\t\t}\n\t}\n\treturn count\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'empty tree: no good nodes',
            tone: 'yellow',
            role: 'guard',
            why: 'The first card needs root.Val, so an empty tree must be answered before the pile is made.',
          },
          {
            match: 'return 0',
            note: 'count 0',
            tone: 'yellow',
            role: 'result',
            why: 'No nodes, so none of them can be good.',
          },
          {
            match: 'count := 0',
            note: 'good nodes found so far',
            tone: 'green',
            role: 'setup',
            why: 'One running count, bumped each time a card passes its check.',
          },
          {
            match: 'stack := []entry{{node: root, maxVal: root.Val}}',
            note: 'first card: 3:3',
            tone: 'blue',
            role: 'setup',
            why: 'The top node’s path is just itself, so it carries its own value as the max and is always good.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'until the pile is empty',
            tone: 'blue',
            role: 'loop',
            why: 'This pile replaces the waiting calls Go keeps for the recursive dfs.',
          },
          {
            match: 'current := stack[len(stack)-1]',
            note: 'look at the top card…',
            tone: 'orange',
            role: 'lookup',
            why: 'The last card pushed comes off first, which makes the walk go deep.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: '…and remove it from the pile',
            tone: 'orange',
            role: 'pop',
            why: 'Shrinking the slice drops the card without copying the pile.',
          },
          {
            match: 'nextMax := current.maxVal',
            note: 'the max the children will carry',
            tone: 'orange',
            role: 'setup',
            why: 'A fresh copy per card, so one path’s max never leaks into another path.',
          },
          {
            match: 'if current.node.Val >= nextMax {',
            note: 'at least the card’s max? (ties ok)',
            tone: 'green',
            role: 'compare',
            why: 'Nobody above is bigger, so the node is good; the 3 under the top 3 passes because equal counts.',
          },
          {
            match: 'count++',
            note: 'good: count it (3, 3, 4, 5)',
            tone: 'green',
            role: 'update',
            why: 'Four cards pass in all, so count ends at 4.',
          },
          {
            match: 'nextMax = current.node.Val',
            note: 'raise the max: 3 → 4',
            tone: 'orange',
            role: 'update',
            why: 'Children below a good node must now beat this bigger value.',
          },
          {
            match: 'if current.node.Right != nil {',
            note: 'right child’s card first…',
            tone: 'purple',
            role: 'guard',
            why: 'Only real children get a card; nil spots would just be thrown away later.',
          },
          {
            match: 'stack = append(stack, entry{node: current.node.Right, maxVal: nextMax})',
            note: 'push right with the path max',
            tone: 'purple',
            role: 'push',
            why: 'Pushed first, it sits under the left card and comes off after the left side.',
          },
          {
            match: 'if current.node.Left != nil {',
            note: '…so the left card ends on top',
            tone: 'blue',
            role: 'guard',
            why: 'Left on top copies the recursive order, though the count would be 4 either way.',
          },
          {
            match: 'stack = append(stack, entry{node: current.node.Left, maxVal: nextMax})',
            note: 'push left with the path max',
            tone: 'blue',
            role: 'push',
            why: 'Each card carries its own max, so nobody has to climb back up the tree to check.',
          },
          {
            match: 'return count',
            note: '4 good nodes',
            tone: 'pink',
            role: 'result',
            why: 'Every card has been checked once against its own path max.',
          },
        ],
        cost: {
          time: 'every node’s card is popped once → O(n)',
          space: 'the pile grows with the tree’s height → O(h)',
        },
      },
    },
  ],
};

export default spec;
