import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 3 → 101, 111, 181, 808, 818, 888, 609, 619, 689, 906, 916, 986 (12).
 * Trace from the catalog solution (one shared path, written in place):
 *   low 0, high 2: pair 00 skipped (rim); 11 → path 1 _ 1
 *     low = high = 1: middle 0, 1, 8 → save 101, 111, 181 (path left as 1 8 1)
 *   88 → 8 8 8 → save 808, 818, 888;  69 → 6 8 9 → 609, 619, 689;
 *   96 → 9 8 6 → 906, 916, 986.   (n = 4 gives 20, inner 00 allowed: 1001.)
 * Brute check: of the 900 three-digit numbers, exactly these 12 survive a turn.
 */

const blank12 = ['', '', '', '', '', '', '', '', '', '', '', ''];
const all12 = ['101', '111', '181', '808', '818', '888', '609', '619', '689', '906', '916', '986'];
const savedUpTo = (k: number) => all12.map((s, i) => (i < k ? s : ''));

type Pointers = NonNullable<ArrayFrame['pointers']>;
const rim: Pointers = [
  { row: 0, at: 0, label: 'low', tone: 'blue' },
  { row: 0, at: 2, label: 'high', tone: 'orange' },
];
const middle: Pointers = [{ row: 0, at: 1, label: 'low=hi', tone: 'purple' }];

const spec: ScribbleSpec = {
  itemId: 'imp-33-strobogrammatic-number-ii',
  title: 'How Strobogrammatic II works',
  kicker: 'Number cards that read the same when you turn them upside down',
  steps: [
    {
      id: 'story',
      label: 'The upside-down card',
      title: 'Numbers that survive a turn',
      tone: 'teal',
      body: [
        'Write **619** on a card and turn it upside down. The 6 becomes a 9, the 9 becomes a 6, the 1 stays a 1. It still says **619**!',
        'Find **every** 3-digit number that reads the same after the turn. A real 3-digit number can’t start with 0.',
      ],
      note: 'Such numbers are called strobogrammatic. The puzzle gives the length n; here n = 3.',
      scene: {
        kind: 'story',
        headline: 'Which numbers look the same upside down?',
        props: [
          { icon: 'cards', label: 'Card: 619', sub: 'right way up', tone: 'blue' },
          { icon: 'roller', label: 'Turn it 180°', sub: 'flip and reverse', tone: 'purple' },
          { icon: 'cards', label: 'Still 619', sub: 'a keeper!', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'n = 3 digits, and the first digit is never 0.',
      },
    },
    {
      id: 'flip-table',
      label: 'Which digits flip?',
      title: 'Only five digits survive a turn',
      tone: 'blue',
      body: [
        'Turn each digit upside down. 0, 1 and 8 stay the [[green|same]]. 6 and 9 [[purple|swap]]. 2, 3, 4, 5 and 7 turn into scribbles, so they can never be used.',
        'A turn also **reverses** the order: the first digit ends up last. So the first and last digits must be partners.',
      ],
      note: 'The partner pairs are 00, 11, 88, 69 and 96.',
      scene: {
        kind: 'array',
        headline: 'Each digit, turned upside down',
        rows: [
          { label: 'digit', values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], showIndex: false },
          {
            label: 'turned',
            values: [0, 1, '✗', '✗', '✗', '✗', 9, '✗', 8, 6],
            showIndex: false,
          },
        ],
        frames: [
          {
            hint: 'Turn every digit 180°. Five of them become scribbles.',
            marks: [
              { row: 1, from: 2, to: 5, tone: 'red', style: 'cross' },
              { row: 1, from: 7, tone: 'red', style: 'cross' },
            ],
          },
          {
            hint: '0, 1, 8 turn into themselves. These may sit in the very middle.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 0, from: 8, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 8, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'self-flip', value: '0, 1, 8', tone: 'green' }],
          },
          {
            hint: '6 and 9 trade places. They work only as a pair: 6…9 or 9…6.',
            marks: [
              { row: 0, from: 6, tone: 'purple', style: 'ring' },
              { row: 0, from: 9, tone: 'purple', style: 'ring' },
            ],
            links: [
              { from: [0, 6], to: [1, 6], tone: 'purple', label: '6 → 9' },
              { from: [0, 9], to: [1, 9], tone: 'purple', label: '9 → 6' },
            ],
            board: [
              { label: 'self-flip', value: '0, 1, 8', tone: 'green' },
              { label: 'swap pair', value: '6 ↔ 9', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'brute',
      label: 'Check or build?',
      title: 'Don’t test 900 numbers — build 12',
      tone: 'pink',
      body: [
        'You could test every 3-digit number from 100 to 999: turn it and compare. That is 900 tests, and only 12 pass.',
        'Smarter: **build** only numbers that already work, by placing partner digits on both ends at once.',
      ],
      note: 'Checked: the 900 tests find the same 12 numbers the builder makes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find them',
        cards: [
          {
            title: 'Test them all',
            lines: ['100, 101, … 999', 'turn and compare each', 'most of them fail'],
            value: '900 tests',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Build them',
            lines: ['partners on both ends', 'self-flip in the middle', 'every build is a keeper'],
            value: '12 builds',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Building wastes no work on numbers that fail.',
      },
    },
    {
      id: 'idea',
      label: 'Fill from both ends',
      title: 'Two pointers walk to the middle',
      tone: 'orange',
      body: [
        'Keep two pointers: [[blue|low]] at the left end and [[orange|high]] at the right. Put a partner pair on them, then step both one place inward. Here is a **preview** with one pair picked by hand.',
        'With an odd length they meet on one box. That box flips onto itself, so it must hold 0, 1 or 8.',
      ],
      note: 'The rim pair can’t be 00: 080 would just be 80, a 2-digit number.',
      scene: {
        kind: 'array',
        headline: 'Partners on the rim, a self-flip inside',
        rows: [{ label: 'number', values: ['', '', ''] }],
        frames: [
          {
            hint: 'Three empty boxes. low = 0, high = 2.',
            pointers: rim,
          },
          {
            hint: 'Preview, one pick by hand: pair 6…9 on the rim, 6 at low, 9 at high.',
            values: [['6', '', '9']],
            pointers: rim,
            hops: [{ row: 0, from: 0, to: 2, tone: 'purple', label: '6 ↔ 9' }],
          },
          {
            hint: 'Step inward: low and high meet at box 1. A 1 there gives 619.',
            values: [['6', '1', '9']],
            pointers: middle,
            marks: [{ row: 0, from: 1, tone: 'green', style: 'ring' }],
            say: { text: '619 turned upside down is still 619', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Build them all',
      title: 'Try every rim pair, every middle',
      tone: 'green',
      body: [
        'The rim tries the pairs in the order 00, 11, 88, 69, 96. For each one, the middle tries 0, 1, 8 and saves a number each time.',
        'The code reuses one row of boxes. A new pair just writes over the old digits.',
      ],
      note: 'Between rim pairs the middle box still holds the last 8. It gets written over before anything is saved.',
      scene: {
        kind: 'array',
        headline: 'The number boxes and the saved list',
        rows: [
          { label: 'path', values: ['', '', ''], showIndex: true },
          { label: 'saved', values: blank12, showIndex: false },
        ],
        frames: [
          {
            hint: 'Start: empty boxes, low = 0, high = 2.',
            pointers: rim,
            board: [{ label: 'saved', value: '0' }],
          },
          {
            hint: 'Pair 00 first, but low = 0 is the rim. A number can’t start with 0: skip.',
            pointers: rim,
            board: [
              { label: 'rim pair', value: '00 ✗', tone: 'red' },
              { label: 'saved', value: '0' },
            ],
          },
          {
            hint: 'Pair 11: write 1 at low and 1 at high.',
            values: [['1', '', '1'], blank12],
            pointers: rim,
            marks: [
              { row: 0, from: 0, tone: 'blue', style: 'fill' },
              { row: 0, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'rim pair', value: '11' },
              { label: 'saved', value: '0' },
            ],
          },
          {
            hint: 'Step in: low = high = 1, the middle. Try 0 → save 101.',
            values: [['1', '0', '1'], savedUpTo(1)],
            pointers: middle,
            marks: [{ row: 1, from: 0, tone: 'green', style: 'ring' }],
            board: [
              { label: 'rim pair', value: '11' },
              { label: 'saved', value: '1' },
            ],
          },
          {
            hint: 'Middle tries 1 → save 111.',
            values: [['1', '1', '1'], savedUpTo(2)],
            pointers: middle,
            marks: [{ row: 1, from: 1, tone: 'green', style: 'ring' }],
            board: [
              { label: 'rim pair', value: '11' },
              { label: 'saved', value: '2' },
            ],
          },
          {
            hint: 'Middle tries 8 → save 181. Middle done; back to the rim.',
            values: [['1', '8', '1'], savedUpTo(3)],
            pointers: middle,
            marks: [{ row: 1, from: 2, tone: 'green', style: 'ring' }],
            board: [
              { label: 'rim pair', value: '11' },
              { label: 'saved', value: '3' },
            ],
          },
          {
            hint: 'Rim pair 88 writes over both ends. Middle 0, 1, 8 → 808, 818, 888.',
            values: [['8', '8', '8'], savedUpTo(6)],
            pointers: [...rim, { row: 0, at: 1, label: 'mid', tone: 'purple' }],
            marks: [{ row: 1, from: 3, to: 5, tone: 'green', style: 'ring' }],
            board: [
              { label: 'rim pair', value: '88' },
              { label: 'saved', value: '6' },
            ],
          },
          {
            hint: 'Rim pair 69: 6 at low, 9 at high. Middle 0, 1, 8 → 609, 619, 689.',
            values: [['6', '8', '9'], savedUpTo(9)],
            pointers: [...rim, { row: 0, at: 1, label: 'mid', tone: 'purple' }],
            marks: [{ row: 1, from: 6, to: 8, tone: 'green', style: 'ring' }],
            board: [
              { label: 'rim pair', value: '69' },
              { label: 'saved', value: '9' },
            ],
          },
          {
            hint: 'Rim pair 96: 9 at low, 6 at high. Middle 0, 1, 8 → 906, 916, 986.',
            values: [['9', '8', '6'], all12],
            pointers: [...rim, { row: 0, at: 1, label: 'mid', tone: 'purple' }],
            marks: [{ row: 1, from: 9, to: 11, tone: 'green', style: 'ring' }],
            board: [
              { label: 'rim pair', value: '96' },
              { label: 'saved', value: '12', tone: 'green' },
            ],
          },
          {
            hint: 'All five rim pairs tried (00 skipped). 12 numbers saved.',
            marks: [{ row: 1, from: 0, to: 11, tone: 'green', style: 'done' }],
            board: [{ label: 'saved', value: '12', tone: 'green' }],
            say: { text: '4 rim pairs × 3 middles = 12', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Twelve numbers that survive a turn',
      tone: 'pink',
      body: [
        'They come out in four groups of three, one group per rim pair: [[pink|1_1, 8_8, 6_9, 9_6]]. Inside each group the middle is 0, 1, 8.',
      ],
      note: 'For n = 4 there are 20. The inner pair may be 00 there, as in 1001; only the rim can’t.',
      scene: {
        kind: 'array',
        headline: 'n = 3 gives 12 numbers',
        rows: [{ label: 'answer', values: all12, showIndex: false }],
        frames: [
          {
            hint: 'Twelve 3-digit numbers, in the order they were built.',
            marks: [{ row: 0, from: 0, to: 11, tone: 'green', style: 'done' }],
            board: [{ label: 'count', value: '12', tone: 'pink' }],
          },
          {
            hint: 'Four rim groups: 1_1, 8_8, 6_9, 9_6. Each has middles 0, 1, 8.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { row: 0, from: 3, to: 5, tone: 'orange', style: 'bracket' },
              { row: 0, from: 6, to: 8, tone: 'purple', style: 'bracket' },
              { row: 0, from: 9, to: 11, tone: 'teal', style: 'bracket' },
            ],
            board: [{ label: 'count', value: '4 × 3 = 12', tone: 'pink' }],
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
        'path is the row of boxes, low and high are the two pointers, and btStrobo fills one rim pair, then calls itself one step further in.',
      ],
      note: 'An even length never has a middle: low passes high and the number is saved whole.',
      scene: {
        kind: 'code',
        code: "func genStroboNums(n int) []string {\n\tres := make([]string, 0)\n\tif n == 0 {\n\t\treturn res\n\t}\n\tpath := make([]byte, n)\n\tbtStrobo(path, 0, n-1, &res)\n\treturn res\n}\n\nfunc btStrobo(path []byte, low, high int, res *[]string) {\n\tif low > high {\n\t\t*res = append(*res, string(path))\n\t\treturn\n\t}\n\tif low == high {\n\t\tfor _, c := range []byte{'0', '1', '8'} {\n\t\t\tpath[low] = c\n\t\t\t*res = append(*res, string(path))\n\t\t}\n\t\treturn\n\t}\n\tpairs := [][2]byte{{'0', '0'}, {'1', '1'}, {'8', '8'}, {'6', '9'}, {'9', '6'}}\n\tfor _, pair := range pairs {\n\t\tif low == 0 && pair[0] == '0' {\n\t\t\tcontinue\n\t\t}\n\t\tpath[low] = pair[0]\n\t\tpath[high] = pair[1]\n\t\tbtStrobo(path, low+1, high-1, res)\n\t}\n}\n",
        notes: [
          {
            match: 'res := make([]string, 0)',
            note: 'an empty list of turn-proof numbers',
            tone: 'green',
            role: 'setup',
            why: 'Every finished number is added here, so even n = 0 can hand back an empty list.',
          },
          {
            match: 'if n == 0 {',
            note: 'no digits: nothing to build',
            tone: 'red',
            role: 'guard',
            why: 'With zero boxes there is no number at all, so we answer with the empty list right away.',
          },
          {
            match: 'return res',
            note: 'hand back the empty list',
            tone: 'red',
            role: 'result',
            why: 'There is nothing to build, so we stop before making the row of boxes.',
          },
          {
            match: 'path := make([]byte, n)',
            note: 'one row of boxes, reused',
            tone: 'yellow',
            role: 'setup',
            why: 'All numbers share one row of n boxes. Each new pair writes over the old digits, so nothing is copied while building.',
          },
          {
            match: 'btStrobo(path, 0, n-1, &res)',
            note: 'low = 0, high = n - 1',
            tone: 'blue',
            role: 'recurse',
            why: 'The two pointers start on the two ends of the row; each call fills one rim pair and steps inward.',
          },
          {
            match: 'return res',
            note: 'the 12 numbers, 4 groups of 3',
            tone: 'pink',
            role: 'result',
            why: 'One group per rim pair 11, 88, 69, 96, and the middle tries 0, 1, 8 inside each group.',
          },
          {
            match: 'if low > high {',
            note: 'even length: all pairs placed',
            tone: 'pink',
            role: 'guard',
            why: 'With an even n the pointers cross without meeting. Every box is filled, so the number is ready.',
          },
          {
            match: '*res = append(*res, string(path))',
            note: 'save a copy of the boxes',
            tone: 'green',
            role: 'push',
            why: 'string(path) copies the bytes, so the next pair can overwrite the row safely.',
          },
          {
            match: 'return',
            note: 'go back for the next pair',
            tone: 'pink',
            role: 'guard',
            why: 'No boxes are left to fill here, so the parent call moves on to its next partner pair.',
          },
          {
            match: 'if low == high {',
            note: 'pointers meet in the middle',
            tone: 'purple',
            role: 'guard',
            why: "With odd n like 3, one middle box is left. It flips onto itself, so it can't use 6 or 9.",
          },
          {
            match: "for _, c := range []byte{'0', '1', '8'} {",
            note: 'only self-flipping digits',
            tone: 'green',
            role: 'loop',
            why: '0, 1 and 8 look the same upside down, so they are the only digits that fit the middle box.',
          },
          {
            match: 'path[low] = c',
            note: 'write the middle digit',
            tone: 'green',
            role: 'store',
            why: 'Overwrites the middle box: 1_1 becomes 101, then 111, then 181.',
          },
          {
            match: '*res = append(*res, string(path))',
            note: 'save each middle choice',
            tone: 'green',
            role: 'push',
            why: 'Every middle digit makes one finished number, like 101; string() copies it before the next digit overwrites it.',
          },
          {
            match: 'return',
            note: 'middle done: back to the rim',
            tone: 'purple',
            role: 'guard',
            why: 'All three middle digits are saved, so the rim can try its next pair.',
          },
          {
            match: 'pairs := [][2]byte',
            note: 'the five partner pairs',
            tone: 'orange',
            role: 'setup',
            why: 'Each pair is what the left digit becomes after a turn: 0↔0, 1↔1, 8↔8, 6↔9, 9↔6.',
          },
          {
            match: 'for _, pair := range pairs {',
            note: 'try every pair on the rim',
            tone: 'orange',
            role: 'loop',
            why: 'Each pair that fits the ends starts its own group of numbers.',
          },
          {
            match: "if low == 0 && pair[0] == '0' {",
            note: 'no 0 on the rim',
            tone: 'red',
            role: 'guard',
            why: "A real 3-digit number can't start with 0. Deeper inside, 00 is fine, like 1001.",
          },
          {
            match: 'continue',
            note: 'skip 00 on the outside',
            tone: 'red',
            role: 'guard',
            why: 'Jump straight to the next pair, 11, without building anything for 0_0.',
          },
          {
            match: 'path[low] = pair[0]',
            note: 'left end of the pair',
            tone: 'blue',
            role: 'store',
            why: 'Writes the left digit, like 6, into the box under low.',
          },
          {
            match: 'path[high] = pair[1]',
            note: 'right end of the pair',
            tone: 'orange',
            role: 'store',
            why: 'Writes its upside-down partner, like 9, into the box under high, so the turn swaps them back.',
          },
          {
            match: 'btStrobo(path, low+1, high-1, res)',
            note: 'step both pointers inward',
            tone: 'purple',
            role: 'recurse',
            why: 'The rim is done; the deeper call fills the boxes between the pointers.',
          },
        ],
        cost: {
          time: 'about 5^(n/2) numbers, each copied in O(n)',
          space: 'O(n) for the boxes and calls, plus the answers',
        },
      },
    },
  ],
};

export default spec;
