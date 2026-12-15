import type { ArrayFrame, GridFrame, GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): ins [(5,6), (0,2), (8,9), (1,4), (2,3)] → 9.
 * Instrumented Go run of the inclusive event sweep:
 *   built:  (5,+1) (7,−1) (0,+1) (3,−1) (8,+1) (10,−1) (1,+1) (5,−1) (2,+1) (4,−1)
 *   sorted: (0,+1) (1,+1) (2,+1) (3,−1) (4,−1) (5,+1) (5,−1) (7,−1) (8,+1) (10,−1)
 *   previous = 0
 *   seat 0:  active 0, add nothing;          +1 → active 1
 *   seat 1:  add 1 − 0 = 1  → covered 1;     +1 → active 2
 *   seat 2:  add 1          → covered 2;     +1 → active 3
 *   seat 3:  add 1          → covered 3;     −1 → active 2
 *   seat 4:  add 1          → covered 4;     −1 → active 1
 *   seat 5:  add 1          → covered 5;     +1, −1 → active 1
 *   seat 7:  add 7 − 5 = 2  → covered 7;     −1 → active 0
 *   seat 8:  active 0, add nothing (seat 7); +1 → active 1
 *   seat 10: add 10 − 8 = 2 → covered 9;     −1 → active 0
 *   end: active 0, so no maxInt tail → 9
 * Grid column c is seat c; in the sweep, the "seats" row numbers each seat as it is counted.
 */

const seats = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const blankSeats = (): (number | string)[] => seats.map(() => '');
const empty = (rows: number) => Array.from({ length: rows }, blankSeats);

type Marks = NonNullable<GridFrame['marks']>;

const bar = (r: number, a: number, b: number, tone: Marks[number]['tone']): Marks[number] => ({
  r,
  c: a,
  c2: b,
  tone,
  style: 'fill',
});

const given: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['5–6', '0–2', '8–9', '1–4', '2–3'],
  colLabels: seats,
  cells: empty(5),
};

const givenSeen: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['5–6', '0–2', '8–9', '1–4', '2–3', 'seen'],
  colLabels: seats,
  cells: [...empty(5), [1, 2, 3, 4, 5, 6, 7, '', 8, 9]],
};

const builtP = [5, 7, 0, 3, 8, 10, 1, 5, 2, 4];
const builtD = ['+1', '−1', '+1', '−1', '+1', '−1', '+1', '−1', '+1', '−1'];
const points = [0, 1, 2, 3, 4, 5, 5, 7, 8, 10];
const deltas = ['+1', '+1', '+1', '−1', '−1', '+1', '−1', '−1', '+1', '−1'];

/** Seat numbers 1..9 as the sweep counts them; seat 7 stays empty. */
const numbering = [1, 2, 3, 4, 5, 6, 7, '', 8, 9];
const counted = (upTo: number): (number | string)[] =>
  numbering.map((v, seat) => (seat < upTo ? v : ''));

type ArrayMarks = NonNullable<ArrayFrame['marks']>;

const tone = (d: string) => (d === '+1' ? 'green' : 'orange');

/** Events 0..from−1 handled (faint), events from..to handled now. */
const handled = (from: number, to: number): ArrayMarks => [
  ...(from > 0
    ? ([
        { row: 0, from: 0, to: from - 1, tone: 'faint', style: 'fill' },
        { row: 1, from: 0, to: from - 1, tone: 'faint', style: 'fill' },
      ] as ArrayMarks)
    : []),
  ...Array.from({ length: to - from + 1 }, (_, i): ArrayMarks => {
    const k = from + i;
    return [
      { row: 0, from: k, tone: tone(deltas[k] ?? ''), style: 'fill' },
      { row: 1, from: k, tone: tone(deltas[k] ?? ''), style: 'fill' },
    ];
  }).flat(),
];

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-count-intervals-range',
  solution: {
    approachId: 'inclusive-endpoint-event-sweep',
    label: 'Inclusive endpoint event sweep',
    file: 'variants/endpoint-event-sweep.go',
  },
  title: 'Count Intervals Range by sweeping',
  kicker: 'Walk along the cinema row and count every seat while a booking is open',
  steps: [
    {
      id: 'story',
      label: 'The cinema row',
      title: 'How many seats are booked?',
      tone: 'teal',
      body: [
        'A cinema row has ten seats, 0 to 9. Five groups booked a run of seats each: **5–6**, **0–2**, **8–9**, **1–4** and **2–3**. Both end seats count: 1–4 is seats 1, 2, 3 and 4.',
        'Some groups picked the same seats by mistake. How many **different** seats are booked?',
      ],
      note: 'A seat booked by three groups is still just one seat.',
      scene: {
        kind: 'story',
        headline: 'Count each booked seat once',
        props: [
          {
            icon: 'ticket',
            label: 'Five bookings',
            sub: 'runs of seats',
            tone: 'orange',
            badge: '5',
          },
          { icon: 'person', label: 'Double booked', sub: 'some seats twice', tone: 'red' },
          { icon: 'magnifier', label: 'Booked seats', sub: 'how many?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: walk the row, counting open bookings.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Glue blocks, or sweep the row?',
      tone: 'pink',
      body: [
        'The main way sorts the bookings by first seat, glues touching ones into blocks, and adds up each block’s end − start + 1.',
        'This way walks along the row like an usher. Each booking [[green|opens]] at its first seat and [[orange|closes]] just after its last. While at least one booking is open, every seat the usher passes is booked.',
      ],
      note: 'Both sort, so both cost n log n. This way sorts 2 events per booking.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the seats',
        cards: [
          {
            title: 'Glue, then add',
            lines: ['sort by first seat', 'glue touching into blocks', 'the main way'],
            value: 'n log n',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Usher sweep',
            lines: ['+1 at the first seat', '−1 just after the last', 'count seats while open'],
            value: 'n log n',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'Here we follow the usher.',
      },
    },
    {
      id: 'after-the-end',
      label: 'Close after the end',
      title: 'A booking closes one seat after it',
      tone: 'orange',
      body: [
        'Booking 1–4 holds seats 1, 2, 3 and 4. So it [[green|opens at seat 1]] (+1) and [[orange|closes at seat 5]] (−1): “from seat 5 on, I am gone”.',
        'Then the seats from one event to the next are easy to count: just **next − previous**. From seat 1 up to (not including) seat 5 there are 5 − 1 = 4 seats: exactly the booking.',
      ],
      note: 'Closing at the last seat itself would forget to count that seat.',
      scene: {
        ...given,
        headline: 'Open at the first seat, close after the last',
        frames: [
          {
            hint: 'Booking 1–4: +1 at seat 1, −1 at seat 5, the first seat after it.',
            marks: [
              bar(0, 5, 6, 'faint'),
              bar(1, 0, 2, 'faint'),
              bar(2, 8, 9, 'faint'),
              bar(3, 1, 4, 'blue'),
              bar(4, 2, 3, 'faint'),
              { r: 3, c: 1, tone: 'green', style: 'ring' },
              { r: 3, c: 5, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'opens', value: 'seat 1: +1', tone: 'green' },
              { label: 'closes', value: 'seat 5: −1', tone: 'orange' },
              { label: 'seats', value: '5 − 1 = 4', tone: 'blue' },
            ],
          },
          {
            hint: 'Booking 5–6 opens at seat 5 too. So at seat 5, one booking closes and one opens.',
            marks: [
              bar(0, 5, 6, 'blue'),
              bar(1, 0, 2, 'faint'),
              bar(2, 8, 9, 'faint'),
              bar(3, 1, 4, 'blue'),
              bar(4, 2, 3, 'faint'),
              { r: 3, c: 5, tone: 'orange', style: 'ring' },
              { r: 0, c: 5, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [3, 5], to: [0, 5], tone: 'purple', label: 'seat 5' }],
            board: [
              { label: '1–4', value: 'closes at 5', tone: 'orange' },
              { label: '5–6', value: 'opens at 5', tone: 'green' },
            ],
            say: { text: 'events at the same seat go together', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'events',
      label: 'Ten events',
      title: 'Ten events, sorted by seat',
      tone: 'blue',
      body: [
        'Five bookings make ten events: a [[green|+1]] at each first seat and a [[orange|−1]] one seat after each last seat. Booking 8–9 closes at seat 10, just off the end of the row.',
        'Sort them by seat. Seat 5 has two events, a +1 and a −1.',
      ],
      note: 'The top row is where each event happens, the bottom row what it does.',
      scene: {
        kind: 'array',
        headline: 'Ten events, then sorted',
        showIndex: false,
        rows: [
          { label: 'seat', values: builtP },
          { label: 'change', values: builtD },
        ],
        frames: [
          {
            hint: 'In booking order: 5–6 gives (5, +1) and (7, −1), then 0–2 gives (0, +1) and (3, −1)…',
            marks: builtD.map((d, i): ArrayMarks[number] => ({
              row: 1,
              from: i,
              tone: tone(d),
              style: 'fill',
            })),
          },
          {
            hint: 'Sorted by seat: 0, 1, 2, 3, 4, 5, 5, 7, 8, 10.',
            values: [points, deltas],
            fresh: true,
            marks: [
              ...deltas.map((d, i): ArrayMarks[number] => ({
                row: 1,
                from: i,
                tone: tone(d),
                style: 'fill',
              })),
              { row: 0, from: 5, to: 6, tone: 'purple', style: 'bracket' },
            ],
            say: { text: 'two events share seat 5', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'The usher walks',
      title: 'Count the seats since the last event',
      tone: 'green',
      body: [
        'At each event seat, first look back: if [[blue|active]] (open bookings) is above 0, every seat since the previous event is booked, so covered += seat − previous.',
        'Then apply all the events at this seat, and move previous here.',
      ],
      note: 'The bottom row numbers each seat as it gets counted.',
      scene: {
        kind: 'array',
        headline: 'Look back, then open or close',
        rows: [
          { label: 'event at', values: points, showIndex: false },
          { label: 'change', values: deltas, showIndex: false },
          { label: 'seats', values: blankSeats() },
        ],
        frames: [
          {
            hint: 'Ten sorted events. previous starts at the first event, seat 0. Nothing open yet.',
            pointers: [{ row: 2, at: 0, label: 'prev', tone: 'blue' }],
            board: [
              { label: 'active', value: '0', tone: 'blue' },
              { label: 'covered', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Seat 0: active is 0, so there is nothing to count. Then +1: active = 1.',
            pointers: [{ row: 2, at: 0, label: 'now', tone: 'purple' }],
            marks: handled(0, 0),
            board: [
              { label: 'add', value: 'nothing', tone: 'green' },
              { label: 'active', value: '0 → 1', tone: 'blue' },
              { label: 'covered', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Seat 1: active 1 > 0, so seat 0 is booked: covered += 1 − 0. Then +1: active = 2.',
            values: [points, deltas, counted(1)],
            pointers: [
              { row: 2, at: 0, label: 'prev', tone: 'blue' },
              { row: 2, at: 1, label: 'now', tone: 'purple' },
            ],
            marks: [...handled(1, 1), { row: 2, from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'add', value: '1 − 0 = 1', tone: 'green' },
              { label: 'active', value: '1 → 2', tone: 'blue' },
              { label: 'covered', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Seat 2: count seat 1, covered = 2. Then +1: active = 3, three bookings open.',
            values: [points, deltas, counted(2)],
            pointers: [
              { row: 2, at: 1, label: 'prev', tone: 'blue' },
              { row: 2, at: 2, label: 'now', tone: 'purple' },
            ],
            marks: [...handled(2, 2), { row: 2, from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'add', value: '2 − 1 = 1', tone: 'green' },
              { label: 'active', value: '2 → 3', tone: 'blue' },
              { label: 'covered', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Seat 3: count seat 2 once, though three bookings hold it. covered = 3. −1: active 2.',
            values: [points, deltas, counted(3)],
            pointers: [
              { row: 2, at: 2, label: 'prev', tone: 'blue' },
              { row: 2, at: 3, label: 'now', tone: 'purple' },
            ],
            marks: [...handled(3, 3), { row: 2, from: 0, to: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'add', value: '3 − 2 = 1', tone: 'green' },
              { label: 'active', value: '3 → 2', tone: 'blue' },
              { label: 'covered', value: '3', tone: 'pink' },
            ],
            say: { text: 'a seat is counted once, however many hold it', tone: 'green' },
          },
          {
            hint: 'Seat 4: count seat 3, covered = 4. Then −1: active = 1.',
            values: [points, deltas, counted(4)],
            pointers: [
              { row: 2, at: 3, label: 'prev', tone: 'blue' },
              { row: 2, at: 4, label: 'now', tone: 'purple' },
            ],
            marks: [...handled(4, 4), { row: 2, from: 0, to: 3, tone: 'green', style: 'fill' }],
            board: [
              { label: 'add', value: '4 − 3 = 1', tone: 'green' },
              { label: 'active', value: '2 → 1', tone: 'blue' },
              { label: 'covered', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Seat 5: count seat 4, covered = 5. Two events here: +1 and −1, so active stays 1.',
            values: [points, deltas, counted(5)],
            pointers: [
              { row: 2, at: 4, label: 'prev', tone: 'blue' },
              { row: 2, at: 5, label: 'now', tone: 'purple' },
            ],
            marks: [...handled(5, 6), { row: 2, from: 0, to: 4, tone: 'green', style: 'fill' }],
            board: [
              { label: 'add', value: '5 − 4 = 1', tone: 'green' },
              { label: 'active', value: '1 → 2 → 1', tone: 'blue' },
              { label: 'covered', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'Seat 7: seats 5 and 6 are booked, covered += 7 − 5 = 2 → 7. −1: active = 0.',
            values: [points, deltas, counted(7)],
            pointers: [
              { row: 2, at: 5, label: 'prev', tone: 'blue' },
              { row: 2, at: 7, label: 'now', tone: 'purple' },
            ],
            marks: [...handled(7, 7), { row: 2, from: 0, to: 6, tone: 'green', style: 'fill' }],
            board: [
              { label: 'add', value: '7 − 5 = 2', tone: 'green' },
              { label: 'active', value: '1 → 0', tone: 'blue' },
              { label: 'covered', value: '7', tone: 'pink' },
            ],
          },
          {
            hint: 'Seat 8: active is 0, so seat 7 is empty: add nothing. Then +1: active = 1.',
            pointers: [
              { row: 2, at: 7, label: 'prev', tone: 'blue' },
              { row: 2, at: 8, label: 'now', tone: 'purple' },
            ],
            marks: [
              ...handled(8, 8),
              { row: 2, from: 0, to: 6, tone: 'green', style: 'fill' },
              { row: 2, from: 7, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'add', value: 'nothing', tone: 'red' },
              { label: 'active', value: '0 → 1', tone: 'blue' },
              { label: 'covered', value: '7', tone: 'pink' },
            ],
            say: { text: 'nothing open: seat 7 is free', tone: 'red' },
          },
          {
            hint: 'Seat 10, just past the row: seats 8 and 9 are booked, covered += 2 → 9. −1: active 0.',
            values: [points, deltas, counted(10)],
            pointers: [
              { row: 2, at: 8, label: 'prev', tone: 'blue' },
              { row: 2, at: 10, label: 'now', tone: 'purple' },
            ],
            marks: [
              ...handled(9, 9),
              { row: 2, from: 0, to: 6, tone: 'green', style: 'fill' },
              { row: 2, from: 7, tone: 'red', style: 'cross' },
              { row: 2, from: 8, to: 9, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'add', value: '10 − 8 = 2', tone: 'green' },
              { label: 'active', value: '1 → 0', tone: 'blue' },
              { label: 'covered', value: '9', tone: 'pink' },
            ],
          },
          {
            hint: 'No events left, and active is 0: no booking is still open. covered = 9.',
            marks: [
              { row: 0, from: 0, to: 9, tone: 'faint', style: 'fill' },
              { row: 1, from: 0, to: 9, tone: 'faint', style: 'fill' },
              { row: 2, from: 0, to: 6, tone: 'green', style: 'fill' },
              { row: 2, from: 7, tone: 'red', style: 'cross' },
              { row: 2, from: 8, to: 9, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'active', value: '0', tone: 'blue' },
              { label: 'covered', value: '9', tone: 'pink' },
            ],
            say: { text: '9 seats counted, seat 7 skipped', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Nine booked seats',
      tone: 'pink',
      body: [
        'The usher counted seats [[green|0 to 6]] and seats [[green|8 to 9]]: 7 + 2 = **9** different seats. Only seat 7 is free.',
        'Seats 1, 2 and 3 were held by more than one booking, but each was passed only once.',
      ],
      note: 'Answer: 9. Same as gluing the bookings into blocks.',
      scene: {
        ...givenSeen,
        headline: '9 booked seats',
        frames: [
          {
            hint: 'The seen row numbers the booked seats 1 to 9. Seat 7 stays empty.',
            marks: [
              bar(0, 5, 6, 'faint'),
              bar(1, 0, 2, 'faint'),
              bar(2, 8, 9, 'faint'),
              bar(3, 1, 4, 'faint'),
              bar(4, 2, 3, 'faint'),
              bar(5, 0, 6, 'green'),
              bar(5, 8, 9, 'green'),
            ],
            board: [{ label: 'answer', value: '9', tone: 'pink' }],
            say: { text: 'each seat counted once ✓', tone: 'green' },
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
        'Each booking adds a +1 at Start and a −1 at End + 1. After sorting, the loop takes one seat at a time: count the seats since previous if anything is open, then apply every event at this seat.',
      ],
      note: 'A booking ending at maxInt has no seat after it, so it gets no −1. The last if closes it.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype Interval struct {\n\tStart int\n\tEnd   int\n}\n\ntype coverageEvent struct {\n\tpoint int\n\tdelta int\n}\n\nfunc countRange(ins []Interval) int {\n\tif len(ins) == 0 {\n\t\treturn 0\n\t}\n\tmaxInt := int(^uint(0) >> 1)\n\tevents := make([]coverageEvent, 0, len(ins)*2)\n\tfor _, interval := range ins {\n\t\tevents = append(events, coverageEvent{point: interval.Start, delta: 1})\n\t\tif interval.End < maxInt {\n\t\t\tevents = append(events, coverageEvent{point: interval.End + 1, delta: -1})\n\t\t}\n\t}\n\tsort.Slice(events, func(left, right int) bool {\n\t\treturn events[left].point < events[right].point\n\t})\n\tcovered, active := 0, 0\n\tprevious := events[0].point\n\tfor index := 0; index < len(events); {\n\t\tpoint := events[index].point\n\t\tif active > 0 {\n\t\t\tcovered += point - previous\n\t\t}\n\t\tfor index < len(events) && events[index].point == point {\n\t\t\tactive += events[index].delta\n\t\t\tindex++\n\t\t}\n\t\tprevious = point\n\t}\n\tif active > 0 {\n\t\tcovered += maxInt - previous + 1\n\t}\n\treturn covered\n}\n',
        notes: [
          {
            match: 'if len(ins) == 0',
            note: 'no bookings: no seats',
            tone: 'red',
            role: 'guard',
            why: 'events[0] is read below, which needs at least one booking.',
          },
          {
            match: 'return 0',
            note: 'zero seats covered',
            tone: 'red',
            role: 'guard',
            why: 'Leaves before events[0] is read; the five bookings of the example skip it.',
          },
          {
            match: 'maxInt := int(^uint(0) >> 1)',
            note: 'the biggest int Go can hold',
            tone: 'red',
            role: 'setup',
            why: 'A booking ending at maxInt has no seat after it for the −1, so that case is handled apart.',
          },
          {
            match: 'events := make([]coverageEvent, 0, len(ins)*2)',
            note: 'room for two events per booking',
            tone: 'green',
            role: 'setup',
            why: 'Instead of the reference’s merge of sorted bookings, each booking becomes a +1 and a −1.',
          },
          {
            match: 'for _, interval := range ins',
            note: 'each booking in turn',
            tone: 'green',
            role: 'loop',
            why: 'Every booking adds its own open and close events.',
          },
          {
            match: 'events = append(events, coverageEvent{point: interval.Start, delta: 1})',
            note: '+1 at the first seat',
            tone: 'green',
            role: 'push',
            why: '(0,2) opens at seat 0.',
          },
          {
            match: 'if interval.End < maxInt',
            note: 'End + 1 must not overflow',
            tone: 'red',
            role: 'guard',
            why: 'maxInt + 1 would wrap to a negative seat and break the sort.',
          },
          {
            match: 'events = append(events, coverageEvent{point: interval.End + 1, delta: -1})',
            note: '−1 one seat after the last',
            tone: 'orange',
            role: 'push',
            why: 'Ends are inclusive: (0,2) covers seat 2, so it closes at seat 3.',
          },
          {
            match: 'sort.Slice(events, func(left, right int) bool',
            note: 'line the events up by seat',
            tone: 'purple',
            role: 'sort',
            why: 'The sweep walks seats left to right.',
          },
          {
            match: 'return events[left].point < events[right].point',
            note: 'sort by seat',
            tone: 'purple',
            role: 'compare',
            why: 'Ties don’t matter here: all events at one seat are applied together below.',
          },
          {
            match: 'covered, active := 0, 0',
            note: 'seats counted, bookings open',
            tone: 'blue',
            role: 'setup',
            why: 'Seats are counted only while at least one booking is open.',
          },
          {
            match: 'previous := events[0].point',
            note: 'start at the first event',
            tone: 'blue',
            role: 'setup',
            why: 'Nothing before the first open seat can be covered.',
          },
          {
            match: 'for index := 0; index < len(events);',
            note: 'jump from event seat to event seat',
            tone: 'purple',
            role: 'loop',
            why: 'Seats between events can be counted in one go, so the loop only stops where something changes.',
          },
          {
            match: 'point := events[index].point',
            note: 'the seat of the next event',
            tone: 'purple',
            role: 'lookup',
            why: 'All events at this seat are handled in one step.',
          },
          {
            match: 'if active > 0',
            note: 'is any booking open?',
            tone: 'blue',
            role: 'compare',
            why: 'Seats pass uncounted while nothing is open: at seat 8 the count was 0 since seat 7, so seat 7 is a gap.',
          },
          {
            match: 'covered += point - previous',
            note: 'count the seats since the last event',
            tone: 'green',
            role: 'update',
            why: 'From seat 5 to seat 7 one booking is open, so 2 seats are added.',
          },
          {
            match: 'for index < len(events) && events[index].point == point',
            note: 'every event at this seat together',
            tone: 'purple',
            role: 'loop',
            why: 'At seat 5, (1,4) closes and (5,6) opens; both land before the next gap is measured, so the order of ties never matters.',
          },
          {
            match: 'active += events[index].delta',
            note: 'open or close a booking',
            tone: 'blue',
            role: 'update',
            why: 'The count of open bookings after this seat.',
          },
          {
            match: 'index++',
            note: 'next event',
            tone: 'blue',
            role: 'move',
            why: 'Moves on, and also moves the outer loop forward.',
          },
          {
            match: 'previous = point',
            note: 'counted up to here',
            tone: 'blue',
            role: 'update',
            why: 'The next gap is measured from this seat.',
          },
          {
            match: 'if active > 0',
            note: 'still open after the last event?',
            tone: 'red',
            role: 'guard',
            why: 'Only a booking ending at maxInt never got a −1.',
          },
          {
            match: 'covered += maxInt - previous + 1',
            note: 'still open at the very end: close it',
            tone: 'red',
            role: 'update',
            why: 'Count every seat up to and including maxInt; in the example active is 0, so the total stays [[pink|9]].',
          },
          {
            match: 'return covered',
            note: 'every seat some booking holds',
            tone: 'pink',
            role: 'result',
            why: 'Seats 0–6 and 8–9 add up to [[pink|9]]; seat 7 was a gap and no seat was counted twice.',
          },
        ],
        cost: {
          time: 'sorting 2n events → O(n log n), then one sweep',
          space: 'the 2n events → O(n)',
        },
      },
    },
  ],
};

export default spec;
