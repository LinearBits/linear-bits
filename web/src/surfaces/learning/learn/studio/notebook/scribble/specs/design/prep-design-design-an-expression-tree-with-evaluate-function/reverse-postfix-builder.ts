import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): postfix 6 2 - 3 1 + * → (6 − 2) × (3 + 1) = 16.
 * Trace of variants/reverse-postfix-builder.go (instrumented):
 *   build reads index 6 × (root) → right: index 5 + → right: 4 "1", left: 3 "3"
 *                               → left: index 2 − → right: 1 "2", left: 0 "6"
 *   Evaluate's to-do stack (top last; "do X" = frame with expanded = true):
 *     [×] → pop × → [do× + −] → pop − → [do× + do− 2 6] → pop 6 =6 → pop 2 =2
 *     → pop do− 6−2=4 → [do× +] → pop + → [do× do+ 1 3] → pop 3 =3 → pop 1 =1
 *     → pop do+ 3+1=4 → [do×] → pop do× 4×4=16 → [] → return 16.
 * The tree is drawn at its final shape; `hide` keeps circles not built yet off the page.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'mul', x: 50, y: 6 },
    { id: 'sub', x: 25, y: 40 },
    { id: 'add', x: 75, y: 40 },
    { id: 'n6', x: 12, y: 78 },
    { id: 'n2', x: 38, y: 78 },
    { id: 'n3', x: 62, y: 78 },
    { id: 'n1', x: 88, y: 78 },
  ],
  edges: [
    { from: 'mul', to: 'sub' },
    { from: 'mul', to: 'add' },
    { from: 'sub', to: 'n6' },
    { from: 'sub', to: 'n2' },
    { from: 'add', to: 'n3' },
    { from: 'add', to: 'n1' },
  ],
};

const TOKEN: Record<string, string> = {
  mul: '×',
  sub: '−',
  add: '+',
  n6: '6',
  n2: '2',
  n3: '3',
  n1: '1',
};

/** Token labels for the circles on the page. */
const labels = (hide: string[] = []) =>
  Object.fromEntries(Object.entries(TOKEN).filter(([id]) => !hide.includes(id)));

const kinds = {
  mul: 'orange',
  sub: 'orange',
  add: 'orange',
  n6: 'blue',
  n2: 'blue',
  n3: 'blue',
  n1: 'blue',
} as const;

/** Sign/number colours for the circles on the page. */
const tones = (hide: string[] = []) =>
  Object.fromEntries(Object.entries(kinds).filter(([id]) => !hide.includes(id)));

const card = ['6', '2', '−', '3', '1', '+', '×'];

const spec: ScribbleSpec = {
  itemId: 'prep-design-design-an-expression-tree-with-evaluate-function',
  solution: {
    approachId: 'reverse-postfix-builder',
    label: 'Reverse postfix builder',
    file: 'variants/reverse-postfix-builder.go',
  },
  title: 'Expression Tree read from the end',
  kicker: 'Robo starts at the last token — the root — and builds right kids first',
  steps: [
    {
      id: 'story',
      label: 'The recipe card',
      title: 'A robot reads a maths recipe',
      tone: 'teal',
      body: [
        'Robo the calculator gets a recipe card: [[teal|6 2 − 3 1 + ×]]. It looks odd — the signs come **after** the numbers.',
        'Robo must turn the card into a **tree** of numbers and signs, then ask the tree for its value.',
      ],
      note: 'The computer writes the card as tokens: "6" "2" "-" "3" "1" "+" "*". We draw - as − and * as ×.',
      scene: {
        kind: 'story',
        headline: 'What does 6 2 − 3 1 + × equal?',
        props: [
          { icon: 'robot', label: 'Robo', sub: 'from the end', tone: 'pink' },
          { icon: 'scroll', label: 'Recipe card', sub: '6 2 − 3 1 + ×', tone: 'teal' },
          { icon: 'tree', label: 'Expression tree', sub: 'answer: ?', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'reads', tone: 'faint' },
          { from: 1, to: 2, label: 'becomes', tone: 'faint', dashed: true },
        ],
        footer: 'This time: Robo starts reading at the end of the card.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'Build the tree, then ask it',
      tone: 'blue',
      body: [
        '[[purple|buildTree(postfix)]] reads the tokens and grows the tree. It gives back the top circle, called the **root**.',
        '[[green|evaluate()]] asks a circle for its value. A number circle gives itself. A sign circle needs its two kids’ answers first, then does its sign.',
      ],
      note: 'Asking the root asks the whole tree.',
      scene: {
        kind: 'cards',
        headline: 'Two buttons on Robo',
        cards: [
          {
            title: 'buildTree',
            lines: ['(postfix tokens)', 'read the card', 'grow the tree'],
            tone: 'purple',
            icon: 'tree',
          },
          {
            title: 'evaluate()',
            lines: ['ask a circle its value', 'number: gives itself', 'sign: needs its kids'],
            tone: 'green',
            icon: 'bulb',
          },
        ],
        footer: 'First build once, then evaluate the root.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Plates, or read from the end?',
      tone: 'pink',
      body: [
        'The main way reads the card left to right: numbers wait on a pile of plates, and each sign joins the top two plates.',
        'This way reads it **from the end**. The last token is the root; just before it sits its [[green|right kid’s]] piece, and before that its [[blue|left kid’s]]. Then evaluate() keeps a [[purple|to-do stack]] instead of calling itself.',
      ],
      note: 'Both ways touch every token once: same speed, same tree, same 16.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to grow the same tree',
        cards: [
          {
            title: 'Plates',
            lines: ['read left to right', 'numbers wait on plates', 'a sign joins the top 2'],
            value: 'O(T)',
            tone: 'blue',
            icon: 'plates',
          },
          {
            title: 'From the end',
            lines: ['last token = the root', 'build the right kid first', 'then the left kid'],
            value: 'O(T)',
            tone: 'purple',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we read from the end. T = how many tokens.',
      },
    },
    {
      id: 'last-is-root',
      label: 'Last = root',
      title: 'The last token is the root',
      tone: 'orange',
      body: [
        'In postfix a sign comes **after** the two pieces it joins. So the very last token joins everything before it: it is the [[orange|root]].',
        'Reading backwards, the first piece you meet is the [[green|right kid]], and only then the [[blue|left kid]]. Each piece works the same way: its own last token is its root.',
      ],
      note: 'That is why the code builds node.right before node.left.',
      scene: {
        kind: 'array',
        headline: 'Reading the card backwards',
        rows: [{ label: 'card', values: card }],
        frames: [
          {
            hint: 'The last token, × at index 6, is the root. It joins everything before it.',
            marks: [
              { from: 6, tone: 'orange', style: 'ring' },
              { from: 0, to: 5, tone: 'faint', style: 'bracket' },
            ],
            board: [{ label: 'root', value: '× (index 6)', tone: 'orange' }],
          },
          {
            hint: 'Just before ×, the piece “3 1 +” ends. It is ×’s right kid, so it is built first.',
            marks: [
              { from: 6, tone: 'orange', style: 'ring' },
              { from: 3, to: 5, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'root', value: '×', tone: 'orange' },
              { label: 'right kid', value: '3 1 +', tone: 'green' },
            ],
          },
          {
            hint: 'What is left, “6 2 −”, is ×’s left kid. Inside each piece, the same rule repeats.',
            marks: [
              { from: 6, tone: 'orange', style: 'ring' },
              { from: 3, to: 5, tone: 'green', style: 'done' },
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'root', value: '×', tone: 'orange' },
              { label: 'right kid', value: '3 1 +', tone: 'green' },
              { label: 'left kid', value: '6 2 −', tone: 'blue' },
            ],
            say: { text: 'last token = root, then right, then left', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Build from the end',
      title: 'buildTree, last token first',
      tone: 'purple',
      body: [
        'index starts at the last token and moves one step left with every read. A [[orange|sign]] asks for its right kid, then its left kid — each is simply the next token read. A [[blue|number]] is finished at once.',
      ],
      note: 'Dashed ring: still waiting for a kid. Tick: has all its kids. The list under the tree is the card still unread.',
      scene: {
        ...tree,
        headline: 'Card: 6 2 − 3 1 + ×, read right to left',
        frames: [
          {
            hint: 'index 6: ×, a sign. It is the root, and it asks for its right kid first.',
            hide: ['sub', 'add', 'n6', 'n2', 'n3', 'n1'],
            labels: labels(['sub', 'add', 'n6', 'n2', 'n3', 'n1']),
            tones: tones(['sub', 'add', 'n6', 'n2', 'n3', 'n1']),
            nodes: { mul: 'current' },
            strip: { label: 'unread', items: ['6', '2', '−', '3', '1', '+'] },
            board: [
              { label: 'index', value: '6', tone: 'purple' },
              { label: 'token', value: '×', tone: 'orange' },
              { label: 'becomes', value: 'the root', tone: 'orange' },
            ],
          },
          {
            hint: 'index 5: +, a sign. It is ×’s right kid — and it asks for its own right kid first.',
            hide: ['sub', 'n6', 'n2', 'n3', 'n1'],
            labels: labels(['sub', 'n6', 'n2', 'n3', 'n1']),
            tones: tones(['sub', 'n6', 'n2', 'n3', 'n1']),
            nodes: { mul: 'frontier', add: 'current' },
            edges: [{ from: 'mul', to: 'add', tone: 'orange' }],
            strip: { label: 'unread', items: ['6', '2', '−', '3', '1'] },
            board: [
              { label: 'index', value: '5', tone: 'purple' },
              { label: 'token', value: '+', tone: 'orange' },
              { label: 'becomes', value: 'right kid of ×', tone: 'green' },
            ],
          },
          {
            hint: 'index 4: 1, a number. It is +’s right kid, finished at once.',
            hide: ['sub', 'n6', 'n2', 'n3'],
            labels: labels(['sub', 'n6', 'n2', 'n3']),
            tones: tones(['sub', 'n6', 'n2', 'n3']),
            nodes: { mul: 'frontier', add: 'frontier', n1: 'current' },
            edges: [{ from: 'add', to: 'n1', tone: 'orange' }],
            strip: { label: 'unread', items: ['6', '2', '−', '3'] },
            board: [
              { label: 'index', value: '4', tone: 'purple' },
              { label: 'token', value: '1', tone: 'blue' },
              { label: 'becomes', value: 'right kid of +', tone: 'green' },
            ],
          },
          {
            hint: 'index 3: 3, a number. It is +’s left kid. Now + has both kids.',
            hide: ['sub', 'n6', 'n2'],
            labels: labels(['sub', 'n6', 'n2']),
            tones: tones(['sub', 'n6', 'n2']),
            nodes: { mul: 'frontier', add: 'done', n1: 'done', n3: 'current' },
            edges: [{ from: 'add', to: 'n3', tone: 'orange' }],
            strip: { label: 'unread', items: ['6', '2', '−'] },
            board: [
              { label: 'index', value: '3', tone: 'purple' },
              { label: 'token', value: '3', tone: 'blue' },
              { label: 'becomes', value: 'left kid of +', tone: 'blue' },
            ],
          },
          {
            hint: 'index 2: −, a sign. Back at ×, this is its left kid. − asks for its right kid.',
            hide: ['n6', 'n2'],
            labels: labels(['n6', 'n2']),
            tones: tones(['n6', 'n2']),
            nodes: { mul: 'frontier', add: 'done', n1: 'done', n3: 'done', sub: 'current' },
            edges: [{ from: 'mul', to: 'sub', tone: 'orange' }],
            strip: { label: 'unread', items: ['6', '2'] },
            board: [
              { label: 'index', value: '2', tone: 'purple' },
              { label: 'token', value: '−', tone: 'orange' },
              { label: 'becomes', value: 'left kid of ×', tone: 'blue' },
            ],
          },
          {
            hint: 'index 1: 2, a number: −’s right kid.',
            hide: ['n6'],
            labels: labels(['n6']),
            tones: tones(['n6']),
            nodes: {
              mul: 'frontier',
              add: 'done',
              n1: 'done',
              n3: 'done',
              sub: 'frontier',
              n2: 'current',
            },
            edges: [{ from: 'sub', to: 'n2', tone: 'orange' }],
            strip: { label: 'unread', items: ['6'] },
            board: [
              { label: 'index', value: '1', tone: 'purple' },
              { label: 'token', value: '2', tone: 'blue' },
              { label: 'becomes', value: 'right kid of −', tone: 'green' },
            ],
          },
          {
            hint: 'index 0: 6, a number: −’s left kid. Every token is read and the tree is whole.',
            labels: labels(),
            tones: tones(),
            nodes: {
              mul: 'done',
              add: 'done',
              n1: 'done',
              n3: 'done',
              sub: 'done',
              n2: 'done',
              n6: 'current',
            },
            edges: [{ from: 'sub', to: 'n6', tone: 'orange' }],
            board: [
              { label: 'index', value: '0', tone: 'purple' },
              { label: 'token', value: '6', tone: 'blue' },
              { label: 'becomes', value: 'left kid of −', tone: 'blue' },
            ],
            say: { text: 'buildTree hands back ×, the root', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'evaluate',
      label: 'A to-do stack',
      title: 'evaluate() with a to-do stack',
      tone: 'green',
      body: [
        'evaluate() keeps a [[purple|to-do stack]]. Popping a sign the first time pushes “do it” for later, then its right kid, then its left kid — so the left kid comes off first.',
        'Popping a number writes down its value. Popping “do −” finds both kids’ values ready and does the sign.',
      ],
      note: '“do ×” is the code’s frame with expanded = true. Each tag is a value saved in the values map.',
      scene: {
        ...tree,
        headline: 'The top of the stack is on the right',
        frames: [
          {
            hint: 'Press evaluate() on the root. The to-do stack starts with one job: ×.',
            labels: labels(),
            tones: tones(),
            nodes: { mul: 'frontier' },
            strip: { label: 'stack', items: ['×'] },
            board: [{ label: 'call', value: 'evaluate(×)', tone: 'green' }],
          },
          {
            hint: 'Pop ×: it has kids. Push “do ×” for later, then its right kid +, then its left kid −.',
            labels: labels(),
            tones: tones(),
            nodes: { mul: 'current', add: 'frontier', sub: 'frontier' },
            strip: { label: 'stack', items: ['do ×', '+', '−'] },
            board: [
              { label: 'pop', value: '×', tone: 'orange' },
              { label: 'push', value: 'do ×, +, −', tone: 'purple' },
            ],
          },
          {
            hint: 'Pop −: it has kids too. Push “do −”, then 2, then 6 on top.',
            labels: labels(),
            tones: tones(),
            nodes: {
              mul: 'frontier',
              add: 'frontier',
              sub: 'current',
              n2: 'frontier',
              n6: 'frontier',
            },
            strip: { label: 'stack', items: ['do ×', '+', 'do −', '2', '6'] },
            board: [
              { label: 'pop', value: '−', tone: 'orange' },
              { label: 'push', value: 'do −, 2, 6', tone: 'purple' },
            ],
          },
          {
            hint: 'Pop 6: a number. Its value is 6.',
            labels: labels(),
            tones: tones(),
            nodes: {
              mul: 'frontier',
              add: 'frontier',
              sub: 'frontier',
              n2: 'frontier',
              n6: 'current',
            },
            tags: { n6: '=6' },
            strip: { label: 'stack', items: ['do ×', '+', 'do −', '2'] },
            board: [
              { label: 'pop', value: '6', tone: 'blue' },
              { label: 'value', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Pop 2: a number. Its value is 2.',
            labels: labels(),
            tones: tones(),
            nodes: { mul: 'frontier', add: 'frontier', sub: 'frontier', n6: 'done', n2: 'current' },
            tags: { n6: '=6', n2: '=2' },
            strip: { label: 'stack', items: ['do ×', '+', 'do −'] },
            board: [
              { label: 'pop', value: '2', tone: 'blue' },
              { label: 'value', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Pop “do −”: both kids have values. left − right = 6 − 2 = 4.',
            labels: labels(),
            tones: tones(),
            nodes: { mul: 'frontier', add: 'frontier', sub: 'current', n6: 'done', n2: 'done' },
            tags: { n6: '=6', n2: '=2', sub: '=4' },
            edges: [
              { from: 'sub', to: 'n6', tone: 'green' },
              { from: 'sub', to: 'n2', tone: 'green' },
            ],
            strip: { label: 'stack', items: ['do ×', '+'] },
            board: [
              { label: 'pop', value: 'do −', tone: 'orange' },
              { label: 'value', value: '6 − 2 = 4', tone: 'pink' },
            ],
          },
          {
            hint: 'Pop +: it has kids. Push “do +”, then 1, then 3 on top.',
            labels: labels(),
            tones: tones(),
            nodes: {
              mul: 'frontier',
              sub: 'done',
              n6: 'done',
              n2: 'done',
              add: 'current',
              n1: 'frontier',
              n3: 'frontier',
            },
            tags: { n6: '=6', n2: '=2', sub: '=4' },
            strip: { label: 'stack', items: ['do ×', 'do +', '1', '3'] },
            board: [
              { label: 'pop', value: '+', tone: 'orange' },
              { label: 'push', value: 'do +, 1, 3', tone: 'purple' },
            ],
          },
          {
            hint: 'Pop 3: a number. Its value is 3.',
            labels: labels(),
            tones: tones(),
            nodes: {
              mul: 'frontier',
              sub: 'done',
              n6: 'done',
              n2: 'done',
              add: 'frontier',
              n1: 'frontier',
              n3: 'current',
            },
            tags: { n6: '=6', n2: '=2', sub: '=4', n3: '=3' },
            strip: { label: 'stack', items: ['do ×', 'do +', '1'] },
            board: [
              { label: 'pop', value: '3', tone: 'blue' },
              { label: 'value', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Pop 1: a number. Its value is 1.',
            labels: labels(),
            tones: tones(),
            nodes: {
              mul: 'frontier',
              sub: 'done',
              n6: 'done',
              n2: 'done',
              add: 'frontier',
              n3: 'done',
              n1: 'current',
            },
            tags: { n6: '=6', n2: '=2', sub: '=4', n3: '=3', n1: '=1' },
            strip: { label: 'stack', items: ['do ×', 'do +'] },
            board: [
              { label: 'pop', value: '1', tone: 'blue' },
              { label: 'value', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Pop “do +”: both kids are ready. 3 + 1 = 4.',
            labels: labels(),
            tones: tones(),
            nodes: {
              mul: 'frontier',
              sub: 'done',
              n6: 'done',
              n2: 'done',
              add: 'current',
              n3: 'done',
              n1: 'done',
            },
            tags: { n6: '=6', n2: '=2', sub: '=4', n3: '=3', n1: '=1', add: '=4' },
            edges: [
              { from: 'add', to: 'n3', tone: 'green' },
              { from: 'add', to: 'n1', tone: 'green' },
            ],
            strip: { label: 'stack', items: ['do ×'] },
            board: [
              { label: 'pop', value: 'do +', tone: 'orange' },
              { label: 'value', value: '3 + 1 = 4', tone: 'pink' },
            ],
          },
          {
            hint: 'Pop “do ×”: 4 × 4 = 16. The stack is empty, so evaluate() gives values[×].',
            labels: labels(),
            tones: tones(),
            nodes: {
              mul: 'current',
              sub: 'done',
              n6: 'done',
              n2: 'done',
              add: 'done',
              n3: 'done',
              n1: 'done',
            },
            tags: { n6: '=6', n2: '=2', sub: '=4', n3: '=3', n1: '=1', add: '=4', mul: '=16' },
            edges: [
              { from: 'mul', to: 'sub', tone: 'green' },
              { from: 'mul', to: 'add', tone: 'green' },
            ],
            board: [
              { label: 'pop', value: 'do ×', tone: 'orange' },
              { label: 'value', value: '4 × 4 = 16', tone: 'pink' },
              { label: 'gives', value: '16', tone: 'pink' },
            ],
            say: { text: 'empty stack: the root’s value is the answer', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The card equals 16',
      tone: 'pink',
      body: [
        'buildTree read the 7 tokens from the end and made 7 circles. evaluate() on the root gave [[pink|16]] — the same tree and the same answer as the plates.',
        'Each number was popped once; each sign twice: once to push its kids, once to do its sign.',
      ],
      note: 'Integer / drops the leftover: a card “7 2 /” gives 3.',
      scene: {
        ...tree,
        headline: '(6 − 2) × (3 + 1) = 16',
        frames: [
          {
            hint: 'Each tag is the value that circle got. The root’s tag is the final answer.',
            labels: labels(),
            tones: tones(),
            nodes: { mul: 'current' },
            tags: { n6: '=6', n2: '=2', sub: '=4', n3: '=3', n1: '=1', add: '=4', mul: '=16' },
            board: [
              { label: 'circles', value: '7' },
              { label: 'pops', value: '10' },
              { label: 'answer', value: '16', tone: 'pink' },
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
        'buildTree’s inner build reads postfix[index] and steps index left; a sign builds node.right before node.left. Evaluate’s stack holds frames — a circle plus “kids already pushed?”.',
      ],
      note: 'BuildTree on TreeBuilder is the same button, wrapped in a type.',
      scene: {
        kind: 'code',
        code: 'package main\n\nimport "strconv"\n\ntype ExprNode struct {\n\tval         string\n\tleft, right *ExprNode\n}\n\nfunc (n *ExprNode) Evaluate() int {\n\ttype frame struct {\n\t\tnode     *ExprNode\n\t\texpanded bool\n\t}\n\tvalues := map[*ExprNode]int{}\n\tstack := []frame{{node: n}}\n\tfor len(stack) > 0 {\n\t\tcurrent := stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\tif current.node.left == nil {\n\t\t\tvalue, _ := strconv.Atoi(current.node.val)\n\t\t\tvalues[current.node] = value\n\t\t\tcontinue\n\t\t}\n\t\tif current.expanded {\n\t\t\tleft, right := values[current.node.left], values[current.node.right]\n\t\t\tswitch current.node.val {\n\t\t\tcase "+":\n\t\t\t\tvalues[current.node] = left + right\n\t\t\tcase "-":\n\t\t\t\tvalues[current.node] = left - right\n\t\t\tcase "*":\n\t\t\t\tvalues[current.node] = left * right\n\t\t\tcase "/":\n\t\t\t\tvalues[current.node] = left / right\n\t\t\t}\n\t\t\tcontinue\n\t\t}\n\t\tstack = append(stack, frame{node: current.node, expanded: true})\n\t\tstack = append(stack, frame{node: current.node.right}, frame{node: current.node.left})\n\t}\n\treturn values[n]\n}\n\nfunc buildTree(postfix []string) *ExprNode {\n\tindex := len(postfix) - 1\n\tvar build func() *ExprNode\n\tbuild = func() *ExprNode {\n\t\ttoken := postfix[index]\n\t\tindex--\n\t\tnode := &ExprNode{val: token}\n\t\tif token == "+" || token == "-" || token == "*" || token == "/" {\n\t\t\tnode.right = build()\n\t\t\tnode.left = build()\n\t\t}\n\t\treturn node\n\t}\n\treturn build()\n}\n\ntype TreeBuilder struct{}\n\nfunc (tb *TreeBuilder) BuildTree(postfix []string) *ExprNode {\n\treturn buildTree(postfix)\n}',
        notes: [
          {
            match: 'left, right *ExprNode',
            note: "a circle's two kids",
            tone: 'orange',
            role: 'setup',
            why: 'Number circles have no kids; sign circles always have both, so a nil left kid alone tells the two apart.',
          },
          {
            match: 'expanded bool',
            note: '"do it" job: kids already pushed',
            tone: 'purple',
            role: 'setup',
            why: 'Each sign is popped twice; this flag tells the second visit (do the sign) from the first (push the kids).',
          },
          {
            match: 'values := map[*ExprNode]int{}',
            note: "each circle's value (the tags)",
            tone: 'pink',
            role: 'setup',
            why: 'Without recursion there is no return value to carry answers up, so finished values wait in this map.',
          },
          {
            match: 'stack := []frame{{node: n}}',
            note: 'the to-do stack: just the root',
            tone: 'purple',
            role: 'setup',
            why: "An explicit stack replaces the call stack the main way's evaluate uses, so a very deep tree cannot overflow it.",
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'until no jobs are left',
            tone: 'purple',
            role: 'loop',
            why: "Every circle's jobs get pushed and popped here; when the stack empties, the root has its value.",
          },
          {
            match: 'current := stack[len(stack)-1]',
            note: 'look at the top job',
            tone: 'purple',
            role: 'pop',
            why: 'Last pushed comes off first, so the left kid pushed last is handled before the right kid and the sign.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'take it off the stack',
            tone: 'purple',
            role: 'pop',
            why: 'The job is removed now; a sign that still needs its kids pushes itself back as a "do it" job.',
          },
          {
            match: 'if current.node.left == nil {',
            note: 'no kids: a number circle',
            tone: 'blue',
            role: 'branch',
            why: 'Numbers are leaves, so they are finished in one pop with no kids to wait for.',
          },
          {
            match: 'value, _ := strconv.Atoi(current.node.val)',
            note: 'its value is its own number',
            tone: 'blue',
            role: 'setup',
            why: 'The token text "6" becomes the number 6; the card is trusted, so the error is ignored.',
          },
          {
            match: 'values[current.node] = value',
            note: 'tag it with its value',
            tone: 'pink',
            role: 'store',
            why: 'The parent sign will read this tag later when its "do it" job comes off the stack.',
          },
          {
            match: 'continue',
            note: 'next job',
            tone: 'blue',
            role: 'move',
            why: 'A number has no kids, so nothing more is pushed.',
          },
          {
            match: 'if current.expanded {',
            note: 'a "do" job: both kids are ready',
            tone: 'green',
            role: 'branch',
            why: 'Kids were pushed above the "do it" job, so by the time it pops, both kids\' values are in the map.',
          },
          {
            match: 'left, right := values[current.node.left], values[current.node.right]',
            note: "read both kids' tags",
            tone: 'pink',
            role: 'lookup',
            why: 'The map hands back the answers the kids wrote earlier — like 4 and 4 before the × at the root.',
          },
          {
            match: 'switch current.node.val {',
            note: 'which sign?',
            tone: 'orange',
            role: 'branch',
            why: "The circle's text picks the maths: one of + − × ÷.",
          },
          {
            match: 'case "+":',
            note: 'a plus sign',
            tone: 'orange',
            role: 'compare',
            why: 'Matches the + circle, which joins 3 and 1 in our card.',
          },
          {
            match: 'values[current.node] = left + right',
            note: 'add the kids: 3 + 1 = 4',
            tone: 'orange',
            role: 'store',
            why: "The sum becomes this circle's tag, ready for its own parent.",
          },
          {
            match: 'case "-":',
            note: 'a minus sign',
            tone: 'red',
            role: 'compare',
            why: 'Matches the − circle, which joins 6 and 2 in our card.',
          },
          {
            match: 'values[current.node] = left - right',
            note: 'left − right: order matters',
            tone: 'red',
            role: 'store',
            why: '6 − 2 is 4 but 2 − 6 is not, so the left kid must stay on the left.',
          },
          {
            match: 'case "*":',
            note: 'a times sign',
            tone: 'orange',
            role: 'compare',
            why: 'Matches the × root of our card.',
          },
          {
            match: 'values[current.node] = left * right',
            note: 'multiply: 4 × 4 = 16',
            tone: 'orange',
            role: 'store',
            why: "The root's tag is the value of the whole card.",
          },
          {
            match: 'case "/":',
            note: 'a divide sign',
            tone: 'orange',
            role: 'compare',
            why: 'Matches a ÷ circle; our card has none, but the machine must handle it.',
          },
          {
            match: 'values[current.node] = left / right',
            note: 'drops the leftover: 7 / 2 = 3',
            tone: 'orange',
            role: 'store',
            why: "Go's integer division rounds toward zero, which is what the problem asks for.",
          },
          {
            match: 'continue',
            note: 'this sign is done',
            tone: 'green',
            role: 'move',
            why: 'Its value is tagged, so the job is finished and nothing is pushed.',
          },
          {
            match: 'stack = append(stack, frame{node: current.node, expanded: true})',
            note: 'push "do it" for later',
            tone: 'purple',
            role: 'push',
            why: 'Pushed first, it sits under its kids, so it only pops after both kids are finished.',
          },
          {
            match:
              'stack = append(stack, frame{node: current.node.right}, frame{node: current.node.left})',
            note: 'right kid, then left kid on top',
            tone: 'green',
            role: 'push',
            why: 'The left kid lands on top, so it is worked out first — the same order the recursive way would follow.',
          },
          {
            match: 'return values[n]',
            note: "gives: the root's tag, 16",
            tone: 'pink',
            role: 'result',
            why: 'The root was the first job pushed and its "do it" job the last popped, so its tag is the card\'s value.',
          },
          {
            match: 'index := len(postfix) - 1',
            note: 'start at the last token',
            tone: 'purple',
            role: 'setup',
            why: 'In postfix the last token joins everything before it, so reading from the end meets the root first.',
          },
          {
            match: 'var build func() *ExprNode',
            note: 'a helper that builds one piece',
            tone: 'purple',
            role: 'setup',
            why: "Declaring it first lets the helper call itself for each kid's piece.",
          },
          {
            match: 'build = func() *ExprNode {',
            note: 'build the piece ending at index',
            tone: 'purple',
            role: 'recurse',
            why: 'One shared index means each call simply eats the next tokens leftward — no stack of plates needed.',
          },
          {
            match: 'token := postfix[index]',
            note: 'read the token here',
            tone: 'purple',
            role: 'lookup',
            why: 'The token at index is the root of the piece being built.',
          },
          {
            match: 'index--',
            note: 'one step left on the card',
            tone: 'purple',
            role: 'move',
            why: "Moving left before building kids means the next call reads the right kid's root.",
          },
          {
            match: 'node := &ExprNode{val: token}',
            note: 'a new circle for it',
            tone: 'orange',
            role: 'setup',
            why: 'Every token becomes exactly one circle, so 7 tokens make 7 circles.',
          },
          {
            match: 'if token == "+" || token == "-" || token == "*" || token == "/" {',
            note: 'a sign needs two kids',
            tone: 'orange',
            role: 'branch',
            why: 'Only signs have kids; a number circle is already finished.',
          },
          {
            match: 'node.right = build()',
            note: 'the right kid comes first…',
            tone: 'green',
            role: 'recurse',
            why: 'Reading backwards, the piece just before a sign is its right kid, so it must be built first.',
          },
          {
            match: 'node.left = build()',
            note: '…then the left kid',
            tone: 'blue',
            role: 'recurse',
            why: 'Once the right piece is eaten, index points at the end of the left piece.',
          },
          {
            match: 'return node',
            note: 'hand the piece back',
            tone: 'orange',
            role: 'result',
            why: 'The parent attaches this circle as one of its kids.',
          },
          {
            match: 'return build()',
            note: 'the last token is the root',
            tone: 'orange',
            role: 'result',
            why: "The first call starts at the last token, so the circle it returns is the whole tree's root.",
          },
          {
            match: 'return buildTree(postfix)',
            note: "the machine's button",
            tone: 'teal',
            role: 'recurse',
            why: 'The class button just hands the card to the builder above.',
          },
        ],
        cost: {
          time: 'one read per token, ≤ 2 pops per circle → O(T)',
          space: 'T circles, the to-do stack and values → O(T)',
        },
      },
    },
  ],
};

export default spec;
