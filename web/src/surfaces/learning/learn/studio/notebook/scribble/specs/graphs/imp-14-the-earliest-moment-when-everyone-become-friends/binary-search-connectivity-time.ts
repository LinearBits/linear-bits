import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-14-the-earliest-moment-when-everyone-become-friends/binary-search-connectivity-timePart2';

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
    ...stepsPart2,
  ],
};

export default spec;
