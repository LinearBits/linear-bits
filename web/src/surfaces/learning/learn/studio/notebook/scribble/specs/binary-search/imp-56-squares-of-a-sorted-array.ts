import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: a = [-4, -1, 0, 3, 10] → [0, 1, 9, 16, 100].
 * Trace from the catalog solution (instrumented):
 *   k 4: i 0 j 4, |−4| ≤ |10| → res[4] = 100, j = 3
 *   k 3: i 0 j 3, |−4| > |3|  → res[3] = 16,  i = 1
 *   k 2: i 1 j 3, |−1| ≤ |3|  → res[2] = 9,   j = 2
 *   k 1: i 1 j 2, |−1| > |0|  → res[1] = 1,   i = 2
 *   k 0: i 2 j 2, |0| ≤ |0|   → res[0] = 0,   j = 1
 * Go's res starts as zeros (make); the drawing shows unfilled slots as blank.
 */

const nums = [-4, -1, 0, 3, 10];
const blank = ['', '', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'imp-56-squares-of-a-sorted-array',
  title: 'How Squares of a Sorted Array works',
  kicker: 'Negative numbers grow big when squared, so the biggest hide at both ends',
  steps: [
    {
      id: 'story',
      label: 'Square them all',
      title: 'Square every number, keep them sorted',
      tone: 'teal',
      body: [
        'You have a sorted list: **−4, −1, 0, 3, 10**. Square every number (multiply it by itself) and hand back the squares, [[green|also sorted]] small to big.',
        'The catch: a negative number squared is positive. −4 × −4 = 16, which is bigger than 3 × 3 = 9.',
      ],
      scene: {
        kind: 'story',
        headline: 'Squares, small to big',
        props: [
          { icon: 'chart', label: 'Sorted list', sub: '−4 −1 0 3 10', tone: 'orange', badge: '5' },
          { icon: 'puzzle', label: 'Square each', sub: 'x × x', tone: 'blue' },
          { icon: 'trophy', label: 'Sorted squares', sub: 'small to big', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Negatives flip to positive when squared.',
      },
    },
    {
      id: 'in-place',
      label: 'Out of order',
      title: 'Squaring in place breaks the order',
      tone: 'red',
      body: [
        'Squaring each box where it stands gives 16, 1, 0, 9, 100 — **not sorted**. The big negative −4 became a big square at the front.',
        'But look closer: the squares shrink toward the middle (where numbers are near 0) and grow toward [[orange|both ends]].',
      ],
      scene: {
        kind: 'array',
        headline: 'Big at both ends, small in the middle',
        rows: [
          { label: 'nums', values: nums },
          { label: 'squared', values: [16, 1, 0, 9, 100] },
        ],
        frames: [
          {
            hint: 'Squared where they stand: 16, 1, 0, 9, 100. The 16 from −4 is out of order.',
            marks: [
              { row: 1, from: 0, tone: 'red', style: 'ring' },
              { row: 1, from: 4, tone: 'orange', style: 'fill' },
              { row: 1, from: 2, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'red', label: '−4 × −4' }],
            board: [
              { label: 'sorted?', value: 'no', tone: 'red' },
              { label: 'smallest', value: '0, in the middle', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways',
      title: 'Sort afterwards, or fill from the back?',
      tone: 'pink',
      body: [
        'The obvious way: square everything, then sort. Sorting costs n log n.',
        'The smart way: the biggest square is always at one of the two ends. Put a pointer on each end and fill the answer [[green|from the back]], biggest first.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to sorted squares',
        cards: [
          {
            title: 'Square + sort',
            lines: ['square every number', 'then sort the squares', 'n log n time'],
            value: 'slow',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Two ends',
            lines: ['a pointer at each end', 'bigger |x| fills the back', 'one pass'],
            value: 'O(n)',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'valley',
      label: 'A valley',
      title: 'Distance from zero makes a valley',
      tone: 'orange',
      body: [
        'Draw how **far from zero** each number is: 4, 1, 0, 3, 10. It is a valley — high at both ends, low in the middle.',
        'So the biggest square always sits at the [[orange|left end]] or the [[blue|right end]]. Take the bigger one, and the valley just gets one box shorter.',
      ],
      note: '|x| means “distance from zero”: |−4| = 4, |3| = 3.',
      scene: {
        kind: 'array',
        headline: '|x| for each number',
        display: 'bars',
        rows: [{ label: '|x|', values: [4, 1, 0, 3, 10] }],
        frames: [
          {
            hint: 'Sizes 4, 1, 0, 3, 10: a valley. The biggest (10) is at an end.',
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'left end', value: '4', tone: 'orange' },
              { label: 'right end', value: '10', tone: 'blue' },
            ],
          },
          {
            hint: 'Take the 10 away: the new ends are 4 and 3. Again the biggest (4) is at an end.',
            marks: [
              { from: 4, tone: 'faint', style: 'fill' },
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 3, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'left end', value: '4', tone: 'orange' },
              { label: 'right end', value: '3', tone: 'blue' },
            ],
            say: { text: 'the biggest is always at one end', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fill from the back',
      title: 'Biggest square goes last, every time',
      tone: 'green',
      body: [
        'i starts at the left end, j at the right end, and k at the **last** slot of the answer. Compare |a[i]| and |a[j]|: the [[orange|bigger]] one’s square goes into slot k, and that pointer moves inward.',
        'k steps one slot left each time, until the answer is full.',
      ],
      note: 'On a tie (|a[i]| = |a[j]|) the code takes the right end, j.',
      scene: {
        kind: 'array',
        headline: 'Two ends in, answer filled back to front',
        rows: [
          { label: 'nums', values: nums },
          { label: 'res', values: blank },
        ],
        frames: [
          {
            hint: 'Start: i = 0, j = 4 on nums, and k = 4, the last slot of res. res is empty.',
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'orange' },
              { row: 0, at: 4, label: 'j', tone: 'blue' },
              { row: 1, at: 4, label: 'k', tone: 'green' },
            ],
            board: [
              { label: 'i', value: '0', tone: 'orange' },
              { label: 'j', value: '4', tone: 'blue' },
              { label: 'k', value: '4', tone: 'green' },
            ],
          },
          {
            hint: '|−4| = 4 vs |10| = 10: 10 is bigger. res[4] = 100, and j steps left.',
            values: [nums, ['', '', '', '', 100]],
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'orange' },
              { row: 0, at: 4, label: 'j', tone: 'blue' },
              { row: 1, at: 4, label: 'k', tone: 'green' },
            ],
            links: [{ from: [0, 4], to: [1, 4], tone: 'blue' }],
            board: [
              { label: '|a[i]|', value: '4', tone: 'orange' },
              { label: '|a[j]|', value: '10', tone: 'blue' },
              { label: 'res[4]', value: '100', tone: 'green' },
            ],
          },
          {
            hint: '|−4| = 4 vs |3| = 3: 4 is bigger. res[3] = 16, and i steps right.',
            values: [nums, ['', '', '', 16, 100]],
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'orange' },
              { row: 0, at: 3, label: 'j', tone: 'blue' },
              { row: 1, at: 3, label: 'k', tone: 'green' },
            ],
            marks: [{ row: 0, from: 4, tone: 'faint', style: 'fill' }],
            links: [{ from: [0, 0], to: [1, 3], tone: 'orange', label: '−4 × −4' }],
            board: [
              { label: '|a[i]|', value: '4', tone: 'orange' },
              { label: '|a[j]|', value: '3', tone: 'blue' },
              { label: 'res[3]', value: '16', tone: 'green' },
            ],
          },
          {
            hint: '|−1| = 1 vs |3| = 3: 3 is bigger. res[2] = 9, and j steps left.',
            values: [nums, ['', '', 9, 16, 100]],
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'orange' },
              { row: 0, at: 3, label: 'j', tone: 'blue' },
              { row: 1, at: 2, label: 'k', tone: 'green' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'fill' },
              { row: 0, from: 4, tone: 'faint', style: 'fill' },
            ],
            links: [{ from: [0, 3], to: [1, 2], tone: 'blue', label: '3 × 3' }],
            board: [
              { label: '|a[i]|', value: '1', tone: 'orange' },
              { label: '|a[j]|', value: '3', tone: 'blue' },
              { label: 'res[2]', value: '9', tone: 'green' },
            ],
          },
          {
            hint: '|−1| = 1 vs |0| = 0: 1 is bigger. res[1] = 1, and i steps right.',
            values: [nums, ['', 1, 9, 16, 100]],
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'orange' },
              { row: 0, at: 2, label: 'j', tone: 'blue' },
              { row: 1, at: 1, label: 'k', tone: 'green' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'fill' },
              { row: 0, from: 3, to: 4, tone: 'faint', style: 'fill' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'orange', label: '−1 × −1' }],
            board: [
              { label: '|a[i]|', value: '1', tone: 'orange' },
              { label: '|a[j]|', value: '0', tone: 'blue' },
              { label: 'res[1]', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'i = j = 2, the last number: 0. A tie, so j is taken: res[0] = 0. k is done.',
            values: [nums, [0, 1, 9, 16, 100]],
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'orange' },
              { row: 0, at: 2, label: 'j', tone: 'blue' },
              { row: 1, at: 0, label: 'k', tone: 'green' },
            ],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'fill' },
              { row: 0, from: 3, to: 4, tone: 'faint', style: 'fill' },
            ],
            links: [{ from: [0, 2], to: [1, 0], tone: 'blue', label: '0 × 0' }],
            board: [
              { label: '|a[i]|', value: '0', tone: 'orange' },
              { label: '|a[j]|', value: '0', tone: 'blue' },
              { label: 'res[0]', value: '0', tone: 'green' },
            ],
            say: { text: 'every slot is filled, biggest first', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read off the sorted squares',
      tone: 'pink',
      body: [
        'res now reads [[pink|0, 1, 9, 16, 100]] — every square, in order, without ever calling sort.',
        'Five numbers took five steps: each step placed exactly one square in its final slot.',
      ],
      note: 'Answer: [0, 1, 9, 16, 100].',
      scene: {
        kind: 'array',
        headline: 'Sorted squares, filled back to front',
        rows: [
          { label: 'nums', values: nums },
          { label: 'res', values: [0, 1, 9, 16, 100] },
        ],
        frames: [
          {
            hint: 'Each square landed straight in its final slot: 0, 1, 9, 16, 100.',
            marks: [{ row: 1, from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'answer', value: '[0,1,9,16,100]', tone: 'pink' }],
            say: { text: 'small to big ✓', tone: 'green' },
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
        'res is the answer row, i and j are the two ends, and k walks the answer from the back. absInt measures distance from zero.',
      ],
      scene: {
        kind: 'code',
        code: 'func sortSquares(a []int) []int {\n\tn := len(a)\n\tres := make([]int, n)\n\ti, j := 0, n-1\n\tfor k := n - 1; k >= 0; k-- {\n\t\tif absInt(a[i]) > absInt(a[j]) {\n\t\t\tres[k] = a[i] * a[i]\n\t\t\ti++\n\t\t} else {\n\t\t\tres[k] = a[j] * a[j]\n\t\t\tj--\n\t\t}\n\t}\n\treturn res\n}\n\nfunc absInt(x int) int {\n\tif x < 0 {\n\t\treturn -x\n\t}\n\treturn x\n}\n',
        notes: [
          {
            match: 'n := len(a)',
            note: 'five numbers',
            tone: 'teal',
            role: 'setup',
            why: 'The answer has exactly as many squares.',
          },
          {
            match: 'res := make([]int, n)',
            note: 'the answer row (starts as zeros)',
            tone: 'green',
            role: 'setup',
            why: 'Filled from the back, so it needs its own row.',
          },
          {
            match: 'i, j := 0, n-1',
            note: 'one pointer at each end',
            tone: 'purple',
            role: 'setup',
            why: 'Distance from zero is a valley, so the biggest square is always at an end.',
          },
          {
            match: 'for k := n - 1; k >= 0; k--',
            note: 'fill the answer from the back',
            tone: 'green',
            role: 'loop',
            why: 'The biggest square is easy to find, so it is placed first, in the last slot.',
          },
          {
            match: 'if absInt(a[i]) > absInt(a[j])',
            note: 'which end is farther from 0?',
            tone: 'orange',
            role: 'compare',
            why: "At k 3, |−4| > |3|, so −4's square 16 takes slot 3 and the 3 waits for slot 2.",
          },
          {
            match: 'res[k] = a[i] * a[i]',
            note: 'left end wins: −4 → 16',
            tone: 'orange',
            role: 'store',
            why: 'The big negative becomes a big square.',
          },
          {
            match: 'i++',
            note: 'left pointer steps in',
            tone: 'orange',
            role: 'move',
            why: 'That number is used; the valley gets one box shorter.',
          },
          {
            match: 'res[k] = a[j] * a[j]',
            note: 'right end wins (ties too): 10 → 100',
            tone: 'blue',
            role: 'store',
            why: 'On a tie either square is fine — both are equal.',
          },
          {
            match: 'j--',
            note: 'right pointer steps in',
            tone: 'blue',
            role: 'move',
            why: 'That number is used up.',
          },
          {
            match: 'return res',
            note: '0, 1, 9, 16, 100',
            tone: 'pink',
            role: 'result',
            why: 'Every square in order, without calling sort.',
          },
          {
            match: 'func absInt(x int) int',
            note: 'distance from zero',
            tone: 'teal',
            role: 'setup',
            why: 'Compares sizes without squaring twice.',
          },
          {
            match: 'if x < 0',
            note: 'a negative number?',
            tone: 'teal',
            role: 'compare',
            why: '−4 is 4 away from zero.',
          },
          {
            match: 'return -x',
            note: 'flip it positive',
            tone: 'teal',
            role: 'result',
            why: 'So |−4| = 4.',
          },
          {
            match: 'return x',
            note: 'already positive',
            tone: 'teal',
            role: 'result',
            why: '0, 3 and 10 stay as they are.',
          },
        ],
        cost: {
          time: 'one pass, one square per slot → O(n)',
          space: 'the answer row → O(n); extra O(1)',
        },
      },
    },
  ],
};

export default spec;
