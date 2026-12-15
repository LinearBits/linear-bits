import type { GridFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: intervals [3,5] [1,4] [0,6] [5,7] [4,9] [8,10] [7,8]
 *   → [[1,4] [5,7] [7,8] [8,10]] (4 meetings).
 * Traced sweep (sorted by start, then end):
 *   sorted [0,6] [1,4] [3,5] [4,9] [5,7] [7,8] [8,10]; pencil [0,6]
 *   [1,4] 1 < 6 clash, 4 < 6 → swap in      [3,5] 3 < 4 clash, 5 ≥ 4 → drop
 *   [4,9] 4 ≥ 4 → ink [1,4], pencil [4,9]   [5,7] 5 < 9 clash, 7 < 9 → swap in
 *   [7,8] 7 ≥ 7 → ink [5,7], pencil [7,8]   [8,10] 8 ≥ 8 → ink [7,8], pencil [8,10]
 *   end: ink [8,10].
 * Grid: one row per meeting (sorted by start), column c is the hour from c to c + 1.
 */

const none = ['', '', '', '', '', '', '', '', '', ''];
const hours = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const labels = ['0-6', '1-4', '3-5', '4-9', '5-7', '7-8', '8-10'];
/** Columns each meeting covers, row by row: [first hour, last hour]. */
const span: [number, number][] = [
  [0, 5],
  [1, 3],
  [3, 4],
  [4, 8],
  [5, 6],
  [7, 7],
  [8, 9],
];

type Mark = NonNullable<GridFrame['marks']>[number];
const bar = (r: number, tone: Mark['tone'], style: Mark['style'] = 'fill'): Mark => ({
  r,
  c: span[r]![0],
  c2: span[r]![1],
  tone,
  style,
});

/** later = not reached yet, pencil = the candidate, kept = inked in, out = dropped, gone = just dropped. */
type Status = 'later' | 'pencil' | 'kept' | 'out' | 'gone';
const look: Record<Status, Mark['tone']> = {
  later: 'faint',
  pencil: 'orange',
  kept: 'green',
  out: 'faint',
  gone: 'red',
};
const draw = (statuses: Status[], current?: number): Mark[] => [
  ...statuses.map((s, r) => bar(r, look[s], s === 'out' || s === 'gone' ? 'cross' : 'fill')),
  ...(current === undefined
    ? []
    : [{ r: current, c: span[current]![0], tone: 'blue', style: 'ring' } as Mark]),
];

const spec: ScribbleSpec = {
  itemId: 'interval-scheduling',
  solution: {
    approachId: 'start-sweep-end-replacement',
    label: 'Start sweep with end replacement',
    file: 'variants/start-sweep-end-replacement.go',
  },
  title: 'Interval Scheduling by start, in pencil',
  kicker: 'Line the clubs up by start time, and keep one booking in pencil until it is safe',
  steps: [
    {
      id: 'story',
      label: 'One meeting room',
      title: 'Fit the most meetings in one room',
      tone: 'teal',
      body: [
        'The school has **one** meeting room. Seven clubs ask for it: 3–5, 1–4, 0–6, 5–7, 4–9, 8–10 and 7–8 o’clock.',
        'Two meetings can’t be in the room at once, but one may start the very minute another ends. Say yes to as [[pink|many clubs]] as you can.',
      ],
      note: 'Sharing an end point is fine: 5–7 and 7–8 can both go ahead.',
      scene: {
        kind: 'story',
        headline: 'Say yes to the most meetings',
        props: [
          { icon: 'door', label: 'One room', sub: 'one club at a time', tone: 'orange' },
          {
            icon: 'calendar',
            label: '7 requests',
            sub: 'start–end hours',
            tone: 'blue',
            badge: '7',
          },
          { icon: 'trophy', label: 'Most yeses', sub: 'no two overlap', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'book', tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: sort by start, and hold one booking in pencil.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Sort by end, or by start?',
      tone: 'pink',
      body: [
        'The main way lines the requests up by **end** time and says yes to each one that fits after the last yes.',
        'This way lines them up by **start** time. It keeps one meeting [[orange|in pencil]]: if a newcomer clashes with it, whichever [[green|ends sooner]] stays. If a newcomer starts after it ends, the pencilled one is inked in for good.',
      ],
      note: 'This is not plain “starts first” — that keeps 0-6 and fits only 3. Swapping in the sooner finish is what makes it work.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill the room',
        cards: [
          {
            title: 'Finishes first',
            lines: ['sort by end time', 'yes if it fits after the last', 'the main way'],
            value: 'O(n log n)',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'Start sweep',
            lines: ['sort by start time', 'pencil in one meeting', 'clash? keep the sooner end'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'clock',
            wins: true,
          },
        ],
        footer: 'Same speed, same answer. Here we follow the start sweep.',
      },
    },
    {
      id: 'sorted',
      label: 'Sort by start',
      title: 'Line the meetings up by start time',
      tone: 'blue',
      body: [
        'Sort the requests so the one that **starts earliest** comes first (ties: the earlier end first). Draw each one as a bar on a clock line.',
        'Starting early is not the same as ending early: 0-6 is first in line, but it hogs the room until 6.',
      ],
      note: 'Each box is one hour: box 3 is the hour from 3 to 4. A meeting from 1 to 4 fills boxes 1, 2 and 3.',
      scene: {
        kind: 'grid',
        headline: 'Seven bars, sorted by where they start',
        rowLabels: labels,
        colLabels: hours,
        cells: [none, none, none, none, none, none, none],
        frames: [
          {
            hint: 'Top to bottom the bars start at 0, 1, 3, 4, 5, 7, 8: sorted by start.',
            marks: span.map((_, r) => bar(r, r % 2 === 0 ? 'blue' : 'purple')),
          },
        ],
      },
    },
    {
      id: 'pencil',
      label: 'Pencil and ink',
      title: 'Clash? Keep the one that ends sooner',
      tone: 'orange',
      body: [
        'Hold the first meeting [[orange|in pencil]]. A newcomer that clashes with it can’t both stay — keep whichever ends **sooner**, because it leaves more room for everyone after.',
        'A newcomer that starts at or after the pencilled end can’t clash. Neither can anything later, since they all start even later. So the pencilled meeting is safe: [[green|ink it in]].',
      ],
      note: 'Orange = in pencil (might still be swapped). Green = inked in (safe for good).',
      scene: {
        kind: 'grid',
        headline: 'Three of the bars: 0-6, 1-4 and 4-9',
        rowLabels: ['0-6', '1-4', '4-9'],
        colLabels: hours,
        cells: [none, none, none],
        frames: [
          {
            hint: '0-6 is in pencil. Next comes 1-4, which starts while 0-6 is still on.',
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'orange', style: 'fill' },
              { r: 1, c: 1, c2: 3, tone: 'blue', style: 'fill' },
              { r: 2, c: 4, c2: 8, tone: 'faint', style: 'fill' },
            ],
            board: [{ label: 'pencil', value: '0-6', tone: 'orange' }],
          },
          {
            hint: 'They clash. 1-4 ends sooner, so it takes the pencil spot; the room is free from 4.',
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'red', style: 'cross' },
              { r: 1, c: 1, c2: 3, tone: 'orange', style: 'fill' },
              { r: 1, c: 4, c2: 9, tone: 'teal', style: 'ring' },
              { r: 2, c: 4, c2: 8, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'pencil', value: '1-4', tone: 'orange' },
              { label: 'free from', value: '4', tone: 'teal' },
            ],
            say: { text: 'clash → keep the one that ends sooner', tone: 'orange' },
          },
          {
            hint: '4-9 starts at 4, just as 1-4 ends: no clash. 1-4 is safe — ink it in.',
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'faint', style: 'cross' },
              { r: 1, c: 1, c2: 3, tone: 'green', style: 'fill' },
              { r: 2, c: 4, c2: 8, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'inked', value: '1-4', tone: 'green' },
              { label: 'pencil', value: '4-9', tone: 'orange' },
            ],
            say: { text: 'starts after the pencil ends → ink it in', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Sweep the list',
      title: 'Sweep down the list by start',
      tone: 'green',
      body: [
        'Go down the sorted bars, comparing each one with the [[orange|pencilled]] meeting. Starts at or after its end? [[green|Ink]] the pencilled one in, and pencil in the newcomer. Clashes? Keep whichever ends sooner.',
      ],
      note: 'The blue ring marks where the newcomer starts. When the list runs out, the last pencilled meeting is inked in too.',
      scene: {
        kind: 'grid',
        headline: 'Orange = in pencil, green = inked in',
        rowLabels: labels,
        colLabels: hours,
        cells: [none, none, none, none, none, none, none],
        frames: [
          {
            hint: 'Pencil in the first bar, 0-6. Nothing is inked in yet.',
            marks: draw(['pencil', 'later', 'later', 'later', 'later', 'later', 'later']),
            board: [
              { label: 'pencil', value: '0-6', tone: 'orange' },
              { label: 'kept', value: '0', tone: 'green' },
            ],
          },
          {
            hint: '1-4 starts at 1, before 0-6 ends: a clash. It ends sooner (4 < 6), so it swaps in.',
            marks: draw(['gone', 'pencil', 'later', 'later', 'later', 'later', 'later'], 1),
            board: [
              { label: 'start', value: '1 < 6: clash', tone: 'red' },
              { label: 'pencil', value: '1-4', tone: 'orange' },
              { label: 'kept', value: '0', tone: 'green' },
            ],
          },
          {
            hint: '3-5 starts at 3, before 4: a clash. It ends later (5 > 4), so 3-5 is dropped.',
            marks: draw(['out', 'pencil', 'gone', 'later', 'later', 'later', 'later'], 2),
            board: [
              { label: 'start', value: '3 < 4: clash', tone: 'red' },
              { label: 'pencil', value: '1-4', tone: 'orange' },
              { label: 'kept', value: '0', tone: 'green' },
            ],
          },
          {
            hint: '4-9 starts at 4 ≥ 4: no clash. Ink in 1-4, and pencil in 4-9.',
            marks: draw(['out', 'kept', 'out', 'pencil', 'later', 'later', 'later'], 3),
            board: [
              { label: 'start', value: '4 ≥ 4: ink', tone: 'green' },
              { label: 'pencil', value: '4-9', tone: 'orange' },
              { label: 'kept', value: '1', tone: 'green' },
            ],
          },
          {
            hint: '5-7 starts at 5, before 9: a clash. It ends sooner (7 < 9), so it swaps in.',
            marks: draw(['out', 'kept', 'out', 'gone', 'pencil', 'later', 'later'], 4),
            board: [
              { label: 'start', value: '5 < 9: clash', tone: 'red' },
              { label: 'pencil', value: '5-7', tone: 'orange' },
              { label: 'kept', value: '1', tone: 'green' },
            ],
          },
          {
            hint: '7-8 starts at 7, exactly when 5-7 ends. 7 ≥ 7: ink in 5-7, pencil in 7-8.',
            marks: draw(['out', 'kept', 'out', 'out', 'kept', 'pencil', 'later'], 5),
            board: [
              { label: 'start', value: '7 ≥ 7: ink', tone: 'green' },
              { label: 'pencil', value: '7-8', tone: 'orange' },
              { label: 'kept', value: '2', tone: 'green' },
            ],
            say: { text: 'touching ends are allowed', tone: 'green' },
          },
          {
            hint: '8-10 starts at 8 ≥ 8: ink in 7-8, pencil in 8-10.',
            marks: draw(['out', 'kept', 'out', 'out', 'kept', 'kept', 'pencil'], 6),
            board: [
              { label: 'start', value: '8 ≥ 8: ink', tone: 'green' },
              { label: 'pencil', value: '8-10', tone: 'orange' },
              { label: 'kept', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'The list is over. Nothing can clash with 8-10 any more: ink it in.',
            marks: draw(['out', 'kept', 'out', 'out', 'kept', 'kept', 'kept']),
            board: [
              { label: 'pencil', value: '—', tone: 'orange' },
              { label: 'kept', value: '4', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Four meetings, back to back',
      tone: 'pink',
      body: [
        'The room hosts [[green|1–4, 5–7, 7–8 and 8–10]]: four clubs, and no two ever share an hour — the same four the main way picks.',
        'They were inked in by start time, and since they never overlap, that is also their end order — exactly how the answer must be listed.',
      ],
      note: 'Answer: 1-4, 5-7, 7-8, 8-10. One sort, one sweep down the list.',
      scene: {
        kind: 'grid',
        headline: 'Kept: 1-4, 5-7, 7-8, 8-10',
        rowLabels: labels,
        colLabels: hours,
        cells: [none, none, none, none, none, none, none],
        frames: [
          {
            hint: 'The four green bars never overlap. Each faint one lost a clash.',
            marks: [
              bar(0, 'faint'),
              bar(1, 'green', 'done'),
              bar(2, 'faint'),
              bar(3, 'faint'),
              bar(4, 'green', 'done'),
              bar(5, 'green', 'done'),
              bar(6, 'green', 'done'),
            ],
            board: [{ label: 'answer', value: '4 meetings', tone: 'pink' }],
            say: { text: '1-4, 5-7, 7-8, 8-10 ✓', tone: 'green' },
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
        'The sort lines the bars up by start. candidate is the meeting in pencil, and chosen collects the inked-in ones. The last line inks in whatever is still pencilled.',
      ],
      note: 'A newcomer that starts exactly at the pencilled end passes the >= test: touching is allowed.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc maxNonOverlapping(intervals [][2]int) [][2]int {\n\tif len(intervals) == 0 {\n\t\treturn [][2]int{}\n\t}\n\tsort.Slice(intervals, func(left int, right int) bool {\n\t\tif intervals[left][0] == intervals[right][0] {\n\t\t\treturn intervals[left][1] < intervals[right][1]\n\t\t}\n\t\treturn intervals[left][0] < intervals[right][0]\n\t})\n\tchosen := make([][2]int, 0, len(intervals))\n\tcandidate := intervals[0]\n\tfor _, interval := range intervals[1:] {\n\t\tif interval[0] >= candidate[1] {\n\t\t\tchosen = append(chosen, candidate)\n\t\t\tcandidate = interval\n\t\t} else if interval[1] < candidate[1] {\n\t\t\tcandidate = interval\n\t\t}\n\t}\n\treturn append(chosen, candidate)\n}\n',
        notes: [
          {
            match: 'if len(intervals) == 0 {',
            note: 'no requests: no meetings',
            tone: 'teal',
            role: 'guard',
            why: 'Without this, intervals[0] below would crash.',
          },
          {
            match: 'return [][2]int{}',
            note: 'an empty schedule',
            tone: 'teal',
            role: 'result',
            why: 'An empty, non-nil list, so a caller that prints or counts the schedule sees [] rather than nil.',
          },
          {
            match: 'sort.Slice(intervals, func(left int, right int) bool {',
            note: 'line the requests up by start',
            tone: 'blue',
            role: 'sort',
            why: 'Sorting by start, not end, is what makes the pencil swap necessary.',
          },
          {
            match: 'if intervals[left][0] == intervals[right][0] {',
            note: 'same start?',
            tone: 'purple',
            role: 'compare',
            why: 'Start alone can’t order two requests that begin together, so their ends decide; without it the order would depend on the sort.',
          },
          {
            match: 'return intervals[left][1] < intervals[right][1]',
            note: 'same start: earlier end first',
            tone: 'purple',
            role: 'result',
            why: 'The earlier end leaves more room for later meetings.',
          },
          {
            match: 'return intervals[left][0] < intervals[right][0]',
            note: 'earliest start first',
            tone: 'blue',
            role: 'result',
            why: 'Sorted: [0,6] [1,4] [3,5] [4,9] [5,7] [7,8] [8,10].',
          },
          {
            match: 'chosen := make([][2]int, 0, len(intervals))',
            note: 'the inked-in meetings',
            tone: 'green',
            role: 'setup',
            why: 'Only meetings that can no longer be beaten get inked.',
          },
          {
            match: 'candidate := intervals[0]',
            note: 'pencil in the first one',
            tone: 'orange',
            role: 'setup',
            why: '0–6 starts first but may be swapped out by a meeting that ends sooner.',
          },
          {
            match: 'for _, interval := range intervals[1:] {',
            note: 'every later request, by start',
            tone: 'blue',
            role: 'loop',
            why: 'Each newcomer is compared only with the pencilled meeting.',
          },
          {
            match: 'if interval[0] >= candidate[1] {',
            note: 'starts once the pencilled one ends?',
            tone: 'green',
            role: 'compare',
            why: 'Everything later starts even later, so nothing can clash with the pencil any more: 4–9 inks 1–4.',
          },
          {
            match: 'chosen = append(chosen, candidate)',
            note: 'ink in the pencilled one',
            tone: 'green',
            role: 'push',
            why: 'Inked in start order, which for non-overlapping meetings is also end order.',
          },
          {
            match: 'candidate = interval',
            note: 'pencil in the newcomer',
            tone: 'orange',
            role: 'move',
            why: '4–9 is pencilled next, until 5–7 swaps in.',
          },
          {
            match: '} else if interval[1] < candidate[1] {',
            note: 'a clash, but it ends sooner…',
            tone: 'red',
            role: 'compare',
            why: 'Only one of two clashing meetings can stay; the sooner end leaves more room after.',
          },
          {
            match: 'candidate = interval',
            note: '…so it swaps in',
            tone: 'orange',
            role: 'move',
            why: '1–4 replaces 0–6; a clash that ends later, like 3–5, is just dropped.',
          },
          {
            match: 'return append(chosen, candidate)',
            note: 'ink in the last one too',
            tone: 'pink',
            role: 'result',
            why: '8–10 is never beaten, giving 1–4, 5–7, 7–8, 8–10: the same four as the end-sort.',
          },
        ],
        cost: {
          time: 'the sort → O(n log n); the sweep is O(n)',
          space: 'the chosen list → O(n)',
        },
      },
    },
  ],
};

export default spec;
