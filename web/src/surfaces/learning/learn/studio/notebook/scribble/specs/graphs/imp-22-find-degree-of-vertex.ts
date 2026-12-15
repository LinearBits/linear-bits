import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example, undirected: friendships 0-1 0-2 0-3 1-2 3-4 →
 *   adj [[1 2 3] [0 2] [0 1] [0 4] [3]], degree(0) = 3.
 * Directed: follows 0→1 2→0 3→0 0→4 1→2 →
 *   in [[2 3] [0] [1] [] [0]], out [[1 4] [2] [0] [0] []], degree(0) = 2 + 2 = 4.
 */

const people: GraphScene['nodes'] = [
  { id: '0', x: 40, y: 50 },
  { id: '1', x: 12, y: 14 },
  { id: '2', x: 12, y: 86 },
  { id: '3', x: 68, y: 50 },
  { id: '4', x: 94, y: 50 },
];

const friends: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: people,
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '0', to: '3' },
    { from: '1', to: '2' },
    { from: '3', to: '4' },
  ],
};

const follows: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: people,
  edges: [
    { from: '0', to: '1' },
    { from: '2', to: '0' },
    { from: '3', to: '0' },
    { from: '0', to: '4' },
    { from: '1', to: '2' },
  ],
};

const pairs = ['0-1', '0-2', '0-3', '1-2', '3-4'];

const spec: ScribbleSpec = {
  itemId: 'imp-22-find-degree-of-vertex',
  title: 'How Degree of a Vertex works',
  kicker: 'A friend app, five people, and the art of not counting',
  steps: [
    {
      id: 'story',
      label: 'The friend app',
      title: 'How connected is person 0?',
      tone: 'teal',
      body: [
        'In a friend app, five people (0–4) have some friendships. How many friends does [[teal|person 0]] have?',
        'In graph words: how many edges touch node 0? That number is called the node’s [[pink|degree]].',
      ],
      note: 'Later we’ll do the same for one-way “follows”, where the arrows have a direction.',
      scene: {
        kind: 'story',
        headline: 'How many lines touch person 0?',
        props: [
          { icon: 'phone', label: 'Friend app', sub: '5 people', tone: 'teal', badge: '5' },
          { icon: 'person', label: 'Person 0', sub: 'how many friends?', tone: 'orange' },
          { icon: 'chart', label: 'The degree', sub: 'lines touching 0', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'That count is called the degree of a node.',
      },
    },
    {
      id: 'map',
      label: 'The friendships',
      title: 'Five friendships',
      tone: 'blue',
      body: [
        'Each person is a node and each friendship an edge with no arrow — friendship goes both ways.',
        'Count the lines touching 0 by eye: to 1, to 2, to 3.',
      ],
      note: 'Friendships: 0-1, 0-2, 0-3, 1-2, 3-4.',
      scene: {
        ...friends,
        headline: 'Lines touching 0',
        frames: [
          {
            hint: 'Three lines touch person 0: to 1, to 2 and to 3.',
            nodes: { '0': 'current' },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '0', to: '2', tone: 'orange' },
              { from: '0', to: '3', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'scan',
      label: 'Check every pair?',
      title: 'Check every friendship?',
      tone: 'pink',
      body: [
        'A computer can’t “see” the lines. One way: keep one big list of friendships and check each one: does it touch 0?',
        'It works — but one question means reading the **whole** list. A million friendships, a million checks.',
      ],
      note: 'This is the slow way. The code doesn’t do it.',
      scene: {
        kind: 'array',
        headline: 'Scanning the whole friendship list',
        rows: [{ label: 'pairs', values: pairs }],
        frames: [
          {
            hint: '0-1 touches 0: count 1.',
            pointers: [{ at: 0, label: 'check', tone: 'orange' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [{ label: 'count', value: '1' }],
          },
          {
            hint: '0-2 touches 0: count 2.',
            pointers: [{ at: 1, label: 'check', tone: 'orange' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [{ label: 'count', value: '2' }],
          },
          {
            hint: '0-3 touches 0: count 3.',
            pointers: [{ at: 2, label: 'check', tone: 'orange' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'fill' }],
            board: [{ label: 'count', value: '3' }],
          },
          {
            hint: '1-2 doesn’t touch 0. Count stays 3.',
            pointers: [{ at: 3, label: 'check', tone: 'orange' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'count', value: '3' }],
          },
          {
            hint: '3-4 doesn’t either. Degree 3 — but we had to read every friendship.',
            pointers: [{ at: 4, label: 'check', tone: 'orange' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'fill' },
              { from: 3, to: 4, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'count', value: '3', tone: 'pink' }],
            say: { text: '5 checks for one answer', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'lists',
      label: 'Own friend lists',
      title: 'Everyone keeps a friend list',
      tone: 'orange',
      body: [
        'Better: store an [[orange|adjacency list]] — every person keeps their own list of friends. Then person 0’s degree is just **the length of 0’s list**.',
        'Go remembers how long every list is, so len() answers instantly — no counting at all.',
      ],
      note: 'Three of the five lists are drawn here: adj[0], adj[1] and adj[4].',
      scene: {
        kind: 'array',
        headline: 'Degree = length of your own list',
        showIndex: false,
        rows: [
          { label: 'adj[0]', values: [1, 2, 3] },
          { label: 'adj[1]', values: [0, 2] },
          { label: 'adj[4]', values: [3] },
        ],
        frames: [
          {
            hint: 'Person 0’s list is 1, 2, 3. Its length is 3 — that’s the degree.',
            marks: [{ row: 0, from: 0, to: 2, tone: 'pink', style: 'ring' }],
            board: [{ label: 'len(adj[0])', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Person 1’s list is 0, 2 → degree 2.',
            marks: [{ row: 1, from: 0, to: 1, tone: 'orange', style: 'ring' }],
            board: [{ label: 'len(adj[1])', value: '2', tone: 'orange' }],
          },
          {
            hint: 'Person 4’s list is just 3 → degree 1.',
            marks: [{ row: 2, from: 0, tone: 'orange', style: 'ring' }],
            board: [{ label: 'len(adj[4])', value: '1', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'twice',
      label: 'Written twice',
      title: 'Each friendship is written twice',
      tone: 'purple',
      body: [
        'The friendship 0-1 sits in **two** lists: 1 is in adj[0] and 0 is in adj[1]. That’s why each list alone is complete.',
        'Fun check: add up everyone’s degree and you always get twice the number of friendships.',
      ],
      note: 'This is the **handshake rule**: every handshake involves two hands.',
      scene: {
        ...friends,
        headline: 'Every person’s degree',
        frames: [
          {
            hint: 'Degrees: 0 has 3, persons 1, 2, 3 have 2 each, person 4 has 1.',
            tags: { '0': '3', '1': '2', '2': '2', '3': '2', '4': '1' },
            board: [
              { label: 'degrees', value: '3+2+2+2+1 = 10', tone: 'purple' },
              { label: 'friendships', value: '5 × 2 = 10', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'follows',
      label: 'One-way follows',
      title: 'Follows: in plus out',
      tone: 'green',
      body: [
        'Now a different app with one-way **follows**: 0 → 1 means 0 follows 1. Each person keeps two lists: [[orange|out]] (who I follow) and [[blue|in]] (who follows me).',
        'The degree counts every arrow touching the node, both ways: **in + out**.',
      ],
      note: 'in[0] = [2, 3] and out[0] = [1, 4].',
      scene: {
        ...follows,
        headline: 'Arrows out of 0, arrows into 0',
        frames: [
          {
            hint: 'Five follows: 0 → 1, 2 → 0, 3 → 0, 0 → 4, 1 → 2.',
            nodes: { '0': 'current' },
          },
          {
            hint: 'out[0] = [1, 4]: person 0 follows 2 people (out-degree 2).',
            nodes: { '0': 'current' },
            tags: { '0': 'out 2' },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '0', to: '4', tone: 'orange' },
            ],
          },
          {
            hint: 'in[0] = [2, 3]: 2 people follow person 0 (in-degree 2).',
            nodes: { '0': 'current' },
            tags: { '0': 'in 2' },
            edges: [
              { from: '2', to: '0', tone: 'blue' },
              { from: '3', to: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'Degree = in + out = 2 + 2 = 4. The follow 1 → 2 doesn’t touch 0.',
            nodes: { '0': 'current' },
            tags: { '0': '4' },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '0', to: '4', tone: 'orange' },
              { from: '2', to: '0', tone: 'blue' },
              { from: '3', to: '0', tone: 'blue' },
              { from: '1', to: '2', tone: 'faint', style: 'dashed' },
            ],
            board: [
              { label: 'in', value: '2', tone: 'blue' },
              { label: 'out', value: '2', tone: 'orange' },
              { label: 'degree', value: '4', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answers',
      tone: 'pink',
      body: [
        'Friendships: person 0 has degree [[pink|3]]. Follows: person 0 has degree [[purple|4]] — 2 in plus 2 out.',
        'Both answers come from list lengths. Nothing is searched.',
      ],
      note: 'Answers: 3 (undirected) and 4 (directed).',
      scene: {
        kind: 'cards',
        headline: 'Person 0’s degree, two ways',
        cards: [
          {
            title: 'Friendships',
            lines: ['lines with no arrows', 'len(adj[0])', '= 3'],
            value: '3',
            tone: 'pink',
            icon: 'person',
          },
          {
            title: 'Follows',
            lines: ['one-way arrows', 'len(in[0]) + len(out[0])', '= 2 + 2'],
            value: '4',
            tone: 'purple',
            icon: 'phone',
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: ['Two one-line functions: one length for friendships, two lengths added for follows.'],
      note: 'The adjacency lists did all the work when they were built.',
      scene: {
        kind: 'code',
        code: 'func findDegreeOfVertexUndirected(adj [][]int, v int) int {\n\treturn len(adj[v])\n}\n\nfunc findDegreeOfVertexDirected(in, out [][]int, v int) int {\n\treturn len(in[v]) + len(out[v])\n}\n',
        notes: [
          {
            match: 'func findDegreeOfVertexUndirected(adj [][]int, v int) int {',
            note: 'friendships: lines with no arrows',
            tone: 'pink',
            role: 'setup',
            why: 'With two-way friendships each list already holds every friend of that person.',
          },
          {
            match: 'return len(adj[v])',
            note: 'the length of v’s own friend list',
            tone: 'orange',
            role: 'result',
            why: 'Each friendship sits in both people’s lists, so adj[0] = [1 2 3] alone gives 3.',
          },
          {
            match: 'func findDegreeOfVertexDirected(in, out [][]int, v int) int {',
            note: 'follows: one-way arrows',
            tone: 'purple',
            role: 'setup',
            why: 'One-way follows need two lists per person: who follows me, and who I follow.',
          },
          {
            match: 'return len(in[v]) + len(out[v])',
            note: 'followers + following',
            tone: 'green',
            role: 'result',
            why: 'Degree counts every arrow touching the node, both ways: 2 in + 2 out = 4.',
          },
        ],
        cost: {
          time: 'len() is stored with each list, no counting → O(1)',
          space: 'nothing new is built → O(1)',
        },
      },
    },
  ],
};

export default spec;
