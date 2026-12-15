import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the main way), undirected: friendships 0-1 0-2 0-3 1-2 3-4 →
 *   adj [[1 2 3] [0 2] [0 1] [0 4] [3]]. Counting adj[0] one by one: 1, 2, 3 → degree 3.
 * Directed: follows 0→1 2→0 3→0 0→4 1→2 →
 *   in [[2 3] [0] [1] [] [0]], out [[1 4] [2] [0] [0] []].
 *   Counting in[0] (2, 3) → 1, 2, then out[0] (1, 4) → 3, 4 → degree 4. (Traced.)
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

const spec: ScribbleSpec = {
  itemId: 'imp-22-find-degree-of-vertex',
  solution: {
    approachId: 'explicit-adjacency-counting',
    label: 'Explicit adjacency counting',
    file: 'variants/explicit-adjacency-counting.go',
  },
  title: 'Degree of a Vertex, counted by hand',
  kicker: 'A friend app, five people, and a finger running down a friend list',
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
        footer: 'This time: run down the friend list and count, one by one.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Ask the length, or count?',
      tone: 'pink',
      body: [
        'Both ways give every person their own friend list (an adjacency list). The main way just asks the list for its length: len() is stored with the list, so the answer is instant.',
        'This way runs a finger down the list and [[green|adds 1 for every entry]]. It is slower on a long list, but it shows exactly what a degree is: one tick per line.',
      ],
      note: 'It only reads v’s own list — never the whole friendship list.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to get the degree',
        cards: [
          {
            title: 'Ask the length',
            lines: ['the list knows its size', 'len(adj[v])', 'no counting at all'],
            value: 'O(1)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Count by hand',
            lines: ['walk v’s own list', 'add 1 per entry', 'stop at the end'],
            value: 'O(degree)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the counting.',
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
      id: 'one-entry',
      label: 'One entry, one line',
      title: 'Every entry is one line',
      tone: 'orange',
      body: [
        'Person 0’s friend list adj[0] holds 1, 2 and 3. Each entry stands for exactly [[orange|one line]] touching 0: the 1 is friendship 0-1, the 2 is 0-2, the 3 is 0-3.',
        'So counting entries **is** counting lines.',
      ],
      note: 'Friendship 0-1 is also written in adj[1] — but we only read adj[0].',
      scene: {
        kind: 'array',
        headline: 'adj[0] and the lines it stands for',
        showIndex: false,
        rows: [
          { label: 'adj[0]', values: [1, 2, 3] },
          { label: 'line', values: ['0-1', '0-2', '0-3'] },
        ],
        frames: [
          {
            hint: 'Each friend in 0’s list is one line touching 0.',
            links: [
              { from: [0, 0], to: [1, 0], tone: 'orange' },
              { from: [0, 1], to: [1, 1], tone: 'orange' },
              { from: [0, 2], to: [1, 2], tone: 'orange' },
            ],
            say: { text: '3 entries = 3 lines', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'count-friends',
      label: 'Count the friends',
      title: 'Run a finger down adj[0]',
      tone: 'green',
      body: [
        'The loop visits every entry of adj[0] once. It doesn’t even look at the friend’s number — it just adds [[green|1]] to degree each time.',
      ],
      note: '“for range” loops once per entry without naming it.',
      scene: {
        kind: 'array',
        headline: 'Counting person 0’s friends',
        rows: [{ label: 'adj[0]', values: [1, 2, 3] }],
        frames: [
          {
            hint: 'Start with degree = 0. The finger is at the first entry.',
            pointers: [{ at: 0, label: 'here', tone: 'orange' }],
            board: [{ label: 'degree', value: '0', tone: 'green' }],
          },
          {
            hint: 'First entry (friend 1): degree 0 → 1.',
            pointers: [{ at: 0, label: 'here', tone: 'orange' }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
            board: [{ label: 'degree', value: '1', tone: 'green' }],
          },
          {
            hint: 'Second entry (friend 2): degree 1 → 2.',
            pointers: [{ at: 1, label: 'here', tone: 'orange' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
            board: [{ label: 'degree', value: '2', tone: 'green' }],
          },
          {
            hint: 'Third entry (friend 3): degree 2 → 3.',
            pointers: [{ at: 2, label: 'here', tone: 'orange' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [{ label: 'degree', value: '3', tone: 'green' }],
          },
          {
            hint: 'The finger runs off the end: no more entries. Return degree = 3.',
            pointers: [{ at: 3, label: 'end', tone: 'orange' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [{ label: 'degree', value: '3', tone: 'pink' }],
            say: { text: '3 entries → 3 steps → degree 3', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'follows',
      label: 'One-way follows',
      title: 'Follows: two lists per person',
      tone: 'purple',
      body: [
        'Now a different app with one-way **follows**: 0 → 1 means 0 follows 1. Each person keeps two lists: [[blue|in]] (who follows me) and [[orange|out]] (who I follow).',
        'The degree counts every arrow touching the node, both ways: **in + out**.',
      ],
      note: 'in[0] = [2, 3] and out[0] = [1, 4].',
      scene: {
        ...follows,
        headline: 'Arrows into 0, arrows out of 0',
        frames: [
          {
            hint: 'Five follows: 0 → 1, 2 → 0, 3 → 0, 0 → 4, 1 → 2.',
            nodes: { '0': 'current' },
          },
          {
            hint: 'in[0] = [2, 3]: arrows from 2 and 3 point into 0. out[0] = [1, 4] point out.',
            nodes: { '0': 'current' },
            edges: [
              { from: '2', to: '0', tone: 'blue' },
              { from: '3', to: '0', tone: 'blue' },
              { from: '0', to: '1', tone: 'orange' },
              { from: '0', to: '4', tone: 'orange' },
              { from: '1', to: '2', tone: 'faint', style: 'dashed' },
            ],
          },
        ],
      },
    },
    {
      id: 'count-follows',
      label: 'Count both lists',
      title: 'Count in[0], then out[0]',
      tone: 'blue',
      body: [
        'Two loops, one counter. The first loop counts the [[blue|followers]] in in[0]; the second keeps the same counter going through out[0], the people 0 [[orange|follows]].',
      ],
      note: 'Because the counter is shared, the two lists add up by themselves: that is the + in in + out.',
      scene: {
        kind: 'array',
        headline: 'One counter through both lists',
        showIndex: false,
        rows: [
          { label: 'in[0]', values: [2, 3] },
          { label: 'out[0]', values: [1, 4] },
        ],
        frames: [
          {
            hint: 'degree = 0. The first loop starts on in[0].',
            pointers: [{ row: 0, at: 0, label: 'here', tone: 'blue' }],
            board: [{ label: 'degree', value: '0', tone: 'green' }],
          },
          {
            hint: '2 follows 0: degree 0 → 1.',
            pointers: [{ row: 0, at: 0, label: 'here', tone: 'blue' }],
            marks: [{ row: 0, from: 0, tone: 'blue', style: 'done' }],
            board: [{ label: 'degree', value: '1', tone: 'green' }],
          },
          {
            hint: '3 follows 0: degree 1 → 2. in[0] is done.',
            pointers: [{ row: 0, at: 1, label: 'here', tone: 'blue' }],
            marks: [{ row: 0, from: 0, to: 1, tone: 'blue', style: 'done' }],
            board: [{ label: 'degree', value: '2', tone: 'green' }],
          },
          {
            hint: 'Second loop, on out[0]. 0 follows 1: degree 2 → 3.',
            pointers: [{ row: 1, at: 0, label: 'here', tone: 'orange' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'blue', style: 'done' },
              { row: 1, from: 0, tone: 'orange', style: 'done' },
            ],
            board: [{ label: 'degree', value: '3', tone: 'green' }],
          },
          {
            hint: '0 follows 4: degree 3 → 4. Both loops are done: return 4.',
            pointers: [{ row: 1, at: 1, label: 'here', tone: 'orange' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'blue', style: 'done' },
              { row: 1, from: 0, to: 1, tone: 'orange', style: 'done' },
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
        'Exactly the numbers len() gives in the main way — this way just counted them out loud.',
      ],
      note: 'Answers: 3 (undirected) and 4 (directed).',
      scene: {
        kind: 'cards',
        headline: 'Person 0’s degree, two ways',
        cards: [
          {
            title: 'Friendships',
            lines: ['lines with no arrows', 'count adj[0]: 1, 2, 3', '= 3'],
            value: '3',
            tone: 'pink',
            icon: 'person',
          },
          {
            title: 'Follows',
            lines: ['one-way arrows', 'count in[0], then out[0]', '= 2 + 2'],
            value: '4',
            tone: 'purple',
            icon: 'phone',
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many steps',
      title: 'One step per friend',
      tone: 'orange',
      body: [
        'Counting by hand takes one step for every entry, so a popular person costs more: a million followers, a million steps.',
        'Asking len() takes one step no matter how long the list is. For real code, ask the length; for learning, counting shows what the number means.',
      ],
      note: 'Memory stays tiny either way: just one counter.',
      scene: {
        kind: 'growth',
        headline: 'Steps to count one person’s list',
        rows: [
          { left: '3 friends', right: '3 steps' },
          { left: '1,000 friends', right: '1,000 steps' },
          { left: '1 million', right: '1 million steps' },
        ],
        mood: 'worried',
        footer: 'len() answers in 1 step, every time.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Two small functions. Each starts a counter at 0 and adds 1 per list entry: one loop for friendships, two loops in a row for follows.',
      ],
      note: '“for range list” runs once per entry; the entry itself is never needed.',
      scene: {
        kind: 'code',
        code: 'func findDegreeOfVertexUndirected(adj [][]int, vertex int) int {\n\tdegree := 0\n\tfor range adj[vertex] {\n\t\tdegree++\n\t}\n\treturn degree\n}\n\nfunc findDegreeOfVertexDirected(in [][]int, out [][]int, vertex int) int {\n\tdegree := 0\n\tfor range in[vertex] {\n\t\tdegree++\n\t}\n\tfor range out[vertex] {\n\t\tdegree++\n\t}\n\treturn degree\n}\n',
        notes: [
          {
            match: 'func findDegreeOfVertexUndirected(adj [][]int, vertex int) int {',
            note: 'friendships: lines with no arrows',
            tone: 'pink',
            role: 'setup',
            why: 'Each friendship sits in both people’s lists, so one list holds all of a person’s lines.',
          },
          {
            match: 'degree := 0',
            note: 'no lines counted yet',
            tone: 'green',
            role: 'setup',
            why: 'The counter climbs once per entry.',
          },
          {
            match: 'for range adj[vertex] {',
            note: 'visit every entry of v’s list',
            tone: 'orange',
            role: 'loop',
            why: 'The friend’s number isn’t even read: each entry just means one line.',
          },
          {
            match: 'degree++',
            note: '+1 for each friend',
            tone: 'green',
            role: 'update',
            why: 'adj[0] is [1 2 3], so the count goes 1, 2, 3.',
          },
          {
            match: 'return degree',
            note: 'the count is the degree',
            tone: 'pink',
            role: 'result',
            why: '3: the same number len(adj[0]) gives in one step.',
          },
          {
            match: 'func findDegreeOfVertexDirected(in [][]int, out [][]int, vertex int) int {',
            note: 'follows: one-way arrows',
            tone: 'purple',
            role: 'setup',
            why: 'Arrows have two ends, so each person keeps a list of followers and a list of follows.',
          },
          {
            match: 'degree := 0',
            note: 'one counter for both lists',
            tone: 'green',
            role: 'setup',
            why: 'Degree is in + out, so both loops add to the same counter.',
          },
          {
            match: 'for range in[vertex] {',
            note: 'first: everyone who follows v',
            tone: 'blue',
            role: 'loop',
            why: 'in[0] is [2 3]: two followers.',
          },
          {
            match: 'degree++',
            note: '+1 per follower',
            tone: 'green',
            role: 'update',
            why: 'The count reaches 2.',
          },
          {
            match: 'for range out[vertex] {',
            note: 'then: everyone v follows',
            tone: 'orange',
            role: 'loop',
            why: 'out[0] is [1 4]: the counter keeps going.',
          },
          {
            match: 'degree++',
            note: '+1 per person followed',
            tone: 'green',
            role: 'update',
            why: 'The count goes 3, 4.',
          },
          {
            match: 'return degree',
            note: 'in + out, counted by hand',
            tone: 'pink',
            role: 'result',
            why: '4: one step per entry, where len() would take one step in all.',
          },
        ],
        cost: {
          time: 'one step per entry in v’s lists → O(degree of v)',
          space: 'just one counter → O(1)',
        },
      },
    },
  ],
};

export default spec;
