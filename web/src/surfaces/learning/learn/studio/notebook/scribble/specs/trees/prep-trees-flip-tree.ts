import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [4, 2, 7, 1, 3, 6, 9] → [4, 7, 2, 9, 6, 3, 1].
 * Instrumented catalog solution. Go (and Python) evaluate the right-hand side
 * `flipTree(root.Right), flipTree(root.Left)` left to right, so each node flips its RIGHT side first:
 *   enter 4 → enter 7 → enter 9, swap at 9 (leaf) → enter 6, swap at 6 (leaf)
 *   swap at 7: tree [4, 2, 7, 1, 3, 9, 6]
 *   enter 2 → enter 3, swap at 3 (leaf) → enter 1, swap at 1 (leaf)
 *   swap at 2: tree [4, 2, 7, 3, 1, 9, 6]
 *   swap at 4: tree [4, 7, 2, 9, 6, 3, 1]
 *
 * The drawing keeps fixed slots (top, left, right, …) and writes the value that sits in each slot,
 * so a swap shows up as numbers trading places.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'r', x: 50, y: 6 },
    { id: 'L', x: 28, y: 40 },
    { id: 'R', x: 72, y: 40 },
    { id: 'LL', x: 14, y: 80 },
    { id: 'LR', x: 40, y: 80 },
    { id: 'RL', x: 60, y: 80 },
    { id: 'RR', x: 86, y: 80 },
  ],
  edges: [
    { from: 'r', to: 'L' },
    { from: 'r', to: 'R' },
    { from: 'L', to: 'LL' },
    { from: 'L', to: 'LR' },
    { from: 'R', to: 'RL' },
    { from: 'R', to: 'RR' },
  ],
};

type Slots = Record<'r' | 'L' | 'R' | 'LL' | 'LR' | 'RL' | 'RR', string>;

const START: Slots = { r: '4', L: '2', R: '7', LL: '1', LR: '3', RL: '6', RR: '9' };
const AFTER_7: Slots = { ...START, RL: '9', RR: '6' };
const AFTER_2: Slots = { ...AFTER_7, LL: '3', LR: '1' };
const FINAL: Slots = { r: '4', L: '7', R: '2', LL: '9', LR: '6', RL: '3', RR: '1' };

/** Values written into the slots; flipped nodes green, waiting calls visited, the current call orange. */
function at(
  slots: Slots,
  now: string | null,
  flipped: string[] = [],
  waiting: string[] = [],
): Pick<GraphFrame, 'nodes' | 'tones' | 'labels'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of waiting) nodes[id] = 'visited';
  for (const id of flipped) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, labels: slots };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-flip-tree',
  title: 'How Flip Tree works',
  kicker: 'Hold a tree up to a mirror: every left becomes a right, all the way down',
  steps: [
    {
      id: 'story',
      label: 'The mirror lake',
      title: 'A tree and its reflection',
      tone: 'teal',
      body: [
        'A tree of 7 numbers stands next to a still lake. In the water you see its [[teal|mirror image]]: what was on the left is now on the right.',
        'Turn the real tree into its reflection, **in place**: at every node, the left child and the right child trade places.',
      ],
      note: 'Nothing is copied: we move the same nodes around and return the same root.',
      scene: {
        kind: 'story',
        headline: 'Tree [4, 2, 7, 1, 3, 6, 9]',
        props: [
          { icon: 'tree', label: 'The tree', sub: '[4,2,7,1,3,6,9]', tone: 'green' },
          { icon: 'water', label: 'Mirror lake', sub: 'left ↔ right', tone: 'blue' },
          { icon: 'tree', label: 'Reflection', sub: 'every side swapped', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint' },
          { from: 1, to: 2, tone: 'faint' },
        ],
        footer: 'An empty tree stays empty.',
      },
    },
    {
      id: 'top-only',
      label: 'Swap the top only?',
      title: 'Is one swap at the top enough?',
      tone: 'pink',
      body: [
        'Swap just 4’s two children: 7 moves left and 2 moves right. Looks mirrored… but under 7, the 6 is still on the left of the 9.',
        'In a mirror, **everything** flips, so the swap has to happen at [[green|every node]], deep down too.',
      ],
      note: 'One swap at the top gives [4, 7, 2, 6, 9, 1, 3]. The real mirror is [4, 7, 2, 9, 6, 3, 1].',
      scene: {
        kind: 'cards',
        headline: 'How many swaps make a mirror?',
        cards: [
          {
            title: 'Swap top only',
            lines: ['7 left, 2 right', 'but 6 still left of 9', 'inside is not mirrored'],
            tone: 'red',
            icon: 'tree',
          },
          {
            title: 'Swap everywhere',
            lines: ['swap at every node', 'flip the children first', 'then trade them'],
            tone: 'green',
            icon: 'water',
            wins: true,
          },
        ],
        footer: 'A mirror of a tree = mirror each side, then trade the sides.',
      },
    },
    {
      id: 'idea',
      label: 'One node’s job',
      title: 'Flip both sides, then trade them',
      tone: 'purple',
      body: [
        'Each node does one small job: flip its right side, flip its left side, then put the flipped right on the **left** and the flipped left on the **right**.',
        'A leaf has two empty sides, so trading them changes nothing. That is where the work stops.',
      ],
      note: 'In Go: root.Left, root.Right = flipTree(root.Right), flipTree(root.Left).',
      scene: {
        ...tree,
        headline: 'The job at node 7',
        frames: [
          {
            hint: 'Node 7 has 6 on the left, 9 on the right. Both are leaves: flipping them changes nothing.',
            ...at(START, 'R', ['RL', 'RR']),
            nodes: {
              R: 'current',
              RL: 'done',
              RR: 'done',
              r: 'dim',
              L: 'dim',
              LL: 'dim',
              LR: 'dim',
            },
            edges: [
              { from: 'R', to: 'RL', tone: 'orange', style: 'bold' },
              { from: 'R', to: 'RR', tone: 'orange', style: 'bold' },
            ],
          },
          {
            hint: 'Trade them: 9 goes to the left, 6 goes to the right. 7’s side is now mirrored.',
            ...at(AFTER_7, 'R', ['RL', 'RR']),
            nodes: {
              R: 'current',
              RL: 'done',
              RR: 'done',
              r: 'dim',
              L: 'dim',
              LL: 'dim',
              LR: 'dim',
            },
            edges: [
              { from: 'R', to: 'RL', tone: 'green', style: 'bold' },
              { from: 'R', to: 'RR', tone: 'green', style: 'bold' },
            ],
            say: { text: '6 · 9 → 9 · 6', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Flip the whole tree',
      title: 'Right side first, then left, then trade',
      tone: 'green',
      body: [
        'Go runs flipTree(root.Right) **before** flipTree(root.Left), so each node flips its right side first. Only after both come back does it trade.',
        'The strip is the stack of open calls, with the [[orange|current]] one on top; [[green|green]] nodes are already flipped.',
      ],
      note: 'The circles are fixed spots; the numbers in them move when a swap happens.',
      scene: {
        ...tree,
        headline: 'Numbers move between fixed spots',
        frames: [
          {
            hint: 'Start at 4. Before swapping anything, it flips its right side (7) first.',
            ...at(START, 'r'),
            strip: { label: 'stack', items: ['4'] },
          },
          {
            hint: '7 also starts on its right: 9. A leaf, so swapping its empty sides changes nothing.',
            ...at(START, 'RR', [], ['r', 'R']),
            strip: { label: 'stack', items: ['4', '7', '9'] },
          },
          {
            hint: 'Then 7’s left: 6. Also a leaf: nothing to trade.',
            ...at(START, 'RL', ['RR'], ['r', 'R']),
            strip: { label: 'stack', items: ['4', '7', '6'] },
          },
          {
            hint: 'Both of 7’s sides are back. Trade: old right 9 goes left, old left 6 goes right.',
            ...at(AFTER_7, 'R', ['RL', 'RR'], ['r']),
            edges: [
              { from: 'R', to: 'RL', tone: 'orange', style: 'bold' },
              { from: 'R', to: 'RR', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['4', '7'] },
          },
          {
            hint: 'Now 4’s left side: 2. Right first again: 3 is a leaf, nothing to trade.',
            ...at(AFTER_7, 'LR', ['R', 'RL', 'RR'], ['r', 'L']),
            strip: { label: 'stack', items: ['4', '2', '3'] },
          },
          {
            hint: 'Then 2’s left: 1, also a leaf.',
            ...at(AFTER_7, 'LL', ['R', 'RL', 'RR', 'LR'], ['r', 'L']),
            strip: { label: 'stack', items: ['4', '2', '1'] },
          },
          {
            hint: 'Back at 2: trade. 3 goes left, 1 goes right.',
            ...at(AFTER_2, 'L', ['R', 'RL', 'RR', 'LR', 'LL'], ['r']),
            edges: [
              { from: 'L', to: 'LL', tone: 'orange', style: 'bold' },
              { from: 'L', to: 'LR', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['4', '2'] },
          },
          {
            hint: 'Back at 4: trade the two whole sides. The 7-side moves left, the 2-side moves right.',
            ...at(FINAL, 'r', ['L', 'R', 'LL', 'LR', 'RL', 'RR']),
            edges: [
              { from: 'r', to: 'L', tone: 'orange', style: 'bold' },
              { from: 'r', to: 'R', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['4'] },
            say: { text: 'whole subtrees move with their parent', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The mirrored tree',
      title: 'The tree is now its own reflection',
      tone: 'pink',
      body: [
        'Every node traded its children once: 4, 7, 2 and the four leaves. Read top to bottom, left to right, it is now [[pink|4, 7, 2, 9, 6, 3, 1]].',
      ],
      note: 'flipTree returns the same root, 4: the tree was changed in place.',
      scene: {
        ...tree,
        headline: 'After flipTree',
        frames: [
          {
            hint: '4 on top; 7 on the left with 9 and 6; 2 on the right with 3 and 1.',
            ...at(FINAL, null, ['r', 'L', 'R', 'LL', 'LR', 'RL', 'RR']),
            tones: {
              r: 'pink',
              L: 'purple',
              LL: 'purple',
              LR: 'purple',
              R: 'teal',
              RL: 'teal',
              RR: 'teal',
            },
            board: [{ label: 'result', value: '[4,7,2,9,6,3,1]', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'check',
      label: 'Check by levels',
      title: 'Each level reads backwards',
      tone: 'yellow',
      body: [
        'A quick check: write the tree out level by level, before and after. In a mirror, **each level** reads backwards.',
      ],
      note: 'Level 2 was 2 7, now 7 2. Level 3 was 1 3 6 9, now 9 6 3 1.',
      scene: {
        kind: 'array',
        headline: 'Level by level, before and after',
        showIndex: false,
        rows: [
          { label: 'before', values: [4, 2, 7, 1, 3, 6, 9] },
          { label: 'after', values: [4, 7, 2, 9, 6, 3, 1] },
        ],
        frames: [
          {
            hint: 'Level 1 is just the root, 4: one number reads the same both ways.',
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, tone: 'pink', style: 'ring' },
            ],
          },
          {
            hint: 'Level 2: 2 7 became 7 2.',
            marks: [
              { row: 0, from: 1, to: 2, tone: 'orange', style: 'bracket' },
              { row: 1, from: 1, to: 2, tone: 'orange', style: 'bracket' },
            ],
            links: [
              { from: [0, 1], to: [1, 2], tone: 'orange' },
              { from: [0, 2], to: [1, 1], tone: 'orange' },
            ],
          },
          {
            hint: 'Level 3: 1 3 6 9 became 9 6 3 1. Every level is reversed: a true mirror.',
            marks: [
              { row: 0, from: 3, to: 6, tone: 'green', style: 'bracket' },
              { row: 1, from: 3, to: 6, tone: 'green', style: 'bracket' },
            ],
            links: [
              { from: [0, 3], to: [1, 6], tone: 'green' },
              { from: [0, 6], to: [1, 3], tone: 'green' },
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
        'Three lines of work. An empty spot returns nil; otherwise flip both sides and store them crossed over, in one assignment.',
      ],
      note: 'Both calls run before either field is written, so the old Left and Right are not lost mid-swap.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc flipTree(root *TreeNode) *TreeNode {\n\tif root == nil {\n\t\treturn nil\n\t}\n\troot.Left, root.Right = flipTree(root.Right), flipTree(root.Left)\n\treturn root\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'empty spot: nothing to flip',
            tone: 'yellow',
            role: 'guard',
            why: 'Below every leaf are empty spots; this is where the flipping stops.',
          },
          {
            match: 'return nil',
            note: 'hand back nothing',
            tone: 'yellow',
            role: 'result',
            why: 'An empty side stays empty after flipping.',
          },
          {
            match: 'root.Left, root.Right = flipTree(root.Right), flipTree(root.Left)',
            note: 'flip right, flip left, then trade (7: 6·9 → 9·6)',
            tone: 'orange',
            role: 'recurse',
            why: 'Both sides are flipped first, then traded in one line, so neither is lost mid-swap.',
          },
          {
            match: 'return root',
            note: 'same root, now mirrored',
            tone: 'pink',
            role: 'result',
            why: 'The tree is changed in place; returning the root lets the parent hang it on its other side.',
          },
        ],
        cost: {
          time: 'one trade per node → O(n)',
          space: 'recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
