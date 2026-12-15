import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5] (1 on top, 2 and 3 under it, 4 and 5 under 2)
 * → the new list nil ← 4 ⇄ 2 ⇄ 5 ⇄ 1 ⇄ 3 → nil, returning the node holding 4.
 * Instrumented catalog solution, one line per visit (inorder):
 *   visit 4: new cur 4, head = 4, prev nil → no link, prev = 4
 *   visit 2: new cur 2, link 4 ⇄ 2, prev = 2
 *   visit 5: new cur 5, link 2 ⇄ 5, prev = 5
 *   visit 1: new cur 1, link 5 ⇄ 1, prev = 1
 *   visit 3: new cur 3, link 1 ⇄ 3, prev = 3
 * Final (Prev, Val, Next): (nil,4,2) (4,2,5) (2,5,1) (5,1,3) (1,3,nil).
 * The tree is not a search tree, so the list is in inorder, not sorted.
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
 * State after visiting the first `k` rooms in inorder: those rooms green, the
 * last one orange with its new copy, the copies built so far joined by teal two-way hooks.
 */
function visit(k: number, waiting: string[] = []): Omit<GraphFrame, 'hint'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const edges: Edges = [];
  const built = order.slice(0, k);
  for (const id of waiting) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
  built.forEach((id, i) => {
    const now = i === k - 1;
    nodes[id] = now ? 'current' : 'done';
    tones[id] = now ? 'orange' : 'green';
    nodes[`L${id}`] = now ? 'current' : 'done';
    tones[`L${id}`] = now ? 'orange' : 'teal';
    if (i > 0) {
      edges.push({
        from: `L${built[i - 1]}`,
        to: `L${id}`,
        tone: 'teal',
        style: 'bold',
      });
    }
    if (now) edges.push({ from: id, to: `L${id}`, tone: 'orange', style: 'dashed' });
  });
  const tags: Record<string, string> = {};
  if (k > 0) tags.L4 = 'head';
  if (k > 1) tags[`L${built[k - 1]}`] = 'prev';
  const shown: Record<string, string> = {};
  for (const id of built) shown[`L${id}`] = id;
  return {
    nodes,
    tones,
    edges,
    tags,
    labels: shown,
    hide: order.slice(k).map((id) => `L${id}`),
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-convert-binary-tree-to-doubly',
  title: 'How Tree to Doubly Linked List works',
  kicker: 'Copy a tree’s rooms into a train, one carriage per inorder visit',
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
        footer: 'Each carriage is new; the tree itself is not changed.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two passes or one',
      title: 'Write a list first, or hook as you go?',
      tone: 'pink',
      body: [
        'The first idea: walk the tree, write the numbers on a [[red|side list]], then walk that list and build the train.',
        'Better: build each carriage **the moment** the walk reaches its room, and hook it straight onto the last carriage built.',
      ],
      note: 'All you need to remember is the last carriage built (prev) and the front one (head).',
      scene: {
        kind: 'cards',
        headline: 'Two walks, or one?',
        cards: [
          {
            title: 'Two passes',
            lines: ['walk: write 4 2 5 1 3', 'then build 5 carriages', 'and hook neighbours'],
            value: '2 walks',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Hook as you go',
            lines: ['walk inorder once', 'new carriage per room', 'hook it to prev'],
            value: '1 walk',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'inorder',
      label: 'Inorder order',
      title: 'Which room comes first?',
      tone: 'orange',
      body: [
        'Inorder finishes a room’s **whole left side** before the room itself. So the walk dives left from 1 to 2 to 4: 4 has nothing on its left, so it is first.',
        'Then 2, then 2’s right side 5, then 1, then 3. Rooms that wait for their left side are [[yellow|yellow]].',
      ],
      note: 'This tree is not sorted, so the train is not sorted either. It just follows inorder.',
      scene: pick({
        ...scene,
        headline: 'Dive left before writing anything',
        frames: [
          {
            ...visit(0, ['1']),
            hint: 'Arrive at 1. It must wait: its left side comes first.',
            board: [
              { label: 'head', value: 'nil' },
              { label: 'prev', value: 'nil' },
            ],
          },
          {
            ...visit(0, ['1', '2']),
            hint: 'Down to 2. It waits too. Down to 4, which has no left side.',
            edges: [
              { from: '1', to: '2', tone: 'yellow' },
              { from: '2', to: '4', tone: 'yellow' },
            ],
            board: [
              { label: 'head', value: 'nil' },
              { label: 'prev', value: 'nil' },
            ],
            say: { text: '4 is the first room inorder', tone: 'orange' },
          },
        ],
      }),
    },
    {
      id: 'build',
      label: 'Hook each carriage',
      title: 'New carriage, hook it to prev',
      tone: 'blue',
      body: [
        'At each room: make a new carriage **cur**. If there is no head yet, cur is the head. If there is a prev, hook both ways: [[teal|prev.Next = cur]] and [[teal|cur.Prev = prev]].',
        'Then cur becomes prev, and the walk goes on to the room’s right side.',
      ],
      note: 'Dashed orange = copied from this room. Bold = a two-way hook between carriages.',
      scene: {
        ...scene,
        headline: 'cur := new carriage; prev ⇄ cur',
        frames: [
          {
            ...visit(1, ['1', '2']),
            hint: 'Visit 4: new carriage 4. No head yet, so head = 4. No prev, so no hook.',
            board: [
              { label: 'head', value: '4', tone: 'blue' },
              { label: 'prev', value: '4', tone: 'orange' },
            ],
          },
          {
            ...visit(2, ['1']),
            hint: 'Back at 2: new carriage 2. Hook 4 ⇄ 2. Now prev = 2.',
            board: [
              { label: 'head', value: '4', tone: 'blue' },
              { label: 'prev', value: '2', tone: 'orange' },
              { label: 'hooked', value: '4⇄2', tone: 'teal' },
            ],
          },
          {
            ...visit(3, ['1']),
            hint: '2’s right side: new carriage 5. Hook 2 ⇄ 5. Now prev = 5.',
            board: [
              { label: 'head', value: '4', tone: 'blue' },
              { label: 'prev', value: '5', tone: 'orange' },
              { label: 'hooked', value: '2⇄5', tone: 'teal' },
            ],
          },
          {
            ...visit(4),
            hint: '1’s left side is done: new carriage 1. Hook 5 ⇄ 1. Now prev = 1.',
            board: [
              { label: 'head', value: '4', tone: 'blue' },
              { label: 'prev', value: '1', tone: 'orange' },
              { label: 'hooked', value: '5⇄1', tone: 'teal' },
            ],
          },
          {
            ...visit(5),
            hint: '1’s right side: new carriage 3. Hook 1 ⇄ 3. Now prev = 3.',
            board: [
              { label: 'head', value: '4', tone: 'blue' },
              { label: 'prev', value: '3', tone: 'orange' },
              { label: 'hooked', value: '1⇄3', tone: 'teal' },
            ],
            say: { text: 'walk over: return head, carriage 4', tone: 'blue' },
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
      note: 'convertBinaryTreeToDoubly returns carriage 4.',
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
        'An **empty** tree: dfs stops at once, head is never set, so the answer is nil.',
        'A **one-room** tree: one carriage is made. It is the head, and there is no prev to hook to, so both its hooks stay [[yellow|nil]].',
      ],
      note: 'The “if prev != nil” check is what keeps the very first carriage from hooking onto nothing.',
      scene: {
        kind: 'cards',
        headline: 'The same code handles the tiny cases',
        cards: [
          {
            title: 'Empty tree',
            lines: ['dfs(nil) returns at once', 'head stays nil', 'answer: nil'],
            value: 'nil',
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'One room: 7',
            lines: ['one new carriage 7', 'head = 7, no prev', 'Prev and Next: nil'],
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
        'An inorder walk. The middle of it makes a carriage and hooks it to prev. head is set once, at the very first carriage.',
      ],
      note: 'An empty tree never sets head, so the function returns nil.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\ntype DoublyNode struct {\n\tVal        int\n\tPrev, Next *DoublyNode\n}\n\nfunc convertBinaryTreeToDoubly(root *TreeNode) *DoublyNode {\n\tvar head, prev *DoublyNode\n\tvar dfs func(*TreeNode)\n\tdfs = func(node *TreeNode) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tdfs(node.Left)\n\t\tcur := &DoublyNode{Val: node.Val}\n\t\tif head == nil {\n\t\t\thead = cur\n\t\t}\n\t\tif prev != nil {\n\t\t\tprev.Next = cur\n\t\t\tcur.Prev = prev\n\t\t}\n\t\tprev = cur\n\t\tdfs(node.Right)\n\t}\n\tdfs(root)\n\treturn head\n}\n',
        notes: [
          {
            match: 'var head, prev *DoublyNode',
            note: 'front carriage and last one built',
            tone: 'blue',
            role: 'setup',
            why: 'head is the answer; prev is the carriage the next one hooks onto.',
          },
          {
            match: 'var dfs func(*TreeNode)',
            note: 'name the walker first',
            tone: 'yellow',
            role: 'setup',
            why: 'Go needs the name declared before the walker can call itself.',
          },
          {
            match: 'dfs = func(node *TreeNode) {',
            note: 'visit rooms in inorder',
            tone: 'yellow',
            role: 'recurse',
            why: 'Left side, room, right side gives the train order 4, 2, 5, 1, 3.',
          },
          {
            match: 'if node == nil {',
            note: 'no room here?',
            tone: 'yellow',
            role: 'guard',
            why: 'Empty spots end that branch of the walk, and an empty tree stops at once.',
          },
          {
            match: 'return',
            note: 'go back up',
            tone: 'yellow',
            role: 'guard',
            why: 'No carriage to build for an empty spot.',
          },
          {
            match: 'dfs(node.Left)',
            note: 'whole left side first',
            tone: 'yellow',
            role: 'recurse',
            why: 'Inorder finishes everything on the left before the room, so 4 is built before 2.',
          },
          {
            match: 'cur := &DoublyNode{Val: node.Val}',
            note: 'a new carriage for this room',
            tone: 'orange',
            role: 'setup',
            why: "The train uses new carriages; the tree's rooms are left as they are.",
          },
          {
            match: 'if head == nil {',
            note: 'no front carriage yet?',
            tone: 'blue',
            role: 'branch',
            why: 'Only the very first carriage built has no head before it.',
          },
          {
            match: 'head = cur',
            note: 'first carriage: 4 is the head',
            tone: 'blue',
            role: 'store',
            why: "The first room inorder reaches is the train's front, which is what we return.",
          },
          {
            match: 'if prev != nil {',
            note: 'a carriage to hook onto?',
            tone: 'teal',
            role: 'branch',
            why: 'The first carriage has nobody before it; every later one does.',
          },
          {
            match: 'prev.Next = cur',
            note: 'hook forward: 4 → 2',
            tone: 'teal',
            role: 'move',
            why: 'The last carriage built now points ahead to the new one.',
          },
          {
            match: 'cur.Prev = prev',
            note: 'hook back: 2 → 4',
            tone: 'teal',
            role: 'move',
            why: 'And the new one points back, so the train runs both ways.',
          },
          {
            match: 'prev = cur',
            note: 'cur is now the last built',
            tone: 'orange',
            role: 'update',
            why: 'The next carriage will hook onto this one.',
          },
          {
            match: 'dfs(node.Right)',
            note: 'then the right side',
            tone: 'yellow',
            role: 'recurse',
            why: 'Rooms on the right come after this room in inorder.',
          },
          {
            match: 'dfs(root)',
            note: 'walk the whole tree',
            tone: 'yellow',
            role: 'recurse',
            why: 'One walk builds and hooks every carriage.',
          },
          {
            match: 'return head',
            note: 'the train starts at 4',
            tone: 'green',
            role: 'result',
            why: 'The front carriage gives access to the whole train; it is nil for an empty tree.',
          },
        ],
        cost: {
          time: 'every room is visited once → O(n)',
          space: 'n new carriages + recursion as deep as the tree → O(n)',
        },
      },
    },
  ],
};

export default spec;
