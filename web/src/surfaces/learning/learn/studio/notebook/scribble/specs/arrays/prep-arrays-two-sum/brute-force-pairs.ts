import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: prices [3, 8, 4, 6, 1], target 10 → [2, 3] (same shelf as the main explainer).
 * Instrumented Go trace, pairs in the order the two loops try them:
 *   (0,1) 3+8=11  (0,2) 3+4=7  (0,3) 3+6=9  (0,4) 3+1=4
 *   (1,2) 8+4=12  (1,3) 8+6=14  (1,4) 8+1=9
 *   (2,3) 4+6=10 ✓ → return [2, 3] after 8 of the 10 pairs; (2,4) and (3,4) are never tried.
 */

const nums = [3, 8, 4, 6, 1];
const o = '·';
const q = '?';

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-two-sum',
  solution: {
    approachId: 'brute-force-pairs',
    label: 'Brute-force pairs',
    file: 'variants/brute-force.go',
  },
  title: 'Two Sum by trying every pair',
  kicker: 'A gift card worth 10, five price tags, and two patient fingers',
  steps: [
    {
      id: 'story',
      label: 'The gift card',
      title: 'Spend it exactly',
      tone: 'teal',
      body: [
        'You have a gift card worth exactly [[teal|10 coins]], and it only works if you spend all of it on [[orange|two different items]].',
        'The shelf has five price tags: 3, 8, 4, 6, 1. Which two add up to 10?',
      ],
      note: 'Answer with the two **positions** (indexes) of the prices, not the prices.',
      scene: {
        kind: 'story',
        headline: 'Which two prices make exactly 10?',
        props: [
          { icon: 'ticket', label: 'Gift card', sub: 'worth 10', tone: 'teal', badge: '10' },
          { icon: 'shelf', label: 'Five prices', sub: '3 8 4 6 1', tone: 'orange' },
          { icon: 'magnifier', label: 'Find two', sub: 'that add to 10', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'spend on…', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: simply try every pair, in order.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A notebook, or just try them all?',
      tone: 'pink',
      body: [
        'The main way walks the shelf once and keeps a **notebook** of the prices already seen, so each price asks one quick question: is my partner written down?',
        'This way needs no notebook at all. [[blue|Hold]] one price, [[orange|add]] it to every price after it, and stop at the first pair that makes 10. Easy to trust, but the pairs pile up fast.',
      ],
      note: 'Notebook: fast, but it stores up to n prices. Every pair: slow, but only two fingers.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to search',
        cards: [
          {
            title: 'Keep a notebook',
            lines: ['walk the shelf once', 'ask: is my partner', 'already written down?'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Try every pair',
            lines: ['hold one price', 'add every price after it', 'no notebook needed'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Slower on a big shelf, but it needs no extra memory.',
      },
    },
    {
      id: 'every-pair',
      label: 'Every pair once',
      title: 'Each pair gets one box',
      tone: 'orange',
      body: [
        'Write the prices down the side and along the top. Each box is one **pair**: its row’s price plus its column’s price.',
        'But 8 + 3 is the same pair as 3 + 8, and a price can’t pair with itself. So only the boxes [[orange|above the diagonal]] count: the right finger always starts **just after** the left one.',
      ],
      note: 'n prices make n × (n − 1) ÷ 2 pairs: 5 prices → 10 boxes.',
      scene: {
        kind: 'grid',
        headline: 'Row price + column price',
        rowLabels: ['3', '8', '4', '6', '1'],
        colLabels: ['3', '8', '4', '6', '1'],
        cells: [
          [o, q, q, q, q],
          [o, o, q, q, q],
          [o, o, o, q, q],
          [o, o, o, o, q],
          [o, o, o, o, o],
        ],
        frames: [
          {
            hint: 'Each ? box is one pair still to try. 5 prices make 10 of them.',
            marks: [
              { r: 0, c: 1, c2: 4, tone: 'orange', style: 'fill' },
              { r: 1, c: 2, c2: 4, tone: 'orange', style: 'fill' },
              { r: 2, c: 3, c2: 4, tone: 'orange', style: 'fill' },
              { r: 3, c: 4, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'pairs', value: '10', tone: 'orange' }],
          },
          {
            hint: 'On and below the diagonal: a price with itself, or a pair already above. Skip them.',
            marks: [
              { r: 0, c: 1, c2: 4, tone: 'orange', style: 'fill' },
              { r: 1, c: 2, c2: 4, tone: 'orange', style: 'fill' },
              { r: 2, c: 3, c2: 4, tone: 'orange', style: 'fill' },
              { r: 3, c: 4, tone: 'orange', style: 'fill' },
              { r: 0, c: 0, tone: 'faint', style: 'cross' },
              { r: 1, c: 0, c2: 1, tone: 'faint', style: 'cross' },
              { r: 2, c: 0, c2: 2, tone: 'faint', style: 'cross' },
              { r: 3, c: 0, c2: 3, tone: 'faint', style: 'cross' },
              { r: 4, c: 0, c2: 4, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'pairs', value: '10', tone: 'orange' }],
            say: { text: '8 + 3 is the same pair as 3 + 8', tone: 'faint' },
          },
          {
            hint: 'The code reads the boxes row by row, left to right, and stops at the first 10.',
            marks: [
              { r: 0, c: 1, c2: 4, tone: 'orange', style: 'fill' },
              { r: 1, c: 2, c2: 4, tone: 'orange', style: 'fill' },
              { r: 2, c: 3, c2: 4, tone: 'orange', style: 'fill' },
              { r: 3, c: 4, tone: 'orange', style: 'fill' },
            ],
            path: {
              cells: [
                [0, 1],
                [0, 2],
                [0, 3],
                [0, 4],
                [1, 2],
                [1, 3],
                [1, 4],
                [2, 3],
                [2, 4],
                [3, 4],
              ],
              tone: 'blue',
            },
            board: [{ label: 'order', value: 'row by row', tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Try the pairs',
      title: 'Hold one, try every one after it',
      tone: 'green',
      body: [
        'Finger [[blue|left]] holds a price. Finger [[orange|right]] tries every price after it, one by one.',
        'When right runs off the end, left moves on one step and right starts again just after it. Press play to watch.',
      ],
      note: 'The first pair that makes 10 is returned at once.',
      scene: {
        kind: 'array',
        headline: 'Target 10',
        rows: [{ label: 'prices', values: nums }],
        frames: [
          {
            hint: 'left = 0, right = 1: 3 + 8 = 11. Not 10, so right moves on.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 1, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 1, tone: 'orange' }],
            board: [
              { label: 'pair', value: '3 + 8 = 11', tone: 'orange' },
              { label: 'tries', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'right = 2: 3 + 4 = 7. Not 10.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 2, tone: 'orange' }],
            board: [
              { label: 'pair', value: '3 + 4 = 7', tone: 'orange' },
              { label: 'tries', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'right = 3: 3 + 6 = 9. Close, but not 10.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 3, tone: 'orange' }],
            board: [
              { label: 'pair', value: '3 + 6 = 9', tone: 'orange' },
              { label: 'tries', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'right = 4: 3 + 1 = 4. That was the last price: the 3 has no partner.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 4, tone: 'orange' }],
            board: [
              { label: 'pair', value: '3 + 1 = 4', tone: 'orange' },
              { label: 'tries', value: '4', tone: 'blue' },
            ],
            say: { text: 'no partner for 3 → left moves on', tone: 'red' },
          },
          {
            hint: 'left = 1 (the 8), and right starts just after it: 8 + 4 = 12.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, tone: 'faint', style: 'cross' }],
            hops: [{ from: 1, to: 2, tone: 'orange' }],
            board: [
              { label: 'pair', value: '8 + 4 = 12', tone: 'orange' },
              { label: 'tries', value: '5', tone: 'blue' },
            ],
          },
          {
            hint: 'right = 3: 8 + 6 = 14. Too much.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, tone: 'faint', style: 'cross' }],
            hops: [{ from: 1, to: 3, tone: 'orange' }],
            board: [
              { label: 'pair', value: '8 + 6 = 14', tone: 'orange' },
              { label: 'tries', value: '6', tone: 'blue' },
            ],
          },
          {
            hint: 'right = 4: 8 + 1 = 9. No partner for the 8 either.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, tone: 'faint', style: 'cross' }],
            hops: [{ from: 1, to: 4, tone: 'orange' }],
            board: [
              { label: 'pair', value: '8 + 1 = 9', tone: 'orange' },
              { label: 'tries', value: '7', tone: 'blue' },
            ],
            say: { text: 'no partner for 8 → left moves on', tone: 'red' },
          },
          {
            hint: 'left = 2 (the 4), right = 3 (the 6): 4 + 6 = 10. Found it!',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, to: 3, tone: 'pink', style: 'ring' },
            ],
            hops: [{ from: 2, to: 3, tone: 'pink' }],
            board: [
              { label: 'pair', value: '4 + 6 = 10', tone: 'pink' },
              { label: 'tries', value: '8', tone: 'blue' },
            ],
            say: { text: 'return [2, 3]', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The eighth try, 4 + 6, makes [[pink|10]]: the prices at indexes **2 and 3**.',
        'The last two pairs, 4 + 1 and 6 + 1, stay **?**: the code returns the moment it finds a match, so it never tries them.',
      ],
      note: 'Answer: [2, 3]. 8 of the 10 pairs tried.',
      scene: {
        kind: 'grid',
        headline: 'The pairs, with their sums',
        rowLabels: ['3', '8', '4', '6', '1'],
        colLabels: ['3', '8', '4', '6', '1'],
        cells: [
          [o, 11, 7, 9, 4],
          [o, o, 12, 14, 9],
          [o, o, o, 10, q],
          [o, o, o, o, q],
          [o, o, o, o, o],
        ],
        frames: [
          {
            hint: 'Seven tries missed. The 10 sits in row 4, column 6: the prices at indexes 2 and 3.',
            marks: [
              { r: 0, c: 1, c2: 4, tone: 'red', style: 'cross' },
              { r: 1, c: 2, c2: 4, tone: 'red', style: 'cross' },
              { r: 2, c: 3, tone: 'pink', style: 'fill' },
              { r: 2, c: 3, tone: 'pink', style: 'ring' },
              { r: 2, c: 4, tone: 'faint', style: 'fill' },
              { r: 3, c: 4, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'answer', value: '[2, 3]', tone: 'pink' },
              { label: 'tries', value: '8 of 10', tone: 'blue' },
            ],
            say: { text: '4 + 6 = 10 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Pairs pile up',
      title: 'Pairs pile up',
      tone: 'purple',
      body: [
        'With n prices there are n × (n − 1) ÷ 2 pairs. Double the shelf and the work goes up about **four times**.',
        'The upside: no notebook. Just two fingers, left and right, however big the shelf gets.',
      ],
      note: 'The notebook way needs at most n looks: 5, 100 or 10,000.',
      scene: {
        kind: 'growth',
        headline: 'Most pairs this way may try',
        rows: [
          { left: '5 prices', right: '10 pairs' },
          { left: '100 prices', right: '4,950 pairs' },
          { left: '10,000 prices', right: '~50 million pairs' },
        ],
        mood: 'worried',
        footer: 'Fine for a small shelf, painful for a big one.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Two loops, one inside the other: the outer loop is finger left, the inner loop is finger right, always starting just after left.',
      ],
      note: 'right := left + 1 is the “above the diagonal” rule: no price pairs with itself, no pair twice.',
      scene: {
        kind: 'code',
        code: 'func twoSum(nums []int, target int) []int {\n\tfor left := 0; left < len(nums); left++ {\n\t\tfor right := left + 1; right < len(nums); right++ {\n\t\t\tif nums[left]+nums[right] == target {\n\t\t\t\treturn []int{left, right}\n\t\t\t}\n\t\t}\n\t}\n\treturn nil\n}\n',
        notes: [
          {
            match: 'left := 0; left < len(nums)',
            note: 'hold one price at a time',
            tone: 'blue',
            role: 'loop',
            why: 'No notebook: each price simply takes a turn being held while its partners are tried.',
          },
          {
            match: 'right := left + 1; right < len(nums)',
            note: 'try every price after it',
            tone: 'orange',
            role: 'loop',
            why: 'Starting after left skips pairing a price with itself and never tries the same pair twice.',
          },
          {
            match: 'if nums[left]+nums[right] == target',
            note: 'do these two make 10?',
            tone: 'teal',
            role: 'compare',
            why: 'Each pair is checked by adding — up to n × (n − 1) ÷ 2 sums, the cost of skipping the notebook.',
          },
          {
            match: 'return []int{left, right}',
            note: 'first match: return both indexes',
            tone: 'pink',
            role: 'result',
            why: 'The 8th try, 4 + 6, makes 10, so [2, 3] comes back and the last two pairs are never tried.',
          },
          {
            match: 'return nil',
            note: 'no pair works',
            tone: 'red',
            role: 'result',
            why: 'If every pair was tried and none made the target, there is no answer to give.',
          },
        ],
        cost: {
          time: 'up to n × (n − 1) ÷ 2 pairs → O(n²)',
          space: 'just two fingers, left and right → O(1)',
        },
      },
    },
  ],
};

export default spec;
