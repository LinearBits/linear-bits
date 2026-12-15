import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): n = 6,
 * logs [[8,1,5],[1,0,1],[12,5,4],[5,2,3],[14,0,2],[3,3,4],[6,2,4]] → 12.
 * Sorted copy: t1 0-1, t3 3-4, t5 2-3, t6 2-4, t8 1-5, t12 5-4, t14 0-2 (index 0..6).
 * Chats after each prefix: 5 4 3 3 2 1 1 → linked? no no no no no yes yes.
 * Traced (instrumented Go run), every check rebuilt from scratch:
 *   connectedBy(6) [t14]: 1 chat  → yes, so an answer exists
 *   left 0, right 6, middle 3 [t6]:  3 chats → no  → left = 4
 *   left 4, right 6, middle 5 [t12]: 1 chat  → yes → right = 5
 *   left 4, right 5, middle 4 [t8]:  2 chats → no  → left = 5
 *   left = right = 5 → return ordered[5][0] = 12.
 * Logs read: 7 + 4 + 6 + 5 = 22; the reference one-pass replay reads 6 (t1..t12).
 */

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
    { from: '0', to: '1', weight: 1, hidden: true },
    { from: '3', to: '4', weight: 3, hidden: true },
    { from: '2', to: '3', weight: 5, hidden: true },
    { from: '2', to: '4', weight: 6, hidden: true },
    { from: '1', to: '5', weight: 8, hidden: true },
    { from: '5', to: '4', weight: 12, hidden: true },
    { from: '0', to: '2', weight: 14, hidden: true },
  ],
};

const sortedTimes = [1, 3, 5, 6, 8, 12, 14];
const sortedPairs = ['0-1', '3-4', '2-3', '2-4', '1-5', '5-4', '0-2'];

const allBlue = {
  '0': 'blue',
  '1': 'blue',
  '5': 'blue',
  '2': 'blue',
  '3': 'blue',
  '4': 'blue',
} as const;

const spec: ScribbleSpec = {
  itemId: 'imp-14-the-earliest-moment-when-everyone-become-friends',
  solution: {
    approachId: 'binary-search-connectivity-time',
    label: 'Binary-search connectivity time',
    file: 'variants/binary-search-connectivity-time.go',
  },
  title: 'Earliest Moment by binary search',
  kicker: 'Guess a moment, rebuild the class chats from scratch, and halve the guesses',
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
        footer: 'This time: guess a time, check it, and halve the guesses.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Replay once, or search for the time?',
      tone: 'pink',
      body: [
        'The main way sorts the logs, replays them once while merging [[blue|group chats]], and stops the moment one chat is left.',
        'This way asks a yes/no question — [[green|“is everyone linked after log number i?”]] — and binary-searches for the first yes. Each check rebuilds the chats from scratch, so it does **more** work, about log L replays instead of one.',
      ],
      note: 'It is a handy pattern (binary search on the answer), not a speed-up here.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the moment',
        cards: [
          {
            title: 'One replay',
            lines: ['sort, then merge chats', 'stop when 1 chat is left', 'the main way'],
            value: 'O(L log L)',
            tone: 'blue',
            icon: 'phone',
          },
          {
            title: 'Binary search',
            lines: ['guess a log', 'rebuild chats from scratch', 'halve the guesses'],
            value: 'log L checks',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the binary search.',
      },
    },
    {
      id: 'sort',
      label: 'Sort the logs',
      title: 'Put the logs in time order',
      tone: 'blue',
      body: [
        'Both ways start the same: our 7 logs are jumbled, so the code makes a [[blue|sorted copy]], oldest first.',
        'Now “after log number 3” means “by time 6”: index 3 of the sorted copy.',
      ],
      note: 'The code sorts a copy, so the logs it was given stay in their old order.',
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
            hint: 'The sorted copy: times 1, 3, 5, 6, 8, 12, 14, at indexes 0 to 6.',
            values: [sortedTimes, sortedPairs],
            fresh: true,
            marks: [{ from: 0, to: 6, tone: 'blue', style: 'fill' }],
          },
        ],
      },
    },
    {
      id: 'switch',
      label: 'Once linked…',
      title: 'Once linked, always linked',
      tone: 'orange',
      body: [
        'Imagine replaying the logs up to each index and counting chats. More logs can only **merge** chats, never split them, so the count only goes down.',
        'So the answers run [[red|no, no, no…]] then [[green|yes, yes]] — they switch exactly once. Finding that switch is a job for binary search.',
      ],
      note: 'The code never fills in this whole table. It checks just a few columns.',
      scene: {
        kind: 'array',
        headline: 'Chats left after each log',
        rows: [
          { label: 'time', values: sortedTimes },
          { label: 'chats', values: [5, 4, 3, 3, 2, 1, 1] },
          { label: 'all one?', values: ['no', 'no', 'no', 'no', 'no', 'yes', 'yes'] },
        ],
        frames: [
          {
            hint: 'Replaying up to each log: 5, 4, 3, 3, 2, 1, 1 chats. It never goes back up.',
            marks: [{ row: 1, from: 0, to: 6, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'Five no’s, then yes from index 5 on. The first yes is the answer’s log.',
            marks: [
              { row: 2, from: 0, to: 4, tone: 'red', style: 'fill' },
              { row: 2, from: 5, to: 6, tone: 'green', style: 'fill' },
            ],
            pointers: [{ row: 2, at: 5, label: 'first', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'search',
      label: 'Halve the guesses',
      title: 'Binary search for the first yes',
      tone: 'green',
      body: [
        'Each check replays logs 0 to middle on a [[purple|fresh]] set of chats. A yes means the answer is at middle or earlier, so right = middle. A no means it is later, so left = middle + 1.',
        'First, one check of all 7 logs makes sure a yes exists at all.',
      ],
      note: 'The bottom row fills in only where the code actually checked.',
      scene: {
        kind: 'array',
        headline: 'Checks on the sorted logs',
        rows: [
          { label: 'time', values: sortedTimes },
          { label: 'pair', values: sortedPairs },
          { label: 'all one?', values: ['', '', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Nothing checked yet. The answer is one of these 7 times — or −1.',
            marks: [{ row: 0, from: 0, to: 6, tone: 'blue', style: 'bracket' }],
          },
          {
            hint: 'Check all 7 logs (up to index 6) from scratch: 1 chat → yes. An answer exists.',
            values: [sortedTimes, sortedPairs, ['', '', '', '', '', '', 'yes']],
            fresh: true,
            marks: [
              { row: 0, from: 0, to: 6, tone: 'purple', style: 'bracket' },
              { row: 2, from: 6, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'check', value: 'up to t14', tone: 'purple' },
              { label: 'chats', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'left 0, right 6 → middle 3 (t6). Replay logs 0–3: 3 chats → no. left = 4.',
            values: [sortedTimes, sortedPairs, ['', '', '', 'no', '', '', 'yes']],
            fresh: true,
            pointers: [
              { row: 2, at: 0, label: 'left', tone: 'blue' },
              { row: 2, at: 3, label: 'mid', tone: 'purple' },
              { row: 2, at: 6, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 3, tone: 'purple', style: 'bracket' },
              { row: 2, from: 3, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'check', value: 'up to t6', tone: 'purple' },
              { label: 'chats', value: '3', tone: 'red' },
              { label: 'so', value: 'left = 4', tone: 'blue' },
            ],
          },
          {
            hint: 'left 4, right 6 → middle 5 (t12). Replay logs 0–5: 1 chat → yes. right = 5.',
            values: [sortedTimes, sortedPairs, ['', '', '', 'no', '', 'yes', 'yes']],
            fresh: true,
            pointers: [
              { row: 2, at: 4, label: 'left', tone: 'blue' },
              { row: 2, at: 5, label: 'mid', tone: 'purple' },
              { row: 2, at: 6, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 5, tone: 'purple', style: 'bracket' },
              { row: 2, from: 5, tone: 'green', style: 'fill' },
              { row: 2, from: 0, to: 3, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'check', value: 'up to t12', tone: 'purple' },
              { label: 'chats', value: '1', tone: 'green' },
              { label: 'so', value: 'right = 5', tone: 'orange' },
            ],
          },
          {
            hint: 'left 4, right 5 → middle 4 (t8). Replay logs 0–4: 2 chats → no. left = 5.',
            values: [sortedTimes, sortedPairs, ['', '', '', 'no', 'no', 'yes', 'yes']],
            fresh: true,
            pointers: [
              { row: 2, at: 4, label: 'left', tone: 'blue' },
              { row: 2, at: 4, label: 'mid', tone: 'purple' },
              { row: 2, at: 5, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'purple', style: 'bracket' },
              { row: 2, from: 4, tone: 'red', style: 'fill' },
              { row: 2, from: 0, to: 3, tone: 'faint', style: 'cross' },
              { row: 2, from: 6, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'check', value: 'up to t8', tone: 'purple' },
              { label: 'chats', value: '2', tone: 'red' },
              { label: 'so', value: 'left = 5', tone: 'blue' },
            ],
          },
          {
            hint: 'left = right = 5: the first yes. Return the time of log 5: 12.',
            pointers: [
              { row: 2, at: 5, label: 'left', tone: 'blue' },
              { row: 2, at: 5, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 5, tone: 'pink', style: 'ring' },
              { row: 2, from: 5, tone: 'green', style: 'fill' },
              { row: 2, from: 0, to: 4, tone: 'faint', style: 'cross' },
              { row: 2, from: 6, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'return', value: '12', tone: 'pink' }],
            say: { text: 'Four checks, one answer: time 12', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'checks',
      label: 'Each check',
      title: 'Every check starts from scratch',
      tone: 'purple',
      body: [
        'Here is what each check builds, in the order the code runs them. Only the logs it replays are drawn; colours are the chats, and ★ marks a leader with its chat size.',
        'Nothing carries over: each check makes new parent and size lists for all six students.',
      ],
      note: 'Faint dashed lines are logs between two people already in the same chat: skipped.',
      scene: {
        ...school,
        headline: 'Only the replayed logs are drawn',
        frames: [
          {
            hint: 'Check 1, all 7 logs: everyone ends in one chat. (t6 and t14 change nothing.)',
            tones: allBlue,
            tags: { '0': '★6' },
            edges: [
              { from: '0', to: '1', tone: 'blue' },
              { from: '3', to: '4', tone: 'blue' },
              { from: '2', to: '3', tone: 'blue' },
              { from: '2', to: '4', tone: 'faint', style: 'dashed' },
              { from: '1', to: '5', tone: 'blue' },
              { from: '5', to: '4', tone: 'blue' },
              { from: '0', to: '2', tone: 'faint', style: 'dashed' },
            ],
            board: [
              { label: 'check', value: 'up to t14', tone: 'purple' },
              { label: 'chats', value: '1', tone: 'green' },
              { label: 'linked?', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'Check 2, logs up to t6: chats {0, 1}, {2, 3, 4} and {5} alone. Three chats.',
            tones: { '0': 'blue', '1': 'blue', '2': 'orange', '3': 'orange', '4': 'orange' },
            tags: { '0': '★2', '3': '★3' },
            edges: [
              { from: '0', to: '1', tone: 'blue' },
              { from: '3', to: '4', tone: 'orange' },
              { from: '2', to: '3', tone: 'orange' },
              { from: '2', to: '4', tone: 'faint', style: 'dashed' },
            ],
            board: [
              { label: 'check', value: 'up to t6', tone: 'purple' },
              { label: 'chats', value: '3', tone: 'red' },
              { label: 'linked?', value: 'no', tone: 'red' },
            ],
          },
          {
            hint: 'Check 3, logs up to t12: t8 brings in 5, and t12 joins the two big chats. One chat.',
            tones: allBlue,
            tags: { '0': '★6' },
            edges: [
              { from: '0', to: '1', tone: 'blue' },
              { from: '3', to: '4', tone: 'blue' },
              { from: '2', to: '3', tone: 'blue' },
              { from: '2', to: '4', tone: 'faint', style: 'dashed' },
              { from: '1', to: '5', tone: 'blue' },
              { from: '5', to: '4', tone: 'pink' },
            ],
            board: [
              { label: 'check', value: 'up to t12', tone: 'purple' },
              { label: 'chats', value: '1', tone: 'green' },
              { label: 'linked?', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'Check 4, logs up to t8: {0, 1, 5} and {2, 3, 4}. Two chats — so t8 is too early.',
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
              { from: '0', to: '1', tone: 'blue' },
              { from: '3', to: '4', tone: 'orange' },
              { from: '2', to: '3', tone: 'orange' },
              { from: '2', to: '4', tone: 'faint', style: 'dashed' },
              { from: '1', to: '5', tone: 'blue' },
            ],
            board: [
              { label: 'check', value: 'up to t8', tone: 'purple' },
              { label: 'chats', value: '2', tone: 'red' },
              { label: 'linked?', value: 'no', tone: 'red' },
            ],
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
        'Up to t8: two chats. Up to t12: one chat. So the earliest moment is [[pink|time 12]] — the log where students 5 and 4 became friends.',
      ],
      note: 'Answer: 12, the same as the one-pass replay. If even all logs left 2+ chats, the answer would be −1.',
      scene: {
        ...school,
        headline: 'Everyone in one chat at time 12',
        frames: [
          {
            hint: 'The t12 log (5 – 4) joins the last two chats. The faint t6 and t14 logs change nothing.',
            tones: allBlue,
            tags: { '0': '★6' },
            edges: [
              { from: '0', to: '1', tone: 'blue' },
              { from: '3', to: '4', tone: 'blue' },
              { from: '2', to: '3', tone: 'blue' },
              { from: '2', to: '4', tone: 'faint', style: 'dashed' },
              { from: '1', to: '5', tone: 'blue' },
              { from: '5', to: '4', tone: 'pink', style: 'bold' },
              { from: '0', to: '2', tone: 'faint', style: 'dashed' },
            ],
            board: [{ label: 'answer', value: '12', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Logs read',
      title: 'More replays than the main way',
      tone: 'red',
      body: [
        'The four checks read 7 + 4 + 6 + 5 = [[red|22 logs]]. The main way reads logs t1 to t12 once and stops: [[blue|6 logs]].',
        'With L logs and N people: sorting costs L log L, then about log L checks of L logs and N people each.',
      ],
      note: 'α(N) is the tiny union-find factor — under 5 for any class that fits on Earth.',
      scene: {
        kind: 'cards',
        headline: 'Logs read on our class',
        cards: [
          {
            title: 'One replay',
            lines: ['t1 … t12, then stop', 'the main way'],
            value: '6',
            tone: 'blue',
            icon: 'phone',
          },
          {
            title: 'Binary search',
            lines: ['4 fresh checks', '7 + 4 + 6 + 5'],
            value: '22',
            tone: 'orange',
            icon: 'magnifier',
          },
        ],
        footer: 'Honest score: here the binary search does more work.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'connectedBy is one check: fresh parent and size lists, replay logs 0 to last, then ask whether one chat is left. The loop at the bottom is the binary search.',
      ],
      note: 'Each check is a full union-find rebuild; the search needs about log L of them.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc earliestAcq(logs [][]int, n int) int {\n\tordered := append([][]int(nil), logs...)\n\tsort.Slice(ordered, func(left, right int) bool {\n\t\treturn ordered[left][0] < ordered[right][0]\n\t})\n\tif len(ordered) == 0 {\n\t\treturn -1\n\t}\n\tconnectedBy := func(last int) bool {\n\t\tparent := make([]int, n)\n\t\tsize := make([]int, n)\n\t\tfor index := range parent {\n\t\t\tparent[index] = index\n\t\t\tsize[index] = 1\n\t\t}\n\t\tgroups := n\n\t\tvar find func(int) int\n\t\tfind = func(member int) int {\n\t\t\tif parent[member] != member {\n\t\t\t\tparent[member] = find(parent[member])\n\t\t\t}\n\t\t\treturn parent[member]\n\t\t}\n\t\tfor index := 0; index <= last; index++ {\n\t\t\tleft, right := find(ordered[index][1]), find(ordered[index][2])\n\t\t\tif left == right {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tif size[left] < size[right] {\n\t\t\t\tleft, right = right, left\n\t\t\t}\n\t\t\tparent[right] = left\n\t\t\tsize[left] += size[right]\n\t\t\tgroups--\n\t\t}\n\t\treturn groups == 1\n\t}\n\tif !connectedBy(len(ordered) - 1) {\n\t\treturn -1\n\t}\n\tleft, right := 0, len(ordered)-1\n\tfor left < right {\n\t\tmiddle := left + (right-left)/2\n\t\tif connectedBy(middle) {\n\t\t\tright = middle\n\t\t} else {\n\t\t\tleft = middle + 1\n\t\t}\n\t}\n\treturn ordered[left][0]\n}',
        notes: [
          {
            match: 'ordered := append([][]int(nil), logs...)',
            note: 'a copy of the logs…',
            tone: 'blue',
            role: 'setup',
            why: 'A copy, so sorting doesn’t reorder the caller’s list.',
          },
          {
            match: 'sort.Slice(ordered, func(left, right int) bool {',
            note: '…sorted by time',
            tone: 'blue',
            role: 'sort',
            why: 'Both ways sort first, so “after log i” means “by the time of log i”.',
          },
          {
            match: 'return ordered[left][0] < ordered[right][0]',
            note: 'earlier time goes first',
            tone: 'blue',
            role: 'compare',
            why: 'Index 0 of a log is its time: t1 comes before t3.',
          },
          {
            match: 'if len(ordered) == 0 {',
            note: 'no logs at all?',
            tone: 'red',
            role: 'guard',
            why: 'With no friendships nobody links up; this also keeps the search range valid.',
          },
          {
            match: 'return -1',
            note: 'no logs: nobody ever links',
            tone: 'red',
            role: 'result',
            why: '−1 is the problem’s answer for “never”.',
          },
          {
            match: 'connectedBy := func(last int) bool {',
            note: 'one check: one chat after logs 0..last?',
            tone: 'purple',
            role: 'setup',
            why: 'The yes/no question the binary search asks; each call starts from scratch.',
          },
          {
            match: 'parent := make([]int, n)',
            note: 'fresh leader arrows',
            tone: 'purple',
            role: 'setup',
            why: 'New lists every check: nothing carries over between checks.',
          },
          {
            match: 'size := make([]int, n)',
            note: 'fresh chat sizes',
            tone: 'purple',
            role: 'setup',
            why: 'Sizes let the smaller chat join the bigger one.',
          },
          {
            match: 'for index := range parent {',
            note: 'every student',
            tone: 'purple',
            role: 'loop',
            why: 'Reset all six before replaying.',
          },
          {
            match: 'parent[index] = index',
            note: 'fresh start: everyone alone',
            tone: 'purple',
            role: 'store',
            why: 'Each student leads a chat of one.',
          },
          {
            match: 'size[index] = 1',
            note: 'a chat of one',
            tone: 'purple',
            role: 'store',
            why: 'Grows as chats merge.',
          },
          {
            match: 'groups := n',
            note: '6 chats to begin with',
            tone: 'green',
            role: 'setup',
            why: 'Each merge takes one off; one chat left means everyone is linked.',
          },
          {
            match: 'var find func(int) int',
            note: 'find a student’s leader',
            tone: 'purple',
            role: 'setup',
            why: 'Declared first so it can call itself.',
          },
          {
            match: 'find = func(member int) int {',
            note: 'climb to the chat leader',
            tone: 'purple',
            role: 'setup',
            why: 'Two students share a chat exactly when they share a leader.',
          },
          {
            match: 'if parent[member] != member {',
            note: 'not the leader yet?',
            tone: 'purple',
            role: 'compare',
            why: 'Only a leader points at itself.',
          },
          {
            match: 'parent[member] = find(parent[member])',
            note: 'climb to the leader, flatten the path',
            tone: 'purple',
            role: 'recurse',
            why: 'Pointing straight at the leader makes the next find faster.',
          },
          {
            match: 'return parent[member]',
            note: 'the leader',
            tone: 'purple',
            role: 'result',
            why: 'Same answer for everyone in the chat.',
          },
          {
            match: 'for index := 0; index <= last; index++ {',
            note: 'replay logs 0 to last',
            tone: 'green',
            role: 'loop',
            why: 'The check for middle 3 replays t1, t3, t5, t6: four logs, from scratch.',
          },
          {
            match: 'left, right := find(ordered[index][1]), find(ordered[index][2])',
            note: 'the two students’ chats',
            tone: 'purple',
            role: 'lookup',
            why: 'Positions 1 and 2 of a log are the two new friends.',
          },
          {
            match: 'if left == right {',
            note: 'same chat already: skip',
            tone: 'orange',
            role: 'compare',
            why: 'At t6, students 2 and 4 are already linked through 3.',
          },
          {
            match: 'continue',
            note: 'nothing to merge',
            tone: 'orange',
            role: 'guard',
            why: 'The chat count stays the same.',
          },
          {
            match: 'if size[left] < size[right] {',
            note: 'make left the bigger chat',
            tone: 'orange',
            role: 'compare',
            why: 'Hanging the smaller chat under the bigger keeps leader climbs short.',
          },
          {
            match: 'left, right = right, left',
            note: 'swap so left is bigger',
            tone: 'orange',
            role: 'move',
            why: 'Then one line does the join.',
          },
          {
            match: 'parent[right] = left',
            note: 'smaller chat joins the bigger',
            tone: 'purple',
            role: 'move',
            why: 'The smaller chat’s leader now points at the bigger leader.',
          },
          {
            match: 'size[left] += size[right]',
            note: 'the bigger chat grows',
            tone: 'purple',
            role: 'update',
            why: 'Its size now counts both chats.',
          },
          {
            match: 'groups--',
            note: 'one chat fewer',
            tone: 'green',
            role: 'update',
            why: 'Up to t12 this reaches 1.',
          },
          {
            match: 'return groups == 1',
            note: 'yes if only one chat is left',
            tone: 'green',
            role: 'result',
            why: 't8 leaves 2 chats (no); t12 leaves 1 (yes).',
          },
          {
            match: 'if !connectedBy(len(ordered) - 1) {',
            note: 'all logs and still apart?',
            tone: 'red',
            role: 'guard',
            why: 'If even every log leaves two chats, no time works, so there is nothing to search for.',
          },
          {
            match: 'return -1',
            note: 'then it never happens: −1',
            tone: 'red',
            role: 'result',
            why: 'Here all 7 logs give one chat, so the search goes ahead.',
          },
          {
            match: 'left, right := 0, len(ordered)-1',
            note: 'search indexes 0 to 6',
            tone: 'blue',
            role: 'setup',
            why: 'The first yes lies somewhere in here, and index 6 is known to be yes.',
          },
          {
            match: 'for left < right {',
            note: 'until one index is left',
            tone: 'blue',
            role: 'loop',
            why: 'Each check halves the range: 3 checks for 7 logs.',
          },
          {
            match: 'middle := left + (right-left)/2',
            note: 'check the middle log',
            tone: 'purple',
            role: 'setup',
            why: 'First middle is 3 (t6).',
          },
          {
            match: 'if connectedBy(middle) {',
            note: 'everyone linked by this log?',
            tone: 'green',
            role: 'recurse',
            why: 'Once linked, always linked, so yes/no switches exactly once and halving is safe.',
          },
          {
            match: 'right = middle',
            note: 'yes: answer here or earlier',
            tone: 'orange',
            role: 'move',
            why: 'Middle 5 (t12) says yes, so right = 5.',
          },
          {
            match: 'left = middle + 1',
            note: 'no: answer is later',
            tone: 'blue',
            role: 'move',
            why: 'Middle 3 (t6) and 4 (t8) say no.',
          },
          {
            match: 'return ordered[left][0]',
            note: 'first yes: return its time',
            tone: 'pink',
            role: 'result',
            why: 'Index 5 is t12. It took 22 log reads, against 6 for the one-pass replay.',
          },
        ],
        cost: {
          time: 'sort, then ~log L replays → O(L log L + (L+N)·log L·α(N))',
          space: 'sorted copy + fresh parent/size lists → O(L + N)',
        },
      },
    },
  ],
};

export default spec;
