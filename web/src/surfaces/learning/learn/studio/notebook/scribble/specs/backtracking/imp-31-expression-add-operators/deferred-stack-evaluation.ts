import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-31-expression-add-operators/deferred-stack-evaluationPart2';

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
    ...stepsPart2,
  ],
};

export default spec;
