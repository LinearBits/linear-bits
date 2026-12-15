import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Examples: n = 97 → true, n = 91 → false (91 = 7 × 13).
 * Instrumented run of variants/six-k-wheel-check.go:
 *   97: > 3. 97 % 2 = 1, 97 % 3 = 1.
 *       divisor = 5: 5 <= 97/5 = 19 → 97 % 5 = 2, 97 % 7 = 6.
 *       divisor = 11: 11 <= 97/11 = 8 is false → stop → true. 4 remainder checks.
 *   91: > 3. 91 % 2 = 1, 91 % 3 = 1.
 *       divisor = 5: 5 <= 91/5 = 18 → 91 % 5 = 1, 91 % 7 = 0 → false.
 *   Also: 1 → false, 2 and 3 → true (n <= 3), 4 → false (even), 9 → false (3 divides).
 * Remainder checks counted on primes (this way vs the main way's even check + odd tries):
 *   97: 4 vs 5, 10007: 34 vs 50, 999999937: 10542 vs 15811.
 */

const testers = [2, 3, 5, 7, 11, 13];
const wheel = [
  [1, 2, 3, 4, 5, 6],
  [7, 8, 9, 10, 11, 12],
  [13, 14, 15, 16, 17, 18],
  [19, 20, 21, 22, 23, 24],
  [25, 26, 27, 28, 29, 30],
  [31, 32, 33, 34, 35, 36],
];
const crossed = [
  { r: 0, r2: 5, c: 1, tone: 'orange' as const, style: 'cross' as const },
  { r: 0, r2: 5, c: 3, tone: 'orange' as const, style: 'cross' as const },
  { r: 0, r2: 5, c: 5, tone: 'orange' as const, style: 'cross' as const },
  { r: 0, r2: 5, c: 2, tone: 'purple' as const, style: 'cross' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-math-prime-number',
  solution: {
    approachId: 'six-k-wheel-check',
    label: '6k wheel check',
    file: 'variants/six-k-wheel-check.go',
  },
  title: 'Prime number with the 6k wheel',
  kicker: 'Rule out 2 and 3 once, then test only the row lengths next to a multiple of 6',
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
        footer: 'This time: test 2 and 3, then only lengths beside a 6.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Every odd length, or just the wheel?',
      tone: 'pink',
      body: [
        'The main way tests 2, then every odd row length 3, 5, 7, 9 … while i × i ≤ n.',
        'This way tests 2 and 3 once, then only lengths that sit [[green|one away from a multiple of 6]]: 5 and 7, 11 and 13, 17 and 19 … It skips 9, 15, 21 and every other odd multiple of 3.',
      ],
      note: 'Both stop at the square root, so both are O(√n). The wheel just does about a third fewer checks.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to hunt for a divisor',
        cards: [
          {
            title: 'Odd lengths',
            lines: ['test 2, then 3, 5, 7, 9 …', 'while i × i ≤ n', 'the main way'],
            value: 'O(√n)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: '6k wheel',
            lines: ['test 2 and 3 once', 'then 6k − 1 and 6k + 1', 'while d ≤ n / d'],
            value: 'O(√n)',
            tone: 'green',
            icon: 'roller',
            wins: true,
          },
        ],
        footer: 'Here we follow the wheel.',
      },
    },
    {
      id: 'wheel',
      label: 'Rows of six',
      title: 'Write the numbers in rows of six',
      tone: 'orange',
      body: [
        'Line the numbers up six to a row. Every number lands in one of six columns: 6k + 1, 6k + 2 … up to 6k + 6.',
        'Columns +2, +4 and +6 are all even, and column +3 is all multiples of 3. Once 2 and 3 are ruled out, only columns [[green|+1 and +5]] can hold a divisor.',
      ],
      note: '6k + 5 is the same as 6(k + 1) − 1, so the two live columns are 6k − 1 and 6k + 1. 2 and 3 themselves are handled first.',
      scene: {
        kind: 'grid',
        headline: 'Row k holds 6k + 1 to 6k + 6',
        rowLabels: ['k=0', 'k=1', 'k=2', 'k=3', 'k=4', 'k=5'],
        colLabels: ['+1', '+2', '+3', '+4', '+5', '+6'],
        cells: wheel,
        frames: [
          {
            hint: 'The numbers 1 to 36, six to a row.',
          },
          {
            hint: 'Columns +2, +4, +6: even, so 2 covers them. Column +3: 3 covers it.',
            marks: crossed,
          },
          {
            hint: 'Only columns +1 and +5 are left. Those are the only lengths worth testing.',
            marks: [
              ...crossed,
              { r: 0, r2: 5, c: 0, tone: 'green', style: 'fill' },
              { r: 0, r2: 5, c: 4, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'The loop tests them in pairs: divisor 5 with 7, then 11 with 13, then 17 with 19.',
            marks: [
              ...crossed,
              { r: 0, c: 4, tone: 'green', style: 'ring' },
              { r: 1, c: 0, tone: 'green', style: 'ring' },
              { r: 1, c: 4, tone: 'blue', style: 'ring' },
              { r: 2, c: 0, tone: 'blue', style: 'ring' },
              { r: 2, c: 4, tone: 'pink', style: 'ring' },
              { r: 3, c: 0, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [0, 4], to: [1, 0], tone: 'green', label: '+2' },
              { from: [1, 4], to: [2, 0], tone: 'blue' },
              { from: [2, 4], to: [3, 0], tone: 'pink' },
            ],
            say: { text: 'divisor and divisor + 2, then jump by 6', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'checks',
      label: 'Quick checks first',
      title: 'Clear out the easy cases first',
      tone: 'purple',
      body: [
        'Up to 3, the answer is simple: 2 and 3 are prime, and 1, 0 and negatives are not.',
        'Above 3, if 2 or 3 divides n, it is not prime. Everything else goes to the [[purple|wheel loop]].',
      ],
      note: '97 and 91 are both above 3, odd, and not multiples of 3, so both reach the loop.',
      scene: {
        kind: 'cards',
        headline: 'Three quick sorts',
        cards: [
          {
            title: 'n ≤ 3',
            lines: ['2, 3: prime', '1, 0, −5: not'],
            value: 'n ≥ 2',
            tone: 'teal',
          },
          {
            title: '2 or 3 fits',
            lines: ['n % 2 or n % 3', 'is 0: not prime'],
            value: 'false',
            tone: 'red',
          },
          {
            title: 'the rest',
            lines: ['test 6k ± 1', 'while d ≤ n / d'],
            value: 'loop',
            tone: 'purple',
            wins: true,
          },
        ],
        footer: 'd is the divisor the loop is testing.',
      },
    },
    {
      id: 'walk-97',
      label: 'Test 97',
      title: 'Test 97 on the wheel',
      tone: 'green',
      body: [
        'First 2 and 3. Then **divisor** starts at 5 and the loop tests a pair: divisor and divisor + 2. After each pair it jumps by 6.',
        'The loop runs while divisor ≤ 97 / divisor. At divisor = 11, 97 / 11 is only 8, so it stops: [[green|97 is prime]].',
      ],
      note: 'divisor ≤ n / divisor means the same as divisor × divisor ≤ n, but it never multiplies, so it can’t overflow.',
      scene: {
        kind: 'array',
        headline: '97 % d for the wheel’s testers',
        showIndex: false,
        rows: [
          { label: 'd', values: testers },
          { label: '97 % d', values: ['', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: '97 is above 3, so first try 2 and 3.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'purple', style: 'ring' }],
          },
          {
            hint: '97 % 2 = 1 and 97 % 3 = 1: neither makes a rectangle.',
            values: [testers, [1, 1, '', '', '', '']],
            marks: [{ row: 1, from: 0, to: 1, tone: 'faint', style: 'fill' }],
          },
          {
            hint: 'divisor = 5. Is 5 ≤ 97 / 5 = 19? Yes: test the pair 5 and 7.',
            pointers: [{ at: 2, label: 'div', tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'fill' },
              { row: 0, from: 2, to: 3, tone: 'green', style: 'bracket' },
            ],
            board: [{ label: 'n / divisor', value: '97 / 5 = 19' }],
          },
          {
            hint: '97 % 5 = 2 and 97 % 7 = 6. No rectangle. divisor jumps by 6 to 11.',
            values: [testers, [1, 1, 2, 6, '', '']],
            pointers: [{ at: 2, label: 'div', tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 3, tone: 'faint', style: 'fill' },
              { row: 0, from: 2, to: 3, tone: 'green', style: 'bracket' },
            ],
            board: [{ label: 'divisor', value: '5 + 6 = 11' }],
          },
          {
            hint: 'divisor = 11. Is 11 ≤ 97 / 11 = 8? No: past the square root. 97 is prime!',
            pointers: [{ at: 4, label: 'div', tone: 'red' }],
            marks: [
              { row: 0, from: 4, to: 5, tone: 'red', style: 'cross' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'n / divisor', value: '97 / 11 = 8' },
              { label: 'checks', value: '4' },
              { label: '97', value: 'prime', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-91',
      label: 'Test 91',
      title: 'Test 91: the partner finds it',
      tone: 'red',
      body: [
        '91 passes 2 and 3, so the loop starts at divisor 5 with its partner 7.',
        '91 % 5 leaves 1, but 91 % 7 = [[red|0]]: 91 cookies fit in 7 rows of 13. The **+ 2** half of the pair caught it, and the loop stops at once.',
      ],
      note: '91 looks prime at a glance. That is why we check instead of guessing.',
      scene: {
        kind: 'array',
        headline: '91 % d for the wheel’s testers',
        showIndex: false,
        rows: [
          { label: 'd', values: testers },
          { label: '91 % d', values: ['', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: '91 is above 3: try 2 and 3 first.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'purple', style: 'ring' }],
          },
          {
            hint: '91 % 2 = 1 and 91 % 3 = 1: keep going.',
            values: [testers, [1, 1, '', '', '', '']],
            marks: [{ row: 1, from: 0, to: 1, tone: 'faint', style: 'fill' }],
          },
          {
            hint: 'divisor = 5. Is 5 ≤ 91 / 5 = 18? Yes: test the pair 5 and 7.',
            pointers: [{ at: 2, label: 'div', tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'fill' },
              { row: 0, from: 2, to: 3, tone: 'green', style: 'bracket' },
            ],
            board: [{ label: 'n / divisor', value: '91 / 5 = 18' }],
          },
          {
            hint: '91 % 5 = 1, but 91 % 7 = 0! Nothing left over: 7 rows of 13.',
            values: [testers, [1, 1, 1, 0, '', '']],
            pointers: [{ at: 2, label: 'div', tone: 'red' }],
            marks: [
              { row: 1, from: 3, tone: 'red', style: 'ring' },
              { row: 0, from: 4, to: 5, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: '91', value: '7 × 13' },
              { label: 'answer', value: 'not prime', tone: 'red' },
            ],
            say: { text: '11 and 13 are never tried', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many checks',
      title: 'About a third fewer checks',
      tone: 'purple',
      body: [
        'Out of every six numbers, the main way tests three (the odd ones) and the wheel tests two. Both stop at the square root, so both are **O(√n)**.',
        'On a big prime the saving shows: about [[green|two checks]] for every three.',
      ],
      note: 'Counted on real runs: remainder checks of this code vs the main way’s even check plus odd tries.',
      scene: {
        kind: 'growth',
        headline: 'Remainder checks: wheel vs odd lengths',
        rows: [
          { left: 'n = 97', right: '4 vs 5' },
          { left: 'n = 10,007', right: '34 vs 50' },
          { left: '999,999,937', right: '10,542 vs 15,811' },
        ],
        mood: 'happy',
        footer: 'Same answers, same O(√n), less work.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answers',
      tone: 'pink',
      body: [
        '97 cookies only fit in one long line: [[green|97 is prime]]. 91 cookies fit in a 7 × 13 tray: [[red|91 is not]].',
        'The wheel needed one pair for each: 5 and 7.',
      ],
      note: 'Answers: 97 → true, 91 → false.',
      scene: {
        kind: 'cards',
        headline: 'Two batches of cookies',
        cards: [
          {
            title: '97',
            lines: ['2, 3, 5, 7: all leave some', '11 > 97 / 11: stop'],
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
        'The small cases, then 2 and 3, then divisor walks the 6k − 1 column in jumps of 6, testing its partner divisor + 2 each time.',
      ],
      note: 'The || stops early: if divisor itself fits, divisor + 2 is never tested.',
      scene: {
        kind: 'code',
        code: 'func primeNumber(n int) bool {\n\tif n <= 3 {\n\t\treturn n >= 2\n\t}\n\tif n%2 == 0 || n%3 == 0 {\n\t\treturn false\n\t}\n\tfor divisor := 5; divisor <= n/divisor; divisor += 6 {\n\t\tif n%divisor == 0 || n%(divisor+2) == 0 {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'if n <= 3',
            note: '2 and 3 are prime; below 2 is not',
            tone: 'teal',
            role: 'guard',
            why: 'The wheel starts at 5, so the smallest numbers are settled first.',
          },
          {
            match: 'return n >= 2',
            note: '2, 3 → true; 1 → false',
            tone: 'teal',
            role: 'result',
            why: '2 and 3 have no divisor but 1 and themselves; 1 and below are never prime.',
          },
          {
            match: 'if n%2 == 0 || n%3 == 0',
            note: 'a multiple of 2 or 3: not prime',
            tone: 'orange',
            role: 'compare',
            why: 'Clearing out 2 and 3 now leaves only the columns 6k − 1 and 6k + 1 for the loop.',
          },
          {
            match: 'return false',
            note: 'a rectangle of 2 or 3 rows',
            tone: 'orange',
            role: 'result',
            why: '4 is 2 × 2 and 9 is 3 × 3, so they are not prime.',
          },
          {
            match: 'for divisor := 5; divisor <= n/divisor; divisor += 6',
            note: '5, 11, 17 … while still under √n',
            tone: 'green',
            role: 'loop',
            why: 'Jumping by 6 skips every multiple of 2 and 3, about a third fewer checks than every odd number.',
          },
          {
            match: 'if n%divisor == 0 || n%(divisor+2) == 0',
            note: 'test the pair: 6k − 1 and 6k + 1',
            tone: 'purple',
            role: 'compare',
            why: '91 passes 5 but 7 divides it: 91 = 7 × 13.',
          },
          {
            match: 'return false',
            note: 'a divisor found: not prime',
            tone: 'purple',
            role: 'result',
            why: '91 cookies make a 7 × 13 rectangle.',
          },
          {
            match: 'return true',
            note: 'no rectangle at all: prime',
            tone: 'green',
            role: 'result',
            why: '97 passed 5 and 7, and 11 is past √97, so no divisor exists.',
          },
        ],
        cost: {
          time: 'two checks per six numbers up to √n → O(√n)',
          space: 'one counter → O(1)',
        },
      },
    },
  ],
};

export default spec;
