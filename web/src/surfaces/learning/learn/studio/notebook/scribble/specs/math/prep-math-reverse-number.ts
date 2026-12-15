import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 4730 → 374.
 * Trace from the catalog solution (instrumented):
 *   pop 0: rev = 0×10 + 0 = 0,   n = 473
 *   pop 3: rev = 0×10 + 3 = 3,   n = 47
 *   pop 7: rev = 3×10 + 7 = 37,  n = 4
 *   pop 4: rev = 37×10 + 4 = 374, n = 0 → stop, n was not negative → 374.
 * Edge cases run: −507 → −705 (pops 7, 0, 5: rev 7, 70, 705), 1200 → 21
 * (pops 0, 0, 2, 1: rev 0, 0, 2, 21), 0 → 0 (loop never runs).
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-reverse-number',
  title: 'How Reverse Number works',
  kicker: 'A little train of digit cars, turned around one car at a time',
  steps: [
    {
      id: 'story',
      label: 'The digit train',
      title: 'Turn the train around',
      tone: 'teal',
      body: [
        'The number 4730 is a train of four digit cars: **4, 7, 3, 0**. Turn the train around and it reads 0, 3, 7, 4.',
        'A [[orange|0]] at the front of a number is worth nothing, so the answer is [[green|374]]. A minus sign, if there is one, stays where it is.',
      ],
      scene: {
        kind: 'story',
        headline: 'Reverse the digits of 4730',
        props: [
          { icon: 'car', label: 'Train', sub: '4 7 3 0', tone: 'orange', badge: '4730' },
          { icon: 'car', label: 'Turned around', sub: '0 3 7 4', tone: 'blue' },
          { icon: 'flag', label: 'Answer', sub: '374', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'reverse', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'drop front 0', tone: 'faint', dashed: true },
        ],
        footer: 'A minus sign stays in front: −507 turns into −705.',
      },
    },
    {
      id: 'two-ways',
      label: 'Text or maths?',
      title: 'Spell it out, or use maths?',
      tone: 'pink',
      body: [
        'One way: write the number as text "4730", flip the letters, read it back as a number. It works, but it builds a whole new string.',
        'The maths way takes the [[purple|last digit]] off n and sticks it on the end of a new number, rev. No text at all, just two numbers.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to reverse 4730',
        cards: [
          {
            title: 'Flip the text',
            lines: ['"4730" → "0374"', 'then read it as 374', 'a new string to build'],
            value: 'string',
            tone: 'red',
            icon: 'letters',
          },
          {
            title: 'Pop and push',
            lines: ['take the last digit off n', 'stick it on rev', 'repeat until n is 0'],
            value: '2 numbers',
            tone: 'green',
            icon: 'car',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'Pop and push',
      title: 'One car moves from n to rev',
      tone: 'purple',
      body: [
        '**n % 10** is the last digit of n: 47 % 10 = 7. **n / 10** chops it off: 47 / 10 = 4.',
        'To stick 7 on the end of rev = 3, shift rev left one place and add it: 3 × 10 + 7 = [[purple|37]].',
      ],
      note: 'Times 10 makes room for one more digit on the right, like adding a car to the end.',
      scene: {
        kind: 'array',
        headline: 'n = 47, rev = 3 → n = 4, rev = 37',
        showIndex: false,
        rows: [
          { label: 'n', values: [4, 7] },
          { label: 'rev', values: [3, ''] },
        ],
        frames: [
          {
            hint: 'Halfway through: n is 47 and rev is 3.',
            board: [
              { label: 'n', value: '47' },
              { label: 'rev', value: '3' },
            ],
          },
          {
            hint: '47 % 10 = 7 pops off the end. 47 / 10 leaves n = 4.',
            values: [
              [4, ''],
              [3, ''],
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'purple', label: '% 10' }],
            board: [
              { label: 'n', value: '47 / 10 = 4' },
              { label: 'digit', value: '7', tone: 'purple' },
            ],
          },
          {
            hint: 'rev = 3 × 10 + 7 = 37. The 7 is now rev’s last car.',
            values: [
              [4, ''],
              [3, 7],
            ],
            marks: [{ row: 1, from: 1, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'n', value: '4' },
              { label: 'rev', value: '3 × 10 + 7 = 37', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Move every car',
      title: 'Pop, push, until n is empty',
      tone: 'blue',
      body: [
        'Each move takes the last car off **n** and adds it to the end of [[blue|rev]]. The first car taken is the 0.',
        'When n reaches 0, every car has moved across, in the opposite order.',
      ],
      scene: {
        kind: 'array',
        headline: 'n = 4730, rev = 0',
        showIndex: false,
        rows: [
          { label: 'n', values: [4, 7, 3, 0] },
          { label: 'rev', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: n = 4730, rev = 0. 4730 is not negative.',
            board: [
              { label: 'n', value: '4730' },
              { label: 'rev', value: '0' },
            ],
          },
          {
            hint: 'Pop 0: rev = 0 × 10 + 0 = 0. A 0 at the front is worth nothing.',
            values: [
              [4, 7, 3, ''],
              [0, '', '', ''],
            ],
            marks: [{ row: 1, from: 0, tone: 'orange', style: 'ring' }],
            links: [{ from: [0, 3], to: [1, 0], tone: 'orange', label: 'pop 0' }],
            board: [
              { label: 'n', value: '473' },
              { label: 'rev', value: '0 × 10 + 0 = 0' },
            ],
          },
          {
            hint: 'Pop 3: rev = 0 × 10 + 3 = 3. n = 47.',
            values: [
              [4, 7, '', ''],
              [0, 3, '', ''],
            ],
            marks: [{ row: 1, from: 1, tone: 'blue', style: 'fill' }],
            links: [{ from: [0, 2], to: [1, 1], tone: 'blue', label: 'pop 3' }],
            board: [
              { label: 'n', value: '47' },
              { label: 'rev', value: '0 × 10 + 3 = 3', tone: 'blue' },
            ],
          },
          {
            hint: 'Pop 7: rev = 3 × 10 + 7 = 37. n = 4.',
            values: [
              [4, '', '', ''],
              [0, 3, 7, ''],
            ],
            marks: [{ row: 1, from: 2, tone: 'blue', style: 'fill' }],
            links: [{ from: [0, 1], to: [1, 2], tone: 'blue', label: 'pop 7' }],
            board: [
              { label: 'n', value: '4' },
              { label: 'rev', value: '3 × 10 + 7 = 37', tone: 'blue' },
            ],
          },
          {
            hint: 'Pop 4: rev = 37 × 10 + 4 = 374. n = 0, so the loop stops.',
            values: [
              ['', '', '', ''],
              [0, 3, 7, 4],
            ],
            marks: [{ row: 1, from: 3, tone: 'blue', style: 'fill' }],
            links: [{ from: [0, 0], to: [1, 3], tone: 'blue', label: 'pop 4' }],
            board: [
              { label: 'n', value: '0' },
              { label: 'rev', value: '37 × 10 + 4 = 374', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: '4730 turned around is 374',
      tone: 'green',
      body: [
        'rev holds the cars 0, 3, 7, 4. The front 0 never counted: 0 × 10 + 0 is still 0. So the answer is [[green|374]].',
      ],
      scene: {
        kind: 'array',
        headline: 'Read rev from left to right',
        showIndex: false,
        rows: [{ label: 'rev', values: [0, 3, 7, 4] }],
        frames: [
          {
            hint: 'The 0 at the front adds nothing. 374 is the answer.',
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '374', tone: 'green' }],
            say: { text: 'zeros at the end of n vanish in rev', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Signs and zeros',
      title: 'A minus sign, more zeros, nothing at all',
      tone: 'yellow',
      body: [
        'Negative? Take the sign off, reverse, put it back: −507 → 507 → 705 → [[orange|−705]].',
        'Several zeros at the end all vanish: 1200 → 21. And 0 stays 0, because the loop never runs.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Three other trains',
        cards: [
          {
            title: 'n = −507',
            lines: ['sign off: 507', 'pop 7, 0, 5 → 705', 'sign back on'],
            value: '−705',
            tone: 'orange',
            icon: 'car',
          },
          {
            title: 'n = 1200',
            lines: ['pop 0, 0, 2, 1', 'rev: 0, 0, 2, 21'],
            value: '21',
            tone: 'yellow',
            icon: 'car',
          },
          {
            title: 'n = 0',
            lines: ['n > 0 is false', 'no cars to move'],
            value: '0',
            tone: 'teal',
            icon: 'car',
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: ['Set the sign aside, move cars until n is empty, then put the sign back on.'],
      scene: {
        kind: 'code',
        code: 'func reverseNumber(n int) int {\n\tneg := n < 0\n\tif neg {\n\t\tn = -n\n\t}\n\trev := 0\n\tfor n > 0 {\n\t\trev = rev*10 + n%10\n\t\tn /= 10\n\t}\n\tif neg {\n\t\treturn -rev\n\t}\n\treturn rev\n}\n',
        notes: [
          {
            match: 'neg := n < 0',
            note: 'remember the minus sign',
            tone: 'orange',
            role: 'setup',
            why: 'The digit loop only works while n > 0, so the sign is saved and put back at the end.',
          },
          {
            match: 'if neg',
            note: 'is there a minus sign?',
            tone: 'orange',
            role: 'branch',
            why: 'Only a negative number like −507 needs its sign taken off.',
          },
          {
            match: 'n = -n',
            note: 'take the sign off: −507 → 507',
            tone: 'orange',
            role: 'update',
            why: 'Now n is positive, so % 10 gives a normal last digit.',
          },
          {
            match: 'rev := 0',
            note: 'the turned-around train, empty',
            tone: 'blue',
            role: 'setup',
            why: 'Cars are added to the end of rev one by one.',
          },
          {
            match: 'for n > 0',
            note: 'cars left on the n train',
            tone: 'blue',
            role: 'loop',
            why: 'Each turn moves one digit, so 4730 takes four turns.',
          },
          {
            match: 'rev = rev*10 + n%10',
            note: 'pop the last car, push it on rev',
            tone: 'purple',
            role: 'update',
            why: 'The 0 goes first and stays worth nothing: 0 → 3 → 37 → 374.',
          },
          {
            match: 'n /= 10',
            note: 'that car is gone from n',
            tone: 'blue',
            role: 'update',
            why: '4730 → 473 → 47 → 4 → 0.',
          },
          {
            match: 'if neg',
            note: 'was it negative?',
            tone: 'orange',
            role: 'branch',
            why: 'Only then does the sign go back on.',
          },
          {
            match: 'return -rev',
            note: 'put the sign back on',
            tone: 'orange',
            role: 'result',
            why: '−507 reverses to 705 and comes back as −705.',
          },
          {
            match: 'return rev',
            note: '374',
            tone: 'green',
            role: 'result',
            why: '4730 turned around is [[green|374]]; the front 0 vanished.',
          },
        ],
        cost: {
          time: 'one move per digit → O(digits), about log₁₀ n',
          space: 'just n and rev → O(1)',
        },
      },
    },
  ],
};

export default spec;
