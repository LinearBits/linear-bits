import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "12-(3-(1+5))" → 15 (the reference example). Side example: "-(2+3)" → -5.
 * Each parseExpression call is a robot: A (the whole sum), B (first bracket), C (inner bracket).
 * Instrumented Go trace (index is shared by every call):
 *   A starts at 0: 12 (idx 0..1) → result 12 · '-' at 2 sign −1
 *   A: '(' at 3 → pauses holding 12, −1 → B starts at 4
 *     B: 3 → result 3 · '-' at 5 sign −1 · '(' at 6 → pauses holding 3, −1 → C starts at 7
 *       C: 1 → result 1 · '+' at 8 sign +1 · 5 → result 6 · ')' at 10 → returns 6
 *     B resumes: 3 + (−1)·6 = −3 (index 11) · ')' at 11 → returns −3
 *   A resumes: 12 + (−1)·(−3) = 15 (index 12) · end of string → returns 15
 *   "-(2+3)": A '-' sign −1 · '(' → B: 2, '+', 3 → 5 · ')' at 5 returns 5 ·
 *             A: 0 + (−1)·5 = −5 · end (index 6) → returns −5
 */

const sum = ['1', '2', '-', '(', '3', '-', '(', '1', '+', '5', ')', ')'];

const sumRow: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [{ label: 's', values: sum }],
};

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-basic-calculator',
  solution: {
    approachId: 'recursive-descent-parser',
    label: 'Recursive descent parser',
    file: 'variants/recursive-descent.go',
  },
  title: 'Basic Calculator by helper robots',
  kicker: 'Each bracket goes to a fresh helper robot, and the caller waits for its answer',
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
        footer: 'This time: every bracket gets its own helper robot.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A bookmark stack, or helper robots?',
      tone: 'pink',
      body: [
        'The main way uses one robot and its own [[purple|stack]]: at a ( it pushes its total and sign, at a ) it pops them and folds the inside back in.',
        'This way, at a ( the robot hands the bracket to a fresh [[green|helper robot]] and waits. The helper reads up to its ) and hands back one number. The waiting robot still holds its own total and sign.',
      ],
      note: 'Both read every character once. Go keeps the waiting robots on its call stack, one per open bracket, so the memory grows with the deepest nesting d.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to handle a bracket',
        cards: [
          {
            title: 'Bookmark stack',
            lines: ['( : push total and sign', ') : pop and fold back', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'shelf',
          },
          {
            title: 'Helper robots',
            lines: [
              '( : call a helper robot',
              ') : the helper hands back',
              'the caller adds it in',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'robot',
            wins: true,
          },
        ],
        footer: 'Here we follow the helpers. Each helper is the same code.',
      },
    },
    {
      id: 'idea',
      label: 'A bracket is a sum',
      title: 'Each bracket is a small sum of its own',
      tone: 'orange',
      body: [
        'Inside a bracket is just another sum, so the same reading code can work it out. Robot [[pink|A]] reads the whole sum, [[blue|B]] reads the first bracket, [[green|C]] the inner one.',
        'All robots share **one** finger, index. When a helper stops at its ), the caller carries on right after it.',
      ],
      note: 'A helper’s answer counts as one number for its caller: B sees 3 − (the number C gives).',
      scene: {
        ...sumRow,
        headline: 'Who reads which part?',
        frames: [
          {
            hint: 'Robot A starts at index 0 and owns the whole sum. It works out 12 − (one number).',
            marks: [{ from: 0, to: 11, tone: 'pink', style: 'bracket' }],
            board: [{ label: 'robot A', value: '12 − (…)', tone: 'pink' }],
          },
          {
            hint: 'At the ( at index 3, helper B starts at 4 and reads 3-(1+5), up to its ) at 11.',
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 4, to: 11, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'robot A', value: '12 − (…)', tone: 'pink' },
              { label: 'helper B', value: '3 − (…)', tone: 'blue' },
            ],
          },
          {
            hint: 'At the ( at index 6, helper C starts at 7 and reads 1+5, up to its ) at 10.',
            marks: [
              { from: 6, tone: 'purple', style: 'fill' },
              { from: 7, to: 10, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'robot A', value: '12 − (…)', tone: 'pink' },
              { label: 'helper B', value: '3 − (…)', tone: 'blue' },
              { label: 'helper C', value: '1 + 5', tone: 'green' },
            ],
            say: { text: 'C has no bracket inside: no more helpers', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-in',
      label: 'Into the brackets',
      title: 'Walk in: call a helper at each (',
      tone: 'green',
      body: [
        'A digit run is one number: add sign × number to result. A + or − only sets the sign for the next number.',
        'A ( calls a helper, which starts fresh: result 0, sign +1. The robot that called it just **waits**, still holding its own result and sign.',
      ],
      note: 'The stack below the sum shows Go’s waiting robots: the running one is on top.',
      scene: {
        ...sumRow,
        headline: 'Numbers add up; ( calls a helper',
        frames: [
          {
            hint: 'Robot A starts: result 0, sign +1.',
            strip: { label: 'stack', items: ['A'] },
            board: [
              { label: 'A result', value: '0', tone: 'pink' },
              { label: 'A sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'Digits 1 and 2 make one number, 12. A: result = 0 + (+1)·12 = 12.',
            pointers: [{ at: 1, label: 'index', tone: 'orange' }],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'bracket' }],
            strip: { label: 'stack', items: ['A'] },
            board: [
              { label: 'A result', value: '12', tone: 'pink' },
              { label: 'A sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'index 2, “−”: the next thing counts negative. A: sign = −1.',
            pointers: [{ at: 2, label: 'index', tone: 'orange' }],
            marks: [{ from: 2, tone: 'orange', style: 'ring' }],
            strip: { label: 'stack', items: ['A'] },
            board: [
              { label: 'A result', value: '12', tone: 'pink' },
              { label: 'A sign', value: '−1', tone: 'orange' },
            ],
          },
          {
            hint: 'index 3, “(”: A waits, holding 12 and −1. Helper B starts: result 0, sign +1.',
            pointers: [{ at: 3, label: 'index', tone: 'orange' }],
            marks: [{ from: 3, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['A', 'B'] },
            board: [
              { label: 'A waits', value: '12 − (…)', tone: 'pink' },
              { label: 'B result', value: '0', tone: 'blue' },
              { label: 'B sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'index 4, “3”: B: result = 0 + (+1)·3 = 3.',
            pointers: [{ at: 4, label: 'index', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 4, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['A', 'B'] },
            board: [
              { label: 'A waits', value: '12 − (…)', tone: 'pink' },
              { label: 'B result', value: '3', tone: 'blue' },
              { label: 'B sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'index 5, “−”: B: sign = −1.',
            pointers: [{ at: 5, label: 'index', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 5, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['A', 'B'] },
            board: [
              { label: 'A waits', value: '12 − (…)', tone: 'pink' },
              { label: 'B result', value: '3', tone: 'blue' },
              { label: 'B sign', value: '−1', tone: 'orange' },
            ],
          },
          {
            hint: 'index 6, “(”: B waits too, holding 3 and −1. Helper C starts: result 0, sign +1.',
            pointers: [{ at: 6, label: 'index', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 6, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['A', 'B', 'C'] },
            board: [
              { label: 'A waits', value: '12 − (…)', tone: 'pink' },
              { label: 'B waits', value: '3 − (…)', tone: 'blue' },
              { label: 'C result', value: '0', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-out',
      label: 'Back out again',
      title: 'Walk out: each ) hands a number back',
      tone: 'purple',
      body: [
        'Helper C adds 1 + 5 as usual. At its ) it is done and hands 6 back to B, who adds it with its saved sign: 3 + (−1)·6.',
        'At the next ) B hands −3 back to A. That is where the two minuses meet: 12 + (−1)·(−3) = [[green|15]].',
      ],
      note: 'A helper returns at its own ), so each ( is matched by exactly one return.',
      scene: {
        ...sumRow,
        headline: 'Add inside, then hand back out',
        frames: [
          {
            hint: 'index 7, “1”: C: result = 0 + (+1)·1 = 1.',
            pointers: [{ at: 7, label: 'index', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 6, tone: 'purple', style: 'fill' },
              { from: 7, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['A', 'B', 'C'] },
            board: [
              { label: 'A waits', value: '12 − (…)', tone: 'pink' },
              { label: 'B waits', value: '3 − (…)', tone: 'blue' },
              { label: 'C result', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'index 8, “+”: C: sign = +1 (it already was).',
            pointers: [{ at: 8, label: 'index', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 6, tone: 'purple', style: 'fill' },
              { from: 8, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['A', 'B', 'C'] },
            board: [
              { label: 'A waits', value: '12 − (…)', tone: 'pink' },
              { label: 'B waits', value: '3 − (…)', tone: 'blue' },
              { label: 'C result', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'index 9, “5”: C: result = 1 + 5 = 6.',
            pointers: [{ at: 9, label: 'index', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 6, tone: 'purple', style: 'fill' },
              { from: 9, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['A', 'B', 'C'] },
            board: [
              { label: 'A waits', value: '12 − (…)', tone: 'pink' },
              { label: 'B waits', value: '3 − (…)', tone: 'blue' },
              { label: 'C result', value: '6', tone: 'green' },
            ],
          },
          {
            hint: 'index 10, “)”: C is done and hands 6 to B. B: result = 3 + (−1)·6 = −3.',
            pointers: [{ at: 10, label: 'index', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 7, to: 10, tone: 'green', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['A', 'B'] },
            board: [
              { label: 'A waits', value: '12 − (…)', tone: 'pink' },
              { label: 'C gives', value: '6', tone: 'green' },
              { label: 'B result', value: '3 + (−1)·6 = −3', tone: 'blue' },
            ],
          },
          {
            hint: 'index 11, “)”: B is done and hands −3 to A. A: result = 12 + (−1)·(−3) = 15.',
            pointers: [{ at: 11, label: 'index', tone: 'orange' }],
            marks: [{ from: 4, to: 11, tone: 'blue', style: 'bracket' }],
            strip: { label: 'stack', items: ['A'] },
            board: [
              { label: 'B gives', value: '−3', tone: 'blue' },
              { label: 'A result', value: '12 + (−1)·(−3) = 15', tone: 'pink' },
            ],
          },
          {
            hint: 'index 12 is past the end. A’s loop stops, and A returns 15.',
            pointers: [{ at: 12, label: 'index', tone: 'orange' }],
            marks: [{ from: 0, to: 11, tone: 'pink', style: 'bracket' }],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'A returns', value: '15', tone: 'pink' }],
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
        'What about [[yellow|-(2+3)]], where the minus has no number in front? No special rule is needed.',
        'A’s result starts at 0, so a leading minus just means “0 minus whatever comes next”. Helper B works out 2+3 = 5, and A adds 0 + (−1)·5 = −5.',
      ],
      note: 'The same trick works for a lone -2: result = 0 + (−1)·2.',
      scene: {
        kind: 'array',
        headline: '-(2+3) is 0 − (2+3)',
        rows: [{ label: 's', values: ['-', '(', '2', '+', '3', ')'] }],
        frames: [
          {
            hint: 'Robot A starts: result 0, sign +1.',
            strip: { label: 'stack', items: ['A'] },
            board: [
              { label: 'A result', value: '0', tone: 'pink' },
              { label: 'A sign', value: '+1', tone: 'orange' },
            ],
          },
          {
            hint: 'index 0, “−”: A: sign = −1. result is still 0.',
            pointers: [{ at: 0, label: 'index', tone: 'orange' }],
            marks: [{ from: 0, tone: 'orange', style: 'ring' }],
            strip: { label: 'stack', items: ['A'] },
            board: [
              { label: 'A result', value: '0', tone: 'pink' },
              { label: 'A sign', value: '−1', tone: 'orange' },
            ],
          },
          {
            hint: 'index 1, “(”: A waits, holding 0 and −1. Helper B starts fresh.',
            pointers: [{ at: 1, label: 'index', tone: 'orange' }],
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['A', 'B'] },
            board: [
              { label: 'A waits', value: '0 − (…)', tone: 'pink' },
              { label: 'B result', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'Inside: 2, then +, then 3. B: result = 2 + 3 = 5.',
            pointers: [{ at: 4, label: 'index', tone: 'orange' }],
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 2, to: 4, tone: 'blue', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['A', 'B'] },
            board: [
              { label: 'A waits', value: '0 − (…)', tone: 'pink' },
              { label: 'B result', value: '5', tone: 'blue' },
            ],
          },
          {
            hint: 'index 5, “)”: B hands 5 to A. A: 0 + (−1)·5 = −5. The sum ends: A returns −5.',
            pointers: [{ at: 5, label: 'index', tone: 'orange' }],
            marks: [{ from: 0, to: 5, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'B gives', value: '5', tone: 'blue' },
              { label: 'A result', value: '0 + (−1)·5 = −5', tone: 'pink' },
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
        'When robot A reaches the end, every helper has handed its number back, and A’s result holds the whole sum: [[pink|15]].',
        'Check by hand: 1 + 5 = 6, then 3 − 6 = −3, then 12 − (−3) = 15.',
      ],
      note: 'Answer: 15, the same as the bookmark stack gives.',
      scene: {
        ...sumRow,
        headline: '12 − (3 − 6) = 15',
        frames: [
          {
            hint: 'Three robots worked on the sum: C gave 6, B gave −3, and A returns 15.',
            marks: [
              { from: 0, to: 11, tone: 'pink', style: 'bracket' },
              { from: 4, to: 10, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'C gave', value: '6', tone: 'green' },
              { label: 'B gave', value: '−3', tone: 'blue' },
              { label: 'answer', value: '15', tone: 'pink' },
            ],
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
        'parseExpression is one robot: it has its own result and sign. The ( case calls parseExpression again for the helper; the ) case is where a helper hands its result back.',
      ],
      note: 'index lives outside parseExpression, so every robot moves the same finger.',
      scene: {
        kind: 'code',
        code: "func calculate(s string) int {\n\tindex := 0\n\tvar parseExpression func() int\n\tparseExpression = func() int {\n\t\tresult, sign := 0, 1\n\t\tfor index < len(s) {\n\t\t\tcharacter := s[index]\n\t\t\tswitch {\n\t\t\tcase character == ' ':\n\t\t\t\tindex++\n\t\t\tcase character >= '0' && character <= '9':\n\t\t\t\tnumber := 0\n\t\t\t\tfor index < len(s) && s[index] >= '0' && s[index] <= '9' {\n\t\t\t\t\tnumber = number*10 + int(s[index]-'0')\n\t\t\t\t\tindex++\n\t\t\t\t}\n\t\t\t\tresult += sign * number\n\t\t\tcase character == '+':\n\t\t\t\tsign = 1\n\t\t\t\tindex++\n\t\t\tcase character == '-':\n\t\t\t\tsign = -1\n\t\t\t\tindex++\n\t\t\tcase character == '(':\n\t\t\t\tindex++\n\t\t\t\tresult += sign * parseExpression()\n\t\t\tcase character == ')':\n\t\t\t\tindex++\n\t\t\t\treturn result\n\t\t\tdefault:\n\t\t\t\tindex++\n\t\t\t}\n\t\t}\n\t\treturn result\n\t}\n\treturn parseExpression()\n}\n",
        notes: [
          {
            match: 'index := 0',
            note: 'one finger shared by every robot',
            tone: 'orange',
            role: 'setup',
            why: 'Every helper reads from the same spot, so when a bracket returns, the caller carries on just past it.',
          },
          {
            match: 'var parseExpression func() int',
            note: 'name the robot first…',
            tone: 'pink',
            role: 'setup',
            why: 'Declaring it first lets the function call itself for a bracket.',
          },
          {
            match: 'parseExpression = func() int',
            note: '…then teach it its job',
            tone: 'pink',
            role: 'setup',
            why: 'One robot works out one bracket level; brackets inside get a fresh copy of it.',
          },
          {
            match: 'result, sign := 0, 1',
            note: 'each robot’s own total and sign',
            tone: 'blue',
            role: 'setup',
            why: 'Each call keeps its own total, so the call stack does the job of the reference’s saved-total stack.',
          },
          {
            match: 'for index < len(s)',
            note: 'read until the end of the string',
            tone: 'orange',
            role: 'loop',
            why: 'A robot keeps reading until its own ) or the end of the whole sum.',
          },
          {
            match: 'character := s[index]',
            note: 'the character under the finger',
            tone: 'orange',
            role: 'lookup',
            why: 'The switch below decides what to do with it.',
          },
          {
            match: "case character == ' '",
            note: 'skip a space',
            tone: 'teal',
            role: 'branch',
            why: 'Spaces carry no meaning, so they are stepped over.',
          },
          {
            match: 'index++',
            note: 'step past it',
            tone: 'teal',
            role: 'move',
            why: 'Move the shared finger on to the next character.',
          },
          {
            match: "case character >= '0'",
            note: 'a digit: a number starts here',
            tone: 'blue',
            role: 'branch',
            why: 'Numbers can have many digits, like 12, so read them all at once.',
          },
          {
            match: 'number := 0',
            note: 'build the number from zero',
            tone: 'blue',
            role: 'setup',
            why: 'Digits are added on one by one, starting from nothing.',
          },
          {
            match: 'for index < len(s) && s[index] >=',
            note: 'while digits keep coming',
            tone: 'blue',
            role: 'loop',
            why: 'Stops at the first non-digit, so 12 is read whole before the minus.',
          },
          {
            match: 'number = number*10',
            note: 'read every digit: 1, 2 → 12',
            tone: 'blue',
            role: 'update',
            why: 'Shifting left by one place and adding the new digit turns 1 then 2 into 12.',
          },
          {
            match: 'index++',
            note: 'next digit',
            tone: 'blue',
            role: 'move',
            why: 'Move the finger along the number.',
          },
          {
            match: 'result += sign * number',
            note: 'add the number with its sign',
            tone: 'blue',
            role: 'update',
            why: 'The sign from the last + or − decides whether the number adds or subtracts.',
          },
          {
            match: "case character == '+'",
            note: 'a plus…',
            tone: 'orange',
            role: 'branch',
            why: 'A plus only sets the sign for whatever comes next.',
          },
          {
            match: 'sign = 1',
            note: '…the next thing counts positive',
            tone: 'orange',
            role: 'update',
            why: 'Nothing is added yet; the next number or bracket uses this sign.',
          },
          {
            match: 'index++',
            note: 'step past the +',
            tone: 'orange',
            role: 'move',
            why: 'Move on to what the plus applies to.',
          },
          {
            match: "case character == '-'",
            note: 'a minus…',
            tone: 'orange',
            role: 'branch',
            why: 'A minus flips the sign for the next number or bracket, as before (3-(1+5)).',
          },
          {
            match: 'sign = -1',
            note: 'a minus: the next thing counts negative',
            tone: 'orange',
            role: 'update',
            why: 'Robot A holds −1 while robot B works out the bracket.',
          },
          {
            match: 'index++',
            note: 'step past the −',
            tone: 'orange',
            role: 'move',
            why: 'Move on to what the minus applies to.',
          },
          {
            match: "case character == '('",
            note: 'an opening bracket',
            tone: 'green',
            role: 'branch',
            why: 'A bracket is a whole new sum, so it goes to a helper robot.',
          },
          {
            match: 'index++',
            note: 'step inside the bracket',
            tone: 'green',
            role: 'move',
            why: 'The helper starts reading just after the (.',
          },
          {
            match: 'result += sign * parseExpression()',
            note: '( : a helper works out the bracket',
            tone: 'green',
            role: 'recurse',
            why: 'The caller pauses with its total and sign; the helper’s answer, like 6, is added with that sign.',
          },
          {
            match: "case character == ')'",
            note: ') : this helper is done',
            tone: 'purple',
            role: 'branch',
            why: 'The closing bracket ends this robot’s sum, so it hands back its total.',
          },
          {
            match: 'index++',
            note: 'step past the )',
            tone: 'purple',
            role: 'move',
            why: 'The caller must continue after the bracket, not on it.',
          },
          {
            match: 'return result',
            note: 'hand the bracket’s total back',
            tone: 'purple',
            role: 'result',
            why: 'Robot C returns 6 to B, and B returns −3 to A.',
          },
          {
            match: 'index++',
            note: 'anything else: skip it',
            tone: 'teal',
            role: 'move',
            why: 'Unknown characters are stepped over so the loop always moves forward.',
          },
          {
            match: 'return result',
            note: 'end of string: the total',
            tone: 'pink',
            role: 'result',
            why: 'Only robot A reaches the end of the string, and its total is the answer.',
          },
          {
            match: 'return parseExpression()',
            note: 'robot A starts on the whole sum',
            tone: 'pink',
            role: 'result',
            why: 'The outermost call treats the whole string as one sum: 15.',
          },
        ],
        cost: {
          time: 'each character is read once → O(n)',
          space: 'one waiting robot per open bracket → O(d) calls',
        },
      },
    },
  ],
};

export default spec;
