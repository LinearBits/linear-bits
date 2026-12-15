import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "16891" → true (the reference spec's card); also "16691" → false,
 * "1771" → false.
 * Trace from a Go run of the alternate (source walks from the back, writes slot len-1-source):
 *   16891: s[4] 1→1 slot 0; s[3] 9→6 slot 1; s[2] 8→8 slot 2; s[1] 6→9 slot 3;
 *          s[0] 1→1 slot 4 → rotated "16891" == s → true
 *   16691: builds 1, 6, 9, 9, 1 → "16991" != "16691" → false (slot 2 differs: 9 vs 6)
 *   1771:  s[3] 1→1 slot 0; s[2] 7 → default → false (slots 1..3 never written)
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-is-strobogrammatic-number',
  solution: {
    approachId: 'rotated-string-build',
    label: 'Rotated string build',
    file: 'variants/rotated-string-build.go',
  },
  title: 'Strobogrammatic by building the copy',
  kicker: 'Write the card out upside down, digit by digit, and see if it still matches',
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
        footer: 'This time: write out the turned card, then compare.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Check pairs, or build the copy?',
      tone: 'pink',
      body: [
        'The main way walks two fingers in from the ends, turns the front digit with a table, and checks it against the back digit. It stops at the first bad pair.',
        'This way writes out the whole [[orange|turned card]]: read s from the back, turn each digit, and put it in a new string. Then compare the copy with s. Both take O(n) time, but the copy costs n extra bytes.',
      ],
      note: 'A digit with no turned shape still stops the build early.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to test 16891',
        cards: [
          {
            title: 'Two fingers',
            lines: ['turn the front digit', 'match it with the back', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Turned copy',
            lines: ['read s from the back', 'turn every digit', 'compare copy with s'],
            value: 'O(n) space',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we build the turned copy.',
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
      note: 'This table is the switch in the code: 0, 1, 8 keep their value, 6 and 9 swap, and default means no turned shape.',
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
              { label: 'no shape', value: '2 3 4 5 7', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'Turn = reverse + flip',
      title: 'A turn reverses, then flips each digit',
      tone: 'orange',
      body: [
        'Turning the card 180° does two things at once: the digits come out in [[blue|reverse order]], and each digit is [[purple|flipped]].',
        'So the turned card is s read from the back, with every digit turned. If that copy equals s, the card is strobogrammatic.',
      ],
      scene: {
        kind: 'array',
        headline: 's = 16891 and its turned copy',
        rows: [
          { label: 's', values: [1, 6, 8, 9, 1] },
          { label: 'copy', values: ['', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'The card 16891. The copy row is still empty.',
          },
          {
            hint: 'Step 1: read s from the back: 1 9 8 6 1.',
            values: [
              [1, 6, 8, 9, 1],
              [1, 9, 8, 6, 1],
            ],
            links: [
              { from: [0, 4], to: [1, 0], tone: 'blue' },
              { from: [0, 0], to: [1, 4], tone: 'blue' },
            ],
          },
          {
            hint: 'Step 2: flip each digit. 9 becomes 6 and 6 becomes 9; 1 and 8 stay.',
            values: [
              [1, 6, 8, 9, 1],
              [1, 6, 8, 9, 1],
            ],
            marks: [
              { row: 1, from: 1, tone: 'purple', style: 'fill' },
              { row: 1, from: 3, tone: 'purple', style: 'fill' },
            ],
          },
          {
            hint: 'The copy reads 16891, box for box the same as s.',
            marks: [
              { row: 0, from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 4, tone: 'green', style: 'done' },
            ],
            say: { text: 'copy == s → strobogrammatic', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Build 16891',
      title: 'Build the turned copy of 16891',
      tone: 'green',
      body: [
        '[[blue|source]] starts on the last box of s and walks left. Each digit is turned by the switch and written into [[orange|rotated]] at slot len(s) − 1 − source.',
        'So s[4] goes to slot 0, s[3] to slot 1, and so on: the copy fills up from the front.',
      ],
      scene: {
        kind: 'array',
        headline: 'source walks back, rotated fills forward',
        rows: [
          { label: 's', values: [1, 6, 8, 9, 1] },
          { label: 'rotated', values: ['', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: rotated is 5 empty slots. source = 4, the last box of s.',
            pointers: [{ row: 0, at: 4, label: 'source', tone: 'blue' }],
          },
          {
            hint: 's[4] = 1 turns into 1. Write it in slot 5 − 1 − 4 = 0.',
            values: [
              [1, 6, 8, 9, 1],
              [1, '', '', '', ''],
            ],
            pointers: [
              { row: 0, at: 4, label: 'source', tone: 'blue' },
              { row: 1, at: 0, label: 'slot', tone: 'orange' },
            ],
            links: [{ from: [0, 4], to: [1, 0], tone: 'green', label: '1 → 1' }],
          },
          {
            hint: 's[3] = 9 turns into 6. Write it in slot 1.',
            values: [
              [1, 6, 8, 9, 1],
              [1, 6, '', '', ''],
            ],
            pointers: [
              { row: 0, at: 3, label: 'source', tone: 'blue' },
              { row: 1, at: 1, label: 'slot', tone: 'orange' },
            ],
            links: [{ from: [0, 3], to: [1, 1], tone: 'purple', label: '9 → 6' }],
          },
          {
            hint: 's[2] = 8 turns into 8. Write it in slot 2.',
            values: [
              [1, 6, 8, 9, 1],
              [1, 6, 8, '', ''],
            ],
            pointers: [
              { row: 0, at: 2, label: 'source', tone: 'blue' },
              { row: 1, at: 2, label: 'slot', tone: 'orange' },
            ],
            links: [{ from: [0, 2], to: [1, 2], tone: 'green' }],
            board: [{ label: 'turn', value: '8 → 8', tone: 'green' }],
          },
          {
            hint: 's[1] = 6 turns into 9. Write it in slot 3.',
            values: [
              [1, 6, 8, 9, 1],
              [1, 6, 8, 9, ''],
            ],
            pointers: [
              { row: 0, at: 1, label: 'source', tone: 'blue' },
              { row: 1, at: 3, label: 'slot', tone: 'orange' },
            ],
            links: [{ from: [0, 1], to: [1, 3], tone: 'purple', label: '6 → 9' }],
          },
          {
            hint: 's[0] = 1 turns into 1. Write it in slot 4. The copy is full.',
            values: [
              [1, 6, 8, 9, 1],
              [1, 6, 8, 9, 1],
            ],
            pointers: [
              { row: 0, at: 0, label: 'source', tone: 'blue' },
              { row: 1, at: 4, label: 'slot', tone: 'orange' },
            ],
            links: [{ from: [0, 0], to: [1, 4], tone: 'green', label: '1 → 1' }],
          },
          {
            hint: 'Compare: rotated "16891" == s "16891". Equal, so the answer is true!',
            marks: [
              { row: 0, from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'rotated', value: '16891', tone: 'orange' },
              { label: 's', value: '16891', tone: 'blue' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
            say: { text: '16891 upside down is still 16891', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'middle-trap',
      label: 'A bad middle',
      title: 'The copy shows the bad middle',
      tone: 'orange',
      body: [
        'Try [[orange|16691]]. Every digit can be turned, so the copy gets built all the way: 1, 6, 9, 9, 1.',
        'But the middle 6 turned into a 9, so the copy reads 16991, not 16691. The final compare says **false**.',
      ],
      scene: {
        kind: 'array',
        headline: 's = 16691',
        rows: [
          { label: 's', values: [1, 6, 6, 9, 1] },
          { label: 'rotated', values: ['', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: source = 4, rotated is empty.',
            pointers: [{ row: 0, at: 4, label: 'source', tone: 'blue' }],
          },
          {
            hint: 's[4] = 1 → 1 in slot 0, then s[3] = 9 → 6 in slot 1.',
            values: [
              [1, 6, 6, 9, 1],
              [1, 6, '', '', ''],
            ],
            pointers: [{ row: 0, at: 3, label: 'source', tone: 'blue' }],
            links: [
              { from: [0, 4], to: [1, 0], tone: 'green' },
              { from: [0, 3], to: [1, 1], tone: 'purple' },
            ],
          },
          {
            hint: 's[2] = 6, the middle, turns into 9. Write it in slot 2.',
            values: [
              [1, 6, 6, 9, 1],
              [1, 6, 9, '', ''],
            ],
            pointers: [
              { row: 0, at: 2, label: 'source', tone: 'blue' },
              { row: 1, at: 2, label: 'slot', tone: 'orange' },
            ],
            links: [{ from: [0, 2], to: [1, 2], tone: 'purple' }],
            board: [{ label: 'turn', value: '6 → 9', tone: 'purple' }],
          },
          {
            hint: 's[1] = 6 → 9 in slot 3, then s[0] = 1 → 1 in slot 4.',
            values: [
              [1, 6, 6, 9, 1],
              [1, 6, 9, 9, 1],
            ],
            pointers: [{ row: 0, at: 0, label: 'source', tone: 'blue' }],
            links: [
              { from: [0, 1], to: [1, 3], tone: 'purple' },
              { from: [0, 0], to: [1, 4], tone: 'green' },
            ],
          },
          {
            hint: 'Compare: "16991" vs "16691". Slot 2 differs, 9 ≠ 6, so the answer is false.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 0, from: 3, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 3, to: 4, tone: 'green', style: 'done' },
              { row: 0, from: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'rotated', value: '16991', tone: 'orange' },
              { label: 's', value: '16691', tone: 'blue' },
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
        '[[red|1771]] starts fine: s[3] = 1 turns into 1. Then source reaches a 7, which has no turned shape.',
        'No case matches, so the switch falls to **default** and returns false at once. The rest of the copy is never built.',
      ],
      scene: {
        kind: 'array',
        headline: 's = 1771',
        rows: [
          { label: 's', values: [1, 7, 7, 1] },
          { label: 'rotated', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: source = 3, rotated is empty.',
            pointers: [{ row: 0, at: 3, label: 'source', tone: 'blue' }],
          },
          {
            hint: 's[3] = 1 turns into 1. Write it in slot 0.',
            values: [
              [1, 7, 7, 1],
              [1, '', '', ''],
            ],
            pointers: [
              { row: 0, at: 3, label: 'source', tone: 'blue' },
              { row: 1, at: 0, label: 'slot', tone: 'orange' },
            ],
            links: [{ from: [0, 3], to: [1, 0], tone: 'green', label: '1 → 1' }],
          },
          {
            hint: 's[2] = 7: no case matches, so default returns false right away.',
            pointers: [{ row: 0, at: 2, label: 'source', tone: 'blue' }],
            marks: [
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 1, from: 1, to: 3, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 's[2]', value: '7', tone: 'blue' },
              { label: 'turned', value: '✗ no shape', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
            say: { text: 'three slots are never written', tone: 'faint' },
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
        '[[green|16891]]: the copy reads 16891, equal to s → true. [[orange|16691]]: the copy reads 16991 → false. [[red|1771]]: a 7 cannot turn → false before the copy is done.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Upside-down results',
        cards: [
          {
            title: '16891',
            lines: ['copy reads 16891', 'equals s'],
            value: 'true',
            tone: 'green',
            icon: 'cards',
          },
          {
            title: '16691',
            lines: ['copy reads 16991', 'middle 6 → 9'],
            value: 'false',
            tone: 'orange',
            icon: 'cards',
          },
          {
            title: '1771',
            lines: ['7 cannot turn', 'stops at once'],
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
        'rotated is the empty copy. The loop walks source from the back, turns each digit with the switch, and writes it at slot len(s) − 1 − source. Last, the whole copy is compared with s.',
      ],
      note: 'The default case is the early exit: a digit with no turned shape ends it at once.',
      scene: {
        kind: 'code',
        code: "func isStrobogrammaticNumber(s string) bool {\n\trotated := make([]byte, len(s))\n\tfor source := len(s) - 1; source >= 0; source-- {\n\t\tvar value byte\n\t\tswitch s[source] {\n\t\tcase '0', '1', '8':\n\t\t\tvalue = s[source]\n\t\tcase '6':\n\t\t\tvalue = '9'\n\t\tcase '9':\n\t\t\tvalue = '6'\n\t\tdefault:\n\t\t\treturn false\n\t\t}\n\t\trotated[len(s)-1-source] = value\n\t}\n\treturn string(rotated) == s\n}\n",
        notes: [
          {
            match: 'rotated := make([]byte, len(s))',
            note: 'empty slots for the turned copy',
            tone: 'orange',
            role: 'setup',
            why: 'This method builds the whole turned card, so it needs a second row as long as s.',
          },
          {
            match: 'for source := len(s) - 1; source >= 0; source--',
            note: 'read s from the back',
            tone: 'blue',
            role: 'loop',
            why: 'Turning the card puts the last digit first, so s is read back to front.',
          },
          {
            match: 'var value byte',
            note: 'the turned digit',
            tone: 'blue',
            role: 'setup',
            why: 'Each case below fills in what this digit looks like upside down.',
          },
          {
            match: 'switch s[source]',
            note: 'what does this digit turn into?',
            tone: 'green',
            role: 'branch',
            why: 'The switch is the turn table: only 0, 1, 6, 8, 9 have a turned shape.',
          },
          {
            match: "case '0', '1', '8':",
            note: '0, 1, 8 turn into themselves',
            tone: 'green',
            role: 'branch',
            why: 'These three look the same upside down.',
          },
          {
            match: 'value = s[source]',
            note: 'keep the same digit',
            tone: 'green',
            role: 'update',
            why: 'An 8 stays an 8.',
          },
          {
            match: "case '6':",
            note: '6 turns into 9',
            tone: 'purple',
            role: 'branch',
            why: '6 and 9 are each other’s turned shape.',
          },
          {
            match: "value = '9'",
            note: 'write a 9',
            tone: 'purple',
            role: 'update',
            why: 'In 16891, the 6 becomes the 9 in slot 3.',
          },
          {
            match: "case '9':",
            note: '9 turns into 6',
            tone: 'purple',
            role: 'branch',
            why: 'The other half of the swap pair.',
          },
          {
            match: "value = '6'",
            note: 'write a 6',
            tone: 'purple',
            role: 'update',
            why: 'In 16891, the 9 becomes the 6 in slot 1.',
          },
          {
            match: 'default:',
            note: 'no turned shape: false at once',
            tone: 'red',
            role: 'guard',
            why: 'A 7 has no upside-down digit, so the card can never match.',
          },
          {
            match: 'return false',
            note: 'stop building',
            tone: 'red',
            role: 'result',
            why: '"1771" stops at the first 7; the rest of the copy is never built.',
          },
          {
            match: 'rotated[len(s)-1-source] = value',
            note: 'write it in the next slot',
            tone: 'orange',
            role: 'store',
            why: 'Reading from the back but writing from the front is what reverses the order.',
          },
          {
            match: 'return string(rotated) == s',
            note: 'does the copy equal s?',
            tone: 'green',
            role: 'result',
            why: 'One compare at the end checks every pair, but a bad middle (16691) is only seen after the full build.',
          },
        ],
        cost: {
          time: 'one pass to build, one compare → O(n)',
          space: 'the turned copy, n bytes → O(n)',
        },
      },
    },
  ],
};

export default spec;
