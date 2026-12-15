import type {
  ArrayScene,
  GridFrame,
  GridScene,
  ScribbleSpec,
  SpecCell,
  SpecTone,
} from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): n = 2 rooms, meetings A [0,6) B [1,3) C [2,4) D [4,5)
 * E [5,7) F [7,9) → room 1.
 * From the direct-scan Go, instrumented — availableAt (free at) and bookings (bands) per room:
 *   A: room 0 free at 0 ≤ 0 → room 0, 0→6       free at [6 0] bands [1 0]
 *   B: room 0 6 > 1, room 1 0 ≤ 1 → room 1, 1→3 free at [6 3] bands [1 1]
 *   C: 6 > 2, 3 > 2 → none; earliest room 1 (3) → 3→5   [6 5] [1 2]
 *   D: 6 > 4, 5 > 4 → none; earliest room 1 (5) → 5→6   [6 6] [1 3]
 *   E: 6 > 5, 6 > 5 → none; 6 < 6? no → room 0 (6) → 6→8 [8 6] [2 3]
 *   F: room 0 8 > 7, room 1 6 ≤ 7 → room 1, 7→9   [8 9] [2 4]
 * Tally: room 0 = 2, room 1 = 4 → answer 1.
 */

interface Booking {
  room: number;
  from: number;
  to: number;
  tone: SpecTone;
}

const BOOKINGS: Record<string, Booking> = {
  A: { room: 0, from: 0, to: 6, tone: 'pink' },
  B: { room: 1, from: 1, to: 3, tone: 'blue' },
  C: { room: 1, from: 3, to: 5, tone: 'orange' },
  D: { room: 1, from: 5, to: 6, tone: 'purple' },
  E: { room: 0, from: 6, to: 8, tone: 'green' },
  F: { room: 1, from: 7, to: 9, tone: 'teal' },
};

const HOURS = 9;

/** The calendar with these bands written into their hour boxes. */
function timeline(bands: string[]): SpecCell[][] {
  const rows: SpecCell[][] = [Array<SpecCell>(HOURS).fill(''), Array<SpecCell>(HOURS).fill('')];
  for (const band of bands) {
    const b = BOOKINGS[band]!;
    for (let hour = b.from; hour < b.to; hour += 1) rows[b.room]![hour] = band;
  }
  return rows;
}

/** Each band's boxes shaded in its colour. */
function fills(bands: string[]): NonNullable<GridFrame['marks']> {
  return bands.map((band) => {
    const b = BOOKINGS[band]!;
    return { r: b.room, c: b.from, c2: b.to - 1, tone: b.tone, style: 'fill' as const };
  });
}

const calendar = (cells: SpecCell[][]): Omit<GridScene, 'frames' | 'headline'> => ({
  kind: 'grid',
  rowLabels: ['rm 0', 'rm 1'],
  colLabels: Array.from({ length: HOURS }, (_, hour) => String(hour)),
  cells,
});

type Pointers = NonNullable<ArrayScene['frames'][number]['pointers']>;
type Marks = NonNullable<ArrayScene['frames'][number]['marks']>;

const look = (...rooms: number[]): Pointers =>
  rooms.map((at) => ({ row: 0, at, label: 'look', tone: 'blue' as const }));

const busy = (...rooms: number[]): Marks =>
  rooms.map((from) => ({ row: 0, from, tone: 'red' as const, style: 'ring' as const }));

const booked = (room: number, tone: SpecTone): Marks => [
  { row: 0, from: room, tone, style: 'ring' },
  { row: 1, from: room, tone, style: 'fill' },
];

const chips = (band: string, wants: string, gets: string, tone: SpecTone) => [
  { label: `band ${band}`, value: `wants ${wants}` },
  { label: 'gets', value: gets, tone },
];

const notepad: ArrayScene['rows'] = [
  { label: 'free at', values: [0, 0] },
  { label: 'bands', values: [0, 0] },
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-meeting-rooms-iii',
  solution: {
    approachId: 'direct-room-availability-scan',
    label: 'Direct room availability scan',
    file: 'variants/direct-room-availability-scan.go',
  },
  title: 'Meeting Rooms III by scanning rooms',
  kicker: 'Two practice rooms, six bands, and one note per room: when is it free?',
  steps: [
    {
      id: 'story',
      label: 'The music school',
      title: 'Six bands, two practice rooms',
      tone: 'teal',
      body: [
        'A music school has [[teal|2 practice rooms]], numbered 0 and 1. Six bands, A to F, each book a time, like “2 → 4”: from 2 o’clock until 4 o’clock.',
        'The front desk hands out rooms in order of start time. At the end of the day: which room had the **most** bands?',
      ],
      note: 'In the code, the bands are “meetings”. This time the desk simply checks every room, one by one.',
      scene: {
        kind: 'story',
        headline: 'Which room gets used the most?',
        props: [
          {
            icon: 'calendar',
            label: 'Six bands',
            sub: 'each books a time',
            tone: 'purple',
            badge: '6',
          },
          {
            icon: 'building',
            label: 'Front desk',
            sub: '2 practice rooms',
            tone: 'teal',
            badge: '2',
          },
          { icon: 'trophy', label: 'Busiest room', sub: 'most bands played', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'book', tone: 'faint' },
          { from: 1, to: 2, label: 'count', tone: 'faint', dashed: true },
        ],
        footer: 'Bands: A 0→6, B 1→3, C 2→4, D 4→5, E 5→7, F 7→9.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two piles, or look at every room?',
      tone: 'pink',
      body: [
        'The desk’s rules stay the same: take the [[green|lowest-numbered]] free room; if all are busy, [[orange|wait]] for the room that frees first (lowest number on a tie) and keep your length.',
        'The main way keeps two heaps, so the right room is always on top. This way keeps just [[blue|one note per room]], the hour it is free again, and looks along every room for every band.',
      ],
      note: 'Fewer moving parts, more looking: with n rooms, each band can cost about 2n looks instead of a few heap swaps.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find a band its room',
        cards: [
          {
            title: 'Two piles',
            lines: ['free pile: lowest room', 'busy pile: first to free', 'the main way'],
            value: 'log n a band',
            tone: 'blue',
            icon: 'plates',
          },
          {
            title: 'Scan the rooms',
            lines: ['one note per room', 'look at every room', 'for every band'],
            value: 'n a band',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the scan. Both sort the bands first.',
      },
    },
    {
      id: 'key-idea',
      label: 'Two scans',
      title: 'Two scans along the rooms',
      tone: 'orange',
      body: [
        'The desk keeps a notepad: under each room, the hour it is [[blue|free again]], and how many bands it has had.',
        '**Scan 1** walks room 0, 1, 2… and stops at the first room free by the band’s start. None? **Scan 2** walks again for the smallest free-again hour, and the band waits for it.',
      ],
      note: 'Scan 2 only switches to a room that frees **strictly** earlier, so on a tie the lower room keeps it.',
      scene: {
        kind: 'cards',
        headline: 'One note per room, two scans per band',
        cards: [
          {
            title: 'Scan 1',
            lines: ['rooms 0, 1, 2 … in order', 'first one free by the start', 'found? book it'],
            tone: 'green',
            icon: 'door',
          },
          {
            title: 'Scan 2',
            lines: [
              'nothing free? scan again',
              'smallest free-again hour',
              'wait, keep your length',
            ],
            tone: 'orange',
            icon: 'clock',
          },
        ],
        footer: 'Then the room’s note moves to the band’s new end.',
      },
    },
    {
      id: 'walk-1',
      label: 'Bands A, B, C',
      title: 'The first three bands',
      tone: 'green',
      body: [
        'Two boxes, one per room: the small numbers under them are the room numbers. Top row: the hour each room is free again. Bottom row: its bands so far.',
        'The [[blue|look]] arrows show the rooms a scan checks. A [[red|red ring]] is a room still busy at the band’s start.',
      ],
      note: 'C finds both rooms busy, so it waits for room 1 and still plays its full 2 hours.',
      scene: {
        kind: 'array',
        headline: 'The desk’s notepad',
        rows: notepad,
        frames: [
          {
            hint: 'Before any band: both rooms are free from hour 0, and neither has had a band.',
            board: [
              { label: 'rooms', value: '0 and 1' },
              { label: 'all free at', value: 'hour 0', tone: 'green' },
            ],
          },
          {
            hint: 'A wants 0 → 6. Scan 1: room 0 is free at 0, and 0 ≤ 0. Take it! Room 0: free at 6.',
            values: [
              [6, 0],
              [1, 0],
            ],
            pointers: look(0),
            marks: booked(0, 'pink'),
            board: chips('A', '0 → 6', 'room 0, 0 → 6', 'pink'),
          },
          {
            hint: 'B wants 1 → 3. Room 0 is free at 6: too late. Room 1 is free at 0 ≤ 1. Take it!',
            values: [
              [6, 3],
              [1, 1],
            ],
            pointers: look(0, 1),
            marks: [...busy(0), ...booked(1, 'blue')],
            board: chips('B', '1 → 3', 'room 1, 1 → 3', 'blue'),
          },
          {
            hint: 'C wants 2 → 4. Room 0 frees at 6, room 1 at 3. Both too late: no free room!',
            pointers: look(0, 1),
            marks: busy(0, 1),
            board: [
              { label: 'band C', value: 'wants 2 → 4' },
              { label: 'free room', value: 'none', tone: 'red' },
            ],
          },
          {
            hint: 'Scan 2: the smallest free-again hour is 3, in room 1. C waits and plays 3 → 5.',
            values: [
              [6, 5],
              [1, 2],
            ],
            pointers: [{ row: 0, at: 1, label: 'first', tone: 'orange' }],
            marks: booked(1, 'orange'),
            board: chips('C', '2 → 4', 'room 1, 3 → 5', 'orange'),
            say: { text: 'C waits 1 hour and keeps its 2 hours: 3 → 5', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk-2',
      label: 'Bands D, E, F',
      title: 'A tie, then a free room again',
      tone: 'purple',
      body: [
        'D finds both rooms busy and waits for room 1. Then E finds both rooms free again at 6: a **tie**. Scan 2 only moves to a room that is strictly earlier, so room 0 keeps it.',
        'By the time F arrives at 7, room 1 is free again, and scan 1 finds it.',
      ],
      note: 'Room 1 got B, C, D and F. Room 0 got only A and E, because A sat in it for 6 hours.',
      scene: {
        kind: 'array',
        headline: 'The desk’s notepad',
        rows: [
          { label: 'free at', values: [6, 5] },
          { label: 'bands', values: [1, 2] },
        ],
        frames: [
          {
            hint: 'D wants 4 → 5. Room 0 frees at 6, room 1 at 5. Both too late.',
            pointers: look(0, 1),
            marks: busy(0, 1),
            board: [
              { label: 'band D', value: 'wants 4 → 5' },
              { label: 'free room', value: 'none', tone: 'red' },
            ],
          },
          {
            hint: 'Scan 2: room 1 frees first, at 5. D waits and plays its 1 hour: 5 → 6.',
            values: [
              [6, 6],
              [1, 3],
            ],
            pointers: [{ row: 0, at: 1, label: 'first', tone: 'orange' }],
            marks: booked(1, 'purple'),
            board: chips('D', '4 → 5', 'room 1, 5 → 6', 'purple'),
          },
          {
            hint: 'E wants 5 → 7. Both rooms are free again at 6: too late for 5.',
            pointers: look(0, 1),
            marks: busy(0, 1),
            board: [
              { label: 'band E', value: 'wants 5 → 7' },
              { label: 'free room', value: 'none', tone: 'red' },
            ],
          },
          {
            hint: 'Scan 2: room 1 at 6 is not earlier than room 0 at 6. Tie: room 0 wins. E plays 6 → 8.',
            values: [
              [8, 6],
              [2, 3],
            ],
            pointers: [{ row: 0, at: 0, label: 'first', tone: 'orange' }],
            marks: booked(0, 'green'),
            board: chips('E', '5 → 7', 'room 0, 6 → 8', 'green'),
            say: { text: '6 < 6? no, so the lower room keeps the tie', tone: 'green' },
          },
          {
            hint: 'F wants 7 → 9. Room 0 frees at 8: too late. Room 1 frees at 6 ≤ 7. Take it!',
            values: [
              [8, 9],
              [2, 4],
            ],
            pointers: look(0, 1),
            marks: [...busy(0), ...booked(1, 'teal')],
            board: chips('F', '7 → 9', 'room 1, 7 → 9', 'teal'),
            say: { text: 'tally: room 0 has 2 bands, room 1 has 4', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The busiest room',
      title: 'Count the bands in each room',
      tone: 'pink',
      body: [
        'The tally row says room 0: 2 bands, room 1: [[pink|4 bands]]. The last scan keeps the room with the most, and only switches on **more**, so a tie would keep the lower number.',
        'Here is the whole day the notes describe: room 1 had B, C, D and F. The answer is **room 1**.',
      ],
      note: 'Answer: 1. The same booking plan as the two-heap way.',
      scene: {
        ...calendar(timeline(['A', 'B', 'C', 'D', 'E', 'F'])),
        headline: 'The whole day',
        frames: [
          {
            hint: 'Room 1’s row holds four bands: B, C, D and F. Room 0’s holds two: A and E.',
            marks: [
              ...fills(['A', 'B', 'C', 'D', 'E', 'F']),
              { r: 1, c: 1, c2: 8, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'room 0', value: '2 bands' },
              { label: 'room 1', value: '4 bands', tone: 'pink' },
              { label: 'answer', value: 'room 1', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many looks',
      title: 'Every band looks at every room',
      tone: 'red',
      body: [
        'With 2 rooms the scans are short. But each band may look at **every** room, and twice when all are busy.',
        'A school with 100 rooms and 100,000 bands means millions of looks. The two heaps of the main way answer each band with a few swaps instead.',
      ],
      note: 'The scan is still a fine choice when there are only a handful of rooms: simple code, nothing to keep in order.',
      scene: {
        kind: 'growth',
        headline: 'Scan 1 at worst: rooms × bands looks',
        rows: [
          { left: '2 × 6', right: '12 looks' },
          { left: '100 × 1,000', right: '100,000 looks' },
          { left: '100 × 100,000', right: '10 million looks' },
        ],
        mood: 'worried',
        footer: 'And scan 2 can double that when every room is busy.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'availableAt is the top row of the notepad (free again at), and bookings is the bottom row (the tally). Here n is the number of rooms.',
      ],
      note: 'room = -1 means “scan 1 found nothing”: then scan 2 runs.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc mostBooked(n int, meetings [][]int) int {\n\tsort.Slice(meetings, func(i, j int) bool {\n\t\tif meetings[i][0] == meetings[j][0] {\n\t\t\treturn meetings[i][1] < meetings[j][1]\n\t\t}\n\t\treturn meetings[i][0] < meetings[j][0]\n\t})\n\tavailableAt := make([]int, n)\n\tbookings := make([]int, n)\n\tfor _, meeting := range meetings {\n\t\tstart, end := meeting[0], meeting[1]\n\t\troom := -1\n\t\tfor candidate := 0; candidate < n; candidate++ {\n\t\t\tif availableAt[candidate] <= start {\n\t\t\t\troom = candidate\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t\tactualStart := start\n\t\tif room == -1 {\n\t\t\troom = 0\n\t\t\tfor candidate := 1; candidate < n; candidate++ {\n\t\t\t\tif availableAt[candidate] < availableAt[room] {\n\t\t\t\t\troom = candidate\n\t\t\t\t}\n\t\t\t}\n\t\t\tactualStart = availableAt[room]\n\t\t}\n\t\tavailableAt[room] = actualStart + (end - start)\n\t\tbookings[room]++\n\t}\n\tmostUsed := 0\n\tfor room := 1; room < n; room++ {\n\t\tif bookings[room] > bookings[mostUsed] {\n\t\t\tmostUsed = room\n\t\t}\n\t}\n\treturn mostUsed\n}\n',
        notes: [
          {
            match: 'sort.Slice(meetings, func(i, j int) bool {',
            note: 'bands in order of start time',
            tone: 'purple',
            role: 'sort',
            why: 'The desk hands out rooms in start order, so the bookings are sorted first.',
          },
          {
            match: 'if meetings[i][0] == meetings[j][0] {',
            note: 'same start?',
            tone: 'purple',
            role: 'compare',
            why: 'Starts are unique in the rules, but a tie-break keeps the order fixed anyway.',
          },
          {
            match: 'return meetings[i][1] < meetings[j][1]',
            note: 'then the earlier end first',
            tone: 'purple',
            role: 'compare',
            why: 'A clear rule for ties keeps the sort predictable.',
          },
          {
            match: 'return meetings[i][0] < meetings[j][0]',
            note: 'earlier start first',
            tone: 'purple',
            role: 'compare',
            why: 'Band A at 0 goes before band B at 1, and so on.',
          },
          {
            match: 'availableAt := make([]int, n)',
            note: 'one note per room: free again at',
            tone: 'blue',
            role: 'setup',
            why: "One plain note per room replaces the main way's two heaps; every room starts free at 0.",
          },
          {
            match: 'bookings := make([]int, n)',
            note: 'the tally: bands per room',
            tone: 'pink',
            role: 'setup',
            why: 'The answer is the room with the most bands, so each room counts its bands.',
          },
          {
            match: 'for _, meeting := range meetings {',
            note: 'one band at a time',
            tone: 'purple',
            role: 'loop',
            why: 'Each band takes a room before the next band asks.',
          },
          {
            match: 'start, end := meeting[0], meeting[1]',
            note: "the band's booking",
            tone: 'purple',
            role: 'setup',
            why: 'The length end − start is kept even if the band has to wait.',
          },
          {
            match: 'room := -1',
            note: 'no room found yet',
            tone: 'purple',
            role: 'setup',
            why: '−1 means scan 1 found nothing free.',
          },
          {
            match: 'for candidate := 0; candidate < n; candidate++ {',
            note: 'scan 1: room 0, 1, 2…',
            tone: 'green',
            role: 'loop',
            why: 'Walking from room 0 up means the first free room found is the lowest-numbered one.',
          },
          {
            match: 'if availableAt[candidate] <= start {',
            note: 'scan 1: free by the start?',
            tone: 'green',
            role: 'compare',
            why: 'A room free at or before the start can take the band right away.',
          },
          {
            match: 'room = candidate',
            note: 'the first free room is the lowest',
            tone: 'green',
            role: 'update',
            why: 'This is the room the rules pick.',
          },
          {
            match: 'break',
            note: 'stop scanning',
            tone: 'green',
            role: 'move',
            why: "Higher rooms don't matter once a free one is found.",
          },
          {
            match: 'actualStart := start',
            note: 'the band starts on time…',
            tone: 'orange',
            role: 'setup',
            why: '…unless every room is busy, when it must wait.',
          },
          {
            match: 'if room == -1 {',
            note: 'nothing free: scan 2',
            tone: 'orange',
            role: 'branch',
            why: 'When every room is busy, the band waits for the room that frees first.',
          },
          {
            match: 'room = 0',
            note: 'guess room 0 first',
            tone: 'orange',
            role: 'setup',
            why: 'The search starts at the lowest room so ties stay with it.',
          },
          {
            match: 'for candidate := 1; candidate < n; candidate++ {',
            note: 'look at every other room',
            tone: 'orange',
            role: 'loop',
            why: "A second walk over all rooms — the extra cost the main way's heap avoids.",
          },
          {
            match: 'if availableAt[candidate] < availableAt[room] {',
            note: 'strictly earlier? a tie keeps the lower room',
            tone: 'orange',
            role: 'compare',
            why: 'Only a strictly earlier free time moves the pick, so on a tie the lower number wins.',
          },
          {
            match: 'room = candidate',
            note: 'this room frees sooner',
            tone: 'orange',
            role: 'update',
            why: 'Remember the earliest-freeing room so far.',
          },
          {
            match: 'actualStart = availableAt[room]',
            note: 'wait until that room is free',
            tone: 'orange',
            role: 'update',
            why: 'D waits for room 1 to come free instead of starting at its booked time.',
          },
          {
            match: 'availableAt[room] = actualStart + (end - start)',
            note: "keep the band's length",
            tone: 'orange',
            role: 'store',
            why: 'A band that waits still plays its full length, so the room is busy until the delayed end.',
          },
          {
            match: 'bookings[room]++',
            note: 'one more band in this room',
            tone: 'pink',
            role: 'update',
            why: 'Room 1 ends the day with B, C, D and F.',
          },
          {
            match: 'mostUsed := 0',
            note: 'best room so far: room 0',
            tone: 'pink',
            role: 'setup',
            why: 'Starting at room 0 means a tie keeps the lowest number.',
          },
          {
            match: 'for room := 1; room < n; room++ {',
            note: 'check every other room',
            tone: 'pink',
            role: 'loop',
            why: "Compare each room's tally against the best so far.",
          },
          {
            match: 'if bookings[room] > bookings[mostUsed] {',
            note: 'only more wins: a tie keeps the lower room',
            tone: 'pink',
            role: 'compare',
            why: 'The rules ask for the lowest-numbered room among the busiest.',
          },
          {
            match: 'mostUsed = room',
            note: 'new busiest room',
            tone: 'pink',
            role: 'update',
            why: 'Room 1 with 4 bands beats room 0 with 2.',
          },
          {
            match: 'return mostUsed',
            note: 'gives: room 1',
            tone: 'pink',
            role: 'result',
            why: 'The same answer as the two heaps, found by scanning every room.',
          },
        ],
        cost: {
          time: 'sort, then scan all n rooms per band → O(m log m + m·n)',
          space: 'a note and a tally per room, plus the sort → O(m + n)',
        },
      },
    },
  ],
};

export default spec;
