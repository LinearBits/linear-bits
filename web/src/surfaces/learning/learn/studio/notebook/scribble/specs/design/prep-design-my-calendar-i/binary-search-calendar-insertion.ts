import type { ArrayFrame, ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): book(2,5) Ann, (6,9) Ben, (4,7) Cat, (5,6) Dan,
 * (1,10) Eve, (0,2) Fay → true, true, false, true, false, true.
 * From the binary-search Go, instrumented (sort.Search probes, then the two neighbours):
 *   Ann: empty → spot 0, insert → [2–5]
 *   Ben: mid 0 (2 ≥ 6? no) → spot 1; left 2–5 ends 5 > 6? no → [2–5 6–9]
 *   Cat: mid 1 (6 ≥ 4 yes, hi 1), mid 0 (2 ≥ 4 no, lo 1) → spot 1;
 *        right 6–9 starts 6 < 7 → false (left 2–5 is never checked)
 *   Dan: spot 1; right 6 < 6? no; left 5 > 5? no → insert, 6–9 slides → [2–5 5–6 6–9]
 *   Eve: mid 1 (yes), mid 0 (yes) → spot 0; right 2–5 starts 2 < 10 → false
 *   Fay: spot 0; right 2 < 2? no; no left → insert, all slide → [0–2 2–5 5–6 6–9]
 */

const _ = '';

type Pointers = NonNullable<ArrayFrame['pointers']>;

const spot = (at: number): Pointers => [{ at, label: 'spot', tone: 'purple' }];

const halving = (lo: number, hi: number, mid?: number): Pointers => [
  { at: lo, label: 'lo', tone: 'blue' },
  ...(mid === undefined ? [] : [{ at: mid, label: 'mid', tone: 'purple' as const }]),
  { at: hi, label: 'hi', tone: 'orange' },
];

const afterBen: ArrayScene['rows'] = [{ label: 'sorted', values: ['2–5', '6–9', _, _] }];

const spec: ScribbleSpec = {
  itemId: 'prep-design-my-calendar-i',
  solution: {
    approachId: 'binary-search-calendar-insertion',
    label: 'Binary-search calendar insertion',
    file: 'variants/binary-search-calendar-insertion.go',
  },
  title: 'My Calendar I by a sorted list',
  kicker: 'Keep the treehouse bookings in order, and check only the two next to you',
  steps: [
    {
      id: 'story',
      label: 'The treehouse',
      title: 'One treehouse, many friends',
      tone: 'teal',
      body: [
        'The treehouse fits [[teal|one group at a time]]. Friends book it on a calendar of hours numbered 0 to 9.',
        'Ann asks for **2 to 5**: she arrives at 2 and leaves at 5, so she gets the hours 2, 3 and 4. If nobody else is there then, say yes and write it down. If it clashes, say no.',
      ],
      note: 'Leaving at 5 while the next friend arrives at 5 is fine. Touching is not a clash.',
      scene: {
        kind: 'story',
        headline: 'Can I have the treehouse from 2 to 5?',
        props: [
          { icon: 'person', label: 'A friend asks', sub: 'from 2 to 5?', tone: 'pink' },
          {
            icon: 'calendar',
            label: 'The calendar',
            sub: 'hours 0 to 9',
            tone: 'teal',
            badge: '10',
          },
          { icon: 'house', label: 'Treehouse', sub: 'one group only', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'asks', tone: 'faint' },
          { from: 1, to: 2, label: 'yes or no', tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep the bookings sorted by start time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Check everyone, or just two?',
      tone: 'pink',
      body: [
        'The main way keeps the bookings in the order they came, and asks every one of them two questions: do you start before I end, and end after I start?',
        'This way keeps the list [[green|sorted by start time]]. It halves the list to find the new booking’s spot, then asks only the [[purple|two neighbours]] of that spot.',
        'Fewer checks, but writing a booking into the middle slides every later one along, so one booking can still cost n moves.',
      ],
      note: 'Same answers. Two checks instead of n, plus a slide.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to spot a clash',
        cards: [
          {
            title: 'Check them all',
            lines: ['walk the whole list', 'two questions each', 'the main way'],
            value: 'n checks',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Sorted list',
            lines: ['keep bookings sorted', 'halve to find your spot', 'check just 2 neighbours'],
            value: '2 checks',
            tone: 'green',
            icon: 'calendar',
            wins: true,
          },
        ],
        footer: 'Here we follow the sorted list.',
      },
    },
    {
      id: 'neighbours',
      label: 'Two neighbours',
      title: 'Only your two neighbours can clash',
      tone: 'orange',
      body: [
        'The list is kept **sorted** by start time, and no two bookings in it overlap. A new ask belongs at one spot: just after everyone who starts earlier.',
        'Only the bookings on each side of that spot can clash. Anyone further right starts even later; anyone further left ends even sooner.',
      ],
      note: 'The code checks the right neighbour first. One clash is enough to say false.',
      scene: {
        kind: 'cards',
        headline: 'Two questions, two neighbours',
        cards: [
          {
            title: 'Right neighbour',
            lines: ['the booking at my spot', 'starts before I end?', 'yes → clash'],
            tone: 'orange',
            icon: 'flag',
          },
          {
            title: 'Left neighbour',
            lines: ['the booking just before', 'ends after I start?', 'yes → clash'],
            tone: 'blue',
            icon: 'flag',
          },
        ],
        footer: 'Both answers no? Slide in and say true.',
      },
    },
    {
      id: 'walk-1',
      label: 'Ann and Ben',
      title: 'The first two friends',
      tone: 'green',
      body: [
        'Each box holds one booking, start–end, and the boxes stay in order of start time. The [[purple|spot]] arrow shows where the new ask belongs.',
        'A new booking is shaded [[green|green]]. A neighbour that was checked gets a [[blue|blue ring]].',
      ],
      note: 'Ben’s spot is past the last booking, so he has no right neighbour, only a left one.',
      scene: {
        kind: 'array',
        headline: 'The sorted list',
        rows: [{ label: 'sorted', values: [_, _, _, _] }],
        frames: [
          {
            hint: 'Constructor(): a brand-new calendar. The list is empty.',
            board: [
              { label: 'call', value: 'Constructor()', tone: 'purple' },
              { label: 'gives', value: 'an empty list', tone: 'purple' },
            ],
          },
          {
            hint: 'Ann asks 2–5. The list is empty, so her spot is 0 and nobody can clash. Write it.',
            values: [['2–5', _, _, _]],
            pointers: spot(0),
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'book(2, 5)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'Ben asks 6–9: spot 1, after 2–5. Left neighbour 2–5 ends at 5, not after 6. Write it.',
            values: [['2–5', '6–9', _, _]],
            pointers: spot(1),
            marks: [
              { from: 0, tone: 'blue', style: 'ring' },
              { from: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'book(6, 9)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'left 2–5', value: 'ends 5: ok', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'halving',
      label: 'Halve to find Cat',
      title: 'Cat’s spot, found by halving',
      tone: 'purple',
      body: [
        'To find the spot, peek at the [[purple|middle]] booking. Starts at or after the new start? The spot is here or to the left. Starts earlier? The spot is to the right.',
        'Each peek throws away half of what is left, like looking up a word in a dictionary.',
      ],
      note: '**lo** is the first box still in play; **hi** is one past the last. They meet at the spot.',
      scene: {
        kind: 'array',
        headline: 'Cat asks for 4 to 7',
        rows: afterBen,
        frames: [
          {
            hint: 'Find the first booking that starts at 4 or later. lo = 0, hi = 2 (one past the end).',
            pointers: halving(0, 2),
            marks: [{ from: 0, to: 1, tone: 'teal', style: 'bracket' }],
            board: [
              { label: 'call', value: 'book(4, 7)', tone: 'blue' },
              { label: 'looking for', value: 'start ≥ 4', tone: 'purple' },
            ],
          },
          {
            hint: 'Middle is box 1: 6–9 starts at 6. 6 ≥ 4, so the spot is box 1 or left of it: hi = 1.',
            pointers: halving(0, 2, 1),
            marks: [{ from: 1, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'call', value: 'book(4, 7)', tone: 'blue' },
              { label: 'peek', value: '6 ≥ 4: yes', tone: 'purple' },
            ],
            say: { text: 'starts late enough → hi = 1', tone: 'orange' },
          },
          {
            hint: 'Middle of 0..0 is box 0: 2–5 starts at 2. 2 < 4, too early, so lo = 1.',
            pointers: halving(0, 1, 0),
            marks: [{ from: 0, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'call', value: 'book(4, 7)', tone: 'blue' },
              { label: 'peek', value: '2 ≥ 4: no', tone: 'purple' },
            ],
            say: { text: 'too early → lo = 1', tone: 'blue' },
          },
          {
            hint: 'lo meets hi at 1: Cat’s spot is box 1. Its right neighbour, 6–9, is checked first.',
            pointers: spot(1),
            marks: [{ from: 1, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'call', value: 'book(4, 7)', tone: 'blue' },
              { label: 'spot', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Right neighbour 6–9 starts at 6, before Cat ends at 7. Clash! Nothing is written.',
            pointers: spot(1),
            marks: [{ from: 1, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'book(4, 7)', tone: 'blue' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
            say: { text: 'one clash is enough: 2–5 is not even checked', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk-2',
      label: 'Dan, Eve and Fay',
      title: 'Slide in, or bump a neighbour',
      tone: 'green',
      body: [
        'Dan and Fay fit, so they are written into their spot, and every booking to the right [[teal|slides one box along]] to make room.',
        'Eve’s spot is box 0, and her right neighbour already starts inside her hours.',
      ],
      note: 'Fay’s spot is the very front, so all three bookings slide. That slide is the slow part of this way.',
      scene: {
        kind: 'array',
        headline: 'The sorted list',
        rows: afterBen,
        frames: [
          {
            hint: 'Before Dan: 2–5 and 6–9 are booked, in order of start time.',
            board: [{ label: 'list', value: '2–5, 6–9', tone: 'teal' }],
          },
          {
            hint: 'Dan asks 5–6: spot 1. Right 6–9 starts at 6, not before 6. Left 2–5 ends at 5: ok.',
            pointers: spot(1),
            marks: [
              { from: 0, tone: 'blue', style: 'ring' },
              { from: 1, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'book(5, 6)', tone: 'blue' },
              { label: 'right 6–9', value: '6 < 6? no', tone: 'blue' },
              { label: 'left 2–5', value: '5 > 5? no', tone: 'blue' },
            ],
          },
          {
            hint: 'No clash! 6–9 slides one box right, and 5–6 goes into box 1.',
            values: [['2–5', '5–6', '6–9', _]],
            pointers: spot(1),
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            hops: [{ from: 1, to: 2, tone: 'teal', label: 'slide' }],
            board: [
              { label: 'call', value: 'book(5, 6)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'Eve asks 1–10: spot 0. Right neighbour 2–5 starts at 2, before 10. Clash!',
            pointers: spot(0),
            marks: [{ from: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'book(1, 10)', tone: 'blue' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'Fay asks 0–2: spot 0. Right 2–5 starts at 2, not before 2. No left neighbour.',
            pointers: spot(0),
            marks: [{ from: 0, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'call', value: 'book(0, 2)', tone: 'blue' },
              { label: 'right 2–5', value: '2 < 2? no', tone: 'blue' },
            ],
          },
          {
            hint: 'No clash! All three slide one box right, and 0–2 goes into box 0.',
            values: [['0–2', '2–5', '5–6', '6–9']],
            pointers: spot(0),
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            hops: [
              { from: 0, to: 1, tone: 'teal' },
              { from: 1, to: 2, tone: 'teal' },
              { from: 2, to: 3, tone: 'teal' },
            ],
            board: [
              { label: 'call', value: 'book(0, 2)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
            say: { text: 'still sorted: 0–2, 2–5, 5–6, 6–9', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What book said',
      tone: 'pink',
      body: [
        'Six asks, six answers. Four friends got the treehouse. Cat and Eve each clashed with their right neighbour.',
        'Dan and Fay show the touching rule: arriving as someone leaves, or leaving as someone arrives, is fine.',
      ],
      note: 'Answers: true, true, false, true, false, true. The same as checking everyone.',
      scene: {
        kind: 'array',
        headline: 'Each ask and its answer',
        showIndex: false,
        rows: [
          { label: 'asked', values: ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay'] },
          { label: 'gives', values: ['yes', 'yes', 'no', 'yes', 'no', 'yes'] },
        ],
        frames: [
          {
            hint: 'Green: booked (true). Red: clashed, nothing written (false).',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'red', style: 'ring' },
              { row: 1, from: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'true', value: '4 times', tone: 'green' },
              { label: 'false', value: '2 times', tone: 'red' },
            ],
            say: { text: 'Cat bumped into 6–9, Eve into 2–5', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Where time goes',
      title: 'Quick to find, slow to slide',
      tone: 'red',
      body: [
        'Finding the spot takes only a few peeks, even in a huge calendar, and only two neighbours get checked.',
        'But a booking at the front makes **every** other booking slide one box. So in the worst case one booking still costs about n moves, like the main way.',
      ],
      note: 'Halving 1 million bookings takes about 20 peeks. Sliding them can take 1 million moves.',
      scene: {
        kind: 'cards',
        headline: 'One booking, three jobs',
        cards: [
          {
            title: 'Find spot',
            lines: ['halve the list', 'about log n peeks'],
            value: 'log n',
            tone: 'purple',
            icon: 'magnifier',
          },
          {
            title: 'Check',
            lines: ['2 neighbours', 'not every one'],
            value: '2',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'Slide',
            lines: ['later ones move', 'one box right'],
            value: 'up to n',
            tone: 'red',
            icon: 'box',
          },
        ],
        footer: 'The slide makes each booking O(n) in the worst case.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The calendar is a list of start–end pairs, kept sorted. sort.Search is Go’s halving search: it finds the first box whose start is at least the new start.',
      ],
      note: 'append adds one empty box at the end; copy slides the later bookings into it, one box right.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype MyCalendar struct {\n\tevents [][2]int\n}\n\nfunc Constructor() MyCalendar {\n\treturn MyCalendar{}\n}\n\nfunc (c *MyCalendar) Book(start int, end int) bool {\n\tindex := sort.Search(len(c.events), func(i int) bool {\n\t\treturn c.events[i][0] >= start\n\t})\n\tif index < len(c.events) && c.events[index][0] < end {\n\t\treturn false\n\t}\n\tif index > 0 && c.events[index-1][1] > start {\n\t\treturn false\n\t}\n\tc.events = append(c.events, [2]int{})\n\tcopy(c.events[index+1:], c.events[index:len(c.events)-1])\n\tc.events[index] = [2]int{start, end}\n\treturn true\n}\n',
        notes: [
          {
            match: 'import "sort"',
            note: "Go's ready-made halving search",
            tone: 'purple',
            role: 'setup',
            why: "sort.Search finds the new booking's spot in a few peeks instead of checking every booking.",
          },
          {
            match: 'events [][2]int',
            note: 'bookings, sorted by start time',
            tone: 'teal',
            role: 'setup',
            why: 'Sorted, non-overlapping bookings mean only the two neighbours of a spot can ever clash.',
          },
          {
            match: 'return MyCalendar{}',
            note: 'a brand-new, empty calendar',
            tone: 'purple',
            role: 'result',
            why: 'No bookings yet, so the first ask always fits.',
          },
          {
            match: 'index := sort.Search(len(c.events), func(i int) bool {',
            note: 'halve the list to find my spot',
            tone: 'purple',
            role: 'lookup',
            why: 'Each peek throws away half the list, so even a huge calendar needs only a few.',
          },
          {
            match: 'return c.events[i][0] >= start',
            note: 'first booking starting at or after me',
            tone: 'purple',
            role: 'compare',
            why: 'The new booking belongs just after everyone who starts earlier.',
          },
          {
            match: 'if index < len(c.events) && c.events[index][0] < end {',
            note: 'right neighbour starts before I end?',
            tone: 'orange',
            role: 'compare',
            why: "Anyone further right starts even later, so if this neighbour doesn't clash, none do — Eve clashed here.",
          },
          {
            match: 'return false',
            note: 'clash on the right',
            tone: 'red',
            role: 'result',
            why: 'The treehouse is taken during part of the ask, so the answer is no and nothing is written.',
          },
          {
            match: 'if index > 0 && c.events[index-1][1] > start {',
            note: 'left neighbour ends after I start?',
            tone: 'blue',
            role: 'compare',
            why: 'Anyone further left ends even sooner, so only this one can still be there; leaving as I arrive is fine.',
          },
          {
            match: 'return false',
            note: 'clash on the left',
            tone: 'red',
            role: 'result',
            why: 'Overlapping the left neighbour also means no.',
          },
          {
            match: 'c.events = append(c.events, [2]int{})',
            note: 'one more empty box at the end',
            tone: 'teal',
            role: 'push',
            why: 'The list grows by one box so later bookings can slide along.',
          },
          {
            match: 'copy(c.events[index+1:], c.events[index:len(c.events)-1])',
            note: 'slide later bookings one box right',
            tone: 'teal',
            role: 'move',
            why: 'This slide keeps the list sorted, but a booking at the front moves all n — the worst case.',
          },
          {
            match: 'c.events[index] = [2]int{start, end}',
            note: 'write me into my spot',
            tone: 'green',
            role: 'store',
            why: 'The booking lands between its neighbours, so the list stays sorted and clash-free.',
          },
          {
            match: 'return true',
            note: 'the treehouse is yours',
            tone: 'green',
            role: 'result',
            why: 'No neighbour clashed, so the booking is accepted.',
          },
        ],
        cost: {
          time: 'log n peeks + 2 checks, but the slide → O(n) per booking',
          space: 'one pair per booking → O(n)',
        },
      },
    },
  ],
};

export default spec;
