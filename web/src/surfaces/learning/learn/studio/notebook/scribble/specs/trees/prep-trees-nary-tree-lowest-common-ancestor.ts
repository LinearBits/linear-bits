import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the n-ary tree 1 → (2, 3, 4), 2 → (5, 6, 7), 4 → (8), 6 → (9); a = 5, b = 9 → 2.
 * Instrumented catalog solution (children left to right):
 *   lca(5) target → 5
 *   lca(9) target → 9 · lca(6) count 1 → 9
 *   lca(7) count 0 → nil
 *   lca(2) count 2 → 2
 *   lca(3) count 0 → nil · lca(8) count 0 → nil · lca(4) count 0 → nil
 *   lca(1) count 1 → 2
 *   find_lowest_common_ancestor = node 2.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 26, y: 36 },
    { id: '3', x: 56, y: 36 },
    { id: '4', x: 84, y: 36 },
    { id: '5', x: 8, y: 66 },
    { id: '6', x: 26, y: 66 },
    { id: '7', x: 44, y: 66 },
    { id: '8', x: 84, y: 66 },
    { id: '9', x: 26, y: 94 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '1', to: '4' },
    { from: '2', to: '5' },
    { from: '2', to: '6' },
    { from: '2', to: '7' },
    { from: '4', to: '8' },
    { from: '6', to: '9' },
  ],
};

/** Zoe's hit blue, Max's purple, the LCA's pink, nil answers dim; tags = what each person handed up. */
const CARRY: Record<string, 'blue' | 'purple' | 'pink'> = {
  '5': 'blue',
  '9': 'purple',
  '6': 'purple',
  '2': 'pink',
  '1': 'pink',
};

function answered(
  said: Record<string, string>,
  now: string | null,
  asking: string[] = [],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of asking) nodes[id] = 'visited';
  for (const [id, tag] of Object.entries(said)) {
    if (tag === 'nil') {
      nodes[id] = 'dim';
    } else {
      nodes[id] = 'done';
      const tone = CARRY[id];
      if (tone) tones[id] = tone;
    }
  }
  if (now) {
    nodes[now] = 'current';
    const carry = CARRY[now];
    tones[now] = carry === 'blue' || carry === 'purple' ? carry : 'orange';
  }
  return { nodes, tones, tags: said };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-nary-tree-lowest-common-ancestor',
  title: 'How Lowest Common Ancestor works',
  kicker: 'Two cousins in a big family tree: who is the closest elder they share?',
  steps: [
    {
      id: 'story',
      label: 'The family tree',
      title: 'The closest elder two cousins share',
      tone: 'teal',
      body: [
        'A family tree of 9 people. Person 1 is on top, and anyone can have **any number** of children, not just two.',
        'Zoe is person [[blue|5]] and Max is person [[purple|9]]. Find the **lowest** person who has both of them in their family below. That person is their lowest common ancestor.',
      ],
      note: 'A person counts as part of their own family below: if Zoe were Max’s grandma, the answer would be Zoe.',
      scene: {
        kind: 'story',
        headline: 'Tree 1→(2,3,4), 2→(5,6,7), 4→8, 6→9',
        props: [
          { icon: 'tree', label: 'Family tree', sub: '9 people', tone: 'teal', badge: '9' },
          { icon: 'person', label: 'Zoe = 5', sub: 'node a', tone: 'blue' },
          { icon: 'person', label: 'Max = 9', sub: 'node b', tone: 'purple' },
          { icon: 'crown', label: 'Closest elder', sub: 'shared by both', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 3, tone: 'faint', dashed: true },
          { from: 2, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'Both of them are sure to be somewhere in the tree.',
      },
    },
    {
      id: 'ancestors',
      label: 'Shared elders',
      title: 'Who is above both of them?',
      tone: 'purple',
      body: [
        'Follow the line up from Zoe: 5, 2, 1. From Max: 9, 6, 2, 1.',
        'Both lines contain [[pink|2]] and 1. Those are shared elders. The lowest one, the one closest to the cousins, is **2**.',
      ],
      note: 'But nobody in this tree can look up: each person only knows their children. We need a way that starts at the top.',
      scene: {
        ...tree,
        headline: 'Lines up from 5 and from 9',
        frames: [
          {
            hint: 'Zoe’s line up: 5 → 2 → 1.',
            nodes: { '5': 'current', '2': 'done', '1': 'done' },
            tones: { '5': 'blue', '2': 'blue', '1': 'blue' },
            edges: [
              { from: '2', to: '5', tone: 'blue', style: 'bold' },
              { from: '1', to: '2', tone: 'blue', style: 'bold' },
            ],
          },
          {
            hint: 'Max’s line up: 9 → 6 → 2 → 1.',
            nodes: { '9': 'current', '6': 'done', '2': 'done', '1': 'done' },
            tones: { '9': 'purple', '6': 'purple', '2': 'purple', '1': 'purple' },
            edges: [
              { from: '6', to: '9', tone: 'purple', style: 'bold' },
              { from: '2', to: '6', tone: 'purple', style: 'bold' },
              { from: '1', to: '2', tone: 'purple', style: 'bold' },
            ],
          },
          {
            hint: 'In both lines: 2 and 1. The lowest of those is 2.',
            nodes: { '5': 'done', '9': 'done', '2': 'current', '1': 'visited' },
            tones: { '5': 'blue', '9': 'purple', '2': 'pink' },
            tags: { '2': 'LCA' },
            board: [
              { label: 'shared', value: '2, 1' },
              { label: 'lowest', value: '2', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'every-person',
      label: 'Check everyone?',
      title: 'Check every person one by one?',
      tone: 'pink',
      body: [
        'One idea: for each person, search their whole family below for both cousins, and keep the lowest person who has both.',
        'Each search can look at almost everyone, and we do one search per person. On a long, thin family that is about n × n / 2 looks.',
      ],
      note: 'We want a single trip down the tree that answers on the way back up.',
      scene: {
        kind: 'growth',
        headline: 'Searches below every person',
        rows: [
          { left: '9 people', right: 'up to 45 looks' },
          { left: '1,000 people', right: '500,500 looks' },
          { left: '100,000', right: '5 billion looks' },
        ],
        mood: 'worried',
        footer: 'Most of those looks repeat the same people again and again.',
      },
    },
    {
      id: 'rules',
      label: 'Three answers',
      title: 'Each person asks their children',
      tone: 'orange',
      body: [
        'Every person asks each child, left to right: “Did you find Zoe or Max?” Then they answer their own parent with one of three replies.',
        'Hits only travel **up**, so the first person who hears [[pink|two]] hits is the lowest one above both cousins.',
      ],
      note: 'A cousin answers with themself right away. Whoever is below them doesn’t matter: they are already the highest point of their side.',
      scene: {
        kind: 'cards',
        headline: 'What a person hands back up',
        cards: [
          {
            title: 'I am a or b',
            lines: ['answer: me', 'don’t look below'],
            tone: 'blue',
            icon: 'person',
          },
          {
            title: '2+ hits below',
            lines: ['answer: me', 'I am the LCA'],
            tone: 'pink',
            icon: 'crown',
          },
          {
            title: 'One hit below',
            lines: ['pass that hit up', 'no hits: say nil'],
            tone: 'purple',
            icon: 'envelope',
          },
        ],
        footer: 'A hit is a person: a cousin, or an LCA already found.',
      },
    },
    {
      id: 'walk',
      label: 'Ask down the tree',
      title: 'Hits travel up the tree',
      tone: 'green',
      body: [
        'Start at person 1. Each person asks all their children first, then counts how many children came back with a hit.',
        'The tags show what each person handed up: a cousin ([[blue|5]] or [[purple|9]]), the [[pink|LCA]], or nil.',
      ],
      note: 'Count is per person: 2 hears two hits, while 1 only hears one hit (from 2).',
      scene: {
        ...tree,
        headline: 'Tags = the answer each person handed up',
        frames: [
          {
            hint: 'Person 1 is neither 5 nor 9, so it asks its children: 2, then 3, then 4.',
            ...answered({}, '1'),
          },
          {
            hint: 'Person 2 is neither either, so it asks 5 first. 5 is Zoe: she answers “5” at once.',
            ...answered({ '5': '→5' }, '5', ['1', '2']),
          },
          {
            hint: 'Next 2 asks 6, and 6 asks 9. 9 is Max: he answers “9”.',
            ...answered({ '5': '→5', '9': '→9' }, '9', ['1', '2', '6']),
          },
          {
            hint: '6 heard one hit (9). One hit: pass it up. 6 answers “9”.',
            ...answered({ '5': '→5', '9': '→9', '6': '→9' }, null, ['1', '2']),
            board: [{ label: '6 hits', value: '1', tone: 'purple' }],
          },
          {
            hint: '7 is neither cousin and has no children: nil.',
            ...answered({ '5': '→5', '9': '→9', '6': '→9', '7': 'nil' }, null, ['1', '2']),
          },
          {
            hint: '2 heard two hits: 5 from Zoe, 9 from 6. Two hits: 2 is the LCA. It answers “2”.',
            ...answered({ '5': '→5', '9': '→9', '6': '→9', '7': 'nil', '2': '→2' }, '2', ['1']),
            tones: { '5': 'blue', '9': 'purple', '6': 'purple', '2': 'pink' },
            edges: [
              { from: '2', to: '5', tone: 'blue', style: 'bold' },
              { from: '2', to: '6', tone: 'purple', style: 'bold' },
            ],
            board: [{ label: '2 hits', value: '2', tone: 'pink' }],
          },
          {
            hint: '3 says nil. 4 asks 8: nil, so 4 says nil too.',
            ...answered(
              {
                '5': '→5',
                '9': '→9',
                '6': '→9',
                '7': 'nil',
                '2': '→2',
                '3': 'nil',
                '8': 'nil',
                '4': 'nil',
              },
              null,
              ['1'],
            ),
          },
          {
            hint: '1 heard just one hit: “2”. One hit: pass it up. The final answer is 2.',
            ...answered(
              {
                '5': '→5',
                '9': '→9',
                '6': '→9',
                '7': 'nil',
                '2': '→2',
                '3': 'nil',
                '8': 'nil',
                '4': 'nil',
                '1': '→2',
              },
              null,
            ),
            edges: [{ from: '1', to: '2', tone: 'pink', style: 'bold' }],
            board: [
              { label: '1 hits', value: '1' },
              { label: 'answer', value: '2', tone: 'pink' },
            ],
            say: { text: 'one hit → just pass it up', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Their closest shared elder is 2',
      tone: 'pink',
      body: [
        'Person [[pink|2]] is the lowest person with both Zoe (5) and Max (9) in the family below.',
        'Person 1 is above both too, but it is higher up, so it only passed 2’s answer along.',
      ],
      note: 'lowestCommonAncestor(root 1, a = 5, b = 9) → node 2.',
      scene: {
        ...tree,
        headline: 'The LCA of 5 and 9',
        frames: [
          {
            hint: 'From 2, one branch goes down to Zoe and another goes down through 6 to Max.',
            nodes: {
              '2': 'done',
              '5': 'done',
              '6': 'done',
              '9': 'done',
              '1': 'dim',
              '3': 'dim',
              '4': 'dim',
              '7': 'dim',
              '8': 'dim',
            },
            tones: { '2': 'pink', '5': 'blue', '6': 'purple', '9': 'purple' },
            tags: { '2': 'LCA' },
            edges: [
              { from: '2', to: '5', tone: 'blue', style: 'bold' },
              { from: '2', to: '6', tone: 'purple', style: 'bold' },
              { from: '6', to: '9', tone: 'purple', style: 'bold' },
            ],
            board: [{ label: 'LCA(5, 9)', value: '2', tone: 'pink' }],
            say: { text: 'the first person to hear two hits', tone: 'pink' },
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
        'One recursive function. A cousin answers with itself; otherwise ask every child, count the hits, and hand back yourself (two hits) or the one hit you heard.',
      ],
      note: 'Each person is asked at most once, so it is one trip through the tree.',
      scene: {
        kind: 'code',
        code: 'type NaryNode struct {\n\tVal      int\n\tChildren []*NaryNode\n}\n\nfunc findLowestCommonAncestor(root, a, b *NaryNode) *NaryNode {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tif root == a || root == b {\n\t\treturn root\n\t}\n\tvar found *NaryNode\n\tcount := 0\n\tfor _, child := range root.Children {\n\t\tlca := findLowestCommonAncestor(child, a, b)\n\t\tif lca != nil {\n\t\t\tcount++\n\t\t\tfound = lca\n\t\t}\n\t}\n\tif count >= 2 {\n\t\treturn root\n\t}\n\treturn found\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no one here?',
            tone: 'yellow',
            role: 'guard',
            why: 'The search may be handed an empty spot.',
          },
          {
            match: 'return nil',
            note: 'no one here: nil',
            tone: 'yellow',
            role: 'result',
            why: 'Nothing here means no cousin found.',
          },
          {
            match: 'if root == a || root == b {',
            note: 'a cousin answers “me” (like 5, 9)',
            tone: 'blue',
            role: 'guard',
            why: 'Finding a cousin ends this branch; if the other is below, this person is the LCA anyway.',
          },
          {
            match: 'return root',
            note: 'report the cousin',
            tone: 'blue',
            role: 'result',
            why: 'Person 5 is Zoe, so it hands up 5.',
          },
          {
            match: 'var found *NaryNode',
            note: 'last hit from a child',
            tone: 'purple',
            role: 'setup',
            why: 'With exactly one hit, that hit is what gets passed up.',
          },
          {
            match: 'count := 0',
            note: 'children that came back with a hit',
            tone: 'green',
            role: 'setup',
            why: 'Two hits means the cousins sit under two different children.',
          },
          {
            match: 'for _, child := range root.Children {',
            note: 'ask every child, left to right',
            tone: 'orange',
            role: 'loop',
            why: 'A person can have any number of children, and a cousin could be under any of them.',
          },
          {
            match: 'lca := findLowestCommonAncestor(child, a, b)',
            note: 'what did this child find?',
            tone: 'orange',
            role: 'recurse',
            why: 'Each child answers with a cousin, the LCA, or nil.',
          },
          {
            match: 'if lca != nil {',
            note: 'a hit?',
            tone: 'green',
            role: 'compare',
            why: 'Only real answers count toward the two-hit test.',
          },
          {
            match: 'count++',
            note: 'one more child came back with a hit',
            tone: 'green',
            role: 'update',
            why: 'Person 2 gets hits from 5 and from 6.',
          },
          {
            match: 'found = lca',
            note: 'remember the hit',
            tone: 'purple',
            role: 'store',
            why: 'Person 6 remembers 9 from its child.',
          },
          {
            match: 'if count >= 2 {',
            note: 'two hits: I am the LCA (person 2)',
            tone: 'pink',
            role: 'compare',
            why: 'Hits only travel up, so the first person with two is the lowest above both.',
          },
          {
            match: 'return root',
            note: 'hand myself up as the LCA',
            tone: 'pink',
            role: 'result',
            why: 'Person 2 hands up 2.',
          },
          {
            match: 'return found',
            note: 'one hit: pass it up (6 and 1)',
            tone: 'purple',
            role: 'result',
            why: "Person 1 gets only 2's answer and passes it along; no hit gives nil.",
          },
        ],
        cost: {
          time: 'every person asked once → O(n)',
          space: 'recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
