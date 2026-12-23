import type { SpecStep } from '../../../../spec/scribbleSpec';
import { products, filled, below, table } from './brute-force-subarray-productsShared';

export const stepsPart2: SpecStep[] = [
  {
    id: 'the-rest',
    label: 'The other rows',
    title: 'Four more first cards',
    tone: 'teal',
    body: [
      'The last four rows start at 3, −2, 0 and 4. Each row is shorter than the one above — fewer cards are left to stretch over.',
      'None of them gets past [[pink|60]]. The best a later row manages is the lonely 4 at the end.',
    ],
    note: '6 + 5 + 4 + 3 + 2 + 1 = 21 runs in all.',
    scene: {
      ...table,
      headline: 'Rows ‘3’, ‘−2’, ‘0’ and ‘4’',
      cells: filled(11),
      frames: [
        {
          hint: 'Two rows done, 10 runs to go. best is 60.',
          marks: [...below, { r: 0, c: 3, tone: 'pink', style: 'ring' }],
          board: [
            { label: 'runs done', value: '11 of 21', tone: 'teal' },
            { label: 'best', value: '60', tone: 'pink' },
          ],
        },
        {
          hint: 'Start card 3: run 3 = 3.',
          values: filled(12),
          marks: [
            ...below,
            { r: 0, c: 3, tone: 'pink', style: 'ring' },
            { r: 2, c: 2, tone: 'teal', style: 'fill' },
          ],
          board: [
            { label: 'start', value: '3', tone: 'blue' },
            { label: 'product', value: '3', tone: 'orange' },
            { label: 'best', value: '60', tone: 'pink' },
          ],
        },
        {
          hint: 'Stretch to −2: 3 × −2 = −6.',
          values: filled(13),
          marks: [
            ...below,
            { r: 0, c: 3, tone: 'pink', style: 'ring' },
            { r: 2, c: 2, c2: 3, tone: 'teal', style: 'fill' },
          ],
          arrows: [{ from: [2, 2], to: [2, 3], tone: 'orange', label: '× −2' }],
          board: [
            { label: 'start', value: '3', tone: 'blue' },
            { label: 'product', value: '−6', tone: 'orange' },
            { label: 'best', value: '60', tone: 'pink' },
          ],
        },
        {
          hint: 'Stretch to 0: −6 × 0 = 0.',
          values: filled(14),
          marks: [
            ...below,
            { r: 0, c: 3, tone: 'pink', style: 'ring' },
            { r: 2, c: 2, c2: 4, tone: 'teal', style: 'fill' },
          ],
          board: [
            { label: 'start', value: '3', tone: 'blue' },
            { label: 'product', value: '0', tone: 'orange' },
            { label: 'best', value: '60', tone: 'pink' },
          ],
        },
        {
          hint: 'Stretch to 4: 0 × 4 = 0. Done with start card 3.',
          values: filled(15),
          marks: [
            ...below,
            { r: 0, c: 3, tone: 'pink', style: 'ring' },
            { r: 2, c: 2, c2: 5, tone: 'teal', style: 'fill' },
          ],
          board: [
            { label: 'start', value: '3', tone: 'blue' },
            { label: 'product', value: '0', tone: 'orange' },
            { label: 'best', value: '60', tone: 'pink' },
          ],
        },
        {
          hint: 'Start card −2: run −2 = −2.',
          values: filled(16),
          marks: [
            ...below,
            { r: 0, c: 3, tone: 'pink', style: 'ring' },
            { r: 3, c: 3, tone: 'teal', style: 'fill' },
          ],
          board: [
            { label: 'start', value: '−2', tone: 'blue' },
            { label: 'product', value: '−2', tone: 'orange' },
            { label: 'best', value: '60', tone: 'pink' },
          ],
        },
        {
          hint: 'Stretch to 0: −2 × 0 = 0.',
          values: filled(17),
          marks: [
            ...below,
            { r: 0, c: 3, tone: 'pink', style: 'ring' },
            { r: 3, c: 3, c2: 4, tone: 'teal', style: 'fill' },
          ],
          board: [
            { label: 'start', value: '−2', tone: 'blue' },
            { label: 'product', value: '0', tone: 'orange' },
            { label: 'best', value: '60', tone: 'pink' },
          ],
        },
        {
          hint: 'Stretch to 4: 0 × 4 = 0. Done with start card −2.',
          values: filled(18),
          marks: [
            ...below,
            { r: 0, c: 3, tone: 'pink', style: 'ring' },
            { r: 3, c: 3, c2: 5, tone: 'teal', style: 'fill' },
          ],
          board: [
            { label: 'start', value: '−2', tone: 'blue' },
            { label: 'product', value: '0', tone: 'orange' },
            { label: 'best', value: '60', tone: 'pink' },
          ],
        },
        {
          hint: 'Start card 0: run 0 = 0.',
          values: filled(19),
          marks: [
            ...below,
            { r: 0, c: 3, tone: 'pink', style: 'ring' },
            { r: 4, c: 4, tone: 'teal', style: 'fill' },
          ],
          board: [
            { label: 'start', value: '0', tone: 'blue' },
            { label: 'product', value: '0', tone: 'orange' },
            { label: 'best', value: '60', tone: 'pink' },
          ],
        },
        {
          hint: 'Stretch to 4: 0 × 4 = 0. Done with start card 0.',
          values: filled(20),
          marks: [
            ...below,
            { r: 0, c: 3, tone: 'pink', style: 'ring' },
            { r: 4, c: 4, c2: 5, tone: 'teal', style: 'fill' },
          ],
          board: [
            { label: 'start', value: '0', tone: 'blue' },
            { label: 'product', value: '0', tone: 'orange' },
            { label: 'best', value: '60', tone: 'pink' },
          ],
        },
        {
          hint: 'Start card 4: run 4 = 4. Not more than 60. All 21 runs tried.',
          values: filled(21),
          marks: [
            ...below,
            { r: 0, c: 3, tone: 'pink', style: 'ring' },
            { r: 5, c: 5, tone: 'teal', style: 'fill' },
          ],
          board: [
            { label: 'start', value: '4', tone: 'blue' },
            { label: 'product', value: '4', tone: 'orange' },
            { label: 'best', value: '60', tone: 'pink' },
          ],
          say: { text: 'return 60', tone: 'pink' },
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
      'The biggest box in the whole table is [[pink|60]]: row ‘2’, column ‘−2’ — the run 2 × −5 × 3 × −2. It is the same best score the max-and-min walk finds.',
    ],
    note: 'Answer: 60. 21 boxes filled, one multiplication each.',
    scene: {
      ...table,
      headline: 'The biggest box in the table',
      cells: products,
      frames: [
        {
          hint: '60 in row ‘2’, column ‘−2’: the first four cards. No other box beats it.',
          marks: [
            ...below,
            { r: 0, c: 3, tone: 'pink', style: 'fill' },
            { r: 0, c: 3, tone: 'pink', style: 'ring' },
          ],
          board: [{ label: 'answer', value: '60', tone: 'pink' }],
          say: { text: '2 × −5 × 3 × −2 = 60 ✓', tone: 'green' },
        },
      ],
    },
  },
  {
    id: 'cost',
    label: 'How many runs',
    title: 'The table grows fast',
    tone: 'red',
    body: [
      'Each box costs one multiplication, but the number of boxes is about n × n ÷ 2. Six cards is easy; ten thousand is not.',
      'The memory stays tiny, though: just product and best.',
    ],
    note: 'The max-and-min walk does one step per card instead.',
    scene: {
      kind: 'growth',
      headline: 'Runs to try',
      rows: [
        { left: '6 cards', right: '21 runs' },
        { left: '100 cards', right: '5,050 runs' },
        { left: '10,000 cards', right: '~50 million' },
      ],
      mood: 'worried',
      footer: 'Max and min: one walk along the cards.',
    },
  },
  {
    id: 'code',
    label: 'Doodles → code',
    title: 'From doodles to Go',
    tone: 'blue',
    body: [
      'The outer loop picks a row (the first card); the inner loop walks right along it, multiplying in one card per box.',
    ],
    note: 'No table is stored: each box’s product lives in one number and is gone after.',
    scene: {
      kind: 'code',
      code: 'func maxProductOfSubarray(nums []int) int {\n\tif len(nums) == 0 {\n\t\treturn 0\n\t}\n\tbest := nums[0]\n\tfor start := 0; start < len(nums); start++ {\n\t\tproduct := 1\n\t\tfor end := start; end < len(nums); end++ {\n\t\t\tproduct *= nums[end]\n\t\t\tif product > best {\n\t\t\t\tbest = product\n\t\t\t}\n\t\t}\n\t}\n\treturn best\n}\n',
      notes: [
        {
          match: 'if len(nums) == 0',
          note: 'no cards: score 0',
          tone: 'teal',
          role: 'guard',
          why: 'best starts from the first card, so an empty deal must be handled before reading it.',
        },
        {
          match: 'return 0',
          note: 'no run to pick',
          tone: 'teal',
          role: 'result',
          why: 'With no cards there is no run, so the score is 0.',
        },
        {
          match: 'best := nums[0]',
          note: 'best so far: the first card alone',
          tone: 'pink',
          role: 'setup',
          why: 'Starting from a real run (not 0) keeps the answer right even when every product is negative.',
        },
        {
          match: 'start := 0; start < len(nums)',
          note: 'each row: pick the first card',
          tone: 'blue',
          role: 'loop',
          why: 'Every card gets a turn as the start of a run, so no run can be missed — no max/min swapping needed.',
        },
        {
          match: 'product := 1',
          note: 'no cards yet: product 1',
          tone: 'orange',
          role: 'setup',
          why: '1 is the "do nothing" number for multiplying, so a fresh row starts from it.',
        },
        {
          match: 'end := start; end < len(nums)',
          note: 'stretch right, one card at a time',
          tone: 'green',
          role: 'loop',
          why: 'Each step makes the run one card longer, so the row visits every run starting here.',
        },
        {
          match: 'product *= nums[end]',
          note: 'one more card: multiply once',
          tone: 'orange',
          role: 'update',
          why: 'The longer run is the shorter run times one new card, so each box costs just one multiplication.',
        },
        {
          match: 'if product > best',
          note: 'a new record?',
          tone: 'pink',
          role: 'compare',
          why: 'Minus cards and zeros need no special care: the product is just compared like any number.',
        },
        {
          match: 'best = product',
          note: 'keep the record: 60',
          tone: 'pink',
          role: 'update',
          why: 'In row ‘2’ (the first row) the run 2 × −5 × 3 × −2 makes 60, and no later box beats it.',
        },
        {
          match: 'return best',
          note: 'the biggest box in the table',
          tone: 'pink',
          role: 'result',
          why: 'All 21 runs were tried, so best is the biggest product of any run: 60.',
        },
      ],
      cost: {
        time: 'about n × n ÷ 2 runs, one multiply each → O(n²)',
        space: 'just product and best → O(1)',
      },
    },
  },
];
