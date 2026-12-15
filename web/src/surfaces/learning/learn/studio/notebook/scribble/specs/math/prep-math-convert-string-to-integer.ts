import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "  -42ab" → -42 (␣ marks a space).
 * Trace from the catalog solution:
 *   skip spaces at 0, 1; '-' at 2 → sign = -1, i = 3.
 *   i=3 digit 4 → result 4; i=4 digit 2 → result 42; i=5 'a' stops → -1 × 42 = -42.
 * Overflow example: s = "3000000000" → 2147483647.
 *   i=0..8 build result 300000000; i=9 digit 0: limit (2147483647 − 0) / 10 = 214748364,
 *   300000000 > 214748364 → clamp, return 2147483647.
 * Edge cases run: "   " → 0, "ab12" → 0, "-3000000000" → -2147483648.
 */

const label = ['␣', '␣', '-', '4', '2', 'a', 'b'];
const big = [3, 0, 0, 0, 0, 0, 0, 0, 0, 0];

const spec: ScribbleSpec = {
  itemId: 'prep-math-convert-string-to-integer',
  title: 'How String to Integer works',
  kicker: 'A smudged price tag, a careful reader, and a counter that can overflow',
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
        footer: 'No digit at all? Then the answer is 0.',
      },
    },
    {
      id: 'trap',
      label: 'Parse it all?',
      title: 'A strict parser gives up',
      tone: 'red',
      body: [
        'A strict number parser looks at the **whole** tag. It sees “ab” at the end and refuses: not a number!',
        'We want something kinder: read [[green|one character at a time]], use what makes sense, and stop at the first thing that is not a digit.',
      ],
      note: 'Reading by hand also lets us watch for overflow before it happens.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to read “␣␣-42ab”',
        cards: [
          {
            title: 'Parse whole tag',
            lines: ['sees the smudge “ab”', 'the tag is not a number', 'gives an error'],
            value: 'error ✗',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'One at a time',
            lines: ['skip spaces, read a sign', 'take digits, stop at “a”', 'keeps what it read'],
            value: '-42 ✓',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'zones',
      label: 'Four zones',
      title: 'The tag has four zones',
      tone: 'purple',
      body: [
        'Every tag is read in the same order: **spaces** to skip, then **at most one** [[orange|sign]], then the [[green|digits]], then [[red|junk]] we ignore.',
        'Any zone can be empty. “42” has no spaces and no sign. “ab12” has no digits before the junk, so it reads as 0.',
      ],
      scene: {
        kind: 'array',
        headline: 'spaces · sign · digits · junk',
        rows: [{ label: 'tag', values: label }],
        frames: [
          { hint: 'The tag, one box per character. ␣ marks a space.' },
          {
            hint: 'Spaces (0–1), the sign (2), the digits (3–4), then junk (5–6).',
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'bracket' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, to: 4, tone: 'green', style: 'fill' },
              { from: 5, to: 6, tone: 'red', style: 'cross' },
            ],
            say: { text: 'green digits build it, the orange sign goes on last', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Read the tag',
      title: 'One finger walks the tag',
      tone: 'blue',
      body: [
        'Finger [[blue|i]] starts at the left. It skips the spaces, notes the sign, then builds the number digit by digit.',
        'Each new digit: **result × 10 + digit**. That shifts the old digits one place left and drops the new one in the ones place.',
      ],
      note: 'The sign is kept on the side. The digits are built as a positive number and the sign goes on at the very end.',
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
            hint: 'A minus sign: sign becomes −1. i moves on to index 3.',
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'sign', value: '−1', tone: 'orange' },
              { label: 'result', value: '0' },
            ],
          },
          {
            hint: 'Digit 4: result = 0 × 10 + 4 = 4.',
            values: [label, [4]],
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 3], to: [1, 0], tone: 'green', label: '+4' }],
            board: [
              { label: 'sign', value: '−1', tone: 'orange' },
              { label: 'result', value: '0 × 10 + 4 = 4', tone: 'green' },
            ],
          },
          {
            hint: 'Digit 2: result = 4 × 10 + 2 = 42.',
            values: [label, [42]],
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, to: 4, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 4], to: [1, 0], tone: 'green', label: '+2' }],
            board: [
              { label: 'sign', value: '−1', tone: 'orange' },
              { label: 'result', value: '4 × 10 + 2 = 42', tone: 'green' },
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
              { label: 'result', value: '42' },
            ],
          },
          {
            hint: 'Put the sign on: −1 × 42 = −42.',
            values: [label, [-42]],
            marks: [
              { from: 3, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'gives', value: '−1 × 42 = −42', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'guard',
      label: 'Look before you grow',
      title: 'Check for room before each digit',
      tone: 'orange',
      body: [
        'A long tag like “3000000000” would grow past 2147483647, the biggest number a 32-bit counter holds.',
        'So before each step we ask: is there [[orange|room]]? result × 10 + digit fits only if result is at most **(max − digit) ÷ 10**. If not, we stop and give the edge value instead.',
      ],
      note: 'Checking first means result never grows past the edge, even for a tag with 30 digits.',
      scene: {
        kind: 'cards',
        headline: 'When to check for overflow?',
        cards: [
          {
            title: 'Grow, then check',
            lines: ['result × 10 + digit first', 'a huge tag bursts the box', 'too late to notice'],
            value: 'overflow',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Check, then grow',
            lines: ['is result ≤ (max − d) ÷ 10?', 'no: return the edge', 'yes: safe to grow'],
            value: 'clamped',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'max = 2147483647. A minus sign clamps to −2147483648.',
      },
    },
    {
      id: 'overflow',
      label: 'Too many digits',
      title: 'The tag “3000000000” is too big',
      tone: 'pink',
      body: [
        'Nine digits go in fine: result reaches **300000000**.',
        'The tenth digit is 0. The room check says result may be at most (2147483647 − 0) ÷ 10 = 214748364. We have more than that, so the robot [[pink|clamps]] to 2147483647.',
      ],
      scene: {
        kind: 'array',
        headline: 'Ten digits, one counter',
        rows: [{ label: 'tag', values: big }],
        frames: [
          {
            hint: 'Ten digits: a 3 and nine 0s. That is three billion.',
            pointers: [{ at: 0, label: 'i', tone: 'pink' }],
            board: [
              { label: 'max', value: '2147483647' },
              { label: 'result', value: '0' },
            ],
          },
          {
            hint: 'Nine digits read, every room check passed: result is 300000000.',
            pointers: [{ at: 8, label: 'i', tone: 'pink' }],
            marks: [{ from: 0, to: 8, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'max', value: '2147483647' },
              { label: 'result', value: '300000000', tone: 'green' },
            ],
          },
          {
            hint: 'Digit 10: room allows 214748364, but result is 300000000. Clamp!',
            pointers: [{ at: 9, label: 'i', tone: 'pink' }],
            marks: [
              { from: 0, to: 8, tone: 'green', style: 'bracket' },
              { from: 9, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'result', value: '300000000', tone: 'red' },
              { label: 'room', value: '214748364' },
              { label: 'gives', value: '2147483647', tone: 'pink' },
            ],
            say: { text: 'too big: give the biggest 32-bit number', tone: 'pink' },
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
        'The robot skipped two spaces, kept the minus sign, built 4 then 42, and stopped at the smudge.',
        'So “  -42ab” becomes [[green|−42]].',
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
            say: { text: 'spaces skipped, sign kept, digits built ✓', tone: 'green' },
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
        'The first loop skips spaces. The if-else reads one sign. The last loop is the digit builder, with the room check before every step.',
      ],
      scene: {
        kind: 'code',
        code: "func convertStringToInteger(s string) int {\n\ti, n := 0, len(s)\n\tfor i < n && s[i] == ' ' {\n\t\ti++\n\t}\n\tif i == n {\n\t\treturn 0\n\t}\n\tsign := 1\n\tif s[i] == '-' {\n\t\tsign = -1\n\t\ti++\n\t} else if s[i] == '+' {\n\t\ti++\n\t}\n\tconst maxInt = 1<<31 - 1\n\tconst minInt = -1 << 31\n\tresult := 0\n\tfor i < n && s[i] >= '0' && s[i] <= '9' {\n\t\tdigit := int(s[i] - '0')\n\t\tif result > (maxInt-digit)/10 {\n\t\t\tif sign == 1 {\n\t\t\t\treturn maxInt\n\t\t\t}\n\t\t\treturn minInt\n\t\t}\n\t\tresult = result*10 + digit\n\t\ti++\n\t}\n\treturn sign * result\n}\n",
        notes: [
          {
            match: 'i, n := 0, len(s)',
            note: 'finger i at the left of the tag',
            tone: 'blue',
            role: 'setup',
            why: 'The tag is read once, left to right, so a single finger is all the robot needs.',
          },
          {
            match: "for i < n && s[i] == ' '",
            note: 'skip the spaces',
            tone: 'purple',
            role: 'loop',
            why: 'Leading spaces are the first zone of every tag; "  -42ab" has two to step over.',
          },
          {
            match: 'i++',
            note: 'step past one space',
            tone: 'purple',
            role: 'move',
            why: 'Moving the finger right is how a space gets skipped.',
          },
          {
            match: 'if i == n',
            note: 'only spaces: nothing to read',
            tone: 'yellow',
            role: 'guard',
            why: 'If the finger ran off the end, reading s[i] next would crash, so stop here.',
          },
          {
            match: 'return 0',
            note: 'an empty tag reads 0',
            tone: 'yellow',
            role: 'result',
            why: 'A tag with no digits at all is worth 0.',
          },
          {
            match: 'sign := 1',
            note: 'assume a plus number',
            tone: 'orange',
            role: 'setup',
            why: 'Most tags have no sign, and no sign means positive.',
          },
          {
            match: "if s[i] == '-'",
            note: 'a minus sign: remember −1',
            tone: 'orange',
            role: 'branch',
            why: 'The minus is kept aside and put back at the very end, so the digits can be built as a positive number.',
          },
          {
            match: 'sign = -1',
            note: 'the answer will be negative',
            tone: 'orange',
            role: 'update',
            why: 'For "  -42ab" the robot will multiply 42 by −1 at the end.',
          },
          {
            match: 'i++',
            note: 'step past the minus',
            tone: 'orange',
            role: 'move',
            why: 'The sign is used up, so the finger moves on to the digits.',
          },
          {
            match: "} else if s[i] == '+'",
            note: 'a plus sign: just skip it',
            tone: 'orange',
            role: 'branch',
            why: 'A + changes nothing, but it must be stepped over or it would stop the digit loop.',
          },
          {
            match: 'i++',
            note: 'step past the plus',
            tone: 'orange',
            role: 'move',
            why: 'Only one sign is allowed, so the finger goes straight to the digit zone.',
          },
          {
            match: 'const maxInt = 1<<31 - 1',
            note: 'top edge: 2147483647',
            tone: 'pink',
            role: 'setup',
            why: 'The answer must fit a 32-bit counter, so its top edge is named for the room check.',
          },
          {
            match: 'const minInt = -1 << 31',
            note: 'bottom edge: −2147483648',
            tone: 'blue',
            role: 'setup',
            why: 'A huge negative tag clamps to this bottom edge instead.',
          },
          {
            match: 'result := 0',
            note: 'no digits read yet',
            tone: 'green',
            role: 'setup',
            why: 'If no digit follows the sign, result simply stays 0.',
          },
          {
            match: "for i < n && s[i] >= '0' && s[i] <= '9'",
            note: 'keep going while it is a digit',
            tone: 'green',
            role: 'loop',
            why: 'The first non-digit ends the number, so the smudge "ab" is never read.',
          },
          {
            match: "digit := int(s[i] - '0')",
            note: "the character '4' → number 4",
            tone: 'green',
            role: 'setup',
            why: "Subtracting '0' turns a digit character into its number value.",
          },
          {
            match: 'if result > (maxInt-digit)/10',
            note: 'room check before growing',
            tone: 'pink',
            role: 'guard',
            why: 'Checking before multiplying catches overflow without ever going past the edge: 300000000 > 214748364.',
          },
          {
            match: 'if sign == 1',
            note: 'too big on the plus side?',
            tone: 'pink',
            role: 'branch',
            why: 'Which edge to clamp to depends on the sign the robot remembered.',
          },
          {
            match: 'return maxInt',
            note: 'too big: clamp to the edge',
            tone: 'pink',
            role: 'result',
            why: '"3000000000" does not fit, so the robot gives 2147483647 instead.',
          },
          {
            match: 'return minInt',
            note: 'too small: clamp to the bottom',
            tone: 'blue',
            role: 'result',
            why: 'A huge negative tag gives the bottom edge, −2147483648.',
          },
          {
            match: 'result = result*10 + digit',
            note: 'shift left, drop the digit in',
            tone: 'green',
            role: 'update',
            why: 'Times 10 moves the old digits one place left: 4 becomes 40, plus 2 gives 42.',
          },
          {
            match: 'i++',
            note: 'on to the next character',
            tone: 'green',
            role: 'move',
            why: 'The digit is used, so the finger moves right to test the next one.',
          },
          {
            match: 'return sign * result',
            note: 'put the sign back on',
            tone: 'green',
            role: 'result',
            why: 'The digits built 42; the remembered −1 turns it into [[green|−42]].',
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
