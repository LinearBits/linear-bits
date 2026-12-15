import type { ArrayScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: s = "-3.5e+2" → true (same as the main explainer). Traps: "1e", "e3", "3-2",
 * "1e2.5", "2e1e3" → all false. Extra example "x12" shows why the pattern is pinned by ^ … $.
 *
 * Pattern: ^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$
 * Run with FindStringSubmatchIndex (spans are [from, to)):
 *   "-3.5e+2" → whole [0,7], number part [1,4] "3.5", dot part [2,4] ".5", e part [4,7] "e+2" → true
 * Longest start the pattern can cover (same pattern without the final $), then MatchString:
 *   "1e"    covers "1"   (e part needs digits, so it is skipped) → "e" left over → false
 *   "e3"    covers nothing: a number part must begin with a digit or a dot      → false
 *   "3-2"   covers "3"   → "-2" left over                                        → false
 *   "1e2.5" covers "1e2" (number "1", e part "e2") → ".5" left over             → false
 *   "2e1e3" covers "2e1" (number "2", e part "e1") → "e3" left over             → false
 *   "x12"   with ^ … $ → false; the same pattern with no ^ and $ finds "12" → true
 */

const s: SpecCell[] = ['-', '3', '.', '5', 'e', '+', '2'];
const pad = (text: string): SpecCell[] =>
  [...text.padEnd(5, ' ')].map((ch) => (ch === ' ' ? '' : ch));

const typed: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [{ label: 'typed', values: s }],
};

const spec: ScribbleSpec = {
  itemId: 'prep-strings-valid-number',
  solution: {
    approachId: 'regular-expression-validator',
    label: 'Regular-expression validator',
    file: 'variants/regular-expression.go',
  },
  title: 'Valid Number with one pattern',
  kicker: 'Describe a number once as a pattern, then ask if the whole text fits it',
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
          { icon: 'robot', label: 'The checker', sub: 'holds up a pattern', tone: 'teal' },
          { icon: 'ticket', label: 'Verdict', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: hold the text up to one pattern of a number.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Three lights, or one pattern?',
      tone: 'pink',
      body: [
        'The main way reads the text one character at a time and keeps three lights on or off: digit seen, dot seen, e seen.',
        'This way writes down **what a number looks like** as a [[purple|regular expression]] — a pattern — and lets Go’s regexp engine check whether the whole text fits it.',
      ],
      note: 'The code is one line, but the work hides in the engine. Go’s regexp is built to run in time in step with the text: still O(n).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to check -3.5e+2',
        cards: [
          {
            title: 'Three lights',
            lines: ['read char by char', 'digit, dot, e switches', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'One pattern',
            lines: ['describe a number once', 'the engine checks it', 'must cover the whole text'],
            value: 'O(n)',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the pattern.',
      },
    },
    {
      id: 'pattern',
      label: 'The pattern',
      title: 'A number is three pieces in a row',
      tone: 'orange',
      body: [
        'The pattern, piece by piece: a [[orange|sign]] [+-]? (one + or −, or none), a [[blue|number part]] — digits, maybe a dot and more digits (7. counts), or a dot then digits — and an optional [[purple|e part]]: e or E, maybe a sign, digits.',
        '^ at the front and $ at the back pin the pattern to the **whole** text.',
      ],
      note: '? means “maybe”, + means “one or more”, * means “any number, even none”, | means “or”.',
      scene: {
        kind: 'cards',
        headline: '-3.5e+2 = sign + number part + e part',
        cards: [
          {
            title: 'Sign',
            lines: ['[+-]?', 'a + or −, or none'],
            value: '-',
            tone: 'orange',
          },
          {
            title: 'Number part',
            lines: ['3, 3. or 3.5,', 'or a dot + digits', 'like .5'],
            value: '3.5',
            tone: 'blue',
          },
          {
            title: 'e part',
            lines: ['maybe: e or E,', 'maybe a sign,', 'then digits'],
            value: 'e+2',
            tone: 'purple',
          },
        ],
        footer: 'Every piece has to fit, in order, with nothing left over.',
      },
    },
    {
      id: 'walk',
      label: 'Fit -3.5e+2',
      title: 'Lay the pattern over -3.5e+2',
      tone: 'green',
      body: [
        'Watch which characters each piece of the pattern covers. The engine finds this fit for us; we just read it off.',
      ],
      note: 'These are the very spans Go reports for the pattern’s groups on -3.5e+2.',
      scene: {
        ...typed,
        headline: 'Which piece covers which characters',
        frames: [
          {
            hint: '^ pins the start before “-”; $ pins the end after “2”. All 7 must be covered.',
            pointers: [
              { at: 0, label: '^', tone: 'teal' },
              { at: 7, label: '$', tone: 'pink' },
            ],
            board: [{ label: 'pattern', value: 'sign, number, e part' }],
          },
          {
            hint: 'The sign piece [+-]? covers the “-”.',
            pointers: [{ at: 0, label: '^', tone: 'teal' }],
            marks: [{ from: 0, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'piece', value: '[+-]?', tone: 'orange' },
              { label: 'covers', value: '-', tone: 'orange' },
            ],
          },
          {
            hint: 'The number part starts with digits, [0-9]+: it covers “3”.',
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'piece', value: '[0-9]+', tone: 'blue' },
              { label: 'covers', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'Its optional dot part ([.][0-9]*)? covers “.5”: a dot, then a digit.',
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, to: 3, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'piece', value: '([.][0-9]*)?', tone: 'blue' },
              { label: 'covers', value: '.5', tone: 'blue' },
            ],
          },
          {
            hint: 'The optional e part covers “e+2”: an e, a sign, then digits.',
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, to: 6, tone: 'purple', style: 'bracket' },
            ],
            board: [
              { label: 'piece', value: '([eE][+-]?[0-9]+)?', tone: 'purple' },
              { label: 'covers', value: 'e+2', tone: 'purple' },
            ],
          },
          {
            hint: 'Nothing is left before $: the pieces cover all 7 characters. MatchString → true.',
            pointers: [{ at: 7, label: '$', tone: 'pink' }],
            marks: [{ from: 0, to: 6, tone: 'green', style: 'done' }],
            board: [
              { label: 'covered', value: '7 of 7', tone: 'green' },
              { label: 'return', value: 'true', tone: 'pink' },
            ],
            say: { text: 'the whole text fits the pattern → true', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'traps',
      label: 'Five traps',
      title: 'Five texts that don’t fit',
      tone: 'red',
      body: [
        'For each trap, the pattern covers as much of the start as it can — and then something is [[red|left over]] that no piece is allowed to cover, so $ can’t be reached.',
        '“1e” is sneaky: the e part needs digits after the e, so it can’t cover “e” alone.',
      ],
      note: 'All five come out false when the solution is run on them.',
      scene: {
        kind: 'array',
        headline: 'How far the pattern gets',
        rows: [{ label: 'typed', values: pad('1e') }],
        frames: [
          {
            hint: '“1e”: the number part covers “1”. The e part needs digits after e — none. False.',
            pointers: [{ at: 1, label: 'stuck', tone: 'red' }],
            marks: [
              { from: 0, tone: 'blue', style: 'bracket' },
              { from: 1, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'covered', value: '1', tone: 'blue' },
              { label: 'left over', value: 'e', tone: 'red' },
              { label: 'return', value: 'false', tone: 'red' },
            ],
            say: { text: 'the power has no digits', tone: 'red' },
          },
          {
            hint: '“e3”: a number part must begin with a digit or a dot. “e” is neither. False.',
            fresh: true,
            values: [pad('e3')],
            pointers: [{ at: 0, label: 'stuck', tone: 'red' }],
            marks: [{ from: 0, to: 1, tone: 'red', style: 'cross' }],
            board: [
              { label: 'covered', value: 'nothing', tone: 'blue' },
              { label: 'left over', value: 'e3', tone: 'red' },
              { label: 'return', value: 'false', tone: 'red' },
            ],
            say: { text: 'no digits before the e', tone: 'red' },
          },
          {
            hint: '“3-2”: the number part covers “3”. A sign may only start the text or follow e. False.',
            fresh: true,
            values: [pad('3-2')],
            pointers: [{ at: 1, label: 'stuck', tone: 'red' }],
            marks: [
              { from: 0, tone: 'blue', style: 'bracket' },
              { from: 1, to: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'covered', value: '3', tone: 'blue' },
              { label: 'left over', value: '-2', tone: 'red' },
              { label: 'return', value: 'false', tone: 'red' },
            ],
            say: { text: 'no piece covers a sign in the middle', tone: 'red' },
          },
          {
            hint: '“1e2.5”: number “1”, e part “e2”. The e part takes digits only, so “.5” is left.',
            fresh: true,
            values: [pad('1e2.5')],
            pointers: [{ at: 3, label: 'stuck', tone: 'red' }],
            marks: [
              { from: 0, tone: 'blue', style: 'bracket' },
              { from: 1, to: 2, tone: 'purple', style: 'bracket' },
              { from: 3, to: 4, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'covered', value: '1e2', tone: 'blue' },
              { label: 'left over', value: '.5', tone: 'red' },
              { label: 'return', value: 'false', tone: 'red' },
            ],
            say: { text: 'the power must be a whole number', tone: 'red' },
          },
          {
            hint: '“2e1e3”: number “2”, e part “e1”. There is only one e part, so “e3” is left.',
            fresh: true,
            values: [pad('2e1e3')],
            pointers: [{ at: 3, label: 'stuck', tone: 'red' }],
            marks: [
              { from: 0, tone: 'blue', style: 'bracket' },
              { from: 1, to: 2, tone: 'purple', style: 'bracket' },
              { from: 3, to: 4, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'covered', value: '2e1', tone: 'blue' },
              { label: 'left over', value: 'e3', tone: 'red' },
              { label: 'return', value: 'false', tone: 'red' },
            ],
            say: { text: 'only one e allowed', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'pins',
      label: 'Why ^ and $',
      title: 'Why the pattern is pinned at both ends',
      tone: 'purple',
      body: [
        'Without ^ and $, MatchString only asks: is there a number **somewhere** inside? In “x12” it finds “12” and says true — wrong.',
        'The [[teal|^]] says “start at the first character” and the [[pink|$]] says “end at the last one”, so the number must be the whole text.',
      ],
      note: 'Both versions were run on x12: unpinned → true, pinned → false.',
      scene: {
        kind: 'array',
        headline: 'The text x12',
        rows: [{ label: 'typed', values: ['x', '1', '2'] }],
        frames: [
          {
            hint: 'No pins: the pattern may fit anywhere. It finds the number “12” inside. True ✗',
            marks: [
              { from: 1, to: 2, tone: 'orange', style: 'bracket' },
              { from: 0, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'no ^ $', value: 'true', tone: 'red' },
              { label: 'found', value: '12', tone: 'orange' },
            ],
            say: { text: 'a number inside is not enough', tone: 'red' },
          },
          {
            hint: 'With ^, the fit must start at “x”. x is not a sign, digit or dot. False ✓',
            pointers: [
              { at: 0, label: '^', tone: 'teal' },
              { at: 3, label: '$', tone: 'pink' },
            ],
            marks: [{ from: 0, tone: 'red', style: 'cross' }],
            board: [
              { label: 'with ^ $', value: 'false', tone: 'green' },
              { label: 'stuck at', value: 'x', tone: 'red' },
            ],
            say: { text: 'the whole text must be the number', tone: 'purple' },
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
        'The pattern covers [[orange|-3.5e+2]] from ^ to $: sign “-”, number part “3.5”, e part “e+2”. So the answer is [[pink|true]].',
      ],
      note: 'Answer: true (it is −3.5 × 10² = −350).',
      scene: {
        ...typed,
        headline: 'Three pieces cover all seven characters',
        frames: [
          {
            hint: 'Sign −, number part 3.5, e part +2: −3.5 × 100 = −350.',
            marks: [
              { from: 0, tone: 'orange', style: 'bracket' },
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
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
        'The pattern is compiled once, when the program starts. isNumber just asks whether the whole text matches it.',
      ],
      note: 'The engine reads the text once; no extra memory grows with it.',
      scene: {
        kind: 'code',
        code: 'import "regexp"\n\nvar validNumberPattern = regexp.MustCompile("^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$")\n\nfunc isNumber(s string) bool {\n\treturn validNumberPattern.MatchString(s)\n}\n',
        notes: [
          {
            match: 'import "regexp"',
            note: 'Go’s regular-expression package',
            tone: 'purple',
            role: 'setup',
            why: 'The pattern machine is borrowed, so no hand-written state checks are needed.',
          },
          {
            match: 'var validNumberPattern = regexp.MustCompile(',
            note: 'sign, number part, e part; ^ $ pin it',
            tone: 'orange',
            role: 'setup',
            why: 'Compiled once when the program starts, not on every call. MustCompile panics if the pattern itself is broken.',
          },
          {
            match: 'func isNumber(s string) bool',
            note: 'one question per text',
            tone: 'teal',
            role: 'setup',
            why: 'All the rules live in the pattern, so the function is a single question.',
          },
          {
            match: 'return validNumberPattern.MatchString(s)',
            note: 'true only if the pieces cover it all',
            tone: 'pink',
            role: 'result',
            why: 'Short to write, but the rules hide inside the pattern: 1e fails because the e part needs digits.',
          },
        ],
        cost: {
          time: 'the engine sweeps the text in linear time → O(n)',
          space: 'nothing that grows with the text → O(1) beyond the engine',
        },
      },
    },
  ],
};

export default spec;
