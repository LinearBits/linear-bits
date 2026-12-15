import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "14-3*2+8/4" → 10. Left-to-right without precedence would give 7.
 *
 * Instrumented trace of the catalog solution (op = the sign BEFORE num):
 *   i=0..1 digits → num 14
 *   i=2  '-'  apply op '+' num 14 → stack [14]          op = '-'
 *   i=3  digit → num 3
 *   i=4  '*'  apply op '-' num 3  → stack [14, −3]      op = '*'
 *   i=5  digit → num 2
 *   i=6  '+'  apply op '*' num 2  → stack [14, −6]      op = '+'
 *   i=7  digit → num 8
 *   i=8  '/'  apply op '+' num 8  → stack [14, −6, 8]   op = '/'
 *   i=9  digit → num 4
 *   i=10 end  apply op '/' num 4  → stack [14, −6, 2]
 *   sum 14 − 6 + 2 = 10
 */

const s = ['1', '4', '-', '3', '*', '2', '+', '8', '/', '4'];

const spec: ScribbleSpec = {
  itemId: 'prep-math-basic-calculator-ii',
  title: 'How Basic Calculator II works',
  kicker: 'A robot reads a sum once, doing times and divide before plus and minus',
  steps: [
    {
      id: 'story',
      label: 'The reader robot',
      title: 'Work out 14-3*2+8/4 in one read',
      tone: 'teal',
      body: [
        'A little robot gets the text [[teal|14-3*2+8/4]] and must say what it equals. It reads one character at a time, left to right, and never goes back.',
        'The catch: * and / must happen **before** + and −, even though the robot meets them later.',
      ],
      note: 'Only whole numbers, + − * / and spaces. Division drops the fraction (rounds toward zero).',
      scene: {
        kind: 'story',
        headline: 'What is 14-3*2+8/4?',
        props: [
          { icon: 'scroll', label: 'The sum', sub: '14-3*2+8/4', tone: 'teal' },
          { icon: 'robot', label: 'Reader robot', sub: 'one char at a time', tone: 'blue' },
          { icon: 'trophy', label: 'Its value', sub: 'what is it?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'read', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'No brackets. Spaces are simply skipped.',
      },
    },
    {
      id: 'order',
      label: 'Order matters',
      title: 'Plain left to right is wrong',
      tone: 'red',
      body: [
        'Doing each step as you meet it: 14 − 3 = 11, × 2 = 22, + 8 = 30, ÷ 4 = [[red|7]]. Wrong!',
        'Times and divide go first: 3 × 2 = 6 and 8 ÷ 4 = 2, so the sum is 14 − 6 + 2 = [[green|10]].',
      ],
      note: '30 ÷ 4 is 7.5; dropping the fraction gives 7.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to read 14-3*2+8/4',
        cards: [
          {
            title: 'Left to right',
            lines: ['14 − 3 = 11, × 2 = 22', '+ 8 = 30, ÷ 4 = 7', 'ignores * before +'],
            value: '7 ✗',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Times first',
            lines: ['3 × 2 = 6, 8 ÷ 4 = 2', '14 − 6 + 2', 'the school rule'],
            value: '10 ✓',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'terms',
      label: 'Split into terms',
      title: 'Plus and minus cut the sum into terms',
      tone: 'blue',
      body: [
        'Cut the sum at every + and −. Each piece is a **term**: [[blue|14]], [[orange|−3*2]], [[green|+8/4]]. Inside a term there is only * and /.',
        'Work each term out, keep them on a **stack**, and add the whole stack at the end.',
      ],
      note: 'A minus belongs to its term: −3*2 is the term −6.',
      scene: {
        kind: 'array',
        headline: 'Three terms: 14, −6, 2',
        rows: [{ label: 's', values: s }],
        frames: [
          {
            hint: 'The terms are 14, −3*2 = −6 and +8/4 = 2. Adding them gives 10.',
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 2, to: 5, tone: 'orange', style: 'bracket' },
              { from: 6, to: 9, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'terms', value: '14, −6, 2', tone: 'blue' },
              { label: 'sum', value: '10', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'sign-before',
      label: 'The sign before',
      title: 'Each number carries the sign before it',
      tone: 'orange',
      body: [
        'Pair every number with the operator **in front of** it. The first number gets a pretend [[orange|+]].',
        'The robot can only act on a pair once the number is finished, which it knows when it reaches the **next** operator, or the end.',
      ],
      note: '+ pushes the number, − pushes it negated, * and / change the stack top.',
      scene: {
        kind: 'array',
        headline: 'Sign-and-number pairs',
        showIndex: false,
        rows: [
          { label: 'sign', values: ['+', '-', '*', '+', '/'] },
          { label: 'number', values: [14, 3, 2, 8, 4] },
        ],
        frames: [
          {
            hint: '+14 and +8 push; −3 pushes −3; *2 and /4 change the term on top.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 0, from: 3, tone: 'green', style: 'fill' },
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 0, from: 2, tone: 'purple', style: 'fill' },
              { row: 0, from: 4, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: '+ or −', value: 'push a new term', tone: 'green' },
              { label: '* or /', value: 'change the top', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Read the sum',
      title: 'One read, a stack of terms',
      tone: 'green',
      body: [
        'Digits build up **num** (1 then 4 makes 14). When an operator or the end arrives, the robot uses the **old** op on num, then remembers the new operator and resets num to 0.',
      ],
      note: 'The loop runs one step past the end so the last number gets used too.',
      scene: {
        kind: 'array',
        headline: 'Reading 14-3*2+8/4',
        rows: [{ label: 's', values: s }],
        frames: [
          {
            hint: 'Start: op is a pretend +, num = 0, the stack is empty.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'op', value: '+', tone: 'orange' },
              { label: 'num', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'Digits 1 and 4: num = 1, then 1 × 10 + 4 = 14.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'fill' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'op', value: '+', tone: 'orange' },
              { label: 'num', value: '14', tone: 'blue' },
            ],
          },
          {
            hint: "At '-': the old op is +, so push 14. Now op = −, num = 0.",
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [{ from: 2, tone: 'orange', style: 'ring' }],
            strip: { label: 'stack', items: ['14'] },
            board: [
              { label: 'did', value: 'push 14', tone: 'green' },
              { label: 'op', value: '−', tone: 'orange' },
            ],
          },
          {
            hint: "Read 3. At '*': the old op is −, so push −3. Now op = *.",
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['14', '−3'] },
            board: [
              { label: 'did', value: 'push −3', tone: 'green' },
              { label: 'op', value: '*', tone: 'orange' },
            ],
          },
          {
            hint: "Read 2. At '+': the old op is *, so the top becomes −3 × 2 = −6. Now op = +.",
            pointers: [{ at: 6, label: 'i', tone: 'blue' }],
            marks: [
              { from: 5, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['14', '−6'] },
            board: [
              { label: 'did', value: 'top −3 × 2 = −6', tone: 'purple' },
              { label: 'op', value: '+', tone: 'orange' },
            ],
          },
          {
            hint: "Read 8. At '/': the old op is +, so push 8. Now op = /.",
            pointers: [{ at: 8, label: 'i', tone: 'blue' }],
            marks: [
              { from: 7, tone: 'blue', style: 'fill' },
              { from: 8, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['14', '−6', '8'] },
            board: [
              { label: 'did', value: 'push 8', tone: 'green' },
              { label: 'op', value: '/', tone: 'orange' },
            ],
          },
          {
            hint: 'Read 4, then i runs past the end: the old op is /, so the top becomes 8 / 4 = 2.',
            pointers: [{ at: 10, label: 'i', tone: 'blue' }],
            marks: [{ from: 9, tone: 'blue', style: 'fill' }],
            strip: { label: 'stack', items: ['14', '−6', '2'] },
            board: [
              { label: 'did', value: 'top 8 / 4 = 2', tone: 'purple' },
              { label: 'op', value: '/', tone: 'orange' },
            ],
            say: { text: 'every term is finished', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Add up the stack',
      tone: 'pink',
      body: [
        'The stack holds the three finished terms: 14, −6 and 2. Add them: 14 − 6 + 2 = [[pink|10]].',
        'Every * and / was already folded into its term, so plain adding is now safe.',
      ],
      note: 'Answer: 10.',
      scene: {
        kind: 'array',
        headline: '14 + (−6) + 2 = 10',
        rows: [{ label: 'stack', values: [14, '−6', 2] }],
        frames: [
          {
            hint: 'res starts at 0 and adds each term: 14, then 8, then 10.',
            marks: [{ from: 0, to: 2, tone: 'pink', style: 'fill' }],
            board: [{ label: 'res', value: '0 → 14 → 8 → 10', tone: 'pink' }],
            say: { text: '14 − 6 + 2 = 10 ✓', tone: 'green' },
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
        'num builds the current number, op remembers the sign before it, and the switch runs only when a number is finished. The last loop adds the stack.',
      ],
      note: "Go's / on ints already drops the fraction toward zero, as the problem wants.",
      scene: {
        kind: 'code',
        code: "func calculate(s string) int {\n\tvar stack []int\n\tnum := 0\n\top := byte('+')\n\tfor i := 0; i <= len(s); i++ {\n\t\tif i < len(s) && s[i] == ' ' {\n\t\t\tcontinue\n\t\t}\n\t\tif i < len(s) && s[i] >= '0' && s[i] <= '9' {\n\t\t\tnum = num*10 + int(s[i]-'0')\n\t\t\tcontinue\n\t\t}\n\t\tswitch op {\n\t\tcase '+':\n\t\t\tstack = append(stack, num)\n\t\tcase '-':\n\t\t\tstack = append(stack, -num)\n\t\tcase '*':\n\t\t\tstack[len(stack)-1] *= num\n\t\tcase '/':\n\t\t\tstack[len(stack)-1] /= num\n\t\t}\n\t\tnum = 0\n\t\tif i < len(s) {\n\t\t\top = s[i]\n\t\t}\n\t}\n\tres := 0\n\tfor _, v := range stack {\n\t\tres += v\n\t}\n\treturn res\n}\n",
        notes: [
          {
            match: 'var stack []int',
            note: 'the finished terms',
            tone: 'green',
            role: 'setup',
            why: 'Each + or − term is parked here; * and / get folded into the top one before any adding.',
          },
          {
            match: 'num := 0',
            note: 'the number being read',
            tone: 'blue',
            role: 'setup',
            why: 'Digits arrive one at a time, so num grows until an operator says the number is done.',
          },
          {
            match: "op := byte('+')",
            note: 'the pretend + before the first number',
            tone: 'orange',
            role: 'setup',
            why: 'Every number is used with the sign **before** it; the first number 14 has none, so it gets a pretend +.',
          },
          {
            match: 'i <= len(s)',
            note: 'one step past the end: use the last number',
            tone: 'blue',
            role: 'loop',
            why: 'A number is only used when the next operator arrives; the extra step past the end finishes the last number, 4.',
          },
          {
            match: "s[i] == ' '",
            note: 'skip spaces',
            tone: 'teal',
            role: 'guard',
            why: 'Spaces mean nothing in the sum, and they must not count as an operator that ends a number.',
          },
          {
            match: 'continue',
            note: 'nothing else to do for a space',
            tone: 'teal',
            role: 'move',
            why: 'A space neither builds num nor ends it, so jump straight to the next character.',
          },
          {
            match: "s[i] >= '0' && s[i] <= '9'",
            note: 'a digit? keep building num',
            tone: 'blue',
            role: 'branch',
            why: 'Digits are part of the current number, so they never trigger the switch.',
          },
          {
            match: 'num = num*10',
            note: '1 then 4 → 14',
            tone: 'blue',
            role: 'update',
            why: 'Shifting num one place left and adding the digit builds multi-digit numbers: 1 × 10 + 4 = 14.',
          },
          {
            match: 'continue',
            note: 'the number is not finished yet',
            tone: 'blue',
            role: 'move',
            why: 'A digit cannot finish a number, so skip the switch and read the next character.',
          },
          {
            match: 'switch op',
            note: 'use the OLD sign on num',
            tone: 'orange',
            role: 'branch',
            why: 'Here num is finished, so the sign that came **before** it decides what happens to it.',
          },
          {
            match: "case '+'",
            note: 'plus: a new term',
            tone: 'green',
            role: 'branch',
            why: 'A + starts a fresh term, so the number goes on the stack as it is.',
          },
          {
            match: 'stack = append(stack, num)',
            note: '+ : push 14, push 8',
            tone: 'green',
            role: 'push',
            why: 'The term is saved whole; it may still be multiplied if a * or / follows.',
          },
          {
            match: "case '-'",
            note: 'minus: a new negative term',
            tone: 'green',
            role: 'branch',
            why: 'Subtracting is adding a negative, so a − also starts a new term.',
          },
          {
            match: 'stack = append(stack, -num)',
            note: '− : push −3',
            tone: 'green',
            role: 'push',
            why: 'Storing −3 instead of 3 means the final loop can just add everything.',
          },
          {
            match: "case '*'",
            note: 'times: fold into the top term',
            tone: 'purple',
            role: 'branch',
            why: '* binds tighter than + and −, so it changes the term already on top instead of making a new one.',
          },
          {
            match: 'stack[len(stack)-1] *= num',
            note: 'top −3 × 2 = −6',
            tone: 'purple',
            role: 'store',
            why: 'The top term is the one right before the *, so multiplying it in place does * before any adding.',
          },
          {
            match: "case '/'",
            note: 'divide: fold into the top term',
            tone: 'purple',
            role: 'branch',
            why: '/ also binds tighter, so it works on the top term too.',
          },
          {
            match: 'stack[len(stack)-1] /= num',
            note: 'top 8 / 4 = 2',
            tone: 'purple',
            role: 'store',
            why: 'Dividing the top term in place finishes 8/4 before the sum is added up.',
          },
          {
            match: 'num = 0',
            note: 'start the next number fresh',
            tone: 'blue',
            role: 'update',
            why: 'The finished number has been used, so num must be empty before the next digits arrive.',
          },
          {
            match: 'if i < len(s)',
            note: 'a real operator, not the end',
            tone: 'orange',
            role: 'guard',
            why: 'At the extra step past the end there is no character to read, so only real operators are remembered.',
          },
          {
            match: 'op = s[i]',
            note: 'remember the new sign',
            tone: 'orange',
            role: 'update',
            why: 'This operator belongs to the **next** number, so it waits in op until that number is done.',
          },
          {
            match: 'res := 0',
            note: 'start the total at 0',
            tone: 'pink',
            role: 'setup',
            why: 'All * and / work is done, so a plain sum of the stack is now safe.',
          },
          {
            match: 'for _, v := range stack',
            note: 'visit each finished term',
            tone: 'pink',
            role: 'loop',
            why: 'The stack holds 14, −6 and 2; adding them in any order gives the answer.',
          },
          {
            match: 'res += v',
            note: '14 − 6 + 2 = 10',
            tone: 'pink',
            role: 'update',
            why: 'Negative terms already carry their minus, so adding them all gives [[pink|10]].',
          },
          {
            match: 'return res',
            note: '10',
            tone: 'pink',
            role: 'result',
            why: 'The sum of the terms is the value of the whole expression.',
          },
        ],
        cost: {
          time: 'each character read once → O(n)',
          space: 'the stack holds up to one term per number → O(n)',
        },
      },
    },
  ],
};

export default spec;
