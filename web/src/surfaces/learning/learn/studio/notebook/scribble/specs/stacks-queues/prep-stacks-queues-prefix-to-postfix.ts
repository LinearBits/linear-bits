import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: exp = "*+AB-CD" → "AB+CD-*"  ((A + B) × (C − D)).
 * Instrumented catalog solution (Python and Go agree), reading right to left:
 *   i=6 'D' push        stack [D]
 *   i=5 'C' push        stack [D C]
 *   i=4 '-' a=C b=D     stack [CD-]
 *   i=3 'B' push        stack [CD- B]
 *   i=2 'A' push        stack [CD- B A]
 *   i=1 '+' a=A b=B     stack [CD- AB+]
 *   i=0 '*' a=AB+ b=CD- stack [AB+CD-*]
 * Small warm-up "-CD" → "CD-" (Go: D, then C, then a=C b=D).
 */

const prefix = ['*', '+', 'A', 'B', '-', 'C', 'D'];

const at = (i: number): NonNullable<ArrayScene['frames'][number]['pointers']> => [
  { at: i, label: 'i', tone: 'blue' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-prefix-to-postfix',
  title: 'How Prefix to Postfix works',
  kicker: 'Read the recipe backwards and glue the pieces as you go',
  steps: [
    {
      id: 'story',
      label: 'Sign-first recipe',
      title: 'Signs first → signs last',
      tone: 'teal',
      body: [
        'A note says [[blue|* + A B − C D]]. It is written **prefix**: every sign comes before its two parts. It means (A + B) × (C − D).',
        'Your robot reads **postfix**: every sign comes after its two parts. Rewrite the note for the robot.',
      ],
      note: 'Letters are single things to work on, like numbers; spaces do not matter.',
      scene: {
        kind: 'story',
        headline: 'The same sum, two orders',
        props: [
          { icon: 'scroll', label: 'Prefix note', sub: '*+AB-CD', tone: 'blue' },
          { icon: 'robot', label: 'Robot', sub: 'signs come last', tone: 'purple' },
          { icon: 'letters', label: 'Postfix note', sub: 'what order?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'rewrite', tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: '* + A B − C D means (A + B) × (C − D).',
      },
    },
    {
      id: 'which-way',
      label: 'Which way to read?',
      title: 'Read from the front or the back?',
      tone: 'pink',
      body: [
        'From the front, you meet * first — but its two parts are not built yet. You would have to keep many half-finished signs in your head.',
        'From the [[green|back]], every sign arrives **after** its two parts are already built. It can glue them right away.',
      ],
      note: 'In prefix the parts sit to the right of their sign, so reading right to left meets the parts first.',
      scene: {
        kind: 'cards',
        headline: 'Reading *+AB-CD',
        cards: [
          {
            title: 'Front first',
            lines: ['* comes first', 'its parts are not', 'built yet: wait…'],
            value: 'stuck',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'Back first',
            lines: ['parts come first', 'each sign glues', 'the two ready parts'],
            value: 'easy',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'glue',
      label: 'One glue move',
      title: 'A sign glues the top two pieces',
      tone: 'blue',
      body: [
        'Read − C D from the back. Each letter is a piece and goes on a [[blue|stack]].',
        'When the − arrives, it takes the **top** piece (a) and the one under it (b) and pushes one glued piece: a + b + sign.',
      ],
      note: 'The shaded item in the stack strip is its top.',
      scene: {
        kind: 'array',
        headline: 'Gluing −CD',
        rows: [{ label: 'prefix', values: ['-', 'C', 'D'] }],
        frames: [
          {
            hint: 'D is a letter: push it.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            strip: { label: 'stack', items: ['D'] },
          },
          {
            hint: 'C is a letter: push it. Now C is on top.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            strip: { label: 'stack', items: ['D', 'C'] },
          },
          {
            hint: '− pops a = C (top) and b = D, then pushes C + D + − = CD-.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'bracket' }],
            strip: { label: 'stack', items: ['CD-'] },
            board: [
              { label: 'a (top)', value: 'C', tone: 'blue' },
              { label: 'b', value: 'D', tone: 'teal' },
              { label: 'push', value: 'CD-', tone: 'orange' },
            ],
            say: { text: 'C − D, written the robot’s way', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'order',
      label: 'Top goes first',
      title: 'Why the top piece goes first',
      tone: 'orange',
      body: [
        'Reading from the back, C was read **last**, so it sits on top. But C was the **left** part of − C D.',
        'So the top piece is always the left part: write a then b. Swapping them would turn C − D into [[red|D − C]].',
      ],
      note: 'For + and × the swap would still give the same number — but for − and ÷ it would not.',
      scene: {
        kind: 'cards',
        headline: 'Gluing a = C, b = D with −',
        cards: [
          {
            title: 'a + b + sign',
            lines: ['CD-', 'means C − D', 'the left part first'],
            value: 'CD- ✓',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
          {
            title: 'b + a + sign',
            lines: ['DC-', 'means D − C', 'parts swapped'],
            value: 'DC- ✗',
            tone: 'red',
            icon: 'puzzle',
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Read it backwards',
      title: 'Read *+AB-CD from the back',
      tone: 'green',
      body: [
        'i starts at the last letter and walks left. Letters get pushed. Each sign pops the [[blue|top two]] pieces and pushes them glued together, sign last.',
      ],
      note: 'At the end exactly one piece is left: the whole answer.',
      scene: {
        kind: 'array',
        headline: 'Right to left, one piece at a time',
        rows: [{ label: 'prefix', values: prefix }],
        frames: [
          {
            hint: 'i = 6: D is a letter. Push it.',
            pointers: at(6),
            strip: { label: 'stack', items: ['D'] },
          },
          {
            hint: 'i = 5: C is a letter. Push it.',
            pointers: at(5),
            strip: { label: 'stack', items: ['D', 'C'] },
          },
          {
            hint: 'i = 4: − glues a = C and b = D into CD-.',
            pointers: at(4),
            marks: [{ from: 4, to: 6, tone: 'orange', style: 'bracket' }],
            strip: { label: 'stack', items: ['CD-'] },
            board: [
              { label: 'a (top)', value: 'C', tone: 'blue' },
              { label: 'b', value: 'D', tone: 'teal' },
              { label: 'push', value: 'CD-', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 3: B is a letter. Push it on top of CD-.',
            pointers: at(3),
            marks: [{ from: 4, to: 6, tone: 'orange', style: 'bracket' }],
            strip: { label: 'stack', items: ['CD-', 'B'] },
          },
          {
            hint: 'i = 2: A is a letter. Push it.',
            pointers: at(2),
            marks: [{ from: 4, to: 6, tone: 'orange', style: 'bracket' }],
            strip: { label: 'stack', items: ['CD-', 'B', 'A'] },
          },
          {
            hint: 'i = 1: + glues a = A and b = B into AB+. CD- waits underneath.',
            pointers: at(1),
            marks: [
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { from: 4, to: 6, tone: 'orange', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['CD-', 'AB+'] },
            board: [
              { label: 'a (top)', value: 'A', tone: 'blue' },
              { label: 'b', value: 'B', tone: 'teal' },
              { label: 'push', value: 'AB+', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 0: * glues a = AB+ and b = CD- into one piece: AB+CD-*.',
            pointers: at(0),
            marks: [{ from: 0, to: 6, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: ['AB+…'] },
            board: [
              { label: 'a (top)', value: 'AB+', tone: 'blue' },
              { label: 'b', value: 'CD-', tone: 'teal' },
              { label: 'push', value: 'AB+CD-*', tone: 'green' },
            ],
            say: { text: 'one piece left: that is the answer', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The robot’s note',
      tone: 'pink',
      body: [
        'The answer is [[pink|AB+CD-*]]. The robot reads it left to right: A B + makes A + B, C D − makes C − D, and * multiplies the two.',
        'That is (A + B) × (C − D) — exactly what the prefix note meant.',
      ],
      note: 'Answer: "AB+CD-*".',
      scene: {
        kind: 'array',
        headline: 'AB+CD-* in three pieces',
        rows: [{ label: 'postfix', values: ['A', 'B', '+', 'C', 'D', '-', '*'] }],
        frames: [
          {
            hint: 'AB+ is A + B, CD- is C − D, and the * at the end multiplies them.',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, to: 5, tone: 'orange', style: 'bracket' },
              { from: 6, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'AB+', value: 'A + B', tone: 'blue' },
              { label: 'CD-', value: 'C − D', tone: 'orange' },
              { label: 'answer', value: 'AB+CD-*', tone: 'pink' },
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
        'i walks from the last character to the first. stack holds the pieces as strings. A sign pops a (top) and b, and pushes a+b+sign.',
      ],
      note: 'The input is valid, so a sign always finds two pieces to pop.',
      scene: {
        kind: 'code',
        code: "func isOp(c byte) bool {\n\treturn c == '+' || c == '-' || c == '*' || c == '/'\n}\n\nfunc prefixToPostfix(exp string) string {\n\tvar stack []string\n\tfor i := len(exp) - 1; i >= 0; i-- {\n\t\tc := exp[i]\n\t\tif c == ' ' {\n\t\t\tcontinue\n\t\t}\n\t\tif isOp(c) {\n\t\t\ta := stack[len(stack)-1]\n\t\t\tb := stack[len(stack)-2]\n\t\t\tstack = stack[:len(stack)-2]\n\t\t\tstack = append(stack, a+b+string(c))\n\t\t} else {\n\t\t\tstack = append(stack, string(c))\n\t\t}\n\t}\n\treturn stack[len(stack)-1]\n}\n",
        notes: [
          {
            match: "return c == '+' || c == '-'",
            note: 'the four signs',
            tone: 'purple',
            role: 'result',
            why: 'Everything else in the note is a letter piece.',
          },
          {
            match: 'var stack []string',
            note: 'the stack of pieces',
            tone: 'blue',
            role: 'setup',
            why: 'Built pieces wait here until a sign glues them.',
          },
          {
            match: 'for i := len(exp) - 1',
            note: 'read from the back',
            tone: 'green',
            role: 'loop',
            why: 'From the back, every sign arrives after its two parts are already built.',
          },
          {
            match: 'c := exp[i]',
            note: 'the current character',
            tone: 'green',
            role: 'lookup',
            why: 'A sign, a letter, or a space.',
          },
          {
            match: "if c == ' '",
            note: 'skip spaces',
            tone: 'teal',
            role: 'guard',
            why: 'Spaces carry no meaning.',
          },
          {
            match: 'continue',
            note: 'next character',
            tone: 'teal',
            role: 'move',
            why: 'Nothing to push for a space.',
          },
          {
            match: 'if isOp(c)',
            note: 'a sign: glue two pieces',
            tone: 'orange',
            role: 'branch',
            why: 'Its two parts are the top two pieces on the stack.',
          },
          {
            match: 'a := stack[len(stack)-1]',
            note: 'a = the top piece (left part)',
            tone: 'blue',
            role: 'pop',
            why: 'Read last, so on top — and it was the left part: C in − C D.',
          },
          {
            match: 'b := stack[len(stack)-2]',
            note: 'b = the piece under it',
            tone: 'teal',
            role: 'pop',
            why: 'The right part: D.',
          },
          {
            match: 'stack = stack[:len(stack)-2]',
            note: 'take both off',
            tone: 'orange',
            role: 'pop',
            why: 'They become one glued piece.',
          },
          {
            match: 'stack = append(stack, a+b+string(c))',
            note: 'glue: a, then b, sign last',
            tone: 'orange',
            role: 'push',
            why: 'CD-, then AB+, then AB+CD-*. Swapping a and b would give D − C.',
          },
          {
            match: 'stack = append(stack, string(c))',
            note: 'a letter is its own piece',
            tone: 'green',
            role: 'push',
            why: 'D, C, B, A each wait on the stack.',
          },
          {
            match: 'return stack[len(stack)-1]',
            note: 'the one piece left',
            tone: 'pink',
            role: 'result',
            why: 'Every sign glued two pieces into one, leaving AB+CD-*.',
          },
        ],
        cost: {
          time: 'one pass, but gluing copies strings → O(n²) worst case',
          space: 'the pieces on the stack → O(n)',
        },
      },
    },
  ],
};

export default spec;
