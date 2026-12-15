import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: ribbons = [7, 5, 9], k = 4 → 4 (the reference spec's ribbons).
 * Instrumented trace: maximum = 9, best starts at 0; every length 1..9 is tried:
 *   L 1: 7+5+9 = 21 → best 1    L 2: 3+2+4 = 9 → best 2    L 3: 2+1+3 = 6 → best 3
 *   L 4: 1+1+2 = 4 → best 4     L 5: 1+1+1 = 3             L 6: 1+0+1 = 2
 *   L 7: 1+0+1 = 2              L 8: 0+0+1 = 1             L 9: 0+0+1 = 1
 *   return best = 4 (9 tries, 27 divisions).
 */

const lengths = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const counts = [21, 9, 6, 4, 3, 2, 2, 1, 1];
const sums = [
  '7 + 5 + 9 = 21',
  '3 + 2 + 4 = 9',
  '2 + 1 + 3 = 6',
  '1 + 1 + 2 = 4',
  '1 + 1 + 1 = 3',
  '1 + 0 + 1 = 2',
  '1 + 0 + 1 = 2',
  '0 + 0 + 1 = 1',
  '0 + 0 + 1 = 1',
];

/** The scan after trying length L (1-based): counts so far, best so far. */
function tried(length: number, hint: string, say?: ArrayFrame['say']): ArrayFrame {
  const index = length - 1;
  const best = Math.min(length, 4);
  const marks: NonNullable<ArrayFrame['marks']> = [
    { row: 1, from: 0, to: Math.min(index, 3), tone: 'green', style: 'fill' },
    { row: 0, from: best - 1, tone: 'green', style: 'ring' },
  ];
  if (index >= 4) marks.push({ row: 1, from: 4, to: index, tone: 'red', style: 'fill' });
  return {
    hint,
    values: [lengths, counts.map((count, i) => (i <= index ? count : '?'))],
    fresh: true,
    pointers: [{ at: index, label: 'L', tone: 'orange' }],
    marks,
    board: [
      { label: 'L', value: `${length} cm`, tone: 'orange' },
      { label: 'pieces', value: sums[index] ?? '', tone: index <= 3 ? 'green' : 'red' },
      { label: 'best', value: `${best} cm`, tone: 'green' },
    ],
    ...(say ? { say } : {}),
  };
}

const spec: ScribbleSpec = {
  itemId: 'imp-47-maximum-length-of-ribbon-cut',
  solution: {
    approachId: 'candidate-length-scan',
    label: 'Candidate length scan',
    file: 'variants/candidate-length-scan.go',
  },
  title: 'Ribbon Cut by trying every length',
  kicker: 'Three ribbons, four gifts: try 1 cm, 2 cm, 3 cm … and keep the last that works',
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
        footer: 'This time: just try every length, from 1 cm up to 9 cm.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Halve the lengths, or try them all?',
      tone: 'pink',
      body: [
        'The main way guesses a middle length, counts pieces, and throws away half of the lengths each time.',
        'This way is plainer: try [[green|every]] length from 1 cm up to the longest ribbon, count the pieces each time, and remember the last length that gave enough. Easy to trust, but it repeats a full count for every single length.',
      ],
      note: 'N is the number of ribbons and M is the longest ribbon. Here N = 3 and M = 9.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the longest piece',
        cards: [
          {
            title: 'Halve lengths',
            lines: ['guess the middle length', 'keep the good half', 'the main way'],
            value: 'O(N log M)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Try every length',
            lines: ['L = 1, 2, 3 … 9', 'count pieces each time', 'keep the last that works'],
            value: 'O(N·M)',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the plain scan.',
      },
    },
    {
      id: 'one-try',
      label: 'One try',
      title: 'One try: count the pieces',
      tone: 'orange',
      body: [
        'One try picks a length L. A 9 cm ribbon gives 9 ÷ L pieces, rounded **down**. Do that for every ribbon and add up. At least 4? Then L [[green|works]].',
        'The lengths are tried from short to long. So every time a length works, it is longer than any before it: the scan simply writes it down as the new **best**.',
      ],
      note: 'If no length works at all, best stays 0, which is the answer the problem wants.',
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
            hint: 'Three ribbons: 7, 5 and 9 cm. We need at least 4 pieces.',
            board: [{ label: 'need', value: '4 pieces', tone: 'pink' }],
          },
          {
            hint: 'L = 4: 7 ÷ 4 = 1, 5 ÷ 4 = 1, 9 ÷ 4 = 2. That makes 4 pieces: L = 4 works.',
            values: [
              [7, 5, 9],
              [1, 1, 2],
            ],
            fresh: true,
            marks: [{ row: 1, from: 0, to: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'L', value: '4 cm', tone: 'orange' },
              { label: 'pieces', value: '4 ≥ 4', tone: 'green' },
              { label: 'best', value: '4 cm', tone: 'green' },
            ],
          },
          {
            hint: 'L = 5: 7 ÷ 5 = 1, 5 ÷ 5 = 1, 9 ÷ 5 = 1. Only 3 pieces: best stays 4.',
            values: [
              [7, 5, 9],
              [1, 1, 1],
            ],
            fresh: true,
            marks: [{ row: 1, from: 0, to: 2, tone: 'red', style: 'fill' }],
            board: [
              { label: 'L', value: '5 cm', tone: 'orange' },
              { label: 'pieces', value: '3 < 4', tone: 'red' },
              { label: 'best', value: '4 cm', tone: 'green' },
            ],
            say: { text: 'too few: nothing is written down', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'scan',
      label: 'Try them all',
      title: 'Try every length from 1 to 9 cm',
      tone: 'green',
      body: [
        'The first loop finds the longest ribbon, **9 cm**: a longer piece could not come from any ribbon. Then L walks 1, 2, 3 … 9, and each try fills in one more piece count.',
        '[[green|Green]] counts are enough, [[red|red]] ones are too few. The circled length is the best so far.',
      ],
      note: 'The scan keeps going after 5 cm fails, even though longer pieces can only give fewer.',
      scene: {
        kind: 'array',
        headline: 'Piece lengths 1 to 9 cm, need 4 pieces',
        showIndex: false,
        rows: [
          { label: 'L cm', values: lengths },
          { label: 'pieces', values: ['?', '?', '?', '?', '?', '?', '?', '?', '?'] },
        ],
        frames: [
          {
            hint: 'Start: best = 0. The longest ribbon is 9 cm, so try L = 1 up to 9.',
            board: [
              { label: 'longest', value: '9 cm', tone: 'purple' },
              { label: 'best', value: '0', tone: 'green' },
            ],
          },
          tried(1, 'L = 1: 7 + 5 + 9 = 21 pieces. Enough! best = 1.'),
          tried(2, 'L = 2: 3 + 2 + 4 = 9 pieces. Enough! best = 2.'),
          tried(3, 'L = 3: 2 + 1 + 3 = 6 pieces. Enough! best = 3.'),
          tried(4, 'L = 4: 1 + 1 + 2 = 4 pieces. Just enough! best = 4.'),
          tried(5, 'L = 5: 1 + 1 + 1 = 3 pieces. Too few, so best stays 4.'),
          tried(6, 'L = 6: 1 + 0 + 1 = 2. Too few: the 5 cm ribbon gives nothing now.'),
          tried(7, 'L = 7: 1 + 0 + 1 = 2. Still too few.'),
          tried(8, 'L = 8: 0 + 0 + 1 = 1. Too few.'),
          tried(9, 'L = 9: 0 + 0 + 1 = 1. Too few. The loop ends with best = 4.', {
            text: 'all 9 lengths tried, even after 5 cm failed',
            tone: 'purple',
          }),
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
        'The answer is [[green|4]]. The scan made 9 tries; the halving search in the main way needs only 4.',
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
      id: 'cost',
      label: 'How many tries',
      title: 'Fine for short ribbons, slow for long',
      tone: 'purple',
      body: [
        'Each try divides every ribbon once, so the scan costs M tries × N ribbons. Here that is 9 × 3 = **27** divisions.',
        'Ribbons can be a **billion** cm long. Then the scan makes a billion tries, while halving the lengths needs about 30.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Most tries: every length vs halving',
        rows: [
          { left: 'longest 9', right: '9 vs 4 tries' },
          { left: 'longest 1,000', right: '1,000 vs 10 tries' },
          { left: 'longest 10⁹', right: 'a billion vs 30' },
        ],
        mood: 'worried',
        footer: 'Every try still counts pieces from all N ribbons.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The first loop finds the longest ribbon. The second loop is the scan: count pieces for each length, and when there are enough, write that length into best.',
      ],
      note: 'No early stop: the loop always runs to maximum.',
      scene: {
        kind: 'code',
        code: 'func cutRibbons(ribbons []int, k int) int {\n\tmaximum := 0\n\tfor _, ribbon := range ribbons {\n\t\tif ribbon > maximum {\n\t\t\tmaximum = ribbon\n\t\t}\n\t}\n\tbest := 0\n\tfor length := 1; length <= maximum; length++ {\n\t\tpieces := 0\n\t\tfor _, ribbon := range ribbons {\n\t\t\tpieces += ribbon / length\n\t\t}\n\t\tif pieces >= k {\n\t\t\tbest = length\n\t\t}\n\t}\n\treturn best\n}',
        notes: [
          {
            match: 'maximum := 0',
            note: 'find the longest ribbon, M',
            tone: 'blue',
            role: 'setup',
            why: 'No piece can be longer than the longest ribbon, so M is the last length worth trying.',
          },
          {
            match: 'for _, ribbon := range ribbons {',
            note: 'look at each ribbon',
            tone: 'blue',
            role: 'loop',
            why: 'One pass finds M = 9.',
          },
          {
            match: 'if ribbon > maximum {',
            note: 'longer than M so far?',
            tone: 'blue',
            role: 'compare',
            why: 'Only a longer ribbon can raise the limit.',
          },
          {
            match: 'maximum = ribbon',
            note: 'a longer ribbon: new M',
            tone: 'blue',
            role: 'update',
            why: '7, then 9 — M ends at 9.',
          },
          {
            match: 'best := 0',
            note: 'no length works yet → 0',
            tone: 'green',
            role: 'setup',
            why: 'If not even 1 cm gives k pieces, the answer stays 0.',
          },
          {
            match: 'for length := 1; length <= maximum',
            note: 'try every length, 1 cm to M',
            tone: 'orange',
            role: 'loop',
            why: 'This method tests all M lengths instead of halving: 9 tries here, O(n·M) in all — slow for long ribbons.',
          },
          {
            match: 'pieces := 0',
            note: 'count pieces for this length',
            tone: 'orange',
            role: 'setup',
            why: 'Each length is checked from scratch.',
          },
          {
            match: 'for _, ribbon := range ribbons {',
            note: 'cut each ribbon',
            tone: 'orange',
            role: 'loop',
            why: 'Every ribbon gives its own whole pieces.',
          },
          {
            match: 'pieces += ribbon / length',
            note: 'pieces from one ribbon, rounded down',
            tone: 'orange',
            role: 'update',
            why: 'Integer division drops the leftover: 7 / 4 = 1, so L 4 gives 1 + 1 + 2 = 4.',
          },
          {
            match: 'if pieces >= k',
            note: 'enough pieces for every gift?',
            tone: 'green',
            role: 'compare',
            why: 'k pieces or more means this length works; extra pieces do no harm.',
          },
          {
            match: 'best = length',
            note: 'yes: the longest that works so far',
            tone: 'green',
            role: 'update',
            why: 'Lengths grow, so the last one that works is the longest: 4.',
          },
          {
            match: 'return best',
            note: 'the last length that worked',
            tone: 'green',
            role: 'result',
            why: 'Lengths 5 to 9 give too few pieces, so 4 stands.',
          },
        ],
        cost: {
          time: 'M lengths × N ribbons each → O(N·M)',
          space: 'a few counters → O(1)',
        },
      },
    },
  ],
};

export default spec;
