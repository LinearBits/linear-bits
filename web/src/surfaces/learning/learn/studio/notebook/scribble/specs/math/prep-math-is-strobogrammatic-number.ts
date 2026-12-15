import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "16891" → true. Also "16691" → false, "1771" → false.
 * Trace from the catalog solution:
 *   16891: lo=0 hi=4 '1'→'1' vs '1' ok; lo=1 hi=3 '6'→'9' vs '9' ok;
 *          lo=2 hi=2 '8'→'8' vs '8' ok; lo=3 > hi=1 → true
 *   16691: pairs 0/4 and 1/3 ok; lo=2 hi=2 '6'→'9' vs '6' → false
 *   1771:  lo=0 hi=3 '1'→'1' ok; lo=1 hi=2 '7' is not in the map (!ok) → false
 * Rotating 16891 by 180°: reverse the order, turn each digit: 1 9 8 6 1 → 1 6 8 9 1.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-is-strobogrammatic-number',
  title: 'How Strobogrammatic Number works',
  kicker: 'Turn a number card upside down: does it still say the same thing?',
  steps: [
    {
      id: 'story',
      label: 'The upside-down card',
      title: 'Turn the card upside down',
      tone: 'teal',
      body: [
        'A card on the table says [[teal|16891]]. Your friend sits on the other side, so they see it turned **upside down** (a 180° turn).',
        'Do they read the same number you do? A number that survives the turn is called **strobogrammatic**.',
      ],
      note: 'The digits are given as a string, like "16891".',
      scene: {
        kind: 'story',
        headline: 'Does 16891 look the same upside down?',
        props: [
          { icon: 'cards', label: 'You see', sub: '16891', tone: 'teal' },
          { icon: 'person', label: 'Friend opposite', sub: 'sees it turned', tone: 'orange' },
          { icon: 'magnifier', label: 'Same number?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'turn 180°', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Turned digits must still be real digits.',
      },
    },
    {
      id: 'turn-table',
      label: 'Which digits turn?',
      title: 'Only five digits survive the turn',
      tone: 'purple',
      body: [
        'Turn each digit upside down. [[green|0, 1 and 8]] stay themselves. [[purple|6 and 9]] swap into each other.',
        'The rest, 2, 3, 4, 5 and 7, turn into squiggles that are not digits at all.',
      ],
      note: 'This little table is the pairs map in the code.',
      scene: {
        kind: 'array',
        headline: 'Each digit, turned upside down',
        showIndex: false,
        rows: [
          { label: 'digit', values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
          { label: 'turned', values: ['', '', '', '', '', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'The ten digits. Turn each one 180°.',
          },
          {
            hint: '0, 1, 8 turn into themselves. 6 becomes 9 and 9 becomes 6. The rest are ✗.',
            values: [
              [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
              [0, 1, '✗', '✗', '✗', '✗', 9, '✗', 8, 6],
            ],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 8, tone: 'green', style: 'fill' },
              { row: 1, from: 6, tone: 'purple', style: 'fill' },
              { row: 1, from: 9, tone: 'purple', style: 'fill' },
              { row: 1, from: 2, to: 5, tone: 'red', style: 'cross' },
              { row: 1, from: 7, tone: 'red', style: 'cross' },
            ],
            hops: [{ row: 0, from: 6, to: 9, tone: 'purple', label: 'swap', both: true }],
            board: [
              { label: 'self', value: '0 1 8', tone: 'green' },
              { label: 'swap', value: '6 ↔ 9', tone: 'purple' },
              { label: 'broken', value: '2 3 4 5 7', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Copy or pairs?',
      title: 'Build the turned copy, or check pairs?',
      tone: 'red',
      body: [
        'The obvious way: build the whole upside-down number (turn every digit and reverse the order), then compare it with the original. That needs a second string.',
        'The smart way: a turn sends the **first** digit to the **last** spot. So just check the pairs from the outside in with [[blue|two fingers]].',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to test 16891',
        cards: [
          {
            title: 'Turned copy',
            lines: ['turn and reverse all 5', 'store a second string', 'then compare it all'],
            value: '2 passes',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Two fingers',
            lines: ['check outer pair first', 'walk in to the middle', 'stop at a bad pair'],
            value: '3 checks',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'pairs',
      label: 'Outer pairs',
      title: 'A turn swaps the ends',
      tone: 'orange',
      body: [
        'When the card turns, the digit at the [[blue|front]] lands at the [[orange|back]], upside down. So the front digit, **turned**, must equal the back digit.',
        'Pair the digits from the outside in. A middle digit pairs with itself, so it must turn into itself.',
      ],
      scene: {
        kind: 'array',
        headline: '16891: the pairs that must match',
        rows: [{ label: 's', values: [1, 6, 8, 9, 1] }],
        frames: [
          {
            hint: 'The card 16891. Five digits: two pairs and a middle.',
          },
          {
            hint: 'Pairs: spot 0 with spot 4, spot 1 with spot 3. Spot 2 is the middle.',
            hops: [
              { from: 0, to: 4, tone: 'green', both: true },
              { from: 1, to: 3, tone: 'green', both: true },
            ],
            board: [{ label: 'pairs', value: '1 ↔ 1, 6 ↔ 9', tone: 'green' }],
            marks: [{ from: 2, tone: 'purple', style: 'ring' }],
            say: { text: 'turned front digit = back digit', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Check 16891',
      title: 'Walk two fingers to the middle',
      tone: 'green',
      body: [
        'Finger [[blue|lo]] starts at the front, finger [[orange|hi]] at the back. Turn the digit under lo with the map: it must equal the digit under hi.',
        'If it does, both fingers step inward. Keep going while lo ≤ hi, so the middle digit gets checked too.',
      ],
      scene: {
        kind: 'array',
        headline: 's = 16891',
        rows: [{ label: 's', values: [1, 6, 8, 9, 1] }],
        frames: [
          {
            hint: 'Start: lo = 0, hi = 4.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 4, label: 'hi', tone: 'orange' },
            ],
          },
          {
            hint: 's[lo] = 1 turns into 1, and s[hi] = 1. Match: step both fingers in.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 4, label: 'hi', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 4, tone: 'green', label: '1 → 1' }],
            board: [
              { label: 's[lo]', value: '1', tone: 'blue' },
              { label: 'turned', value: '1' },
              { label: 's[hi]', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'lo = 1, hi = 3: s[lo] = 6 turns into 9, and s[hi] = 9. Match!',
            pointers: [
              { at: 1, label: 'lo', tone: 'blue' },
              { at: 3, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            hops: [{ from: 1, to: 3, tone: 'green', label: '6 → 9' }],
            board: [
              { label: 's[lo]', value: '6', tone: 'blue' },
              { label: 'turned', value: '9' },
              { label: 's[hi]', value: '9', tone: 'orange' },
            ],
          },
          {
            hint: 'lo = hi = 2: the middle. 8 turns into 8, itself. Match!',
            pointers: [
              { at: 2, label: 'lo', tone: 'blue' },
              { at: 2, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
              { from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 's[lo]', value: '8', tone: 'blue' },
              { label: 'turned', value: '8' },
              { label: 's[hi]', value: '8', tone: 'orange' },
            ],
          },
          {
            hint: 'lo = 3, hi = 1: the fingers crossed, so every pair matched. true!',
            pointers: [
              { at: 3, label: 'lo', tone: 'blue' },
              { at: 1, label: 'hi', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'answer', value: 'true', tone: 'green' }],
            say: { text: '16891 upside down is still 16891', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'middle-trap',
      label: 'A bad middle',
      title: 'The middle digit must turn into itself',
      tone: 'orange',
      body: [
        'Try [[orange|16691]]. Both outer pairs match, just like before. But the middle 6 turns into a 9, and the middle spot is its own partner.',
        'Upside down this card reads 16991, so the answer is **false**.',
      ],
      scene: {
        kind: 'array',
        headline: 's = 16691',
        rows: [{ label: 's', values: [1, 6, 6, 9, 1] }],
        frames: [
          {
            hint: 'Start: lo = 0, hi = 4.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 4, label: 'hi', tone: 'orange' },
            ],
          },
          {
            hint: 'Pairs 1 ↔ 1 and 6 ↔ 9 both match. The fingers reach the middle: lo = hi = 2.',
            pointers: [
              { at: 2, label: 'lo', tone: 'blue' },
              { at: 2, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 's[lo] = 6 turns into 9, but s[hi] is this same 6. No match: false.',
            pointers: [
              { at: 2, label: 'lo', tone: 'blue' },
              { at: 2, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 's[lo]', value: '6', tone: 'blue' },
              { label: 'turned', value: '9' },
              { label: 's[hi]', value: '6', tone: 'orange' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'broken-digit',
      label: 'A broken digit',
      title: 'A digit with no turned shape',
      tone: 'red',
      body: [
        '[[red|1771]] reads the same backwards, but that is not enough. The outer 1s match, then lo lands on a 7.',
        'A 7 has **no** entry in the map, so there is nothing to compare: answer false at once.',
      ],
      scene: {
        kind: 'array',
        headline: 's = 1771',
        rows: [{ label: 's', values: [1, 7, 7, 1] }],
        frames: [
          {
            hint: 'lo = 0, hi = 3: 1 turns into 1, and s[hi] = 1. Match.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 3, label: 'hi', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 3, tone: 'green', label: '1 → 1' }],
          },
          {
            hint: 'lo = 1, hi = 2: 7 is not in the map (ok is false). Return false.',
            pointers: [
              { at: 1, label: 'lo', tone: 'blue' },
              { at: 2, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 3, tone: 'green', style: 'done' },
              { from: 1, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 's[lo]', value: '7', tone: 'blue' },
              { label: 'turned', value: '✗ not a digit', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'Read the three cards',
      tone: 'pink',
      body: [
        '[[green|16891]]: every pair turns into its partner → true. [[orange|16691]]: the middle 6 turns into 9 → false. [[red|1771]]: a 7 cannot turn → false.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Upside-down results',
        cards: [
          {
            title: '16891',
            lines: ['1↔1, 6↔9', 'middle 8 → 8', 'fingers cross'],
            value: 'true',
            tone: 'green',
            icon: 'cards',
          },
          {
            title: '16691',
            lines: ['outer pairs fine', 'middle 6 → 9 ≠ 6'],
            value: 'false',
            tone: 'orange',
            icon: 'cards',
          },
          {
            title: '1771',
            lines: ['outer 1s fine', '7 cannot turn'],
            value: 'false',
            tone: 'red',
            icon: 'cards',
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
        'pairs is the turn table. lo and hi are the two fingers. Each loop turns s[lo] and compares it with s[hi], then steps both fingers inward.',
      ],
      note: 'lo <= hi (not lo < hi) is what makes the middle digit get checked.',
      scene: {
        kind: 'code',
        code: "func isStrobogrammaticNumber(s string) bool {\n\tpairs := map[byte]byte{'0': '0', '1': '1', '6': '9', '8': '8', '9': '6'}\n\tlo, hi := 0, len(s)-1\n\tfor lo <= hi {\n\t\tmapped, ok := pairs[s[lo]]\n\t\tif !ok || mapped != s[hi] {\n\t\t\treturn false\n\t\t}\n\t\tlo++\n\t\thi--\n\t}\n\treturn true\n}\n",
        notes: [
          {
            match: 'pairs := map[byte]byte{',
            note: 'the turn table: 0 1 8 self, 6↔9',
            tone: 'purple',
            role: 'setup',
            why: 'Only five digits survive the turn; anything missing from this table, like 7, cannot be turned.',
          },
          {
            match: 'lo, hi := 0, len(s)-1',
            note: 'one finger at each end',
            tone: 'blue',
            role: 'setup',
            why: 'A turn sends the front digit to the back, so pairs are checked from the outside in.',
          },
          {
            match: 'for lo <= hi',
            note: '≤ so the middle is checked',
            tone: 'green',
            role: 'loop',
            why: 'With an odd length the middle digit is its own partner; ≤ makes sure it is tested, which catches 16691.',
          },
          {
            match: 'mapped, ok := pairs[s[lo]]',
            note: 'turn the front digit',
            tone: 'blue',
            role: 'lookup',
            why: 'ok tells us whether the digit has an upside-down shape at all.',
          },
          {
            match: 'if !ok || mapped != s[hi]',
            note: 'no turned shape, or no match',
            tone: 'red',
            role: 'compare',
            why: 'The turned front digit must equal the back digit: 6 turns to 9, matching the 9 near the end of 16891.',
          },
          {
            match: 'return false',
            note: 'the card reads differently',
            tone: 'red',
            role: 'result',
            why: 'One bad pair is enough to spoil the whole card, so stop right away.',
          },
          {
            match: 'lo++',
            note: 'front finger steps in',
            tone: 'orange',
            role: 'move',
            why: 'This pair is fine, so move on to the next pair inward.',
          },
          {
            match: 'hi--',
            note: 'back finger steps in too',
            tone: 'orange',
            role: 'move',
            why: 'Both fingers move together so they always point at partner spots.',
          },
          {
            match: 'return true',
            note: 'every pair matched',
            tone: 'green',
            role: 'result',
            why: 'The fingers crossed without a mismatch, so the card reads the same upside down.',
          },
        ],
        cost: {
          time: 'each pair checked once → O(n)',
          space: 'a 5-entry map → O(1)',
        },
      },
    },
  ],
};

export default spec;
