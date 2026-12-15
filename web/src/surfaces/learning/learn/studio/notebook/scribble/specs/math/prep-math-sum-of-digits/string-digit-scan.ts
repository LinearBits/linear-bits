import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = −4907 → 20 (the reference example).
 * Trace of the text scan (instrumented Go): Itoa(−4907) = "-4907", read left to right:
 *   '-' skipped; '4' (52 − 48 = 4) total 4; '9' total 13; '0' total 13; '7' total 20 → 20.
 * Other runs: 12345 → 15, −908 → 17, 0 → "0" → 0.
 * Smallest int −9223372036854775808: text scan gives 89; the reference's n = −n
 *   overflows (n stays negative), its loop never runs, and it returns 0.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-sum-of-digits',
  solution: {
    approachId: 'string-digit-scan',
    label: 'String digit scan',
    file: 'variants/string-digit-scan.go',
  },
  title: 'Sum of Digits by reading the text',
  kicker: 'Write the coins out as letters, skip the minus sticker, add as you read',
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
        footer: 'This time: write the number out as text and read it.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Peel digits, or read the letters?',
      tone: 'pink',
      body: [
        'The main way flips the sign with n = −n, then peels the [[purple|last digit]] off with % 10 and / 10 until n is 0. Just two numbers.',
        'This way writes the number as [[orange|text]] and reads its letters from left to right: skip the "-", turn every other letter into its digit, add it on.',
      ],
      note: 'Both look at each digit once. The text costs one letter per digit, but it never has to flip the sign.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to add the digits',
        cards: [
          {
            title: 'Peel digits',
            lines: ['n = −n, then n % 10', 'n / 10 drops the digit', 'the main way'],
            value: '2 numbers',
            tone: 'blue',
            icon: 'coin',
          },
          {
            title: 'Read the text',
            lines: ['−4907 → "-4907"', 'skip the "-" letter', 'add 4, 9, 0, 7'],
            value: 'd letters',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'Here we follow the text scan.',
      },
    },
    {
      id: 'key-idea',
      label: 'Letter → digit',
      title: 'A digit letter minus the letter 0',
      tone: 'purple',
      body: [
        'Inside the computer every letter is a number, its **code**. The ten digit letters sit side by side: "0" is 48, "1" is 49, … "9" is 57.',
        'So a digit letter minus the letter "0" gives its value: [[purple|"7" − "0" = 55 − 48 = 7]].',
      ],
      note: "That is the digit − '0' in the code: no table, no parsing.",
      scene: {
        kind: 'array',
        headline: 'The ten digit letters',
        showIndex: false,
        rows: [
          { label: 'letter', values: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] },
          { label: 'code', values: [48, 49, 50, 51, 52, 53, 54, 55, 56, 57] },
          { label: 'value', values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
        ],
        frames: [
          {
            hint: 'The digit letters have codes 48 to 57, in order.',
            marks: [{ row: 1, from: 0, to: 9, tone: 'teal', style: 'bracket' }],
          },
          {
            hint: '"7" has code 55, "0" has code 48. 55 − 48 = 7.',
            marks: [
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
              { row: 1, from: 7, tone: 'purple', style: 'ring' },
              { row: 2, from: 7, tone: 'purple', style: 'fill' },
            ],
            links: [{ from: [1, 7], to: [2, 7], tone: 'purple', label: '− 48' }],
            board: [{ label: '"7" − "0"', value: '55 − 48 = 7', tone: 'purple' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Read every letter',
      title: 'Skip the sign, add as you read',
      tone: 'blue',
      body: [
        'strconv.Itoa(−4907) writes the number as five letters: "-4907". Read them from left to right.',
        'The "-" is not a digit, so it is [[red|skipped]]. Every other letter adds its value to [[blue|total]].',
      ],
      scene: {
        kind: 'array',
        headline: 'The text "-4907"',
        showIndex: false,
        rows: [
          { label: 'text', values: ['-', '4', '9', '0', '7'] },
          { label: 'adds', values: ['', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Itoa(−4907) = "-4907": five letters. total = 0.',
            board: [{ label: 'total', value: '0' }],
          },
          {
            hint: 'Letter "-": it is the minus sign, not a digit. Skip it.',
            pointers: [{ at: 0, label: 'read', tone: 'pink' }],
            marks: [{ row: 0, from: 0, tone: 'red', style: 'cross' }],
            board: [{ label: 'total', value: '0' }],
            say: { text: 'the sign never counts', tone: 'red' },
          },
          {
            hint: 'Letter "4": "4" − "0" = 4. total = 0 + 4 = 4.',
            values: [
              ['-', '4', '9', '0', '7'],
              ['', 4, '', '', ''],
            ],
            pointers: [{ at: 1, label: 'read', tone: 'pink' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 1, tone: 'blue', style: 'fill' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'blue' }],
            board: [{ label: 'total', value: '0 + 4 = 4', tone: 'blue' }],
          },
          {
            hint: 'Letter "9": adds 9. total = 4 + 9 = 13.',
            values: [
              ['-', '4', '9', '0', '7'],
              ['', 4, 9, '', ''],
            ],
            pointers: [{ at: 2, label: 'read', tone: 'pink' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, tone: 'blue', style: 'fill' },
            ],
            links: [{ from: [0, 2], to: [1, 2], tone: 'blue' }],
            board: [{ label: 'total', value: '4 + 9 = 13', tone: 'blue' }],
          },
          {
            hint: 'Letter "0": adds 0, so total stays 13.',
            values: [
              ['-', '4', '9', '0', '7'],
              ['', 4, 9, 0, ''],
            ],
            pointers: [{ at: 3, label: 'read', tone: 'pink' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
            ],
            links: [{ from: [0, 3], to: [1, 3], tone: 'orange' }],
            board: [{ label: 'total', value: '13 + 0 = 13' }],
          },
          {
            hint: 'Letter "7": adds 7. total = 13 + 7 = 20. No letters left.',
            values: [
              ['-', '4', '9', '0', '7'],
              ['', 4, 9, 0, 7],
            ],
            pointers: [{ at: 4, label: 'read', tone: 'pink' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 4, tone: 'blue', style: 'fill' },
            ],
            links: [{ from: [0, 4], to: [1, 4], tone: 'blue' }],
            board: [{ label: 'total', value: '13 + 7 = 20', tone: 'green' }],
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
        'The letters were read left to right: 4, 9, 0, 7. The minus sign was skipped, so the total is [[green|20]].',
      ],
      scene: {
        kind: 'array',
        headline: '4 + 9 + 0 + 7',
        showIndex: false,
        rows: [{ label: 'adds', values: [4, 9, 0, 7] }],
        frames: [
          {
            hint: '4 + 9 + 0 + 7 = 20.',
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [{ label: 'answer', value: '20', tone: 'green' }],
            say: { text: 'one letter per digit, the "-" skipped', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Other numbers',
      title: 'Five digits, a lone zero, the smallest int',
      tone: 'yellow',
      body: [
        '12345 is five letters and gives **15**. 0 is the one letter "0", which adds 0.',
        'The smallest Go int, −9223372036854775808, is where reading the sign pays off: −n does not fit in an int, so the main way’s loop never runs and says 0. Reading letters just skips the "-" and gets [[green|89]].',
      ],
      scene: {
        kind: 'cards',
        headline: 'Three more numbers',
        cards: [
          {
            title: 'n = 12345',
            lines: ['"12345"', '1 + 2 + 3 + 4 + 5'],
            value: '15',
            tone: 'blue',
            icon: 'coin',
          },
          {
            title: 'n = 0',
            lines: ['"0": one letter', 'it adds 0'],
            value: '0',
            tone: 'yellow',
            icon: 'coin',
          },
          {
            title: 'Smallest int',
            lines: ['"-9223…5808"', 'skip "-", add 19', 'main way says 0'],
            value: '89',
            tone: 'green',
            icon: 'letters',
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
        'Write the number as text, walk its letters, skip the minus sign, and add each digit letter minus the letter 0.',
      ],
      note: 'range over a Go string hands out one letter (a rune) at a time.',
      scene: {
        kind: 'code',
        code: "package main\n\nimport \"strconv\"\n\nfunc sumOfDigits(n int) int {\n\ttotal := 0\n\tfor _, digit := range strconv.Itoa(n) {\n\t\tif digit != '-' {\n\t\t\ttotal += int(digit - '0')\n\t\t}\n\t}\n\treturn total\n}",
        notes: [
          {
            match: 'total := 0',
            note: 'no coins added yet',
            tone: 'blue',
            role: 'setup',
            why: 'Each digit adds its value here as the letters are read.',
          },
          {
            match: 'for _, digit := range strconv.Itoa(n)',
            note: 'write it as text, read each letter',
            tone: 'teal',
            role: 'loop',
            why: 'Reading the text never flips the sign, so even the smallest int works; the cost is one letter per digit.',
          },
          {
            match: "if digit != '-'",
            note: 'skip the minus sticker',
            tone: 'red',
            role: 'guard',
            why: '"-4907" starts with a minus, which is not a digit and adds nothing.',
          },
          {
            match: "total += int(digit - '0')",
            note: 'letter code − 48 = the digit',
            tone: 'purple',
            role: 'update',
            why: "'9' is code 57, minus '0' (48) gives 9: totals 4, 13, 13, 20.",
          },
          {
            match: 'return total',
            note: 'the sum of every digit',
            tone: 'green',
            role: 'result',
            why: '4 + 9 + 0 + 7 = 20.',
          },
        ],
        cost: {
          time: 'one look at each letter → O(d) for d digits',
          space: 'the text holds one letter per digit → O(d)',
        },
      },
    },
  ],
};

export default spec;
