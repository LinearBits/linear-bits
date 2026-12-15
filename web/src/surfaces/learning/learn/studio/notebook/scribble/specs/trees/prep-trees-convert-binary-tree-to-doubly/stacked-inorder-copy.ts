import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5] (1 on top, 2 and 3 under it, 4 and 5 under 2)
 * → the new list nil ← 4 ⇄ 2 ⇄ 5 ⇄ 1 ⇄ 3 → nil, returning the node holding 4.
 * Instrumented variant (explicit stack), one line per move:
 *   push 1, 2, 4          stack [1 2 4]
 *   pop 4  stack [1 2]    new 4, Prev nil; tail nil → head = 4; current = nil
 *   pop 2  stack [1]      new 2, Prev 4; 4.Next = 2; current = 2.Right = 5
 *   push 5                stack [1 5]
 *   pop 5  stack [1]      new 5, Prev 2; 2.Next = 5; current = nil
 *   pop 1  stack []       new 1, Prev 5; 5.Next = 1; current = 1.Right = 3
 *   push 3                stack [3]
 *   pop 3  stack []       new 3, Prev 1; 1.Next = 3; current = nil → loop ends
 * Final (Prev, Val, Next): (nil,4,2) (4,2,5) (2,5,1) (5,1,3) (1,3,nil); the tree is unchanged.
 * List nodes have ids L4…L3 and are labelled with their value.
 */

const scene: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 4 },
    { id: '2', x: 28, y: 30 },
    { id: '3', x: 72, y: 30 },
    { id: '4', x: 14, y: 56 },
    { id: '5', x: 42, y: 56 },
    { id: 'L4', x: 10, y: 92 },
    { id: 'L2', x: 30, y: 92 },
    { id: 'L5', x: 50, y: 92 },
    { id: 'L1', x: 70, y: 92 },
    { id: 'L3', x: 90, y: 92 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
    { from: 'L4', to: 'L2', hidden: true },
    { from: 'L2', to: 'L5', hidden: true },
    { from: 'L5', to: 'L1', hidden: true },
    { from: 'L1', to: 'L3', hidden: true },
    { from: '4', to: 'L4', hidden: true, directed: true },
    { from: '2', to: 'L2', hidden: true, directed: true },
    { from: '5', to: 'L5', hidden: true, directed: true },
    { from: '1', to: 'L1', hidden: true, directed: true },
    { from: '3', to: 'L3', hidden: true, directed: true },
  ],
};

const order = ['4', '2', '5', '1', '3'];
const LIST = order.map((id) => `L${id}`);

/** Keep only the hidden edges this scene's frames actually draw. */
const pick = (scene: GraphScene): GraphScene => {
  const used = new Set(
    scene.frames.flatMap((f) =>
      (f.edges ?? []).flatMap((e) => [`${e.from}>${e.to}`, `${e.to}>${e.from}`]),
    ),
  );
  return { ...scene, edges: scene.edges.filter((e) => !e.hidden || used.has(`${e.from}>${e.to}`)) };
};

type Edges = NonNullable<GraphFrame['edges']>;

/**
 * After `k` pops: those rooms green with their new carriages (teal), joined by
 * two-way hooks. When `popped` is set, the k-th room was popped just now and is
 * drawn orange with a dashed copy arrow. Rooms on the stack are yellow.
 */
function built(k: number, stacked: string[], popped: boolean): Omit<GraphFrame, 'hint'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const edges: Edges = [];
  const made = order.slice(0, k);
  for (const id of stacked) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
  made.forEach((id, i) => {
    const now = popped && i === k - 1;
    nodes[id] = now ? 'current' : 'done';
    tones[id] = now ? 'orange' : 'green';
    nodes[`L${id}`] = now ? 'current' : 'done';
    tones[`L${id}`] = now ? 'orange' : 'teal';
    if (i > 0) {
      edges.push({ from: `L${made[i - 1]}`, to: `L${id}`, tone: 'teal', style: 'bold' });
    }
    if (now) edges.push({ from: id, to: `L${id}`, tone: 'orange', style: 'dashed' });
  });
  const tags: Record<string, string> = {};
  if (k > 0) tags.L4 = 'head';
  if (k > 1) tags[`L${made[k - 1]}`] = 'tail';
  const labels: Record<string, string> = {};
  for (const id of made) labels[`L${id}`] = id;
  return { nodes, tones, edges, tags, labels, hide: order.slice(k).map((id) => `L${id}`) };
}

const hands = (head: string, tail: string, current: string) => [
  { label: 'head', value: head, tone: 'blue' as const },
  { label: 'tail', value: tail, tone: 'orange' as const },
  { label: 'current', value: current },
];

const spec: ScribbleSpec = {
  itemId: 'prep-trees-convert-binary-tree-to-doubly',
  solution: {
    approachId: 'stacked-inorder-copy',
    label: 'Stacked inorder copy',
    file: 'variants/stacked-inorder-copy.go',
  },
  title: 'Tree to Doubly List with a stack',
  kicker: 'Stack the rooms on the way down; each pop gets a new carriage hooked to the tail',
  steps: [
    {
      id: 'story',
      label: 'Tree into a train',
      title: 'Turn a tree into a two-way train',
      tone: 'teal',
      body: [
        'A tree of rooms: [[teal|1]] on top, 2 and 3 under it, 4 and 5 under 2. Build a **train** of new carriages holding the same numbers.',
        'The order is **inorder**: left side, then the room, then the right side. Each carriage hooks to the one before (**Prev**) and the one after (**Next**). The two end hooks hold nil.',
      ],
      note: 'The answer here is 4 ⇄ 2 ⇄ 5 ⇄ 1 ⇄ 3. Return the front carriage (4). An empty tree gives no train: nil.',
      scene: {
        kind: 'story',
        headline: 'Tree rooms → train carriages',
        props: [
          { icon: 'tree', label: 'Tree', sub: '1 · 2 3 · 4 5', tone: 'teal', badge: '5' },
          { icon: 'person', label: 'Builder', sub: 'walks inorder', tone: 'orange' },
          { icon: 'chain', label: 'Train', sub: '4 ⇄ 2 ⇄ 5 ⇄ 1 ⇄ 3', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'walk', tone: 'faint' },
          { from: 1, to: 2, label: 'hook on', tone: 'faint', dashed: true },
        ],
        footer: 'This time the builder keeps a stack of rooms in hand.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Recursion, or a stack in your hand?',
      tone: 'pink',
      body: [
        'The main way walks inorder by **calling itself**: left side, then the room, then the right side, making a carriage at each room.',
        'This way does the same walk with an explicit [[green|stack]] of rooms: push rooms while going left, pop the top one, give it a new carriage hooked to the tail, then step to its right side.',
      ],
      note: 'Both make n new carriages, so both use O(n) memory. The stack itself holds at most one room per level.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to walk inorder',
        cards: [
          {
            title: 'Recursive walk',
            lines: ['dfs calls itself', 'new carriage per room', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Stack walk',
            lines: ['push rooms going left', 'pop: a new carriage', 'hook it to the tail'],
            value: 'O(n)',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
        footer: 'Here we follow the stack walk.',
      },
    },
    {
      id: 'dive',
      label: 'Dive left',
      title: 'Push rooms until the left runs out',
      tone: 'orange',
      body: [
        'Inorder must finish a room’s **whole left side** before the room itself. So the builder dives left from 1 to 2 to 4, pushing each room on a [[yellow|stack]] to come back to later.',
        '4 has nothing on its left, and it sits on top of the stack: it is the first room inorder.',
      ],
      note: 'This tree is not sorted, so the train is not sorted either. It just follows inorder.',
      scene: pick({
        ...scene,
        headline: 'Dive left, pushing every room',
        frames: [
          {
            hint: 'current = 1, the root. The stack is empty and no carriage exists yet.',
            nodes: { '1': 'frontier' },
            tones: { '1': 'blue' },
            tags: { '1': 'cur' },
            hide: LIST,
            strip: { label: 'stack', items: [] },
            board: hands('nil', 'nil', '1'),
          },
          {
            hint: 'Push 1 and go Left to 2. Push 2 and go Left to 4. Push 4: its Left is nil.',
            nodes: { '1': 'frontier', '2': 'frontier', '4': 'frontier' },
            tones: { '1': 'yellow', '2': 'yellow', '4': 'yellow' },
            edges: [
              { from: '1', to: '2', tone: 'yellow' },
              { from: '2', to: '4', tone: 'yellow' },
            ],
            hide: LIST,
            strip: { label: 'stack', items: ['1', '2', '4'] },
            board: hands('nil', 'nil', 'nil'),
            say: { text: 'top of the stack: 4, the first room inorder', tone: 'orange' },
          },
        ],
      }),
    },
    {
      id: 'build',
      label: 'Pop and hook',
      title: 'Pop a room, hook a new carriage',
      tone: 'blue',
      body: [
        'Each pop makes a new carriage with Prev = [[orange|tail]]. If there is no tail yet, it is the head; otherwise [[teal|tail.Next]] = the new carriage. It becomes the tail, and the walk steps to the room’s Right.',
      ],
      note: 'Dashed orange = copied from this room. Bold teal = a two-way hook between carriages. Yellow rooms wait on the stack.',
      scene: {
        ...scene,
        headline: 'pop · new carriage · tail ⇄ it',
        frames: [
          {
            ...built(1, ['1', '2'], true),
            hint: 'Pop 4: new carriage 4 with Prev = nil. There is no tail, so head = 4. tail = 4.',
            strip: { label: 'stack', items: ['1', '2'] },
            board: hands('4', '4', 'nil'),
          },
          {
            ...built(2, ['1'], true),
            hint: 'current is nil, so pop 2: new carriage 2, Prev = 4, and 4.Next = 2. current = 5.',
            strip: { label: 'stack', items: ['1'] },
            board: hands('4', '2', '5'),
          },
          {
            ...built(2, ['1', '5'], false),
            hint: 'Dive left from 5: push it. 5 has no Left, so current is nil.',
            strip: { label: 'stack', items: ['1', '5'] },
            board: hands('4', '2', 'nil'),
          },
          {
            ...built(3, ['1'], true),
            hint: 'Pop 5: new carriage 5, hooked 2 ⇄ 5. tail = 5; current = 5.Right = nil.',
            strip: { label: 'stack', items: ['1'] },
            board: hands('4', '5', 'nil'),
          },
          {
            ...built(4, [], true),
            hint: 'Pop 1: new carriage 1, hooked 5 ⇄ 1. tail = 1; current = 1.Right = 3.',
            strip: { label: 'stack', items: [] },
            board: hands('4', '1', '3'),
          },
          {
            ...built(4, ['3'], false),
            hint: 'Dive left from 3: push it. 3 has no Left, so current is nil.',
            strip: { label: 'stack', items: ['3'] },
            board: hands('4', '1', 'nil'),
          },
          {
            ...built(5, [], true),
            hint: 'Pop 3: new carriage 3, hooked 1 ⇄ 3. Stack empty, current nil: return head, 4.',
            strip: { label: 'stack', items: [] },
            board: hands('4', '3', 'nil'),
            say: { text: 'five pops, five new carriages', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The train',
      title: 'Read the train front to back',
      tone: 'green',
      body: [
        'Follow the Next hooks from the head: [[green|4, 2, 5, 1, 3]]. The front’s Prev and the back’s Next hold nil, so the train has two ends.',
      ],
      note: 'convertBinaryTreeToDoubly returns carriage 4. The tree’s rooms keep their old Left and Right.',
      scene: {
        kind: 'array',
        headline: 'nil ← 4 ⇄ 2 ⇄ 5 ⇄ 1 ⇄ 3 → nil',
        showIndex: false,
        rows: [{ label: 'train', values: ['nil', 4, 2, 5, 1, 3, 'nil'] }],
        frames: [
          {
            hint: 'Next hooks run left to right, from the head (4) to the back (3).',
            marks: [{ from: 1, to: 5, tone: 'green', style: 'fill' }],
            pointers: [{ at: 1, label: 'head', tone: 'blue' }],
            hops: [
              { from: 1, to: 2, tone: 'green' },
              { from: 2, to: 3, tone: 'green' },
              { from: 3, to: 4, tone: 'green' },
              { from: 4, to: 5, tone: 'green' },
              { from: 5, to: 6, tone: 'purple', label: 'Next' },
            ],
          },
          {
            hint: 'Prev hooks run back the other way. Carriage 4’s Prev is nil.',
            marks: [{ from: 1, to: 5, tone: 'green', style: 'fill' }],
            pointers: [{ at: 1, label: 'head', tone: 'blue' }],
            hops: [
              { from: 5, to: 4, tone: 'teal' },
              { from: 4, to: 3, tone: 'teal' },
              { from: 3, to: 2, tone: 'teal' },
              { from: 2, to: 1, tone: 'teal' },
              { from: 1, to: 0, tone: 'purple', label: 'Prev' },
            ],
            say: { text: 'two ends, both nil', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'tiny-trees',
      label: 'Tiny trees',
      title: 'No rooms, or just one',
      tone: 'yellow',
      body: [
        'An **empty** tree: current is nil and the stack is empty, so the loop never runs. head stays nil.',
        'A **one-room** tree: push 7, pop 7, make one carriage. There is no tail yet, so it becomes the head, and both its hooks stay [[yellow|nil]].',
      ],
      note: 'No special check for an empty tree is needed: the loop condition already handles it.',
      scene: {
        kind: 'cards',
        headline: 'The same loop handles the tiny cases',
        cards: [
          {
            title: 'Empty tree',
            lines: ['current nil, stack empty', 'the loop never runs', 'answer: nil'],
            value: 'nil',
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'One room: 7',
            lines: ['push 7, then pop 7', 'new carriage 7 = head', 'Prev and Next: nil'],
            value: '7',
            tone: 'orange',
            icon: 'chain',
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
        'The inner loop is the dive left. Each pop makes a carriage already hooked back to tail, hooks tail forward to it, and moves tail on. Then the walk steps right.',
      ],
      note: 'The new carriage gets Prev: tail the moment it is made, so only the Next hook needs a line of its own.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\ntype DoublyNode struct {\n\tVal        int\n\tPrev, Next *DoublyNode\n}\n\nfunc convertBinaryTreeToDoubly(root *TreeNode) *DoublyNode {\n\tstack := []*TreeNode{}\n\tcurrent := root\n\tvar head, tail *DoublyNode\n\tfor current != nil || len(stack) > 0 {\n\t\tfor current != nil {\n\t\t\tstack = append(stack, current)\n\t\t\tcurrent = current.Left\n\t\t}\n\t\tcurrent = stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\tnode := &DoublyNode{Val: current.Val, Prev: tail}\n\t\tif tail == nil {\n\t\t\thead = node\n\t\t} else {\n\t\t\ttail.Next = node\n\t\t}\n\t\ttail = node\n\t\tcurrent = current.Right\n\t}\n\treturn head\n}\n',
        notes: [
          {
            match: 'stack := []*TreeNode{}',
            note: 'rooms waiting for their turn',
            tone: 'yellow',
            role: 'setup',
            why: 'The explicit stack replaces the calls the recursive way would pile up.',
          },
          {
            match: 'current := root',
            note: 'start at room 1',
            tone: 'yellow',
            role: 'setup',
            why: 'The walk begins by diving left from the top room.',
          },
          {
            match: 'var head, tail *DoublyNode',
            note: 'front carriage and last one built',
            tone: 'blue',
            role: 'setup',
            why: 'head is the answer; tail is where the next carriage gets hooked on.',
          },
          {
            match: 'for current != nil || len(stack) > 0 {',
            note: 'until no room is left',
            tone: 'teal',
            role: 'loop',
            why: 'An empty tree fails this at once, so no separate nil check is needed.',
          },
          {
            match: 'for current != nil {',
            note: 'dive left',
            tone: 'yellow',
            role: 'loop',
            why: 'A room’s whole left side comes before it inorder, so go all the way left first.',
          },
          {
            match: 'stack = append(stack, current)',
            note: 'dive left: push each room',
            tone: 'yellow',
            role: 'push',
            why: 'Pushing 1, 2, 4 remembers the way back up.',
          },
          {
            match: 'current = current.Left',
            note: 'step to the left child',
            tone: 'yellow',
            role: 'move',
            why: 'Keep going until there is no left child: room 4.',
          },
          {
            match: 'current = stack[len(stack)-1]',
            note: 'top: the next room inorder',
            tone: 'purple',
            role: 'lookup',
            why: 'The top of the stack is the room whose left side is all done.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'off the stack',
            tone: 'purple',
            role: 'pop',
            why: 'Shrinking the slice drops the top room without copying.',
          },
          {
            match: 'node := &DoublyNode{Val: current.Val, Prev: tail}',
            note: 'new carriage, hooked back to tail',
            tone: 'orange',
            role: 'setup',
            why: 'A new carriage, not the room itself, so the tree keeps its old Left and Right.',
          },
          {
            match: 'if tail == nil {',
            note: 'no carriages yet?',
            tone: 'blue',
            role: 'branch',
            why: 'The first carriage has nothing in front of it to hook onto.',
          },
          {
            match: 'head = node',
            note: 'first carriage: 4 is the head',
            tone: 'blue',
            role: 'store',
            why: 'Carriage 4 is the front of the train and the answer.',
          },
          {
            match: 'tail.Next = node',
            note: 'hook forward: 4 → 2',
            tone: 'teal',
            role: 'move',
            why: 'Prev was set when the carriage was made; this line adds the other half of the two-way hook.',
          },
          {
            match: 'tail = node',
            note: 'the new carriage is the tail',
            tone: 'orange',
            role: 'update',
            why: 'The next carriage will hook onto this one.',
          },
          {
            match: 'current = current.Right',
            note: 'then step right',
            tone: 'yellow',
            role: 'move',
            why: 'After a room come the rooms of its right side: from 2 the walk goes to 5.',
          },
          {
            match: 'return head',
            note: 'return carriage 4',
            tone: 'blue',
            role: 'result',
            why: 'The front of the train: 4 ⇄ 2 ⇄ 5 ⇄ 1 ⇄ 3, or nil for an empty tree.',
          },
        ],
        cost: {
          time: 'every room is pushed and popped once → O(n)',
          space: 'n new carriages, plus a stack one path tall → O(n)',
        },
      },
    },
  ],
};

export default spec;
