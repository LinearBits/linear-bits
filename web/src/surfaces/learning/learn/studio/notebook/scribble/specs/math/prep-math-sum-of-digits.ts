import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = −4907 → 20.
 * Trace from the catalog solution (instrumented):
 *   n < 0, so n = 4907, sum = 0
 *   digit 7: sum 7,  n 490
 *   digit 0: sum 7,  n 49
 *   digit 9: sum 16, n 4
 *   digit 4: sum 20, n 0 → stop → 20.
 * Edge cases run: 12345 → 15 (sums 5, 9, 12, 14, 15), −908 → 17 (sums 8, 8, 17),
 * 0 → 0 (loop never runs).
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-sum-of-digits',
  title: 'How Sum of Digits works',
  kicker: 'A stack of digit coins, a minus sticker to peel off, and one coin at a time',
  steps: [
    {
      id: 'story',
      label: 'The digit coins',
      title: 'Add up the digits of −4907',
      tone: 'teal',
      body: [
        'Think of −4907 as four coins in a row, worth **4, 9, 0** and **7**, with a [[red|minus sticker]] stuck on the front.',
        'Peel the sticker off, it does not count. Add the coins: 4 + 9 + 0 + 7 = [[green|20]].',
      ],
      scene: {
        kind: 'story',
        headline: 'Sum the digits, ignore the sign',
        props: [
          { icon: 'coin', label: 'Number', sub: '−4907', tone: 'orange', badge: '−' },
          { icon: 'coin', label: 'Four coins', sub: '4 9 0 7', tone: 'yellow' },
          { icon: 'trophy', label: 'Total', sub: '4 + 9 + 0 + 7', tone: 'green', badge: '20' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'peel sign', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'add up', tone: 'faint', dashed: true },
        ],
        footer: 'We only have the number, not a list of its digits.',
      },
    },
    {
      id: 'two-ways',
      label: 'Text or maths?',
      title: 'Spell it out, or peel digits off?',
      tone: 'pink',
      body: [
        'One way: write −4907 as text, skip the "−", turn each letter back into a digit and add. It works, but it builds a string first.',
        'The maths way peels the [[purple|last digit]] off the number again and again. Just two numbers: what is left of n, and the sum.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to add the digits',
        cards: [
          {
            title: 'Spell it out',
            lines: ['"−4907" as text', 'skip "−", add 4 9 0 7', 'a new string to build'],
            value: 'string',
            tone: 'red',
            icon: 'letters',
          },
          {
            title: 'Peel digits',
            lines: ['n % 10 = last digit', 'n / 10 drops it', 'repeat until n is 0'],
            value: '2 numbers',
            tone: 'green',
            icon: 'coin',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: '% 10 and / 10',
      title: 'Two tricks with the number 10',
      tone: 'purple',
      body: [
        '**n % 10** is the remainder after dividing by 10, which is always the last digit: 4907 % 10 = [[purple|7]].',
        '**n / 10** in whole numbers throws the last digit away: 4907 / 10 = 490.',
      ],
      note: 'Dividing by 10 slides every digit one place right, and the last one falls off.',
      scene: {
        kind: 'array',
        headline: 'n = 4907',
        showIndex: false,
        rows: [
          { label: 'n', values: [4, 9, 0, 7] },
          { label: 'peeled', values: [''] },
        ],
        frames: [
          {
            hint: 'n = 4907. Its last digit is the 7 on the right.',
            marks: [{ row: 0, from: 3, tone: 'purple', style: 'ring' }],
          },
          {
            hint: '4907 % 10 = 7. That is the coin we add.',
            values: [[4, 9, 0, 7], [7]],
            links: [{ from: [0, 3], to: [1, 0], tone: 'purple', label: '% 10' }],
            marks: [{ row: 1, from: 0, tone: 'purple', style: 'fill' }],
            board: [{ label: 'n % 10', value: '7', tone: 'purple' }],
          },
          {
            hint: '4907 / 10 = 490. The 7 is gone from n.',
            values: [[4, 9, 0, ''], [7]],
            marks: [{ row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'n % 10', value: '7', tone: 'purple' },
              { label: 'n / 10', value: '490', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Peel every coin',
      title: 'Peel, add, until n is 0',
      tone: 'blue',
      body: [
        'First the sticker: n is below 0, so n becomes [[red|−n]] = 4907.',
        'Then each move peels the last digit, adds it to [[blue|sum]], and chops it off n. When n is 0 there are no coins left.',
      ],
      scene: {
        kind: 'array',
        headline: 'n = −4907, sum = 0',
        showIndex: false,
        rows: [
          { label: 'n', values: ['−', 4, 9, 0, 7] },
          { label: 'peeled', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: n = −4907 has a minus sign. sum = 0.',
            marks: [{ row: 0, from: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'n', value: '−4907' },
              { label: 'sum', value: '0' },
            ],
          },
          {
            hint: 'n < 0, so n = −n = 4907. The sign never counts.',
            values: [
              ['', 4, 9, 0, 7],
              ['', '', '', ''],
            ],
            board: [
              { label: 'n', value: '4907' },
              { label: 'sum', value: '0' },
            ],
          },
          {
            hint: 'Peel 7: sum = 0 + 7 = 7. n = 490.',
            values: [
              ['', 4, 9, 0, ''],
              [7, '', '', ''],
            ],
            links: [{ from: [0, 4], to: [1, 0], tone: 'blue', label: '+7' }],
            marks: [{ row: 1, from: 0, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'n', value: '490' },
              { label: 'sum', value: '0 + 7 = 7', tone: 'blue' },
            ],
          },
          {
            hint: 'Peel 0: sum = 7 + 0 = 7. A 0 coin adds nothing. n = 49.',
            values: [
              ['', 4, 9, '', ''],
              [7, 0, '', ''],
            ],
            links: [{ from: [0, 3], to: [1, 1], tone: 'orange', label: '+0' }],
            marks: [{ row: 1, from: 1, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'n', value: '49' },
              { label: 'sum', value: '7 + 0 = 7' },
            ],
          },
          {
            hint: 'Peel 9: sum = 7 + 9 = 16. n = 4.',
            values: [
              ['', 4, '', '', ''],
              [7, 0, 9, ''],
            ],
            links: [{ from: [0, 2], to: [1, 2], tone: 'blue', label: '+9' }],
            marks: [{ row: 1, from: 2, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'n', value: '4' },
              { label: 'sum', value: '7 + 9 = 16', tone: 'blue' },
            ],
          },
          {
            hint: 'Peel 4: sum = 16 + 4 = 20. n = 0, so the loop stops.',
            values: [
              ['', '', '', '', ''],
              [7, 0, 9, 4],
            ],
            links: [{ from: [0, 1], to: [1, 3], tone: 'blue', label: '+4' }],
            marks: [{ row: 1, from: 3, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'n', value: '0' },
              { label: 'sum', value: '16 + 4 = 20', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The coins add up to 20',
      tone: 'green',
      body: [
        'The digits came off right to left: 7, 0, 9, 4. Adding goes the same in any order, so the total is [[green|20]].',
      ],
      scene: {
        kind: 'array',
        headline: '7 + 0 + 9 + 4',
        showIndex: false,
        rows: [{ label: 'peeled', values: [7, 0, 9, 4] }],
        frames: [
          {
            hint: '7 + 0 + 9 + 4 = 20, the same as 4 + 9 + 0 + 7.',
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [{ label: 'answer', value: '20', tone: 'green' }],
            say: { text: 'one move per digit, the sign ignored', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Other numbers',
      title: 'Five digits, a hidden zero, nothing',
      tone: 'yellow',
      body: [
        '12345 takes five moves and gives **15**. −908 loses its sign, then 8 + 0 + 9 = **17**.',
        'For 0 the loop never runs, since n > 0 is false at once, so the sum stays [[yellow|0]].',
      ],
      scene: {
        kind: 'cards',
        headline: 'Three more numbers',
        cards: [
          {
            title: 'n = 12345',
            lines: ['peel 5 4 3 2 1', 'five moves'],
            value: '15',
            tone: 'blue',
            icon: 'coin',
          },
          {
            title: 'n = −908',
            lines: ['sign off: 908', 'peel 8, 0, 9'],
            value: '17',
            tone: 'orange',
            icon: 'coin',
          },
          {
            title: 'n = 0',
            lines: ['n > 0 is false', 'no coins to peel'],
            value: '0',
            tone: 'yellow',
            icon: 'coin',
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: ['Peel off the sign, then peel digits one at a time and add each to sum.'],
      scene: {
        kind: 'code',
        code: 'func sumOfDigits(n int) int {\n\tif n < 0 {\n\t\tn = -n\n\t}\n\tsum := 0\n\tfor n > 0 {\n\t\tsum += n % 10\n\t\tn /= 10\n\t}\n\treturn sum\n}\n',
        notes: [
          {
            match: 'if n < 0',
            note: 'a minus sticker?',
            tone: 'red',
            role: 'guard',
            why: "Go's % keeps the minus sign, so a negative n would give negative digits; the sign does not count anyway.",
          },
          {
            match: 'n = -n',
            note: 'peel off the minus sticker',
            tone: 'red',
            role: 'update',
            why: '−4907 becomes 4907, so the loop sees ordinary digits.',
          },
          {
            match: 'sum := 0',
            note: 'no coins added yet',
            tone: 'blue',
            role: 'setup',
            why: 'For 0 the loop never runs, so starting at 0 also gives the right answer for 0.',
          },
          {
            match: 'for n > 0',
            note: 'coins left on n',
            tone: 'blue',
            role: 'loop',
            why: 'Each turn removes one digit, so 4907 takes four turns.',
          },
          {
            match: 'sum += n % 10',
            note: 'add the last digit',
            tone: 'purple',
            role: 'update',
            why: 'n % 10 is the last coin: 7, then 0, 9, 4.',
          },
          {
            match: 'n /= 10',
            note: 'chop that digit off n',
            tone: 'blue',
            role: 'update',
            why: '4907 → 490 → 49 → 4 → 0.',
          },
          {
            match: 'return sum',
            note: '7 + 0 + 9 + 4 = 20',
            tone: 'green',
            role: 'result',
            why: 'Adding works in any order, so the coins peeled right to left still total [[green|20]].',
          },
        ],
        cost: {
          time: 'one move per digit → O(digits), about log₁₀ n',
          space: 'just n and sum → O(1)',
        },
      },
    },
  ],
};

export default spec;
