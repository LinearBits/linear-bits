import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 8 → true; second check n = 12 → false; trap n = 0 → false.
 * Trace of the repeated-halving variant (run instrumented):
 *   n = 8:  8 > 0; 8 even → 4, 4 even → 2, 2 even → 1; 1 is odd → stop; 1 == 1 → true
 *   n = 12: 12 > 0; 12 even → 6, 6 even → 3; 3 is odd → stop; 3 != 1 → false
 *   n = 0:  n <= 0 → false at once. Without that guard, 0 % 2 == 0 and 0 / 2 = 0
 *           forever (run with a cap: still looping after 10 halvings, n = 0).
 * Halvings (run): 8 → 3, 1,024 → 10, 2^30 → 30, 7 → 0 (odd, stops at once).
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-is-binary',
  solution: {
    approachId: 'repeated-halving-check',
    label: 'Repeated halving check',
    file: 'variants/repeated-halving-check.go',
  },
  title: 'Power of Two by halving',
  kicker: 'Run the doubling nights backwards: halve the pile until it is odd',
  steps: [
    {
      id: 'story',
      label: 'The doubling pile',
      title: 'Could the pile have grown to this?',
      tone: 'teal',
      body: [
        'A magic coin starts alone. Every night the pile **doubles**: 1, 2, 4, 8, 16… These are the powers of two.',
        'One morning you count [[teal|8]] coins. Could that be a doubling pile? What about [[orange|12]]?',
      ],
      note: '0 coins and negative piles never count: the pile starts at 1 and only grows.',
      scene: {
        kind: 'story',
        headline: 'Is n one of 1, 2, 4, 8, 16, …?',
        props: [
          { icon: 'coin', label: 'Doubling pile', sub: '1 2 4 8 16 …', tone: 'yellow' },
          { icon: 'magnifier', label: 'Is 8 one?', sub: 'n = 8', tone: 'teal' },
          { icon: 'magnifier', label: 'Is 12 one?', sub: 'n = 12', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: undo the nights by halving the pile.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One bit test, or halve and halve?',
      tone: 'pink',
      body: [
        'The main way writes n in binary and asks one AND question: is exactly **one** lamp lit?',
        'This way runs the doubling nights **backwards**: halve the pile as long as it is even. A real doubling pile shrinks all the way back to [[green|1]] coin. Anything else gets stuck on an odd pile bigger than 1.',
      ],
      note: 'It takes one step per doubling night, about log₂ n steps, while the bit test is always one step. Slower, but easy to believe.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to test a pile',
        cards: [
          {
            title: 'One bit test',
            lines: ['n & (n − 1) == 0?', 'exactly one lit lamp', 'the main way'],
            value: '1 step',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Halve and halve',
            lines: ['halve while it is even', 'stuck at 1 → yes', 'stuck at odd > 1 → no'],
            value: 'log n steps',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the halving.',
      },
    },
    {
      id: 'only-twos',
      label: 'Only 2s inside',
      title: 'A power of two is made of 2s only',
      tone: 'purple',
      body: [
        'Every night multiplies the pile by 2, so a doubling pile is 2 × 2 × 2 × … : [[purple|nothing but 2s]].',
        'Each halving takes one 2 away. Take them all and a power of two is back to **1**. Any other number has a different factor, like the [[orange|3]] in 12, that halving can never remove.',
      ],
      scene: {
        kind: 'array',
        headline: 'What each pile is made of',
        showIndex: false,
        rows: [
          { label: '8 =', values: [2, 2, 2] },
          { label: '12 =', values: [2, 2, 3] },
        ],
        frames: [
          {
            hint: '8 = 2 × 2 × 2: nothing but 2s. Take the three 2s away and 1 is left.',
            marks: [{ row: 0, from: 0, to: 2, tone: 'purple', style: 'fill' }],
            board: [{ label: '8', value: '2 × 2 × 2', tone: 'purple' }],
          },
          {
            hint: '12 = 2 × 2 × 3: once both 2s are gone, a 3 is left over. Odd, but not 1.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'purple', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'purple', style: 'fill' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: '8', value: '2 × 2 × 2', tone: 'purple' },
              { label: '12', value: '2 × 2 × 3', tone: 'orange' },
            ],
            say: { text: 'halving can only take away 2s', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'halve-8',
      label: 'Halve 8',
      title: 'Halve 8 until it is odd',
      tone: 'green',
      body: [
        'n = 8 is more than 0, so the loop starts. While n is **even** (n % 2 == 0), halve it.',
        'When n turns odd, the loop stops and the code asks one question: is n [[green|1]]?',
      ],
      scene: {
        kind: 'array',
        headline: 'n = 8',
        showIndex: false,
        rows: [{ label: 'pile', values: [8, '', '', ''] }],
        frames: [
          {
            hint: 'n = 8 is more than 0, so it passes the guard.',
            marks: [{ from: 0, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'n', value: '8' },
              { label: 'n <= 0', value: 'no' },
            ],
          },
          {
            hint: '8 % 2 = 0, even: halve it. n = 4.',
            values: [[8, 4, '', '']],
            hops: [{ from: 0, to: 1, tone: 'blue', label: '÷ 2' }],
            board: [
              { label: 'n', value: '4', tone: 'blue' },
              { label: 'halvings', value: '1' },
            ],
          },
          {
            hint: '4 % 2 = 0, even: halve again. n = 2.',
            values: [[8, 4, 2, '']],
            hops: [
              { from: 0, to: 1, tone: 'blue', label: '÷ 2' },
              { from: 1, to: 2, tone: 'blue', label: '÷ 2' },
            ],
            board: [
              { label: 'n', value: '2', tone: 'blue' },
              { label: 'halvings', value: '2' },
            ],
          },
          {
            hint: '2 % 2 = 0, even: halve again. n = 1.',
            values: [[8, 4, 2, 1]],
            hops: [
              { from: 0, to: 1, tone: 'blue', label: '÷ 2' },
              { from: 1, to: 2, tone: 'blue', label: '÷ 2' },
              { from: 2, to: 3, tone: 'blue', label: '÷ 2' },
            ],
            board: [
              { label: 'n', value: '1', tone: 'blue' },
              { label: 'halvings', value: '3' },
            ],
          },
          {
            hint: '1 % 2 = 1, odd: the loop stops. n == 1, so the answer is true.',
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'fill' },
              { from: 3, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'n', value: '1' },
              { label: 'n == 1', value: 'yes → true', tone: 'green' },
            ],
            say: { text: '8 shrank all the way back to one coin', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'halve-12',
      label: 'Halve 12',
      title: '12 gets stuck on 3',
      tone: 'orange',
      body: [
        'Now n = 12. It halves twice, to 6 and then to 3. But 3 is [[orange|odd]], so the loop stops there.',
        'The pile is not one coin, so 12 can never have come from doubling.',
      ],
      scene: {
        kind: 'array',
        headline: 'n = 12',
        showIndex: false,
        rows: [{ label: 'pile', values: [12, '', ''] }],
        frames: [
          {
            hint: 'n = 12 is more than 0, so it passes the guard.',
            marks: [{ from: 0, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'n', value: '12' },
              { label: 'n <= 0', value: 'no' },
            ],
          },
          {
            hint: '12 % 2 = 0, even: halve it. n = 6.',
            values: [[12, 6, '']],
            hops: [{ from: 0, to: 1, tone: 'blue', label: '÷ 2' }],
            board: [
              { label: 'n', value: '6', tone: 'blue' },
              { label: 'halvings', value: '1' },
            ],
          },
          {
            hint: '6 % 2 = 0, even: halve again. n = 3.',
            values: [[12, 6, 3]],
            hops: [
              { from: 0, to: 1, tone: 'blue', label: '÷ 2' },
              { from: 1, to: 2, tone: 'blue', label: '÷ 2' },
            ],
            board: [
              { label: 'n', value: '3', tone: 'blue' },
              { label: 'halvings', value: '2' },
            ],
          },
          {
            hint: '3 % 2 = 1, odd: the loop stops. n is 3, not 1, so the answer is false.',
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'fill' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'n', value: '3' },
              { label: 'n == 1', value: 'no → false', tone: 'red' },
            ],
            say: { text: 'stuck on 3: the leftover factor', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'zero',
      label: 'The zero trap',
      title: 'Why n <= 0 is checked first',
      tone: 'red',
      body: [
        '0 is even, and half of 0 is still 0. Without a guard the loop would halve 0 forever and the program would [[red|hang]].',
        'So the code first turns away n <= 0. That also handles negative piles: no pile has fewer than zero coins.',
      ],
      note: 'The main way needs the same guard for another reason: 0 & −1 is 0, so its AND alone would say yes.',
      scene: {
        kind: 'array',
        headline: 'n = 0, without the guard',
        showIndex: false,
        rows: [{ label: 'pile', values: [0, '', '', ''] }],
        frames: [
          {
            hint: 'Pretend there is no guard. 0 % 2 = 0, so 0 counts as even: halve it.',
            marks: [{ from: 0, tone: 'red', style: 'ring' }],
            board: [{ label: 'n % 2', value: '0 → even', tone: 'red' }],
          },
          {
            hint: '0 / 2 = 0. Still 0, still even. Halve again… and again… it never ends.',
            values: [[0, 0, 0, 0]],
            hops: [
              { from: 0, to: 1, tone: 'red', label: '÷ 2' },
              { from: 1, to: 2, tone: 'red', label: '÷ 2' },
              { from: 2, to: 3, tone: 'red', label: '÷ 2' },
            ],
            board: [{ label: 'n', value: '0, 0, 0, …', tone: 'red' }],
            say: { text: 'stuck forever!', tone: 'red' },
          },
          {
            hint: 'The real code asks n <= 0 first and returns false at once.',
            fresh: true,
            values: [[0, '', '', '']],
            marks: [{ from: 0, tone: 'red', style: 'cross' }],
            board: [
              { label: 'n <= 0', value: 'yes', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
            say: { text: 'the guard stops it before the loop', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the three answers',
      tone: 'pink',
      body: [
        '[[green|8]] halves all the way down to 1 → **true**. [[orange|12]] gets stuck on 3 → **false**. [[red|0]] is turned away by the guard → **false**.',
      ],
      scene: {
        kind: 'array',
        headline: 'Halve while even, then ask: is it 1?',
        showIndex: false,
        rows: [
          { label: 'n', values: [8, 12, 0] },
          { label: 'ends at', values: [1, 3, '–'] },
          { label: 'answer', values: ['yes', 'no', 'no'] },
        ],
        frames: [
          {
            hint: 'Only 8 ends at 1. 12 gets stuck on 3, and 0 never gets past the guard.',
            marks: [
              { row: 2, from: 0, tone: 'green', style: 'done' },
              { row: 2, from: 1, tone: 'red', style: 'cross' },
              { row: 2, from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: '8', value: 'true', tone: 'green' },
              { label: '12', value: 'false', tone: 'red' },
              { label: '0', value: 'false', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many halvings',
      title: 'One halving per doubling night',
      tone: 'purple',
      body: [
        'A power of two 2^k needs k halvings to get back to 1, so the loop runs about **log₂ n** times. An odd n stops at once.',
        'That is quick: even a doubling pile of over a billion coins (2^30) takes only 30 halvings. The bit test takes [[blue|1 step]] for any n.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Halvings to get back to one coin',
        rows: [
          { left: '8', right: '3 halvings' },
          { left: '1,024', right: '10 halvings' },
          { left: '1,073,741,824', right: '30 halvings' },
        ],
        mood: 'happy',
        footer: 'Bit test: 1 step for every one of them.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The guard turns away 0 and negatives. The loop undoes one doubling night per turn while n is even. Then the pile must be exactly one coin.',
      ],
      note: 'The code changes its own copy of n; the caller’s number is untouched.',
      scene: {
        kind: 'code',
        code: 'func isBinary(n int) bool {\n\tif n <= 0 {\n\t\treturn false\n\t}\n\tfor n%2 == 0 {\n\t\tn /= 2\n\t}\n\treturn n == 1\n}\n',
        notes: [
          {
            match: 'func isBinary',
            note: 'is n one of 1, 2, 4, 8, …?',
            tone: 'teal',
            role: 'setup',
            why: 'The whole question: could a pile that starts at 1 coin and doubles each night reach n?',
          },
          {
            match: 'if n <= 0',
            note: 'no pile, or a negative one',
            tone: 'red',
            role: 'guard',
            why: 'Without it, 0 is even forever: 0 / 2 = 0, and the halving loop never stops.',
          },
          {
            match: 'return false',
            note: 'turn it away at once',
            tone: 'red',
            role: 'result',
            why: 'A pile starts at 1 coin and only doubles, so it can never be 0 or negative.',
          },
          {
            match: 'for n%2 == 0',
            note: 'while the pile is even…',
            tone: 'blue',
            role: 'loop',
            why: 'One turn per doubling night: 8 takes 3, about log₂ n steps where the bit test takes one.',
          },
          {
            match: 'n /= 2',
            note: '…undo one doubling night',
            tone: 'blue',
            role: 'update',
            why: 'Halving walks the pile back: 8 → 4 → 2 → 1, but 12 → 6 → 3 gets stuck.',
          },
          {
            match: 'return n == 1',
            note: 'back to one coin? power of two',
            tone: 'green',
            role: 'result',
            why: 'Only 2s were divided out, so reaching 1 means n was made of 2s only; 3 means it was not.',
          },
        ],
        cost: {
          time: 'one halving per doubling night → O(log n)',
          space: 'just n itself → O(1)',
        },
      },
    },
  ],
};

export default spec;
