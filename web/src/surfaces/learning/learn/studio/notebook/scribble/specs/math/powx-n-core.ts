import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: x = 2, n = 10 → 1024. Side example: x = 2, n = −3 → 0.125.
 *
 * Instrumented trace of the catalog solution (one line per loop turn):
 *   N=10 bit 0  res 1     x 2   → x 4,     N 5
 *   N=5  bit 1  res 4     x 4   → x 16,    N 2
 *   N=2  bit 0  res 4     x 16  → x 256,   N 1
 *   N=1  bit 1  res 1024  x 256 → x 65536, N 0   → 1024
 *   n=−3: x → 0.5, N 3; N=3 bit 1 res 0.5, x 0.25; N=1 bit 1 res 0.125 → 0.125
 */

const pieces = ['x¹', 'x²', 'x⁴', 'x⁸'];

const spec: ScribbleSpec = {
  itemId: 'powx-n-core',
  title: 'How Pow(x, n) works',
  kicker: 'Square the base, read the power in binary, and skip almost every multiply',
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
        footer: 'n can be negative, or about two billion.',
      },
    },
    {
      id: 'one-at-a-time',
      label: 'One at a time',
      title: 'Pressing once per power is too slow',
      tone: 'red',
      body: [
        'The obvious way: start at 1 and multiply by x, n times. For n = 10 that is 10 multiplies, fine.',
        'But n can be about [[red|two billion]]. Two billion multiplies for one answer is far too many.',
      ],
      note: 'The work grows as fast as n itself.',
      scene: {
        kind: 'growth',
        headline: 'One multiply per power',
        mood: 'worried',
        rows: [
          { left: 'n = 10', right: '10 multiplies' },
          { left: 'n = 1,000', right: '1,000 multiplies' },
          { left: 'n = 1 million', right: '1 million multiplies' },
          { left: 'n = 2³¹', right: '2 billion multiplies' },
        ],
        footer: 'We need a way to jump, not crawl.',
      },
    },
    {
      id: 'square-jump',
      label: 'Square to jump',
      title: 'Squaring doubles the power',
      tone: 'pink',
      body: [
        'Multiply x by **itself** and you get x². Square that and you get x⁴, then x⁸. Each squaring [[pink|doubles]] the power.',
        'So 2 → 4 → 16 → 256 are 2¹, 2², 2⁴, 2⁸ after just three squarings. Any power is a few of these pieces multiplied together.',
      ],
      note: 'Powers add when you multiply: x⁸ × x² = x¹⁰.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to reach 2¹⁰',
        cards: [
          {
            title: 'One at a time',
            lines: ['2, 4, 8, 16, 32 …', 'one power per multiply', '10 multiplies for 2¹⁰'],
            value: 'slow',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'Square and pick',
            lines: ['square: x¹, x², x⁴, x⁸', 'keep the pieces you need', '2¹⁰ = 2⁸ × 2²'],
            value: 'fast',
            tone: 'green',
            icon: 'rocket',
            wins: true,
          },
        ],
        footer: 'About 31 squarings reach any power up to 2³¹.',
      },
    },
    {
      id: 'binary-pieces',
      label: 'Which pieces?',
      title: 'The bits of n pick the pieces',
      tone: 'blue',
      body: [
        'Write n = 10 in binary: **1010**. Read from the right, its bits say which pieces to keep: 0 for x¹, [[green|1]] for x², 0 for x⁴, [[green|1]] for x⁸.',
        '10 = 8 + 2, so 2¹⁰ = 2⁸ × 2² = 256 × 4.',
      ],
      note: 'The boxes run lowest bit first, the order the loop reads them.',
      scene: {
        kind: 'array',
        headline: '10 = 8 + 2 in binary',
        showIndex: false,
        rows: [
          { label: 'piece', values: pieces },
          { label: 'value', values: [2, 4, 16, 256] },
          { label: 'bit of 10', values: [0, 1, 0, 1] },
        ],
        frames: [
          {
            hint: 'Bits of 10 from the right: 0, 1, 0, 1. Keep the pieces under the 1s: x² and x⁸.',
            marks: [
              { row: 2, from: 1, tone: 'green', style: 'ring' },
              { row: 2, from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'n', value: '10 = 8 + 2', tone: 'blue' },
              { label: '2¹⁰', value: '256 × 4', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Run the loop',
      title: 'Read a bit, square, halve',
      tone: 'green',
      body: [
        'Each turn the loop looks at the lowest bit of N (is N odd?). If it is [[green|1]], multiply the current piece into res. Then square x for the next piece and halve N to drop that bit.',
        'Stop when N reaches 0.',
      ],
      note: 'N % 2 is the lowest bit; N / 2 throws that bit away.',
      scene: {
        kind: 'array',
        headline: 'Pieces of 2¹⁰, lowest bit first',
        showIndex: false,
        rows: [
          { label: 'piece', values: pieces },
          { label: 'value', values: [2, '?', '?', '?'] },
          { label: 'bit', values: ['?', '?', '?', '?'] },
        ],
        frames: [
          {
            hint: 'Start: N = 10, res = 1, and x = 2 is the first piece, x¹.',
            pointers: [{ row: 2, at: 0, label: 'bit', tone: 'blue' }],
            board: [
              { label: 'N', value: '10', tone: 'blue' },
              { label: 'res', value: '1', tone: 'pink' },
              { label: 'x', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'N = 10 is even: bit 0, skip this piece. Square x to 4, halve N to 5.',
            values: [pieces, [2, 4, '?', '?'], [0, '?', '?', '?']],
            pointers: [{ row: 2, at: 0, label: 'bit', tone: 'blue' }],
            marks: [{ row: 1, from: 0, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'N', value: '10 → 5', tone: 'blue' },
              { label: 'res', value: '1', tone: 'pink' },
              { label: 'x', value: '2 → 4', tone: 'orange' },
            ],
          },
          {
            hint: 'N = 5 is odd: bit 1, so res = 1 × 4 = 4. Square x to 16, halve N to 2.',
            values: [pieces, [2, 4, 16, '?'], [0, 1, '?', '?']],
            pointers: [{ row: 2, at: 1, label: 'bit', tone: 'blue' }],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'N', value: '5 → 2', tone: 'blue' },
              { label: 'res', value: '1 × 4 = 4', tone: 'pink' },
              { label: 'x', value: '4 → 16', tone: 'orange' },
            ],
          },
          {
            hint: 'N = 2 is even: bit 0, skip. Square x to 256, halve N to 1.',
            values: [pieces, [2, 4, 16, 256], [0, 1, 0, '?']],
            pointers: [{ row: 2, at: 2, label: 'bit', tone: 'blue' }],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'N', value: '2 → 1', tone: 'blue' },
              { label: 'res', value: '4', tone: 'pink' },
              { label: 'x', value: '16 → 256', tone: 'orange' },
            ],
          },
          {
            hint: 'N = 1 is odd: res = 4 × 256 = 1024. x squares once more to 65536 (unused); N = 0.',
            values: [pieces, [2, 4, 16, 256], [0, 1, 0, 1]],
            pointers: [{ row: 2, at: 3, label: 'bit', tone: 'blue' }],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'N', value: '1 → 0', tone: 'blue' },
              { label: 'res', value: '4 × 256 = 1024', tone: 'pink' },
              { label: 'x', value: '256 → 65536', tone: 'orange' },
            ],
            say: { text: 'N is 0: stop and return 1024', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'negative',
      label: 'Negative powers',
      title: 'A negative power flips the base',
      tone: 'purple',
      body: [
        '2⁻³ means 1 ÷ 2³. So for a negative n, first flip x to [[purple|1 ÷ x]] and make the power positive. Then run the same loop.',
        'One catch: the smallest int32 power, −2,147,483,648, has no positive twin in 32 bits. The Go code copies n into an int64 N first, so −N always fits.',
      ],
      note: 'For n = −3: x becomes 0.5, N = 3 (binary 11), res = 0.5 × 0.25 = 0.125.',
      scene: {
        kind: 'cards',
        headline: 'Two things to fix before the loop',
        cards: [
          {
            title: 'Flip the base',
            lines: ['x = 2, n = −3', 'x → 0.5, N → 3', '0.5 × 0.25 = 0.125'],
            value: '0.125',
            tone: 'purple',
            icon: 'scale',
          },
          {
            title: 'Room for −n',
            lines: ['n = −2,147,483,648', '−n needs one more bit', 'so N is an int64'],
            value: 'safe',
            tone: 'teal',
            icon: 'box',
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
        'The loop kept the pieces under the 1-bits of 1010: [[green|x²]] = 4 and [[green|x⁸]] = 256. Their product is [[pink|1024]].',
        'Only 2 multiplies into res and 4 squarings, instead of 10 multiplies. For n near two billion it is about 31 turns, not two billion.',
      ],
      note: 'Answer: 2¹⁰ = 1024.',
      scene: {
        kind: 'array',
        headline: '2¹⁰ = 4 × 256 = 1024',
        showIndex: false,
        rows: [
          { label: 'piece', values: pieces },
          { label: 'value', values: [2, 4, 16, 256] },
          { label: 'bit', values: [0, 1, 0, 1] },
        ],
        frames: [
          {
            hint: 'The two kept pieces, 4 and 256, multiply to 1024.',
            marks: [
              { row: 1, from: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '1024', tone: 'pink' },
              { label: 'turns', value: '4', tone: 'blue' },
            ],
            say: { text: '4 × 256 = 1024 ✓', tone: 'green' },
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
        'N is the power still to read, x is the current piece, and res collects the kept pieces. Each turn reads one bit of N.',
      ],
      note: 'The loop runs once per bit of n: about 31 times at most.',
      scene: {
        kind: 'code',
        code: 'func myPow(x float64, n int) float64 {\n\tN := int64(n)\n\tif N < 0 {\n\t\tx = 1 / x\n\t\tN = -N\n\t}\n\tres := 1.0\n\tfor N > 0 {\n\t\tif N%2 == 1 {\n\t\t\tres *= x\n\t\t}\n\t\tx *= x\n\t\tN /= 2\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'N := int64(n)',
            note: 'room for −n even at −2³¹',
            tone: 'teal',
            role: 'setup',
            why: '−2,147,483,648 has no positive twin in 32 bits; an explicit int64 makes **−N** fit even where Go’s int is 32-bit.',
          },
          {
            match: 'if N < 0',
            note: 'is the power negative?',
            tone: 'purple',
            role: 'guard',
            why: '2⁻³ is 1 ÷ 2³, so a negative power is handled once up front and the loop only ever sees a positive N.',
          },
          {
            match: 'x = 1 / x',
            note: 'negative power: flip the base',
            tone: 'purple',
            role: 'update',
            why: 'Flipping x to [[purple|1 ÷ x]] turns x⁻ⁿ into (1/x)ⁿ, the same answer with a positive power.',
          },
          {
            match: 'N = -N',
            note: 'now read the positive power',
            tone: 'purple',
            role: 'update',
            why: 'With the base flipped, the power must turn positive too, so the bit-reading loop has bits to read.',
          },
          {
            match: 'res := 1.0',
            note: 'nothing kept yet',
            tone: 'pink',
            role: 'setup',
            why: 'Multiplying by 1 changes nothing, so res can start here before any piece is kept; 2⁰ = 1 also falls out for free.',
          },
          {
            match: 'for N > 0',
            note: 'bits of N left to read',
            tone: 'blue',
            role: 'loop',
            why: 'Each turn reads and drops one bit of N, so for 10 (1010) the loop runs just 4 times, not 10.',
          },
          {
            match: 'if N%2 == 1',
            note: 'lowest bit is 1: keep this piece',
            tone: 'green',
            role: 'branch',
            why: 'A [[green|1]] bit means this square (x², x⁸ for 10) is one of the pieces that multiply to xⁿ.',
          },
          {
            match: 'res *= x',
            note: 'res = 1 × 4, then 4 × 256',
            tone: 'green',
            role: 'update',
            why: 'Kept pieces multiply together: 2⁸ × 2² = 2¹⁰ because the powers add up to 8 + 2.',
          },
          {
            match: 'x *= x',
            note: 'square: x¹ → x² → x⁴ → x⁸',
            tone: 'orange',
            role: 'update',
            why: 'Squaring **doubles** the power, so x is always ready as the piece for the next bit up.',
          },
          {
            match: 'N /= 2',
            note: 'drop the bit just read',
            tone: 'blue',
            role: 'update',
            why: 'Halving shifts N right by one bit, so the next bit to read becomes the lowest one: 10 → 5 → 2 → 1 → 0.',
          },
          {
            match: 'return res',
            note: '1024',
            tone: 'pink',
            role: 'result',
            why: 'Once every bit is read, res holds the product of all kept pieces: 4 × 256 = [[pink|1024]].',
          },
        ],
        cost: {
          time: 'one turn per bit of n → O(log n)',
          space: 'just N, x and res → O(1)',
        },
      },
    },
  ],
};

export default spec;
