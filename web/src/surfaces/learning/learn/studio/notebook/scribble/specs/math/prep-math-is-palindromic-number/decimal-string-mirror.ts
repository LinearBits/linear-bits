import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 12321 → true (the reference spec's door number); also 1221 → true,
 * 123 → false, -121 → false, 10 → false.
 * Trace from a Go run of the alternate (text, then left/right compares):
 *   12321: text "12321"; left=0 right=4 '1'='1'; left=1 right=3 '2'='2';
 *          left=2 right=2 → left < right fails, loop ends → true (middle never compared)
 *   1221:  left=0 right=3 '1'='1'; left=1 right=2 '2'='2'; left=2 right=1 → stop → true
 *   123:   left=0 right=2 '1' vs '3' → false
 *   -121:  text "-121"; left=0 right=3 '-' vs '1' → false
 *   10:    text "10"; left=0 right=1 '1' vs '0' → false
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-is-palindromic-number',
  solution: {
    approachId: 'decimal-string-mirror',
    label: 'Decimal string mirror',
    file: 'variants/decimal-string-mirror.go',
  },
  title: 'Palindrome Number by mirror text',
  kicker: 'Write the door number down as text, then check it from both ends at once',
  steps: [
    {
      id: 'story',
      label: 'The door number',
      title: 'Same number from both ends?',
      tone: 'teal',
      body: [
        'A house has the door number [[teal|12321]]. Read it left to right, then right to left: 1 2 3 2 1 both times!',
        'A number like that is a **palindrome**. Given any whole number, how can we tell?',
      ],
      note: 'Negative numbers never count: −121 backwards is 121−.',
      scene: {
        kind: 'story',
        headline: 'Does 12321 read the same backwards?',
        props: [
          { icon: 'door', label: 'Door 12321', sub: 'left to right', tone: 'teal' },
          { icon: 'magnifier', label: 'Backwards', sub: 'right to left', tone: 'orange' },
          { icon: 'flag', label: 'Same?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: write the number as text and compare its ends.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Number maths, or a text mirror?',
      tone: 'pink',
      body: [
        'The main way never makes text: it peels digits off with % 10, builds the back half reversed, and stops in the middle.',
        'This way is easier to read: [[orange|write n as text]], like "12321", and compare the first character with the last, then the next pair in. The price is the text itself, an extra copy with one byte per digit.',
      ],
      note: 'd is the number of digits: 5 for 12321. Both ways look at each digit about once.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to check 12321',
        cards: [
          {
            title: 'Reverse half',
            lines: ['peel digits with % 10', 'rebuild the back half', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Text mirror',
            lines: ['write n as text', 'compare the two ends', 'step both inwards'],
            value: 'O(d) space',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the text mirror.',
      },
    },
    {
      id: 'text',
      label: 'Write it as text',
      title: 'Text puts every digit in a box',
      tone: 'orange',
      body: [
        'strconv.Itoa turns the number 12321 into the text [[orange|"12321"]]: five characters in boxes 0 to 4.',
        'Now the mirror is easy to see: box 0 must match box 4, and box 1 must match box 3. The [[purple|middle]] box 2 is its own mirror.',
      ],
      scene: {
        kind: 'array',
        headline: 'text = "12321"',
        rows: [{ label: 'text', values: ['1', '2', '3', '2', '1'] }],
        frames: [
          {
            hint: 'Door 12321 written as text: five characters, boxes 0 to 4.',
            board: [{ label: 'len(text)', value: '5', tone: 'orange' }],
          },
          {
            hint: 'Mirror pairs: box 0 with box 4, box 1 with box 3. Box 2 is the middle.',
            hops: [
              { from: 0, to: 4, tone: 'green', both: true },
              { from: 1, to: 3, tone: 'green', both: true },
            ],
            marks: [{ from: 2, tone: 'purple', style: 'ring' }],
            board: [{ label: 'len(text)', value: '5', tone: 'orange' }],
            say: { text: 'compare mirror pairs from the outside in', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Check 12321',
      title: 'Two fingers walk to the middle',
      tone: 'green',
      body: [
        'Finger [[blue|left]] starts on box 0 and finger [[orange|right]] on the last box. If their characters differ, the answer is false at once.',
        'If they match, both fingers step inward. The loop runs only while left < right, so the middle box is never checked.',
      ],
      scene: {
        kind: 'array',
        headline: 'text = "12321"',
        rows: [{ label: 'text', values: ['1', '2', '3', '2', '1'] }],
        frames: [
          {
            hint: 'Start: left = 0, right = 4.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
          },
          {
            hint: 'text[0] is "1" and text[4] is "1": the same. Step both fingers in.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 4, tone: 'green', label: '1 = 1' }],
            board: [
              { label: 'text[left]', value: '1', tone: 'blue' },
              { label: 'text[right]', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'left = 1, right = 3: "2" and "2", the same again. Step in.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            hops: [{ from: 1, to: 3, tone: 'green', label: '2 = 2' }],
            board: [
              { label: 'text[left]', value: '2', tone: 'blue' },
              { label: 'text[right]', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'left = 2, right = 2: left < right is false, so stop. The middle 3 needs no partner.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
              { from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'answer', value: 'true', tone: 'green' }],
            say: { text: '12321 is a palindrome', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'even',
      label: 'Even length: 1221',
      title: 'No middle box: the fingers cross',
      tone: 'blue',
      body: [
        '"1221" has four boxes and no middle. Pairs 0–3 and 1–2 both match. Then left becomes 2 and right becomes 1: the fingers have **crossed**, so the loop stops and the answer is true.',
      ],
      scene: {
        kind: 'array',
        headline: 'text = "1221"',
        rows: [{ label: 'text', values: ['1', '2', '2', '1'] }],
        frames: [
          {
            hint: 'Start: left = 0, right = 3. "1" and "1" match.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 3, tone: 'green', label: '1 = 1' }],
          },
          {
            hint: 'left = 1, right = 2: "2" and "2" match.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 3, tone: 'green', style: 'done' },
            ],
            hops: [{ from: 1, to: 2, tone: 'green', label: '2 = 2' }],
          },
          {
            hint: 'left = 2, right = 1: the fingers crossed. Every pair matched: true.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 1, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [{ label: 'answer', value: 'true', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'not',
      label: 'A no: 123',
      title: 'One bad pair ends it at once',
      tone: 'orange',
      body: [
        '"123" fails on the very first pair: box 0 holds "1" but box 2 holds "3". The loop returns **false** without looking any further.',
      ],
      scene: {
        kind: 'array',
        headline: 'text = "123"',
        rows: [{ label: 'text', values: ['1', '2', '3'] }],
        frames: [
          {
            hint: 'Start: left = 0, right = 2.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
          },
          {
            hint: 'text[0] is "1" but text[2] is "3": different. Return false.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'red', style: 'ring' },
              { from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'text[left]', value: '1', tone: 'blue' },
              { label: 'text[right]', value: '3', tone: 'orange' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
            say: { text: 'front 1 ≠ back 3', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'no-guard',
      label: 'Minus signs and 0s',
      title: 'No guard needed for −121 or 10',
      tone: 'red',
      body: [
        'The main way needs a guard that turns away negatives and numbers ending in 0. Here they fail on their own.',
        'Itoa writes −121 as [[red|"-121"]]: the minus sign is the first character, and no digit can ever match it. And "10" compares "1" with "0": different, so false too.',
      ],
      note: '0 itself is the text "0": one box, the loop never runs, and the answer is true.',
      scene: {
        kind: 'array',
        headline: 'text = "-121"',
        rows: [{ label: 'text', values: ['-', '1', '2', '1'] }],
        frames: [
          {
            hint: '−121 as text: four characters, and the first one is a minus sign.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
          },
          {
            hint: 'text[0] is "-" but text[3] is "1": different. Return false.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'red', style: 'cross' },
              { from: 3, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'text[left]', value: '-', tone: 'blue' },
              { label: 'text[right]', value: '1', tone: 'orange' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
            say: { text: 'a minus sign never matches a digit', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'Read the answers',
      tone: 'pink',
      body: [
        '[[green|12321]] matches every pair before the fingers meet. [[red|123]] fails on its first pair. [[red|−121]] fails because a minus sign has no partner.',
      ],
      note: '1221 is true too: its fingers cross after two matching pairs.',
      scene: {
        kind: 'cards',
        headline: 'Three door numbers',
        cards: [
          {
            title: '12321',
            lines: ['1 = 1, 2 = 2', 'middle 3 skipped'],
            value: 'true',
            tone: 'green',
            icon: 'door',
          },
          {
            title: '123',
            lines: ['"1" ≠ "3"', 'stops at once'],
            value: 'false',
            tone: 'red',
            icon: 'door',
          },
          {
            title: '−121',
            lines: ['"-" ≠ "1"', 'minus has no twin'],
            value: 'false',
            tone: 'red',
            icon: 'door',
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
        'Itoa makes the text. The loop puts left and right on the two ends and walks them in while left < right, returning false at the first pair that differs.',
      ],
      scene: {
        kind: 'code',
        code: 'import "strconv"\n\nfunc isPalindromicNumber(n int) bool {\n\ttext := strconv.Itoa(n)\n\tfor left, right := 0, len(text)-1; left < right; left, right = left+1, right-1 {\n\t\tif text[left] != text[right] {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'import "strconv"',
            note: 'Go’s number-to-text tools',
            tone: 'purple',
            role: 'setup',
            why: 'strconv turns a number into its digits as text, which is all this method needs.',
          },
          {
            match: 'text := strconv.Itoa(n)',
            note: 'write n as text: one box per digit',
            tone: 'orange',
            role: 'setup',
            why: 'Text gives every digit its own box, so both ends can be read directly; the cost is d extra bytes.',
          },
          {
            match: 'for left, right := 0, len(text)-1; left < right;',
            note: 'fingers at both ends, walking in',
            tone: 'blue',
            role: 'loop',
            why: 'Stops when the fingers meet or cross: 12321’s middle 3 never needs a partner.',
          },
          {
            match: 'if text[left] != text[right]',
            note: 'this mirror pair differs',
            tone: 'red',
            role: 'compare',
            why: 'Mirror boxes must match; "-121" fails on its first pair, so no special guard for negatives is needed.',
          },
          {
            match: 'return false',
            note: 'not a palindrome',
            tone: 'red',
            role: 'result',
            why: 'One bad pair is enough: 123 stops at 1 vs 3.',
          },
          {
            match: 'return true',
            note: 'every pair matched',
            tone: 'green',
            role: 'result',
            why: 'The fingers met without a mismatch, so the number reads the same both ways.',
          },
        ],
        cost: {
          time: 'write d digits, compare about half → O(d)',
          space: 'the text copy, one byte per digit → O(d)',
        },
      },
    },
  ],
};

export default spec;
