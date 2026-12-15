import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "())(()" → 2, the main explainer's shelf.
 * Trace of the opening stack (Go, instrumented), after each piece:
 *   0 '(' push → pile "("     1 ')' pop → pile ""      2 ')' pile empty → additions 1
 *   3 '(' push → pile "("     4 '(' push → pile "(("   5 ')' pop → pile "("
 *   return additions + len(openings) = 1 + 1 = 2. The pile is never more than 2 high.
 */

const row = ['(', ')', ')', '(', '(', ')'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-minimum-add-to-make-parentheses-valid',
  solution: {
    approachId: 'opening-stack',
    label: 'Opening stack',
    file: 'variants/opening-stack.go',
  },
  title: 'Brackets to Add with an opening stack',
  kicker: 'Jars and lids on a shelf, and a pile of the jars still waiting for a lid',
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
        footer: 'This time: stack every waiting jar on a pile.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count the jars, or pile them up?',
      tone: 'pink',
      body: [
        'The main way keeps a counter, **open**: how many jars are waiting. A lid lowers it, or counts as lonely when it is 0.',
        'This way keeps the waiting jars themselves on a [[orange|pile]], a stack. A jar goes on top; a lid takes the top jar off. If the pile is empty, the lid is [[red|lonely]] and needs a new jar.',
      ],
      note: 'Same single walk, O(n). But the pile can grow as tall as the shelf, so it needs O(n) room where the counter needed one number.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to track waiting jars',
        cards: [
          {
            title: 'Counter',
            lines: ['open = waiting jars', 'a lid: open − 1', 'the main way'],
            value: 'O(1) room',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Opening stack',
            lines: ['a jar: onto the pile', 'a lid: take the top jar', 'empty pile: lonely lid'],
            value: 'O(n) room',
            tone: 'green',
            icon: 'bottle',
            wins: true,
          },
        ],
        footer: 'Here we follow the pile.',
      },
    },
    {
      id: 'the-pile',
      label: 'The jar pile',
      title: 'A lid takes the top jar',
      tone: 'orange',
      body: [
        'Every jar that has no lid yet goes on top of the [[orange|pile]]. The top jar is always the **nearest** waiting jar to the left.',
        'A lid closes the top jar and takes it off. A lid that finds the pile empty is [[red|lonely]]: count one addition at once.',
      ],
      note: 'At the end, every jar still on the pile needs a new lid.',
      scene: {
        kind: 'array',
        headline: 'A lid with a jar, a lid without one',
        rows: [{ values: row }],
        frames: [
          {
            hint: 'The jar at spot 0 went onto the pile. Now a lid arrives at spot 1.',
            pointers: [{ at: 1, label: 'i', tone: 'teal' }],
            marks: [{ from: 0, tone: 'blue', style: 'fill' }],
            strip: { label: 'stack', items: ['('] },
            board: [{ label: 'additions', value: '0', tone: 'red' }],
          },
          {
            hint: 'The lid closes the top jar and takes it off the pile. The pile is empty again.',
            pointers: [{ at: 1, label: 'i', tone: 'teal' }],
            hops: [{ from: 1, to: 0, tone: 'green', label: 'closes' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'additions', value: '0', tone: 'red' }],
          },
          {
            hint: 'The lid at spot 2 finds the pile empty. Lonely lid: additions goes 0 → 1.',
            pointers: [{ at: 2, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'additions', value: '1', tone: 'red' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the shelf',
      title: 'Push jars, pop for lids',
      tone: 'green',
      body: [
        'Finger [[teal|i]] walks the shelf once. A jar is pushed onto the pile. A lid pops the top jar, or adds 1 to **additions** if the pile is empty.',
      ],
      note: 'The top of the pile is drawn shaded: it is the jar the next lid will close.',
      scene: {
        kind: 'array',
        headline: 'The pile holds every waiting jar',
        rows: [{ values: row }],
        frames: [
          {
            hint: 'Spot 0 is a jar: push it. The pile holds 1 jar.',
            pointers: [{ at: 0, label: 'i', tone: 'teal' }],
            marks: [{ from: 0, tone: 'blue', style: 'fill' }],
            strip: { label: 'stack', items: ['('] },
            board: [{ label: 'additions', value: '0', tone: 'red' }],
          },
          {
            hint: 'Spot 1 is a lid, and the pile has a jar. Pop it: that pair is closed.',
            pointers: [{ at: 1, label: 'i', tone: 'teal' }],
            hops: [{ from: 1, to: 0, tone: 'green', label: 'closes' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'additions', value: '0', tone: 'red' }],
          },
          {
            hint: 'Spot 2 is a lid, but the pile is empty. Lonely lid: additions = 1.',
            pointers: [{ at: 2, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'additions', value: '1', tone: 'red' }],
          },
          {
            hint: 'Spot 3 is a jar: push it.',
            pointers: [{ at: 3, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'red', style: 'ring' },
              { from: 3, tone: 'blue', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['('] },
            board: [{ label: 'additions', value: '1', tone: 'red' }],
          },
          {
            hint: 'Spot 4 is another jar: push it on top. The pile is 2 jars high.',
            pointers: [{ at: 4, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'red', style: 'ring' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['(', '('] },
            board: [{ label: 'additions', value: '1', tone: 'red' }],
          },
          {
            hint: 'Spot 5 is a lid. Pop the top jar, the one from spot 4. The jar from spot 3 stays.',
            pointers: [{ at: 5, label: 'i', tone: 'teal' }],
            hops: [{ from: 5, to: 4, tone: 'green', label: 'closes' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'red', style: 'ring' },
              { from: 3, tone: 'blue', style: 'ring' },
              { from: 4, to: 5, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['('] },
            board: [{ label: 'additions', value: '1', tone: 'red' }],
            say: { text: 'one jar is left on the pile', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Lonely lids plus leftover jars',
      tone: 'pink',
      body: [
        'The walk counted [[red|1]] lonely lid in additions, and [[blue|1]] jar is still on the pile. Each one needs one new partner.',
        'So the code returns additions + len(openings) = [[pink|1 + 1 = 2]].',
      ],
      note: 'Answer: 2. One fix: a new jar before spot 2 and a new lid at the end, ( ) ( ) ( ( ) ).',
      scene: {
        kind: 'array',
        headline: 'What the walk left behind',
        rows: [{ values: row }],
        frames: [
          {
            hint: 'The lid at spot 2 never had a jar. The jar at spot 3 never got a lid.',
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 4, to: 5, tone: 'green', style: 'done' },
              { from: 2, tone: 'red', style: 'ring' },
              { from: 3, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['('] },
            board: [
              { label: 'additions', value: '1', tone: 'red' },
              { label: 'on the pile', value: '1', tone: 'blue' },
              { label: 'answer', value: '2', tone: 'pink' },
            ],
            say: { text: 'one new jar, one new lid ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How tall a pile?',
      title: 'The pile can be as tall as the shelf',
      tone: 'purple',
      body: [
        'On this shelf the pile was never more than 2 jars high. But on **( ( ( ( ( (** every jar waits, and the pile grows 6 high.',
        'The main way’s counter would just say 6. The pile is the same answer kept jar by jar: its height **is** that counter.',
      ],
      note: 'Same speed: one push or pop per piece, O(n). Only the room differs.',
      scene: {
        kind: 'growth',
        headline: 'Tallest pile on different shelves',
        rows: [
          { left: '( ) ) ( ( )', right: 'pile at most 2 high' },
          { left: '( ( ( ( ( (', right: 'pile 6 high' },
          { left: 'n jars', right: 'pile n high' },
        ],
        mood: 'worried',
        footer: 'The counter stays one number, however long the shelf.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'openings is the pile: a slice of bytes, each one a (. append pushes, cutting off the last item pops, and additions counts the lonely lids.',
      ],
      note: 'Every item on the pile is the same byte, (. Only how many there are matters.',
      scene: {
        kind: 'code',
        code: "package main\n\nfunc minAddToMakeValid(s string) int {\n\topenings := make([]byte, 0, len(s))\n\tadditions := 0\n\tfor index := 0; index < len(s); index++ {\n\t\tif s[index] == '(' {\n\t\t\topenings = append(openings, s[index])\n\t\t} else if len(openings) > 0 {\n\t\t\topenings = openings[:len(openings)-1]\n\t\t} else {\n\t\t\tadditions++\n\t\t}\n\t}\n\treturn additions + len(openings)\n}",
        notes: [
          {
            match: 'openings := make([]byte, 0, len(s))',
            note: 'the pile, with room for every piece',
            tone: 'orange',
            role: 'setup',
            why: 'A real pile of jars, where a single counter would do: it costs up to n bytes, but shows exactly who is waiting.',
          },
          {
            match: 'additions := 0',
            note: 'lonely lids so far',
            tone: 'red',
            role: 'setup',
            why: 'Each lid that finds no jar needs a new jar added in front of it.',
          },
          {
            match: 'for index := 0; index < len(s); index++',
            note: 'one piece at a time, left to right',
            tone: 'teal',
            role: 'loop',
            why: 'A lid can only close a jar that came before it, so the shelf is read in order.',
          },
          {
            match: "if s[index] == '('",
            note: 'a jar: one more waiting',
            tone: 'blue',
            role: 'compare',
            why: 'An open jar must wait for a later lid.',
          },
          {
            match: 'openings = append(openings, s[index])',
            note: 'push it onto the pile',
            tone: 'blue',
            role: 'push',
            why: 'Spots 0, 3 and 4 push; the pile never gets higher than 2.',
          },
          {
            match: '} else if len(openings) > 0',
            note: 'a lid, and a jar waits',
            tone: 'green',
            role: 'compare',
            why: 'Any waiting jar can take this lid, and the top one is the nearest.',
          },
          {
            match: 'openings = openings[:len(openings)-1]',
            note: 'pop the top jar: closed',
            tone: 'green',
            role: 'pop',
            why: 'Shrinking the slice takes the jar off the pile; that pair is done.',
          },
          {
            match: 'additions++',
            note: 'a lid that found the pile empty',
            tone: 'red',
            role: 'update',
            why: 'Spot 2: no jar is waiting, so this lid needs one added. No later jar can help it.',
          },
          {
            match: 'return additions + len(openings)',
            note: 'new jars + new lids',
            tone: 'pink',
            role: 'result',
            why: 'Lonely lids need jars, and jars still on the pile need lids: 1 + 1 = 2.',
          },
        ],
        cost: {
          time: 'one push or pop per piece → O(n)',
          space: 'the pile can hold every jar → O(n)',
        },
      },
    },
  ],
};

export default spec;
