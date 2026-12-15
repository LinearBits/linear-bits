import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: ribbons = [7, 5, 9], k = 4 → 4.
 * Pieces for every length L = 1..9: 21, 9, 6, 4, 3, 2, 2, 1, 1.
 * Trace from the catalog solution (instrumented):
 *   low 1 high 9 (longest ribbon), res 0.
 *   mid 5: pieces 1+1+1 = 3 < 4 → high = 4.
 *   mid 2: pieces 3+2+4 = 9 ≥ 4 → res = 2, low = 3.
 *   mid 3: pieces 2+1+3 = 6 ≥ 4 → res = 3, low = 4.
 *   mid 4: pieces 1+1+2 = 4 ≥ 4 → res = 4, low = 5.
 *   low 5 > high 4 → return 4.
 */

const lengths = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const counts = [21, 9, 6, 4, 3, 2, 2, 1, 1];

const spec: ScribbleSpec = {
  itemId: 'imp-47-maximum-length-of-ribbon-cut',
  title: 'How Ribbon Cut works',
  kicker: 'Three ribbons, four gifts, and the longest bow that still ties them all',
  steps: [
    {
      id: 'story',
      label: 'Four gifts',
      title: 'Four gifts, three ribbons',
      tone: 'teal',
      body: [
        'You have three ribbons, **7**, **5** and **9** cm long, and **4** gifts to tie. Every gift must get a piece of the [[pink|same length]], a whole number of cm.',
        'Pieces can come from any ribbon. Leftover bits are thrown away. What is the **longest** piece length that still gives at least 4 pieces? If even 1 cm is not enough, the answer is 0.',
      ],
      note: 'You cannot glue two short bits together: each piece is cut from one ribbon.',
      scene: {
        kind: 'story',
        headline: 'Cut equal pieces, at least 4 of them',
        props: [
          {
            icon: 'scroll',
            label: 'Three ribbons',
            sub: '7, 5, 9 cm',
            tone: 'orange',
            badge: '21cm',
          },
          { icon: 'gift', label: 'Four gifts', sub: 'one piece each', tone: 'pink', badge: '4' },
          { icon: 'trophy', label: 'Longest piece', sub: 'as long as can be', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cut to L', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Longer pieces look nicer, but you get fewer of them.',
      },
    },
    {
      id: 'count-one',
      label: 'Try one length',
      title: 'How many pieces does one length give?',
      tone: 'orange',
      body: [
        'Pick a length L. A 7 cm ribbon gives 7 ÷ L pieces, rounded **down**. Do that for every ribbon and add up.',
        'At L = 5 each ribbon gives just one piece: **3** pieces, one short. At L = 4 the 9 cm ribbon gives two: **4** pieces. Enough!',
      ],
      scene: {
        kind: 'array',
        headline: 'Pieces from each ribbon',
        showIndex: false,
        rows: [
          { label: 'ribbon cm', values: [7, 5, 9] },
          { label: 'pieces', values: ['?', '?', '?'] },
        ],
        frames: [
          {
            hint: 'Three ribbons: 7, 5 and 9 cm.',
          },
          {
            hint: 'L = 5: 7 ÷ 5 = 1, 5 ÷ 5 = 1, 9 ÷ 5 = 1. Only 3 pieces. Too few.',
            values: [
              [7, 5, 9],
              [1, 1, 1],
            ],
            fresh: true,
            marks: [{ row: 1, from: 0, to: 2, tone: 'red', style: 'fill' }],
            board: [
              { label: 'L', value: '5 cm', tone: 'orange' },
              { label: 'pieces', value: '3 < 4', tone: 'red' },
            ],
          },
          {
            hint: 'L = 4: 7 ÷ 4 = 1, 5 ÷ 4 = 1, 9 ÷ 4 = 2. That makes 4 pieces. Enough!',
            values: [
              [7, 5, 9],
              [1, 1, 2],
            ],
            marks: [{ row: 1, from: 0, to: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'L', value: '4 cm', tone: 'orange' },
              { label: 'pieces', value: '4 ≥ 4', tone: 'green' },
            ],
            say: { text: 'leftovers 3, 1 and 1 cm are thrown away', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Try every length?',
      title: 'Count down, or guess in the middle?',
      tone: 'pink',
      body: [
        'One way: try 9 cm, then 8, then 7 … and stop at the first length that gives 4 pieces. Here that is 6 tries.',
        'But ribbons can be a **billion** cm long. Counting down could take a billion tries. Guessing in the [[green|middle]] and throwing away half the lengths each time needs about 30.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Most tries: count down vs halve',
        rows: [
          { left: 'longest 9', right: '9 vs 4 tries' },
          { left: 'longest 1,000', right: '1,000 vs 10 tries' },
          { left: 'longest 10⁹', right: 'a billion vs 30' },
        ],
        mood: 'worried',
        footer: 'Each try still counts pieces from every ribbon.',
      },
    },
    {
      id: 'key-idea',
      label: 'Longer → fewer',
      title: 'Longer pieces never give more',
      tone: 'purple',
      body: [
        'Make the pieces longer and every ribbon gives the same number or fewer. So the piece count only [[purple|shrinks]] as L grows.',
        'That splits the lengths cleanly: [[green|enough]] on the left, then [[red|too few]] all the way right. We want the **last** green one.',
      ],
      note: 'This table is just to see the pattern. The code never builds it.',
      scene: {
        kind: 'array',
        headline: 'Pieces for every length L',
        showIndex: false,
        rows: [
          { label: 'L cm', values: lengths },
          { label: 'pieces', values: counts },
        ],
        frames: [
          {
            hint: 'Pieces for L = 1 to 9: 21, 9, 6, 4, 3, 2, 2, 1, 1. Always falling.',
            hops: [{ row: 1, from: 0, to: 8, tone: 'purple', label: 'shrinks' }],
          },
          {
            hint: 'L = 1 to 4 give at least 4 pieces. From L = 5 on, too few.',
            marks: [
              { row: 1, from: 0, to: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 4, to: 8, tone: 'red', style: 'fill' },
              { row: 0, from: 3, tone: 'green', style: 'ring' },
            ],
            say: { text: 'yes, yes, yes, yes, then no … find the last yes', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'search',
      label: 'Halve the lengths',
      title: 'Guess a middle length, keep the good half',
      tone: 'green',
      body: [
        '[[blue|low]] starts at 1 cm, [[purple|high]] at the longest ribbon, 9 cm. Guess [[orange|mid]] halfway and count pieces.',
        'Enough? Write mid down as the best so far (**res**) and try longer: low = mid + 1. Too few? Try shorter: high = mid − 1. Stop when low passes high.',
      ],
      note: 'A piece longer than the longest ribbon gives 0 pieces, so 9 cm is the highest worth trying.',
      scene: {
        kind: 'array',
        headline: 'Piece lengths 1 to 9 cm, need 4 pieces',
        showIndex: false,
        rows: [
          { label: 'L cm', values: lengths },
          { label: 'of 7, 5, 9', values: ['?', '?', '?'] },
        ],
        frames: [
          {
            hint: 'low = 1, high = 9. No good length found yet, so res = 0.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 8, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 8, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'res', value: '0' }],
          },
          {
            hint: 'mid = 5: pieces 1 + 1 + 1 = 3. Too few! Try shorter: high = 4.',
            values: [lengths, [1, 1, 1]],
            fresh: true,
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 3, label: 'high', tone: 'purple' },
              { at: 4, label: 'mid', tone: 'orange' },
            ],
            marks: [
              { from: 4, to: 8, tone: 'faint', style: 'cross' },
              { from: 0, to: 3, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, to: 2, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'mid', value: '5 cm', tone: 'orange' },
              { label: 'pieces', value: '3 < 4', tone: 'red' },
              { label: 'res', value: '0' },
            ],
          },
          {
            hint: 'mid = 2: pieces 3 + 2 + 4 = 9. Enough! res = 2, try longer: low = 3.',
            values: [lengths, [3, 2, 4]],
            pointers: [
              { at: 1, label: 'mid', tone: 'orange' },
              { at: 2, label: 'low', tone: 'blue' },
              { at: 3, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 4, to: 8, tone: 'faint', style: 'cross' },
              { from: 2, to: 3, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'mid', value: '2 cm', tone: 'orange' },
              { label: 'pieces', value: '9 ≥ 4', tone: 'green' },
              { label: 'res', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'mid = 3: pieces 2 + 1 + 3 = 6. Enough! res = 3, try longer: low = 4.',
            values: [lengths, [2, 1, 3]],
            pointers: [
              { at: 2, label: 'mid', tone: 'orange' },
              { at: 3, label: 'low', tone: 'blue' },
              { at: 3, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 4, to: 8, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'mid', value: '3 cm', tone: 'orange' },
              { label: 'pieces', value: '6 ≥ 4', tone: 'green' },
              { label: 'res', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'mid = 4: pieces 1 + 1 + 2 = 4. Just enough! res = 4, try longer: low = 5.',
            values: [lengths, [1, 1, 2]],
            pointers: [
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 3, label: 'high', tone: 'purple' },
              { at: 4, label: 'low', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 4, to: 8, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'mid', value: '4 cm', tone: 'orange' },
              { label: 'pieces', value: '4 ≥ 4', tone: 'green' },
              { label: 'res', value: '4', tone: 'green' },
            ],
          },
          {
            hint: 'low = 5 is past high = 4. No lengths left to try. The answer is res = 4.',
            pointers: [
              { at: 3, label: 'high', tone: 'purple' },
              { at: 4, label: 'low', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 4, to: 8, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'tries', value: '4' },
              { label: 'answer', value: '4 cm', tone: 'green' },
            ],
            say: { text: '5 cm already failed, so 4 cm is the longest', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Cut 4 cm pieces',
      tone: 'pink',
      body: [
        'With 4 cm pieces: the 7 cm ribbon gives one, the 5 cm ribbon gives one, and the 9 cm ribbon gives two. That is exactly **4** pieces, one per gift.',
        'The answer is [[green|4]], found in 4 tries instead of 6.',
      ],
      scene: {
        kind: 'array',
        headline: 'Each ribbon cut into 4 cm pieces',
        showIndex: false,
        rows: [
          { label: 'ribbon cm', values: [7, 5, 9] },
          { label: 'pieces', values: [1, 1, 2] },
          { label: 'left over', values: [3, 1, 1] },
        ],
        frames: [
          {
            hint: '1 + 1 + 2 = 4 pieces of 4 cm. Bits of 3, 1 and 1 cm are left over.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 2, from: 0, to: 2, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'pieces', value: '4', tone: 'green' },
              { label: 'answer', value: '4 cm', tone: 'green' },
            ],
            say: { text: 'four gifts, four equal bows ✓', tone: 'green' },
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
        'The first loop finds the longest ribbon for high. Then it is the halving search: count pieces for mid, and move low or high. res remembers the last length that worked.',
      ],
      note: 'If even 1 cm gives too few pieces, res stays 0.',
      scene: {
        kind: 'code',
        code: 'func cutRibbons(ribbons []int, k int) int {\n\tlow, high := 1, 0\n\tfor _, r := range ribbons {\n\t\tif r > high {\n\t\t\thigh = r\n\t\t}\n\t}\n\tres := 0\n\tfor low <= high {\n\t\tmid := low + (high-low)/2\n\t\tcnt := 0\n\t\tfor _, r := range ribbons {\n\t\t\tcnt += r / mid\n\t\t}\n\t\tif cnt >= k {\n\t\t\tres = mid\n\t\t\tlow = mid + 1\n\t\t} else {\n\t\t\thigh = mid - 1\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'low, high := 1, 0',
            note: 'lengths from 1 cm up to …',
            tone: 'blue',
            role: 'setup',
            why: 'A piece must be at least 1 cm; high is found next.',
          },
          {
            match: 'for _, r := range ribbons',
            note: 'look at every ribbon',
            tone: 'purple',
            role: 'loop',
            why: 'No piece can be longer than the longest ribbon.',
          },
          {
            match: 'if r > high',
            note: 'longer than the longest so far?',
            tone: 'purple',
            role: 'compare',
            why: 'Finds the 9 cm ribbon.',
          },
          {
            match: 'high = r',
            note: '… the longest ribbon',
            tone: 'purple',
            role: 'update',
            why: 'So high = 9: no need to try longer pieces.',
          },
          {
            match: 'res := 0',
            note: 'best length so far: none yet',
            tone: 'teal',
            role: 'setup',
            why: 'If even 1 cm gives too few pieces, the answer stays 0.',
          },
          {
            match: 'for low <= high',
            note: 'while lengths are left to try',
            tone: 'purple',
            role: 'loop',
            why: 'The piece count only shrinks as L grows, so halving finds the last "enough".',
          },
          {
            match: 'mid := low + (high-low)/2',
            note: 'guess the middle length',
            tone: 'orange',
            role: 'setup',
            why: 'First guess 5 cm, then 2, 3, 4.',
          },
          {
            match: 'cnt := 0',
            note: 'pieces at this length',
            tone: 'orange',
            role: 'setup',
            why: 'Added up over all three ribbons.',
          },
          {
            match: 'for _, r := range ribbons',
            note: 'cut every ribbon',
            tone: 'orange',
            role: 'loop',
            why: 'Pieces can come from any ribbon.',
          },
          {
            match: 'cnt += r / mid',
            note: 'pieces from one ribbon, rounded down',
            tone: 'orange',
            role: 'update',
            why: 'Leftover bits are thrown away: at 4 cm, 7 → 1, 5 → 1, 9 → 2.',
          },
          {
            match: 'if cnt >= k',
            note: 'enough for 4 gifts?',
            tone: 'green',
            role: 'compare',
            why: '5 cm gives only 3 pieces; 4 cm gives exactly 4.',
          },
          {
            match: 'res = mid',
            note: 'enough pieces: remember mid',
            tone: 'green',
            role: 'update',
            why: 'It works, but a longer length might too: res goes 2, 3, 4.',
          },
          {
            match: 'low = mid + 1',
            note: '… and try longer',
            tone: 'green',
            role: 'move',
            why: 'Lengths up to mid are all fine, so look above it.',
          },
          {
            match: 'high = mid - 1',
            note: 'too few: try shorter',
            tone: 'red',
            role: 'move',
            why: 'Longer pieces only give fewer, so 5 cm and up are all out.',
          },
          {
            match: 'return res',
            note: 'longest length that works: 4',
            tone: 'pink',
            role: 'result',
            why: 'The last length that gave enough pieces before low passed high.',
          },
        ],
        cost: {
          time: 'log(max length) guesses × n ribbons → O(n log max)',
          space: 'a few counters → O(1)',
        },
      },
    },
  ],
};

export default spec;
