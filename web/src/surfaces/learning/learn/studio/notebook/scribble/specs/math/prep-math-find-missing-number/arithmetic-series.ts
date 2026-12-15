import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [4, 2, 0, 1, 5] (n = 5, seats 0..5) → 3.
 * Trace of the arithmetic-series variant (run instrumented):
 *   n = 5, expected = 5 × 6 / 2 = 15, actual = 0
 *   value 4 → actual 4; value 2 → 6; value 0 → 6; value 1 → 7; value 5 → 12
 *   return expected − actual = 15 − 12 = 3.
 * Gauss picture: seats 0..5 over 5..0, every column adds to 5, 6 × 5 = 30, 30 / 2 = 15.
 * Sum sizes (run): n = 1,000 → 500,500; n = 1,000,000 → 500,000,500,000;
 *   n × (n + 1) first overflows Go's 64-bit int just past n = 3,037,000,499.
 */

const nums = [4, 2, 0, 1, 5];
const seats = [0, 1, 2, 3, 4, 5];
const blank6 = ['', '', '', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-math-find-missing-number',
  solution: {
    approachId: 'arithmetic-series',
    label: 'Arithmetic series',
    file: 'variants/arithmetic-series.go',
  },
  title: 'Find Missing Number by adding up',
  kicker: 'Total the seats with one formula, total the tickets, and see what is short',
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
        footer: 'This time: total the seats, total the tickets, subtract.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'XOR twins, or plain adding?',
      tone: 'pink',
      body: [
        'The main way drops every seat number and every ticket into an XOR bag, where twins vanish and only the gap is left.',
        'This way is plain adding: one formula gives the total of **all** the seats, a running sum gives the total of the tickets, and the [[green|difference]] is the missing seat.',
      ],
      note: 'Both take one pass and keep a number or two. The sum grows big (about n² / 2) where XOR never does; Go’s int has room to spare.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the gap',
        cards: [
          {
            title: 'XOR twins',
            lines: ['seat ^ ticket, twins vanish', 'one pass, one number', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Add up',
            lines: ['seats: n(n+1)/2 = 15', 'minus the ticket total', 'one running sum'],
            value: 'O(n)',
            tone: 'green',
            icon: 'coin',
            wins: true,
          },
        ],
        footer: 'Here we follow the adding way.',
      },
    },
    {
      id: 'seat-total',
      label: 'The seat total',
      title: 'A shortcut for 0 + 1 + … + 5',
      tone: 'purple',
      body: [
        'The code never adds the seats one by one. With n tickets the seats are 0 to n, and their total is [[purple|n × (n + 1) / 2]].',
        'Why? Write the seats forwards, then backwards underneath. Every column adds to n, there are n + 1 columns, and that counts each seat **twice**.',
      ],
      note: 'Here n = 5: 5 × 6 / 2 = 15. In the code this number is called expected.',
      scene: {
        kind: 'array',
        headline: 'Seats forwards and backwards',
        showIndex: false,
        rows: [
          { label: 'seats', values: seats },
          { label: 'backwards', values: blank6 },
          { label: 'column', values: blank6 },
        ],
        frames: [
          {
            hint: 'Seats 0 to 5. Adding them one by one works, but there is a shortcut.',
            marks: [{ row: 0, from: 0, to: 5, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'Write the same seats again underneath, back to front: 5, 4, 3, 2, 1, 0.',
            values: [seats, [5, 4, 3, 2, 1, 0], blank6],
            marks: [
              { row: 0, from: 0, to: 5, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, to: 5, tone: 'orange', style: 'fill' },
            ],
          },
          {
            hint: 'Every column adds to 5: 0 + 5, 1 + 4, 2 + 3, … Six columns of 5 make 30.',
            values: [seats, [5, 4, 3, 2, 1, 0], [5, 5, 5, 5, 5, 5]],
            marks: [
              { row: 0, from: 0, to: 5, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, to: 5, tone: 'orange', style: 'fill' },
              { row: 2, from: 0, to: 5, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'two rows', value: '6 × 5 = 30', tone: 'purple' }],
          },
          {
            hint: 'Two rows counted every seat twice, so halve it: 30 / 2 = 15.',
            marks: [
              { row: 0, from: 0, to: 5, tone: 'green', style: 'done' },
              { row: 2, from: 0, to: 5, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'two rows', value: '6 × 5 = 30', tone: 'purple' },
              { label: 'seat total', value: '30 / 2 = 15', tone: 'green' },
            ],
            say: { text: 'n × (n + 1) / 2 = 5 × 6 / 2 = 15', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Add the tickets',
      title: 'Add up the tickets in one pass',
      tone: 'blue',
      body: [
        '[[blue|actual]] starts at 0. Each ticket is added to it, one by one, left to right.',
        'The seat total, **expected = 15**, is already known and never changes.',
      ],
      note: 'Ticket 0 adds nothing, but it still counts as a sold seat.',
      scene: {
        kind: 'array',
        headline: 'actual += value',
        rows: [{ label: 'tickets', values: nums }],
        frames: [
          {
            hint: 'Start: expected = 15 from the shortcut, actual = 0.',
            board: [
              { label: 'expected', value: '15', tone: 'purple' },
              { label: 'actual', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'Ticket 4: actual = 0 + 4 = 4.',
            pointers: [{ at: 0, label: 'value', tone: 'blue' }],
            board: [
              { label: 'expected', value: '15', tone: 'purple' },
              { label: 'actual', value: '0 + 4 = 4', tone: 'blue' },
            ],
          },
          {
            hint: 'Ticket 2: actual = 4 + 2 = 6.',
            pointers: [{ at: 1, label: 'value', tone: 'blue' }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
            board: [
              { label: 'expected', value: '15', tone: 'purple' },
              { label: 'actual', value: '4 + 2 = 6', tone: 'blue' },
            ],
          },
          {
            hint: 'Ticket 0 adds nothing: actual stays 6.',
            pointers: [{ at: 2, label: 'value', tone: 'blue' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
            board: [
              { label: 'expected', value: '15', tone: 'purple' },
              { label: 'actual', value: '6 + 0 = 6', tone: 'blue' },
            ],
          },
          {
            hint: 'Ticket 1: actual = 6 + 1 = 7.',
            pointers: [{ at: 3, label: 'value', tone: 'blue' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'expected', value: '15', tone: 'purple' },
              { label: 'actual', value: '6 + 1 = 7', tone: 'blue' },
            ],
          },
          {
            hint: 'Ticket 5: actual = 7 + 5 = 12. Every ticket is counted.',
            pointers: [{ at: 4, label: 'value', tone: 'blue' }],
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [
              { label: 'expected', value: '15', tone: 'purple' },
              { label: 'actual', value: '7 + 5 = 12', tone: 'blue' },
            ],
            say: { text: 'the tickets add up to 12', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: '15 − 12 = 3: seat 3 has no ticket',
      tone: 'green',
      body: [
        'Every ticket took its own seat number out of the seat total. The one seat nobody took out is the gap.',
        'expected − actual = 15 − 12 = [[green|3]]. The XOR way agrees.',
      ],
      scene: {
        kind: 'array',
        headline: 'Seat total minus ticket total',
        showIndex: false,
        rows: [
          { label: 'seats', values: seats },
          { label: 'tickets', values: [0, 1, 2, '', 4, 5] },
        ],
        frames: [
          {
            hint: 'Line the tickets up under their seats: one seat has nothing under it.',
            marks: [
              { row: 0, from: 0, to: 5, tone: 'purple', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 4, to: 5, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'seats', value: '15', tone: 'purple' },
              { label: 'tickets', value: '12', tone: 'blue' },
            ],
          },
          {
            hint: 'Seats total 15, tickets 12: the tickets fall 3 short, and seat 3 is the empty one.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'faint', style: 'done' },
              { row: 0, from: 4, to: 5, tone: 'faint', style: 'done' },
              { row: 0, from: 3, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'expected', value: '15', tone: 'purple' },
              { label: 'actual', value: '12', tone: 'blue' },
              { label: 'answer', value: '15 − 12 = 3', tone: 'green' },
            ],
            say: { text: 'what the sum is short of is the missing seat ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'big-sums',
      label: 'How big?',
      title: 'Does the seat total get too big?',
      tone: 'orange',
      body: [
        'The seat total grows fast: about n × n / 2. That is the one thing the XOR way never has to worry about.',
        'Go’s int holds numbers up to about 9.2 × 10^18, so n × (n + 1) only overflows past [[orange|3 billion]] tickets, far more than any real list.',
      ],
      note: 'In a language with small 32-bit ints, the sum would overflow much sooner. There, XOR is the safer pick.',
      scene: {
        kind: 'growth',
        headline: 'expected = n × (n + 1) / 2',
        rows: [
          { left: '5 tickets', right: '15' },
          { left: '1,000 tickets', right: '500,500' },
          { left: '1 million', right: '≈ 500 billion' },
          { left: '3 billion', right: 'n × (n+1) near limit' },
        ],
        mood: 'happy',
        footer: 'Plenty of room for any list that fits in memory.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'expected is the shortcut seat total. actual is the running ticket total. What actual is short of expected is the missing seat.',
      ],
      note: 'No bag, no twins: just one formula and one running sum.',
      scene: {
        kind: 'code',
        code: 'func findMissingNumber(nums []int) int {\n\tn := len(nums)\n\texpected := n * (n + 1) / 2\n\tactual := 0\n\tfor _, value := range nums {\n\t\tactual += value\n\t}\n\treturn expected - actual\n}',
        notes: [
          {
            match: 'n := len(nums)',
            note: 'n tickets, so seats 0 to n',
            tone: 'teal',
            role: 'setup',
            why: 'One seat is empty, so 5 tickets means seats 0 to 5; n names the last seat.',
          },
          {
            match: 'expected := n * (n + 1) / 2',
            note: 'the seat total, by the shortcut',
            tone: 'purple',
            role: 'setup',
            why: 'Gauss’s pairing gives 0 + 1 + … + 5 = 5 × 6 / 2 = 15 without adding seat by seat.',
          },
          {
            match: 'actual := 0',
            note: 'the ticket total starts at 0',
            tone: 'blue',
            role: 'setup',
            why: 'The tickets sold add up to the seat total minus the one missing seat.',
          },
          {
            match: 'for _, value := range nums',
            note: 'take each ticket in turn',
            tone: 'orange',
            role: 'loop',
            why: 'One pass over the tickets, the same single pass the XOR way takes.',
          },
          {
            match: 'actual += value',
            note: 'add it to the ticket total',
            tone: 'blue',
            role: 'update',
            why: 'The total grows 4, 6, 6, 7, 12; it can get big (about n²/2), where XOR never grows.',
          },
          {
            match: 'return expected - actual',
            note: 'what the sum is short of: the gap',
            tone: 'green',
            role: 'result',
            why: 'Every seat but one is counted in both totals, so the difference is the empty seat: 15 − 12 = 3.',
          },
        ],
        cost: {
          time: 'one pass to add up the tickets → O(n)',
          space: 'two totals, expected and actual → O(1)',
        },
      },
    },
  ],
};

export default spec;
