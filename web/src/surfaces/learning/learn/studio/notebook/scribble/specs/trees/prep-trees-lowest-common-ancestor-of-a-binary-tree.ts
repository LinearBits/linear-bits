import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p = node 6, q = node 4 → node 5.
 * (3 on top; 5 left, 1 right; 5 → (6, 2); 1 → (0, 8); 2 → (7, 4).)
 * Instrumented catalog solution (left before right):
 *   lca(3) asks kids
 *     lca(5) asks kids
 *       lca(6) → 6 (is p)
 *       lca(2) asks kids
 *         lca(7): nil, nil → nil
 *         lca(4) → 4 (is q)
 *       lca(2) left nil, right 4 → 4
 *     lca(5) left 6, right 4 → 5 (both sides found someone)
 *     lca(1): lca(0) → nil, lca(8) → nil → nil
 *   lca(3) left 5, right nil → 5
 * Extra case p = 5, q = 4 → 5: calls 3, 5 (returns 5 at once), 1, 0, 8 — 2 and 4 are never visited.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '3', x: 50, y: 5 },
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
    { from: '3', to: '5' },
    { from: '3', to: '1' },
    { from: '5', to: '6' },
    { from: '5', to: '2' },
    { from: '1', to: '0' },
    { from: '1', to: '8' },
    { from: '2', to: '7' },
    { from: '2', to: '4' },
  ],
};

/** Who carries which friend: p's answer blue, q's purple, the fork pink. */
const CARRY: Record<string, 'blue' | 'purple' | 'pink'> = {
  '6': 'blue',
  '4': 'purple',
  '2': 'purple',
  '5': 'pink',
};

/** Finished nodes tagged with what they handed up (nil answers dim); asking nodes visited; current orange. */
function answered(
  said: Record<string, string>,
  now: string | null,
  asking: string[] = [],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = { '6': 'blue', '4': 'purple' };
  for (const id of asking) nodes[id] = 'visited';
  for (const [id, tag] of Object.entries(said)) {
    if (tag === 'nil') nodes[id] = 'dim';
    else {
      nodes[id] = 'done';
      const tone = CARRY[id];
      if (tone) tones[id] = tone;
    }
  }
  if (now) {
    nodes[now] = 'current';
    if (!tones[now]) tones[now] = 'orange';
  }
  return { nodes, tones, tags: said };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-lowest-common-ancestor-of-a-binary-tree',
  title: 'How Lowest Common Ancestor works',
  kicker: 'Two relatives in a family tree: who is the nearest ancestor they share?',
  steps: [
    {
      id: 'story',
      label: 'Family tree',
      title: 'The nearest shared ancestor',
      tone: 'teal',
      body: [
        'A family tree of 9 people, each with at most two kids. Person [[blue|6]] and person [[purple|4]] want to find the **lowest** person who has both of them in their family below.',
        'That person is their lowest common ancestor (LCA). A person counts as part of their own family, so the LCA could even be 6 or 4.',
      ],
      note: 'p and q are two different people, and both are in the tree.',
      scene: {
        kind: 'story',
        headline: 'Tree [3, 5, 1, 6, 2, 0, 8, -, -, 7, 4]',
        props: [
          { icon: 'tree', label: 'Family tree', sub: '9 people', tone: 'teal', badge: '9' },
          { icon: 'person', label: 'p = 6', sub: 'one relative', tone: 'blue' },
          { icon: 'person', label: 'q = 4', sub: 'the other one', tone: 'purple' },
          { icon: 'crown', label: 'LCA = ?', sub: 'lowest shared', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 3, tone: 'faint', dashed: true },
          { from: 2, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'Each person only knows their own two kids.',
      },
    },
    {
      id: 'two-paths',
      label: 'Write both paths?',
      title: 'Write down both family lines?',
      tone: 'pink',
      body: [
        'One way: search for 6 and write its line from the top, 3 → 5 → 6. Search again for 4: 3 → 5 → 2 → 4. The last name both lines share is 5.',
        'That works, but it searches twice and stores two lists. One walk can do it: each person just reports back [[orange|what they found]] below.',
      ],
      note: 'The single walk needs no lists at all, only the answers handed up.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the shared ancestor',
        cards: [
          {
            title: 'Two family lines',
            lines: ['3 → 5 → 6', '3 → 5 → 2 → 4', 'two searches + two lists'],
            value: '5',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'One walk',
            lines: ['ask each kid what it found', 'two finds meet = the LCA', 'nothing to store'],
            value: '5',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Same answer, half the walking.',
      },
    },
    {
      id: 'rules',
      label: 'Three rules',
      title: 'What each person hands up',
      tone: 'orange',
      body: [
        'Ask a person: “is p or q in your family?” If you **are** p or q, say yourself at once. Otherwise ask your left kid and your right kid.',
        'If both kids found someone, the two split right here: [[pink|you]] are the LCA. If only one kid found someone, pass that answer up. If neither did, say nil.',
      ],
      note: 'An empty spot (nil) always says nil.',
      scene: {
        ...tree,
        headline: 'The fork: both sides found someone',
        frames: [
          {
            hint: '6 is under 5’s left side and 4 is under 5’s right side, so 5 is where they split.',
            nodes: { '5': 'current', '6': 'done', '2': 'done', '4': 'done' },
            tones: { '5': 'pink', '6': 'blue', '2': 'purple', '4': 'purple' },
            edges: [
              { from: '5', to: '6', tone: 'blue', style: 'bold' },
              { from: '5', to: '2', tone: 'purple', style: 'bold' },
              { from: '2', to: '4', tone: 'purple', style: 'bold' },
            ],
            tags: { '5': 'fork', '6': 'p', '4': 'q' },
            say: { text: 'left found one, right found one → me', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Hand answers up',
      title: 'Ask the kids, hand the answer up',
      tone: 'green',
      body: [
        'Start at the top, 3. Every call asks the left kid first, then the right. Tags show what each person handed up to their parent.',
      ],
      note: 'Orange = asked now, light green = waiting on its kids, blue = carries 6, purple = carries 4, pink = the fork, dim = said nil.',
      scene: {
        ...tree,
        headline: 'Tags = the answer each person handed up',
        frames: [
          {
            hint: 'Start at 3. It is not 6 or 4, so it asks its left kid, 5.',
            ...answered({}, '3'),
          },
          {
            hint: '5 is not 6 or 4 either. It asks its left kid, 6.',
            ...answered({}, '5', ['3']),
          },
          {
            hint: '6 is p! It answers “6” at once and never looks below itself.',
            ...answered({ '6': '→6' }, '6', ['3', '5']),
          },
          {
            hint: 'Now 5 asks its right kid, 2. 2 asks 7: 7 has no kids, both say nil, so 7 says nil.',
            ...answered({ '6': '→6', '7': 'nil' }, '2', ['3', '5']),
          },
          {
            hint: '2 asks its right kid, 4. 4 is q! It answers “4” at once.',
            ...answered({ '6': '→6', '7': 'nil', '4': '→4' }, '4', ['3', '5', '2']),
          },
          {
            hint: '2 got nil from the left and 4 from the right. Only one find: pass 4 up.',
            ...answered({ '6': '→6', '7': 'nil', '4': '→4', '2': '→4' }, null, ['3', '5']),
            board: [
              { label: 'left', value: 'nil' },
              { label: 'right', value: '4', tone: 'purple' },
            ],
          },
          {
            hint: '5 got 6 from the left and 4 from the right. Both found someone: 5 is the LCA!',
            ...answered({ '6': '→6', '7': 'nil', '4': '→4', '2': '→4', '5': '→5' }, '5', ['3']),
            edges: [
              { from: '5', to: '6', tone: 'blue', style: 'bold' },
              { from: '5', to: '2', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'left', value: '6', tone: 'blue' },
              { label: 'right', value: '4', tone: 'purple' },
              { label: 'hands up', value: '5', tone: 'pink' },
            ],
            say: { text: 'two finds meet → I am the answer', tone: 'pink' },
          },
          {
            hint: '3 asks its right kid, 1. 1 asks 0 and 8: no kids, nobody found. 1 says nil.',
            ...answered(
              {
                '6': '→6',
                '7': 'nil',
                '4': '→4',
                '2': '→4',
                '5': '→5',
                '0': 'nil',
                '8': 'nil',
                '1': 'nil',
              },
              null,
              ['3'],
            ),
            board: [{ label: 'from 1', value: 'nil' }],
          },
          {
            hint: '3 got 5 from the left and nil from the right. One find: pass 5 up. Done.',
            ...answered(
              {
                '6': '→6',
                '7': 'nil',
                '4': '→4',
                '2': '→4',
                '5': '→5',
                '0': 'nil',
                '8': 'nil',
                '1': 'nil',
                '3': '→5',
              },
              null,
            ),
            edges: [{ from: '3', to: '5', tone: 'pink', style: 'bold' }],
            board: [
              { label: 'left', value: '5', tone: 'pink' },
              { label: 'right', value: 'nil' },
              { label: 'answer', value: '5', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The LCA of 6 and 4 is 5',
      tone: 'pink',
      body: [
        '5 is the lowest person with both 6 and 4 in their family. 3 also has both, but it sits higher, so it is not the lowest.',
        'The answer 5 was found deep in the walk and simply handed up through 3.',
      ],
      note: 'lowestCommonAncestor(tree, 6, 4) → node 5.',
      scene: {
        ...tree,
        headline: '6 and 4 meet at 5',
        frames: [
          {
            hint: '6 → 5 and 4 → 2 → 5. The first person both climbs reach is 5.',
            nodes: {
              '6': 'done',
              '4': 'done',
              '2': 'done',
              '5': 'current',
              '3': 'visited',
              '1': 'dim',
              '0': 'dim',
              '8': 'dim',
              '7': 'dim',
            },
            tones: { '6': 'blue', '4': 'purple', '2': 'purple', '5': 'pink' },
            edges: [
              { from: '5', to: '6', tone: 'blue', style: 'bold' },
              { from: '5', to: '2', tone: 'purple', style: 'bold' },
              { from: '2', to: '4', tone: 'purple', style: 'bold' },
            ],
            tags: { '5': 'LCA' },
            board: [{ label: 'LCA(6, 4)', value: '5', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'own-ancestor',
      label: 'One above the other',
      title: 'When one is the other’s ancestor',
      tone: 'purple',
      body: [
        'Now ask for p = 5 and q = 4. The walk reaches 5, which **is** p, so it answers “5” at once. It never even looks for 4 below it.',
        'That is still right: 1’s side finds nobody, so 3 passes 5 up. If 4 is anywhere, it must be under 5, and 5 counts as its own family.',
      ],
      note: 'Calls made: 3, 5, then 1, 0, 8. People 6, 2, 7 and 4 are never visited.',
      scene: {
        ...tree,
        headline: 'p = 5, q = 4',
        frames: [
          {
            hint: '5 is p: it answers at once. 1, 0, 8 say nil. 3 passes 5 up.',
            nodes: {
              '3': 'visited',
              '5': 'current',
              '1': 'dim',
              '0': 'dim',
              '8': 'dim',
              '6': 'dim',
              '2': 'dim',
              '7': 'dim',
              '4': 'dim',
            },
            tones: { '5': 'pink', '4': 'purple' },
            edges: [{ from: '3', to: '5', tone: 'pink', style: 'bold' }],
            tags: { '5': '→5', '1': 'nil', '0': 'nil', '8': 'nil', '3': '→5', '4': 'q' },
            board: [
              { label: 'LCA(5, 4)', value: '5', tone: 'pink' },
              { label: 'visited', value: '3, 5, 1, 0, 8' },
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
        'The first line is “empty spot, or p or q: say yourself”. Then ask both kids. Two finds: you are the fork. Otherwise pass up whichever find there is (or nil).',
      ],
      note: 'Returning right when left is nil covers both “only right found” and “nobody found”.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc lowestCommonAncestor(root, p, q *TreeNode) *TreeNode {\n\tif root == nil || root == p || root == q {\n\t\treturn root\n\t}\n\tleft := lowestCommonAncestor(root.Left, p, q)\n\tright := lowestCommonAncestor(root.Right, p, q)\n\tif left != nil && right != nil {\n\t\treturn root\n\t}\n\tif left != nil {\n\t\treturn left\n\t}\n\treturn right\n}\n',
        notes: [
          {
            match: 'if root == nil || root == p || root == q {',
            note: 'empty, or p or q: say yourself',
            tone: 'blue',
            role: 'guard',
            why: 'Finding p or q (or nothing) ends this search; the other one, if below, makes this person the LCA anyway.',
          },
          {
            match: 'return root',
            note: 'hand up yourself, or nil',
            tone: 'blue',
            role: 'result',
            why: 'Person 6 is p, so it hands up 6 straight away.',
          },
          {
            match: 'left := lowestCommonAncestor(root.Left, p, q)',
            note: 'ask the left kid first',
            tone: 'green',
            role: 'recurse',
            why: 'To know if the two split here, this person must hear from both sides.',
          },
          {
            match: 'right := lowestCommonAncestor(root.Right, p, q)',
            note: 'then the right kid',
            tone: 'green',
            role: 'recurse',
            why: 'At person 5, the left says 6 and the right says 4.',
          },
          {
            match: 'if left != nil && right != nil {',
            note: 'both found someone: the fork',
            tone: 'pink',
            role: 'compare',
            why: 'p on one side and q on the other means their lines split right here.',
          },
          {
            match: 'return root',
            note: 'I am the LCA',
            tone: 'pink',
            role: 'result',
            why: 'Person 5 hands up 5, and it travels up through 3 unchanged.',
          },
          {
            match: 'if left != nil {',
            note: 'only the left found?',
            tone: 'purple',
            role: 'branch',
            why: 'With one side empty, whatever the other found is passed up as is.',
          },
          {
            match: 'return left',
            note: 'only the left found: pass it up',
            tone: 'purple',
            role: 'result',
            why: 'Person 3 hears 5 on the left and nil on the right, so it passes 5 up.',
          },
          {
            match: 'return right',
            note: 'the right’s find, or nil',
            tone: 'orange',
            role: 'result',
            why: 'Person 2 hears nil then 4, so it passes 4 up.',
          },
        ],
        cost: {
          time: 'each person asked at most once → O(n)',
          space: 'recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
