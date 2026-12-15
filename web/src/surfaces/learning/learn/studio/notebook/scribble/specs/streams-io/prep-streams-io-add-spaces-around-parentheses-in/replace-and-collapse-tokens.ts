import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): s = " x(a  b)" (a leading space, a double space) → "x ( a b )".
 * Instrumented Go trace of variants/replace-and-collapse-tokens.go:
 *   NewReplacer → " x ( a  b ) " (12 characters, 7 of them spaces)
 *   Split on " " → "", "x", "(", "a", "", "b", ")", ""  (8 pieces)
 *   glue: "" skip · x → "x" · ( → "x (" · a → "x ( a" · "" skip · b → "x ( a b" ·
 *         ) → "x ( a b )" · "" skip  → "x ( a b )" (9 characters).
 * In the drawing ␣ is a space and "" is an empty piece.
 */

const S = '␣';
const _ = '';
const input = [S, 'x', '(', 'a', S, S, 'b', ')'];
const padded = [S, 'x', S, '(', S, 'a', S, S, 'b', S, ')', S];
const pieces = ['""', 'x', '(', 'a', '""', 'b', ')', '""'];

/** The tidy line so far, padded to 9 boxes. */
const out = (text: string) => {
  const cells = [...text].map((ch) => (ch === ' ' ? S : ch));
  while (cells.length < 9) cells.push(_);
  return cells;
};

const piece = (i: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 0, at: i, label: 'piece', tone: 'blue' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-add-spaces-around-parentheses-in',
  solution: {
    approachId: 'replace-and-collapse-tokens',
    label: 'Replace and collapse tokens',
    file: 'variants/replace-and-collapse-tokens.go',
  },
  title: 'Add Spaces by pad, cut and glue',
  kicker: 'Pad every bracket with spaces, cut at the spaces, glue the pieces back',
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
        footer: 'This time: pad the brackets, then squeeze out extra spaces.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Type it tidy, or pad, cut and glue?',
      tone: 'pink',
      body: [
        'The main way types a tidy copy in one pass, with a sticky note that remembers whether it just typed a space.',
        'This way uses ready-made string tools: [[blue|pad]] every bracket with a space on each side, [[orange|cut]] the line at every space, then [[green|glue]] the pieces that are not empty back together, one space apart.',
      ],
      note: 'Plain replacing left stray spaces behind. Cutting and gluing is what cleans them up.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to tidy ␣x(a␣␣b)',
        cards: [
          {
            title: 'One tidy pass',
            lines: ['one char at a time', 'a sticky note: prevSpace', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Pad, cut, glue',
            lines: ['pad: ( becomes ␣(␣', 'cut at every ␣', 'glue non-empty pieces'],
            value: 'O(n)',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Here we follow pad, cut and glue: three passes, more copies.',
      },
    },
    {
      id: 'pad',
      label: 'Pad the brackets',
      title: 'Step 1: a space on each side',
      tone: 'blue',
      body: [
        'A [[blue|Replacer]] walks the line once and swaps every **(** for ␣(␣ and every **)** for ␣)␣. Everything else is copied as it is.',
        'Now no bracket touches a neighbour. But the line is messier than ever: spaces at both ends, and a double space in the middle.',
      ],
      note: 'If a space already sat next to a bracket, padding would make a double space there too. Step 2 handles all of them.',
      scene: {
        kind: 'array',
        headline: '8 characters in, 12 out',
        rows: [
          { label: 'line', values: input },
          { label: 'padded', values: padded },
        ],
        frames: [
          {
            hint: 'Each bracket becomes space, bracket, space. The other characters move along unchanged.',
            marks: [
              { row: 0, from: 2, tone: 'blue', style: 'fill' },
              { row: 0, from: 7, tone: 'blue', style: 'fill' },
              { row: 1, from: 2, to: 4, tone: 'blue', style: 'bracket' },
              { row: 1, from: 9, to: 11, tone: 'blue', style: 'bracket' },
            ],
            links: [
              { from: [0, 2], to: [1, 3], tone: 'blue' },
              { from: [0, 7], to: [1, 10], tone: 'blue' },
            ],
            board: [
              { label: 'line', value: '8 chars' },
              { label: 'padded', value: '12 chars', tone: 'blue' },
            ],
          },
          {
            hint: 'Every bracket has room now, but look: a space at each end and a double space.',
            marks: [
              { row: 1, from: 0, tone: 'red', style: 'ring' },
              { row: 1, from: 6, to: 7, tone: 'red', style: 'ring' },
              { row: 1, from: 11, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'still to fix', value: '3 spots', tone: 'red' }],
            say: { text: 'roomy, but not tidy yet', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'cut',
      label: 'Cut at the spaces',
      title: 'Step 2: cut at every space',
      tone: 'orange',
      body: [
        '[[orange|Split]] cuts the padded line at every space and keeps the pieces in between. 7 spaces make 8 pieces.',
        'Where two cuts sit side by side, the piece between them is **empty**: "". That happens at the front, in the double space, and at the end.',
      ],
      note: 'The extra spaces did not vanish: each one became an empty piece. Those are easy to throw away.',
      scene: {
        kind: 'array',
        headline: '12 characters, 8 pieces',
        rows: [
          { label: 'padded', values: padded },
          { label: 'pieces', values: pieces },
        ],
        frames: [
          {
            hint: 'Every ␣ is a cut. The pieces are what sits between the cuts.',
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'cross' },
              { row: 0, from: 2, tone: 'orange', style: 'cross' },
              { row: 0, from: 4, tone: 'orange', style: 'cross' },
              { row: 0, from: 6, to: 7, tone: 'orange', style: 'cross' },
              { row: 0, from: 9, tone: 'orange', style: 'cross' },
              { row: 0, from: 11, tone: 'orange', style: 'cross' },
            ],
            board: [
              { label: 'spaces', value: '7', tone: 'orange' },
              { label: 'pieces', value: '8', tone: 'blue' },
            ],
          },
          {
            hint: 'Two cuts side by side leave an empty piece: at the front, in the middle, at the end.',
            marks: [
              { row: 1, from: 0, tone: 'red', style: 'ring' },
              { row: 1, from: 4, tone: 'red', style: 'ring' },
              { row: 1, from: 7, tone: 'red', style: 'ring' },
            ],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'red' },
              { from: [0, 7], to: [1, 4], tone: 'red' },
              { from: [0, 11], to: [1, 7], tone: 'red' },
            ],
            board: [{ label: 'empty', value: '3 pieces', tone: 'red' }],
            say: { text: 'each extra space became a "" piece', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'glue',
      label: 'Glue the pieces',
      title: 'Step 3: glue, one space apart',
      tone: 'green',
      body: [
        'Walk the pieces in order. An empty piece is [[red|skipped]]. Any other piece is written down, with one ␣ in front of it unless the tidy line is still empty.',
        'Skipping "" pieces is what removes the extra spaces.',
      ],
      note: 'The bottom row is the tidy line so far.',
      scene: {
        kind: 'array',
        headline: 'Glue the 8 pieces',
        rows: [
          { label: 'pieces', values: pieces },
          { label: 'tidy', values: out('') },
        ],
        frames: [
          {
            hint: 'The tidy line starts empty. Look at the pieces one by one.',
            board: [{ label: 'tidy', value: '""', tone: 'green' }],
          },
          {
            hint: 'Piece 0 is "": skip it. So nothing is written at the front.',
            pointers: piece(0),
            marks: [{ row: 0, from: 0, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'piece', value: '""', tone: 'blue' },
              { label: 'do', value: 'skip', tone: 'red' },
            ],
          },
          {
            hint: 'Piece x: the tidy line is still empty, so no space first. Write x.',
            values: [pieces, out('x')],
            pointers: piece(1),
            marks: [{ row: 1, from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'piece', value: '"x"', tone: 'blue' },
              { label: 'do', value: 'write x', tone: 'green' },
            ],
          },
          {
            hint: 'Piece (: the line is not empty, so write one ␣ first, then (.',
            values: [pieces, out('x (')],
            pointers: piece(2),
            marks: [{ row: 1, from: 1, to: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'piece', value: '"("', tone: 'blue' },
              { label: 'do', value: 'write ␣(', tone: 'green' },
            ],
          },
          {
            hint: 'Piece a: write ␣a.',
            values: [pieces, out('x ( a')],
            pointers: piece(3),
            marks: [{ row: 1, from: 3, to: 4, tone: 'green', style: 'fill' }],
            board: [
              { label: 'piece', value: '"a"', tone: 'blue' },
              { label: 'do', value: 'write ␣a', tone: 'green' },
            ],
          },
          {
            hint: 'Piece 4 is "": skip it. The double space between a and b shrinks to one.',
            pointers: piece(4),
            marks: [{ row: 0, from: 4, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'piece', value: '""', tone: 'blue' },
              { label: 'do', value: 'skip', tone: 'red' },
            ],
          },
          {
            hint: 'Piece b: write ␣b.',
            values: [pieces, out('x ( a b')],
            pointers: piece(5),
            marks: [{ row: 1, from: 5, to: 6, tone: 'green', style: 'fill' }],
            board: [
              { label: 'piece', value: '"b"', tone: 'blue' },
              { label: 'do', value: 'write ␣b', tone: 'green' },
            ],
          },
          {
            hint: 'Piece ): write ␣).',
            values: [pieces, out('x ( a b )')],
            pointers: piece(6),
            marks: [{ row: 1, from: 7, to: 8, tone: 'green', style: 'fill' }],
            board: [
              { label: 'piece', value: '")"', tone: 'blue' },
              { label: 'do', value: 'write ␣)', tone: 'green' },
            ],
          },
          {
            hint: 'Piece 7 is "": skip it, so nothing hangs off the end. The tidy line is done.',
            pointers: piece(7),
            marks: [
              { row: 0, from: 7, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 8, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'tidy', value: 'x ( a b )', tone: 'green' },
              { label: 'length', value: '9' },
            ],
            say: { text: 'three "" pieces skipped, three spaces gone', tone: 'green' },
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
      note: 'The same answer as the main way, built from pieces instead of typed letter by letter.',
      scene: {
        kind: 'array',
        headline: 'Messy in, tidy out',
        rows: [
          { label: 'line', values: input },
          { label: 'tidy', values: out('x ( a b )') },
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
      id: 'cost',
      label: 'Three passes',
      title: 'Three quick passes',
      tone: 'purple',
      body: [
        'Each step walks the text once, so the whole job is still O(n). But it builds a padded copy and a list of pieces along the way.',
        'The main way writes the tidy line directly in one pass, with no extra copies.',
      ],
      note: 'The padded copy is at most 3 × as long as the line: every character could be a bracket.',
      scene: {
        kind: 'cards',
        headline: 'Where the work goes',
        cards: [
          {
            title: 'Pad',
            lines: ['one pass', 'copy up to 3n'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'letters',
          },
          {
            title: 'Cut',
            lines: ['one pass', 'a list of pieces'],
            value: 'O(n)',
            tone: 'orange',
            icon: 'cards',
          },
          {
            title: 'Glue',
            lines: ['one pass', 'skip "" pieces'],
            value: 'O(n)',
            tone: 'green',
            icon: 'puzzle',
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
        'NewReplacer pads the brackets, Split cuts at every space, and the loop glues the non-empty pieces with a strings.Builder, one space apart.',
      ],
      note: 'Only the plain space " " is a cut: a tab or a newline stays inside its piece as a normal character.',
      scene: {
        kind: 'code',
        code: 'import "strings"\n\nfunc addSpacesAroundParenthesesIn(text string) string {\n\texpanded := strings.NewReplacer("(", " ( ", ")", " ) ").Replace(text)\n\tpieces := strings.Split(expanded, " ")\n\tvar output strings.Builder\n\tfor _, piece := range pieces {\n\t\tif piece == "" {\n\t\t\tcontinue\n\t\t}\n\t\tif output.Len() > 0 {\n\t\t\toutput.WriteByte(\' \')\n\t\t}\n\t\toutput.WriteString(piece)\n\t}\n\treturn output.String()\n}\n',
        notes: [
          {
            match: 'strings.NewReplacer',
            note: 'pad every bracket: ␣(␣ and ␣)␣',
            tone: 'orange',
            role: 'setup',
            why: 'One pass gives every bracket a space on both sides, even if that makes double spaces — they get cleaned next.',
          },
          {
            match: 'strings.Split(expanded, " ")',
            note: 'cut at every space',
            tone: 'blue',
            role: 'setup',
            why: 'Splitting on single spaces turns " x ( a  b ) " into 8 pieces; each extra space leaves an empty one.',
          },
          {
            match: 'var output strings.Builder',
            note: 'the tidy line',
            tone: 'green',
            role: 'setup',
            why: 'A Builder grows the answer piece by piece without copying the whole string each time.',
          },
          {
            match: 'for _, piece := range pieces',
            note: 'look at the pieces in order',
            tone: 'blue',
            role: 'loop',
            why: 'Gluing the real pieces back with one space between them is what collapses the spaces.',
          },
          {
            match: 'if piece == ""',
            note: 'empty piece = extra space: skip',
            tone: 'orange',
            role: 'guard',
            why: 'Empty pieces come from spaces at the ends or side by side — dropping them removes those spaces.',
          },
          {
            match: 'continue',
            note: 'nothing to glue',
            tone: 'orange',
            role: 'guard',
            why: 'Skipping the "" pieces is how the double space between a and b becomes one.',
          },
          {
            match: 'if output.Len() > 0',
            note: 'not the first piece? one space first',
            tone: 'green',
            role: 'branch',
            why: 'Putting the space before every piece except the first means no space at the front.',
          },
          {
            match: "output.WriteByte(' ')",
            note: 'exactly one space between',
            tone: 'green',
            role: 'push',
            why: 'One space per gap, no matter how many there were in the padded text.',
          },
          {
            match: 'output.WriteString(piece)',
            note: 'then the piece itself',
            tone: 'green',
            role: 'push',
            why: 'Each real token — x, (, a, b, ) — goes on the line in its original order.',
          },
          {
            match: 'return output.String()',
            note: 'no space at either end',
            tone: 'green',
            role: 'result',
            why: 'Spaces only ever go between pieces, so "x ( a b )" has no stray space at either end.',
          },
        ],
        cost: {
          time: 'three passes: pad, cut, glue → O(n)',
          space: 'the padded copy, the pieces, the tidy line → O(n)',
        },
      },
    },
  ],
};

export default spec;
