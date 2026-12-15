import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: n = 6, logs [[8,1,5],[1,0,1],[12,5,4],[5,2,3],[14,0,2],[3,3,4],[6,2,4]]
   → 12. Sorted: t1 0-1, t3 3-4, t5 2-3, t6 2-4 (same group), t8 1-5,
   t12 5-4 (last merge), t14 0-2 (never read). */

const school: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 8, y: 12 },
    { id: '1', x: 8, y: 72 },
    { id: '5', x: 40, y: 92 },
    { id: '2', x: 58, y: 8 },
    { id: '3', x: 92, y: 32 },
    { id: '4', x: 76, y: 80 },
  ],
  edges: [
    { from: '0', to: '1', weight: 1 },
    { from: '3', to: '4', weight: 3 },
    { from: '2', to: '3', weight: 5 },
    { from: '2', to: '4', weight: 6 },
    { from: '1', to: '5', weight: 8 },
    { from: '5', to: '4', weight: 12 },
    { from: '0', to: '2', weight: 14 },
  ],
};

const allLogs = ['t1', 't3', 't5', 't6', 't8', 't12', 't14'];

const spec: ScribbleSpec = {
  itemId: 'imp-14-the-earliest-moment-when-everyone-become-friends',
  title: 'How Earliest Moment of Friends works',
  kicker: 'Six new students, a pile of friendship logs, and merging group chats',
  steps: [
    {
      id: 'story',
      label: 'The new class',
      title: 'When does everyone know everyone?',
      tone: 'teal',
      body: [
        'Six students, 0 to 5, start at a new school. A log says things like [[orange|“at time 5, students 2 and 3 became friends”]].',
        'A friend of a friend counts as knowing someone. At what **earliest time** is everybody connected to everybody? If never, answer [[red|−1]].',
      ],
      note: 'The logs arrive in a jumbled order — not sorted by time.',
      scene: {
        kind: 'story',
        headline: 'The earliest moment everyone is linked',
        props: [
          { icon: 'person', label: 'Six students', sub: 'numbered 0 to 5', tone: 'teal' },
          { icon: 'phone', label: 'Friend logs', sub: '[time, a, b]', tone: 'orange' },
          { icon: 'clock', label: 'Earliest time', sub: 'all connected?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Friend of a friend of a friend… still counts.',
      },
    },
    {
      id: 'sort',
      label: 'Sort the logs',
      title: 'Put the logs in time order',
      tone: 'blue',
      body: [
        'Our 7 logs are jumbled. To find the **earliest** moment, we must replay them in the order they happened.',
        'So the first job is to [[blue|sort the logs by time]].',
      ],
      note: 'Each log is a time and a pair of students, written here as a–b.',
      scene: {
        kind: 'array',
        headline: 'Seven logs: time and pair',
        rows: [
          { label: 'time', values: [8, 1, 12, 5, 14, 3, 6] },
          { label: 'pair', values: ['1-5', '0-1', '5-4', '2-3', '0-2', '3-4', '2-4'] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'As given: times 8, 1, 12, 5, 14, 3, 6 — all over the place.',
            marks: [{ from: 0, to: 6, tone: 'faint', style: 'bracket' }],
          },
          {
            hint: 'Sorted by time: 1, 3, 5, 6, 8, 12, 14. Now replay them left to right.',
            values: [
              [1, 3, 5, 6, 8, 12, 14],
              ['0-1', '3-4', '2-3', '2-4', '1-5', '5-4', '0-2'],
            ],
            fresh: true,
            marks: [{ from: 0, to: 6, tone: 'blue', style: 'fill' }],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Check or merge',
      title: 'Re-check everyone every time?',
      tone: 'pink',
      body: [
        'The obvious way: after each log, walk the whole friend network to see if everyone is reachable. That repeats almost the same walk again and again.',
        'Smarter: think of [[blue|group chats]]. Everyone starts in their own chat. A new friendship between two chats **merges** them — and we just count the chats.',
      ],
      note: 'Each merge turns two chats into one. When only one chat is left, everyone is connected.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to watch the class',
        cards: [
          {
            title: 'Walk every time',
            lines: ['after every log,', 'search the whole network', 'same work, over and over'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Merge chats',
            lines: ['a log joins two chats', 'count the chats left', 'stop when it hits 1'],
            value: 'fast',
            tone: 'green',
            icon: 'phone',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'merge',
      label: 'Merge the chats',
      title: 'Replay the logs, merge the chats',
      tone: 'green',
      body: [
        'Colours are chats. A [[green|★ tag]] marks each chat’s **leader** and how many people are in it. When two chats merge, the smaller one joins the bigger one’s leader.',
        'The strip shows the logs still waiting, oldest first.',
      ],
      note: 'A log between two people already in the same chat changes nothing.',
      scene: {
        ...school,
        headline: 'Each colour is one group chat',
        frames: [
          {
            hint: 'Before any log: 6 chats of one person each.',
            strip: { label: 'logs', items: allLogs },
            board: [{ label: 'chats', value: '6', tone: 'green' }],
          },
          {
            hint: 't1: 0 and 1 are in different chats → merge. 6 chats become 5.',
            tones: { '0': 'blue', '1': 'blue' },
            tags: { '0': '★2' },
            edges: [{ from: '0', to: '1', tone: 'blue' }],
            strip: { label: 'logs', items: allLogs.slice(1) },
            board: [{ label: 'chats', value: '5', tone: 'green' }],
          },
          {
            hint: 't3: 3 and 4 → merge. 4 chats.',
            tones: { '0': 'blue', '1': 'blue', '3': 'orange', '4': 'orange' },
            tags: { '0': '★2', '3': '★2' },
            edges: [
              { from: '0', to: '1', tone: 'blue', style: 'dashed' },
              { from: '3', to: '4', tone: 'orange' },
            ],
            strip: { label: 'logs', items: allLogs.slice(2) },
            board: [{ label: 'chats', value: '4', tone: 'green' }],
          },
          {
            hint: 't5: 2 (alone) meets 3’s chat of 2. The smaller side joins: 2 follows leader 3.',
            tones: { '0': 'blue', '1': 'blue', '2': 'orange', '3': 'orange', '4': 'orange' },
            tags: { '0': '★2', '3': '★3' },
            edges: [
              { from: '0', to: '1', tone: 'blue', style: 'dashed' },
              { from: '3', to: '4', tone: 'orange', style: 'dashed' },
              { from: '2', to: '3', tone: 'orange' },
            ],
            strip: { label: 'logs', items: allLogs.slice(3) },
            board: [{ label: 'chats', value: '3', tone: 'green' }],
          },
          {
            hint: 't6: 2 and 4 — both already lead to 3. Same chat, so nothing changes.',
            tones: { '0': 'blue', '1': 'blue', '2': 'orange', '3': 'orange', '4': 'orange' },
            tags: { '0': '★2', '3': '★3' },
            edges: [
              { from: '0', to: '1', tone: 'blue', style: 'dashed' },
              { from: '3', to: '4', tone: 'orange', style: 'dashed' },
              { from: '2', to: '3', tone: 'orange', style: 'dashed' },
              { from: '2', to: '4', tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'logs', items: allLogs.slice(4) },
            board: [{ label: 'chats', value: '3', tone: 'green' }],
            say: { text: 'Already friends-of-friends: skip.', tone: 'faint' },
          },
          {
            hint: 't8: 1 (leader 0) meets 5 (alone). 5 joins 0’s chat. 2 chats left.',
            tones: {
              '0': 'blue',
              '1': 'blue',
              '5': 'blue',
              '2': 'orange',
              '3': 'orange',
              '4': 'orange',
            },
            tags: { '0': '★3', '3': '★3' },
            edges: [
              { from: '0', to: '1', tone: 'blue', style: 'dashed' },
              { from: '3', to: '4', tone: 'orange', style: 'dashed' },
              { from: '2', to: '3', tone: 'orange', style: 'dashed' },
              { from: '2', to: '4', tone: 'faint', style: 'dashed' },
              { from: '1', to: '5', tone: 'blue' },
            ],
            strip: { label: 'logs', items: allLogs.slice(5) },
            board: [{ label: 'chats', value: '2', tone: 'green' }],
          },
          {
            hint: 't12: 5 (leader 0) meets 4 (leader 3). A 3-vs-3 tie: 3 joins 0. One chat!',
            tones: { '0': 'blue', '1': 'blue', '5': 'blue', '2': 'blue', '3': 'blue', '4': 'blue' },
            tags: { '0': '★6' },
            edges: [
              { from: '0', to: '1', tone: 'blue', style: 'dashed' },
              { from: '3', to: '4', tone: 'blue', style: 'dashed' },
              { from: '2', to: '3', tone: 'blue', style: 'dashed' },
              { from: '2', to: '4', tone: 'faint', style: 'dashed' },
              { from: '1', to: '5', tone: 'blue', style: 'dashed' },
              { from: '5', to: '4', tone: 'pink' },
            ],
            strip: { label: 'logs', items: allLogs.slice(6) },
            board: [
              { label: 'chats', value: '1', tone: 'pink' },
              { label: 'return', value: '12', tone: 'pink' },
            ],
            say: { text: 'chats hit 1 at time 12 — stop right here.', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'leaders',
      label: 'The leader list',
      title: 'How the code knows the chats',
      tone: 'purple',
      body: [
        'The code keeps one list, **parent**: who each person reports to. A leader reports to themselves. To find someone’s chat, follow the list until you reach a leader.',
        'A [[purple|size]] list remembers how big each leader’s chat is, so the smaller chat can join the bigger one.',
      ],
      note: 'Sizes only matter for leaders; the old numbers under non-leaders are never read again.',
      scene: {
        kind: 'array',
        headline: 'parent and size, after each merge',
        rows: [
          { label: 'parent', values: [0, 1, 2, 3, 4, 5] },
          { label: 'size', values: [1, 1, 1, 1, 1, 1] },
        ],
        frames: [
          {
            hint: 'Start: everyone is their own leader, in a chat of size 1.',
            marks: [{ from: 0, to: 5, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 't1: leader 1 now reports to 0, and 0’s chat has 2 people.',
            values: [
              [0, 0, 2, 3, 4, 5],
              [2, 1, 1, 1, 1, 1],
            ],
            hops: [{ from: 1, to: 0, tone: 'purple', label: 'boss' }],
          },
          {
            hint: 't3: leaders 3 and 4 tie at size 1, so 4 reports to 3. Chat of 3 has 2 people.',
            values: [
              [0, 0, 2, 3, 3, 5],
              [2, 1, 1, 2, 1, 1],
            ],
            hops: [{ from: 4, to: 3, tone: 'purple', label: 'boss' }],
          },
          {
            hint: 't5: person 2 (size 1) meets leader 3 (size 2). The smaller one, 2, reports to 3.',
            values: [
              [0, 0, 3, 3, 3, 5],
              [2, 1, 1, 3, 1, 1],
            ],
            hops: [{ from: 2, to: 3, tone: 'purple', label: 'boss' }],
          },
          {
            hint: 't6: find(2) = 3 and find(4) = 3. Same leader — nothing is written.',
            pointers: [
              { at: 2, label: 'x', tone: 'blue' },
              { at: 4, label: 'y', tone: 'blue' },
            ],
            marks: [{ row: 0, from: 3, tone: 'orange', style: 'ring' }],
          },
          {
            hint: 't8: find(1) = 0, find(5) = 5. Size 2 beats size 1, so 5 reports to 0.',
            values: [
              [0, 0, 3, 3, 3, 0],
              [3, 1, 1, 3, 1, 1],
            ],
            hops: [{ from: 5, to: 0, tone: 'purple', label: 'boss' }],
          },
          {
            hint: 't12: find(5) = 0, find(4) = 3. Sizes tie at 3, so leader 3 reports to 0.',
            values: [
              [0, 0, 3, 0, 3, 0],
              [6, 1, 1, 3, 1, 1],
            ],
            hops: [{ from: 3, to: 0, tone: 'pink', label: 'boss' }],
            marks: [{ row: 1, from: 0, tone: 'pink', style: 'ring' }],
            say: { text: 'Person 4 → 3 → 0: one leader for all six.', tone: 'pink' },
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
        'The chat count reached 1 while replaying the log at [[pink|time 12]], so that is the answer.',
        'The last log (time 14, students 0 and 2) was never even read — everyone was already connected.',
      ],
      note: 'Answer: 12. If the logs ran out with 2+ chats left, the answer would be −1.',
      scene: {
        ...school,
        headline: 'Everyone in one chat at time 12',
        frames: [
          {
            hint: 'Five merging logs link everyone by time 12 (t6 was a repeat). The t14 log isn’t needed.',
            tones: { '0': 'blue', '1': 'blue', '5': 'blue', '2': 'blue', '3': 'blue', '4': 'blue' },
            tags: { '0': '★6' },
            edges: [
              { from: '0', to: '1', tone: 'blue' },
              { from: '3', to: '4', tone: 'blue' },
              { from: '2', to: '3', tone: 'blue' },
              { from: '1', to: '5', tone: 'blue' },
              { from: '5', to: '4', tone: 'pink' },
              { from: '0', to: '2', tone: 'faint', style: 'dashed' },
            ],
            board: [{ label: 'answer', value: '12', tone: 'pink' }],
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
        'Sort, then replay. Union merges two chats; find climbs the parent list to a leader — and flattens the climb so next time is quicker.',
      ],
      note: 'Sorting the m logs is the slow part. Each find is almost instant.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype logsByTimestamp struct {\n\tlogs [][]int\n}\n\nfunc (l logsByTimestamp) Len() int { return len(l.logs) }\nfunc (l logsByTimestamp) Less(i, j int) bool {\n\treturn l.logs[i][0] < l.logs[j][0]\n}\nfunc (l logsByTimestamp) Swap(i, j int) { l.logs[i], l.logs[j] = l.logs[j], l.logs[i] }\n\nfunc earliestAcq(logs [][]int, n int) int {\n\tsort.Sort(logsByTimestamp{logs: logs})\n\tparent := make([]int, n)\n\tsize := make([]int, n)\n\tfor i := range parent {\n\t\tparent[i] = i\n\t\tsize[i] = 1\n\t}\n\tgroups := n\n\tfor _, l := range logs {\n\t\tearliestAcqUnion(parent, size, &groups, l[1], l[2])\n\t\tif groups == 1 {\n\t\t\treturn l[0]\n\t\t}\n\t}\n\treturn -1\n}\n\nfunc earliestAcqFind(parent []int, x int) int {\n\tif parent[x] != x {\n\t\tparent[x] = earliestAcqFind(parent, parent[x])\n\t}\n\treturn parent[x]\n}\n\nfunc earliestAcqUnion(parent, size []int, groups *int, x, y int) {\n\trx, ry := earliestAcqFind(parent, x), earliestAcqFind(parent, y)\n\tif rx == ry {\n\t\treturn\n\t}\n\tif size[rx] < size[ry] {\n\t\trx, ry = ry, rx\n\t}\n\tparent[ry] = rx\n\tsize[rx] += size[ry]\n\t*groups--\n}\n',
        notes: [
          {
            match: 'func (l logsByTimestamp) Len() int { return len(l.logs) }',
            note: 'how many logs to sort',
            tone: 'blue',
            role: 'setup',
            why: 'sort.Sort needs Len, Less and Swap to sort the logs in place.',
          },
          {
            match: 'return l.logs[i][0] < l.logs[j][0]',
            note: 'order logs by their time',
            tone: 'blue',
            role: 'compare',
            why: 'Slot 0 of each log is its time, so comparing it puts the logs in the order they happened.',
          },
          {
            match: 'sort.Sort(logsByTimestamp{logs: logs})',
            note: 'sort: oldest log first',
            tone: 'blue',
            role: 'sort',
            why: 'The earliest moment can only be found by replaying friendships in time order.',
          },
          {
            match: 'parent := make([]int, n)',
            note: 'who each student reports to',
            tone: 'purple',
            role: 'setup',
            why: 'Following parent up to a leader tells which chat a student is in.',
          },
          {
            match: 'size := make([]int, n)',
            note: 'how big each leader’s chat is',
            tone: 'purple',
            role: 'setup',
            why: 'Sizes let the smaller chat join the bigger one, keeping the climbs short.',
          },
          {
            match: 'for i := range parent {',
            note: 'every student',
            tone: 'purple',
            role: 'loop',
            why: 'All six students start out alone.',
          },
          {
            match: 'parent[i] = i',
            note: 'everyone leads their own chat',
            tone: 'purple',
            role: 'store',
            why: 'Reporting to yourself is what marks a leader.',
          },
          {
            match: 'size[i] = 1',
            note: '…a chat of 1 person',
            tone: 'purple',
            role: 'store',
            why: 'Each chat starts with just its leader.',
          },
          {
            match: 'groups := n',
            note: '6 chats to begin with',
            tone: 'green',
            role: 'setup',
            why: 'We only need to know when this count reaches 1.',
          },
          {
            match: 'for _, l := range logs {',
            note: 'replay the logs, oldest first',
            tone: 'green',
            role: 'loop',
            why: 'Each log may merge two chats; the first log that leaves one chat is the answer.',
          },
          {
            match: 'earliestAcqUnion(parent, size, &groups, l[1], l[2])',
            note: 'replay a log: merge the two chats',
            tone: 'green',
            role: 'recurse',
            why: 'Union merges the two students’ chats and lowers groups if they were apart.',
          },
          {
            match: 'if groups == 1 {',
            note: 'one chat left: everyone is linked',
            tone: 'pink',
            role: 'compare',
            why: 'One chat means everybody knows everybody through friends of friends.',
          },
          {
            match: 'return l[0]',
            note: 'answer: this log’s time',
            tone: 'pink',
            role: 'result',
            why: 'Logs are in time order, so this is the earliest moment: 12.',
          },
          {
            match: 'return -1',
            note: 'ran out of logs first',
            tone: 'red',
            role: 'result',
            why: 'If the chats never became one, not everyone is ever connected.',
          },
          {
            match: 'if parent[x] != x {',
            note: 'not a leader yet?',
            tone: 'purple',
            role: 'compare',
            why: 'Only a leader reports to itself, so anyone else must climb further.',
          },
          {
            match: 'parent[x] = earliestAcqFind(parent, parent[x])',
            note: 'climb to the leader, flatten the path',
            tone: 'purple',
            role: 'recurse',
            why: 'Pointing straight at the leader makes every later find from here one step.',
          },
          {
            match: 'return parent[x]',
            note: 'the chat’s leader',
            tone: 'purple',
            role: 'result',
            why: 'Two students share a chat exactly when they share a leader.',
          },
          {
            match: 'rx, ry := earliestAcqFind(parent, x), earliestAcqFind(parent, y)',
            note: 'find both leaders',
            tone: 'purple',
            role: 'lookup',
            why: 'Chats are merged by linking their leaders, not the two students.',
          },
          {
            match: 'if rx == ry {',
            note: 'same chat already: nothing to do',
            tone: 'orange',
            role: 'compare',
            why: 'The log at time 6 joins 2 and 4, already in one chat, so nothing changes.',
          },
          {
            match: 'return',
            note: 'skip the merge',
            tone: 'orange',
            role: 'guard',
            why: 'The chat count must not drop when no chats actually merged.',
          },
          {
            match: 'if size[rx] < size[ry] {',
            note: 'make rx the bigger chat',
            tone: 'orange',
            role: 'compare',
            why: 'Joining the small chat under the big one keeps every climb short.',
          },
          {
            match: 'rx, ry = ry, rx',
            note: 'swap so rx is bigger',
            tone: 'orange',
            role: 'move',
            why: 'After this, rx is always the leader that stays.',
          },
          {
            match: 'parent[ry] = rx',
            note: 'smaller chat joins the bigger one',
            tone: 'purple',
            role: 'store',
            why: 'One link moves the whole smaller chat under the bigger leader.',
          },
          {
            match: 'size[rx] += size[ry]',
            note: 'the big chat grows',
            tone: 'purple',
            role: 'update',
            why: 'The leader’s size must count everyone who just joined.',
          },
          {
            match: '*groups--',
            note: 'one chat fewer',
            tone: 'green',
            role: 'update',
            why: 'Two chats became one; at time 12 this reaches 1.',
          },
        ],
        cost: {
          time: 'sorting the m logs → O(m log m); merges are tiny',
          space: 'parent and size lists for n people → O(n)',
        },
      },
    },
  ],
};

export default spec;
