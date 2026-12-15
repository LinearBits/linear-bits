import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: basket  = [0,2,0,0,3,0,0,0,1,0,0,0] → pairs 1:2 4:3 8:1
 *          coupons = [0,0,4,0,2,0,5,0,3,0,0,6] → pairs 2:4 4:2 6:5 8:3 11:6
 * dotProduct, from the catalog solution:
 *   (1 vs 2) i++ · (4 vs 2) j++ · (4 = 4) +3×2 = 6 · (8 vs 6) j++ · (8 = 8) +1×3 = 9 ·
 *   i runs off the basket list → stop. Answer 9 (shelf products 0 0 0 0 6 0 0 0 3 0 0 0).
 */

const basket = [0, 2, 0, 0, 3, 0, 0, 0, 1, 0, 0, 0];
const coupons = [0, 0, 4, 0, 2, 0, 5, 0, 3, 0, 0, 6];
const saved = basket.map((n, shelf) => n * (coupons[shelf] ?? 0));
const basketPairs = ['1:2', '4:3', '8:1'];
const couponPairs = ['2:4', '4:2', '6:5', '8:3', '11:6'];
const _ = '';

type Pointer = NonNullable<ArrayFrame['pointers']>[number];
const fingers = (i: number, j: number): Pointer[] => [
  { row: 0, at: i, label: 'i', tone: 'blue' },
  { row: 1, at: j, label: 'j', tone: 'orange' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-dot-product-of-two-sparse-vectors',
  title: 'How sparse dot products work',
  kicker: 'A basket list, a coupon sheet, and two fingers that only move forward',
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
        footer: 'Savings = items × coins off, added up shelf by shelf.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The machine has two buttons',
      tone: 'blue',
      body: [
        '[[green|SparseVector(nums)]] takes one long list and packs it, keeping only the boxes that are not 0.',
        '[[purple|dotProduct(vec)]] takes two packed lists, multiplies them shelf by shelf, and adds it all up. Here: your total savings.',
      ],
      note: 'We press SparseVector twice (basket, then coupons), then basket.dotProduct(coupons) once.',
      scene: {
        kind: 'cards',
        headline: 'Pack each list, then multiply',
        cards: [
          {
            title: 'SparseVector',
            lines: ['SparseVector(nums)', 'packs one long list', 'keeps only non-zeros'],
            tone: 'green',
            icon: 'scroll',
          },
          {
            title: 'dotProduct(vec)',
            lines: ['multiply partners', 'on the same shelf', 'add them all up'],
            tone: 'purple',
            icon: 'coin',
          },
        ],
        footer: 'dotProduct should be fast even for a million shelves.',
      },
    },
    {
      id: 'slow-way',
      label: 'The slow way',
      title: 'Multiply every shelf?',
      tone: 'pink',
      body: [
        'Idea 1: walk all 12 shelves, multiply basket × coupon on each one, and add.',
        'But 10 of the 12 products are 0 × something = 0. A real shop might have a million shelves, and you still take only 3 kinds of item.',
      ],
      note: '0 × anything = 0. Every one of those multiplies is wasted work.',
      scene: {
        kind: 'growth',
        headline: 'Multiplies, nearly all of them 0',
        rows: [
          { left: '12 shelves', right: '12 multiplies' },
          { left: '1,000 shelves', right: '1,000 multiplies' },
          { left: '1 million', right: '1 million multiplies' },
        ],
        mood: 'worried',
        footer: 'Even if your basket holds only 3 kinds of item.',
      },
    },
    {
      id: 'pack',
      label: 'Pack the lists',
      title: 'Write down only the non-zeros',
      tone: 'green',
      body: [
        'Smart idea, part 1: SparseVector skips every 0 and keeps the rest as **shelf:value** pairs, in shelf order.',
        '1:2 means “shelf 1, value 2”. The small numbers under the long row are the shelf numbers.',
      ],
      note: 'A list that is mostly zeros is called **sparse**. Packing it saves room and time.',
      scene: {
        kind: 'array',
        headline: 'Pack a long list into pairs',
        rows: [
          { label: 'list', values: basket },
          { label: 'packed', values: [...basketPairs, _, _], showIndex: false },
        ],
        frames: [
          {
            hint: 'SparseVector(basket): 9 zeros are dropped. Shelves 1, 4 and 8 become 3 pairs.',
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 2, to: 3, tone: 'faint', style: 'cross' },
              { from: 5, to: 7, tone: 'faint', style: 'cross' },
              { from: 9, to: 11, tone: 'faint', style: 'cross' },
            ],
            links: [
              { from: [0, 1], to: [1, 0], tone: 'blue' },
              { from: [0, 4], to: [1, 1], tone: 'blue' },
              { from: [0, 8], to: [1, 2], tone: 'blue' },
            ],
            board: [
              { label: 'call', value: 'SparseVector', tone: 'blue' },
              { label: 'gives', value: '3 pairs', tone: 'blue' },
            ],
          },
          {
            hint: 'SparseVector(coupons): 7 zeros dropped, 5 pairs kept. Shelf 11 becomes 11:6.',
            values: [coupons, couponPairs],
            fresh: true,
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 5, tone: 'faint', style: 'cross' },
              { from: 7, tone: 'faint', style: 'cross' },
              { from: 9, to: 10, tone: 'faint', style: 'cross' },
            ],
            links: [
              { from: [0, 2], to: [1, 0], tone: 'orange' },
              { from: [0, 4], to: [1, 1], tone: 'orange' },
              { from: [0, 6], to: [1, 2], tone: 'orange' },
              { from: [0, 8], to: [1, 3], tone: 'orange' },
              { from: [0, 11], to: [1, 4], tone: 'orange' },
            ],
            board: [
              { label: 'call', value: 'SparseVector', tone: 'orange' },
              { label: 'gives', value: '5 pairs', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-fingers',
      label: 'Two fingers',
      title: 'One finger on each packed list',
      tone: 'purple',
      body: [
        'Smart idea, part 2: put finger [[blue|i]] on the basket pairs and finger [[orange|j]] on the coupon pairs. Compare their shelf numbers.',
        'Both lists are in shelf order, and fingers only move forward. If one finger is on a smaller shelf, the other finger is already past it: that shelf saves nothing. Step it on.',
      ],
      note: 'This is called a two-pointer walk. Each finger visits each pair once.',
      scene: {
        kind: 'cards',
        headline: 'Compare the two shelf numbers',
        cards: [
          {
            title: 'Same shelf',
            lines: ['multiply them', 'add to savings', 'step both'],
            value: '×',
            tone: 'green',
            wins: true,
          },
          {
            title: 'Basket lower',
            lines: ['no coupon for it', 'step i'],
            value: 'i + 1',
            tone: 'blue',
          },
          {
            title: 'Coupon lower',
            lines: ['nobody bought it', 'step j'],
            value: 'j + 1',
            tone: 'orange',
          },
        ],
        footer: 'Stop as soon as either finger runs off its list.',
      },
    },
    {
      id: 'walk',
      label: 'The fingers walk',
      title: 'basket.dotProduct(coupons)',
      tone: 'orange',
      body: [
        'One press of dotProduct. Inside, [[blue|i]] walks the basket pairs and [[orange|j]] walks the coupon pairs. Each frame is one compare.',
        'When the shelves match, a [[green|green]] arrow multiplies the pair and adds it to the savings.',
      ],
      note: 'The small numbers under the pairs are positions in each packed list: where i and j point.',
      scene: {
        kind: 'array',
        headline: 'Shelf numbers decide who steps',
        rows: [
          { label: 'basket', values: basketPairs },
          { label: 'coupons', values: couponPairs },
        ],
        frames: [
          {
            hint: 'i is on shelf 1, j is on shelf 2. 1 < 2: shelf 1 has no coupon. Step i.',
            pointers: fingers(0, 0),
            marks: [{ row: 0, from: 0, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'call', value: 'dotProduct(coupons)', tone: 'purple' },
              { label: 'savings', value: '0' },
            ],
          },
          {
            hint: 'i is on shelf 4, j is on shelf 2. 4 > 2: nobody bought shelf 2. Step j.',
            pointers: fingers(1, 0),
            marks: [{ row: 1, from: 0, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'call', value: 'dotProduct(coupons)', tone: 'purple' },
              { label: 'savings', value: '0' },
            ],
          },
          {
            hint: 'Both on shelf 4! 3 items × 2 coins off = 6. Savings 6. Step both.',
            pointers: fingers(1, 1),
            marks: [
              { row: 0, from: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'dotProduct(coupons)', tone: 'purple' },
              { label: 'savings', value: '0 + 6 = 6', tone: 'green' },
            ],
            say: { text: 'shelf 4: 3 items × 2 coins off = 6', tone: 'green' },
          },
          {
            hint: 'i is on shelf 8, j is on shelf 6. 8 > 6: nobody bought shelf 6. Step j.',
            pointers: fingers(2, 2),
            marks: [{ row: 1, from: 2, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'call', value: 'dotProduct(coupons)', tone: 'purple' },
              { label: 'savings', value: '6' },
            ],
          },
          {
            hint: 'Both on shelf 8! 1 item × 3 coins off = 3. Savings 6 + 3 = 9. Step both.',
            pointers: fingers(2, 3),
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
            ],
            links: [{ from: [0, 2], to: [1, 3], tone: 'green', label: '1 × 3' }],
            board: [
              { label: 'call', value: 'dotProduct(coupons)', tone: 'purple' },
              { label: 'savings', value: '6 + 3 = 9', tone: 'green' },
            ],
          },
          {
            hint: 'i ran off the end of the basket list. Stop! Coupon 11:6 is never even looked at.',
            pointers: fingers(3, 4),
            marks: [{ row: 1, from: 4, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'call', value: 'dotProduct(coupons)', tone: 'purple' },
              { label: 'gives', value: '9', tone: 'green' },
            ],
            say: { text: 'no more basket items → no more savings', tone: 'green' },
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
        'Shelf 4: 3 items × 2 coins off = 6. Shelf 8: 1 item × 3 coins off = 3. Total: [[green|9 coins]].',
        'The long way does 12 multiplies to get the same 9. The fingers did 5 compares and only 2 multiplies.',
      ],
      note: 'Answer: 9.',
      scene: {
        kind: 'array',
        headline: 'Check it the long way',
        rows: [
          { label: 'basket', values: basket },
          { label: 'coupons', values: coupons },
          { label: 'saved', values: saved },
        ],
        frames: [
          {
            hint: 'Only shelves 4 and 8 are non-zero in both rows. Every other shelf saves 0.',
            marks: [
              { row: 0, from: 4, tone: 'blue', style: 'ring' },
              { row: 0, from: 8, tone: 'blue', style: 'ring' },
              { row: 1, from: 4, tone: 'orange', style: 'ring' },
              { row: 1, from: 8, tone: 'orange', style: 'ring' },
              { row: 2, from: 4, tone: 'green', style: 'fill' },
              { row: 2, from: 8, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'savings', value: '6 + 3 = 9', tone: 'green' }],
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
        'A SparseVector is its packed list: pairs of [shelf, value]. DotProduct is the two-finger walk, with i on this list and j on the other one.',
        'In the costs below, n is the number of shelves, and a and b are how many pairs each packed list kept (3 and 5 here).',
      ],
      note: 'Because the pairs are built in shelf order, the fingers never need to go back.',
      scene: {
        kind: 'code',
        code: 'type SparseVector struct {\n\tpairs [][2]int\n}\n\nfunc Constructor(nums []int) SparseVector {\n\tvar pairs [][2]int\n\tfor i, v := range nums {\n\t\tif v != 0 {\n\t\t\tpairs = append(pairs, [2]int{i, v})\n\t\t}\n\t}\n\treturn SparseVector{pairs}\n}\n\nfunc (sv *SparseVector) DotProduct(vec SparseVector) int {\n\tres, i, j := 0, 0, 0\n\tfor i < len(sv.pairs) && j < len(vec.pairs) {\n\t\tif sv.pairs[i][0] == vec.pairs[j][0] {\n\t\t\tres += sv.pairs[i][1] * vec.pairs[j][1]\n\t\t\ti++\n\t\t\tj++\n\t\t} else if sv.pairs[i][0] < vec.pairs[j][0] {\n\t\t\ti++\n\t\t} else {\n\t\t\tj++\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'pairs [][2]int',
            note: 'the packed list: [shelf, value] pairs',
            tone: 'green',
            role: 'setup',
            why: 'Most shelves are 0, so keeping only non-zero pairs makes the list short.',
          },
          {
            match: 'var pairs [][2]int',
            note: 'start an empty packed list',
            tone: 'green',
            role: 'setup',
            why: 'Pairs are added only for shelves that hold something.',
          },
          {
            match: 'for i, v := range nums {',
            note: 'walk the long list once, in order',
            tone: 'green',
            role: 'loop',
            why: 'Walking in order keeps the pairs sorted by shelf, which the two fingers need.',
          },
          {
            match: 'if v != 0 {',
            note: 'zeros are never written down',
            tone: 'red',
            role: 'guard',
            why: 'A zero times anything is zero, so it can never add to the savings.',
          },
          {
            match: 'pairs = append(pairs, [2]int{i, v})',
            note: 'keep shelf:value',
            tone: 'green',
            role: 'push',
            why: 'The shelf number is kept so two lists can be lined up later — basket 4:3.',
          },
          {
            match: 'return SparseVector{pairs}',
            note: 'the packed vector',
            tone: 'green',
            role: 'result',
            why: 'The basket packs to 3 pairs instead of 12 shelves.',
          },
          {
            match: 'res, i, j := 0, 0, 0',
            note: 'savings 0; both fingers at the start',
            tone: 'purple',
            role: 'setup',
            why: 'i walks the basket pairs, j the coupon pairs, both from the front.',
          },
          {
            match: 'for i < len(sv.pairs) && j < len(vec.pairs) {',
            note: 'stop when either finger runs off',
            tone: 'purple',
            role: 'loop',
            why: 'Once one list ends, no shelf left can be non-zero in both — coupon 11:6 is never read.',
          },
          {
            match: 'if sv.pairs[i][0] == vec.pairs[j][0] {',
            note: 'same shelf?',
            tone: 'green',
            role: 'compare',
            why: 'Only a shelf in both lists adds savings: shelves 4 and 8.',
          },
          {
            match: 'res += sv.pairs[i][1] * vec.pairs[j][1]',
            note: 'items × coins off, add to savings',
            tone: 'green',
            role: 'update',
            why: 'Shelf 4 gives 3 × 2 = 6, shelf 8 gives 1 × 3 = 3.',
          },
          {
            match: 'i++',
            note: 'step both fingers: i…',
            tone: 'green',
            role: 'move',
            why: 'This shelf is done in both lists.',
          },
          {
            match: 'j++',
            note: '…and j',
            tone: 'green',
            role: 'move',
            why: 'Both fingers move on to their next shelf.',
          },
          {
            match: '} else if sv.pairs[i][0] < vec.pairs[j][0] {',
            note: 'basket lower: no coupon',
            tone: 'blue',
            role: 'compare',
            why: 'Shelf 1 is smaller than coupon shelf 2, so shelf 1 has no coupon at all.',
          },
          {
            match: 'i++',
            note: 'step i',
            tone: 'blue',
            role: 'move',
            why: 'Move the smaller finger so the two can meet on a shared shelf.',
          },
          {
            match: '} else {',
            note: 'coupon lower: nobody bought it',
            tone: 'orange',
            role: 'branch',
            why: 'Coupon shelf 2 is below basket shelf 4, so nobody bought shelf 2.',
          },
          {
            match: 'j++',
            note: 'step j',
            tone: 'orange',
            role: 'move',
            why: 'The coupon finger catches up.',
          },
          {
            match: 'return res',
            note: 'the total savings',
            tone: 'green',
            role: 'result',
            why: '6 + 3 = 9 coins saved.',
          },
        ],
        cost: {
          time: 'pack: O(n) · dotProduct: each pair once → O(a + b)',
          space: 'only the non-zero pairs are kept → O(a + b)',
        },
      },
    },
  ],
};

export default spec;
