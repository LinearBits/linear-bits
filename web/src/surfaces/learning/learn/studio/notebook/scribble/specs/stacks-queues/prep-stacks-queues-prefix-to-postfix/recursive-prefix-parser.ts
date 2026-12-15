import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): exp = "*+AB-CD" → "AB+CD-*"  ((A + B) × (C − D)).
 * Instrumented Go trace of variants/recursive-prefix-parser.go, reading left to right:
 *   parse reads '*' (index → 1): a sign, so it waits for two parts
 *     parse reads '+' (index → 2): a sign, waits
 *       parse reads 'A' → "A";  parse reads 'B' → "B"
 *     '+' returns "AB+"                      (left part of '*')
 *     parse reads '-' (index → 5): a sign, waits
 *       parse reads 'C' → "C";  parse reads 'D' → "D"
 *     '-' returns "CD-"                      (right part of '*')
 *   '*' returns "AB+CD-*". 7 calls, at most 2 signs waiting at once.
 * Warm-up "-CD": parse reads '-', then 'C' → "C", 'D' → "D", returns "CD-".
 */

const prefix = ['*', '+', 'A', 'B', '-', 'C', 'D'];

const read = (i: number): NonNullable<ArrayFrame['pointers']> => [
  { at: i, label: 'read', tone: 'blue' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-prefix-to-postfix',
  solution: {
    approachId: 'recursive-prefix-parser',
    label: 'Recursive prefix parser',
    file: 'variants/recursive-prefix-parser.go',
  },
  title: 'Prefix to Postfix by recursion',
  kicker: 'Read the recipe from the front; every sign waits for its two parts',
  steps: [
    {
      id: 'story',
      label: 'Sign-first recipe',
      title: 'Signs first → signs last',
      tone: 'teal',
      body: [
        'A note says [[blue|* + A B − C D]]. It is written **prefix**: every sign comes before its two parts. It means (A + B) × (C − D).',
        'Your robot reads **postfix**: every sign comes after its two parts. Rewrite the note for the robot.',
      ],
      note: 'Letters are single things to work on, like numbers; spaces do not matter.',
      scene: {
        kind: 'story',
        headline: 'The same sum, two orders',
        props: [
          { icon: 'scroll', label: 'Prefix note', sub: '*+AB-CD', tone: 'blue' },
          { icon: 'robot', label: 'Robot', sub: 'signs come last', tone: 'purple' },
          { icon: 'letters', label: 'Postfix note', sub: 'what order?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'rewrite', tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: read from the front, and let each sign wait.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'From the back, or from the front?',
      tone: 'pink',
      body: [
        'The main way reads the note from the **back** and keeps a stack of finished pieces. Each sign glues the top two.',
        'This way reads from the [[green|front]]. A sign says: “first build my left part, then my right part, then I go last.” Each waiting sign is a paused call, so the computer remembers the waiting for us.',
      ],
      note: 'Both glue strings together, so both can copy long pieces again and again.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to rewrite *+AB-CD',
        cards: [
          {
            title: 'Back first',
            lines: ['read from the back', 'a stack of pieces', 'the main way'],
            value: 'a loop',
            tone: 'blue',
            icon: 'shelf',
          },
          {
            title: 'Front first',
            lines: ['read from the front', 'a sign builds its parts', 'then writes itself last'],
            value: 'recursion',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Here we follow the front-first reader. Both: O(n²) worst.',
      },
    },
    {
      id: 'wait',
      label: 'A sign waits',
      title: 'A sign waits for its two parts',
      tone: 'orange',
      body: [
        'Read − C D from the front. The − comes first, but its parts are not built yet. So the reader [[orange|asks itself]] for the left part, and then for the right part.',
        'A letter is a whole part on its own, so that ask ends at once. When both parts are back, the − writes them down and puts itself **last**.',
      ],
      note: 'The strip is the computer’s list of waiting signs. Its top (shaded) is the sign being built now.',
      scene: {
        kind: 'array',
        headline: 'Building −CD front first',
        rows: [{ label: 'prefix', values: ['-', 'C', 'D'] }],
        frames: [
          {
            hint: 'parse() reads −: a sign. It cannot be written yet: it needs two parts first.',
            pointers: read(0),
            strip: { label: 'stack', items: ['-'] },
            board: [{ label: 'reads', value: '−', tone: 'orange' }],
          },
          {
            hint: 'Left part: parse() calls itself. It reads C, a letter, and returns "C".',
            pointers: read(1),
            strip: { label: 'stack', items: ['-'] },
            board: [{ label: 'left', value: 'C', tone: 'blue' }],
          },
          {
            hint: 'Right part: parse() once more. It reads D and returns "D".',
            pointers: read(2),
            strip: { label: 'stack', items: ['-'] },
            board: [
              { label: 'left', value: 'C', tone: 'blue' },
              { label: 'right', value: 'D', tone: 'teal' },
            ],
          },
          {
            hint: 'Both parts are back: − returns C + D + "-" = CD-. The sign goes last.',
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'bracket' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'left', value: 'C', tone: 'blue' },
              { label: 'right', value: 'D', tone: 'teal' },
              { label: 'gives', value: 'CD-', tone: 'orange' },
            ],
            say: { text: 'left, right, then the sign: postfix', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Read it front first',
      title: 'Read *+AB-CD from the front',
      tone: 'green',
      body: [
        'The reading spot only ever moves right. A sign goes on the [[purple|waiting list]] until both of its parts come back; a letter comes back at once.',
        'Watch the list grow and shrink: it never holds more than two signs here.',
      ],
      note: 'Each character is read exactly once, front to back.',
      scene: {
        kind: 'array',
        headline: 'Left to right, one character at a time',
        rows: [{ label: 'prefix', values: prefix }],
        frames: [
          {
            hint: 'Nothing read yet. One parse() call will build the whole answer.',
            pointers: read(-1),
            strip: { label: 'stack', items: [] },
          },
          {
            hint: 'parse() reads *: a sign. It waits: first its left part, then its right part.',
            pointers: read(0),
            strip: { label: 'stack', items: ['*'] },
          },
          {
            hint: 'Left part of *: a new parse() reads +, a sign too. + waits on top of *.',
            pointers: read(1),
            strip: { label: 'stack', items: ['*', '+'] },
          },
          {
            hint: 'Left part of +: parse() reads A, a letter. A letter is a whole part: "A".',
            pointers: read(2),
            strip: { label: 'stack', items: ['*', '+'] },
            board: [{ label: 'left', value: 'A', tone: 'blue' }],
          },
          {
            hint: 'Right part of +: parse() reads B and returns "B".',
            pointers: read(3),
            strip: { label: 'stack', items: ['*', '+'] },
            board: [
              { label: 'left', value: 'A', tone: 'blue' },
              { label: 'right', value: 'B', tone: 'teal' },
            ],
          },
          {
            hint: '+ has both parts: it returns AB+. That is the left part of *.',
            marks: [{ from: 1, to: 3, tone: 'blue', style: 'bracket' }],
            strip: { label: 'stack', items: ['*'] },
            board: [
              { label: 'left', value: 'A', tone: 'blue' },
              { label: 'right', value: 'B', tone: 'teal' },
              { label: 'gives', value: 'AB+', tone: 'blue' },
            ],
          },
          {
            hint: 'Right part of *: parse() reads −, a sign. − waits on top of *.',
            pointers: read(4),
            marks: [{ from: 1, to: 3, tone: 'blue', style: 'bracket' }],
            strip: { label: 'stack', items: ['*', '-'] },
            board: [{ label: '* has left', value: 'AB+', tone: 'blue' }],
          },
          {
            hint: 'Left part of −: parse() reads C and returns "C".',
            pointers: read(5),
            marks: [{ from: 1, to: 3, tone: 'blue', style: 'bracket' }],
            strip: { label: 'stack', items: ['*', '-'] },
            board: [{ label: 'left', value: 'C', tone: 'blue' }],
          },
          {
            hint: 'Right part of −: parse() reads D and returns "D".',
            pointers: read(6),
            marks: [{ from: 1, to: 3, tone: 'blue', style: 'bracket' }],
            strip: { label: 'stack', items: ['*', '-'] },
            board: [
              { label: 'left', value: 'C', tone: 'blue' },
              { label: 'right', value: 'D', tone: 'teal' },
            ],
          },
          {
            hint: '− has both parts: it returns CD-. That is the right part of *.',
            marks: [
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { from: 4, to: 6, tone: 'orange', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['*'] },
            board: [
              { label: 'left', value: 'C', tone: 'blue' },
              { label: 'right', value: 'D', tone: 'teal' },
              { label: 'gives', value: 'CD-', tone: 'orange' },
            ],
          },
          {
            hint: '* has both parts: it returns AB+ + CD- + "*" = AB+CD-*. Nobody is waiting now.',
            marks: [{ from: 0, to: 6, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'left', value: 'AB+', tone: 'blue' },
              { label: 'right', value: 'CD-', tone: 'teal' },
              { label: 'gives', value: 'AB+CD-*', tone: 'green' },
            ],
            say: { text: 'one read, front to back: that is the answer', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'tree',
      label: 'The calls are a tree',
      title: 'Down to read, back up to write',
      tone: 'purple',
      body: [
        'Draw every call as a node: each sign’s call made two smaller calls. That is a tree, and the prefix note lists it **top-down**, each sign before its parts.',
        'A call writes its sign only on the way [[purple|back up]], after both parts. So the answer lists each sign after its parts: postfix.',
      ],
      note: 'Tags show what each call returned.',
      scene: {
        kind: 'graph',
        headline: 'The calls for *+AB-CD',
        directed: true,
        nodes: [
          { id: '*', x: 50, y: 12 },
          { id: '+', x: 26, y: 46 },
          { id: '-', x: 74, y: 46 },
          { id: 'A', x: 12, y: 84 },
          { id: 'B', x: 38, y: 84 },
          { id: 'C', x: 62, y: 84 },
          { id: 'D', x: 88, y: 84 },
        ],
        edges: [
          { from: '*', to: '+' },
          { from: '*', to: '-' },
          { from: '+', to: 'A' },
          { from: '+', to: 'B' },
          { from: '-', to: 'C' },
          { from: '-', to: 'D' },
        ],
        frames: [
          {
            hint: 'Reading order is top-down: *, then its left side +, A, B, then its right side −, C, D.',
            nodes: { '*': 'current', '+': 'frontier', '-': 'frontier' },
            board: [{ label: 'read order', value: '* + A B − C D', tone: 'blue' }],
          },
          {
            hint: 'Back up on the left: A and B return themselves, then + returns AB+.',
            nodes: { A: 'done', B: 'done', '+': 'done', '*': 'visited' },
            tags: { A: 'A', B: 'B', '+': 'AB+' },
            edges: [
              { from: '+', to: 'A', tone: 'blue', style: 'bold' },
              { from: '+', to: 'B', tone: 'blue', style: 'bold' },
            ],
            board: [{ label: '+ gives', value: 'AB+', tone: 'blue' }],
          },
          {
            hint: 'Same on the right: − returns CD-. Last of all, * writes AB+, CD- and itself.',
            nodes: {
              A: 'done',
              B: 'done',
              '+': 'done',
              C: 'done',
              D: 'done',
              '-': 'done',
              '*': 'done',
            },
            tags: { A: 'A', B: 'B', '+': 'AB+', C: 'C', D: 'D', '-': 'CD-' },
            edges: [
              { from: '*', to: '+', tone: 'green', style: 'bold' },
              { from: '*', to: '-', tone: 'green', style: 'bold' },
              { from: '+', to: 'A', tone: 'blue', style: 'bold' },
              { from: '+', to: 'B', tone: 'blue', style: 'bold' },
              { from: '-', to: 'C', tone: 'orange', style: 'bold' },
              { from: '-', to: 'D', tone: 'orange', style: 'bold' },
            ],
            board: [
              { label: '− gives', value: 'CD-', tone: 'orange' },
              { label: '* gives', value: 'AB+CD-*', tone: 'green' },
            ],
            say: { text: 'each sign is written after its parts', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The robot’s note',
      tone: 'pink',
      body: [
        'The top call returns [[pink|AB+CD-*]]. The robot reads it left to right: A B + makes A + B, C D − makes C − D, and * multiplies the two.',
        'That is (A + B) × (C − D) — the same answer the main way gets from the back.',
      ],
      note: 'Answer: "AB+CD-*".',
      scene: {
        kind: 'array',
        headline: 'AB+CD-* in three pieces',
        rows: [{ label: 'postfix', values: ['A', 'B', '+', 'C', 'D', '-', '*'] }],
        frames: [
          {
            hint: 'AB+ came back from +, CD- from −, and * put itself at the very end.',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, to: 5, tone: 'orange', style: 'bracket' },
              { from: 6, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'AB+', value: 'A + B', tone: 'blue' },
              { label: 'CD-', value: 'C − D', tone: 'orange' },
              { label: 'answer', value: 'AB+CD-*', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'What waiting costs',
      title: 'Waiting signs and glued strings',
      tone: 'purple',
      body: [
        'Every waiting sign is a paused call, kept on the computer’s **call stack**. A note like + + + + A B C D E has four signs waiting at once.',
        'And each glue copies both parts into a new string. On a long note the same letters get copied many times, up to about n × n steps.',
      ],
      note: 'The main way glues with a + b + sign too, so it copies just as much.',
      scene: {
        kind: 'cards',
        headline: 'Where the work and memory go',
        cards: [
          {
            title: 'Waiting signs',
            lines: ['one paused call', 'per unfinished sign', 'here: at most 2'],
            value: 'O(n)',
            tone: 'purple',
            icon: 'stairs',
          },
          {
            title: 'Gluing',
            lines: ['each glue copies', 'both parts again', 'long notes add up'],
            value: 'O(n²)',
            tone: 'orange',
            icon: 'chain',
          },
        ],
        footer: 'Fine for short notes; a deep note means a deep call stack.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The parser keeps the note and a reading spot, index. parse() reads one character: a letter is returned as it is; a sign first calls parse() for its left part, then for its right part, and returns them glued with itself last.',
      ],
      note: 'The note is valid, so a sign always finds two parts after it.',
      scene: {
        kind: 'code',
        code: "type prefixPostfixParser struct {\n\texpression string\n\tindex      int\n}\n\nfunc (p *prefixPostfixParser) nextToken() byte {\n\tfor p.index < len(p.expression) && p.expression[p.index] == ' ' {\n\t\tp.index++\n\t}\n\ttoken := p.expression[p.index]\n\tp.index++\n\treturn token\n}\n\nfunc isPrefixOperator(token byte) bool {\n\treturn token == '+' || token == '-' || token == '*' || token == '/'\n}\n\nfunc (p *prefixPostfixParser) parse() string {\n\ttoken := p.nextToken()\n\tif !isPrefixOperator(token) {\n\t\treturn string(token)\n\t}\n\tleft := p.parse()\n\tright := p.parse()\n\treturn left + right + string(token)\n}\n\nfunc prefixToPostfix(exp string) string {\n\tparser := prefixPostfixParser{expression: exp}\n\treturn parser.parse()\n}\n",
        notes: [
          {
            match: 'index      int',
            note: 'the reading spot, only moves right',
            tone: 'blue',
            role: 'setup',
            why: 'Prefix is read front to back once, so a single shared spot is enough.',
          },
          {
            match: 'for p.index < len(p.expression) && p.expression[p.index] ==',
            note: 'skip spaces',
            tone: 'teal',
            role: 'loop',
            why: 'Spaces are not part of the recipe, so step over them before each read.',
          },
          {
            match: 'p.index++',
            note: 'next character',
            tone: 'teal',
            role: 'move',
            why: 'Move past one space.',
          },
          {
            match: 'token := p.expression[p.index]',
            note: 'read one character',
            tone: 'blue',
            role: 'lookup',
            why: 'Every token is one character: a letter or a sign.',
          },
          {
            match: 'p.index++',
            note: 'step past it',
            tone: 'blue',
            role: 'move',
            why: 'The next call reads the character after this one.',
          },
          {
            match: 'return token',
            note: 'hand the character over',
            tone: 'blue',
            role: 'result',
            why: 'parse() decides what the character means.',
          },
          {
            match: "return token == '+'",
            note: 'the four signs',
            tone: 'purple',
            role: 'compare',
            why: 'Anything else is a letter, which is a whole part on its own.',
          },
          {
            match: 'token := p.nextToken()',
            note: 'parse() reads the next character',
            tone: 'blue',
            role: 'recurse',
            why: 'Each call owns exactly one token of the recipe.',
          },
          {
            match: 'if !isPrefixOperator(token)',
            note: 'a letter?',
            tone: 'green',
            role: 'branch',
            why: 'Letters need no parts, so they answer at once.',
          },
          {
            match: 'return string(token)',
            note: 'a letter is a whole part',
            tone: 'green',
            role: 'result',
            why: 'A, B, C and D come back unchanged.',
          },
          {
            match: 'left := p.parse()',
            note: 'a sign: build its left part first',
            tone: 'blue',
            role: 'recurse',
            why: 'In prefix the left part comes right after its sign, so read it next.',
          },
          {
            match: 'right := p.parse()',
            note: 'then its right part',
            tone: 'teal',
            role: 'recurse',
            why: 'The spot is now just past the left part, where the right part starts.',
          },
          {
            match: 'return left + right + string(token)',
            note: 'glue: left, right, sign last',
            tone: 'orange',
            role: 'result',
            why: 'Moving the sign to the end turns prefix into postfix: + with A and B gives "AB+".',
          },
          {
            match: 'parser := prefixPostfixParser',
            note: 'start reading at index 0',
            tone: 'purple',
            role: 'setup',
            why: 'One parser holds the text and the shared reading spot.',
          },
          {
            match: 'return parser.parse()',
            note: 'the top call builds the whole answer',
            tone: 'pink',
            role: 'result',
            why: 'Waiting signs live on the call stack, no string stack needed: "AB+CD-*".',
          },
        ],
        cost: {
          time: 'each glue copies strings → O(n²) worst case',
          space: 'one paused call per waiting sign, plus output → O(n)',
        },
      },
    },
  ],
};

export default spec;
