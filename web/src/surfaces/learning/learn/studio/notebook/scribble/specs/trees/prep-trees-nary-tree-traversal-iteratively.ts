import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the n-ary tree [1, null, 3, 2, 4, null, 5, 6] → preorder [1, 3, 5, 6, 2, 4].
 * (1 on top with children 3, 2, 4 left to right; 3 has children 5, 6.)
 * Instrumented catalog solution (stack bottom → top, after the children are pushed):
 *   pop 1  stack [4 2 3]    res [1]
 *   pop 3  stack [4 2 6 5]  res [1 3]
 *   pop 5  stack [4 2 6]    res [1 3 5]
 *   pop 6  stack [4 2]      res [1 3 5 6]
 *   pop 2  stack [4]        res [1 3 5 6 2]
 *   pop 4  stack []         res [1 3 5 6 2 4]  — loop ends
 * Go postOrderIter (children pushed left to right, value put in front):
 *   pop 1 [3 2 4] res [1] · pop 4 [3 2] [4 1] · pop 2 [3] [2 4 1]
 *   pop 3 [5 6] [3 2 4 1] · pop 6 [5] [6 3 2 4 1] · pop 5 [] [5 6 3 2 4 1]
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '3', x: 22, y: 42 },
    { id: '2', x: 50, y: 42 },
    { id: '4', x: 78, y: 42 },
    { id: '5', x: 10, y: 82 },
    { id: '6', x: 34, y: 82 },
  ],
  edges: [
    { from: '1', to: '3' },
    { from: '1', to: '2' },
    { from: '1', to: '4' },
    { from: '3', to: '5' },
    { from: '3', to: '6' },
  ],
};

/** Written folders green, folders waiting on the pile yellow, the one in hand orange. */
function pile(
  written: string[],
  piled: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of piled) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
  for (const id of written) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-nary-tree-traversal-iteratively',
  title: 'How N-ary Preorder works',
  kicker: 'Read a stack of nested folders with one pile of paper, no recursion',
  steps: [
    {
      id: 'story',
      label: 'Nested folders',
      title: 'Read every folder, outside first',
      tone: 'teal',
      body: [
        'Folder 1 holds three folders: 3, 2 and 4, in that order. Folder 3 holds two more: 5 and 6. A folder can hold **any number** of folders.',
        'Read the labels so that each folder comes [[teal|before]] everything inside it, and the folders inside are read left to right.',
      ],
      note: 'This order is called preorder: parent first, then each child’s whole family, left to right.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, -, 3, 2, 4, -, 5, 6]',
        props: [
          { icon: 'folder', label: 'Folder 1', sub: 'holds 3, 2, 4', tone: 'teal', badge: '6' },
          { icon: 'person', label: 'You', sub: 'one at a time', tone: 'orange' },
          { icon: 'scroll', label: 'Reading list', sub: 'parent first', tone: 'green' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'opens', tone: 'faint' },
          { from: 1, to: 2, label: 'writes', tone: 'faint', dashed: true },
        ],
        footer: 'No folders at all? The list is empty.',
      },
    },
    {
      id: 'line-or-pile',
      label: 'Line or pile?',
      title: 'A waiting line reads the wrong order',
      tone: 'pink',
      body: [
        'Without recursion you keep the folders still to read somewhere yourself. A **line** (queue) serves the oldest first: it reads floor by floor, 1, 3, 2, 4, then 5, 6.',
        'But 5 and 6 live inside 3, so they must come right after 3. A [[green|pile]] (stack) serves the newest first, so it dives into 3 before going on to 2.',
      ],
      note: 'A stack is a pile of paper: you put on top and take from the top.',
      scene: {
        kind: 'cards',
        headline: 'Where do the waiting folders go?',
        cards: [
          {
            title: 'Queue (line)',
            lines: ['oldest waiting folder first', 'reads floor by floor', '5 and 6 come too late'],
            value: '1 3 2 4 5 6',
            tone: 'red',
            icon: 'ticket',
          },
          {
            title: 'Stack (pile)',
            lines: ['newest waiting folder first', 'finishes 3 before 2', 'exactly parent-first'],
            value: '1 3 5 6 2 4',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Recursion hides a pile like this; here we hold it ourselves.',
      },
    },
    {
      id: 'reversed',
      label: 'Push them reversed',
      title: 'Put the children on backwards',
      tone: 'orange',
      body: [
        'After reading folder 1 we put its children on the pile. The top comes off first, and we want the **leftmost** child, 3, to come off first.',
        'So push them from the right end: [[orange|4, then 2, then 3]]. Now 3 sits on top.',
      ],
      note: 'The Go loop counts i down from the last child to the first.',
      scene: {
        kind: 'array',
        headline: 'Folder 1’s children, left to right',
        rows: [{ label: 'kids of 1', values: [3, 2, 4] }],
        frames: [
          {
            hint: 'Folder 1 has children 3, 2, 4. The pile is empty.',
            strip: { label: 'stack', items: [] },
          },
          {
            hint: 'Start at the right end: push 4.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            strip: { label: 'stack', items: ['4'] },
          },
          {
            hint: 'Step left: push 2 on top of 4.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [{ from: 2, tone: 'yellow', style: 'fill' }],
            strip: { label: 'stack', items: ['4', '2'] },
          },
          {
            hint: 'Push 3 last, so 3 is on top and comes off next.',
            pointers: [{ at: 0, label: 'i', tone: 'orange' }],
            marks: [{ from: 1, to: 2, tone: 'yellow', style: 'fill' }],
            strip: { label: 'stack', items: ['4', '2', '3'] },
            say: { text: 'leftmost child on top', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Pop, write, push',
      title: 'Pop one, write it, push its kids',
      tone: 'green',
      body: [
        'Each turn: take the [[orange|top]] folder off the pile, [[green|write]] its label, then push its children right to left. Stop when the pile is empty.',
      ],
      note: 'Green = written. Yellow = waiting on the pile. The pile’s top is its right end.',
      scene: {
        ...tree,
        headline: 'The pile holds folders still to read',
        frames: [
          {
            hint: 'Start: the pile holds just folder 1.',
            ...pile([], ['1'], null),
            strip: { label: 'stack', items: ['1'] },
            board: [{ label: 'res', value: '[]' }],
          },
          {
            hint: 'Pop 1, write it. Push its kids reversed: 4, 2, 3.',
            ...pile([], ['3', '2', '4'], '1'),
            strip: { label: 'stack', items: ['4', '2', '3'] },
            board: [
              { label: 'popped', value: '1', tone: 'orange' },
              { label: 'res', value: '[1]' },
            ],
          },
          {
            hint: 'Pop 3, write it. Push its kids reversed: 6, then 5.',
            ...pile(['1'], ['2', '4', '5', '6'], '3'),
            edges: [{ from: '1', to: '3', tone: 'orange' }],
            strip: { label: 'stack', items: ['4', '2', '6', '5'] },
            board: [
              { label: 'popped', value: '3', tone: 'orange' },
              { label: 'res', value: '[1 3]' },
            ],
          },
          {
            hint: 'Pop 5, write it. It has no kids, so nothing is pushed.',
            ...pile(['1', '3'], ['2', '4', '6'], '5'),
            edges: [{ from: '3', to: '5', tone: 'orange' }],
            strip: { label: 'stack', items: ['4', '2', '6'] },
            board: [
              { label: 'popped', value: '5', tone: 'orange' },
              { label: 'res', value: '[1 3 5]' },
            ],
          },
          {
            hint: 'Pop 6, write it. Folder 3’s family is finished.',
            ...pile(['1', '3', '5'], ['2', '4'], '6'),
            edges: [{ from: '3', to: '6', tone: 'orange' }],
            strip: { label: 'stack', items: ['4', '2'] },
            board: [
              { label: 'popped', value: '6', tone: 'orange' },
              { label: 'res', value: '[1 3 5 6]' },
            ],
          },
          {
            hint: 'Pop 2, write it. Only now do we move on to 3’s right neighbour.',
            ...pile(['1', '3', '5', '6'], ['4'], '2'),
            edges: [{ from: '1', to: '2', tone: 'orange' }],
            strip: { label: 'stack', items: ['4'] },
            board: [
              { label: 'popped', value: '2', tone: 'orange' },
              { label: 'res', value: '[1 3 5 6 2]' },
            ],
          },
          {
            hint: 'Pop 4, write it. The pile is empty, so the loop stops.',
            ...pile(['1', '3', '5', '6', '2'], [], '4'),
            edges: [{ from: '1', to: '4', tone: 'orange' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'popped', value: '4', tone: 'orange' },
              { label: 'res', value: '[1 3 5 6 2 4]', tone: 'green' },
            ],
            say: { text: 'six pops, six labels', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Parent first, then each family',
      tone: 'pink',
      body: [
        'The reading list is [[pink|1, 3, 5, 6, 2, 4]]. Folder 3 and everything inside it come before 2 and 4.',
        'Every folder was pushed once and popped once, so the work grows with the number of folders.',
      ],
      note: 'naryTreeTraversalIteratively(1 → [3 → [5, 6], 2, 4]) → [1, 3, 5, 6, 2, 4].',
      scene: {
        kind: 'array',
        headline: 'res, in the order folders were popped',
        rows: [{ label: 'res', values: [1, 3, 5, 6, 2, 4] }],
        frames: [
          {
            hint: 'Boxes 1 to 3 are folder 3’s family, read before 2 and 4.',
            marks: [
              { from: 0, tone: 'orange', style: 'ring' },
              { from: 1, to: 3, tone: 'yellow', style: 'bracket' },
              { from: 4, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'pushes', value: '6' },
              { label: 'pops', value: '6' },
            ],
          },
        ],
      },
    },
    {
      id: 'post-order',
      label: 'Bonus: post-order',
      title: 'Flip two things for children-first',
      tone: 'purple',
      body: [
        'The Go file also has **postOrderIter**: children before parents. It pushes the kids in normal order and puts each popped value at the [[purple|front]] of res.',
        'The pops come out 1, 4, 2, 3, 6, 5: parent first, rightmost family first. Putting each one at the front flips that into 5, 6, 3, 2, 4, 1.',
      ],
      note: 'Putting at the front of a Go slice copies it each time; fine for small trees.',
      scene: {
        kind: 'array',
        headline: 'postOrderIter: res after each pop',
        rows: [{ label: 'res', values: ['', '', '', '', '', 1] }],
        showIndex: false,
        frames: [
          {
            hint: 'Pop 1, put it in front. Push 3, 2, 4 in order: 4 is on top.',
            strip: { label: 'stack', items: ['3', '2', '4'] },
            marks: [{ from: 5, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'Pop 4, then pop 2: each goes in front of the others.',
            values: [['', '', '', 2, 4, 1]],
            fresh: true,
            strip: { label: 'stack', items: ['3'] },
            marks: [{ from: 3, to: 4, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'Pop 3, put it in front, and push its kids 5, 6.',
            values: [['', '', 3, 2, 4, 1]],
            fresh: true,
            strip: { label: 'stack', items: ['5', '6'] },
            marks: [{ from: 2, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'Pop 6, then 5. res reads 5, 6, 3, 2, 4, 1: children first.',
            values: [[5, 6, 3, 2, 4, 1]],
            fresh: true,
            strip: { label: 'stack', items: [] },
            marks: [{ from: 0, to: 1, tone: 'purple', style: 'fill' }],
            say: { text: 'post-order: 5 6 3 2 4 1', tone: 'purple' },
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
        'preOrderIter is the pile walk: pop the top, append its value, push the children from the last one down to the first.',
      ],
      note: 'The function the tests call, naryTreeTraversalIteratively, just runs preOrderIter.',
      scene: {
        kind: 'code',
        code: 'type NaryNode struct {\n\tVal      int\n\tChildren []*NaryNode\n}\n\nfunc naryTreeTraversalIteratively(root *NaryNode) []int {\n\treturn preOrderIter(root)\n}\n\nfunc preOrderIter(root *NaryNode) []int {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tres := make([]int, 0)\n\tstack := []*NaryNode{root}\n\tfor len(stack) > 0 {\n\t\tcurr := stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\tres = append(res, curr.Val)\n\t\tfor i := len(curr.Children) - 1; i >= 0; i-- {\n\t\t\tstack = append(stack, curr.Children[i])\n\t\t}\n\t}\n\treturn res\n}\n\nfunc postOrderIter(root *NaryNode) []int {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tres := make([]int, 0)\n\tstack := []*NaryNode{root}\n\tfor len(stack) > 0 {\n\t\tcurr := stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\tres = append([]int{curr.Val}, res...)\n\t\tfor _, child := range curr.Children {\n\t\t\tstack = append(stack, child)\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'return preOrderIter(root)',
            note: 'the answer is the preorder walk',
            tone: 'blue',
            role: 'result',
            why: 'Each folder before everything inside it is preorder, done here with a pile instead of recursion.',
          },
          {
            match: 'if root == nil {',
            note: 'no folders?',
            tone: 'yellow',
            role: 'guard',
            why: "The pile can't start with nothing.",
          },
          {
            match: 'return nil',
            note: 'nothing to read',
            tone: 'yellow',
            role: 'result',
            why: 'An empty tree has no labels.',
          },
          {
            match: 'res := make([]int, 0)',
            note: 'the reading list',
            tone: 'green',
            role: 'setup',
            why: 'Labels are written here in the order folders come off the pile.',
          },
          {
            match: 'stack := []*NaryNode{root}',
            note: 'the pile starts with folder 1',
            tone: 'yellow',
            role: 'setup',
            why: 'A pile serves the newest first, so it dives into 3 before moving on to 2.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'until the pile is empty',
            tone: 'yellow',
            role: 'loop',
            why: 'Every folder is pushed once and popped once.',
          },
          {
            match: 'curr := stack[len(stack)-1]',
            note: 'the top folder…',
            tone: 'orange',
            role: 'lookup',
            why: 'The top folder is always the next one in preorder.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'off the pile',
            tone: 'orange',
            role: 'pop',
            why: 'A folder is read only once.',
          },
          {
            match: 'res = append(res, curr.Val)',
            note: '…and write its label',
            tone: 'green',
            role: 'push',
            why: 'A folder is written before anything inside it.',
          },
          {
            match: 'for i := len(curr.Children) - 1; i >= 0; i-- {',
            note: 'push kids right to left',
            tone: 'orange',
            role: 'loop',
            why: 'Pushing 4, 2, 3 leaves 3 on top, so the leftmost child is read next.',
          },
          {
            match: 'stack = append(stack, curr.Children[i])',
            note: 'push this child',
            tone: 'orange',
            role: 'push',
            why: 'It waits until the folders to its left are fully read.',
          },
          {
            match: 'return res',
            note: '1, 3, 5, 6, 2, 4',
            tone: 'pink',
            role: 'result',
            why: 'Each folder comes before its contents, left to right.',
          },
          {
            match: 'if root == nil {',
            note: 'no folders?',
            tone: 'yellow',
            role: 'guard',
            why: 'Same empty-tree check for the children-first walk.',
          },
          {
            match: 'return nil',
            note: 'nothing to read',
            tone: 'yellow',
            role: 'result',
            why: 'An empty tree has no labels.',
          },
          {
            match: 'res := make([]int, 0)',
            note: 'the children-first list',
            tone: 'purple',
            role: 'setup',
            why: 'Built from the back, each new label going in front.',
          },
          {
            match: 'stack := []*NaryNode{root}',
            note: 'pile starts with folder 1',
            tone: 'purple',
            role: 'setup',
            why: 'Same pile idea, with two things flipped.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'until the pile is empty',
            tone: 'purple',
            role: 'loop',
            why: 'Every folder is popped once.',
          },
          {
            match: 'curr := stack[len(stack)-1]',
            note: 'the top folder',
            tone: 'purple',
            role: 'lookup',
            why: 'Pops come out 1, 4, 2, 3, 6, 5: parent first, rightmost family first.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'off the pile',
            tone: 'purple',
            role: 'pop',
            why: 'A folder is read only once.',
          },
          {
            match: 'res = append([]int{curr.Val}, res...)',
            note: 'post-order: value goes in front',
            tone: 'purple',
            role: 'push',
            why: 'Putting each pop in front reverses that order into 5, 6, 3, 2, 4, 1.',
          },
          {
            match: 'for _, child := range curr.Children {',
            note: 'push kids left to right',
            tone: 'purple',
            role: 'loop',
            why: 'Normal order puts the rightmost child on top, which the front-insert flips back.',
          },
          {
            match: 'stack = append(stack, child)',
            note: 'push this child',
            tone: 'purple',
            role: 'push',
            why: 'Each child gets read after the folder that holds it.',
          },
          {
            match: 'return res',
            note: '5, 6, 3, 2, 4, 1',
            tone: 'purple',
            role: 'result',
            why: 'Children before parents.',
          },
        ],
        cost: {
          time: 'each folder pushed and popped once → O(n)',
          space: 'the pile can hold many waiting folders → O(n)',
        },
      },
    },
  ],
};

export default spec;
