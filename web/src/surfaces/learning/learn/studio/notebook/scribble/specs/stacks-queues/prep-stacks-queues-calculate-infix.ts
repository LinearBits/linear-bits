import type { ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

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
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'opPrec is the rank. applyTop is one “apply”: pop an op and two numbers, push the result. The inner for loop settles the strong-enough waiting ops; the last loop is the flush.',
      ],
      note: 'b is popped first, so a is the older number: a − b, a / b.',
      scene: {
        kind: 'code',
        code: "func applyInfix(a, b int64, op byte) int64 {\n\tswitch op {\n\tcase '+':\n\t\treturn a + b\n\tcase '-':\n\t\treturn a - b\n\tcase '*':\n\t\treturn a * b\n\tcase '/':\n\t\treturn a / b\n\t}\n\treturn 0\n}\n\nfunc opPrec(op byte) int {\n\tif op == '+' || op == '-' {\n\t\treturn 1\n\t}\n\treturn 2\n}\n\nfunc calculateInfix(exp string) int64 {\n\tvar nums []int64\n\tvar ops []byte\n\tapplyTop := func() {\n\t\top := ops[len(ops)-1]\n\t\tops = ops[:len(ops)-1]\n\t\tb := nums[len(nums)-1]\n\t\ta := nums[len(nums)-2]\n\t\tnums = nums[:len(nums)-2]\n\t\tnums = append(nums, applyInfix(a, b, op))\n\t}\n\ti, n := 0, len(exp)\n\tfor i < n {\n\t\tc := exp[i]\n\t\tif c == ' ' {\n\t\t\ti++\n\t\t\tcontinue\n\t\t}\n\t\tif c >= '0' && c <= '9' {\n\t\t\tvar val int64\n\t\t\tfor i < n && exp[i] >= '0' && exp[i] <= '9' {\n\t\t\t\tval = val*10 + int64(exp[i]-'0')\n\t\t\t\ti++\n\t\t\t}\n\t\t\tnums = append(nums, val)\n\t\t\tcontinue\n\t\t}\n\t\tfor len(ops) > 0 && opPrec(ops[len(ops)-1]) >= opPrec(c) {\n\t\t\tapplyTop()\n\t\t}\n\t\tops = append(ops, c)\n\t\ti++\n\t}\n\tfor len(ops) > 0 {\n\t\tapplyTop()\n\t}\n\treturn nums[0]\n}\n",
        notes: [
          {
            match: 'switch op',
            note: 'which operator?',
            tone: 'green',
            role: 'branch',
            why: 'One helper does the actual maths so the main loop only juggles the piles.',
          },
          {
            match: "case '+'",
            note: 'plus',
            tone: 'green',
            role: 'branch',
            why: 'Used for 2 + 12.',
          },
          {
            match: 'return a + b',
            note: 'add',
            tone: 'green',
            role: 'result',
            why: '2 + 12 = 14.',
          },
          {
            match: "case '-'",
            note: 'minus',
            tone: 'green',
            role: 'branch',
            why: 'Used for 14 − 3.',
          },
          {
            match: 'return a - b',
            note: 'subtract: a is the left number',
            tone: 'green',
            role: 'result',
            why: 'Order matters: 14 − 3, not 3 − 14.',
          },
          {
            match: "case '*'",
            note: 'times',
            tone: 'green',
            role: 'branch',
            why: 'Used for 3 × 4.',
          },
          {
            match: 'return a * b',
            note: 'multiply',
            tone: 'green',
            role: 'result',
            why: '3 × 4 = 12.',
          },
          {
            match: "case '/'",
            note: 'divide',
            tone: 'green',
            role: 'branch',
            why: 'Used for 6 ÷ 2.',
          },
          {
            match: 'return a / b',
            note: 'divide, keeping the whole part',
            tone: 'green',
            role: 'result',
            why: 'Integer division drops any remainder: 6 / 2 = 3.',
          },
          {
            match: 'return 0',
            note: 'never reached for a valid sum',
            tone: 'red',
            role: 'result',
            why: 'Go needs a return after the switch.',
          },
          {
            match: "if op == '+' || op == '-'",
            note: 'a weak operator?',
            tone: 'purple',
            role: 'compare',
            why: 'The rank decides who must wait.',
          },
          {
            match: 'return 1',
            note: '+ and − have rank 1',
            tone: 'purple',
            role: 'result',
            why: 'Done last unless nothing stronger is around.',
          },
          {
            match: 'return 2',
            note: '* and / have rank 2',
            tone: 'purple',
            role: 'result',
            why: 'They cut in line ahead of + and −.',
          },
          {
            match: 'var nums []int64',
            note: 'the numbers pile',
            tone: 'blue',
            role: 'setup',
            why: 'Numbers wait here until an operator uses them.',
          },
          {
            match: 'var ops []byte',
            note: 'the waiting operators',
            tone: 'purple',
            role: 'setup',
            why: 'An operator waits in case a stronger one comes after it.',
          },
          {
            match: 'applyTop := func()',
            note: 'pop an op and two numbers, push result',
            tone: 'green',
            role: 'setup',
            why: 'Used by both the settle loop and the final flush.',
          },
          {
            match: 'op := ops[len(ops)-1]',
            note: 'the newest waiting operator',
            tone: 'purple',
            role: 'lookup',
            why: 'The top op always belongs to the top two numbers.',
          },
          {
            match: 'ops = ops[:len(ops)-1]',
            note: 'take it off the pile',
            tone: 'purple',
            role: 'pop',
            why: 'It is being applied now.',
          },
          {
            match: 'b := nums[len(nums)-1]',
            note: 'b is the top number',
            tone: 'blue',
            role: 'pop',
            why: 'The right-hand number was pushed last.',
          },
          {
            match: 'a := nums[len(nums)-2]',
            note: 'a is under b: a op b',
            tone: 'blue',
            role: 'pop',
            why: 'Keeps the left-to-right order for − and ÷.',
          },
          {
            match: 'nums = nums[:len(nums)-2]',
            note: 'remove both numbers',
            tone: 'blue',
            role: 'pop',
            why: 'They are replaced by their result.',
          },
          {
            match: 'nums = append(nums, applyInfix(a, b, op))',
            note: 'push the result',
            tone: 'green',
            role: 'push',
            why: 'The result can be used by the next operator, like 12 in 2 + 12.',
          },
          {
            match: 'i, n := 0, len(exp)',
            note: 'read position and length',
            tone: 'teal',
            role: 'setup',
            why: 'i is moved by hand because numbers span several characters.',
          },
          {
            match: 'for i < n',
            note: 'until the sum runs out',
            tone: 'teal',
            role: 'loop',
            why: 'One character (or one whole number) per turn.',
          },
          {
            match: 'c := exp[i]',
            note: 'the current character',
            tone: 'teal',
            role: 'lookup',
            why: 'A space, a digit, or an operator.',
          },
          {
            match: "if c == ' '",
            note: 'a space?',
            tone: 'teal',
            role: 'guard',
            why: 'Spaces carry no meaning.',
          },
          {
            match: 'i++',
            note: 'skip it',
            tone: 'teal',
            role: 'move',
            why: 'Move past the space.',
          },
          {
            match: 'continue',
            note: 'next character',
            tone: 'teal',
            role: 'move',
            why: 'Nothing else to do for a space.',
          },
          {
            match: "if c >= '0' && c <= '9'",
            note: 'a digit: a number starts',
            tone: 'blue',
            role: 'branch',
            why: 'Numbers go straight onto nums, never wait.',
          },
          {
            match: 'var val int64',
            note: 'build the number',
            tone: 'blue',
            role: 'setup',
            why: 'Digits are glued on one by one.',
          },
          {
            match: "for i < n && exp[i] >= '0'",
            note: 'keep reading digits',
            tone: 'blue',
            role: 'loop',
            why: 'So "12" would be one number, not two.',
          },
          {
            match: "val = val*10 + int64(exp[i]-'0')",
            note: 'read a whole number',
            tone: 'blue',
            role: 'update',
            why: '×10 shifts the digits left to make room.',
          },
          {
            match: 'i++',
            note: 'next digit',
            tone: 'blue',
            role: 'move',
            why: 'Moves past the digit just used.',
          },
          {
            match: 'nums = append(nums, val)',
            note: 'numbers go straight on nums',
            tone: 'blue',
            role: 'push',
            why: '2, then 3, then 4 pile up.',
          },
          {
            match: 'continue',
            note: 'back to the top of the loop',
            tone: 'blue',
            role: 'move',
            why: 'i already points past the number.',
          },
          {
            match: 'for len(ops) > 0 && opPrec(ops[len(ops)-1]) >= opPrec(c)',
            note: 'waiting op at least as strong? apply it',
            tone: 'orange',
            role: 'loop',
            why: 'At the −, both × (2) and + (1) are ≥ 1, so 3×4 then 2+12 are settled.',
          },
          {
            match: 'applyTop()',
            note: 'settle it now',
            tone: 'orange',
            role: 'recurse',
            why: 'Strong-enough waiting work is done before the new operator joins.',
          },
          {
            match: 'ops = append(ops, c)',
            note: 'then the new operator waits',
            tone: 'purple',
            role: 'push',
            why: 'The / waits on top of the −, since ÷ outranks −.',
          },
          {
            match: 'i++',
            note: 'next character',
            tone: 'teal',
            role: 'move',
            why: 'An operator is one character.',
          },
          {
            match: 'for len(ops) > 0',
            note: 'out of characters: flush the rest',
            tone: 'orange',
            role: 'loop',
            why: 'Applied top-down: / (newest) first, then − — the right order.',
          },
          {
            match: 'applyTop()',
            note: 'apply the top operator',
            tone: 'orange',
            role: 'recurse',
            why: '6/2 = 3, then 14 − 3 = 11.',
          },
          {
            match: 'return nums[0]',
            note: 'the last number standing',
            tone: 'pink',
            role: 'result',
            why: 'Every operator was used once, leaving 11.',
          },
        ],
        cost: {
          time: 'each token pushed once and applied once → O(n)',
          space: 'the two stacks → O(n)',
        },
      },
    },
  ],
};

export default spec;
