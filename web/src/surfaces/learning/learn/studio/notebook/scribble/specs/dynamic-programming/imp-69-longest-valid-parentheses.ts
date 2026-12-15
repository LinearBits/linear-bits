import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: s = "())(())()" → 6 (the piece "(())()" at positions 3..8). */

const text = ['(', ')', ')', '(', '(', ')', ')', '(', ')'];

const keyboard: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [{ label: 'text', values: text }],
};

const spec: ScribbleSpec = {
  itemId: 'imp-69-longest-valid-parentheses',
  title: 'How Longest Valid Parentheses works',
  kicker: 'A cat walks across the keyboard and types nine brackets',
  steps: [
    {
      id: 'story',
      label: 'The cat’s brackets',
      title: 'The cat typed some brackets',
      tone: 'teal',
      body: [
        'Your cat strolled across the keyboard and typed [[teal|())(())()]]. Some of it is neat, some of it is a mess.',
        'Find the **longest unbroken piece** where every bracket has a partner. How many characters long is it?',
      ],
      note: 'The piece must be one stretch next to each other — no skipping characters.',
      scene: {
        kind: 'story',
        headline: 'Longest balanced piece of ())(())()?',
        props: [
          { icon: 'letters', label: 'Cat-typed text', sub: '())(())()', tone: 'teal' },
          { icon: 'magnifier', label: 'Balanced piece', sub: 'every ( closed', tone: 'orange' },
          { icon: 'trophy', label: 'Longest one', sub: 'how long?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'find', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'If nothing is balanced, the answer is 0.',
      },
    },
    {
      id: 'rules',
      label: 'What is balanced?',
      title: 'What counts as balanced?',
      tone: 'blue',
      body: [
        'Balanced means every [[blue|(]] is closed by a [[green|)]] that comes **after** it, and every ) closes an ( from before it.',
        'So () and (()) and ()() are balanced. But ()) has a spare ), and )( has them the wrong way round.',
      ],
      note: 'A ) with nothing open before it can never be inside a balanced piece.',
      scene: {
        kind: 'cards',
        headline: 'Balanced and not',
        cards: [
          {
            title: 'Balanced',
            lines: ['()   (())   ()()', 'each ( gets a )'],
            value: '✓',
            tone: 'green',
            wins: true,
          },
          {
            title: 'Spare )',
            lines: ['())', 'the last ) has', 'nothing to close'],
            value: '✗',
            tone: 'red',
          },
          {
            title: 'Wrong order',
            lines: [')(', 'the ) is before', 'its ('],
            value: '✗',
            tone: 'red',
          },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Check every piece?',
      title: 'Checking every piece is slow',
      tone: 'pink',
      body: [
        'The obvious way: cut out every possible piece and check if it is balanced. Nine characters already have 45 pieces.',
        'A text of 100,000 characters has about [[pink|5 billion]] pieces — and each one needs checking too.',
      ],
      note: 'We want one walk from left to right.',
      scene: {
        kind: 'growth',
        headline: 'Pieces to check',
        rows: [
          { left: '9 characters', right: '45 pieces' },
          { left: '1,000 chars', right: '500,500 pieces' },
          { left: '100,000 chars', right: '5 billion pieces' },
        ],
        mood: 'worried',
      },
    },
    {
      id: 'stack-wall',
      label: 'A stack with a wall',
      title: 'A stack of open brackets, and a wall',
      tone: 'orange',
      body: [
        'Walk left to right with a [[purple|stack]] — a pile of positions where the newest is on top. Each ( puts its position on the pile. Each ) takes the top one off: its partner.',
        'At the bottom sits a [[red|wall]]: the spot just before the current balanced stretch. After a pop, length = i − top.',
      ],
      note: 'Start with a wall at −1, just before the first character.',
      scene: {
        ...keyboard,
        headline: 'At i = 6: pop the partner, measure to the wall',
        frames: [
          {
            hint: 'The ) at 6 pops its partner, the ( at 3. Now the top is the wall at 2: 6 − 2 = 4.',
            pointers: [
              { at: 6, label: 'i', tone: 'orange' },
              { at: 2, label: 'wall', tone: 'red' },
            ],
            marks: [
              { from: 3, to: 6, tone: 'green', style: 'bracket' },
              { from: 3, tone: 'blue', style: 'ring' },
              { from: 6, tone: 'blue', style: 'ring' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            hops: [{ from: 6, to: 3, tone: 'blue', label: 'partner' }],
            strip: { label: 'stack', items: ['2'] },
            board: [{ label: 'length', value: '6 − 2 = 4', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk with the stack',
      title: 'Walk the text with the stack',
      tone: 'green',
      body: [
        '( → push its position. ) → pop. If the stack is now **empty**, that ) had no partner: push it as the new [[red|wall]]. Otherwise measure [[green|i − top]] and keep the best.',
      ],
      note: 'The stack’s bottom is always a wall; everything above it is a ( still waiting.',
      scene: {
        ...keyboard,
        headline: 'Push on (, pop on ), measure to the top',
        frames: [
          {
            hint: 'Start: the stack holds just the wall −1, before the first character.',
            pointers: [{ at: -1, label: 'wall', tone: 'red' }],
            strip: { label: 'stack', items: ['−1'] },
            board: [{ label: 'best', value: '0', tone: 'pink' }],
          },
          {
            hint: 'i = 0, “(”: push 0. It waits for a partner.',
            pointers: [
              { at: 0, label: 'i·top', tone: 'orange' },
              { at: -1, label: 'wall', tone: 'red' },
            ],
            marks: [{ from: 0, tone: 'blue', style: 'fill' }],
            strip: { label: 'stack', items: ['−1', '0'] },
            board: [{ label: 'best', value: '0', tone: 'pink' }],
          },
          {
            hint: 'i = 1, “)”: pop 0, its partner. Top is the wall −1: 1 − (−1) = 2.',
            pointers: [
              { at: 1, label: 'i', tone: 'orange' },
              { at: -1, label: 'wall', tone: 'red' },
            ],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'bracket' }],
            hops: [{ from: 1, to: 0, tone: 'blue', label: 'partner' }],
            strip: { label: 'stack', items: ['−1'] },
            board: [
              { label: 'length', value: '1 − (−1) = 2', tone: 'green' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 2, “)”: pop the wall — the stack is empty! No partner. 2 is the new wall.',
            pointers: [{ at: 2, label: 'i·wall', tone: 'red' }],
            marks: [{ from: 2, tone: 'red', style: 'cross' }],
            strip: { label: 'stack', items: ['2'] },
            board: [{ label: 'best', value: '2', tone: 'pink' }],
          },
          {
            hint: 'i = 3, “(”: push 3.',
            pointers: [
              { at: 3, label: 'i·top', tone: 'orange' },
              { at: 2, label: 'wall', tone: 'red' },
            ],
            marks: [{ from: 3, tone: 'blue', style: 'fill' }],
            strip: { label: 'stack', items: ['2', '3'] },
            board: [{ label: 'best', value: '2', tone: 'pink' }],
          },
          {
            hint: 'i = 4, “(”: push 4. Two brackets are waiting now.',
            pointers: [
              { at: 4, label: 'i·top', tone: 'orange' },
              { at: 2, label: 'wall', tone: 'red' },
            ],
            marks: [{ from: 3, to: 4, tone: 'blue', style: 'fill' }],
            strip: { label: 'stack', items: ['2', '3', '4'] },
            board: [{ label: 'best', value: '2', tone: 'pink' }],
          },
          {
            hint: 'i = 5, “)”: pop 4. Top is 3: 5 − 3 = 2. Not better than 2.',
            pointers: [
              { at: 5, label: 'i', tone: 'orange' },
              { at: 3, label: 'top', tone: 'purple' },
              { at: 2, label: 'wall', tone: 'red' },
            ],
            marks: [
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 4, to: 5, tone: 'green', style: 'bracket' },
            ],
            hops: [{ from: 5, to: 4, tone: 'blue', label: 'partner' }],
            strip: { label: 'stack', items: ['2', '3'] },
            board: [
              { label: 'length', value: '5 − 3 = 2', tone: 'green' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 6, “)”: pop 3. Top is the wall 2: 6 − 2 = 4. New best!',
            pointers: [
              { at: 6, label: 'i', tone: 'orange' },
              { at: 2, label: 'wall', tone: 'red' },
            ],
            marks: [{ from: 3, to: 6, tone: 'green', style: 'bracket' }],
            hops: [{ from: 6, to: 3, tone: 'blue', label: 'partner' }],
            strip: { label: 'stack', items: ['2'] },
            board: [
              { label: 'length', value: '6 − 2 = 4', tone: 'green' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 7, “(”: push 7.',
            pointers: [
              { at: 7, label: 'i·top', tone: 'orange' },
              { at: 2, label: 'wall', tone: 'red' },
            ],
            marks: [{ from: 7, tone: 'blue', style: 'fill' }],
            strip: { label: 'stack', items: ['2', '7'] },
            board: [{ label: 'best', value: '4', tone: 'pink' }],
          },
          {
            hint: 'i = 8, “)”: pop 7. Top is the wall 2: 8 − 2 = 6. The two parts join up!',
            pointers: [
              { at: 8, label: 'i', tone: 'orange' },
              { at: 2, label: 'wall', tone: 'red' },
            ],
            marks: [
              { from: 3, to: 8, tone: 'pink', style: 'bracket' },
              { from: 3, to: 8, tone: 'pink', style: 'fill' },
            ],
            hops: [{ from: 8, to: 7, tone: 'blue', label: 'partner' }],
            strip: { label: 'stack', items: ['2'] },
            board: [
              { label: 'length', value: '8 − 2 = 6', tone: 'green' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
            say: { text: 'Everything after the wall is balanced: 6 long', tone: 'pink' },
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
        'The best length is [[pink|6]]: the piece (())() from position 3 to 8.',
        'The spare ) at position 2 was a wall that split the text. Measuring from the wall is what let (()) and () join into one piece.',
      ],
      note: 'Answer: 6.',
      scene: {
        ...keyboard,
        headline: 'The longest balanced piece',
        frames: [
          {
            hint: '(())() — positions 3 to 8, six characters.',
            marks: [
              { from: 3, to: 8, tone: 'pink', style: 'fill' },
              { from: 3, to: 8, tone: 'pink', style: 'ring' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '6', tone: 'pink' }],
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
        'The stack is a slice of positions that starts with the −1 wall. One walk, one push or pop per character.',
      ],
      note: 'Each position is pushed once and popped at most once.',
      scene: {
        kind: 'code',
        code: "func longestValidParentheses(s string) int {\n\tstack := []int{-1}\n\tres := 0\n\tfor i := 0; i < len(s); i++ {\n\t\tif s[i] == '(' {\n\t\t\tstack = append(stack, i)\n\t\t} else {\n\t\t\tstack = stack[:len(stack)-1]\n\t\t\tif len(stack) == 0 {\n\t\t\t\tstack = append(stack, i)\n\t\t\t} else {\n\t\t\t\tl := i - stack[len(stack)-1]\n\t\t\t\tif l > res {\n\t\t\t\t\tres = l\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn res\n}\n",
        notes: [
          {
            match: 'stack := []int{-1}',
            note: 'the wall at −1, before the start',
            tone: 'red',
            role: 'setup',
            why: 'A balanced piece is measured from the wall, so even a piece starting at 0 needs one just before it.',
          },
          {
            match: 'res := 0',
            note: 'best length so far',
            tone: 'pink',
            role: 'setup',
            why: 'No balanced piece found yet means a length of 0.',
          },
          {
            match: 'for i := 0; i < len(s); i++ {',
            note: 'walk the brackets left to right',
            tone: 'blue',
            role: 'loop',
            why: 'A ) can only close an ( from before it, so one left-to-right walk is enough.',
          },
          {
            match: "if s[i] == '('",
            note: 'an opening bracket?',
            tone: 'blue',
            role: 'branch',
            why: 'Opening brackets wait on the pile for their partner to arrive.',
          },
          {
            match: 'stack = append(stack, i)',
            note: '“(”: push its position',
            tone: 'blue',
            role: 'push',
            why: 'Saving the position, not the bracket, lets us measure lengths later.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: '“)”: pop the top — its partner',
            tone: 'blue',
            role: 'pop',
            why: 'The newest open bracket is the one this ) closes.',
          },
          {
            match: 'if len(stack) == 0',
            note: 'popped the wall: no partner here',
            tone: 'red',
            role: 'guard',
            why: 'An empty pile means this ) had nobody to close — like the spare ) at position 2.',
          },
          {
            match: 'stack = append(stack, i)',
            note: 'this ) becomes the new wall',
            tone: 'red',
            role: 'push',
            why: 'No balanced piece can cross a spare ), so it is the new start line.',
          },
          {
            match: 'l := i - stack',
            note: 'length = i − top',
            tone: 'green',
            role: 'setup',
            why: 'The top of the pile sits just before the current balanced stretch, so i − top is its length.',
          },
          {
            match: 'if l > res',
            note: 'keep the best length',
            tone: 'pink',
            role: 'compare',
            why: 'Measuring from the wall joined (()) and () into one piece of 6.',
          },
          {
            match: 'res = l',
            note: 'a new longest piece',
            tone: 'pink',
            role: 'update',
            why: 'At position 8, the length 8 − 2 = [[pink|6]] beats everything before it.',
          },
          {
            match: 'return res',
            note: 'the longest balanced piece',
            tone: 'pink',
            role: 'result',
            why: 'For ())(())() that is [[pink|6]]: the piece (())() from 3 to 8.',
          },
        ],
        cost: {
          time: 'one walk, a push or pop per character → O(n)',
          space: 'the stack can hold up to n positions → O(n)',
        },
      },
    },
  ],
};

export default spec;
