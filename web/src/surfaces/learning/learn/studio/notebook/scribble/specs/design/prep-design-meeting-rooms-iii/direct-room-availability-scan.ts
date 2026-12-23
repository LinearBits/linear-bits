import type {
  ArrayScene,
  GridFrame,
  GridScene,
  ScribbleSpec,
  SpecCell,
  SpecTone,
} from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-design-meeting-rooms-iii/direct-room-availability-scanPart2';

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
    ...stepsPart2,
  ],
};

export default spec;
