import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the main explainer):
 *   basket  = [0,2,0,0,3,0,0,0,1,0,0,0]
 *   coupons = [0,0,4,0,2,0,5,0,3,0,0,6]
 * Constructor copies all 12 boxes of each list (zeros kept). DotProduct, from
 * the instrumented Go: length = 12, then index 0..11:
 *   0×0 2×0 0×4 0×0 3×2=6 0×0 0×5 0×0 1×3=3 0×0 0×0 0×6 → totals
 *   0 0 0 0 6 6 6 6 9 9 9 9 → 9. Twelve multiplies, two of them not 0.
 */

const basket = [0, 2, 0, 0, 3, 0, 0, 0, 1, 0, 0, 0];
const coupons = [0, 0, 4, 0, 2, 0, 5, 0, 3, 0, 0, 6];
const saved = basket.map((n, shelf) => n * (coupons[shelf] ?? 0));
const _ = '';

/** The saved row with the first `upTo` shelves multiplied, the rest still blank. */
const savedSoFar = (upTo: number) => saved.map((v, shelf) => (shelf < upTo ? v : _));
const walkValues = (upTo: number): NonNullable<ArrayFrame['values']> => [
  basket,
  coupons,
  savedSoFar(upTo),
];

const index = (at: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 2, at, label: 'index', tone: 'purple' },
];

const call = { label: 'call', value: 'dotProduct(coupons)', tone: 'purple' } as const;

const spec: ScribbleSpec = {
  itemId: 'prep-design-dot-product-of-two-sparse-vectors',
  solution: {
    approachId: 'dense-vector-scan',
    label: 'Dense vector scan',
    file: 'variants/dense-vector-scan.go',
  },
  title: 'Dot product, shelf by shelf',
  kicker: 'Keep every box, zeros too, and multiply the two lists one shelf at a time',
  steps: [
    {
      id: 'story',
      label: 'The coupon sheet',
      title: 'How much do the coupons save?',
      tone: 'teal',
      body: [
        'A shop aisle has 12 shelves, numbered 0 to 11. Your [[blue|basket list]] says how many of each item you take. The [[orange|coupon sheet]] says how many coins off each item gets.',
        'For each shelf, savings = items × coins off. Add up all 12 shelves: that total is the answer. It is called the **dot product**.',
      ],
      note: 'Both lists are mostly 0: you take only 3 kinds of item, and only 5 items have a coupon.',
      scene: {
        kind: 'story',
        headline: 'Two mostly-empty lists',
        props: [
          { icon: 'shelf', label: 'Aisle', sub: '12 shelves', tone: 'teal', badge: '0–11' },
          { icon: 'scroll', label: 'Basket list', sub: 'items you take', tone: 'blue' },
          { icon: 'ticket', label: 'Coupon sheet', sub: 'coins off each', tone: 'orange' },
          { icon: 'coin', label: 'Savings', sub: '= ?', tone: 'green' },
        ],
        arrows: [
          { from: 1, to: 2, label: '× same shelf', tone: 'faint' },
          { from: 2, to: 3, label: 'add up', tone: 'green' },
        ],
        footer: 'This time: walk every shelf, zeros and all.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Pack the lists, or keep them whole?',
      tone: 'pink',
      body: [
        'The main way packs each list into **shelf:value pairs**, keeping only the non-zeros, then walks two fingers along the pairs. Zeros cost nothing at all.',
        'This way keeps [[green|every box]], zeros included, and multiplies shelf 0 with shelf 0, shelf 1 with shelf 1… all the way to the end.',
        'It is the simplest code there is, and just as quick when most shelves are full. But it keeps n numbers per list and does n multiplies, even when nearly all are 0.',
      ],
      note: 'Same aisle, same answer — this way just refuses to skip anything.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to multiply the lists',
        cards: [
          {
            title: 'Two fingers',
            lines: ['pack the non-zeros', 'fingers walk the pairs', 'the main way'],
            value: 'O(a + b)',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Every shelf',
            lines: ['keep all 12 boxes', 'multiply shelf by shelf', 'zeros and all'],
            value: 'O(n)',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Here we follow the shelf-by-shelf walk.',
      },
    },
    {
      id: 'keep-it-all',
      label: 'Keep every box',
      title: 'Nothing gets packed',
      tone: 'green',
      body: [
        'SparseVector(nums) makes its own copy of the whole list: all 12 boxes, zeros and all. There are no pairs and no shelf numbers to write down.',
        'Because box i of the basket and box i of the coupons are the **same shelf**, the two lists line up by themselves.',
      ],
      note: 'The box number is the shelf number. That is why nothing else needs to be stored.',
      scene: {
        kind: 'array',
        headline: 'Two whole lists, lined up',
        rows: [
          { label: 'basket', values: basket },
          { label: 'coupons', values: coupons },
        ],
        frames: [
          {
            hint: 'SparseVector(basket) copies all 12 boxes. Its 9 zeros are kept too.',
            marks: [{ row: 0, from: 0, to: 11, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'call', value: 'SparseVector', tone: 'blue' },
              { label: 'keeps', value: '12 numbers', tone: 'blue' },
            ],
          },
          {
            hint: 'SparseVector(coupons) copies its 12 boxes the same way, 7 zeros included.',
            marks: [{ row: 1, from: 0, to: 11, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'call', value: 'SparseVector', tone: 'orange' },
              { label: 'keeps', value: '12 numbers', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 4 on top and box 4 below are both shelf 4. Same box number, same shelf.',
            marks: [
              { row: 0, from: 4, tone: 'green', style: 'ring' },
              { row: 1, from: 4, tone: 'green', style: 'ring' },
            ],
            links: [{ from: [0, 4], to: [1, 4], tone: 'green', label: 'shelf 4' }],
            say: { text: 'the lists line up box by box', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Shelf by shelf',
      title: 'basket.dotProduct(coupons)',
      tone: 'orange',
      body: [
        'One press of dotProduct. [[purple|index]] walks the shelves from 0 to 11. On each shelf it multiplies the two boxes and adds the result to the total.',
        'The bottom row fills in with each shelf’s savings. Watch how many of them are 0.',
      ],
      note: 'Both lists are 12 long, so the walk is 12 shelves long. Had one list been shorter, it would stop at that one’s end.',
      scene: {
        kind: 'array',
        headline: 'One multiply on every shelf',
        rows: [
          { label: 'basket', values: basket },
          { label: 'coupons', values: coupons },
          { label: 'saved', values: savedSoFar(0) },
        ],
        frames: [
          {
            hint: 'Both lists have 12 boxes, so length = 12. total starts at 0, index at shelf 0.',
            pointers: index(0),
            board: [call, { label: 'length', value: '12' }, { label: 'total', value: '0' }],
          },
          {
            hint: 'Shelf 0: 0 × 0 = 0. Nothing taken, no coupon. total stays 0.',
            values: walkValues(1),
            pointers: index(0),
            marks: [
              { row: 0, from: 0, tone: 'purple', style: 'ring' },
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
            ],
            board: [call, { label: 'shelf 0', value: '0 × 0 = 0' }, { label: 'total', value: '0' }],
          },
          {
            hint: 'Shelf 1: you take 2, but there is no coupon. 2 × 0 = 0.',
            values: walkValues(2),
            pointers: index(1),
            marks: [
              { row: 0, from: 1, tone: 'purple', style: 'ring' },
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
            ],
            board: [call, { label: 'shelf 1', value: '2 × 0 = 0' }, { label: 'total', value: '0' }],
          },
          {
            hint: 'Shelf 2: a coupon for 4 coins off, but you take none. 0 × 4 = 0.',
            values: walkValues(3),
            pointers: index(2),
            marks: [
              { row: 0, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [call, { label: 'shelf 2', value: '0 × 4 = 0' }, { label: 'total', value: '0' }],
          },
          {
            hint: 'Shelf 3: 0 × 0 = 0. Four shelves walked, still nothing saved.',
            values: walkValues(4),
            pointers: index(3),
            marks: [
              { row: 0, from: 3, tone: 'purple', style: 'ring' },
              { row: 1, from: 3, tone: 'purple', style: 'ring' },
            ],
            board: [call, { label: 'shelf 3', value: '0 × 0 = 0' }, { label: 'total', value: '0' }],
          },
          {
            hint: 'Shelf 4: 3 items × 2 coins off = 6. The first real saving! total = 6.',
            values: walkValues(5),
            pointers: index(4),
            marks: [
              { row: 0, from: 4, tone: 'green', style: 'ring' },
              { row: 1, from: 4, tone: 'green', style: 'ring' },
              { row: 2, from: 4, tone: 'green', style: 'fill' },
            ],
            board: [
              call,
              { label: 'shelf 4', value: '3 × 2 = 6', tone: 'green' },
              { label: 'total', value: '0 + 6 = 6', tone: 'green' },
            ],
          },
          {
            hint: 'Shelves 5, 6 and 7: 0 × 0, 0 × 5, 0 × 0. Three more multiplies, all 0.',
            values: walkValues(8),
            pointers: index(7),
            marks: [
              { row: 2, from: 4, tone: 'green', style: 'fill' },
              { row: 2, from: 5, to: 7, tone: 'faint', style: 'bracket' },
            ],
            board: [
              call,
              { label: 'shelves 5–7', value: '0 each' },
              { label: 'total', value: '6' },
            ],
          },
          {
            hint: 'Shelf 8: 1 item × 3 coins off = 3. total = 6 + 3 = 9.',
            values: walkValues(9),
            pointers: index(8),
            marks: [
              { row: 0, from: 8, tone: 'green', style: 'ring' },
              { row: 1, from: 8, tone: 'green', style: 'ring' },
              { row: 2, from: 4, tone: 'green', style: 'fill' },
              { row: 2, from: 8, tone: 'green', style: 'fill' },
            ],
            board: [
              call,
              { label: 'shelf 8', value: '1 × 3 = 3', tone: 'green' },
              { label: 'total', value: '6 + 3 = 9', tone: 'green' },
            ],
          },
          {
            hint: 'Shelves 9, 10 and 11: 0 × 0, 0 × 0, 0 × 6. The 6-coin coupon saves nothing.',
            values: walkValues(12),
            pointers: index(11),
            marks: [
              { row: 2, from: 4, tone: 'green', style: 'fill' },
              { row: 2, from: 8, tone: 'green', style: 'fill' },
              { row: 2, from: 9, to: 11, tone: 'faint', style: 'bracket' },
            ],
            board: [
              call,
              { label: 'shelves 9–11', value: '0 each' },
              { label: 'total', value: '9' },
            ],
          },
          {
            hint: 'index reaches 12, the length: stop. 12 multiplies, and only 2 were not 0.',
            pointers: index(12),
            marks: [
              { row: 2, from: 4, tone: 'green', style: 'fill' },
              { row: 2, from: 8, tone: 'green', style: 'fill' },
            ],
            board: [
              call,
              { label: 'multiplies', value: '12', tone: 'orange' },
              { label: 'gives', value: '9', tone: 'green' },
            ],
            say: { text: '10 of the 12 multiplies gave 0', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: '9 coins saved',
      tone: 'teal',
      body: [
        'Shelf 4: 3 items × 2 coins off = 6. Shelf 8: 1 item × 3 coins off = 3. Total: [[green|9 coins]], the same as the main way.',
        'The walk did 12 multiplies to find it. The two fingers on packed pairs did only 2 multiplies.',
      ],
      note: 'Answer: 9.',
      scene: {
        kind: 'array',
        headline: 'The savings row, read off',
        rows: [{ label: 'saved', values: saved }],
        frames: [
          {
            hint: 'Only shelves 4 and 8 saved anything: 6 + 3 = 9.',
            marks: [
              { from: 4, tone: 'green', style: 'fill' },
              { from: 8, tone: 'green', style: 'fill' },
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 5, to: 7, tone: 'faint', style: 'cross' },
              { from: 9, to: 11, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'total', value: '6 + 3 = 9', tone: 'green' }],
            say: { text: 'crossed out: shelves that were multiplied for 0', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'when',
      label: 'When it wins',
      title: 'Mostly empty, or mostly full?',
      tone: 'purple',
      body: [
        'On this aisle most shelves are 0, so the packed pairs win: the fingers made 5 compares, while the walk made 12 multiplies.',
        'Now picture a basket and coupons where **nearly every shelf** is non-zero. Packing would keep almost everything anyway, plus a shelf number for each. Then the plain walk is just as fast and simpler.',
      ],
      note: 'Big lists that are mostly 0 are where packing pays off: a million shelves, three items.',
      scene: {
        kind: 'cards',
        headline: 'Which way fits the lists?',
        cards: [
          {
            title: 'Mostly zeros',
            lines: ['like this aisle', 'walk: 12 multiplies', 'fingers: 5 compares'],
            value: 'pack',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Mostly full',
            lines: ['nearly every shelf counts', 'both do about n steps', 'boxes are simpler'],
            value: 'walk',
            tone: 'green',
            icon: 'shelf',
          },
        ],
        footer: 'The walk always costs n, however few shelves matter.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'A SparseVector here is just its whole list, values. DotProduct walks index from 0 up to the length of the shorter list and adds up every product.',
        'In the costs below, n is the number of shelves.',
      ],
      note: 'append([]int(nil), nums...) copies the boxes, so changing nums later can’t change the vector.',
      scene: {
        kind: 'code',
        code: 'type SparseVector struct {\n\tvalues []int\n}\n\nfunc Constructor(nums []int) SparseVector {\n\treturn SparseVector{values: append([]int(nil), nums...)}\n}\n\nfunc (sv *SparseVector) DotProduct(vec SparseVector) int {\n\tlength := len(sv.values)\n\tif len(vec.values) < length {\n\t\tlength = len(vec.values)\n\t}\n\ttotal := 0\n\tfor index := 0; index < length; index++ {\n\t\ttotal += sv.values[index] * vec.values[index]\n\t}\n\treturn total\n}\n',
        notes: [
          {
            match: 'values []int',
            note: 'every box, zeros included',
            tone: 'green',
            role: 'setup',
            why: 'Keeping all n boxes means shelf i is simply box i — no shelf numbers to store, but zeros take room too.',
          },
          {
            match: 'return SparseVector{values: append([]int(nil), nums...)}',
            note: 'a full copy of the list',
            tone: 'green',
            role: 'result',
            why: 'Copying keeps the vector safe if the caller changes nums later; nothing is packed or skipped.',
          },
          {
            match: 'length := len(sv.values)',
            note: 'how many shelves to walk',
            tone: 'purple',
            role: 'setup',
            why: 'Both lists line up box by box, so the walk just needs to know where to stop.',
          },
          {
            match: 'if len(vec.values) < length {',
            note: 'other list shorter? stop at its end',
            tone: 'purple',
            role: 'guard',
            why: 'Reading past the shorter list would crash; the aisle has 12 shelves in both here.',
          },
          {
            match: 'length = len(vec.values)',
            note: 'walk only the shared shelves',
            tone: 'purple',
            role: 'update',
            why: 'The walk stops where either list ends.',
          },
          {
            match: 'total := 0',
            note: 'savings start at 0',
            tone: 'purple',
            role: 'setup',
            why: "Each shelf's savings are added onto this running total.",
          },
          {
            match: 'for index := 0; index < length; index++ {',
            note: 'every shelf, one by one',
            tone: 'orange',
            role: 'loop',
            why: 'All 12 shelves are visited, even the empty ones — this is the n multiplies the packed pairs avoid.',
          },
          {
            match: 'total += sv.values[index] * vec.values[index]',
            note: 'items × coins off, even when it is 0',
            tone: 'green',
            role: 'update',
            why: "Box i of both lists is the same shelf, so multiplying them gives that shelf's savings directly.",
          },
          {
            match: 'return total',
            note: 'the total savings',
            tone: 'green',
            role: 'result',
            why: '6 + 3 = 9 coins, the same as the main way, after 12 multiplies instead of 2.',
          },
        ],
        cost: {
          time: 'copy n boxes, then one multiply per shelf → O(n)',
          space: 'all n boxes kept for each list → O(n)',
        },
      },
    },
  ],
};

export default spec;
