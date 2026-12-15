import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: adj 0: [1, 2], 1: [0, 2], 2: [0, 1, 3], 3: [2]; clone from node 0.
 * Copies are made in the order 0', 1', 2', 3'; final lists
 * 0': [1', 2'], 1': [0', 2'], 2': [0', 1', 3'], 3': [2'] — no original shared.
 */

const app: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 4, y: 14 },
    { id: '1', x: 36, y: 14 },
    { id: '2', x: 20, y: 58 },
    { id: '3', x: 20, y: 100 },
    { id: "0'", x: 60, y: 14 },
    { id: "1'", x: 92, y: 14 },
    { id: "2'", x: 76, y: 58 },
    { id: "3'", x: 76, y: 100 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '1', to: '2' },
    { from: '2', to: '3' },
  ],
};

/**
 * The copies' friend-list entries as hidden arrows: a′ → b′ appears in the move
 * that appends b′ to a′’s list (both ways once both lists have it).
 */
const withCopyLinks = (...pairs: [string, string][]): Omit<GraphScene, 'frames' | 'headline'> => ({
  ...app,
  edges: [...app.edges, ...pairs.map(([from, to]) => ({ from, to, hidden: true, directed: true }))],
});
const allCopyLinks: [string, string][] = [
  ["1'", "0'"],
  ["2'", "0'"],
  ["2'", "1'"],
  ["3'", "2'"],
  ["2'", "3'"],
  ["1'", "2'"],
  ["0'", "1'"],
  ["0'", "2'"],
];

type Edges = NonNullable<GraphFrame['edges']>;
/** An entry already on a copy's friend list. */
const link = (from: string, to: string): Edges[number] => ({ from, to, tone: 'purple' });
/** The entry this move appends. */
const fresh = (from: string, to: string): Edges[number] => ({ from, to, tone: 'pink' });
const follow = (from: string, to: string): Edges[number] => ({ from, to, tone: 'orange' });

const memo1 = ["0→0'"];
const memo2 = ["0→0'", "1→1'"];
const memo3 = ["0→0'", "1→1'", "2→2'"];
const memo4 = ["0→0'", "1→1'", "2→2'", "3→3'"];

const spec: ScribbleSpec = {
  itemId: 'imp-0-02-clone-graph',
  title: 'How Clone Graph works',
  kicker: 'A friend group moves to a new app, and nobody may friend an old account',
  steps: [
    {
      id: 'story',
      label: 'The big move',
      title: 'Copy the whole friend group',
      tone: 'teal',
      body: [
        'Four friends, numbered 0–3, are moving to a new app. Everyone needs a [[purple|new account]] with the same number and the same friendships.',
        'The catch: a new account may only friend **new** accounts. If one still points at an old account, the copy is broken.',
      ],
      note: 'A copy like this, with no part shared with the original, is called a **deep copy**.',
      scene: {
        kind: 'story',
        headline: 'Copy the friend group to a new app',
        props: [
          { icon: 'phone', label: 'Old app', sub: '4 friends', tone: 'teal', badge: '4' },
          { icon: 'person', label: 'New accounts', sub: 'one per person', tone: 'purple' },
          { icon: 'phone', label: 'New app', sub: 'same friendships', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'New accounts friend new accounts — never old ones.',
      },
    },
    {
      id: 'map',
      label: 'The friend lists',
      title: 'Old accounts on the left',
      tone: 'blue',
      body: [
        'On the left, the old accounts 0–3 and their friendships. On the right, faint pencil spots for the copies 0′–3′ we are about to make.',
        'Each person keeps a **friend list**, in order. The copy must keep the same order.',
      ],
      note: 'We are only handed person 0. Everyone else is found through friend lists.',
      scene: {
        ...app,
        headline: 'Originals left, copies-to-be right',
        frames: [
          {
            hint: 'Friend lists — 0: 1, 2 · 1: 0, 2 · 2: 0, 1, 3 · 3: 2',
            nodes: { '0': 'current', "0'": 'dim', "1'": 'dim', "2'": 'dim', "3'": 'dim' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'The loop trap',
      title: 'Copy every friend you meet?',
      tone: 'pink',
      body: [
        'The obvious plan: copy 0, then copy each of 0’s friends, then each of their friends…',
        'But 1’s friend list contains 0 again. Copy it again? Then that copy’s friend 1 gets copied again… The copying [[red|never ends]].',
      ],
      note: 'Friendships go both ways, so friend lists always lead back to people you already met.',
      scene: {
        kind: 'cards',
        headline: 'Friendships loop back',
        cards: [
          {
            title: 'Copy on sight',
            lines: [
              'copy 0, then its friend 1',
              '1’s friend 0: copy again?',
              'never ends: 0, 1, 0, 1…',
            ],
            value: '∞',
            tone: 'red',
            icon: 'phone',
          },
          {
            title: 'Keep a memo',
            lines: [
              'an old → new address book',
              'copied already? reuse it',
              'everyone copied once',
            ],
            value: '4 copies',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Memo first',
      title: 'Write the memo before the friends',
      tone: 'orange',
      body: [
        'Keep a [[yellow|memo]]: old person → their new copy. Before making a copy, check the memo. Already there? Use that copy.',
        'The trick is the timing: write a new copy in the memo **before** going through its friends. Then, when a friend list points back, the copy is already waiting.',
      ],
      note: 'The arrow 1′ → 0′ means 0′ is on 1′’s friend list. The arrow back appears only when 0′’s list gets 1′.',
      scene: {
        ...withCopyLinks(["1'", "0'"]),
        headline: '1’s friend 0 is in the memo already',
        frames: [
          {
            hint: 'Copying 1: its first friend is 0, and the memo says 0 → 0′. So 1′ lists 0′. No new copy.',
            nodes: { '0': 'visited', '1': 'current', "2'": 'dim', "3'": 'dim' },
            tones: { "0'": 'purple', "1'": 'purple' },
            edges: [follow('1', '0'), fresh("1'", "0'")],
            strip: { label: 'memo', items: memo2 },
          },
        ],
      },
    },
    {
      id: 'clone',
      label: 'Clone with a memo',
      title: 'Clone, one call at a time',
      tone: 'green',
      body: [
        'clone(person) checks the memo, makes a copy, writes it in the memo, then calls clone on each friend **in order** and friends whatever copy comes back.',
        'The board shows the chain of calls still open — the newest one is on the right.',
      ],
      note: 'A call that finds its person in the memo returns that copy at once.',
      scene: {
        ...withCopyLinks(...allCopyLinks),
        headline: 'Arrow a′ → b′: b′ is on a′’s friend list',
        frames: [
          {
            hint: 'clone(0): 0 isn’t in the memo. Make 0′, and write 0 → 0′ in the memo first.',
            nodes: { '0': 'current', "1'": 'dim', "2'": 'dim', "3'": 'dim' },
            tones: { "0'": 'purple' },
            strip: { label: 'memo', items: memo1 },
            board: [{ label: 'calls', value: '0', tone: 'orange' }],
          },
          {
            hint: '0’s first friend is 1: clone(1). Not in the memo → make 1′, write 1 → 1′.',
            nodes: { '0': 'visited', '1': 'current', "2'": 'dim', "3'": 'dim' },
            tones: { "0'": 'purple', "1'": 'purple' },
            edges: [follow('0', '1')],
            strip: { label: 'memo', items: memo2 },
            board: [{ label: 'calls', value: '0 › 1', tone: 'orange' }],
          },
          {
            hint: '1’s first friend is 0 — already in the memo! No new copy: 1′ lists 0′.',
            nodes: { '0': 'visited', '1': 'current', "2'": 'dim', "3'": 'dim' },
            tones: { "0'": 'purple', "1'": 'purple' },
            edges: [follow('1', '0'), fresh("1'", "0'")],
            strip: { label: 'memo', items: memo2 },
            board: [{ label: 'calls', value: '0 › 1', tone: 'orange' }],
          },
          {
            hint: '1’s next friend is 2: clone(2). Not in the memo → make 2′, write 2 → 2′.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'current', "3'": 'dim' },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple' },
            edges: [follow('1', '2'), link("1'", "0'")],
            strip: { label: 'memo', items: memo3 },
            board: [{ label: 'calls', value: '0 › 1 › 2', tone: 'orange' }],
          },
          {
            hint: '2’s friends 0 and 1 are both in the memo → 2′ lists 0′ and 1′.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'current', "3'": 'dim' },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple' },
            edges: [
              follow('2', '0'),
              follow('2', '1'),
              link("1'", "0'"),
              fresh("2'", "0'"),
              fresh("2'", "1'"),
            ],
            strip: { label: 'memo', items: memo3 },
            board: [{ label: 'calls', value: '0 › 1 › 2', tone: 'orange' }],
          },
          {
            hint: '2’s last friend is 3: clone(3). Not in the memo → make 3′, write 3 → 3′.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'visited', '3': 'current' },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple', "3'": 'purple' },
            edges: [follow('2', '3'), link("1'", "0'"), link("2'", "0'"), link("2'", "1'")],
            strip: { label: 'memo', items: memo4 },
            board: [{ label: 'calls', value: '0 › 1 › 2 › 3', tone: 'orange' }],
          },
          {
            hint: '3’s only friend is 2 — in the memo → 3′ lists 2′. 3′ is complete.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'visited', '3': 'current', "3'": 'done' },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple', "3'": 'purple' },
            edges: [
              follow('3', '2'),
              link("1'", "0'"),
              link("2'", "0'"),
              link("2'", "1'"),
              fresh("3'", "2'"),
            ],
            strip: { label: 'memo', items: memo4 },
            board: [{ label: 'calls', value: '0 › 1 › 2 › 3', tone: 'orange' }],
          },
          {
            hint: 'clone(3) hands back 3′, so 2′ lists 3′. 2′ is complete: 0′, 1′, 3′.',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'current',
              '3': 'visited',
              "2'": 'done',
              "3'": 'done',
            },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple', "3'": 'purple' },
            edges: [
              link("1'", "0'"),
              link("2'", "0'"),
              link("2'", "1'"),
              link("3'", "2'"),
              fresh("2'", "3'"),
            ],
            strip: { label: 'memo', items: memo4 },
            board: [{ label: 'calls', value: '0 › 1 › 2', tone: 'orange' }],
          },
          {
            hint: 'clone(2) hands back 2′, so 1′ lists 2′. 1′ is complete: 0′, 2′.',
            nodes: {
              '0': 'visited',
              '1': 'current',
              '2': 'visited',
              '3': 'visited',
              "1'": 'done',
              "2'": 'done',
              "3'": 'done',
            },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple', "3'": 'purple' },
            edges: [
              link("1'", "0'"),
              link("2'", "0'"),
              link("2'", "1'"),
              link("3'", "2'"),
              link("2'", "3'"),
              fresh("1'", "2'"),
            ],
            strip: { label: 'memo', items: memo4 },
            board: [{ label: 'calls', value: '0 › 1', tone: 'orange' }],
          },
          {
            hint: 'clone(1) hands back 1′, so 0′ lists 1′.',
            nodes: {
              '0': 'current',
              '1': 'visited',
              '2': 'visited',
              '3': 'visited',
              "1'": 'done',
              "2'": 'done',
              "3'": 'done',
            },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple', "3'": 'purple' },
            edges: [
              link("1'", "0'"),
              link("2'", "0'"),
              link("2'", "1'"),
              link("3'", "2'"),
              link("2'", "3'"),
              link("1'", "2'"),
              fresh("0'", "1'"),
            ],
            strip: { label: 'memo', items: memo4 },
            board: [{ label: 'calls', value: '0', tone: 'orange' }],
          },
          {
            hint: '0’s last friend is 2 — in the memo → 0′ lists 2′. Every copy is complete!',
            nodes: {
              '0': 'current',
              '1': 'visited',
              '2': 'visited',
              '3': 'visited',
              "0'": 'done',
              "1'": 'done',
              "2'": 'done',
              "3'": 'done',
            },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple', "3'": 'purple' },
            edges: [
              follow('0', '2'),
              link("1'", "0'"),
              link("2'", "0'"),
              link("2'", "1'"),
              link("3'", "2'"),
              link("2'", "3'"),
              link("1'", "2'"),
              link("0'", "1'"),
              fresh("0'", "2'"),
            ],
            strip: { label: 'memo', items: memo4 },
            board: [{ label: 'calls', value: '0', tone: 'orange' }],
            say: { text: 'return 0′ — the whole new group hangs off it', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The function returns [[pink|0′]]. From it you can reach every copy, and every friend list matches the original, in the same order.',
        'Four people, four copies — each made exactly once.',
      ],
      note: 'Answer: 0′ → [1′, 2′], 1′ → [0′, 2′], 2′ → [0′, 1′, 3′], 3′ → [2′].',
      scene: {
        ...withCopyLinks(...allCopyLinks),
        headline: 'Same shape, all new accounts',
        frames: [
          {
            hint: 'Each copy’s friend list, in the original order.',
            nodes: { "0'": 'done', "1'": 'done', "2'": 'done', "3'": 'done' },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple', "3'": 'purple' },
            edges: [
              link("0'", "1'"),
              link("0'", "2'"),
              link("1'", "0'"),
              link("1'", "2'"),
              link("2'", "0'"),
              link("2'", "1'"),
              link("2'", "3'"),
              link("3'", "2'"),
            ],
            board: [
              { label: "0'", value: "1' 2'", tone: 'purple' },
              { label: "1'", value: "0' 2'", tone: 'purple' },
              { label: "2'", value: "0' 1' 3'", tone: 'purple' },
              { label: "3'", value: "2'", tone: 'purple' },
            ],
            say: { text: 'no copy points at an old account ✓', tone: 'green' },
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
        'The memo is a Go map from an old node to its copy. btCloneGraph is the clone(person) call you just watched, calling itself for each friend.',
      ],
      note: 'Each person is copied once; each friendship is looked at from both ends.',
      scene: {
        kind: 'code',
        code: 'type GraphNode struct {\n\tLabel     int\n\tNeighbors []*GraphNode\n}\n\nfunc cloneGraph(src *GraphNode) *GraphNode {\n\tif src == nil {\n\t\treturn nil\n\t}\n\tmemo := make(map[*GraphNode]*GraphNode)\n\treturn btCloneGraph(src, memo)\n}\n\nfunc btCloneGraph(n *GraphNode, memo map[*GraphNode]*GraphNode) *GraphNode {\n\tif c, ok := memo[n]; ok {\n\t\treturn c\n\t}\n\tcopy := &GraphNode{Label: n.Label}\n\tmemo[n] = copy\n\tfor _, nb := range n.Neighbors {\n\t\tcopy.Neighbors = append(copy.Neighbors, btCloneGraph(nb, memo))\n\t}\n\treturn copy\n}\n',
        notes: [
          {
            match: 'type GraphNode struct {',
            note: 'a person: a number and a friend list',
            tone: 'blue',
            role: 'setup',
            why: 'Each account is a node with a label and an ordered friend list, which the copy must keep.',
          },
          {
            match: 'if src == nil {',
            note: 'nobody to copy → nil',
            tone: 'red',
            role: 'guard',
            why: 'An empty group has nothing to copy, so the copy is empty too.',
          },
          {
            match: 'return nil',
            note: 'no group → no copy',
            tone: 'red',
            role: 'guard',
            why: 'An empty group gives back nil; our example starts at person 0, so this line is skipped and the copy gets built.',
          },
          {
            match: 'memo := make(map[*GraphNode]*GraphNode)',
            note: 'the memo: old person → new copy',
            tone: 'yellow',
            role: 'setup',
            why: 'Without the memo, 1’s list pointing back to 0 would start copying forever.',
          },
          {
            match: 'return btCloneGraph(src, memo)',
            note: 'clone from person 0',
            tone: 'green',
            role: 'recurse',
            why: 'Copying 0 pulls in every friend, and friends of friends, so one call copies the whole group.',
          },
          {
            match: 'if c, ok := memo[n]; ok {',
            note: 'copied already? hand back that copy',
            tone: 'yellow',
            role: 'lookup',
            why: 'When 1’s list reaches 0 again, 0′ already exists, so we reuse it instead of copying again.',
          },
          {
            match: 'return c',
            note: 'reuse the copy',
            tone: 'yellow',
            role: 'result',
            why: 'Returning the existing copy is what stops the copying loop.',
          },
          {
            match: 'copy := &GraphNode{Label: n.Label}',
            note: 'a brand-new account, same number',
            tone: 'purple',
            role: 'setup',
            why: 'A fresh node, so the copy never shares a node with the original.',
          },
          {
            match: 'memo[n] = copy',
            note: 'memo first — before any friends',
            tone: 'orange',
            role: 'store',
            why: 'Written before the friends, so a friend list that points back finds 0′ already waiting.',
          },
          {
            match: 'for _, nb := range n.Neighbors {',
            note: 'friends in their original order',
            tone: 'green',
            role: 'loop',
            why: 'Going through friends in order keeps each copy’s list in the same order as the original.',
          },
          {
            match: 'copy.Neighbors = append(copy.Neighbors, btCloneGraph(nb, memo))',
            note: 'friend the copy of each friend',
            tone: 'purple',
            role: 'push',
            why: 'The call returns the friend’s copy, so new accounts only ever friend new accounts.',
          },
          {
            match: 'return copy',
            note: 'hand back the finished copy',
            tone: 'purple',
            role: 'result',
            why: 'The caller friends this copy; the first call returns 0′, the way into the whole new group.',
          },
        ],
        cost: {
          time: 'each person once, each friendship twice → O(V + E)',
          space: 'the memo and the chain of open calls → O(V)',
        },
      },
    },
  ],
};

export default spec;
