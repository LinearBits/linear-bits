import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): exp = "2+3*4-5" → "234*+5-" (both equal 9).
 * Instrumented trace of variants/recursive-descent-emission.go:
 *   expr → term → factor reads '2' (index 1); term sees '+' (not * or /) → returns "2"
 *   expr value "2"; sees '+', steps over it
 *     term → factor reads '3'; term sees '*', steps over it, factor reads '4'
 *       → term value "3" + "4" + "*" = "34*"; sees '-' → returns "34*"
 *   expr value "2" + "34*" + "+" = "234*+"; sees '-', steps over it
 *     term → factor reads '5' (index 7 = end) → returns "5"
 *   expr value "234*+" + "5" + "-" = "234*+5-"; end → returns it
 * Equal strength: "8-3+1" → "83-1+" (the + loop glues left to right).
 * The strip is the call stack: expr = parseExpression, term = parseTerm, fact = parseFactor.
 */

const _ = '';
const infix = ['2', '+', '3', '*', '4', '-', '5'];

const rows: ArrayScene['rows'] = [
  { label: 'infix', values: infix },
  { label: 'sum value', values: [_, _, _, _, _, _, _] },
];

const at = (i: number): NonNullable<ArrayScene['frames'][number]['pointers']> => [
  { row: 0, at: i, label: 'index', tone: 'blue' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-infix-to-postfix',
  solution: {
    approachId: 'recursive-descent-emission',
    label: 'Recursive-descent postfix emission',
    file: 'variants/recursive-descent-emission.go',
  },
  title: 'Infix to Postfix by grammar rules',
  kicker: 'A sum is terms joined by + and −; a term is digits joined by * and /',
  steps: [
    {
      id: 'story',
      label: 'The robot calculator',
      title: 'Rewrite the sum for the robot',
      tone: 'teal',
      body: [
        'You write sums the school way: 2 + 3 × 4 − 5, with each sign **between** its numbers. That is called infix.',
        'Your robot calculator wants every sign [[purple|after]] its two numbers: 2 + 3 becomes 2 3 +. That is postfix. Rewrite 2+3*4-5 for the robot.',
      ],
      note: 'Postfix needs no brackets and no “times before plus” rule — the order says it all.',
      scene: {
        kind: 'story',
        headline: 'Signs between → signs after',
        props: [
          { icon: 'scroll', label: 'Your sum', sub: '2+3*4-5', tone: 'blue' },
          { icon: 'robot', label: 'Robot', sub: 'signs come last', tone: 'purple' },
          { icon: 'letters', label: 'Robot order', sub: 'what order?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'rewrite', tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: '* and / are stronger than + and −. This time: no sign stack.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A waiting stack, or grammar rules?',
      tone: 'pink',
      body: [
        'The main way sends numbers straight out and parks signs on a [[blue|stack]]; a new sign first pops every waiting sign that is at least as strong.',
        'This way reads the sum like a grammar: a [[green|sum]] is terms joined by + and −, and a [[purple|term]] is digits joined by * and /. Each level writes its sign after the two parts it joined.',
      ],
      note: 'No stack of signs at all. But this code glues longer and longer strings, so very long sums get slow.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to rewrite 2+3*4-5',
        cards: [
          {
            title: 'Waiting stack',
            lines: ['numbers go straight out', 'signs wait on a stack', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Grammar levels',
            lines: ['sum = terms with + −', 'term = digits with * /', 'sign after its parts'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Here we follow the grammar. n = length of the sum.',
      },
    },
    {
      id: 'terms',
      label: 'Terms and digits',
      title: 'A sum of terms, a term of digits',
      tone: 'blue',
      body: [
        'Split 2+3*4-5 at its + and − signs: three [[green|terms]], 2 and 3*4 and 5. The * sits inside a term, so its term is finished before any + or − is written.',
        'Inside the term 3*4 the parts are single digits, called [[purple|factors]]: 3 and 4. Robot-style, that term is 34*.',
      ],
      note: 'parseExpression handles + and −, parseTerm handles * and /, parseFactor reads one digit.',
      scene: {
        kind: 'array',
        headline: 'Three levels: sum, term, factor',
        rows: [{ label: 'infix', values: infix }],
        frames: [
          {
            hint: 'The + and − split the sum into three terms: 2, then 3*4, then 5.',
            marks: [
              { from: 0, tone: 'green', style: 'bracket' },
              { from: 2, to: 4, tone: 'green', style: 'bracket' },
              { from: 6, tone: 'green', style: 'bracket' },
              { from: 1, tone: 'blue', style: 'ring' },
              { from: 5, tone: 'blue', style: 'ring' },
            ],
            board: [{ label: 'terms', value: '2 | 3*4 | 5', tone: 'green' }],
          },
          {
            hint: 'Inside the middle term, * joins the factors 3 and 4. Written after them: 34*.',
            marks: [
              { from: 2, to: 4, tone: 'green', style: 'bracket' },
              { from: 2, tone: 'purple', style: 'fill' },
              { from: 4, tone: 'purple', style: 'fill' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'term', value: '3*4 → 34*', tone: 'purple' }],
          },
          {
            hint: 'The sum level does the same with its terms: left part, right part, then the sign.',
            marks: [
              { from: 0, tone: 'green', style: 'bracket' },
              { from: 2, to: 4, tone: 'green', style: 'bracket' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'sum', value: '2 + 34* → 234*+', tone: 'green' }],
            say: { text: 'every level: left, right, sign', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the sum',
      title: 'Read 2+3*4-5 level by level',
      tone: 'green',
      body: [
        'index reads the sum left to right. The strip shows which functions are running, the top one shaded: [[green|expr]] for the sum, [[purple|term]] and [[orange|fact]] for a digit.',
        'The bottom row is the sum level’s value. A term’s own value is on the board until it hands it back.',
      ],
      note: 'A sign is stepped over when it is seen, and written only after the part to its right is done.',
      scene: {
        kind: 'array',
        headline: 'Each level glues: left, right, sign',
        rows,
        frames: [
          {
            hint: 'parseExpression asks parseTerm, which asks parseFactor: it reads the 2.',
            pointers: at(0),
            strip: { label: 'stack', items: ['expr', 'term', 'fact'] },
            board: [{ label: 'factor', value: '2', tone: 'orange' }],
          },
          {
            hint: 'parseTerm has 2. The next sign is +, not * or /, so the term is done: it hands back 2.',
            pointers: at(1),
            strip: { label: 'stack', items: ['expr', 'term'] },
            board: [{ label: 'term gives', value: '2', tone: 'purple' }],
          },
          {
            hint: 'The sum level keeps 2 as its value. The next sign is +: step over it and hold it.',
            values: [infix, ['2', _, _, _, _, _, _]],
            pointers: at(1),
            strip: { label: 'stack', items: ['expr'] },
            board: [{ label: 'holds', value: '+', tone: 'green' }],
          },
          {
            hint: 'A new parseTerm: its parseFactor reads the 3. The term’s value is 3.',
            pointers: at(2),
            strip: { label: 'stack', items: ['expr', 'term', 'fact'] },
            board: [
              { label: 'holds', value: '+', tone: 'green' },
              { label: 'term', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: 'The next sign is *: the term steps over it, reads 4, and glues 3 + 4 + * = 34*.',
            pointers: at(4),
            strip: { label: 'stack', items: ['expr', 'term'] },
            board: [
              { label: 'holds', value: '+', tone: 'green' },
              { label: 'term', value: '34*', tone: 'purple' },
            ],
          },
          {
            hint: 'The next sign is −, not * or /: the term is done and hands back 34*.',
            pointers: at(5),
            strip: { label: 'stack', items: ['expr', 'term'] },
            board: [
              { label: 'holds', value: '+', tone: 'green' },
              { label: 'term gives', value: '34*', tone: 'purple' },
            ],
          },
          {
            hint: 'The sum level glues 2 + 34* + its held + = 234*+.',
            values: [infix, ['2', '3', '4', '*', '+', _, _]],
            pointers: at(5),
            strip: { label: 'stack', items: ['expr'] },
            board: [{ label: 'value', value: '234*+', tone: 'green' }],
            say: { text: 'the * got written before the +', tone: 'green' },
          },
          {
            hint: 'The next sign is −: step over it. A new term reads 5, hits the end, hands back 5.',
            pointers: at(6),
            strip: { label: 'stack', items: ['expr', 'term'] },
            board: [
              { label: 'holds', value: '−', tone: 'green' },
              { label: 'term gives', value: '5', tone: 'purple' },
            ],
          },
          {
            hint: 'The sum level glues 234*+ + 5 + − = 234*+5-. index is at the end: return it.',
            values: [infix, ['2', '3', '4', '*', '+', '5', '-']],
            pointers: at(7),
            strip: { label: 'stack', items: ['expr'] },
            board: [{ label: 'returns', value: '234*+5-', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The robot checks it',
      tone: 'pink',
      body: [
        'The answer is [[pink|234*+5-]], the same as the main way. The robot reads it left to right: every time it meets a sign, it uses the two numbers just before it.',
        '3 4 × makes 12, then 2 12 + makes 14, then 14 5 − makes 9. Same as 2 + 3 × 4 − 5.',
      ],
      note: 'Equal signs still go left to right: 8-3+1 comes out as 83-1+, which is (8 − 3) + 1 = 6.',
      scene: {
        kind: 'array',
        headline: '234*+5- in the robot’s hands',
        rows: [{ label: 'postfix', values: ['2', '3', '4', '*', '+', '5', '-'] }],
        frames: [
          {
            hint: 'First sign: *. It uses 3 and 4 → 12.',
            marks: [{ from: 1, to: 3, tone: 'purple', style: 'bracket' }],
            board: [{ label: 'robot', value: '3 × 4 = 12', tone: 'purple' }],
          },
          {
            hint: 'Next sign: +. It uses 2 and the 12 → 14.',
            marks: [{ from: 0, to: 4, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'robot', value: '2 + 12 = 14', tone: 'blue' }],
          },
          {
            hint: 'Last sign: −. It uses 14 and 5 → 9.',
            marks: [{ from: 0, to: 6, tone: 'green', style: 'bracket' }],
            board: [{ label: 'robot', value: '14 − 5 = 9', tone: 'green' }],
            say: { text: '9, same as 2 + 3 × 4 − 5 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Gluing costs',
      title: 'Each glue copies the whole string',
      tone: 'red',
      body: [
        'value += … does not add to the old string in place. It builds a [[red|brand-new string]] and copies everything written so far into it.',
        'In a long sum like 1+1+1+…, the sum level glues once per sign, and each glue copies a longer string. Twice as long a sum means about four times the copying.',
      ],
      note: 'The stack way writes each character once, so a 1,000× longer sum is only 1,000× more work.',
      scene: {
        kind: 'growth',
        headline: 'Copying in a long sum like 1+1+1+…',
        rows: [
          { left: '2× longer sum', right: '4× more copying' },
          { left: '10× longer', right: '100× more copying' },
          { left: '1,000× longer', right: '1,000,000× more' },
        ],
        mood: 'worried',
        footer: 'Fine for short sums; slow for very long ones.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'One function per level. parseExpression joins terms with + and −, parseTerm joins factors with * and /, and parseFactor reads one character.',
      ],
      note: 'A sign is read into operator, then written after the right-hand part with string(operator).',
      scene: {
        kind: 'code',
        code: "type postfixExpressionParser struct {\n\texpression string\n\tindex      int\n}\n\nfunc (p *postfixExpressionParser) skipSpaces() {\n\tfor p.index < len(p.expression) && p.expression[p.index] == ' ' {\n\t\tp.index++\n\t}\n}\n\nfunc (p *postfixExpressionParser) parseFactor() string {\n\tp.skipSpaces()\n\tif p.index == len(p.expression) {\n\t\treturn \"\"\n\t}\n\ttoken := p.expression[p.index]\n\tp.index++\n\treturn string(token)\n}\n\nfunc (p *postfixExpressionParser) parseTerm() string {\n\tvalue := p.parseFactor()\n\tfor {\n\t\tp.skipSpaces()\n\t\tif p.index == len(p.expression) || (p.expression[p.index] != '*' && p.expression[p.index] != '/') {\n\t\t\treturn value\n\t\t}\n\t\toperator := p.expression[p.index]\n\t\tp.index++\n\t\tvalue += p.parseFactor() + string(operator)\n\t}\n}\n\nfunc (p *postfixExpressionParser) parseExpression() string {\n\tvalue := p.parseTerm()\n\tfor {\n\t\tp.skipSpaces()\n\t\tif p.index == len(p.expression) || (p.expression[p.index] != '+' && p.expression[p.index] != '-') {\n\t\t\treturn value\n\t\t}\n\t\toperator := p.expression[p.index]\n\t\tp.index++\n\t\tvalue += p.parseTerm() + string(operator)\n\t}\n}\n\nfunc infixToPostfix(exp string) string {\n\tparser := postfixExpressionParser{expression: exp}\n\treturn parser.parseExpression()\n}\n",
        notes: [
          {
            match: 'index      int',
            note: 'where we are reading',
            tone: 'blue',
            role: 'setup',
            why: 'All three helpers share this spot, so each picks up where the last stopped.',
          },
          {
            match: 'for p.index < len(p.expression) && p.expression[p.index] ==',
            note: 'skip spaces',
            tone: 'teal',
            role: 'loop',
            why: 'Spaces are not part of the answer, so step over them before every read.',
          },
          {
            match: 'p.index++',
            note: 'next character',
            tone: 'teal',
            role: 'move',
            why: 'Move past one space.',
          },
          {
            match: 'p.skipSpaces()',
            note: 'spaces first',
            tone: 'teal',
            role: 'recurse',
            why: 'A digit may follow spaces, so skip them before reading it.',
          },
          {
            match: 'if p.index == len(p.expression)',
            note: 'nothing left to read?',
            tone: 'red',
            role: 'guard',
            why: 'Reading past the end would crash, so a missing digit gives an empty part.',
          },
          {
            match: 'return ""',
            note: 'an empty part',
            tone: 'red',
            role: 'result',
            why: 'Lets a broken input end quietly instead of panicking.',
          },
          {
            match: 'token := p.expression[p.index]',
            note: 'a factor: one digit',
            tone: 'orange',
            role: 'lookup',
            why: 'In this problem each number is a single digit.',
          },
          {
            match: 'p.index++',
            note: 'step past it',
            tone: 'orange',
            role: 'move',
            why: 'The next helper reads from the character after the digit.',
          },
          {
            match: 'return string(token)',
            note: 'the digit as text',
            tone: 'orange',
            role: 'result',
            why: 'A digit is already postfix: 2, 3, 4 and 5 come back unchanged.',
          },
          {
            match: 'value := p.parseFactor()',
            note: 'a term starts with a digit',
            tone: 'purple',
            role: 'recurse',
            why: '* and / bind tightest, so a term is digits joined by them.',
          },
          {
            match: 'for {',
            note: 'glue until no * or / follows',
            tone: 'purple',
            role: 'loop',
            why: 'The term only knows it is done after peeking at the next sign, so the exit is the return inside; for 3*4 it glues once, then the − sends it back.',
          },
          {
            match: 'p.skipSpaces()',
            note: 'spaces before the sign',
            tone: 'teal',
            role: 'recurse',
            why: 'Skip spaces so the sign check sees the real next character.',
          },
          {
            match: "!= '*' && p.expression[p.index] != '/'",
            note: 'no * or / next? the term is done',
            tone: 'purple',
            role: 'guard',
            why: 'A + or − belongs to the sum helper, so the term returns and leaves it there.',
          },
          {
            match: 'return value',
            note: 'hand the term back',
            tone: 'purple',
            role: 'result',
            why: 'For 3*4 the term returns "34*" before the sum sees the minus.',
          },
          {
            match: 'operator := p.expression[p.index]',
            note: 'remember * or /',
            tone: 'purple',
            role: 'lookup',
            why: 'In postfix the sign goes after both parts, so hold it until the right digit is read.',
          },
          {
            match: 'p.index++',
            note: 'step past the sign',
            tone: 'purple',
            role: 'move',
            why: 'Move to the right-hand digit.',
          },
          {
            match: 'value += p.parseFactor() + string(operator)',
            note: 'glue: left, right digit, sign',
            tone: 'purple',
            role: 'update',
            why: '"3" + "4" + "*" = "34*": the sign comes last, which is postfix.',
          },
          {
            match: 'value := p.parseTerm()',
            note: 'a sum starts with a term',
            tone: 'green',
            role: 'recurse',
            why: 'The sum works on whole terms, so * and / are already glued inside them.',
          },
          {
            match: 'for {',
            note: 'glue until no + or − follows',
            tone: 'green',
            role: 'loop',
            why: 'The exit is the return inside: for 2+3*4-5 it glues + then −, and the end stops it.',
          },
          {
            match: 'p.skipSpaces()',
            note: 'spaces before the sign',
            tone: 'teal',
            role: 'recurse',
            why: 'Skip spaces so the + or − check sees the real next character.',
          },
          {
            match: "!= '+' && p.expression[p.index] != '-'",
            note: 'no + or − next? the sum is done',
            tone: 'green',
            role: 'guard',
            why: 'Only the end of the text stops the outer sum here.',
          },
          {
            match: 'return value',
            note: 'hand the sum back',
            tone: 'green',
            role: 'result',
            why: 'The finished sum is "234*+5-".',
          },
          {
            match: 'operator := p.expression[p.index]',
            note: 'remember + or −',
            tone: 'green',
            role: 'lookup',
            why: 'Hold the sign until the right-hand term is built.',
          },
          {
            match: 'p.index++',
            note: 'step past the sign',
            tone: 'green',
            role: 'move',
            why: 'Move to the start of the next term.',
          },
          {
            match: 'value += p.parseTerm() + string(operator)',
            note: 'glue: left, right term, sign',
            tone: 'green',
            role: 'update',
            why: 'Gluing in the loop keeps equal signs left to right: "8-3+1" becomes "83-1+".',
          },
          {
            match: 'parser := postfixExpressionParser',
            note: 'start reading at index 0',
            tone: 'pink',
            role: 'setup',
            why: 'One parser holds the text and the shared reading spot.',
          },
          {
            match: 'return parser.parseExpression()',
            note: 'the robot’s order',
            tone: 'pink',
            role: 'result',
            why: 'Calls nesting by precedence replace the operator stack; the call stack holds the waiting signs.',
          },
        ],
        cost: {
          time: 'each glue copies the string so far → O(n²)',
          space: 'the strings being glued plus 3 call levels → O(n)',
        },
      },
    },
  ],
};

export default spec;
