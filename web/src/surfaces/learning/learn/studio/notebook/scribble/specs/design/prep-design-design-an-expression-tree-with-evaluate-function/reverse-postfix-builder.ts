import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-design-design-an-expression-tree-with-evaluate-function/reverse-postfix-builderPart2';
import { stepsPart3 } from '../_parts/prep-design-design-an-expression-tree-with-evaluate-function/reverse-postfix-builderPart3';
import {
  tree,
  labels,
  tones,
  card,
} from '../_parts/prep-design-design-an-expression-tree-with-evaluate-function/reverse-postfix-builderShared';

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
    ...stepsPart2,
    ...stepsPart3,
  ],
};

export default spec;
