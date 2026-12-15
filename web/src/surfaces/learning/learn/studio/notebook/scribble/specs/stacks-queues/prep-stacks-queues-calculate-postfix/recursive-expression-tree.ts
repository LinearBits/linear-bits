import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: tokens = ["10","6","9","3","+","-11","*","/","*","17","+","5","+"] → 22
 * (the reference example). The key-idea tree draws only the piece "9 3 + -11 *"
 * (tokens 2..6): the whole sum has 13 tokens, one more than a graph may hold.
 * Instrumented Go trace (reading backwards; "waiting" = operator calls still open):
 *   12 '+' asks right → waiting [+12] · 11 '5' → right of +12 = 5
 *   10 '+' (left of +12) asks right → [+12 +10] · 9 '17' → right of +10 = 17
 *   8 '*' (left of +10) → [+ + *8] · 7 '/' (right of *8) → [+ + * /7] · 6 '*' (right of /7) → [+ + * / *6]
 *   5 '-11' (length 3, a number) → right of *6 = −11
 *   4 '+' (left of *6) → [+ + * / * +4] · 3 '3' → right of +4 = 3
 *   2 '9' → +4 = 9 + 3 = 12 (tokens 2..4) → *6 = 12 * −11 = −132 (2..6)
 *   1 '6' → /7 = 6 / −132 = 0 (1..7) · 0 '10' → *8 = 10 * 0 = 0 (0..8)
 *   +10 = 0 + 17 = 17 (0..10) · +12 = 17 + 5 = 22 (0..12) → 22. Deepest: 7 calls.
 * Chain "1 2 + 3 + … n +": 9 tokens → 5 calls deep, 201 → 101, 2001 → 1001;
 *   the reference's plate pile never holds more than 2 numbers on those chains.
 */

const tokens = ['10', '6', '9', '3', '+', '-11', '*', '/', '*', '17', '+', '5', '+'];

const tokenRow: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [{ label: 'tokens', values: tokens }],
};

const pieceLabels: Record<string, string> = { x: '*', p: '+', n11: '-11', n9: '9', n3: '3' };
const labelsWithout = (...hidden: string[]): Record<string, string> =>
  Object.fromEntries(Object.entries(pieceLabels).filter(([id]) => !hidden.includes(id)));

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-calculate-postfix',
  solution: {
    approachId: 'recursive-expression-tree',
    label: 'Recursive expression tree',
    file: 'variants/recursive-expression.go',
  },
  title: 'Calculate Postfix by reading backwards',
  kicker: 'The last token is the boss: it asks for its right side, then its left',
  steps: [
    {
      id: 'story',
      label: 'Operator comes last',
      title: 'A sum where the operator comes last',
      tone: 'teal',
      body: [
        'In a [[teal|postfix]] sum the operator comes **after** its two numbers: “9 3 +” means 9 + 3.',
        'Here is a long one with thirteen tokens. Numbers may be negative, like -11, and division throws away the part after the point. What is it worth?',
      ],
      note: 'Also called Reverse Polish notation.',
      scene: {
        kind: 'story',
        headline: '10 6 9 3 + -11 * / * 17 + 5 + = ?',
        props: [
          { icon: 'scroll', label: 'Token list', sub: '13 tokens', tone: 'teal' },
          { icon: 'puzzle', label: 'Boss tokens', sub: 'ask for two sides', tone: 'purple' },
          { icon: 'trophy', label: 'The value', sub: 'what is it?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'read', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: start at the last token and read backwards.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A pile of plates, or ask backwards?',
      tone: 'pink',
      body: [
        'The main way reads left to right with a [[purple|pile]]: a number goes on top, and an operator eats the top two plates and puts back one.',
        'This way starts at the [[green|end]]. The last token is an operator, and it **asks** for its right side and then its left side. Each side is either a number or another operator that asks in turn.',
      ],
      note: 'Both handle every token once. The pile can hold every number; here Go keeps the waiting operators on its call stack, which can get as deep as the sum is long.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to work out a postfix sum',
        cards: [
          {
            title: 'Plate pile',
            lines: ['read left to right', 'numbers wait on a pile', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'plates',
          },
          {
            title: 'Ask backwards',
            lines: ['start at the last token', 'right side first', 'then the left side'],
            value: 'O(n)',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Here we follow the backwards reading.',
      },
    },
    {
      id: 'idea',
      label: 'A hidden tree',
      title: 'Read backwards, a tree appears',
      tone: 'orange',
      body: [
        'Take the piece [[orange|9 3 + -11 *]] from the middle of our sum. Its last token, *, is the boss: it works on the two parts just before it.',
        'The part right before it is its **right** side, so ask for that first. Whatever is left before that is its **left** side.',
      ],
      note: 'This is (9 + 3) × −11. The code never builds the tree: it is just the order of the questions.',
      scene: {
        kind: 'graph',
        headline: 'The piece 9 3 + -11 *, read from the end',
        nodes: [
          { id: 'x', x: 50, y: 12 },
          { id: 'p', x: 28, y: 48 },
          { id: 'n11', x: 72, y: 48 },
          { id: 'n9', x: 14, y: 86 },
          { id: 'n3', x: 42, y: 86 },
        ],
        edges: [
          { from: 'x', to: 'p' },
          { from: 'x', to: 'n11' },
          { from: 'p', to: 'n9' },
          { from: 'p', to: 'n3' },
        ],
        frames: [
          {
            hint: 'The last token of the piece is *. It is the boss of the whole piece.',
            labels: labelsWithout('p', 'n11', 'n9', 'n3'),
            nodes: { x: 'current' },
            hide: ['p', 'n11', 'n9', 'n3'],
            board: [{ label: 'read', value: '* (a boss)', tone: 'purple' }],
          },
          {
            hint: '* asks for its right side first. The token before it, -11, is a number.',
            labels: labelsWithout('p', 'n9', 'n3'),
            nodes: { x: 'visited', n11: 'current' },
            hide: ['p', 'n9', 'n3'],
            edges: [{ from: 'x', to: 'n11', tone: 'blue', style: 'bold' }],
            board: [{ label: 'right of *', value: '−11', tone: 'blue' }],
          },
          {
            hint: 'Then * asks for its left side. The next token back is +: a boss of its own.',
            labels: labelsWithout('n9', 'n3'),
            nodes: { x: 'visited', n11: 'done', p: 'current' },
            hide: ['n9', 'n3'],
            edges: [{ from: 'x', to: 'p', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'right of *', value: '−11', tone: 'blue' },
              { label: 'left of *', value: 'ask + …', tone: 'orange' },
            ],
          },
          {
            hint: '+ asks for its right side first: 3.',
            labels: labelsWithout('n9'),
            nodes: { x: 'visited', n11: 'done', p: 'visited', n3: 'current' },
            hide: ['n9'],
            edges: [{ from: 'p', to: 'n3', tone: 'blue', style: 'bold' }],
            board: [{ label: 'right of +', value: '3', tone: 'blue' }],
          },
          {
            hint: 'Then its left side: 9. Now + can answer: 9 + 3 = 12.',
            labels: pieceLabels,
            nodes: { x: 'visited', n11: 'done', p: 'done', n3: 'done', n9: 'done' },
            tags: { p: '=12' },
            edges: [{ from: 'p', to: 'n9', tone: 'orange', style: 'bold' }],
            board: [{ label: '+ gives', value: '9 + 3 = 12', tone: 'green' }],
          },
          {
            hint: '* has both sides now: 12 × −11 = −132.',
            labels: pieceLabels,
            nodes: { x: 'done', n11: 'done', p: 'done', n3: 'done', n9: 'done' },
            tags: { p: '=12', x: '=−132' },
            board: [{ label: '* gives', value: '12 × −11 = −132', tone: 'green' }],
            say: { text: 'the same −132 the plate pile makes', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'dive',
      label: 'Dive in',
      title: 'Walk back from the end',
      tone: 'green',
      body: [
        'The finger starts at the last token and moves **one step left** per token read. An operator waits for its sides; a number answers at once.',
        'The stack below shows the operators still [[purple|waiting]], newest on top. The token -11 has three characters, so it is a number, not a minus.',
      ],
      note: 'Each new token is the side the newest waiting operator asked for.',
      scene: {
        ...tokenRow,
        headline: 'Bosses wait; numbers answer',
        frames: [
          {
            hint: 'Start at the last token, index 12. Nothing is waiting yet.',
            pointers: [{ at: 12, label: 'read', tone: 'orange' }],
            strip: { label: 'stack', items: [] },
          },
          {
            hint: 'index 12, “+”: the boss of the whole sum. It asks for its right side.',
            pointers: [{ at: 12, label: 'read', tone: 'orange' }],
            marks: [{ from: 12, tone: 'purple', style: 'ring' }],
            strip: { label: 'stack', items: ['+'] },
          },
          {
            hint: 'index 11, “5”: a number. The last + has its right side: 5.',
            pointers: [{ at: 11, label: 'read', tone: 'orange' }],
            marks: [
              { from: 11, tone: 'blue', style: 'fill' },
              { from: 12, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['+'] },
            board: [{ label: 'gives', value: '5 to the last +', tone: 'blue' }],
          },
          {
            hint: 'index 10, “+”: the left side of the last +. It asks for its own right side.',
            pointers: [{ at: 10, label: 'read', tone: 'orange' }],
            marks: [
              { from: 10, tone: 'purple', style: 'ring' },
              { from: 11, tone: 'blue', style: 'fill' },
              { from: 12, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['+', '+'] },
          },
          {
            hint: 'index 9, “17”: the right side of that + is 17.',
            pointers: [{ at: 9, label: 'read', tone: 'orange' }],
            marks: [
              { from: 9, tone: 'blue', style: 'fill' },
              { from: 10, tone: 'purple', style: 'ring' },
              { from: 11, tone: 'blue', style: 'fill' },
              { from: 12, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['+', '+'] },
            board: [{ label: 'gives', value: '17 to that +', tone: 'blue' }],
          },
          {
            hint: 'index 8, “*”: the left side of that +. It asks for its right side.',
            pointers: [{ at: 8, label: 'read', tone: 'orange' }],
            marks: [
              { from: 8, tone: 'purple', style: 'ring' },
              { from: 9, tone: 'blue', style: 'fill' },
              { from: 10, tone: 'purple', style: 'ring' },
              { from: 11, tone: 'blue', style: 'fill' },
              { from: 12, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['+', '+', '*'] },
          },
          {
            hint: 'index 7, “/”: the right side of that *. It asks for its own right side.',
            pointers: [{ at: 7, label: 'read', tone: 'orange' }],
            marks: [
              { from: 7, to: 8, tone: 'purple', style: 'ring' },
              { from: 9, tone: 'blue', style: 'fill' },
              { from: 10, tone: 'purple', style: 'ring' },
              { from: 11, tone: 'blue', style: 'fill' },
              { from: 12, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['+', '+', '*', '/'] },
          },
          {
            hint: 'index 6, “*”: the right side of the /. Five operators are waiting now.',
            pointers: [{ at: 6, label: 'read', tone: 'orange' }],
            marks: [
              { from: 6, to: 8, tone: 'purple', style: 'ring' },
              { from: 9, tone: 'blue', style: 'fill' },
              { from: 10, tone: 'purple', style: 'ring' },
              { from: 11, tone: 'blue', style: 'fill' },
              { from: 12, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['+', '+', '*', '/', '*'] },
          },
          {
            hint: 'index 5, “-11”: three characters, so a number: −11 is the right side of that *.',
            pointers: [{ at: 5, label: 'read', tone: 'orange' }],
            marks: [
              { from: 5, tone: 'blue', style: 'fill' },
              { from: 6, to: 8, tone: 'purple', style: 'ring' },
              { from: 9, tone: 'blue', style: 'fill' },
              { from: 10, tone: 'purple', style: 'ring' },
              { from: 11, tone: 'blue', style: 'fill' },
              { from: 12, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['+', '+', '*', '/', '*'] },
            board: [{ label: 'gives', value: '−11 to that *', tone: 'blue' }],
          },
          {
            hint: 'index 4, “+”: the left side of that *. It asks for its right side.',
            pointers: [{ at: 4, label: 'read', tone: 'orange' }],
            marks: [
              { from: 4, tone: 'purple', style: 'ring' },
              { from: 5, tone: 'blue', style: 'fill' },
              { from: 6, to: 8, tone: 'purple', style: 'ring' },
              { from: 9, tone: 'blue', style: 'fill' },
              { from: 10, tone: 'purple', style: 'ring' },
              { from: 11, tone: 'blue', style: 'fill' },
              { from: 12, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['+', '+', '*', '/', '*', '+'] },
          },
          {
            hint: 'index 3, “3”: the right side of this + is 3. Six operators are waiting now.',
            pointers: [{ at: 3, label: 'read', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 4, tone: 'purple', style: 'ring' },
              { from: 5, tone: 'blue', style: 'fill' },
              { from: 6, to: 8, tone: 'purple', style: 'ring' },
              { from: 9, tone: 'blue', style: 'fill' },
              { from: 10, tone: 'purple', style: 'ring' },
              { from: 11, tone: 'blue', style: 'fill' },
              { from: 12, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['+', '+', '*', '/', '*', '+'] },
            board: [{ label: 'gives', value: '3 to the newest +', tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'climb',
      label: 'Climb back out',
      title: 'Answers climb back up',
      tone: 'purple',
      body: [
        'Now the answers come back. Each finished operator hands its value to the one waiting above it, and that one may ask for its left side next.',
        'The / meets 6 and −132: 6 ÷ −132 is about −0.05, and Go [[orange|cuts toward zero]], so the result is 0.',
      ],
      note: 'A finished operator always covers one unbroken run of tokens, ending at itself.',
      scene: {
        ...tokenRow,
        headline: 'Each finished boss hands its value up',
        frames: [
          {
            hint: 'index 2, “9”: the left side of the newest +. It answers 9 + 3 = 12.',
            pointers: [{ at: 2, label: 'read', tone: 'orange' }],
            marks: [{ from: 2, to: 4, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: ['+', '+', '*', '/', '*'] },
            board: [{ label: 'answers', value: '9 + 3 = 12', tone: 'green' }],
          },
          {
            hint: 'That 12 is the left side the * at index 6 waited for: 12 × −11 = −132.',
            pointers: [{ at: 2, label: 'read', tone: 'orange' }],
            marks: [{ from: 2, to: 6, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: ['+', '+', '*', '/'] },
            board: [{ label: 'answers', value: '12 × −11 = −132', tone: 'green' }],
          },
          {
            hint: 'The / has its right side, −132. Its left: index 1, “6”. 6 / −132 cuts to 0.',
            pointers: [{ at: 1, label: 'read', tone: 'orange' }],
            marks: [{ from: 1, to: 7, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: ['+', '+', '*'] },
            board: [{ label: 'answers', value: '6 / −132 = 0', tone: 'orange' }],
          },
          {
            hint: 'The * at index 8 has its right side, 0. Its left: index 0, “10”. 10 × 0 = 0.',
            pointers: [{ at: 0, label: 'read', tone: 'orange' }],
            marks: [{ from: 0, to: 8, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: ['+', '+'] },
            board: [{ label: 'answers', value: '10 × 0 = 0', tone: 'green' }],
          },
          {
            hint: 'No tokens left to read. The + at index 10 has both sides: 0 + 17 = 17.',
            marks: [{ from: 0, to: 10, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: ['+'] },
            board: [{ label: 'answers', value: '0 + 17 = 17', tone: 'green' }],
          },
          {
            hint: 'The boss + at index 12 has both sides: 17 + 5 = 22. Nothing is waiting.',
            marks: [{ from: 0, to: 12, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'answers', value: '17 + 5 = 22', tone: 'green' }],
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
        'The boss of the whole sum handed back [[pink|22]]. Every token was read exactly once.',
        'In usual notation the sum was 10 × (6 / ((9 + 3) × −11)) + 17 + 5.',
      ],
      note: 'Answer: 22, the same as the plate pile gives.',
      scene: {
        ...tokenRow,
        headline: 'The last token’s answer is the answer',
        frames: [
          {
            hint: 'All 13 tokens are used. The first call, for the token at index 12, returns 22.',
            marks: [{ from: 0, to: 12, tone: 'green', style: 'done' }],
            board: [{ label: 'answer', value: '22', tone: 'pink' }],
            say: { text: 'return evaluate() → 22 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How deep?',
      title: 'Long chains make deep calls',
      tone: 'yellow',
      body: [
        'Our sum went **7 calls deep** at most: six waiting operators and one number. But a chain like 1 2 + 3 + 4 + … keeps every + waiting at once.',
        'Each waiting call takes memory, and a very long chain can run out of call stack. The plate pile does better here.',
      ],
      note: 'Calls deep = waiting operators + the number being read.',
      scene: {
        kind: 'growth',
        headline: 'The chain 1 2 + 3 + 4 + … : how deep?',
        rows: [
          { left: '9 tokens', right: '5 calls deep' },
          { left: '201 tokens', right: '101 calls deep' },
          { left: '2,001 tokens', right: '1,001 calls deep' },
        ],
        mood: 'worried',
        footer: 'The plate pile never holds more than 2 numbers here.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'evaluate reads the token under the finger and moves it one left. An operator calls evaluate twice: right side first, then left. A number just returns its value.',
      ],
      note: 'right is asked first, but the sum is still left op right.',
      scene: {
        kind: 'code',
        code: 'import "strconv"\n\nfunc calculatePostfix(tokens []string) int {\n\tindex := len(tokens) - 1\n\tvar evaluate func() int\n\tevaluate = func() int {\n\t\ttoken := tokens[index]\n\t\tindex--\n\t\tif len(token) == 1 {\n\t\t\tswitch token {\n\t\t\tcase "+", "-", "*", "/":\n\t\t\t\tright := evaluate()\n\t\t\t\tleft := evaluate()\n\t\t\t\tswitch token {\n\t\t\t\tcase "+":\n\t\t\t\t\treturn left + right\n\t\t\t\tcase "-":\n\t\t\t\t\treturn left - right\n\t\t\t\tcase "*":\n\t\t\t\t\treturn left * right\n\t\t\t\tdefault:\n\t\t\t\t\treturn left / right\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\tvalue, _ := strconv.Atoi(token)\n\t\treturn value\n\t}\n\treturn evaluate()\n}\n',
        notes: [
          {
            match: 'index := len(tokens) - 1',
            note: 'start at the last token',
            tone: 'orange',
            role: 'setup',
            why: 'In postfix the last token is the operator applied last, so it is the root of the whole sum.',
          },
          {
            match: 'var evaluate func() int',
            note: 'name the helper first…',
            tone: 'pink',
            role: 'setup',
            why: 'Declaring it first lets the function call itself for each side.',
          },
          {
            match: 'evaluate = func() int',
            note: '…then teach it its job',
            tone: 'pink',
            role: 'setup',
            why: 'One call works out the piece of the sum that ends at the finger.',
          },
          {
            match: 'token := tokens[index]',
            note: 'read the token under the finger',
            tone: 'orange',
            role: 'lookup',
            why: 'Each call owns exactly one token: a number or an operator.',
          },
          {
            match: 'index--',
            note: '…and move the finger one to the left',
            tone: 'orange',
            role: 'move',
            why: 'The shared finger moves left, so the next call reads the token before this one.',
          },
          {
            match: 'if len(token) == 1',
            note: '"-11" is 3 long: a number, not a minus',
            tone: 'blue',
            role: 'branch',
            why: 'Only one-character tokens can be operators, so negative numbers fall through to Atoi.',
          },
          {
            match: 'switch token {',
            note: 'is it an operator?',
            tone: 'blue',
            role: 'branch',
            why: 'A single digit like 5 is also one character long, so check the four operators.',
          },
          {
            match: 'case "+", "-", "*", "/"',
            note: 'an operator: it needs two sides',
            tone: 'blue',
            role: 'branch',
            why: 'Each operator asks two helpers, building the expression tree as calls.',
          },
          {
            match: 'right := evaluate()',
            note: 'right side first: it sits just before',
            tone: 'blue',
            role: 'recurse',
            why: 'Reading backwards, the right operand comes right before its operator.',
          },
          {
            match: 'left := evaluate()',
            note: 'then the left side',
            tone: 'orange',
            role: 'recurse',
            why: 'Once the right piece is used up, the finger sits at the end of the left piece.',
          },
          {
            match: 'switch token {',
            note: 'which operator?',
            tone: 'green',
            role: 'branch',
            why: 'Both sides are known now, so apply the operator.',
          },
          {
            match: 'case "+":',
            note: 'plus',
            tone: 'green',
            role: 'branch',
            why: 'The two pluses at the end add 17 and then 5.',
          },
          {
            match: 'return left + right',
            note: 'add the two sides',
            tone: 'green',
            role: 'result',
            why: '0 + 17 = 17, then 17 + 5 = 22 at the boss.',
          },
          {
            match: 'case "-":',
            note: 'minus',
            tone: 'green',
            role: 'branch',
            why: 'Order matters for minus, which is why left and right are kept apart.',
          },
          {
            match: 'return left - right',
            note: 'left is the older part: left − right',
            tone: 'green',
            role: 'result',
            why: 'The left piece came first in the sum, so it is the one we subtract from.',
          },
          {
            match: 'case "*":',
            note: 'times',
            tone: 'green',
            role: 'branch',
            why: 'Times appears twice in this sum: 12 × −11 inside, then 10 × 0 near the top of the tree.',
          },
          {
            match: 'return left * right',
            note: 'multiply the two sides',
            tone: 'green',
            role: 'result',
            why: '12 × −11 = −132 for the piece 9 3 + -11 *.',
          },
          {
            match: 'return left / right',
            note: 'cuts toward zero: 6 / −132 = 0',
            tone: 'orange',
            role: 'result',
            why: 'Go integer division truncates, so 6 / −132 gives 0, matching the expected answer.',
          },
          {
            match: 'value, _ := strconv.Atoi(token)',
            note: 'a number answers at once',
            tone: 'blue',
            role: 'lookup',
            why: 'A number is a leaf of the tree: no more calls, just its value.',
          },
          {
            match: 'return value',
            note: 'hand the number back',
            tone: 'blue',
            role: 'result',
            why: 'The waiting operator call receives it as one of its sides.',
          },
          {
            match: 'return evaluate()',
            note: 'the last token is the boss',
            tone: 'pink',
            role: 'result',
            why: 'The boss call returns 22. Cost: calls nest as deep as the tree, 7 here, where the plate stack stays small.',
          },
        ],
        cost: {
          time: 'each token is read once → O(n)',
          space: 'one waiting call per open operator → O(n) worst case',
        },
      },
    },
  ],
};

export default spec;
