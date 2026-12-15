import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: num = "232", target = 8 → ["2+3*2", "2*3+2"] (Go output, same order).
 * Instrumented trace (eval = value so far, prev = the last piece added):
 *   "2"      eval 2  prev 2
 *     "2+3"  eval 5  prev 3   → +2: 7   −2: 3   *2: 5 − 3 + 6 = 8 SAVE
 *     "2-3"  eval −1 prev −3  → +2: 1   −2: −3  *2: −1 + 3 − 6 = −4
 *     "2*3"  eval 2 − 2 + 6 = 6, prev 6 → +2: 8 SAVE   −2: 4   *2: 6 − 6 + 12 = 12
 *     "2+32": 34   "2-32": −30   "2*32": 64
 *   "23"     eval 23 → +2: 25   −2: 21   *2: 46
 *   "232"    eval 232
 * 16 full expressions checked (= 4 × 4), 22 calls in all. Two hit 8.
 */

const digits = ['2', '3', '2'];

type Board = NonNullable<ArrayFrame['board']>;
const state = (evalNow: string, prev: string, found: number): Board => [
  { label: 'eval', value: evalNow, tone: 'blue' },
  { label: 'prev', value: prev, tone: 'purple' },
  { label: 'found', value: String(found), tone: 'green' },
];
const ends = (values: string, found: number): Board => [
  { label: 'ends at', value: values, tone: 'red' },
  { label: 'found', value: String(found), tone: 'green' },
];

const spec: ScribbleSpec = {
  itemId: 'imp-31-expression-add-operators',
  title: 'How Expression Add Operators works',
  kicker: 'Three digit cards, a pile of signs, and a sum that has to land on 8',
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
        footer: 'List every way. The digits stay in their order.',
      },
    },
    {
      id: 'counts',
      label: 'So many tries',
      title: 'Four choices in every gap',
      tone: 'pink',
      body: [
        'Each gap gets one of four things: +, −, × or glue. Two gaps make 4 × 4 = 16 tries.',
        'Every extra digit adds a gap and multiplies the tries by 4 again.',
      ],
      note: 'There is no shortcut that skips trying them. The trick is to keep each try cheap.',
      scene: {
        kind: 'growth',
        headline: 'How many expressions to try?',
        rows: [
          { left: '3 digits', right: '16 tries' },
          { left: '6 digits', right: '1,024 tries' },
          { left: '10 digits', right: '262,144 tries' },
        ],
        mood: 'worried',
        footer: 'n digits → 4ⁿ⁻¹ tries.',
      },
    },
    {
      id: 'order',
      label: 'The × trap',
      title: 'What is 2 + 3 × 2?',
      tone: 'orange',
      body: [
        'Building the sum left to right is easy: 2 + 3 = 5, then 5 × 2 = 10. But that is **wrong**.',
        '× comes first: 3 × 2 = 6, then 2 + 6 = [[orange|8]]. When a × shows up, the piece just before it has to be taken back.',
      ],
      note: 'So we keep two numbers: the total so far (eval) and the last piece we added (prev).',
      scene: {
        kind: 'cards',
        headline: 'Left to right, or × first?',
        cards: [
          {
            title: 'Left to right',
            lines: ['2 + 3 = 5', 'then 5 × 2 = 10', 'wrong answer'],
            value: '10',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: '× goes first',
            lines: ['3 × 2 = 6 first', 'then 2 + 6 = 8', 'the real value'],
            value: '8',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'undo',
      label: 'The undo trick',
      title: 'Take the last piece back',
      tone: 'blue',
      body: [
        'Keep a running total [[blue|eval]] and the last piece added, [[purple|prev]]. For + and −, just add the piece and remember it.',
        'For ×, the last piece was added too soon. Take it back (eval − prev), then add prev × the new number instead.',
      ],
      note: 'New prev after × is prev × number, so a chain like 2 × 3 × 2 keeps working.',
      scene: {
        kind: 'array',
        headline: 'Working out 2 + 3 * 2',
        rows: [{ label: 'expr', values: ['2', '+', '3', '*', '2'] }],
        frames: [
          {
            hint: 'Read 2: the total is 2, and the last piece is 2.',
            marks: [{ from: 0, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'eval', value: '2', tone: 'blue' },
              { label: 'prev', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: '+3: the total becomes 2 + 3 = 5. The last piece is now 3.',
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'eval', value: '5', tone: 'blue' },
              { label: 'prev', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: '*2: take the 3 back (5 − 3), add 3 × 2 instead. The total is 8!',
            marks: [
              { from: 0, to: 4, tone: 'blue', style: 'fill' },
              { from: 2, to: 4, tone: 'purple', style: 'bracket' },
            ],
            board: [
              { label: 'eval', value: '5 − 3 + 6 = 8', tone: 'blue' },
              { label: 'prev', value: '3 × 2 = 6', tone: 'purple' },
            ],
            say: { text: 'eval − prev + prev × val', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Try every gap',
      title: 'Try every number and every sign',
      tone: 'green',
      body: [
        'Each step picks the next number: 1 digit, or more digits glued. Then it tries +, − and × in front of it. The [[orange|bracket]] is the number just read.',
        'When all digits are used, check the total. Equal to 8? Save the expression.',
      ],
      note: 'The very first number gets no sign in front of it.',
      scene: {
        kind: 'array',
        headline: 'The digits 2 3 2, target 8',
        rows: [{ label: 'digits', values: digits }],
        frames: [
          {
            hint: 'Start: nothing written yet. The first number begins at spot 0.',
            pointers: [{ at: 0, label: 'idx', tone: 'blue' }],
            strip: { label: 'path', items: [] },
            board: state('0', '0', 0),
          },
          {
            hint: 'First number: just 2. No sign before it.',
            pointers: [{ at: 1, label: 'idx', tone: 'blue' }],
            marks: [{ from: 0, tone: 'orange', style: 'bracket' }],
            strip: { label: 'path', items: ['2'] },
            board: state('2', '2', 0),
          },
          {
            hint: 'Next number 3 with + → 2+3. Total 5, last piece 3.',
            pointers: [{ at: 2, label: 'idx', tone: 'blue' }],
            marks: [{ from: 1, tone: 'orange', style: 'bracket' }],
            strip: { label: 'path', items: ['2', '+', '3'] },
            board: state('5', '3', 0),
          },
          {
            hint: 'Last number 2: +2 makes 7, −2 makes 3. Both miss 8.',
            pointers: [{ at: 3, label: 'idx', tone: 'blue' }],
            marks: [{ from: 2, tone: 'orange', style: 'bracket' }],
            strip: { label: 'path', items: ['2', '+', '3'] },
            board: ends('7, 3', 0),
          },
          {
            hint: '*2: 5 − 3 + 3 × 2 = 8. A hit! Save 2+3*2.',
            pointers: [{ at: 3, label: 'idx', tone: 'blue' }],
            marks: [
              { from: 2, tone: 'orange', style: 'bracket' },
              { from: 0, to: 2, tone: 'green', style: 'done' },
            ],
            strip: { label: 'path', items: ['2', '+', '3', '*', '2'] },
            board: state('8', '6', 1),
            say: { text: 'saved 2+3*2', tone: 'green' },
          },
          {
            hint: 'Back up. 3 with − → 2-3, total −1. Then +2, −2, *2 end at 1, −3, −4. All miss.',
            pointers: [{ at: 2, label: 'idx', tone: 'blue' }],
            marks: [{ from: 1, tone: 'orange', style: 'bracket' }],
            strip: { label: 'path', items: ['2', '-', '3'] },
            board: ends('1, −3, −4', 1),
          },
          {
            hint: '3 with * → 2*3. Take back the 2, add 2 × 3: 2 − 2 + 6 = 6. Last piece 6.',
            pointers: [{ at: 2, label: 'idx', tone: 'blue' }],
            marks: [{ from: 1, tone: 'orange', style: 'bracket' }],
            strip: { label: 'path', items: ['2', '*', '3'] },
            board: state('6', '6', 1),
          },
          {
            hint: '+2: 6 + 2 = 8. Another hit! Save 2*3+2.',
            pointers: [{ at: 3, label: 'idx', tone: 'blue' }],
            marks: [
              { from: 2, tone: 'orange', style: 'bracket' },
              { from: 0, to: 2, tone: 'green', style: 'done' },
            ],
            strip: { label: 'path', items: ['2', '*', '3', '+', '2'] },
            board: state('8', '2', 2),
            say: { text: 'saved 2*3+2', tone: 'green' },
          },
          {
            hint: '−2 makes 4. *2 makes 6 − 6 + 12 = 12. Both miss.',
            pointers: [{ at: 3, label: 'idx', tone: 'blue' }],
            marks: [{ from: 2, tone: 'orange', style: 'bracket' }],
            strip: { label: 'path', items: ['2', '*', '3'] },
            board: ends('4, 12', 2),
          },
          {
            hint: 'Back after the 2. Glue 3 and 2 into 32: 2+32, 2-32, 2*32 end at 34, −30, 64.',
            pointers: [{ at: 3, label: 'idx', tone: 'blue' }],
            marks: [{ from: 1, to: 2, tone: 'orange', style: 'bracket' }],
            strip: { label: 'path', items: ['2', '?', '32'] },
            board: ends('34, −30, 64', 2),
          },
          {
            hint: 'Back to the start. First number 23: +2, −2, *2 end at 25, 21, 46. All miss.',
            pointers: [{ at: 2, label: 'idx', tone: 'blue' }],
            marks: [{ from: 0, to: 1, tone: 'orange', style: 'bracket' }],
            strip: { label: 'path', items: ['23', '?', '2'] },
            board: ends('25, 21, 46', 2),
          },
          {
            hint: 'Last try: all three digits glued, 232. Not 8. Every try is done.',
            pointers: [{ at: 3, label: 'idx', tone: 'blue' }],
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'bracket' }],
            strip: { label: 'path', items: ['232'] },
            board: ends('232', 2),
            say: { text: '16 full tries, 2 hits', tone: 'green' },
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
        'Both hits use one + and one ×. In each, the × part is worked out first: 3 × 2 = 6 and 2 × 3 = 6, then + 2 makes 8.',
        'The answer is [[pink|2+3*2]] and [[pink|2*3+2]], in any order.',
      ],
      note: 'The other 14 full tries miss 8.',
      scene: {
        kind: 'array',
        headline: 'The × part goes first',
        rows: [
          { label: 'hit 1', values: ['2', '+', '3', '*', '2'] },
          { label: 'hit 2', values: ['2', '*', '3', '+', '2'] },
        ],
        frames: [
          {
            hint: 'Shaded = the × part. Each one makes 6, and 6 + 2 = 8.',
            marks: [
              { row: 0, from: 2, to: 4, tone: 'purple', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'hit 1', value: '2 + 6 = 8', tone: 'pink' },
              { label: 'hit 2', value: '6 + 2 = 8', tone: 'pink' },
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
        'btAddOperators is one step: idx is where the next number starts, path is the expression so far, eval the total, prev the last piece added.',
      ],
      note: 'A number starting with 0 may only be the single digit 0. That is the break.',
      scene: {
        kind: 'code',
        code: 'import "strconv"\n\nfunc addOperators(num string, target int) []string {\n\tres := []string{}\n\tbtAddOperators(num, target, 0, "", 0, 0, &res)\n\treturn res\n}\n\nfunc btAddOperators(num string, target, idx int, path string, eval, prev int, res *[]string) {\n\tif idx == len(num) {\n\t\tif eval == target {\n\t\t\t*res = append(*res, path)\n\t\t}\n\t\treturn\n\t}\n\tfor i := idx; i < len(num); i++ {\n\t\tif i > idx && num[idx] == \'0\' {\n\t\t\tbreak\n\t\t}\n\t\tsub := num[idx : i+1]\n\t\tval, _ := strconv.Atoi(sub)\n\t\tif idx == 0 {\n\t\t\tbtAddOperators(num, target, i+1, sub, val, val, res)\n\t\t} else {\n\t\t\tbtAddOperators(num, target, i+1, path+"+"+sub, eval+val, val, res)\n\t\t\tbtAddOperators(num, target, i+1, path+"-"+sub, eval-val, -val, res)\n\t\t\tbtAddOperators(num, target, i+1, path+"*"+sub, eval-prev+prev*val, prev*val, res)\n\t\t}\n\t}\n}\n',
        notes: [
          {
            match: 'res := []string{}',
            note: 'an empty list of hits',
            tone: 'green',
            role: 'setup',
            why: 'Every expression that makes exactly 8 is added here.',
          },
          {
            match: 'btAddOperators(num, target, 0, "", 0, 0, &res)',
            note: 'start: no digits read, total 0',
            tone: 'purple',
            role: 'recurse',
            why: 'The first step reads from digit 0 with an empty expression, eval 0 and prev 0.',
          },
          {
            match: 'return res',
            note: '2+3*2 and 2*3+2',
            tone: 'pink',
            role: 'result',
            why: 'After all 16 full expressions are checked, only the two that make 8 are in the list.',
          },
          {
            match: 'if idx == len(num) {',
            note: 'every digit used',
            tone: 'green',
            role: 'guard',
            why: 'An expression is only finished when all three cards are in it; only then can we judge its total.',
          },
          {
            match: 'if eval == target {',
            note: 'all digits used: hit the target? save',
            tone: 'green',
            role: 'compare',
            why: 'eval already follows the × first rule, so comparing it with 8 tells us if this expression is a hit.',
          },
          {
            match: '*res = append(*res, path)',
            note: 'save the expression',
            tone: 'green',
            role: 'push',
            why: 'path is the expression text, like "2+3*2", built up as the cards were read.',
          },
          {
            match: 'return',
            note: 'no digits left: go back',
            tone: 'green',
            role: 'guard',
            why: 'Hit or miss, there are no more gaps to fill, so this branch ends.',
          },
          {
            match: 'for i := idx; i < len(num); i++ {',
            note: 'next number ends at i: 2, 23, 232',
            tone: 'orange',
            role: 'loop',
            why: 'Each end spot gives a longer glued number, so the glue choice is tried along with +, − and ×.',
          },
          {
            match: "if i > idx && num[idx] == '0' {",
            note: 'no numbers like 05',
            tone: 'teal',
            role: 'guard',
            why: "A number with more than one digit can't start with 0, so gluing after a 0 is never allowed.",
          },
          {
            match: 'break',
            note: 'stop gluing after a 0',
            tone: 'teal',
            role: 'guard',
            why: 'Any longer number from here would also start with 0, so the whole loop can stop.',
          },
          {
            match: 'sub := num[idx : i+1]',
            note: 'next number: 1 digit, or more glued',
            tone: 'orange',
            role: 'lookup',
            why: 'This is the bracket in the walk: the digits from idx to i form the next number, as text.',
          },
          {
            match: 'val, _ := strconv.Atoi(sub)',
            note: 'turn the text into a number',
            tone: 'orange',
            role: 'setup',
            why: 'We need the value to update the total; the text sub goes into the expression.',
          },
          {
            match: 'if idx == 0 {',
            note: 'first number: no sign in front',
            tone: 'purple',
            role: 'branch',
            why: "An expression can't start with a sign, so the first number just becomes the total and the last piece.",
          },
          {
            match: 'btAddOperators(num, target, i+1, sub, val, val, res)',
            note: 'start the total with this number',
            tone: 'purple',
            role: 'recurse',
            why: 'eval and prev both start as the first number, like 2, so a later × can take it back.',
          },
          {
            match: 'path+"+"+sub, eval+val, val, res)',
            note: '+: add it; prev = val',
            tone: 'blue',
            role: 'recurse',
            why: 'Plus is easy: add the number and remember it as prev, in case a × follows and needs it back.',
          },
          {
            match: 'path+"-"+sub, eval-val, -val, res)',
            note: '−: subtract; prev = −val',
            tone: 'blue',
            role: 'recurse',
            why: 'Minus is adding a negative piece, so prev = −val lets a later × undo it the same way.',
          },
          {
            match: 'eval-prev+prev*val, prev*val, res)',
            note: '×: take prev back, add prev × val',
            tone: 'pink',
            role: 'recurse',
            why: '× must come first: 2+3 was 5, so take back the 3 and add 3×2: 5 − 3 + 6 = 8. The new prev is the whole product.',
          },
        ],
        cost: {
          time: 'up to 4ⁿ⁻¹ expressions, each built in O(n) → O(n · 4ⁿ)',
          space: 'n nested calls, plus the expressions saved',
        },
      },
    },
  ],
};

export default spec;
