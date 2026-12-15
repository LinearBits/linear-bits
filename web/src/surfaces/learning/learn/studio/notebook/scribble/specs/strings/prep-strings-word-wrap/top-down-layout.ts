import type { ArrayScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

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
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'minCost is the question. calculated and memo are the memo row (asked yet? and the answer); the loop grows the first line one word at a time. At the end, jump along next to cut the lines.',
      ],
      note: 'The first loop gives up early (nil) if one word alone is wider than the screen.',
      scene: {
        kind: 'code',
        code: 'import "strings"\n\nfunc wordWrap(words []string, maxWidth int) []string {\n\tn := len(words)\n\tif n == 0 {\n\t\treturn []string{}\n\t}\n\tfor _, word := range words {\n\t\tif len(word) > maxWidth {\n\t\t\treturn nil\n\t\t}\n\t}\n\tmemo := make([]int, n)\n\tnext := make([]int, n)\n\tcalculated := make([]bool, n)\n\tmaxInt := int(^uint(0) >> 1)\n\tvar minCost func(int) int\n\tminCost = func(start int) int {\n\t\tif start == n {\n\t\t\treturn 0\n\t\t}\n\t\tif calculated[start] {\n\t\t\treturn memo[start]\n\t\t}\n\t\tcalculated[start] = true\n\t\tbest, bestNext := maxInt, 0\n\t\tlength := 0\n\t\tfor end := start; end < n; end++ {\n\t\t\tif end > start {\n\t\t\t\tlength++\n\t\t\t}\n\t\t\tlength += len(words[end])\n\t\t\tif length > maxWidth {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tcost := 0\n\t\t\tif end < n-1 {\n\t\t\t\tremaining := maxWidth - length\n\t\t\t\tcost = remaining*remaining + minCost(end+1)\n\t\t\t}\n\t\t\tif cost < best {\n\t\t\t\tbest = cost\n\t\t\t\tbestNext = end + 1\n\t\t\t}\n\t\t}\n\t\tmemo[start] = best\n\t\tnext[start] = bestNext\n\t\treturn best\n\t}\n\tminCost(0)\n\tresult := []string{}\n\tfor start := 0; start < n; {\n\t\tend := next[start] - 1\n\t\tresult = append(result, strings.Join(words[start:end+1], " "))\n\t\tstart = next[start]\n\t}\n\treturn result\n}',
        notes: [
          {
            match: 'n := len(words)',
            note: 'how many words',
            tone: 'teal',
            role: 'setup',
            why: 'Used everywhere: the memo has one box per starting word.',
          },
          {
            match: 'if n == 0',
            note: 'no words: no lines',
            tone: 'teal',
            role: 'guard',
            why: 'Nothing to lay out.',
          },
          {
            match: 'return []string{}',
            note: 'empty layout',
            tone: 'teal',
            role: 'result',
            why: 'An empty list, not nil.',
          },
          {
            match: 'for _, word := range words',
            note: 'check every word fits alone',
            tone: 'red',
            role: 'loop',
            why: 'If one word is wider than the screen, no layout exists.',
          },
          {
            match: 'if len(word) > maxWidth',
            note: 'a word wider than the screen: no layout',
            tone: 'red',
            role: 'guard',
            why: 'Without this, minCost would find no legal first line and return a huge cost.',
          },
          {
            match: 'return nil',
            note: 'give up',
            tone: 'red',
            role: 'result',
            why: 'nil says there is no answer.',
          },
          {
            match: 'memo := make([]int, n)',
            note: 'the memo row: one answer per start',
            tone: 'green',
            role: 'setup',
            why: 'memo[start] = cheapest cost for the words from start on, filled only when asked.',
          },
          {
            match: 'next := make([]int, n)',
            note: 'where the next line starts',
            tone: 'purple',
            role: 'setup',
            why: 'Remembers the best cut, so the lines can be rebuilt after the costs are known.',
          },
          {
            match: 'calculated := make([]bool, n)',
            note: 'which boxes are filled',
            tone: 'green',
            role: 'setup',
            why: 'A cost of 0 is a real answer, so a separate flag says “already worked out”.',
          },
          {
            match: 'maxInt := int(^uint(0) >> 1)',
            note: 'the biggest int, as “none yet”',
            tone: 'pink',
            role: 'setup',
            why: 'Any real cost beats it.',
          },
          {
            match: 'var minCost func(int) int',
            note: 'name the helper first…',
            tone: 'teal',
            role: 'setup',
            why: 'Declared first so the closure can call itself.',
          },
          {
            match: 'minCost = func(start int) int',
            note: '…cheapest cost from word start',
            tone: 'teal',
            role: 'recurse',
            why: 'Top-down: big question first, smaller ones asked as needed. Same answer as the bottom-up table.',
          },
          {
            match: 'if start == n',
            note: 'no words left: costs 0',
            tone: 'yellow',
            role: 'guard',
            why: 'Nothing left to lay out costs nothing.',
          },
          {
            match: 'return 0',
            note: 'zero cost',
            tone: 'yellow',
            role: 'result',
            why: 'The base case every chain of questions ends in.',
          },
          {
            match: 'if calculated[start]',
            note: 'asked before? read the memo',
            tone: 'green',
            role: 'lookup',
            why: 'minCost(3) and minCost(2) are each asked twice; the second time is a memo hit.',
          },
          {
            match: 'return memo[start]',
            note: 'reuse the answer',
            tone: 'green',
            role: 'result',
            why: '2 memo hits out of 6 calls here.',
          },
          {
            match: 'calculated[start] = true',
            note: 'mark this start as done',
            tone: 'green',
            role: 'store',
            why: 'Set before the work; the answer is written to memo at the end.',
          },
          {
            match: 'best, bestNext := maxInt, 0',
            note: 'no best line yet',
            tone: 'pink',
            role: 'setup',
            why: 'Tracks the cheapest first line and where the next line would start.',
          },
          {
            match: 'length := 0',
            note: 'width of the first line',
            tone: 'blue',
            role: 'setup',
            why: 'Grows as more words join the first line.',
          },
          {
            match: 'for end := start; end < n; end++',
            note: 'first line = words start … end',
            tone: 'blue',
            role: 'loop',
            why: 'Try putting 1, 2, 3… words on the first line.',
          },
          {
            match: 'if end > start',
            note: 'not the first word?',
            tone: 'blue',
            role: 'branch',
            why: 'Every word after the first needs a space before it.',
          },
          {
            match: 'length++',
            note: 'one space before it',
            tone: 'blue',
            role: 'update',
            why: 'is so = 2 + 1 + 2 = 5.',
          },
          {
            match: 'length += len(words[end])',
            note: 'add the word’s letters',
            tone: 'blue',
            role: 'update',
            why: 'The line is now one word longer.',
          },
          {
            match: 'if length > maxWidth',
            note: 'too wide: stop trying longer lines',
            tone: 'red',
            role: 'compare',
            why: 'Adding more words only makes it wider: so cool is 7 > 6.',
          },
          {
            match: 'break',
            note: 'no longer line fits',
            tone: 'red',
            role: 'guard',
            why: 'Every longer first line is too wide as well.',
          },
          {
            match: 'cost := 0',
            note: 'last line is free',
            tone: 'teal',
            role: 'setup',
            why: 'Only lines before the last pay for their holes.',
          },
          {
            match: 'if end < n-1',
            note: 'not the last line? then it pays',
            tone: 'teal',
            role: 'branch',
            why: 'cool on the last line costs 0, however short it is.',
          },
          {
            match: 'remaining := maxWidth - length',
            note: 'holes at the end of the line',
            tone: 'orange',
            role: 'setup',
            why: 'cat leaves 3 holes, is so leaves 1.',
          },
          {
            match: 'cost = remaining*remaining + minCost(end+1)',
            note: 'holes² + ask about the rest',
            tone: 'orange',
            role: 'recurse',
            why: 'Squaring punishes one very ragged line more than two slightly short ones: cat = 9 + 1 = 10.',
          },
          {
            match: 'if cost < best',
            note: 'cheaper? keep it and its cut',
            tone: 'pink',
            role: 'compare',
            why: 'cat alone costs 10 and cat is costs 16, so cat alone wins line 1.',
          },
          {
            match: 'best = cost',
            note: 'new cheapest',
            tone: 'pink',
            role: 'update',
            why: 'The best cost for this start so far.',
          },
          {
            match: 'bestNext = end + 1',
            note: 'remember where line 2 starts',
            tone: 'pink',
            role: 'update',
            why: 'Needed later to cut the lines.',
          },
          {
            match: 'memo[start] = best',
            note: 'write the answer down',
            tone: 'green',
            role: 'store',
            why: 'memo ends as [10, 1, 16, 0].',
          },
          {
            match: 'next[start] = bestNext',
            note: 'and the best cut',
            tone: 'purple',
            role: 'store',
            why: 'next ends as [1, 3, 3, 4].',
          },
          {
            match: 'return best',
            note: 'cheapest cost from here',
            tone: 'pink',
            role: 'result',
            why: 'Handed back to whoever asked: 10 for start 0.',
          },
          {
            match: 'minCost(0)',
            note: 'ask the big question',
            tone: 'teal',
            role: 'recurse',
            why: 'The cost itself is not needed; the call fills next along the way.',
          },
          {
            match: 'result := []string{}',
            note: 'the lines to hand back',
            tone: 'purple',
            role: 'setup',
            why: 'Rebuilt from next, one line at a time.',
          },
          {
            match: 'for start := 0; start < n;',
            note: 'follow the cuts',
            tone: 'purple',
            role: 'loop',
            why: 'Each step lays one line and jumps to the next cut.',
          },
          {
            match: 'end := next[start] - 1',
            note: 'last word of this line',
            tone: 'purple',
            role: 'lookup',
            why: 'next points at the first word of the next line.',
          },
          {
            match: 'result = append(result, strings.Join(words[start:end+1], " "))',
            note: 'join the line’s words',
            tone: 'purple',
            role: 'push',
            why: 'cat, then is so, then cool.',
          },
          {
            match: 'start = next[start]',
            note: 'jump along next to cut the lines',
            tone: 'purple',
            role: 'move',
            why: '0 → 1 → 3 → 4.',
          },
          {
            match: 'return result',
            note: 'cat | is so | cool',
            tone: 'purple',
            role: 'result',
            why: 'The layout with cost 10.',
          },
        ],
        cost: {
          time: 'n starts × up to n lines, + T letters → O(n² + T)',
          space: 'memo, next, waiting calls, + lines → O(n + T)',
        },
      },
    },
  ],
};

export default spec;
