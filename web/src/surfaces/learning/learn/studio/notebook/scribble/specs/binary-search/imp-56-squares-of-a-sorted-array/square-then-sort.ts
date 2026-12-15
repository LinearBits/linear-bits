import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): a = [-4, -1, 0, 3, 10] → [0, 1, 9, 16, 100].
 * Trace of variants/square-then-sort.go (instrumented):
 *   square loop: [16, 1, 0, 9, 100] (Go's make starts with zeros; drawn as blank slots)
 *   sort.Ints on 5 numbers runs Go's insertion sort (pdqsort uses it for ≤ 12 items):
 *     i 1: swap 0↔1 → [1, 16, 0, 9, 100]
 *     i 2: swap 1↔2 → [1, 0, 16, 9, 100], swap 0↔1 → [0, 1, 16, 9, 100]
 *     i 3: swap 2↔3 → [0, 1, 9, 16, 100]; 9 > 1 stops
 *     i 4: 100 > 16, stays → [0, 1, 9, 16, 100]
 */

const nums = [-4, -1, 0, 3, 10];
const blank = ['', '', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'imp-56-squares-of-a-sorted-array',
  solution: {
    approachId: 'square-then-sort',
    label: 'Square then sort',
    file: 'variants/square-then-sort.go',
  },
  title: 'Sorted Squares by square-then-sort',
  kicker: 'Square every number first, then let a sort put them back in order',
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
        footer: 'This time: square first, then fix the order.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two ends, or square then sort?',
      tone: 'pink',
      body: [
        'The main way puts a pointer on each end and fills the answer from the back, biggest square first — one pass, no sorting.',
        'This way needs no trick at all: [[blue|square every number]] where it stands, then [[orange|sort the squares]]. It is the easiest to write, but sorting costs a little more: n log n instead of n.',
      ],
      note: 'Same list, same answer — the order gets fixed after squaring, not during it.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to sorted squares',
        cards: [
          {
            title: 'Two ends',
            lines: ['a pointer at each end', 'bigger |x| fills the back', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Square + sort',
            lines: ['square every number', 'then sort the squares', 'no trick needed'],
            value: 'O(n log n)',
            tone: 'orange',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow square + sort.',
      },
    },
    {
      id: 'right-numbers',
      label: 'Right numbers',
      title: 'Right numbers, wrong order',
      tone: 'orange',
      body: [
        'Squaring each box where it stands gives 16, 1, 0, 9, 100. Every square we need is there — they are just [[red|out of order]], because −4 became a big 16 at the front.',
        'So the plan is simple: make the squares first, and let a [[orange|sort]] fix the order afterwards.',
      ],
      scene: {
        kind: 'array',
        headline: 'All the squares, out of order',
        rows: [
          { label: 'nums', values: nums },
          { label: 'squared', values: [16, 1, 0, 9, 100] },
        ],
        frames: [
          {
            hint: 'Squared where they stand: 16, 1, 0, 9, 100. The 16 from −4 is in the wrong place.',
            marks: [{ row: 1, from: 0, tone: 'red', style: 'ring' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'red', label: '−4 × −4' }],
            board: [
              { label: 'squares', value: 'all 5 are here', tone: 'green' },
              { label: 'sorted?', value: 'not yet', tone: 'red' },
            ],
            say: { text: 'a sort will put them in order', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'square',
      label: 'Square each',
      title: 'First pass: square every box',
      tone: 'blue',
      body: [
        'squares is a new row as long as nums. Walk nums once and write each number times itself into the [[blue|same slot]] of squares.',
        'No comparing yet — just multiplying.',
      ],
      scene: {
        kind: 'array',
        headline: 'Each number squared into its own slot',
        rows: [
          { label: 'nums', values: nums },
          { label: 'squares', values: blank },
        ],
        frames: [
          {
            hint: 'Start: make gives squares 5 slots. Go fills them with 0s; we draw them blank.',
            board: [{ label: 'squares', value: '5 slots', tone: 'blue' }],
          },
          {
            hint: 'index 0: −4 × −4 = 16.',
            values: [nums, [16, '', '', '', '']],
            pointers: [{ row: 1, at: 0, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'blue', label: '−4 × −4' }],
            board: [{ label: 'squares[0]', value: '16', tone: 'blue' }],
          },
          {
            hint: 'index 1: −1 × −1 = 1.',
            values: [nums, [16, 1, '', '', '']],
            pointers: [{ row: 1, at: 1, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'blue', label: '−1 × −1' }],
            board: [{ label: 'squares[1]', value: '1', tone: 'blue' }],
          },
          {
            hint: 'index 2: 0 × 0 = 0.',
            values: [nums, [16, 1, 0, '', '']],
            pointers: [{ row: 1, at: 2, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 2], to: [1, 2], tone: 'blue', label: '0 × 0' }],
            board: [{ label: 'squares[2]', value: '0', tone: 'blue' }],
          },
          {
            hint: 'index 3: 3 × 3 = 9.',
            values: [nums, [16, 1, 0, 9, '']],
            pointers: [{ row: 1, at: 3, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 3], to: [1, 3], tone: 'blue', label: '3 × 3' }],
            board: [{ label: 'squares[3]', value: '9', tone: 'blue' }],
          },
          {
            hint: 'index 4: 10 × 10 = 100. Every slot is filled — but 16 sits in front of 1, 0 and 9.',
            values: [nums, [16, 1, 0, 9, 100]],
            pointers: [{ row: 1, at: 4, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 4], to: [1, 4], tone: 'blue', label: '10 × 10' }],
            marks: [{ row: 1, from: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'squares[4]', value: '100', tone: 'blue' },
              { label: 'sorted?', value: 'not yet', tone: 'red' },
            ],
            say: { text: 'squared: 16, 1, 0, 9, 100', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Sort them',
      title: 'Second pass: sort.Ints fixes the order',
      tone: 'orange',
      body: [
        'For a short list like this one, Go’s sort.Ints takes each number in turn and [[orange|slides it left]] past every bigger number, one swap at a time.',
        'When a number stops, the [[teal|bracket]] shows the part now in order. It grows by one box each turn.',
      ],
      note: 'Go uses this “slide left” sort for 12 numbers or fewer; longer lists get a faster mix.',
      scene: {
        kind: 'array',
        headline: 'Slide each square left past bigger ones',
        rows: [{ label: 'squares', values: [16, 1, 0, 9, 100] }],
        frames: [
          {
            hint: 'Start: 16, 1, 0, 9, 100. Only the first box counts as “in order” so far.',
            marks: [{ from: 0, tone: 'teal', style: 'bracket' }],
            board: [{ label: 'swaps', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Next is 1: it is smaller than 16, so they swap. Now 1, 16 are in order.',
            values: [[1, 16, 0, 9, 100]],
            hops: [{ from: 1, to: 0, tone: 'orange', both: true }],
            marks: [
              { from: 0, tone: 'orange', style: 'ring' },
              { from: 0, to: 1, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'sliding', value: '1', tone: 'orange' },
              { label: 'compare', value: '1 < 16 → swap', tone: 'orange' },
              { label: 'swaps', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Next is 0: smaller than 16, swap. It keeps sliding while a bigger box is on its left.',
            values: [[1, 0, 16, 9, 100]],
            hops: [{ from: 2, to: 1, tone: 'orange', both: true }],
            marks: [{ from: 1, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'sliding', value: '0', tone: 'orange' },
              { label: 'compare', value: '0 < 16 → swap', tone: 'orange' },
              { label: 'swaps', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: '0 is smaller than 1 too, swap again. Now 0, 1, 16 are in order.',
            values: [[0, 1, 16, 9, 100]],
            hops: [{ from: 1, to: 0, tone: 'orange', both: true }],
            marks: [
              { from: 0, tone: 'orange', style: 'ring' },
              { from: 0, to: 2, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'sliding', value: '0', tone: 'orange' },
              { label: 'compare', value: '0 < 1 → swap', tone: 'orange' },
              { label: 'swaps', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Next is 9: smaller than 16, swap. It is not smaller than 1, so it stops there.',
            values: [[0, 1, 9, 16, 100]],
            hops: [{ from: 3, to: 2, tone: 'orange', both: true }],
            marks: [
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 0, to: 3, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'sliding', value: '9', tone: 'orange' },
              { label: 'compare', value: '9 < 16 → swap', tone: 'orange' },
              { label: 'swaps', value: '4', tone: 'orange' },
            ],
          },
          {
            hint: 'Last is 100: not smaller than 16, so it stays put. The whole row is in order.',
            marks: [
              { from: 4, tone: 'orange', style: 'ring' },
              { from: 0, to: 4, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'sliding', value: '100', tone: 'orange' },
              { label: 'compare', value: '100 > 16 → stay', tone: 'orange' },
              { label: 'swaps', value: '4', tone: 'orange' },
            ],
            say: { text: 'sorted: 0, 1, 9, 16, 100', tone: 'green' },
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
        'squares now reads [[pink|0, 1, 9, 16, 100]] — every square, small to big.',
        'Five multiplications made the numbers; four swaps put them in order.',
      ],
      note: 'Answer: [0, 1, 9, 16, 100] — the same as the two-ends way.',
      scene: {
        kind: 'array',
        headline: 'Sorted squares',
        rows: [
          { label: 'nums', values: nums },
          { label: 'squares', values: [0, 1, 9, 16, 100] },
        ],
        frames: [
          {
            hint: 'After sorting: 0, 1, 9, 16, 100. That row is returned.',
            marks: [{ row: 1, from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'answer', value: '[0,1,9,16,100]', tone: 'pink' }],
            say: { text: 'small to big ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The price',
      title: 'Sorting costs a little extra',
      tone: 'purple',
      body: [
        'Squaring takes n steps. A good sort of n numbers takes about **n × log n** steps — log n is how many times you can halve n.',
        'The two-ends way skips the sort and needs just n steps. For small lists you would never notice the difference.',
      ],
      scene: {
        kind: 'growth',
        headline: 'About how many steps the sort takes',
        rows: [
          { left: 'n = 1,000', right: 'sort ≈ 10,000 steps' },
          { left: 'n = 1 million', right: 'sort ≈ 20 million' },
        ],
        mood: 'happy',
        footer: 'Two ends: just n steps — 1,000 or 1 million.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'squares is the new row. The loop squares each number into its own slot, and sort.Ints puts the row in order before it is returned.',
      ],
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc sortSquares(a []int) []int {\n\tsquares := make([]int, len(a))\n\tfor index, value := range a {\n\t\tsquares[index] = value * value\n\t}\n\tsort.Ints(squares)\n\treturn squares\n}\n',
        notes: [
          {
            match: 'import "sort"',
            note: 'Go’s ready-made sorting',
            tone: 'purple',
            role: 'setup',
            why: 'This method trusts a library sort instead of the two-pointer merge from both ends.',
          },
          {
            match: 'squares := make',
            note: 'a new row, as long as a',
            tone: 'blue',
            role: 'setup',
            why: 'Squares go in a fresh row, so the input stays as it was.',
          },
          {
            match: 'for index, value := range a',
            note: 'visit every number once',
            tone: 'blue',
            role: 'loop',
            why: 'Squaring is one pass, but negatives break the order: −4 squares to 16.',
          },
          {
            match: 'squares[index] = value * value',
            note: 'square it in its own slot',
            tone: 'orange',
            role: 'store',
            why: 'The row becomes [16, 1, 0, 9, 100] — right numbers, wrong order.',
          },
          {
            match: 'sort.Ints(squares)',
            note: 'fix the order: small to big',
            tone: 'purple',
            role: 'sort',
            why: 'Sorting is O(n log n) — simpler code, but slower than the O(n) two-pointer way.',
          },
          {
            match: 'return squares',
            note: '[0, 1, 9, 16, 100]',
            tone: 'green',
            role: 'result',
            why: 'The sorted squares are the answer.',
          },
        ],
        cost: {
          time: 'n squares, then a sort → O(n log n)',
          space: 'the new squares row → O(n)',
        },
      },
    },
  ],
};

export default spec;
