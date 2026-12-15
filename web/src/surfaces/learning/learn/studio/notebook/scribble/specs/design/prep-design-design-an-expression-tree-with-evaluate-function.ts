import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example, from the catalog solution: postfix 6 2 - 3 1 + * → (6 − 2) × (3 + 1) = 16.
 * Plates (the stack) after each token: [6] [6 2] [−] [− 3] [− 3 1] [− +] [×].
 * evaluate() finishes in the order 6, 2, − = 4, 3, 1, + = 4, × = 16.
 * Popping the left kid first instead gives 2 − 6 = −4 and a final −16.
 * The tree is drawn at its final shape; `hide` keeps circles not made yet off the page,
 * and each frame's `labels` write the token inside its circle.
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

const card = ['6', '2', '−', '3', '1', '+', '×'];

const spec: ScribbleSpec = {
  itemId: 'prep-design-design-an-expression-tree-with-evaluate-function',
  title: 'How the Expression Tree works',
  kicker: 'A robot, a recipe card of numbers and signs, and a pile of plates',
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
          { icon: 'robot', label: 'Robo', sub: 'left to right', tone: 'pink' },
          { icon: 'scroll', label: 'Recipe card', sub: '6 2 − 3 1 + ×', tone: 'teal' },
          { icon: 'tree', label: 'Expression tree', sub: 'answer: ?', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'reads', tone: 'faint' },
          { from: 1, to: 2, label: 'becomes', tone: 'faint', dashed: true },
        ],
        footer: 'Signs sit on branches; numbers sit at the leaves.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'Build the tree, then ask it',
      tone: 'blue',
      body: [
        '[[purple|buildTree(postfix)]] reads the tokens and grows the tree. It gives back the top circle, called the **root**.',
        '[[green|evaluate()]] asks a circle for its value. A number circle gives itself. A sign circle first asks its two kids, then does its sign.',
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
            lines: ['ask a circle its value', 'number: gives itself', 'sign: asks its kids first'],
            tone: 'green',
            icon: 'bulb',
          },
        ],
        footer: 'First build once, then evaluate the root.',
      },
    },
    {
      id: 'postfix',
      label: 'Signs come after',
      title: 'Postfix: the sign comes last',
      tone: 'orange',
      body: [
        'The card is in **postfix**: each sign comes right after the two things it joins. So “6 2 −” means 6 − 2.',
        'A joined piece counts as one thing. That is why × at the end joins the two pieces before it: (6 − 2) and (3 + 1).',
      ],
      note: 'Postfix never needs brackets — and a machine can read it left to right, never looking back.',
      scene: {
        kind: 'array',
        headline: 'Reading the card',
        showIndex: false,
        rows: [{ label: 'card', values: card }],
        frames: [
          {
            hint: 'Numbers 6, 2, 3, 1 are blue. Signs −, +, × are orange.',
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'orange', style: 'fill' },
              { from: 5, to: 6, tone: 'orange', style: 'fill' },
            ],
          },
          {
            hint: '“6 2 −”: the − joins the two numbers right before it. 6 − 2 = 4.',
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'bracket' },
              { from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: '6 2 −', value: '6 − 2 = 4', tone: 'green' }],
          },
          {
            hint: '“3 1 +”: the + joins 3 and 1. 3 + 1 = 4.',
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, to: 5, tone: 'purple', style: 'bracket' },
              { from: 5, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: '3 1 +', value: '3 + 1 = 4', tone: 'purple' }],
          },
          {
            hint: 'The × joins the two pieces before it: (6 − 2) × (3 + 1) = 4 × 4 = 16.',
            marks: [
              { from: 0, to: 6, tone: 'pink', style: 'bracket' },
              { from: 6, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'all', value: '4 × 4 = 16', tone: 'pink' }],
            say: { text: 'a joined piece counts as one thing', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'plates',
      label: 'A pile of plates',
      title: 'Keep the pieces on a pile of plates',
      tone: 'purple',
      body: [
        'Robo keeps a **stack**: a pile of plates where you can only put a plate on top or take the top one off.',
        'A [[blue|number]] becomes a new circle on a new plate. A [[orange|sign]] takes the top two plates off, joins them under a new sign circle, and puts **one** plate back.',
      ],
      note: 'At the end exactly one plate is left. It carries the whole tree.',
      scene: {
        kind: 'cards',
        headline: 'Two rules for the plates',
        cards: [
          {
            title: 'A number',
            lines: ['make a circle', 'put it on a new plate', 'on top of the pile'],
            value: '+1 plate',
            tone: 'blue',
            icon: 'plates',
          },
          {
            title: 'A sign',
            lines: ['take the top 2 plates', 'join them under the sign', 'put 1 plate back'],
            value: '−1 plate',
            tone: 'orange',
            icon: 'plates',
          },
        ],
        footer: 'Each sign turns two plates into one.',
      },
    },
    {
      id: 'which-kid',
      label: 'Top plate = right',
      title: 'Which plate is the left kid?',
      tone: 'red',
      body: [
        'For − the order matters. When Robo reaches −, the plates hold 6 (bottom) and 2 (top).',
        'The **top** plate came last, so it is the [[green|right]] kid. Take it off first, then the left kid. Mixing them up turns 6 − 2 into 2 − 6.',
      ],
      note: 'The wrong order turns the final answer into −16 instead of 16.',
      scene: {
        kind: 'cards',
        headline: 'Plates: 6 at the bottom, 2 on top',
        cards: [
          {
            title: 'Top = left',
            lines: ['first plate off: 2', 'used as the left kid', '2 − 6'],
            value: '−4',
            tone: 'red',
            icon: 'plates',
          },
          {
            title: 'Top = right',
            lines: ['first plate off: 2', 'used as the right kid', '6 − 2'],
            value: '4',
            tone: 'green',
            icon: 'plates',
            wins: true,
          },
        ],
        footer: 'Last one on the pile = the right-hand side.',
      },
    },
    {
      id: 'build',
      label: 'Build with plates',
      title: 'buildTree, one token at a time',
      tone: 'purple',
      body: [
        'Press buildTree and watch. The [[yellow|shaded plate]] is the top of the pile. Circles appear when their token is read.',
        'Numbers wait on plates until a sign comes along to join them.',
      ],
      note: 'Each plate is named by the top circle of the little tree it carries.',
      scene: {
        ...tree,
        headline: 'Card: 6 2 − 3 1 + ×',
        frames: [
          {
            hint: 'Token 6: a number. Make a 6 circle on a new plate.',
            hide: ['mul', 'sub', 'add', 'n2', 'n3', 'n1'],
            labels: labels(['mul', 'sub', 'add', 'n2', 'n3', 'n1']),
            nodes: { n6: 'current' },
            tones: { n6: 'blue' },
            strip: { label: 'stack', items: ['6'] },
            board: [{ label: 'token', value: '6', tone: 'blue' }],
          },
          {
            hint: 'Token 2: a number. A new plate on top: 2.',
            hide: ['mul', 'sub', 'add', 'n3', 'n1'],
            labels: labels(['mul', 'sub', 'add', 'n3', 'n1']),
            nodes: { n2: 'current' },
            tones: { n6: 'blue', n2: 'blue' },
            strip: { label: 'stack', items: ['6', '2'] },
            board: [{ label: 'token', value: '2', tone: 'blue' }],
          },
          {
            hint: 'Token −: take 2 off (right kid), then 6 (left kid). Join under −. One plate back.',
            hide: ['mul', 'add', 'n3', 'n1'],
            labels: labels(['mul', 'add', 'n3', 'n1']),
            nodes: { sub: 'current' },
            tones: { sub: 'orange', n6: 'blue', n2: 'blue' },
            edges: [
              { from: 'sub', to: 'n6', tone: 'orange' },
              { from: 'sub', to: 'n2', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['−'] },
            board: [
              { label: 'token', value: '−', tone: 'orange' },
              { label: 'right', value: '2' },
              { label: 'left', value: '6' },
            ],
          },
          {
            hint: 'Token 3: a number. New plate 3 on top of the − plate.',
            hide: ['mul', 'add', 'n1'],
            labels: labels(['mul', 'add', 'n1']),
            nodes: { n3: 'current' },
            tones: { sub: 'orange', n6: 'blue', n2: 'blue', n3: 'blue' },
            strip: { label: 'stack', items: ['−', '3'] },
            board: [{ label: 'token', value: '3', tone: 'blue' }],
          },
          {
            hint: 'Token 1: a number. Now three plates: −, 3, 1.',
            hide: ['mul', 'add'],
            labels: labels(['mul', 'add']),
            nodes: { n1: 'current' },
            tones: { sub: 'orange', n6: 'blue', n2: 'blue', n3: 'blue', n1: 'blue' },
            strip: { label: 'stack', items: ['−', '3', '1'] },
            board: [{ label: 'token', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Token +: take 1 off (right), then 3 (left). Join under +. Plates: −, +.',
            hide: ['mul'],
            labels: labels(['mul']),
            nodes: { add: 'current' },
            tones: {
              sub: 'orange',
              add: 'orange',
              n6: 'blue',
              n2: 'blue',
              n3: 'blue',
              n1: 'blue',
            },
            edges: [
              { from: 'add', to: 'n3', tone: 'orange' },
              { from: 'add', to: 'n1', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['−', '+'] },
            board: [
              { label: 'token', value: '+', tone: 'orange' },
              { label: 'right', value: '1' },
              { label: 'left', value: '3' },
            ],
          },
          {
            hint: 'Token ×: take + off (right), then − (left). Join under ×. One plate left!',
            labels: labels(),
            nodes: { mul: 'current' },
            tones: {
              mul: 'orange',
              sub: 'orange',
              add: 'orange',
              n6: 'blue',
              n2: 'blue',
              n3: 'blue',
              n1: 'blue',
            },
            edges: [
              { from: 'mul', to: 'sub', tone: 'orange' },
              { from: 'mul', to: 'add', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['×'] },
            board: [
              { label: 'token', value: '×', tone: 'orange' },
              { label: 'right', value: '+' },
              { label: 'left', value: '−' },
            ],
            say: { text: 'one plate left: the root of the whole tree', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'evaluate',
      label: 'Ask the root',
      title: 'evaluate(): kids answer first',
      tone: 'green',
      body: [
        'Now press evaluate() on the root ×. It cannot answer yet, so it asks its left kid, which asks **its** kids, and so on down.',
        'A dashed ring means “waiting for my kids”. A tick means “answered”. Each tag shows the answer that circle gave.',
      ],
      note: 'A circle asking its own kids the same question is called **recursion**.',
      scene: {
        ...tree,
        headline: 'Asking × for its value',
        frames: [
          {
            hint: 'evaluate(×): × is a sign, so it must ask its left kid − first.',
            labels: labels(),
            nodes: { mul: 'current', sub: 'frontier' },
            edges: [{ from: 'mul', to: 'sub', tone: 'green', style: 'dashed' }],
            board: [
              { label: 'call', value: 'evaluate(×)', tone: 'green' },
              { label: 'waits for', value: 'its kids' },
            ],
          },
          {
            hint: '− asks its left kid. 6 is a number with no kids: it gives 6.',
            labels: labels(),
            nodes: { mul: 'frontier', sub: 'frontier', n6: 'current' },
            tags: { n6: '=6' },
            edges: [{ from: 'sub', to: 'n6', tone: 'green' }],
            board: [
              { label: 'call', value: 'evaluate(6)', tone: 'green' },
              { label: 'gives', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Then − asks its right kid, 2. It gives 2.',
            labels: labels(),
            nodes: { mul: 'frontier', sub: 'frontier', n6: 'done', n2: 'current' },
            tags: { n6: '=6', n2: '=2' },
            edges: [{ from: 'sub', to: 'n2', tone: 'green' }],
            board: [
              { label: 'call', value: 'evaluate(2)', tone: 'green' },
              { label: 'gives', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: '− has both answers: left − right = 6 − 2 = 4.',
            labels: labels(),
            nodes: { mul: 'frontier', sub: 'current', n6: 'done', n2: 'done' },
            tags: { n6: '=6', n2: '=2', sub: '=4' },
            board: [
              { label: 'call', value: 'evaluate(−)', tone: 'green' },
              { label: 'gives', value: '6 − 2 = 4', tone: 'pink' },
            ],
          },
          {
            hint: '× now asks its right kid +. The + asks 3 first: it gives 3.',
            labels: labels(),
            nodes: {
              mul: 'frontier',
              sub: 'done',
              n6: 'done',
              n2: 'done',
              add: 'frontier',
              n3: 'current',
            },
            tags: { n6: '=6', n2: '=2', sub: '=4', n3: '=3' },
            edges: [
              { from: 'mul', to: 'add', tone: 'green', style: 'dashed' },
              { from: 'add', to: 'n3', tone: 'green' },
            ],
            board: [
              { label: 'call', value: 'evaluate(3)', tone: 'green' },
              { label: 'gives', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Then + asks 1: it gives 1.',
            labels: labels(),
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
            edges: [{ from: 'add', to: 'n1', tone: 'green' }],
            board: [
              { label: 'call', value: 'evaluate(1)', tone: 'green' },
              { label: 'gives', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: '+ has both answers: 3 + 1 = 4.',
            labels: labels(),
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
            board: [
              { label: 'call', value: 'evaluate(+)', tone: 'green' },
              { label: 'gives', value: '3 + 1 = 4', tone: 'pink' },
            ],
          },
          {
            hint: '× finally has both answers: 4 × 4 = 16. The root’s answer is the answer.',
            labels: labels(),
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
            board: [
              { label: 'call', value: 'evaluate(×)', tone: 'green' },
              { label: 'gives', value: '4 × 4 = 16', tone: 'pink' },
            ],
            say: { text: '6 − 2 = 4, 3 + 1 = 4, 4 × 4 = 16', tone: 'green' },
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
        'buildTree turned 7 tokens into 7 circles. evaluate() on the root gave [[pink|16]].',
        'Every circle was asked exactly once, and each sign circle only did its sign after both kids had answered.',
      ],
      note: 'Integer / drops the leftover: a card “7 2 /” gives 3.',
      scene: {
        ...tree,
        headline: '(6 − 2) × (3 + 1) = 16',
        frames: [
          {
            hint: 'Each tag is the answer that circle gave. The root’s tag is the final answer.',
            labels: labels(),
            nodes: { mul: 'current' },
            tones: { sub: 'orange', add: 'orange', n6: 'blue', n2: 'blue', n3: 'blue', n1: 'blue' },
            tags: { n6: '=6', n2: '=2', sub: '=4', n3: '=3', n1: '=1', add: '=4', mul: '=16' },
            board: [
              { label: 'circles', value: '7' },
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
        'Each circle is an ExprNode: a token (val) and two kids. A number circle has no kids. buildTree is the plate pile; Evaluate is the asking.',
      ],
      note: 'BuildTree on TreeBuilder is the same button, wrapped in a type.',
      scene: {
        kind: 'code',
        code: 'import "strconv"\n\ntype ExprNode struct {\n\tval         string\n\tleft, right *ExprNode\n}\n\nfunc (n *ExprNode) Evaluate() int {\n\tif n.left == nil {\n\t\tv, _ := strconv.Atoi(n.val)\n\t\treturn v\n\t}\n\tl, r := n.left.Evaluate(), n.right.Evaluate()\n\tswitch n.val {\n\tcase "+":\n\t\treturn l + r\n\tcase "-":\n\t\treturn l - r\n\tcase "*":\n\t\treturn l * r\n\tcase "/":\n\t\treturn l / r\n\t}\n\treturn 0\n}\n\nfunc buildTree(postfix []string) *ExprNode {\n\tvar stack []*ExprNode\n\tfor _, tok := range postfix {\n\t\tif tok == "+" || tok == "-" || tok == "*" || tok == "/" {\n\t\t\tr, l := stack[len(stack)-1], stack[len(stack)-2]\n\t\t\tstack = stack[:len(stack)-2]\n\t\t\tstack = append(stack, &ExprNode{tok, l, r})\n\t\t} else {\n\t\t\tstack = append(stack, &ExprNode{val: tok})\n\t\t}\n\t}\n\treturn stack[0]\n}\n\ntype TreeBuilder struct{}\n\nfunc (tb *TreeBuilder) BuildTree(postfix []string) *ExprNode {\n\treturn buildTree(postfix)\n}\n',
        notes: [
          {
            match: 'left, right *ExprNode',
            note: 'a circle’s two kids',
            tone: 'orange',
            role: 'setup',
            why: 'A sign circle needs two kids to work on; a number circle leaves both empty.',
          },
          {
            match: 'if n.left == nil {',
            note: 'no kids: a number circle',
            tone: 'blue',
            role: 'guard',
            why: 'Numbers are the leaves of the tree — this is where asking the kids stops.',
          },
          {
            match: 'v, _ := strconv.Atoi(n.val)',
            note: 'turn its text into a number',
            tone: 'blue',
            role: 'setup',
            why: 'Tokens arrive as text like "6", so it must become the number 6 before any maths.',
          },
          {
            match: 'return v',
            note: 'it gives its own number',
            tone: 'blue',
            role: 'result',
            why: 'A number circle’s answer is just itself — 6 gives 6.',
          },
          {
            match: 'l, r := n.left.Evaluate(), n.right.Evaluate()',
            note: 'ask the left kid, then the right',
            tone: 'green',
            role: 'recurse',
            why: 'A sign can only work once both kids answer, so − first gets 6 and 2 from below.',
          },
          {
            match: 'switch n.val {',
            note: 'which sign is this circle?',
            tone: 'orange',
            role: 'branch',
            why: 'The circle’s text picks the sum to do with the two answers.',
          },
          {
            match: 'case "+":',
            note: 'a plus sign',
            tone: 'orange',
            role: 'compare',
            why: 'The + circle in our tree joins 3 and 1.',
          },
          {
            match: 'return l + r',
            note: 'add: 3 + 1 = 4',
            tone: 'green',
            role: 'result',
            why: 'Its answer goes up to its parent, the × circle.',
          },
          {
            match: 'case "-":',
            note: 'a minus sign',
            tone: 'orange',
            role: 'compare',
            why: 'The − circle joins 6 and 2.',
          },
          {
            match: 'return l - r',
            note: 'left − right: order matters',
            tone: 'red',
            role: 'result',
            why: 'Left minus right gives 6 − 2 = 4; swapping the kids would give −4.',
          },
          {
            match: 'case "*":',
            note: 'a times sign',
            tone: 'orange',
            role: 'compare',
            why: 'The × circle is the root of our tree.',
          },
          {
            match: 'return l * r',
            note: 'times: 4 × 4 = 16',
            tone: 'green',
            role: 'result',
            why: 'The root’s answer is the answer of the whole recipe.',
          },
          {
            match: 'case "/":',
            note: 'a divide sign',
            tone: 'orange',
            role: 'compare',
            why: 'Divide is not in our example, but the machine must handle every sign.',
          },
          {
            match: 'return l / r',
            note: 'drops the leftover: 7 / 2 = 3',
            tone: 'orange',
            role: 'result',
            why: 'Go integer division throws away the remainder, which is what the problem asks for.',
          },
          {
            match: 'return 0',
            note: 'an unknown sign gives 0',
            tone: 'orange',
            role: 'guard',
            why: 'Go needs a return after the switch; 6 2 − 3 1 + × only holds −, + and ×, so this line never runs here.',
          },
          {
            match: 'var stack []*ExprNode',
            note: 'the pile of plates',
            tone: 'purple',
            role: 'setup',
            why: 'Postfix puts a sign right after its pieces, so the newest pieces are always on top of the pile.',
          },
          {
            match: 'for _, tok := range postfix {',
            note: 'one token at a time',
            tone: 'purple',
            role: 'loop',
            why: 'Reading 6 2 − 3 1 + × left to right builds the tree in one pass.',
          },
          {
            match: 'if tok == "+" || tok == "-"',
            note: 'a sign?',
            tone: 'orange',
            role: 'branch',
            why: 'Signs join pieces; anything else is a number that starts a new piece.',
          },
          {
            match: 'r, l := stack[len(stack)-1], stack[len(stack)-2]',
            note: 'top plate = right kid, next = left',
            tone: 'green',
            role: 'lookup',
            why: 'The right piece was made last, so it is on top — for −, 2 is right and 6 is left.',
          },
          {
            match: 'stack = stack[:len(stack)-2]',
            note: 'take both plates off',
            tone: 'purple',
            role: 'pop',
            why: 'The two pieces become kids of the sign, so they leave the pile.',
          },
          {
            match: 'stack = append(stack, &ExprNode{tok, l, r})',
            note: 'join under the sign: one plate back',
            tone: 'orange',
            role: 'push',
            why: 'The joined piece goes back on top, ready to be a kid of a later sign.',
          },
          {
            match: 'stack = append(stack, &ExprNode{val: tok})',
            note: 'a number: a new plate on top',
            tone: 'blue',
            role: 'push',
            why: 'A number is a tiny tree of its own, waiting for a sign to pick it up.',
          },
          {
            match: 'return stack[0]',
            note: 'one plate left: the whole tree',
            tone: 'purple',
            role: 'result',
            why: 'A correct recipe leaves exactly one piece — the × tree holding everything.',
          },
          {
            match: 'return buildTree(postfix)',
            note: 'the button hands off to the builder',
            tone: 'purple',
            role: 'recurse',
            why: 'The machine’s BuildTree button just runs the pile-of-plates builder.',
          },
        ],
        cost: {
          time: 'one plate move per token, one ask per circle: O(n)',
          space: 'n circles, at most n plates: O(n)',
        },
      },
    },
  ],
};

export default spec;
