import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the BST [7, 3, 15, null, null, 9, 20]; the test calls next() while hasNext().
 * Instrumented catalog solution (stack bottom → top):
 *   new:       pushLeft(7) → [7 3]
 *   hasNext → true · next → 3, pushLeft(nil) → [7]
 *   hasNext → true · next → 7, pushLeft(15) → [15 9]
 *   hasNext → true · next → 9, pushLeft(nil) → [15]
 *   hasNext → true · next → 15, pushLeft(20) → [20]
 *   hasNext → true · next → 20, pushLeft(nil) → []
 *   hasNext → false.  Values produced: [3, 7, 9, 15, 20]. Stack never holds more than 2.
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

/** Given-out nodes green, stacked nodes yellow, the node just popped orange. */
function state(
  given: string[],
  stacked: string[],
  popped: string | null,
): Pick<GraphFrame, 'nodes' | 'tones'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of given) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  for (const id of stacked) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
  if (popped) {
    nodes[popped] = 'current';
    tones[popped] = 'orange';
  }
  return { nodes, tones };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-binary-search-tree-iterator',
  title: 'How the BST Iterator works',
  kicker: 'A number machine that hands out a tree’s values smallest first, one per press',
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
        footer: 'The test presses next() as long as hasNext() says true.',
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
        footer: 'Both buttons should be quick on average.',
      },
    },
    {
      id: 'copy-all',
      label: 'Copy them all?',
      title: 'Copy every number first?',
      tone: 'pink',
      body: [
        'Easy idea: when the machine is built, walk the whole tree and write all the numbers, sorted, on a long list. Each press reads the next one.',
        'It works, but the list holds **every** number at once. A tree with a million tags needs a million-slot list before the first press.',
      ],
      note: 'The stack only ever holds one path down the tree: as many tags as the tree is tall.',
      scene: {
        kind: 'cards',
        headline: 'What the machine must remember',
        cards: [
          {
            title: 'Copy all',
            lines: ['list of every number', 'made before any press'],
            value: 'n slots',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Left-path stack',
            lines: ['only the tags on one', 'path down the tree'],
            value: 'h slots',
            tone: 'green',
            icon: 'plates',
            wins: true,
          },
        ],
        footer: 'n = number of tags, h = height of the tree.',
      },
    },
    {
      id: 'idea',
      label: 'The left path',
      title: 'The smallest hides at the far left',
      tone: 'orange',
      body: [
        'Keep walking **left** from the root and you reach the smallest tag. Stack every tag on that path: [[yellow|pushLeft]]. The top of the stack is the smallest.',
        'After handing out a tag, the next smallest is in its **right** side, so pushLeft from its right child. If it has none, the next tag is already on the stack.',
      ],
      note: 'A stack is a pile: you put on and take off at the top.',
      scene: {
        ...bst,
        headline: 'pushLeft(7) stacks 7, then 3',
        frames: [
          {
            hint: 'From 7 go left to 3. 3 has no left child: the path ends. 3 is the smallest.',
            ...state([], ['7', '3'], null),
            edges: [{ from: '7', to: '3', tone: 'yellow', style: 'bold' }],
            strip: { label: 'stack', items: ['7', '3'] },
          },
          {
            hint: 'Handing out 7 later? Its right side starts at 15, so pushLeft(15) stacks 15 and 9.',
            ...state(['3'], ['15', '9'], '7'),
            edges: [
              { from: '7', to: '15', tone: 'orange' },
              { from: '15', to: '9', tone: 'yellow', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['15', '9'] },
            say: { text: 'hand out the top, then pushLeft(its right)', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Press the buttons',
      title: 'Build it, then press 11 times',
      tone: 'green',
      body: [
        'Watch the [[yellow|stack]] (yellow tags) as the buttons are pressed. Orange = just handed out, green = given earlier.',
      ],
      note: 'hasNext() only looks at the stack: something on it means a number is waiting.',
      scene: {
        ...bst,
        headline: 'next() while hasNext()',
        frames: [
          {
            hint: 'Build the machine: pushLeft(7) stacks 7 and its left child 3.',
            ...state([], ['7', '3'], null),
            edges: [{ from: '7', to: '3', tone: 'yellow', style: 'bold' }],
            strip: { label: 'stack', items: ['7', '3'] },
            board: [
              { label: 'call', value: 'new(root 7)' },
              { label: 'gives', value: '—' },
            ],
          },
          {
            hint: 'hasNext(): the stack isn’t empty, so true.',
            ...state([], ['7', '3'], null),
            strip: { label: 'stack', items: ['7', '3'] },
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'next(): pop the top, 3. It has no right child, so nothing new is stacked.',
            ...state([], ['7'], '3'),
            strip: { label: 'stack', items: ['7'] },
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'hasNext(): 7 is still on the stack, so true.',
            ...state(['3'], ['7'], null),
            strip: { label: 'stack', items: ['7'] },
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'next(): pop 7. Its right child is 15: pushLeft(15) stacks 15, then 9.',
            ...state(['3'], ['15', '9'], '7'),
            edges: [
              { from: '7', to: '15', tone: 'orange' },
              { from: '15', to: '9', tone: 'yellow', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['15', '9'] },
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: '7', tone: 'orange' },
            ],
          },
          {
            hint: 'hasNext(): two tags on the stack, so true.',
            ...state(['3', '7'], ['15', '9'], null),
            strip: { label: 'stack', items: ['15', '9'] },
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'next(): pop 9. No right child, nothing new stacked.',
            ...state(['3', '7'], ['15'], '9'),
            strip: { label: 'stack', items: ['15'] },
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: '9', tone: 'orange' },
            ],
          },
          {
            hint: 'hasNext(): 15 is waiting, so true.',
            ...state(['3', '7', '9'], ['15'], null),
            strip: { label: 'stack', items: ['15'] },
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'next(): pop 15. Its right child is 20: pushLeft(20) stacks just 20.',
            ...state(['3', '7', '9'], ['20'], '15'),
            edges: [{ from: '15', to: '20', tone: 'yellow', style: 'bold' }],
            strip: { label: 'stack', items: ['20'] },
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: '15', tone: 'orange' },
            ],
          },
          {
            hint: 'hasNext(): 20 is waiting, so true.',
            ...state(['3', '7', '9', '15'], ['20'], null),
            strip: { label: 'stack', items: ['20'] },
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'next(): pop 20. No right child. The stack is now empty.',
            ...state(['3', '7', '9', '15'], [], '20'),
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: '20', tone: 'orange' },
            ],
          },
          {
            hint: 'hasNext(): the stack is empty, so false. The test stops pressing.',
            ...state(['3', '7', '9', '15', '20'], [], null),
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'false', tone: 'red' },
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
        'The five next() presses gave [[pink|3, 7, 9, 15, 20]]: every tag once, in sorted order.',
        'The stack never held more than **2** tags (one path down the left), even though there were 5.',
      ],
      note: 'Each tag is pushed once and popped once, so all n presses take O(n) total: O(1) each on average.',
      scene: {
        kind: 'array',
        headline: 'What next() handed out',
        rows: [{ label: 'next()', values: [3, 7, 9, 15, 20] }],
        frames: [
          {
            hint: 'Sorted, with no tag missing and no tag twice.',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [
              { label: 'presses', value: '5 next, 6 hasNext' },
              { label: 'max stack', value: '2', tone: 'yellow' },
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
        'The machine is just a stack of tree nodes. pushLeft stacks a node and every left child under it; Next pops the top and calls pushLeft on its right child.',
      ],
      note: 'The top of the stack is always the smallest number not given yet.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\ntype BSTIterator struct {\n\tstack []*TreeNode\n}\n\nfunc Constructor(root *TreeNode) BSTIterator {\n\tit := BSTIterator{}\n\tit.pushLeft(root)\n\treturn it\n}\n\nfunc (it *BSTIterator) pushLeft(node *TreeNode) {\n\tfor node != nil {\n\t\tit.stack = append(it.stack, node)\n\t\tnode = node.Left\n\t}\n}\n\nfunc (it *BSTIterator) Next() int {\n\ttop := it.stack[len(it.stack)-1]\n\tit.stack = it.stack[:len(it.stack)-1]\n\tit.pushLeft(top.Right)\n\treturn top.Val\n}\n\nfunc (it *BSTIterator) HasNext() bool {\n\treturn len(it.stack) > 0\n}\n',
        notes: [
          {
            match: 'stack []*TreeNode',
            note: 'the yellow tags',
            tone: 'yellow',
            role: 'setup',
            why: 'The machine only remembers one path down the tree, not every number, so a [[yellow|stack]] is all the memory it needs.',
          },
          {
            match: 'it := BSTIterator{}',
            note: 'a new machine, empty stack',
            tone: 'blue',
            role: 'setup',
            why: 'The machine starts with nothing stacked; the first pushLeft fills it before any button is pressed.',
          },
          {
            match: 'it.pushLeft(root)',
            note: 'build: stack 7, then 3',
            tone: 'yellow',
            role: 'recurse',
            why: 'Walking left from the root puts the smallest tag, 3, on top, so the very first next() is ready.',
          },
          {
            match: 'return it',
            note: 'the machine is ready',
            tone: 'blue',
            role: 'result',
            why: 'The built machine is handed back with [[yellow|7, 3]] on its stack, waiting for button presses.',
          },
          {
            match: 'for node != nil {',
            note: 'until the left edge ends',
            tone: 'yellow',
            role: 'loop',
            why: 'Smaller tags always hang to the left, so keep going until there is no left child to step to.',
          },
          {
            match: 'it.stack = append(it.stack, node)',
            note: 'stack this tag…',
            tone: 'yellow',
            role: 'push',
            why: 'Every tag on the way down is still waiting: all of them are bigger than the ones below, so they come out later.',
          },
          {
            match: 'node = node.Left',
            note: '…and keep going left',
            tone: 'yellow',
            role: 'move',
            why: 'The smallest tag in any branch hides at its far left, so step left to reach it.',
          },
          {
            match: 'top := it.stack[len(it.stack)-1]',
            note: 'the top is the smallest left',
            tone: 'orange',
            role: 'lookup',
            why: 'The top of the stack is always the smallest tag not given out yet, like 3 on the first press.',
          },
          {
            match: 'it.stack = it.stack[:len(it.stack)-1]',
            note: 'take it off the stack',
            tone: 'orange',
            role: 'pop',
            why: 'Once handed out, a tag must never come back, so it leaves the stack.',
          },
          {
            match: 'it.pushLeft(top.Right)',
            note: 'next ones live in its right side',
            tone: 'yellow',
            role: 'recurse',
            why: 'Tags bigger than the one just given but smaller than the rest live in its right side, like 9 under 15 after 7.',
          },
          {
            match: 'return top.Val',
            note: 'hand it out',
            tone: 'orange',
            role: 'result',
            why: 'The button gives the number itself: 3, then 7, 9, 15, 20.',
          },
          {
            match: 'return len(it.stack) > 0',
            note: 'anything stacked? then true',
            tone: 'green',
            role: 'result',
            why: 'Every tag not yet given sits on the stack or under one that does, so an empty stack means all are given.',
          },
        ],
        cost: {
          time: 'each tag pushed and popped once → O(1) per call on average',
          space: 'one path down the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
