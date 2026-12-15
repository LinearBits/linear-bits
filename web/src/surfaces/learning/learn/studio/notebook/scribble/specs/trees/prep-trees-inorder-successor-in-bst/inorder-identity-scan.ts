import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the BST [5, 3, 6, 2, 4, null, null, 1], p = 3 → 4 (same as the reference spec).
 * (5 on top; 3 left, 6 right; 2 and 4 under 3; 1 is 2's left child.)
 * Instrumented identity-scan variant (stack shown bottom first):
 *   p = 3:
 *     dive: push 5, 3, 2, 1          stack [5, 3, 2, 1]
 *     pop 1  (not p)  right nil      stack [5, 3, 2]
 *     pop 2  (not p)  right nil      stack [5, 3]
 *     pop 3  == p → found = true, go right to 4   stack [5]
 *     dive: push 4                   stack [5, 4]
 *     pop 4  found → return 4        (4 pops; 5 and 6 never served)
 *   p = 4 → 5 after 5 pops.  p = 6 → nil after 6 pops (the scan runs out).
 *   p = 1 → 2 after 2 pops.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '5', x: 50, y: 4 },
    { id: '3', x: 28, y: 32 },
    { id: '6', x: 74, y: 32 },
    { id: '2', x: 14, y: 60 },
    { id: '4', x: 42, y: 60 },
    { id: '1', x: 6, y: 88 },
  ],
  edges: [
    { from: '5', to: '3' },
    { from: '5', to: '6' },
    { from: '3', to: '2' },
    { from: '3', to: '4' },
    { from: '2', to: '1' },
  ],
};

/** Served nodes green, stacked ones purple (dashed), the one in hand orange; p tagged and blue. */
function scan(
  served: string[],
  stacked: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = { '3': 'blue' };
  for (const id of stacked) {
    nodes[id] = 'frontier';
    if (id !== '3') tones[id] = 'purple';
  }
  for (const id of served) {
    nodes[id] = 'done';
    tones[id] = id === '3' ? 'blue' : 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = now === '3' ? 'blue' : 'orange';
  }
  return { nodes, tones, tags: { '3': 'p' } };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-inorder-successor-in-bst',
  solution: {
    approachId: 'inorder-identity-scan',
    label: 'Inorder identity scan',
    file: 'variants/inorder-identity-scan.go',
  },
  title: 'Inorder Successor by lining up',
  kicker: 'Line everyone up in order, spot yourself, and grab whoever comes next',
  steps: [
    {
      id: 'story',
      label: 'Next in line',
      title: 'Who comes right after you?',
      tone: 'teal',
      body: [
        'Six ticket holders stand on a **search tree**: everyone down-left of a person has a smaller ticket, everyone down-right a bigger one.',
        'You hold ticket [[blue|3]]. Find the person whose ticket is the [[pink|smallest one bigger than 3]]. That is your successor. If nobody is bigger, the answer is nobody (nil).',
      ],
      note: 'All tickets are different, so there is never a tie.',
      scene: {
        kind: 'story',
        headline: 'BST [5, 3, 6, 2, 4, -, -, 1], p = 3',
        props: [
          { icon: 'ticket', label: 'You: ticket 3', sub: 'that is p', tone: 'blue', badge: '3' },
          { icon: 'tree', label: 'Search tree', sub: 'left <, right >', tone: 'green' },
          { icon: 'flag', label: 'Successor', sub: 'next bigger ticket', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'stands in', tone: 'faint' },
          { from: 1, to: 2, label: 'find', tone: 'faint', dashed: true },
        ],
        footer: 'This time: line everyone up and grab the one after you.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Signposts, or the whole line?',
      tone: 'pink',
      body: [
        'The main way makes one trip down, using the tree like signposts: bigger than 3? Remember them and go left. Otherwise go right.',
        'This way ignores the signposts. It [[green|lines everyone up in sorted order]] (an in-order walk), watches for **you**, and returns the very next person served. Simpler, but it can walk past almost everyone first.',
      ],
      note: 'Same tree, same answer. The trip down takes about h steps; the line-up can take n.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the next ticket',
        cards: [
          {
            title: 'One trip down',
            lines: ['follow the signposts', 'remember a candidate', 'the main way'],
            value: 'O(h)',
            tone: 'blue',
            icon: 'map',
          },
          {
            title: 'Line up, stop',
            lines: ['serve everyone in order', 'spot yourself', 'return the next one served'],
            value: 'O(n)',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the line-up.',
      },
    },
    {
      id: 'idea',
      label: 'The sorted line',
      title: 'In order, the next one served wins',
      tone: 'orange',
      body: [
        'An in-order walk serves each person after their **whole left side** and before their right side. On a search tree that serves the tickets in sorted order: 1, 2, 3, 4, 5, 6.',
        'So keep a flag: once [[blue|you]] have been served, the [[pink|very next person served]] is your successor.',
      ],
      note: 'The code spots you by **identity**: current == p means the very same node, not just the same number.',
      scene: {
        ...tree,
        headline: 'Tags = the order an in-order walk serves',
        frames: [
          {
            hint: 'Served in order 1st to 6th: 1 2 3 4 5 6. Right after you (3) comes 4.',
            nodes: {
              '1': 'done',
              '2': 'done',
              '3': 'current',
              '4': 'done',
              '5': 'done',
              '6': 'done',
            },
            tones: {
              '1': 'green',
              '2': 'green',
              '3': 'blue',
              '4': 'pink',
              '5': 'green',
              '6': 'green',
            },
            tags: { '1': '1st', '2': '2nd', '3': '3rd', '4': '4th', '5': '5th', '6': '6th' },
            board: [
              { label: 'you', value: '3rd', tone: 'blue' },
              { label: 'next', value: '4th: ticket 4', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'stack',
      label: 'The stack routine',
      title: 'Walking in order with a stack',
      tone: 'purple',
      body: [
        'Instead of a recursive walk, the code keeps a [[purple|stack]] of people still waiting to be served.',
        'Dive left, stacking everyone you pass. Serve the top of the stack. Then step into that person’s right side and dive left again. Repeat.',
      ],
      note: 'The top of the stack is always the smallest ticket not served yet.',
      scene: {
        kind: 'cards',
        headline: 'Three moves, over and over',
        cards: [
          {
            title: 'Dive left',
            lines: ['stack each person', 'keep going left'],
            value: 'push',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Serve the top',
            lines: ['pop the stack', 'after you? done'],
            value: 'pop',
            tone: 'green',
            icon: 'flag',
          },
          {
            title: 'Step right',
            lines: ['to the right kid', 'then dive again'],
            value: '→',
            tone: 'orange',
            icon: 'map',
          },
        ],
        footer: 'Stop when the stack is empty and nobody is left to visit.',
      },
    },
    {
      id: 'walk',
      label: 'Scan for p = 3',
      title: 'Serve in order until just after you',
      tone: 'green',
      body: [
        'Watch the stack (bottom first). Purple = waiting on the stack, green = served, orange = the one in hand now. [[blue|You]] are ticket 3, always blue.',
        'The flag **found** goes up the moment you are served. The next pop is the answer.',
      ],
      note: '5 is still waiting on the stack and 6 is never reached when the scan stops.',
      scene: {
        ...tree,
        headline: 'p = 3: in-order scan with a stack',
        frames: [
          {
            hint: 'Start at the top, 5. The stack is empty and found is false.',
            ...scan([], [], '5'),
            strip: { label: 'stack', items: [] },
            board: [{ label: 'found', value: 'false' }],
          },
          {
            hint: 'Dive left as far as you can, stacking 5, 3, 2 and 1. Nobody is served yet.',
            ...scan([], ['5', '3', '2', '1'], null),
            edges: [
              { from: '5', to: '3', tone: 'blue', style: 'bold' },
              { from: '3', to: '2', tone: 'blue', style: 'bold' },
              { from: '2', to: '1', tone: 'blue', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['5', '3', '2', '1'] },
            board: [{ label: 'found', value: 'false' }],
          },
          {
            hint: 'Pop the top: serve 1. Is it you? No. Its right side is empty.',
            ...scan([], ['5', '3', '2'], '1'),
            strip: { label: 'stack', items: ['5', '3', '2'] },
            board: [
              { label: 'serve', value: '1' },
              { label: 'is p?', value: 'no' },
              { label: 'found', value: 'false' },
            ],
          },
          {
            hint: 'Pop: serve 2. Not you either, and its right side is empty too.',
            ...scan(['1'], ['5', '3'], '2'),
            strip: { label: 'stack', items: ['5', '3'] },
            board: [
              { label: 'serve', value: '2' },
              { label: 'is p?', value: 'no' },
              { label: 'found', value: 'false' },
            ],
          },
          {
            hint: 'Pop: serve 3. That is you, the very same node: found = true. Step right to 4.',
            ...scan(['1', '2'], ['5'], '3'),
            edges: [{ from: '3', to: '4', tone: 'orange', style: 'bold' }],
            strip: { label: 'stack', items: ['5'] },
            board: [
              { label: 'serve', value: '3' },
              { label: 'is p?', value: 'yes', tone: 'blue' },
              { label: 'found', value: 'true', tone: 'blue' },
            ],
          },
          {
            hint: 'Dive left from 4: stack it. 4 has no left kid, so the dive stops.',
            ...scan(['1', '2', '3'], ['5', '4'], null),
            strip: { label: 'stack', items: ['5', '4'] },
            board: [{ label: 'found', value: 'true', tone: 'blue' }],
          },
          {
            hint: 'Pop: serve 4. found is already true, so 4 is the first one after you. Return 4!',
            ...scan(['1', '2', '3'], ['5'], '4'),
            tones: { '1': 'green', '2': 'green', '3': 'blue', '4': 'pink', '5': 'purple' },
            strip: { label: 'stack', items: ['5'] },
            board: [
              { label: 'serve', value: '4' },
              { label: 'found', value: 'true', tone: 'blue' },
              { label: 'returns', value: '4', tone: 'pink' },
            ],
            say: { text: 'the first person served after you is next', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The one served right after you',
      tone: 'pink',
      body: [
        'For ticket 3 the scan served 1, 2, 3, then returned [[pink|4]]. For ticket 4 it serves one more and returns 5.',
        'Ticket 6 is served last. The flag goes up, but the stack is empty and nobody is left, so the loop ends and returns **nil**.',
      ],
      note: 'inorderSuccessor(root, p = 3) → node 4.',
      scene: {
        kind: 'array',
        headline: 'The sorted line the scan serves',
        rows: [{ label: 'in-order', values: [1, 2, 3, 4, 5, 6] }],
        showIndex: false,
        frames: [
          {
            hint: 'p = 3: served 1, 2, 3, then 4 is returned. 5 and 6 are never served.',
            pointers: [
              { at: 2, label: 'p', tone: 'blue' },
              { at: 3, label: 'next', tone: 'pink' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'p = 3', value: '4', tone: 'pink' },
              { label: 'served', value: '4 of 6' },
            ],
          },
          {
            hint: 'p = 4: served 1 to 4, then 5 is returned.',
            pointers: [
              { at: 3, label: 'p', tone: 'blue' },
              { at: 4, label: 'next', tone: 'pink' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'p = 4', value: '5', tone: 'pink' },
              { label: 'served', value: '5 of 6' },
            ],
          },
          {
            hint: 'p = 6: everyone is served and the line runs out. Return nil.',
            pointers: [
              { at: 5, label: 'p', tone: 'blue' },
              { at: 6, label: 'nil', tone: 'red' },
            ],
            marks: [{ from: 0, to: 5, tone: 'green', style: 'done' }],
            board: [
              { label: 'p = 6', value: 'nil', tone: 'red' },
              { label: 'served', value: '6 of 6' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How far it walks',
      title: 'The later you stand, the longer it walks',
      tone: 'purple',
      body: [
        'The scan serves everyone up to you, plus one. So the bigger your ticket, the more people it serves.',
        'The trip down never needs more stops than the tree is tall. In a balanced tree of a million people, that is about 20 stops, against up to a million for the line-up.',
      ],
      note: 'The stack only ever holds one climb down the tree, so memory stays O(h).',
      scene: {
        kind: 'growth',
        headline: 'People the scan serves on this tree',
        rows: [
          { left: 'p = 1', right: '2 served, returns 2' },
          { left: 'p = 3', right: '4 served, returns 4' },
          { left: 'p = 4', right: '5 served, returns 5' },
          { left: 'p = 6', right: '6 served, returns nil' },
        ],
        mood: 'worried',
        footer: 'One trip down: at most 4 stops here, whatever p is.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The inner loop is the dive left. Each pop serves one person in sorted order. The found flag remembers that you have just been served.',
      ],
      note: 'If the loop ends without a return, you were the last person: nil.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc inorderSuccessor(root *TreeNode, p *TreeNode) *TreeNode {\n\tstack := []*TreeNode{}\n\tcurrent := root\n\tfound := false\n\tfor current != nil || len(stack) > 0 {\n\t\tfor current != nil {\n\t\t\tstack = append(stack, current)\n\t\t\tcurrent = current.Left\n\t\t}\n\t\tcurrent = stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\tif found {\n\t\t\treturn current\n\t\t}\n\t\tif current == p {\n\t\t\tfound = true\n\t\t}\n\t\tcurrent = current.Right\n\t}\n\treturn nil\n}\n',
        notes: [
          {
            match: 'stack := []*TreeNode{}',
            note: 'people waiting to be served',
            tone: 'purple',
            role: 'setup',
            why: 'The stack lets the in-order walk run without recursion.',
          },
          {
            match: 'current := root',
            note: 'start at the top, 5',
            tone: 'orange',
            role: 'setup',
            why: 'The line-up ignores the signposts and starts from the top every time.',
          },
          {
            match: 'found := false',
            note: 'you are not served yet',
            tone: 'blue',
            role: 'setup',
            why: 'The answer is whoever is served after you, so the walk must remember that you went by.',
          },
          {
            match: 'for current != nil || len(stack) > 0 {',
            note: 'until everyone is served',
            tone: 'teal',
            role: 'loop',
            why: 'Running out of people means you were the last ticket.',
          },
          {
            match: 'for current != nil {',
            note: 'dive left',
            tone: 'purple',
            role: 'loop',
            why: 'Smaller tickets hang to the left, so they must be served first.',
          },
          {
            match: 'stack = append(stack, current)',
            note: 'dive left: stack everyone you pass',
            tone: 'purple',
            role: 'push',
            why: 'Pushing 5, 3, 2, 1 remembers who still waits above.',
          },
          {
            match: 'current = current.Left',
            note: 'step to a smaller ticket',
            tone: 'purple',
            role: 'move',
            why: 'Keep going left until nobody is there.',
          },
          {
            match: 'current = stack[len(stack)-1]',
            note: 'the top: next in sorted order',
            tone: 'green',
            role: 'lookup',
            why: 'The top of the stack is always the smallest ticket not served yet.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'off the stack',
            tone: 'green',
            role: 'pop',
            why: 'Shrinking the slice drops the top without copying.',
          },
          {
            match: 'if found {',
            note: 'served right after you?',
            tone: 'pink',
            role: 'branch',
            why: 'In sorted order, the very next person after you holds the smallest bigger ticket.',
          },
          {
            match: 'return current',
            note: '…that one is the answer (4)',
            tone: 'pink',
            role: 'result',
            why: 'The scan stops at once; 5 and 6 are never served.',
          },
          {
            match: 'if current == p {',
            note: 'the very same node, not just the number',
            tone: 'blue',
            role: 'compare',
            why: 'Comparing pointers finds you, not someone else who might share a number.',
          },
          {
            match: 'found = true',
            note: 'you were just served',
            tone: 'blue',
            role: 'update',
            why: 'The flag makes the next pop return.',
          },
          {
            match: 'current = current.Right',
            note: 'step into the right side',
            tone: 'orange',
            role: 'move',
            why: 'After someone come the bigger tickets on their right: from 3 the walk goes to 4.',
          },
          {
            match: 'return nil',
            note: 'you were last: no successor',
            tone: 'red',
            role: 'result',
            why: 'For ticket 6 the flag goes up but nobody is left to serve.',
          },
        ],
        cost: {
          time: 'may serve almost every node first → O(n)',
          space: 'the stack holds one climb down → O(h)',
        },
      },
    },
  ],
};

export default spec;
