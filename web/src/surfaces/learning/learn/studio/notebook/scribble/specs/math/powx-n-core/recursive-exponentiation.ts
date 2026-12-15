import type { ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): x = 2, n = 10 → 1024. Side example: n = −3 → 0.125.
 * The Go variant, run instrumented (each call halves the power before it can answer):
 *   down: power(2, 10) → power(2, 5) → power(2, 2) → power(2, 1) → power(2, 0) = 1
 *   up:   exp 1: half 1 → 1 × 1 = 1, odd → × 2 = 2
 *         exp 2: half 2 → 2 × 2 = 4, even → 4
 *         exp 5: half 4 → 4 × 4 = 16, odd → × 2 = 32
 *         exp 10: half 32 → 32 × 32 = 1024, even → 1024
 *   n = −3: power(2, 3) → power(2, 1) → power(2, 0); gives 1, 2, 8; myPow returns 1 / 8 = 0.125
 * Calls open at the deepest point: n=10 → 5, 1,000 → 11, 1 million → 21, −2³¹ → 33.
 */

const powers = [10, 5, 2, 1, 0];
const gives = (...known: SpecCell[]): SpecCell[][] => [
  powers,
  [...Array<SpecCell>(5 - known.length).fill('?'), ...known],
];

const spec: ScribbleSpec = {
  itemId: 'powx-n-core',
  solution: {
    approachId: 'recursive-exponentiation',
    label: 'Recursive exponentiation',
    file: 'variants/recursive-exponentiation.go',
  },
  title: 'Pow(x, n) by asking for half',
  kicker: 'To get 2¹⁰, ask a helper for 2⁵ and square it, all the way down to 2⁰',
  steps: [
    {
      id: 'story',
      label: 'Ten twos',
      title: 'Multiply 2 by itself ten times',
      tone: 'teal',
      body: [
        'A magic coin copier doubles your pile every time you press it. Start with 1 coin and press it [[teal|10]] times: how many coins? That is 2 × 2 × … × 2, ten twos, written **2¹⁰**.',
        'In general we get a number x and a power n, and must return x to the power n.',
      ],
      note: 'n may be negative (2⁻³ means 1 ÷ 2³) or as big as about two billion.',
      scene: {
        kind: 'story',
        headline: 'What is 2 to the power 10?',
        props: [
          { icon: 'coin', label: 'Base x', sub: 'x = 2', tone: 'orange' },
          { icon: 'clock', label: 'Power n', sub: 'n = 10 presses', tone: 'blue' },
          { icon: 'trophy', label: 'x to the n', sub: 'how big?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: ask a helper for half the power.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Read the bits, or ask for half?',
      tone: 'pink',
      body: [
        'The main way is a loop: it reads the bits of n from the right, squares x every turn and multiplies in the pieces under the 1-bits.',
        'This way [[green|asks a helper]] for x to half the power, squares that answer, and adds one more × x when n is odd. The helper does the same, so the power keeps halving.',
      ],
      note: 'Both take about log n steps. The helpers cost memory: each one waits for the next.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to make 2¹⁰ quickly',
        cards: [
          {
            title: 'Square and pick',
            lines: ['loop over the bits of n', 'square x every turn', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'rocket',
          },
          {
            title: 'Ask for half',
            lines: ['x¹⁰ needs x⁵ first', 'square it, × x if odd', 'waiting calls pile up'],
            value: 'O(log n)',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'Here we follow the helpers. Their memory is O(log n).',
      },
    },
    {
      id: 'half-squared',
      label: 'Half, squared',
      title: 'A power is its half, squared',
      tone: 'orange',
      body: [
        'Powers add when you multiply, so 2⁵ × 2⁵ = 2¹⁰. Work out [[orange|2⁵]] **once**, then square it.',
        'An odd power does not split evenly: 5 / 2 = 2 in whole numbers, and one x is left over. So 2⁵ = 2² × 2² × [[pink|2]].',
      ],
      note: 'And 2² is again a half, squared — down to 2⁰ = 1.',
      scene: {
        kind: 'array',
        headline: 'Split the power in two',
        showIndex: false,
        rows: [
          { label: 'even', values: ['2¹⁰', '=', '2⁵', '×', '2⁵', '', ''] },
          { label: 'odd', values: ['2⁵', '=', '2²', '×', '2²', '×', '2'] },
        ],
        frames: [
          {
            hint: 'Even power: 2¹⁰ = 2⁵ × 2⁵. Find 2⁵ = 32 once, then 32 × 32 = 1024.',
            marks: [
              { row: 0, from: 2, to: 4, tone: 'orange', style: 'ring' },
              { row: 0, from: 0, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'half', value: '2⁵ = 32', tone: 'orange' },
              { label: 'square', value: '32 × 32 = 1024', tone: 'green' },
            ],
          },
          {
            hint: 'Odd power: 2⁵ = 2² × 2² × 2. The half is 2² = 4, and 4 × 4 × 2 = 32.',
            marks: [
              { row: 1, from: 2, to: 4, tone: 'orange', style: 'ring' },
              { row: 1, from: 6, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'half', value: '2² = 4', tone: 'orange' },
              { label: 'square', value: '4 × 4 = 16', tone: 'green' },
              { label: 'odd', value: '16 × 2 = 32', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-down',
      label: 'Calls go down',
      title: 'Each call asks for half first',
      tone: 'green',
      body: [
        'power(2, 10) cannot multiply anything until it knows 2⁵, so it calls power(2, 5) and **waits**. That one waits for power(2, 2), and so on.',
        'The waiting calls pile up on a [[green|stack]]. The power drops to 0, where the answer is simply 1.',
      ],
      note: '5 / 2 is 2 in Go: whole-number division drops the half.',
      scene: {
        kind: 'array',
        headline: 'Halving the power: 10, 5, 2, 1, 0',
        showIndex: false,
        rows: [
          { label: 'power', values: powers },
          { label: 'gives', values: ['?', '?', '?', '?', '?'] },
        ],
        frames: [
          {
            hint: 'The first call, power(2, 10), needs 2⁵ before it can answer.',
            pointers: [{ row: 0, at: 0, label: 'call', tone: 'blue' }],
            strip: { label: 'stack', items: ['10'] },
            board: [
              { label: 'call', value: 'power(2, 10)', tone: 'blue' },
              { label: 'asks for', value: '10 / 2 = 5', tone: 'green' },
            ],
          },
          {
            hint: 'power(2, 5) waits too. It asks for power 5 / 2 = 2.',
            pointers: [{ row: 0, at: 1, label: 'call', tone: 'blue' }],
            hops: [{ row: 0, from: 0, to: 1, tone: 'green', label: '÷ 2' }],
            strip: { label: 'stack', items: ['10', '5'] },
            board: [
              { label: 'call', value: 'power(2, 5)', tone: 'blue' },
              { label: 'asks for', value: '5 / 2 = 2', tone: 'green' },
            ],
          },
          {
            hint: 'power(2, 2) asks for power 2 / 2 = 1.',
            pointers: [{ row: 0, at: 2, label: 'call', tone: 'blue' }],
            hops: [{ row: 0, from: 1, to: 2, tone: 'green', label: '÷ 2' }],
            strip: { label: 'stack', items: ['10', '5', '2'] },
            board: [
              { label: 'call', value: 'power(2, 2)', tone: 'blue' },
              { label: 'asks for', value: '2 / 2 = 1', tone: 'green' },
            ],
          },
          {
            hint: 'power(2, 1) asks for power 1 / 2 = 0.',
            pointers: [{ row: 0, at: 3, label: 'call', tone: 'blue' }],
            hops: [{ row: 0, from: 2, to: 3, tone: 'green', label: '÷ 2' }],
            strip: { label: 'stack', items: ['10', '5', '2', '1'] },
            board: [
              { label: 'call', value: 'power(2, 1)', tone: 'blue' },
              { label: 'asks for', value: '1 / 2 = 0', tone: 'green' },
            ],
          },
          {
            hint: 'power(2, 0) is the floor: anything to the power 0 is 1. It answers at once.',
            values: gives(1),
            pointers: [{ row: 0, at: 4, label: 'call', tone: 'blue' }],
            hops: [{ row: 0, from: 3, to: 4, tone: 'green', label: '÷ 2' }],
            marks: [{ row: 1, from: 4, tone: 'green', style: 'ring' }],
            strip: { label: 'stack', items: ['10', '5', '2', '1', '0'] },
            board: [
              { label: 'call', value: 'power(2, 0)', tone: 'blue' },
              { label: 'gives', value: '1', tone: 'green' },
            ],
            say: { text: 'five calls deep, and no multiply yet', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'walk-up',
      label: 'Answers come up',
      title: 'Square the half on the way back',
      tone: 'blue',
      body: [
        'Now the waiting calls finish, top of the stack first. Each one squares the half it got back, and [[pink|odd powers]] multiply by x once more.',
        'Every answer is handed to the call below it, which was waiting for exactly that number.',
      ],
      note: 'The odd powers here are 1 and 5: they get the extra × 2.',
      scene: {
        kind: 'array',
        headline: 'Answers climb back: 1, 2, 4, 32, 1024',
        showIndex: false,
        rows: [
          { label: 'power', values: powers },
          { label: 'gives', values: gives(1)[1]! },
        ],
        frames: [
          {
            hint: 'power(2, 0) gave 1 and left the stack. power(2, 1) is on top again.',
            pointers: [{ row: 0, at: 3, label: 'call', tone: 'blue' }],
            marks: [{ row: 1, from: 4, tone: 'green', style: 'done' }],
            strip: { label: 'stack', items: ['10', '5', '2', '1'] },
            board: [{ label: 'half', value: '1', tone: 'orange' }],
          },
          {
            hint: 'power(2, 1): 1 × 1 = 1. The power 1 is odd, so × 2 once more: it gives 2.',
            values: gives(2, 1),
            pointers: [{ row: 0, at: 3, label: 'call', tone: 'blue' }],
            marks: [
              { row: 0, from: 3, tone: 'pink', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['10', '5', '2', '1'] },
            board: [
              { label: 'square', value: '1 × 1 = 1', tone: 'orange' },
              { label: 'odd', value: '1 × 2 = 2', tone: 'pink' },
            ],
          },
          {
            hint: 'power(2, 2): half = 2, and 2 × 2 = 4. The power 2 is even: it gives 4.',
            values: gives(4, 2, 1),
            pointers: [{ row: 0, at: 2, label: 'call', tone: 'blue' }],
            marks: [
              { row: 1, from: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 3, to: 4, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['10', '5', '2'] },
            board: [
              { label: 'square', value: '2 × 2 = 4', tone: 'orange' },
              { label: 'even', value: 'gives 4', tone: 'blue' },
            ],
          },
          {
            hint: 'power(2, 5): half = 4, and 4 × 4 = 16. 5 is odd: 16 × 2 = 32.',
            values: gives(32, 4, 2, 1),
            pointers: [{ row: 0, at: 1, label: 'call', tone: 'blue' }],
            marks: [
              { row: 0, from: 1, tone: 'pink', style: 'ring' },
              { row: 1, from: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, to: 4, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['10', '5'] },
            board: [
              { label: 'square', value: '4 × 4 = 16', tone: 'orange' },
              { label: 'odd', value: '16 × 2 = 32', tone: 'pink' },
            ],
          },
          {
            hint: 'power(2, 10): half = 32, and 32 × 32 = 1024. 10 is even, so that is the answer.',
            values: gives(1024, 32, 4, 2, 1),
            pointers: [{ row: 0, at: 0, label: 'call', tone: 'blue' }],
            marks: [
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
              { row: 1, from: 1, to: 4, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['10'] },
            board: [
              { label: 'square', value: '32 × 32 = 1024', tone: 'orange' },
              { label: 'even', value: 'gives 1024', tone: 'blue' },
            ],
            say: { text: 'the first call returns 1024', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'negative',
      label: 'Negative powers',
      title: 'A negative power flips the answer',
      tone: 'purple',
      body: [
        '2⁻³ means 1 ÷ 2³. The main way flips x first; this code flips at the **end**: it works out power(2, 3) the same way and returns [[purple|1 ÷ that]].',
        'n is copied into an int64 first, because −(−2,147,483,648) does not fit in 32 bits.',
      ],
      note: 'For n = −3 the calls are power(2, 3), power(2, 1), power(2, 0).',
      scene: {
        kind: 'array',
        headline: 'n = −3: work out 2³, then flip it',
        showIndex: false,
        rows: [
          { label: 'power', values: [3, 1, 0] },
          { label: 'gives', values: ['?', '?', '?'] },
        ],
        frames: [
          {
            hint: 'n = −3 is negative, so myPow asks for power(2, 3). It halves down to 0: 3, 1, 0.',
            pointers: [{ row: 0, at: 0, label: 'call', tone: 'blue' }],
            strip: { label: 'stack', items: ['3', '1', '0'] },
            board: [
              { label: 'n', value: '−3', tone: 'purple' },
              { label: 'asks for', value: 'power(2, 3)', tone: 'blue' },
            ],
          },
          {
            hint: 'Back up: 1, then 1 × 1 × 2 = 2, then 2 × 2 × 2 = 8. Flip it: 1 / 8 = 0.125.',
            values: [
              [3, 1, 0],
              [8, 2, 1],
            ],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'power(2, 3)', value: '8', tone: 'blue' },
              { label: 'myPow', value: '1 / 8 = 0.125', tone: 'purple' },
            ],
            say: { text: 'flip the answer, not the base', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The first call, power(2, 10), hands back [[pink|1024]]. Five calls in all, four squarings and two extra × 2 for the odd powers 1 and 5.',
        'Ten twos multiplied one by one would take ten multiplies; for any n the helpers need at most 33 calls.',
      ],
      note: 'Answer: 2¹⁰ = 1024.',
      scene: {
        kind: 'array',
        headline: '2¹⁰ = 32 × 32 = 1024',
        showIndex: false,
        rows: [
          { label: 'power', values: powers },
          { label: 'gives', values: [1024, 32, 4, 2, 1] },
        ],
        frames: [
          {
            hint: 'Read the top call: power(2, 10) gives 1024.',
            marks: [
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '1024', tone: 'pink' },
              { label: 'calls', value: '5', tone: 'blue' },
            ],
            say: { text: '32 × 32 = 1024 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How deep',
      title: 'The stack grows with log n',
      tone: 'purple',
      body: [
        'Each halving adds one waiting call, so the deepest pile is about log₂ n + 2 calls. Each call keeps its own power and half.',
        'That is tiny, but not zero: the loop way needs no waiting calls at all.',
      ],
      note: 'n = −2³¹ halves 31 times to reach 1, then one more call for 0.',
      scene: {
        kind: 'growth',
        headline: 'Calls open at the deepest point',
        rows: [
          { left: 'n = 10', right: '5 calls deep' },
          { left: 'n = 1,000', right: '11 calls deep' },
          { left: 'n = 1 million', right: '21 calls deep' },
          { left: 'n = −2³¹', right: '33 calls deep' },
        ],
        mood: 'happy',
        footer: 'The loop way: the same few steps, O(1) memory.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'myPow only handles the sign. power does the work: ask for half the power, square it, and multiply by x once more when the power is odd.',
      ],
      note: 'exponent/2 and exponent%2 split the power into its half and its leftover.',
      scene: {
        kind: 'code',
        code: 'func myPow(x float64, n int) float64 {\n\texponent := int64(n)\n\tif exponent < 0 {\n\t\treturn 1 / power(x, -exponent)\n\t}\n\treturn power(x, exponent)\n}\n\nfunc power(x float64, exponent int64) float64 {\n\tif exponent == 0 {\n\t\treturn 1\n\t}\n\thalf := power(x, exponent/2)\n\tresult := half * half\n\tif exponent%2 == 1 {\n\t\tresult *= x\n\t}\n\treturn result\n}',
        notes: [
          {
            match: 'exponent := int64(n)',
            note: 'room for −n even at −2³¹',
            tone: 'teal',
            role: 'setup',
            why: '−2,147,483,648 has no positive twin in 32 bits; an explicit int64 makes **−exponent** fit even where Go’s int is 32-bit.',
          },
          {
            match: 'if exponent < 0',
            note: 'is the power negative?',
            tone: 'purple',
            role: 'guard',
            why: '2⁻³ is 1 ÷ 2³, so a negative power is turned positive once and the helper only ever sees n ≥ 0.',
          },
          {
            match: 'return 1 / power(x, -exponent)',
            note: 'negative: 1 / power(2, 3) = 0.125',
            tone: 'purple',
            role: 'result',
            why: 'Instead of flipping x, this method flips the finished answer: [[purple|1 ÷ 8 = 0.125]].',
          },
          {
            match: 'return power(x, exponent)',
            note: 'the first call: power(2, 10)',
            tone: 'blue',
            role: 'recurse',
            why: 'The helper does all the halving; myPow only decides the sign and hands off the first call.',
          },
          {
            match: 'if exponent == 0',
            note: 'the floor: x to the 0 is 1',
            tone: 'green',
            role: 'guard',
            why: 'Halving 10 → 5 → 2 → 1 → 0 always reaches 0, and x⁰ = 1 is the one answer known without asking.',
          },
          {
            match: 'return 1',
            note: 'x⁰ = 1: the climb back starts',
            tone: 'green',
            role: 'guard',
            why: 'power(2, 0) answers 1 without asking further; on the way up that 1 becomes 2, then 4, 32 and 1024.',
          },
          {
            match: 'half := power(x, exponent/2)',
            note: 'ask for half: 10 → 5 → 2 → 1 → 0',
            tone: 'green',
            role: 'recurse',
            why: 'Asking once for x^(n/2) and reusing it halves the work each call; the waiting calls sit on the stack.',
          },
          {
            match: 'result := half * half',
            note: 'square it: 32 × 32 = 1024',
            tone: 'orange',
            role: 'update',
            why: 'x¹⁰ = x⁵ × x⁵, so one multiply turns the half answer into the whole one.',
          },
          {
            match: 'if exponent%2 == 1',
            note: 'odd power: one x left over',
            tone: 'pink',
            role: 'branch',
            why: 'Halving 5 gives 2 and drops a remainder, so an odd power is one x short after squaring.',
          },
          {
            match: 'result *= x',
            note: '1 → 2 and 16 → 32',
            tone: 'pink',
            role: 'update',
            why: 'Putting back the dropped x fixes the odd case: x² × x² × x = x⁵.',
          },
          {
            match: 'return result',
            note: 'hand it to the call that asked',
            tone: 'blue',
            role: 'result',
            why: 'Each finished answer travels back up the stack to become the next caller’s **half**.',
          },
        ],
        cost: {
          time: 'one call per halving → O(log n)',
          space: 'waiting calls on the stack → O(log n)',
        },
      },
    },
  ],
};

export default spec;
