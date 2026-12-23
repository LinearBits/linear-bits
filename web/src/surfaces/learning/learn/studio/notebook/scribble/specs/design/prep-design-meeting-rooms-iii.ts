import type {
  GridFrame,
  GridScene,
  ScribbleSpec,
  SpecCell,
  SpecTone,
} from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-design-meeting-rooms-iii/stepsPart2';

/*
 * Example: n = 2 rooms, meetings A [0,6) B [1,3) C [2,4) D [4,5) E [5,7) F [7,9) → room 1.
 * From the catalog solution, one line per booking. The walk's chips show the piles as the desk
 * sees them when each band arrives (done rooms already moved back), then the booking:
 *   A → room 0, runs 0→6 (free pile 0 1 → takes 0; busy pile empty)
 *   B → room 1, runs 1→3 (free pile 1; busy top (6, room 0))
 *   C → room 1, waits for (3, room 1), runs 3→5
 *   D → room 1, waits for (5, room 1), runs 5→6
 *   E → room 0, busy tops tie at 6 → lower room 0, runs 6→8
 *   F → at 7, (6, room 1) moves to the free pile → room 1, runs 7→9
 * Tally: room 0 = 2 (A E), room 1 = 4 (B C D F) → answer 1.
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

/** Each band's boxes shaded in its colour; the newest band also circled. */
function fills(bands: string[], newest?: string): NonNullable<GridFrame['marks']> {
  const marks: NonNullable<GridFrame['marks']> = bands.map((band) => {
    const b = BOOKINGS[band]!;
    return { r: b.room, c: b.from, c2: b.to - 1, tone: b.tone, style: 'fill' as const };
  });
  if (newest) {
    const b = BOOKINGS[newest]!;
    marks.push({ r: b.room, c: b.from, c2: b.to - 1, tone: b.tone, style: 'ring' });
  }
  return marks;
}

const calendar = (cells: SpecCell[][]): Omit<GridScene, 'frames' | 'headline'> => ({
  kind: 'grid',
  rowLabels: ['rm 0', 'rm 1'],
  colLabels: Array.from({ length: HOURS }, (_, hour) => String(hour)),
  cells,
});

/** What the desk sees when the band arrives (after done rooms move back), then the booking. */
const chips = (band: string, free: string, busyTop: string) => {
  const b = BOOKINGS[band]!;
  return [
    { label: 'free pile', value: free, tone: 'green' as const },
    { label: 'busy top', value: busyTop, tone: 'orange' as const },
    { label: 'gets', value: `room ${b.room}, ${b.from} → ${b.to}`, tone: b.tone },
  ];
};

const spec: ScribbleSpec = {
  itemId: 'prep-design-meeting-rooms-iii',
  title: 'How Meeting Rooms III works',
  kicker: 'Two practice rooms, six bands, a free pile, a busy pile, and a tally',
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
      note: 'In the code, the bands are “meetings”, and each start time is different.',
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
      id: 'rules',
      label: 'The desk’s rules',
      title: 'Three rules at the front desk',
      tone: 'blue',
      body: [
        'A band arrives at its start time. If a room is free, it gets the [[green|lowest-numbered]] free room.',
        'If every room is busy, the band [[orange|waits]] for the room that frees up first. If two free up together, it takes the lowest number. It still plays for its full length.',
      ],
      note: 'The answer is the room with the most bands. If two rooms tie, the lower number wins.',
      scene: {
        kind: 'cards',
        headline: 'Three rules at the front desk',
        cards: [
          {
            title: 'Free room?',
            lines: ['yes: take the', 'lowest-numbered', 'free room'],
            tone: 'green',
            icon: 'door',
          },
          {
            title: 'All busy?',
            lines: ['wait for the room', 'that frees first', 'keep your length'],
            tone: 'orange',
            icon: 'clock',
          },
          {
            title: 'At the end',
            lines: ['which room had', 'the most bands?', 'tie: lower number'],
            tone: 'pink',
            icon: 'trophy',
          },
        ],
        footer: 'The function is mostBooked(n, meetings).',
      },
    },
    {
      id: 'slow-way',
      label: 'The slow way',
      title: 'Check every room for every band?',
      tone: 'red',
      body: [
        'The tempting way: for each band, walk past **every** room to find the lowest free one — or, if all are busy, the one that frees first.',
        'Two rooms is easy. But a school with 100 rooms and 100,000 bands means 10 million looks.',
      ],
      note: 'Each band only wants one room: the lowest free one, or the first to free up. Can we keep those ready?',
      scene: {
        kind: 'growth',
        headline: 'Looks = rooms × bands',
        rows: [
          { left: '2 × 6', right: '12 looks' },
          { left: '100 × 1,000', right: '100,000 looks' },
          { left: '100 × 100,000', right: '10 million looks' },
        ],
        mood: 'worried',
        footer: 'Most of those looks find a busy room. Wasted effort.',
      },
    },
    {
      id: 'piles',
      label: 'Two piles',
      title: 'Two piles keep the answer on top',
      tone: 'green',
      body: [
        'A **heap** is a pile where the smallest one is always on top. Adding to it, or taking its top, needs only a few swaps, even for a huge pile.',
        'The [[green|free pile]] holds empty rooms: lowest number on top. The [[orange|busy pile]] holds busy rooms with the time each frees up: earliest on top.',
        'Before each band, every busy room that is done by its start time moves to the free pile.',
      ],
      note: 'Two rooms freeing at the same time? The busy pile puts the lower room number on top.',
      scene: {
        kind: 'cards',
        headline: 'Two heaps: the right room is always on top',
        cards: [
          {
            title: 'Free pile',
            lines: ['empty rooms', 'lowest number on top', 'a free room? take the top'],
            tone: 'green',
            icon: 'plates',
          },
          {
            title: 'Busy pile',
            lines: ['busy rooms + finish time', 'earliest finish on top', 'all busy? take the top'],
            tone: 'orange',
            icon: 'plates',
          },
        ],
        footer: 'Done by the start time? Busy pile → free pile.',
      },
    },
    {
      id: 'wait-rule',
      label: 'The waiting rule',
      title: 'A waiting band keeps its length',
      tone: 'orange',
      body: [
        'Band C wants 2 → 4: that’s [[orange|2 hours]]. But at 2 o’clock both rooms are busy, and room 1 is the first to free up, at 3.',
        'The classic mistake is to keep C’s end time and give it only 3 → 4. The rule says C keeps its **length**: it starts at 3, so it ends at 3 + 2 = 5.',
      ],
      note: 'New end = the time the room frees up + the band’s length (end − start).',
      scene: {
        kind: 'cards',
        headline: 'C waits until 3. When does it end?',
        cards: [
          {
            title: 'Keep the end',
            lines: ['C wanted 2 → 4', 'starts at 3, ends at 4', 'only 1 hour: wrong!'],
            value: '3 → 4',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'Keep the length',
            lines: ['C wanted 2 hours', 'starts at 3', 'so it ends at 5'],
            value: '3 → 5',
            tone: 'green',
            icon: 'calendar',
            wins: true,
          },
        ],
        footer: 'Waiting moves the whole booking later.',
      },
    },
    {
      id: 'walk-1',
      label: 'Bands A, B, C',
      title: 'The first three bands',
      tone: 'green',
      body: [
        'Each box is one hour in one room. A band playing 3 → 5 fills boxes 3 and 4: at 5 the room is free again. Each frame is one band at the desk.',
        'The chips show the two piles as the desk sees them when the band arrives. The circled band is the one just booked.',
      ],
      note: 'When C arrives, the free pile is empty, so C waits for the busy pile’s top.',
      scene: {
        ...calendar(timeline([])),
        headline: 'Hours 0 to 8, two rooms',
        frames: [
          {
            hint: 'A wants 0 → 6. Free pile: rooms 0 and 1. The top is room 0, so A gets room 0.',
            values: timeline(['A']),
            marks: fills(['A'], 'A'),
            board: chips('A', 'rooms 0, 1', 'empty'),
          },
          {
            hint: 'B wants 1 → 3. Room 1 is the only room in the free pile. B takes it.',
            values: timeline(['A', 'B']),
            marks: fills(['A', 'B'], 'B'),
            board: chips('B', 'room 1', 'room 0 at 6'),
          },
          {
            hint: 'C wants 2 → 4. No free room! Busy pile’s top: room 1, free at 3. C waits.',
            values: timeline(['A', 'B', 'C']),
            marks: fills(['A', 'B', 'C'], 'C'),
            board: chips('C', 'empty', 'room 1 at 3'),
            say: { text: 'C waits 1 hour and keeps its 2 hours: 3 → 5', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk-2',
      label: 'Bands D, E, F',
      title: 'A tie, then a room comes back',
      tone: 'purple',
      body: [
        'D waits too. Then E finds both rooms freeing up at 6 — a **tie**, so the lower number, room 0, wins.',
        'By the time F arrives at 7, room 1 is done, so it moves from the [[orange|busy pile]] to the [[green|free pile]], and F takes it.',
      ],
      note: 'Room 1 got B, C, D and F. Room 0 got only A and E, because A sat in it for 6 hours.',
      scene: {
        ...calendar(timeline(['A', 'B', 'C'])),
        headline: 'Hours 0 to 8, two rooms',
        frames: [
          {
            hint: 'D wants 4 → 5. All busy. Room 1 frees first, at 5, so D waits 1 hour.',
            values: timeline(['A', 'B', 'C', 'D']),
            marks: fills(['A', 'B', 'C', 'D'], 'D'),
            board: chips('D', 'empty', 'room 1 at 5'),
            say: { text: 'D waits 1 hour and plays its 1 hour: 5 → 6', tone: 'purple' },
          },
          {
            hint: 'E wants 5 → 7. Both rooms free up at 6 — a tie! The lower number wins: room 0.',
            values: timeline(['A', 'B', 'C', 'D', 'E']),
            marks: fills(['A', 'B', 'C', 'D', 'E'], 'E'),
            board: chips('E', 'empty', 'room 0 at 6'),
            say: { text: 'E waits 1 hour and keeps its 2 hours: 6 → 8', tone: 'green' },
          },
          {
            hint: 'F wants 7 → 9. Room 1 finished at 6: it moves to the free pile. F takes room 1.',
            values: timeline(['A', 'B', 'C', 'D', 'E', 'F']),
            marks: fills(['A', 'B', 'C', 'D', 'E', 'F'], 'F'),
            board: chips('F', 'room 1', 'room 0 at 8'),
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
        'Room 0 had A and E. Room 1 had B, C, D and F. Room 1 had [[pink|4 bands]], so the answer is **room 1**.',
        'Room 0 was busy for longer (8 hours vs 7), but the question counts bands, not hours.',
      ],
      note: 'Answer: 1.',
      scene: {
        ...calendar(timeline(['A', 'B', 'C', 'D', 'E', 'F'])),
        headline: 'The whole day',
        frames: [
          {
            hint: 'Room 1’s row holds four bands: B, C, D and F.',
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
