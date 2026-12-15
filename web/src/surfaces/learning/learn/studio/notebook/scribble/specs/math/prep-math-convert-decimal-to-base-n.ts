import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = −2024, base = 16 → "-7E8".
 *
 * Instrumented trace of the catalog solution (n stays at or below zero):
 *   negative = true; n is already negative, so it stays −2024
 *   n=−2024 % 16 = −8  → '8', n = −2024 / 16 = −126   out "8"
 *   n=−126  % 16 = −14 → 'E', n = −126 / 16 = −7      out "8E"
 *   n=−7    % 16 = −7  → '7', n = −7 / 16 = 0         out "8E7"
 *   negative → append '-'                              out "8E7-"
 *   reverse: swap 0↔3 → "-E78", swap 1↔2 → "-7E8"
 * Check: 7·256 + 14·16 + 8 = 1792 + 224 + 8 = 2024.
 * Min int: (−9223372036854775808, 16) = "-8000000000000000"; flipping it to plus
 *   with n = −n would overflow and stay negative.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-convert-decimal-to-base-n',
  title: 'How Convert to Base N works',
  kicker: 'Divide, keep the remainder, repeat: the digits fall out last one first',
  steps: [
    {
      id: 'story',
      label: 'A base-16 robot',
      title: 'Say −2024 the way a base-16 robot does',
      tone: 'teal',
      body: [
        'A robot counts in **base 16**: its digits are 0–9 and then A–F for ten to fifteen. We want to tell it the number [[teal|−2024]].',
        'Given any whole number n and a base from 2 to 16, write n in that base, with a minus sign in front when n is negative.',
      ],
      note: 'n = 0 is written "0".',
      scene: {
        kind: 'story',
        headline: 'What is −2024 in base 16?',
        props: [
          { icon: 'coin', label: 'Number n', sub: '−2024', tone: 'orange' },
          { icon: 'robot', label: 'Base 16 robot', sub: 'digits 0–9, A–F', tone: 'blue' },
          { icon: 'letters', label: 'Its digits', sub: 'what does it say?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'translate', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Base 2 uses only 0 and 1; base 16 needs six letters.',
      },
    },
    {
      id: 'two-ways',
      label: 'Which end first?',
      title: 'Biggest place first, or last digit?',
      tone: 'pink',
      body: [
        'One way: find the biggest power of 16 that fits (256), see how many times it fits, then move to 16, then 1. It works but means hunting for powers first.',
        'Easier: the **remainder** of n ÷ base is always the [[green|last digit]]. Peel it off, divide, and repeat.',
      ],
      note: 'Dividing by the base shifts every digit one place right, so the next remainder is the next digit.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the digits',
        cards: [
          {
            title: 'Biggest first',
            lines: ['find the top power: 256', 'how many 256s? then 16s', 'needs the powers first'],
            value: 'fiddly',
            tone: 'orange',
            icon: 'stairs',
          },
          {
            title: 'Remainders',
            lines: ['n % base = last digit', 'n / base drops it', 'repeat until n = 0'],
            value: 'simple',
            tone: 'green',
            icon: 'key',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'peel-ten',
      label: 'Peel in base 10',
      title: 'Remainders peel digits off the right',
      tone: 'blue',
      body: [
        'Try it in our own base 10 first. 2024 % 10 = [[blue|4]], the last digit. 2024 / 10 = 202 has that digit chopped off.',
        'Repeat on 202 and you get 2, then 0, then 2: the digits from right to left. Base 16 works exactly the same way, with 16 in place of 10.',
      ],
      note: 'Integer division drops the fraction: 2024 / 10 = 202, not 202.4.',
      scene: {
        kind: 'array',
        headline: '2024 in base 10, last digit first',
        rows: [{ label: '2024', values: ['2', '0', '2', '4'] }],
        frames: [
          {
            hint: '2024 % 10 = 4 is the last digit; 2024 / 10 = 202 is what is left.',
            marks: [
              { from: 3, tone: 'blue', style: 'ring' },
              { from: 0, to: 2, tone: 'faint', style: 'bracket' },
            ],
            board: [
              { label: '2024 % 10', value: '4', tone: 'blue' },
              { label: '2024 / 10', value: '202', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'digit-table',
      label: 'Digits past 9',
      title: 'Remainders of 10 to 15 become letters',
      tone: 'orange',
      body: [
        'In base 16 a remainder can be anything from 0 to 15. Ten to fifteen need one character each, so they use [[orange|A to F]].',
        'The code keeps all sixteen in one string, "0123456789ABCDEF", and picks the character at position remainder.',
      ],
      note: 'digits[14] is E.',
      scene: {
        kind: 'array',
        headline: 'The six letter digits',
        showIndex: false,
        rows: [
          { label: 'remainder', values: [10, 11, 12, 13, 14, 15] },
          { label: 'digit', values: ['A', 'B', 'C', 'D', 'E', 'F'] },
        ],
        frames: [
          {
            hint: 'A remainder of 14 is written E. We will meet it in a moment.',
            marks: [
              { row: 0, from: 4, tone: 'orange', style: 'ring' },
              { row: 1, from: 4, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'digits', value: '"0123456789ABCDEF"', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'stay-negative',
      label: 'Stay below zero',
      title: 'Why the code keeps n negative',
      tone: 'red',
      body: [
        'A 64-bit int runs from −9223372036854775808 up to 9223372036854775807. The bottom number has **no positive twin**: flip it to plus and it overflows, still negative.',
        'So the code flips the other way: a positive n becomes [[orange|negative]], and the loop runs while n is below zero. Go’s % then gives a negative remainder, so the digit is −(n % base). For −8 that is 8.',
      ],
      note: '−2024 is negative already, so it stays as it is. negative = true remembers the minus sign for the end.',
      scene: {
        kind: 'cards',
        headline: 'Which way to drop the sign?',
        cards: [
          {
            title: 'Make it plus',
            lines: ['−2024 → 2024', 'smallest int has no twin', 'n = −n stays negative'],
            value: 'breaks',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Make it minus',
            lines: ['2024 → −2024', 'every plus has a twin', 'digit = −(n % base)'],
            value: 'always ok',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'The smallest int in base 16: "-8000000000000000".',
      },
    },
    {
      id: 'walk',
      label: 'Peel in base 16',
      title: 'Divide by 16 until nothing is left',
      tone: 'green',
      body: [
        'n is negative, so **negative** = true and n stays −2024. Each turn writes digits[−(n % 16)] into out and divides n by 16, until n climbs to 0.',
        'When the loop ends, add the [[red|minus sign]] at the end of out, which will become the front.',
      ],
      note: 'out fills up backwards: last digit first, sign last. Go’s / rounds toward zero: −2024 / 16 = −126.5 becomes −126.',
      scene: {
        kind: 'array',
        headline: '−2024 in base 16, one digit per turn',
        rows: [{ label: 'out', values: ['', '', '', ''] }],
        frames: [
          {
            hint: 'n = −2024 is negative: negative = true, and n stays −2024. out is empty.',
            board: [
              { label: 'negative', value: 'true', tone: 'red' },
              { label: 'n', value: '−2024', tone: 'blue' },
            ],
          },
          {
            hint: '−2024 % 16 = −8 → digit 8. −2024 / 16 = −126.',
            values: [['8', '', '', '']],
            pointers: [{ at: 0, label: 'add', tone: 'green' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'n % 16', value: '−8 → 8', tone: 'green' },
              { label: 'next n', value: '−2024 / 16 = −126', tone: 'blue' },
            ],
          },
          {
            hint: '−126 % 16 = −14 → digit E. −126 / 16 = −7.',
            values: [['8', 'E', '', '']],
            pointers: [{ at: 1, label: 'add', tone: 'green' }],
            marks: [{ from: 1, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'n % 16', value: '−14 → E', tone: 'orange' },
              { label: 'next n', value: '−126 / 16 = −7', tone: 'blue' },
            ],
          },
          {
            hint: '−7 % 16 = −7 → digit 7. −7 / 16 = 0, so the loop stops.',
            values: [['8', 'E', '7', '']],
            pointers: [{ at: 2, label: 'add', tone: 'green' }],
            marks: [{ from: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'n % 16', value: '−7 → 7', tone: 'green' },
              { label: 'next n', value: '−7 / 16 = 0', tone: 'blue' },
            ],
          },
          {
            hint: 'negative is true, so append the minus sign. out reads 8 E 7 −, backwards.',
            values: [['8', 'E', '7', '-']],
            pointers: [{ at: 3, label: 'add', tone: 'red' }],
            marks: [{ from: 3, tone: 'red', style: 'fill' }],
            board: [{ label: 'negative', value: 'true → add "-"', tone: 'red' }],
          },
        ],
      },
    },
    {
      id: 'reverse',
      label: 'Flip it around',
      title: 'Flip 8E7- into -7E8',
      tone: 'purple',
      body: [
        'Swap from both ends toward the middle. Two swaps turn **8E7-** into [[purple|-7E8]], with the sign landing in front.',
      ],
      note: 'Building backwards and flipping once is cheaper than inserting at the front each turn.',
      scene: {
        kind: 'array',
        headline: 'Swap the ends, move inward',
        rows: [{ label: 'out', values: ['8', 'E', '7', '-'] }],
        frames: [
          {
            hint: 'out as built: 8 E 7 −. left = 0, right = 3.',
            pointers: [
              { at: 0, label: 'left', tone: 'purple' },
              { at: 3, label: 'right', tone: 'purple' },
            ],
          },
          {
            hint: 'Swap out[0] and out[3]: now − E 7 8.',
            values: [['-', 'E', '7', '8']],
            pointers: [
              { at: 0, label: 'left', tone: 'purple' },
              { at: 3, label: 'right', tone: 'purple' },
            ],
            hops: [{ from: 0, to: 3, tone: 'purple', both: true }],
          },
          {
            hint: 'Swap out[1] and out[2]: now − 7 E 8. Next left = 2 is past right = 1: stop.',
            values: [['-', '7', 'E', '8']],
            pointers: [
              { at: 1, label: 'left', tone: 'purple' },
              { at: 2, label: 'right', tone: 'purple' },
            ],
            hops: [{ from: 1, to: 2, tone: 'purple', both: true }],
            say: { text: 'return "-7E8"', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer, then check it',
      tone: 'pink',
      body: [
        '−2024 in base 16 is [[pink|-7E8]]. Check: 7 × 256 + E (14) × 16 + 8 × 1 = 1792 + 224 + 8 = **2024**, and the sign makes it −2024.',
      ],
      note: 'Answer: "-7E8".',
      scene: {
        kind: 'array',
        headline: '7E8 = 1792 + 224 + 8',
        showIndex: false,
        rows: [
          { label: 'digit', values: ['7', 'E', '8'] },
          { label: 'worth', values: [7, 14, 8] },
          { label: 'place', values: [256, 16, 1] },
        ],
        frames: [
          {
            hint: 'Multiply each digit by its place: 1792 + 224 + 8 = 2024.',
            marks: [{ row: 0, from: 0, to: 2, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'sum', value: '1792 + 224 + 8', tone: 'blue' },
              { label: 'with sign', value: '−2024', tone: 'pink' },
            ],
            say: { text: '-7E8 is −2024 ✓', tone: 'green' },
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
        'negative remembers the sign, n stays at or below zero, the loop peels remainders into out, the sign goes on last, and the final loop flips out the right way round.',
      ],
      scene: {
        kind: 'code',
        code: 'func convertDecimalToBaseN(n int, base int) string {\n\tif n == 0 {\n\t\treturn "0"\n\t}\n\tconst digits = "0123456789ABCDEF"\n\tnegative := n < 0\n\tif n > 0 {\n\t\tn = -n\n\t}\n\tout := make([]byte, 0)\n\tfor n < 0 {\n\t\tout = append(out, digits[-(n%base)])\n\t\tn /= base\n\t}\n\tif negative {\n\t\tout = append(out, \'-\')\n\t}\n\tfor left, right := 0, len(out)-1; left < right; left, right = left+1, right-1 {\n\t\tout[left], out[right] = out[right], out[left]\n\t}\n\treturn string(out)\n}\n',
        notes: [
          {
            match: 'if n == 0',
            note: 'zero has no remainders: write "0"',
            tone: 'red',
            role: 'guard',
            why: 'The peeling loop runs only while n is below zero, so 0 would come out as an empty string without this check.',
          },
          {
            match: 'return "0"',
            note: 'the one-digit answer',
            tone: 'red',
            role: 'result',
            why: 'Zero is written "0" in every base, so there is nothing to peel.',
          },
          {
            match: 'const digits = "0123456789ABCDEF"',
            note: 'remainder 14 → E',
            tone: 'orange',
            role: 'setup',
            why: 'One string holds all sixteen digit characters, so a remainder of 14 picks [[orange|E]] by position.',
          },
          {
            match: 'negative := n < 0',
            note: 'remember the minus sign',
            tone: 'red',
            role: 'setup',
            why: 'The loop forces n negative either way, so the real sign must be saved now to add back at the end.',
          },
          {
            match: 'if n > 0',
            note: 'a positive number?',
            tone: 'orange',
            role: 'branch',
            why: 'Only positive numbers get flipped; −2024 is already on the safe side.',
          },
          {
            match: 'n = -n',
            note: 'plus → minus: never overflows',
            tone: 'orange',
            role: 'update',
            why: 'Every positive int has a negative twin, but the smallest negative has no positive one, so flipping to minus is always safe.',
          },
          {
            match: 'out := make([]byte, 0)',
            note: 'digits, last one first',
            tone: 'purple',
            role: 'setup',
            why: 'Remainders give the last digit first, so they are collected here and flipped at the end.',
          },
          {
            match: 'for n < 0',
            note: 'run until n climbs to 0',
            tone: 'blue',
            role: 'loop',
            why: 'Dividing a negative n by the base moves it toward 0; reaching 0 means every digit is peeled.',
          },
          {
            match: 'digits[-(n%base)]',
            note: 'last digit: 8, then E, then 7',
            tone: 'green',
            role: 'push',
            why: "Go's % keeps n's minus sign, so −2024 % 16 is −8; negating it gives the digit 8.",
          },
          {
            match: 'n /= base',
            note: '−2024 → −126 → −7 → 0',
            tone: 'blue',
            role: 'update',
            why: 'Dividing by 16 chops off the digit just written, like dropping the last digit in base 10.',
          },
          {
            match: 'if negative',
            note: 'was the number below zero?',
            tone: 'red',
            role: 'branch',
            why: 'Only a negative number needs a sign; −2024 does, so a minus is added.',
          },
          {
            match: "out = append(out, '-')",
            note: 'sign goes last, lands first',
            tone: 'red',
            role: 'push',
            why: 'out is still backwards, so a sign put at the end ends up in front after the flip.',
          },
          {
            match: 'for left, right := 0, len(out)-1',
            note: 'two ends walk to the middle',
            tone: 'purple',
            role: 'loop',
            why: 'Digits were written right to left; reversing once makes them read normally.',
          },
          {
            match: 'out[left], out[right] = out[right], out[left]',
            note: '8E7- → -7E8',
            tone: 'purple',
            role: 'move',
            why: 'Two swaps here put the sign in front and the biggest digit next.',
          },
          {
            match: 'return string(out)',
            note: '"-7E8"',
            tone: 'pink',
            role: 'result',
            why: '[[pink|-7E8]] checks out: 7 × 256 + 14 × 16 + 8 = 2024.',
          },
        ],
        cost: {
          time: 'one turn per digit → O(log n)',
          space: 'out holds the digits → O(log n)',
        },
      },
    },
  ],
};

export default spec;
