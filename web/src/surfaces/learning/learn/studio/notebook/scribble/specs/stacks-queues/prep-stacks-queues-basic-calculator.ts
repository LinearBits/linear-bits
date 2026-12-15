import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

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
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'res and sign are the robot’s two numbers. The ( branch pushes the bookmark; the ) branch pops it and folds the inside result back in.',
      ],
      note: 'Spaces match no branch, so they are skipped for free.',
      scene: {
        kind: 'code',
        code: "func calculate(s string) int {\n\tvar stack []int\n\tres, sign := 0, 1\n\tfor i := 0; i < len(s); i++ {\n\t\tc := s[i]\n\t\tif c >= '0' && c <= '9' {\n\t\t\tnum := 0\n\t\t\tfor i < len(s) && s[i] >= '0' && s[i] <= '9' {\n\t\t\t\tnum = num*10 + int(s[i]-'0')\n\t\t\t\ti++\n\t\t\t}\n\t\t\ti--\n\t\t\tres += sign * num\n\t\t} else if c == '+' {\n\t\t\tsign = 1\n\t\t} else if c == '-' {\n\t\t\tsign = -1\n\t\t} else if c == '(' {\n\t\t\tstack = append(stack, res, sign)\n\t\t\tres, sign = 0, 1\n\t\t} else if c == ')' {\n\t\t\tprevSign := stack[len(stack)-1]\n\t\t\tprevRes := stack[len(stack)-2]\n\t\t\tstack = stack[:len(stack)-2]\n\t\t\tres = prevRes + prevSign*res\n\t\t}\n\t}\n\treturn res\n}\n",
        notes: [
          {
            match: 'var stack []int',
            note: 'the bookmark pile',
            tone: 'purple',
            role: 'setup',
            why: 'Brackets can nest, so bookmarks pile up — the newest ( is always on top.',
          },
          {
            match: 'res, sign := 0, 1',
            note: 'running total, sign for the next number',
            tone: 'blue',
            role: 'setup',
            why: 'Starting at 0 means a leading minus like -(2+3) is just 0 minus the bracket.',
          },
          {
            match: 'for i := 0; i < len(s)',
            note: 'read one character at a time',
            tone: 'teal',
            role: 'loop',
            why: 'The robot only ever looks at the current character, left to right.',
          },
          {
            match: 'c := s[i]',
            note: 'the character under the robot',
            tone: 'teal',
            role: 'lookup',
            why: 'Decides which of the five cases below applies.',
          },
          {
            match: "if c >= '0' && c <= '9'",
            note: 'a digit: a number starts here',
            tone: 'blue',
            role: 'branch',
            why: 'A number can be several digits long, like 12.',
          },
          {
            match: 'num := 0',
            note: 'build the number from zero',
            tone: 'blue',
            role: 'setup',
            why: 'Digits are glued on one by one.',
          },
          {
            match: "for i < len(s) && s[i] >= '0'",
            note: 'keep reading digits',
            tone: 'blue',
            role: 'loop',
            why: 'Stops at the first non-digit, so "12" is read as one number.',
          },
          {
            match: "num = num*10 + int(s[i]-'0')",
            note: 'read every digit: 1, 2 → 12',
            tone: 'blue',
            role: 'update',
            why: 'Shifting left by ×10 makes room for the next digit.',
          },
          {
            match: 'i++',
            note: 'next character',
            tone: 'teal',
            role: 'move',
            why: 'Moves past the digit just used.',
          },
          {
            match: 'i--',
            note: "step back so the loop's i++ lands right",
            tone: 'teal',
            role: 'move',
            why: 'The inner loop stopped one past the number; the outer i++ would skip a character otherwise.',
          },
          {
            match: 'res += sign * num',
            note: 'add the number with its sign',
            tone: 'blue',
            role: 'update',
            why: 'The sign was set by the + or − before it: 12 adds, the 3 inside adds to a fresh 0.',
          },
          {
            match: "} else if c == '+'",
            note: 'a plus',
            tone: 'orange',
            role: 'branch',
            why: 'Operators never compute anything — they just set the sign of the next number.',
          },
          {
            match: 'sign = 1',
            note: 'the next thing counts positive',
            tone: 'orange',
            role: 'update',
            why: 'Before the 5 in 1+5.',
          },
          {
            match: "} else if c == '-'",
            note: 'a minus',
            tone: 'orange',
            role: 'branch',
            why: 'Also just sets a sign — even in front of a bracket.',
          },
          {
            match: 'sign = -1',
            note: 'a minus: the next thing counts negative',
            tone: 'orange',
            role: 'update',
            why: "In front of a ( it becomes the bracket's saved sign.",
          },
          {
            match: "} else if c == '('",
            note: 'an opening bracket',
            tone: 'purple',
            role: 'branch',
            why: 'The inside must be worked out on its own before the sign in front applies.',
          },
          {
            match: 'stack = append(stack, res, sign)',
            note: '( : bookmark the total and the sign',
            tone: 'purple',
            role: 'push',
            why: 'Saves 12 and −1, then 3 and −1 — the totals and the minus in front of each bracket.',
          },
          {
            match: 'res, sign = 0, 1',
            note: 'start fresh inside the bracket',
            tone: 'purple',
            role: 'setup',
            why: 'The inside is a brand-new little sum.',
          },
          {
            match: "} else if c == ')'",
            note: 'a closing bracket',
            tone: 'green',
            role: 'branch',
            why: 'The inside is finished, so it can be folded into the saved total.',
          },
          {
            match: 'prevSign := stack[len(stack)-1]',
            note: ') : the sign is on top, the total under it',
            tone: 'green',
            role: 'pop',
            why: 'Pushed last, so read first.',
          },
          {
            match: 'prevRes := stack[len(stack)-2]',
            note: 'the total from before the bracket',
            tone: 'green',
            role: 'pop',
            why: 'The bookmark saved at the matching (.',
          },
          {
            match: 'stack = stack[:len(stack)-2]',
            note: 'remove the bookmark',
            tone: 'green',
            role: 'pop',
            why: 'This bracket is closed; the next ) must find the outer bookmark.',
          },
          {
            match: 'res = prevRes + prevSign*res',
            note: 'fold the inside back in',
            tone: 'green',
            role: 'update',
            why: 'Inner: 3 + (−1)·6 = −3. Outer: 12 + (−1)·(−3) = 15 — the two minuses meet.',
          },
          {
            match: 'return res',
            note: 'the whole sum: 15',
            tone: 'pink',
            role: 'result',
            why: 'The stack is empty, so res holds the answer.',
          },
        ],
        cost: {
          time: 'each character is read once → O(n)',
          space: 'two saved numbers per open bracket → O(n)',
        },
      },
    },
  ],
};

export default spec;
