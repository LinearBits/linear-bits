import type { ArrayScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-strings-word-wrap/stepsPart2';

/*
 * Example: words = ["cat", "is", "so", "cool"], maxWidth = 6 → ["cat", "is so", "cool"]
 * (cost 3² + 1² = 10; the last line is free). Greedy packing gives cat is / so / cool, cost 16.
 *
 * Instrumented trace (pythonSolution, i from the back; dp[4] = 0):
 *   i=3  "cool" (len 4) is the last line → cost 0            → dp[3]=0,  next[3]=4
 *   i=2  "so" (len 2) rem 4 → 16 + dp[3]=0 = 16               → dp[2]=16, next[2]=3
 *        "so cool" len 7 > 6 → break
 *   i=1  "is" rem 4 → 16 + dp[2]=16 = 32                      → dp[1]=32, next[1]=2
 *        "is so" (len 5) rem 1 → 1 + dp[3]=0 = 1  (better)    → dp[1]=1,  next[1]=3
 *        "is so cool" len 10 > 6 → break
 *   i=0  "cat" rem 3 → 9 + dp[1]=1 = 10                       → dp[0]=10, next[0]=1
 *        "cat is" (len 6) rem 0 → 0 + dp[2]=16 = 16 (not better)
 *        "cat is so" len 9 > 6 → break
 *   dp = [10, 1, 16, 0, 0], next = [1, 3, 3, 4] → lines cat | is so | cool.
 */

const e = '';
const words: SpecCell[] = ['cat', 'is', 'so', 'cool', e];

const table: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [
    { label: 'words', values: words },
    { label: 'cost', values: [e, e, e, e, 0] },
    { label: 'next', values: [e, e, e, e] },
  ],
};

const filled: SpecCell[][] = [words, [10, 1, 16, 0, 0], [1, 3, 3, 4]];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-word-wrap',
  title: 'How Word Wrap works',
  kicker: 'A tiny screen, four words, and holes at the end of each line',
  steps: [
    {
      id: 'story',
      label: 'The tiny screen',
      title: 'Four words on a tiny screen',
      tone: 'teal',
      body: [
        'A smartwatch screen fits only [[blue|6 spots]] per line, and a space takes a spot too. You want to show “cat is so cool”, words in order, one space between words on a line.',
        'Empty spots at the end of a line look ugly. Each line pays (empty spots)² — so one big hole costs more than two small ones. The **last line is free**. Find the cheapest layout.',
      ],
      note: 'Squaring is the trick: a hole of 4 costs 16, but two holes of 2 cost only 8.',
      scene: {
        kind: 'story',
        headline: 'Lay out “cat is so cool”, 6 wide',
        props: [
          { icon: 'letters', label: 'Four words', sub: 'cat is so cool', tone: 'orange' },
          { icon: 'phone', label: 'Tiny screen', sub: '6 spots wide', tone: 'blue' },
          { icon: 'coin', label: 'Pay for holes', sub: 'holes² per line', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'The last line never pays.',
      },
    },
    {
      id: 'tries',
      label: 'Pack tight?',
      title: 'Packing tight is not the best',
      tone: 'pink',
      body: [
        'The obvious move: stuff each line as full as it goes. That gives cat is / so / cool — a perfect first line, but “so” leaves a hole of 4, and 4² = [[red|16]].',
        'Moving “is” down makes two small holes instead: 3² + 1² = [[green|10]]. Being greedy on line one made line two worse.',
      ],
      note: 'These are the only three layouts that fit 6 wide.',
      scene: {
        kind: 'cards',
        headline: 'Every layout that fits',
        cards: [
          {
            title: 'Pack tight',
            lines: ['cat is/so/cool', 'holes 0 and 4', '0 + 16'],
            value: '16',
            tone: 'red',
          },
          {
            title: 'One per line',
            lines: ['cat/is/so/cool', 'holes 3, 4, 4', '9 + 16 + 16'],
            value: '41',
            tone: 'orange',
          },
          {
            title: 'Balanced',
            lines: ['cat/is so/cool', 'holes 3 and 1', '9 + 1'],
            value: '10',
            tone: 'green',
            wins: true,
          },
        ],
        footer: '“cool” is on the last line, so it never pays.',
      },
    },
    {
      id: 'idea',
      label: 'Smaller puzzles',
      title: 'Choose the first line, then the rest',
      tone: 'orange',
      body: [
        'Say the words left start at “is”. The first line is [[blue|is]] or [[purple|is so]] (“is so cool” is too wide). After that, the rest is the **same puzzle, but smaller**.',
        'So work from the **back**: box k holds the cheapest cost for the words from k to the end. Each box only needs boxes to its right.',
      ],
      note: 'cost(k) = smallest of (holes of the first line)² + cost(where the next line starts).',
      scene: {
        ...table,
        headline: 'From “is”: first line “is” or “is so”?',
        frames: [
          {
            hint: '“is” → 4² + box 2 = 16 + 16. “is so” → 1² + box 3 = 1 + 0. Pick the smaller.',
            values: [words, [e, '?', 16, 0, 0], [e, e, e, e]],
            marks: [
              { row: 0, from: 1, tone: 'blue', style: 'bracket' },
              { row: 0, from: 1, to: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 1, tone: 'orange', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 1, to: 2, tone: 'blue' },
              { row: 1, from: 1, to: 3, tone: 'purple' },
            ],
            say: { text: 'box 1 = min(16 + 16, 1 + 0) = 1', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fill from the back',
      title: 'Fill the boxes from the back',
      tone: 'green',
      body: [
        'Start each box at “infinity”. Then try first lines of 1 word, 2 words, … until the line is too wide. Each try costs [[pink|holes² + the box where the next line starts]].',
        'Keep the cheapest, and write in [[purple|next]] where the next line starts.',
      ],
      note: 'A line that is the very last one costs 0, whatever its holes.',
      scene: {
        ...table,
        headline: 'cost(k) = cheapest layout of words k…end',
        frames: [
          {
            hint: 'Box 4 means no words left: cost 0. Now fill boxes 3, 2, 1, 0.',
            marks: [{ row: 1, from: 4, tone: 'green', style: 'ring' }],
            board: [{ label: 'width', value: '6', tone: 'blue' }],
          },
          {
            hint: 'Box 3: “cool” is the last line, so it is free. cost 0, next line starts at 4.',
            values: [words, [e, e, e, 0, 0], [e, e, e, 4]],
            marks: [
              { row: 0, from: 3, tone: 'blue', style: 'bracket' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            hops: [{ row: 1, from: 3, to: 4, tone: 'green' }],
            board: [
              { label: 'line', value: 'cool', tone: 'blue' },
              { label: 'cost', value: '0 (last line)', tone: 'green' },
            ],
          },
          {
            hint: 'Box 2: “so” leaves 4 holes → 16 + box 3 = 16. “so cool” is 7 wide — too wide.',
            values: [words, [e, e, 16, 0, 0], [e, e, 3, 4]],
            marks: [
              { row: 0, from: 2, tone: 'blue', style: 'bracket' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 2, to: 3, tone: 'blue' }],
            board: [
              { label: 'line', value: 'so', tone: 'blue' },
              { label: 'holes', value: '4 → 16', tone: 'red' },
              { label: 'cost', value: '16 + 0 = 16', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 1, try “is”: 4 holes → 16 + box 2 = 32. Best so far: 32.',
            values: [words, [e, 32, 16, 0, 0], [e, 2, 3, 4]],
            marks: [
              { row: 0, from: 1, tone: 'blue', style: 'bracket' },
              { row: 1, from: 1, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 1, to: 2, tone: 'blue' }],
            board: [
              { label: 'line', value: 'is', tone: 'blue' },
              { label: 'holes', value: '4 → 16', tone: 'red' },
              { label: 'cost', value: '16 + 16 = 32', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 1, try “is so”: 1 hole → 1 + box 3 = 1. Cheaper! “is so cool” is too wide.',
            values: [words, [e, 1, 16, 0, 0], [e, 3, 3, 4]],
            marks: [
              { row: 0, from: 1, to: 2, tone: 'purple', style: 'bracket' },
              { row: 1, from: 1, tone: 'green', style: 'fill' },
            ],
            hops: [{ row: 1, from: 1, to: 3, tone: 'purple' }],
            board: [
              { label: 'line', value: 'is so', tone: 'purple' },
              { label: 'holes', value: '1 → 1', tone: 'red' },
              { label: 'cost', value: '1 + 0 = 1', tone: 'green' },
            ],
          },
          {
            hint: 'Box 0, try “cat”: 3 holes → 9 + box 1 = 10. Best so far: 10.',
            values: [words, [10, 1, 16, 0, 0], [1, 3, 3, 4]],
            marks: [
              { row: 0, from: 0, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 0, to: 1, tone: 'blue' }],
            board: [
              { label: 'line', value: 'cat', tone: 'blue' },
              { label: 'holes', value: '3 → 9', tone: 'red' },
              { label: 'cost', value: '9 + 1 = 10', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 0, try “cat is”: 0 holes, but 0 + box 2 = 16. Not cheaper — keep 10.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'red', style: 'bracket' },
              { row: 1, from: 0, tone: 'pink', style: 'ring' },
            ],
            hops: [{ row: 1, from: 0, to: 2, tone: 'red' }],
            board: [
              { label: 'line', value: 'cat is', tone: 'red' },
              { label: 'holes', value: '0 → 0', tone: 'red' },
              { label: 'cost', value: '0 + 16 = 16 ✗', tone: 'red' },
            ],
            say: { text: 'box 0 = 10: the best cost for all four words', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'follow',
      label: 'Follow next',
      title: 'Follow the next arrows',
      tone: 'purple',
      body: [
        'The cost row says how cheap the best layout is. The [[purple|next]] row says **where** to break: from word k, the next line starts at word next[k].',
        'Start at word 0 and keep jumping.',
      ],
      note: 'This is how the code builds the lines: i = next[i] until i reaches the end.',
      scene: {
        ...table,
        headline: 'Jump along next',
        frames: [
          {
            hint: 'At word 0: next is 1, so line 1 is “cat”.',
            values: filled,
            pointers: [{ row: 2, at: 0, label: 'i', tone: 'purple' }],
            marks: [
              { row: 0, from: 0, tone: 'blue', style: 'bracket' },
              { row: 2, from: 0, tone: 'purple', style: 'ring' },
            ],
            hops: [{ row: 0, from: 0, to: 1, tone: 'purple', label: 'line 1' }],
            board: [{ label: 'lines', value: 'cat', tone: 'purple' }],
          },
          {
            hint: 'At word 1: next is 3, so line 2 is “is so”.',
            pointers: [{ row: 2, at: 1, label: 'i', tone: 'purple' }],
            marks: [
              { row: 0, from: 1, to: 2, tone: 'blue', style: 'bracket' },
              { row: 2, from: 1, tone: 'purple', style: 'ring' },
            ],
            hops: [{ row: 0, from: 1, to: 3, tone: 'purple', label: 'line 2' }],
            board: [{ label: 'lines', value: 'cat | is so', tone: 'purple' }],
          },
          {
            hint: 'At word 3: next is 4 — the end. Line 3 is “cool”, and we are done.',
            pointers: [{ row: 2, at: 3, label: 'i', tone: 'purple' }],
            marks: [
              { row: 0, from: 3, tone: 'blue', style: 'bracket' },
              { row: 2, from: 3, tone: 'purple', style: 'ring' },
            ],
            hops: [{ row: 0, from: 3, to: 4, tone: 'purple', label: 'line 3' }],
            board: [{ label: 'lines', value: 'cat | is so | cool', tone: 'purple' }],
            say: { text: 'i reached the end: 3 lines', tone: 'purple' },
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
        'Here are both layouts on the watch. Packing tight left one big hole of 4. The answer splits the holes into [[orange|3 and 1]].',
        'Return the lines: **“cat”, “is so”, “cool”**, total cost 10.',
      ],
      note: 'Answer: ["cat", "is so", "cool"].',
      scene: {
        kind: 'grid',
        headline: 'The watch screen, 6 spots wide',
        rowLabels: ['L1', 'L2', 'L3'],
        cells: [
          ['c', 'a', 't', '', 'i', 's'],
          ['s', 'o', '', '', '', ''],
          ['c', 'o', 'o', 'l', '', ''],
        ],
        frames: [
          {
            hint: 'Packed tight: line 1 is full, but line 2 has 4 holes → 0 + 16 = 16.',
            marks: [
              { r: 1, c: 2, c2: 5, tone: 'red', style: 'fill' },
              { r: 2, c: 4, c2: 5, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'holes', value: '0, 4 (last free)', tone: 'red' },
              { label: 'cost', value: '16', tone: 'red' },
            ],
          },
          {
            hint: 'The answer: 3 holes, then 1 hole → 9 + 1 = 10. The last line’s 2 holes are free.',
            fresh: true,
            values: [
              ['c', 'a', 't', '', '', ''],
              ['i', 's', '', 's', 'o', ''],
              ['c', 'o', 'o', 'l', '', ''],
            ],
            marks: [
              { r: 0, c: 3, c2: 5, tone: 'orange', style: 'fill' },
              { r: 1, c: 5, tone: 'orange', style: 'fill' },
              { r: 2, c: 4, c2: 5, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'holes', value: '3, 1 (last free)', tone: 'orange' },
              { label: 'cost', value: '10', tone: 'pink' },
            ],
            say: { text: 'cat | is so | cool — cost 10 ✓', tone: 'pink' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
