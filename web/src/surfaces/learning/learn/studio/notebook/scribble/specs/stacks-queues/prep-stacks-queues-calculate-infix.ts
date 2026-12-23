import type { ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-stacks-queues-calculate-infix/stepsPart2';

/*
 * Example: exp = "2+3*4-6/2" → 11.
 *
 * Instrumented trace of the catalog solution (stacks bottom → top):
 *   i=0 num 2  nums [2]            i=1 '+' ops empty → push, ops [+]
 *   i=2 num 3  nums [2, 3]         i=3 '*' top + (1) < * (2) → push, ops [+, *]
 *   i=4 num 4  nums [2, 3, 4]
 *   i=5 '-'    top * (2) ≥ − (1) → apply 3*4 = 12, nums [2, 12], ops [+]
 *              top + (1) ≥ − (1) → apply 2+12 = 14, nums [14], ops []
 *              push −, ops [−]
 *   i=6 num 6  nums [14, 6]        i=7 '/' top − (1) < / (2) → push, ops [−, /]
 *   i=8 num 2  nums [14, 6, 2]
 *   flush:     6/2 = 3 → nums [14, 3]; 14−3 = 11 → nums [11]      → 11
 */

const exp: SpecCell[] = ['2', '+', '3', '*', '4', '-', '6', '/', '2'];
const nums = (...values: SpecCell[]): SpecCell[] => [...values, '', '', ''].slice(0, 3);

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-calculate-infix',
  title: 'How Calculate Infix works',
  kicker: 'Numbers wait on one pile, operators on another, and × always cuts in line',
  steps: [
    {
      id: 'story',
      label: 'The homework sum',
      title: 'Times and divide go first',
      tone: 'teal',
      body: [
        'Your homework says [[teal|2+3*4-6/2]]. The house rule of maths: [[orange|× and ÷]] are done before + and −, and equal-rank ones go left to right.',
        'Read it one character at a time and work out the value. Division keeps only the whole part.',
      ],
      note: 'No brackets here: only numbers, + − * / and maybe spaces.',
      scene: {
        kind: 'story',
        headline: 'What is 2+3*4-6/2?',
        props: [
          { icon: 'scroll', label: 'Homework sum', sub: '2+3*4-6/2', tone: 'teal' },
          { icon: 'scale', label: 'House rule', sub: '× ÷ before + −', tone: 'orange' },
          { icon: 'trophy', label: 'The value', sub: 'what is it?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: '* means times and / means divide.',
      },
    },
    {
      id: 'left-to-right',
      label: 'Straight through?',
      title: 'Straight left to right is wrong',
      tone: 'pink',
      body: [
        'The obvious way: do each operation as soon as you see it. 2+3 = 5, ×4 = 20, −6 = 14, ÷2 = [[red|7]]. Wrong!',
        'The real answer is 2 + 12 − 3 = [[green|11]]. A + must **wait** in case a stronger × or ÷ comes after it.',
      ],
      note: 'So operators need a waiting area.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to read 2+3*4-6/2',
        cards: [
          {
            title: 'Straight through',
            lines: ['2+3 = 5, ×4 = 20', '−6 = 14, ÷2 = 7', 'forgets × before +'],
            value: '7 ✗',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Two piles',
            lines: ['numbers on one stack', 'operators on another', 'strong ones cut in line'],
            value: '11 ✓',
            tone: 'green',
            icon: 'plates',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Who goes first',
      title: 'Settle the strong ones before waiting',
      tone: 'orange',
      body: [
        'Numbers go on a [[blue|nums]] stack. Operators wait on an [[purple|op stack]]. Each has a rank: + and − are 1, × and ÷ are 2.',
        'When a new operator arrives, first apply every waiting one on top whose rank is **at least as high**. Applying = pop the op and two numbers, push the result.',
      ],
      note: 'Equal rank also goes first — that is why 2 + 12 is settled before the − waits: left to right.',
      scene: {
        kind: 'array',
        headline: 'The − arrives while × is waiting',
        rows: [
          { label: 'exp', values: exp },
          { label: 'nums', values: nums(2, 3, 4), showIndex: false },
        ],
        frames: [
          {
            hint: 'The − at i = 5 arrives. On top of the op stack waits *, rank 2 ≥ rank 1.',
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [{ row: 1, from: 1, to: 2, tone: 'blue', style: 'ring' }],
            strip: { label: 'op stack', items: ['+', '*'] },
            board: [{ label: 'compare', value: '* is 2 ≥ − is 1', tone: 'orange' }],
          },
          {
            hint: 'So * goes first: pop 3 and 4, push 3 × 4 = 12.',
            values: [exp, nums(2, 12)],
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [{ row: 1, from: 1, tone: 'green', style: 'fill' }],
            strip: { label: 'op stack', items: ['+'] },
            board: [{ label: 'apply', value: '3 × 4 = 12', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the sum',
      title: 'Walk to the minus',
      tone: 'green',
      body: [
        'A number → push it on nums. An operator → apply the strong-enough ones waiting on top, then push it.',
        'At the − both waiting operators get applied, because × (2) and + (1) are both at least − (1).',
      ],
      note: 'Applying pops b first, then a, and pushes a op b.',
      scene: {
        kind: 'array',
        headline: 'Numbers push; operators settle, then wait',
        rows: [
          { label: 'exp', values: exp },
          { label: 'nums', values: nums(), showIndex: false },
        ],
        frames: [
          {
            hint: 'Start: both stacks are empty.',
            strip: { label: 'op stack', items: [] },
          },
          {
            hint: 'i = 0, “2”: a number. Push it on nums.',
            values: [exp, nums(2)],
            pointers: [{ at: 0, label: 'i', tone: 'orange' }],
            marks: [{ row: 1, from: 0, tone: 'blue', style: 'ring' }],
            strip: { label: 'op stack', items: [] },
          },
          {
            hint: 'i = 1, “+”: nothing is waiting, so + just waits.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            strip: { label: 'op stack', items: ['+'] },
          },
          {
            hint: 'i = 2, “3”: push 3.',
            values: [exp, nums(2, 3)],
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [{ row: 1, from: 1, tone: 'blue', style: 'ring' }],
            strip: { label: 'op stack', items: ['+'] },
          },
          {
            hint: 'i = 3, “*”: + on top has rank 1, less than 2. Nothing to do; * waits on top.',
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            strip: { label: 'op stack', items: ['+', '*'] },
            board: [{ label: 'compare', value: '+ is 1 < * is 2', tone: 'purple' }],
          },
          {
            hint: 'i = 4, “4”: push 4.',
            values: [exp, nums(2, 3, 4)],
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [{ row: 1, from: 2, tone: 'blue', style: 'ring' }],
            strip: { label: 'op stack', items: ['+', '*'] },
          },
          {
            hint: 'i = 5, “−”: * on top is rank 2 ≥ 1. Apply it: 3 × 4 = 12.',
            values: [exp, nums(2, 12)],
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [{ row: 1, from: 1, tone: 'green', style: 'fill' }],
            strip: { label: 'op stack', items: ['+'] },
            board: [
              { label: 'compare', value: '* is 2 ≥ − is 1', tone: 'orange' },
              { label: 'apply', value: '3 × 4 = 12', tone: 'green' },
            ],
          },
          {
            hint: 'Still at the −: + on top is rank 1 ≥ 1. Apply it too: 2 + 12 = 14.',
            values: [exp, nums(14)],
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'fill' }],
            strip: { label: 'op stack', items: [] },
            board: [
              { label: 'compare', value: '+ is 1 ≥ − is 1', tone: 'orange' },
              { label: 'apply', value: '2 + 12 = 14', tone: 'green' },
            ],
          },
          {
            hint: 'Nothing left to settle. Now the − waits.',
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            strip: { label: 'op stack', items: ['-'] },
          },
        ],
      },
    },
    {
      id: 'finish',
      label: 'Finish and flush',
      title: 'Finish the sum, then flush',
      tone: 'purple',
      body: [
        'The / is stronger than the waiting −, so it just waits on top. When the sum runs out, the operators still waiting are applied from the top down.',
        'The top is / (newest), then − — exactly the order the house rule wants.',
      ],
      note: 'Go’s / on integers keeps the whole part; 6 / 2 is exactly 3 here.',
      scene: {
        kind: 'array',
        headline: 'Out of characters: apply what is waiting',
        rows: [
          { label: 'exp', values: exp },
          { label: 'nums', values: nums(14), showIndex: false },
        ],
        frames: [
          {
            hint: 'So far: nums holds 14, and − waits on the op stack.',
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            strip: { label: 'op stack', items: ['-'] },
          },
          {
            hint: 'i = 6, “6”: push 6.',
            values: [exp, nums(14, 6)],
            pointers: [{ at: 6, label: 'i', tone: 'orange' }],
            marks: [{ row: 1, from: 1, tone: 'blue', style: 'ring' }],
            strip: { label: 'op stack', items: ['-'] },
          },
          {
            hint: 'i = 7, “/”: − on top is rank 1, less than 2. Nothing to do; / waits on top.',
            pointers: [{ at: 7, label: 'i', tone: 'orange' }],
            strip: { label: 'op stack', items: ['-', '/'] },
            board: [{ label: 'compare', value: '− is 1 < / is 2', tone: 'purple' }],
          },
          {
            hint: 'i = 8, “2”: push 2. The sum is over.',
            values: [exp, nums(14, 6, 2)],
            pointers: [{ at: 8, label: 'i', tone: 'orange' }],
            marks: [{ row: 1, from: 2, tone: 'blue', style: 'ring' }],
            strip: { label: 'op stack', items: ['-', '/'] },
          },
          {
            hint: 'Flush: pop / with 6 and 2. Push 6 / 2 = 3.',
            values: [exp, nums(14, 3)],
            pointers: [{ at: 9, label: 'end', tone: 'orange' }],
            marks: [{ row: 1, from: 1, tone: 'green', style: 'fill' }],
            strip: { label: 'op stack', items: ['-'] },
            board: [{ label: 'apply', value: '6 / 2 = 3', tone: 'green' }],
          },
          {
            hint: 'Flush: pop − with 14 and 3. Push 14 − 3 = 11. No operators left.',
            values: [exp, nums(11)],
            pointers: [{ at: 9, label: 'end', tone: 'orange' }],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'fill' }],
            strip: { label: 'op stack', items: [] },
            board: [{ label: 'apply', value: '14 − 3 = 11', tone: 'green' }],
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
        'One number is left on nums: [[pink|11]]. That is 2 + (3 × 4) − (6 / 2) = 2 + 12 − 3.',
        'Every operator was pushed once and applied once.',
      ],
      note: 'Answer: 11.',
      scene: {
        kind: 'array',
        headline: 'The last number standing',
        rows: [
          { label: 'exp', values: exp },
          { label: 'nums', values: nums(11), showIndex: false },
        ],
        frames: [
          {
            hint: 'The op stack is empty and nums holds one number. Return nums[0] = 11.',
            marks: [
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
              { from: 6, to: 8, tone: 'orange', style: 'bracket' },
              { row: 1, from: 0, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'op stack', items: [] },
            board: [{ label: 'answer', value: '11', tone: 'pink' }],
            say: { text: '2 + 12 − 3 = 11 ✓', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
