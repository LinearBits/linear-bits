import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 37 → 5.
 * Trace from the catalog solution:
 *   37 (100101) → 18 (10010) bits 1 → 9 (1001) bits 2 → 4 (100) bits 3
 *   → 2 (10) bits 4 → 1 (1) bits 5 → stop, return 5.
 *   Edge cases run too: n = 0 → −1, n = 1 → 0, n = 64 → 6.
 *   Bigger inputs: 1000 → 9, 1,000,000 → 19, 1,000,000,000 → 29.
 */

const b37 = [1, 0, 0, 1, 0, 1];

const spec: ScribbleSpec = {
  itemId: 'prep-math-log-two',
  title: 'How Log Two works',
  kicker: 'A deck of 37 cards, cut in half again and again until one is left',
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
        footer: '37 → 18 → 9 → … → 1',
      },
    },
    {
      id: 'fast',
      label: 'Halving is fast',
      title: 'Even huge decks need few cuts',
      tone: 'green',
      body: [
        'Halving shrinks a number very quickly. A deck of a thousand cards needs only **9** cuts. A billion cards need only **29**.',
        'So a simple loop that halves and counts is already quick. The fun part is **how** a computer halves.',
      ],
      note: 'Each cut at least halves the deck, so the loop runs about log₂ n times.',
      scene: {
        kind: 'growth',
        headline: 'Cuts needed to reach one card',
        icon: 'cards',
        mood: 'happy',
        rows: [
          { left: '37 cards', right: '5 cuts' },
          { left: '1,000 cards', right: '9 cuts' },
          { left: '1 million', right: '19 cuts' },
          { left: '1 billion', right: '29 cuts' },
        ],
        footer: 'A thousand times more cards: only about 10 more cuts.',
      },
    },
    {
      id: 'shift',
      label: 'Halving in binary',
      title: 'Halving = sliding the bits right',
      tone: 'purple',
      body: [
        'Computers store 37 in binary, as **100101** (32 + 4 + 1).',
        'Slide every bit one place to the right and the last bit [[red|falls off]]. What is left, 10010, is 18: exactly half of 37, rounded down. That slide is n >>= 1.',
      ],
      note: 'The bit that falls off is the spare card: a 1 when the deck was odd.',
      scene: {
        kind: 'array',
        headline: 'One slide right halves the number',
        showIndex: false,
        rows: [
          { label: 'n = 37', values: b37 },
          { label: 'n = 18', values: ['', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: '37 is 100101 in binary. Watch the last bit.',
            marks: [{ row: 0, from: 5, tone: 'red', style: 'ring' }],
          },
          {
            hint: 'Every bit slides one box right. The last 1 falls off: 10010 is 18.',
            fresh: true,
            values: [b37, ['', 1, 0, 0, 1, 0]],
            marks: [
              { row: 0, from: 5, tone: 'red', style: 'cross' },
              { row: 1, from: 1, to: 5, tone: 'purple', style: 'fill' },
            ],
            links: [
              { from: [0, 0], to: [1, 1], tone: 'purple' },
              { from: [0, 3], to: [1, 4], tone: 'purple' },
            ],
            say: { text: '37 >> 1 = 18', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Slide and count',
      title: 'Slide until only one bit is left',
      tone: 'blue',
      body: [
        'Keep sliding right while n is bigger than 1. Each slide is one cut, so add one to [[blue|bits]].',
        'The loop stops when n is exactly 1: the single leading 1 is the last card.',
      ],
      note: 'The bits are right-aligned, so the falling bit is always the box on the far right.',
      scene: {
        kind: 'array',
        headline: 'n in binary, one slide per frame',
        showIndex: false,
        rows: [{ label: 'n', values: b37 }],
        frames: [
          {
            hint: 'Start: n = 37 (100101), bits = 0. 37 > 1, so slide.',
            marks: [{ from: 5, tone: 'red', style: 'ring' }],
            board: [
              { label: 'n', value: '37' },
              { label: 'bits', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'A 1 fell off. n = 18 (10010), bits = 1.',
            fresh: true,
            values: [['', 1, 0, 0, 1, 0]],
            marks: [{ from: 5, tone: 'red', style: 'ring' }],
            board: [
              { label: 'n', value: '18' },
              { label: 'bits', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'A 0 fell off. n = 9 (1001), bits = 2.',
            fresh: true,
            values: [['', '', 1, 0, 0, 1]],
            marks: [{ from: 5, tone: 'red', style: 'ring' }],
            board: [
              { label: 'n', value: '9' },
              { label: 'bits', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'A 1 fell off. n = 4 (100), bits = 3.',
            fresh: true,
            values: [['', '', '', 1, 0, 0]],
            marks: [{ from: 5, tone: 'red', style: 'ring' }],
            board: [
              { label: 'n', value: '4' },
              { label: 'bits', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'A 0 fell off. n = 2 (10), bits = 4.',
            fresh: true,
            values: [['', '', '', '', 1, 0]],
            marks: [{ from: 5, tone: 'red', style: 'ring' }],
            board: [
              { label: 'n', value: '2' },
              { label: 'bits', value: '4', tone: 'blue' },
            ],
          },
          {
            hint: 'A 0 fell off. n = 1, bits = 5. n is not bigger than 1: stop!',
            fresh: true,
            values: [['', '', '', '', '', 1]],
            marks: [{ from: 5, tone: 'green', style: 'done' }],
            board: [
              { label: 'n', value: '1' },
              { label: 'bits', value: '5', tone: 'green' },
            ],
            say: { text: 'five slides, five cuts', tone: 'green' },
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
        '37 has 6 binary digits, and the answer is always one less than that count.',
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
      id: 'edges',
      label: 'Tiny decks',
      title: 'Tiny and empty decks',
      tone: 'orange',
      body: [
        'A deck of **1** card needs no cuts: the loop never runs and the answer is 0.',
        'A deck of 0 cards (or fewer) can never reach one card, so the function answers [[red|−1]] before the loop starts.',
      ],
      note: 'Every n from 32 to 63 has 6 binary digits, so they all answer 5.',
      scene: {
        kind: 'cards',
        headline: 'What the function says',
        cards: [
          {
            title: 'n = 1',
            lines: ['already one card', 'loop never runs'],
            value: '0',
            tone: 'blue',
          },
          {
            title: 'n ≤ 0',
            lines: ['cannot reach 1', 'early return'],
            value: '−1',
            tone: 'red',
          },
          {
            title: 'n = 32 … 63',
            lines: ['6 binary digits', 'all slide 5 times'],
            value: '5',
            tone: 'green',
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
        'The guard handles empty decks. Then the loop is the slide-and-count drawing: n >>= 1 drops the last bit, bits++ counts the cut.',
      ],
      scene: {
        kind: 'code',
        code: 'func logTwo(n int) int {\n\tif n <= 0 {\n\t\treturn -1\n\t}\n\tbits := 0\n\tfor n > 1 {\n\t\tn >>= 1\n\t\tbits++\n\t}\n\treturn bits\n}\n',
        notes: [
          {
            match: 'if n <= 0',
            note: 'no cards: answer −1',
            tone: 'red',
            role: 'guard',
            why: 'A deck of 0 cards can never be cut down to one card, so there is no answer to count.',
          },
          {
            match: 'return -1',
            note: 'no answer exists',
            tone: 'red',
            role: 'result',
            why: '−1 is the signal for "impossible", since a real cut count is never negative.',
          },
          {
            match: 'bits := 0',
            note: 'the cut counter',
            tone: 'blue',
            role: 'setup',
            why: 'A deck of 1 needs no cuts, so the counter starts at 0.',
          },
          {
            match: 'for n > 1',
            note: 'until one card is left',
            tone: 'green',
            role: 'loop',
            why: 'Each turn is one cut; the loop ends when only the leading 1 bit remains.',
          },
          {
            match: 'n >>= 1',
            note: 'slide right: halve, drop the spare',
            tone: 'purple',
            role: 'update',
            why: 'Sliding the bits right halves n and throws away the odd card: 37 → 18 → 9 → 4 → 2 → 1.',
          },
          {
            match: 'bits++',
            note: 'one more cut',
            tone: 'blue',
            role: 'update',
            why: 'Every slide is one cut, so counting slides counts cuts.',
          },
          {
            match: 'return bits',
            note: '5 cuts for 37',
            tone: 'pink',
            role: 'result',
            why: '37 needed **5** slides: 2⁵ = 32 fits in 37, 2⁶ = 64 does not.',
          },
        ],
        cost: {
          time: 'one step per binary digit → O(log n)',
          space: 'just n and a counter → O(1)',
        },
      },
    },
  ],
};

export default spec;
