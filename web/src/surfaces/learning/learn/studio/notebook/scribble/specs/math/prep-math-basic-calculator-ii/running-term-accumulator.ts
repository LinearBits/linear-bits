import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): s = "14-3*2+8/4" → 10.
 * The Go variant, run instrumented (operation = the sign BEFORE number):
 *   i=0..1 digits → number 14
 *   i=2  '-'  apply '+' 14 → total 0 + 0 = 0,   term 14     operation '-'
 *   i=4  '*'  apply '-' 3  → total 0 + 14 = 14, term −3     operation '*'
 *   i=6  '+'  apply '*' 2  → total 14,          term −6     operation '+'
 *   i=8  '/'  apply '+' 8  → total 14 − 6 = 8,  term 8      operation '/'
 *   i=10 end  apply '/' 4  → total 8,           term 2
 *   return 8 + 2 = 10
 * Side example: "14-7/2" → term −7, then −7 / 2 = −3 (toward zero) → 14 + (−3) = 11.
 */

const s = ['1', '4', '-', '3', '*', '2', '+', '8', '/', '4'];

const spec: ScribbleSpec = {
  itemId: 'prep-math-basic-calculator-ii',
  solution: {
    approachId: 'running-term-accumulator',
    label: 'Running term accumulator',
    file: 'variants/running-term-accumulator.go',
  },
  title: 'Basic Calculator II with one open term',
  kicker: 'No stack: a running total for finished terms and one term still being built',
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
        footer: 'This time the robot keeps just two numbers, no stack.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A stack of terms, or one open term?',
      tone: 'pink',
      body: [
        'Plus and minus cut the sum into terms: 14, −3*2 and +8/4. The main way pushes every term onto a stack, lets * and / change the top, and adds the stack at the end.',
        'This way keeps only [[green|total]], the finished terms added up, and [[purple|term]], the one still open. Same answer, same single read, but O(1) memory.',
      ],
      note: 'The stack can grow to one slot per number; two numbers never grow.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the terms',
        cards: [
          {
            title: 'Stack of terms',
            lines: ['push each new term', '* and / change the top', 'the main way'],
            value: 'O(n) space',
            tone: 'blue',
            icon: 'shelf',
          },
          {
            title: 'One open term',
            lines: ['total: finished terms', 'term: the one still open', '+ or − closes the term'],
            value: 'O(1) space',
            tone: 'green',
            icon: 'robot',
            wins: true,
          },
        ],
        footer: 'Here we follow the open term.',
      },
    },
    {
      id: 'only-the-top',
      label: 'Only the top changes',
      title: 'Only the newest term can still change',
      tone: 'orange',
      body: [
        'In the stack way, * and / only ever touch the **top** term. Everything under it just waits to be added at the very end.',
        'So there is no need to keep those terms apart: add them into [[green|total]] straight away, and keep only the top as [[purple|term]].',
      ],
      note: 'A finished term closes when the next + or − arrives.',
      scene: {
        kind: 'array',
        headline: 'The stack way, just before / 4',
        rows: [{ label: 'stack', values: [14, '−6', 8] }],
        frames: [
          {
            hint: 'Just before / 4 the stack holds 14, −6, 8. Only the top, 8, will be divided.',
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'bracket' },
              { from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'total', value: '14 + (−6) = 8', tone: 'green' },
              { label: 'term', value: '8', tone: 'purple' },
            ],
            say: { text: 'keep the sum underneath, not the list', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Read the sum',
      title: 'One read, two numbers',
      tone: 'green',
      body: [
        'Digits build up **number**. When an operator or the end arrives, the robot uses the **old** operation on number: + or − closes term into total and opens a new term; * or / changes the open term.',
      ],
      note: 'The loop runs one step past the end so the last number gets used too.',
      scene: {
        kind: 'array',
        headline: 'Reading 14-3*2+8/4',
        rows: [{ label: 's', values: s }],
        frames: [
          {
            hint: 'Start: operation is a pretend +, number = 0, total = 0, term = 0.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            board: [
              { label: 'op', value: '+', tone: 'orange' },
              { label: 'total', value: '0', tone: 'green' },
              { label: 'term', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: 'Digits 1 and 4: number = 1, then 1 × 10 + 4 = 14.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'number', value: '14', tone: 'blue' },
              { label: 'total', value: '0', tone: 'green' },
              { label: 'term', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: "At '-': the old op is +. Close the empty term (total stays 0), open term = 14.",
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'op', value: '+ → −', tone: 'orange' },
              { label: 'total', value: '0 + 0 = 0', tone: 'green' },
              { label: 'term', value: '14', tone: 'purple' },
            ],
          },
          {
            hint: "Read 3. At '*': the old op is −. Close 14 into total, open term = −3.",
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'op', value: '− → *', tone: 'orange' },
              { label: 'total', value: '0 + 14 = 14', tone: 'green' },
              { label: 'term', value: '−3', tone: 'purple' },
            ],
          },
          {
            hint: "Read 2. At '+': the old op is *, so the open term changes: −3 × 2 = −6.",
            pointers: [{ at: 6, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, to: 5, tone: 'purple', style: 'bracket' },
              { from: 6, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'op', value: '* → +', tone: 'orange' },
              { label: 'total', value: '14', tone: 'green' },
              { label: 'term', value: '−3 × 2 = −6', tone: 'purple' },
            ],
          },
          {
            hint: "Read 8. At '/': the old op is +. Close −6 into total, open term = 8.",
            pointers: [{ at: 8, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 5, tone: 'green', style: 'done' },
              { from: 7, tone: 'blue', style: 'fill' },
              { from: 8, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'op', value: '+ → /', tone: 'orange' },
              { label: 'total', value: '14 + (−6) = 8', tone: 'green' },
              { label: 'term', value: '8', tone: 'purple' },
            ],
          },
          {
            hint: 'Read 4, then i runs past the end: the old op is /, so term = 8 / 4 = 2.',
            pointers: [{ at: 10, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 5, tone: 'green', style: 'done' },
              { from: 6, to: 9, tone: 'purple', style: 'bracket' },
            ],
            board: [
              { label: 'op', value: '/', tone: 'orange' },
              { label: 'total', value: '8', tone: 'green' },
              { label: 'term', value: '8 / 4 = 2', tone: 'purple' },
            ],
            say: { text: 'the last term is still open: add it', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'toward-zero',
      label: 'Negative terms',
      title: 'A negative term meets /',
      tone: 'purple',
      body: [
        'The open term carries its sign, so / can meet a **negative** term. In 14-7/2 the term is −7 when / 2 arrives.',
        'Go’s whole-number / drops the fraction [[green|toward zero]]: −7 / 2 = −3, just as the problem asks. Rounding down would give −4 and a wrong answer.',
      ],
      note: 'Python’s // rounds down, so the Python version of this method needs a small helper.',
      scene: {
        kind: 'cards',
        headline: 'What is −7 / 2 here?',
        cards: [
          {
            title: 'Round down',
            lines: ['−3.5 rounds down to −4', '14 + (−4) = 10', 'wrong for this problem'],
            value: '10 ✗',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Toward zero',
            lines: ['−3.5 drops to −3', '14 + (−3) = 11', 'what Go’s / does'],
            value: '11 ✓',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Run on "14-7/2", the code returns 11.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Add the open term to the total',
      tone: 'pink',
      body: [
        'After the read, total holds the finished terms 14 and −6, which make 8. The last term, 8/4 = 2, is still open.',
        'The code returns total + term = 8 + 2 = [[pink|10]].',
      ],
      note: 'Answer: 10. The same as the stack way, without the stack.',
      scene: {
        kind: 'array',
        headline: 'total 8 + term 2 = 10',
        rows: [{ label: 's', values: s }],
        frames: [
          {
            hint: '14 and −3*2 sit in total (8). 8/4 is the open term (2). 8 + 2 = 10.',
            marks: [
              { from: 0, to: 5, tone: 'green', style: 'fill' },
              { from: 6, to: 9, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'total', value: '8', tone: 'green' },
              { label: 'term', value: '2', tone: 'purple' },
              { label: 'answer', value: '10', tone: 'pink' },
            ],
            say: { text: '8 + 2 = 10 ✓', tone: 'green' },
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
        'number builds the current number and operation remembers the sign before it. The switch runs only when a number is finished: + and − close the term, * and / change it.',
      ],
      note: "Go's / on ints already drops the fraction toward zero, as the problem wants.",
      scene: {
        kind: 'code',
        code: "func calculate(s string) int {\n\ttotal := 0\n\tterm := 0\n\tnumber := 0\n\toperation := byte('+')\n\tfor index := 0; index <= len(s); index++ {\n\t\tif index < len(s) && s[index] == ' ' {\n\t\t\tcontinue\n\t\t}\n\t\tif index < len(s) && s[index] >= '0' && s[index] <= '9' {\n\t\t\tnumber = number*10 + int(s[index]-'0')\n\t\t\tcontinue\n\t\t}\n\t\tswitch operation {\n\t\tcase '+':\n\t\t\ttotal += term\n\t\t\tterm = number\n\t\tcase '-':\n\t\t\ttotal += term\n\t\t\tterm = -number\n\t\tcase '*':\n\t\t\tterm *= number\n\t\tcase '/':\n\t\t\tterm /= number\n\t\t}\n\t\tnumber = 0\n\t\tif index < len(s) {\n\t\t\toperation = s[index]\n\t\t}\n\t}\n\treturn total + term\n}\n",
        notes: [
          {
            match: 'total := 0',
            note: 'finished terms, added up',
            tone: 'green',
            role: 'setup',
            why: 'Once a + or − arrives, the term before it can never change again, so it is folded into one number.',
          },
          {
            match: 'term := 0',
            note: 'the one term still open',
            tone: 'purple',
            role: 'setup',
            why: 'Only the newest term can still meet * or /, so one variable replaces the whole stack of terms.',
          },
          {
            match: 'number := 0',
            note: 'digits read so far',
            tone: 'blue',
            role: 'setup',
            why: 'A number can be several digits long, like 14, so it is built up before it is used.',
          },
          {
            match: "operation := byte('+')",
            note: 'the pretend + before the first number',
            tone: 'orange',
            role: 'setup',
            why: 'Treating "14" as "+14" lets the first number go through the same switch as every other one.',
          },
          {
            match: 'for index := 0; index <= len(s); index++',
            note: 'one step past the end: use the last number',
            tone: 'blue',
            role: 'loop',
            why: 'A number is only applied when a sign follows it; the extra step acts like a sign after the final 4.',
          },
          {
            match: "if index < len(s) && s[index] == ' '",
            note: 'skip spaces',
            tone: 'teal',
            role: 'guard',
            why: 'Spaces carry no meaning, so they must not close a number or count as a sign.',
          },
          {
            match: 'continue',
            note: 'nothing to do for a space',
            tone: 'teal',
            role: 'guard',
            why: 'Jumps straight to the next character.',
          },
          {
            match: "if index < len(s) && s[index] >= '0' && s[index] <= '9'",
            note: 'a digit: keep building the number',
            tone: 'blue',
            role: 'branch',
            why: 'Digits only grow the number; nothing is applied until a sign shows the number is complete.',
          },
          {
            match: "number = number*10 + int(s[index]-'0')",
            note: '1 then 4 → 14',
            tone: 'blue',
            role: 'update',
            why: 'Shifting left by one place and adding the new digit turns "1", "4" into fourteen.',
          },
          {
            match: 'continue',
            note: 'wait for the rest of the number',
            tone: 'blue',
            role: 'guard',
            why: 'The number is not finished, so the sign code below must not run yet.',
          },
          {
            match: 'switch operation',
            note: 'apply the sign BEFORE this number',
            tone: 'orange',
            role: 'branch',
            why: 'The sign that came before the number decides what to do with it, not the one just read.',
          },
          {
            match: "case '+':",
            note: '+: start a fresh term',
            tone: 'green',
            role: 'branch',
            why: 'A plus means the open term is finished and a new positive one begins.',
          },
          {
            match: 'total += term',
            note: '+ closes the old term: 0, then −6',
            tone: 'green',
            role: 'update',
            why: 'No * or / can reach the old term any more, so it is safe to add it to the total now.',
          },
          {
            match: 'term = number',
            note: 'open +14, then +8',
            tone: 'green',
            role: 'update',
            why: 'The new number becomes the open term, still waiting in case a * or / follows.',
          },
          {
            match: "case '-':",
            note: '−: start a fresh, negative term',
            tone: 'green',
            role: 'branch',
            why: 'Minus also closes the open term; the new term is stored negative so all terms just add up.',
          },
          {
            match: 'total += term',
            note: '− closes the old term: 14',
            tone: 'green',
            role: 'update',
            why: 'The finished 14 can never change again, so it moves into the total.',
          },
          {
            match: 'term = -number',
            note: 'open −3',
            tone: 'green',
            role: 'update',
            why: 'Keeping the sign inside the term means the final answer is one plain sum.',
          },
          {
            match: "case '*':",
            note: '*: grow the open term',
            tone: 'purple',
            role: 'branch',
            why: 'Times binds tighter than + and −, so it changes only the newest term.',
          },
          {
            match: 'term *= number',
            note: 'term −3 × 2 = −6',
            tone: 'purple',
            role: 'update',
            why: 'The open term is the only one * can reach, which is why only one term needs to stay open.',
          },
          {
            match: "case '/':",
            note: '/: shrink the open term',
            tone: 'purple',
            role: 'branch',
            why: 'Divide also binds tighter, so like * it works only on the open term.',
          },
          {
            match: 'term /= number',
            note: 'term 8 / 4 = 2, toward zero',
            tone: 'purple',
            role: 'update',
            why: 'Go’s / rounds toward zero, so −7 / 2 = −3, exactly what the problem asks for.',
          },
          {
            match: 'number = 0',
            note: 'start the next number fresh',
            tone: 'blue',
            role: 'update',
            why: 'The number has been used, so the next digits must build a new one from zero.',
          },
          {
            match: 'if index < len(s)',
            note: 'a real sign, not the step past the end',
            tone: 'orange',
            role: 'guard',
            why: 'The extra final step has no character to read, so it must not touch s.',
          },
          {
            match: 'operation = s[index]',
            note: 'remember the new sign',
            tone: 'orange',
            role: 'update',
            why: 'This sign will decide what happens to the next number once it is complete.',
          },
          {
            match: 'return total + term',
            note: '8 + 2 = 10',
            tone: 'pink',
            role: 'result',
            why: 'The last term never met a closing + or −, so it is added here: total 8 plus open term 2.',
          },
        ],
        cost: {
          time: 'each character read once → O(n)',
          space: 'just total, term and number → O(1)',
        },
      },
    },
  ],
};

export default spec;
