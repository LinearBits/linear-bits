import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): the n-ary tree [1, null, 3, 2, 4, null, 5, 6]
 *   → preorder [1, 3, 5, 6, 2, 4].
 * (1 on top with children 3, 2, 4 left to right; 3 has children 5, 6.)
 * Instrumented variant (frames bottom → top as folder:nextChild, after each turn):
 *   start            [1:0]            res [1]
 *   1:0 → kid 3      [1:1 3:0]        res [1 3]
 *   3:0 → kid 5      [1:1 3:1 5:0]    res [1 3 5]
 *   5:0 no kids      [1:1 3:1]        (closed)
 *   3:1 → kid 6      [1:1 3:2 6:0]    res [1 3 5 6]
 *   6:0 no kids      [1:1 3:2]        (closed)
 *   3:2 = 2 kids     [1:1]            (closed)
 *   1:1 → kid 2      [1:2 2:0]        res [1 3 5 6 2]
 *   2:0 no kids      [1:2]            (closed)
 *   1:2 → kid 4      [1:3 4:0]        res [1 3 5 6 2 4]
 *   4:0 no kids      [1:3]            (closed)
 *   1:3 = 3 kids     []               loop ends
 * Most frames open at once: 3 (the tree's height). The main way's pile peaks at 4 here;
 * on one folder with 1,000 kids the pile peaks at 1,000 while the frames peak at 2.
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

const PARENT: Record<string, string> = { '3': '1', '2': '1', '4': '1', '5': '3', '6': '3' };
const KIDS: Record<string, number> = { '1': 3, '3': 2, '2': 0, '4': 0, '5': 0, '6': 0 };

/**
 * One turn: closed folders green, folders still open yellow (the top one orange),
 * the open line's edges bold, tags = each open folder's bookmark / its number of kids.
 */
function turn(
  closed: string[],
  open: [string, number][],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags' | 'edges'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  const edges: NonNullable<GraphFrame['edges']> = [];
  for (const id of closed) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  open.forEach(([id, next], i) => {
    const top = i === open.length - 1;
    nodes[id] = top ? 'current' : 'visited';
    tones[id] = top ? 'orange' : 'yellow';
    tags[id] = `${next}/${KIDS[id] ?? 0}`;
    const parent = PARENT[id];
    if (i > 0 && parent) edges.push({ from: parent, to: id, tone: 'orange', style: 'bold' });
  });
  return { nodes, tones, tags, edges };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-nary-tree-traversal-iteratively',
  solution: {
    approachId: 'child-index-frame-stack',
    label: 'Child-index frame stack',
    file: 'variants/child-index-frame-stack.go',
  },
  title: 'N-ary Preorder with bookmarks',
  kicker: 'Keep each open folder on a pile, with a bookmark saying which kid opens next',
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
        footer: 'This time: every open folder keeps a bookmark.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Pile of waiting folders, or bookmarks?',
      tone: 'pink',
      body: [
        'The main way pops a folder, writes it, and pushes **all** its children onto the pile, backwards, so the leftmost comes off first.',
        'This way only keeps the folders that are [[orange|open right now]], each with a [[green|bookmark]]: the number of the next child to open. Nothing is pushed backwards.',
      ],
      note: 'Both take O(n) time, and the answer list is O(n). The bookmark pile only holds one line of open folders: O(h) instead of a pile of waiting siblings.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to read without recursion',
        cards: [
          {
            title: 'Pop and push',
            lines: ['pop a folder, write it', 'push its kids backwards', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'shelf',
          },
          {
            title: 'Bookmarks',
            lines: ['keep each open folder', 'bookmark = next kid', 'write a kid on opening'],
            value: 'O(n)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the bookmarks.',
      },
    },
    {
      id: 'bookmark',
      label: 'The bookmark',
      title: 'A bookmark in an open folder',
      tone: 'orange',
      body: [
        'An open folder on the pile is a pair: the folder and its [[orange|bookmark]], the spot of the next child to open, starting at 0.',
        'Each time we come back to the folder we open the child at the bookmark and move the bookmark on. When it points past the last child, the folder is finished.',
      ],
      note: 'In the Go code the pair is a frame: {node, nextChild}.',
      scene: {
        kind: 'array',
        headline: 'Folder 1’s children, left to right',
        rows: [{ label: 'kids of 1', values: [3, 2, 4] }],
        frames: [
          {
            hint: 'Folder 1 is opened with its bookmark at 0: child 3 is next.',
            pointers: [{ at: 0, label: 'next', tone: 'orange' }],
            board: [{ label: 'frame', value: '1 : next 0' }],
          },
          {
            hint: 'Open 3, move the bookmark to 1. Later, coming back to folder 1, child 2 is next.',
            pointers: [{ at: 1, label: 'next', tone: 'orange' }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
            board: [{ label: 'frame', value: '1 : next 1' }],
          },
          {
            hint: 'Open 2, bookmark to 2. Then open 4, bookmark to 3.',
            pointers: [{ at: 3, label: 'next', tone: 'orange' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [{ label: 'frame', value: '1 : next 3' }],
          },
          {
            hint: 'Bookmark 3 is past the last child (3 children): folder 1 is finished. Take it off.',
            pointers: [{ at: 3, label: 'next', tone: 'red' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [{ label: 'next = kids', value: '3 = 3 → close', tone: 'red' }],
            say: { text: 'bookmark past the end → close the folder', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'into-3',
      label: 'Into folder 3',
      title: 'Open, write, go deeper',
      tone: 'green',
      body: [
        'Each turn looks at the [[orange|top]] open folder. Bookmark still on a child? Open that child, [[green|write its label]], move the bookmark on, and put the child on top.',
        'Bookmark past the end? Take the folder off. The one below it carries on from its own bookmark.',
      ],
      note: 'Tags = bookmark / number of kids. Yellow = open, orange = on top, green = finished. The strip is the pile (folder:bookmark), top on the right.',
      scene: {
        ...tree,
        headline: 'Open folders and their bookmarks',
        frames: [
          {
            hint: 'Start: write 1 straight away and put it on the pile, bookmark 0.',
            ...turn([], [['1', 0]]),
            strip: { label: 'stack', items: ['1:0'] },
            board: [{ label: 'res', value: '[1]' }],
          },
          {
            hint: 'Top is 1, bookmark 0 → open 3. Write 3; 1’s bookmark moves to 1; 3 goes on top.',
            ...turn(
              [],
              [
                ['1', 1],
                ['3', 0],
              ],
            ),
            strip: { label: 'stack', items: ['1:1', '3:0'] },
            board: [{ label: 'res', value: '[1 3]' }],
          },
          {
            hint: 'Top is 3, bookmark 0 → open 5. Write 5; 3’s bookmark moves to 1.',
            ...turn(
              [],
              [
                ['1', 1],
                ['3', 1],
                ['5', 0],
              ],
            ),
            strip: { label: 'stack', items: ['1:1', '3:1', '5:0'] },
            board: [{ label: 'res', value: '[1 3 5]' }],
          },
          {
            hint: 'Top is 5: no children, bookmark 0 is already past the end. Take 5 off.',
            ...turn(
              ['5'],
              [
                ['1', 1],
                ['3', 1],
              ],
            ),
            strip: { label: 'stack', items: ['1:1', '3:1'] },
            board: [
              { label: 'closed', value: '5', tone: 'green' },
              { label: 'res', value: '[1 3 5]' },
            ],
          },
          {
            hint: 'Back on 3, bookmark 1 → open 6. Write 6; 3’s bookmark moves to 2.',
            ...turn(
              ['5'],
              [
                ['1', 1],
                ['3', 2],
                ['6', 0],
              ],
            ),
            strip: { label: 'stack', items: ['1:1', '3:2', '6:0'] },
            board: [{ label: 'res', value: '[1 3 5 6]' }],
          },
          {
            hint: 'Top is 6: no children. Take 6 off.',
            ...turn(
              ['5', '6'],
              [
                ['1', 1],
                ['3', 2],
              ],
            ),
            strip: { label: 'stack', items: ['1:1', '3:2'] },
            board: [
              { label: 'closed', value: '6', tone: 'green' },
              { label: 'res', value: '[1 3 5 6]' },
            ],
          },
          {
            hint: 'Top is 3, bookmark 2 = its 2 children: finished. Take 3 off.',
            ...turn(['5', '6', '3'], [['1', 1]]),
            strip: { label: 'stack', items: ['1:1'] },
            board: [
              { label: 'closed', value: '3', tone: 'green' },
              { label: 'res', value: '[1 3 5 6]' },
            ],
            say: { text: 'folder 3 and all inside it: written', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'back-to-1',
      label: 'Back to folder 1',
      title: 'Folder 1 picks up at its bookmark',
      tone: 'purple',
      body: [
        'Folder 1’s bookmark still says [[orange|1]], so it carries on with child 2, then child 4, exactly where it left off.',
        'No folder was ever pushed backwards: the bookmark alone keeps the left-to-right order.',
      ],
      note: 'The pile never held more than 3 frames: one per level of the open line.',
      scene: {
        ...tree,
        headline: 'Open folders and their bookmarks',
        frames: [
          {
            hint: 'Only folder 1 is open, with bookmark 1.',
            ...turn(['5', '6', '3'], [['1', 1]]),
            strip: { label: 'stack', items: ['1:1'] },
            board: [{ label: 'res', value: '[1 3 5 6]' }],
          },
          {
            hint: 'Top is 1, bookmark 1 → open 2. Write 2; 1’s bookmark moves to 2.',
            ...turn(
              ['5', '6', '3'],
              [
                ['1', 2],
                ['2', 0],
              ],
            ),
            strip: { label: 'stack', items: ['1:2', '2:0'] },
            board: [{ label: 'res', value: '[1 3 5 6 2]' }],
          },
          {
            hint: 'Top is 2: no children. Take 2 off.',
            ...turn(['5', '6', '3', '2'], [['1', 2]]),
            strip: { label: 'stack', items: ['1:2'] },
            board: [
              { label: 'closed', value: '2', tone: 'green' },
              { label: 'res', value: '[1 3 5 6 2]' },
            ],
          },
          {
            hint: 'Top is 1, bookmark 2 → open 4. Write 4; 1’s bookmark moves to 3.',
            ...turn(
              ['5', '6', '3', '2'],
              [
                ['1', 3],
                ['4', 0],
              ],
            ),
            strip: { label: 'stack', items: ['1:3', '4:0'] },
            board: [{ label: 'res', value: '[1 3 5 6 2 4]' }],
          },
          {
            hint: 'Top is 4: no children. Take 4 off.',
            ...turn(['5', '6', '3', '2', '4'], [['1', 3]]),
            strip: { label: 'stack', items: ['1:3'] },
            board: [
              { label: 'closed', value: '4', tone: 'green' },
              { label: 'res', value: '[1 3 5 6 2 4]' },
            ],
          },
          {
            hint: 'Top is 1, bookmark 3 = its 3 children: finished. The pile is empty: stop.',
            ...turn(['5', '6', '3', '2', '4', '1'], []),
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'closed', value: '1', tone: 'green' },
              { label: 'res', value: '[1 3 5 6 2 4]', tone: 'green' },
            ],
            say: { text: 'every folder opened once, closed once', tone: 'green' },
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
        'Each label was written the moment its folder was opened, which is exactly preorder.',
      ],
      note: 'naryTreeTraversalIteratively(1 → [3 → [5, 6], 2, 4]) → [1, 3, 5, 6, 2, 4], the same as the main way.',
      scene: {
        kind: 'array',
        headline: 'res, in the order folders were opened',
        rows: [{ label: 'res', values: [1, 3, 5, 6, 2, 4] }],
        frames: [
          {
            hint: 'Boxes 1 to 3 are folder 3’s family, written before 2 and 4.',
            marks: [
              { from: 0, tone: 'orange', style: 'ring' },
              { from: 1, to: 3, tone: 'yellow', style: 'bracket' },
              { from: 4, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'opened', value: '6' },
              { label: 'most open', value: '3 frames' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How big the pile gets',
      title: 'Bookmarks keep the pile small',
      tone: 'purple',
      body: [
        'The main way’s pile holds every [[orange|waiting sibling]]. The bookmark pile only holds the folders on the line from the top down to where we are.',
        'On a folder with 1,000 folders inside, that is 1,000 waiting folders against just [[green|2 frames]].',
      ],
      note: 'Measured by running both: on our tree the main pile peaks at 4 folders, the bookmark pile at 3 frames.',
      scene: {
        kind: 'cards',
        headline: 'Most folders on the pile at once',
        cards: [
          {
            title: 'Pop and push',
            lines: ['our tree: 4 waiting', '1 folder, 1,000 inside:', '1,000 waiting'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'shelf',
          },
          {
            title: 'Bookmarks',
            lines: ['our tree: 3 open', '1 folder, 1,000 inside:', 'only 2 open'],
            value: 'O(h)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Both still write all n labels into the answer list.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'A frame is a folder plus its bookmark, nextChild. Each turn looks at the top frame: finished folders come off, otherwise the next child is opened, written and put on top.',
      ],
      note: 'frame is a pointer into the pile, so frame.nextChild++ moves the bookmark of the frame still on the pile.',
      scene: {
        kind: 'code',
        code: 'type NaryNode struct {\n\tVal      int\n\tChildren []*NaryNode\n}\n\ntype naryTraversalFrame struct {\n\tnode      *NaryNode\n\tnextChild int\n}\n\nfunc naryTreeTraversalIteratively(root *NaryNode) []int {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tresult := []int{root.Val}\n\tframes := []naryTraversalFrame{{node: root}}\n\tfor len(frames) > 0 {\n\t\tlast := len(frames) - 1\n\t\tframe := &frames[last]\n\t\tif frame.nextChild == len(frame.node.Children) {\n\t\t\tframes = frames[:last]\n\t\t\tcontinue\n\t\t}\n\t\tchild := frame.node.Children[frame.nextChild]\n\t\tframe.nextChild++\n\t\tresult = append(result, child.Val)\n\t\tframes = append(frames, naryTraversalFrame{node: child})\n\t}\n\treturn result\n}',
        notes: [
          {
            match: 'nextChild int',
            note: 'the bookmark: which kid is next',
            tone: 'orange',
            role: 'setup',
            why: 'The bookmark keeps left-to-right order, so siblings never have to be pushed backwards.',
          },
          {
            match: 'if root == nil {',
            note: 'no folders?',
            tone: 'yellow',
            role: 'guard',
            why: 'The first line writes root.Val, which needs a real root.',
          },
          {
            match: 'return nil',
            note: 'nothing to read',
            tone: 'yellow',
            role: 'result',
            why: 'An empty tree gives an empty reading list.',
          },
          {
            match: 'result := []int{root.Val}',
            note: 'write folder 1 as it opens',
            tone: 'green',
            role: 'setup',
            why: 'Each label is written the moment its folder opens, which is preorder.',
          },
          {
            match: 'frames := []naryTraversalFrame{{node: root}}',
            note: 'folder 1 on the pile, bookmark 0',
            tone: 'yellow',
            role: 'setup',
            why: 'The pile only holds open folders, one per level: O(h), not every waiting sibling.',
          },
          {
            match: 'for len(frames) > 0 {',
            note: 'until every folder is closed',
            tone: 'blue',
            role: 'loop',
            why: 'Each turn either opens one child or closes one folder.',
          },
          {
            match: 'last := len(frames) - 1',
            note: 'where the top is',
            tone: 'orange',
            role: 'setup',
            why: 'The top frame is the folder we are working in.',
          },
          {
            match: 'frame := &frames[last]',
            note: 'look at the top open folder',
            tone: 'orange',
            role: 'lookup',
            why: 'A pointer, so moving the bookmark changes the frame still on the pile.',
          },
          {
            match: 'if frame.nextChild == len(frame.node.Children) {',
            note: 'bookmark past the last kid?',
            tone: 'red',
            role: 'compare',
            why: 'Every kid of this folder has been read with its family, so it is finished.',
          },
          {
            match: 'frames = frames[:last]',
            note: 'finished: take the folder off',
            tone: 'red',
            role: 'pop',
            why: 'The folder below picks up from its own bookmark: folder 1 goes on with child 2.',
          },
          {
            match: 'continue',
            note: 'back to the folder below',
            tone: 'red',
            role: 'guard',
            why: 'Nothing more to do with a finished folder.',
          },
          {
            match: 'child := frame.node.Children[frame.nextChild]',
            note: 'the kid at the bookmark',
            tone: 'orange',
            role: 'lookup',
            why: 'Only one child is opened per turn; the rest wait behind the bookmark.',
          },
          {
            match: 'frame.nextChild++',
            note: 'move the bookmark on',
            tone: 'orange',
            role: 'update',
            why: 'Next time we come back here, the following kid opens.',
          },
          {
            match: 'result = append(result, child.Val)',
            note: 'write the kid as it opens',
            tone: 'green',
            role: 'push',
            why: 'Written before its own kids, so 3 comes before 5 and 6.',
          },
          {
            match: 'frames = append(frames, naryTraversalFrame{node: child})',
            note: 'kid on top, bookmark 0',
            tone: 'yellow',
            role: 'push',
            why: 'Going deeper first reads the kid’s whole family before its next sibling.',
          },
          {
            match: 'return result',
            note: 'preorder: 1, 3, 5, 6, 2, 4',
            tone: 'pink',
            role: 'result',
            why: 'The pile never held more than 3 frames.',
          },
        ],
        cost: {
          time: 'each folder opened once and closed once → O(n)',
          space: 'answer list O(n); open frames only O(h)',
        },
      },
    },
  ],
};

export default spec;
