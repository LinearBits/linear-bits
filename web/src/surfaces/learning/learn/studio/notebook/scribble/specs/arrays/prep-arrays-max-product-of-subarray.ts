import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: nums = [2, -5, 3, -2, 0, 4] → 60 (the run 2 × −5 × 3 × −2). */

const cards = [2, -5, 3, -2, 0, 4];
const blank = '';

const walkRows: ArrayScene['rows'] = [
  { label: 'cards', values: cards },
  { label: 'max', values: [2, blank, blank, blank, blank, blank] },
  { label: 'min', values: [2, blank, blank, blank, blank, blank] },
];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-max-product-of-subarray',
  title: 'How Max product of subarray works',
  kicker: 'A row of multiplier cards, where one minus sign flips everything',
  steps: [
    {
      id: 'story',
      label: 'The card game',
      title: 'Multiply a run of cards',
      tone: 'teal',
      body: [
        'A game show deals six [[teal|multiplier cards]] face up: 2, −5, 3, −2, 0, 4. You pick a run of cards **side by side** (no gaps), and your score is all of them multiplied together.',
        'Minus cards flip your score’s sign, and a 0 wipes it out. What is the [[pink|best score]] you can get?',
      ],
      note: 'A run can be a single card, or all six.',
      scene: {
        kind: 'story',
        headline: 'Pick neighbours, multiply them',
        props: [
          { icon: 'cards', label: 'Six cards', sub: '2 −5 3 −2 0 4', tone: 'teal', badge: '6' },
          { icon: 'puzzle', label: 'A run', sub: 'side by side', tone: 'orange' },
          { icon: 'trophy', label: 'Best score', sub: 'biggest product', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pick', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'multiply', tone: 'faint', dashed: true },
        ],
        footer: 'Minus × minus = plus. Anything × 0 = 0.',
      },
    },
    {
      id: 'every-run',
      label: 'Every run?',
      title: 'Try every run?',
      tone: 'pink',
      body: [
        'You could multiply out every possible run and keep the biggest. Six cards have 21 runs — fine. But the runs grow like n × n ÷ 2.',
      ],
      note: 'We want one walk along the cards.',
      scene: {
        kind: 'growth',
        headline: 'How many runs to try?',
        icon: 'cards',
        rows: [
          { left: '6 cards', right: '21 runs' },
          { left: '100 cards', right: '5,050 runs' },
          { left: '10,000 cards', right: '~50 million' },
        ],
        mood: 'worried',
        footer: 'Too many. Let’s walk once and be clever.',
      },
    },
    {
      id: 'best-only',
      label: 'The minus trap',
      title: 'Keeping only the best fails',
      tone: 'red',
      body: [
        'The trick for sums is: at each card, keep the best run that **ends here**. For products, that alone gives the wrong answer.',
        'At the 3, the best run ending there is just 3. But the run 2 × −5 × 3 = [[red|−30]] is the one that matters, because the next card is a minus.',
      ],
      note: 'Keep the worst score too: one minus card turns it into the best.',
      scene: {
        kind: 'cards',
        headline: 'Best only, or best and worst?',
        cards: [
          {
            title: 'Best only',
            lines: ['at 3, keeps 3', 'forgets the −30 run', 'ends with 4 — wrong!'],
            value: '4 ✗',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Best + worst',
            lines: ['keeps 3 and −30', 'a minus card swaps them', '−30 × −2 = 60'],
            value: '60 ✓',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'flip',
      label: 'Minus flips',
      title: 'A minus flips best and worst',
      tone: 'orange',
      body: [
        'Multiplying by a negative number turns the order upside down: the [[green|biggest]] product becomes the most negative, and the most negative becomes the biggest.',
        'So at every card keep two numbers: the [[green|max]] and the [[red|min]] product of a run ending here. A minus card swaps their jobs.',
      ],
      note: 'Today’s worst score can be tomorrow’s best.',
      scene: {
        kind: 'array',
        headline: 'The worst run, times a minus',
        rows: [{ label: 'cards', values: cards }],
        frames: [
          {
            hint: '2 × −5 × 3 = −30, the worst run ending at the 3.',
            marks: [
              { from: 0, to: 2, tone: 'red', style: 'fill' },
              { from: 0, to: 2, tone: 'red', style: 'bracket' },
            ],
            board: [{ label: 'min here', value: '−30', tone: 'red' }],
          },
          {
            hint: 'Times −2: −30 × −2 = 60. The worst just became the best!',
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'fill' },
              { from: 0, to: 3, tone: 'green', style: 'bracket' },
            ],
            hops: [{ from: 2, to: 3, tone: 'orange', label: '× −2' }],
            board: [{ label: 'max here', value: '60', tone: 'green' }],
            say: { text: '−30 × −2 = 60', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the cards',
      title: 'Carry max and min along',
      tone: 'green',
      body: [
        'Walk left to right. At each card v: if v is negative, **swap** max and min first. Then the new max is the biggest of v alone, max × v and min × v — the new min is the smallest.',
        'Keep a [[pink|best]] that remembers the biggest max ever seen.',
      ],
      note: '“v alone” means: start a fresh run at this card.',
      scene: {
        kind: 'array',
        headline: 'Max and min of a run ending here',
        rows: walkRows,
        frames: [
          {
            hint: 'Start with one card: max = min = best = 2.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 2, from: 0, tone: 'red', style: 'fill' },
            ],
            board: [{ label: 'best', value: '2', tone: 'pink' }],
          },
          {
            hint: '−5 is negative: swap (both 2). Pick from −5, −10, −10 → max −5, min −10.',
            values: [
              cards,
              [2, -5, blank, blank, blank, blank],
              [2, -10, blank, blank, blank, blank],
            ],
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 1, tone: 'green', style: 'fill' },
              { row: 2, from: 1, tone: 'red', style: 'fill' },
            ],
            board: [{ label: 'best', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Card 3: pick from 3, −15, −30 → max 3, min −30. Best is now 3.',
            values: [cards, [2, -5, 3, blank, blank, blank], [2, -10, -30, blank, blank, blank]],
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 2, tone: 'green', style: 'fill' },
              { row: 2, from: 2, tone: 'red', style: 'fill' },
            ],
            board: [{ label: 'best', value: '3', tone: 'pink' }],
          },
          {
            hint: '−2 is negative: swap, so max = −30. −30 × −2 = 60! max 60, min −6.',
            values: [cards, [2, -5, 3, 60, blank, blank], [2, -10, -30, -6, blank, blank]],
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 3, tone: 'pink', style: 'ring' },
              { row: 2, from: 3, tone: 'red', style: 'fill' },
            ],
            board: [{ label: 'best', value: '60', tone: 'pink' }],
          },
          {
            hint: 'A 0 wipes every run: max 0, min 0. Best still remembers 60.',
            values: [cards, [2, -5, 3, 60, 0, blank], [2, -10, -30, -6, 0, blank]],
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 4, tone: 'green', style: 'fill' },
              { row: 2, from: 4, tone: 'red', style: 'fill' },
            ],
            board: [{ label: 'best', value: '60', tone: 'pink' }],
          },
          {
            hint: 'Card 4: 4 alone beats 0 × 4. max 4, min 0. Best stays 60.',
            values: [cards, [2, -5, 3, 60, 0, 4], [2, -10, -30, -6, 0, 0]],
            pointers: [{ at: 5, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 5, tone: 'green', style: 'fill' },
              { row: 2, from: 5, tone: 'red', style: 'fill' },
              { row: 1, from: 3, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'best', value: '60', tone: 'pink' }],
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
        'The best score is [[pink|60]], from the run of the first four cards: 2 × −5 × 3 × −2. Two minus cards cancel out, and the 0 is left out.',
      ],
      note: 'Answer: 60.',
      scene: {
        kind: 'array',
        headline: 'The winning run',
        rows: [{ label: 'cards', values: cards }],
        frames: [
          {
            hint: '2 × −5 × 3 × −2 = 60. No other run does better.',
            marks: [
              { from: 0, to: 3, tone: 'pink', style: 'fill' },
              { from: 0, to: 3, tone: 'pink', style: 'ring' },
              { from: 4, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '60', tone: 'pink' }],
            say: { text: '2 × −5 × 3 × −2 = 60 ✓', tone: 'green' },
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
        'Three numbers walk along the cards: best, curMax and curMin. Each coloured line is a move you already played.',
      ],
      note: 'One walk, and the swap is the whole trick.',
      scene: {
        kind: 'code',
        code: 'func maxProductOfSubarray(nums []int) int {\n\tbest := nums[0]\n\tcurMax, curMin := nums[0], nums[0]\n\tfor i := 1; i < len(nums); i++ {\n\t\tv := nums[i]\n\t\tif v < 0 {\n\t\t\tcurMax, curMin = curMin, curMax\n\t\t}\n\t\thi, lo := curMax*v, curMin*v\n\t\tcurMax = max(v, hi, lo)\n\t\tcurMin = min(v, hi, lo)\n\t\tif curMax > best {\n\t\t\tbest = curMax\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'best := nums[0]',
            note: 'the best score seen so far',
            tone: 'pink',
            role: 'setup',
            why: 'Starting from a real card (not 0) keeps an all-negative row honest.',
          },
          {
            match: 'curMax, curMin := nums[0], nums[0]',
            note: 'max and min of a run ending here',
            tone: 'green',
            role: 'setup',
            why: 'The most negative run matters too: a later minus card can flip it into the biggest.',
          },
          {
            match: 'for i := 1',
            note: 'walk the rest of the cards',
            tone: 'blue',
            role: 'loop',
            why: 'Each card either stretches a run that ends just before it, or starts a new one.',
          },
          {
            match: 'v := nums[i]',
            note: 'the next card',
            tone: 'blue',
            role: 'lookup',
            why: 'Name the card once for the lines below.',
          },
          {
            match: 'if v < 0',
            note: 'a minus card…',
            tone: 'orange',
            role: 'compare',
            why: 'Multiplying by a negative turns the biggest into the most negative and back.',
          },
          {
            match: 'curMax, curMin = curMin, curMax',
            note: '…swaps best and worst',
            tone: 'orange',
            role: 'update',
            why: 'Swapping first means the min × v product lands in max — that is how −30 × −2 becomes 60.',
          },
          {
            match: 'hi, lo := curMax*v, curMin*v',
            note: 'stretch both runs by this card',
            tone: 'blue',
            role: 'update',
            why: 'Both products are worked out before either is overwritten.',
          },
          {
            match: 'curMax = max(v, hi, lo)',
            note: 'biggest: stretch, or start fresh at v',
            tone: 'green',
            role: 'update',
            why: 'Starting fresh at v is what skips past the 0.',
          },
          {
            match: 'curMin = min(v, hi, lo)',
            note: 'smallest: the same choice',
            tone: 'red',
            role: 'update',
            why: 'Keep the most negative run alive for the next minus card.',
          },
          {
            match: 'if curMax > best',
            note: 'a new record?',
            tone: 'pink',
            role: 'compare',
            why: 'The best run can end on any card, so check after each one.',
          },
          {
            match: 'best = curMax',
            note: 'remember the record',
            tone: 'pink',
            role: 'update',
            why: 'The record reaches 60 at the −2, and the 0 and 4 can’t beat it.',
          },
          {
            match: 'return best',
            note: 'the best run’s score',
            tone: 'pink',
            role: 'result',
            why: 'The run 2 × −5 × 3 × −2 = 60.',
          },
        ],
        cost: {
          time: 'one walk over n cards → O(n)',
          space: 'three numbers: best, max and min → O(1)',
        },
      },
    },
  ],
};

export default spec;
