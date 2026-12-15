import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "())(())()" → 6 (the piece "(())()" at positions 3..8).
 * Left → right (reset when closes > opens):
 *   0 ( 1/0 · 1 ) 1/1 → best 2 · 2 ) reset · 3 ( 1/0 · 4 ( 2/0 · 5 ) 2/1
 *   6 ) 2/2 → best 4 · 7 ( 3/2 · 8 ) 3/3 → best 6
 * Right → left (reset when opens > closes), counters as opens/closes:
 *   8 ) 0/1 · 7 ( 1/1 (2, not better) · 6 ) 1/2 · 5 ) 1/3 · 4 ( 2/3
 *   3 ( 3/3 (6, not better) · 2 ) 3/4 · 1 ) 3/5 · 0 ( 4/5 — no reset, best stays 6.
 * The back pass adds nothing here, so the "why scan back" step uses the tiny
 * string "(()" (run through the same code): left pass 0, right pass 2.
 */

const text = ['(', ')', ')', '(', '(', ')', ')', '(', ')'];

const keyboard: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [{ label: 'text', values: text }],
};

const spec: ScribbleSpec = {
  itemId: 'imp-69-longest-valid-parentheses',
  solution: {
    approachId: 'bidirectional-counter-scan',
    label: 'Bidirectional counter scan',
    file: 'variants/bidirectional-counters.go',
  },
  title: 'Valid parentheses by counting',
  kicker: 'Count the open and close brackets — once forwards, once backwards',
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
        footer: 'This time: no stack — just two counters.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A stack, or two counters?',
      tone: 'pink',
      body: [
        'The main way keeps a **stack** of positions: push on (, pop on ), and measure back to a wall.',
        'This way remembers only two numbers: how many [[blue|(]] and how many [[green|)]] it has seen. It needs [[orange|two scans]] — left to right, then right to left — but no stack at all.',
      ],
      note: 'Both take O(n) time. The stack can grow to n positions; the counters stay two numbers however long the text is.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find balanced pieces',
        cards: [
          {
            title: 'Stack + wall',
            lines: ['push each ( position', 'pop on ), measure', 'the main way'],
            value: 'O(n) space',
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'Two counters',
            lines: ['count ( and ) as you go', 'equal → balanced', 'scan both ways'],
            value: 'O(1) space',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Here we follow the two counters.',
      },
    },
    {
      id: 'rules',
      label: 'Counting rules',
      title: 'Three things the counts can say',
      tone: 'orange',
      body: [
        'Walk the text and count. When the counts are [[green|equal]], every ( since the last restart has a partner: a balanced piece, 2 × closes long.',
        'More [[red|)]] than ( means a ) with no partner — nothing through it can be balanced, so **restart** at 0. More ( just means some are still waiting.',
      ],
      note: 'Only an equal count is ever measured.',
      scene: {
        kind: 'cards',
        headline: 'Scanning left to right',
        cards: [
          {
            title: 'Equal',
            lines: ['every ( has a )', 'length = 2 × )'],
            value: 'measure',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
          {
            title: 'More )',
            lines: ['a ) with no (', 'can never fit'],
            value: 'restart',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'More (',
            lines: ['some ( are still', 'waiting for a )'],
            value: 'wait',
            tone: 'blue',
            icon: 'clock',
          },
        ],
      },
    },
    {
      id: 'forward',
      label: 'Left to right',
      title: 'Count from left to right',
      tone: 'green',
      body: [
        'The [[orange|bracket]] above the text is the stretch since the last restart. Each step adds one character to a counter.',
      ],
      note: 'The restart at position 2 is what splits () from the rest.',
      scene: {
        ...keyboard,
        headline: 'Restart when ) gets ahead',
        frames: [
          {
            hint: 'Both counters start at 0, and so does the best length.',
            board: [
              { label: 'opens', value: '0', tone: 'blue' },
              { label: 'closes', value: '0', tone: 'green' },
              { label: 'best', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 0, “(”: opens = 1. One ( waiting.',
            pointers: [{ at: 0, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'opens', value: '1', tone: 'blue' },
              { label: 'closes', value: '0', tone: 'green' },
              { label: 'best', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 1, “)”: closes = 1 = opens. Balanced! Length 2 × 1 = 2. New best.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { from: 0, to: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'opens', value: '1', tone: 'blue' },
              { label: 'closes', value: '1', tone: 'green' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 2, “)”: closes = 2 is more than opens = 1. A spare ) — restart both at 0.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'opens', value: '0', tone: 'blue' },
              { label: 'closes', value: '0', tone: 'green' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
            say: { text: 'more ) than ( → restart', tone: 'red' },
          },
          {
            hint: 'i = 3, “(”: opens = 1. A new stretch starts here.',
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [
              { from: 2, tone: 'red', style: 'cross' },
              { from: 3, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'opens', value: '1', tone: 'blue' },
              { label: 'closes', value: '0', tone: 'green' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 4, “(”: opens = 2. Two ( waiting.',
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [
              { from: 2, tone: 'red', style: 'cross' },
              { from: 3, to: 4, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'opens', value: '2', tone: 'blue' },
              { label: 'closes', value: '0', tone: 'green' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 5, “)”: closes = 1. Still more opens — keep going.',
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [
              { from: 2, tone: 'red', style: 'cross' },
              { from: 3, to: 5, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'opens', value: '2', tone: 'blue' },
              { label: 'closes', value: '1', tone: 'green' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 6, “)”: closes = 2 = opens. Balanced: 2 × 2 = 4. New best.',
            pointers: [{ at: 6, label: 'i', tone: 'orange' }],
            marks: [
              { from: 2, tone: 'red', style: 'cross' },
              { from: 3, to: 6, tone: 'orange', style: 'bracket' },
              { from: 3, to: 6, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'opens', value: '2', tone: 'blue' },
              { label: 'closes', value: '2', tone: 'green' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 7, “(”: opens = 3. The stretch keeps growing.',
            pointers: [{ at: 7, label: 'i', tone: 'orange' }],
            marks: [
              { from: 2, tone: 'red', style: 'cross' },
              { from: 3, to: 7, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'opens', value: '3', tone: 'blue' },
              { label: 'closes', value: '2', tone: 'green' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 8, “)”: closes = 3 = opens. Balanced: 2 × 3 = 6. New best!',
            pointers: [{ at: 8, label: 'i', tone: 'orange' }],
            marks: [
              { from: 2, tone: 'red', style: 'cross' },
              { from: 3, to: 8, tone: 'orange', style: 'bracket' },
              { from: 3, to: 8, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'opens', value: '3', tone: 'blue' },
              { label: 'closes', value: '3', tone: 'green' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
            say: { text: 'everything since the restart is balanced: 6', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'why-back',
      label: 'Why scan back?',
      title: 'Spare ( can hide a piece',
      tone: 'purple',
      body: [
        'Left to right, a spare ( never forces a restart. On [[blue|(()]] the opens stay ahead the whole way, the counts are never equal, and the scan finds **0** — yet () is right there.',
        'Scanning from the right flips the roles: now a spare ( means restart, and the () is measured.',
      ],
      note: 'This tiny text is not the cat’s — it just shows what the second scan is for.',
      scene: {
        kind: 'cards',
        headline: 'The text (() scanned both ways',
        cards: [
          {
            title: 'Left → right',
            lines: ['( ( ) : opens stay ahead', 'counts never equal', 'nothing measured'],
            value: 'finds 0',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Right → left',
            lines: [') then ( : counts equal', 'a piece of 2', 'spare ( → restart'],
            value: 'finds 2',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Each scan catches what the other one misses.',
      },
    },
    {
      id: 'backward',
      label: 'Right to left',
      title: 'Count again, from right to left',
      tone: 'blue',
      body: [
        'Fresh counters, starting at the last character. The rule is mirrored: restart when [[blue|opens]] get ahead.',
        'On the cat’s text the opens never get ahead, so no restart happens — and no piece beats 6.',
      ],
      note: 'The back scan is cheap insurance: one more walk, the same two counters.',
      scene: {
        ...keyboard,
        headline: 'Restart when ( gets ahead',
        frames: [
          {
            hint: 'Counters back to 0. best is still 6 from the first scan.',
            board: [
              { label: 'opens', value: '0', tone: 'blue' },
              { label: 'closes', value: '0', tone: 'green' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 8, “)”: closes = 1. Going backwards, a ) is fine — it waits for a (.',
            pointers: [{ at: 8, label: 'i', tone: 'orange' }],
            marks: [{ from: 8, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'opens', value: '0', tone: 'blue' },
              { label: 'closes', value: '1', tone: 'green' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 7, “(”: opens = 1 = closes. Balanced, 2 long — not more than 6.',
            pointers: [{ at: 7, label: 'i', tone: 'orange' }],
            marks: [
              { from: 7, to: 8, tone: 'orange', style: 'bracket' },
              { from: 7, to: 8, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'opens', value: '1', tone: 'blue' },
              { label: 'closes', value: '1', tone: 'green' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 6 and 5, two “)”: closes = 3. Still no spare (.',
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [{ from: 5, to: 8, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'opens', value: '1', tone: 'blue' },
              { label: 'closes', value: '3', tone: 'green' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 4, “(”: opens = 2.',
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [{ from: 4, to: 8, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'opens', value: '2', tone: 'blue' },
              { label: 'closes', value: '3', tone: 'green' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 3, “(”: opens = 3 = closes. Balanced, 6 long — the same piece, not longer.',
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [
              { from: 3, to: 8, tone: 'orange', style: 'bracket' },
              { from: 3, to: 8, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'opens', value: '3', tone: 'blue' },
              { label: 'closes', value: '3', tone: 'green' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 2 and 1, two “)”: closes = 5. Still no spare (.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [{ from: 1, to: 8, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'opens', value: '3', tone: 'blue' },
              { label: 'closes', value: '5', tone: 'green' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 0, “(”: opens = 4, still fewer than 5. The scan ends: best stays 6.',
            pointers: [{ at: 0, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 8, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'opens', value: '4', tone: 'blue' },
              { label: 'closes', value: '5', tone: 'green' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
            say: { text: 'no restart, nothing longer than 6', tone: 'blue' },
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
        'The best length is [[pink|6]]: the piece (())() from position 3 to 8, found by the left-to-right scan.',
        'The spare ) at position 2 forced the restart that split the text. After it, the counts met at 2 = 2 and then 3 = 3 — so (()) and () joined into one piece.',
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
        'Two loops that mirror each other. Each counts ( and ), measures when the counts are equal, and restarts when the wrong one gets ahead.',
      ],
      note: 'No stack, no slice: just best, openings and closings.',
      scene: {
        kind: 'code',
        code: "func longestValidParentheses(s string) int {\n\tbest, openings, closings := 0, 0, 0\n\tfor index := 0; index < len(s); index++ {\n\t\tif s[index] == '(' {\n\t\t\topenings++\n\t\t} else {\n\t\t\tclosings++\n\t\t}\n\t\tif openings == closings && 2*closings > best {\n\t\t\tbest = 2 * closings\n\t\t} else if closings > openings {\n\t\t\topenings, closings = 0, 0\n\t\t}\n\t}\n\topenings, closings = 0, 0\n\tfor index := len(s) - 1; index >= 0; index-- {\n\t\tif s[index] == '(' {\n\t\t\topenings++\n\t\t} else {\n\t\t\tclosings++\n\t\t}\n\t\tif openings == closings && 2*openings > best {\n\t\t\tbest = 2 * openings\n\t\t} else if openings > closings {\n\t\t\topenings, closings = 0, 0\n\t\t}\n\t}\n\treturn best\n}\n",
        notes: [
          {
            match: 'best, openings, closings := 0, 0, 0',
            note: 'best length and the two counters',
            tone: 'pink',
            role: 'setup',
            why: 'Two counts replace the reference’s stack of positions: O(1) space, at the price of scanning twice.',
          },
          {
            match: 'for index := 0; index < len(s); index++',
            note: 'scan left → right',
            tone: 'orange',
            role: 'loop',
            why: 'Left to right catches every balanced piece that is not hurt by spare "(" — those need the second pass.',
          },
          {
            match: "if s[index] == '('",
            note: 'an open bracket?',
            tone: 'blue',
            role: 'compare',
            why: 'Each character bumps exactly one of the two counters.',
          },
          {
            match: 'openings++',
            note: '“(”: one more open',
            tone: 'blue',
            role: 'update',
            why: 'An open bracket waits for a partner to its right.',
          },
          {
            match: 'closings++',
            note: '“)”: one more close',
            tone: 'green',
            role: 'update',
            why: 'A close bracket partners some open bracket counted earlier — if there is one.',
          },
          {
            match: 'if openings == closings && 2*closings > best',
            note: 'equal counts: a balanced piece',
            tone: 'green',
            role: 'compare',
            why: 'Since the last restart every ( has its ); at index 8 that is 3 and 3, a piece 6 long.',
          },
          {
            match: 'best = 2 * closings',
            note: 'its length: 2 × closes',
            tone: 'pink',
            role: 'update',
            why: 'Each pair is two characters, so the piece is twice the close count.',
          },
          {
            match: '} else if closings > openings',
            note: 'a spare ): restart',
            tone: 'red',
            role: 'branch',
            why: 'The ) at index 2 has no partner, so no balanced piece can cross it.',
          },
          {
            match: 'openings, closings = 0, 0',
            note: 'both counters back to 0',
            tone: 'red',
            role: 'update',
            why: 'A fresh piece may start just after the spare ), so counting starts over.',
          },
          {
            match: 'openings, closings = 0, 0',
            note: 'fresh counters for the way back',
            tone: 'blue',
            role: 'setup',
            why: 'The back pass is a separate count; leftovers from the first pass would spoil it.',
          },
          {
            match: 'for index := len(s) - 1; index >= 0; index--',
            note: 'scan right → left',
            tone: 'orange',
            role: 'loop',
            why: 'In "(()" opens never drop to equal closes going forward; going backward the spare ( is what breaks, so the 2 is found.',
          },
          {
            match: "if s[index] == '('",
            note: 'an open bracket?',
            tone: 'blue',
            role: 'compare',
            why: 'Same counting as before, just walking the other way.',
          },
          {
            match: 'openings++',
            note: 'one more open',
            tone: 'blue',
            role: 'update',
            why: 'Going backward, ( is the partner that closes a piece.',
          },
          {
            match: 'closings++',
            note: 'one more close',
            tone: 'green',
            role: 'update',
            why: 'Going backward, ) is the one that waits for a partner.',
          },
          {
            match: 'if openings == closings && 2*openings > best',
            note: 'equal again: measure it',
            tone: 'green',
            role: 'compare',
            why: 'A balanced piece seen from the right; on this string it never beats 6.',
          },
          {
            match: 'best = 2 * openings',
            note: 'a longer piece from the right',
            tone: 'pink',
            role: 'update',
            why: 'Same measure: two characters per pair.',
          },
          {
            match: '} else if openings > closings',
            note: 'a spare (: restart',
            tone: 'red',
            role: 'branch',
            why: 'Mirror of the first pass: a ( with nothing to its right to close it ends every piece through it.',
          },
          {
            match: 'openings, closings = 0, 0',
            note: 'start counting over',
            tone: 'red',
            role: 'update',
            why: 'A new piece may start just left of the spare (.',
          },
          {
            match: 'return best',
            note: 'the longest balanced piece',
            tone: 'pink',
            role: 'result',
            why: 'Between them the two passes see every balanced piece: [[pink|6]] for "(())()".',
          },
        ],
        cost: {
          time: 'two walks over the text → O(n)',
          space: 'three numbers, however long the text → O(1)',
        },
      },
    },
  ],
};

export default spec;
