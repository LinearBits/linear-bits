import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 5, ops M 1 2, M 2 3, Q 3, M 1 3, M 4 5, M 5 1, Q 4, Q 5
 * → prints 3, 5, 5. Traced parents: 2→1, 3→1, 5→4, then 4→1 (size 2 < 3);
 * Q 5 compresses 5→4→1 into 5→1.
 */

const chats: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 38, y: 50 },
    { id: '2', x: 8, y: 14 },
    { id: '3', x: 8, y: 86 },
    { id: '4', x: 90, y: 14 },
    { id: '5', x: 90, y: 86 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '1', to: '3' },
    { from: '4', to: '5' },
    { from: '1', to: '5' },
  ],
};

/**
 * Parent arrows (child → parent), hidden until a frame draws them. A mark
 * drawn child → parent picks the arrow; each line runs from the parent's end,
 * so it bows aside from an arrow on the same pair.
 */
const withArrows = (...pairs: [string, string][]): Omit<GraphScene, 'frames' | 'headline'> => ({
  ...chats,
  edges: [
    ...pairs.map(([from, to]) => ({ from, to, hidden: true, directed: true })),
    ...chats.edges,
  ],
});

type Mark = NonNullable<GraphFrame['edges']>[number];
const arrow = (from: string, to: string): Mark => ({ from, to, tone: 'purple' });

const ops = ['M12', 'M23', 'Q3', 'M13', 'M45', 'M51', 'Q4', 'Q5'];
const allBlue = { '1': 'blue', '2': 'blue', '3': 'blue', '4': 'blue', '5': 'blue' } as const;
const merged = [
  { from: '1', to: '2', tone: 'blue' },
  { from: '2', to: '3', tone: 'blue' },
  { from: '4', to: '5', tone: 'orange' },
  { from: '1', to: '5', tone: 'blue' },
] as const;

const spec: ScribbleSpec = {
  itemId: 'imp-8-merging-communities',
  title: 'How Merging Communities works',
  kicker: 'Five friends, group chats that keep merging, and one captain per chat',
  steps: [
    {
      id: 'story',
      label: 'The group chats',
      title: 'Merge chats, count members',
      tone: 'teal',
      body: [
        'Five friends each start in their **own** group chat. Two kinds of messages arrive:',
        '[[blue|M i j]] — merge the chats of friends i and j into one. [[pink|Q i]] — print how many people are in i’s chat right now.',
      ],
      note: 'Today’s list: M 1 2, M 2 3, Q 3, M 1 3, M 4 5, M 5 1, Q 4, Q 5.',
      scene: {
        kind: 'story',
        headline: 'Eight messages to handle, in order',
        props: [
          { icon: 'phone', label: '5 friends', sub: 'one chat each', tone: 'teal' },
          { icon: 'puzzle', label: 'M i j', sub: 'merge two chats', tone: 'blue' },
          { icon: 'magnifier', label: 'Q i', sub: 'how many in it?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Answer every Q the moment it arrives.',
      },
    },
    {
      id: 'two-ways',
      label: 'Member lists?',
      title: 'Copy member lists?',
      tone: 'pink',
      body: [
        'The obvious way: every chat keeps a full member list. A merge copies one list into the other — with big chats that is a lot of copying, over and over.',
        'Better: each chat has one [[purple|captain]] who keeps the **headcount**. Everyone else just points toward their captain.',
      ],
      note: 'A merge then changes one arrow and one number — not a whole list.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to track chats',
        cards: [
          {
            title: 'Member lists',
            lines: ['copy names on a merge', 'big chats = slow', 'up to n per merge'],
            value: 'slow',
            tone: 'red',
            icon: 'book',
          },
          {
            title: 'Captains',
            lines: ['arrow to the captain', 'captain keeps a count', 'merge = one arrow'],
            value: 'fast',
            tone: 'purple',
            icon: 'crown',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'captains',
      label: 'Captains + counts',
      title: 'Arrows and headcounts',
      tone: 'purple',
      body: [
        'Each friend keeps an [[purple|arrow]]: **2 → 1** means “to find my captain, ask 1”. A captain has no arrow out, and its tag shows its headcount, like **3 ppl**.',
        'To merge, find both captains. The **smaller** chat’s captain points to the bigger chat’s captain, and the headcounts add up.',
      ],
      note: 'Smaller-under-bigger keeps the arrow chains short.',
      scene: {
        ...withArrows(['2', '1'], ['3', '1']),
        headline: 'Lines are the merge messages',
        frames: [
          {
            hint: 'At the start every friend is their own captain, with a headcount of 1.',
            tags: { '1': '1 ppl', '2': '1 ppl', '3': '1 ppl', '4': '1 ppl', '5': '1 ppl' },
          },
          {
            hint: 'Later: 2 and 3 point to captain 1, whose tag says 3 ppl. One chat of three.',
            tones: { '1': 'blue', '2': 'blue', '3': 'blue' },
            tags: { '1': '3 ppl', '4': '1 ppl', '5': '1 ppl' },
            edges: [
              { from: '1', to: '2', tone: 'blue' },
              { from: '2', to: '3', tone: 'blue' },
              arrow('2', '1'),
              arrow('3', '1'),
            ],
            say: { text: 'find(3) = 1 → 3 people', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'messages',
      label: 'Handle the messages',
      title: 'Handle the messages one by one',
      tone: 'green',
      body: [
        'Watch the arrows and headcounts change. Colours show which friends share a chat.',
        'A **Q** just follows arrows up to the captain and reads its headcount.',
      ],
      note: 'Merging two friends already in the same chat changes nothing.',
      scene: {
        ...withArrows(['2', '1'], ['3', '1'], ['5', '4'], ['4', '1'], ['5', '1']),
        headline: 'Captain tags show the headcount',
        frames: [
          {
            hint: 'Start: five chats of 1.',
            tags: { '1': '1 ppl', '2': '1 ppl', '3': '1 ppl', '4': '1 ppl', '5': '1 ppl' },
            strip: { label: 'to do', items: ops },
          },
          {
            hint: 'M 1 2: captains 1 and 2, both size 1. 2 points to 1; chat 1 has 2 people.',
            tones: { '1': 'blue', '2': 'blue' },
            tags: { '1': '2 ppl', '3': '1 ppl', '4': '1 ppl', '5': '1 ppl' },
            edges: [{ from: '1', to: '2', tone: 'blue' }, arrow('2', '1')],
            strip: { label: 'to do', items: ops.slice(1) },
          },
          {
            hint: 'M 2 3: 2’s captain is 1 (size 2), 3 is size 1. Smaller joins bigger: 3 → 1.',
            tones: { '1': 'blue', '2': 'blue', '3': 'blue' },
            tags: { '1': '3 ppl', '4': '1 ppl', '5': '1 ppl' },
            edges: [
              { from: '1', to: '2', tone: 'blue' },
              { from: '2', to: '3', tone: 'blue' },
              arrow('2', '1'),
              arrow('3', '1'),
            ],
            strip: { label: 'to do', items: ops.slice(2) },
          },
          {
            hint: 'Q 3: follow 3’s arrow to captain 1. Headcount 3 — print 3.',
            nodes: { '3': 'current', '1': 'frontier' },
            tones: { '1': 'blue', '2': 'blue', '3': 'blue' },
            tags: { '1': '3 ppl', '4': '1 ppl', '5': '1 ppl' },
            edges: [
              { from: '1', to: '2', tone: 'blue' },
              { from: '2', to: '3', tone: 'blue' },
              arrow('2', '1'),
              arrow('3', '1'),
            ],
            strip: { label: 'to do', items: ops.slice(3) },
            board: [{ label: 'printed', value: '3', tone: 'pink' }],
          },
          {
            hint: 'M 1 3: both captains are 1 — already the same chat. Nothing changes.',
            tones: { '1': 'blue', '2': 'blue', '3': 'blue' },
            tags: { '1': '3 ppl', '4': '1 ppl', '5': '1 ppl' },
            edges: [
              { from: '1', to: '2', tone: 'blue' },
              { from: '2', to: '3', tone: 'blue' },
              arrow('2', '1'),
              arrow('3', '1'),
              { from: '1', to: '3', tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'to do', items: ops.slice(4) },
            board: [{ label: 'printed', value: '3', tone: 'pink' }],
          },
          {
            hint: 'M 4 5: both size 1. 5 points to 4; chat 4 has 2 people.',
            tones: { '1': 'blue', '2': 'blue', '3': 'blue', '4': 'orange', '5': 'orange' },
            tags: { '1': '3 ppl', '4': '2 ppl' },
            edges: [
              { from: '1', to: '2', tone: 'blue' },
              { from: '2', to: '3', tone: 'blue' },
              { from: '4', to: '5', tone: 'orange' },
              arrow('2', '1'),
              arrow('3', '1'),
              arrow('5', '4'),
            ],
            strip: { label: 'to do', items: ops.slice(5) },
            board: [{ label: 'printed', value: '3', tone: 'pink' }],
          },
          {
            hint: 'M 5 1: captains 4 (size 2) and 1 (size 3). Smaller joins bigger: 4 → 1. Size 5!',
            tones: allBlue,
            tags: { '1': '5 ppl' },
            edges: [...merged, arrow('2', '1'), arrow('3', '1'), arrow('5', '4'), arrow('4', '1')],
            strip: { label: 'to do', items: ops.slice(6) },
            board: [{ label: 'printed', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Q 4: 4 points straight to captain 1. Headcount 5 — print 5.',
            nodes: { '4': 'current', '1': 'frontier' },
            tones: allBlue,
            tags: { '1': '5 ppl' },
            edges: [...merged, arrow('2', '1'), arrow('3', '1'), arrow('5', '4'), arrow('4', '1')],
            strip: { label: 'to do', items: ops.slice(7) },
            board: [{ label: 'printed', value: '3 5', tone: 'pink' }],
          },
          {
            hint: 'Q 5: 5 → 4 → 1. On the way back, 5’s arrow is moved straight to 1. Print 5.',
            nodes: { '5': 'current', '1': 'frontier' },
            tones: allBlue,
            tags: { '1': '5 ppl' },
            edges: [...merged, arrow('2', '1'), arrow('3', '1'), arrow('4', '1'), arrow('5', '1')],
            strip: { label: 'to do', items: [] },
            board: [{ label: 'printed', value: '3 5 5', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'shortcut',
      label: 'The shortcut',
      title: 'Shortcuts make the next ask faster',
      tone: 'orange',
      body: [
        'Finding 5’s captain walked two arrows: 5 → 4 → 1. While coming back, Find points 5 **straight** at captain 1.',
        'Next time anyone asks about 5, it takes one hop. This is called [[orange|path compression]].',
      ],
      note: 'With smaller-under-bigger plus shortcuts, chains stay so short that each message is almost instant.',
      scene: {
        kind: 'cards',
        headline: 'Friend 5’s arrow, before and after Q 5',
        cards: [
          {
            title: 'Before Q 5',
            lines: ['5 → 4 → 1', 'two hops to the captain'],
            value: '2 hops',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'After Q 5',
            lines: ['5 → 1', 'one hop from now on'],
            value: '1 hop',
            tone: 'green',
            icon: 'rocket',
            wins: true,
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
        'The three Q messages printed [[pink|3]], [[pink|5]] and [[pink|5]], each on its own line.',
        'By the end all five friends are in one chat with captain 1.',
      ],
      note: 'Output: 3, 5, 5 (one per line)',
      scene: {
        ...withArrows(['2', '1'], ['3', '1'], ['4', '1'], ['5', '1']),
        headline: 'One chat of 5, captain 1',
        frames: [
          {
            hint: 'Q 3 → 3, Q 4 → 5, Q 5 → 5.',
            tones: allBlue,
            tags: { '1': '5 ppl' },
            edges: [arrow('2', '1'), arrow('3', '1'), arrow('4', '1'), arrow('5', '1')],
            nodes: { '1': 'current' },
            board: [
              { label: 'Q 3', value: '3', tone: 'pink' },
              { label: 'Q 4', value: '5', tone: 'pink' },
              { label: 'Q 5', value: '5', tone: 'pink' },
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
        'parent is the arrows, size is the captains’ headcounts. The reader loop handles each message in order, exactly as you just played.',
      ],
      note: 'α(n) is a function that stays below 5 for any number of people you could ever have.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"fmt"\n\t"io"\n)\n\ntype DSU struct {\n\tparent, size []int\n}\n\nfunc NewDSU(n int) *DSU {\n\tparent := make([]int, n+1)\n\tsize := make([]int, n+1)\n\tfor i := range parent {\n\t\tparent[i] = i\n\t\tsize[i] = 1\n\t}\n\treturn &DSU{parent, size}\n}\n\nfunc (d *DSU) Find(x int) int {\n\tif d.parent[x] != x {\n\t\td.parent[x] = d.Find(d.parent[x])\n\t}\n\treturn d.parent[x]\n}\n\nfunc (d *DSU) Union(x, y int) {\n\trx, ry := d.Find(x), d.Find(y)\n\tif rx == ry {\n\t\treturn\n\t}\n\tif d.size[rx] < d.size[ry] {\n\t\trx, ry = ry, rx\n\t}\n\td.parent[ry] = rx\n\td.size[rx] += d.size[ry]\n}\n\nfunc (d *DSU) Size(x int) int {\n\treturn d.size[d.Find(x)]\n}\n\nfunc SolveMergingCommunities(r io.Reader, w io.Writer) {\n\tvar n, q int\n\tif _, err := fmt.Fscan(r, &n, &q); err != nil {\n\t\treturn\n\t}\n\tdsu := NewDSU(n)\n\tfor i := 0; i < q; i++ {\n\t\tvar op string\n\t\tif _, err := fmt.Fscan(r, &op); err != nil {\n\t\t\treturn\n\t\t}\n\t\tif op == "M" {\n\t\t\tvar u, v int\n\t\t\tfmt.Fscan(r, &u, &v)\n\t\t\tdsu.Union(u, v)\n\t\t} else if op == "Q" {\n\t\t\tvar u int\n\t\t\tfmt.Fscan(r, &u)\n\t\t\tfmt.Fprintln(w, dsu.Size(u))\n\t\t}\n\t}\n}\n',
        notes: [
          {
            match: 'parent := make([]int, n+1)',
            note: 'an arrow for each friend',
            tone: 'purple',
            role: 'setup',
            why: 'Friends are numbered from 1, so n+1 slots let friend k use slot k.',
          },
          {
            match: 'size := make([]int, n+1)',
            note: 'headcount for each captain',
            tone: 'purple',
            role: 'setup',
            why: 'Only captains’ headcounts are read, but every friend starts as one.',
          },
          {
            match: 'for i := range parent {',
            note: 'every friend',
            tone: 'purple',
            role: 'loop',
            why: 'Everyone starts alone.',
          },
          {
            match: 'parent[i] = i',
            note: 'everyone starts as their own captain',
            tone: 'purple',
            role: 'store',
            why: 'Pointing at yourself means you are a captain.',
          },
          {
            match: 'size[i] = 1',
            note: 'every chat has 1 person',
            tone: 'purple',
            role: 'store',
            why: 'A Q before any merge prints 1.',
          },
          {
            match: 'return &DSU{parent, size}',
            note: 'the chat machine, ready',
            tone: 'purple',
            role: 'result',
            why: 'Holds the arrows and headcounts for all the messages.',
          },
          {
            match: 'if d.parent[x] != x {',
            note: 'not the captain yet?',
            tone: 'purple',
            role: 'compare',
            why: 'Only a captain points at itself.',
          },
          {
            match: 'd.parent[x] = d.Find(d.parent[x])',
            note: 'shortcut: point straight at the captain',
            tone: 'orange',
            role: 'recurse',
            why: 'Q 5 walks 5 → 4 → 1 and then points 5 straight at 1.',
          },
          {
            match: 'return d.parent[x]',
            note: 'the captain',
            tone: 'purple',
            role: 'result',
            why: 'After the shortcut, the arrow points right at the captain.',
          },
          {
            match: 'rx, ry := d.Find(x), d.Find(y)',
            note: 'both captains',
            tone: 'purple',
            role: 'lookup',
            why: 'Chats merge through their captains, not the two friends.',
          },
          {
            match: 'if rx == ry {',
            note: 'same chat already: nothing to do',
            tone: 'red',
            role: 'compare',
            why: 'Merging a chat with itself would double its headcount.',
          },
          {
            match: 'return',
            note: 'skip the merge',
            tone: 'red',
            role: 'guard',
            why: 'Nothing changes.',
          },
          {
            match: 'if d.size[rx] < d.size[ry] {',
            note: 'smaller chat joins the bigger one',
            tone: 'blue',
            role: 'compare',
            why: 'M 5 1: chat {4,5} has 2 < 3, so captain 4 points to 1.',
          },
          {
            match: 'rx, ry = ry, rx',
            note: 'swap so rx is bigger',
            tone: 'blue',
            role: 'move',
            why: 'rx is always the captain that stays.',
          },
          {
            match: 'd.parent[ry] = rx',
            note: 'its captain points to the new captain',
            tone: 'blue',
            role: 'store',
            why: 'One arrow moves the whole smaller chat.',
          },
          {
            match: 'd.size[rx] += d.size[ry]',
            note: 'headcounts add up',
            tone: 'green',
            role: 'update',
            why: 'Captain 1 goes from 3 to 5 people.',
          },
          {
            match: 'return d.size[d.Find(x)]',
            note: 'ask the captain for the headcount',
            tone: 'pink',
            role: 'result',
            why: 'Only the captain’s headcount is kept up to date.',
          },
          {
            match: 'if _, err := fmt.Fscan(r, &n, &q); err != nil {',
            note: 'read friends and message count',
            tone: 'teal',
            role: 'guard',
            why: 'Without the first line there is nothing to do.',
          },
          {
            match: 'return',
            note: 'no input: stop',
            tone: 'teal',
            role: 'guard',
            why: 'Bad input ends quietly.',
          },
          {
            match: 'dsu := NewDSU(n)',
            note: 'five friends, five chats',
            tone: 'purple',
            role: 'setup',
            why: 'Every friend starts in their own chat.',
          },
          {
            match: 'for i := 0; i < q; i++ {',
            note: 'handle each message in order',
            tone: 'green',
            role: 'loop',
            why: 'Messages must be handled in order: a Q answers for that moment.',
          },
          {
            match: 'if _, err := fmt.Fscan(r, &op); err != nil {',
            note: 'read M or Q',
            tone: 'green',
            role: 'guard',
            why: 'Running out of input ends early.',
          },
          {
            match: 'return',
            note: 'input ended: stop',
            tone: 'green',
            role: 'guard',
            why: 'No more messages to handle.',
          },
          {
            match: 'if op == "M" {',
            note: 'M i j: merge two chats',
            tone: 'blue',
            role: 'compare',
            why: 'An M message changes the chats and prints nothing.',
          },
          {
            match: 'fmt.Fscan(r, &u, &v)',
            note: 'read the two friends',
            tone: 'blue',
            role: 'setup',
            why: 'The two friends whose chats merge.',
          },
          {
            match: 'dsu.Union(u, v)',
            note: 'merge their chats',
            tone: 'blue',
            role: 'recurse',
            why: 'Union finds both captains and joins them.',
          },
          {
            match: '} else if op == "Q" {',
            note: 'Q i: a headcount question',
            tone: 'pink',
            role: 'compare',
            why: 'A Q only reads; it never changes the chats.',
          },
          {
            match: 'fmt.Fscan(r, &u)',
            note: 'read the friend',
            tone: 'pink',
            role: 'setup',
            why: 'The friend whose chat we count.',
          },
          {
            match: 'fmt.Fprintln(w, dsu.Size(u))',
            note: 'Q i: print the headcount',
            tone: 'pink',
            role: 'result',
            why: 'Prints 3, then 5, then 5, each on its own line.',
          },
        ],
        cost: {
          time: 'each message is nearly instant → O(q · α(n))',
          space: 'one arrow and one size per friend → O(n)',
        },
      },
    },
  ],
};

export default spec;
