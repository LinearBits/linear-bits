import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: w = [3, 1, 4, 2] (same as the main explainer).
 * Constructor writes one box per ticket, holding the friend's index (instrumented Go):
 *   Ava → [0 0 0] · Ben → [0 0 0 1] · Cat → [0 0 0 1 2 2 2 2] · Dan → [0 0 0 1 2 2 2 2 3 3]
 * Picks fixed by hand: rand.Intn(10) = 6, 3, 9, 0 (box b = ticket b + 1, so the
 * main explainer's tickets 7, 4, 10, 1) → tickets[6] = 2, tickets[3] = 1,
 * tickets[9] = 3, tickets[0] = 0.
 */

const names = ['Ava', 'Ben', 'Cat', 'Dan'];
const boxes = [0, 0, 0, 1, 2, 2, 2, 2, 3, 3];
const named = ['Ava', 'Ava', 'Ava', 'Ben', 'Cat', 'Cat', 'Cat', 'Cat', 'Dan', 'Dan'];
const _ = '';

const spec: ScribbleSpec = {
  itemId: 'prep-design-random-pick-with-weight',
  solution: {
    approachId: 'expanded-weight-tickets',
    label: 'Expanded weight tickets',
    file: 'variants/expanded-weight-tickets.go',
  },
  title: 'Random Pick by one box per ticket',
  kicker: 'Write every raffle ticket in its own box, then pick a random box',
  steps: [
    {
      id: 'story',
      label: 'The raffle',
      title: 'More tickets, more chances',
      tone: 'teal',
      body: [
        'Four friends buy raffle tickets: [[teal|Ava 3, Ben 1, Cat 4, Dan 2]]. That makes 10 tickets, numbered 1 to 10.',
        'A [[purple|10-sided dice]] picks the winning ticket. Cat holds 4 of the 10 tickets, so she should win 4 times in 10. Ben, with 1 ticket, wins 1 time in 10.',
      ],
      note: 'The answer is the winner’s index: Ava is 0, Ben 1, Cat 2, Dan 3.',
      scene: {
        kind: 'story',
        headline: 'Who holds the winning ticket?',
        props: [
          {
            icon: 'ticket',
            label: 'Tickets',
            sub: 'Ava 3 Ben 1 Cat 4…',
            tone: 'teal',
            badge: '10',
          },
          { icon: 'dice', label: '10-sided dice', sub: 'rolls 1 to 10', tone: 'purple' },
          { icon: 'trophy', label: 'Winner', sub: 'whose ticket?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: write the owner on every single ticket.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Totals and halving, or a box each?',
      tone: 'pink',
      body: [
        'The main way writes one running total per friend, then **halves** that list to find who holds the roll.',
        'This way is plainer: give every ticket [[pink|its own box]] with its owner’s index inside, then pick a random box. A pick is one look — but the boxes grow with the tickets, not the friends.',
      ],
      note: 'Same raffle, same chances. The difference is what you store: 4 totals, or 10 boxes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the winner',
        cards: [
          {
            title: 'Halve it',
            lines: ['one total per friend', 'halve to find the roll', 'the main way'],
            value: 'O(log n)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'A box each',
            lines: ['one box per ticket', 'pick a random box', 'read the index inside'],
            value: 'O(1) pick',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Here we follow the box-per-ticket way.',
      },
    },
    {
      id: 'key-idea',
      label: 'A box per ticket',
      title: 'More tickets, more boxes',
      tone: 'orange',
      body: [
        'Lay the tickets out in a row of boxes, one box per ticket. Each box remembers its owner: Ava’s 3 tickets fill 3 boxes, Cat’s 4 tickets fill 4.',
        'Now pick **any** box at random, every box equally likely. Cat owns [[green|4 of the 10 boxes]], so she wins 4 times in 10 — exactly her share.',
      ],
      note: 'Boxes count from 0, so box 6 is ticket 7. The code stores the index (2), not the name (Cat).',
      scene: {
        kind: 'array',
        headline: '10 tickets → 10 boxes',
        rows: [
          { label: 'owner', values: named, showIndex: false },
          { label: 'tickets', values: boxes },
        ],
        frames: [
          {
            hint: 'One box per ticket: Ava 3 boxes, Ben 1, Cat 4, Dan 2. Ten boxes in all.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'teal', style: 'bracket' },
              { row: 0, from: 3, tone: 'orange', style: 'bracket' },
              { row: 0, from: 4, to: 7, tone: 'green', style: 'bracket' },
              { row: 0, from: 8, to: 9, tone: 'purple', style: 'bracket' },
            ],
            board: [{ label: 'boxes', value: '3 + 1 + 4 + 2 = 10', tone: 'orange' }],
          },
          {
            hint: 'Cat’s 4 boxes are 4 of the 10, so a random box is hers 4 times in 10.',
            marks: [
              { row: 0, from: 4, to: 7, tone: 'green', style: 'bracket' },
              { row: 1, from: 4, to: 7, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'Cat', value: '4 boxes of 10', tone: 'green' },
              { label: 'chance', value: '4 in 10', tone: 'green' },
            ],
            say: { text: 'more tickets → more boxes → more chances', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Fill the boxes',
      title: 'Constructor(w) fills the boxes',
      tone: 'blue',
      body: [
        'Constructor walks the friends in order. For each one it adds [[blue|one box per ticket]], writing that friend’s index inside.',
        'w = 3, 1, 4, 2, so it writes 0 three times, 1 once, 2 four times and 3 twice.',
      ],
      note: 'Writing one box per ticket means a friend with a million tickets gets a million boxes.',
      scene: {
        kind: 'array',
        headline: 'Constructor(w) with w = 3, 1, 4, 2',
        rows: [
          { label: 'friend', values: names },
          { label: 'tickets', values: [_, _, _, _, _, _, _, _, _, _] },
        ],
        frames: [
          {
            hint: 'Start: tickets is an empty row. Nothing written yet.',
            board: [
              { label: 'call', value: 'Constructor(w)', tone: 'blue' },
              { label: 'boxes', value: '0' },
            ],
          },
          {
            hint: 'Ava (index 0) bought 3 tickets: add 3 boxes, each holding 0.',
            values: [names, [0, 0, 0, _, _, _, _, _, _, _]],
            marks: [
              { row: 0, from: 0, tone: 'teal', style: 'ring' },
              { row: 1, from: 0, to: 2, tone: 'teal', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'teal', label: '× 3' }],
            board: [
              { label: 'Ava', value: '3 tickets', tone: 'teal' },
              { label: 'boxes', value: '3' },
            ],
          },
          {
            hint: 'Ben (index 1) bought 1 ticket: add 1 box holding 1.',
            values: [names, [0, 0, 0, 1, _, _, _, _, _, _]],
            marks: [
              { row: 0, from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
            ],
            links: [{ from: [0, 1], to: [1, 3], tone: 'orange', label: '× 1' }],
            board: [
              { label: 'Ben', value: '1 ticket', tone: 'orange' },
              { label: 'boxes', value: '4' },
            ],
          },
          {
            hint: 'Cat (index 2) bought 4 tickets: add 4 boxes, each holding 2.',
            values: [names, [0, 0, 0, 1, 2, 2, 2, 2, _, _]],
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 4, to: 7, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 2], to: [1, 4], tone: 'green', label: '× 4' }],
            board: [
              { label: 'Cat', value: '4 tickets', tone: 'green' },
              { label: 'boxes', value: '8' },
            ],
          },
          {
            hint: 'Dan (index 3) bought 2 tickets: add 2 boxes holding 3. Ten boxes, one per ticket.',
            values: [names, boxes],
            marks: [
              { row: 0, from: 3, tone: 'purple', style: 'ring' },
              { row: 1, from: 8, to: 9, tone: 'purple', style: 'fill' },
            ],
            links: [{ from: [0, 3], to: [1, 8], tone: 'purple', label: '× 2' }],
            board: [
              { label: 'Dan', value: '2 tickets', tone: 'purple' },
              { label: 'boxes', value: '10', tone: 'blue' },
            ],
            say: { text: 'ten tickets, ten boxes: 0 0 0 1 2 2 2 2 3 3', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Draw four times',
      title: 'Four presses of pickIndex()',
      tone: 'green',
      body: [
        'Each frame is one press. rand.Intn(10) picks a box from 0 to 9. Paper can’t roll, so we pick the boxes ourselves: [[purple|6, 3, 9, 0]] — the same tickets 7, 4, 10, 1 as in the main explainer.',
        'No searching at all: open the box and read the index inside.',
      ],
      note: 'Box 3 is Ben’s only box, so Ben wins exactly when box 3 comes up: 1 time in 10.',
      scene: {
        kind: 'array',
        headline: 'Boxes: 0 0 0 1 2 2 2 2 3 3',
        rows: [{ label: 'tickets', values: boxes }],
        frames: [
          {
            hint: 'rand.Intn(10) picks box 6. Inside: 2. Cat wins.',
            pointers: [{ at: 6, label: 'pick', tone: 'purple' }],
            marks: [
              { from: 6, tone: 'purple', style: 'ring' },
              { from: 6, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'pickIndex()', tone: 'green' },
              { label: 'box', value: '6', tone: 'purple' },
              { label: 'gives', value: '2 (Cat)', tone: 'green' },
            ],
          },
          {
            hint: 'rand.Intn(10) picks box 3. Inside: 1. Ben wins.',
            pointers: [{ at: 3, label: 'pick', tone: 'purple' }],
            marks: [
              { from: 3, tone: 'purple', style: 'ring' },
              { from: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'pickIndex()', tone: 'green' },
              { label: 'box', value: '3', tone: 'purple' },
              { label: 'gives', value: '1 (Ben)', tone: 'green' },
            ],
          },
          {
            hint: 'rand.Intn(10) picks box 9, the last one. Inside: 3. Dan wins.',
            pointers: [{ at: 9, label: 'pick', tone: 'purple' }],
            marks: [
              { from: 9, tone: 'purple', style: 'ring' },
              { from: 9, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'pickIndex()', tone: 'green' },
              { label: 'box', value: '9', tone: 'purple' },
              { label: 'gives', value: '3 (Dan)', tone: 'green' },
            ],
          },
          {
            hint: 'rand.Intn(10) picks box 0, the first one. Inside: 0. Ava wins.',
            pointers: [{ at: 0, label: 'pick', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'purple', style: 'ring' },
              { from: 0, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'pickIndex()', tone: 'green' },
              { label: 'box', value: '0', tone: 'purple' },
              { label: 'gives', value: '0 (Ava)', tone: 'green' },
            ],
            say: { text: 'four draws gave 2, 1, 3, 0 — one look each', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'Read the winners',
      tone: 'pink',
      body: [
        'Four presses, four winners: [[green|2, 1, 3, 0]] — Cat, Ben, Dan, Ava. The same answers the halving way gives for tickets 7, 4, 10 and 1.',
        'Each press opened exactly one box.',
      ],
      note: 'Answers: 2, 1, 3, 0. Over many draws Cat shows up most, because she owns the most boxes.',
      scene: {
        kind: 'array',
        headline: 'Each press and its winner',
        showIndex: false,
        rows: [
          { label: 'box', values: [6, 3, 9, 0] },
          { label: 'gives', values: [2, 1, 3, 0] },
          { label: 'winner', values: ['Cat', 'Ben', 'Dan', 'Ava'] },
        ],
        frames: [
          {
            hint: 'The random box decides; the index inside it is the answer.',
            marks: [{ row: 1, from: 0, to: 3, tone: 'green', style: 'fill' }],
            board: [
              { label: 'looks', value: '1 per press', tone: 'green' },
              { label: 'boxes', value: '10', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many boxes',
      title: 'Fast draws, big rows',
      tone: 'purple',
      body: [
        'A pick is always one look, however many tickets there are. That is the win.',
        'The price is the row: it has one box per **ticket**. If Ava buys a million tickets, the row needs [[red|a million boxes]], while the main way still keeps just 4 totals.',
      ],
      note: 'W is the total number of tickets (the sum of w). Building the row takes W steps and W boxes.',
      scene: {
        kind: 'growth',
        headline: 'Boxes the row needs',
        rows: [
          { left: '10 tickets', right: '10 boxes' },
          { left: '1,000 tickets', right: '1,000 boxes' },
          { left: '1 billion', right: 'a billion boxes!' },
        ],
        mood: 'worried',
        footer: 'Four friends? The main way stores only 4 totals.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'tickets is the row of boxes. Constructor’s inner loop writes one box per ticket. PickIndex picks a random box with rand.Intn and returns the index inside.',
      ],
      note: 'rand.Intn(10) gives 0 to 9: exactly the box numbers.',
      scene: {
        kind: 'code',
        code: 'import "math/rand"\n\ntype Solution struct {\n\ttickets []int\n}\n\nfunc Constructor(weights []int) Solution {\n\ttickets := []int{}\n\tfor index, weight := range weights {\n\t\tfor count := 0; count < weight; count++ {\n\t\t\ttickets = append(tickets, index)\n\t\t}\n\t}\n\treturn Solution{tickets: tickets}\n}\n\nfunc (s *Solution) PickIndex() int {\n\treturn s.tickets[rand.Intn(len(s.tickets))]\n}\n',
        notes: [
          {
            match: 'import "math/rand"',
            note: "Go's dice",
            tone: 'purple',
            role: 'setup',
            why: 'One fair roll over all boxes gives each ticket the same chance.',
          },
          {
            match: 'tickets []int',
            note: 'the row: one box per ticket',
            tone: 'orange',
            role: 'setup',
            why: 'A box per ticket makes a pick one look, but the row grows with tickets, not friends.',
          },
          {
            match: 'tickets := []int{}',
            note: 'start with no boxes',
            tone: 'blue',
            role: 'setup',
            why: 'Boxes are added friend by friend below.',
          },
          {
            match: 'for index, weight := range weights {',
            note: 'friend by friend, in order',
            tone: 'blue',
            role: 'loop',
            why: "Every friend's tickets must be laid out before any pick.",
          },
          {
            match: 'for count := 0; count < weight; count++ {',
            note: 'one box for each ticket they bought',
            tone: 'blue',
            role: 'loop',
            why: "More tickets, more boxes: Cat's 4 tickets fill 4 boxes, so she wins 4 times in 10.",
          },
          {
            match: 'tickets = append(tickets, index)',
            note: "the box holds the friend's index",
            tone: 'green',
            role: 'push',
            why: 'The box answers who owns it, so no searching is needed at pick time.',
          },
          {
            match: 'return Solution{tickets: tickets}',
            note: 'keep the filled row',
            tone: 'orange',
            role: 'result',
            why: 'w = 3, 1, 4, 2 leaves a row of 10 boxes: 0 0 0 1 2 2 2 2 3 3.',
          },
          {
            match: 'return s.tickets[rand.Intn(len(s.tickets))]',
            note: 'a random box, read what is inside',
            tone: 'purple',
            role: 'result',
            why: 'One look, no halving — box 6 holds 2, so Cat wins, just as the running totals say.',
          },
        ],
        cost: {
          time: 'build: a box per ticket, O(W) · each pick: one look, O(1)',
          space: 'one box per ticket → O(W)',
        },
      },
    },
  ],
};

export default spec;
