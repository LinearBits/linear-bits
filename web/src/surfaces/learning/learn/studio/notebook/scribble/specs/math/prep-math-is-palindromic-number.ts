import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 12321 → true. Also 1221 → true, 123 → false, 10 → false (guard).
 * Trace from the catalog solution:
 *   12321: rev=1 n=1232; rev=12 n=123; rev=123 n=12; stop (12 ≤ 123)
 *          n == rev? 12 vs 123 no; n == rev/10 = 12 yes → true
 *   1221:  rev=1 n=122; rev=12 n=12; stop (12 ≤ 12) → n == rev → true
 *   123:   rev=3 n=12; rev=32 n=1; stop → 1 vs 32 no, 1 vs 3 no → false
 *   10:    guard n%10 == 0 && n != 0 → false at once.
 *          Without the guard (Go run): rev=0 n=1; rev=1 n=0; stop → 0 == 1/10 → true (wrong).
 * Whole-number reverse of 12321 would peel 5 digits; the half reverse peels 3.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-is-palindromic-number',
  title: 'How Palindromic Number works',
  kicker: 'A door number, digits peeled off the back, and a meeting in the middle',
  steps: [
    {
      id: 'story',
      label: 'The door number',
      title: 'Same number from both ends?',
      tone: 'teal',
      body: [
        'A house has the door number [[teal|12321]]. Read it left to right, then right to left: 1 2 3 2 1 both times!',
        'A number like that is a **palindrome**. Given any whole number, can we tell, without turning it into text?',
      ],
      note: 'Negative numbers never count: −121 backwards is 121−.',
      scene: {
        kind: 'story',
        headline: 'Does 12321 read the same backwards?',
        props: [
          { icon: 'door', label: 'Door 12321', sub: 'left to right', tone: 'teal' },
          { icon: 'magnifier', label: 'Backwards', sub: 'right to left', tone: 'orange' },
          { icon: 'flag', label: 'Same?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Use only number maths: % 10 and / 10.',
      },
    },
    {
      id: 'two-ways',
      label: 'Whole or half?',
      title: 'Reverse it all, or only half?',
      tone: 'red',
      body: [
        'The obvious way: build the whole number backwards and compare. For 12321 that peels all 5 digits, and for a huge number the reversed copy can be **too big** to fit.',
        'The smart way: reverse only the [[orange|back half]] and compare it with the front half. Stop in the middle.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to check 12321',
        cards: [
          {
            title: 'Reverse it all',
            lines: ['peel every digit', 'compare with the original', 'big numbers can overflow'],
            value: '5 peels',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Reverse half',
            lines: ['peel until the middle', 'compare the two halves', 'never overflows'],
            value: '3 peels',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'halves',
      label: 'Two halves',
      title: 'The back half, reversed, is the front',
      tone: 'purple',
      body: [
        'Split 12321 into a [[blue|front half]] 12 and a [[orange|back half]] 21. Read the back half backwards: 12. Same as the front!',
        'The [[purple|middle digit]] 3 pairs with itself, so it never matters.',
      ],
      scene: {
        kind: 'array',
        headline: '12321 = 12 | 3 | 21',
        showIndex: false,
        rows: [{ label: 'n', values: [1, 2, 3, 2, 1] }],
        frames: [
          {
            hint: 'The door number 12321, five digits.',
          },
          {
            hint: 'Front half 12, back half 21. Back half read backwards: 12. They match.',
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 3, to: 4, tone: 'orange', style: 'bracket' },
            ],
            hops: [
              { from: 0, to: 4, tone: 'green', both: true },
              { from: 1, to: 3, tone: 'green', both: true },
            ],
            board: [{ label: 'pairs', value: '1 = 1, 2 = 2', tone: 'green' }],
          },
          {
            hint: 'The middle 3 has no partner. It can be anything.',
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 3, to: 4, tone: 'orange', style: 'bracket' },
              { from: 2, tone: 'purple', style: 'ring' },
            ],
            say: { text: 'front == back half reversed', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Peel 12321',
      title: 'Peel digits until rev catches up',
      tone: 'green',
      body: [
        'n % 10 is the last digit and n / 10 drops it. Each step, peel the last digit off **n** and stick it on the end of [[orange|rev]]: rev = rev × 10 + digit.',
        'Keep going while n > rev. When rev catches up, we are at the middle.',
      ],
      note: 'Odd length: rev ends with the middle digit, so compare n with rev / 10.',
      scene: {
        kind: 'array',
        headline: 'n loses digits, rev gains them',
        showIndex: false,
        rows: [
          { label: 'n', values: [1, 2, 3, 2, 1] },
          { label: 'rev', values: ['', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: n = 12321, rev = 0. n > rev, so peel.',
            board: [
              { label: 'n', value: '12321', tone: 'blue' },
              { label: 'rev', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'Peel 1: rev = 0 × 10 + 1 = 1, n = 1232. Still n > rev.',
            values: [
              [1, 2, 3, 2, ''],
              [1, '', '', '', ''],
            ],
            links: [{ from: [0, 4], to: [1, 0], tone: 'orange' }],
            board: [
              { label: 'n', value: '1232', tone: 'blue' },
              { label: 'rev', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Peel 2: rev = 1 × 10 + 2 = 12, n = 123. Still n > rev.',
            values: [
              [1, 2, 3, '', ''],
              [1, 2, '', '', ''],
            ],
            links: [{ from: [0, 3], to: [1, 1], tone: 'orange' }],
            board: [
              { label: 'n', value: '123', tone: 'blue' },
              { label: 'rev', value: '12', tone: 'orange' },
            ],
          },
          {
            hint: 'Peel 3: rev = 12 × 10 + 3 = 123, n = 12. Now n < rev: stop.',
            values: [
              [1, 2, '', '', ''],
              [1, 2, 3, '', ''],
            ],
            links: [{ from: [0, 2], to: [1, 2], tone: 'orange' }],
            board: [
              { label: 'n', value: '12', tone: 'blue' },
              { label: 'rev', value: '123', tone: 'orange' },
            ],
          },
          {
            hint: 'n == rev? 12 vs 123, no. n == rev / 10? rev / 10 drops the middle 3: 12 = 12!',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'purple', style: 'cross' },
            ],
            board: [
              { label: 'n', value: '12', tone: 'blue' },
              { label: 'rev / 10', value: '12', tone: 'orange' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
            say: { text: '12321 is a palindrome', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'even',
      label: 'Even length: 1221',
      title: 'No middle digit: the halves meet exactly',
      tone: 'blue',
      body: [
        '1221 has four digits, so there is no middle. After two peels, n and rev are **equal**, which stops the loop.',
        'Then the plain test [[green|n == rev]] says yes.',
      ],
      scene: {
        kind: 'array',
        headline: 'n = 1221',
        showIndex: false,
        rows: [
          { label: 'n', values: [1, 2, 2, 1] },
          { label: 'rev', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: n = 1221, rev = 0.',
            board: [
              { label: 'n', value: '1221', tone: 'blue' },
              { label: 'rev', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'Peel 1: rev = 1, n = 122. Still n > rev.',
            values: [
              [1, 2, 2, ''],
              [1, '', '', ''],
            ],
            links: [{ from: [0, 3], to: [1, 0], tone: 'orange' }],
            board: [
              { label: 'n', value: '122', tone: 'blue' },
              { label: 'rev', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Peel 2: rev = 12, n = 12. n > rev is false: stop. n == rev → true.',
            values: [
              [1, 2, '', ''],
              [1, 2, '', ''],
            ],
            links: [{ from: [0, 2], to: [1, 1], tone: 'orange' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'n', value: '12', tone: 'blue' },
              { label: 'rev', value: '12', tone: 'orange' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'not',
      label: 'A no: 123',
      title: 'When the halves do not match',
      tone: 'orange',
      body: [
        '123 backwards is 321, so it should fail. Peel until rev passes n, then both tests say **no**.',
      ],
      scene: {
        kind: 'array',
        headline: 'n = 123',
        showIndex: false,
        rows: [
          { label: 'n', values: [1, 2, 3] },
          { label: 'rev', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: n = 123, rev = 0.',
            board: [
              { label: 'n', value: '123', tone: 'blue' },
              { label: 'rev', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'Peel 1: rev = 3, n = 12. Still n > rev.',
            values: [
              [1, 2, ''],
              [3, '', ''],
            ],
            links: [{ from: [0, 2], to: [1, 0], tone: 'orange' }],
            board: [
              { label: 'n', value: '12', tone: 'blue' },
              { label: 'rev', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Peel 2: rev = 3 × 10 + 2 = 32, n = 1. n < rev: stop.',
            values: [
              [1, '', ''],
              [3, 2, ''],
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'orange' }],
            board: [
              { label: 'n', value: '1', tone: 'blue' },
              { label: 'rev', value: '32', tone: 'orange' },
            ],
          },
          {
            hint: 'n == rev? 1 vs 32, no. n == rev / 10? 1 vs 3, no. Not a palindrome.',
            marks: [
              { row: 0, from: 0, tone: 'red', style: 'ring' },
              { row: 1, from: 0, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'n', value: '1', tone: 'blue' },
              { label: 'rev / 10', value: '3', tone: 'orange' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
            say: { text: 'front 1 ≠ back 3', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'trap',
      label: 'The trailing 0 trap',
      title: 'Why numbers ending in 0 are turned away',
      tone: 'red',
      body: [
        'Pretend the guard is gone and test 10. rev picks up the 0 first, but a leading 0 is **invisible**: rev becomes just 1, and the test is fooled.',
        'So the code says no at once to any number ending in 0 (except 0 itself), and to every [[red|negative]] number.',
      ],
      note: 'A palindrome ending in 0 would have to start with 0, and whole numbers never do. 0 itself is a palindrome.',
      scene: {
        kind: 'array',
        headline: 'n = 10, without the guard',
        showIndex: false,
        rows: [
          { label: 'n', values: [1, 0] },
          { label: 'rev', values: ['', ''] },
        ],
        frames: [
          {
            hint: 'No guard: n = 10, rev = 0. n > rev, so peel.',
            board: [
              { label: 'n', value: '10', tone: 'blue' },
              { label: 'rev', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'Peel the 0: rev = 0 × 10 + 0 = 0, n = 1. Still n > rev.',
            values: [
              [1, ''],
              [0, ''],
            ],
            links: [{ from: [0, 1], to: [1, 0], tone: 'orange' }],
            board: [
              { label: 'n', value: '1', tone: 'blue' },
              { label: 'rev', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'Peel the 1: rev = 0 × 10 + 1 = 1 (the 0 vanished), n = 0. Stop.',
            values: [
              ['', ''],
              [0, 1],
            ],
            links: [{ from: [0, 0], to: [1, 1], tone: 'orange' }],
            board: [
              { label: 'n', value: '0', tone: 'blue' },
              { label: 'rev', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'n == rev / 10 → 0 == 0, "true". Wrong! The guard returns false before any of this.',
            marks: [{ row: 1, from: 0, tone: 'red', style: 'cross' }],
            board: [
              { label: 'no guard', value: 'true ✗', tone: 'red' },
              { label: 'with guard', value: 'false ✓', tone: 'green' },
            ],
            say: { text: 'ends in 0 and not 0 → false straight away', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'Read the answers',
      tone: 'pink',
      body: [
        '[[green|12321]] meets in the middle with rev / 10. [[green|1221]] meets exactly with n == rev. [[red|123]] fails both tests.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Three door numbers',
        cards: [
          {
            title: '12321',
            lines: ['n = 12, rev = 123', 'n == rev / 10'],
            value: 'true',
            tone: 'green',
            icon: 'door',
          },
          {
            title: '1221',
            lines: ['n = 12, rev = 12', 'n == rev'],
            value: 'true',
            tone: 'green',
            icon: 'door',
          },
          {
            title: '123',
            lines: ['n = 1, rev = 32', '1 ≠ 32, 1 ≠ 3'],
            value: 'false',
            tone: 'red',
            icon: 'door',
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
        'The guard turns away negatives and numbers ending in 0. The loop peels digits from n onto rev until rev catches up, then the two halves are compared.',
      ],
      scene: {
        kind: 'code',
        code: 'func isPalindromicNumber(n int) bool {\n\tif n < 0 || (n%10 == 0 && n != 0) {\n\t\treturn false\n\t}\n\trev := 0\n\tfor n > rev {\n\t\trev = rev*10 + n%10\n\t\tn /= 10\n\t}\n\treturn n == rev || n == rev/10\n}\n',
        notes: [
          {
            match: 'if n < 0 || (n%10 == 0 && n != 0)',
            note: 'negatives and trailing 0s: false',
            tone: 'red',
            role: 'guard',
            why: 'A minus sign has no partner at the back, and a trailing 0 would need an invisible leading 0, so both fail at once.',
          },
          {
            match: 'return false',
            note: 'not a palindrome',
            tone: 'red',
            role: 'result',
            why: '−121 or 10 can never read the same both ways, so no peeling is needed.',
          },
          {
            match: 'rev := 0',
            note: 'the back half, reversed',
            tone: 'orange',
            role: 'setup',
            why: 'Only the back half is reversed, so rev never grows big enough to overflow.',
          },
          {
            match: 'for n > rev',
            note: 'stop when rev catches up',
            tone: 'green',
            role: 'loop',
            why: 'Once rev is at least n we have reached the middle: 12321 stops at n = 12, rev = 123.',
          },
          {
            match: 'rev = rev*10 + n%10',
            note: 'stick the last digit onto rev',
            tone: 'orange',
            role: 'update',
            why: 'n % 10 is the last digit; × 10 makes room for it on rev: 1 → 12 → 123.',
          },
          {
            match: 'n /= 10',
            note: 'peel it off n',
            tone: 'blue',
            role: 'update',
            why: 'Dropping the used digit makes n the front part that is still unread: 12321 → 1232 → 123 → 12.',
          },
          {
            match: 'return n == rev || n == rev/10',
            note: 'even: equal; odd: drop the middle',
            tone: 'green',
            role: 'result',
            why: 'With an odd digit count rev holds the middle digit too; rev / 10 drops it, so 12 == 123 / 10 says yes.',
          },
        ],
        cost: {
          time: 'peels half the digits → O(log n)',
          space: 'two numbers → O(1)',
        },
      },
    },
  ],
};

export default spec;
