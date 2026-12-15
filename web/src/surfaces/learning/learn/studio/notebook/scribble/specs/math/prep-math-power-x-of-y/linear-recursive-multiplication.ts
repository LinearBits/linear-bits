import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: base = 2, exp = 13 → 8192. Edge cases: exp = 0 → 1 (0^0 too), exp = −1 → 0.
 * Instrumented run of variants/recursive-multiplication.go:
 *   calls go down: (2, 13) → (2, 12) → … → (2, 1) → (2, 0); 14 calls open at once (depth 14)
 *   (2, 0) hits exp == 0 → 1
 *   answers come back up: exp 1 → 2 × 1 = 2, exp 2 → 4, exp 3 → 8, 16, 32, 64, 128, 256,
 *   512, 1024, 2048, exp 12 → 4096, exp 13 → 2 × 4096 = 8192
 *   14 calls, 13 multiplications (the main way: 7). powerXOfY(0, 0) → 1, powerXOfY(2, −1) → 0.
 *   Main way's multiplications, run: exp 1000 → 16, exp 1 billion → 43.
 *   exp = 1 billion here, run: "fatal error: stack overflow" (Go's 1 GB stack limit).
 * Boxes are numbered by exp, so the row reads 2^0 … 2^13 from left to right.
 */

const blank = ['', '', '', '', '', '', '', '', '', '', '', '', ''];
const wait = '2×?';

const spec: ScribbleSpec = {
  itemId: 'prep-math-power-x-of-y',
  solution: {
    approachId: 'linear-recursive-multiplication',
    label: 'Linear recursive multiplication',
    file: 'variants/recursive-multiplication.go',
  },
  title: 'Power X of Y, one fold per call',
  kicker: 'Each fold asks the fold before it, all the way down to one flat sheet',
  steps: [
    {
      id: 'story',
      label: 'Fold the paper',
      title: 'How many layers after 13 folds?',
      tone: 'teal',
      body: [
        'Fold a sheet of paper in half and the layers **double**. Fold it 13 times: how many layers? That is [[orange|2]] to the power [[blue|13]].',
        'Write a function that takes any base and exp and returns base to the power exp.',
      ],
      note: 'exp = 0 gives 1 (even 0 to the 0). A negative exp gives 0.',
      scene: {
        kind: 'story',
        headline: 'What is 2 to the power 13?',
        props: [
          { icon: 'scroll', label: 'One sheet', sub: 'base = 2', tone: 'orange' },
          { icon: 'stairs', label: '13 folds', sub: 'exp = 13', tone: 'blue' },
          { icon: 'book', label: 'Layers', sub: '2 to the 13?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'fold', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'count', tone: 'faint', dashed: true },
        ],
        footer: 'This time: one fold at a time, each asking the one before.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Giant steps, or one fold per call?',
      tone: 'pink',
      body: [
        'The main way squares the base and reads exp in binary, so 2 to the 13 takes only **7** multiplications.',
        'This way is the plain definition, written as a function that [[green|calls itself]]: 2 to the 13 is 2 × (2 to the 12). It is the easiest to read, but it does **13** multiplications and keeps 14 calls open at once.',
      ],
      note: 'Slower on purpose: O(e) time and O(e) memory, where the main way needs O(log e) and O(1).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to 2 to the 13',
        cards: [
          {
            title: 'Square, climb',
            lines: ['square the base', 'use the bits of exp', '7 multiplications'],
            value: 'O(log e)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'One fold each',
            lines: ['2^13 = 2 × 2^12', 'ask until exp is 0', '13 multiplications'],
            value: 'O(e)',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the one-fold-per-call way.',
      },
    },
    {
      id: 'idea',
      label: 'Ask the fold below',
      title: 'Each fold asks the fold before it',
      tone: 'orange',
      body: [
        'To know the layers after 13 folds you only need the layers after **12**, then double them. To know 12, ask 11 … all the way down to 0 folds, which is just [[teal|1]] flat sheet.',
        'Each question waits for the answer from below. That pile of waiting questions is the **call stack**.',
      ],
      note: 'We write 2^12 for 2 to the power 12: twelve 2s multiplied together.',
      scene: {
        kind: 'growth',
        headline: 'Every call leans on the one below',
        rows: [
          { left: 'exp 13', right: '2 × (answer for 12)' },
          { left: 'exp 12', right: '2 × (answer for 11)' },
          { left: '…', right: '…' },
          { left: 'exp 1', right: '2 × (answer for 0)' },
          { left: 'exp 0', right: '1: stop asking' },
        ],
        mood: 'happy',
        footer: 'exp 0 is the stop rule: it answers without asking anyone.',
      },
    },
    {
      id: 'down',
      label: 'Calls go down',
      title: 'The calls go down the stairs',
      tone: 'purple',
      body: [
        'powerXOfY(2, 13) cannot answer yet: it needs powerXOfY(2, 12) first. So it waits, holding a half-done sum: [[purple|2 × ?]].',
        'Every call does the same, one exp lower, until exp reaches 0. That call answers **1** straight away.',
      ],
      note: 'Box number = the exp of that call. 14 calls are open at the bottom: exp 13 down to exp 0.',
      scene: {
        kind: 'array',
        headline: 'One box per call, numbered by exp',
        rows: [{ label: 'gives', values: [...blank, wait] }],
        frames: [
          {
            hint: 'Call exp 13. It is not 0, so it asks exp 12 and waits: 2 × ?',
            pointers: [{ at: 13, label: 'call', tone: 'purple' }],
            marks: [{ from: 13, tone: 'purple', style: 'ring' }],
            board: [{ label: 'calls open', value: '1' }],
          },
          {
            hint: 'Call exp 12. Also not 0: it asks exp 11 and waits.',
            values: [['', '', '', '', '', '', '', '', '', '', '', '', wait, wait]],
            pointers: [{ at: 12, label: 'call', tone: 'purple' }],
            marks: [
              { from: 12, tone: 'purple', style: 'ring' },
              { from: 13, tone: 'faint', style: 'fill' },
            ],
            board: [{ label: 'calls open', value: '2' }],
          },
          {
            hint: 'Call exp 11 asks exp 10 and waits.',
            values: [['', '', '', '', '', '', '', '', '', '', '', wait, wait, wait]],
            pointers: [{ at: 11, label: 'call', tone: 'purple' }],
            marks: [
              { from: 11, tone: 'purple', style: 'ring' },
              { from: 12, to: 13, tone: 'faint', style: 'fill' },
            ],
            board: [{ label: 'calls open', value: '3' }],
          },
          {
            hint: 'The same all the way down: exp 10, 9 … 1 each ask the one below and wait.',
            values: [
              ['', wait, wait, wait, wait, wait, wait, wait, wait, wait, wait, wait, wait, wait],
            ],
            pointers: [{ at: 1, label: 'call', tone: 'purple' }],
            marks: [
              { from: 1, tone: 'purple', style: 'ring' },
              { from: 2, to: 13, tone: 'faint', style: 'fill' },
            ],
            board: [{ label: 'calls open', value: '13' }],
          },
          {
            hint: 'Call exp 0: the stop rule. No more asking: it gives 1.',
            values: [
              [1, wait, wait, wait, wait, wait, wait, wait, wait, wait, wait, wait, wait, wait],
            ],
            pointers: [{ at: 0, label: 'call', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'teal', style: 'ring' },
              { from: 1, to: 13, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'calls open', value: '14' },
              { label: 'exp 0 gives', value: '1', tone: 'teal' },
            ],
            say: { text: '13 calls are still waiting above it', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'up',
      label: 'Answers come up',
      title: 'The answers climb back up',
      tone: 'green',
      body: [
        'Now each waiting call gets its answer from below, fills in its [[purple|?]], multiplies by 2 and hands the result up.',
        'The **last** call to start, exp 0, finished first. The first call, exp 13, finishes last.',
      ],
      note: 'One multiplication per call above exp 0: 13 in all.',
      scene: {
        kind: 'array',
        headline: 'Each call: 2 × the answer from below',
        rows: [
          {
            label: 'gives',
            values: [
              1,
              wait,
              wait,
              wait,
              wait,
              wait,
              wait,
              wait,
              wait,
              wait,
              wait,
              wait,
              wait,
              wait,
            ],
          },
        ],
        frames: [
          {
            hint: 'exp 0 gave 1. Every call above it is still waiting.',
            pointers: [{ at: 0, label: 'done', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'teal', style: 'ring' },
              { from: 1, to: 13, tone: 'faint', style: 'fill' },
            ],
            board: [{ label: 'multiplies', value: '0' }],
          },
          {
            hint: 'exp 1: 2 × 1 = 2.',
            values: [
              [1, 2, wait, wait, wait, wait, wait, wait, wait, wait, wait, wait, wait, wait],
            ],
            fresh: true,
            pointers: [{ at: 1, label: 'done', tone: 'green' }],
            hops: [{ from: 0, to: 1, tone: 'green', label: '× 2' }],
            marks: [{ from: 2, to: 13, tone: 'faint', style: 'fill' }],
            board: [{ label: 'multiplies', value: '1' }],
          },
          {
            hint: 'exp 2: 2 × 2 = 4.',
            values: [[1, 2, 4, wait, wait, wait, wait, wait, wait, wait, wait, wait, wait, wait]],
            fresh: true,
            pointers: [{ at: 2, label: 'done', tone: 'green' }],
            hops: [{ from: 1, to: 2, tone: 'green', label: '× 2' }],
            marks: [{ from: 3, to: 13, tone: 'faint', style: 'fill' }],
            board: [{ label: 'multiplies', value: '2' }],
          },
          {
            hint: 'exp 3: 2 × 4 = 8.',
            values: [[1, 2, 4, 8, wait, wait, wait, wait, wait, wait, wait, wait, wait, wait]],
            fresh: true,
            pointers: [{ at: 3, label: 'done', tone: 'green' }],
            hops: [{ from: 2, to: 3, tone: 'green', label: '× 2' }],
            marks: [{ from: 4, to: 13, tone: 'faint', style: 'fill' }],
            board: [{ label: 'multiplies', value: '3' }],
          },
          {
            hint: 'The same climb: 16, 32, 64 … up to exp 12, which gives 2 × 2048 = 4096.',
            values: [[1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, wait]],
            fresh: true,
            pointers: [{ at: 12, label: 'done', tone: 'green' }],
            marks: [{ from: 13, tone: 'faint', style: 'fill' }],
            board: [{ label: 'multiplies', value: '12' }],
          },
          {
            hint: 'exp 13: 2 × 4096 = 8192. The very first call finishes last.',
            values: [[1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192]],
            fresh: true,
            pointers: [{ at: 13, label: 'done', tone: 'pink' }],
            hops: [{ from: 12, to: 13, tone: 'green', label: '× 2' }],
            marks: [{ from: 13, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'multiplies', value: '13' },
              { label: 'answer', value: '8192', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Zero and below',
      title: 'Zero and negative powers',
      tone: 'orange',
      body: [
        'If exp is **0**, the stop rule answers 1 at once, with no multiplying. That covers 0 to the 0 as well, which this problem says is 1.',
        'If exp is **negative**, the true answer is a fraction like 1/2. The code returns [[orange|0]] first, before it can count down forever and never meet the stop rule.',
      ],
      note: 'Both checks come before the call to exp − 1.',
      scene: {
        kind: 'cards',
        headline: 'Before any asking starts',
        cards: [
          {
            title: 'exp = 0',
            lines: ['the stop rule', 'no multiplying', '0 to the 0 → 1'],
            value: '1',
            tone: 'green',
          },
          {
            title: 'exp < 0',
            lines: ['would be a fraction', 'checked first', '2 to the −1 → 0'],
            value: '0',
            tone: 'orange',
          },
        ],
        footer: 'Every other exp asks exp − 1.',
      },
    },
    {
      id: 'cost',
      label: 'The price',
      title: 'Easy to read, but slow for big powers',
      tone: 'red',
      body: [
        'One multiplication per fold means exp multiplications, and every call waits on the stack until the bottom answers.',
        'For exp = 1,000 that is 1,000 multiplications where the main way needs 16. For exp = 1 billion, the pile of waiting calls is too tall: Go stops with a [[red|stack overflow]].',
      ],
      note: 'Run for real: exp = 1 billion crashed with Go’s 1 GB stack limit. The main way does it in 43 multiplications.',
      scene: {
        kind: 'growth',
        headline: 'Multiplications: this way vs the main way',
        rows: [
          { left: 'exp 13', right: '13 vs 7' },
          { left: 'exp 1,000', right: '1,000 vs 16' },
          { left: 'exp 1 billion', right: 'crash vs 43' },
        ],
        mood: 'dizzy',
        footer: 'Fine for small powers; squaring wins for big ones.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: '8192 layers',
      tone: 'pink',
      body: [
        '13 folds make [[pink|8192]] layers, the same answer as the main way. It took 14 calls and **13** multiplications, one per fold.',
      ],
      note: 'Answer: 8192.',
      scene: {
        kind: 'array',
        headline: '2^0 up to 2^13, one box per call',
        rows: [
          {
            label: 'gives',
            values: [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192],
          },
        ],
        frames: [
          {
            hint: 'Every box doubled the one before it. The last box is the answer.',
            marks: [
              { from: 0, to: 12, tone: 'green', style: 'fill' },
              { from: 13, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '8192', tone: 'pink' },
              { label: 'multiplies', value: '13' },
              { label: 'calls', value: '14' },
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
        'Two early answers, then one line that asks exp − 1 and doubles what comes back. The waiting happens inside that line.',
      ],
      note: 'base * powerXOfY(base, exp-1) can only multiply once the inner call has returned.',
      scene: {
        kind: 'code',
        code: 'func powerXOfY(base int, exp int) int {\n\tif exp < 0 {\n\t\treturn 0\n\t}\n\tif exp == 0 {\n\t\treturn 1\n\t}\n\treturn base * powerXOfY(base, exp-1)\n}\n',
        notes: [
          {
            match: 'if exp < 0',
            note: 'negative power: answer 0',
            tone: 'orange',
            role: 'guard',
            why: 'A negative exp would count down forever; the problem says its answer is 0.',
          },
          {
            match: 'return 0',
            note: 'no layers',
            tone: 'orange',
            role: 'result',
            why: 'Whole numbers cannot hold 1 ÷ 2, so the rule is 0.',
          },
          {
            match: 'if exp == 0',
            note: 'the stop rule: 0 folds = 1 sheet',
            tone: 'teal',
            role: 'guard',
            why: 'Every call lowers exp by one, so it lands here after 13 calls for 2^13.',
          },
          {
            match: 'return 1',
            note: '2^0 = 1',
            tone: 'teal',
            role: 'result',
            why: 'An unfolded sheet is one layer; multiplying by 1 is a safe start for the climb back up.',
          },
          {
            match: 'return base * powerXOfY(base, exp-1)',
            note: 'ask exp − 1, wait, then multiply',
            tone: 'green',
            role: 'recurse',
            why: 'One fold per call: 13 multiplies and 14 calls on the stack, where squaring needs only 7.',
          },
        ],
        cost: {
          time: 'one call and one multiply per fold → O(e)',
          space: 'all calls wait at once on the stack → O(e)',
        },
      },
    },
  ],
};

export default spec;
