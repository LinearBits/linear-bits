import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 13 → true, n = 10 → false, n = -3 → true (the reference spec's three).
 * Trace from a Go run of the alternate (n / 2, n % 2, n%2 != 0):
 *   13: 13 / 2 = 6, 13 % 2 = 1  → 1 != 0 → true
 *   10: 10 / 2 = 5, 10 % 2 = 0  → 0 != 0 is false → false
 *   -3: -3 / 2 = -1 (Go truncates toward zero), -3 % 2 = -1 → -1 != 0 → true
 *       ("n%2 == 1" would say false here: the reason the code tests against 0.)
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-is-odd-number',
  solution: {
    approachId: 'remainder-parity-check',
    label: 'Remainder parity check',
    file: 'variants/remainder-parity-check.go',
  },
  title: 'Is Odd Number by the leftover',
  kicker: 'Deal the cards in pairs and look at what is still in your hand',
  steps: [
    {
      id: 'story',
      label: 'Deal in pairs',
      title: 'Is one card left over?',
      tone: 'teal',
      body: [
        'Two friends share a pile of [[teal|13]] cards: one for you, one for me, again and again.',
        'If one card is left over at the end, the pile was **odd**. If nothing is left, it was **even**. Can we tell without dealing the whole pile?',
      ],
      note: 'n can also be negative, like −3. Odd and even still make sense there.',
      scene: {
        kind: 'story',
        headline: 'Odd pile or even pile?',
        props: [
          { icon: 'cards', label: 'A pile of 13', sub: 'n = 13', tone: 'teal', badge: '13' },
          { icon: 'person', label: 'Deal in pairs', sub: 'one each', tone: 'blue' },
          { icon: 'magnifier', label: 'One left over?', sub: 'odd: true', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: divide by 2 and look at what is left over.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A lamp, or a leftover?',
      tone: 'pink',
      body: [
        'The main way peeks at the last binary lamp: n & 1 is 1 exactly when n is odd.',
        'This way does what the story does: [[green|divide by 2]] and look at the **remainder**, n % 2. Nothing left over means even, anything left over means odd. Both are one tiny step, so neither is faster.',
      ],
      note: 'The catch: in Go a remainder can be negative, so the test is “not 0”, never “equals 1”.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to spot an odd pile',
        cards: [
          {
            title: 'Lamp test',
            lines: ['look at the last bit', 'n & 1 == 1', 'the main way'],
            value: 'O(1)',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Leftover test',
            lines: ['deal n into pairs', 'remainder n % 2', 'odd when it is not 0'],
            value: 'O(1)',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the leftover test.',
      },
    },
    {
      id: 'deal-13',
      label: 'Deal 13',
      title: 'Dividing by 2 is dealing in pairs',
      tone: 'orange',
      body: [
        'Deal the 13 cards: one to [[blue|you]], one to [[orange|me]], round after round. Every full round is one pair, so 13 / 2 counts the rounds: **6**.',
        'One card is still in the hand. That leftover is the **remainder**: 13 % 2 = [[green|1]]. It is not 0, so 13 is odd.',
      ],
      note: 'n / 2 counts the pairs, n % 2 is what the pairs could not use.',
      scene: {
        kind: 'array',
        headline: 'Deal 13 cards, one each per round',
        showIndex: false,
        rows: [
          { label: 'you', values: ['', '', '', '', '', '', ''] },
          { label: 'me', values: ['', '', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Thirteen cards in the hand. Nobody has any yet.',
            board: [{ label: 'in hand', value: '13 cards', tone: 'teal' }],
          },
          {
            hint: 'Six full rounds: cards 1 to 12 go out in pairs. 13 / 2 = 6.',
            values: [
              [1, 3, 5, 7, 9, 11, ''],
              [2, 4, 6, 8, 10, 12, ''],
            ],
            marks: [
              { row: 0, from: 0, to: 5, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, to: 5, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: '13 / 2', value: '6 pairs', tone: 'blue' },
              { label: 'in hand', value: '1 card', tone: 'teal' },
            ],
          },
          {
            hint: 'Card 13 goes to you, but there is no card for me: 1 left over. 13 % 2 = 1.',
            values: [
              [1, 3, 5, 7, 9, 11, 13],
              [2, 4, 6, 8, 10, 12, ''],
            ],
            marks: [
              { row: 0, from: 0, to: 5, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, to: 5, tone: 'orange', style: 'fill' },
              { row: 0, from: 6, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: '13 / 2', value: '6 pairs', tone: 'blue' },
              { label: '13 % 2', value: '1', tone: 'green' },
              { label: 'odd?', value: '1 ≠ 0 → true', tone: 'green' },
            ],
            say: { text: 'a leftover card → odd', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'deal-10',
      label: 'Deal 10',
      title: 'Ten cards: nothing left over',
      tone: 'blue',
      body: [
        'Now a pile of [[teal|10]]. Five full rounds use up every card, so 10 / 2 = 5 and the remainder 10 % 2 is [[red|0]].',
        'Nothing left over means even, so n % 2 != 0 is false.',
      ],
      scene: {
        kind: 'array',
        headline: 'Deal 10 cards, one each per round',
        showIndex: false,
        rows: [
          { label: 'you', values: ['', '', '', '', ''] },
          { label: 'me', values: ['', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Ten cards in the hand.',
            board: [{ label: 'in hand', value: '10 cards', tone: 'teal' }],
          },
          {
            hint: 'Five full rounds use up every card. 10 / 2 = 5.',
            values: [
              [1, 3, 5, 7, 9],
              [2, 4, 6, 8, 10],
            ],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, to: 4, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: '10 / 2', value: '5 pairs', tone: 'blue' },
              { label: 'in hand', value: '0 cards', tone: 'teal' },
            ],
          },
          {
            hint: 'The hand is empty: 10 % 2 = 0. The remainder is 0, so 10 is even.',
            marks: [
              { row: 0, from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: '10 % 2', value: '0', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
            say: { text: 'every card has a partner → even', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'negative',
      label: 'Negative −3',
      title: 'For −3 the leftover is −1',
      tone: 'red',
      body: [
        'Go’s / chops toward **zero**: −3 / 2 is −1, not −2. The remainder is what that pair leaves: −3 − (2 × −1) = [[red|−1]].',
        'So an odd negative number leaves −1, not 1. That is why the test is [[green|!= 0]]: −1 is not 0, so −3 is odd.',
      ],
      note: '“n % 2 == 1” would call −3 even. The main way dodges that trap with a bit test; this way dodges it with != 0.',
      scene: {
        kind: 'array',
        headline: 'Walk from 0 down to −3',
        showIndex: false,
        rows: [{ label: 'line', values: [-3, -2, -1, 0] }],
        frames: [
          {
            hint: 'n = −3 on the number line. Start counting pairs from 0.',
            marks: [
              { from: 3, tone: 'teal', style: 'ring' },
              { from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'n', value: '−3', tone: 'orange' }],
          },
          {
            hint: 'One pair (2 steps) down goes from 0 to −2. A pair downward counts −1: −3 / 2 = −1.',
            marks: [{ from: 0, tone: 'orange', style: 'ring' }],
            hops: [{ from: 3, to: 1, tone: 'blue', label: 'one pair' }],
            board: [{ label: '−3 / 2', value: '−1', tone: 'blue' }],
          },
          {
            hint: 'Another pair would overshoot to −4. The last step, −2 to −3, is the leftover: −1.',
            marks: [{ from: 0, tone: 'red', style: 'ring' }],
            hops: [
              { from: 3, to: 1, tone: 'blue', label: 'one pair' },
              { from: 1, to: 0, tone: 'red', label: '−1 left' },
            ],
            board: [
              { label: '−3 / 2', value: '−1', tone: 'blue' },
              { label: '−3 % 2', value: '−1', tone: 'red' },
            ],
          },
          {
            hint: '−1 != 0 is true, so −3 is odd. A test for “== 1” would have said false.',
            marks: [{ from: 0, tone: 'green', style: 'done' }],
            board: [
              { label: '−3 % 2', value: '−1', tone: 'red' },
              { label: '!= 0', value: 'true ✓', tone: 'green' },
              { label: '== 1', value: 'false ✗', tone: 'red' },
            ],
            say: { text: 'test for “not 0”, never for 1', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the leftovers',
      tone: 'pink',
      body: [
        'The leftover is 1 for [[green|13]] and −1 for [[green|−3]]: both are not 0, so both are odd. It is 0 for [[red|10]], so 10 is even.',
      ],
      scene: {
        kind: 'array',
        headline: 'n % 2 != 0?',
        showIndex: false,
        rows: [
          { label: 'n', values: [13, 10, -3] },
          { label: 'n % 2', values: [1, 0, -1] },
          { label: 'odd?', values: ['yes', 'no', 'yes'] },
        ],
        frames: [
          {
            hint: '13 → 1, odd. 10 → 0, even. −3 → −1, odd.',
            marks: [
              { row: 2, from: 0, tone: 'green', style: 'done' },
              { row: 2, from: 1, tone: 'red', style: 'cross' },
              { row: 2, from: 2, tone: 'green', style: 'done' },
            ],
            board: [
              { label: '13', value: 'true', tone: 'green' },
              { label: '10', value: 'false', tone: 'red' },
              { label: '−3', value: 'true', tone: 'green' },
            ],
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
        'One line: n % 2 is the card left over after dealing in pairs, and any leftover that is not 0 (1 or −1) means odd.',
      ],
      note: 'Writing != 0 instead of == 1 is what keeps negative odd numbers right.',
      scene: {
        kind: 'code',
        code: 'func isOddNumber(n int) bool {\n\treturn n%2 != 0\n}\n',
        notes: [
          {
            match: 'func isOddNumber',
            note: 'one card left over?',
            tone: 'teal',
            role: 'setup',
            why: 'Deal the cards in pairs: n is odd exactly when one card has no partner.',
          },
          {
            match: 'return n%2 != 0',
            note: 'leftover not 0 → odd (1 or −1)',
            tone: 'green',
            role: 'result',
            why: 'Go’s remainder keeps the sign, so −3 % 2 is −1; testing != 0 instead of == 1 keeps −3 odd.',
          },
        ],
        cost: {
          time: 'one division, one compare → O(1)',
          space: 'nothing extra → O(1)',
        },
      },
    },
  ],
};

export default spec;
