import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): n = 5 → 120.
 * The Go variant, run instrumented (f = factorialNumber):
 *   f(5) → f(4) → f(3) → f(2) → f(1): base case, 1 (five calls deep)
 *   f(2) = 2 × 1 = 2 · f(3) = 3 × 2 = 6 · f(4) = 4 × 6 = 24 · f(5) = 5 × 24 = 120.
 * Edge cases run: f(0) → 1, f(1) → 1, f(−3) → 0 (no helper asked in any of them).
 * Depth run: f(20) = 2432902008176640000, 20 calls deep (f(20) down to f(1)).
 */

const _ = '';

const line: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  showIndex: false,
  rows: [
    { label: 'n', values: [5, 4, 3, 2, 1] },
    { label: 'answer', values: [_, _, _, _, _] },
  ],
};

const stack = (...ns: number[]) => ({ label: 'stack', items: ns.map((k) => `f(${k})`) });

const spec: ScribbleSpec = {
  itemId: 'prep-math-factorial-number',
  solution: {
    approachId: 'recursive-product',
    label: 'Recursive product',
    file: 'variants/recursive-product.go',
  },
  title: 'Factorial by asking a helper',
  kicker: 'Five friends, one photo line, and a pile of helpers who each ask the next',
  steps: [
    {
      id: 'story',
      label: 'The photo line',
      title: 'In how many orders can five friends stand?',
      tone: 'teal',
      body: [
        'Five friends line up for a photo. Ana first, then Ben … or Ben first, then Ana … How many [[orange|different lines]] can they make?',
        'The answer is called **5 factorial**, written 5!. It is 5 × 4 × 3 × 2 × 1.',
      ],
      note: 'n! multiplies every whole number from 1 up to n. The problem keeps n at 20 or less.',
      scene: {
        kind: 'story',
        headline: 'Count every possible photo line',
        props: [
          { icon: 'person', label: 'Five friends', sub: 'A B C D E', tone: 'blue', badge: '5' },
          { icon: 'camera', label: 'Photo line', sub: 'one order each', tone: 'orange' },
          { icon: 'cards', label: 'How many?', sub: '5! = ?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'line up', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'count', tone: 'faint', dashed: true },
        ],
        footer: 'This time: 5! asks a helper for 4!, and so on down.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One running total, or a pile of helpers?',
      tone: 'pink',
      body: [
        'The main way keeps **one running total**: start at 1 and multiply in 2, 3, 4 and 5.',
        'This way hands the job down. To get 5!, ask a [[purple|helper]] for 4! and multiply by 5. That helper asks another for 3!, and so on, until someone is asked for 1!, which is just 1.',
      ],
      note: 'Both do the same four multiplies. The helpers just wait in a pile while they do it.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to get 5!',
        cards: [
          {
            title: 'Running total',
            lines: ['start at 1', 'multiply in 2, 3, 4, 5', 'one number to keep'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Ask helpers',
            lines: ['5! = 5 × 4!', '4! = 4 × 3! …', 'helpers pile up'],
            value: 'O(n) space',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'Both take O(n) time. Here we follow the helpers.',
      },
    },
    {
      id: 'smaller-question',
      label: 'A smaller question',
      title: 'Inside 5! hides 4!',
      tone: 'orange',
      body: [
        'Look at 5 × 4 × 3 × 2 × 1. Everything after the first 5 is 4 × 3 × 2 × 1, and that is [[orange|4!]]. So 5! = 5 × 4!.',
        'The same works all the way down: 4! = 4 × 3!, 3! = 3 × 2!, 2! = 2 × 1!. And [[green|1! = 1]] needs no helper at all.',
      ],
      scene: {
        kind: 'array',
        headline: '5! = 5 × 4!',
        showIndex: false,
        rows: [{ label: 'n', values: [5, 4, 3, 2, 1] }],
        frames: [
          {
            hint: '5! multiplies all five numbers together.',
            marks: [{ from: 0, to: 4, tone: 'purple', style: 'bracket' }],
            board: [{ label: '5!', value: '5 × 4 × 3 × 2 × 1' }],
          },
          {
            hint: 'Keep the 5 apart, and the rest is 4!. So 5! = 5 × 4!.',
            marks: [
              { from: 0, tone: 'pink', style: 'ring' },
              { from: 1, to: 4, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: '5!', value: '5 × 4!', tone: 'orange' }],
          },
          {
            hint: 'Inside 4! hides 3!, inside 3! hides 2! … down to 1! = 1.',
            marks: [{ from: 4, tone: 'green', style: 'ring' }],
            board: [{ label: '1!', value: '1, no helper', tone: 'green' }],
            say: { text: 'each question hides a smaller one', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'ask-down',
      label: 'Ask down',
      title: 'Helpers pile up on the way down',
      tone: 'blue',
      body: [
        'factorialNumber(5) can’t answer yet, so it asks factorialNumber(4) and **waits**. That one asks for 3, and so on. Waiting calls pile up on a [[purple|stack]], newest on top.',
      ],
      note: 'f(5) on the stack means “factorialNumber(5), still waiting for its helper”.',
      scene: {
        ...line,
        headline: 'Each call asks for n − 1',
        frames: [
          {
            hint: 'f(5): not negative, not ≤ 1. It needs 5 × f(4), so it asks f(4) and waits.',
            pointers: [{ row: 0, at: 0, label: 'ask', tone: 'purple' }],
            strip: stack(5),
            board: [{ label: 'needs', value: '5 × f(4)' }],
          },
          {
            hint: 'f(4) needs 4 × f(3): it asks f(3) and waits.',
            pointers: [{ row: 0, at: 1, label: 'ask', tone: 'purple' }],
            strip: stack(5, 4),
            board: [{ label: 'needs', value: '4 × f(3)' }],
          },
          {
            hint: 'f(3) needs 3 × f(2). The pile grows: three calls waiting.',
            pointers: [{ row: 0, at: 2, label: 'ask', tone: 'purple' }],
            strip: stack(5, 4, 3),
            board: [{ label: 'needs', value: '3 × f(2)' }],
          },
          {
            hint: 'f(2) needs 2 × f(1): it asks f(1).',
            pointers: [{ row: 0, at: 3, label: 'ask', tone: 'purple' }],
            strip: stack(5, 4, 3, 2),
            board: [{ label: 'needs', value: '2 × f(1)' }],
          },
          {
            hint: 'f(1): n ≤ 1 is the base case. It answers 1 on the spot, with no helper.',
            values: [
              [5, 4, 3, 2, 1],
              [_, _, _, _, 1],
            ],
            pointers: [{ row: 0, at: 4, label: 'ask', tone: 'purple' }],
            marks: [{ row: 1, from: 4, tone: 'green', style: 'ring' }],
            strip: stack(5, 4, 3, 2, 1),
            board: [{ label: 'f(1)', value: '1, on the spot', tone: 'green' }],
            say: { text: 'five calls deep', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'answers-back',
      label: 'Answers come back',
      title: 'Each helper multiplies and hands back',
      tone: 'green',
      body: [
        'Now the answers flow back up the pile. Each waiting call takes its helper’s answer, multiplies it by its own n, and [[green|hands the product up]].',
      ],
      note: 'The same multiplies as the running total, 2, 6, 24, 120, just done on the way back up.',
      scene: {
        ...line,
        headline: 'Answers come back up the pile',
        frames: [
          {
            hint: 'f(1) handed back 1. f(2) = 2 × 1 = 2.',
            values: [
              [5, 4, 3, 2, 1],
              [_, _, _, 2, 1],
            ],
            pointers: [{ row: 0, at: 3, label: 'n', tone: 'blue' }],
            hops: [{ row: 1, from: 4, to: 3, tone: 'blue', label: '× 2' }],
            strip: stack(5, 4, 3, 2),
            board: [{ label: 'f(2)', value: '2 × 1 = 2', tone: 'blue' }],
          },
          {
            hint: 'f(3) = 3 × 2 = 6.',
            values: [
              [5, 4, 3, 2, 1],
              [_, _, 6, 2, 1],
            ],
            pointers: [{ row: 0, at: 2, label: 'n', tone: 'blue' }],
            hops: [{ row: 1, from: 3, to: 2, tone: 'blue', label: '× 3' }],
            strip: stack(5, 4, 3),
            board: [{ label: 'f(3)', value: '3 × 2 = 6', tone: 'blue' }],
          },
          {
            hint: 'f(4) = 4 × 6 = 24.',
            values: [
              [5, 4, 3, 2, 1],
              [_, 24, 6, 2, 1],
            ],
            pointers: [{ row: 0, at: 1, label: 'n', tone: 'blue' }],
            hops: [{ row: 1, from: 2, to: 1, tone: 'blue', label: '× 4' }],
            strip: stack(5, 4),
            board: [{ label: 'f(4)', value: '4 × 6 = 24', tone: 'blue' }],
          },
          {
            hint: 'f(5) = 5 × 24 = 120. The first call has its answer and hands it back.',
            values: [
              [5, 4, 3, 2, 1],
              [120, 24, 6, 2, 1],
            ],
            pointers: [{ row: 0, at: 0, label: 'n', tone: 'pink' }],
            marks: [{ row: 1, from: 0, tone: 'pink', style: 'ring' }],
            hops: [{ row: 1, from: 1, to: 0, tone: 'pink', label: '× 5' }],
            strip: stack(5),
            board: [{ label: 'f(5)', value: '5 × 24 = 120', tone: 'pink' }],
            say: { text: 'f(5) hands back 120', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Tiny n',
      title: 'Zero, one, and below zero',
      tone: 'yellow',
      body: [
        'For n = 0 or 1 the base case answers **1** straight away: no helper is asked. Zero friends can still make one photo, the empty one.',
        'A negative n is caught by the very first check: answer [[red|0]], with no helpers either.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Three small cases',
        cards: [
          {
            title: 'n = 0',
            lines: ['n ≤ 1: base case', 'no helper asked', '0! = 1'],
            value: '1',
            tone: 'yellow',
          },
          {
            title: 'n = 1',
            lines: ['n ≤ 1: base case', 'no helper asked', '1! = 1'],
            value: '1',
            tone: 'green',
          },
          {
            title: 'n = −3',
            lines: ['n < 0 check', 'caught first', 'answer 0'],
            value: '0',
            tone: 'red',
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Five friends, 120 photo lines',
      tone: 'green',
      body: [
        '5 × 4 × 3 × 2 × 1 = **120**. The five friends can stand in [[green|120]] different orders.',
      ],
      scene: {
        kind: 'array',
        headline: 'What each helper handed back',
        showIndex: false,
        rows: [
          { label: 'n', values: [1, 2, 3, 4, 5] },
          { label: 'n!', values: [1, 2, 6, 24, 120] },
        ],
        frames: [
          {
            hint: 'Each answer feeds the next: 1, 2, 6, 24, 120. The last box is 5!.',
            marks: [{ row: 1, from: 4, tone: 'green', style: 'fill' }],
            board: [{ label: 'answer', value: '120', tone: 'green' }],
            say: { text: 'five calls, four multiplies ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How tall the pile',
      title: 'The pile grows with n',
      tone: 'purple',
      body: [
        'Each helper waits until the one below it answers, so for n the pile grows **n calls tall**.',
        'n stops at 20, because 20! is the biggest factorial that fits, so the pile never passes 20. The running total does the same multiplies with [[green|one number]] and no pile.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Calls waiting at the deepest point',
        rows: [
          { left: 'n = 1', right: '1 call' },
          { left: 'n = 5', right: '5 calls deep' },
          { left: 'n = 10', right: '10 calls deep' },
          { left: 'n = 20', right: '20 calls deep' },
        ],
        mood: 'happy',
        footer: 'The running total stays one number for every n.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'factorialNumber calls itself with n − 1: that is asking the helper. The two ifs at the top answer the cases that need no helper.',
      ],
      scene: {
        kind: 'code',
        code: 'func factorialNumber(n int) int {\n\tif n < 0 {\n\t\treturn 0\n\t}\n\tif n <= 1 {\n\t\treturn 1\n\t}\n\treturn n * factorialNumber(n-1)\n}',
        notes: [
          {
            match: 'if n < 0',
            note: 'negative n: answer 0',
            tone: 'red',
            role: 'guard',
            why: 'Factorial has no meaning below zero; without this, f(−3) would slip into the n ≤ 1 case and wrongly answer 1.',
          },
          {
            match: 'return 0',
            note: 'nothing to multiply',
            tone: 'red',
            role: 'result',
            why: 'The problem’s rule for a negative n is 0.',
          },
          {
            match: 'if n <= 1',
            note: '0! = 1! = 1: no helper needed',
            tone: 'green',
            role: 'guard',
            why: 'This is the bottom of the pile: f(1) answers alone, so the asking stops after five calls for n = 5.',
          },
          {
            match: 'return 1',
            note: 'the bottom helper answers',
            tone: 'green',
            role: 'result',
            why: 'Multiplying by 1 changes nothing, so it is a safe start for the products on the way back.',
          },
          {
            match: 'return n * factorialNumber(n-1)',
            note: 'ask a helper for (n − 1)!, then × n',
            tone: 'purple',
            role: 'recurse',
            why: '5! hides 4!, so each call waits for its helper; the pile is n calls deep where the loop needs none.',
          },
        ],
        cost: {
          time: 'one call and one multiply per number → O(n)',
          space: 'a pile of n waiting calls → O(n)',
        },
      },
    },
  ],
};

export default spec;
