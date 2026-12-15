import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): s = "  -42ab" → -42 (␣ marks a space).
 * The Go variant, run instrumented:
 *   skip spaces at 0, 1; '-' at 2 → sign = -1, limit = minInt = -2147483648, index = 3.
 *   i=3 digit 4: room (limit + 4) / 10 = -214748364, 0 is not below it → result = 0*10 - 4 = -4
 *   i=4 digit 2: room -214748364, -4 is not below it → result = -4*10 - 2 = -42
 *   i=5 'a' stops; sign is -1 → return result = -42 (no flip).
 * Overflow: "3000000000": sign 1, limit = -2147483647; nine digits → result -300000000;
 *   i=9 digit 0: room (-2147483647 + 0) / 10 = -214748364; -300000000 is below → return 2147483647.
 * Bottom edge: "-2147483648": limit -2147483648; after i=9 result -214748364;
 *   i=10 digit 8: room (-2147483648 + 8) / 10 = -214748364, not below → result -2147483648 exactly.
 *   (The reference builds +214748364, fails its room check on the 8 and clamps to the same value.)
 * Edge cases run: "   " → 0, "ab12" → 0 (stops at index 0), "-3000000000" → -2147483648.
 */

const label = ['␣', '␣', '-', '4', '2', 'a', 'b'];
const big = [3, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const edge = ['-', '2', '1', '4', '7', '4', '8', '3', '6', '4', '8'];

const spec: ScribbleSpec = {
  itemId: 'prep-math-convert-string-to-integer',
  solution: {
    approachId: 'negative-accumulator-parser',
    label: 'Negative accumulator parser',
    file: 'variants/negative-accumulator-parser.go',
  },
  title: 'String to Integer, counting below zero',
  kicker: 'Build the number on the negative side, where the counter has one more spot',
  steps: [
    {
      id: 'story',
      label: 'The smudged tag',
      title: 'What number does this tag start with?',
      tone: 'teal',
      body: [
        'A shop robot reads price tags. One tag says **“  -42ab”**: two spaces, a minus sign, the digits 4 and 2, then smudged letters.',
        'The robot must turn the start of the tag into a real number: [[green|-42]]. And it must never print a number bigger than its 32-bit counter can hold.',
      ],
      note: 'A 32-bit counter holds numbers from −2147483648 to 2147483647. Anything past that gets clamped to the edge.',
      scene: {
        kind: 'story',
        headline: 'Read the number at the start',
        props: [
          { icon: 'ticket', label: 'Price tag', sub: '“␣␣-42ab”', tone: 'orange' },
          { icon: 'robot', label: 'Tag reader', sub: 'left to right', tone: 'blue' },
          { icon: 'coin', label: 'Number', sub: 'a real int', tone: 'green', badge: '-42' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'read', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'build', tone: 'faint', dashed: true },
        ],
        footer: 'This time: the digits are built below zero.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count up, or count down?',
      tone: 'pink',
      body: [
        'The main way builds the digits as a **positive** number, 4 then 42, checks for room under 2147483647, and puts the sign on at the end.',
        'This way builds them [[purple|below zero]]: −4, then −42. A minus sign keeps the result as it is; a plus sign flips it once at the end. The room check watches the bottom edge instead of the top.',
      ],
      note: 'Same speed, same answers. The difference shows at the very edge: −2147483648.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to build the digits',
        cards: [
          {
            title: 'Count up',
            lines: ['build 4, then 42', 'room under the top edge', 'put the sign on last'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Count down',
            lines: ['build −4, then −42', 'room above the bottom edge', 'flip only for a + sign'],
            value: 'O(n)',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Here we follow counting down.',
      },
    },
    {
      id: 'lopsided',
      label: 'One more below',
      title: 'The counter has one more spot below zero',
      tone: 'purple',
      body: [
        'A 32-bit counter holds numbers from [[blue|−2147483648]] up to [[orange|2147483647]]. The bottom edge is one step further from zero than the top.',
        'So 2147483648 fits as a negative number but not as a positive one. Built below zero, **every** answer fits on the way there, even the bottom edge itself.',
      ],
      note: 'The code calls the two edges minInt and maxInt.',
      scene: {
        kind: 'array',
        headline: 'The two edges of a 32-bit counter',
        showIndex: false,
        rows: [{ label: 'counter', values: ['min', '0', 'max'] }],
        frames: [
          {
            hint: 'Three spots on the counter: the bottom edge, zero, and the top edge.',
            board: [
              { label: 'min', value: '−2147483648', tone: 'blue' },
              { label: 'max', value: '2147483647', tone: 'orange' },
            ],
          },
          {
            hint: 'From 0 down to min is 2147483648 steps; from 0 up to max only 2147483647.',
            marks: [
              { from: 0, tone: 'blue', style: 'ring' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'room below', value: '2147483648', tone: 'blue' },
              { label: 'room above', value: '2147483647', tone: 'orange' },
            ],
            say: { text: 'build below zero: there is more room', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Read the tag',
      title: 'One finger walks the tag, below zero',
      tone: 'blue',
      body: [
        'Finger [[blue|i]] skips the spaces and notes the sign. A minus sign sets **limit** to the bottom edge, −2147483648.',
        'Each digit: first the room check, then **result × 10 − digit**. The old digits shift one place left and the new one is pushed below zero.',
      ],
      note: 'Room check: result must not be below (limit + digit) / 10. Go’s / rounds toward zero.',
      scene: {
        kind: 'array',
        headline: 'Reading “␣␣-42ab”',
        rows: [
          { label: 'tag', values: label },
          { label: 'result', values: [0], showIndex: false },
        ],
        frames: [
          {
            hint: 'i starts at 0. sign is +1 and result is 0 until we learn more.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            board: [
              { label: 'sign', value: '+1' },
              { label: 'result', value: '0' },
            ],
          },
          {
            hint: 'Two spaces: skip them. i stops at index 2, the minus sign.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, to: 1, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'sign', value: '+1' },
              { label: 'result', value: '0' },
            ],
          },
          {
            hint: 'A minus sign: sign = −1 and limit = −2147483648. i moves on to index 3.',
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'sign', value: '−1', tone: 'orange' },
              { label: 'limit', value: '−2147483648', tone: 'blue' },
              { label: 'result', value: '0' },
            ],
          },
          {
            hint: 'Digit 4: room is (limit + 4) / 10 = −214748364. 0 is fine, so result = −4.',
            values: [label, [-4]],
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 3], to: [1, 0], tone: 'green', label: '−4' }],
            board: [
              { label: 'sign', value: '−1', tone: 'orange' },
              { label: 'check', value: '0 ≥ −214748364 ✓' },
              { label: 'result', value: '0 × 10 − 4 = −4', tone: 'green' },
            ],
          },
          {
            hint: 'Digit 2: room is −214748364 again. −4 is fine, so result = −4 × 10 − 2 = −42.',
            values: [label, [-42]],
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, to: 4, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 4], to: [1, 0], tone: 'green', label: '−2' }],
            board: [
              { label: 'sign', value: '−1', tone: 'orange' },
              { label: 'check', value: '−4 ≥ −214748364 ✓' },
              { label: 'result', value: '−4 × 10 − 2 = −42', tone: 'green' },
            ],
          },
          {
            hint: '“a” is not a digit: stop reading. The “ab” is never looked at again.',
            pointers: [{ at: 5, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, to: 4, tone: 'green', style: 'fill' },
              { from: 5, to: 6, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'sign', value: '−1', tone: 'orange' },
              { label: 'result', value: '−42' },
            ],
          },
          {
            hint: 'sign is −1, so result is already the answer: −42. No flip needed.',
            marks: [
              { from: 3, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'gives', value: '−42', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'overflow',
      label: 'Too many digits',
      title: 'The tag “3000000000” is too big',
      tone: 'pink',
      body: [
        'No sign means a plus sign, so limit is **−2147483647**, the mirror of the top edge. Nine digits go in fine: result reaches −300000000.',
        'The tenth digit is 0. The room is (−2147483647 + 0) / 10 = −214748364, and result is further below zero than that. So the robot [[pink|clamps]] to 2147483647.',
      ],
      scene: {
        kind: 'array',
        headline: 'Ten digits, one counter',
        rows: [{ label: 'tag', values: big }],
        frames: [
          {
            hint: 'Ten digits and no sign: sign = +1, so limit = −2147483647.',
            pointers: [{ at: 0, label: 'i', tone: 'pink' }],
            board: [
              { label: 'limit', value: '−2147483647' },
              { label: 'result', value: '0' },
            ],
          },
          {
            hint: 'Nine digits read, every room check passed: result is −300000000.',
            pointers: [{ at: 8, label: 'i', tone: 'pink' }],
            marks: [{ from: 0, to: 8, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'limit', value: '−2147483647' },
              { label: 'result', value: '−300000000', tone: 'green' },
            ],
          },
          {
            hint: 'Digit 10: result −300000000 is below the room, −214748364. Clamp!',
            pointers: [{ at: 9, label: 'i', tone: 'pink' }],
            marks: [
              { from: 0, to: 8, tone: 'green', style: 'bracket' },
              { from: 9, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'result', value: '−300000000', tone: 'red' },
              { label: 'room', value: '−214748364' },
              { label: 'gives', value: '2147483647', tone: 'pink' },
            ],
            say: { text: 'too big: give the biggest 32-bit number', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'bottom-edge',
      label: 'The bottom edge',
      title: 'The tag “-2147483648” just fits',
      tone: 'teal',
      body: [
        'Counting up, this tag would need +2147483648 before the sign goes on, one more than the top edge. The main way only gets the right answer here by **clamping**.',
        'Counting down, the number simply [[teal|fits]]: the last room check passes, and result lands exactly on −2147483648.',
      ],
      note: 'With a plus sign, “2147483648” fails that same last check and clamps to 2147483647.',
      scene: {
        kind: 'array',
        headline: 'Reading the bottom edge itself',
        rows: [{ label: 'tag', values: edge }],
        frames: [
          {
            hint: 'A minus sign: sign = −1 and limit = −2147483648.',
            pointers: [{ at: 0, label: 'i', tone: 'teal' }],
            marks: [{ from: 0, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'limit', value: '−2147483648', tone: 'blue' },
              { label: 'result', value: '0' },
            ],
          },
          {
            hint: 'Nine digits in, every room check passed: result = −214748364.',
            pointers: [{ at: 9, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'orange', style: 'ring' },
              { from: 1, to: 9, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'limit', value: '−2147483648', tone: 'blue' },
              { label: 'result', value: '−214748364', tone: 'green' },
            ],
          },
          {
            hint: 'Last digit 8: room is (−2147483648 + 8) / 10 = −214748364. result is not below it ✓',
            pointers: [{ at: 10, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'orange', style: 'ring' },
              { from: 1, to: 9, tone: 'green', style: 'bracket' },
              { from: 10, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'room', value: '−214748364' },
              { label: 'result', value: '−214748364', tone: 'green' },
            ],
          },
          {
            hint: 'result = −214748364 × 10 − 8 = −2147483648. It fits exactly; sign −1 keeps it.',
            marks: [
              { from: 0, tone: 'orange', style: 'ring' },
              { from: 1, to: 10, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'gives', value: '−2147483648', tone: 'teal' }],
            say: { text: 'no clamp needed: the bottom edge fits', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Odd tags',
      title: 'Tags with nothing to read',
      tone: 'yellow',
      body: [
        'If the tag is only spaces, the finger runs off the end: answer **0**.',
        'If the first thing after the spaces and sign is not a digit, no digit is ever read, so result stays 0. A minus sign on a huge number clamps to the [[blue|bottom]] edge.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Three odd tags, three answers',
        cards: [
          {
            title: '“␣␣␣”',
            lines: ['only spaces', 'runs off the end', 'nothing to read'],
            value: '0',
            tone: 'yellow',
          },
          {
            title: '“ab12”',
            lines: ['junk comes first', 'stops at once', 'never sees 12'],
            value: '0',
            tone: 'orange',
          },
          {
            title: '“-3000000000”',
            lines: ['too far below', 'sign is −1', 'clamp to bottom'],
            value: 'min',
            tone: 'blue',
          },
        ],
        footer: 'min = −2147483648, one further from zero than max.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The tag says −42',
      tone: 'green',
      body: [
        'The robot skipped two spaces, kept the minus sign, built −4 then −42, and stopped at the smudge.',
        'With a minus sign there was nothing left to flip, so “  -42ab” becomes [[green|−42]].',
      ],
      scene: {
        kind: 'array',
        headline: 'What the robot kept',
        rows: [{ label: 'tag', values: label }],
        frames: [
          {
            hint: 'The sign and the two digits make the number. The rest was skipped.',
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
              { from: 5, to: 6, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '−42', tone: 'green' }],
            say: { text: 'spaces skipped, digits built below zero ✓', tone: 'green' },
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
        'limit picks the edge for the sign. The digit loop runs the room check before every step and builds result below zero; only a plus sign flips it at the end.',
      ],
      scene: {
        kind: 'code',
        code: "func convertStringToInteger(s string) int {\n\tindex := 0\n\tfor index < len(s) && s[index] == ' ' {\n\t\tindex++\n\t}\n\tif index == len(s) {\n\t\treturn 0\n\t}\n\tsign := 1\n\tif s[index] == '-' {\n\t\tsign = -1\n\t\tindex++\n\t} else if s[index] == '+' {\n\t\tindex++\n\t}\n\tconst maxInt = 1<<31 - 1\n\tconst minInt = -maxInt - 1\n\tlimit := minInt\n\tif sign == 1 {\n\t\tlimit = -maxInt\n\t}\n\tresult := 0\n\tfor index < len(s) && s[index] >= '0' && s[index] <= '9' {\n\t\tdigit := int(s[index] - '0')\n\t\tif result < (limit+digit)/10 {\n\t\t\tif sign == 1 {\n\t\t\t\treturn maxInt\n\t\t\t}\n\t\t\treturn minInt\n\t\t}\n\t\tresult = result*10 - digit\n\t\tindex++\n\t}\n\tif sign == 1 {\n\t\treturn -result\n\t}\n\treturn result\n}\n",
        notes: [
          {
            match: 'index := 0',
            note: 'the finger starts at the left',
            tone: 'purple',
            role: 'setup',
            why: 'The tag is read once, left to right, by one moving index.',
          },
          {
            match: "for index < len(s) && s[index] == ' '",
            note: 'skip the spaces',
            tone: 'purple',
            role: 'loop',
            why: 'Leading spaces are allowed but mean nothing, so the finger walks past them.',
          },
          {
            match: 'index++',
            note: 'step past one space',
            tone: 'purple',
            role: 'move',
            why: 'In "  -42ab" the finger moves from 0 to 2.',
          },
          {
            match: 'if index == len(s)',
            note: 'only spaces: nothing to read',
            tone: 'yellow',
            role: 'guard',
            why: 'A tag of only spaces has no number, and reading s[index] next would run off the end.',
          },
          {
            match: 'return 0',
            note: 'no number found: 0',
            tone: 'yellow',
            role: 'result',
            why: 'The problem says a tag with no digits reads as 0.',
          },
          {
            match: 'sign := 1',
            note: 'plus unless told otherwise',
            tone: 'orange',
            role: 'setup',
            why: 'A tag with no sign at all is a plus number.',
          },
          {
            match: "if s[index] == '-'",
            note: 'a minus sign: remember −1',
            tone: 'orange',
            role: 'branch',
            why: 'The sign decides how far below zero the counter may go and whether to flip at the end.',
          },
          {
            match: 'sign = -1',
            note: 'this tag is negative',
            tone: 'orange',
            role: 'update',
            why: 'For "-42" the result is already right below zero, so no flip will be needed.',
          },
          {
            match: 'index++',
            note: 'step past the −',
            tone: 'orange',
            role: 'move',
            why: 'The sign is used up; the digits start at index 3.',
          },
          {
            match: "} else if s[index] == '+'",
            note: 'a plus sign?',
            tone: 'orange',
            role: 'branch',
            why: 'A written + changes nothing but still has to be skipped.',
          },
          {
            match: 'index++',
            note: 'step past the +',
            tone: 'orange',
            role: 'move',
            why: 'Moves the finger onto the first digit.',
          },
          {
            match: 'const maxInt = 1<<31 - 1',
            note: 'top edge: 2147483647',
            tone: 'blue',
            role: 'setup',
            why: 'A 32-bit counter stops here; anything bigger is clamped to it.',
          },
          {
            match: 'const minInt = -maxInt - 1',
            note: 'bottom edge: −2147483648',
            tone: 'blue',
            role: 'setup',
            why: 'Below zero has one more spot than above it, which is why this method counts downward.',
          },
          {
            match: 'limit := minInt',
            note: 'minus: may reach −2147483648',
            tone: 'blue',
            role: 'setup',
            why: 'Counting down, a minus tag can use the extra spot and land exactly on −2147483648.',
          },
          {
            match: 'if sign == 1',
            note: 'a plus tag?',
            tone: 'blue',
            role: 'branch',
            why: 'A plus tag will be flipped at the end, so it must stop one spot higher.',
          },
          {
            match: 'limit = -maxInt',
            note: 'plus: stop at −2147483647',
            tone: 'blue',
            role: 'update',
            why: '−2147483647 flips to 2147483647; going one lower could not be flipped back.',
          },
          {
            match: 'result := 0',
            note: 'counts at or below zero',
            tone: 'green',
            role: 'setup',
            why: 'Every digit is subtracted, so result walks 0 → −4 → −42.',
          },
          {
            match: "for index < len(s) && s[index] >= '0' && s[index] <= '9'",
            note: 'keep going while it is a digit',
            tone: 'green',
            role: 'loop',
            why: 'Reading stops at the first non-digit: the "a" in "-42ab".',
          },
          {
            match: "digit := int(s[index] - '0')",
            note: "'4' → 4",
            tone: 'green',
            role: 'lookup',
            why: "Subtracting '0' turns the character into its number.",
          },
          {
            match: 'if result < (limit+digit)/10',
            note: 'room check before growing',
            tone: 'pink',
            role: 'compare',
            why: 'Checking before the multiply means result never steps past the edge, so it can never wrap around.',
          },
          {
            match: 'if sign == 1',
            note: 'which edge to clamp to?',
            tone: 'pink',
            role: 'branch',
            why: 'An overflowing plus tag clamps up, a minus tag clamps down.',
          },
          {
            match: 'return maxInt',
            note: 'too big: clamp to the edge',
            tone: 'pink',
            role: 'result',
            why: '"3000000000" has no room for its last 0, so it reads as 2147483647.',
          },
          {
            match: 'return minInt',
            note: 'too small: clamp to the bottom',
            tone: 'pink',
            role: 'guard',
            why: '"-3000000000" has no room for its last 0, so it reads as −2147483648.',
          },
          {
            match: 'result = result*10 - digit',
            note: 'shift left, push the digit below 0',
            tone: 'green',
            role: 'update',
            why: 'Subtracting keeps result negative: −4 × 10 − 2 = −42.',
          },
          {
            match: 'index++',
            note: 'next character',
            tone: 'green',
            role: 'move',
            why: 'The finger moves on to the next possible digit.',
          },
          {
            match: 'if sign == 1',
            note: 'a plus tag?',
            tone: 'teal',
            role: 'branch',
            why: 'Only a plus tag needs its below-zero count turned around.',
          },
          {
            match: 'return -result',
            note: 'a plus sign: flip it once',
            tone: 'teal',
            role: 'result',
            why: 'The plus limit stopped at −2147483647, so this flip always fits.',
          },
          {
            match: 'return result',
            note: 'a minus sign: already right',
            tone: 'green',
            role: 'result',
            why: 'The count was below zero all along: −42 with no flip, and −2147483648 fits exactly.',
          },
        ],
        cost: {
          time: 'each character is looked at once → O(n)',
          space: 'a few counters → O(1)',
        },
      },
    },
  ],
};

export default spec;
