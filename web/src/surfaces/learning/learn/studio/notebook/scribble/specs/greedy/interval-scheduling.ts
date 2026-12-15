import type { GridFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: intervals [3,5] [1,4] [0,6] [5,7] [4,9] [8,10] [7,8]
 *   → [[1,4] [5,7] [7,8] [8,10]] (4 meetings; brute force over all 128 sets agrees).
 * Trace from the catalog solution (sorted by end, then start):
 *   sorted [1,4] [3,5] [0,6] [5,7] [7,8] [4,9] [8,10]; lastEnd starts at 1
 *   [1,4] 1 ≥ 1 keep → 4    [3,5] 3 < 4 skip    [0,6] 0 < 4 skip
 *   [5,7] 5 ≥ 4 keep → 7    [7,8] 7 ≥ 7 keep → 8    [4,9] 4 < 8 skip
 *   [8,10] 8 ≥ 8 keep → 10
 * Other greedy rules on the same list: earliest start keeps [0,6] [7,8] [8,10] (3).
 * Grid: one row per meeting (sorted), column c is the hour from c to c + 1.
 */

const none = ['', '', '', '', '', '', '', '', '', ''];
const cells = [none, none, none, none, none, none, none];
const labels = ['1-4', '3-5', '0-6', '5-7', '7-8', '4-9', '8-10'];
/** Columns each meeting covers, row by row: [first hour, last hour]. */
const span: [number, number][] = [
  [1, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [7, 7],
  [4, 8],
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

const KEPT = [0, 3, 4, 6];

/** Every row but the current one: kept rows green, refused rows crossed faint, later rows faint. */
const state = (current: number): Mark[] =>
  span.flatMap((_, r) => {
    if (r === current) return [];
    if (r > current) return [bar(r, 'faint')];
    return [KEPT.includes(r) ? bar(r, 'green') : bar(r, 'faint', 'cross')];
  });

const spec: ScribbleSpec = {
  itemId: 'interval-scheduling',
  title: 'How Interval Scheduling works',
  kicker: 'One meeting room, seven requests, and a rule: whoever finishes first',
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
        footer: 'Requests: 3-5, 1-4, 0-6, 5-7, 4-9, 8-10, 7-8',
      },
    },
    {
      id: 'every-plan',
      label: 'Try every plan?',
      title: 'Checking every plan explodes',
      tone: 'pink',
      body: [
        'The sure way: for each club, say yes or no, and test every mix for clashes. Each new club **doubles** the number of mixes.',
        'Seven clubs already make 128 mixes. Fifty clubs would make about a million billion.',
      ],
      note: 'Brute force on our seven requests does find the best: 4 meetings. We want that answer without 128 checks.',
      scene: {
        kind: 'growth',
        headline: 'Every yes/no mix of the requests',
        icon: 'calendar',
        mood: 'dizzy',
        rows: [
          { left: '3 clubs', right: '8 mixes' },
          { left: '7 clubs', right: '128 mixes' },
          { left: '20 clubs', right: '~1 million mixes' },
          { left: '50 clubs', right: '~10^15 mixes' },
        ],
        footer: 'Too many plans. We need a rule.',
      },
    },
    {
      id: 'which-rule',
      label: 'Pick a rule',
      title: 'Which meeting should go first?',
      tone: 'orange',
      body: [
        'A greedy rule picks one meeting, then the next one that still fits, and never looks back. But which rule?',
        '[[red|Starts first]] grabs 0–6, which blocks the room for six hours. [[green|Finishes first]] grabs 1–4 and frees the room early for the rest.',
      ],
      note: 'Finishing first is never a worse choice: swap it into any best plan and that plan still works.',
      scene: {
        kind: 'cards',
        headline: 'Two greedy rules on our 7 requests',
        cards: [
          {
            title: 'Starts first',
            lines: ['0-6 goes first', 'then 7-8, then 8-10', 'the 0-6 hogs the room'],
            value: '3 kept',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'Finishes first',
            lines: ['1-4 goes first', 'then 5-7, 7-8, 8-10', 'room is free early'],
            value: '4 kept',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'sorted',
      label: 'Sort by end',
      title: 'Line the meetings up by end time',
      tone: 'blue',
      body: [
        'Sort the requests so the one that **ends earliest** comes first (ties: the earlier start first). Draw each one as a bar on a clock line.',
        'Then walk down the list with one number: [[orange|lastEnd]], the hour the room becomes free.',
      ],
      note: 'Each box is one hour: box 3 is the hour from 3 to 4. A meeting from 1 to 4 fills boxes 1, 2 and 3.',
      scene: {
        kind: 'grid',
        headline: 'Seven bars, sorted by where they end',
        rowLabels: labels,
        colLabels: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
        cells,
        frames: [
          {
            hint: 'Top to bottom the bars end at 4, 5, 6, 7, 8, 9, 10: sorted by end.',
            marks: span.map((_, r) => bar(r, r % 2 === 0 ? 'blue' : 'purple')),
          },
          {
            hint: '1-4 ends first. Taking it leaves every hour from 4 on still free.',
            marks: [
              bar(0, 'green'),
              ...span.slice(1).map((_, i) => bar(i + 1, 'faint')),
              { r: 0, c: 4, c2: 9, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'free from', value: '4', tone: 'orange' }],
            say: { text: 'end early → most room left for the others', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the list',
      title: 'Keep it if it starts after lastEnd',
      tone: 'green',
      body: [
        'Go down the sorted bars. If a meeting [[green|starts at or after lastEnd]], say yes and move lastEnd to its end. If it starts earlier, it clashes: [[red|say no]].',
      ],
      note: 'lastEnd begins at the first meeting’s own start, so the first meeting always fits, even with negative hours.',
      scene: {
        kind: 'grid',
        headline: 'Yes if start ≥ lastEnd',
        rowLabels: labels,
        colLabels: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
        cells,
        frames: [
          {
            hint: 'Start: lastEnd = 1, the start of the first sorted meeting. Nothing kept yet.',
            marks: span.map((_, r) => bar(r, 'faint')),
            board: [
              { label: 'lastEnd', value: '1', tone: 'orange' },
              { label: 'kept', value: '0', tone: 'green' },
            ],
          },
          {
            hint: '1-4 starts at 1 ≥ 1: yes! lastEnd moves to 4.',
            marks: [...state(0), bar(0, 'green'), { r: 0, c: 1, tone: 'green', style: 'ring' }],
            board: [
              { label: 'start', value: '1 ≥ 1', tone: 'green' },
              { label: 'lastEnd', value: '4', tone: 'orange' },
              { label: 'kept', value: '1', tone: 'green' },
            ],
          },
          {
            hint: '3-5 starts at 3, before lastEnd 4. It would clash with 1-4: no.',
            marks: [...state(1), bar(1, 'red', 'cross')],
            board: [
              { label: 'start', value: '3 < 4', tone: 'red' },
              { label: 'lastEnd', value: '4', tone: 'orange' },
              { label: 'kept', value: '1', tone: 'green' },
            ],
          },
          {
            hint: '0-6 starts at 0, before 4: no.',
            marks: [...state(2), bar(2, 'red', 'cross')],
            board: [
              { label: 'start', value: '0 < 4', tone: 'red' },
              { label: 'lastEnd', value: '4', tone: 'orange' },
              { label: 'kept', value: '1', tone: 'green' },
            ],
          },
          {
            hint: '5-7 starts at 5 ≥ 4: yes! lastEnd moves to 7.',
            marks: [...state(3), bar(3, 'green'), { r: 3, c: 5, tone: 'green', style: 'ring' }],
            board: [
              { label: 'start', value: '5 ≥ 4', tone: 'green' },
              { label: 'lastEnd', value: '7', tone: 'orange' },
              { label: 'kept', value: '2', tone: 'green' },
            ],
          },
          {
            hint: '7-8 starts at 7, exactly when 5-7 ends. 7 ≥ 7: yes! lastEnd = 8.',
            marks: [...state(4), bar(4, 'green'), { r: 4, c: 7, tone: 'green', style: 'ring' }],
            board: [
              { label: 'start', value: '7 ≥ 7', tone: 'green' },
              { label: 'lastEnd', value: '8', tone: 'orange' },
              { label: 'kept', value: '3', tone: 'green' },
            ],
            say: { text: 'touching ends are allowed', tone: 'green' },
          },
          {
            hint: '4-9 starts at 4, long before 8: no.',
            marks: [...state(5), bar(5, 'red', 'cross')],
            board: [
              { label: 'start', value: '4 < 8', tone: 'red' },
              { label: 'lastEnd', value: '8', tone: 'orange' },
              { label: 'kept', value: '3', tone: 'green' },
            ],
          },
          {
            hint: '8-10 starts at 8 ≥ 8: yes! lastEnd = 10. The list is done.',
            marks: [...state(6), bar(6, 'green'), { r: 6, c: 8, tone: 'green', style: 'ring' }],
            board: [
              { label: 'start', value: '8 ≥ 8', tone: 'green' },
              { label: 'lastEnd', value: '10', tone: 'orange' },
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
        'The room hosts [[green|1–4, 5–7, 7–8 and 8–10]]: four clubs, and no two ever share an hour.',
        'They come out already in end order, which is exactly how the answer must be listed.',
      ],
      note: 'Answer: 1-4, 5-7, 7-8, 8-10. One sort, one walk down the list.',
      scene: {
        kind: 'grid',
        headline: 'Kept: 1-4, 5-7, 7-8, 8-10',
        rowLabels: labels,
        colLabels: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
        cells,
        frames: [
          {
            hint: 'The four green bars never overlap. The three faint ones each clashed.',
            marks: [
              bar(0, 'green', 'done'),
              bar(1, 'faint'),
              bar(2, 'faint'),
              bar(3, 'green', 'done'),
              bar(4, 'green', 'done'),
              bar(5, 'faint'),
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
        'The sort lines the bars up by end. lastEnd is the hour the room is free, and chosen collects the green bars.',
      ],
      note: 'A meeting that starts exactly at lastEnd passes the >= test: touching is allowed.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc maxNonOverlapping(intervals [][2]int) [][2]int {\n\tsort.Slice(intervals, func(i, j int) bool {\n\t\tif intervals[i][1] != intervals[j][1] {\n\t\t\treturn intervals[i][1] < intervals[j][1]\n\t\t}\n\t\treturn intervals[i][0] < intervals[j][0]\n\t})\n\n\tchosen := make([][2]int, 0, len(intervals))\n\tlastEnd := 0\n\tif len(intervals) > 0 {\n\t\tlastEnd = intervals[0][0]\n\t}\n\n\tfor _, iv := range intervals {\n\t\tif iv[0] >= lastEnd {\n\t\t\tchosen = append(chosen, iv)\n\t\t\tlastEnd = iv[1]\n\t\t}\n\t}\n\treturn chosen\n}\n',
        notes: [
          {
            match: 'sort.Slice(intervals, func(i, j int) bool {',
            note: 'line the bars up',
            tone: 'blue',
            role: 'sort',
            why: 'Greedy only works if the walk meets meetings in end order; unsorted, 0–6 could grab the room first.',
          },
          {
            match: 'if intervals[i][1] != intervals[j][1] {',
            note: 'different end hours?',
            tone: 'blue',
            role: 'compare',
            why: 'End time is the main key; only when two meetings end at the same hour does the tie rule matter.',
          },
          {
            match: 'return intervals[i][1] < intervals[j][1]',
            note: 'earliest end first',
            tone: 'blue',
            role: 'result',
            why: 'The meeting that frees the room soonest leaves the most hours for everyone else, so it goes first.',
          },
          {
            match: 'return intervals[i][0] < intervals[j][0]',
            note: 'same end: earlier start first',
            tone: 'blue',
            role: 'result',
            why: 'A fixed tie rule makes the sorted order, and so the answer, the same on every run.',
          },
          {
            match: 'chosen := make([][2]int, 0, len(intervals))',
            note: 'the green bars',
            tone: 'green',
            role: 'setup',
            why: 'Room for every meeting up front, since at most all of them can be chosen.',
          },
          {
            match: 'lastEnd := 0',
            note: 'a default, kept only if there are no meetings',
            tone: 'orange',
            role: 'setup',
            why: 'lastEnd is the one number the walk carries: the hour the room becomes free.',
          },
          {
            match: 'if len(intervals) > 0 {',
            note: 'any meetings at all?',
            tone: 'orange',
            role: 'guard',
            why: 'Reading intervals[0] of an empty list would crash, so only peek when there is a first meeting.',
          },
          {
            match: 'lastEnd = intervals[0][0]',
            note: 'start at the first start: it always fits',
            tone: 'orange',
            role: 'setup',
            why: 'Starting at 1, the first sorted meeting’s start, guarantees [1,4] passes the test and is kept.',
          },
          {
            match: 'for _, iv := range intervals {',
            note: 'walk down the sorted bars',
            tone: 'green',
            role: 'loop',
            why: 'One pass in end order is enough: each meeting is decided once and never looked at again.',
          },
          {
            match: 'if iv[0] >= lastEnd {',
            note: 'starts once the room is free?',
            tone: 'green',
            role: 'compare',
            why: 'Starting at or after lastEnd means no clash; >= lets [7,8] follow [5,7] the very minute it ends.',
          },
          {
            match: 'chosen = append(chosen, iv)',
            note: 'say yes: paint it green',
            tone: 'green',
            role: 'push',
            why: 'This meeting fits and ends as early as possible, so taking it never blocks a better plan.',
          },
          {
            match: 'lastEnd = iv[1]',
            note: 'room busy until this one ends',
            tone: 'orange',
            role: 'update',
            why: 'After [5,7] is kept the room is busy until 7, so the next meeting must start at 7 or later.',
          },
          {
            match: 'return chosen',
            note: 'already in end order',
            tone: 'pink',
            role: 'result',
            why: 'The kept meetings were added in end order, so the list is already sorted the way the answer wants: 4 clubs.',
          },
        ],
        cost: {
          time: 'the sort → O(n log n); the walk is O(n)',
          space: 'the chosen list → O(n)',
        },
      },
    },
  ],
};

export default spec;
