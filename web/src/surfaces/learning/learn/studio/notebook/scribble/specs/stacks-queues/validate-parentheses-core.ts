import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "([]{})" → true; counter-example s = "([)]" → false.
 *
 * Instrumented trace of the catalog solution:
 *   "([]{})": 0 ( push [(] · 1 [ push [(, [] · 2 ] pop [(] · 3 { push [(, {] ·
 *             4 } pop [(] · 5 ) pop [] · end: stack empty → true
 *   "([)]":   0 ( push [(] · 1 [ push [(, [] · 2 ) needs ( but top is [ → false
 *   "(()" ends with [(] left → false; "())" meets ) with an empty stack → false.
 */

const good = ['(', '[', ']', '{', '}', ')'];
const bad = ['(', '[', ')', ']'];

const goodRow: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [{ label: 's', values: good }],
};

const spec: ScribbleSpec = {
  itemId: 'validate-parentheses-core',
  title: 'How Validate Parentheses works',
  kicker: 'Boxes inside boxes: you may only close the one you opened last',
  steps: [
    {
      id: 'story',
      label: 'Boxes in boxes',
      title: 'Every box must be closed in order',
      tone: 'teal',
      body: [
        'Think of each opening bracket as opening a box: ( is a round box, [ a square box, { a curly box. A closing bracket shuts a box.',
        'The rule: you may only shut the box you opened **most recently**, and it must be the same kind. At the end, every box must be shut. Is **([]{})** neat?',
      ],
      note: 'The answer is just true or false.',
      scene: {
        kind: 'story',
        headline: 'Is ([]{}) closed in the right order?',
        props: [
          { icon: 'gift', label: 'Brackets', sub: '( [ ] { } )', tone: 'teal' },
          { icon: 'box', label: 'Open boxes', sub: 'newest on top', tone: 'purple' },
          { icon: 'trophy', label: 'All closed?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'open', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'shut', tone: 'faint', dashed: true },
        ],
        footer: 'Shut the newest box first, and only with its own kind.',
      },
    },
    {
      id: 'counting',
      label: 'Counting fails',
      title: 'Counting brackets is not enough',
      tone: 'pink',
      body: [
        'The obvious idea: count the openers and the closers. If they match, it must be fine… right?',
        'Not quite. **([)]** has two openers and two closers, but the ) tries to shut the round box while the square box is still open on top of it.',
      ],
      note: 'Order matters, so we need to remember which box is newest.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to check ([)]',
        cards: [
          {
            title: 'Just count',
            lines: ['([)] has 2 openers', 'and 2 closers', 'counts say: fine!'],
            value: 'wrong',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Stack of openers',
            lines: ['newest opener on top', 'a closer must match it', ') meets [ → stop'],
            value: 'right',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Match the top',
      title: 'A closer must match the top',
      tone: 'orange',
      body: [
        'Keep the open boxes in a [[purple|stack]]: a pile where the newest one sits on top. An opener goes on the pile.',
        'A closer looks only at the **top** of the pile. Same kind? They are partners: take the top off. Different kind, or an empty pile? The string is broken.',
      ],
      note: 'The top of the stack is always the innermost box still open.',
      scene: {
        ...goodRow,
        headline: 'At i = 2: the ] meets the [ on top',
        frames: [
          {
            hint: 'The pile holds ( and [. The ] at 2 needs a [ — and [ is right on top.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, to: 1, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['(', '['] },
            board: [
              { label: 'needs', value: '[', tone: 'orange' },
              { label: 'top', value: '[', tone: 'purple' },
            ],
          },
          {
            hint: 'Partners! The [ comes off the pile. Now ( is on top again.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'green', style: 'done' },
            ],
            hops: [{ from: 2, to: 1, tone: 'green', label: 'partner' }],
            strip: { label: 'stack', items: ['('] },
            board: [{ label: 'match', value: '[ ]', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk ([]{})',
      title: 'Walk the brackets with a stack',
      tone: 'green',
      body: [
        'Opener → push it. Closer → it must match the top; if it does, pop the top.',
        'Purple = still open on the pile. Green = shut with its partner.',
      ],
      note: 'Each bracket is looked at once.',
      scene: {
        ...goodRow,
        headline: 'Push openers, pop on a matching closer',
        frames: [
          {
            hint: 'Start: the pile is empty. Read the brackets left to right.',
            strip: { label: 'stack', items: [] },
            board: [{ label: 'shut', value: '0 pairs', tone: 'green' }],
          },
          {
            hint: 'i = 0, “(”: an opener. Push it.',
            pointers: [{ at: 0, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['('] },
            board: [{ label: 'shut', value: '0 pairs', tone: 'green' }],
          },
          {
            hint: 'i = 1, “[”: another opener. Push it on top.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 1, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['(', '['] },
            board: [{ label: 'shut', value: '0 pairs', tone: 'green' }],
          },
          {
            hint: 'i = 2, “]”: needs [, the top is [. Match — pop it.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'green', style: 'done' },
            ],
            hops: [{ from: 2, to: 1, tone: 'green', label: 'partner' }],
            strip: { label: 'stack', items: ['('] },
            board: [
              { label: 'needs', value: '[', tone: 'orange' },
              { label: 'shut', value: '1 pair', tone: 'green' },
            ],
          },
          {
            hint: 'i = 3, “{”: an opener. Push it on top of the (.',
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['(', '{'] },
            board: [{ label: 'shut', value: '1 pair', tone: 'green' }],
          },
          {
            hint: 'i = 4, “}”: needs {, the top is {. Match — pop it.',
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 1, to: 4, tone: 'green', style: 'done' },
            ],
            hops: [{ from: 4, to: 3, tone: 'green', label: 'partner' }],
            strip: { label: 'stack', items: ['('] },
            board: [
              { label: 'needs', value: '{', tone: 'orange' },
              { label: 'shut', value: '2 pairs', tone: 'green' },
            ],
          },
          {
            hint: 'i = 5, “)”: needs (, the top is (. Match — pop it. The pile is empty.',
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 5, tone: 'green', style: 'done' }],
            hops: [{ from: 5, to: 0, tone: 'green', label: 'partner' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'needs', value: '(', tone: 'orange' },
              { label: 'shut', value: '3 pairs', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Empty pile at the end: valid',
      tone: 'pink',
      body: [
        'Every closer found its partner on top, and when the walk ends the pile is [[green|empty]] — no box was left open.',
        'So "([]{})" is valid: the answer is [[pink|true]].',
      ],
      note: 'Answer: true.',
      scene: {
        ...goodRow,
        headline: 'Three pairs, nothing left open',
        frames: [
          {
            hint: 'The pile is empty after the last bracket, so the function returns true.',
            marks: [{ from: 0, to: 5, tone: 'green', style: 'done' }],
            hops: [
              { from: 2, to: 1, tone: 'green' },
              { from: 4, to: 3, tone: 'green' },
              { from: 5, to: 0, tone: 'green' },
            ],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'answer', value: 'true', tone: 'pink' }],
            say: { text: 'len(stack) == 0 → true ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'fail-ways',
      label: 'Three ways to fail',
      title: 'Three ways a string breaks',
      tone: 'red',
      body: [
        'A closer can meet the [[red|wrong kind]] on top, or find the pile [[orange|empty]] with nothing to shut. Or the walk ends with a box [[purple|still open]].',
        'Any of the three means the answer is false.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Each of these returns false',
        cards: [
          {
            title: 'Wrong partner',
            lines: ['([)]', ') meets a [', 'on top'],
            value: 'false',
            tone: 'red',
          },
          {
            title: 'Nothing open',
            lines: ['())', 'the last ) finds', 'an empty pile'],
            value: 'false',
            tone: 'orange',
          },
          {
            title: 'Left open',
            lines: ['(()', 'one ( is still', 'waiting at end'],
            value: 'false',
            tone: 'purple',
          },
        ],
      },
    },
    {
      id: 'fail-walk',
      label: 'Walk ([)]',
      title: 'Watch ([)] break',
      tone: 'purple',
      body: [
        'Same walk, new string. The first two brackets are openers, so both go on the pile.',
        'Then the ) arrives. It needs a (, but the top of the pile is [ — the square box is still open inside. The code returns [[red|false]] right there.',
      ],
      note: 'It stops at the first problem; the last ] is never read.',
      scene: {
        kind: 'array',
        headline: 'The ) finds a [ on top',
        rows: [{ label: 's', values: bad }],
        frames: [
          {
            hint: 'Start: the pile is empty.',
            strip: { label: 'stack', items: [] },
          },
          {
            hint: 'i = 0, “(”: push it.',
            pointers: [{ at: 0, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['('] },
          },
          {
            hint: 'i = 1, “[”: push it on top.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 1, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['(', '['] },
          },
          {
            hint: 'i = 2, “)”: needs (, but the top is [. Wrong partner — return false.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 1, tone: 'red', style: 'ring' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'stack', items: ['(', '['] },
            board: [
              { label: 'needs', value: '(', tone: 'orange' },
              { label: 'top', value: '[', tone: 'red' },
            ],
            say: { text: 'return false', tone: 'red' },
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
        'pairs tells each closer which opener it needs. stack is the pile of open boxes. The two early returns are the “wrong partner” and “nothing open” cases; the last line catches “left open”.',
      ],
      note: 'Any other character is simply skipped.',
      scene: {
        kind: 'code',
        code: "func validateParentheses(str string) bool {\n\tpairs := map[rune]rune{')': '(', ']': '[', '}': '{'}\n\tvar stack []rune\n\tfor _, c := range str {\n\t\tif c == '(' || c == '[' || c == '{' {\n\t\t\tstack = append(stack, c)\n\t\t} else if open, ok := pairs[c]; ok {\n\t\t\tif len(stack) == 0 || stack[len(stack)-1] != open {\n\t\t\t\treturn false\n\t\t\t}\n\t\t\tstack = stack[:len(stack)-1]\n\t\t}\n\t}\n\treturn len(stack) == 0\n}\n",
        notes: [
          {
            match: "pairs := map[rune]rune{')': '('",
            note: 'each closer knows its opener',
            tone: 'blue',
            role: 'setup',
            why: 'One lookup tells a closer which kind of box it may shut.',
          },
          {
            match: 'var stack []rune',
            note: 'the pile of open boxes',
            tone: 'purple',
            role: 'setup',
            why: 'Only the most recently opened box may be shut — that is always the top.',
          },
          {
            match: 'for _, c := range str',
            note: 'walk the brackets left to right',
            tone: 'teal',
            role: 'loop',
            why: 'Each bracket is looked at once.',
          },
          {
            match: "if c == '(' || c == '[' || c == '{'",
            note: 'an opener?',
            tone: 'purple',
            role: 'branch',
            why: 'Openers never break anything by themselves; they just wait.',
          },
          {
            match: 'stack = append(stack, c)',
            note: 'an opener goes on the pile',
            tone: 'purple',
            role: 'push',
            why: '( then [ pile up.',
          },
          {
            match: '} else if open, ok := pairs[c]; ok',
            note: 'a closer: which opener does it need?',
            tone: 'orange',
            role: 'lookup',
            why: '] needs [, } needs {, ) needs (.',
          },
          {
            match: 'if len(stack) == 0 || stack[len(stack)-1] != open',
            note: 'empty pile or wrong top → false',
            tone: 'red',
            role: 'guard',
            why: 'In ([)] the ) needs ( but finds [ on top — the square box is still open.',
          },
          {
            match: 'return false',
            note: 'broken: stop right here',
            tone: 'red',
            role: 'result',
            why: 'One bad closer is enough; no need to read further.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'partners: pop the top',
            tone: 'green',
            role: 'pop',
            why: 'The box is shut, so the one below is now the newest open box.',
          },
          {
            match: 'return len(stack) == 0',
            note: 'anything left open? then false',
            tone: 'pink',
            role: 'result',
            why: 'An empty pile means every box was shut — "([]{})" is true, "(()" is not.',
          },
        ],
        cost: {
          time: 'each bracket is read once → O(n)',
          space: 'the pile can hold every opener → O(n)',
        },
      },
    },
  ],
};

export default spec;
