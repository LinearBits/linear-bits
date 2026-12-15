import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: nums = [4, 2, 0, 1, 5] (n = 5, range 0..5) → 3.
 * Trace from the catalog solution (bag = numbers not yet cancelled, in drop order):
 *   start xorAll = 5            bag 5
 *   i=0 v=4: 5 ^ 0 ^ 4 = 1      bag 5 0 4
 *   i=1 v=2: 1 ^ 1 ^ 2 = 2      bag 5 0 4 1 2
 *   i=2 v=0: 2 ^ 2 ^ 0 = 0      bag 5 4 1
 *   i=3 v=1: 0 ^ 3 ^ 1 = 2      bag 5 4 3
 *   i=4 v=5: 2 ^ 4 ^ 5 = 3      bag 3  → 3.
 * Sum check (run): 0 + … + 5 = 15, 15 − 12 = 3.
 */

const nums = [4, 2, 0, 1, 5];

const spec: ScribbleSpec = {
  itemId: 'prep-math-find-missing-number',
  title: 'How Find Missing Number works',
  kicker: 'Six seat numbers, five tickets, and a magic bag where twins vanish',
  steps: [
    {
      id: 'story',
      label: 'The missing ticket',
      title: 'Which seat has no ticket?',
      tone: 'teal',
      body: [
        'A tiny theatre has seats numbered **0 to 5**. Five tickets were sold: 4, 2, 0, 1, 5. Every ticket is for a different seat.',
        'Six seats, five tickets: exactly one seat number is [[pink|missing]]. Which one?',
      ],
      note: 'n is the number of tickets. The seats go from 0 to n, so there is always one more seat than tickets.',
      scene: {
        kind: 'story',
        headline: 'Seats 0 to 5, tickets for five',
        props: [
          { icon: 'house', label: 'Seats', sub: '0 1 2 3 4 5', tone: 'blue', badge: '6' },
          { icon: 'ticket', label: 'Tickets sold', sub: '4 2 0 1 5', tone: 'orange', badge: '5' },
          { icon: 'magnifier', label: 'Missing seat', sub: 'which one?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'No ticket is repeated, and no ticket is outside 0..5.',
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways',
      title: 'Three ways to find the gap',
      tone: 'pink',
      body: [
        'Check each seat against every ticket: slow, 6 × 5 looks. Add up the seats and take away the tickets: 15 − 12 = 3. That works!',
        'The XOR way is just as quick and never makes a big sum. Every number cancels its [[green|twin]], and only the gap is left.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Find the seat with no ticket',
        cards: [
          {
            title: 'Check each',
            lines: ['for every seat', 'scan every ticket', '6 × 5 looks'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Add up',
            lines: ['seats sum to 15', 'tickets sum to 12', '15 − 12 = 3'],
            value: 'works',
            tone: 'orange',
            icon: 'coin',
          },
          {
            title: 'XOR twins',
            lines: ['twins cancel out', 'one pass', 'no big sums'],
            value: '3 ✓',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'xor',
      label: 'What XOR does',
      title: 'XOR: twins vanish',
      tone: 'purple',
      body: [
        'XOR (written **^**) compares two numbers switch by switch: the same gives 0, different gives 1.',
        'So a number XOR itself is [[purple|0]]: twins vanish. And a number XOR 0 is just itself. The order never matters.',
      ],
      note: 'Think of XOR as a magic bag: drop a number in once and it stays, drop its twin in and both disappear.',
      scene: {
        kind: 'array',
        headline: 'XOR, one switch at a time',
        showIndex: false,
        rows: [
          { label: 'a', values: [1, 0, 1] },
          { label: 'b', values: [1, 0, 1] },
          { label: 'a ^ b', values: [0, 0, 0] },
        ],
        frames: [
          {
            hint: '5 ^ 5: every switch matches, so every switch gives 0. Twins vanish.',
            marks: [{ row: 2, from: 0, to: 2, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'a', value: '5' },
              { label: 'b', value: '5' },
              { label: 'a ^ b', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: '3 ^ 0: 0 has no switches on, so 3 comes out unchanged.',
            fresh: true,
            values: [
              [0, 1, 1],
              [0, 0, 0],
              [0, 1, 1],
            ],
            marks: [{ row: 2, from: 1, to: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'a', value: '3' },
              { label: 'b', value: '0' },
              { label: 'a ^ b', value: '3', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'twins',
      label: 'Pair them up',
      title: 'Seats and tickets make twins',
      tone: 'orange',
      body: [
        'Pour **all the seat numbers** and **all the tickets** into one bag. Each ticket matches its seat, so those numbers come in twins.',
        'Only the missing seat has no twin. After all the cancelling, it is the one number [[pink|left]].',
      ],
      scene: {
        kind: 'array',
        headline: 'Every ticket finds its seat',
        showIndex: false,
        rows: [
          { label: 'seats', values: [0, 1, 2, 3, 4, 5] },
          { label: 'tickets', values: nums },
        ],
        frames: [
          { hint: 'Six seat numbers on top, five tickets below.' },
          {
            hint: 'Draw each ticket to its seat. Seat 3 gets no arrow: it has no twin.',
            links: [
              { from: [1, 0], to: [0, 4], tone: 'orange' },
              { from: [1, 1], to: [0, 2], tone: 'orange' },
              { from: [1, 2], to: [0, 0], tone: 'orange' },
              { from: [1, 3], to: [0, 1], tone: 'orange' },
              { from: [1, 4], to: [0, 5], tone: 'orange' },
            ],
            marks: [{ row: 0, from: 3, tone: 'pink', style: 'ring' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fill the bag',
      title: 'XOR seats and tickets into one number',
      tone: 'blue',
      body: [
        'The code uses the positions **i = 0 … 4** as seats, and starts with seat **n = 5** already in the bag.',
        'At each position it drops in seat i and ticket v: xorAll ^= i ^ v. The bag strip shows which numbers have not met their [[blue|twin]] yet.',
      ],
      note: 'xorAll is the XOR of everything in the bag. 5 ^ 0 ^ 4 = 1, so after step 1 xorAll is 1.',
      scene: {
        kind: 'array',
        headline: 'xorAll ^= i ^ v',
        rows: [{ label: 'tickets', values: nums }],
        frames: [
          {
            hint: 'Start: xorAll = n = 5. Seat 5 has no position, so it goes in first.',
            strip: { label: 'bag', items: ['5'] },
            board: [{ label: 'xorAll', value: '5' }],
          },
          {
            hint: 'i = 0, v = 4: drop in 0 and 4. No twins yet.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            strip: { label: 'bag', items: ['5', '0', '4'] },
            board: [
              { label: 'drop', value: '0 and 4' },
              { label: 'xorAll', value: '5 ^ 0 ^ 4 = 1', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 1, v = 2: drop in 1 and 2. Still no twins.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            strip: { label: 'bag', items: ['5', '0', '4', '1', '2'] },
            board: [
              { label: 'drop', value: '1 and 2' },
              { label: 'xorAll', value: '1 ^ 1 ^ 2 = 2', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 2, v = 0: 2 meets its twin, and so does 0. Both pairs vanish.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [{ from: 2, tone: 'purple', style: 'ring' }],
            strip: { label: 'bag', items: ['5', '4', '1'] },
            board: [
              { label: 'drop', value: '2 and 0' },
              { label: 'xorAll', value: '2 ^ 2 ^ 0 = 0', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 3, v = 1: 3 goes in with no twin, 1 meets its twin and vanishes.',
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [{ from: 3, tone: 'purple', style: 'ring' }],
            strip: { label: 'bag', items: ['5', '4', '3'] },
            board: [
              { label: 'drop', value: '3 and 1' },
              { label: 'xorAll', value: '0 ^ 3 ^ 1 = 2', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 4, v = 5: 4 and 5 both meet their twins. Only 3 is left.',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [{ from: 4, tone: 'purple', style: 'ring' }],
            strip: { label: 'bag', items: ['3'] },
            board: [
              { label: 'drop', value: '4 and 5' },
              { label: 'xorAll', value: '2 ^ 4 ^ 5 = 3', tone: 'green' },
            ],
            say: { text: 'the bag and xorAll agree: 3', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Seat 3 has no ticket',
      tone: 'green',
      body: [
        'Every seat number except 3 met its ticket twin and vanished. So the missing seat is [[green|3]].',
        'The adding way agrees: 15 − 12 = 3.',
      ],
      scene: {
        kind: 'array',
        headline: 'The seat with no twin',
        showIndex: false,
        rows: [
          { label: 'seats', values: [0, 1, 2, 3, 4, 5] },
          { label: 'tickets', values: [0, 1, 2, '', 4, 5] },
        ],
        frames: [
          {
            hint: 'Tickets lined up under their seats. The gap is under seat 3.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'faint', style: 'done' },
              { row: 0, from: 4, to: 5, tone: 'faint', style: 'done' },
              { row: 0, from: 3, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '3', tone: 'green' }],
            say: { text: 'twins vanish, the gap stays ✓', tone: 'green' },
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
        'xorAll is the magic bag. It starts holding n, the one seat with no position. Each turn drops in seat i and ticket v.',
      ],
      scene: {
        kind: 'code',
        code: 'func findMissingNumber(nums []int) int {\n\tn := len(nums)\n\txorAll := n\n\tfor i, v := range nums {\n\t\txorAll ^= i ^ v\n\t}\n\treturn xorAll\n}\n',
        notes: [
          {
            match: 'n := len(nums)',
            note: '5 tickets, so seats 0 to 5',
            tone: 'teal',
            role: 'setup',
            why: 'With n tickets the seats run 0 to n, so n is the one seat number that no position i covers.',
          },
          {
            match: 'xorAll := n',
            note: 'seat n goes in the bag first',
            tone: 'blue',
            role: 'setup',
            why: 'Positions only reach 0 … 4, so seat 5 is dropped in up front to give every seat a chance to meet its ticket.',
          },
          {
            match: 'for i, v := range nums',
            note: 'position i is a seat, v a ticket',
            tone: 'orange',
            role: 'loop',
            why: 'One pass hands us both a seat number (i) and a ticket (v), so no second list is needed.',
          },
          {
            match: 'xorAll ^= i ^ v',
            note: 'drop both in: twins vanish',
            tone: 'purple',
            role: 'update',
            why: 'A number XOR itself is 0, so every seat that has a ticket cancels out, whatever the order.',
          },
          {
            match: 'return xorAll',
            note: 'only the missing seat is left',
            tone: 'green',
            role: 'result',
            why: 'Seat 3 never met a ticket twin, so it is the only number left: [[green|3]].',
          },
        ],
        cost: {
          time: 'one pass over the tickets → O(n)',
          space: 'one number, xorAll → O(1)',
        },
      },
    },
  ],
};

export default spec;
