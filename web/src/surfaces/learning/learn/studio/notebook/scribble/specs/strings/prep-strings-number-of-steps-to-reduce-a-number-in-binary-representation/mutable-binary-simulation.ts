import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "1101" (13) → 6 steps (the reference example).
 * Trace of the mutable-binary-simulation variant (instrumented Go):
 *   1101 odd: flip index 3 → 1100, index 2 is 0 → set 1 → 1110   steps 1
 *   1110 even: chop → 111                                         steps 2
 *   111 odd: flip → 110, 100, 000 (index −1) → prepend 1 → 1000   steps 3
 *   1000 → 100 (4), → 10 (5), → 1 (6). One digit left: return 6.
 * The drawing keeps 4 boxes, left-aligned; a blank box is a chopped-off bulb.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation',
  solution: {
    approachId: 'mutable-binary-simulation',
    label: 'Mutable binary simulation',
    file: 'variants/mutable-binary-simulation.go',
  },
  title: 'Binary Steps by pressing for real',
  kicker: 'Keep the bulbs on a strip and really press each button until one bulb is left',
  steps: [
    {
      id: 'story',
      label: 'The bulb counter',
      title: 'Shrink the number down to 1',
      tone: 'teal',
      body: [
        'A row of light bulbs shows a number in binary: [[teal|1 1 0 1]], which is 13.',
        'Two buttons: if the number is **even**, halve it. If it is **odd**, add 1. How many presses until the bulbs show just 1?',
      ],
      note: 'The rule picks the button for you. You only count the presses.',
      scene: {
        kind: 'story',
        headline: 'Presses until the number is 1?',
        props: [
          { icon: 'bulb', label: 'Bulbs', sub: '1101 = 13', tone: 'teal', badge: '4' },
          { icon: 'scale', label: 'Even: halve', sub: 'drop last bulb', tone: 'blue' },
          { icon: 'coin', label: 'Odd: add 1', sub: 'carry ripples', tone: 'orange' },
          { icon: 'flag', label: 'Goal: 1', sub: 'count presses', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 2, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep the bulbs and press every button for real.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Price the bulbs, or press for real?',
      tone: 'pink',
      body: [
        'The main way never changes a bulb. It walks right to left, adds up a **price** for each bulb, and carries a 1 along.',
        'This way copies the bulbs onto a strip it can change and [[green|really presses]] the buttons, one press at a time, until one bulb is left. No big number is built, so 500 bulbs are fine.',
      ],
      note: 'Both take time in step with the number of bulbs. This way needs a copy of the bulbs; the main way needs only two counters.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count presses',
        cards: [
          {
            title: 'Price per bulb',
            lines: ['walk right to left', 'add prices, carry a 1', 'the main way'],
            value: 'O(1) extra',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Press for real',
            lines: ['copy the bulbs', 'change them press by press', 'stop at one bulb'],
            value: 'O(n) extra',
            tone: 'green',
            icon: 'coin',
            wins: true,
          },
        ],
        footer: 'Both are O(n) time. Here we follow the real presses.',
      },
    },
    {
      id: 'one-press',
      label: 'One press',
      title: 'What one press does to the bulbs',
      tone: 'orange',
      body: [
        'Look at the **last** bulb. A [[blue|0]] means even: halving just chops that bulb off.',
        'A [[orange|1]] means odd: adding 1 turns the 1s at the end into 0s, and the first 0 to their left becomes 1. If every bulb was a 1, a new 1 appears in front.',
      ],
      note: 'This is ordinary adding with a carry, done by hand on the bulbs.',
      scene: {
        kind: 'cards',
        headline: 'Three cases for one press',
        cards: [
          {
            title: 'Ends in 0',
            lines: ['even: halve', 'chop last bulb'],
            value: '110→11',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Ends in 1',
            lines: ['odd: add 1', 'end 1s turn to 0', 'next 0 turns to 1'],
            value: '101→110',
            tone: 'orange',
            icon: 'coin',
          },
          {
            title: 'All 1s',
            lines: ['odd, no 0 to stop', 'all turn to 0', 'new 1 in front'],
            value: '11→100',
            tone: 'purple',
            icon: 'flag',
          },
        ],
        footer: 'Each press counts one step. Stop when one bulb is left.',
      },
    },
    {
      id: 'presses-1-2',
      label: '13 → 14 → 7',
      title: 'Press 1 adds, press 2 halves',
      tone: 'blue',
      body: [
        '1101 ends in 1, so press **add 1**. Finger [[orange|index]] starts at the last bulb and walks left, turning each 1 into a 0 until it finds a 0.',
        'That 0 becomes 1. Then the new last bulb is 0, so the next press just [[blue|chops]] it.',
      ],
      note: 'A blank box is a bulb that has been chopped off.',
      scene: {
        kind: 'array',
        headline: 'The bulb strip',
        showIndex: false,
        rows: [{ label: 'bulbs', values: [1, 1, 0, 1] }],
        frames: [
          {
            hint: 'Start: 1101 is 13. The last bulb is 1: odd, so add 1.',
            pointers: [{ at: 3, label: 'last', tone: 'blue' }],
            board: [
              { label: 'number', value: '13' },
              { label: 'steps', value: '0' },
            ],
          },
          {
            hint: 'index starts on the last bulb, a 1: it turns into 0. index moves left.',
            values: [[1, 1, 0, 0]],
            pointers: [{ at: 2, label: 'index', tone: 'orange' }],
            marks: [{ from: 3, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'number', value: 'adding…' },
              { label: 'steps', value: '0' },
            ],
          },
          {
            hint: 'index is on a 0: it becomes 1. 1110 is 14. One press done.',
            values: [[1, 1, 1, 0]],
            pointers: [{ at: 2, label: 'index', tone: 'orange' }],
            marks: [{ from: 2, to: 3, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'number', value: '14' },
              { label: 'steps', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'The last bulb is 0: even, so halve. Chop it off: 111 is 7.',
            values: [[1, 1, 1, '']],
            pointers: [{ at: 3, label: 'chop', tone: 'blue' }],
            board: [
              { label: 'number', value: '7' },
              { label: 'steps', value: '2', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'presses-3-6',
      label: '7 → 8 → … → 1',
      title: 'All 1s: a new bulb in front',
      tone: 'purple',
      body: [
        '111 ends in 1, so add 1. This time index turns **every** bulb into 0 and walks off the front: there is no 0 to stop on.',
        'So a [[purple|new 1]] goes in front: 1000, which is 8. Then three chops bring it down to a single bulb.',
      ],
      note: 'The loop stops when only one bulb is left. That bulb is always a 1.',
      scene: {
        kind: 'array',
        headline: 'The bulb strip',
        showIndex: false,
        rows: [{ label: 'bulbs', values: [1, 1, 1, ''] }],
        frames: [
          {
            hint: '111 is 7. The last bulb is 1: odd, so add 1.',
            pointers: [{ at: 2, label: 'last', tone: 'blue' }],
            board: [
              { label: 'number', value: '7' },
              { label: 'steps', value: '2' },
            ],
          },
          {
            hint: 'index turns the last bulb into 0 and moves left.',
            values: [[1, 1, 0, '']],
            pointers: [{ at: 1, label: 'index', tone: 'orange' }],
            marks: [{ from: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'number', value: 'adding…' },
              { label: 'steps', value: '2' },
            ],
          },
          {
            hint: 'Another 1: it turns into 0. index moves left again.',
            values: [[1, 0, 0, '']],
            pointers: [{ at: 0, label: 'index', tone: 'orange' }],
            marks: [{ from: 1, to: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'number', value: 'adding…' },
              { label: 'steps', value: '2' },
            ],
          },
          {
            hint: 'The front bulb is a 1 too: it turns into 0. index falls off the front, to −1.',
            values: [[0, 0, 0, '']],
            pointers: [{ at: -1, label: 'index', tone: 'red' }],
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'number', value: 'adding…' },
              { label: 'steps', value: '2' },
            ],
          },
          {
            hint: 'No 0 was found, so put a new 1 in front: 1000 is 8. Press 3 done.',
            values: [[1, 0, 0, 0]],
            fresh: true,
            marks: [{ from: 0, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'number', value: '8' },
              { label: 'steps', value: '3', tone: 'green' },
            ],
          },
          {
            hint: '8 is even: chop the last 0. 100 is 4.',
            values: [[1, 0, 0, '']],
            pointers: [{ at: 3, label: 'chop', tone: 'blue' }],
            board: [
              { label: 'number', value: '4' },
              { label: 'steps', value: '4', tone: 'green' },
            ],
          },
          {
            hint: '4 is even: chop. 10 is 2.',
            values: [[1, 0, '', '']],
            pointers: [{ at: 2, label: 'chop', tone: 'blue' }],
            board: [
              { label: 'number', value: '2' },
              { label: 'steps', value: '5', tone: 'green' },
            ],
          },
          {
            hint: '2 is even: chop. Only one bulb is left, so the loop stops. steps = 6.',
            values: [[1, '', '', '']],
            pointers: [{ at: 1, label: 'chop', tone: 'blue' }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
            board: [
              { label: 'number', value: '1' },
              { label: 'steps', value: '6', tone: 'green' },
            ],
            say: { text: 'one bulb left: return 6', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Six presses',
      tone: 'pink',
      body: [
        'The strip went [[pink|1101 → 1110 → 111 → 1000 → 100 → 10 → 1]]: 13 → 14 → 7 → 8 → 4 → 2 → 1.',
        'Six arrows, six presses. The answer is **6**, the same as the main way’s prices.',
      ],
      note: 'Answer: 6.',
      scene: {
        kind: 'array',
        headline: 'The strip after each press',
        showIndex: false,
        rows: [
          { label: 'bulbs', values: ['1101', '1110', '111', '1000', '100', '10', '1'] },
          { label: 'number', values: [13, 14, 7, 8, 4, 2, 1] },
        ],
        frames: [
          {
            hint: 'Two adds and four halvings: six presses from 13 down to 1.',
            hops: [
              { from: 0, to: 1, tone: 'orange', label: '+1' },
              { from: 1, to: 2, tone: 'blue', label: '÷2' },
              { from: 2, to: 3, tone: 'orange', label: '+1' },
              { from: 3, to: 4, tone: 'blue', label: '÷2' },
              { from: 4, to: 5, tone: 'blue', label: '÷2' },
              { from: 5, to: 6, tone: 'blue', label: '÷2' },
            ],
            marks: [{ row: 1, from: 6, tone: 'green', style: 'done' }],
            board: [{ label: 'answer', value: '6', tone: 'pink' }],
            say: { text: 'six real presses ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Still quick?',
      title: 'Why the flipping never piles up',
      tone: 'purple',
      body: [
        'One add can flip many bulbs: 111 → 1000 flipped three. But every bulb it flips becomes a [[blue|0 at the end]], and each of those 0s is chopped by one later press.',
        'So each bulb is flipped about once and chopped once, and the new front 1 appears at most once. The total work grows [[purple|in step with n]], the number of bulbs.',
      ],
      note: 'A chopped bulb never comes back, so the strip only shrinks after that one new front bulb.',
      scene: {
        kind: 'cards',
        headline: 'What each kind of work costs',
        cards: [
          {
            title: 'Chop',
            lines: ['one bulb gone', 'never comes back'],
            value: '1 move',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Flip 1s',
            lines: ['k 1s turn to 0', 'k chops later'],
            value: 'k + k',
            tone: 'orange',
            icon: 'coin',
          },
          {
            title: 'New front',
            lines: ['only if all are 1', 'at most once'],
            value: 'once',
            tone: 'purple',
            icon: 'flag',
          },
        ],
        footer: 'Add it up: time O(n), plus O(n) room for the copy.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'digits is the bulb strip. The if branch is the chop; the else branch is adding 1 by hand, with index walking left over the 1s.',
      ],
      note: 'The append line builds a new strip one bulb longer, with the new 1 in front.',
      scene: {
        kind: 'code',
        code: "func numSteps(s string) int {\n\tdigits := []byte(s)\n\tsteps := 0\n\tfor len(digits) > 1 {\n\t\tlast := len(digits) - 1\n\t\tif digits[last] == '0' {\n\t\t\tdigits = digits[:last]\n\t\t} else {\n\t\t\tindex := last\n\t\t\tfor index >= 0 && digits[index] == '1' {\n\t\t\t\tdigits[index] = '0'\n\t\t\t\tindex--\n\t\t\t}\n\t\t\tif index < 0 {\n\t\t\t\tdigits = append([]byte{'1'}, digits...)\n\t\t\t} else {\n\t\t\t\tdigits[index] = '1'\n\t\t\t}\n\t\t}\n\t\tsteps++\n\t}\n\treturn steps\n}\n",
        notes: [
          {
            match: 'digits := []byte(s)',
            note: 'a copy of the bulbs we can change',
            tone: 'teal',
            role: 'setup',
            why: 'This way really does the adding and halving on the digits, so it needs a copy it may change.',
          },
          {
            match: 'steps := 0',
            note: 'presses so far',
            tone: 'green',
            role: 'setup',
            why: 'Each halving or adding 1 is one press.',
          },
          {
            match: 'for len(digits) > 1',
            note: 'press until one bulb is left',
            tone: 'blue',
            role: 'loop',
            why: 'One bulb left means the number is 1, and the game ends.',
          },
          {
            match: 'last := len(digits) - 1',
            note: 'the last bulb',
            tone: 'blue',
            role: 'setup',
            why: 'The last digit says if the number is even or odd.',
          },
          {
            match: "if digits[last] == '0'",
            note: 'last bulb 0: the number is even',
            tone: 'blue',
            role: 'compare',
            why: 'Even numbers get halved; odd ones get 1 added.',
          },
          {
            match: 'digits = digits[:last]',
            note: 'halve: chop the last bulb',
            tone: 'blue',
            role: 'update',
            why: 'Dropping the last 0 halves a binary number: 1110 → 111.',
          },
          {
            match: 'index := last',
            note: 'start the carry at the end',
            tone: 'orange',
            role: 'setup',
            why: 'Adding 1 starts at the last digit, like adding on paper.',
          },
          {
            match: "for index >= 0 && digits[index] == '1'",
            note: 'odd: walk left over the 1s',
            tone: 'orange',
            role: 'loop',
            why: 'Each 1 plus the carry becomes 0 and passes the carry on. This walk is the cost a carry counter avoids.',
          },
          {
            match: "digits[index] = '0'",
            note: 'each 1 turns into 0',
            tone: 'orange',
            role: 'store',
            why: '111 becomes 110, then 100, then 000.',
          },
          {
            match: 'index--',
            note: 'carry moves one bulb left',
            tone: 'orange',
            role: 'move',
            why: 'Keep going until a 0 is found or the front is passed.',
          },
          {
            match: 'if index < 0',
            note: 'fell off the front: all were 1s',
            tone: 'purple',
            role: 'compare',
            why: 'No 0 took the carry, so the number gets one digit longer.',
          },
          {
            match: "digits = append([]byte{'1'}, digits...)",
            note: 'a new 1 in front',
            tone: 'purple',
            role: 'push',
            why: '000 becomes 1000: 7 + 1 = 8. Prepending copies every digit.',
          },
          {
            match: "digits[index] = '1'",
            note: 'the first 0 becomes 1',
            tone: 'orange',
            role: 'store',
            why: 'The carry stops here: 1100 becomes 1110.',
          },
          {
            match: 'steps++',
            note: 'one press done',
            tone: 'green',
            role: 'update',
            why: 'Counted once per round, whether it halved or added.',
          },
          {
            match: 'return steps',
            note: 'presses until 1',
            tone: 'pink',
            role: 'result',
            why: '13 takes 6 presses to reach 1.',
          },
        ],
        cost: {
          time: 'each bulb flipped and chopped about once → O(n)',
          space: 'the copy of the bulbs → O(n)',
        },
      },
    },
  ],
};

export default spec;
