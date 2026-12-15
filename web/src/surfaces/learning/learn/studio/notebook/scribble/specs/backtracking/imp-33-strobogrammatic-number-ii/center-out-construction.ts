import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 3 → 101, 111, 181, 808, 818, 888, 609, 619, 689, 906, 916, 986 (Go output, same order).
 * Instrumented trace: n is odd, so values = [0 1 8], length = 1. One wrap (length + 2 = 3 = n,
 * the last wrap, so pair 00 is skipped):
 *   11 → 101 111 181 · 88 → 808 818 888 · 69 → 609 619 689 · 96 → 906 916 986 → 12 values
 * n = 5 (the "longer" step): wrap 1 keeps 00 (000 010 080 …) → 15 values; wrap 2 skips 00 → 60.
 */

const _ = '';
const blank12 = [_, _, _, _, _, _, _, _, _, _, _, _];
const all12 = ['101', '111', '181', '808', '818', '888', '609', '619', '689', '906', '916', '986'];
const builtUpTo = (k: number) => all12.map((s, i) => (i < k ? s : _));
const middles = ['0', '1', '8'];

type Frame = ArrayFrame;
/** Wrap pair number `group` (0 = 11, 1 = 88, 2 = 69, 3 = 96) around all three middles. */
const wrap = (group: number, pair: string, hint: string): Frame => ({
  hint,
  values: [middles, builtUpTo(3 * group + 3)],
  marks: [
    { row: 1, from: 3 * group, to: 3 * group + 2, tone: 'green', style: 'ring' },
    { row: 0, from: 0, to: 2, tone: 'purple', style: 'fill' },
  ],
  links: [0, 1, 2].map((k) => ({
    from: [0, k] as [number, number],
    to: [1, 3 * group + k] as [number, number],
    tone: 'orange' as const,
  })),
  board: [
    { label: 'pair', value: pair, tone: 'orange' },
    { label: 'length', value: '1 → 3', tone: 'blue' },
    { label: 'next size', value: String(3 * group + 3), tone: 'green' },
  ],
});

const spec: ScribbleSpec = {
  itemId: 'imp-33-strobogrammatic-number-ii',
  solution: {
    approachId: 'center-out-construction',
    label: 'Center-out construction',
    file: 'variants/center-out-construction.go',
  },
  title: 'Strobogrammatic II from the middle',
  kicker: 'Start with the middle digits, then wrap partner pairs around them',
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
        footer: 'This time: start in the middle and wrap pairs around it.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'From the rim in, or the middle out?',
      tone: 'pink',
      body: [
        'The main way puts two pointers on the ends of one row of boxes, writes a partner pair on them, and calls itself one step further in.',
        'This way works the other way round: start with [[purple|every possible middle]], then wrap each partner pair around each of them, two digits longer per round. No recursion, and the rim rule (no 0 in front) is checked only on the [[orange|last]] wrap.',
      ],
      note: 'Both build the same 12 numbers, in the same order. This way keeps whole lists instead of one shared row.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to build them',
        cards: [
          {
            title: 'Rim inward',
            lines: ['low and high pointers', 'pair on the ends, step in', 'the main way'],
            tone: 'blue',
            icon: 'cards',
          },
          {
            title: 'Middle outward',
            lines: ['start: middles 0, 1, 8', 'wrap a pair around each', 'one loop, no recursion'],
            tone: 'green',
            icon: 'gift',
            wins: true,
          },
        ],
        footer: 'Here we follow middle-outward.',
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
      note: 'The partner pairs are 00, 11, 88, 69 and 96. The middles are 0, 1 and 8.',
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
      id: 'key-idea',
      label: 'Wrap the middle',
      title: 'A wrap never breaks a keeper',
      tone: 'orange',
      body: [
        'Turn a number upside down and its middle stays in the middle. So start with a middle that already survives a turn: 0, 1 or 8.',
        'Now [[orange|wrap]] a partner pair around it, one digit on each side. The turn swaps the two ends and flips them, so a partner pair always lands back on itself.',
      ],
      note: 'An even length has no middle box. It starts from an empty string and only wraps pairs.',
      scene: {
        kind: 'array',
        headline: 'Grow 619 from its middle',
        rows: [{ label: 'number', values: [_, '1', _] }],
        frames: [
          {
            hint: 'Start with a middle that flips onto itself: 1.',
            pointers: [{ at: 1, label: 'middle', tone: 'purple' }],
            marks: [{ from: 1, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'Wrap the pair 6…9 around it: 6 on the left, 9 on the right.',
            values: [['6', '1', '9']],
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 2, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'purple', style: 'ring' },
            ],
            hops: [{ from: 0, to: 2, tone: 'orange', label: '6 ↔ 9' }],
            board: [{ label: 'wrap', value: '6 + 1 + 9', tone: 'orange' }],
          },
          {
            hint: 'Turn it: the 9 becomes a 6 at the front, the 6 a 9 at the back. Still 619!',
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [{ label: 'turned', value: '619', tone: 'green' }],
            say: { text: 'every wrap is two digits longer', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Wrap them all',
      title: 'Wrap every pair around every middle',
      tone: 'green',
      body: [
        'The top row is the list of middles. Each pair, in the order 00, 11, 88, 69, 96, is wrapped around **all three** middles before the next pair starts.',
        'Here the wrap makes 3 digits out of 1, which is already n. So it is the [[orange|last]] wrap, and pair 00 would put a 0 in front: skipped.',
      ],
      note: 'The wrapped list then replaces the middles. With n = 3 one wrap is enough.',
      scene: {
        kind: 'array',
        headline: 'Middles 0, 1, 8 → the next list',
        rows: [
          { label: 'middles', values: middles, showIndex: false },
          { label: 'next', values: blank12, showIndex: false },
        ],
        frames: [
          {
            hint: 'n = 3 is odd, so the list starts as the middles 0, 1, 8. length = 1.',
            marks: [{ row: 0, from: 0, to: 2, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'length', value: '1', tone: 'blue' },
              { label: 'next size', value: '0', tone: 'green' },
            ],
          },
          {
            hint: 'Pair 00 first. length + 2 = 3 = n: last wrap, and 0 can’t lead. Skip it.',
            marks: [{ row: 0, from: 0, to: 2, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'pair', value: '00 ✗', tone: 'red' },
              { label: 'length', value: '1 → 3', tone: 'blue' },
              { label: 'next size', value: '0', tone: 'green' },
            ],
            say: { text: '080 would just be 80', tone: 'red' },
          },
          wrap(0, '1…1', 'Pair 11 wraps each middle: 101, 111, 181.'),
          wrap(1, '8…8', 'Pair 88: 808, 818, 888.'),
          wrap(2, '6…9', 'Pair 69: 609, 619, 689. Our 619 from before is here.'),
          wrap(3, '9…6', 'Pair 96: 906, 916, 986. Every pair has been tried.'),
          {
            hint: 'length becomes 3 = n, so the loop stops. The new list is the answer.',
            marks: [{ row: 1, from: 0, to: 11, tone: 'green', style: 'done' }],
            board: [
              { label: 'length', value: '3 = n', tone: 'blue' },
              { label: 'numbers', value: '4 pairs × 3 = 12', tone: 'green' },
            ],
            say: { text: '4 pairs × 3 middles = 12', tone: 'green' },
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
        'They come out in four groups of three, one group per pair: [[pink|1_1, 8_8, 6_9, 9_6]]. Inside each group the middle is 0, 1, 8 — the same order as the main way.',
      ],
      note: 'Answer for n = 3: those 12 numbers, in any order.',
      scene: {
        kind: 'array',
        headline: 'n = 3 gives 12 numbers',
        rows: [{ label: 'answer', values: all12, showIndex: false }],
        frames: [
          {
            hint: 'Twelve 3-digit numbers, in the order they were wrapped.',
            marks: [{ row: 0, from: 0, to: 11, tone: 'green', style: 'done' }],
            board: [{ label: 'count', value: '12', tone: 'pink' }],
          },
          {
            hint: 'Four pair groups: 1_1, 8_8, 6_9, 9_6. Each holds the middles 0, 1, 8.',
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
      id: 'longer',
      label: 'Longer numbers',
      title: 'Only the last wrap skips 00',
      tone: 'purple',
      body: [
        'For n = 5 the middles 0, 1, 8 are wrapped **twice**. The first wrap is on the inside, so 00 is fine there: 000 is not a number yet, it becomes the inside of 10001.',
        'Only the second wrap is the rim, so only that one skips 00. That is the check **length + 2 == n**.',
      ],
      note: 'Checked by running the code: n = 5 gives 3 → 15 → 60 numbers.',
      scene: {
        kind: 'cards',
        headline: 'n = 5: two wraps around 0, 1, 8',
        cards: [
          {
            title: 'Middles',
            lines: ['0, 1, 8', 'length 1'],
            value: '3',
            tone: 'purple',
            icon: 'gem',
          },
          {
            title: 'Wrap 1: inner',
            lines: ['all 5 pairs', '00 kept: 000', 'later 10001'],
            value: '15',
            tone: 'orange',
            icon: 'gift',
          },
          {
            title: 'Wrap 2: rim',
            lines: ['00 skipped', '4 pairs × 15'],
            value: '60',
            tone: 'green',
            icon: 'trophy',
          },
        ],
        footer: 'Each wrap multiplies the list by 5 (or by 4 on the rim).',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'values is the list of middles, and length is how long they are. Each pass of the loop wraps every pair around every value, making next.',
      ],
      note: 'next gets room for 5 × the old list up front, so appending never has to grow it.',
      scene: {
        kind: 'code',
        code: 'func genStroboNums(n int) []string {\n\tif n == 0 {\n\t\treturn []string{}\n\t}\n\tvalues := []string{""}\n\tlength := 0\n\tif n%2 == 1 {\n\t\tvalues = []string{"0", "1", "8"}\n\t\tlength = 1\n\t}\n\tpairs := [][2]string{{"0", "0"}, {"1", "1"}, {"8", "8"}, {"6", "9"}, {"9", "6"}}\n\tfor length < n {\n\t\tnext := make([]string, 0, len(values)*len(pairs))\n\t\tfor _, pair := range pairs {\n\t\t\tif length+2 == n && pair[0] == "0" {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tfor _, value := range values {\n\t\t\t\tnext = append(next, pair[0]+value+pair[1])\n\t\t\t}\n\t\t}\n\t\tvalues = next\n\t\tlength += 2\n\t}\n\treturn values\n}',
        notes: [
          {
            match: 'if n == 0',
            note: 'no digits: no numbers',
            tone: 'red',
            role: 'guard',
            why: 'Zero digits make no number at all, so the list is empty.',
          },
          {
            match: 'return []string{}',
            note: 'an empty list',
            tone: 'red',
            role: 'result',
            why: 'n = 3, so this is skipped here; with 0 digits there is no number to list.',
          },
          {
            match: 'values := []string{""}',
            note: 'even length: start from nothing',
            tone: 'teal',
            role: 'setup',
            why: 'An even-length number is built round an empty middle; wraps add 2 digits at a time.',
          },
          {
            match: 'length := 0',
            note: 'the middles are 0 digits long',
            tone: 'blue',
            role: 'setup',
            why: 'Tracks how long the middles are, to know when to stop and to spot the last wrap.',
          },
          {
            match: 'if n%2 == 1',
            note: 'odd length?',
            tone: 'purple',
            role: 'branch',
            why: 'An odd-length number has one middle digit that must look the same upside down.',
          },
          {
            match: 'values = []string{"0", "1", "8"}',
            note: 'odd length: the three middles',
            tone: 'purple',
            role: 'store',
            why: 'Only 0, 1 and 8 read the same turned over; 6 and 9 swap, so they can’t sit alone in the middle.',
          },
          {
            match: 'length = 1',
            note: 'the middles are 1 digit long',
            tone: 'purple',
            role: 'update',
            why: 'For n = 3, one wrap round a 1-digit middle reaches 3 digits.',
          },
          {
            match: 'pairs := [][2]string',
            note: 'the five partner pairs',
            tone: 'orange',
            role: 'setup',
            why: 'Each pair still reads right when turned over: 6 on the left becomes 9 on the right.',
          },
          {
            match: 'for length < n',
            note: 'one wrap per pass',
            tone: 'blue',
            role: 'loop',
            why: 'Each pass wraps a pair round every middle, 2 digits longer, until the length is n.',
          },
          {
            match: 'next := make([]string, 0, len(values)*len(pairs))',
            note: 'room for middles × 5 pairs',
            tone: 'green',
            role: 'setup',
            why: 'Each middle can take each of the 5 pairs, so that is the most the next list can hold.',
          },
          {
            match: 'for _, pair := range pairs',
            note: 'each partner pair…',
            tone: 'orange',
            role: 'loop',
            why: 'Pairs go on the outside, so pair order sets the output order: 11, 88, 69, 96.',
          },
          {
            match: 'if length+2 == n && pair[0] == "0"',
            note: 'last wrap: no 0 in front',
            tone: 'red',
            role: 'guard',
            why: 'On the last wrap the 0 would be the first digit, like 080, which isn’t a real 3-digit number.',
          },
          {
            match: 'continue',
            note: 'skip 00 this time',
            tone: 'red',
            role: 'guard',
            why: '00 is still fine on inner wraps (n = 5 keeps 000), just not on the outside.',
          },
          {
            match: 'for _, value := range values',
            note: '…round each middle',
            tone: 'purple',
            role: 'loop',
            why: 'Every middle so far gets this pair: 1, 0 and 8 in turn.',
          },
          {
            match: 'next = append(next, pair[0]+value+pair[1])',
            note: 'wrap the pair around a middle',
            tone: 'green',
            role: 'push',
            why: 'Pair 69 round middle 1 gives 619.',
          },
          {
            match: 'values = next',
            note: 'the wrapped list is the new middle',
            tone: 'purple',
            role: 'update',
            why: 'The wrapped numbers become the middles for the next wrap.',
          },
          {
            match: 'length += 2',
            note: 'two digits longer',
            tone: 'blue',
            role: 'update',
            why: 'One pair adds a digit on each side.',
          },
          {
            match: 'return values',
            note: 'all 12 numbers',
            tone: 'green',
            role: 'result',
            why: '101 111 181 808 818 888 609 619 689 906 916 986, built from the middle out with no recursion.',
          },
        ],
        cost: {
          time: 'about 5^(n/2) numbers, each written in O(n) → O(n·5^(n/2))',
          space: 'the lists of wraps, ending in the answers → O(n·5^(n/2))',
        },
      },
    },
  ],
};

export default spec;
