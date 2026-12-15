import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5] (1 on top; 2 and 3 under it; 4 and 5 under 2).
 * The test calls next() while hasNext(). Instrumented Go reference (Python agrees),
 * stack bottom → top:
 *   new:  push lefts from 1 → [1 2 4]
 *   hasNext → true · next → 4 (no right)             → [1 2]
 *   hasNext → true · next → 2, push lefts from 5     → [1 5]
 *   hasNext → true · next → 5 (no right)             → [1]
 *   hasNext → true · next → 1, push lefts from 3     → [3]
 *   hasNext → true · next → 3 (no right)             → []
 *   hasNext → false.   Values: 4, 2, 5, 1, 3. The stack never holds more than 3.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 8 },
    { id: '2', x: 28, y: 46 },
    { id: '3', x: 72, y: 46 },
    { id: '4', x: 14, y: 86 },
    { id: '5', x: 42, y: 86 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
  ],
};

/** Handed-out nodes green, stacked nodes yellow, the node just popped orange. */
function state(
  given: string[],
  stacked: string[],
  popped: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'strip'> {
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
  return { nodes, tones, strip: { label: 'stack', items: stacked } };
}

const press = (call: string, gives: string, tone: 'green' | 'orange' | 'red') => [
  { label: 'call', value: call },
  { label: 'gives', value: gives, tone },
];

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-binary-tree-in-order-iterator',
  title: 'How the In-Order Tree Iterator works',
  kicker: 'A machine that walks a tree left, middle, right, one press at a time',
  steps: [
    {
      id: 'story',
      label: 'The tag machine',
      title: 'Left side, then me, then right side',
      tone: 'teal',
      body: [
        'Five number tags hang on a [[teal|tree]]. In-order means: for every tag, first everything on its **left**, then the tag itself, then everything on its **right**.',
        'For this tree that order is 4, 2, 5, 1, 3. Build a machine that hands out one tag per press, in that order.',
      ],
      note: 'This is a plain tree, not a search tree, so in-order is not sorted. It is just left, middle, right.',
      scene: {
        kind: 'story',
        headline: 'Hand out 4, 2, 5, 1, 3 in order',
        props: [
          { icon: 'tree', label: 'Tree', sub: 'root 1', tone: 'teal', badge: '5' },
          { icon: 'robot', label: 'Machine', sub: 'two buttons', tone: 'orange' },
          { icon: 'ticket', label: 'Next tag', sub: 'left, me, right', tone: 'pink' },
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
        '[[blue|next()]] hands out the next tag in in-order.',
        '[[green|hasNext()]] says true while at least one tag is still waiting, and false once all are handed out.',
      ],
      note: 'The machine is built once from the root. That is the constructor.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the machine answers',
        cards: [
          {
            title: 'next()',
            lines: ['give the next tag', 'left, me, right order'],
            tone: 'blue',
            icon: 'ticket',
          },
          {
            title: 'hasNext()',
            lines: ['any tags left?', 'true or false'],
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
      title: 'Write the whole order down first?',
      tone: 'pink',
      body: [
        'Easy idea: when the machine is built, walk the whole tree and write all the tags on a list. Each press reads the next one.',
        'It works, but the list holds **every** tag before the first press. The smarter machine only remembers one path down the tree.',
      ],
      note: 'If you only press next() twice, the copy-all machine still visited every tag.',
      scene: {
        kind: 'cards',
        headline: 'What the machine must remember',
        cards: [
          {
            title: 'Copy all',
            lines: ['list of every tag', 'made before any press'],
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
      title: 'The first tag hides at the far left',
      tone: 'orange',
      body: [
        'Walk **left** from the root and stack every tag you pass: 1, 2, 4. The top of the [[yellow|stack]] is the first tag in in-order.',
        'When a tag is handed out, its left side is already done. Next comes its **right** side, so walk left from its right child and stack those tags too.',
      ],
      note: 'A stack is a pile: you put on and take off at the top.',
      scene: {
        ...tree,
        headline: 'Stack the left path, dive right after',
        frames: [
          {
            hint: 'From 1 go left to 2, then to 4. 4 has no left child: the path ends.',
            ...state([], ['1', '2', '4'], null),
            edges: [
              { from: '1', to: '2', tone: 'yellow', style: 'bold' },
              { from: '2', to: '4', tone: 'yellow', style: 'bold' },
            ],
          },
          {
            hint: 'Later, handing out 2: its right child is 5, so walk left from 5 and stack it.',
            ...state(['4'], ['1', '5'], '2'),
            edges: [{ from: '2', to: '5', tone: 'yellow', style: 'bold' }],
            say: { text: 'hand out the top, then stack lefts from its right', tone: 'orange' },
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
        'Watch the [[yellow|stack]] (yellow tags) as the buttons are pressed. Orange = just handed out, green = handed out earlier.',
      ],
      note: 'hasNext() only looks at the stack: anything on it means a tag is waiting.',
      scene: {
        ...tree,
        headline: 'next() while hasNext()',
        frames: [
          {
            hint: 'Build: walk left from 1 and stack 1, 2, 4.',
            ...state([], ['1', '2', '4'], null),
            edges: [
              { from: '1', to: '2', tone: 'yellow', style: 'bold' },
              { from: '2', to: '4', tone: 'yellow', style: 'bold' },
            ],
            board: press('new(root 1)', '—', 'green'),
          },
          {
            hint: 'hasNext(): the stack isn’t empty, so true.',
            ...state([], ['1', '2', '4'], null),
            board: press('hasNext()', 'true', 'green'),
          },
          {
            hint: 'next(): pop the top, 4. It has no right child, so nothing new is stacked.',
            ...state([], ['1', '2'], '4'),
            board: press('next()', '4', 'orange'),
          },
          {
            hint: 'hasNext(): 1 and 2 are waiting, so true.',
            ...state(['4'], ['1', '2'], null),
            board: press('hasNext()', 'true', 'green'),
          },
          {
            hint: 'next(): pop 2. Its right child is 5: walk left from 5 and stack just 5.',
            ...state(['4'], ['1', '5'], '2'),
            edges: [{ from: '2', to: '5', tone: 'yellow', style: 'bold' }],
            board: press('next()', '2', 'orange'),
          },
          {
            hint: 'hasNext(): two tags on the stack, so true.',
            ...state(['4', '2'], ['1', '5'], null),
            board: press('hasNext()', 'true', 'green'),
          },
          {
            hint: 'next(): pop 5. No right child, nothing new stacked.',
            ...state(['4', '2'], ['1'], '5'),
            board: press('next()', '5', 'orange'),
          },
          {
            hint: 'hasNext(): 1 is waiting, so true.',
            ...state(['4', '2', '5'], ['1'], null),
            board: press('hasNext()', 'true', 'green'),
          },
          {
            hint: 'next(): pop 1. Its right child is 3: walk left from 3 and stack just 3.',
            ...state(['4', '2', '5'], ['3'], '1'),
            edges: [{ from: '1', to: '3', tone: 'yellow', style: 'bold' }],
            board: press('next()', '1', 'orange'),
          },
          {
            hint: 'hasNext(): 3 is waiting, so true.',
            ...state(['4', '2', '5', '1'], ['3'], null),
            board: press('hasNext()', 'true', 'green'),
          },
          {
            hint: 'next(): pop 3. No right child. The stack is now empty.',
            ...state(['4', '2', '5', '1'], [], '3'),
            board: press('next()', '3', 'orange'),
          },
          {
            hint: 'hasNext(): the stack is empty, so false. The test stops pressing.',
            ...state(['4', '2', '5', '1', '3'], [], null),
            board: press('hasNext()', 'false', 'red'),
            say: { text: 'next() gave 4, 2, 5, 1, 3', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Every tag once, left before right',
      tone: 'pink',
      body: [
        'The five next() presses gave [[pink|4, 2, 5, 1, 3]]: every tag once. Each tag came after its whole left side and before its whole right side.',
        'The stack never held more than **3** tags: one path from the root down to the far left.',
      ],
      note: 'Each tag is pushed once and popped once, so all n presses take O(n) in total: O(1) each on average.',
      scene: {
        kind: 'array',
        headline: 'What next() handed out',
        rows: [{ label: 'next()', values: [4, 2, 5, 1, 3] }],
        frames: [
          {
            hint: 'In-order: 1’s left side (4, 2, 5), then the root 1, then its right side (3).',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'orange', style: 'ring' },
              { from: 0, to: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'presses', value: '5 next, 6 hasNext' },
              { label: 'max stack', value: '3', tone: 'yellow' },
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
        'The machine is just a slice used as a stack of tree nodes. The constructor stacks the left path from the root; next pops the top and stacks the left path from its right child.',
      ],
      note: 'The top of the stack is always the next tag in in-order.',
      scene: {
        kind: 'code',
        code: 'type treeNode struct {\n\tval   int\n\tleft  *treeNode\n\tright *treeNode\n}\n\ntype binaryTreeInOrderIterator struct {\n\tstack []*treeNode\n}\n\nfunc newBinaryTreeInOrderIterator(root *treeNode) *binaryTreeInOrderIterator {\n\tit := &binaryTreeInOrderIterator{}\n\tfor node := root; node != nil; node = node.left {\n\t\tit.stack = append(it.stack, node)\n\t}\n\treturn it\n}\n\nfunc (it *binaryTreeInOrderIterator) hasNext() bool {\n\treturn len(it.stack) > 0\n}\n\nfunc (it *binaryTreeInOrderIterator) next() int {\n\tnode := it.stack[len(it.stack)-1]\n\tit.stack = it.stack[:len(it.stack)-1]\n\tval := node.val\n\tfor node = node.right; node != nil; node = node.left {\n\t\tit.stack = append(it.stack, node)\n\t}\n\treturn val\n}\n',
        notes: [
          {
            match: 'stack []*treeNode',
            note: 'the yellow tags',
            tone: 'yellow',
            role: 'setup',
            why: 'The stack holds only one path down the tree — at most h tags, never the whole order of n.',
          },
          {
            match: 'it := &binaryTreeInOrderIterator{}',
            note: 'a machine with an empty stack',
            tone: 'yellow',
            role: 'setup',
            why: 'Nothing is copied up front; the machine starts empty and fills only the left path.',
          },
          {
            match: 'for node := root; node != nil; node = node.left',
            note: 'build: stack 1, 2, 4 going left',
            tone: 'yellow',
            role: 'loop',
            why: 'The first tag hides at the far left, so the machine walks left from 1 until it falls off below 4.',
          },
          {
            match: 'it.stack = append(it.stack, node)',
            note: 'stack this tag',
            tone: 'yellow',
            role: 'push',
            why: 'Each stacked tag waits until everything on its left side has been handed out.',
          },
          {
            match: 'return len(it.stack) > 0',
            note: 'anything stacked? then true',
            tone: 'green',
            role: 'result',
            why: 'Every tag not yet handed out sits on the stack or below one that does, so empty means done.',
          },
          {
            match: 'node := it.stack[len(it.stack)-1]',
            note: 'the top is the next tag',
            tone: 'orange',
            role: 'lookup',
            why: 'The top tag has no unseen left side left, so in left-me-right order it comes next.',
          },
          {
            match: 'it.stack = it.stack[:len(it.stack)-1]',
            note: 'pop it off',
            tone: 'orange',
            role: 'pop',
            why: 'Once handed out, a tag never comes back, so it leaves the stack for good.',
          },
          {
            match: 'val := node.val',
            note: 'keep its number to hand out',
            tone: 'pink',
            role: 'lookup',
            why: 'node is reused for the right-side walk below, so its number is saved first.',
          },
          {
            match: 'for node = node.right; node != nil; node = node.left',
            note: 'its right side: stack lefts from there',
            tone: 'yellow',
            role: 'loop',
            why: "After 2 comes its right side; walking left from 5 finds that side's first tag.",
          },
          {
            match: 'it.stack = append(it.stack, node)',
            note: "stack the right side's left path",
            tone: 'yellow',
            role: 'push',
            why: 'Same rule as the build: stack a path so its leftmost tag is on top for the next press.',
          },
          {
            match: 'return val',
            note: 'hand it out',
            tone: 'pink',
            role: 'result',
            why: 'Presses give 4, 2, 5, 1, 3 — the left side, then me, then the right side.',
          },
          {
            match: 'return it',
            note: 'the machine, with 4 on top',
            tone: 'yellow',
            role: 'result',
            why: 'Only the left path (3 tags) was stacked, so the build is O(h) and the first next() is ready at once.',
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
