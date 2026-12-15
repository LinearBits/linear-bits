import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "())(()" → 2, the main explainer's shelf.
 * Matched pairs cancel: spots 0–1 and 4–5. Left over: ) at 2 and ( at 3.
 * Trace of the unmatched stack (Go, instrumented), after each piece:
 *   0 '(' push → stack "("     1 ')' pop → ""        2 ')' stack empty → additions 1
 *   3 '(' push → "("           4 '(' push → "(("     5 ')' pop → "("
 *   return additions + len(stack) = 1 + 1 = 2. One fix: "()()(())".
 */

const row = ['(', ')', ')', '(', '(', ')'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-minimum-add-to-make-parentheses-valid',
  solution: {
    approachId: 'unmatched-parenthesis-stack',
    label: 'Unmatched-parenthesis stack',
    file: 'variants/unmatched-parenthesis-stack.go',
  },
  title: 'Brackets to Add with an unmatched stack',
  kicker: 'Cancel every jar-and-lid pair, then count the pieces left over',
  steps: [
    {
      id: 'story',
      label: 'Jars and lids',
      title: 'Every jar needs a lid',
      tone: 'teal',
      body: [
        'On a shelf, **(** is an open jar and **)** is a lid. A lid can only close a jar that stands to its **left** and is still open.',
        'The shelf reads **( ) ) ( ( )**. What is the [[pink|fewest]] new jars and lids you must squeeze in so that every jar gets a lid and every lid gets a jar?',
      ],
      note: 'That is exactly what a valid bracket string is: every ( is closed by a ) after it.',
      scene: {
        kind: 'story',
        headline: 'Fewest jars and lids to add?',
        props: [
          { icon: 'bottle', label: 'Open jar', sub: 'written (', tone: 'blue' },
          { icon: 'box', label: 'Lid', sub: 'written )', tone: 'orange' },
          { icon: 'shelf', label: 'The shelf', sub: '( ) ) ( ( )', tone: 'green', badge: '6' },
        ],
        arrows: [{ from: 1, to: 0, label: 'closes', tone: 'faint', dashed: true }],
        footer: 'This time: cancel the pairs and count the leftovers.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two counters, or the unmatched jars?',
      tone: 'pink',
      body: [
        'The main way keeps two counters: **open**, the jars still waiting, and **close**, the lonely lids.',
        'This way keeps the [[blue|unmatched jars]] themselves on a stack. A lid that can [[green|cancel]] the top jar pops it; a lid with nothing to cancel is counted at once. Whatever is never cancelled is the answer.',
      ],
      note: 'Same single walk, O(n). The stack can grow to n jars, so it takes O(n) room instead of two numbers.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the leftovers',
        cards: [
          {
            title: 'Two counters',
            lines: ['open: waiting jars', 'close: lonely lids', 'the main way'],
            value: 'O(1) room',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Unmatched stack',
            lines: ['stack: unmatched jars', 'a lid cancels the top one', 'leftovers = answer'],
            value: 'O(n) room',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
        footer: 'Here we follow the unmatched stack.',
      },
    },
    {
      id: 'cancel-pairs',
      label: 'Cancel the pairs',
      title: 'A matched pair cancels out',
      tone: 'orange',
      body: [
        'A jar with its lid right after it, **( )**, is already fine. Cancel the pair and forget it: it needs nothing new.',
        'Keep cancelling. What is left can never pair up: [[orange|lids]] with no jar before them, then [[blue|jars]] with no lid after them. Each leftover needs one new piece.',
      ],
      note: 'The leftovers always look like ) ) … ( ( : lonely lids first, waiting jars after.',
      scene: {
        kind: 'array',
        headline: 'Cancel ( ) pairs, see what stays',
        rows: [{ values: row }],
        frames: [
          {
            hint: 'Six pieces on the shelf. Which ones can cancel each other?',
            board: [{ label: 'pieces', value: '6', tone: 'teal' }],
          },
          {
            hint: 'Spots 0 and 1 are a jar with its lid: cancel. Spots 4 and 5 too.',
            hops: [
              { from: 1, to: 0, tone: 'green', label: 'cancel' },
              { from: 5, to: 4, tone: 'green', label: 'cancel' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 4, to: 5, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'cancelled', value: '2 pairs', tone: 'green' }],
          },
          {
            hint: 'Left over: the lid at spot 2 and the jar at spot 3. These two can never pair up.',
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 4, to: 5, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'cancelled', value: '2 pairs', tone: 'green' },
              { label: 'left over', value: ') (', tone: 'pink' },
            ],
            say: { text: 'a lid before a jar faces the wrong way', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk with the stack',
      title: 'The stack holds the unmatched jars',
      tone: 'green',
      body: [
        'Finger [[teal|i]] walks once. A jar goes on the stack: unmatched, for now. A lid cancels the top jar if there is one. If the stack is empty, the lid stays unmatched and **additions** goes up.',
      ],
      note: 'At every moment the stack holds exactly the jars seen so far that have no lid yet.',
      scene: {
        kind: 'array',
        headline: 'Cancelling pairs in one walk',
        rows: [{ values: row }],
        frames: [
          {
            hint: 'Spot 0 is a jar. No lid yet, so push it: 1 unmatched jar.',
            pointers: [{ at: 0, label: 'i', tone: 'teal' }],
            marks: [{ from: 0, tone: 'blue', style: 'fill' }],
            strip: { label: 'stack', items: ['('] },
            board: [{ label: 'additions', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Spot 1 is a lid: it cancels the top jar. Pop! Spots 0 and 1 are done.',
            pointers: [{ at: 1, label: 'i', tone: 'teal' }],
            hops: [{ from: 1, to: 0, tone: 'green', label: 'cancel' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'additions', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Spot 2 is a lid, and the stack is empty. Nothing to cancel: additions = 1.',
            pointers: [{ at: 2, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'additions', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Spot 3 is a jar: push it. Unmatched, for now.',
            pointers: [{ at: 3, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'blue', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['('] },
            board: [{ label: 'additions', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Spot 4 is a jar: push it on top. 2 unmatched jars.',
            pointers: [{ at: 4, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['(', '('] },
            board: [{ label: 'additions', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Spot 5 is a lid: it cancels the top jar, from spot 4. The jar at spot 3 stays.',
            pointers: [{ at: 5, label: 'i', tone: 'teal' }],
            hops: [{ from: 5, to: 4, tone: 'green', label: 'cancel' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'blue', style: 'ring' },
              { from: 4, to: 5, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['('] },
            board: [{ label: 'additions', value: '1', tone: 'orange' }],
            say: { text: 'stack: 1 unmatched jar', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Count the leftovers',
      tone: 'pink',
      body: [
        'Unmatched lids: additions = [[orange|1]]. Unmatched jars: the stack still holds [[blue|1]]. Each leftover needs one new partner, so the answer is [[pink|1 + 1 = 2]].',
        'Fewer can’t work: no piece already on the shelf can ever partner a leftover.',
      ],
      note: 'Answer: 2.',
      scene: {
        kind: 'array',
        headline: 'The leftovers, read off the walk',
        rows: [
          { label: 'shelf', values: row },
          { label: 'left over', values: [')', '('] },
        ],
        frames: [
          {
            hint: 'The lonely lid from spot 2 and the waiting jar from spot 3: 2 pieces left over.',
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 4, to: 5, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'blue', style: 'ring' },
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
              { row: 1, from: 1, tone: 'blue', style: 'fill' },
            ],
            links: [
              { from: [0, 2], to: [1, 0], tone: 'orange', label: 'additions' },
              { from: [0, 3], to: [1, 1], tone: 'blue', label: 'stack' },
            ],
            board: [
              { label: 'additions', value: '1', tone: 'orange' },
              { label: 'len(stack)', value: '1', tone: 'blue' },
              { label: 'answer', value: '2', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'partners',
      label: 'Give them partners',
      title: 'One new piece per leftover',
      tone: 'purple',
      body: [
        'To check that 2 is enough, give each leftover its partner: a new [[purple|jar]] just before the lonely lid, and a new [[purple|lid]] at the very end.',
      ],
      note: 'The code only counts. Drawing the fixed shelf just shows that 2 new pieces really do it.',
      scene: {
        kind: 'array',
        headline: 'One possible fix (the code only counts)',
        rows: [
          { label: 'before', values: row },
          { label: 'after', values: ['(', ')', '', ')', '(', '(', ')', ''] },
        ],
        frames: [
          {
            hint: 'Every old piece moves down to the new shelf. Two gaps wait for new pieces.',
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 0, from: 3, tone: 'blue', style: 'ring' },
            ],
            board: [{ label: 'left over', value: '2', tone: 'pink' }],
          },
          {
            hint: 'A new jar goes just before the lonely lid. Now that lid has a jar to close.',
            values: [row, ['(', ')', '(', ')', '(', '(', ')', '']],
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 1, from: 2, tone: 'purple', style: 'fill' },
            ],
            links: [{ from: [0, 2], to: [1, 3], tone: 'orange', label: 'lid' }],
            hops: [{ row: 1, from: 3, to: 2, tone: 'green', label: 'closes' }],
            board: [{ label: 'added', value: '1 jar', tone: 'purple' }],
          },
          {
            hint: 'A new lid goes at the very end. It closes the jar that waited (old spot 3).',
            values: [row, ['(', ')', '(', ')', '(', '(', ')', ')']],
            marks: [
              { row: 0, from: 3, tone: 'blue', style: 'ring' },
              { row: 1, from: 2, tone: 'purple', style: 'fill' },
              { row: 1, from: 7, tone: 'purple', style: 'fill' },
            ],
            links: [{ from: [0, 3], to: [1, 4], tone: 'blue', label: 'jar' }],
            hops: [{ row: 1, from: 7, to: 4, tone: 'green', label: 'closes' }],
            board: [{ label: 'added', value: '1 jar + 1 lid', tone: 'purple' }],
            say: { text: '( ) ( ) ( ( ) ): every jar has a lid ✓', tone: 'green' },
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
        'stack holds the unmatched jars. Popping is cancelling a pair, and additions counts the lids that had nothing to cancel.',
      ],
      note: 'The return line adds the two kinds of leftovers: lonely lids and waiting jars.',
      scene: {
        kind: 'code',
        code: "func minAddToMakeValid(s string) int {\n\tstack := make([]byte, 0, len(s))\n\tadditions := 0\n\tfor i := 0; i < len(s); i++ {\n\t\tif s[i] == '(' {\n\t\t\tstack = append(stack, s[i])\n\t\t} else if len(stack) > 0 {\n\t\t\tstack = stack[:len(stack)-1]\n\t\t} else {\n\t\t\tadditions++\n\t\t}\n\t}\n\treturn additions + len(stack)\n}\n",
        notes: [
          {
            match: 'stack := make([]byte, 0, len(s))',
            note: 'unmatched jars, room for all of them',
            tone: 'blue',
            role: 'setup',
            why: 'The stack holds every jar not yet cancelled. Only its height is used at the end, the cost of not just counting.',
          },
          {
            match: 'additions := 0',
            note: 'unmatched lids so far',
            tone: 'orange',
            role: 'setup',
            why: 'Lids that cancel nothing are never pushed; they are just counted here.',
          },
          {
            match: 'for i := 0; i < len(s); i++',
            note: 'read the shelf left to right',
            tone: 'teal',
            role: 'loop',
            why: 'A lid cancels only a jar to its left, so order matters.',
          },
          {
            match: "if s[i] == '('",
            note: 'a jar: unmatched for now',
            tone: 'blue',
            role: 'compare',
            why: 'Every jar starts unmatched until a lid cancels it.',
          },
          {
            match: 'stack = append(stack, s[i])',
            note: 'push it onto the stack',
            tone: 'blue',
            role: 'push',
            why: 'Jars at 0, 3 and 4 go on the stack.',
          },
          {
            match: '} else if len(stack) > 0',
            note: 'a lid with a jar to cancel',
            tone: 'green',
            role: 'compare',
            why: 'A matched pair cancels out, like 0–1 and 4–5.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'pop: the pair cancels out',
            tone: 'green',
            role: 'pop',
            why: 'The jar on top leaves the stack together with this lid.',
          },
          {
            match: 'additions++',
            note: 'nothing to cancel: needs a new jar',
            tone: 'orange',
            role: 'update',
            why: 'The lid at spot 2 stays unmatched forever.',
          },
          {
            match: 'return additions + len(stack)',
            note: 'leftover lids + leftover jars',
            tone: 'pink',
            role: 'result',
            why: 'Everything that did not cancel needs one partner added: ) at 2 and ( at 3, so 2.',
          },
        ],
        cost: {
          time: 'one push or pop per piece → O(n)',
          space: 'the stack can hold every jar → O(n)',
        },
      },
    },
  ],
};

export default spec;
