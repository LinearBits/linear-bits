import type { ArrayScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-strings-word-wrap/top-down-layoutPart2';

/*
 * Example: words = ["cat", "is", "so", "cool"], maxWidth = 6 → ["cat", "is so", "cool"] (cost 10).
 * Instrumented top-down trace (minCost asks smaller questions; the memo answers repeats):
 *   minCost(0) tries "cat" → asks minCost(1)
 *     minCost(1) tries "is" → asks minCost(2)
 *       minCost(2) tries "so" → asks minCost(3)
 *         minCost(3): "cool" is the last line → 0                  memo[3]=0,  next[3]=4
 *       "so" = 16 + 0 = 16 (best); "so cool" 7 > 6 → break        memo[2]=16, next[2]=3
 *     "is" = 16 + 16 = 32 (best); "is so" = 1 + minCost(3) (memo hit 0) = 1 (best)
 *     "is so cool" 10 > 6 → break                                 memo[1]=1,  next[1]=3
 *   "cat" = 9 + 1 = 10 (best); "cat is" = 0 + minCost(2) (memo hit 16) = 16, not better
 *   "cat is so" 9 > 6 → break                                     memo[0]=10, next[0]=1
 *   memo = [10, 1, 16, 0], next = [1, 3, 3, 4] → cat | is so | cool. 6 calls, 2 memo hits.
 */

const e = '';
const words: SpecCell[] = ['cat', 'is', 'so', 'cool', e];

const pair: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [
    { label: 'words', values: words },
    { label: 'memo', values: [e, e, e, e] },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-strings-word-wrap',
  solution: {
    approachId: 'top-down-layout',
    label: 'Top-down layout DP',
    file: 'variants/top-down-dp.go',
  },
  title: 'Word Wrap by asking and remembering',
  kicker: 'Ask for the cheapest layout from the first word, and write every answer down',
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
        footer: 'This time: ask from the front, and remember each answer.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Fill from the back, or ask from the front?',
      tone: 'pink',
      body: [
        'The main way fills a cost box for every start word, working from the **back**, so each box it needs is already filled.',
        'This way starts at the [[green|front]] with one question: “cheapest layout from word 0?” That question asks smaller ones, and a [[purple|memo]] writes each answer down so it is never worked out twice.',
      ],
      note: 'Both try up to n first lines for each of n start words. Asking also keeps a pile of waiting questions, up to n deep.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill the same boxes',
        cards: [
          {
            title: 'Fill from back',
            lines: ['box by box, from the end', 'each box reads boxes right', 'the main way'],
            value: 'O(n²)',
            tone: 'blue',
            icon: 'shelf',
          },
          {
            title: 'Ask + remember',
            lines: ['ask minCost(0)', 'it asks smaller starts', 'memo keeps each answer'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Same answer either way. Here we follow the asking.',
      },
    },
    {
      id: 'idea',
      label: 'One question',
      title: 'One question asks smaller ones',
      tone: 'orange',
      body: [
        '[[orange|minCost(start)]] means: the cheapest layout of the words from start to the end. From “is”, the first line is [[blue|is]] or [[purple|is so]]. Whatever comes after is the same question again, from a later word.',
        'Some questions get asked twice. The **memo** row remembers each answer the first time.',
      ],
      note: 'minCost(start) = smallest of (holes of the first line)² + minCost(where the next line starts).',
      scene: {
        ...pair,
        headline: 'From “is”: first line “is” or “is so”?',
        frames: [
          {
            hint: '“is” leaves 4 holes → 16 + minCost(2). “is so” leaves 1 hole → 1 + minCost(3).',
            marks: [
              { row: 0, from: 1, tone: 'blue', style: 'bracket' },
              { row: 0, from: 1, to: 2, tone: 'purple', style: 'ring' },
            ],
            hops: [
              { row: 0, from: 1, to: 2, tone: 'blue' },
              { row: 0, from: 1, to: 3, tone: 'purple' },
            ],
            say: { text: 'minCost(1) = min(16 + minCost(2), 1 + minCost(3))', tone: 'orange' },
          },
          {
            hint: 'minCost(2) asks for minCost(3) too (line “so”). Worked out once, read from the memo after.',
            marks: [
              { row: 0, from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'purple', style: 'fill' },
            ],
            hops: [
              { row: 0, from: 2, to: 3, tone: 'blue' },
              { row: 0, from: 1, to: 3, tone: 'purple' },
            ],
            say: { text: 'minCost(3): asked twice, worked out once', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'dive',
      label: 'Ask all the way down',
      title: 'Each try asks a smaller question',
      tone: 'green',
      body: [
        'minCost(0) tries its first line, “cat”, and needs the cheapest layout of the rest. So it **asks** and waits. The question it asks does the same thing.',
        'The [[yellow|stack]] strip shows the questions still waiting, by their start word. The top one is working.',
      ],
      note: 'A line that is the very last one costs 0, whatever its holes, so “cool” asks nothing.',
      scene: {
        ...pair,
        headline: 'Waiting questions pile up',
        frames: [
          {
            hint: 'minCost(0) tries “cat”: 3 holes → 9, plus the rest from “is”. It asks minCost(1).',
            marks: [{ row: 0, from: 0, tone: 'blue', style: 'bracket' }],
            hops: [{ row: 0, from: 0, to: 1, tone: 'blue' }],
            strip: { label: 'stack', items: ['cat'] },
            board: [
              { label: 'line', value: 'cat', tone: 'blue' },
              { label: 'holes', value: '3 → 9', tone: 'red' },
              { label: 'asks', value: 'minCost(1)', tone: 'orange' },
            ],
          },
          {
            hint: 'minCost(1) tries “is”: 4 holes → 16, plus the rest from “so”. It asks minCost(2).',
            marks: [{ row: 0, from: 1, tone: 'blue', style: 'bracket' }],
            hops: [{ row: 0, from: 1, to: 2, tone: 'blue' }],
            strip: { label: 'stack', items: ['cat', 'is'] },
            board: [
              { label: 'line', value: 'is', tone: 'blue' },
              { label: 'holes', value: '4 → 16', tone: 'red' },
              { label: 'asks', value: 'minCost(2)', tone: 'orange' },
            ],
          },
          {
            hint: 'minCost(2) tries “so”: 4 holes → 16, plus the rest from “cool”. It asks minCost(3).',
            marks: [{ row: 0, from: 2, tone: 'blue', style: 'bracket' }],
            hops: [{ row: 0, from: 2, to: 3, tone: 'blue' }],
            strip: { label: 'stack', items: ['cat', 'is', 'so'] },
            board: [
              { label: 'line', value: 'so', tone: 'blue' },
              { label: 'holes', value: '4 → 16', tone: 'red' },
              { label: 'asks', value: 'minCost(3)', tone: 'orange' },
            ],
          },
          {
            hint: 'minCost(3): “cool” is the last line, so it is free. memo[3] = 0, next[3] = 4.',
            values: [words, [e, e, e, 0]],
            marks: [
              { row: 0, from: 3, tone: 'blue', style: 'bracket' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            hops: [{ row: 0, from: 3, to: 4, tone: 'green' }],
            strip: { label: 'stack', items: ['cat', 'is', 'so', 'cool'] },
            board: [
              { label: 'line', value: 'cool (last)', tone: 'blue' },
              { label: 'answer', value: '0', tone: 'green' },
              { label: 'next[3]', value: '4', tone: 'purple' },
            ],
            say: { text: 'the bottom question answers first', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'climb',
      label: 'Answers climb back',
      title: 'Answers climb back up the pile',
      tone: 'blue',
      body: [
        'Now each waiting question can finish its sum, try its longer first lines, and write its best into the memo.',
        'Twice a question asks for something the memo already holds. [[green|No work at all]]: it just reads the box.',
      ],
      note: 'best is the cheapest try so far. Only when a question is finished does best go into memo.',
      scene: {
        kind: 'array',
        headline: 'Finish, write the memo, hand back',
        rows: [
          { label: 'words', values: words },
          { label: 'memo', values: [e, e, e, 0] },
        ],
        frames: [
          {
            hint: 'minCost(3) handed back 0. Three questions are still waiting on the pile.',
            marks: [{ row: 1, from: 3, tone: 'green', style: 'ring' }],
            strip: { label: 'stack', items: ['cat', 'is', 'so'] },
            board: [{ label: 'got', value: 'minCost(3) = 0', tone: 'green' }],
          },
          {
            hint: 'minCost(2): “so” = 16 + 0 = 16. “so cool” is 7 wide, too wide. memo[2] = 16.',
            values: [words, [e, e, 16, 0]],
            marks: [
              { row: 0, from: 2, tone: 'blue', style: 'bracket' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['cat', 'is', 'so'] },
            board: [
              { label: 'line', value: 'so', tone: 'blue' },
              { label: 'cost', value: '16 + 0 = 16', tone: 'orange' },
              { label: 'next[2]', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: 'minCost(1): “is” = 16 + 16 = 32. Best so far. Next try: “is so”.',
            marks: [
              { row: 0, from: 1, tone: 'blue', style: 'bracket' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['cat', 'is'] },
            board: [
              { label: 'line', value: 'is', tone: 'blue' },
              { label: 'cost', value: '16 + 16 = 32', tone: 'orange' },
              { label: 'best', value: '32', tone: 'pink' },
            ],
          },
          {
            hint: '“is so” leaves 1 hole and needs minCost(3). The memo already says 0: 1 + 0 = 1.',
            marks: [
              { row: 0, from: 1, to: 2, tone: 'purple', style: 'bracket' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
            ],
            hops: [{ row: 0, from: 1, to: 3, tone: 'purple' }],
            strip: { label: 'stack', items: ['cat', 'is'] },
            board: [
              { label: 'line', value: 'is so', tone: 'purple' },
              { label: 'cost', value: '1 + 0 = 1', tone: 'green' },
              { label: 'best', value: '1', tone: 'pink' },
            ],
            say: { text: 'memo hit: minCost(3) read, not worked out', tone: 'green' },
          },
          {
            hint: '“is so cool” is 10 wide, too wide. minCost(1) keeps 1: memo[1] = 1, next[1] = 3.',
            values: [words, [e, 1, 16, 0]],
            marks: [{ row: 1, from: 1, tone: 'green', style: 'fill' }],
            strip: { label: 'stack', items: ['cat', 'is'] },
            board: [
              { label: 'memo[1]', value: '1', tone: 'green' },
              { label: 'next[1]', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: 'Back in minCost(0): “cat” = 9 + 1 = 10. Best so far.',
            marks: [
              { row: 0, from: 0, tone: 'blue', style: 'bracket' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['cat'] },
            board: [
              { label: 'line', value: 'cat', tone: 'blue' },
              { label: 'cost', value: '9 + 1 = 10', tone: 'orange' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
          },
          {
            hint: '“cat is” has 0 holes and needs minCost(2): the memo says 16. 0 + 16 = 16, not cheaper.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'red', style: 'bracket' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
            hops: [{ row: 0, from: 0, to: 2, tone: 'red' }],
            strip: { label: 'stack', items: ['cat'] },
            board: [
              { label: 'line', value: 'cat is', tone: 'red' },
              { label: 'cost', value: '0 + 16 = 16 ✗', tone: 'red' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
            say: { text: 'memo hit: minCost(2) read, not worked out', tone: 'green' },
          },
          {
            hint: '“cat is so” is 9 wide, too wide. memo[0] = 10: the cheapest layout of all four words.',
            values: [words, [10, 1, 16, 0]],
            marks: [{ row: 1, from: 0, tone: 'pink', style: 'fill' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'memo[0]', value: '10', tone: 'pink' },
              { label: 'next[0]', value: '1', tone: 'purple' },
            ],
            say: { text: '6 questions asked, only 4 worked out', tone: 'pink' },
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
        'The memo says how cheap the best layout is. The [[purple|next]] row, written by each question as it finished, says **where** to break: from word k, the next line starts at word next[k].',
        'Start at word 0 and keep jumping.',
      ],
      note: 'This is how the code builds the lines: start = next[start] until start reaches the end.',
      scene: {
        kind: 'array',
        headline: 'Jump along next',
        rows: [
          { label: 'words', values: words },
          { label: 'memo', values: [10, 1, 16, 0] },
          { label: 'next', values: [1, 3, 3, 4] },
        ],
        frames: [
          {
            hint: 'At word 0: next is 1, so line 1 is “cat”.',
            pointers: [{ row: 2, at: 0, label: 'start', tone: 'purple' }],
            marks: [
              { row: 0, from: 0, tone: 'blue', style: 'bracket' },
              { row: 2, from: 0, tone: 'purple', style: 'ring' },
            ],
            hops: [{ row: 0, from: 0, to: 1, tone: 'purple', label: 'line 1' }],
            board: [{ label: 'lines', value: 'cat', tone: 'purple' }],
          },
          {
            hint: 'At word 1: next is 3, so line 2 is “is so”.',
            pointers: [{ row: 2, at: 1, label: 'start', tone: 'purple' }],
            marks: [
              { row: 0, from: 1, to: 2, tone: 'blue', style: 'bracket' },
              { row: 2, from: 1, tone: 'purple', style: 'ring' },
            ],
            hops: [{ row: 0, from: 1, to: 3, tone: 'purple', label: 'line 2' }],
            board: [{ label: 'lines', value: 'cat | is so', tone: 'purple' }],
          },
          {
            hint: 'At word 3: next is 4 — the end. Line 3 is “cool”, and we are done.',
            pointers: [{ row: 2, at: 3, label: 'start', tone: 'purple' }],
            marks: [
              { row: 0, from: 3, tone: 'blue', style: 'bracket' },
              { row: 2, from: 3, tone: 'purple', style: 'ring' },
            ],
            hops: [{ row: 0, from: 3, to: 4, tone: 'purple', label: 'line 3' }],
            board: [{ label: 'lines', value: 'cat | is so | cool', tone: 'purple' }],
            say: { text: 'start reached the end: 3 lines', tone: 'purple' },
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
        'Here is the layout on the watch. The holes are split into [[orange|3 and 1]], and the last line’s holes are free.',
        'Return the lines: **“cat”, “is so”, “cool”**, total cost 10 — the same as the main way finds.',
      ],
      note: 'Answer: ["cat", "is so", "cool"].',
      scene: {
        kind: 'grid',
        headline: 'The watch screen, 6 spots wide',
        rowLabels: ['L1', 'L2', 'L3'],
        cells: [
          ['c', 'a', 't', '', '', ''],
          ['i', 's', '', 's', 'o', ''],
          ['c', 'o', 'o', 'l', '', ''],
        ],
        frames: [
          {
            hint: '3 holes, then 1 hole → 9 + 1 = 10. The last line’s 2 holes are free.',
            marks: [
              { r: 0, c: 3, c2: 5, tone: 'orange', style: 'fill' },
              { r: 1, c: 5, tone: 'orange', style: 'fill' },
              { r: 2, c: 4, c2: 5, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'holes', value: '3, 1 (last free)', tone: 'orange' },
              { label: 'cost', value: '10 = memo[0]', tone: 'pink' },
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
