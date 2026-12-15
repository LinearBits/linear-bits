import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 4730 → 374 (the reference example).
 * Trace of the string variant (instrumented Go):
 *   Itoa(4730) = "4730", no '-' so sign = ""
 *   swap left 0 / right 3 → "0734"; swap left 1 / right 2 → "0374"; left 2 > right 1 → stop
 *   Atoi("0374") = 374.
 * Other runs: −507 → text "507", sign "-", swap 0/2 → "705", Atoi("-705") = −705;
 *   1200 → "0021" → 21; 0 → "0" (no swap) → 0;
 *   1234567890123456789 → "9876543210987654321" → Atoi out of range → 0.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-reverse-number',
  solution: {
    approachId: 'string-digit-reversal',
    label: 'String digit reversal',
    file: 'variants/string-digit-reversal.go',
  },
  title: 'Reverse Number by flipping the text',
  kicker: 'Write the train out as letters, swap the end cars, read it back',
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
        footer: 'This time: write the number as text and flip the letters.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Maths moves, or flipped letters?',
      tone: 'pink',
      body: [
        'The main way never writes anything down: it pops the [[purple|last digit]] off n with % 10 and pushes it onto rev with × 10. Just two numbers.',
        'This way writes the number out as [[orange|text]], swaps the letters end for end, and reads the text back as a number. Same answer, but the letters take room: one per digit.',
      ],
      note: 'Both touch each digit once. Only the text way checks the size: a flipped number too big for an int gives 0.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to reverse 4730',
        cards: [
          {
            title: 'Pop and push',
            lines: ['last digit: n % 10', 'rev = rev × 10 + digit', 'the main way'],
            value: '2 numbers',
            tone: 'blue',
            icon: 'car',
          },
          {
            title: 'Flip the text',
            lines: ['4730 → "4730"', 'swap the letters', 'read "0374" back: 374'],
            value: 'd letters',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'Here we follow the text flip.',
      },
    },
    {
      id: 'key-idea',
      label: 'Mirror pairs',
      title: 'Reversing = swapping mirror pairs',
      tone: 'purple',
      body: [
        'Written as text, 4730 is a row of four letters: "4730". To turn a row around you do not need a new row.',
        'Swap the [[purple|first and last]] letters, then the [[orange|second and second-last]], walking inwards from both ends until the two hands meet.',
      ],
      note: 'Go text cannot be changed in place, so the code copies the letters into a []byte first.',
      scene: {
        kind: 'array',
        headline: '"4730" as four letters',
        rows: [{ label: 'letters', values: ['4', '7', '3', '0'] }],
        frames: [
          {
            hint: 'strconv.Itoa(4730) writes the number as four letters.',
            board: [{ label: 'text', value: '"4730"' }],
          },
          {
            hint: 'Pair the outside letters, then the inside ones: two swaps turn the row around.',
            hops: [
              { from: 0, to: 3, tone: 'purple', both: true },
              { from: 1, to: 2, tone: 'orange', both: true },
            ],
            marks: [
              { from: 0, tone: 'purple', style: 'ring' },
              { from: 3, tone: 'purple', style: 'ring' },
              { from: 1, to: 2, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'swaps', value: '2 for 4 letters' }],
            say: { text: 'outside pair, then inside pair', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Swap the letters',
      title: 'Swap, step in, swap again',
      tone: 'blue',
      body: [
        'First a peek at the front letter: is it a minus sign? For 4730 it is a 4, so the sign stays empty.',
        'Then **left** starts on the first letter and **right** on the last. Swap, both step inwards, swap again, until [[blue|left is no longer before right]].',
      ],
      scene: {
        kind: 'array',
        headline: 'digits of "4730"',
        rows: [{ label: 'digits', values: ['4', '7', '3', '0'] }],
        frames: [
          {
            hint: 'The front letter is 4, not "-", so sign = "". left = 0, right = 3.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            board: [
              { label: 'sign', value: 'none' },
              { label: 'digits', value: '"4730"' },
            ],
          },
          {
            hint: 'Swap the 4 and the 0. The row reads "0734".',
            values: [['0', '7', '3', '4']],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 3, tone: 'purple', both: true }],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 3, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'digits', value: '"0734"', tone: 'purple' }],
          },
          {
            hint: 'Both step in: left = 1, right = 2. Swap the 7 and the 3. Now "0374".',
            values: [['0', '3', '7', '4']],
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 2, tone: 'orange', both: true }],
            marks: [
              { from: 0, tone: 'faint', style: 'done' },
              { from: 3, tone: 'faint', style: 'done' },
              { from: 1, to: 2, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'digits', value: '"0374"', tone: 'orange' }],
          },
          {
            hint: 'Step in again: left = 2, right = 1. Left is past right, so the swapping stops.',
            pointers: [
              { at: 1, label: 'right', tone: 'orange' },
              { at: 2, label: 'left', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [{ label: 'digits', value: '"0374"', tone: 'green' }],
            say: { text: 'the hands crossed → every pair is swapped', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'Read it back',
      title: '"0374" read back is 374',
      tone: 'green',
      body: [
        'strconv.Atoi reads the text back as a number. A 0 in front is worth nothing, so "0374" becomes [[green|374]].',
        'The empty sign glued on the front changes nothing: "" + "0374" is still "0374".',
      ],
      scene: {
        kind: 'array',
        headline: 'Atoi("0374")',
        rows: [{ label: 'digits', values: ['0', '3', '7', '4'] }],
        frames: [
          {
            hint: 'The 0 in front adds nothing. Atoi gives 374, and there is no error.',
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'Atoi', value: '"0374" → 374', tone: 'green' },
              { label: 'answer', value: '374', tone: 'green' },
            ],
            say: { text: 'zeros at the end of n vanish here', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'minus',
      label: 'A minus sign',
      title: '−507: the sign steps aside',
      tone: 'orange',
      body: [
        'Itoa(−507) gives four letters, and the first is a [[orange|minus sign]]. Swapping it would put it at the back, so it steps aside first.',
        'Only the digits 5, 0, 7 get swapped. Then the sign is glued back on the front before Atoi reads it.',
      ],
      scene: {
        kind: 'array',
        headline: 'text of −507',
        showIndex: false,
        rows: [{ label: 'text', values: ['-', '5', '0', '7'] }],
        frames: [
          {
            hint: 'Itoa(−507) = "-507". The first letter is a minus sign.',
            marks: [{ from: 0, tone: 'orange', style: 'ring' }],
            board: [{ label: 'text', value: '"-507"' }],
          },
          {
            hint: 'sign = "-", and text keeps only the digits after it: "507".',
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, to: 3, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'sign', value: '"-"', tone: 'orange' },
              { label: 'digits', value: '"507"', tone: 'teal' },
            ],
          },
          {
            hint: 'left on the 5, right on the 7: swap them. Now "705".',
            values: [['-', '7', '0', '5']],
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 3, tone: 'purple', both: true }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 3, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'sign', value: '"-"', tone: 'orange' },
              { label: 'digits', value: '"705"', tone: 'purple' },
            ],
          },
          {
            hint: 'Both step in and meet on the 0. Left is not before right, so stop.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, to: 3, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'sign', value: '"-"', tone: 'orange' },
              { label: 'digits', value: '"705"' },
            ],
            say: { text: 'a middle letter has no partner', tone: 'blue' },
          },
          {
            hint: 'Glue the sign back on the front: Atoi("-705") = −705.',
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 1, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'Atoi', value: '"-705" → −705', tone: 'green' },
              { label: 'answer', value: '−705', tone: 'green' },
            ],
            say: { text: 'the minus sign stayed in front', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Zeros and giants',
      title: 'More zeros, one letter, too big',
      tone: 'yellow',
      body: [
        'Zeros at the end of n land at the front of the text, and Atoi drops them all: 1200 → "0021" → 21. A one-letter "0" has nothing to swap.',
        'And 1234567890123456789 flipped is 9876543210987654321, bigger than the largest Go int. Atoi reports an [[red|error]], so the code answers 0.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Three other trains',
        cards: [
          {
            title: 'n = 1200',
            lines: ['"1200" → "0021"', 'Atoi drops the 0s'],
            value: '21',
            tone: 'yellow',
            icon: 'car',
          },
          {
            title: 'n = 0',
            lines: ['"0" is one letter', 'nothing to swap'],
            value: '0',
            tone: 'teal',
            icon: 'car',
          },
          {
            title: 'Too big',
            lines: ['n = 123…789', 'flip: 987…321', 'too big for int'],
            value: '0',
            tone: 'red',
            icon: 'bomb',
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
        'Write the number as text, set a minus sign aside, swap the digit letters from both ends inwards, then glue the sign back on and read the text as a number.',
      ],
      note: 'If Atoi fails, the flipped number did not fit in an int, and the answer is 0.',
      scene: {
        kind: 'code',
        code: 'import "strconv"\n\nfunc reverseNumber(n int) int {\n\ttext := strconv.Itoa(n)\n\tsign := ""\n\tif text[0] == \'-\' {\n\t\tsign = "-"\n\t\ttext = text[1:]\n\t}\n\tdigits := []byte(text)\n\tfor left, right := 0, len(digits)-1; left < right; left, right = left+1, right-1 {\n\t\tdigits[left], digits[right] = digits[right], digits[left]\n\t}\n\tvalue, err := strconv.Atoi(sign + string(digits))\n\tif err != nil {\n\t\treturn 0\n\t}\n\treturn value\n}\n',
        notes: [
          {
            match: 'text := strconv.Itoa(n)',
            note: 'write the number as text',
            tone: 'teal',
            role: 'setup',
            why: 'As text, every digit is a letter that can be swapped; 4730 becomes "4730".',
          },
          {
            match: 'sign := ""',
            note: 'no sign unless we find one',
            tone: 'orange',
            role: 'setup',
            why: 'The minus must stay in front, so it is set aside before flipping.',
          },
          {
            match: "if text[0] == '-'",
            note: 'is the first letter a minus?',
            tone: 'orange',
            role: 'branch',
            why: 'Flipping "-507" whole would put the minus at the back: "705-".',
          },
          {
            match: 'sign = "-"',
            note: 'remember the minus',
            tone: 'orange',
            role: 'update',
            why: 'It goes back on in front after the flip.',
          },
          {
            match: 'text = text[1:]',
            note: 'keep only the digit letters',
            tone: 'orange',
            role: 'update',
            why: 'Only "507" is flipped.',
          },
          {
            match: 'digits := []byte(text)',
            note: 'a copy we are allowed to swap',
            tone: 'purple',
            role: 'setup',
            why: 'Go strings cannot change in place, so the letters are copied into a byte slice: O(d) extra room.',
          },
          {
            match: 'for left, right := 0, len(digits)-1; left < right;',
            note: 'two hands walk inwards',
            tone: 'blue',
            role: 'loop',
            why: 'Stops when the hands meet, so each pair is swapped once: 2 swaps for "4730".',
          },
          {
            match: 'digits[left], digits[right] = digits[right], digits[left]',
            note: 'swap the mirror pair',
            tone: 'purple',
            role: 'move',
            why: '"4730" → "0734" → "0374".',
          },
          {
            match: 'value, err := strconv.Atoi(sign + string(digits))',
            note: 'sign back on, read it as a number',
            tone: 'green',
            role: 'setup',
            why: 'Atoi drops the front zero, "0374" → 374, and reports if the number is too big for an int.',
          },
          {
            match: 'if err != nil',
            note: 'did the read fail?',
            tone: 'red',
            role: 'guard',
            why: 'This size check comes free with Atoi; the maths way never checks and would silently wrap.',
          },
          {
            match: 'return 0',
            note: 'too big for an int: answer 0',
            tone: 'red',
            role: 'result',
            why: '1234567890123456789 flipped does not fit, so the answer is 0.',
          },
          {
            match: 'return value',
            note: '374',
            tone: 'green',
            role: 'result',
            why: 'The flipped train, with its front zero gone.',
          },
        ],
        cost: {
          time: 'each letter is written, swapped, read once → O(d)',
          space: 'a text copy with one letter per digit → O(d)',
        },
      },
    },
  ],
};

export default spec;
