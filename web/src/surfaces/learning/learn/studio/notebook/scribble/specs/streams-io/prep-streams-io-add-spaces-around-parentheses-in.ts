import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = " x(a  b)" (a leading space, a double space) → "x ( a b )".
 * Instrumented Go reference (Python agrees), builder text and prevSpace after each byte:
 *   ' ' → ""            true   (start is true, so the leading space is dropped)
 *   'x' → "x"           false
 *   '(' → "x ( "        true
 *   'a' → "x ( a"       false
 *   ' ' → "x ( a "      true
 *   ' ' → "x ( a "      true   (second space dropped)
 *   'b' → "x ( a b"     false
 *   ')' → "x ( a b ) "  true
 *   TrimSpace → "x ( a b )" (9 characters).
 * Naive s.replace("(", " ( ").replace(")", " ) ") gives " x ( a  b ) ".
 */

const S = '␣';
const _ = '';
const input = [S, 'x', '(', 'a', S, S, 'b', ')'];

/** Output row: the builder's characters, padded to 10 boxes. */
const out = (text: string) => {
  const cells = [...text].map((ch) => (ch === ' ' ? S : ch));
  while (cells.length < 10) cells.push(_);
  return cells;
};

const at = (i: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 0, at: i, label: 'i', tone: 'blue' },
];

const flag = (prevSpace: boolean, i: number) => [
  { label: 'char', value: input[i] ?? '—', tone: 'blue' as const },
  {
    label: 'prevSpace',
    value: String(prevSpace),
    tone: prevSpace ? ('purple' as const) : ('orange' as const),
  },
];

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-add-spaces-around-parentheses-in',
  title: 'How Add Spaces Around Parens works',
  kicker: 'A typist with one sticky note: “did I just type a space?”',
  steps: [
    {
      id: 'story',
      label: 'The messy line',
      title: 'Give every bracket some room',
      tone: 'teal',
      body: [
        'Someone typed [[teal|␣x(a␣␣b)]] (each ␣ is a space). The brackets are squashed against their neighbours, and the spaces are uneven.',
        'Retype it so every **(** and **)** has exactly one space on each side, every run of spaces becomes one space, and no space sits at either end.',
      ],
      note: 'Goal: "x ( a b )". The letters stay in the same order; only spaces change.',
      scene: {
        kind: 'story',
        headline: 'Brackets get one space on each side',
        props: [
          { icon: 'letters', label: 'Messy line', sub: '␣x(a␣␣b)', tone: 'teal', badge: '8' },
          { icon: 'person', label: 'Typist', sub: 'one char at a time', tone: 'orange' },
          { icon: 'flag', label: 'Tidy line', sub: 'x␣(␣a␣b␣)', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'reads', tone: 'faint' },
          { from: 1, to: 2, label: 'types', tone: 'faint', dashed: true },
        ],
        footer: 'Read left to right once, type the tidy copy as you go.',
      },
    },
    {
      id: 'naive',
      label: 'Just replace?',
      title: 'Swap ( for ␣(␣ and you are done?',
      tone: 'red',
      body: [
        'Tempting: replace every **(** with ␣(␣ and every **)** with ␣)␣. On our line that gives [[red|␣x␣(␣a␣␣b␣)␣]].',
        'The brackets got room, but the double space is still there and both ends have a stray space. Fixing those needs more passes over the line.',
      ],
      note: 'Worse: if the line already had "a (b", the replace would make two spaces before the bracket.',
      scene: {
        kind: 'cards',
        headline: 'Replace, or type it tidy in one pass?',
        cards: [
          {
            title: 'Replace',
            lines: ['␣x␣(␣a␣␣b␣)␣', 'double space stays', 'spaces at both ends'],
            value: 'messy',
            tone: 'red',
            icon: 'letters',
          },
          {
            title: 'One tidy pass',
            lines: ['x␣(␣a␣b␣)', 'remember the last space', 'trim the very end'],
            value: 'tidy',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'One pass, one sticky note, one trim at the end.',
      },
    },
    {
      id: 'rules',
      label: 'Three kinds of char',
      title: 'Every character is one of three kinds',
      tone: 'orange',
      body: [
        'The typist keeps one sticky note, [[purple|prevSpace]]: "the last thing I typed was a space". It starts as **true**, as if a space sat before the line.',
        'Then each character follows one rule. A space is only typed if the note says false, so two spaces never touch.',
      ],
      note: 'Starting the note at true is what drops spaces at the very front.',
      scene: {
        kind: 'cards',
        headline: 'What the typist does with each char',
        cards: [
          {
            title: '( or )',
            lines: ['false? ␣ first', 'bracket, then ␣', 'note = true'],
            tone: 'blue',
            icon: 'puzzle',
          },
          {
            title: 'a space',
            lines: ['false? type ␣', 'true? skip it', 'note = true'],
            tone: 'purple',
            icon: 'scroll',
          },
          {
            title: 'anything else',
            lines: ['type it as it is', 'note = false'],
            tone: 'orange',
            icon: 'letters',
          },
        ],
        footer: 'Brackets always end with a space, so the note becomes true.',
      },
    },
    {
      id: 'walk',
      label: 'Type it out',
      title: 'One pass over ␣x(a␣␣b)',
      tone: 'green',
      body: [
        'Pointer [[blue|i]] reads the messy line. The bottom row is what the typist has typed so far. The board shows the sticky note after each character.',
      ],
      note: 'The builder ends with one stray space after the last bracket. The trim takes care of it.',
      scene: {
        kind: 'array',
        headline: 'Read the top row, type the bottom row',
        rows: [
          { label: 'line', values: input },
          { label: 'typed', values: out('') },
        ],
        frames: [
          {
            hint: 'Nothing typed yet. The sticky note starts as true.',
            board: [{ label: 'prevSpace', value: 'true', tone: 'purple' }],
          },
          {
            hint: 'A space, and the note says true: skip it. No space at the front.',
            pointers: at(0),
            marks: [{ row: 0, from: 0, tone: 'faint', style: 'cross' }],
            board: flag(true, 0),
          },
          {
            hint: 'x is a plain letter: type it. The note flips to false.',
            values: [input, out('x')],
            pointers: at(1),
            board: flag(false, 1),
          },
          {
            hint: '( with the note false: type a space, the bracket, and a space. Note = true.',
            values: [input, out('x ( ')],
            pointers: at(2),
            marks: [{ row: 1, from: 1, to: 3, tone: 'blue', style: 'fill' }],
            board: flag(true, 2),
          },
          {
            hint: 'a is a plain letter: type it. Note = false.',
            values: [input, out('x ( a')],
            pointers: at(3),
            board: flag(false, 3),
          },
          {
            hint: 'A space with the note false: type one space. Note = true.',
            values: [input, out('x ( a ')],
            pointers: at(4),
            marks: [{ row: 1, from: 5, tone: 'purple', style: 'fill' }],
            board: flag(true, 4),
          },
          {
            hint: 'Another space, but the note says true: skip it. The double space shrinks to one.',
            pointers: at(5),
            marks: [{ row: 0, from: 5, tone: 'faint', style: 'cross' }],
            board: flag(true, 5),
          },
          {
            hint: 'b is a plain letter: type it. Note = false.',
            values: [input, out('x ( a b')],
            pointers: at(6),
            board: flag(false, 6),
          },
          {
            hint: ') with the note false: type a space, the bracket, and a space. Note = true.',
            values: [input, out('x ( a b ) ')],
            pointers: at(7),
            marks: [{ row: 1, from: 7, to: 9, tone: 'blue', style: 'fill' }],
            board: flag(true, 7),
          },
          {
            hint: 'The line is read. TrimSpace cuts the one space left at the end.',
            values: [input, out('x ( a b )')],
            marks: [{ row: 1, from: 0, to: 8, tone: 'green', style: 'done' }],
            board: [
              { label: 'trim', value: '1 space cut', tone: 'red' },
              { label: 'length', value: '9' },
            ],
            say: { text: 'typed: x ( a b )', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'note',
      label: 'The sticky note',
      title: 'Why two spaces can never touch',
      tone: 'purple',
      body: [
        'Every time the typist types a space, the note becomes **true**. While the note is true, spaces are skipped.',
        'The note only goes back to false when a real character is typed. So between two typed spaces there is always a real character.',
      ],
      note: 'A bracket types its own space before it only if the note is false: no doubles there either.',
      scene: {
        kind: 'array',
        headline: 'The two spaces between a and b',
        rows: [
          { label: 'line', values: input },
          { label: 'typed', values: out('x ( a ') },
        ],
        frames: [
          {
            hint: 'At i = 4 the note was false, so one space was typed. At i = 5 it is true: skipped.',
            pointers: [
              { row: 0, at: 4, label: 'typed', tone: 'purple' },
              { row: 0, at: 5, label: 'skip', tone: 'red' },
            ],
            marks: [
              { row: 0, from: 5, tone: 'faint', style: 'cross' },
              { row: 1, from: 5, tone: 'purple', style: 'fill' },
            ],
            links: [{ from: [0, 4], to: [1, 5], tone: 'purple' }],
            board: [{ label: 'prevSpace', value: 'true', tone: 'purple' }],
            say: { text: 'two spaces in, one space out', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'x ( a b )',
      tone: 'pink',
      body: [
        'The tidy line is [[pink|x␣(␣a␣b␣)]]: nine characters. Each bracket has one space on each side, the double space became one, and nothing hangs off either end.',
      ],
      note: 'The front was tidy thanks to the note starting at true; the back was tidy thanks to the trim.',
      scene: {
        kind: 'array',
        headline: 'Messy in, tidy out',
        rows: [
          { label: 'line', values: input },
          { label: 'tidy', values: out('x ( a b )').slice(0, 9) },
        ],
        frames: [
          {
            hint: 'Brackets in blue, each with one space on each side.',
            marks: [
              { row: 1, from: 2, tone: 'blue', style: 'ring' },
              { row: 1, from: 8, tone: 'blue', style: 'ring' },
              { row: 1, from: 0, to: 8, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'in', value: '8 chars' },
              { label: 'out', value: '9 chars', tone: 'green' },
            ],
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
        'A strings.Builder is the typed row and prevSpace is the sticky note. One loop over the bytes picks one of the three rules; TrimSpace tidies the end.',
      ],
      note: 'The front never gets a space, so the trim only has the end to tidy: a bracket’s or a space’s last ␣.',
      scene: {
        kind: 'code',
        code: "import (\n\t\"strings\"\n)\n\nfunc addSpacesAroundParenthesesIn(s string) string {\n\tvar out strings.Builder\n\tprevSpace := true\n\tfor i := 0; i < len(s); i++ {\n\t\tch := s[i]\n\t\tif ch == '(' || ch == ')' {\n\t\t\tif !prevSpace {\n\t\t\t\tout.WriteByte(' ')\n\t\t\t}\n\t\t\tout.WriteByte(ch)\n\t\t\tout.WriteByte(' ')\n\t\t\tprevSpace = true\n\t\t} else if ch == ' ' {\n\t\t\tif !prevSpace {\n\t\t\t\tout.WriteByte(' ')\n\t\t\t}\n\t\t\tprevSpace = true\n\t\t} else {\n\t\t\tout.WriteByte(ch)\n\t\t\tprevSpace = false\n\t\t}\n\t}\n\treturn strings.TrimSpace(out.String())\n}\n",
        notes: [
          {
            match: 'var out strings.Builder',
            note: 'the typed row',
            tone: 'green',
            role: 'setup',
            why: 'A Builder grows the tidy copy one byte at a time without re-copying the whole string on every char.',
          },
          {
            match: 'prevSpace := true',
            note: 'the note starts true: no front space',
            tone: 'purple',
            role: 'setup',
            why: 'Starting true acts as if a space was just typed, so the leading ␣ of ␣x(a␣␣b) is skipped.',
          },
          {
            match: 'for i := 0; i < len(s); i++',
            note: 'read the messy line left to right',
            tone: 'blue',
            role: 'loop',
            why: 'One pass is enough: each char is decided by itself plus the [[purple|sticky note]], nothing later.',
          },
          {
            match: 'ch := s[i]',
            note: 'the char under the finger',
            tone: 'blue',
            role: 'lookup',
            why: 'Reading one byte at a time is safe here: brackets and spaces are all single-byte characters.',
          },
          {
            match: "if ch == '(' || ch == ')'",
            note: 'a bracket',
            tone: 'blue',
            role: 'branch',
            why: 'Brackets are the only chars that force room on both sides, so they get their own rule.',
          },
          {
            match: 'if !prevSpace {',
            note: 'no space just before it?',
            tone: 'purple',
            role: 'compare',
            why: 'The note says whether a space already sits in front — after x it is false, so ( needs one.',
          },
          {
            match: "out.WriteByte(' ')",
            note: 'a space first, if the note is false',
            tone: 'blue',
            role: 'push',
            why: 'Typing a space only when missing keeps exactly one space before the bracket, never two.',
          },
          {
            match: 'out.WriteByte(ch)',
            note: 'then the bracket',
            tone: 'blue',
            role: 'push',
            why: 'The bracket itself always goes in, right after its front space.',
          },
          {
            match: "out.WriteByte(' ')",
            note: 'and a space after it',
            tone: 'blue',
            role: 'push',
            why: 'Every bracket ends with a space, so whatever comes next already has its room.',
          },
          {
            match: 'prevSpace = true',
            note: 'note = true: a space was just typed',
            tone: 'purple',
            role: 'update',
            why: 'The space after the bracket counts, so a real space right after ( will be skipped.',
          },
          {
            match: "} else if ch == ' '",
            note: 'a space: only typed if note is false',
            tone: 'purple',
            role: 'branch',
            why: 'Spaces in the input are squeezed: runs like the ␣␣ between a and b become one.',
          },
          {
            match: 'if !prevSpace {',
            note: 'last thing typed was not a space?',
            tone: 'purple',
            role: 'compare',
            why: 'At i = 4 the note is false, so this space is typed; at i = 5 it is true, so skipped.',
          },
          {
            match: "out.WriteByte(' ')",
            note: 'type this one space',
            tone: 'purple',
            role: 'push',
            why: 'The first space of a run is the one that survives.',
          },
          {
            match: 'prevSpace = true',
            note: 'note = true either way',
            tone: 'purple',
            role: 'update',
            why: 'Whether typed or skipped, a space now sits last in the tidy row, so the next space must be skipped.',
          },
          {
            match: 'out.WriteByte(ch)',
            note: 'type the letter as it is',
            tone: 'orange',
            role: 'push',
            why: 'Letters like x, a, b are copied unchanged — only spacing gets tidied.',
          },
          {
            match: 'prevSpace = false',
            note: 'a real character: note = false',
            tone: 'orange',
            role: 'update',
            why: 'After a letter, a bracket or space coming next must type its own front space.',
          },
          {
            match: 'return strings.TrimSpace',
            note: 'cut the space left at the end',
            tone: 'red',
            role: 'result',
            why: 'The closing ) always adds a trailing space; trimming once at the end removes it.',
          },
        ],
        cost: {
          time: 'one pass over the line → O(n)',
          space: 'the tidy copy is at most 3n bytes → O(n)',
        },
      },
    },
  ],
};

export default spec;
