import type { ArrayFrame, GridFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: intervals [0,9] [4,6] [1,4] [6,8] [2,5] → 3 rooms.
 * Instrumented variant (sorted by start, heap shown in Go's slice order):
 *   ordered [0,9] [1,4] [2,5] [4,6] [6,8]
 *   [0,9]: heap empty → push 9            heap [9]
 *   [1,4]: top 9 ≤ 1? no → push 4         heap [4 9]
 *   [2,5]: top 4 ≤ 2? no → push 5         heap [4 9 5]
 *   [4,6]: top 4 ≤ 4? yes → pop → [5 9]; push 6 → [5 9 6]
 *   [6,8]: top 5 ≤ 6? yes → pop → [6 9]; push 8 → [6 9 8]
 *   return rooms.Len() = 3
 * Rooms implied by the pops: 0-9 alone; 1-4 then 4-6; 2-5 then 6-8.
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
const bar = (r: number, tone: Mark['tone']): Mark => ({
  r,
  c: span[r]![0],
  c2: span[r]![1],
  tone,
  style: 'fill',
});

const raw = [
  [0, 4, 1, 6, 2],
  [9, 6, 4, 8, 5],
];
const byStart = [
  [0, 1, 2, 4, 6],
  [9, 4, 5, 6, 8],
];

type ArrayMark = NonNullable<ArrayFrame['marks']>[number];
/** Shade a meeting's column: pink = opened a new room, green = reused one. */
const col = (at: number, tone: ArrayMark['tone']): ArrayMark[] => [
  { row: 0, from: at, tone, style: 'fill' },
  { row: 1, from: at, tone, style: 'fill' },
];
const now = (at: number) => [{ row: 0, at, label: 'now', tone: 'blue' as const }];
const heapOf = (items: number[]) => ({ label: 'heap', items: items.map(String) });

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-meeting-rooms-ii',
  solution: {
    approachId: 'end-time-min-heap',
    label: 'End-time min-heap',
    file: 'variants/end-time-min-heap.go',
  },
  title: 'Meeting Rooms II with a min-heap',
  kicker: 'Keep the rooms’ end times in a heap and always ask the one that frees up first',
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
        footer: 'This time: keep asking which room frees up first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two sorted lists, or a heap of rooms?',
      tone: 'pink',
      body: [
        'The main way splits every meeting into a start and an end, sorts the two lists on their own, and walks them with two fingers.',
        'This way keeps each meeting whole. Visit the meetings in start order and keep a [[orange|min-heap]]: a pile of the end times of the rooms in use that always shows the room that frees up [[green|first]].',
      ],
      note: 'Both take O(n log n) time and O(n) memory. The heap follows real rooms, which helps if you later want to say who goes where.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count rooms',
        cards: [
          {
            title: 'Two lists',
            lines: ['sort starts, sort ends', 'walk both lists', 'the main way'],
            value: 'O(n log n)',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'End-time heap',
            lines: ['meetings by start', 'heap of room end times', 'reuse the earliest free'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'door',
            wins: true,
          },
        ],
        footer: 'Here we follow the heap of rooms.',
      },
    },
    {
      id: 'earliest',
      label: 'The earliest room',
      title: 'Only the room that frees up first matters',
      tone: 'orange',
      body: [
        'When a meeting arrives, you do not need to check every room. Look only at the one with the [[orange|earliest end time]].',
        'If even that room is still busy, every room is: open a new one. If it is free, the meeting [[green|moves in]] and the room’s end time changes.',
      ],
      note: 'A min-heap is a pile that always hands you its smallest number first, in about log n steps.',
      scene: {
        kind: 'array',
        headline: 'Three busy rooms when 4-6 arrives',
        showIndex: false,
        rows: [{ label: 'room ends', values: [9, 4, 5] }],
        frames: [
          {
            hint: 'Three rooms are busy until hours 9, 4 and 5. Meeting 4-6 arrives at hour 4.',
            board: [{ label: 'arriving', value: '4-6', tone: 'blue' }],
          },
          {
            hint: 'Only the earliest end matters: 4. If that room is not free yet, none is.',
            marks: [{ from: 1, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'arriving', value: '4-6', tone: 'blue' },
              { label: 'earliest', value: 'ends at 4', tone: 'orange' },
            ],
          },
          {
            hint: '4 ≤ 4: that room is free at 4. 4-6 moves in, so the room now ends at 6.',
            values: [[9, 6, 5]],
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'check', value: '4 ≤ 4? yes', tone: 'green' },
              { label: 'rooms', value: 'still 3', tone: 'pink' },
            ],
            say: { text: 'reuse the room, write its new end time', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Sort by start',
      title: 'Line the meetings up by start time',
      tone: 'blue',
      body: [
        'Copy the meetings and sort them by **start** hour. Unlike the main way, each end time stays with its own start.',
      ],
      note: 'Each column is one meeting: its start on top, its end under it.',
      scene: {
        kind: 'array',
        headline: 'Sort the meetings by start',
        rows: [
          { label: 'start', values: raw[0]! },
          { label: 'end', values: raw[1]! },
        ],
        frames: [
          {
            hint: 'Start: the bookings as they came in: 0-9, 4-6, 1-4, 6-8, 2-5.',
          },
          {
            hint: 'Sorted by start: 0-9, 1-4, 2-5, 4-6, 6-8. Each end moved with its start.',
            values: byStart,
            marks: [{ row: 0, from: 0, to: 4, tone: 'blue', style: 'fill' }],
            say: { text: 'starts now go up: 0, 1, 2, 4, 6', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the meetings',
      title: 'New room, or the earliest free one?',
      tone: 'green',
      body: [
        'Take the meetings in start order. Peek at the heap’s top, the earliest end. If it is **at or before** this start, that room is free: [[green|pop it]]. Either way, push this meeting’s end.',
        'A [[pink|pink]] column opened a new room; a [[green|green]] one reused a room.',
      ],
      note: 'A heap only promises that its smallest number is first. The rest sit in no special order, so 9 can come before 5.',
      scene: {
        kind: 'array',
        headline: 'Is the heap’s top ≤ this start?',
        rows: [
          { label: 'start', values: byStart[0]! },
          { label: 'end', values: byStart[1]! },
        ],
        frames: [
          {
            hint: 'Start: meetings in start order. The heap of room end times is empty.',
            pointers: now(0),
            board: [
              { label: 'heap', value: 'empty', tone: 'orange' },
              { label: 'rooms', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: '0-9: the heap is empty, so open a room. Push its end, 9.',
            pointers: now(0),
            marks: col(0, 'pink'),
            strip: heapOf([9]),
            board: [
              { label: 'check', value: 'heap empty', tone: 'pink' },
              { label: 'rooms', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: '1-4: the earliest end is 9. 9 ≤ 1? No, all busy. Open a room, push 4.',
            pointers: now(1),
            marks: [...col(0, 'pink'), ...col(1, 'pink')],
            strip: heapOf([4, 9]),
            board: [
              { label: 'check', value: '9 ≤ 1? no', tone: 'pink' },
              { label: 'rooms', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: '2-5: the earliest end is 4. 4 ≤ 2? No. Open a third room, push 5.',
            pointers: now(2),
            marks: [...col(0, 'pink'), ...col(1, 'pink'), ...col(2, 'pink')],
            strip: heapOf([4, 9, 5]),
            board: [
              { label: 'check', value: '4 ≤ 2? no', tone: 'pink' },
              { label: 'rooms', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: '4-6: the earliest end is 4. 4 ≤ 4? Yes, that room is free. Pop the 4.',
            pointers: now(3),
            marks: [...col(0, 'pink'), ...col(1, 'pink'), ...col(2, 'pink')],
            strip: heapOf([5, 9]),
            board: [
              { label: 'check', value: '4 ≤ 4? yes', tone: 'green' },
              { label: 'popped', value: '4', tone: 'green' },
            ],
          },
          {
            hint: '4-6 moves into that room: push its end, 6. Still 3 rooms.',
            pointers: now(3),
            marks: [...col(0, 'pink'), ...col(1, 'pink'), ...col(2, 'pink'), ...col(3, 'green')],
            strip: heapOf([5, 9, 6]),
            board: [
              { label: 'pushed', value: '6', tone: 'green' },
              { label: 'rooms', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: '6-8: the earliest end is 5. 5 ≤ 6? Yes, that room is free. Pop the 5.',
            pointers: now(4),
            marks: [...col(0, 'pink'), ...col(1, 'pink'), ...col(2, 'pink'), ...col(3, 'green')],
            strip: heapOf([6, 9]),
            board: [
              { label: 'check', value: '5 ≤ 6? yes', tone: 'green' },
              { label: 'popped', value: '5', tone: 'green' },
            ],
          },
          {
            hint: '6-8 takes that room: push its end, 8. Still 3 rooms.',
            pointers: now(4),
            marks: [
              ...col(0, 'pink'),
              ...col(1, 'pink'),
              ...col(2, 'pink'),
              ...col(3, 'green'),
              ...col(4, 'green'),
            ],
            strip: heapOf([6, 9, 8]),
            board: [
              { label: 'pushed', value: '8', tone: 'green' },
              { label: 'rooms', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Every meeting is placed. The heap holds 3 end times, one per room: 3 rooms.',
            marks: [
              ...col(0, 'pink'),
              ...col(1, 'pink'),
              ...col(2, 'pink'),
              ...col(3, 'green'),
              ...col(4, 'green'),
            ],
            strip: heapOf([6, 9, 8]),
            board: [{ label: 'heap size', value: '3', tone: 'pink' }],
            say: { text: 'return rooms.Len() = 3', tone: 'pink' },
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
        'The heap ends with **3** end times, so 3 rooms. Each pop handed a meeting the room that had just freed: [[green|1-4 then 4-6]] share a room, [[orange|2-5 then 6-8]] share another, and [[blue|0-9]] keeps its own.',
      ],
      note: 'Answer: 3. Rooms that are already free at the end still count: the heap keeps every room it ever opened.',
      scene: {
        kind: 'grid',
        headline: 'The rooms the heap handed out',
        rowLabels: labels,
        colLabels: hours,
        cells,
        frames: [
          {
            hint: 'Blue room: 0-9. Green room: 1-4 then 4-6. Orange room: 2-5 then 6-8.',
            marks: [
              bar(0, 'blue'),
              bar(1, 'green'),
              bar(2, 'orange'),
              bar(3, 'green'),
              bar(4, 'orange'),
            ],
            arrows: [
              { from: [1, 3], to: [3, 4], tone: 'green', label: 'pop 4' },
              { from: [2, 4], to: [4, 6], tone: 'orange', label: 'pop 5' },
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
        'endTimeHeap is the pile of end times; Less puts the smallest on top. ordered is the sorted copy, and the loop is the walk: pop a free room if there is one, then push this meeting’s end.',
      ],
      note: 'A tie (top == start) counts as free, because <= lets a meeting start the hour another ends.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"container/heap"\n\t"sort"\n)\n\ntype endTimeHeap []int\n\nfunc (times endTimeHeap) Len() int {\n\treturn len(times)\n}\n\nfunc (times endTimeHeap) Less(left, right int) bool {\n\treturn times[left] < times[right]\n}\n\nfunc (times endTimeHeap) Swap(left, right int) {\n\ttimes[left], times[right] = times[right], times[left]\n}\n\nfunc (times *endTimeHeap) Push(value interface{}) {\n\t*times = append(*times, value.(int))\n}\n\nfunc (times *endTimeHeap) Pop() interface{} {\n\told := *times\n\tlast := len(old) - 1\n\tvalue := old[last]\n\t*times = old[:last]\n\treturn value\n}\n\nfunc minMeetingRooms(intervals [][]int) int {\n\tif len(intervals) == 0 {\n\t\treturn 0\n\t}\n\tordered := make([][]int, len(intervals))\n\tfor index, interval := range intervals {\n\t\tordered[index] = append([]int(nil), interval...)\n\t}\n\tsort.Slice(ordered, func(left, right int) bool {\n\t\treturn ordered[left][0] < ordered[right][0]\n\t})\n\trooms := endTimeHeap{}\n\theap.Init(&rooms)\n\tfor _, interval := range ordered {\n\t\tif rooms.Len() > 0 && rooms[0] <= interval[0] {\n\t\t\theap.Pop(&rooms)\n\t\t}\n\t\theap.Push(&rooms, interval[1])\n\t}\n\treturn rooms.Len()\n}\n',
        notes: [
          {
            match: 'type endTimeHeap []int',
            note: 'the heap: one end time per room',
            tone: 'teal',
            role: 'setup',
            why: 'Each busy room is remembered only by when it frees up — that is all we need to reuse it.',
          },
          {
            match: 'return len(times)',
            note: 'how many rooms in use',
            tone: 'teal',
            role: 'result',
            why: 'Go’s heap package needs Len, Less, Swap, Push and Pop.',
          },
          {
            match: 'func (times endTimeHeap) Less(left, right int) bool',
            note: 'smallest end time on top',
            tone: 'orange',
            role: 'compare',
            why: 'The room that frees up first is the only one worth checking for a new meeting.',
          },
          {
            match: 'return times[left] < times[right]',
            note: 'earlier end wins',
            tone: 'orange',
            role: 'compare',
            why: '"<" makes it a min heap, so rooms[0] is the earliest end.',
          },
          {
            match: 'times[left], times[right] = times[right], times[left]',
            note: 'swap two entries',
            tone: 'teal',
            role: 'move',
            why: 'Used by the heap package to keep the earliest end on top.',
          },
          {
            match: '*times = append(*times, value.(int))',
            note: 'add an end time',
            tone: 'teal',
            role: 'push',
            why: 'heap.Push appends here, then floats it into place.',
          },
          {
            match: 'old := *times',
            note: 'the slice before popping',
            tone: 'teal',
            role: 'setup',
            why: 'heap.Pop already moved the top to the end.',
          },
          {
            match: 'last := len(old) - 1',
            note: 'the last slot',
            tone: 'teal',
            role: 'lookup',
            why: 'Where the old top now sits.',
          },
          {
            match: 'value := old[last]',
            note: 'take that end time',
            tone: 'teal',
            role: 'pop',
            why: 'Handed back by heap.Pop.',
          },
          {
            match: '*times = old[:last]',
            note: 'shrink by one',
            tone: 'teal',
            role: 'pop',
            why: 'That room’s old meeting is gone.',
          },
          {
            match: 'return value',
            note: 'hand the end time back',
            tone: 'teal',
            role: 'pop',
            why: 'heap.Pop passes this on: 4 when [4,6] takes that room, then 5 for [6,8].',
          },
          {
            match: 'if len(intervals) == 0',
            note: 'no meetings, no rooms',
            tone: 'red',
            role: 'guard',
            why: 'Nothing to schedule, so 0 rooms.',
          },
          {
            match: 'return 0',
            note: 'zero rooms',
            tone: 'red',
            role: 'guard',
            why: 'Leaves before any sorting or heap work; the five meetings of the example skip it.',
          },
          {
            match: 'ordered := make([][]int, len(intervals))',
            note: 'room for a copy of each booking',
            tone: 'purple',
            role: 'setup',
            why: 'Sorting a copy keeps the caller’s bookings in their order.',
          },
          {
            match: 'for index, interval := range intervals',
            note: 'each booking',
            tone: 'purple',
            role: 'loop',
            why: 'Copy them one by one.',
          },
          {
            match: 'ordered[index] = append([]int(nil), interval...)',
            note: 'copy, leave the bookings as they were',
            tone: 'purple',
            role: 'store',
            why: 'A fresh slice per booking, so nothing is shared.',
          },
          {
            match: 'sort.Slice(ordered, func(left, right int) bool',
            note: 'put meetings in start order',
            tone: 'blue',
            role: 'sort',
            why: 'Unlike the reference, which sorts starts and ends apart, each meeting stays whole and is handed a real room.',
          },
          {
            match: 'return ordered[left][0] < ordered[right][0]',
            note: 'sort by start time',
            tone: 'blue',
            role: 'compare',
            why: 'Meetings are seated in the order they begin: [0,9] [1,4] [2,5] [4,6] [6,8].',
          },
          {
            match: 'rooms := endTimeHeap{}',
            note: 'the busy rooms',
            tone: 'teal',
            role: 'setup',
            why: 'Starts empty; it grows only when no room is free.',
          },
          {
            match: 'heap.Init(&rooms)',
            note: 'no rooms yet',
            tone: 'teal',
            role: 'setup',
            why: 'Sets up heap order (trivial when empty).',
          },
          {
            match: 'for _, interval := range ordered',
            note: 'each meeting, earliest start first',
            tone: 'blue',
            role: 'loop',
            why: 'Every meeting needs a room when it starts.',
          },
          {
            match: 'if rooms.Len() > 0 && rooms[0] <= interval[0]',
            note: 'earliest room free by now?',
            tone: 'green',
            role: 'compare',
            why: '[4,6]: the room busy until 4 frees exactly at 4, so it can be reused.',
          },
          {
            match: 'heap.Pop(&rooms)',
            note: 'yes: hand that room over',
            tone: 'green',
            role: 'pop',
            why: 'The old end time leaves; the same room gets the new meeting.',
          },
          {
            match: 'heap.Push(&rooms, interval[1])',
            note: 'the room is busy until this end',
            tone: 'pink',
            role: 'push',
            why: 'Either a reused room or a brand-new one now ends at this meeting’s end.',
          },
          {
            match: 'return rooms.Len()',
            note: 'one end time per room',
            tone: 'pink',
            role: 'result',
            why: 'Rooms are never thrown away, only reused, so the heap size is the rooms needed: [[pink|3]].',
          },
        ],
        cost: {
          time: 'a sort + one heap step per meeting → O(n log n)',
          space: 'the sorted copy and the heap → O(n)',
        },
      },
    },
  ],
};

export default spec;
