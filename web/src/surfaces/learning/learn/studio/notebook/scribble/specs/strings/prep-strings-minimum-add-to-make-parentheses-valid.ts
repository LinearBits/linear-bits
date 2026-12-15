import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "())(()" → 2.
 * Trace from the catalog solution (after each character):
 *   0 '(' open 1 close 0   1 ')' match → open 0   2 ')' no open → close 1
 *   3 '(' open 1           4 '(' open 2            5 ')' match → open 1
 *   return open + close = 1 + 1 = 2. One fix: "()()(())".
 */

const row = ['(', ')', ')', '(', '(', ')'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-minimum-add-to-make-parentheses-valid',
  title: 'How Fewest Brackets to Add works',
  kicker: 'Jars and lids on a shelf, and the fewest new ones to pair them all',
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
        footer: 'Count the new pieces you add.',
      },
    },
    {
      id: 'trap',
      label: 'Just count them?',
      title: 'Equal counts are not enough',
      tone: 'red',
      body: [
        'Tempting: count the jars and the lids. Three of each, so add nothing?',
        'Wrong! The lid at spot 2 has no open jar on its left, and the jar at spot 3 never gets a lid. **Order** matters, not just the counts.',
      ],
      note: 'A lid that comes too early cannot close a jar that comes later.',
      scene: {
        kind: 'cards',
        headline: 'Three jars, three lids: done?',
        cards: [
          {
            title: 'Count the pieces',
            lines: ['3 jars, 3 lids', 'looks balanced', 'add nothing?'],
            value: '0 ✗',
            tone: 'red',
            icon: 'scale',
          },
          {
            title: 'Walk the shelf',
            lines: ['lid at 2: no jar before it', 'jar at 3: no lid after it', 'add one of each'],
            value: '2 ✓',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Two tallies',
      title: 'Walk left to right with two tallies',
      tone: 'orange',
      body: [
        'Keep [[blue|open]]: how many jars are still waiting for a lid. A jar adds 1. A lid uses up a waiting jar if there is one.',
        'If a lid finds **no** waiting jar, it will need a new jar. Count it at once in [[orange|close]].',
      ],
      note: 'At the end, every jar still waiting needs a new lid. So the answer is open + close.',
      scene: {
        kind: 'array',
        headline: 'A lid with a jar, a lid without one',
        rows: [{ values: row }],
        frames: [
          {
            hint: 'The lid at spot 1 finds the jar at spot 0 waiting. It closes it: open goes 1 → 0.',
            pointers: [{ at: 1, label: 'i', tone: 'teal' }],
            hops: [{ from: 1, to: 0, tone: 'green', label: 'closes' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
            board: [
              { label: 'open', value: '0', tone: 'blue' },
              { label: 'close', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'The lid at spot 2 finds no waiting jar. It needs a new jar: close goes 0 → 1.',
            pointers: [{ at: 2, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'open', value: '0', tone: 'blue' },
              { label: 'close', value: '1', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the shelf',
      title: 'Every piece, one at a time',
      tone: 'green',
      body: [
        'Finger [[teal|i]] walks the shelf once. Jars raise **open**. Lids lower **open**, or raise **close** when nothing is waiting.',
      ],
      note: 'open never goes below 0: a lid with nothing to close goes to close instead.',
      scene: {
        kind: 'array',
        headline: 'open = waiting jars, close = lonely lids',
        rows: [{ values: row }],
        frames: [
          {
            hint: 'Spot 0 is a jar. It waits for a lid: open = 1.',
            pointers: [{ at: 0, label: 'i', tone: 'teal' }],
            marks: [{ from: 0, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'open', value: '1', tone: 'blue' },
              { label: 'close', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'Spot 1 is a lid, and a jar is waiting. It closes it: open = 0.',
            pointers: [{ at: 1, label: 'i', tone: 'teal' }],
            hops: [{ from: 1, to: 0, tone: 'green', label: 'closes' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
            board: [
              { label: 'open', value: '0', tone: 'blue' },
              { label: 'close', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'Spot 2 is a lid, but nothing is waiting. Lonely lid: close = 1.',
            pointers: [{ at: 2, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'open', value: '0', tone: 'blue' },
              { label: 'close', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Spot 3 is a jar: open = 1.',
            pointers: [{ at: 3, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'open', value: '1', tone: 'blue' },
              { label: 'close', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Spot 4 is another jar: open = 2.',
            pointers: [{ at: 4, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'open', value: '2', tone: 'blue' },
              { label: 'close', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Spot 5 is a lid. It closes the nearest waiting jar, spot 4: open = 1.',
            pointers: [{ at: 5, label: 'i', tone: 'teal' }],
            hops: [{ from: 5, to: 4, tone: 'green', label: 'closes' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'blue', style: 'ring' },
              { from: 4, to: 5, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'open', value: '1', tone: 'blue' },
              { label: 'close', value: '1', tone: 'orange' },
            ],
            say: { text: 'the jar at spot 3 is still waiting', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'fix',
      label: 'Squeeze them in',
      title: 'Where the new pieces go',
      tone: 'purple',
      body: [
        'The walk ended with **open = 1** (the jar at spot 3 never got a lid) and **close = 1** (the lid at spot 2 never had a jar).',
        'Give each one a partner: a new [[purple|jar]] just before the lonely lid, and a new [[purple|lid]] at the very end.',
      ],
      note: 'The count is all the code returns. Drawing the fixed shelf just shows that 2 really is enough.',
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
            board: [
              { label: 'open', value: '1', tone: 'blue' },
              { label: 'close', value: '1', tone: 'orange' },
            ],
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
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two new pieces',
      tone: 'pink',
      body: [
        'Every jar on the new shelf has its lid, so [[pink|open + close = 1 + 1 = 2]] pieces were enough.',
        'And fewer can’t work: the lonely lid needs some new jar, and the waiting jar needs some new lid.',
      ],
      note: 'Answer: 2.',
      scene: {
        kind: 'array',
        headline: '( ) ( ) ( ( ) ): every jar has a lid',
        rows: [{ values: ['(', ')', '(', ')', '(', '(', ')', ')'] }],
        frames: [
          {
            hint: 'Four pairs: 0–1, 2–3, 5–6, and 4–7 around them. The pink rings are new.',
            marks: [
              { from: 0, to: 7, tone: 'green', style: 'done' },
              { from: 2, tone: 'pink', style: 'ring' },
              { from: 7, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { from: 1, to: 0, tone: 'green' },
              { from: 3, to: 2, tone: 'green' },
              { from: 6, to: 5, tone: 'green' },
              { from: 7, to: 4, tone: 'green' },
            ],
            board: [{ label: 'answer', value: '2', tone: 'pink' }],
            say: { text: 'one new jar, one new lid ✓', tone: 'green' },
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
        'open is the count of waiting jars and close is the count of lonely lids. One pass, then add them.',
      ],
      note: 'No stack needed: all jars look the same, so a count is enough.',
      scene: {
        kind: 'code',
        code: "func minAddToMakeValid(s string) int {\n\topen, close := 0, 0\n\tfor i := 0; i < len(s); i++ {\n\t\tif s[i] == '(' {\n\t\t\topen++\n\t\t} else if open > 0 {\n\t\t\topen--\n\t\t} else {\n\t\t\tclose++\n\t\t}\n\t}\n\treturn open + close\n}\n",
        notes: [
          {
            match: 'open, close := 0, 0',
            note: 'waiting jars, lonely lids',
            tone: 'blue',
            role: 'setup',
            why: 'All jars look alike, so two counts replace a stack: jars still waiting and lids with no jar.',
          },
          {
            match: 'for i := 0; i < len(s); i++ {',
            note: 'walk the shelf left to right',
            tone: 'teal',
            role: 'loop',
            why: 'A lid can only close a jar to its left, so order matters and we read left to right.',
          },
          {
            match: "if s[i] == '(' {",
            note: 'a jar: one more waiting',
            tone: 'blue',
            role: 'branch',
            why: 'Spots 0, 3 and 4 are jars; each one waits for a lid that comes later.',
          },
          {
            match: 'open++',
            note: 'one more jar waits for a lid',
            tone: 'blue',
            role: 'update',
            why: '[[blue|open]] reaches 2 after spot 4.',
          },
          {
            match: '} else if open > 0 {',
            note: 'a lid, and a jar waits: close it',
            tone: 'green',
            role: 'branch',
            why: 'A lid closes the nearest waiting jar, like spot 1 closing spot 0.',
          },
          {
            match: 'open--',
            note: 'that jar is now closed',
            tone: 'green',
            role: 'update',
            why: 'The jar got its lid, so it no longer waits.',
          },
          {
            match: 'close++',
            note: 'a lid with nothing to close',
            tone: 'orange',
            role: 'update',
            why: 'The lid at spot 2 finds open = 0, so it will need a new jar.',
          },
          {
            match: 'return open + close',
            note: 'new lids + new jars',
            tone: 'pink',
            role: 'result',
            why: '1 jar still waits and 1 lid was lonely: 1 + 1 = **2** new pieces.',
          },
        ],
        cost: {
          time: 'one walk along the shelf → O(n)',
          space: 'two counters → O(1)',
        },
      },
    },
  ],
};

export default spec;
