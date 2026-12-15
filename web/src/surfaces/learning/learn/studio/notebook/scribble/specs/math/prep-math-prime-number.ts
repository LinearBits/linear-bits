import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Examples: n = 97 → true, n = 91 → false (91 = 7 × 13).
 * Instrumented trace of the catalog solution:
 *   97: odd. i=3 (9 ≤ 97) 97%3=1; i=5 (25) 2; i=7 (49) 6; i=9 (81) 7;
 *       i=11: 121 > 97 → stop → true.
 *   91: odd. i=3 (9) 91%3=1; i=5 (25) 1; i=7 (49) 0 → false.
 *   Also: 1 → false (< 2), 2 → true, 36 and 100 → false (even).
 */

const testers = [3, 5, 7, 9, 11];
const squares = [9, 25, 49, 81, 121];

const spec: ScribbleSpec = {
  itemId: 'prep-math-prime-number',
  title: 'How Prime number works',
  kicker: 'A tray of cookies that refuses to make a neat rectangle',
  steps: [
    {
      id: 'story',
      label: 'The cookie tray',
      title: 'Can the cookies make a rectangle?',
      tone: 'teal',
      body: [
        'You bake [[orange|97]] cookies and want to lay them out in a neat rectangle: equal rows, at least 2 rows and at least 2 per row.',
        'If no rectangle works and only one long line does, the number is **prime**. Is 97 prime? Is 91?',
      ],
      note: 'A prime is a whole number above 1 whose only divisors are 1 and itself.',
      scene: {
        kind: 'story',
        headline: 'Is n prime?',
        props: [
          {
            icon: 'plates',
            label: '97 cookies',
            sub: 'one big batch',
            tone: 'orange',
            badge: '97',
          },
          { icon: 'box', label: 'Rectangle tray', sub: 'rows × columns', tone: 'blue' },
          { icon: 'magnifier', label: 'Prime?', sub: 'only one line', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'arrange', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'A divisor = a row length that leaves no cookie over.',
      },
    },
    {
      id: 'slow',
      label: 'Try every row?',
      title: 'Trying every row length is a lot',
      tone: 'pink',
      body: [
        'The plain way: try every row length from 2 up to 96 and see if one leaves no cookie over. For 97, that is **95 tries**.',
        'For a number near a billion, that is close to a billion tries. Most of them are wasted.',
      ],
      note: 'Soon we will only need 4 tries for 97.',
      scene: {
        kind: 'growth',
        headline: 'Tries when every length is tested',
        rows: [
          { left: 'n = 97', right: '95 tries' },
          { left: 'n = 10,007', right: '10,005 tries' },
          { left: 'n ≈ 1 billion', right: '≈ 1 billion tries' },
        ],
        mood: 'worried',
        footer: 'Divisors come in pairs. That saves most of the work.',
      },
    },
    {
      id: 'pairs',
      label: 'Divisors in pairs',
      title: 'Every divisor has a partner',
      tone: 'orange',
      body: [
        'Take 36 cookies. Each rectangle is a pair: 2 rows of 18, 3 of 12, 4 of 9, 6 of 6. The small side is never bigger than **6**, because 6 × 6 = 36.',
        'So if n has any divisor, it has one no bigger than its [[orange|square root]]. Stop testing once i × i is past n.',
      ],
      note: 'If both sides were bigger than the square root, their product would be bigger than n.',
      scene: {
        kind: 'array',
        headline: 'The rectangles of 36',
        showIndex: false,
        rows: [
          { label: 'small side', values: [1, 2, 3, 4, 6] },
          { label: 'big side', values: [36, 18, 12, 9, 6] },
        ],
        frames: [
          {
            hint: 'Each column is one pair: small side × big side = 36.',
            links: [
              { from: [0, 1], to: [1, 1], tone: 'orange', label: '× 18' },
              { from: [0, 3], to: [1, 3], tone: 'orange', label: '× 9' },
            ],
          },
          {
            hint: 'Every small side is at most 6, the square root of 36.',
            marks: [
              { row: 0, from: 0, to: 4, tone: 'orange', style: 'fill' },
              { row: 0, from: 4, tone: 'orange', style: 'ring' },
              { row: 1, from: 4, tone: 'orange', style: 'ring' },
            ],
            say: { text: 'test small sides only: up to 6', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'rules',
      label: 'Quick checks first',
      title: 'Throw out the easy cases first',
      tone: 'purple',
      body: [
        'Below 2 is never prime. An even number splits into 2 rows, so the only even prime is **2** itself.',
        'What is left is odd, and an odd number has no even divisor. So test only [[purple|odd]] row lengths: 3, 5, 7, 9 …',
      ],
      note: 'Skipping even testers halves the work again.',
      scene: {
        kind: 'cards',
        headline: 'Three quick sorts',
        cards: [
          {
            title: 'n < 2',
            lines: ['0, 1, negatives', 'not prime'],
            value: 'false',
            tone: 'red',
          },
          {
            title: 'n is even',
            lines: ['fits in 2 rows', 'only 2 is prime'],
            value: 'n == 2',
            tone: 'orange',
          },
          {
            title: 'n is odd',
            lines: ['test 3, 5, 7 …', 'while i × i ≤ n'],
            value: 'loop',
            tone: 'purple',
            wins: true,
          },
        ],
        footer: '97 and 91 are both odd, so both go to the loop.',
      },
    },
    {
      id: 'walk-97',
      label: 'Test 97',
      title: 'Test 97 with odd row lengths',
      tone: 'green',
      body: [
        'Finger [[green|i]] tries 3, 5, 7, 9. For each, the remainder 97 % i says how many cookies are left over.',
        'A leftover of 0 would mean a rectangle. 97 never gives 0, and at i = 11 we have 11 × 11 = 121, past 97: stop.',
      ],
      note: 'i = 9 is tested even though 9 = 3 × 3. It is cheaper than checking whether i is prime.',
      scene: {
        kind: 'array',
        headline: '97 % i for odd i',
        showIndex: false,
        rows: [
          { label: 'i', values: testers },
          { label: 'i × i', values: squares },
          { label: '97 % i', values: ['', '', '', '', ''] },
        ],
        frames: [
          {
            hint: '97 is odd and above 2, so the loop starts at i = 3.',
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
          },
          {
            hint: 'i = 3: 9 ≤ 97. 97 % 3 = 1, one cookie left over.',
            values: [testers, squares, [1, '', '', '', '']],
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
            marks: [{ row: 2, from: 0, tone: 'faint', style: 'fill' }],
          },
          {
            hint: 'i = 5: 25 ≤ 97. 97 % 5 = 2.',
            values: [testers, squares, [1, 2, '', '', '']],
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            marks: [{ row: 2, from: 0, to: 1, tone: 'faint', style: 'fill' }],
          },
          {
            hint: 'i = 7: 49 ≤ 97. 97 % 7 = 6.',
            values: [testers, squares, [1, 2, 6, '', '']],
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            marks: [{ row: 2, from: 0, to: 2, tone: 'faint', style: 'fill' }],
          },
          {
            hint: 'i = 9: 81 ≤ 97. 97 % 9 = 7. Still no rectangle.',
            values: [testers, squares, [1, 2, 6, 7, '']],
            pointers: [{ at: 3, label: 'i', tone: 'green' }],
            marks: [{ row: 2, from: 0, to: 3, tone: 'faint', style: 'fill' }],
          },
          {
            hint: 'i = 11: 121 > 97. Past the square root: stop. 97 is prime!',
            pointers: [{ at: 4, label: 'i', tone: 'green' }],
            marks: [
              { row: 1, from: 4, tone: 'red', style: 'cross' },
              { row: 2, from: 0, to: 3, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'tries', value: '4, not 95' },
              { label: '97', value: 'prime', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-91',
      label: 'Test 91',
      title: 'Test 91: a rectangle appears',
      tone: 'red',
      body: [
        '91 is odd too, so the same finger starts at 3. This time the remainder hits [[red|0]] at i = 7.',
        '91 cookies fit in 7 rows of 13. A rectangle, so 91 is **not** prime. The loop stops at once.',
      ],
      note: '91 looks prime at a glance. That is why we check instead of guessing.',
      scene: {
        kind: 'array',
        headline: '91 % i for odd i',
        showIndex: false,
        rows: [
          { label: 'i', values: testers },
          { label: 'i × i', values: squares },
          { label: '91 % i', values: ['', '', '', '', ''] },
        ],
        frames: [
          {
            hint: '91 is odd and above 2: start the loop at i = 3.',
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
          },
          {
            hint: 'i = 3: 9 ≤ 91. 91 % 3 = 1.',
            values: [testers, squares, [1, '', '', '', '']],
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
            marks: [{ row: 2, from: 0, tone: 'faint', style: 'fill' }],
          },
          {
            hint: 'i = 5: 25 ≤ 91. 91 % 5 = 1.',
            values: [testers, squares, [1, 1, '', '', '']],
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            marks: [{ row: 2, from: 0, to: 1, tone: 'faint', style: 'fill' }],
          },
          {
            hint: 'i = 7: 49 ≤ 91. 91 % 7 = 0! Nothing left over: 7 rows of 13.',
            values: [testers, squares, [1, 1, 0, '', '']],
            pointers: [{ at: 2, label: 'i', tone: 'red' }],
            marks: [
              { row: 2, from: 2, tone: 'red', style: 'ring' },
              { row: 0, from: 3, to: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: '91', value: '7 × 13' },
              { label: 'answer', value: 'not prime', tone: 'red' },
            ],
            say: { text: '9 and 11 are never tried', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answers',
      tone: 'pink',
      body: [
        '97 cookies only fit in one long line: [[green|97 is prime]]. 91 cookies fit in a 7 × 13 tray: [[red|91 is not]].',
        'Each took at most 4 tries, because testing stops at the square root.',
      ],
      note: 'Answers: 97 → true, 91 → false.',
      scene: {
        kind: 'cards',
        headline: 'Two batches of cookies',
        cards: [
          {
            title: '97',
            lines: ['3, 5, 7, 9: all leave some', '11 × 11 > 97: stop'],
            value: 'true',
            tone: 'green',
            icon: 'plates',
            wins: true,
          },
          {
            title: '91',
            lines: ['91 % 7 = 0', '7 rows of 13'],
            value: 'false',
            tone: 'red',
            icon: 'box',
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
        'Two quick checks, then finger i walks the odd row lengths while i × i ≤ n. A zero remainder means a rectangle.',
      ],
      note: 'i*i <= n is the square-root stop without computing a square root.',
      scene: {
        kind: 'code',
        code: 'func primeNumber(n int) bool {\n\tif n < 2 {\n\t\treturn false\n\t}\n\tif n%2 == 0 {\n\t\treturn n == 2\n\t}\n\tfor i := 3; i*i <= n; i += 2 {\n\t\tif n%i == 0 {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'if n < 2',
            note: 'below 2: never prime',
            tone: 'red',
            role: 'guard',
            why: '0 and 1 cookies cannot be called prime, and negatives are not cookie counts at all.',
          },
          {
            match: 'return false',
            note: 'not prime',
            tone: 'red',
            role: 'result',
            why: 'No testing needed for numbers below 2.',
          },
          {
            match: 'if n%2 == 0',
            note: 'even: prime only if it is 2',
            tone: 'orange',
            role: 'guard',
            why: 'Any even number splits into 2 rows, so after this check only odd numbers remain.',
          },
          {
            match: 'return n == 2',
            note: 'true only for 2 itself',
            tone: 'orange',
            role: 'result',
            why: '2 is the one even prime: its only rectangle is a single line.',
          },
          {
            match: 'for i := 3; i*i <= n; i += 2',
            note: 'odd i, up to the square root',
            tone: 'green',
            role: 'loop',
            why: 'A divisor pairs with a partner, and one of them is at most √n; for 97 that is 3, 5, 7, 9.',
          },
          {
            match: 'if n%i == 0',
            note: 'nothing left over: a rectangle',
            tone: 'red',
            role: 'compare',
            why: '91 % 7 = 0 means 7 rows of 13, so 91 is not prime.',
          },
          {
            match: 'return false',
            note: 'found a rectangle: not prime',
            tone: 'red',
            role: 'result',
            why: 'One rectangle is enough, so the loop stops at once.',
          },
          {
            match: 'return true',
            note: 'no rectangle at all: prime',
            tone: 'green',
            role: 'result',
            why: 'No odd i up to √97 divides 97, so [[green|97 is prime]].',
          },
        ],
        cost: {
          time: 'odd i up to √n → O(√n)',
          space: 'one counter → O(1)',
        },
      },
    },
  ],
};

export default spec;
