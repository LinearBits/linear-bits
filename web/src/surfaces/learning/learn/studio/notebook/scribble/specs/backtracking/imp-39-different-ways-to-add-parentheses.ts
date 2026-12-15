import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: "2*3-4*5" → [-34, -10, -14, -10, 10] (Go and Python give this order).
 * Trace from the catalog solution (memo keyed by the piece's text):
 *   split at * (i=1): 2 | 3-4*5;  3-4*5 → [3-(4*5) = -17, (3-4)*5 = -5]
 *     → 2*-17 = -34, 2*-5 = -10
 *   split at - (i=3): 2*3 → [6], 4*5 → [20] (memo hit) → 6-20 = -14
 *   split at * (i=5): 2*3-4 → [2*(3-4) = -2, (2*3)-4 = 2] (halves from memo), 5 (memo)
 *     → -2*5 = -10, 2*5 = 10
 * Calls: 21 with the memo (10 pieces solved, 11 memo hits), 27 without.
 * Groupings: 3 operators → 5, 5 → 42, 10 → 16,796 (run on 1+1+…).
 * 1+2+…+9: 241 calls with the memo, 6,561 without.
 */

const tokens = [2, '*', 3, '-', 4, '*', 5];
const none = ['', '', '', '', ''];
const all5 = [-34, -10, -14, -10, 10];
const upTo = (k: number) => all5.map((v, i) => (i < k ? v : ''));

const spec: ScribbleSpec = {
  itemId: 'imp-39-different-ways-to-add-parentheses',
  title: 'How Ways to Add Parentheses works',
  kicker: 'One sum on a blackboard, and every answer brackets can give it',
  steps: [
    {
      id: 'story',
      label: 'The blackboard',
      title: 'Brackets change the answer',
      tone: 'teal',
      body: [
        'The blackboard says [[blue|2*3-4*5]]. Pretend you don’t know which sign goes first. Brackets decide the order.',
        'Put brackets in **every** possible way and list the answer each way gives. Equal answers are listed again.',
      ],
      note: 'Only +, - and * appear. Each way brackets every operator, so the order is fully fixed.',
      scene: {
        kind: 'story',
        headline: 'Every way to bracket 2*3-4*5',
        props: [
          { icon: 'scroll', label: '2*3-4*5', sub: '3 operators', tone: 'blue' },
          { icon: 'puzzle', label: 'Add brackets', sub: 'every way', tone: 'orange' },
          { icon: 'chart', label: 'All answers', sub: 'one per way', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Order of the list does not matter.',
      },
    },
    {
      id: 'groupings',
      label: 'Same sum, new answer',
      title: 'Three ways, three different answers',
      tone: 'pink',
      body: [
        'Do the - last: (2*3) - (4*5) = 6 - 20 = **-14**. Do the first * last: 2 * (3-(4*5)) = 2 * -17 = **-34**. Do the last * last: ((2*3)-4) * 5 = 2 * 5 = **10**.',
        'Same numbers, same signs, different answers. There are 5 ways in all.',
      ],
      note: 'The operator done last is the most important one: it splits the sum into a left part and a right part.',
      scene: {
        kind: 'cards',
        headline: 'Which sign is done last?',
        cards: [
          {
            title: '(2*3)-(4*5)',
            lines: ['6 - 20', '- is done last'],
            value: '-14',
            tone: 'blue',
          },
          {
            title: '2*(3-(4*5))',
            lines: ['2 * -17', 'first * last'],
            value: '-34',
            tone: 'orange',
          },
          {
            title: '((2*3)-4)*5',
            lines: ['2 * 5', 'last * last'],
            value: '10',
            tone: 'purple',
          },
        ],
        footer: 'The other two ways give -10 and -10.',
      },
    },
    {
      id: 'growth',
      label: 'How many ways?',
      title: 'Ways pile up fast',
      tone: 'red',
      body: [
        'Every extra operator adds many more ways to bracket. Writing out each bracketing by hand would take forever for a long sum.',
        'So we need a method that finds them all on its own, without missing one.',
      ],
      note: 'Checked by running the solution on 1+1+1…: 5, 42 and 16,796 results.',
      scene: {
        kind: 'growth',
        headline: 'Bracketings per number of operators',
        rows: [
          { left: '3 operators', right: '5 ways' },
          { left: '5 operators', right: '42 ways' },
          { left: '10 operators', right: '16,796 ways' },
        ],
        mood: 'dizzy',
        footer: 'Ours has 3 operators: 5 ways.',
      },
    },
    {
      id: 'idea',
      label: 'Split at the last sign',
      title: 'Pick the last sign, solve both sides',
      tone: 'orange',
      body: [
        'Choose one operator to be done **last**. It cuts the sum into a [[blue|left part]] and a [[orange|right part]].',
        'Find **every** value each part can have (the same puzzle, just smaller). Then combine every left value with every right value.',
      ],
      note: 'A part with no operator is just a number: it has one value, itself.',
      scene: {
        kind: 'array',
        headline: 'Split 2*3-4*5 at the -',
        rows: [{ label: 'sum', values: tokens, showIndex: true }],
        frames: [
          {
            hint: 'Make the - the last step. Left part: 2*3. Right part: 4*5.',
            pointers: [{ at: 3, label: 'last', tone: 'red' }],
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 4, to: 6, tone: 'orange', style: 'bracket' },
            ],
          },
          {
            hint: '2*3 can only be 6. 4*5 can only be 20. Combine: 6 - 20 = -14.',
            pointers: [{ at: 3, label: 'last', tone: 'red' }],
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'fill' },
              { from: 4, to: 6, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'left', value: '[6]', tone: 'blue' },
              { label: 'right', value: '[20]', tone: 'orange' },
              { label: 'gives', value: '6 - 20 = -14', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Try every split',
      title: 'Each operator takes a turn being last',
      tone: 'green',
      body: [
        'Go left to right. Each operator takes a turn as the last step. Solve its two sides (smaller sums split the same way), then pair every left value with every right value.',
      ],
      note: 'Pieces like 4*5 show up more than once. The second time, the answer comes from a notebook.',
      scene: {
        kind: 'array',
        headline: 'The sum and the answers found',
        rows: [
          { label: 'sum', values: tokens, showIndex: true },
          { label: 'answers', values: none, showIndex: false },
        ],
        frames: [
          {
            hint: 'Three operators, at boxes 1, 3 and 5. Each gets a turn as the last step.',
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 0, from: 3, tone: 'red', style: 'ring' },
              { row: 0, from: 5, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'answers', value: '0' }],
          },
          {
            hint: 'The first * goes last. Left: 2. Right: 3-4*5, which needs solving first.',
            pointers: [{ row: 0, at: 1, label: 'last', tone: 'red' }],
            marks: [
              { row: 0, from: 0, tone: 'blue', style: 'bracket' },
              { row: 0, from: 2, to: 6, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'left', value: '2 → [2]', tone: 'blue' },
              { label: 'right', value: '3-4*5 → ?', tone: 'orange' },
            ],
          },
          {
            hint: '3-4*5 splits too: 3 - (4*5) = -17, and (3-4) * 5 = -5.',
            pointers: [
              { row: 0, at: 3, label: 'or', tone: 'purple' },
              { row: 0, at: 5, label: 'or', tone: 'purple' },
            ],
            marks: [{ row: 0, from: 2, to: 6, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'right', value: '3-4*5 → [-17, -5]', tone: 'orange' },
              { label: 'notebook', value: '4*5, 3-4, 3-4*5…', tone: 'yellow' },
            ],
          },
          {
            hint: 'Pair left 2 with each right value: 2 * -17 = -34, 2 * -5 = -10.',
            values: [tokens, upTo(2)],
            pointers: [{ row: 0, at: 1, label: 'last', tone: 'red' }],
            marks: [{ row: 1, from: 0, to: 1, tone: 'green', style: 'ring' }],
            board: [{ label: 'answers', value: '2' }],
          },
          {
            hint: 'The - goes last. 2*3 → 6. 4*5 → 20, read from the notebook. 6 - 20 = -14.',
            values: [tokens, upTo(3)],
            pointers: [{ row: 0, at: 3, label: 'last', tone: 'red' }],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { row: 0, from: 4, to: 6, tone: 'orange', style: 'bracket' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'left', value: '2*3 → [6]', tone: 'blue' },
              { label: 'right', value: '4*5 → [20] memo', tone: 'yellow' },
              { label: 'answers', value: '3' },
            ],
          },
          {
            hint: 'The last * goes last. 2*3-4 → -2 or 2 (its halves from the notebook). Times 5.',
            values: [tokens, all5],
            pointers: [{ row: 0, at: 5, label: 'last', tone: 'red' }],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'blue', style: 'bracket' },
              { row: 0, from: 6, tone: 'orange', style: 'bracket' },
              { row: 1, from: 3, to: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'left', value: '2*3-4 → [-2, 2]', tone: 'blue' },
              { label: 'right', value: '5 → [5] memo', tone: 'yellow' },
              { label: 'answers', value: '5' },
            ],
          },
          {
            hint: 'Every operator had its turn. 5 answers: -2 * 5 = -10 and 2 * 5 = 10 came last.',
            marks: [{ row: 1, from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'answers', value: '5', tone: 'green' }],
            say: { text: 'one answer per way to bracket', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'memo',
      label: 'The notebook',
      title: 'Write each piece’s answers down',
      tone: 'yellow',
      body: [
        'The same piece shows up in different splits: 4*5 is needed inside 3-4*5 and again next to the -.',
        'So the first time a piece is solved, its values go in a [[yellow|notebook]] (a memo). Next time, just read them back.',
      ],
      note: 'For 1+2+…+9 the gap is huge: 241 calls with the notebook, 6,561 without.',
      scene: {
        kind: 'cards',
        headline: 'Solving 2*3-4*5',
        cards: [
          {
            title: 'No notebook',
            lines: ['re-solves 4*5, 2*3 …', 'every time they appear'],
            value: '27 calls',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'With notebook',
            lines: ['10 pieces solved once', '11 read from the memo'],
            value: '21 calls',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'The notebook is keyed by the piece’s text, like "4*5".',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Five ways, five answers',
      tone: 'pink',
      body: [
        'In the order found: [[pink|-34, -10, -14, -10, 10]]. One answer per way to bracket.',
        '-10 appears **twice**: 2 * ((3-4)*5) and (2*(3-4)) * 5 are different ways that land on the same value.',
      ],
      note: 'Answer for "2*3-4*5": [-34, -10, -14, -10, 10], in any order, duplicates kept.',
      scene: {
        kind: 'array',
        headline: 'All five results',
        rows: [{ label: 'answers', values: all5 }],
        frames: [
          {
            hint: 'Five answers, one for each bracketing.',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'ways', value: '5', tone: 'pink' }],
          },
          {
            hint: 'Boxes 1 and 3 are both -10: two different ways, one value. Both stay.',
            marks: [
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'ways', value: '5', tone: 'pink' }],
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
        'btWays solves one piece: check the notebook, else split at every operator, solve both sides, and pair up their values. A piece with no operator is just its number.',
      ],
      note: 'btApply does the one sign at the split: +, - or *.',
      scene: {
        kind: 'code',
        code: "import \"strconv\"\n\nfunc operatorCombinations(expr string) []int {\n\tmemo := make(map[string][]int)\n\treturn btWays(expr, memo)\n}\n\nfunc btWays(expr string, memo map[string][]int) []int {\n\tif cached, ok := memo[expr]; ok {\n\t\treturn cached\n\t}\n\tres := make([]int, 0)\n\tfor i := 0; i < len(expr); i++ {\n\t\top := expr[i]\n\t\tif op != '+' && op != '-' && op != '*' {\n\t\t\tcontinue\n\t\t}\n\t\tleft := btWays(expr[:i], memo)\n\t\tright := btWays(expr[i+1:], memo)\n\t\tfor _, a := range left {\n\t\t\tfor _, b := range right {\n\t\t\t\tres = append(res, btApply(a, op, b))\n\t\t\t}\n\t\t}\n\t}\n\tif len(res) == 0 {\n\t\tvalue, _ := strconv.Atoi(expr)\n\t\tres = append(res, value)\n\t}\n\tmemo[expr] = res\n\treturn res\n}\n\nfunc btApply(a int, op byte, b int) int {\n\tswitch op {\n\tcase '+':\n\t\treturn a + b\n\tcase '-':\n\t\treturn a - b\n\t}\n\treturn a * b\n}\n",
        notes: [
          {
            match: 'memo := make(map[string][]int)',
            note: 'the notebook: piece → its values',
            tone: 'yellow',
            role: 'setup',
            why: 'Pieces like 4*5 come up in several splits; keyed by their text, each is solved only once (21 calls instead of 27).',
          },
          {
            match: 'return btWays(expr, memo)',
            note: 'solve the whole blackboard',
            tone: 'blue',
            role: 'recurse',
            why: 'The whole sum is just the biggest piece, so the same split-and-pair steps solve it.',
          },
          {
            match: 'if cached, ok := memo[expr]; ok {',
            note: 'solved before? read it back',
            tone: 'yellow',
            role: 'lookup',
            why: '4*5 is needed inside 3-4*5 and again beside the -; the second time, its [20] comes straight from the notebook.',
          },
          {
            match: 'return cached',
            note: 'the values from the notebook',
            tone: 'yellow',
            role: 'result',
            why: 'Skips all the splitting below, because the answer is already written down.',
          },
          {
            match: 'res := make([]int, 0)',
            note: 'every value this piece can have',
            tone: 'green',
            role: 'setup',
            why: 'Each split adds its pairings here; for 2*3-4*5 that ends as five values.',
          },
          {
            match: 'for i := 0; i < len(expr); i++ {',
            note: 'each spot could be the last sign',
            tone: 'purple',
            role: 'loop',
            why: 'Every operator takes a turn being done last, which is how every bracketing gets found once.',
          },
          {
            match: 'op := expr[i]',
            note: 'the character at this spot',
            tone: 'purple',
            role: 'lookup',
            why: 'We need to know if this spot holds a digit or an operator.',
          },
          {
            match: "if op != '+' && op != '-' && op != '*' {",
            note: 'split only at an operator',
            tone: 'red',
            role: 'guard',
            why: 'Cutting in the middle of a number like 23 would make no sense, so digits are skipped.',
          },
          {
            match: 'continue',
            note: 'a digit: move on',
            tone: 'red',
            role: 'guard',
            why: 'Jumps to the next spot without splitting here.',
          },
          {
            match: 'left := btWays(expr[:i], memo)',
            note: 'every value of the left part',
            tone: 'blue',
            role: 'recurse',
            why: 'The left part is the same puzzle, only smaller: 2 gives [2], 2*3-4 gives [-2, 2].',
          },
          {
            match: 'right := btWays(expr[i+1:], memo)',
            note: 'every value of the right part',
            tone: 'orange',
            role: 'recurse',
            why: 'Same for the right side: 3-4*5 gives [-17, -5].',
          },
          {
            match: 'for _, a := range left {',
            note: 'each left value…',
            tone: 'green',
            role: 'loop',
            why: 'Any bracketing of the left side can go with any bracketing of the right side.',
          },
          {
            match: 'for _, b := range right {',
            note: '…meets each right value',
            tone: 'green',
            role: 'loop',
            why: 'So 2 × [-17, -5] gives two answers, -34 and -10.',
          },
          {
            match: 'res = append(res, btApply(a, op, b))',
            note: 'pair every left with every right',
            tone: 'green',
            role: 'push',
            why: 'The last sign joins the two sides; equal answers like -10 are kept twice, one per bracketing.',
          },
          {
            match: 'if len(res) == 0 {',
            note: 'no operator: just a number',
            tone: 'purple',
            role: 'guard',
            why: 'A piece with no sign, like 5, has nothing to split, so its only value is itself.',
          },
          {
            match: 'value, _ := strconv.Atoi(expr)',
            note: 'read the number',
            tone: 'purple',
            role: 'setup',
            why: 'Turns the text "5" into the number 5.',
          },
          {
            match: 'res = append(res, value)',
            note: 'its only value',
            tone: 'purple',
            role: 'push',
            why: 'A single number can be bracketed only one way.',
          },
          {
            match: 'memo[expr] = res',
            note: 'write it in the notebook',
            tone: 'yellow',
            role: 'store',
            why: "Saved under the piece's text, so the next split that needs it reads it back instead of solving again.",
          },
          {
            match: 'return res',
            note: 'all values of this piece',
            tone: 'green',
            role: 'result',
            why: 'Hands the list up to the split that asked for this piece.',
          },
          {
            match: 'switch op {',
            note: 'which sign joins the sides?',
            tone: 'orange',
            role: 'branch',
            why: 'Each operator works the two values differently.',
          },
          {
            match: "case '+':",
            note: 'a plus',
            tone: 'orange',
            role: 'branch',
            why: 'Each case turns a sign character into its sum; 2*3-4*5 has no +, so this case never runs here.',
          },
          {
            match: 'return a + b',
            note: 'add',
            tone: 'orange',
            role: 'result',
            why: 'One left value joined with one right value; every pair of values gets its own answer.',
          },
          {
            match: "case '-':",
            note: 'a minus',
            tone: 'orange',
            role: 'branch',
            why: 'The - case, like 6 - 20 = -14.',
          },
          {
            match: 'return a - b',
            note: 'subtract',
            tone: 'orange',
            role: 'result',
            why: 'Order matters: left minus right.',
          },
          {
            match: 'return a * b',
            note: 'otherwise it is ×: multiply',
            tone: 'orange',
            role: 'result',
            why: 'Only +, - and * are split on, so anything left over is a ×.',
          },
        ],
        cost: {
          time: 'answers grow like Catalan numbers: 5, 42, 16,796 …',
          space: 'the memo: every piece and all of its values',
        },
      },
    },
  ],
};

export default spec;
