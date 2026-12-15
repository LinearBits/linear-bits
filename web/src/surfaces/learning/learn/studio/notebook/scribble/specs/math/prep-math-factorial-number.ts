import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 5 → 120.
 * Trace from the catalog solution: result = 1; i=2 → 2; i=3 → 6; i=4 → 24; i=5 → 120; i=6 > 5 stops.
 * Growth run: 1! = 1, 5! = 120, 10! = 3628800, 20! = 2432902008176640000,
 *   21! wraps past int64 (the masked Python and Go's int both give −4249290049419214848).
 * Edge cases run: n = 0 → 1, n = 1 → 1, n = −3 → 0.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-factorial-number',
  title: 'How Factorial works',
  kicker: 'Five friends, one photo line, and a running total that grows fast',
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
        footer: 'A negative number of friends makes no sense: answer 0.',
      },
    },
    {
      id: 'why-multiply',
      label: 'Why multiply?',
      title: 'Fill the line one spot at a time',
      tone: 'purple',
      body: [
        'Spot 1 can hold any of the **5** friends. Once someone stands there, only **4** are left for spot 2, then 3, then 2, then 1.',
        'Every choice for one spot works with every choice for the next, so the counts [[purple|multiply]].',
      ],
      scene: {
        kind: 'array',
        headline: 'Choices for each spot in the line',
        rows: [{ label: 'choices', values: [5, 4, 3, 2, 1] }],
        frames: [
          {
            hint: 'Spot 1: any of the 5 friends can stand there.',
            marks: [{ from: 0, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'Spot 2: one friend is already placed, so 4 choices are left.',
            marks: [
              { from: 0, tone: 'purple', style: 'done' },
              { from: 1, tone: 'purple', style: 'ring' },
            ],
          },
          {
            hint: 'Keep going: 3, then 2, then the last friend has just 1 spot.',
            marks: [{ from: 0, to: 4, tone: 'purple', style: 'bracket' }],
            say: { text: '5 × 4 × 3 × 2 × 1 lines', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Helper or total?',
      title: 'Ask helpers, or keep one total?',
      tone: 'pink',
      body: [
        'One way: ask a helper for 4!, who asks another for 3!, and so on. That is **recursion**. It works, but five helpers wait in a pile until the last one answers.',
        'Simpler: keep [[green|one running total]] and multiply each number into it.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to get 5!',
        cards: [
          {
            title: 'Ask helpers',
            lines: ['5! = 5 × 4!', '4! = 4 × 3! …', 'helpers pile up'],
            value: 'n calls',
            tone: 'orange',
            icon: 'person',
          },
          {
            title: 'Running total',
            lines: ['start at 1', 'multiply in 2, 3, 4, 5', 'one number to keep'],
            value: '1 total',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Multiply it up',
      title: 'Multiply 2, 3, 4, 5 into the total',
      tone: 'blue',
      body: [
        '[[blue|result]] starts at 1, because multiplying by 1 changes nothing. Then finger **i** walks from 2 up to 5 and multiplies each number in.',
      ],
      note: 'The loop starts at 2: multiplying by 1 would be a wasted step.',
      scene: {
        kind: 'array',
        headline: 'result = result × i',
        rows: [
          { label: 'i', values: [2, 3, 4, 5], showIndex: false },
          { label: 'result', values: ['', '', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'Start: result = 1. i will run 2, 3, 4, 5.',
            board: [{ label: 'result', value: '1' }],
          },
          {
            hint: 'i = 2: 1 × 2 = 2.',
            values: [
              [2, 3, 4, 5],
              [2, '', '', ''],
            ],
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'blue', label: '× 2' }],
            board: [{ label: 'result', value: '1 × 2 = 2', tone: 'blue' }],
          },
          {
            hint: 'i = 3: 2 × 3 = 6.',
            values: [
              [2, 3, 4, 5],
              [2, 6, '', ''],
            ],
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'blue', label: '× 3' }],
            board: [{ label: 'result', value: '2 × 3 = 6', tone: 'blue' }],
          },
          {
            hint: 'i = 4: 6 × 4 = 24.',
            values: [
              [2, 3, 4, 5],
              [2, 6, 24, ''],
            ],
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 2], to: [1, 2], tone: 'blue', label: '× 4' }],
            board: [{ label: 'result', value: '6 × 4 = 24', tone: 'blue' }],
          },
          {
            hint: 'i = 5: 24 × 5 = 120.',
            values: [
              [2, 3, 4, 5],
              [2, 6, 24, 120],
            ],
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 3], to: [1, 3], tone: 'blue', label: '× 5' }],
            board: [{ label: 'result', value: '24 × 5 = 120', tone: 'blue' }],
          },
          {
            hint: 'i becomes 6, which is past n = 5. The loop stops: result is 120.',
            pointers: [{ at: 4, label: 'i = 6', tone: 'orange' }],
            marks: [{ row: 1, from: 3, tone: 'green', style: 'ring' }],
            board: [{ label: 'result', value: '120', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'growth',
      label: 'It grows fast',
      title: 'Factorials grow very fast',
      tone: 'orange',
      body: [
        'Each step multiplies by a bigger number, so n! shoots up. 10 friends can make over **3 million** photo lines.',
        '20! is the biggest that fits in Go’s 64-bit int. 21! runs past the top and [[red|wraps around]] to a wrong, negative number. That is why n stays at 20 or less.',
      ],
      scene: {
        kind: 'growth',
        headline: 'n! for bigger and bigger n',
        icon: 'chart',
        mood: 'worried',
        rows: [
          { left: 'n = 1', right: '1' },
          { left: 'n = 5', right: '120' },
          { left: 'n = 10', right: '3628800' },
          { left: 'n = 20', right: '2432902008176640000' },
          { left: 'n = 21', right: 'too big: wraps ✗' },
        ],
        footer: '19 digits at n = 20. One more step bursts the box.',
      },
    },
    {
      id: 'edges',
      label: 'Tiny n',
      title: 'Zero, one, and below zero',
      tone: 'yellow',
      body: [
        'For n = 0 or 1 the loop never runs (it starts at 2), so result stays **1**. Zero friends can still make one photo: the empty one.',
        'A negative n is not allowed, so the code answers [[red|0]] straight away.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Three small cases',
        cards: [
          {
            title: 'n = 0',
            lines: ['loop never runs', 'result stays 1', '0! = 1'],
            value: '1',
            tone: 'yellow',
          },
          {
            title: 'n = 1',
            lines: ['loop never runs', 'result stays 1', '1! = 1'],
            value: '1',
            tone: 'green',
          },
          {
            title: 'n = −3',
            lines: ['caught at the top', 'no such thing', 'answer 0'],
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
        headline: 'The running total, step by step',
        showIndex: false,
        rows: [
          { label: 'times', values: [1, 2, 3, 4, 5] },
          { label: 'total', values: [1, 2, 6, 24, 120] },
        ],
        frames: [
          {
            hint: 'Start at 1, multiply in 2, 3, 4 and 5. The last box is 5!.',
            marks: [{ row: 1, from: 4, tone: 'green', style: 'fill' }],
            board: [{ label: 'answer', value: '120', tone: 'green' }],
            say: { text: 'one running total, four multiplies ✓', tone: 'green' },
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
        'result is the running total. The loop is finger i, from 2 up to n, multiplying each number in.',
      ],
      scene: {
        kind: 'code',
        code: 'func factorialNumber(n int) int {\n\tif n < 0 {\n\t\treturn 0\n\t}\n\tresult := 1\n\tfor i := 2; i <= n; i++ {\n\t\tresult *= i\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'if n < 0',
            note: 'negative n: answer 0',
            tone: 'red',
            role: 'guard',
            why: 'There is no way to line up a negative number of friends, so the code answers 0 straight away.',
          },
          {
            match: 'return 0',
            note: 'no such line-up',
            tone: 'red',
            role: 'result',
            why: '0 marks the "not allowed" input instead of a wrong product.',
          },
          {
            match: 'result := 1',
            note: 'start the total at 1',
            tone: 'blue',
            role: 'setup',
            why: 'Multiplying by 1 changes nothing, and 0! and 1! are both 1, so they fall out with no extra case.',
          },
          {
            match: 'for i := 2; i <= n; i++',
            note: 'finger i: 2, 3, … n',
            tone: 'blue',
            role: 'loop',
            why: 'Starting at 2 skips the useless × 1; for 5 friends it multiplies 2, 3, 4, 5.',
          },
          {
            match: 'result *= i',
            note: 'multiply i into the total',
            tone: 'green',
            role: 'update',
            why: 'Each spot multiplies the choices: 1 → 2 → 6 → 24 → 120.',
          },
          {
            match: 'return result',
            note: '120 photo lines',
            tone: 'green',
            role: 'result',
            why: 'After the last number, the running total is 5! = [[green|120]].',
          },
        ],
        cost: {
          time: 'one multiply per number up to n → O(n)',
          space: 'one running total → O(1)',
        },
      },
    },
  ],
};

export default spec;
