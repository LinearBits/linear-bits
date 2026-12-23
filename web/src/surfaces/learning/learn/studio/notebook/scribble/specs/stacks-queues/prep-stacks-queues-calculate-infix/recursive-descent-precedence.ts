import type { ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-stacks-queues-calculate-infix/recursive-descent-precedencePart2';

/*
 * Example: exp = "2+3*4-6/2" → 11 (the reference example). Side example: "8-3-2" → 3.
 * Three helpers: expression (+ −) asks term (× ÷), term asks number.
 * Instrumented Go trace:
 *   expression → term → number reads 2 (index 1); term sees '+', not its job → returns 2
 *   expression: value 2, takes '+' → term: number reads 3 (index 3); term takes '*',
 *     number reads 4 (index 5) → 3 * 4 = 12; term sees '-', returns 12 → 2 + 12 = 14
 *   expression takes '-' → term: number reads 6 (index 7); term takes '/',
 *     number reads 2 (index 9) → 6 / 2 = 3; term sees the end, returns 3 → 14 - 3 = 11
 *   expression sees the end → returns 11
 *   "8-3-2": 8, takes '-', term 3 → 8 - 3 = 5, takes '-', term 2 → 5 - 2 = 3 → 3
 */

const exp: SpecCell[] = ['2', '+', '3', '*', '4', '-', '6', '/', '2'];
const noChunks: SpecCell[] = ['', '', '', '', '', '', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-calculate-infix',
  solution: {
    approachId: 'recursive-descent-precedence',
    label: 'Recursive-descent precedence parser',
    file: 'variants/recursive-descent-precedence.go',
  },
  title: 'Calculate Infix with three helpers',
  kicker: 'A number reader, a times helper and a plus helper, each doing only its own job',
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
        footer: 'This time: cut the sum into × ÷ chunks first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two piles, or three helpers?',
      tone: 'pink',
      body: [
        'The main way keeps two [[purple|stacks]]: numbers on one, waiting operators on the other. A new operator first settles the waiting ones that are at least as strong.',
        'This way gives each rank its own [[green|helper]]. The number helper reads digits. The term helper does × and ÷. The expression helper does + and −, asking the term helper for each chunk.',
      ],
      note: 'Both read every character once. The helpers need no stacks: with no brackets, the calls are never more than three deep.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to respect × before +',
        cards: [
          {
            title: 'Two piles',
            lines: ['numbers on one stack', 'operators on another', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'plates',
          },
          {
            title: 'Three helpers',
            lines: ['number: reads digits', 'term: does × and ÷', 'expression: + and −'],
            value: 'O(n)',
            tone: 'green',
            icon: 'robot',
            wins: true,
          },
        ],
        footer: 'Here we follow the helpers. Extra memory: O(1).',
      },
    },
    {
      id: 'idea',
      label: 'Chunks first',
      title: 'Cut the sum into × ÷ chunks',
      tone: 'orange',
      body: [
        'A + or − always splits the sum into [[orange|chunks]], and inside a chunk there is only × and ÷. Here the chunks are 2, 3*4 and 6/2.',
        'Work out each chunk first, then add and subtract the chunk values. That is the house rule, done by the shape of the code.',
      ],
      note: 'A chunk is called a term. The whole sum is the expression.',
      scene: {
        kind: 'array',
        headline: 'Three chunks between + and −',
        rows: [
          { label: 'exp', values: exp },
          { label: 'chunk', values: noChunks, showIndex: false },
        ],
        frames: [
          {
            hint: 'The + at 1 and the − at 5 cut the sum into three chunks.',
            marks: [
              { from: 0, tone: 'orange', style: 'bracket' },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
              { from: 6, to: 8, tone: 'orange', style: 'bracket' },
              { from: 1, tone: 'blue', style: 'ring' },
              { from: 5, tone: 'blue', style: 'ring' },
            ],
          },
          {
            hint: 'Each chunk becomes one number: 2, then 3 × 4 = 12, then 6 / 2 = 3.',
            values: [exp, ['2', '', '', '12', '', '', '', '3', '']],
            marks: [
              { from: 0, tone: 'orange', style: 'bracket' },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
              { from: 6, to: 8, tone: 'orange', style: 'bracket' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 7, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'then', value: '2 + 12 − 3', tone: 'green' }],
            say: { text: '+ and − only ever see whole chunks', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-first',
      label: 'The first chunks',
      title: 'Each helper does only its own job',
      tone: 'green',
      body: [
        'The helpers ask each other: [[purple|expression]] asks [[orange|term]] for a chunk, and term asks [[blue|number]] for a number.',
        'When a helper meets a sign that is not its job, it stops and hands its value back up. So term stops at + and −, and expression takes them.',
      ],
      note: 'The stack below the sum shows which helpers are busy: the one working is on top.',
      scene: {
        kind: 'array',
        headline: 'expr asks term, term asks number',
        rows: [{ label: 'exp', values: exp }],
        frames: [
          {
            hint: 'expression asks term for the first chunk; term asks number for a number.',
            pointers: [{ at: 0, label: 'index', tone: 'orange' }],
            strip: { label: 'stack', items: ['expr', 'term', 'num'] },
          },
          {
            hint: 'number reads 2 and hands it to term. The finger moves on to the +.',
            pointers: [{ at: 1, label: 'index', tone: 'orange' }],
            marks: [{ from: 0, tone: 'blue', style: 'ring' }],
            strip: { label: 'stack', items: ['expr', 'term'] },
            board: [{ label: 'term', value: '2', tone: 'orange' }],
          },
          {
            hint: 'term sees +: not × or ÷, so its chunk is done. It hands 2 to expression.',
            pointers: [{ at: 1, label: 'index', tone: 'orange' }],
            marks: [{ from: 0, tone: 'orange', style: 'bracket' }],
            strip: { label: 'stack', items: ['expr'] },
            board: [{ label: 'expr', value: '2', tone: 'purple' }],
          },
          {
            hint: 'expression takes the + and asks term for the next chunk. number reads 3.',
            pointers: [{ at: 3, label: 'index', tone: 'orange' }],
            marks: [
              { from: 1, tone: 'purple', style: 'ring' },
              { from: 2, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['expr', 'term'] },
            board: [
              { label: 'expr', value: '2 + (next chunk)', tone: 'purple' },
              { label: 'term', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'term sees *: its job! It takes it, number reads 4, and term = 3 × 4 = 12.',
            pointers: [{ at: 5, label: 'index', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'orange', style: 'ring' },
              { from: 4, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['expr', 'term'] },
            board: [
              { label: 'expr', value: '2 + (next chunk)', tone: 'purple' },
              { label: 'term', value: '3 × 4 = 12', tone: 'orange' },
            ],
          },
          {
            hint: 'term sees −: not its job. It hands 12 back. expression: 2 + 12 = 14.',
            pointers: [{ at: 5, label: 'index', tone: 'orange' }],
            marks: [{ from: 2, to: 4, tone: 'orange', style: 'bracket' }],
            strip: { label: 'stack', items: ['expr'] },
            board: [{ label: 'expr', value: '2 + 12 = 14', tone: 'purple' }],
            say: { text: '× was done before + ever saw the 3', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-last',
      label: 'The last chunk',
      title: 'The last chunk, then the end',
      tone: 'purple',
      body: [
        'expression takes the − and asks term for one more chunk. term does 6 / 2 and runs into the end of the sum.',
        'At the end both helpers stop and hand their values back: first term, then expression.',
      ],
      note: 'Go’s / on integers keeps the whole part; 6 / 2 is exactly 3 here.',
      scene: {
        kind: 'array',
        headline: 'Finish the chunk, then hand back up',
        rows: [{ label: 'exp', values: exp }],
        frames: [
          {
            hint: 'So far expression holds 14, and the finger is on the −.',
            pointers: [{ at: 5, label: 'index', tone: 'orange' }],
            strip: { label: 'stack', items: ['expr'] },
            board: [{ label: 'expr', value: '14', tone: 'purple' }],
          },
          {
            hint: 'expression takes the − and asks term for the next chunk. number reads 6.',
            pointers: [{ at: 7, label: 'index', tone: 'orange' }],
            marks: [
              { from: 5, tone: 'purple', style: 'ring' },
              { from: 6, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['expr', 'term'] },
            board: [
              { label: 'expr', value: '14 − (next chunk)', tone: 'purple' },
              { label: 'term', value: '6', tone: 'orange' },
            ],
          },
          {
            hint: 'term sees /: its job. number reads 2, and term = 6 / 2 = 3.',
            pointers: [{ at: 9, label: 'index', tone: 'orange' }],
            marks: [
              { from: 7, tone: 'orange', style: 'ring' },
              { from: 8, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['expr', 'term'] },
            board: [
              { label: 'expr', value: '14 − (next chunk)', tone: 'purple' },
              { label: 'term', value: '6 / 2 = 3', tone: 'orange' },
            ],
          },
          {
            hint: 'The finger is past the end. term hands 3 back. expression: 14 − 3 = 11.',
            pointers: [{ at: 9, label: 'index', tone: 'orange' }],
            marks: [{ from: 6, to: 8, tone: 'orange', style: 'bracket' }],
            strip: { label: 'stack', items: ['expr'] },
            board: [{ label: 'expr', value: '14 − 3 = 11', tone: 'purple' }],
          },
          {
            hint: 'expression sees the end too, so it returns 11.',
            pointers: [{ at: 9, label: 'index', tone: 'orange' }],
            marks: [{ from: 0, to: 8, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'returns', value: '11', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'left-to-right',
      label: 'Left to right',
      title: 'Equal ranks still go left to right',
      tone: 'yellow',
      body: [
        'What about [[yellow|8-3-2]]? It must be (8 − 3) − 2 = 3, not 8 − (3 − 2) = 7.',
        'The expression helper uses each new chunk **right away**: 8 − 3 = 5 first, then 5 − 2. So the left one always goes first.',
      ],
      note: 'The term helper works the same way, so 8/2/2 is (8 / 2) / 2 = 2.',
      scene: {
        kind: 'array',
        headline: '8-3-2, one chunk at a time',
        rows: [{ label: 'exp', values: ['8', '-', '3', '-', '2'] }],
        frames: [
          {
            hint: 'The first chunk is just 8. expression holds 8.',
            pointers: [{ at: 1, label: 'index', tone: 'orange' }],
            marks: [{ from: 0, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'expr', value: '8', tone: 'purple' }],
          },
          {
            hint: 'Take the first −, get the chunk 3: expression = 8 − 3 = 5 at once.',
            pointers: [{ at: 3, label: 'index', tone: 'orange' }],
            marks: [
              { from: 1, tone: 'purple', style: 'ring' },
              { from: 2, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'expr', value: '8 − 3 = 5', tone: 'purple' }],
          },
          {
            hint: 'Take the second −, get the chunk 2: expression = 5 − 2 = 3. The end: return 3.',
            pointers: [{ at: 5, label: 'index', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'ring' },
              { from: 4, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'expr', value: '5 − 2 = 3', tone: 'purple' }],
            say: { text: '(8 − 3) − 2 = 3 ✓', tone: 'green' },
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
        'expression handed back [[pink|11]]. That is 2 + (3 × 4) − (6 / 2) = 2 + 12 − 3.',
        'Every character was read once, and no pile of numbers or operators was ever needed.',
      ],
      note: 'Answer: 11, the same as the two piles give.',
      scene: {
        kind: 'array',
        headline: 'Three chunks, one answer',
        rows: [
          { label: 'exp', values: exp },
          { label: 'chunk', values: ['2', '', '', '12', '', '', '', '3', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'The chunks were worth 2, 12 and 3. expression returns 2 + 12 − 3 = 11.',
            marks: [
              { from: 0, tone: 'orange', style: 'bracket' },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
              { from: 6, to: 8, tone: 'orange', style: 'bracket' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 7, tone: 'green', style: 'fill' },
            ],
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
