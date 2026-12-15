import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: adj 0: [1, 2], 1: [0, 2], 2: [0, 1, 3], 3: [2]; clone from node 0.
 * Queue run (traced): start memo {0→0'}, queue [0].
 *   take 0: 1 new (1', queue [1]), 0' lists 1'; 2 new (2', queue [1 2]), 0' lists 2'
 *   take 1: 0 and 2 in memo → 1' lists 0', 2'
 *   take 2: 0, 1 in memo → 2' lists 0', 1'; 3 new (3', queue [3]) → 2' lists 3'
 *   take 3: 2 in memo → 3' lists 2'. Queue empty → return 0'.
 * Final lists 0': [1', 2'], 1': [0', 2'], 2': [0', 1', 3'], 3': [2'] — no original shared.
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
 * that appends b′ to a′’s list (in the order the queue run appends them).
 */
const allCopyLinks: [string, string][] = [
  ["0'", "1'"],
  ["0'", "2'"],
  ["1'", "0'"],
  ["1'", "2'"],
  ["2'", "0'"],
  ["2'", "1'"],
  ["2'", "3'"],
  ["3'", "2'"],
];
const copyLinks = (pairs: [string, string][]): Omit<GraphScene, 'frames' | 'headline'> => ({
  ...app,
  edges: [...app.edges, ...pairs.map(([from, to]) => ({ from, to, hidden: true, directed: true }))],
});
const withCopyLinks = copyLinks(allCopyLinks);

type Edges = NonNullable<GraphFrame['edges']>;
/** An entry already on a copy's friend list. */
const link = (from: string, to: string): Edges[number] => ({ from, to, tone: 'purple' });
/** The entry this move appends. */
const fresh = (from: string, to: string): Edges[number] => ({ from, to, tone: 'pink' });
/** The friendship being looked at in the original group. */
const look = (from: string, to: string): Edges[number] => ({ from, to, tone: 'orange' });
/** Every copy entry appended before move `count`. */
const links = (count: number): Edges => allCopyLinks.slice(0, count).map(([a, b]) => link(a, b));

const memo1 = "0→0'";
const memo2 = "0→0' 1→1'";
const memo3 = "0→0' 1→1' 2→2'";
const memo4 = "0→0' 1→1' 2→2' 3→3'";

const spec: ScribbleSpec = {
  itemId: 'imp-0-02-clone-graph',
  solution: {
    approachId: 'iterative-breadth-first-clone',
    label: 'Iterative breadth-first clone',
    file: 'variants/breadth-first-clone.go',
  },
  title: 'Clone Graph with a waiting line',
  kicker: 'The friend group moves again — copied from a waiting line, not a chain of calls',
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
        footer: 'This time: people wait in line to get their friends.',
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
      id: 'another-way',
      label: 'Another way',
      title: 'A chain of calls, or a waiting line?',
      tone: 'pink',
      body: [
        'The main way dives: clone(0) calls clone(1), which calls clone(2)… a chain of open calls that all wait for the newest one.',
        'This way uses a [[yellow|queue]] — a waiting line — instead. Both keep the same [[yellow|memo]] (old person → new copy), so nobody is ever copied twice.',
      ],
      note: 'No chain of open calls means a huge group can’t overflow the call stack.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to visit everyone',
        cards: [
          {
            title: 'Dive with calls',
            lines: ['clone(person) calls itself', 'memo before the friends', 'the main way'],
            value: 'recursion',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Wait in line',
            lines: [
              'copy a person on first sight',
              'put them in the queue',
              'front of line: wire friends',
            ],
            value: 'queue',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Both copy each person once: O(V + E).',
      },
    },
    {
      id: 'idea',
      label: 'Meet, then wire',
      title: 'Copy on first sight, wire later',
      tone: 'orange',
      body: [
        'Two jobs, done at different times. The first time we **meet** a person, we make their copy, write it in the memo and put them at the back of the line.',
        'Only when a person reaches the **front** of the line do we fill in their copy’s friend list — with copies from the memo.',
      ],
      note: 'The arrow 0′ → 1′ means 1′ is on 0′’s friend list. The arrow back appears only when 1′’s list gets 0′.',
      scene: {
        ...copyLinks(allCopyLinks.slice(0, 1)),
        headline: 'Taking 0: friend 1 is met for the first time',
        frames: [
          {
            hint: '1 isn’t in the memo: make 1′, write 1 → 1′, and put 1 in line. Then 0′ lists 1′.',
            nodes: { '0': 'current', '1': 'frontier', "2'": 'dim', "3'": 'dim' },
            tones: { "0'": 'purple', "1'": 'purple' },
            edges: [look('0', '1'), fresh("0'", "1'")],
            strip: { label: 'queue', items: ['1'] },
            board: [{ label: 'memo', value: memo2, tone: 'yellow' }],
          },
        ],
      },
    },
    {
      id: 'clone',
      label: 'Run the line',
      title: 'Take the front, wire its copy',
      tone: 'green',
      body: [
        'Start by copying person 0 and putting 0 in line. Then: take the front person and walk their friend list **in order**. A new friend gets a copy and joins the line; either way the front person’s copy lists that friend’s copy.',
      ],
      note: 'Orange: the friendship being looked at. Pink: the entry just added to a copy’s friend list.',
      scene: {
        ...withCopyLinks,
        headline: 'Arrow a′ → b′: b′ is on a′’s friend list',
        frames: [
          {
            hint: 'Start: copy 0 right away. The memo says 0 → 0′, and 0 waits in line.',
            nodes: { '0': 'frontier', "1'": 'dim', "2'": 'dim', "3'": 'dim' },
            tones: { "0'": 'purple' },
            strip: { label: 'queue', items: ['0'] },
            board: [{ label: 'memo', value: memo1, tone: 'yellow' }],
          },
          {
            hint: 'Take 0. Its first friend, 1, is new: make 1′, memo it, queue it. 0′ lists 1′.',
            nodes: { '0': 'current', '1': 'frontier', "2'": 'dim', "3'": 'dim' },
            tones: { "0'": 'purple', "1'": 'purple' },
            edges: [look('0', '1'), fresh("0'", "1'")],
            strip: { label: 'queue', items: ['1'] },
            board: [{ label: 'memo', value: memo2, tone: 'yellow' }],
          },
          {
            hint: 'Friend 2 is new too: make 2′, memo it, queue it. 0′ lists 1′ and 2′ — complete.',
            nodes: { '0': 'current', '1': 'frontier', '2': 'frontier', "0'": 'done', "3'": 'dim' },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple' },
            edges: [look('0', '2'), ...links(1), fresh("0'", "2'")],
            strip: { label: 'queue', items: ['1', '2'] },
            board: [{ label: 'memo', value: memo3, tone: 'yellow' }],
          },
          {
            hint: 'Take 1. Its friend 0 is in the memo: no new copy, 1′ just lists 0′.',
            nodes: { '0': 'visited', '1': 'current', '2': 'frontier', "0'": 'done', "3'": 'dim' },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple' },
            edges: [look('1', '0'), ...links(2), fresh("1'", "0'")],
            strip: { label: 'queue', items: ['2'] },
            board: [{ label: 'memo', value: memo3, tone: 'yellow' }],
          },
          {
            hint: 'Its friend 2 is in the memo too: 1′ lists 2′. 1′ is complete.',
            nodes: {
              '0': 'visited',
              '1': 'current',
              '2': 'frontier',
              "0'": 'done',
              "1'": 'done',
              "3'": 'dim',
            },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple' },
            edges: [look('1', '2'), ...links(3), fresh("1'", "2'")],
            strip: { label: 'queue', items: ['2'] },
            board: [{ label: 'memo', value: memo3, tone: 'yellow' }],
          },
          {
            hint: 'Take 2. Friends 0 and 1 are both in the memo: 2′ lists 0′ and 1′.',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'current',
              "0'": 'done',
              "1'": 'done',
              "3'": 'dim',
            },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple' },
            edges: [
              look('2', '0'),
              look('2', '1'),
              ...links(4),
              fresh("2'", "0'"),
              fresh("2'", "1'"),
            ],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'memo', value: memo3, tone: 'yellow' }],
          },
          {
            hint: 'Friend 3 is new: make 3′, memo it, queue it. 2′ lists 3′ — complete.',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'current',
              '3': 'frontier',
              "0'": 'done',
              "1'": 'done',
              "2'": 'done',
            },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple', "3'": 'purple' },
            edges: [look('2', '3'), ...links(6), fresh("2'", "3'")],
            strip: { label: 'queue', items: ['3'] },
            board: [{ label: 'memo', value: memo4, tone: 'yellow' }],
          },
          {
            hint: 'Take 3. Its friend 2 is in the memo: 3′ lists 2′. The line is empty — done!',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'visited',
              '3': 'current',
              "0'": 'done',
              "1'": 'done',
              "2'": 'done',
              "3'": 'done',
            },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple', "3'": 'purple' },
            edges: [look('3', '2'), ...links(7), fresh("3'", "2'")],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'memo', value: memo4, tone: 'yellow' }],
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
        'It is the same copy the main way builds — only the order of work differs: here 0′’s list was finished first, not last.',
      ],
      note: 'Answer: 0′ → [1′, 2′], 1′ → [0′, 2′], 2′ → [0′, 1′, 3′], 3′ → [2′].',
      scene: {
        ...withCopyLinks,
        headline: 'Same shape, all new accounts',
        frames: [
          {
            hint: 'Each copy’s friend list, in the original order.',
            nodes: { "0'": 'done', "1'": 'done', "2'": 'done', "3'": 'done' },
            tones: { "0'": 'purple', "1'": 'purple', "2'": 'purple', "3'": 'purple' },
            edges: links(8),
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
        'The memo is a Go map from an old node to its copy, and queue is a slice: take from the front, add at the back. One loop does what you just watched.',
      ],
      note: 'Each person joins the line once; each friendship is looked at from both ends.',
      scene: {
        kind: 'code',
        code: 'type GraphNode struct {\n\tLabel     int\n\tNeighbors []*GraphNode\n}\n\nfunc cloneGraph(src *GraphNode) *GraphNode {\n\tif src == nil {\n\t\treturn nil\n\t}\n\tmemo := map[*GraphNode]*GraphNode{\n\t\tsrc: {Label: src.Label},\n\t}\n\tqueue := []*GraphNode{src}\n\tfor len(queue) > 0 {\n\t\tcurrent := queue[0]\n\t\tqueue = queue[1:]\n\t\tcopyNode := memo[current]\n\t\tfor _, neighbor := range current.Neighbors {\n\t\t\tif _, exists := memo[neighbor]; !exists {\n\t\t\t\tmemo[neighbor] = &GraphNode{Label: neighbor.Label}\n\t\t\t\tqueue = append(queue, neighbor)\n\t\t\t}\n\t\t\tcopyNode.Neighbors = append(copyNode.Neighbors, memo[neighbor])\n\t\t}\n\t}\n\treturn memo[src]\n}\n',
        notes: [
          {
            match: 'type GraphNode struct {',
            note: 'a person: a number and a friend list',
            tone: 'blue',
            role: 'setup',
            why: 'Each person holds pointers to friends, so a copy must point at copies, never at old people.',
          },
          {
            match: 'if src == nil {',
            note: 'nobody to copy → nil',
            tone: 'red',
            role: 'guard',
            why: 'An empty group has no copy to return.',
          },
          {
            match: 'return nil',
            note: 'nothing to hand back',
            tone: 'red',
            role: 'result',
            why: 'The caller gets nil back, the same as the input.',
          },
          {
            match: 'memo := map[*GraphNode]*GraphNode{',
            note: 'the memo starts with 0’s copy',
            tone: 'yellow',
            role: 'setup',
            why: 'Old person → new copy. It stops anyone being copied twice, just like the main way’s memo.',
          },
          {
            match: 'src: {Label: src.Label},',
            note: '0′: same number, no friends yet',
            tone: 'purple',
            role: 'store',
            why: 'The copy is made on first sight; its friend list is filled when 0 reaches the front.',
          },
          {
            match: 'queue := []*GraphNode{src}',
            note: 'the line starts with person 0',
            tone: 'yellow',
            role: 'setup',
            why: 'A waiting line replaces the chain of open calls, so a huge group can’t overflow the call stack.',
          },
          {
            match: 'for len(queue) > 0 {',
            note: 'while someone waits in line',
            tone: 'yellow',
            role: 'loop',
            why: 'Everyone met joins the line once, so the loop ends after 4 people here.',
          },
          {
            match: 'current := queue[0]',
            note: 'take the front of the line',
            tone: 'orange',
            role: 'pop',
            why: 'Front first: people are wired in the order they were met, 0, 1, 2, 3.',
          },
          {
            match: 'queue = queue[1:]',
            note: 'and remove them from the line',
            tone: 'orange',
            role: 'pop',
            why: 'Each person leaves the line once, so each friend list is wired once.',
          },
          {
            match: 'copyNode := memo[current]',
            note: 'their copy, made when first met',
            tone: 'purple',
            role: 'lookup',
            why: 'Every person in line already has a copy, because copying happens before joining.',
          },
          {
            match: 'for _, neighbor := range current.Neighbors {',
            note: 'walk the friend list in order',
            tone: 'blue',
            role: 'loop',
            why: 'Going in order keeps 2′’s list as 0′, 1′, 3′, matching the original.',
          },
          {
            match: 'if _, exists := memo[neighbor]; !exists {',
            note: 'meeting this friend for the first time?',
            tone: 'green',
            role: 'lookup',
            why: 'When 1 is at the front, 0 and 2 are in the memo already, so no new copies.',
          },
          {
            match: 'memo[neighbor] = &GraphNode{Label: neighbor.Label}',
            note: 'make the copy and memo it…',
            tone: 'purple',
            role: 'store',
            why: 'Taking 2 meets 3 for the first time, so 3′ is born right then.',
          },
          {
            match: 'queue = append(queue, neighbor)',
            note: '…and put them in line',
            tone: 'yellow',
            role: 'push',
            why: 'Their friend list will be wired when they reach the front.',
          },
          {
            match: 'copyNode.Neighbors = append(copyNode.Neighbors, memo[neighbor])',
            note: 'list the friend’s copy',
            tone: 'pink',
            role: 'push',
            why: 'Always the copy from the memo, never the old friend, so no original is shared.',
          },
          {
            match: 'return memo[src]',
            note: 'hand back the copy of person 0',
            tone: 'pink',
            role: 'result',
            why: 'From 0′ every copy can be reached. Here 0′’s list was finished first, not last as in the dive.',
          },
        ],
        cost: {
          time: 'each person once, each friendship twice → O(V + E)',
          space: 'memo, queue and the new copy → O(V + E)',
        },
      },
    },
  ],
};

export default spec;
