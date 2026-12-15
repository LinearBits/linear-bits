import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: exp = "2+3*4-5" → "234*+5-" (both equal 9).
 * Instrumented catalog solution (Python and Go agree), one line per move:
 *   '2' out 2            ops []
 *   '+' push             ops [+]
 *   '3' out 23           ops [+]
 *   '*' + is weaker, push ops [+ *]
 *   '4' out 234          ops [+ *]
 *   '-' pops * (2 ≥ 1)   out 234*   ops [+]
 *   '-' pops + (1 ≥ 1)   out 234*+  ops []
 *   '-' push             ops [-]
 *   '5' out 234*+5       ops [-]
 *   end: flush -         out 234*+5-
 * Equal-strength check: "8-3+1" → "83-1+" (= 6); with > instead of ≥ it would
 * be "831+-" (= 4, wrong). Copying signs in reading order gives "23+4*5-" (= 15).
 */

const _ = '';
const infix = ['2', '+', '3', '*', '4', '-', '5'];

const rows: ArrayScene['rows'] = [
  { label: 'infix', values: infix },
  { label: 'postfix', values: [_, _, _, _, _, _, _] },
];

const c = (at: number): NonNullable<ArrayScene['frames'][number]['pointers']> => [
  { row: 0, at, label: 'c', tone: 'blue' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-infix-to-postfix',
  title: 'How Infix to Postfix works',
  kicker: 'A robot calculator that wants every sign after its numbers',
  steps: [
    {
      id: 'story',
      label: 'The robot calculator',
      title: 'Rewrite the sum for the robot',
      tone: 'teal',
      body: [
        'You write sums the school way: 2 + 3 × 4 − 5, with each sign **between** its numbers. That is called infix.',
        'Your robot calculator wants every sign [[purple|after]] its two numbers: 2 + 3 becomes 2 3 +. That is postfix. Rewrite 2+3*4-5 for the robot.',
      ],
      note: 'Postfix needs no brackets and no “times before plus” rule — the order says it all.',
      scene: {
        kind: 'story',
        headline: 'Signs between → signs after',
        props: [
          { icon: 'scroll', label: 'Your sum', sub: '2+3*4-5', tone: 'blue' },
          { icon: 'robot', label: 'Robot', sub: 'signs come last', tone: 'purple' },
          { icon: 'letters', label: 'Robot order', sub: 'what order?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'rewrite', tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: '* and / are stronger than + and −.',
      },
    },
    {
      id: 'copy-wrong',
      label: 'Just copy?',
      title: 'Move each sign one step right?',
      tone: 'pink',
      body: [
        'The obvious way: write each sign right after the next number. 2+3*4-5 turns into 2 3 + 4 * 5 −. The robot works out (2 + 3) × 4 − 5 = **15**. Wrong!',
        'The real answer is 2 + 12 − 5 = [[green|9]]. The × must grab 3 and 4 **before** the + runs.',
      ],
      note: 'A sign has to wait until we know no stronger sign is coming after it.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to rewrite 2+3*4-5',
        cards: [
          {
            title: 'Copy in order',
            lines: ['23+4*5-', '= (2 + 3) × 4 − 5', '× came too late'],
            value: '15 ✗',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Strong first',
            lines: ['234*+5-', '= 2 + (3 × 4) − 5', '× runs before +'],
            value: '9 ✓',
            tone: 'green',
            icon: 'robot',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'rules',
      label: 'The waiting stack',
      title: 'Numbers go out, signs wait',
      tone: 'blue',
      body: [
        '[[green|Numbers]] go straight to the answer, in the same order.',
        'Signs wait on a [[blue|stack]]. Before a new sign gets on, every waiting sign that is **at least as strong** jumps off the top into the answer. At the end, the rest jump off too.',
      ],
      note: 'Strength: * and / are 2, + and − are 1.',
      scene: {
        kind: 'cards',
        headline: 'Three rules',
        cards: [
          {
            title: 'A number',
            lines: ['goes straight', 'into the answer'],
            tone: 'green',
            icon: 'letters',
          },
          {
            title: 'A new sign',
            lines: ['first pops signs', 'as strong or more', 'then waits on top'],
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'The end',
            lines: ['pop every sign', 'still waiting'],
            tone: 'purple',
            icon: 'flag',
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the sum',
      title: 'Read 2+3*4-5 one sign at a time',
      tone: 'green',
      body: [
        'c reads the sum left to right. Numbers drop into the postfix row. Signs climb onto the [[blue|stack]] — but first, any waiting sign that is at least as strong jumps off into the answer.',
      ],
      note: 'The shaded item in the stack strip is its top.',
      scene: {
        kind: 'array',
        headline: 'Infix in, postfix out',
        rows,
        frames: [
          {
            hint: '2 is a number: straight into the answer.',
            values: [infix, ['2', _, _, _, _, _, _]],
            pointers: c(0),
            strip: { label: 'stack', items: [] },
            board: [{ label: 'read', value: '2: number', tone: 'green' }],
          },
          {
            hint: '+ is a sign. The stack is empty, so it just waits there.',
            pointers: c(1),
            strip: { label: 'stack', items: ['+'] },
            board: [{ label: 'read', value: '+: strength 1', tone: 'blue' }],
          },
          {
            hint: '3 is a number: straight out.',
            values: [infix, ['2', '3', _, _, _, _, _]],
            pointers: c(2),
            strip: { label: 'stack', items: ['+'] },
            board: [{ label: 'read', value: '3: number', tone: 'green' }],
          },
          {
            hint: '* (strength 2) meets + (strength 1) on top. + is weaker, so it stays. * waits on top.',
            pointers: c(3),
            strip: { label: 'stack', items: ['+', '*'] },
            board: [
              { label: 'read', value: '*: strength 2', tone: 'blue' },
              { label: 'top', value: '+: 1 < 2, stays', tone: 'teal' },
            ],
          },
          {
            hint: '4 is a number: straight out.',
            values: [infix, ['2', '3', '4', _, _, _, _]],
            pointers: c(4),
            strip: { label: 'stack', items: ['+', '*'] },
            board: [{ label: 'read', value: '4: number', tone: 'green' }],
          },
          {
            hint: '− (strength 1) arrives. * on top is stronger (2 ≥ 1): it jumps off into the answer.',
            values: [infix, ['2', '3', '4', '*', _, _, _]],
            pointers: c(5),
            strip: { label: 'stack', items: ['+'] },
            board: [
              { label: 'read', value: '−: strength 1', tone: 'blue' },
              { label: 'top', value: '*: 2 ≥ 1, pop', tone: 'orange' },
            ],
          },
          {
            hint: 'Now + is on top. Same strength (1 ≥ 1): it jumps off too.',
            values: [infix, ['2', '3', '4', '*', '+', _, _]],
            pointers: c(5),
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'read', value: '−: strength 1', tone: 'blue' },
              { label: 'top', value: '+: 1 ≥ 1, pop', tone: 'orange' },
            ],
          },
          {
            hint: 'The stack is empty, so − climbs on and waits.',
            pointers: c(5),
            strip: { label: 'stack', items: ['-'] },
            board: [{ label: 'read', value: '−: now waits', tone: 'blue' }],
          },
          {
            hint: '5 is a number: straight out.',
            values: [infix, ['2', '3', '4', '*', '+', '5', _]],
            pointers: c(6),
            strip: { label: 'stack', items: ['-'] },
            board: [{ label: 'read', value: '5: number', tone: 'green' }],
          },
          {
            hint: 'End of the sum. The − still waiting jumps off. Done: 234*+5-.',
            values: [infix, ['2', '3', '4', '*', '+', '5', '-']],
            pointers: c(7),
            strip: { label: 'stack', items: [] },
            board: [{ label: 'answer', value: '234*+5-', tone: 'pink' }],
            say: { text: 'the * jumped out before the +', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'equal-strength',
      label: 'Equal strength',
      title: 'Why “as strong” pops too',
      tone: 'orange',
      body: [
        'Take 8 − 3 + 1. School rule: equal signs go left to right, so it is (8 − 3) + 1 = **6**.',
        'When + arrives, − is waiting with the same strength. Popping it (≥) puts − first: 83-1+ = [[green|6]]. Keeping it (>) would give 831+- = 8 − (3 + 1) = [[red|4]].',
      ],
      note: 'That is why the code says prec(top) >= prec(c), not >.',
      scene: {
        kind: 'cards',
        headline: 'Rewriting 8-3+1',
        cards: [
          {
            title: 'Pop equal (≥)',
            lines: ['83-1+', '= (8 − 3) + 1', 'left to right'],
            value: '6 ✓',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
          {
            title: 'Keep equal (>)',
            lines: ['831+-', '= 8 − (3 + 1)', 'right to left'],
            value: '4 ✗',
            tone: 'red',
            icon: 'scale',
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The robot checks it',
      tone: 'pink',
      body: [
        'The answer is [[pink|234*+5-]]. The robot reads it left to right: every time it meets a sign, it uses the two numbers just before it.',
        '3 4 × makes 12, then 2 12 + makes 14, then 14 5 − makes 9. Same as 2 + 3 × 4 − 5.',
      ],
      note: 'Answer: "234*+5-".',
      scene: {
        kind: 'array',
        headline: '234*+5- in the robot’s hands',
        rows: [{ label: 'postfix', values: ['2', '3', '4', '*', '+', '5', '-'] }],
        frames: [
          {
            hint: 'First sign: *. It uses 3 and 4 → 12.',
            marks: [{ from: 1, to: 3, tone: 'purple', style: 'bracket' }],
            board: [{ label: 'robot', value: '3 × 4 = 12', tone: 'purple' }],
          },
          {
            hint: 'Next sign: +. It uses 2 and the 12 → 14.',
            marks: [{ from: 0, to: 4, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'robot', value: '2 + 12 = 14', tone: 'blue' }],
          },
          {
            hint: 'Last sign: −. It uses 14 and 5 → 9.',
            marks: [{ from: 0, to: 6, tone: 'green', style: 'bracket' }],
            board: [{ label: 'robot', value: '14 − 5 = 9', tone: 'green' }],
            say: { text: '9, same as 2 + 3 × 4 − 5 ✓', tone: 'green' },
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
        'prec gives each sign its strength. out is the postfix row, ops is the waiting stack.',
      ],
      note: 'Spaces are skipped, so "2 + 3" works the same as "2+3".',
      scene: {
        kind: 'code',
        code: "func prec(c rune) int {\n\tswitch c {\n\tcase '+', '-':\n\t\treturn 1\n\tcase '*', '/':\n\t\treturn 2\n\tdefault:\n\t\treturn 0\n\t}\n}\n\nfunc infixToPostfix(exp string) string {\n\tvar out []byte\n\tvar ops []rune\n\tfor _, c := range exp {\n\t\tif c == ' ' {\n\t\t\tcontinue\n\t\t}\n\t\tif c >= '0' && c <= '9' {\n\t\t\tout = append(out, byte(c))\n\t\t} else {\n\t\t\tfor len(ops) > 0 && prec(ops[len(ops)-1]) >= prec(c) {\n\t\t\t\tout = append(out, byte(ops[len(ops)-1]))\n\t\t\t\tops = ops[:len(ops)-1]\n\t\t\t}\n\t\t\tops = append(ops, c)\n\t\t}\n\t}\n\tfor len(ops) > 0 {\n\t\tout = append(out, byte(ops[len(ops)-1]))\n\t\tops = ops[:len(ops)-1]\n\t}\n\treturn string(out)\n}\n",
        notes: [
          {
            match: 'switch c',
            note: 'how strong is this sign?',
            tone: 'blue',
            role: 'branch',
            why: 'Strength decides which waiting signs must jump off first.',
          },
          {
            match: "case '+', '-'",
            note: '+ and − have strength 1',
            tone: 'blue',
            role: 'branch',
            why: 'The weak signs wait for any × or ÷ next to them.',
          },
          {
            match: 'return 1',
            note: 'weak',
            tone: 'blue',
            role: 'result',
            why: 'So the + waits while * climbs on top of it.',
          },
          {
            match: "case '*', '/'",
            note: '* and / have strength 2',
            tone: 'blue',
            role: 'branch',
            why: 'The strong signs grab their numbers first.',
          },
          {
            match: 'return 2',
            note: 'strong',
            tone: 'blue',
            role: 'result',
            why: 'So * jumps off before + when the − arrives.',
          },
          {
            match: 'return 0',
            note: 'not a sign',
            tone: 'blue',
            role: 'result',
            why: 'Anything else never pops a sign.',
          },
          {
            match: 'var out []byte',
            note: 'the postfix row',
            tone: 'pink',
            role: 'setup',
            why: 'Built left to right; it ends as 234*+5-.',
          },
          {
            match: 'var ops []rune',
            note: 'the waiting stack of signs',
            tone: 'blue',
            role: 'setup',
            why: 'The newest waiting sign is on top, ready to jump off first.',
          },
          {
            match: 'for _, c := range exp',
            note: 'read the sum left to right',
            tone: 'teal',
            role: 'loop',
            why: 'One character at a time, like the robot.',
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
            why: 'Nothing to add for a space.',
          },
          {
            match: "if c >= '0' && c <= '9'",
            note: 'a number?',
            tone: 'green',
            role: 'branch',
            why: 'Numbers keep their order in postfix, so they never wait.',
          },
          {
            match: 'out = append(out, byte(c))',
            note: 'a number goes straight out',
            tone: 'green',
            role: 'push',
            why: '2, then 3, then 4 land in the row.',
          },
          {
            match: 'prec(ops[len(ops)-1]) >= prec(c)',
            note: 'top at least as strong? it jumps off',
            tone: 'orange',
            role: 'loop',
            why: '≥, not >: equal signs go left to right, so 8-3+1 becomes 83-1+ (6, not 4).',
          },
          {
            match: 'out = append(out, byte(ops[len(ops)-1]))',
            note: 'write the waiting sign out',
            tone: 'orange',
            role: 'push',
            why: 'At the −, * goes out, then +.',
          },
          {
            match: 'ops = ops[:len(ops)-1]',
            note: 'and take it off the stack',
            tone: 'orange',
            role: 'pop',
            why: 'The next waiting sign is checked next.',
          },
          {
            match: 'ops = append(ops, c)',
            note: 'then the new sign waits on top',
            tone: 'blue',
            role: 'push',
            why: 'It waits in case a stronger sign follows.',
          },
          {
            match: 'for len(ops) > 0',
            note: 'the end: pop every waiting sign',
            tone: 'purple',
            role: 'loop',
            why: 'Signs still waiting go out newest first.',
          },
          {
            match: 'out = append(out, byte(ops[len(ops)-1]))',
            note: 'write it out',
            tone: 'purple',
            role: 'push',
            why: 'The last − goes out: 234*+5-.',
          },
          {
            match: 'ops = ops[:len(ops)-1]',
            note: 'take it off',
            tone: 'purple',
            role: 'pop',
            why: 'Until the stack is empty.',
          },
          {
            match: 'return string(out)',
            note: "the robot's order",
            tone: 'pink',
            role: 'result',
            why: '234*+5- works out to 9, same as 2+3*4-5.',
          },
        ],
        cost: {
          time: 'each sign is pushed once and popped once → O(n)',
          space: 'the answer plus the waiting stack → O(n)',
        },
      },
    },
  ],
};

export default spec;
