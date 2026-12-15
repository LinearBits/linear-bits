import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the reference one): n = 7, k = 3 → survivor 4.
 * Instrumented recurrence (seats count from 0; Go adds k % size):
 *   size 1: seat 0
 *   size 2: (0 + 3%2=1) % 2 = 1   (kid 2)
 *   size 3: (1 + 3%3=0) % 3 = 1   (kid 2)
 *   size 4: (1 + 3%4=3) % 4 = 0   (kid 1)
 *   size 5: (0 + 3) % 5 = 3       (kid 4)
 *   size 6: (3 + 3) % 6 = 0       (kid 1)
 *   size 7: (0 + 3) % 7 = 3       (kid 4) → return 3 + 1 = 4
 * Cross-check with the real game (reference trace): out 3, 6, 2, 7, 5, 1 → kid 4 left.
 * Renumbering picture: in the 7-kid game kid 3 (seat 2) leaves first and the
 * 6-kid game restarts at kid 4, so new seat s = old seat (s + 3) % 7.
 */

const K = 3;
const SEATS = [0, 1, 1, 0, 3, 0, 3];

/** The walk after `size` kids: seats and winners known for circles 1..size. */
function grow(size: number, hint: string, say?: ArrayFrame['say']): ArrayFrame {
  const i = size - 1;
  const seat = SEATS[i] ?? 0;
  const prev = SEATS[i - 1] ?? 0;
  const shift = K % size;
  const known = <T>(f: (s: number) => T) => SEATS.map((s, c) => (c <= i ? f(s) : ''));
  const frame: ArrayFrame = {
    hint,
    values: [[1, 2, 3, 4, 5, 6, 7], known((s) => s), known((s) => s + 1)],
    marks: [
      ...(i > 0
        ? [{ row: 1, from: 0, to: i - 1, tone: 'faint' as const, style: 'fill' as const }]
        : []),
      { row: 0, from: i, tone: 'orange', style: 'ring' },
      { row: 1, from: i, tone: 'purple', style: 'ring' },
      { row: 2, from: i, tone: 'pink', style: 'ring' },
    ],
    board:
      size === 1
        ? [
            { label: 'seat', value: '0', tone: 'purple' },
            { label: 'winner', value: 'kid 1', tone: 'pink' },
          ]
        : [
            { label: 'k % kids', value: `3 % ${size} = ${shift}`, tone: 'teal' },
            { label: 'seat', value: `(${prev} + ${shift}) % ${size} = ${seat}`, tone: 'purple' },
            { label: 'winner', value: `kid ${seat + 1}`, tone: 'pink' },
          ],
  };
  if (i > 0) frame.hops = [{ row: 1, from: i - 1, to: i, tone: 'teal', label: `+${shift}` }];
  if (say) frame.say = say;
  return frame;
}

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-last-men-standing',
  solution: {
    approachId: 'josephus-recurrence',
    label: 'Josephus recurrence',
    file: 'variants/josephus-recurrence.go',
  },
  title: 'Last Men Standing by growing the circle',
  kicker: 'Solve the game for 1 kid, then 2, then 3… each answer built from the last',
  steps: [
    {
      id: 'story',
      label: 'The counting game',
      title: 'Count to 3, the 3rd sits down',
      tone: 'teal',
      body: [
        'Seven kids, numbered [[teal|1 to 7]], stand in a circle. Start at kid 1 and count “1, 2, 3”. Kid 3 sits down.',
        'Keep counting from the next kid still standing: “1, 2, 3” — that kid sits down too. The **last kid standing** wins the cookie. Who is it?',
      ],
      note: 'Here k = 3: every third kid sits down. With n kids and any k the game works the same way.',
      scene: {
        kind: 'story',
        headline: 'Who is the last kid standing?',
        props: [
          { icon: 'person', label: '7 kids', sub: 'in a circle', tone: 'teal', badge: '7' },
          { icon: 'dice', label: 'Count to 3', sub: '3rd one sits down', tone: 'orange' },
          { icon: 'gift', label: 'Last one wins', sub: 'the cookie', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'repeat', tone: 'faint', dashed: true },
        ],
        footer: 'This time: solve tiny circles first, then grow.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Play the game, or grow the answer?',
      tone: 'pink',
      body: [
        'The main way plays the game for real: a circle of linked kids, count k, unhook one, repeat until one is left.',
        'This way never builds the circle. It knows the winner of a [[orange|1-kid]] game, uses it to find the winner of a 2-kid game, then 3, and so on up to 7 — [[purple|one sum per size]].',
      ],
      note: 'Both give kid 4. This one needs no list and does not care how big k is.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the survivor',
        cards: [
          {
            title: 'Play it out',
            lines: ['a circle of linked kids', 'count k, unhook, repeat', 'the main way'],
            value: 'O(n · k)',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Grow the circle',
            lines: ['start with 1 kid', 'add one kid at a time', 'track the winner’s seat'],
            value: 'O(n)',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'No list at all: just one number that moves.',
      },
    },
    {
      id: 'idea',
      label: 'One kid leaves',
      title: 'After the first kid sits down',
      tone: 'orange',
      body: [
        'Number the seats from **0**: the small numbers under the boxes. Counting 1, 2, 3 from seat 0 sends the kid at seat 2 — kid 3 — to sit down.',
        'What is left is just a [[orange|6-kid game]] that starts at kid 4. Give the 6 kids new seats from 0. The winner of that small game wins the big one too — we only have to turn its new seat back into an old seat: **add 3, wrap round 7**.',
      ],
      note: 'Why + 3? The small game starts k = 3 seats further round. Why % 7? To wrap past seat 6 back to 0.',
      scene: {
        kind: 'array',
        headline: 'Old seats (below) and new seats',
        rows: [
          { label: 'kid', values: [1, 2, 3, 4, 5, 6, 7] },
          { label: 'new seat', values: ['', '', '', '', '', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'Seats count from 0: kid 1 sits at seat 0, kid 7 at seat 6.',
            board: [{ label: 'circle', value: '7 kids, seats 0–6', tone: 'teal' }],
          },
          {
            hint: 'Count 1, 2, 3 from seat 0: the kid at seat 2, kid 3, sits down.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'orange', style: 'bracket' },
              { row: 0, from: 2, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'out', value: 'kid 3 (seat 2)', tone: 'red' }],
          },
          {
            hint: 'Now a 6-kid game starts at kid 4. New seats: kid 4 is 0, kid 5 is 1, … kid 2 is 5.',
            values: [
              [1, 2, 3, 4, 5, 6, 7],
              [4, 5, '–', 0, 1, 2, 3],
            ],
            pointers: [{ row: 1, at: 3, label: 'start', tone: 'orange' }],
            marks: [
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'small game', value: '6 kids, seats 0–5', tone: 'orange' }],
          },
          {
            hint: 'New seat s is old seat (s + 3) % 7. Kid 1: new seat 4 → (4 + 3) % 7 = 0.',
            marks: [
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 0, from: 0, tone: 'purple', style: 'ring' },
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
            ],
            links: [{ from: [1, 0], to: [0, 0], tone: 'purple', label: '(4+3)%7' }],
            board: [{ label: 'old seat', value: '(new + 3) % 7', tone: 'purple' }],
            say: { text: 'the small game’s winner wins the big game', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'grow',
      label: 'Grow the circle',
      title: 'From 1 kid up to 7 kids',
      tone: 'green',
      body: [
        'Start tiny: with [[orange|1 kid]], that kid wins, at seat 0. Each new size uses the rule from the last step: seat = (last seat + k) % size.',
        'Go first shrinks k with **k % size** — counting 3 round a circle of 2 is the same as counting 1.',
      ],
      note: 'Row “seat” is the winner’s seat counted from 0; row “winner” adds 1 to get the kid’s number.',
      scene: {
        kind: 'array',
        headline: 'The winner for each circle size',
        showIndex: false,
        rows: [
          { label: 'kids', values: [1, 2, 3, 4, 5, 6, 7] },
          { label: 'seat', values: ['', '', '', '', '', '', ''] },
          { label: 'winner', values: ['', '', '', '', '', '', ''] },
        ],
        frames: [
          grow(1, '1 kid: nobody to count past. The winner sits at seat 0 — kid 1.'),
          grow(2, '2 kids: 3 % 2 = 1, so the seat is (0 + 1) % 2 = 1 — kid 2.'),
          grow(3, '3 kids: 3 % 3 = 0, so the seat stays (1 + 0) % 3 = 1 — kid 2.'),
          grow(4, '4 kids: (1 + 3) % 4 = 0 — the winner is kid 1.'),
          grow(5, '5 kids: (0 + 3) % 5 = 3 — kid 4.'),
          grow(6, '6 kids: (3 + 3) % 6 = 0 — kid 1.'),
          grow(7, '7 kids: (0 + 3) % 7 = 3 — kid 4. That is our game!', {
            text: 'return 3 + 1 = 4',
            tone: 'pink',
          }),
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'With 7 kids the winner sits at seat 3, which is kid [[pink|4]]. The function returns survivor + 1 = 4.',
        'Playing the real game agrees: the kids sit down in the order 3, 6, 2, 7, 5, 1, and kid 4 is left with the cookie.',
      ],
      note: 'Answer: lastMenStanding(7, 3) = 4.',
      scene: {
        kind: 'array',
        headline: 'Kid 4 wins the cookie',
        rows: [{ label: 'kid', values: [1, 2, 3, 4, 5, 6, 7] }],
        frames: [
          {
            hint: 'Seat 3 holds kid 4: the last kid standing.',
            marks: [
              { from: 3, tone: 'pink', style: 'fill' },
              { from: 3, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'out', items: ['3', '6', '2', '7', '5', '1'] },
            board: [{ label: 'return', value: '4', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'When k is big',
      title: 'k never makes this slower',
      tone: 'purple',
      body: [
        'Playing it out walks k − 1 hands every round, so a big k means a long walk. Growing the circle does **one sum per size**, whatever k is.',
        'For our 7 kids that is always 6 sums: sizes 2 to 7.',
      ],
      scene: {
        kind: 'growth',
        headline: '7 kids: walk the circle vs grow it',
        rows: [
          { left: 'k = 3', right: '12 steps vs 6 sums' },
          { left: 'k = 100', right: '594 steps vs 6 sums' },
          { left: 'k = 1,000', right: '5,994 steps vs 6 sums' },
        ],
        mood: 'happy',
        footer: 'k % size keeps every sum small, however big k is.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'survivor is the winner’s seat, counted from 0. The loop grows the circle one kid at a time, moving the seat by k and wrapping round.',
      ],
      note: 'No nodes, no circle: the whole game is one number.',
      scene: {
        kind: 'code',
        code: 'func lastMenStanding(n int, k int) int {\n\tsurvivor := 0\n\tfor size := 2; size <= n; size++ {\n\t\tsurvivor = (survivor + k%size) % size\n\t}\n\treturn survivor + 1\n}',
        notes: [
          {
            match: 'survivor := 0',
            note: '1 kid: the winner sits at seat 0',
            tone: 'orange',
            role: 'setup',
            why: 'With 1 kid there is nothing to count: the only seat, 0, wins.',
          },
          {
            match: 'for size := 2; size <= n; size++',
            note: 'grow the circle one kid at a time',
            tone: 'green',
            role: 'loop',
            why: 'Each answer is built from the one for a circle one kid smaller, so no circle is ever built.',
          },
          {
            match: 'survivor = (survivor + k%size) % size',
            note: 'move the seat by k, wrap round',
            tone: 'purple',
            role: 'update',
            why: 'The bigger game restarts k seats on, so the old winner’s seat shifts by k: size 5 gives (0 + 3) % 5 = 3.',
          },
          {
            match: 'return survivor + 1',
            note: 'seats count from 0, kids from 1',
            tone: 'pink',
            role: 'result',
            why: 'Seat 3 is kid 4, because kids are numbered from 1.',
          },
        ],
        cost: {
          time: 'one sum per circle size → O(n)',
          space: 'just the winner’s seat → O(1)',
        },
      },
    },
  ],
};

export default spec;
