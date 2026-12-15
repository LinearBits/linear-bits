import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Examples: n = 8 → true, n = 12 → false (also n = 1 → true, n = 0 → false).
 * Instrumented run of variants/repeated-halving.go:
 *   8:  8 > 0. 8 even → 4, 4 even → 2, 2 even → 1. n = 1 ends the loop → true (3 halvings)
 *   12: 12 > 0. 12 even → 6, 6 even → 3. 3 > 1 and odd → false (2 halvings)
 *   1:  1 > 1 is false, the loop never runs → true
 *   0, −4: n <= 0 → false before the loop
 *   1024 → 10 halvings → true; 1073741824 (2^30) → 30 halvings → true
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-power-two',
  solution: {
    approachId: 'repeated-halving',
    label: 'Repeated halving',
    file: 'variants/repeated-halving.go',
  },
  title: 'Power of two by repeated halving',
  kicker: 'Run the doubling piggy bank backwards, one night at a time',
  steps: [
    {
      id: 'story',
      label: 'The doubling bank',
      title: 'Is this number a doubling number?',
      tone: 'teal',
      body: [
        'A magic piggy bank starts with 1 coin and **doubles** every night: 1, 2, 4, 8, 16, 32 … These are the powers of two.',
        'Someone shows you a number of coins. Could the bank ever hold exactly that many? Is [[green|8]] one? Is [[red|12]]?',
      ],
      note: '1 counts too: it is 2 to the power 0, the bank before any night has passed.',
      scene: {
        kind: 'story',
        headline: 'Is n one of 1, 2, 4, 8, 16 …?',
        props: [
          { icon: 'coin', label: 'Start', sub: '1 coin', tone: 'orange', badge: '1' },
          { icon: 'clock', label: 'Every night', sub: 'coins × 2', tone: 'blue' },
          { icon: 'magnifier', label: 'n coins', sub: '8? 12?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'double', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'ever n?', tone: 'faint', dashed: true },
        ],
        footer: 'This time: run the bank backwards, one night at a time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One bit trick, or undo every night?',
      tone: 'pink',
      body: [
        'The main way writes n in binary and uses one clever AND: n & (n − 1) is zero only when a single switch is on. One step, always.',
        'This way needs no binary at all: run the bank [[green|backwards]]. Each halving undoes one night. It costs one step per night instead of one step in total, but every step is plain school maths.',
      ],
      note: 'Same answers both ways. The halving way is O(log n): about 30 steps for a billion coins.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to test n',
        cards: [
          {
            title: 'Bit trick',
            lines: ['n & (n − 1)', 'zero means yes', 'always one step'],
            value: 'O(1)',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Keep halving',
            lines: ['undo a night: n ÷ 2', 'odd above 1? no', 'reach 1? yes'],
            value: 'O(log n)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the halving.',
      },
    },
    {
      id: 'idea',
      label: 'Undo a night',
      title: 'Halving undoes one night',
      tone: 'orange',
      body: [
        'Every night the bank doubles, so every number it holds after the first night is **even**, and half of it is what the bank held the night before.',
        'So keep halving. Reach 1 and you have found the very first night. Meet an [[red|odd]] number above 1 first, and no night could ever have made it.',
      ],
      note: 'The box number under each pile is how many nights have passed.',
      scene: {
        kind: 'array',
        headline: 'The bank night by night',
        rows: [{ label: 'coins', values: [1, 2, 4, 8] }],
        frames: [
          {
            hint: 'Forwards: each night doubles the coins. 1 → 2 → 4 → 8.',
            hops: [
              { from: 0, to: 1, tone: 'blue', label: '× 2' },
              { from: 1, to: 2, tone: 'blue', label: '× 2' },
              { from: 2, to: 3, tone: 'blue', label: '× 2' },
            ],
          },
          {
            hint: 'Backwards: each halving steps back one night. 8 → 4 → 2 → 1.',
            hops: [
              { from: 3, to: 2, tone: 'green', label: '÷ 2' },
              { from: 2, to: 1, tone: 'green', label: '÷ 2' },
              { from: 1, to: 0, tone: 'green', label: '÷ 2' },
            ],
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
            say: { text: 'back at 1 coin: the very first night', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-8',
      label: 'Halve 8',
      title: 'Halve 8 all the way back to 1',
      tone: 'green',
      body: [
        'n = 8 is above 0, so the halving starts. While n is bigger than 1, check that it is **even**, then halve it.',
        '8, 4 and 2 are all even. Three halvings later n is [[green|1]], so the loop stops: 8 is a power of two.',
      ],
      note: 'Three halvings means the bank needed three nights: 1 → 2 → 4 → 8.',
      scene: {
        kind: 'array',
        headline: 'n = 8, halved until it reaches 1',
        rows: [{ label: 'n', values: [8, '', '', ''] }],
        frames: [
          {
            hint: 'n = 8. It is above 0, so start halving.',
            pointers: [{ at: 0, label: 'n', tone: 'blue' }],
            board: [{ label: 'n', value: '8' }],
          },
          {
            hint: '8 > 1 and 8 is even: halve it. n = 4.',
            values: [[8, 4, '', '']],
            pointers: [{ at: 1, label: 'n', tone: 'blue' }],
            hops: [{ from: 0, to: 1, tone: 'green', label: '÷ 2' }],
            board: [
              { label: '8 % 2', value: '0, even' },
              { label: 'n', value: '4' },
            ],
          },
          {
            hint: '4 > 1 and 4 is even: halve it. n = 2.',
            values: [[8, 4, 2, '']],
            pointers: [{ at: 2, label: 'n', tone: 'blue' }],
            hops: [{ from: 1, to: 2, tone: 'green', label: '÷ 2' }],
            board: [
              { label: '4 % 2', value: '0, even' },
              { label: 'n', value: '2' },
            ],
          },
          {
            hint: '2 > 1 and 2 is even: halve it. n = 1.',
            values: [[8, 4, 2, 1]],
            pointers: [{ at: 3, label: 'n', tone: 'blue' }],
            hops: [{ from: 2, to: 3, tone: 'green', label: '÷ 2' }],
            board: [
              { label: '2 % 2', value: '0, even' },
              { label: 'n', value: '1' },
            ],
          },
          {
            hint: 'n = 1: n > 1 is false, so the loop stops. Return true.',
            pointers: [{ at: 3, label: 'n', tone: 'green' }],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [
              { label: 'halvings', value: '3' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-12',
      label: 'Halve 12',
      title: 'Halve 12 until it gets stuck',
      tone: 'red',
      body: [
        '12 starts well: 12 is even, so it halves to 6, and 6 halves to 3.',
        'But 3 is bigger than 1 and [[red|odd]]. Half of 3 coins is not a whole number of coins, so no night could have left 3 in the bank. 12 is not a power of two.',
      ],
      note: '12 = 4 × 3. The halving strips off the 4 and finds the 3 left behind.',
      scene: {
        kind: 'array',
        headline: 'n = 12, halved until something stops it',
        rows: [{ label: 'n', values: [12, '', ''] }],
        frames: [
          {
            hint: 'n = 12. It is above 0, so start halving.',
            pointers: [{ at: 0, label: 'n', tone: 'blue' }],
            board: [{ label: 'n', value: '12' }],
          },
          {
            hint: '12 > 1 and 12 is even: halve it. n = 6.',
            values: [[12, 6, '']],
            pointers: [{ at: 1, label: 'n', tone: 'blue' }],
            hops: [{ from: 0, to: 1, tone: 'green', label: '÷ 2' }],
            board: [
              { label: '12 % 2', value: '0, even' },
              { label: 'n', value: '6' },
            ],
          },
          {
            hint: '6 > 1 and 6 is even: halve it. n = 3.',
            values: [[12, 6, 3]],
            pointers: [{ at: 2, label: 'n', tone: 'blue' }],
            hops: [{ from: 1, to: 2, tone: 'green', label: '÷ 2' }],
            board: [
              { label: '6 % 2', value: '0, even' },
              { label: 'n', value: '3' },
            ],
          },
          {
            hint: '3 > 1, but 3 is odd: it can’t be halved evenly. Return false.',
            pointers: [{ at: 2, label: 'n', tone: 'red' }],
            marks: [{ from: 2, tone: 'red', style: 'ring' }],
            board: [
              { label: '3 % 2', value: '1, odd', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
            say: { text: 'stuck on an odd number above 1', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'One and zero',
      title: 'The two smallest cases',
      tone: 'orange',
      body: [
        '**n = 1** is 2 to the power 0. 1 > 1 is false, so the loop never runs and the code returns true. Correct.',
        '**n = 0** is a trap: it would skip the loop too and wrongly return true. That is why the code checks [[orange|n ≤ 0]] first. Negative numbers fall into the same check.',
      ],
      note: 'Without the n ≤ 0 check, 0 and −4 would both come out true.',
      scene: {
        kind: 'cards',
        headline: 'Before the halving starts',
        cards: [
          {
            title: 'n = 1',
            lines: ['1 > 1 is false', 'the loop never runs', 'it is 2 to the 0'],
            value: 'true',
            tone: 'green',
            icon: 'coin',
          },
          {
            title: 'n ≤ 0',
            lines: ['0 or −4 coins', 'would skip the loop', 'so it is checked first'],
            value: 'false',
            tone: 'red',
            icon: 'bomb',
          },
        ],
        footer: 'n ≤ 0 comes first, then the halving loop.',
      },
    },
    {
      id: 'cost',
      label: 'How many halvings',
      title: 'One halving per night',
      tone: 'purple',
      body: [
        'A power of two needs one halving for every night the bank doubled. 1,024 is ten nights, so ten halvings.',
        'Even a billion-coin bank, 2 to the 30, takes only **30** halvings. The bit trick would take one step, but 30 is still tiny.',
      ],
      note: 'An odd number stops even sooner: its very first check fails.',
      scene: {
        kind: 'growth',
        headline: 'Halvings for a power of two',
        rows: [
          { left: 'n = 8', right: '3 halvings' },
          { left: 'n = 1,024', right: '10 halvings' },
          { left: '1,073,741,824', right: '30 halvings' },
        ],
        mood: 'happy',
        footer: 'Doubling the coins adds just one more halving.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answers',
      tone: 'pink',
      body: [
        '8 halves cleanly all the way to 1: [[green|true]], the bank holds 8 coins after 3 nights.',
        '12 gets stuck at the odd 3: [[red|false]], no night ever leaves 12 coins.',
      ],
      note: 'Answers: 8 → true, 12 → false.',
      scene: {
        kind: 'array',
        headline: 'Both halving trails',
        showIndex: false,
        rows: [
          { label: 'from 8', values: [8, 4, 2, 1] },
          { label: 'from 12', values: [12, 6, 3] },
        ],
        frames: [
          {
            hint: 'Reaching 1 means yes. Stopping on an odd number above 1 means no.',
            marks: [
              { row: 0, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: '8', value: 'true', tone: 'green' },
              { label: '12', value: 'false', tone: 'red' },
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
        'First the n ≤ 0 guard, then the loop: while n is above 1, an odd n means false, and an even n is halved. Reaching 1 means true.',
      ],
      note: 'n /= 2 is whole-number division, which is exact here because n was just checked to be even.',
      scene: {
        kind: 'code',
        code: 'func powerTwo(n int) bool {\n\tif n <= 0 {\n\t\treturn false\n\t}\n\tfor n > 1 {\n\t\tif n%2 != 0 {\n\t\t\treturn false\n\t\t}\n\t\tn /= 2\n\t}\n\treturn true\n}',
        notes: [
          {
            match: 'if n <= 0',
            note: 'no coins or fewer: never a power of two',
            tone: 'orange',
            role: 'guard',
            why: 'Without it, 0 and −4 would skip the loop and come out true.',
          },
          {
            match: 'return false',
            note: 'turn it away',
            tone: 'orange',
            role: 'result',
            why: 'A bank that starts at 1 coin and doubles can never hold 0 or fewer.',
          },
          {
            match: 'for n > 1',
            note: 'keep going until n is down to 1',
            tone: 'blue',
            role: 'loop',
            why: 'One turn per night undone: 8 takes 3, so about log n steps where the bit trick takes one.',
          },
          {
            match: 'if n%2 != 0',
            note: 'odd above 1: no night made this',
            tone: 'red',
            role: 'compare',
            why: 'Every night doubles, so a power of two above 1 is always even; 12 gets stuck at 3.',
          },
          {
            match: 'return false',
            note: 'stuck: not a doubling number',
            tone: 'red',
            role: 'result',
            why: '3 cannot be halved evenly, so 12 is not a power of two.',
          },
          {
            match: 'n /= 2',
            note: 'undo one night',
            tone: 'green',
            role: 'update',
            why: 'n was just checked to be even, so halving is exact: 8 → 4 → 2 → 1.',
          },
          {
            match: 'return true',
            note: 'reached 1: a power of two',
            tone: 'green',
            role: 'result',
            why: 'Only 2s were divided out, so n was 1 doubled some number of nights.',
          },
        ],
        cost: {
          time: 'one halving per doubling → O(log n)',
          space: 'just n itself → O(1)',
        },
      },
    },
  ],
};

export default spec;
