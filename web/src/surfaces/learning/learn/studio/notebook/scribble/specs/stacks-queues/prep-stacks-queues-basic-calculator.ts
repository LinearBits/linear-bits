import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-stacks-queues-basic-calculator/stepsPart2';

/*
 * Example: s = "12-(3-(1+5))" → 15. Side example: "-(2+3)" → -5 (a leading minus).
 *
 * Instrumented trace of the catalog solution (stack listed bottom → top):
 *   i=0..1 num 12 → res 12          i=2  '-' sign −1
 *   i=3  '(' push 12, −1 → res 0, sign +1
 *   i=4  num 3 → res 3               i=5  '-' sign −1
 *   i=6  '(' push 3, −1 → stack [12, −1, 3, −1], res 0, sign +1
 *   i=7  num 1 → res 1               i=8  '+' sign +1
 *   i=9  num 5 → res 6
 *   i=10 ')' res = 3 + (−1)·6 = −3, stack [12, −1]
 *   i=11 ')' res = 12 + (−1)·(−3) = 15, stack []      → 15
 *   "-(2+3)": i=0 '-' sign −1 · i=1 '(' push 0, −1 · 2, +, 3 → res 5 ·
 *             i=5 ')' res = 0 + (−1)·5 = −5
 */

const sum = ['1', '2', '-', '(', '3', '-', '(', '1', '+', '5', ')', ')'];

const sumRow: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [{ label: 's', values: sum }],
};

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-basic-calculator',
  title: 'How Basic Calculator works',
  kicker: 'A robot adds and subtracts, and bookmarks its total at every bracket',
  steps: [
    {
      id: 'story',
      label: 'The reader robot',
      title: 'A robot reads one character at a time',
      tone: 'teal',
      body: [
        'A little robot must work out [[teal|12-(3-(1+5))]]. It can only add and subtract, and it reads the sum **one character at a time**, left to right.',
        'The tricky part is the brackets: a minus in front of a bracket flips everything inside it.',
      ],
      note: 'Spaces may appear too; the robot just skips them.',
      scene: {
        kind: 'story',
        headline: 'What is 12-(3-(1+5))?',
        props: [
          { icon: 'scroll', label: 'The sum', sub: '12-(3-(1+5))', tone: 'teal' },
          { icon: 'robot', label: 'Reader robot', sub: 'one char at a time', tone: 'blue' },
          { icon: 'trophy', label: 'Its value', sub: 'what is it?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'read', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Only +, −, brackets and whole numbers.',
      },
    },
    {
      id: 'ignore-brackets',
      label: 'Brackets matter',
      title: 'You can’t just ignore the brackets',
      tone: 'pink',
      body: [
        'Drop the brackets and read 12-3-1+5: that gives [[red|13]]. Wrong!',
        'Inside, 3-(1+5) is 3 − 6 = −3, and 12 − (−3) is [[green|15]]. The minus before a bracket applies to the **whole** bracket, so the robot must remember it.',
      ],
      note: 'Two minuses in a row (outside and inside) make a plus.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to read 12-(3-(1+5))',
        cards: [
          {
            title: 'Ignore brackets',
            lines: ['read 12-3-1+5', 'each − hits one number', 'the bracket is lost'],
            value: '13 ✗',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Save and resume',
            lines: [
              '( : save total and sign',
              ') : fold the inside back',
              'one walk, left to right',
            ],
            value: '15 ✓',
            tone: 'green',
            icon: 'robot',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Save at (, fold at )',
      title: 'Bookmark the total at every bracket',
      tone: 'orange',
      body: [
        'The robot keeps a running total [[blue|res]] and the [[orange|sign]] (+1 or −1) for the next number. At a ( it puts the total and sign on a [[purple|stack]] and starts fresh at 0.',
        'At a ) the inside is finished: pop the saved sign and total, and fold in: res = saved total + saved sign × res.',
      ],
      note: 'The sign is on top of the stack, the saved total just under it.',
      scene: {
        ...sumRow,
        headline: 'At i = 10 the inner bracket (1+5) closes',
        frames: [
          {
            hint: 'Inside (1+5), res = 6. The stack holds 12, −1 and 3, −1 from the two brackets.',
            pointers: [{ at: 10, label: 'i', tone: 'orange' }],
            marks: [{ from: 7, to: 9, tone: 'blue', style: 'bracket' }],
            strip: { label: 'stack', items: ['12', '−1', '3', '−1'] },
            board: [{ label: 'res', value: '6', tone: 'blue' }],
          },
          {
            hint: 'Pop −1 and 3: res = 3 + (−1)·6 = −3. That is 3 − (1+5).',
            pointers: [{ at: 10, label: 'i', tone: 'orange' }],
            marks: [{ from: 4, to: 10, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: ['12', '−1'] },
            board: [
              { label: 'fold', value: '3 + (−1)·6 = −3', tone: 'green' },
              { label: 'res', value: '−3', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-out',
      label: 'Into the brackets',
      title: 'Walk in: save at each bracket',
      tone: 'green',
      body: [
        'A digit run is one number: add sign × number to res. A + or − only sets the sign for the next number.',
        'Each ( pushes two things — the total so far and the sign in front of the bracket — then resets res = 0, sign = +1.',
      ],
      note: 'After reading 12 the code steps i back by one, so the loop’s i++ lands on the −.',
      scene: {
        ...sumRow,
        headline: 'Numbers add up; ( saves and starts fresh',
        frames: [
          {
            hint: 'Start: res = 0, sign = +1, the stack is empty.',
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'res', value: '0', tone: 'blue' },
              { label: 'sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'Digits 1 and 2 make one number, 12. res = 0 + (+1)·12 = 12.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'bracket' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'res', value: '12', tone: 'blue' },
              { label: 'sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 2, “−”: the next thing counts negative. sign = −1.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [{ from: 2, tone: 'orange', style: 'ring' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'res', value: '12', tone: 'blue' },
              { label: 'sign', value: '−1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 3, “(”: push 12 and −1. Inside, start fresh: res = 0, sign = +1.',
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [{ from: 3, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['12', '−1'] },
            board: [
              { label: 'res', value: '0', tone: 'blue' },
              { label: 'sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 4, “3”: res = 0 + (+1)·3 = 3.',
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 4, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['12', '−1'] },
            board: [
              { label: 'res', value: '3', tone: 'blue' },
              { label: 'sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 5, “−”: sign = −1.',
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 5, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['12', '−1'] },
            board: [
              { label: 'res', value: '3', tone: 'blue' },
              { label: 'sign', value: '−1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 6, “(”: push 3 and −1 on top. Fresh again: res = 0, sign = +1.',
            pointers: [{ at: 6, label: 'i', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 6, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['12', '−1', '3', '−1'] },
            board: [
              { label: 'res', value: '0', tone: 'blue' },
              { label: 'sign', value: '+1', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-back',
      label: 'Back out again',
      title: 'Walk out: fold at each )',
      tone: 'purple',
      body: [
        'Inside the inner bracket the robot adds 1 + 5 as usual. Then each ) pops a saved sign and total and folds the inside result back in.',
        'The second ) is where the two minuses meet: 12 + (−1)·(−3) = [[green|15]].',
      ],
      note: 'Each ) pops exactly the two numbers its own ( pushed.',
      scene: {
        ...sumRow,
        headline: 'Add inside, then fold back out',
        frames: [
          {
            hint: 'Inside the inner bracket: res = 0, sign = +1. Two saves wait on the stack.',
            pointers: [{ at: 6, label: 'i', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 6, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['12', '−1', '3', '−1'] },
            board: [
              { label: 'res', value: '0', tone: 'blue' },
              { label: 'sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 7, “1”: res = 0 + 1 = 1.',
            pointers: [{ at: 7, label: 'i', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 6, tone: 'purple', style: 'fill' },
              { from: 7, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['12', '−1', '3', '−1'] },
            board: [
              { label: 'res', value: '1', tone: 'blue' },
              { label: 'sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 8, “+”: sign = +1 (it already was).',
            pointers: [{ at: 8, label: 'i', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 6, tone: 'purple', style: 'fill' },
              { from: 8, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['12', '−1', '3', '−1'] },
            board: [
              { label: 'res', value: '1', tone: 'blue' },
              { label: 'sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 9, “5”: res = 1 + 5 = 6.',
            pointers: [{ at: 9, label: 'i', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 6, tone: 'purple', style: 'fill' },
              { from: 9, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['12', '−1', '3', '−1'] },
            board: [
              { label: 'res', value: '6', tone: 'blue' },
              { label: 'sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 10, “)”: pop −1 and 3. res = 3 + (−1)·6 = −3.',
            pointers: [{ at: 10, label: 'i', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 4, to: 10, tone: 'green', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['12', '−1'] },
            board: [
              { label: 'fold', value: '3 + (−1)·6 = −3', tone: 'green' },
              { label: 'res', value: '−3', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 11, “)”: pop −1 and 12. res = 12 + (−1)·(−3) = 15.',
            pointers: [{ at: 11, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 11, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'fold', value: '12 + (−1)·(−3) = 15', tone: 'green' },
              { label: 'res', value: '15', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'leading-minus',
      label: 'A minus up front',
      title: 'A minus with nothing before it',
      tone: 'yellow',
      body: [
        'What about [[yellow|-(2+3)]], where the minus has no number in front? The robot doesn’t need a special rule.',
        'res starts at 0, so a leading minus just means “0 minus whatever comes next”. The ( saves 0 and −1, and the ) folds: 0 + (−1)·5 = −5.',
      ],
      note: 'The same trick works for a lone -2: res = 0 + (−1)·2.',
      scene: {
        kind: 'array',
        headline: '-(2+3) is 0 − (2+3)',
        rows: [{ label: 's', values: ['-', '(', '2', '+', '3', ')'] }],
        frames: [
          {
            hint: 'Start: res = 0, sign = +1.',
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'res', value: '0', tone: 'blue' },
              { label: 'sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 0, “−”: sign = −1. res is still 0.',
            pointers: [{ at: 0, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, tone: 'orange', style: 'ring' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'res', value: '0', tone: 'blue' },
              { label: 'sign', value: '−1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 1, “(”: push 0 and −1, then res = 0, sign = +1.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['0', '−1'] },
            board: [
              { label: 'res', value: '0', tone: 'blue' },
              { label: 'sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'Inside: 2, then +, then 3. res = 2 + 3 = 5.',
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 2, to: 4, tone: 'blue', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0', '−1'] },
            board: [
              { label: 'res', value: '5', tone: 'blue' },
              { label: 'sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 5, “)”: pop −1 and 0. res = 0 + (−1)·5 = −5.',
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 5, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'fold', value: '0 + (−1)·5 = −5', tone: 'green' },
              { label: 'res', value: '−5', tone: 'blue' },
            ],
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
        'After the last ) the stack is empty and res holds the whole sum: [[pink|15]].',
        'Check by hand: 1 + 5 = 6, then 3 − 6 = −3, then 12 − (−3) = 15.',
      ],
      note: 'Answer: 15.',
      scene: {
        ...sumRow,
        headline: '12 − (3 − 6) = 15',
        frames: [
          {
            hint: 'Every bracket has been folded back in. The loop ends and returns res.',
            marks: [
              { from: 0, to: 11, tone: 'pink', style: 'bracket' },
              { from: 4, to: 10, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'answer', value: '15', tone: 'pink' }],
            say: { text: 'return 15 ✓', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
