import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: num = "232", target = 8 → ["2+3*2", "2*3+2"] (Go output, same order).
 * Instrumented trace: build writes 16 full expressions (22 calls), each checked from scratch:
 *   2+3+2 7 · 2+3-2 3 · 2+3*2 8 HIT · 2-3+2 1 · 2-3-2 −3 · 2-3*2 −4 · 2*3+2 8 HIT ·
 *   2*3-2 4 · 2*3*2 12 · 2+32 34 · 2-32 −30 · 2*32 64 · 23+2 25 · 23-2 21 · 23*2 46 · 232
 * evaluateExpression (terms = the pile; a number is filed when the next sign or the end is reached):
 *   "2+3*2": + 2 → [2]; + 3 → [2 3]; * 2 → [2 6]; total 8
 *   "2-3*2": + 2 → [2]; − 3 → [2 −3]; * 2 → [2 −6]; total −4
 *   "2*3+2": + 2 → [2]; * 3 → [6]; + 2 → [6 2]; total 8
 */

type Board = NonNullable<ArrayFrame['board']>;
const tally = (value: string, checked: number, found: number): Board => [
  { label: 'value', value, tone: 'blue' },
  { label: 'checked', value: String(checked), tone: 'purple' },
  { label: 'found', value: String(found), tone: 'green' },
];
const filed = (number: string, sign: string): Board => [
  { label: 'number', value: number, tone: 'blue' },
  { label: 'sign before', value: sign, tone: 'purple' },
];

const spec: ScribbleSpec = {
  itemId: 'imp-31-expression-add-operators',
  solution: {
    approachId: 'deferred-stack-evaluation',
    label: 'Deferred stack evaluation',
    file: 'variants/deferred-stack-evaluation.go',
  },
  title: 'Add Operators: write, then check',
  kicker: 'Write each expression out in full, then work it out with a pile of terms',
  steps: [
    {
      id: 'story',
      label: 'Digit cards',
      title: 'Put signs between the cards',
      tone: 'teal',
      body: [
        'Three cards lie in a row: **2 3 2**. In each gap you may put **+**, **−** or **×**, or push the cards together so 2 and 3 become **23**.',
        'Find every way to make the sum equal **8**. Normal maths rules apply: × is worked out before + and −.',
      ],
      note: 'In the answer × is written *. A number may not start with 0, so “05” is not allowed.',
      scene: {
        kind: 'story',
        headline: 'Make 2 _ 3 _ 2 equal 8',
        props: [
          { icon: 'cards', label: 'Digit cards', sub: '2 3 2', tone: 'orange', badge: '3' },
          { icon: 'puzzle', label: 'In each gap', sub: '+ − × or glue', tone: 'blue' },
          { icon: 'flag', label: 'Target', sub: '= 8', tone: 'pink', badge: '8' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'must equal', tone: 'faint', dashed: true },
        ],
        footer: 'This time: write each sum out in full, then work it out.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count as you go, or check at the end?',
      tone: 'pink',
      body: [
        'The main way keeps a running total while it builds, and when a × shows up it takes the last piece back (the prev trick).',
        'This way does no maths while building. It [[green|writes every expression in full]], then works each one out from scratch. Easier to trust, but each of the 16 expressions is read again from its first digit.',
      ],
      note: 'Same 16 tries, same two hits. The difference is when the adding up happens.',
      scene: {
        kind: 'cards',
        headline: 'When does the maths happen?',
        cards: [
          {
            title: 'Total as you go',
            lines: ['keep eval and prev', 'undo prev on ×', 'the main way'],
            value: 'O(n·4ⁿ)',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Check at the end',
            lines: ['write the whole expression', 'then work it out', 'a pile makes × go first'],
            value: 'O(n·4ⁿ)',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow write-then-check.',
      },
    },
    {
      id: 'pile',
      label: 'The pile of terms',
      title: 'Work out 2+3*2 with a pile',
      tone: 'orange',
      body: [
        'Read left to right. A number is only filed when the [[purple|next sign]] (or the end) is reached, using the sign that stood **before** it.',
        'A + puts the number on the pile as a new term. A [[orange|×]] multiplies the **top** term instead, so × is worked out before anything is added.',
      ],
      note: 'At the end, add up everything on the pile. That is the value.',
      scene: {
        kind: 'array',
        headline: 'Working out 2 + 3 * 2',
        rows: [{ label: 'expr', values: ['2', '+', '3', '*', '2'] }],
        frames: [
          {
            hint: 'An empty pile. Pretend a + stands before the first number.',
            pointers: [{ at: 0, label: 'read', tone: 'blue' }],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'sign before', value: '+', tone: 'purple' }],
          },
          {
            hint: 'Read 2 and reach the +. The 2 had a + before it: put 2 on the pile.',
            pointers: [{ at: 1, label: 'read', tone: 'blue' }],
            marks: [{ from: 0, tone: 'blue', style: 'fill' }],
            strip: { label: 'stack', items: ['2'] },
            board: filed('2', '+'),
          },
          {
            hint: 'Read 3 and reach the *. The 3 had a + before it, so it goes on the pile too.',
            pointers: [{ at: 3, label: 'read', tone: 'blue' }],
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'fill' }],
            strip: { label: 'stack', items: ['2', '3'] },
            board: filed('3', '+'),
          },
          {
            hint: 'Read 2 and reach the end. The 2 had a × before it: multiply the top, 3 × 2 = 6.',
            pointers: [{ at: 5, label: 'read', tone: 'blue' }],
            marks: [
              { from: 0, to: 4, tone: 'blue', style: 'fill' },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['2', '6'] },
            board: filed('2', '×'),
            say: { text: 'top 3 × 2 → 6', tone: 'orange' },
          },
          {
            hint: 'Every number is filed. Add up the pile: 2 + 6 = 8. A hit!',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            strip: { label: 'stack', items: ['2', '6'] },
            board: [{ label: 'total', value: '2 + 6 = 8', tone: 'green' }],
            say: { text: '× was done first, all by itself', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'minus',
      label: 'Minus signs',
      title: 'A minus files a negative number',
      tone: 'blue',
      body: [
        'A − sign puts the number on the pile **with a minus**: −3, not 3.',
        'That way a later × still works on the right number, and the last step can simply add up the whole pile.',
      ],
      note: 'Only three moves ever happen: push a number, push its negative, or multiply the top.',
      scene: {
        kind: 'array',
        headline: 'Working out 2 − 3 * 2',
        rows: [{ label: 'expr', values: ['2', '-', '3', '*', '2'] }],
        frames: [
          {
            hint: 'Same pile trick on 2-3*2. Empty pile, a + before the first number.',
            pointers: [{ at: 0, label: 'read', tone: 'blue' }],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'sign before', value: '+', tone: 'purple' }],
          },
          {
            hint: 'Reach the −: the 2 had a + before it. Pile: 2.',
            pointers: [{ at: 1, label: 'read', tone: 'blue' }],
            marks: [{ from: 0, tone: 'blue', style: 'fill' }],
            strip: { label: 'stack', items: ['2'] },
            board: filed('2', '+'),
          },
          {
            hint: 'Reach the *: the 3 had a − before it, so −3 goes on the pile.',
            pointers: [{ at: 3, label: 'read', tone: 'blue' }],
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'fill' }],
            strip: { label: 'stack', items: ['2', '−3'] },
            board: filed('3', '−'),
          },
          {
            hint: 'The end: the 2 had a × before it. Multiply the top: −3 × 2 = −6.',
            pointers: [{ at: 5, label: 'read', tone: 'blue' }],
            marks: [
              { from: 0, to: 4, tone: 'blue', style: 'fill' },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['2', '−6'] },
            board: filed('2', '×'),
          },
          {
            hint: 'Add up: 2 + (−6) = −4. Not 8, so 2-3*2 is not saved.',
            marks: [{ from: 0, to: 4, tone: 'red', style: 'cross' }],
            strip: { label: 'stack', items: ['2', '−6'] },
            board: [{ label: 'total', value: '2 + (−6) = −4', tone: 'red' }],
            say: { text: '−4 ≠ 8', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Write all 16',
      title: 'Write every expression, then check',
      tone: 'green',
      body: [
        'The builder picks the next number, one digit first and then longer glued ones, and writes +, then −, then × in front of it. Only when every digit is placed does it check the expression with the pile.',
        'A [[orange|bracket]] marks digits glued into one number. A **?** gap stands for all three signs, tried one after another.',
      ],
      note: 'Changed signs are crossed out: the builder went back and tried the next one.',
      scene: {
        kind: 'array',
        headline: 'The digits 2 3 2, target 8',
        rows: [{ label: 'try', values: ['2', '?', '3', '?', '2'] }],
        frames: [
          {
            hint: 'Two gaps to fill. Nothing is worked out until an expression is complete.',
            board: tally('–', 0, 0),
          },
          {
            values: [['2', '+', '3', '+', '2']],
            hint: '2+3+2 is complete. Check it: 7. Miss.',
            board: tally('7', 1, 0),
          },
          {
            values: [['2', '+', '3', '-', '2']],
            hint: '2+3-2 → 3. Miss.',
            board: tally('3', 2, 0),
          },
          {
            values: [['2', '+', '3', '*', '2']],
            hint: '2+3*2 → the pile is 2, 6 → 8. Hit! Save it.',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: tally('8', 3, 1),
            say: { text: 'saved 2+3*2', tone: 'green' },
          },
          {
            values: [['2', '-', '3', '+', '2']],
            hint: 'Back to the first gap: −. 2-3+2 → 1.',
            board: tally('1', 4, 1),
          },
          {
            values: [['2', '-', '3', '-', '2']],
            hint: '2-3-2 → −3.',
            board: tally('−3', 5, 1),
          },
          {
            values: [['2', '-', '3', '*', '2']],
            hint: '2-3*2 → −4, the pile we just worked out.',
            board: tally('−4', 6, 1),
          },
          {
            values: [['2', '*', '3', '+', '2']],
            hint: '2*3+2 → the pile is 6, 2 → 8. Hit! Save it.',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: tally('8', 7, 2),
            say: { text: 'saved 2*3+2', tone: 'green' },
          },
          {
            values: [['2', '*', '3', '-', '2']],
            hint: '2*3-2 → 4.',
            board: tally('4', 8, 2),
          },
          {
            values: [['2', '*', '3', '*', '2']],
            hint: '2*3*2 → 12. All nine with three numbers are checked.',
            board: tally('12', 9, 2),
          },
          {
            values: [['2', '?', '3', '', '2']],
            hint: 'Glue 3 and 2 into 32: 2+32, 2-32, 2*32 → 34, −30, 64.',
            marks: [{ from: 2, to: 4, tone: 'orange', style: 'bracket' }],
            board: tally('34, −30, 64', 12, 2),
          },
          {
            values: [['2', '', '3', '?', '2']],
            hint: 'Glue 2 and 3 into 23: 23+2, 23-2, 23*2 → 25, 21, 46.',
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'bracket' }],
            board: tally('25, 21, 46', 15, 2),
          },
          {
            values: [['2', '', '3', '', '2']],
            hint: 'Glue all three: 232. Not 8. 16 expressions written and checked.',
            marks: [{ from: 0, to: 4, tone: 'orange', style: 'bracket' }],
            board: tally('232', 16, 2),
            say: { text: '16 checks, 2 hits', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two ways to make 8',
      tone: 'pink',
      body: [
        'Both hits use one + and one ×. On the pile the × part becomes a single term, 6, and then 6 + 2 or 2 + 6 makes 8.',
        'The answer is [[pink|2+3*2]] and [[pink|2*3+2]], in any order.',
      ],
      note: 'The other 14 expressions were written and checked too. They miss 8.',
      scene: {
        kind: 'array',
        headline: 'The × part becomes one term',
        rows: [
          { label: 'hit 1', values: ['2', '+', '3', '*', '2'] },
          { label: 'hit 2', values: ['2', '*', '3', '+', '2'] },
        ],
        frames: [
          {
            hint: 'Shaded = the × part, multiplied on the top of the pile. Each one makes 6.',
            marks: [
              { row: 0, from: 2, to: 4, tone: 'purple', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'hit 1 pile', value: '2, 6 → 8', tone: 'pink' },
              { label: 'hit 2 pile', value: '6, 2 → 8', tone: 'pink' },
            ],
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
        'build writes the expression, gap by gap. evaluateExpression is the pile: terms holds it, operation is the sign before the number being read.',
      ],
      note: 'The loop runs one step past the end, so the last number gets filed too.',
      scene: {
        kind: 'code',
        code: "func addOperators(num string, target int) []string {\n\texpressions := []string{}\n\tvar build func(int, string)\n\tbuild = func(index int, expression string) {\n\t\tif index == len(num) {\n\t\t\tif evaluateExpression(expression) == target {\n\t\t\t\texpressions = append(expressions, expression)\n\t\t\t}\n\t\t\treturn\n\t\t}\n\t\tfor end := index; end < len(num); end++ {\n\t\t\tif end > index && num[index] == '0' {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tvalue := num[index : end+1]\n\t\t\tif index == 0 {\n\t\t\t\tbuild(end+1, value)\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tbuild(end+1, expression+\"+\"+value)\n\t\t\tbuild(end+1, expression+\"-\"+value)\n\t\t\tbuild(end+1, expression+\"*\"+value)\n\t\t}\n\t}\n\tbuild(0, \"\")\n\treturn expressions\n}\n\nfunc evaluateExpression(expression string) int {\n\tterms := []int{}\n\tvalue := 0\n\toperation := byte('+')\n\tfor index := 0; index <= len(expression); index++ {\n\t\tif index < len(expression) && expression[index] >= '0' && expression[index] <= '9' {\n\t\t\tvalue = value*10 + int(expression[index]-'0')\n\t\t\tcontinue\n\t\t}\n\t\tswitch operation {\n\t\tcase '+':\n\t\t\tterms = append(terms, value)\n\t\tcase '-':\n\t\t\tterms = append(terms, -value)\n\t\tcase '*':\n\t\t\tterms[len(terms)-1] *= value\n\t\t}\n\t\tif index < len(expression) {\n\t\t\toperation = expression[index]\n\t\t}\n\t\tvalue = 0\n\t}\n\ttotal := 0\n\tfor _, term := range terms {\n\t\ttotal += term\n\t}\n\treturn total\n}\n",
        notes: [
          {
            match: 'expressions := []string{}',
            note: 'the answers that make 8',
            tone: 'green',
            role: 'setup',
            why: 'Only finished expressions that work out to the target end up here.',
          },
          {
            match: 'var build func(int, string)',
            note: 'name the writer first…',
            tone: 'blue',
            role: 'setup',
            why: 'Declaring build before writing it lets the closure call itself.',
          },
          {
            match: 'build = func(index int, expression string)',
            note: '…it writes on from digit index',
            tone: 'blue',
            role: 'recurse',
            why: 'Each call carries the text written so far, like "2+3", and the next digit to read.',
          },
          {
            match: 'if index == len(num)',
            note: 'every digit used: complete',
            tone: 'green',
            role: 'guard',
            why: 'Only whole expressions are checked. This method never works out a half-written one.',
          },
          {
            match: 'if evaluateExpression(expression) == target',
            note: 'complete: work it out, then compare',
            tone: 'green',
            role: 'compare',
            why: 'All 16 expressions are worked out from scratch. That repeat work is what this simpler method costs.',
          },
          {
            match: 'expressions = append(expressions, expression)',
            note: 'a hit: keep it',
            tone: 'green',
            role: 'push',
            why: '"2+3*2" and "2*3+2" both make 8.',
          },
          {
            match: 'return',
            note: 'this one is finished',
            tone: 'green',
            role: 'guard',
            why: 'A complete expression can’t grow, so stop here.',
          },
          {
            match: 'for end := index; end < len(num)',
            note: 'take 1 digit, then glue on more',
            tone: 'orange',
            role: 'loop',
            why: 'The next number may be several digits glued: 2, 23 or 232.',
          },
          {
            match: "if end > index && num[index] == '0'",
            note: 'no numbers like 05',
            tone: 'teal',
            role: 'guard',
            why: 'A number can’t start with 0 unless it is just 0.',
          },
          {
            match: 'break',
            note: 'longer would start with 0 too',
            tone: 'teal',
            role: 'guard',
            why: 'Every longer number would also start with 0, so stop gluing.',
          },
          {
            match: 'value := num[index : end+1]',
            note: 'next number: 1 digit, or more glued',
            tone: 'orange',
            role: 'lookup',
            why: 'Cuts the digits from index to end: "3", then "32".',
          },
          {
            match: 'if index == 0',
            note: 'first number: no sign in front',
            tone: 'purple',
            role: 'branch',
            why: 'Nothing comes before the first number, so it needs no sign in front.',
          },
          {
            match: 'build(end+1, value)',
            note: 'the text starts with it',
            tone: 'purple',
            role: 'recurse',
            why: '"2" or "23" becomes the start of the expression.',
          },
          {
            match: 'continue',
            note: 'no signs for the first one',
            tone: 'purple',
            role: 'guard',
            why: 'The three sign calls below are only for later numbers.',
          },
          {
            match: 'build(end+1, expression+"+"+value)',
            note: 'write a + in the gap',
            tone: 'blue',
            role: 'recurse',
            why: 'Writes the + version, like "2+3", without working anything out yet.',
          },
          {
            match: 'build(end+1, expression+"-"+value)',
            note: 'then a − in the same gap',
            tone: 'red',
            role: 'recurse',
            why: 'Same gap, a − this time: "2-3".',
          },
          {
            match: 'build(end+1, expression+"*"+value)',
            note: 'then a × in the same gap',
            tone: 'orange',
            role: 'recurse',
            why: 'And ×: "2*3". Three calls per gap is why 16 expressions get written.',
          },
          {
            match: 'build(0, "")',
            note: 'start: nothing written yet',
            tone: 'blue',
            role: 'recurse',
            why: 'Begins at digit 0 with empty text.',
          },
          {
            match: 'return expressions',
            note: 'the hits: 2+3*2 and 2*3+2',
            tone: 'green',
            role: 'result',
            why: 'Of the 16 expressions written, only these two work out to 8, in the order build found them.',
          },
          {
            match: 'terms := []int{}',
            note: 'the pile of terms',
            tone: 'blue',
            role: 'setup',
            why: '× must happen before + and −, so finished terms wait on a pile and are added at the end.',
          },
          {
            match: 'value := 0',
            note: 'the number being read',
            tone: 'blue',
            role: 'setup',
            why: 'Digits arrive one at a time and build this number up.',
          },
          {
            match: "operation := byte('+')",
            note: 'a + before the first number',
            tone: 'purple',
            role: 'setup',
            why: 'The first number is just added, as if "+2" were written.',
          },
          {
            match: 'for index := 0; index <= len(expression)',
            note: 'every character, then one past the end',
            tone: 'blue',
            role: 'loop',
            why: 'The extra step past the end files the last number, which has no sign after it.',
          },
          {
            match: "expression[index] >= '0'",
            note: 'a digit?',
            tone: 'blue',
            role: 'branch',
            why: 'Digits belong to the number being read, not to a sign.',
          },
          {
            match: "value = value*10 + int(expression[index]-'0')",
            note: 'read a number digit by digit',
            tone: 'blue',
            role: 'update',
            why: '"32" is read as 3, then 3 × 10 + 2 = 32.',
          },
          {
            match: 'continue',
            note: 'keep reading digits',
            tone: 'blue',
            role: 'guard',
            why: 'The number isn’t finished until a sign or the end comes.',
          },
          {
            match: 'switch operation',
            note: 'file the number by its sign',
            tone: 'purple',
            role: 'branch',
            why: 'The sign BEFORE the number says what to do with it.',
          },
          {
            match: "case '+'",
            note: '+ in front',
            tone: 'blue',
            role: 'branch',
            why: 'A + number is simply added later.',
          },
          {
            match: 'terms = append(terms, value)',
            note: '+: a new term on the pile',
            tone: 'blue',
            role: 'push',
            why: '"2+3*2": 2, then 3 go on the pile as new terms.',
          },
          {
            match: "case '-'",
            note: '− in front',
            tone: 'red',
            role: 'branch',
            why: 'A − number is added later as a negative.',
          },
          {
            match: 'terms = append(terms, -value)',
            note: '−: a negative term',
            tone: 'red',
            role: 'push',
            why: 'Subtracting is adding a negative, so the pile can just be summed: 2 − 3 → [2 −3].',
          },
          {
            match: "case '*'",
            note: '× in front',
            tone: 'orange',
            role: 'branch',
            why: 'A × number joins the term before it right away.',
          },
          {
            match: 'terms[len(terms)-1] *= value',
            note: '×: multiply the top term',
            tone: 'orange',
            role: 'update',
            why: '× grabs only the last term: [2 3] × 2 → [2 6]. That is how × goes before + with no brackets.',
          },
          {
            match: 'if index < len(expression) {',
            note: 'not past the end?',
            tone: 'purple',
            role: 'guard',
            why: 'Past the end there is no sign to read.',
          },
          {
            match: 'operation = expression[index]',
            note: 'the sign for the next number',
            tone: 'purple',
            role: 'store',
            why: 'This sign waits until the next number is fully read.',
          },
          {
            match: 'value = 0',
            note: 'start the next number at 0',
            tone: 'blue',
            role: 'update',
            why: 'The number just filed is done; the next digits build a fresh one.',
          },
          {
            match: 'total := 0',
            note: 'start the sum at 0',
            tone: 'green',
            role: 'setup',
            why: 'Everything on the pile only needs adding now.',
          },
          {
            match: 'for _, term := range terms',
            note: 'every term on the pile',
            tone: 'green',
            role: 'loop',
            why: 'The pile only holds things to add, like [2 6].',
          },
          {
            match: 'total += term',
            note: 'add up the pile',
            tone: 'green',
            role: 'update',
            why: '[2 6] → 8, so "2+3*2" hits the target.',
          },
          {
            match: 'return total',
            note: 'the expression’s value',
            tone: 'green',
            role: 'result',
            why: '"2+3*2" gives 8 and "2-3*2" gives −4; build compares this number with the target.',
          },
        ],
        cost: {
          time: 'up to 4ⁿ⁻¹ expressions, each written and re-read → O(n · 4ⁿ)',
          space: 'n strings on the call stack, plus answers → O(n² + n·R)',
        },
      },
    },
  ],
};

export default spec;
