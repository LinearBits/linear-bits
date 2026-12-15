import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4] with parent pointers,
 * p = node 6, q = node 4 → node 5 (same as the main explainer).
 * Instrumented variant:
 *   p loop: write 6 (size 1), write 5 (2), write 3 (3), node = nil → loop ends
 *   q loop: check 4 → not in set · check 2 → not in set · check 5 → in set → return 5
 * Extra case p = 5, q = 4 → 5: write 5, 3 · check 4 no, 2 no, 5 yes.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '3', x: 50, y: 5 },
    { id: 'nil', x: 90, y: 5 },
    { id: '5', x: 26, y: 32 },
    { id: '1', x: 74, y: 32 },
    { id: '6', x: 12, y: 60 },
    { id: '2', x: 38, y: 60 },
    { id: '0', x: 62, y: 60 },
    { id: '8', x: 88, y: 60 },
    { id: '7', x: 28, y: 90 },
    { id: '4', x: 50, y: 90 },
  ],
  edges: [
    { from: '5', to: '3' },
    { from: '1', to: '3' },
    { from: '6', to: '5' },
    { from: '2', to: '5' },
    { from: '0', to: '1' },
    { from: '8', to: '1' },
    { from: '7', to: '2' },
    { from: '4', to: '2' },
  ],
};

/** Written branches blue, Ben's checked branches purple, the branch looked at now as given. */
function look(
  written: string[],
  checked: string[],
  now: string,
  tone: 'blue' | 'purple' | 'pink',
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of written) {
    nodes[id] = 'done';
    tones[id] = 'blue';
  }
  for (const id of checked) {
    nodes[id] = 'visited';
    tones[id] = 'purple';
  }
  nodes[now] = 'current';
  tones[now] = tone;
  return { nodes, tones, tags: { [now]: 'here' } };
}

const notebook = (...items: string[]) => ({ label: 'notebook', items });

const ANA = [
  { from: '6', to: '5', tone: 'blue' as const, style: 'bold' as const },
  { from: '5', to: '3', tone: 'blue' as const, style: 'bold' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
  solution: { approachId: 'ancestor-set', label: 'Ancestor set', file: 'variants/ancestor-set.go' },
  title: 'LCA III with a climbing notebook',
  kicker: 'Ana writes down every branch on her climb; Ben stops at the first one she wrote',
  steps: [
    {
      id: 'story',
      label: 'Two climbers',
      title: 'Climb up until the routes meet',
      tone: 'teal',
      body: [
        'Two climbers sit in a tree: Ana on branch [[blue|6]], Ben on branch [[purple|4]]. Nobody hands us the top of the tree. Each branch only knows its **parent**, the branch just above it.',
        'Find the lowest branch that is on both climbers’ way to the top: their lowest common ancestor.',
      ],
      note: 'A branch counts as its own ancestor, so the answer could be 6 or 4 itself.',
      scene: {
        kind: 'story',
        headline: 'Tree [3, 5, 1, 6, 2, 0, 8, -, -, 7, 4]',
        props: [
          { icon: 'person', label: 'Ana at 6', sub: 'that is p', tone: 'blue' },
          { icon: 'tree', label: 'Parent arrows', sub: 'only point up', tone: 'teal' },
          { icon: 'person', label: 'Ben at 4', sub: 'that is q', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'climbs', tone: 'faint' },
          { from: 2, to: 1, label: 'climbs', tone: 'faint' },
        ],
        footer: 'This time: Ana writes her whole climb in a notebook.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Swap routes, or keep a notebook?',
      tone: 'pink',
      body: [
        'The main way needs no memory at all: both climbers step up together, and whoever runs off the top jumps to the other’s start. They meet after the same number of moves.',
        'This way is the plain idea: Ana climbs to the top and writes every branch in a [[blue|notebook]]. Then Ben climbs until he steps on a branch that is [[pink|in the notebook]].',
      ],
      note: 'Both take O(h) steps. The notebook can hold a whole climb, O(h) memory, while swapping routes needs only two pointers.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find where the climbs meet',
        cards: [
          {
            title: 'Swap routes',
            lines: ['both climb one step a turn', 'off the top: jump across', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Notebook',
            lines: ['Ana writes 6, 5, 3', 'Ben climbs 4, 2, 5: in it!', 'memory: one whole climb'],
            value: 'O(h) space',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the notebook.',
      },
    },
    {
      id: 'lowest-first',
      label: 'First hit is lowest',
      title: 'Ben meets the lowest shared one first',
      tone: 'orange',
      body: [
        'Ana’s climb and Ben’s climb join at some branch, and from there up they are the **same** branches: 5 and 3 are both on both climbs.',
        'Ben climbs from the bottom, so the first notebook branch he steps on is the [[pink|lowest]] shared one. He can stop right there.',
      ],
      note: 'A set keyed by the node itself, not its value, so two branches holding the same number never get mixed up.',
      scene: {
        ...tree,
        headline: 'Ana’s climb blue, Ben’s climb purple',
        frames: [
          {
            hint: 'Shared by both climbs: 5 and 3. Climbing up from 4, Ben reaches 5 before 3.',
            nodes: { '6': 'done', '4': 'done', '2': 'done', '5': 'current', '3': 'visited' },
            tones: { '6': 'blue', '4': 'purple', '2': 'purple', '5': 'pink', '3': 'blue' },
            edges: [
              ...ANA,
              { from: '4', to: '2', tone: 'purple', style: 'bold' },
              { from: '2', to: '5', tone: 'purple', style: 'bold' },
            ],
            tags: { '5': 'meet', '3': 'too', '6': 'p', '4': 'q' },
            say: { text: 'first shared branch from below = lowest', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'ana-writes',
      label: 'Ana writes',
      title: 'Ana writes down her whole climb',
      tone: 'blue',
      body: [
        'The first loop starts at p and follows parent arrows, writing each branch in the notebook before moving on. It stops when the arrow leads to nil, above the top.',
      ],
      note: 'Ana writes her own branch 6 too: a branch is its own ancestor.',
      scene: {
        ...tree,
        headline: 'The notebook strip = the ancestor set',
        frames: [
          {
            hint: 'node = p = 6. Write 6 in the notebook, then follow the arrow up to 5.',
            ...look(['6'], [], '6', 'blue'),
            strip: notebook('6'),
            board: [{ label: 'set size', value: '1' }],
          },
          {
            hint: 'node = 5. Write it, then climb to 3.',
            ...look(['6', '5'], [], '5', 'blue'),
            edges: [ANA[0]!],
            strip: notebook('6', '5'),
            board: [{ label: 'set size', value: '2' }],
          },
          {
            hint: 'node = 3, the top. Write it. Its parent arrow leads to nil.',
            ...look(['6', '5', '3'], [], '3', 'blue'),
            edges: ANA,
            strip: notebook('6', '5', '3'),
            board: [{ label: 'set size', value: '3' }],
          },
          {
            hint: 'node = nil: the first loop ends. Ana’s whole climb is in the notebook.',
            nodes: { '6': 'done', '5': 'done', '3': 'done', nil: 'current' },
            tones: { '6': 'blue', '5': 'blue', '3': 'blue', nil: 'yellow' },
            edges: ANA,
            strip: notebook('6', '5', '3'),
            board: [{ label: 'set size', value: '3' }],
            say: { text: 'notebook: 6, 5, 3', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'ben-checks',
      label: 'Ben checks',
      title: 'Ben climbs until a branch is written',
      tone: 'purple',
      body: [
        'The second loop starts at q. At each branch it asks one question: [[pink|is this in the notebook?]] If not, climb one more branch. If yes, return it.',
      ],
      note: 'Each check is one lookup in the set, however long the notebook is.',
      scene: {
        ...tree,
        headline: 'Purple = Ben checked it, blue = written',
        frames: [
          {
            hint: 'node = q = 4. Is 4 in the notebook? No. Climb to 2.',
            ...look(['6', '5', '3'], [], '4', 'purple'),
            edges: ANA,
            strip: notebook('6', '5', '3'),
            board: [
              { label: 'check', value: '4' },
              { label: 'in it?', value: 'no' },
            ],
          },
          {
            hint: 'node = 2. Is 2 in the notebook? No. Climb to 5.',
            ...look(['6', '5', '3'], ['4'], '2', 'purple'),
            edges: [...ANA, { from: '4', to: '2', tone: 'purple', style: 'bold' }],
            strip: notebook('6', '5', '3'),
            board: [
              { label: 'check', value: '2' },
              { label: 'in it?', value: 'no' },
            ],
          },
          {
            hint: 'node = 5. Is 5 in the notebook? Yes! Return 5. Ben never looks at 3.',
            ...look(['6', '3'], ['4', '2'], '5', 'pink'),
            edges: [
              ...ANA,
              { from: '4', to: '2', tone: 'purple', style: 'bold' },
              { from: '2', to: '5', tone: 'purple', style: 'bold' },
            ],
            strip: notebook('6', '5', '3'),
            board: [
              { label: 'check', value: '5' },
              { label: 'in it?', value: 'yes', tone: 'pink' },
              { label: 'answer', value: '5', tone: 'pink' },
            ],
            say: { text: 'first written branch from below → return it', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Ben’s third branch is in the notebook',
      tone: 'pink',
      body: [
        'Ana wrote 6, 5, 3. Ben checked 4, 2, then [[pink|5]]: the notebook’s second entry.',
        'So lowestCommonAncestor(6, 4) returns 5, after three writes and three checks.',
      ],
      note: 'The main way took 6 turns of two moves each to land both pointers on 5.',
      scene: {
        kind: 'array',
        headline: 'Ana’s notebook and Ben’s checks',
        rows: [
          { label: 'notebook', values: [6, 5, 3] },
          { label: 'Ben', values: [4, 2, 5] },
        ],
        showIndex: false,
        frames: [
          {
            hint: '4 and 2 are not written. 5 is: it matches the notebook’s second entry.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'red', style: 'cross' },
              { row: 1, from: 2, tone: 'pink', style: 'ring' },
              { row: 0, from: 1, tone: 'pink', style: 'ring' },
            ],
            links: [{ from: [1, 2], to: [0, 1], tone: 'pink', label: 'in it!' }],
            board: [
              { label: 'writes', value: '3' },
              { label: 'checks', value: '3' },
              { label: 'LCA', value: '5', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'own-ancestor',
      label: 'One above the other',
      title: 'When Ana sits above Ben',
      tone: 'yellow',
      body: [
        'Move Ana to branch 5 and keep Ben on 4. Ana writes 5 and 3. Ben checks 4, 2, then 5: it is written, so the answer is 5, Ana’s own branch.',
        'That works because Ana writes her [[yellow|starting branch]] too: a branch counts as its own ancestor.',
      ],
      note: 'lowestCommonAncestor(5, 4) → 5.',
      scene: {
        ...tree,
        headline: 'p = 5, q = 4',
        frames: [
          {
            hint: 'Notebook: 5, 3. Ben’s climb 4 → 2 → 5 stops on Ana’s own branch.',
            nodes: { '5': 'current', '3': 'done', '4': 'visited', '2': 'visited' },
            tones: { '5': 'pink', '3': 'blue', '4': 'purple', '2': 'purple' },
            tags: { '5': 'LCA', '4': 'q' },
            edges: [
              { from: '5', to: '3', tone: 'blue', style: 'bold' },
              { from: '4', to: '2', tone: 'purple', style: 'bold' },
              { from: '2', to: '5', tone: 'purple', style: 'bold' },
            ],
            strip: notebook('5', '3'),
            board: [{ label: 'LCA(5, 4)', value: '5', tone: 'pink' }],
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
        'Two loops up the parent arrows. The first writes every branch from p to the top into a set. The second climbs from q and returns the first branch it finds in the set.',
      ],
      note: 'The final return nil only runs if p and q were in different trees, which the problem rules out.',
      scene: {
        kind: 'code',
        code: 'type Node struct {\n\tVal    int\n\tLeft   *Node\n\tRight  *Node\n\tParent *Node\n}\n\nfunc lowestCommonAncestor(p *Node, q *Node) *Node {\n\tancestors := map[*Node]bool{}\n\tfor node := p; node != nil; node = node.Parent {\n\t\tancestors[node] = true\n\t}\n\tfor node := q; node != nil; node = node.Parent {\n\t\tif ancestors[node] {\n\t\t\treturn node\n\t\t}\n\t}\n\treturn nil\n}\n',
        notes: [
          {
            match: 'ancestors := map[*Node]bool{}',
            note: 'the notebook, keyed by the node itself',
            tone: 'orange',
            role: 'setup',
            why: 'The notebook costs up to h entries of memory, the price of skipping the route-swapping trick.',
          },
          {
            match: 'for node := p; node != nil; node = node.Parent {',
            note: 'Ana climbs from p to the top',
            tone: 'blue',
            role: 'loop',
            why: 'Starting at p itself writes Ana’s own branch too, since a branch is its own ancestor.',
          },
          {
            match: 'ancestors[node] = true',
            note: 'write each branch down',
            tone: 'blue',
            role: 'store',
            why: 'Ana writes 6, 5, 3: her whole climb.',
          },
          {
            match: 'for node := q; node != nil; node = node.Parent {',
            note: 'Ben climbs from q',
            tone: 'purple',
            role: 'loop',
            why: 'Climbing from the bottom, the first shared branch Ben meets is the lowest one.',
          },
          {
            match: 'if ancestors[node] {',
            note: 'is this branch in the notebook?',
            tone: 'pink',
            role: 'lookup',
            why: 'One set lookup per branch, however long Ana’s climb was.',
          },
          {
            match: 'return node',
            note: 'first one written: the LCA',
            tone: 'pink',
            role: 'result',
            why: 'Ben checks 4, 2, then 5: the lowest common ancestor.',
          },
          {
            match: 'return nil',
            note: 'no shared branch: not one tree',
            tone: 'red',
            role: 'result',
            why: 'Only reachable if p and q were in different trees, which the problem rules out.',
          },
        ],
        cost: {
          time: 'two climbs, each at most the height → O(h)',
          space: 'the notebook holds one whole climb → O(h)',
        },
      },
    },
  ],
};

export default spec;
