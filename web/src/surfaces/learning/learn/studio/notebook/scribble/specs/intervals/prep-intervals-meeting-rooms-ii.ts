import type { ArrayFrame, GridFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: intervals [0,9] [4,6] [1,4] [6,8] [2,5] → 3 rooms.
 * Trace from the catalog solution:
 *   starts [0, 4, 1, 6, 2] → sorted [0, 1, 2, 4, 6]
 *   ends   [9, 6, 4, 8, 5] → sorted [4, 5, 6, 8, 9]
 *   i=0: 0 < ends[0]=4 → rooms 1     i=1: 1 < 4 → rooms 2     i=2: 2 < 4 → rooms 3
 *   i=3: 4 < 4? no → reuse, endIdx 1  i=4: 6 < ends[1]=5? no → reuse, endIdx 2
 *   return 3
 * Busy count per hour (h to h+1): 1 2 3 3 3 2 2 2 1 — the most at once is 3.
 * Grid: one row per meeting (by start), column c is the hour from c to c + 1.
 */

const labels = ['0-9', '1-4', '2-5', '4-6', '6-8'];
const none = ['', '', '', '', '', '', '', '', ''];
const cells = [none, none, none, none, none];
const hours = ['0', '1', '2', '3', '4', '5', '6', '7', '8'];
/** Columns each meeting covers, row by row: [first hour, last hour]. */
const span: [number, number][] = [
  [0, 8],
  [1, 3],
  [2, 4],
  [4, 5],
  [6, 7],
];

type Mark = NonNullable<GridFrame['marks']>[number];
const bar = (r: number, tone: Mark['tone'], style: Mark['style'] = 'fill'): Mark => ({
  r,
  c: span[r]![0],
  c2: span[r]![1],
  tone,
  style,
});
const allBars = (tone: Mark['tone']) => span.map((_, r) => bar(r, tone));

const raw = [
  [0, 4, 1, 6, 2],
  [9, 6, 4, 8, 5],
];
const sorted = [
  [0, 1, 2, 4, 6],
  [4, 5, 6, 8, 9],
];

type Pointer = NonNullable<ArrayFrame['pointers']>[number];
const at = (i: number, e: number): Pointer[] => [
  { row: 0, at: i, label: 'i', tone: 'blue' },
  { row: 1, at: e, label: 'endIdx', tone: 'orange' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-meeting-rooms-ii',
  title: 'How Meeting Rooms II works',
  kicker: 'Five club meetings, a row of rooms, and two sorted lists of times',
  steps: [
    {
      id: 'story',
      label: 'Five meetings',
      title: 'How many rooms does the school need?',
      tone: 'teal',
      body: [
        'Five clubs book meetings: hours 0–9, 4–6, 1–4, 6–8 and 2–5. Two meetings at the same time need two different rooms.',
        'A room freed at hour 4 can host a meeting that starts at hour 4. What is the **fewest rooms** that fit every meeting?',
      ],
      note: 'A meeting holds its room from its start up to (not including) its end.',
      scene: {
        kind: 'story',
        headline: 'Fewest rooms for all five?',
        props: [
          {
            icon: 'calendar',
            label: '5 meetings',
            sub: 'start–end hours',
            tone: 'blue',
            badge: '5',
          },
          { icon: 'door', label: 'Rooms', sub: 'one meeting each', tone: 'orange' },
          { icon: 'trophy', label: 'Fewest rooms', sub: 'nobody waits', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'book', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'count', tone: 'faint', dashed: true },
        ],
        footer: 'Bookings: 0-9, 4-6, 1-4, 6-8, 2-5',
      },
    },
    {
      id: 'ideas',
      label: 'Obvious ideas',
      title: 'One room each, or count every hour?',
      tone: 'pink',
      body: [
        'Giving every meeting its own room always works, but 5 rooms is far too many: some meetings never overlap.',
        'Counting how many meetings are on at every moment works, but for long days with exact minutes that is a lot of moments, each checked against every meeting.',
      ],
      note: 'The trick only looks at the moments that matter: when a meeting starts and when one ends.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to count rooms',
        cards: [
          {
            title: 'One each',
            lines: ['own room each', 'always fits', 'but 5 rooms'],
            value: 'wasteful',
            tone: 'red',
            icon: 'door',
          },
          {
            title: 'Every moment',
            lines: ['count meetings', 'at each minute', 'so many checks'],
            value: 'slow',
            tone: 'orange',
            icon: 'clock',
          },
          {
            title: 'Two lists',
            lines: ['sort the starts', 'sort the ends', 'walk both'],
            value: 'n log n',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'busiest',
      label: 'The busiest moment',
      title: 'Rooms = most meetings at once',
      tone: 'orange',
      body: [
        'Draw each meeting as a bar on an hour line. Stand at any hour and count the bars above it: that many rooms are busy right then.',
        'The answer is the [[orange|biggest count]] anywhere on the line. Here, from hour 2 to hour 5, **three** bars are on at once.',
      ],
      note: 'Each box is one hour: box 2 is the hour from 2 to 3. The 1-4 meeting fills boxes 1, 2 and 3.',
      scene: {
        kind: 'grid',
        headline: 'Count the bars above each hour',
        rowLabels: labels,
        colLabels: hours,
        cells,
        frames: [
          {
            hint: 'The five meetings, sorted by start time, drawn on the hour line.',
            marks: allBars('blue'),
          },
          {
            hint: 'Hours 2, 3 and 4 each have three bars above them. No hour has more.',
            marks: [
              ...allBars('blue'),
              { r: 0, r2: 4, c: 2, c2: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'per hour', value: '1 2 3 3 3 2 2 2 1', tone: 'teal' },
              { label: 'most', value: '3 at once', tone: 'orange' },
            ],
          },
          {
            hint: 'At hour 4, 1-4 ends just as 4-6 starts: the same room can take both.',
            marks: [
              bar(0, 'faint'),
              bar(1, 'green'),
              bar(2, 'faint'),
              bar(3, 'green'),
              bar(4, 'faint'),
            ],
            arrows: [{ from: [1, 3], to: [3, 4], tone: 'green', label: 'same room' }],
            say: { text: 'a room freed at 4 is free for a 4 o’clock start', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'split',
      label: 'Split and sort',
      title: 'Two lists: starts and ends',
      tone: 'blue',
      body: [
        'Copy every start time into one list and every end time into another, then sort **each list on its own**.',
        'That breaks up the pairs, and that is fine: to know if a room is free we only need to know that [[orange|some meeting]] has ended, not which one.',
      ],
      note: 'Sorted starts tell us when rooms are wanted. Sorted ends tell us when rooms come free.',
      scene: {
        kind: 'array',
        headline: 'Each list sorted by itself',
        rows: [
          { label: 'starts', values: raw[0]! },
          { label: 'ends', values: raw[1]! },
        ],
        frames: [
          {
            hint: 'Start: the times copied in booking order (0-9, 4-6, 1-4, 6-8, 2-5).',
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'ring' },
              { row: 1, from: 0, tone: 'faint', style: 'ring' },
            ],
            say: { text: 'column 0 is the 0-9 meeting', tone: 'faint' },
          },
          {
            hint: 'Sorted: starts 0, 1, 2, 4, 6 and ends 4, 5, 6, 8, 9.',
            values: sorted,
            marks: [
              { row: 0, from: 0, to: 4, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, to: 4, tone: 'orange', style: 'fill' },
            ],
            say: { text: 'the 9 is still an end, just no longer next to its 0', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the starts',
      title: 'New room, or reuse a freed one?',
      tone: 'green',
      body: [
        'Take the starts in order. [[orange|endIdx]] points at the earliest end not used up yet. If the meeting starts **before** that end, every room is still busy: open a [[pink|new room]].',
        'Otherwise that room has come free: the meeting [[green|reuses it]], and endIdx moves on.',
      ],
      note: 'rooms only ever goes up, so it ends at the biggest number of rooms busy at once.',
      scene: {
        kind: 'array',
        headline: 'Is start < ends[endIdx]?',
        rows: [
          { label: 'starts', values: sorted[0]! },
          { label: 'ends', values: sorted[1]! },
        ],
        frames: [
          {
            hint: 'Start: i on the first start, endIdx on the first end. No rooms yet.',
            pointers: at(0, 0),
            board: [{ label: 'rooms', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Start 0 < end 4: nothing has ended yet. Open a room: rooms = 1.',
            pointers: at(0, 0),
            marks: [{ row: 0, from: 0, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'check', value: '0 < 4', tone: 'pink' },
              { label: 'rooms', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Start 1 < end 4: still busy. Another room: rooms = 2.',
            pointers: at(1, 0),
            marks: [{ row: 0, from: 0, to: 1, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'check', value: '1 < 4', tone: 'pink' },
              { label: 'rooms', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Start 2 < end 4: still busy. A third room: rooms = 3.',
            pointers: at(2, 0),
            marks: [{ row: 0, from: 0, to: 2, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'check', value: '2 < 4', tone: 'pink' },
              { label: 'rooms', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Start 4 is not < end 4: a room came free at 4. Reuse it, endIdx moves to 1.',
            pointers: at(3, 0),
            marks: [
              { row: 0, from: 0, to: 2, tone: 'pink', style: 'fill' },
              { row: 0, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
            ],
            hops: [{ row: 1, from: 0, to: 1, tone: 'orange', label: 'endIdx++' }],
            board: [
              { label: 'check', value: '4 < 4? no', tone: 'green' },
              { label: 'rooms', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Start 6 is not < end 5: another room is free. Reuse it, endIdx moves to 2.',
            pointers: at(4, 1),
            marks: [
              { row: 0, from: 0, to: 2, tone: 'pink', style: 'fill' },
              { row: 0, from: 3, to: 4, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
            ],
            hops: [{ row: 1, from: 1, to: 2, tone: 'orange', label: 'endIdx++' }],
            board: [
              { label: 'check', value: '6 < 5? no', tone: 'green' },
              { label: 'rooms', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Every start is placed: 3 opened a new room (pink), 2 reused one (green).',
            pointers: [
              { row: 0, at: 5, label: 'i', tone: 'blue' },
              { row: 1, at: 2, label: 'endIdx', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'pink', style: 'fill' },
              { row: 0, from: 3, to: 4, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'rooms', value: '3', tone: 'pink' }],
            say: { text: 'return rooms = 3', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three rooms are enough',
      tone: 'pink',
      body: [
        'The walk says **3**, the same as the busiest moment on the hour line. Here is one way to fill three rooms: [[blue|room 1]] keeps 0-9, [[green|room 2]] runs 1-4, 4-6, 6-8 back to back, and [[orange|room 3]] has 2-5.',
      ],
      note: 'Answer: 3. The code never decides which meeting goes where; it only counts the rooms.',
      scene: {
        kind: 'grid',
        headline: 'One way to fill 3 rooms',
        rowLabels: labels,
        colLabels: hours,
        cells,
        frames: [
          {
            hint: 'Blue room 1, green room 2 (three meetings back to back), orange room 3.',
            marks: [
              bar(0, 'blue'),
              bar(1, 'green'),
              bar(2, 'orange'),
              bar(3, 'green'),
              bar(4, 'green'),
            ],
            board: [{ label: 'answer', value: '3 rooms', tone: 'pink' }],
            say: { text: 'no colour ever has two bars over one hour ✓', tone: 'green' },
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
        'starts and ends are the two sorted lists. The loop is the walk: i runs over the starts, endIdx over the ends, and rooms counts the pink boxes.',
      ],
      note: 'A tie (start == end) goes to the else branch: the room freed at that hour is reused.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc minMeetingRooms(intervals [][]int) int {\n\tn := len(intervals)\n\tstarts := make([]int, n)\n\tends := make([]int, n)\n\tfor i, v := range intervals {\n\t\tstarts[i] = v[0]\n\t\tends[i] = v[1]\n\t}\n\tsort.Ints(starts)\n\tsort.Ints(ends)\n\trooms, endIdx := 0, 0\n\tfor i := 0; i < n; i++ {\n\t\tif starts[i] < ends[endIdx] {\n\t\t\trooms++\n\t\t} else {\n\t\t\tendIdx++\n\t\t}\n\t}\n\treturn rooms\n}\n',
        notes: [
          {
            match: 'n := len(intervals)',
            note: 'five meetings',
            tone: 'teal',
            role: 'setup',
            why: 'Both lists get one slot per meeting.',
          },
          {
            match: 'starts := make',
            note: 'a list of start hours',
            tone: 'blue',
            role: 'setup',
            why: 'Starts are walked in order to see when rooms are needed.',
          },
          {
            match: 'ends := make',
            note: 'a list of end hours',
            tone: 'orange',
            role: 'setup',
            why: 'Ends tell us when some room comes free.',
          },
          {
            match: 'for i, v := range intervals',
            note: 'go through every meeting',
            tone: 'blue',
            role: 'loop',
            why: 'Each meeting gives one start and one end.',
          },
          {
            match: 'starts[i] = v[0]',
            note: 'split each meeting in two',
            tone: 'blue',
            role: 'store',
            why: 'Pairs can be broken up: a free room only needs **some** meeting to have ended.',
          },
          {
            match: 'ends[i] = v[1]',
            note: 'its end goes in the other list',
            tone: 'orange',
            role: 'store',
            why: 'Which meeting ended doesn’t matter, only when.',
          },
          {
            match: 'sort.Ints(starts)',
            note: 'sort the starts by themselves',
            tone: 'blue',
            role: 'sort',
            why: 'Starts in time order: 0, 1, 2, 4, 6.',
          },
          {
            match: 'sort.Ints(ends)',
            note: 'sort the ends by themselves',
            tone: 'orange',
            role: 'sort',
            why: 'Ends in time order: 4, 5, 6, 8, 9 — the earliest free room is always first.',
          },
          {
            match: 'rooms, endIdx := 0, 0',
            note: 'no rooms yet; earliest end first',
            tone: 'orange',
            role: 'setup',
            why: '[[orange|endIdx]] points at the earliest end not used up yet.',
          },
          {
            match: 'for i := 0; i < n; i++',
            note: 'take the starts in order',
            tone: 'blue',
            role: 'loop',
            why: 'Each meeting, as it begins, needs a room — new or freed.',
          },
          {
            match: 'if starts[i] < ends[endIdx]',
            note: 'starts before any room frees up?',
            tone: 'pink',
            role: 'compare',
            why: 'Meeting 2–5 starts before the earliest end (4), so every room is still busy.',
          },
          {
            match: 'rooms++',
            note: 'yes: open a new room',
            tone: 'pink',
            role: 'update',
            why: 'Hours 0, 1 and 2 each need a fresh room: 3 rooms.',
          },
          {
            match: 'endIdx++',
            note: 'no: reuse the freed room',
            tone: 'green',
            role: 'move',
            why: 'Meeting 4–6 starts as 1–4 ends, so it takes that room; the next end to watch is 5.',
          },
          {
            match: 'return rooms',
            note: 'most rooms busy at once',
            tone: 'pink',
            role: 'result',
            why: '[[pink|3]] rooms, the same as the busiest hour on the line.',
          },
        ],
        cost: {
          time: 'two sorts → O(n log n); the walk is O(n)',
          space: 'the two lists of times → O(n)',
        },
      },
    },
  ],
};

export default spec;
