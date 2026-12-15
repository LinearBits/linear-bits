import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the BST [4, 2, 5, 1, 3] (4 on top, 2 and 5 under it, 1 and 3 under 2)
 * → the ring 1 ⇄ 2 ⇄ 3 ⇄ 4 ⇄ 5 ⇄ back to 1, returning node 1.
 * Instrumented catalog solution, at each in-order visit:
 *   at 1: last nil → first = 1
 *   at 2: last 1 → 1.Right = 2 (was nil), 2.Left = 1 (was 1)
 *   at 3: last 2 → 2.Right = 3 (was 3),   3.Left = 2 (was nil)
 *   at 4: last 3 → 3.Right = 4 (was nil), 4.Left = 3 (was 2)
 *   at 5: last 4 → 4.Right = 5 (was 5),   5.Left = 4 (was nil)
 *   close: 1.Left = 5 (was nil), 5.Right = 1 (was nil); return 1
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

/** Linked rooms green, the one visited now orange. */
function walk(done: string[], now: string | null): Pick<GraphFrame, 'nodes' | 'tones'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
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

const spec: ScribbleSpec = {
  itemId: 'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list',
  title: 'How BST to Sorted Ring works',
  kicker: 'Five beads hang on a tree; restring the same beads into a sorted bracelet',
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
        footer: 'Return bead 1, the smallest; its Left hand holds bead 5.',
      },
    },
    {
      id: 'two-ways',
      label: 'Copy or relink',
      title: 'Copy into a list, or move the hands?',
      tone: 'pink',
      body: [
        'One idea: collect the beads into a side list, sort them, then link neighbours. It works, but it needs a [[red|whole extra list]] and a sort.',
        'Smarter: a search tree already knows the sorted order. Walk it in that order and fix each bead’s hands **as you pass it**.',
      ],
      note: 'The relink walk keeps only two extra fingers: first and last.',
      scene: {
        kind: 'cards',
        headline: 'An extra list, or two fingers?',
        cards: [
          {
            title: 'Collect + sort',
            lines: ['copy 5 beads to a list', 'sort it: n log n', 'then link neighbours'],
            value: '+n list',
            tone: 'red',
            icon: 'shelf',
          },
          {
            title: 'Relink in order',
            lines: ['walk in sorted order', 'link each to the last one', 'fingers: first, last'],
            value: '+2 fingers',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'inorder-sorted',
      label: 'Inorder is sorted',
      title: 'Left, me, right = smallest first',
      tone: 'orange',
      body: [
        'An **inorder** walk visits a bead’s whole left side, then the bead, then its right side. In a search tree the left side is all smaller and the right side all bigger.',
        'So inorder meets the beads in [[orange|sorted order]]: 1, 2, 3, 4, 5.',
      ],
      note: 'This is the whole trick: the walk order IS the bracelet order.',
      scene: pick({
        ...tree,
        headline: 'The inorder walk meets 1, 2, 3, 4, 5',
        frames: [
          {
            hint: 'The search tree. Left is smaller, right is bigger, at every bead.',
            strip: { label: 'inorder', items: [] },
          },
          {
            hint: 'Inorder dives left first: 4 → 2 → 1. Bead 1 has no left side, so it comes first.',
            ...walk([], '1'),
            tags: { '1': '1st' },
            strip: { label: 'inorder', items: ['1'] },
          },
          {
            hint: 'Then 2, its right side 3, then 4, then 4’s right side 5.',
            ...walk(['1', '2', '3', '4', '5'], null),
            tags: { '1': '1st', '2': '2nd', '3': '3rd', '4': '4th', '5': '5th' },
            strip: { label: 'inorder', items: ['1', '2', '3', '4', '5'] },
            say: { text: 'inorder of a search tree comes out sorted', tone: 'orange' },
          },
        ],
      }),
    },
    {
      id: 'fingers',
      label: 'first and last',
      title: 'Two fingers: first and last',
      tone: 'purple',
      body: [
        '[[purple|last]] points at the bead visited just before. At each new bead: if there is a last, join them: **last.Right = bead** and **bead.Left = last**.',
        'If there is no last yet, this is the very first bead: remember it as [[blue|first]]. Either way, the bead becomes the new last.',
      ],
      note: 'At the end, first and last hold hands too, which closes the ring.',
      scene: {
        kind: 'cards',
        headline: 'At each bead in inorder',
        cards: [
          {
            title: 'No last yet',
            lines: ['this is the smallest', 'first = bead', 'last = bead'],
            value: 'first',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'There is a last',
            lines: ['last.Right = bead', 'bead.Left = last', 'last = bead'],
            value: 'join',
            tone: 'purple',
            icon: 'chain',
          },
        ],
        footer: 'After the walk: first.Left = last, last.Right = first.',
      },
    },
    {
      id: 'relink-walk',
      label: 'The relink walk',
      title: 'Join each bead to the last one',
      tone: 'blue',
      body: [
        'Follow the walk. A bold line means both hands point at each other: [[orange|orange]] for the join made just now, [[green|green]] for earlier ones. A [[red|crossed]] line is an old tree hand that got moved away.',
      ],
      note: 'Three of the joins (2–1, 2–3, 4–5) reuse a tree hand that already pointed the right way; only the other hand changes.',
      scene: {
        ...tree,
        headline: 'Join last ⇄ bead, then last = bead',
        frames: [
          {
            hint: 'Start: first and last are both nil. Every hand still points like the tree.',
            board: [
              { label: 'first', value: 'nil' },
              { label: 'last', value: 'nil' },
            ],
          },
          {
            hint: 'Walk down to 1. No last yet, so first = 1. Then last = 1.',
            ...walk([], '1'),
            tags: { '1': 'last' },
            board: [
              { label: 'first', value: '1', tone: 'blue' },
              { label: 'last', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Visit 2. 1.Right = 2 (new), 2.Left = 1 (already). Now last = 2.',
            ...walk(['1'], '2'),
            tags: { '2': 'last' },
            edges: [fresh('2', '1')],
            board: [
              { label: 'first', value: '1', tone: 'blue' },
              { label: 'last', value: '2', tone: 'purple' },
              { label: 'joined', value: '1⇄2', tone: 'orange' },
            ],
          },
          {
            hint: 'Visit 3. 2.Right = 3 (already), 3.Left = 2 (new). Now last = 3.',
            ...walk(['1', '2'], '3'),
            tags: { '3': 'last' },
            edges: [linked('2', '1'), fresh('2', '3')],
            board: [
              { label: 'first', value: '1', tone: 'blue' },
              { label: 'last', value: '3', tone: 'purple' },
              { label: 'joined', value: '2⇄3', tone: 'orange' },
            ],
          },
          {
            hint: 'Visit 4. 3.Right = 4 (new), 4.Left = 3: it used to hold 2, so the 4–2 hand is gone.',
            ...walk(['1', '2', '3'], '4'),
            tags: { '4': 'last' },
            edges: [
              linked('2', '1'),
              linked('2', '3'),
              fresh('3', '4'),
              { from: '4', to: '2', tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'first', value: '1', tone: 'blue' },
              { label: 'last', value: '4', tone: 'purple' },
              { label: 'joined', value: '3⇄4', tone: 'orange' },
            ],
          },
          {
            hint: 'Visit 5. 4.Right = 5 (already), 5.Left = 4 (new). Now last = 5.',
            ...walk(['1', '2', '3', '4'], '5'),
            tags: { '5': 'last' },
            edges: [
              linked('2', '1'),
              linked('2', '3'),
              linked('3', '4'),
              { from: '4', to: '2', tone: 'red', style: 'cross' },
              fresh('4', '5'),
            ],
            board: [
              { label: 'first', value: '1', tone: 'blue' },
              { label: 'last', value: '5', tone: 'purple' },
              { label: 'joined', value: '4⇄5', tone: 'orange' },
            ],
          },
          {
            hint: 'Walk over. Close the ring: 1.Left = 5 and 5.Right = 1. Return first, bead 1.',
            ...walk(['1', '2', '3', '4', '5'], null),
            tags: { '1': 'first', '5': 'last' },
            edges: [
              linked('2', '1'),
              linked('2', '3'),
              linked('3', '4'),
              { from: '4', to: '2', tone: 'red', style: 'cross' },
              linked('4', '5'),
              fresh('1', '5'),
            ],
            board: [
              { label: 'first', value: '1', tone: 'blue' },
              { label: 'last', value: '5', tone: 'purple' },
              { label: 'joined', value: '5⇄1', tone: 'orange' },
            ],
            say: { text: 'five beads, five two-way joins, one ring', tone: 'green' },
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
        'We change hands while still walking the tree. Why doesn’t the walk get lost? Because each hand is changed only **after** the walk is done with it.',
        'bead.Left changes only once the bead’s whole left side is finished. last.Right changes after last’s right side was already handed to the walk.',
      ],
      note: 'At bead 4, 4.Left moved from 2 to 3, but the walk had already finished everything on 4’s left.',
      scene: {
        kind: 'cards',
        headline: 'Every hand is moved after its last use',
        cards: [
          {
            title: 'bead.Left=last',
            lines: ['set after the left side', 'was fully walked', 'e.g. 4.Left: 2 → 3'],
            tone: 'blue',
            icon: 'key',
          },
          {
            title: 'last.Right=bead',
            lines: ['last already passed its', 'right side to the walk', 'e.g. 3.Right: nil → 4'],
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
        'An inorder walk with two fingers. Each visit joins the bead to last; the two lines after the walk close the ring.',
      ],
      note: 'Left and Right keep their names, but now mean “before” and “after” in the ring.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc treeToDoublyList(root *TreeNode) *TreeNode {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tvar first, last *TreeNode\n\tvar inorder func(node *TreeNode)\n\tinorder = func(node *TreeNode) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tinorder(node.Left)\n\t\tif last != nil {\n\t\t\tlast.Right = node\n\t\t\tnode.Left = last\n\t\t} else {\n\t\t\tfirst = node\n\t\t}\n\t\tlast = node\n\t\tinorder(node.Right)\n\t}\n\tinorder(root)\n\tfirst.Left = last\n\tlast.Right = first\n\treturn first\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no beads?',
            tone: 'yellow',
            role: 'guard',
            why: 'Closing the ring at the end touches first and last, which would crash on an empty tree.',
          },
          {
            match: 'return nil',
            note: 'empty tree: no ring',
            tone: 'yellow',
            role: 'result',
            why: 'No beads means no bracelet to hand back.',
          },
          {
            match: 'var first, last *TreeNode',
            note: 'the two fingers',
            tone: 'purple',
            role: 'setup',
            why: '[[blue|first]] is needed to close the ring; [[purple|last]] is the bead to join the next one to.',
          },
          {
            match: 'var inorder func(node *TreeNode)',
            note: 'name the walker first',
            tone: 'orange',
            role: 'setup',
            why: 'Go needs the name declared before the walker can call itself.',
          },
          {
            match: 'inorder = func(node *TreeNode) {',
            note: 'visit beads smallest first',
            tone: 'orange',
            role: 'recurse',
            why: 'In a search tree, left-me-right visits beads in sorted order: 1, 2, 3, 4, 5.',
          },
          {
            match: 'if node == nil {',
            note: 'no bead here?',
            tone: 'yellow',
            role: 'guard',
            why: 'Empty spots under the beads just end that branch of the walk.',
          },
          {
            match: 'return',
            note: 'go back up',
            tone: 'yellow',
            role: 'guard',
            why: 'Nothing to join at an empty spot.',
          },
          {
            match: 'inorder(node.Left)',
            note: 'whole left side first',
            tone: 'orange',
            role: 'recurse',
            why: 'All smaller beads must be strung before this one.',
          },
          {
            match: 'if last != nil {',
            note: 'a bead before this one?',
            tone: 'purple',
            role: 'branch',
            why: 'Every bead but the very first has a neighbour behind it to hold hands with.',
          },
          {
            match: 'last.Right = node',
            note: 'join: last’s after-hand',
            tone: 'green',
            role: 'move',
            why: "last's right side was already walked, so its Right hand is free to point at the next bead.",
          },
          {
            match: 'node.Left = last',
            note: 'join: bead’s before-hand',
            tone: 'green',
            role: 'move',
            why: "This bead's left side is finished, so its Left hand can point back at last.",
          },
          {
            match: 'first = node',
            note: 'no last yet: bead 1 is first',
            tone: 'blue',
            role: 'store',
            why: 'The smallest bead is remembered so the ring can be closed at the end.',
          },
          {
            match: 'last = node',
            note: 'this bead is the new last',
            tone: 'purple',
            role: 'update',
            why: 'The next bead visited will join onto this one.',
          },
          {
            match: 'inorder(node.Right)',
            note: 'then the bigger beads',
            tone: 'orange',
            role: 'recurse',
            why: 'The right side holds the beads that come after this one.',
          },
          {
            match: 'inorder(root)',
            note: 'string every bead',
            tone: 'orange',
            role: 'recurse',
            why: 'After the walk the beads form a straight chain 1 ⇄ … ⇄ 5.',
          },
          {
            match: 'first.Left = last',
            note: 'close the ring: 1.Left = 5',
            tone: 'pink',
            role: 'move',
            why: "A bracelet has no ends: the smallest bead's before-hand holds the biggest.",
          },
          {
            match: 'last.Right = first',
            note: 'and 5.Right = 1',
            tone: 'pink',
            role: 'move',
            why: "The biggest bead's after-hand goes back to the smallest, closing the circle.",
          },
          {
            match: 'return first',
            note: 'hand back bead 1',
            tone: 'blue',
            role: 'result',
            why: 'The ring is entered at its smallest bead.',
          },
        ],
        cost: {
          time: 'every bead is visited once → O(n)',
          space: 'no new beads; recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
