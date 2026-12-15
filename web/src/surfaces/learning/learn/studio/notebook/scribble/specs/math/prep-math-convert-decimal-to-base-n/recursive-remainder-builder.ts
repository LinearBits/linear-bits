import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): n = −2024, base = 16 → "-7E8".
 * The Go variant, run instrumented:
 *   negative = true; n is already negative, so it stays −2024.
 *   call(−2024): quotient −2024 / 16 = −126 → ask call(−126) first
 *     call(−126): quotient −126 / 16 = −7 → ask call(−7) first
 *       call(−7): quotient 0 → asks nobody; −7 % 16 = −7 → digit 7     out "7"
 *     back in call(−126): −126 % 16 = −14 → digit E                     out "7E"
 *   back in call(−2024): −2024 % 16 = −8 → digit 8                      out "7E8"
 *   negative → return "-" + "7E8" = "-7E8".
 * Base-10 check of the key idea, alt(2024, 10): calls −2024, −202, −20, −2 (quotient 0),
 *   written on the way back: 2, 0, 2, 4 → "2024".
 * Min int: alt(−9223372036854775808, 16) = "-8000000000000000"; the reference also keeps
 *   n negative, so it agrees.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-convert-decimal-to-base-n',
  solution: {
    approachId: 'recursive-remainder-builder',
    label: 'Recursive remainder builder',
    file: 'variants/recursive-remainder-builder.go',
  },
  title: 'Base N by asking for the front digits',
  kicker: 'Ask for the front digits first, then write the last one on the way back',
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
        footer: 'This time: front digits first, the last digit last.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Flip at the end, or write in order?',
      tone: 'pink',
      body: [
        'The main way peels the **last** digit off with n % base again and again, so it builds the answer backwards (8, E, 7, then the sign) and flips it at the end.',
        'This way first asks a helper call to write every digit **in front of** the last one, and only then writes the last digit itself. The digits land [[green|in the right order]], so there is no flip. The price: [[purple|one waiting call per digit]].',
      ],
      note: 'Same remainders, same answer. Only the order of writing changes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to write the digits',
        cards: [
          {
            title: 'Peel and flip',
            lines: ['n % base = last digit', 'write 8, E, 7, then −', 'flip it to get -7E8'],
            value: '1 loop',
            tone: 'blue',
            icon: 'key',
          },
          {
            title: 'Front first',
            lines: [
              'ask for the front digits',
              'write the last digit after',
              'lands in order: 7E8',
            ],
            value: 'd calls',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Both O(d) for d digits; this one keeps d calls waiting.',
      },
    },
    {
      id: 'front-first',
      label: 'Front digits first',
      title: 'Write the front, then the last digit',
      tone: 'orange',
      body: [
        'Try it in base 10 with 2024. 2024 / 10 = [[blue|202]] is the front part, and 2024 % 10 = [[green|4]] is the last digit. So: write 202 first, then the 4.',
        'How do we write 202? The same way: write 20, then 2. And 20 is 2, then 0. When the front part is 0, there is nothing left to ask, so just write the digit.',
      ],
      note: 'Each call asks about its front part and waits. The writing happens on the way back, front to back.',
      scene: {
        kind: 'array',
        headline: '2024 in base 10, front part first',
        rows: [{ label: '2024', values: ['2', '0', '2', '4'] }],
        frames: [
          {
            hint: '2024 = front part 202, then the last digit 4. Write the front first, the 4 after.',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: '2024 / 10', value: '202 (front)', tone: 'blue' },
              { label: '2024 % 10', value: '4 (last)', tone: 'green' },
            ],
          },
          {
            hint: 'Inside 202: front part 20, last digit 2. The 4 waits its turn.',
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 2, tone: 'green', style: 'ring' },
              { from: 3, tone: 'faint', style: 'ring' },
            ],
            board: [
              { label: '202 / 10', value: '20 (front)', tone: 'blue' },
              { label: '202 % 10', value: '2 (last)', tone: 'green' },
            ],
          },
          {
            hint: 'Inside 20: front part 2, last digit 0. Now 2 and 4 are both waiting.',
            marks: [
              { from: 0, tone: 'blue', style: 'bracket' },
              { from: 1, tone: 'green', style: 'ring' },
              { from: 2, to: 3, tone: 'faint', style: 'ring' },
            ],
            board: [
              { label: '20 / 10', value: '2 (front)', tone: 'blue' },
              { label: '20 % 10', value: '0 (last)', tone: 'green' },
            ],
          },
          {
            hint: 'Inside 2: the front part is 2 / 10 = 0. Nothing to ask, so write 2 right away.',
            marks: [
              { from: 0, tone: 'green', style: 'ring' },
              { from: 1, to: 3, tone: 'faint', style: 'ring' },
            ],
            board: [{ label: '2 / 10', value: '0 → stop asking', tone: 'red' }],
          },
          {
            hint: 'On the way back, 20 writes 0, 202 writes 2 and 2024 writes 4: out comes 2024.',
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [{ label: 'written', value: '2, 0, 2, 4', tone: 'green' }],
            say: { text: 'written front to back, no flip', tone: 'green' },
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
        'A 64-bit int runs from −9223372036854775808 up to 9223372036854775807. The bottom number has **no positive twin**: turn it into plus and it overflows.',
        'So the code turns the other way: a positive n becomes [[orange|negative]], and every call works below zero. Go’s % then gives negative remainders, so the digit is −(value % base). For −8 that is 8.',
      ],
      note: '−2024 is negative already, so it stays as it is. negative = true remembers the minus sign for the end.',
      scene: {
        kind: 'cards',
        headline: 'Which way to drop the sign?',
        cards: [
          {
            title: 'Make it plus',
            lines: ['−2024 → 2024', 'smallest int has no twin', 'it overflows there'],
            value: 'breaks',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Make it minus',
            lines: ['2024 → −2024', 'every plus has a twin', 'digit = −(value % base)'],
            value: 'always ok',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'The main way stays below zero for the same reason.',
      },
    },
    {
      id: 'ask-down',
      label: 'Ask down',
      title: 'Each call asks about its front part',
      tone: 'blue',
      body: [
        'appendDigits(value) first works out the front part, quotient = value / 16. If it is not 0, the call asks about it and **waits** before writing anything.',
        'Go’s / rounds toward zero: −2024 / 16 = −126.5 becomes [[blue|−126]].',
      ],
      note: 'Read the call row from right to left: each new call sits one box further left.',
      scene: {
        kind: 'array',
        headline: 'Calls pile up, nothing written yet',
        rows: [
          { label: 'call', values: ['', '', -2024], showIndex: false },
          { label: 'out', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'n = −2024 is negative: negative = true, and n stays −2024. Call appendDigits(−2024).',
            pointers: [{ row: 0, at: 2, label: 'call', tone: 'purple' }],
            board: [
              { label: 'negative', value: 'true', tone: 'red' },
              { label: 'value', value: '−2024' },
            ],
          },
          {
            hint: '−2024 / 16 = −126. Not 0, so ask appendDigits(−126) and wait.',
            values: [
              ['', -126, -2024],
              ['', '', ''],
            ],
            pointers: [{ row: 0, at: 1, label: 'call', tone: 'purple' }],
            marks: [{ row: 0, from: 2, tone: 'faint', style: 'ring' }],
            board: [
              { label: 'quotient', value: '−2024 / 16 = −126', tone: 'blue' },
              { label: 'waiting', value: '1 call' },
            ],
          },
          {
            hint: '−126 / 16 = −7. Not 0 either: ask appendDigits(−7) and wait.',
            values: [
              [-7, -126, -2024],
              ['', '', ''],
            ],
            pointers: [{ row: 0, at: 0, label: 'call', tone: 'purple' }],
            marks: [{ row: 0, from: 1, to: 2, tone: 'faint', style: 'ring' }],
            board: [
              { label: 'quotient', value: '−126 / 16 = −7', tone: 'blue' },
              { label: 'waiting', value: '2 calls' },
            ],
          },
          {
            hint: '−7 / 16 = 0: no front part left. This call asks nobody, so it can write.',
            pointers: [{ row: 0, at: 0, label: 'call', tone: 'purple' }],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 0, from: 1, to: 2, tone: 'faint', style: 'ring' },
            ],
            board: [
              { label: 'quotient', value: '−7 / 16 = 0', tone: 'green' },
              { label: 'waiting', value: '2 calls' },
            ],
            say: { text: 'the bottom: three calls deep', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'write-back',
      label: 'Write on the way back',
      title: 'Each call writes its digit as it returns',
      tone: 'green',
      body: [
        'Now the waiting calls finish, newest first. Each one adds digits[−(value % 16)] to the end of out, then hands control back to the call that asked it.',
        'The smallest part finishes first, so the [[green|front digit]] is written first.',
      ],
      note: '−126 % 16 = −14 in Go: the remainder keeps the sign of value. −(−14) = 14, which is E.',
      scene: {
        kind: 'array',
        headline: 'out fills from the front',
        rows: [
          { label: 'call', values: [-7, -126, -2024], showIndex: false },
          { label: 'out', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'appendDigits(−7) writes first: −7 % 16 = −7, so the digit is 7.',
            values: [
              [-7, -126, -2024],
              ['7', '', ''],
            ],
            pointers: [{ row: 1, at: 0, label: 'add', tone: 'green' }],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'green', label: '7' }],
            board: [
              { label: '−7 % 16', value: '−7 → digit 7', tone: 'green' },
              { label: 'out', value: '7' },
            ],
          },
          {
            hint: 'Back in appendDigits(−126): −126 % 16 = −14, so the digit is 14 = E.',
            values: [
              [-7, -126, -2024],
              ['7', 'E', ''],
            ],
            pointers: [{ row: 1, at: 1, label: 'add', tone: 'orange' }],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 1, tone: 'orange', style: 'fill' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'orange', label: 'E' }],
            board: [
              { label: '−126 % 16', value: '−14 → digit E', tone: 'orange' },
              { label: 'out', value: '7E' },
            ],
          },
          {
            hint: 'Back in the first call: −2024 % 16 = −8, so the digit is 8.',
            values: [
              [-7, -126, -2024],
              ['7', 'E', '8'],
            ],
            pointers: [{ row: 1, at: 2, label: 'add', tone: 'green' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 2], to: [1, 2], tone: 'green', label: '8' }],
            board: [
              { label: '−2024 % 16', value: '−8 → digit 8', tone: 'green' },
              { label: 'out', value: '7E8' },
            ],
          },
          {
            hint: 'Every call is done and out reads 7E8. negative is true, so put "-" in front.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 2, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'negative', value: 'true → "-" + "7E8"', tone: 'red' }],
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
      note: 'Answer: "-7E8". Three calls deep, and nothing to flip.',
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
        'appendDigits is the helper call: it asks about the front part (quotient) first, then adds its own digit. n stays at or below zero the whole time.',
      ],
      note: 'The main way needs no pile of calls, but it has to flip its digits at the end.',
      scene: {
        kind: 'code',
        code: 'func convertDecimalToBaseN(n int, base int) string {\n\tconst digits = "0123456789ABCDEF"\n\tif n == 0 {\n\t\treturn "0"\n\t}\n\tnegative := n < 0\n\tif n > 0 {\n\t\tn = -n\n\t}\n\tout := make([]byte, 0)\n\tvar appendDigits func(int)\n\tappendDigits = func(value int) {\n\t\tquotient := value / base\n\t\tif quotient != 0 {\n\t\t\tappendDigits(quotient)\n\t\t}\n\t\tout = append(out, digits[-(value%base)])\n\t}\n\tappendDigits(n)\n\tif negative {\n\t\treturn "-" + string(out)\n\t}\n\treturn string(out)\n}\n',
        notes: [
          {
            match: 'const digits = "0123456789ABCDEF"',
            note: 'remainder 14 → E',
            tone: 'orange',
            role: 'setup',
            why: 'Bases above 10 need letters, so a remainder picks its symbol by position: 14 is E.',
          },
          {
            match: 'if n == 0',
            note: 'zero: write "0"',
            tone: 'red',
            role: 'guard',
            why: 'Zero gives no remainders at all, so without this it would come back as an empty string.',
          },
          {
            match: 'return "0"',
            note: 'the one-digit answer',
            tone: 'red',
            role: 'result',
            why: 'Zero is written the same in every base.',
          },
          {
            match: 'negative := n < 0',
            note: 'remember the minus sign',
            tone: 'red',
            role: 'setup',
            why: 'n is about to be forced negative either way, so its real sign is saved now and put back at the very end.',
          },
          {
            match: 'if n > 0',
            note: 'a plus number?',
            tone: 'orange',
            role: 'branch',
            why: 'Every number is made negative so that one rule handles both signs.',
          },
          {
            match: 'n = -n',
            note: 'plus → minus: never overflows',
            tone: 'orange',
            role: 'update',
            why: 'Every positive int has a negative twin, but the smallest int has no positive one, so minus is safe.',
          },
          {
            match: 'out := make([]byte, 0)',
            note: 'the digits, written front to back',
            tone: 'green',
            role: 'setup',
            why: 'Because the front is written first, out is already in reading order: nothing to flip.',
          },
          {
            match: 'var appendDigits func(int)',
            note: 'name the helper first',
            tone: 'purple',
            role: 'setup',
            why: 'Go needs the name declared before the closure can call itself.',
          },
          {
            match: 'appendDigits = func(value int)',
            note: 'write value’s digits into out',
            tone: 'purple',
            role: 'setup',
            why: 'The closure can reach out and base without passing them on every call.',
          },
          {
            match: 'quotient := value / base',
            note: '−2024 → −126 → −7 → 0',
            tone: 'blue',
            role: 'update',
            why: 'The quotient is the front part of the number: everything except its last digit.',
          },
          {
            match: 'if quotient != 0',
            note: 'is there a front part left?',
            tone: 'purple',
            role: 'guard',
            why: 'At −7 the quotient is 0, so the front is empty and the deepest call writes first.',
          },
          {
            match: 'appendDigits(quotient)',
            note: 'ask about the front part first',
            tone: 'purple',
            role: 'recurse',
            why: 'Writing the front before the last digit puts digits in order; the cost is a call stack O(log n) deep.',
          },
          {
            match: 'out = append(out, digits[-(value%base)])',
            note: 'on the way back: write 7, then E, then 8',
            tone: 'green',
            role: 'push',
            why: 'Go’s % keeps the sign: −126 % 16 = −14, so the minus flips it back to 14, an E.',
          },
          {
            match: 'appendDigits(n)',
            note: 'the first call: −2024',
            tone: 'purple',
            role: 'recurse',
            why: 'One call on the whole number fills out with all of its digits.',
          },
          {
            match: 'if negative',
            note: 'was it negative to begin with?',
            tone: 'pink',
            role: 'branch',
            why: 'The saved sign decides whether a minus goes in front.',
          },
          {
            match: 'return "-" + string(out)',
            note: 'the sign goes in front: "-7E8"',
            tone: 'pink',
            role: 'result',
            why: 'The digits are already in order, so the minus just goes in front.',
          },
          {
            match: 'return string(out)',
            note: 'plus numbers: digits as they are',
            tone: 'green',
            role: 'result',
            why: 'No sign needed, and no flip needed either.',
          },
        ],
        cost: {
          time: 'one call per digit → O(d)',
          space: 'out plus d waiting calls → O(d)',
        },
      },
    },
  ],
};

export default spec;
