import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: tokens = ["10","6","9","3","+","-11","*","/","*","17","+","5","+"] → 22.
 *
 * Instrumented trace of the catalog solution (stack bottom → top):
 *   10 → [10]   6 → [10, 6]   9 → [10, 6, 9]   3 → [10, 6, 9, 3]
 *   +  : 9 + 3 = 12      → [10, 6, 12]
 *   -11 → [10, 6, 12, -11]
 *   *  : 12 * -11 = -132 → [10, 6, -132]
 *   /  : 6 / -132 = 0 (cut toward zero) → [10, 0]
 *   *  : 10 * 0 = 0      → [0]
 *   17 → [0, 17]    +  : 0 + 17 = 17 → [17]
 *   5  → [17, 5]    +  : 17 + 5 = 22 → [22]          → stack[0] = 22
 */

const tokens = ['10', '6', '9', '3', '+', '-11', '*', '/', '*', '17', '+', '5', '+'];

const tokenRow: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [{ label: 'tokens', values: tokens }],
};

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-calculate-postfix',
  title: 'How Calculate Postfix works',
  kicker: 'A pile of number plates, and every operator eats the top two',
  steps: [
    {
      id: 'story',
      label: 'Operator comes last',
      title: 'A sum where the operator comes last',
      tone: 'teal',
      body: [
        'In a [[teal|postfix]] sum the operator comes **after** its two numbers: “9 3 +” means 9 + 3.',
        'Here is a long one with thirteen tokens. Numbers may be negative, like -11, and division throws away the part after the point. What is it worth?',
      ],
      note: 'Also called Reverse Polish notation.',
      scene: {
        kind: 'story',
        headline: '10 6 9 3 + -11 * / * 17 + 5 + = ?',
        props: [
          { icon: 'scroll', label: 'Token list', sub: '13 tokens', tone: 'teal' },
          { icon: 'plates', label: 'Plate stack', sub: 'numbers wait here', tone: 'purple' },
          { icon: 'trophy', label: 'The value', sub: 'what is it?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'read', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: '“9 3 +” means 9 + 3.',
      },
    },
    {
      id: 'why-postfix',
      label: 'No brackets needed',
      title: 'Postfix never needs brackets',
      tone: 'pink',
      body: [
        'In the usual way you need brackets and the “× before +” rule to know what to do first.',
        'In postfix the order of the tokens **is** the order of the work. Each operator works on the two most recent results — which is exactly what a [[purple|stack]] keeps on top.',
      ],
      note: 'No ranks, no brackets: just read and push.',
      scene: {
        kind: 'cards',
        headline: 'The same sum written two ways',
        cards: [
          {
            title: 'Usual way',
            lines: ['(9 + 3) × −11', 'needs brackets', 'and “× before +” rules'],
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Postfix',
            lines: ['9 3 + -11 *', 'the operator comes last', 'no brackets, no rules'],
            tone: 'green',
            icon: 'plates',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Pop two, push one',
      title: 'An operator pops two, pushes one',
      tone: 'orange',
      body: [
        'A number → put it on top of the pile. An operator → take off the top plate [[blue|b]], then the one under it [[orange|a]], and put back a op b.',
        'The order matters for − and ÷: a is the older number, so it goes on the left.',
      ],
      note: 'Each operator leaves the pile one plate shorter.',
      scene: {
        ...tokenRow,
        headline: 'The + at index 4 meets 9 and 3',
        frames: [
          {
            hint: 'The pile is 10, 6, 9, 3. The + arrives: b = 3 (top), a = 9 (under it).',
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['10', '6', '9', '3'] },
            board: [
              { label: 'a', value: '9', tone: 'orange' },
              { label: 'b', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'Pop both, push 9 + 3 = 12. Four plates became three.',
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [{ from: 2, to: 4, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: ['10', '6', '12'] },
            board: [{ label: 'push', value: '9 + 3 = 12', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk-in',
      label: 'Fill the pile',
      title: 'Walk the first seven tokens',
      tone: 'green',
      body: [
        'Four numbers pile up, then + eats 9 and 3. The token -11 starts with a minus but it is a **number**, not an operator, so it just gets pushed.',
        'Then * eats 12 and -11.',
      ],
      note: 'A lone "-" is the operator; "-11" has digits after it.',
      scene: {
        ...tokenRow,
        headline: 'Numbers push; operators pop two, push one',
        frames: [
          {
            hint: 'Start: the pile is empty.',
            strip: { label: 'stack', items: [] },
          },
          {
            hint: '“10” is a number: push it.',
            pointers: [{ at: 0, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, tone: 'blue', style: 'ring' }],
            strip: { label: 'stack', items: ['10'] },
          },
          {
            hint: '“6”: push.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [{ from: 1, tone: 'blue', style: 'ring' }],
            strip: { label: 'stack', items: ['10', '6'] },
          },
          {
            hint: '“9”: push.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [{ from: 2, tone: 'blue', style: 'ring' }],
            strip: { label: 'stack', items: ['10', '6', '9'] },
          },
          {
            hint: '“3”: push. Four plates are waiting.',
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [{ from: 3, tone: 'blue', style: 'ring' }],
            strip: { label: 'stack', items: ['10', '6', '9', '3'] },
          },
          {
            hint: '“+”: pop b = 3 and a = 9. Push 9 + 3 = 12.',
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [{ from: 4, tone: 'green', style: 'ring' }],
            strip: { label: 'stack', items: ['10', '6', '12'] },
            board: [{ label: 'push', value: '9 + 3 = 12', tone: 'green' }],
          },
          {
            hint: '“-11” is a number with a minus sign: push −11.',
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [{ from: 5, tone: 'blue', style: 'ring' }],
            strip: { label: 'stack', items: ['10', '6', '12', '-11'] },
            board: [{ label: 'sign', value: '−1', tone: 'blue' }],
          },
          {
            hint: '“*”: pop b = −11 and a = 12. Push 12 × −11 = −132.',
            pointers: [{ at: 6, label: 'i', tone: 'orange' }],
            marks: [{ from: 6, tone: 'green', style: 'ring' }],
            strip: { label: 'stack', items: ['10', '6', '-132'] },
            board: [{ label: 'push', value: '12 × −11 = −132', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk-out',
      label: 'Empty the pile',
      title: 'Walk the last six tokens',
      tone: 'purple',
      body: [
        'The / meets 6 and −132. 6 ÷ −132 is about −0.05, and Go [[orange|cuts toward zero]], so the result is 0.',
        'After that, 10 × 0 = 0, and the last two additions build the answer.',
      ],
      note: 'a = 6 is the older plate, so it is 6 / −132, not −132 / 6.',
      scene: {
        ...tokenRow,
        headline: 'Divide, multiply, then add up',
        frames: [
          {
            hint: 'So far the pile holds 10, 6, −132.',
            pointers: [{ at: 6, label: 'i', tone: 'orange' }],
            strip: { label: 'stack', items: ['10', '6', '-132'] },
          },
          {
            hint: '“/”: pop b = −132 and a = 6. 6 / −132 cuts to 0. Push 0.',
            pointers: [{ at: 7, label: 'i', tone: 'orange' }],
            marks: [{ from: 7, tone: 'orange', style: 'ring' }],
            strip: { label: 'stack', items: ['10', '0'] },
            board: [{ label: 'push', value: '6 / −132 = 0', tone: 'orange' }],
          },
          {
            hint: '“*”: pop 0 and 10. Push 10 × 0 = 0.',
            pointers: [{ at: 8, label: 'i', tone: 'orange' }],
            marks: [{ from: 8, tone: 'green', style: 'ring' }],
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'push', value: '10 × 0 = 0', tone: 'green' }],
          },
          {
            hint: '“17”: push.',
            pointers: [{ at: 9, label: 'i', tone: 'orange' }],
            marks: [{ from: 9, tone: 'blue', style: 'ring' }],
            strip: { label: 'stack', items: ['0', '17'] },
          },
          {
            hint: '“+”: pop 17 and 0. Push 0 + 17 = 17.',
            pointers: [{ at: 10, label: 'i', tone: 'orange' }],
            marks: [{ from: 10, tone: 'green', style: 'ring' }],
            strip: { label: 'stack', items: ['17'] },
            board: [{ label: 'push', value: '0 + 17 = 17', tone: 'green' }],
          },
          {
            hint: '“5”: push.',
            pointers: [{ at: 11, label: 'i', tone: 'orange' }],
            marks: [{ from: 11, tone: 'blue', style: 'ring' }],
            strip: { label: 'stack', items: ['17', '5'] },
          },
          {
            hint: '“+”: pop 5 and 17. Push 17 + 5 = 22. One plate left.',
            pointers: [{ at: 12, label: 'i', tone: 'orange' }],
            marks: [{ from: 12, tone: 'green', style: 'ring' }],
            strip: { label: 'stack', items: ['22'] },
            board: [{ label: 'push', value: '17 + 5 = 22', tone: 'green' }],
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
        'Every token has been read and one plate is left on the pile: [[pink|22]].',
        'In usual notation the sum was 10 × (6 / ((9 + 3) × −11)) + 17 + 5.',
      ],
      note: 'Answer: 22.',
      scene: {
        ...tokenRow,
        headline: 'One plate left: the answer',
        frames: [
          {
            hint: 'All 13 tokens are used. The function returns stack[0] = 22.',
            marks: [{ from: 0, to: 12, tone: 'green', style: 'done' }],
            strip: { label: 'stack', items: ['22'] },
            board: [{ label: 'answer', value: '22', tone: 'pink' }],
            say: { text: 'return stack[0] → 22 ✓', tone: 'green' },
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
        'The switch splits operators from numbers. The operator branch is “pop b, pop a, push a op b”; the default branch reads a number, with its sign, and pushes it.',
      ],
      note: 'Go’s integer division always cuts toward zero.',
      scene: {
        kind: 'code',
        code: 'func applyOp(a, b int, op string) int {\n\tswitch op {\n\tcase "+":\n\t\treturn a + b\n\tcase "-":\n\t\treturn a - b\n\tcase "*":\n\t\treturn a * b\n\tcase "/":\n\t\treturn a / b\n\t}\n\treturn 0\n}\n\nfunc calculatePostfix(tokens []string) int {\n\tvar stack []int\n\tfor _, tok := range tokens {\n\t\tswitch tok {\n\t\tcase "+", "-", "*", "/":\n\t\t\tb := stack[len(stack)-1]\n\t\t\ta := stack[len(stack)-2]\n\t\t\tstack = stack[:len(stack)-2]\n\t\t\tstack = append(stack, applyOp(a, b, tok))\n\t\tdefault:\n\t\t\tsign, start := 1, 0\n\t\t\tif tok[0] == \'-\' {\n\t\t\t\tsign, start = -1, 1\n\t\t\t}\n\t\t\tv := 0\n\t\t\tfor i := start; i < len(tok); i++ {\n\t\t\t\tv = v*10 + int(tok[i]-\'0\')\n\t\t\t}\n\t\t\tstack = append(stack, sign*v)\n\t\t}\n\t}\n\treturn stack[0]\n}\n',
        notes: [
          {
            match: 'switch op',
            note: 'which operator?',
            tone: 'green',
            role: 'branch',
            why: 'One helper does the maths so the main loop only moves plates.',
          },
          {
            match: 'case "+"',
            note: 'plus',
            tone: 'green',
            role: 'branch',
            why: 'Used for 9 + 3 and the last two sums.',
          },
          {
            match: 'return a + b',
            note: 'add',
            tone: 'green',
            role: 'result',
            why: '9 + 3 = 12, 0 + 17 = 17, 17 + 5 = 22.',
          },
          {
            match: 'case "-"',
            note: 'minus',
            tone: 'green',
            role: 'branch',
            why: 'a is the older plate, so it goes on the left.',
          },
          {
            match: 'return a - b',
            note: 'subtract: older minus newer',
            tone: 'green',
            role: 'result',
            why: 'Order matters for −; swapping a and b would flip the sign.',
          },
          {
            match: 'case "*"',
            note: 'times',
            tone: 'green',
            role: 'branch',
            why: 'Used for 12 × −11 and 10 × 0.',
          },
          {
            match: 'return a * b',
            note: 'multiply',
            tone: 'green',
            role: 'result',
            why: '12 × −11 = −132.',
          },
          {
            match: 'case "/"',
            note: 'divide',
            tone: 'orange',
            role: 'branch',
            why: 'Division throws away the part after the point.',
          },
          {
            match: 'return a / b',
            note: 'cuts toward zero: 6 / −132 = 0',
            tone: 'orange',
            role: 'result',
            why: 'Go integer division rounds toward zero, which is exactly the rule the sum asks for.',
          },
          {
            match: 'return 0',
            note: 'never reached for a valid token',
            tone: 'red',
            role: 'result',
            why: 'Go needs a return after the switch.',
          },
          {
            match: 'var stack []int',
            note: 'the pile of plates',
            tone: 'purple',
            role: 'setup',
            why: 'Each operator needs the two most recent results — exactly what a stack keeps on top.',
          },
          {
            match: 'for _, tok := range tokens',
            note: 'read the tokens in order',
            tone: 'teal',
            role: 'loop',
            why: 'In postfix the order of the tokens is the order of the work.',
          },
          {
            match: 'switch tok',
            note: 'operator or number?',
            tone: 'teal',
            role: 'branch',
            why: 'Only the four operator tokens do work; everything else is a number.',
          },
          {
            match: 'case "+", "-", "*", "/"',
            note: 'an operator token',
            tone: 'green',
            role: 'branch',
            why: 'Only a lone "-" is an operator — "-11" falls to default as a number.',
          },
          {
            match: 'b := stack[len(stack)-1]',
            note: 'b = the top plate (right side)',
            tone: 'blue',
            role: 'pop',
            why: 'The newest plate is the right-hand number.',
          },
          {
            match: 'a := stack[len(stack)-2]',
            note: 'a = the plate under it (left side)',
            tone: 'orange',
            role: 'pop',
            why: 'The older plate goes on the left: 6 / −132, not −132 / 6.',
          },
          {
            match: 'stack = stack[:len(stack)-2]',
            note: 'take both plates off',
            tone: 'blue',
            role: 'pop',
            why: 'They are replaced by one result plate.',
          },
          {
            match: 'stack = append(stack, applyOp(a, b, tok))',
            note: 'push a op b back on the pile',
            tone: 'green',
            role: 'push',
            why: 'The result becomes a number for the next operator, like 12 for the *.',
          },
          {
            match: 'sign, start := 1, 0',
            note: 'assume positive, digits from 0',
            tone: 'blue',
            role: 'setup',
            why: 'Most numbers have no minus sign.',
          },
          {
            match: "if tok[0] == '-'",
            note: '"-11": a number with a minus sign',
            tone: 'blue',
            role: 'compare',
            why: 'A token that reached default and starts with − is a negative number.',
          },
          {
            match: 'sign, start = -1, 1',
            note: 'negative; skip the minus',
            tone: 'blue',
            role: 'update',
            why: 'The digits start after the − at position 1.',
          },
          {
            match: 'v := 0',
            note: 'build the number',
            tone: 'blue',
            role: 'setup',
            why: 'Digits are glued on one by one.',
          },
          {
            match: 'for i := start; i < len(tok)',
            note: 'every digit of the token',
            tone: 'blue',
            role: 'loop',
            why: '"10" and "17" have two digits.',
          },
          {
            match: "v = v*10 + int(tok[i]-'0')",
            note: 'read the digits',
            tone: 'blue',
            role: 'update',
            why: '×10 shifts left to make room for the next digit.',
          },
          {
            match: 'stack = append(stack, sign*v)',
            note: 'a number just waits on the pile',
            tone: 'purple',
            role: 'push',
            why: 'Numbers never compute anything on their own.',
          },
          {
            match: 'return stack[0]',
            note: 'one plate left: the answer',
            tone: 'pink',
            role: 'result',
            why: 'Every operator merged two plates into one, leaving 22.',
          },
        ],
        cost: {
          time: 'each token is handled once → O(n)',
          space: 'the pile can hold every number → O(n)',
        },
      },
    },
  ],
};

export default spec;
