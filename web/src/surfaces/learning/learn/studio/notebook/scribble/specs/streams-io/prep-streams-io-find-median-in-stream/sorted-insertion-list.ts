import type { ArrayFrame, ScribbleSpec, SpecBoardChip } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): tickets 5, 15, 1, 3, 8, 2 → medians 5, 10, 5, 4, 5, 4.
 * Sorted insertion list, from the Go run (spot = sort.SearchInts, then append + copy):
 *   add 5  → spot 0, 0 slid → [5]                median 5
 *   add 15 → spot 1, 0 slid → [5 15]             median 10
 *   add 1  → spot 0, 2 slid → [1 5 15]           median 5
 *   add 3  → spot 1, 2 slid → [1 3 5 15]         median 4
 *   add 8  → spot 3, 1 slid → [1 3 5 8 15]       median 5
 *   add 2  → spot 1, 4 slid → [1 2 3 5 8 15]     median 4       9 slides in all
 * Up close (add 2): SearchInts peeks spot 2 (5 ≥ 2 → high 2), spot 1 (3 ≥ 2 → high 1),
 * spot 0 (1 < 2 → low 1) → spot 1. append(0) → [1 3 5 8 15 0], copy → [1 3 3 5 8 15],
 * values[1] = 2 → [1 2 3 5 8 15]; middle = 3, (3 + 5) ÷ 2 = 4.
 */

const _ = '';

type Pointers = NonNullable<ArrayFrame['pointers']>;

/** The middle pointer(s) the button reads for a line of `count` tickets. */
const middle = (count: number): Pointers =>
  count % 2 === 1
    ? [{ at: Math.floor(count / 2), label: 'mid', tone: 'pink' }]
    : [
        { at: count / 2 - 1, label: 'mid−1', tone: 'pink' },
        { at: count / 2, label: 'mid', tone: 'pink' },
      ];

const press = (ticket: number, median: string, slid: number): SpecBoardChip[] => [
  { label: 'call', value: `add(${ticket})`, tone: 'green' },
  { label: 'gives', value: median, tone: 'pink' },
  { label: 'slid', value: String(slid), tone: 'orange' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-find-median-in-stream',
  solution: {
    approachId: 'sorted-insertion-list',
    label: 'Sorted insertion list',
    file: 'variants/sorted-insertion-list.go',
  },
  title: 'Stream median with one sorted line',
  kicker: 'Keep every ticket in order, and the middle is just a spot number away',
  steps: [
    {
      id: 'story',
      label: 'The middle ticket',
      title: 'Call out the middle ticket',
      tone: 'teal',
      body: [
        'Numbered tickets roll out of a machine one at a time: [[teal|5, 15, 1, 3, 8, 2]]. After every ticket, call out the **middle** number of all tickets so far.',
        'Odd count: sort them and take the one in the middle. Even count: take the two middle ones and go halfway between them.',
      ],
      note: 'The middle number is called the **median**. For 1, 5, 15 it is 5. For 5, 15 it is halfway: 10.',
      scene: {
        kind: 'story',
        headline: 'A new ticket, then: what is the middle?',
        props: [
          { icon: 'ticket', label: 'Ticket stream', sub: '5 15 1 3 8 2', tone: 'teal', badge: '6' },
          { icon: 'shelf', label: 'One line', sub: 'smallest first', tone: 'purple' },
          { icon: 'bulb', label: 'Median', sub: 'after every ticket', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'one at a time', tone: 'faint' },
          { from: 1, to: 2, label: 'read', tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep every ticket in one line, in order.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two piles, or one long line?',
      tone: 'pink',
      body: [
        'The main way splits the tickets into a [[blue|low pile]] and a [[orange|high pile]] whose tops meet in the middle. Each add(v) press costs only a few climbs and sinks.',
        'This way is simpler: keep **every** ticket in [[green|one line, smallest first]]. The middle is easy to read. The price: a small new ticket makes all the bigger ones [[orange|slide over]] to make room.',
      ],
      note: 'The main explainer called this the slow way, and on a huge stream it is. On a short one it is simple and quick enough.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the middle handy',
        cards: [
          {
            title: 'Two piles',
            lines: ['low pile + high pile', 'their tops meet in the middle', 'the main way'],
            value: 'O(log n)',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'One sorted line',
            lines: [
              'all tickets, smallest first',
              'new ticket: bigger ones slide',
              'middle = a spot number',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Cost of one add(v) press. Here we follow the sorted line.',
      },
    },
    {
      id: 'key-idea',
      label: 'The middle spot',
      title: 'In a sorted line, the middle is a spot',
      tone: 'orange',
      body: [
        'If the line is always in order, nobody has to hunt for the middle. Count the tickets and halve: [[pink|middle = count ÷ 2]], rounded down. Spots count from 0.',
        'Odd count: the ticket at spot middle is the median. Even count: go halfway between spots [[pink|middle − 1 and middle]].',
      ],
      note: 'So reading the median never looks at more than two tickets. The hard part is keeping the line in order.',
      scene: {
        kind: 'array',
        headline: 'Read the middle without hunting',
        rows: [{ label: 'line', values: [1, 3, 5, 8, 15, _] }],
        frames: [
          {
            hint: 'After ticket 8: 5 tickets, so middle = 5 ÷ 2 = 2. Spot 2 holds 5: the median is 5.',
            pointers: middle(5),
            marks: [{ from: 2, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'count', value: '5 (odd)' },
              { label: 'middle', value: '5 ÷ 2 = 2', tone: 'pink' },
              { label: 'median', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'After ticket 2: 6 tickets, middle = 3. Spots 2 and 3 hold 3 and 5: halfway is 4.',
            values: [[1, 2, 3, 5, 8, 15]],
            fresh: true,
            pointers: middle(6),
            marks: [{ from: 2, to: 3, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'count', value: '6 (even)' },
              { label: 'middle', value: '6 ÷ 2 = 3', tone: 'pink' },
              { label: 'median', value: '(3 + 5) ÷ 2 = 4', tone: 'pink' },
            ],
            say: { text: 'the hard part is keeping the line in order', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'up-close',
      label: 'One ticket up close',
      title: 'Ticket 2 arrives: find, slide, drop',
      tone: 'purple',
      body: [
        'First find the new ticket’s spot: the [[purple|first ticket that is at least 2]]. A halving search finds it in a few peeks, like looking up a word in a dictionary.',
        'Then make room: add a box at the end, [[orange|slide]] every ticket from that spot one box right, and drop the 2 in.',
      ],
      note: '**low** is the first spot still in play; **high** is one past the last. When they meet, that is the spot.',
      scene: {
        kind: 'array',
        headline: 'Line 1 3 5 8 15, then add(2)',
        rows: [{ label: 'line', values: [1, 3, 5, 8, 15, _] }],
        frames: [
          {
            hint: 'Ticket 2 arrives. Search the 5 tickets: low = 0, high = 5 (one past the last).',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 5, label: 'high', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'teal', style: 'bracket' }],
            board: [{ label: 'call', value: 'add(2)', tone: 'green' }],
          },
          {
            hint: 'Peek at spot 2: 5. That is at least 2, so the spot is here or before it. high = 2.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 2, label: 'peek', tone: 'purple' },
              { at: 2, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 2, tone: 'purple', style: 'ring' },
              { from: 3, to: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'peek', value: '5 ≥ 2', tone: 'purple' },
              { label: 'high', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'Peek at spot 1: 3. Also at least 2, so the spot is here or before. high = 1.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 1, label: 'peek', tone: 'purple' },
              { at: 1, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 1, tone: 'purple', style: 'ring' },
              { from: 2, to: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'peek', value: '3 ≥ 2', tone: 'purple' },
              { label: 'high', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Peek at spot 0: 1. Smaller than 2, so the spot is after it. low = 1 meets high.',
            pointers: [
              { at: 0, label: 'peek', tone: 'purple' },
              { at: 1, label: 'low', tone: 'blue' },
              { at: 1, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 2, to: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'peek', value: '1 < 2', tone: 'purple' },
              { label: 'low', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'Ticket 2 belongs in spot 1. First the line grows by one box at the end, holding 0.',
            values: [[1, 3, 5, 8, 15, 0]],
            pointers: [{ at: 1, label: 'spot', tone: 'green' }],
            marks: [{ from: 5, tone: 'orange', style: 'fill' }],
            board: [{ label: 'spot', value: '1', tone: 'green' }],
          },
          {
            hint: 'Slide: 15, 8, 5 and 3 each move one box right. For a moment, 3 sits in spots 1 and 2.',
            values: [[1, 3, 3, 5, 8, 15]],
            pointers: [{ at: 1, label: 'spot', tone: 'green' }],
            hops: [
              { from: 1, to: 2, tone: 'orange' },
              { from: 2, to: 3, tone: 'orange' },
              { from: 3, to: 4, tone: 'orange' },
              { from: 4, to: 5, tone: 'orange' },
            ],
            board: [{ label: 'slid', value: '4 tickets', tone: 'orange' }],
          },
          {
            hint: '2 drops into spot 1. The line is in order again: 1 2 3 5 8 15.',
            values: [[1, 2, 3, 5, 8, 15]],
            marks: [
              { from: 1, tone: 'green', style: 'fill' },
              { from: 2, to: 5, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'slid', value: '4 tickets', tone: 'orange' },
              { label: 'line', value: '6 tickets' },
            ],
            say: { text: 'every ticket bigger than 2 had to move', tone: 'orange' },
          },
          {
            hint: '6 tickets: middle = 3. Spots 2 and 3 hold 3 and 5, so add(2) answers 4.',
            pointers: middle(6),
            marks: [{ from: 2, to: 3, tone: 'pink', style: 'ring' }],
            board: press(2, '4', 4),
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'All six tickets',
      title: 'Six presses, six medians',
      tone: 'green',
      body: [
        'Start with an empty line. Each frame is one press: the ticket [[green|drops into its spot]], the bigger tickets [[orange|slide right]], then the button reads the [[pink|middle]].',
        'A crossed-out number is a ticket that slid away from that box.',
      ],
      note: 'Tickets 5 and 15 went on the end, so nothing slid. Ticket 2, small and late, made four tickets slide.',
      scene: {
        kind: 'array',
        headline: 'Tickets 5, 15, 1, 3, 8, 2',
        rows: [{ label: 'line', values: [5, _, _, _, _, _] }],
        frames: [
          {
            hint: '5 drops into the empty line at spot 0. One ticket: the median is 5.',
            pointers: middle(1),
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: press(5, '5', 0),
          },
          {
            hint: '15 is the biggest, so it goes on the end at spot 1. Halfway between 5 and 15 is 10.',
            values: [[5, 15, _, _, _, _]],
            pointers: middle(2),
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            board: press(15, '10', 0),
          },
          {
            hint: '1 belongs in spot 0, so 15 and 5 slide right. Three tickets: the middle is 5.',
            values: [[1, 5, 15, _, _, _]],
            pointers: middle(3),
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            hops: [
              { from: 0, to: 1, tone: 'orange' },
              { from: 1, to: 2, tone: 'orange' },
            ],
            board: press(1, '5', 2),
          },
          {
            hint: '3 belongs in spot 1, so 15 and 5 slide right. Halfway between 3 and 5 is 4.',
            values: [[1, 3, 5, 15, _, _]],
            pointers: middle(4),
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            hops: [
              { from: 1, to: 2, tone: 'orange' },
              { from: 2, to: 3, tone: 'orange' },
            ],
            board: press(3, '4', 2),
          },
          {
            hint: '8 belongs in spot 3, so only 15 slides right. Five tickets: the middle is 5.',
            values: [[1, 3, 5, 8, 15, _]],
            pointers: middle(5),
            marks: [{ from: 3, tone: 'green', style: 'fill' }],
            hops: [{ from: 3, to: 4, tone: 'orange' }],
            board: press(8, '5', 1),
          },
          {
            hint: '2 belongs in spot 1, so 15, 8, 5 and 3 slide right. Halfway between 3 and 5 is 4.',
            values: [[1, 2, 3, 5, 8, 15]],
            pointers: middle(6),
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            hops: [
              { from: 1, to: 2, tone: 'orange' },
              { from: 2, to: 3, tone: 'orange' },
              { from: 3, to: 4, tone: 'orange' },
              { from: 4, to: 5, tone: 'orange' },
            ],
            board: press(2, '4', 4),
            say: { text: 'medians: 5, 10, 5, 4, 5, 4', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What add said each time',
      tone: 'pink',
      body: [
        'Six tickets, six medians: [[pink|5, 10, 5, 4, 5, 4]] — the same answers the two piles give.',
        'The slid row shows the work: [[orange|9 slides]] in all for only 6 tickets, and the small late tickets made the most.',
      ],
      note: 'Go returns float64, so the answers are really 5.0, 10.0, 5.0, 4.0, 5.0, 4.0.',
      scene: {
        kind: 'array',
        headline: 'Each ticket, its slides, and the median after it',
        showIndex: false,
        rows: [
          { label: 'ticket', values: [5, 15, 1, 3, 8, 2] },
          { label: 'slid', values: [0, 0, 2, 2, 1, 4] },
          { label: 'median', values: [5, 10, 5, 4, 5, 4] },
        ],
        frames: [
          {
            hint: 'Green: odd count, one middle ticket. Pink: even count, halfway between two.',
            marks: [
              { row: 1, from: 2, to: 5, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, tone: 'green', style: 'fill' },
              { row: 2, from: 1, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'green', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 4, tone: 'green', style: 'fill' },
              { row: 2, from: 5, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'odd count', value: 'one ticket', tone: 'green' },
              { label: 'even count', value: 'two ÷ 2', tone: 'pink' },
              { label: 'slides', value: '9 in all', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many slides',
      title: 'Slides grow with the line',
      tone: 'red',
      body: [
        'A small new ticket lands near the front, so almost every ticket has to slide. With n tickets in the line, one press can mean up to **n slides**.',
        'Finding the spot is fast (a halving search). The sliding is what makes this way slower than the two piles, which need only about 20 climbs for a million tickets.',
      ],
      note: 'Reading the middle stays instant either way: count ÷ 2, then one or two spots.',
      scene: {
        kind: 'growth',
        headline: 'Tickets that may slide on one press',
        rows: [
          { left: '6 tickets', right: 'up to 6 slides' },
          { left: '1,000 tickets', right: 'up to 1,000 slides' },
          { left: '1 million', right: 'up to 1 million' },
        ],
        mood: 'worried',
        footer: 'Fine for a short stream; the two piles win on a huge one.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'values is the one line of tickets. The returned function is the add button: it finds the spot with sort.SearchInts, makes room with append and copy, drops the ticket in, then reads the middle spot or two.',
      ],
      note: 'copy moves every ticket from the spot onwards one box right in one go — that is the slide.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc findMedianInStream() func(int) float64 {\n\tvalues := []int{}\n\treturn func(value int) float64 {\n\t\tindex := sort.SearchInts(values, value)\n\t\tvalues = append(values, 0)\n\t\tcopy(values[index+1:], values[index:])\n\t\tvalues[index] = value\n\t\tmiddle := len(values) / 2\n\t\tif len(values)%2 == 1 {\n\t\t\treturn float64(values[middle])\n\t\t}\n\t\treturn (float64(values[middle-1]) + float64(values[middle])) / 2\n\t}\n}\n',
        notes: [
          {
            match: 'import "sort"',
            note: 'Go’s ready-made halving search',
            tone: 'blue',
            role: 'setup',
            why: 'sort.SearchInts finds the spot in a sorted line, so the code never writes its own binary search.',
          },
          {
            match: 'values := []int{}',
            note: 'the one line of tickets, smallest first',
            tone: 'purple',
            role: 'setup',
            why: 'This method keeps ONE sorted line instead of two heaps, so the middle can be read straight off it.',
          },
          {
            match: 'return func(value int) float64 {',
            note: 'the add button',
            tone: 'green',
            role: 'result',
            why: 'A closure keeps the line alive between presses, like a machine that remembers its tickets.',
          },
          {
            match: 'sort.SearchInts(values, value)',
            note: 'find the spot: first ticket ≥ value',
            tone: 'blue',
            role: 'lookup',
            why: 'Halving finds the spot in O(log n) peeks — add 2 lands at spot 1 after three peeks.',
          },
          {
            match: 'values = append(values, 0)',
            note: 'grow the line by one box',
            tone: 'orange',
            role: 'push',
            why: 'One empty box at the end makes room for the slide.',
          },
          {
            match: 'copy(values[index+1:], values[index:])',
            note: 'slide the bigger tickets one box right',
            tone: 'orange',
            role: 'move',
            why: 'The price of one sorted line: up to n slides per add (4 for add 2), where heaps pay O(log n).',
          },
          {
            match: 'values[index] = value',
            note: 'drop the new ticket into its spot',
            tone: 'green',
            role: 'store',
            why: 'The line stays sorted, like [1 2 3 5 8 15] after the last add.',
          },
          {
            match: 'middle := len(values) / 2',
            note: 'the middle spot: count ÷ 2',
            tone: 'pink',
            role: 'setup',
            why: 'In a sorted line the median sits at the centre, so no search is needed to read it.',
          },
          {
            match: 'len(values)%2 == 1',
            note: 'odd count: one middle ticket',
            tone: 'pink',
            role: 'branch',
            why: 'An odd line has one true middle; an even one has two to average.',
          },
          {
            match: 'return float64(values[middle])',
            note: 'read the middle ticket',
            tone: 'pink',
            role: 'result',
            why: 'With [1 3 5 8 15] the middle is spot 2, so the median is 5.',
          },
          {
            match: 'float64(values[middle-1]) + float64(values[middle])',
            note: 'even: halfway between the two',
            tone: 'pink',
            role: 'result',
            why: 'Converting before adding keeps the .5 — 5 and 15 give 10, and 3 and 5 give 4.',
          },
        ],
        cost: {
          time: 'each add: search + slide → O(n)',
          space: 'every ticket sits in the one line → O(n)',
        },
      },
    },
  ],
};

export default spec;
