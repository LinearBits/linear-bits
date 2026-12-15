import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the BST [4, 2, 5, 1, 3] (4 on top, 2 and 5 under it, 1 and 3 under 2)
 * → the ring 1 ⇄ 2 ⇄ 3 ⇄ 4 ⇄ 5 ⇄ back to 1, returning node 1.
 * Instrumented variant (explicit stack), one line per move:
 *   push 4, 2, 1          stack [4 2 1]
 *   pop 1  stack [4 2]    previous nil → first = 1; current = 1.Right = nil
 *   pop 2  stack [4]      1.Right nil→2, 2.Left 1→1; current = 2.Right = 3
 *   push 3                stack [4 3]
 *   pop 3  stack [4]      2.Right 3→3, 3.Left nil→2; current = nil
 *   pop 4  stack []       3.Right nil→4, 4.Left 2→3; current = 4.Right = 5
 *   push 5                stack [5]
 *   pop 5  stack []       4.Right 5→5, 5.Left nil→4; current = nil → loop ends
 *   close: 1.Left nil→5, 5.Right nil→1; return 1
 * Final (Left, Val, Right): (5,1,2) (1,2,3) (2,3,4) (3,4,5) (4,5,1).
 * A green edge = both pointers between the pair now point at each other.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '4', x: 50, y: 6 },
    { id: '2', x: 28, y: 44 },
    { id: '5', x: 76, y: 44 },
    { id: '1', x: 12, y: 84 },
    { id: '3', x: 44, y: 84 },
  ],
  edges: [
    { from: '4', to: '2' },
    { from: '4', to: '5' },
    { from: '2', to: '1' },
    { from: '2', to: '3' },
    { from: '3', to: '4', hidden: true },
    { from: '1', to: '5', hidden: true },
  ],
};

type Edges = NonNullable<GraphFrame['edges']>;
const linked = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'green',
  style: 'bold',
});
const fresh = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'orange',
  style: 'bold',
});
const gone: Edges[number] = { from: '4', to: '2', tone: 'red', style: 'cross' };

/** Linked beads green, the one popped now orange, beads waiting on the stack yellow. */
function walk(
  done: string[],
  now: string | null,
  stacked: string[],
): Pick<GraphFrame, 'nodes' | 'tones'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of stacked) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
  for (const id of done) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones };
}

const fingers = (first: string, previous: string, current: string) => [
  { label: 'first', value: first, tone: 'blue' as const },
  { label: 'previous', value: previous, tone: 'purple' as const },
  { label: 'current', value: current },
];

const spec: ScribbleSpec = {
  itemId: 'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list',
  solution: {
    approachId: 'iterative-inorder-relink',
    label: 'Iterative inorder relink',
    file: 'variants/iterative-inorder-relink.go',
  },
  title: 'BST to Sorted Ring with a stack',
  kicker: 'Stack the beads on the way down, pop them smallest first, and relink each one',
  steps: [
    {
      id: 'story',
      label: 'Beads into a ring',
      title: 'Restring the tree into a bracelet',
      tone: 'teal',
      body: [
        'Five beads hang on a search tree: [[teal|4]] on top, 2 and 5 under it, 1 and 3 under 2. Smaller beads always hang to the left.',
        'Restring the **same** beads into a bracelet in sorted order. Each bead holds hands both ways: **Left** = the bead before, **Right** = the bead after. Bead 5 holds bead 1, closing the ring.',
      ],
      note: 'No new beads allowed: we only change where the Left and Right hands point. Return the smallest bead (nil for an empty tree).',
      scene: {
        kind: 'story',
        headline: 'Same beads, new hands',
        props: [
          { icon: 'tree', label: 'Search tree', sub: '4 · 2 5 · 1 3', tone: 'teal', badge: '5' },
          { icon: 'gem', label: 'Same 5 beads', sub: 'hands get moved', tone: 'orange' },
          { icon: 'chain', label: 'Bracelet', sub: '1 2 3 4 5, a ring', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'relink', tone: 'faint', dashed: true },
        ],
        footer: 'This time: a stack of beads in your hand does the walking.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Recursion, or a stack in your hand?',
      tone: 'pink',
      body: [
        'The main way walks the tree in sorted order by **calling itself**: left side, then the bead, then the right side, joining each bead to the last one.',
        'This way does the very same walk with an explicit [[green|stack]] instead: push beads while going left, pop the top one, join it to the previous bead, then step to its right side.',
      ],
      note: 'Same O(n) time, same O(h) memory: the stack holds at most one bead per level. It just never calls itself.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to walk in sorted order',
        cards: [
          {
            title: 'Recursive walk',
            lines: ['inorder calls itself', 'join each to the last', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Stack walk',
            lines: ['push beads going left', 'pop = next smallest', 'join it to previous'],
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
      id: 'three-moves',
      label: 'Three moves',
      title: 'Dive left, pop, step right',
      tone: 'orange',
      body: [
        'The stack holds beads still waiting for their turn. **Dive left**: push the current bead and move to its Left, until there is none.',
        '**Pop** the top: it is the smallest bead not yet visited, so join it to previous. Then **step right** to its Right side and start over.',
      ],
      note: 'The loop runs while there is a current bead or anything left on the stack.',
      scene: {
        kind: 'cards',
        headline: 'One round of the loop',
        cards: [
          {
            title: 'Dive left',
            lines: ['push current', 'current = Left', 'until nil'],
            value: 'push',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Pop the top',
            lines: ['next smallest', 'join to previous', 'previous = it'],
            value: 'pop',
            tone: 'purple',
            icon: 'box',
          },
          {
            title: 'Step right',
            lines: ['current =', 'its Right', 'then go again'],
            value: 'Right',
            tone: 'orange',
            icon: 'chain',
          },
        ],
        footer: 'The top of the stack is always the next bead in order.',
      },
    },
    {
      id: 'stack-walk',
      label: 'The stack walk',
      title: 'Pop each bead, join it to previous',
      tone: 'blue',
      body: [
        'Yellow beads wait on the stack. A bold line means both hands point at each other: [[orange|orange]] for the join made just now, [[green|green]] for earlier ones. A [[red|crossed]] line is an old tree hand that got moved away.',
      ],
      note: 'Joining = previous.Right = bead and bead.Left = previous. Some of those hands already pointed the right way.',
      scene: {
        ...tree,
        headline: 'Dive left · pop · join · step right',
        frames: [
          {
            hint: 'Start: current = 4, the root. The stack is empty; first and previous are nil.',
            nodes: { '4': 'frontier' },
            tones: { '4': 'blue' },
            strip: { label: 'stack', items: [] },
            board: fingers('nil', 'nil', '4'),
          },
          {
            ...walk([], null, ['4', '2', '1']),
            hint: 'Dive left: push 4, then 2, then 1. 1 has no Left, so current becomes nil.',
            strip: { label: 'stack', items: ['4', '2', '1'] },
            board: fingers('nil', 'nil', 'nil'),
          },
          {
            ...walk([], '1', ['4', '2']),
            hint: 'Pop 1. No previous yet, so first = 1. previous = 1; current = 1.Right = nil.',
            tags: { '1': 'prev' },
            strip: { label: 'stack', items: ['4', '2'] },
            board: fingers('1', '1', 'nil'),
          },
          {
            ...walk(['1'], '2', ['4']),
            hint: 'Pop 2. Join 1 ⇄ 2: 1.Right = 2 is new, 2.Left = 1 already was. current = 3.',
            tags: { '2': 'prev' },
            edges: [fresh('2', '1')],
            strip: { label: 'stack', items: ['4'] },
            board: fingers('1', '2', '3'),
          },
          {
            ...walk(['1', '2'], null, ['4', '3']),
            hint: 'Dive left from 3: push 3. 3 has no Left, so current is nil again.',
            tags: { '2': 'prev' },
            edges: [linked('2', '1')],
            strip: { label: 'stack', items: ['4', '3'] },
            board: fingers('1', '2', 'nil'),
          },
          {
            ...walk(['1', '2'], '3', ['4']),
            hint: 'Pop 3. Join 2 ⇄ 3: only 3.Left = 2 is new. current = 3.Right = nil.',
            tags: { '3': 'prev' },
            edges: [linked('2', '1'), fresh('2', '3')],
            strip: { label: 'stack', items: ['4'] },
            board: fingers('1', '3', 'nil'),
          },
          {
            ...walk(['1', '2', '3'], '4', []),
            hint: 'Pop 4. Join 3 ⇄ 4: 4.Left moves from 2 to 3, so the 4–2 hand is gone. current = 5.',
            tags: { '4': 'prev' },
            edges: [linked('2', '1'), linked('2', '3'), fresh('3', '4'), gone],
            strip: { label: 'stack', items: [] },
            board: fingers('1', '4', '5'),
          },
          {
            ...walk(['1', '2', '3', '4'], null, ['5']),
            hint: 'Dive left from 5: push 5. 5 has no Left, so current is nil.',
            tags: { '4': 'prev' },
            edges: [linked('2', '1'), linked('2', '3'), linked('3', '4'), gone],
            strip: { label: 'stack', items: ['5'] },
            board: fingers('1', '4', 'nil'),
          },
          {
            ...walk(['1', '2', '3', '4'], '5', []),
            hint: 'Pop 5. Join 4 ⇄ 5: only 5.Left = 4 is new. current is nil, the stack is empty.',
            tags: { '5': 'prev' },
            edges: [linked('2', '1'), linked('2', '3'), linked('3', '4'), gone, fresh('4', '5')],
            strip: { label: 'stack', items: [] },
            board: fingers('1', '5', 'nil'),
          },
          {
            ...walk(['1', '2', '3', '4', '5'], null, []),
            hint: 'Loop over. Close the ring: 1.Left = 5 and 5.Right = 1. Return first, bead 1.',
            tags: { '1': 'first', '5': 'prev' },
            edges: [
              linked('2', '1'),
              linked('2', '3'),
              linked('3', '4'),
              gone,
              linked('4', '5'),
              fresh('1', '5'),
            ],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'first', value: '1', tone: 'blue' },
              { label: 'previous', value: '5', tone: 'purple' },
            ],
            say: { text: 'five pops, five two-way joins, one ring', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'safe',
      label: 'Safe to rewire?',
      title: 'Moving hands mid-walk is safe',
      tone: 'yellow',
      body: [
        'We change hands while the walk is still going. Why doesn’t it get lost? Because each hand is changed only **after** the walk is done with it.',
        'A bead’s Left was used on the dive, before the bead was popped. previous’s Right was read the moment previous was popped (current = its Right).',
      ],
      note: 'At bead 4, 4.Left moved from 2 to 3, but 4 had already been pushed and its left side fully popped.',
      scene: {
        kind: 'cards',
        headline: 'Every hand is moved after its last use',
        cards: [
          {
            title: 'bead.Left=prev',
            lines: ['Left was used on the dive', 'before the bead’s pop', 'e.g. 4.Left: 2 → 3'],
            tone: 'blue',
            icon: 'key',
          },
          {
            title: 'prev.Right=bead',
            lines: ['prev’s Right was read', 'right after prev’s pop', 'e.g. 3.Right: nil → 4'],
            tone: 'purple',
            icon: 'key',
          },
        ],
      },
    },
    {
      id: 'ring',
      label: 'The bracelet',
      title: 'Follow Right hands from bead 1',
      tone: 'green',
      body: [
        'Lay the beads in a circle. Follow [[green|Right]] hands from bead 1: 1, 2, 3, 4, 5, and back to 1. Follow Left hands for the reverse.',
      ],
      note: 'treeToDoublyList returns bead 1, whose Left hand holds bead 5.',
      scene: {
        kind: 'graph',
        headline: 'A sorted ring: 1 ⇄ 2 ⇄ 3 ⇄ 4 ⇄ 5 ⇄ 1',
        nodes: [
          { id: '1', x: 50, y: 6 },
          { id: '2', x: 88, y: 36 },
          { id: '3', x: 74, y: 90 },
          { id: '4', x: 26, y: 90 },
          { id: '5', x: 12, y: 36 },
        ],
        edges: [
          { from: '1', to: '2' },
          { from: '2', to: '3' },
          { from: '3', to: '4' },
          { from: '4', to: '5' },
          { from: '5', to: '1' },
        ],
        frames: [
          {
            hint: 'Every bead holds the one before and the one after. The ring has no end.',
            nodes: { '1': 'current', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tones: { '1': 'orange', '2': 'green', '3': 'green', '4': 'green', '5': 'green' },
            tags: { '1': 'head' },
            edges: [
              linked('1', '2'),
              linked('2', '3'),
              linked('3', '4'),
              linked('4', '5'),
              linked('5', '1'),
            ],
          },
          {
            hint: 'Bead 1 is returned. Its Left is 5 (the biggest), its Right is 2.',
            nodes: { '1': 'current', '2': 'frontier', '5': 'frontier' },
            tones: { '1': 'orange', '2': 'blue', '5': 'purple' },
            tags: { '1': 'head', '2': 'Right', '5': 'Left' },
            edges: [
              { from: '1', to: '2', tone: 'blue', style: 'bold' },
              { from: '5', to: '1', tone: 'purple', style: 'bold' },
            ],
            say: { text: 'return bead 1', tone: 'green' },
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
        'The inner loop is the dive left. The pop hands out beads smallest first; each one is joined to previous, then the walk steps right. The two lines after the loop close the ring.',
      ],
      note: 'Left and Right keep their names, but now mean “before” and “after” in the ring.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc treeToDoublyList(root *TreeNode) *TreeNode {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tstack := []*TreeNode{}\n\tcurrent := root\n\tvar first, previous *TreeNode\n\tfor current != nil || len(stack) > 0 {\n\t\tfor current != nil {\n\t\t\tstack = append(stack, current)\n\t\t\tcurrent = current.Left\n\t\t}\n\t\tcurrent = stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\tif previous == nil {\n\t\t\tfirst = current\n\t\t} else {\n\t\t\tprevious.Right = current\n\t\t\tcurrent.Left = previous\n\t\t}\n\t\tprevious = current\n\t\tcurrent = current.Right\n\t}\n\tfirst.Left = previous\n\tprevious.Right = first\n\treturn first\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no beads?',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty tree has no first bead to return, and the ring-closing lines below would crash on nil.',
          },
          {
            match: 'return nil',
            note: 'empty tree: no ring',
            tone: 'yellow',
            role: 'result',
            why: 'No beads, no bracelet.',
          },
          {
            match: 'stack := []*TreeNode{}',
            note: 'beads waiting for their turn',
            tone: 'yellow',
            role: 'setup',
            why: 'The explicit stack does the job the call stack does in the recursive way.',
          },
          {
            match: 'current := root',
            note: 'start at the top bead, 4',
            tone: 'orange',
            role: 'setup',
            why: 'The walk begins by diving left from the root.',
          },
          {
            match: 'var first, previous *TreeNode',
            note: 'the two fingers',
            tone: 'purple',
            role: 'setup',
            why: 'first remembers bead 1 for closing the ring; previous is the bead to join the next one to.',
          },
          {
            match: 'for current != nil || len(stack) > 0 {',
            note: 'until no bead is left to visit',
            tone: 'teal',
            role: 'loop',
            why: 'Work remains while there is a right side to explore or a bead still waiting on the stack.',
          },
          {
            match: 'for current != nil {',
            note: 'dive left',
            tone: 'blue',
            role: 'loop',
            why: 'Everything to the left is smaller, so it must be popped before the current bead.',
          },
          {
            match: 'stack = append(stack, current)',
            note: 'dive left: push each bead',
            tone: 'blue',
            role: 'push',
            why: 'Pushing 4, 2, 1 saves the way back up that recursion would keep for us.',
          },
          {
            match: 'current = current.Left',
            note: 'step to the smaller side',
            tone: 'blue',
            role: 'move',
            why: 'Each Left is used here, before its bead is popped, so changing it later is safe.',
          },
          {
            match: 'current = stack[len(stack)-1]',
            note: 'top: the next smallest bead',
            tone: 'purple',
            role: 'lookup',
            why: 'The top of the stack is always the smallest bead not yet joined.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'off the stack',
            tone: 'purple',
            role: 'pop',
            why: 'Shrinking the slice drops the top bead without copying.',
          },
          {
            match: 'if previous == nil {',
            note: 'is this the very first bead?',
            tone: 'blue',
            role: 'branch',
            why: 'The first bead has nobody before it to hold hands with.',
          },
          {
            match: 'first = current',
            note: 'no previous yet: bead 1 is first',
            tone: 'blue',
            role: 'store',
            why: 'Bead 1 is the head of the bracelet and the answer to return.',
          },
          {
            match: 'previous.Right = current',
            note: 'join: previous’s after-hand',
            tone: 'green',
            role: 'move',
            why: 'previous’s old Right was already read when it was popped, so it can be moved now.',
          },
          {
            match: 'current.Left = previous',
            note: 'join: bead’s before-hand',
            tone: 'green',
            role: 'move',
            why: 'This bead’s left side was finished before it was popped, so its Left is free to reuse.',
          },
          {
            match: 'previous = current',
            note: 'this bead is now previous',
            tone: 'purple',
            role: 'update',
            why: 'The next bead popped will join onto this one.',
          },
          {
            match: 'current = current.Right',
            note: 'step right',
            tone: 'orange',
            role: 'move',
            why: 'After a bead come the beads of its right side, so the dive restarts there.',
          },
          {
            match: 'first.Left = previous',
            note: 'close the ring: 1.Left = 5',
            tone: 'pink',
            role: 'move',
            why: 'When the loop ends, previous is the biggest bead, 5; joining it to 1 makes a circle.',
          },
          {
            match: 'previous.Right = first',
            note: 'and 5.Right = 1',
            tone: 'pink',
            role: 'move',
            why: 'Both hands must point at each other for the ring to work both ways.',
          },
          {
            match: 'return first',
            note: 'hand back bead 1',
            tone: 'pink',
            role: 'result',
            why: 'The smallest bead is where the sorted bracelet starts.',
          },
        ],
        cost: {
          time: 'every bead is pushed and popped once → O(n)',
          space: 'no new beads; the stack holds one path → O(h)',
        },
      },
    },
  ],
};

export default spec;
