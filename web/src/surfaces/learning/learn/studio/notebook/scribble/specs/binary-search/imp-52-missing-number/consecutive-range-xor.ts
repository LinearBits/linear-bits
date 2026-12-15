import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: a = [9, 6, 4, 2, 3, 5, 7, 0, 1] → 8 (the reference example).
 * Trace from the variant (instrumented; "waiting" = numbers still without a twin,
 * tracked beside the loop, and its XOR always equals missing):
 *   start missing = 9                         waiting [9]
 *   index 0 value 9: 9 ^ 0 ^ 9 = 0 (0000)     waiting [0]
 *   index 1 value 6: 0 ^ 1 ^ 6 = 7 (0111)     waiting [0 1 6]
 *   index 2 value 4: 7 ^ 2 ^ 4 = 1 (0001)     waiting [0 1 6 2 4]
 *   index 3 value 2: 1 ^ 3 ^ 2 = 0 (0000)     waiting [0 1 6 4 3]
 *   index 4 value 3: 0 ^ 4 ^ 3 = 7 (0111)     waiting [0 1 6]
 *   index 5 value 5: 7 ^ 5 ^ 5 = 7 (0111)     waiting [0 1 6]
 *   index 6 value 7: 7 ^ 6 ^ 7 = 6 (0110)     waiting [0 1 7]
 *   index 7 value 0: 6 ^ 7 ^ 0 = 1 (0001)     waiting [1]
 *   index 8 value 1: 1 ^ 8 ^ 1 = 8 (1000)     waiting [8]  → return 8.
 * Bit rules drawn: 6 ^ 3 = 5 (0101), 6 ^ 6 = 0, 8 ^ 0 = 8.
 * Overflow card: 0 + 1 + … + 100,000 = 5,000,050,000 (> 2,147,483,647).
 */

const drawer = [9, 6, 4, 2, 3, 5, 7, 0, 1];
const positions = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const roll = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

const steps = [
  {
    before: 9,
    after: 0,
    bits: '0000',
    waiting: ['0'],
    hint: 'Spot 0: position 0, ticket 9. Ticket 9 meets the waiting 9: both vanish. 0 waits.',
  },
  {
    before: 0,
    after: 7,
    bits: '0111',
    waiting: ['0', '1', '6'],
    hint: 'Spot 1: position 1, ticket 6. Neither has a twin yet, so both wait.',
  },
  {
    before: 7,
    after: 1,
    bits: '0001',
    waiting: ['0', '1', '6', '2', '4'],
    hint: 'Spot 2: position 2, ticket 4. No twins yet: both join the waiting strip.',
  },
  {
    before: 1,
    after: 0,
    bits: '0000',
    waiting: ['0', '1', '6', '4', '3'],
    hint: 'Spot 3: ticket 2 meets the waiting 2: gone. Position 3 has to wait.',
  },
  {
    before: 0,
    after: 7,
    bits: '0111',
    waiting: ['0', '1', '6'],
    hint: 'Spot 4: position 4 meets the waiting 4, ticket 3 meets the waiting 3. All gone.',
  },
  {
    before: 7,
    after: 7,
    bits: '0111',
    waiting: ['0', '1', '6'],
    hint: 'Spot 5: position 5 and ticket 5 are twins right away. They cancel: no change.',
  },
  {
    before: 7,
    after: 6,
    bits: '0110',
    waiting: ['0', '1', '7'],
    hint: 'Spot 6: position 6 meets the waiting 6. Ticket 7 has to wait.',
  },
  {
    before: 6,
    after: 1,
    bits: '0001',
    waiting: ['1'],
    hint: 'Spot 7: position 7 meets 7, ticket 0 meets 0. Only 1 is still waiting.',
  },
  {
    before: 1,
    after: 8,
    bits: '1000',
    waiting: ['8'],
    hint: 'Spot 8: ticket 1 meets the waiting 1. Position 8 never finds a twin: missing = 8.',
  },
];

const xorFrames: ArrayFrame[] = steps.map((step, i): ArrayFrame => ({
  hint: step.hint,
  pointers: [{ row: 1, at: i, label: 'spot', tone: 'orange' }],
  marks: [
    ...(i > 0
      ? [
          { row: 0, from: 0, to: i - 1, tone: 'green' as const, style: 'done' as const },
          { row: 1, from: 0, to: i - 1, tone: 'green' as const, style: 'done' as const },
        ]
      : []),
    { row: 0, from: i, tone: 'blue', style: 'ring' },
    { row: 1, from: i, tone: 'orange', style: 'ring' },
  ],
  strip: { label: 'waiting', items: step.waiting },
  board: [
    {
      label: 'missing',
      value: `${step.before} ^ ${i} ^ ${drawer[i]} = ${step.after}`,
      tone: 'purple',
    },
    { label: 'switches', value: step.bits },
  ],
  ...(i === steps.length - 1
    ? { say: { text: 'only 8 never found a twin', tone: 'pink' as const } }
    : {}),
}));

const spec: ScribbleSpec = {
  itemId: 'imp-52-missing-number',
  solution: {
    approachId: 'consecutive-range-xor',
    label: 'Consecutive-range XOR',
    file: 'variants/consecutive-range-xor.go',
  },
  title: 'Missing Number by pairing off (XOR)',
  kicker: 'Every ticket number has a twin except one, and XOR makes twins vanish',
  steps: [
    {
      id: 'story',
      label: 'The raffle drawer',
      title: 'Which ticket is missing?',
      tone: 'teal',
      body: [
        'A raffle roll had tickets numbered **0 to 9** — ten tickets. Someone tidied the drawer, and now only nine are left, in a jumble: 9, 6, 4, 2, 3, 5, 7, 0, 1.',
        'No number shows up twice. Which ticket is [[pink|missing]]?',
      ],
      note: 'We found n = 9 tickets, so the full roll ran from 0 to n = 9.',
      scene: {
        kind: 'story',
        headline: 'Nine tickets found, one gone',
        props: [
          {
            icon: 'ticket',
            label: 'Tickets 0 to 9',
            sub: 'ten on the roll',
            tone: 'teal',
            badge: '10',
          },
          { icon: 'box', label: 'The drawer', sub: 'only nine inside', tone: 'orange', badge: '9' },
          { icon: 'magnifier', label: 'Missing one', sub: 'which number?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: pair numbers off and see who is left alone.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Add them up, or pair them off?',
      tone: 'pink',
      body: [
        'The main way adds: the full roll 0 to 9 totals 45, and subtracting every ticket in the drawer leaves 8.',
        'This way [[purple|pairs numbers off]] instead. Mix the roll and the drawer: every number shows up twice, except the missing one. A trick called **XOR** makes pairs vanish, so only the lonely number survives.',
      ],
      note: 'Both take one pass and keep one number. XOR never builds a big total.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to spot the gap',
        cards: [
          {
            title: 'Add them up',
            lines: ['total of 0 to 9', 'minus each ticket', 'what is left'],
            value: '1 number',
            tone: 'blue',
            icon: 'coin',
          },
          {
            title: 'Pair them off',
            lines: ['roll + drawer together', 'twins cancel out', 'the lonely one is left'],
            value: '1 number',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Here we follow the pairing, done with XOR.',
      },
    },
    {
      id: 'xor-rule',
      label: 'The XOR trick',
      title: 'XOR: the same number twice cancels',
      tone: 'purple',
      body: [
        'Write a number as **switches**: 6 is 0110 (the 4 and the 2 are on). XOR, written ^, compares two numbers switch by switch: a switch ends up on only if [[orange|exactly one]] of them has it on.',
        'So 6 ^ 6 = 0: every switch flips on, then back off. And x ^ 0 = x. The order never matters, so twins cancel wherever they meet.',
      ],
      note: 'Like light switches: press the same ones twice and the room is back as it was.',
      scene: {
        kind: 'grid',
        headline: 'Switches worth 8, 4, 2 and 1',
        colLabels: ['8', '4', '2', '1'],
        rowLabels: ['a', 'b', 'a^b'],
        cells: [
          [0, 1, 1, 0],
          [0, 0, 1, 1],
          [0, 1, 0, 1],
        ],
        frames: [
          {
            hint: '6 ^ 3: 6 is 0110, 3 is 0011. The 4 and the 1 are on in exactly one: 0101 = 5.',
            marks: [
              { r: 0, c: 1, c2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, c2: 3, tone: 'teal', style: 'fill' },
              { r: 2, c: 1, tone: 'orange', style: 'fill' },
              { r: 2, c: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'a', value: '6', tone: 'blue' },
              { label: 'b', value: '3', tone: 'teal' },
              { label: 'a ^ b', value: '5', tone: 'orange' },
            ],
          },
          {
            hint: '6 ^ 6: every switch matches, so every one ends up off. 6 ^ 6 = 0.',
            values: [
              [0, 1, 1, 0],
              [0, 1, 1, 0],
              [0, 0, 0, 0],
            ],
            fresh: true,
            marks: [
              { r: 0, c: 1, c2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 1, c2: 2, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'a', value: '6', tone: 'blue' },
              { label: 'b', value: '6', tone: 'blue' },
              { label: 'a ^ b', value: '0', tone: 'green' },
            ],
            say: { text: 'twins cancel: x ^ x = 0', tone: 'green' },
          },
          {
            hint: '8 ^ 0: nothing to flip, so 8 comes through unchanged. x ^ 0 = x.',
            values: [
              [1, 0, 0, 0],
              [0, 0, 0, 0],
              [1, 0, 0, 0],
            ],
            fresh: true,
            marks: [
              { r: 0, c: 0, tone: 'pink', style: 'fill' },
              { r: 2, c: 0, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'a', value: '8', tone: 'pink' },
              { label: 'b', value: '0' },
              { label: 'a ^ b', value: '8', tone: 'pink' },
            ],
            say: { text: 'a lone number survives: x ^ 0 = x', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'twins',
      label: 'Find the twins',
      title: 'Every number has a twin, except one',
      tone: 'blue',
      body: [
        'The code needs no separate roll: the drawer’s **positions** 0 to 8, plus the count n = 9, are exactly the roll 0 to 9.',
        'Put the positions and the tickets together. Each number appears [[green|twice]], except the [[pink|missing ticket]]: it is only a position.',
      ],
      note: 'This picture is only to see why. The code never matches twins by hand: XOR does it.',
      scene: {
        kind: 'array',
        headline: 'Positions 0–8 plus 9, and the tickets',
        showIndex: false,
        rows: [
          { label: 'position', values: positions },
          { label: 'ticket', values: drawer },
        ],
        frames: [
          {
            hint: 'Positions 0 to 8, plus n = 9 to start with: that is the full roll 0 to 9.',
            marks: [{ row: 0, from: 0, to: 8, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'start', value: 'n = 9', tone: 'purple' },
              { label: 'roll', value: '0 to 8, and 9', tone: 'blue' },
            ],
          },
          {
            hint: 'Ticket 9 twins with n = 9, ticket 6 with position 6, and so on.',
            marks: [
              { row: 1, from: 1, tone: 'green', style: 'ring' },
              { row: 0, from: 6, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
            ],
            links: [{ from: [1, 1], to: [0, 6], tone: 'green', label: 'twins' }],
            board: [
              { label: 'start', value: 'n = 9', tone: 'purple' },
              { label: 'twins', value: '6 and 6', tone: 'green' },
            ],
          },
          {
            hint: 'Every ticket finds a twin. Position 8 is the only number with none.',
            marks: [
              { row: 0, from: 0, to: 7, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 8, tone: 'green', style: 'done' },
              { row: 0, from: 8, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'no twin', value: '8', tone: 'pink' }],
            say: { text: 'XOR everything, and only 8 is left', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'XOR the drawer',
      title: 'Fold in each position and ticket',
      tone: 'green',
      body: [
        'missing starts at n = [[purple|9]]. At each spot it takes in the **position** and the **ticket**: missing ^= index ^ value.',
        'The strip shows the numbers still waiting for a twin. missing always equals all of them XORed together, so when twins meet, they vanish.',
      ],
      note: 'The waiting strip is only our picture. The code keeps just one number, missing.',
      scene: {
        kind: 'array',
        headline: 'One running XOR, one pass',
        showIndex: false,
        rows: [
          { label: 'position', values: positions },
          { label: 'ticket', values: drawer },
        ],
        frames: [
          {
            hint: 'Start: missing = n = 9. The 9 waits for its twin.',
            strip: { label: 'waiting', items: ['9'] },
            board: [
              { label: 'missing', value: '9', tone: 'purple' },
              { label: 'switches', value: '1001' },
            ],
          },
          ...xorFrames,
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Ticket 8 is the one that is gone',
      tone: 'pink',
      body: [
        'After the last spot, the only number still waiting is [[pink|8]], and missing = 8. Tickets 0 to 7 and 9 all found their twins.',
        'No big total was ever built: missing never needed more switches than the biggest number on the roll.',
      ],
      note: 'Answer: 8, the same as the main way.',
      scene: {
        kind: 'array',
        headline: 'The full roll with the gap circled',
        showIndex: false,
        rows: [{ label: 'full roll', values: roll }],
        frames: [
          {
            hint: 'Ticked numbers found their twins. The lonely 8 is the gap in the roll.',
            marks: [
              { from: 0, to: 7, tone: 'green', style: 'done' },
              { from: 9, tone: 'green', style: 'done' },
              { from: 8, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'missing', value: '8 (switches 1000)', tone: 'pink' }],
            say: { text: 'ticket 8 is the missing one ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'why-xor',
      label: 'Why XOR',
      title: 'Why XOR instead of adding?',
      tone: 'orange',
      body: [
        'Adding 0 to 100,000 gives **5,000,050,000**: too big for a 32-bit integer, which stops at about 2.1 billion. The main way uses int64 to stay safe.',
        'XOR only flips switches the numbers already have. Every number up to 100,000 fits in 17 switches, so the running XOR stays [[green|below 131,072]], however many tickets there are.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Tickets 0 to 100,000',
        cards: [
          {
            title: 'Running sum',
            lines: [
              'adds up to 5,000,050,000',
              'past 32 bits (2.1 billion)',
              'needs a wider integer',
            ],
            value: '5 billion',
            tone: 'orange',
            icon: 'coin',
          },
          {
            title: 'Running XOR',
            lines: ['same tickets', 'only 17 switches', 'never grows bigger'],
            value: '< 131,072',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'With 64-bit numbers both are fine. XOR stays small anyway.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'missing starts at n. The loop XORs in each position and each ticket. Twins cancel, and the one number with no twin is returned.',
      ],
      scene: {
        kind: 'code',
        code: 'func findMissingInConsecNums(a []int) int {\n\tmissing := len(a)\n\tfor index, value := range a {\n\t\tmissing ^= index ^ value\n\t}\n\treturn missing\n}\n',
        notes: [
          {
            match: 'missing := len(a)',
            note: 'start with n = 9, the roll’s last number',
            tone: 'purple',
            role: 'setup',
            why: 'Positions only go 0..8, so n is folded in first to give every number 0..9 a chance at a twin.',
          },
          {
            match: 'for index, value := range a',
            note: 'each spot: a position and a ticket',
            tone: 'blue',
            role: 'loop',
            why: 'One pass with no sorting: O(n) time and one number of memory.',
          },
          {
            match: 'missing ^= index ^ value',
            note: 'fold both in: twins cancel',
            tone: 'orange',
            role: 'update',
            why: 'x ^ x = 0, so every number that appears as both position and ticket vanishes; unlike a sum, XOR never overflows.',
          },
          {
            match: 'return missing',
            note: 'the number with no twin: 8',
            tone: 'green',
            role: 'result',
            why: 'Only 8 was folded in once (as a position), so it is all that is left.',
          },
        ],
        cost: {
          time: 'one pass over the tickets → O(n)',
          space: 'one running number → O(1)',
        },
      },
    },
  ],
};

export default spec;
