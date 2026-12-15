import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: x = 27 → 5 (5 × 5 = 25 ≤ 27, 6 × 6 = 36 > 27).
 * Trace from the catalog solution (instrumented):
 *   start lo 1, hi 27/2 = 13, ans 1
 *   lo 1 hi 13 mid 7: 27/7 = 3, 7 ≤ 3 no  → hi 6
 *   lo 1 hi 6  mid 3: 27/3 = 9, 3 ≤ 9 yes → ans 3, lo 4
 *   lo 4 hi 6  mid 5: 27/5 = 5, 5 ≤ 5 yes → ans 5, lo 6
 *   lo 6 hi 6  mid 6: 27/6 = 4, 6 ≤ 4 no  → hi 5; lo 6 > hi 5 stops → 5.
 * Edge cases run: x = 0 → 0, x = 1 → 1 (x < 2 returns x), x = 4 → 2, x = 8 → 2.
 * Tries: counting up 1, 2, 3 … needs 6 checks for 27, 1,001 for 1,000,000;
 * halving needs 4 for 27, 19 for 1,000,000 (both counted by running the loops).
 */

const shelf = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const blank = ['', '', '', '', '', ''];
const tiles = [blank, blank, blank, blank, blank, blank];

const spec: ScribbleSpec = {
  itemId: 'prep-math-square-root',
  title: 'How Square Root works',
  kicker: '27 floor tiles, the biggest square they can make, and a guess that halves',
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
        footer: 'Leftover tiles are fine. Running short is not.',
      },
    },
    {
      id: 'two-ways',
      label: 'Count up?',
      title: 'Try 1, 2, 3 … or guess in the middle?',
      tone: 'pink',
      body: [
        'The easy way: try r = 1, 2, 3 … until r × r is too big. For 27 that is **6** tries (6 × 6 = 36 is the first miss).',
        'The clever way: guess a middle r. If it is too big, every bigger r is too big as well, so half the guesses vanish at once. For 27 that is [[green|4]] tries.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to find r for 27',
        cards: [
          {
            title: 'Count up',
            lines: ['1? 2? 3? 4? 5? 6 no!', 'one r at a time'],
            value: '6 tries',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Guess the middle',
            lines: ['7 no, 3 yes, 5 yes, 6 no', 'half gone per guess'],
            value: '4 tries',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'growth',
      label: 'Big numbers',
      title: 'Counting up crawls, halving flies',
      tone: 'orange',
      body: [
        'Counting up needs about √x tries. Halving needs only about as many tries as you can halve x/2 down to 1.',
        'For a million tiles that is **1,001** tries against [[green|19]].',
      ],
      scene: {
        kind: 'growth',
        headline: 'Tries: count up vs halve',
        rows: [
          { left: 'x = 27', right: '6 vs 4 tries' },
          { left: 'x = 10,000', right: '101 vs 13 tries' },
          { left: 'x = 1,000,000', right: '1,001 vs 19 tries' },
        ],
        mood: 'happy',
        footer: 'Every number here came from running both loops.',
      },
    },
    {
      id: 'key-idea',
      label: 'Yes, yes … no, no',
      title: 'All the yeses come first',
      tone: 'purple',
      body: [
        'Line up every r and ask "does r × r fit in 27?". The answers go [[green|yes, yes, yes, yes, yes]], then [[red|no]] forever. We want the **last yes**.',
        'The code asks the same thing a safer way: is **r ≤ 27 / r**? (whole-number division). It never builds a giant r × r that might not fit in an int.',
      ],
      note: 'Only r up to 8 is drawn here. The answers stay "no" all the way to 13.',
      scene: {
        kind: 'array',
        headline: 'Does a square r wide fit?',
        showIndex: false,
        rows: [
          { label: 'r', values: [1, 2, 3, 4, 5, 6, 7, 8] },
          { label: 'r × r', values: [1, 4, 9, 16, 25, 36, 49, 64] },
          { label: '27 / r', values: [27, 13, 9, 6, 5, 4, 3, 3] },
        ],
        frames: [
          {
            hint: 'Each r, the tiles its square needs, and 27 / r rounded down.',
          },
          {
            hint: 'r × r ≤ 27 for r = 1 to 5. From 6 on, the square needs too many tiles.',
            marks: [
              { row: 1, from: 0, to: 4, tone: 'green', style: 'fill' },
              { row: 1, from: 5, to: 7, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'last yes', value: 'r = 5', tone: 'green' }],
          },
          {
            hint: 'Same split with r ≤ 27 / r: 5 ≤ 5 yes, 6 ≤ 4 no.',
            marks: [
              { row: 2, from: 0, to: 4, tone: 'green', style: 'fill' },
              { row: 2, from: 5, to: 7, tone: 'red', style: 'cross' },
              { row: 0, from: 4, tone: 'green', style: 'ring' },
            ],
            say: { text: 'yes, yes, yes … no, no: find the edge', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Halve the guesses',
      title: 'Squeeze lo and hi around the edge',
      tone: 'blue',
      body: [
        'r can be from [[blue|lo]] = 1 to [[purple|hi]] = 27 / 2 = 13. Guess [[orange|mid]], halfway between.',
        'A yes means mid fits: write it down as **ans** and look higher (lo = mid + 1). A no means too big: look lower (hi = mid − 1).',
      ],
      note: 'mid = lo + (hi − lo) / 2 rounds down: 1 + 12 / 2 = 7.',
      scene: {
        kind: 'array',
        headline: 'Every r from 1 to 13',
        showIndex: false,
        rows: [{ label: 'r', values: shelf }],
        frames: [
          {
            hint: 'Start: lo = 1, hi = 27 / 2 = 13, ans = 1 for now.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 12, label: 'hi', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 12, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'lo', value: '1', tone: 'blue' },
              { label: 'hi', value: '13', tone: 'purple' },
              { label: 'ans', value: '1' },
            ],
          },
          {
            hint: 'mid = 7. Is 7 ≤ 27 / 7 = 3? No, too big. hi = 6.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 6, label: 'mid', tone: 'orange' },
              { at: 5, label: 'hi', tone: 'purple' },
            ],
            marks: [
              { from: 6, tone: 'orange', style: 'ring' },
              { from: 0, to: 5, tone: 'blue', style: 'bracket' },
              { from: 6, to: 12, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'mid', value: '7', tone: 'orange' },
              { label: 'test', value: '7 ≤ 3? no', tone: 'red' },
              { label: 'ans', value: '1' },
            ],
          },
          {
            hint: 'mid = 3. Is 3 ≤ 27 / 3 = 9? Yes, it fits. ans = 3, lo = 4.',
            pointers: [
              { at: 2, label: 'mid', tone: 'orange' },
              { at: 3, label: 'lo', tone: 'blue' },
              { at: 5, label: 'hi', tone: 'purple' },
            ],
            marks: [
              { from: 2, tone: 'green', style: 'ring' },
              { from: 3, to: 5, tone: 'blue', style: 'bracket' },
              { from: 6, to: 12, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'mid', value: '3', tone: 'orange' },
              { label: 'test', value: '3 ≤ 9? yes', tone: 'green' },
              { label: 'ans', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'mid = 5. Is 5 ≤ 27 / 5 = 5? Yes. ans = 5, lo = 6.',
            pointers: [
              { at: 4, label: 'mid', tone: 'orange' },
              { at: 5, label: 'lo', tone: 'blue' },
              { at: 5, label: 'hi', tone: 'purple' },
            ],
            marks: [
              { from: 4, tone: 'green', style: 'ring' },
              { from: 5, tone: 'blue', style: 'bracket' },
              { from: 6, to: 12, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'mid', value: '5', tone: 'orange' },
              { label: 'test', value: '5 ≤ 5? yes', tone: 'green' },
              { label: 'ans', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'mid = 6. Is 6 ≤ 27 / 6 = 4? No. hi = 5.',
            pointers: [
              { at: 5, label: 'mid', tone: 'orange' },
              { at: 5, label: 'lo', tone: 'blue' },
              { at: 4, label: 'hi', tone: 'purple' },
            ],
            marks: [
              { from: 4, tone: 'green', style: 'ring' },
              { from: 5, to: 12, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'mid', value: '6', tone: 'orange' },
              { label: 'test', value: '6 ≤ 4? no', tone: 'red' },
              { label: 'ans', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'lo = 6 is past hi = 5: nothing left to guess. ans = 5.',
            pointers: [
              { at: 5, label: 'lo', tone: 'blue' },
              { at: 4, label: 'hi', tone: 'purple' },
            ],
            marks: [
              { from: 4, tone: 'green', style: 'done' },
              { from: 5, to: 12, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'ans', value: '5', tone: 'green' }],
            say: { text: 'four guesses, out of thirteen choices', tone: 'green' },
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
      id: 'edges',
      label: 'Tiny boxes',
      title: 'Zero tiles, one tile',
      tone: 'yellow',
      body: [
        'With 0 or 1 tiles the square is just that: x < 2 returns **x** straight away.',
        'From 2 up, the answer is never more than x / 2, so that is where hi starts. For x = 4: lo = 1, hi = 2, and the answer is [[green|2]].',
      ],
      scene: {
        kind: 'cards',
        headline: 'Small boxes of tiles',
        cards: [
          {
            title: 'x = 0',
            lines: ['no tiles', 'x < 2: return x'],
            value: '0',
            tone: 'yellow',
            icon: 'box',
          },
          {
            title: 'x = 1',
            lines: ['one tile, 1 × 1', 'x < 2: return x'],
            value: '1',
            tone: 'orange',
            icon: 'box',
          },
          {
            title: 'x = 4',
            lines: ['hi = 4 / 2 = 2', 'mid 1 yes, 2 yes'],
            value: '2',
            tone: 'green',
            icon: 'puzzle',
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
        'Small boxes return at once. Otherwise squeeze lo and hi, remembering the last r that fit.',
      ],
      scene: {
        kind: 'code',
        code: 'func squareRoot(x int) int {\n\tif x < 2 {\n\t\treturn x\n\t}\n\tlo, hi := 1, x/2\n\tans := 1\n\tfor lo <= hi {\n\t\tmid := lo + (hi-lo)/2\n\t\tif mid <= x/mid {\n\t\t\tans = mid\n\t\t\tlo = mid + 1\n\t\t} else {\n\t\t\thi = mid - 1\n\t\t}\n\t}\n\treturn ans\n}\n',
        notes: [
          {
            match: 'if x < 2',
            note: '0 or 1 tiles: the answer is x',
            tone: 'yellow',
            role: 'guard',
            why: 'For 0 or 1 the square is just x, and x/2 below would make an empty search range.',
          },
          {
            match: 'return x',
            note: 'a 0 or 1 square',
            tone: 'yellow',
            role: 'result',
            why: '0 × 0 = 0 and 1 × 1 = 1, so x is its own answer.',
          },
          {
            match: 'lo, hi := 1, x/2',
            note: 'r is somewhere in 1 … 13',
            tone: 'blue',
            role: 'setup',
            why: 'From 2 up the root is never more than x / 2, so the search starts at 1 … 13 for 27.',
          },
          {
            match: 'ans := 1',
            note: 'a 1-wide square always fits',
            tone: 'green',
            role: 'setup',
            why: 'ans holds the last r that fit; 1 always fits once x is at least 2.',
          },
          {
            match: 'for lo <= hi',
            note: 'guesses left to try',
            tone: 'blue',
            role: 'loop',
            why: 'Each guess halves the range, so 27 needs only 4 guesses.',
          },
          {
            match: 'mid := lo + (hi-lo)/2',
            note: 'guess the middle r',
            tone: 'orange',
            role: 'setup',
            why: 'Halfway between lo and hi throws away half the choices with one test: 7, then 3, 5, 6.',
          },
          {
            match: 'if mid <= x/mid',
            note: 'does a mid-wide square fit?',
            tone: 'purple',
            role: 'compare',
            why: 'Same as mid × mid ≤ x, but it never builds a giant product that could overflow.',
          },
          {
            match: 'ans = mid',
            note: 'yes: best so far, look higher',
            tone: 'green',
            role: 'update',
            why: 'All yeses come before the noes, so the latest yes (3, then 5) is the best so far.',
          },
          {
            match: 'lo = mid + 1',
            note: 'look at wider squares',
            tone: 'green',
            role: 'move',
            why: 'Any r up to mid fits too, so only wider squares are still worth trying.',
          },
          {
            match: 'hi = mid - 1',
            note: 'no: too big, look lower',
            tone: 'red',
            role: 'move',
            why: '7 × 7 = 49 is too many tiles, so every r from 7 up is too big as well.',
          },
          {
            match: 'return ans',
            note: '5',
            tone: 'green',
            role: 'result',
            why: 'A 5 × 5 square uses 25 tiles; 6 × 6 would need 36, so the answer is [[green|5]].',
          },
        ],
        cost: {
          time: 'halve the range each guess → O(log x)',
          space: 'just lo, hi, mid, ans → O(1)',
        },
      },
    },
  ],
};

export default spec;
