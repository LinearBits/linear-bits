import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 37 → 5 (the reference spec's deck).
 * Trace from a Go run of the alternate (bits.Len, bits.LeadingZeros printed):
 *   37 = 100101: LeadingZeros(uint(37)) = 58, bits.Len = 64 − 58 = 6 → 6 − 1 = 5.
 *   32 (100000) → Len 6 → 5; 63 (111111) → Len 6 → 5; 64 (1000000) → Len 7 → 6.
 *   1 → Len 1 → 0. 0 and -5 → guard returns -1.
 *   Without the guard: bits.Len(uint(0)) - 1 = -1, but uint(-5) = 18446744073709551611,
 *   LeadingZeros 0, bits.Len 64 → 63 (wrong), so the guard must come first.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-log-two',
  solution: {
    approachId: 'integer-bit-length',
    label: 'Integer bit length',
    file: 'variants/integer-bit-length.go',
  },
  title: 'Log Two by counting binary digits',
  kicker: 'Write 37 in binary, count its digits, take one away: no cutting needed',
  steps: [
    {
      id: 'story',
      label: 'The card deck',
      title: 'How many cuts until one card?',
      tone: 'teal',
      body: [
        'You hold a deck of **37** cards. Each round you cut it in half and keep one half. If the deck is odd, the spare card is thrown away.',
        'How many [[orange|cuts]] until just **one** card is left?',
      ],
      note: 'Grown-ups call this answer floor(log₂ n): how many 2s you can multiply and still stay at or under n.',
      scene: {
        kind: 'story',
        headline: 'Halve 37, round down, repeat',
        props: [
          { icon: 'cards', label: 'Deck of 37', sub: 'cards', tone: 'blue', badge: '37' },
          { icon: 'scale', label: 'Cut in half', sub: 'spare card out', tone: 'orange' },
          { icon: 'trophy', label: 'One card left', sub: 'count the cuts', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cut', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'until 1', tone: 'faint', dashed: true },
        ],
        footer: 'This time: count binary digits instead of cutting.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Cut and count, or just measure?',
      tone: 'pink',
      body: [
        'The main way slides the bits right one place at a time (n >>= 1) and counts the slides until n is 1. For 37 that is 5 slides.',
        'This way skips the loop: the answer is the [[orange|number of binary digits]] minus one. Go’s bits.Len measures that length in one step, so the work no longer grows with n.',
      ],
      note: 'Both use no extra memory. The loop costs one step per digit; the measure costs one step in all.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the cuts for 37',
        cards: [
          {
            title: 'Slide and count',
            lines: ['n >>= 1 until n is 1', 'count every slide', 'the main way'],
            value: 'O(log n)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Bit length',
            lines: ['count binary digits', 'bits.Len(n) − 1', 'no loop at all'],
            value: 'O(1)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we read the length straight off.',
      },
    },
    {
      id: 'top-lamp',
      label: 'The top lamp',
      title: 'The top lit lamp is the answer',
      tone: 'purple',
      body: [
        '37 in binary is **100101**. Number the places from the right, starting at 0. Place p is worth 2 to the p: 1, 2, 4, 8, 16, 32.',
        'The highest lit lamp sits at place [[orange|5]], worth 32. Each cut slides every lamp one place right, so after 5 cuts that lamp reaches place 0: one card. The answer is the top place, **digits − 1**.',
      ],
      scene: {
        kind: 'array',
        headline: '37 = 32 + 4 + 1',
        showIndex: false,
        rows: [
          { label: 'place', values: [5, 4, 3, 2, 1, 0] },
          { label: 'worth', values: [32, 16, 8, 4, 2, 1] },
          { label: 'n = 37', values: [1, 0, 0, 1, 0, 1] },
        ],
        frames: [
          {
            hint: '37 = 32 + 4 + 1, written 100101.',
            board: [{ label: 'n', value: '37 = 100101' }],
          },
          {
            hint: 'The top lit lamp is at place 5, worth 32. Nothing higher is lit.',
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'top lamp', value: 'place 5', tone: 'orange' }],
          },
          {
            hint: '37 has 6 binary digits, so the top place is 6 − 1 = 5.',
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, to: 5, tone: 'blue', style: 'bracket' },
              { row: 2, from: 0, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'digits', value: '6', tone: 'blue' },
              { label: 'top place', value: '6 − 1 = 5', tone: 'orange' },
            ],
            say: { text: 'top place = digits − 1', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'measure',
      label: 'bits.Len(37)',
      title: 'How bits.Len measures 37',
      tone: 'blue',
      body: [
        'A Go uint has **64** lamps. bits.Len(x) counts from the top lit lamp down to the end: 64 minus the dark lamps in front of it.',
        'For 37 there are [[blue|58]] dark lamps in front, so bits.Len(37) = 64 − 58 = **6**. Most chips count those leading zeros in a single instruction, so there is no loop.',
      ],
      note: 'Only the last 10 lamps are drawn. The 54 hidden ones in front are all dark.',
      scene: {
        kind: 'array',
        headline: 'uint(37): the last 10 of 64 lamps',
        showIndex: false,
        rows: [{ label: 'uint(37)', values: [0, 0, 0, 0, 1, 0, 0, 1, 0, 1] }],
        frames: [
          {
            hint: '37 as a 64-lamp uint. 54 more dark lamps sit off the left edge.',
            board: [{ label: 'lamps', value: '64' }],
          },
          {
            hint: 'Dark lamps before the first lit one: 54 hidden + 4 drawn = 58.',
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'fill' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'leading 0s', value: '58', tone: 'blue' }],
          },
          {
            hint: 'bits.Len = 64 − 58 = 6: the lamps from the top lit one to the end.',
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'fill' },
              { from: 4, to: 9, tone: 'blue', style: 'bracket' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'leading 0s', value: '58', tone: 'blue' },
              { label: 'bits.Len', value: '64 − 58 = 6', tone: 'blue' },
            ],
          },
          {
            hint: 'Subtract one: bits.Len(37) − 1 = 5. Five cuts.',
            marks: [
              { from: 4, to: 9, tone: 'blue', style: 'bracket' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'bits.Len', value: '6', tone: 'blue' },
              { label: 'answer', value: '6 − 1 = 5', tone: 'green' },
            ],
            say: { text: 'no halving, just one measurement', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Five cuts: 32 fits, 64 does not',
      tone: 'pink',
      body: [
        'The answer is **5**. Read it off the powers of two: 2⁵ = 32 fits inside 37, but 2⁶ = 64 is too big.',
        'That 32 is exactly the top lit lamp of 37, the one bits.Len found.',
      ],
      note: 'Answer: logTwo(37) = 5.',
      scene: {
        kind: 'array',
        headline: 'Powers of two: where does 37 land?',
        rows: [{ label: '2 to the', values: [1, 2, 4, 8, 16, 32, 64] }],
        frames: [
          {
            hint: '37 sits between 32 (index 5) and 64 (index 6). The answer is the 5.',
            marks: [
              { from: 0, to: 5, tone: 'green', style: 'fill' },
              { from: 6, tone: 'red', style: 'ring' },
            ],
            pointers: [{ at: 5, label: 'answer', tone: 'pink' }],
            board: [
              { label: '32 ≤ 37', value: 'fits', tone: 'green' },
              { label: '64 > 37', value: 'too big', tone: 'red' },
              { label: 'answer', value: '5', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'boundary',
      label: '63 or 64?',
      title: 'A new digit means one more cut',
      tone: 'orange',
      body: [
        'Every n from 32 to 63 has **6** binary digits, so they all answer 5.',
        'At 64 a new top lamp lights up: [[orange|7]] digits, so the answer jumps to 6.',
      ],
      scene: {
        kind: 'array',
        headline: 'Seven lamps, three numbers',
        showIndex: false,
        rows: [{ label: 'n', values: [0, 1, 0, 0, 0, 0, 0] }],
        frames: [
          {
            hint: '32 = 100000: 6 digits. bits.Len = 6, answer 5.',
            marks: [{ from: 1, to: 6, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'n', value: '32' },
              { label: 'bits.Len', value: '6', tone: 'blue' },
              { label: 'answer', value: '5', tone: 'green' },
            ],
          },
          {
            hint: '63 = 111111: every lamp lit, still 6 digits. Answer 5.',
            fresh: true,
            values: [[0, 1, 1, 1, 1, 1, 1]],
            marks: [{ from: 1, to: 6, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'n', value: '63' },
              { label: 'bits.Len', value: '6', tone: 'blue' },
              { label: 'answer', value: '5', tone: 'green' },
            ],
          },
          {
            hint: '64 = 1000000: a new top lamp, 7 digits. Answer 6.',
            fresh: true,
            values: [[1, 0, 0, 0, 0, 0, 0]],
            marks: [
              { from: 0, to: 6, tone: 'orange', style: 'bracket' },
              { from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'n', value: '64' },
              { label: 'bits.Len', value: '7', tone: 'orange' },
              { label: 'answer', value: '6', tone: 'orange' },
            ],
            say: { text: 'one more digit, one more cut', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'guard',
      label: 'Tiny and negative',
      title: 'Why the guard comes first',
      tone: 'red',
      body: [
        'A deck of 1 card: bits.Len(1) = 1, so the answer is 0 cuts.',
        'Negative numbers are the trap. uint(−5) turns the minus sign into a lit top lamp: a huge number with 64 digits, so bits.Len − 1 would say [[red|63]]. The code answers −1 for every n ≤ 0 before it measures.',
      ],
      note: 'For 0, bits.Len(0) − 1 is −1 anyway; the guard covers it too.',
      scene: {
        kind: 'cards',
        headline: 'What the function says',
        cards: [
          {
            title: 'n = 1',
            lines: ['one lit lamp', 'bits.Len = 1'],
            value: '0',
            tone: 'blue',
          },
          {
            title: 'n = 0',
            lines: ['no lit lamp', 'guard: n ≤ 0'],
            value: '−1',
            tone: 'orange',
          },
          {
            title: 'n = −5',
            lines: ['uint(−5) is huge', 'Len − 1 = 63 ✗', 'guard says −1'],
            value: '−1',
            tone: 'red',
            icon: 'bomb',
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
        'The guard turns away empty and negative decks. Then bits.Len measures the binary length of n, and one less is the top lamp’s place: the number of cuts.',
      ],
      scene: {
        kind: 'code',
        code: 'import "math/bits"\n\nfunc logTwo(n int) int {\n\tif n <= 0 {\n\t\treturn -1\n\t}\n\treturn bits.Len(uint(n)) - 1\n}\n',
        notes: [
          {
            match: 'import "math/bits"',
            note: 'Go’s bit-counting toolbox',
            tone: 'purple',
            role: 'setup',
            why: 'bits.Len measures a number’s binary length in one step, so no cut-and-count loop is written.',
          },
          {
            match: 'if n <= 0',
            note: 'no cards, or negative',
            tone: 'red',
            role: 'guard',
            why: 'uint(−5) is a huge number with 64 digits, so the guard must come before the conversion.',
          },
          {
            match: 'return -1',
            note: 'answer −1 before uint() can lie',
            tone: 'red',
            role: 'result',
            why: 'There is no power of 2 at or under 0, so the problem says −1.',
          },
          {
            match: 'return bits.Len(uint(n)) - 1',
            note: 'binary digits − 1 = top lamp’s place',
            tone: 'orange',
            role: 'result',
            why: '37 is 100101, six digits; the top lamp sits at place 5, so 2⁵ = 32 fits and 64 does not.',
          },
        ],
        cost: {
          time: 'one bit-length measurement → O(1)',
          space: 'nothing extra → O(1)',
        },
      },
    },
  ],
};

export default spec;
