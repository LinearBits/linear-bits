import type { ArrayScene, ScribbleSpec, SpecBoardChip, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: s = "-3.5e+2" → true. Traps: "1e", "e3", "3-2", "1e2.5", "2e1e3" → all false.
 *
 * Instrumented trace (pythonSolution; flags after each character):
 *   "-3.5e+2"
 *     i=0 '-'  first char → ok          digit=F dot=F exp=F
 *     i=1 '3'                           digit=T dot=F exp=F
 *     i=2 '.'  no dot, no e yet → ok    digit=T dot=T exp=F
 *     i=3 '5'                           digit=T dot=T exp=F
 *     i=4 'e'  digit seen, no e → ok    digit=F dot=T exp=T
 *     i=5 '+'  right after e → ok       digit=F dot=T exp=T
 *     i=6 '2'                           digit=T dot=T exp=T
 *     end → return seenDigit = true
 *   "1e"    i=1 'e' → digit=F exp=T; end → seenDigit false → false
 *   "e3"    i=0 'e' with no digit seen → return false
 *   "3-2"   i=1 '-' and s[0] = '3' is not e → return false
 *   "1e2.5" i=3 '.' after the e → return false
 *   "2e1e3" i=3 'e' but an e was already seen → return false
 */

const s: SpecCell[] = ['-', '3', '.', '5', 'e', '+', '2'];
const pad = (text: string): SpecCell[] =>
  [...text.padEnd(5, ' ')].map((ch) => (ch === ' ' ? '' : ch));

const on = (yes: boolean) => (yes ? 'on' : 'off');
const flags = (digit: boolean, dot: boolean, exp: boolean): SpecBoardChip[] => [
  { label: 'digit', value: on(digit), tone: 'green' },
  { label: 'dot', value: on(dot), tone: 'blue' },
  { label: 'e', value: on(exp), tone: 'purple' },
];

const typed: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [{ label: 'typed', values: s }],
};

const spec: ScribbleSpec = {
  itemId: 'prep-strings-valid-number',
  title: 'How Valid Number works',
  kicker: 'A robot checker, three light switches, and one walk along the text',
  steps: [
    {
      id: 'story',
      label: 'The checker',
      title: 'Is this text a number?',
      tone: 'teal',
      body: [
        'A calculator app lets people type anything. Before doing maths, a [[teal|robot checker]] must decide: is the text a real number?',
        'Someone typed [[orange|-3.5e+2]]. That means −3.5 × 10², which is −350. The robot must answer **true** for it — and **false** for junk like “1e” or “3-2”.',
      ],
      note: '“e” means “times ten to the power of”: 2e3 = 2 × 1000 = 2000.',
      scene: {
        kind: 'story',
        headline: 'Number, or not a number?',
        props: [
          { icon: 'phone', label: 'Typed text', sub: '-3.5e+2', tone: 'orange' },
          { icon: 'robot', label: 'The checker', sub: 'reads left → right', tone: 'teal' },
          { icon: 'ticket', label: 'Verdict', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'No spaces, no other letters — only digits, + − . e E.',
      },
    },
    {
      id: 'what-counts',
      label: 'What counts?',
      title: 'What counts as a number?',
      tone: 'pink',
      body: [
        'A number is a [[blue|number part]] — an optional sign, then digits with at most one dot (7, 7., .5, -3.25) — optionally followed by an [[purple|e part]]: e or E and a signed whole number.',
        'Writing out every allowed pattern is a mess. The robot needs a simpler plan.',
      ],
      note: 'A dot is fine before the e but never after it: the power must be a whole number.',
      scene: {
        kind: 'cards',
        headline: 'Two parts, and things that break them',
        cards: [
          {
            title: 'Number part',
            lines: ['7  7.  .5  -3.25', 'sign, digits, dot'],
            value: '✓',
            tone: 'blue',
          },
          {
            title: 'e part',
            lines: ['e or E, then', 'a signed integer', '2e10  1E-3'],
            value: '✓',
            tone: 'purple',
          },
          {
            title: 'Not allowed',
            lines: ['spaces, letters', 'two dots, two e’s', 'e with no digits'],
            value: '✗',
            tone: 'red',
          },
        ],
      },
    },
    {
      id: 'switches',
      label: 'Three switches',
      title: 'Three light switches',
      tone: 'orange',
      body: [
        'The robot reads one character at a time and keeps three lights: [[green|digit seen]], [[blue|dot seen]], [[purple|e seen]]. A digit turns the digit light on.',
        'A **sign** is fine only first or right after e. An **e** needs the digit light on and the e light off — then e goes on and digit goes **off**. A **dot** needs both dot and e off.',
        'Anything else? False at once. At the end the digit light must be on.',
      ],
      note: 'Digit goes off at the e because the power needs digits of its own: “1e” is not a number.',
      scene: {
        kind: 'story',
        headline: 'Three lights the robot keeps',
        props: [
          { icon: 'bulb', label: 'Digit seen?', sub: 'needed at the end', tone: 'green' },
          { icon: 'bulb', label: 'Dot seen?', sub: 'only one dot', tone: 'blue' },
          { icon: 'bulb', label: 'e seen?', sub: 'only one e', tone: 'purple' },
        ],
        footer: 'e: digit light off again — the power needs its own digits.',
      },
    },
    {
      id: 'walk',
      label: 'Read -3.5e+2',
      title: 'Walk along -3.5e+2',
      tone: 'green',
      body: [
        'Watch the three lights as the robot reads each character. Each one passes its check, and the [[green|digit]] light goes off and on again around the e.',
      ],
      note: 'The sign check looks one character back: is it the very start, or an e?',
      scene: {
        ...typed,
        headline: 'One character at a time',
        frames: [
          {
            hint: 'Start: all three lights are off.',
            board: flags(false, false, false),
          },
          {
            hint: '“-” is the very first character, so a sign is fine here.',
            pointers: [{ at: 0, label: 'i', tone: 'teal' }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
            board: flags(false, false, false),
          },
          {
            hint: '“3” is a digit: the digit light goes on.',
            pointers: [{ at: 1, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'green', style: 'fill' },
            ],
            board: flags(true, false, false),
          },
          {
            hint: '“.”: no dot yet and no e yet, so it is fine. The dot light goes on.',
            pointers: [{ at: 2, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'blue', style: 'fill' },
            ],
            board: flags(true, true, false),
          },
          {
            hint: '“5” is a digit: the digit light stays on.',
            pointers: [{ at: 3, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'green', style: 'fill' },
            ],
            board: flags(true, true, false),
          },
          {
            hint: '“e”: a digit came before and no e yet — fine. e goes on, digit goes off.',
            pointers: [{ at: 4, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, tone: 'purple', style: 'fill' },
            ],
            board: flags(false, true, true),
          },
          {
            hint: '“+”: the character before it is e, so a sign is allowed here.',
            pointers: [{ at: 5, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'done' },
              { from: 5, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 5, to: 4, tone: 'orange', label: 'after e ✓' }],
            board: flags(false, true, true),
          },
          {
            hint: '“2” is a digit: the digit light comes back on — the power has a digit.',
            pointers: [{ at: 6, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, to: 5, tone: 'green', style: 'done' },
              { from: 6, tone: 'green', style: 'fill' },
            ],
            board: flags(true, true, true),
          },
          {
            hint: 'The end. Is the digit light on? Yes → true.',
            pointers: [{ at: 7, label: 'end', tone: 'pink' }],
            marks: [{ from: 0, to: 6, tone: 'green', style: 'done' }],
            board: [...flags(true, true, true), { label: 'return', value: 'true', tone: 'pink' }],
            say: { text: 'digit light on at the end → true', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'traps',
      label: 'Five traps',
      title: 'Five texts that fail',
      tone: 'red',
      body: [
        'Each switch catches a different mistake. The robot stops at the [[red|first broken rule]] and answers false — it never reads the rest.',
        '“1e” is sneaky: every character passes, but the digit light is off at the end.',
      ],
      note: 'All five come out false when the solution is run on them.',
      scene: {
        kind: 'array',
        headline: 'Where each one breaks',
        rows: [{ label: 'typed', values: pad('1e') }],
        frames: [
          {
            hint: '“1e”: the e turns digit off, then the text ends. Digit off → false.',
            pointers: [{ at: 2, label: 'end', tone: 'red' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'purple', style: 'fill' },
            ],
            board: [...flags(false, false, true), { label: 'return', value: 'false', tone: 'red' }],
            say: { text: 'the power has no digits', tone: 'red' },
          },
          {
            hint: '“e3”: an e first, before any digit. False at once.',
            fresh: true,
            values: [pad('e3')],
            pointers: [{ at: 0, label: 'i', tone: 'red' }],
            marks: [{ from: 0, tone: 'red', style: 'cross' }],
            board: [
              ...flags(false, false, false),
              { label: 'return', value: 'false', tone: 'red' },
            ],
            say: { text: 'e needs a digit before it', tone: 'red' },
          },
          {
            hint: '“3-2”: a sign, but the character before it is 3, not e. False.',
            fresh: true,
            values: [pad('3-2')],
            pointers: [{ at: 1, label: 'i', tone: 'red' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'red', style: 'cross' },
            ],
            hops: [{ from: 1, to: 0, tone: 'red', label: 'not e ✗' }],
            board: [...flags(true, false, false), { label: 'return', value: 'false', tone: 'red' }],
            say: { text: 'a sign only at the start or after e', tone: 'red' },
          },
          {
            hint: '“1e2.5”: a dot after the e is not allowed. False.',
            fresh: true,
            values: [pad('1e2.5')],
            pointers: [{ at: 3, label: 'i', tone: 'red' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'red', style: 'cross' },
            ],
            board: [...flags(true, false, true), { label: 'return', value: 'false', tone: 'red' }],
            say: { text: 'the power must be a whole number', tone: 'red' },
          },
          {
            hint: '“2e1e3”: a second e, but the e light is already on. False.',
            fresh: true,
            values: [pad('2e1e3')],
            pointers: [{ at: 3, label: 'i', tone: 'red' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'red', style: 'cross' },
            ],
            board: [...flags(true, false, true), { label: 'return', value: 'false', tone: 'red' }],
            say: { text: 'only one e allowed', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'Every character of [[orange|-3.5e+2]] passed its check, and the digit light was on at the end. So the answer is [[pink|true]].',
        'One walk, three lights — no list of patterns needed.',
      ],
      note: 'Answer: true (it is −3.5 × 10² = −350).',
      scene: {
        ...typed,
        headline: 'All seven characters pass',
        frames: [
          {
            hint: 'Number part −3.5, then the e part +2: −3.5 × 100 = −350.',
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'bracket' },
              { from: 4, to: 6, tone: 'purple', style: 'bracket' },
              { from: 0, to: 6, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'answer', value: 'true', tone: 'pink' }],
            say: { text: '-3.5e+2 is a number ✓', tone: 'pink' },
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
        'The three lights are three booleans. Each branch of the if-chain is one kind of character with its own check; anything that fails returns false straight away.',
      ],
      note: 'One look at each character and three booleans of memory.',
      scene: {
        kind: 'code',
        code: "func isNumber(s string) bool {\n\tseenDigit, seenDot, seenExp := false, false, false\n\tfor i := 0; i < len(s); i++ {\n\t\tc := s[i]\n\t\tif c >= '0' && c <= '9' {\n\t\t\tseenDigit = true\n\t\t} else if c == '+' || c == '-' {\n\t\t\tif i > 0 && s[i-1] != 'e' && s[i-1] != 'E' {\n\t\t\t\treturn false\n\t\t\t}\n\t\t} else if c == 'e' || c == 'E' {\n\t\t\tif seenExp || !seenDigit {\n\t\t\t\treturn false\n\t\t\t}\n\t\t\tseenExp = true\n\t\t\tseenDigit = false\n\t\t} else if c == '.' {\n\t\t\tif seenDot || seenExp {\n\t\t\t\treturn false\n\t\t\t}\n\t\t\tseenDot = true\n\t\t} else {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn seenDigit\n}\n",
        notes: [
          {
            match: 'seenDigit, seenDot, seenExp :=',
            note: 'the three lights, all off',
            tone: 'orange',
            role: 'setup',
            why: 'Three on/off lights hold everything the robot must remember, instead of a list of patterns.',
          },
          {
            match: 'for i := 0; i < len(s); i++ {',
            note: 'read one character at a time',
            tone: 'teal',
            role: 'loop',
            why: 'Each character is checked once, and the first broken rule stops the walk.',
          },
          {
            match: 'c := s[i]',
            note: 'the character being checked',
            tone: 'teal',
            role: 'setup',
            why: 'Naming it keeps the if-chain short.',
          },
          {
            match: "if c >= '0' && c <= '9' {",
            note: 'a digit?',
            tone: 'green',
            role: 'branch',
            why: 'Digits are always allowed; in -3.5e+2 they are 3, 5 and 2.',
          },
          {
            match: 'seenDigit = true',
            note: 'a digit: digit light on',
            tone: 'green',
            role: 'update',
            why: 'The [[green|digit]] light shows the current part has at least one digit.',
          },
          {
            match: "} else if c == '+' || c == '-' {",
            note: 'a sign?',
            tone: 'red',
            role: 'branch',
            why: 'Signs are allowed only in two places, so they get their own check.',
          },
          {
            match: "s[i-1] != 'e'",
            note: 'a sign not first and not after e: ✗',
            tone: 'red',
            role: 'compare',
            why: '- at i = 0 and + right after e pass; 3-2 fails because its - follows a 3.',
          },
          {
            match: 'return false',
            note: 'sign in the wrong place',
            tone: 'red',
            role: 'result',
            why: '3-2 stops here at i = 1.',
          },
          {
            match: "} else if c == 'e' || c == 'E' {",
            note: 'an e?',
            tone: 'purple',
            role: 'branch',
            why: 'An e starts the power part, which has its own rules.',
          },
          {
            match: 'seenExp || !seenDigit',
            note: 'second e, or no digit before: ✗',
            tone: 'red',
            role: 'compare',
            why: 'e3 has no digit before its e; 2e1e3 has a second e.',
          },
          {
            match: 'return false',
            note: 'bad e: false',
            tone: 'red',
            role: 'result',
            why: 'e3 stops at i = 0; 2e1e3 at i = 3.',
          },
          {
            match: 'seenExp = true',
            note: 'e light on',
            tone: 'purple',
            role: 'update',
            why: 'From now on a dot is not allowed, and a second e would fail.',
          },
          {
            match: 'seenDigit = false',
            note: 'the power needs its own digits',
            tone: 'purple',
            role: 'update',
            why: 'Turning digit off means 1e fails at the end: the power never got a digit.',
          },
          {
            match: "} else if c == '.' {",
            note: 'a dot?',
            tone: 'blue',
            role: 'branch',
            why: 'A dot may appear once, and only before any e.',
          },
          {
            match: 'seenDot || seenExp',
            note: 'second dot, or dot after e: ✗',
            tone: 'red',
            role: 'compare',
            why: '1e2.5 fails here: the power must be a whole number.',
          },
          {
            match: 'return false',
            note: 'bad dot: false',
            tone: 'red',
            role: 'result',
            why: '1e2.5 stops at i = 3.',
          },
          {
            match: 'seenDot = true',
            note: 'dot light on',
            tone: 'blue',
            role: 'update',
            why: 'The [[blue|dot]] light blocks a second dot later, like in 3.5.1.',
          },
          {
            match: '} else {',
            note: 'any other character: ✗',
            tone: 'red',
            role: 'branch',
            why: 'Letters other than e, spaces and other symbols can never be part of a number.',
          },
          {
            match: 'return false',
            note: 'a stray character: false',
            tone: 'red',
            role: 'result',
            why: 'Text like 12a stops at the a.',
          },
          {
            match: 'return seenDigit',
            note: 'digit light on at the end?',
            tone: 'pink',
            role: 'result',
            why: '-3.5e+2 ends on the digit 2, so true; 1e ends with the light off, so false.',
          },
        ],
        cost: { time: 'one look at each character → O(n)', space: 'three booleans → O(1)' },
      },
    },
  ],
};

export default spec;
