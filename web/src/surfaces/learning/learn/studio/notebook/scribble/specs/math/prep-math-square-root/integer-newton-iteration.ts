import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: x = 27 → 5 (the reference example).
 * Trace of the Newton variant (instrumented Go), next = x/cur + (cur − x/cur)/2:
 *   cur 27: 27/27 = 1, next = 1 + 13 = 14
 *   cur 14: 27/14 = 1, next = 1 + 6  = 7
 *   cur 7:  27/7  = 3, next = 3 + 2  = 5
 *   cur 5:  27/5  = 5, next = 5 + 0  = 5 → not smaller → return 5.
 * x = 8 (shows the stop when a guess bounces up): cur 8 → 4 → 3 → 2;
 *   at cur 2: 8/2 = 4, (2 − 4)/2 = −1 (Go truncates), next = 3 ≥ 2 → return 2.
 * Steps counted by running both loops: 27: 4 vs 4, 10,000: 10 vs 13,
 *   1,000,000: 13 vs 19, 10¹⁸: 35 vs 59 (Newton rounds vs binary-search guesses).
 */

const blank = ['', '', '', '', '', ''];
const tiles = [blank, blank, blank, blank, blank, blank];
const wide = ['', '', '', '', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-math-square-root',
  solution: {
    approachId: 'integer-newton-iteration',
    label: 'Integer Newton iteration',
    file: 'variants/newton.go',
  },
  title: 'Square Root by Newton’s guesses',
  kicker: 'Guess a side, see how short the rectangle is, and meet halfway',
  steps: [
    {
      id: 'story',
      label: 'The tile square',
      title: 'How wide a square can 27 tiles make?',
      tone: 'teal',
      body: [
        'You have a box of [[orange|27]] square floor tiles. You want to lay them out as one big square, as wide as possible.',
        'A square r tiles wide needs **r × r** tiles. Find the biggest r that still fits in 27. That r is the square root of 27, rounded down.',
      ],
      note: 'No built-in square root allowed. We find r by guessing well.',
      scene: {
        kind: 'story',
        headline: 'Biggest r with r × r ≤ 27',
        props: [
          { icon: 'box', label: 'Tile box', sub: '27 tiles', tone: 'orange', badge: '27' },
          { icon: 'puzzle', label: 'A square', sub: 'r wide, r tall', tone: 'blue' },
          { icon: 'crown', label: 'Answer', sub: 'the biggest r', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'lay out', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: guess big, then let each guess fix itself.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Halve the range, or fix the guess?',
      tone: 'pink',
      body: [
        'The main way keeps a range lo … hi of possible r, guesses the middle, and throws half the range away on every yes or no.',
        'This way keeps just **one guess**. It starts far too big, at 27, and each round swaps it for a better one worked out from the guess itself. It stops when the guess [[green|stops getting smaller]].',
      ],
      note: 'Both are O(log x) with O(1) memory. Newton’s guesses take big strides near the end, so huge x needs fewer rounds.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find r for 27',
        cards: [
          {
            title: 'Guess the middle',
            lines: ['range 1 … 27 / 2', 'halve it on yes or no', 'the main way'],
            value: '4 guesses',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Newton’s guess',
            lines: ['start at 27', 'guess → a better guess', 'stop when it stops falling'],
            value: '4 rounds',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
        footer: 'Here we follow Newton’s guesses.',
      },
    },
    {
      id: 'key-idea',
      label: 'Too wide, too short',
      title: 'Too wide means too short',
      tone: 'purple',
      body: [
        'Guess a side of 7. Laid out 7 wide, 27 tiles make only [[orange|27 / 7 = 3]] full rows. The rectangle is too wide and too short.',
        'The true side hides **between** the short side and the long one, so try halfway: 3 + (7 − 3) / 2 = [[green|5]].',
      ],
      note: 'Halfway written as small + (big − small) / 2 never adds two huge numbers, so it cannot overflow.',
      scene: {
        kind: 'grid',
        headline: '27 tiles, laid out 7 wide',
        cells: [wide, wide, wide, wide, wide],
        frames: [
          {
            hint: 'Guess 7 wide: 27 / 7 = 3 full rows of 7, with 6 tiles left over.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 6, tone: 'orange', style: 'fill' },
              { r: 3, c: 0, c2: 5, tone: 'yellow', style: 'fill' },
            ],
            board: [
              { label: 'guess', value: '7 wide', tone: 'orange' },
              { label: 'x / guess', value: '27 / 7 = 3 tall' },
            ],
          },
          {
            hint: 'Too wide made it too short. The square’s side is somewhere between 3 and 7.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 6, tone: 'orange', style: 'fill' },
              { r: 0, c: 0, c2: 6, tone: 'red', style: 'ring' },
              { r: 0, c: 0, r2: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'too wide', value: '7', tone: 'red' },
              { label: 'too short', value: '3', tone: 'blue' },
            ],
            say: { text: 'the side is between 3 and 7', tone: 'purple' },
          },
          {
            hint: 'Meet halfway: 3 + (7 − 3) / 2 = 5. A 5 × 5 square fits, 2 tiles spare.',
            marks: [{ r: 0, c: 0, r2: 4, c2: 4, tone: 'green', style: 'fill' }],
            board: [
              { label: 'next guess', value: '3 + 4 / 2 = 5', tone: 'green' },
              { label: 'tiles used', value: '25 of 27' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fix the guess',
      title: 'From 27 down to 5 in four rounds',
      tone: 'blue',
      body: [
        'Start with the widest guess there is: [[orange|the whole 27]]. Each round: divide, then step halfway up from 27 / guess towards the guess.',
        'The first rounds roughly halve the guess (27 → 14 → 7). Once it is close, one round lands right on the answer.',
      ],
      note: 'One round = one column. **next** becomes the guess of the column after it.',
      scene: {
        kind: 'array',
        headline: 'Newton’s guesses for x = 27',
        showIndex: false,
        rows: [
          { label: 'guess', values: [27, '', '', ''] },
          { label: '27 / guess', values: ['', '', '', ''] },
          { label: 'next', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: the first guess is x itself, 27 tiles wide.',
            marks: [{ row: 0, from: 0, tone: 'orange', style: 'ring' }],
            board: [{ label: 'guess', value: '27', tone: 'orange' }],
          },
          {
            hint: '27 / 27 = 1. Halfway up from 1: 1 + (27 − 1) / 2 = 14. Smaller than 27, go on.',
            values: [
              [27, '', '', ''],
              [1, '', '', ''],
              [14, '', '', ''],
            ],
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'guess', value: '27', tone: 'orange' },
              { label: 'next', value: '1 + 26 / 2 = 14', tone: 'blue' },
            ],
          },
          {
            hint: 'Guess 14: 27 / 14 = 1. Halfway: 1 + (14 − 1) / 2 = 7. Still falling.',
            values: [
              [27, 14, '', ''],
              [1, 1, '', ''],
              [14, 7, '', ''],
            ],
            marks: [
              { row: 0, from: 1, tone: 'orange', style: 'ring' },
              { row: 2, from: 1, tone: 'blue', style: 'fill' },
            ],
            links: [{ from: [2, 0], to: [0, 1], tone: 'blue', label: 'next' }],
            board: [
              { label: 'guess', value: '14', tone: 'orange' },
              { label: 'next', value: '1 + 13 / 2 = 7', tone: 'blue' },
            ],
          },
          {
            hint: 'Guess 7: 27 / 7 = 3. Halfway: 3 + (7 − 3) / 2 = 5. Still falling.',
            values: [
              [27, 14, 7, ''],
              [1, 1, 3, ''],
              [14, 7, 5, ''],
            ],
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 2, from: 2, tone: 'blue', style: 'fill' },
            ],
            links: [{ from: [2, 1], to: [0, 2], tone: 'blue', label: 'next' }],
            board: [
              { label: 'guess', value: '7', tone: 'orange' },
              { label: 'next', value: '3 + 4 / 2 = 5', tone: 'blue' },
            ],
          },
          {
            hint: 'Guess 5: 27 / 5 = 5. Halfway: 5 + 0 = 5. Not smaller than 5, so stop.',
            values: [
              [27, 14, 7, 5],
              [1, 1, 3, 5],
              [14, 7, 5, 5],
            ],
            marks: [
              { row: 0, from: 3, tone: 'green', style: 'ring' },
              { row: 2, from: 3, tone: 'red', style: 'cross' },
            ],
            links: [{ from: [2, 2], to: [0, 3], tone: 'blue', label: 'next' }],
            board: [
              { label: 'guess', value: '5', tone: 'green' },
              { label: 'next', value: '5 + 0 / 2 = 5', tone: 'red' },
              { label: 'answer', value: '5', tone: 'green' },
            ],
            say: { text: 'next 5 is not smaller → return 5', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'A 5 × 5 square, two tiles spare',
      tone: 'green',
      body: [
        'r = 5 uses 25 tiles and leaves 2. A 6 × 6 square would need 36 tiles, and we only have 27. So the answer is [[green|5]].',
      ],
      scene: {
        kind: 'grid',
        headline: '27 tiles on the floor',
        cells: tiles,
        frames: [
          {
            hint: '5 × 5 = 25 tiles laid. 2 tiles left over.',
            marks: [
              { r: 0, c: 0, r2: 4, c2: 4, tone: 'green', style: 'fill' },
              { r: 5, c: 0, c2: 1, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'used', value: '25', tone: 'green' },
              { label: 'spare', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'A 6 × 6 square needs 36 tiles. 27 leaves 9 empty spots.',
            marks: [
              { r: 0, c: 0, r2: 4, c2: 4, tone: 'green', style: 'fill' },
              { r: 5, c: 0, c2: 1, tone: 'orange', style: 'fill' },
              { r: 0, c: 5, r2: 5, tone: 'red', style: 'cross' },
              { r: 5, c: 2, c2: 4, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'needs', value: '36', tone: 'red' },
              { label: 'have', value: '27' },
              { label: 'answer', value: '5', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'bounce',
      label: 'When to stop',
      title: 'x = 8: the guess bounces back up',
      tone: 'orange',
      body: [
        'Guessing halfway never drops **below** the true side, so the guesses come down from above and cannot jump past the answer.',
        'With 8 tiles the guesses fall 8, 4, 3, 2. From 2 the next guess is [[red|3]]: it went up, not down. The guess before the bounce, [[green|2]], is the answer (2 × 2 = 4 ≤ 8 < 9).',
      ],
      note: 'Here 8 / 2 = 4 is bigger than the guess, so the halfway step (2 − 4) / 2 = −1 is negative.',
      scene: {
        kind: 'array',
        headline: 'Newton’s guesses for x = 8',
        showIndex: false,
        rows: [
          { label: 'guess', values: [8, '', '', ''] },
          { label: '8 / guess', values: ['', '', '', ''] },
          { label: 'next', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: the first guess is 8.',
            marks: [{ row: 0, from: 0, tone: 'orange', style: 'ring' }],
            board: [{ label: 'guess', value: '8', tone: 'orange' }],
          },
          {
            hint: '8 / 8 = 1. Halfway: 1 + (8 − 1) / 2 = 1 + 3 = 4. Falling.',
            values: [
              [8, '', '', ''],
              [1, '', '', ''],
              [4, '', '', ''],
            ],
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'next', value: '1 + 7 / 2 = 4', tone: 'blue' }],
          },
          {
            hint: 'Guess 4: 8 / 4 = 2. Halfway: 2 + (4 − 2) / 2 = 3. Falling.',
            values: [
              [8, 4, '', ''],
              [1, 2, '', ''],
              [4, 3, '', ''],
            ],
            marks: [
              { row: 0, from: 1, tone: 'orange', style: 'ring' },
              { row: 2, from: 1, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'next', value: '2 + 2 / 2 = 3', tone: 'blue' }],
          },
          {
            hint: 'Guess 3: 8 / 3 = 2. Halfway: 2 + (3 − 2) / 2 = 2 + 0 = 2. Falling.',
            values: [
              [8, 4, 3, ''],
              [1, 2, 2, ''],
              [4, 3, 2, ''],
            ],
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 2, from: 2, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'next', value: '2 + 1 / 2 = 2', tone: 'blue' }],
          },
          {
            hint: 'Guess 2: 8 / 2 = 4. Halfway: 4 + (2 − 4) / 2 = 3. Up from 2, so stop: answer 2.',
            values: [
              [8, 4, 3, 2],
              [1, 2, 2, 4],
              [4, 3, 2, 3],
            ],
            marks: [
              { row: 0, from: 3, tone: 'green', style: 'ring' },
              { row: 2, from: 3, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'next', value: '4 + (−1) = 3', tone: 'red' },
              { label: 'answer', value: '2', tone: 'green' },
            ],
            say: { text: '3 ≥ 2: it bounced → return 2', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many rounds',
      title: 'Big strides near the answer',
      tone: 'purple',
      body: [
        'Far from the answer, a round only about halves the guess. Close to it, each round roughly **doubles** the number of correct digits.',
        'So both methods are O(log x), but on huge numbers Newton needs fewer rounds than halving needs guesses.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Newton rounds vs halving guesses',
        rows: [
          { left: 'x = 27', right: '4 vs 4' },
          { left: 'x = 10,000', right: '10 vs 13' },
          { left: 'x = 1,000,000', right: '13 vs 19' },
          { left: 'x = 10¹⁸', right: '35 vs 59' },
        ],
        mood: 'happy',
        footer: 'Every number here came from running both loops.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        '0 or 1 tiles return at once. Otherwise start with the guess x, and keep taking the halfway guess until it stops getting smaller.',
      ],
      scene: {
        kind: 'code',
        code: 'func squareRoot(x int) int {\n\tif x < 2 {\n\t\treturn x\n\t}\n\tcurrent := x\n\tfor {\n\t\tnext := x/current + (current-x/current)/2\n\t\tif next >= current {\n\t\t\treturn current\n\t\t}\n\t\tcurrent = next\n\t}\n}\n',
        notes: [
          {
            match: 'if x < 2',
            note: '0 or 1 tiles: the answer is x',
            tone: 'yellow',
            role: 'guard',
            why: '√0 = 0 and √1 = 1; it also keeps the first guess from dividing by 0.',
          },
          {
            match: 'return x',
            note: 'the root is the number itself',
            tone: 'yellow',
            role: 'result',
            why: 'No guessing needed for 0 or 1 tiles.',
          },
          {
            match: 'current := x',
            note: 'first guess: x tiles wide',
            tone: 'orange',
            role: 'setup',
            why: 'x is never too small a guess, so every new guess falls toward the root.',
          },
          {
            match: 'for {',
            note: 'improve the guess each round',
            tone: 'blue',
            role: 'loop',
            why: 'Newton’s rounds stride fast near the answer: 4 rounds for 27, 35 for 10¹⁸ vs 59 halvings.',
          },
          {
            match: 'next := x/current + (current-x/current)/2',
            note: 'halfway from x / guess up to guess',
            tone: 'purple',
            role: 'update',
            why: 'A too-wide guess makes x / guess too short; halfway between them is closer: 27 → 14 → 7 → 5.',
          },
          {
            match: 'if next >= current',
            note: 'stopped falling: that is the root',
            tone: 'green',
            role: 'compare',
            why: 'At 5, next is 5 again; for x = 8 it bounces up to 3, so the falling guess 2 is the root.',
          },
          {
            match: 'return current',
            note: '5 × 5 fits in 27',
            tone: 'green',
            role: 'result',
            why: '5 × 5 = 25 ≤ 27, but 6 × 6 = 36 is too many tiles.',
          },
          {
            match: 'current = next',
            note: 'still falling: take the new guess',
            tone: 'blue',
            role: 'update',
            why: 'The new guess is smaller but still not below the root, so the next round can improve it.',
          },
        ],
        cost: {
          time: 'halving rounds, then a fast finish → O(log x)',
          space: 'just current and next → O(1)',
        },
      },
    },
  ],
};

export default spec;
