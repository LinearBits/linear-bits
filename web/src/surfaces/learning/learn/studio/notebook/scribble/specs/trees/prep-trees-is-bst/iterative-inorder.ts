import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [5, 4, 6, null, null, 3, 7] → false (same as the reference spec).
 * (5 on top; 4 left, 6 right; 3 and 7 under 6.) In-order it reads 4 5 3 6 7.
 * Instrumented iterative in-order variant (stack shown bottom first):
 *   dive: push 5, 4                    stack [5, 4]
 *   pop 4, previous nil → ok, previous = 4, right nil      stack [5]
 *   pop 5, 5 > 4 → ok, previous = 5, go right to 6         stack []
 *   dive: push 6, 3                    stack [6, 3]
 *   pop 3, 3 <= previous 5 → return false                  stack [6]
 *   (7 is never read)  isBst = false.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '5', x: 50, y: 6 },
    { id: '4', x: 26, y: 40 },
    { id: '6', x: 74, y: 40 },
    { id: '3', x: 60, y: 80 },
    { id: '7', x: 88, y: 80 },
  ],
  edges: [
    { from: '5', to: '4' },
    { from: '5', to: '6' },
    { from: '6', to: '3' },
    { from: '6', to: '7' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-trees-is-bst',
  solution: {
    approachId: 'iterative-inorder',
    label: 'Iterative inorder traversal',
    file: 'variants/iterative-inorder.go',
  },
  title: 'Is BST by reading in order',
  kicker: 'Read the boxes left to right: a real search tree always counts upward',
  steps: [
    {
      id: 'story',
      label: 'The sorting tree',
      title: 'Is this a real search tree?',
      tone: 'teal',
      body: [
        'Five numbered boxes hang on a tree. A **search tree** has one rule: everything down a box’s [[blue|left]] side is smaller than it, and everything down its [[orange|right]] side is bigger.',
        'Not just its two kids: **everything** below on that side. Does this tree follow the rule everywhere?',
      ],
      note: 'Equal numbers break the rule too: smaller and bigger must be strict.',
      scene: {
        kind: 'story',
        headline: 'Tree [5, 4, 6, -, -, 3, 7]',
        props: [
          { icon: 'tree', label: 'Number tree', sub: '5 boxes', tone: 'teal', badge: '5' },
          { icon: 'scale', label: 'The rule', sub: 'left < me < right', tone: 'orange' },
          { icon: 'flag', label: 'Valid?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'check', tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: read the boxes left to right, in order.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A window, or the reading order?',
      tone: 'pink',
      body: [
        'The main way hands every box a window (lo, hi) on the way down and checks that the box fits strictly inside it.',
        'This way carries no window. It [[green|reads the boxes in order]] (left side, then the box, then its right side) and only remembers the **last number read**. Each new number must be bigger than that one.',
      ],
      note: 'Same tree, same answer. Both look at each box at most once.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to check the rule',
        cards: [
          {
            title: 'Carry a window',
            lines: ['each box gets (lo, hi)', 'must fit strictly inside', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Read in order',
            lines: [
              'left side, me, right side',
              'each beats the last read',
              'a stack, no recursion',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the in-order reading.',
      },
    },
    {
      id: 'idea',
      label: 'Sorted reading',
      title: 'A search tree reads in sorted order',
      tone: 'orange',
      body: [
        'Read a box only after its whole left side, and before its right side. In a real search tree, everything smaller comes out first, so the numbers come out [[green|strictly upward]].',
        'Here the reading goes 4, 5, then [[red|3]]: it drops. That drop is exactly the broken rule.',
      ],
      note: 'It works both ways: strictly upward reading ⇔ a valid search tree.',
      scene: {
        ...tree,
        headline: 'Tags = the order an in-order reading visits',
        frames: [
          {
            hint: 'Reading order: 4 (1st), 5 (2nd), 3 (3rd), 6 (4th), 7 (5th). 5 then 3 goes down.',
            nodes: { '4': 'done', '5': 'done', '3': 'current' },
            tones: { '4': 'green', '5': 'green', '3': 'red' },
            tags: { '4': '1st', '5': '2nd', '3': '3rd', '6': '4th', '7': '5th' },
            board: [
              { label: 'rule', value: 'each > the last' },
              { label: '3rd', value: '3 > 5? no', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'stack',
      label: 'The stack routine',
      title: 'Reading in order with a stack',
      tone: 'purple',
      body: [
        'The code reads in order without recursion. It keeps a [[purple|stack]] of boxes still waiting to be read.',
        'Dive left, stacking every box you pass. Read the top of the stack and compare it with the last box read. Then step into that box’s right side and dive left again.',
      ],
      note: 'The top of the stack is always the next box in reading order.',
      scene: {
        kind: 'cards',
        headline: 'Three moves, over and over',
        cards: [
          {
            title: 'Dive left',
            lines: ['stack each box', 'keep going left'],
            value: 'push',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Read the top',
            lines: ['pop the stack', 'beat the last?'],
            value: 'pop',
            tone: 'green',
            icon: 'book',
          },
          {
            title: 'Step right',
            lines: ['to the right kid', 'then dive again'],
            value: '→',
            tone: 'orange',
            icon: 'map',
          },
        ],
        footer: 'A box that does not beat the last one read: false.',
      },
    },
    {
      id: 'walk',
      label: 'Read with a stack',
      title: 'Read, compare, remember',
      tone: 'green',
      body: [
        'Watch the stack (bottom first) and **previous**, the last box read. Blue = waiting on the stack, green = read and fine, orange = the box in hand now.',
        'The very first box read has nothing to compare with. Every later one must be [[green|bigger than previous]].',
      ],
      note: 'The walk stops the moment one box is not bigger than previous.',
      scene: {
        ...tree,
        headline: 'In-order reading with a stack',
        frames: [
          {
            hint: 'Start at the top, 5. The stack is empty and nothing has been read yet.',
            nodes: { '5': 'current' },
            tones: { '5': 'orange' },
            strip: { label: 'stack', items: [] },
            board: [{ label: 'previous', value: 'none' }],
          },
          {
            hint: 'Dive left: stack 5, then 4. Box 4 has no left kid, so the dive stops.',
            nodes: { '5': 'frontier', '4': 'frontier' },
            tones: { '5': 'blue', '4': 'blue' },
            edges: [{ from: '5', to: '4', tone: 'blue', style: 'bold' }],
            strip: { label: 'stack', items: ['5', '4'] },
            board: [{ label: 'previous', value: 'none' }],
          },
          {
            hint: 'Pop and read 4. Nothing was read before it, so no compare. previous = 4.',
            nodes: { '5': 'frontier', '4': 'current' },
            tones: { '5': 'blue', '4': 'orange' },
            strip: { label: 'stack', items: ['5'] },
            board: [
              { label: 'read', value: '4' },
              { label: 'compare', value: 'first one' },
              { label: 'previous', value: '4', tone: 'orange' },
            ],
          },
          {
            hint: '4’s right side is empty. Pop and read 5: 5 > 4, still going up. previous = 5.',
            nodes: { '4': 'done', '5': 'current' },
            tones: { '4': 'green', '5': 'orange' },
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'read', value: '5' },
              { label: 'compare', value: '5 > 4 ok', tone: 'green' },
              { label: 'previous', value: '5', tone: 'orange' },
            ],
          },
          {
            hint: 'Step right to 6 and dive left: stack 6, then 3. Box 3 has no left kid.',
            nodes: { '4': 'done', '5': 'done', '6': 'frontier', '3': 'frontier' },
            tones: { '4': 'green', '5': 'green', '6': 'blue', '3': 'blue' },
            edges: [
              { from: '5', to: '6', tone: 'orange', style: 'bold' },
              { from: '6', to: '3', tone: 'blue', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['6', '3'] },
            board: [{ label: 'previous', value: '5', tone: 'orange' }],
          },
          {
            hint: 'Pop and read 3. Is 3 bigger than previous, 5? No: 3 ≤ 5, so return false.',
            nodes: { '4': 'done', '5': 'done', '6': 'frontier', '3': 'current' },
            tones: { '4': 'green', '5': 'green', '6': 'blue', '3': 'red' },
            strip: { label: 'stack', items: ['6'] },
            board: [
              { label: 'read', value: '3' },
              { label: 'compare', value: '3 ≤ 5 → false', tone: 'red' },
              { label: 'previous', value: '5', tone: 'orange' },
            ],
          },
          {
            hint: 'The loop ends right there: 6 is still on the stack and 7 is never read.',
            nodes: { '4': 'done', '5': 'done', '6': 'dim', '3': 'current', '7': 'dim' },
            tones: { '4': 'green', '5': 'green', '3': 'red' },
            strip: { label: 'stack', items: ['6'] },
            board: [{ label: 'isBst', value: 'false', tone: 'red' }],
            say: { text: 'one drop in the reading is enough', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The reading drops at 3',
      tone: 'pink',
      body: [
        'isBst returns [[red|false]]: the reading went 4, 5, 3. Box 3 hangs on 5’s right side, yet it is smaller than 5.',
        'Only 3 of the 5 boxes were read. A valid tree would have been read all the way to the end, always upward, and returned true.',
      ],
      note: 'isBst([5, 4, 6, null, null, 3, 7]) → false.',
      scene: {
        kind: 'array',
        headline: 'The boxes in reading (in-order) order',
        rows: [{ label: 'in-order', values: [4, 5, 3, 6, 7] }],
        showIndex: false,
        frames: [
          {
            hint: '4 then 5 goes up. 5 then 3 goes down: stop. 6 and 7 are never read.',
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'red', style: 'ring' },
              { from: 3, to: 4, tone: 'faint', style: 'cross' },
            ],
            hops: [
              { from: 0, to: 1, tone: 'green', label: '4 < 5' },
              { from: 1, to: 2, tone: 'red', label: '3 ≤ 5' },
            ],
            board: [
              { label: 'isBst', value: 'false', tone: 'red' },
              { label: 'read', value: '3 of 5' },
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
        'The inner loop is the dive left. Each pop reads the next box in order, and previous remembers the last one read so the next can be compared with it.',
      ],
      note: '<= makes an equal number fail too, just like the strict rule.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc isBst(root *TreeNode) bool {\n\tstack := []*TreeNode{}\n\tvar previous *TreeNode\n\tcurrent := root\n\tfor current != nil || len(stack) > 0 {\n\t\tfor current != nil {\n\t\t\tstack = append(stack, current)\n\t\t\tcurrent = current.Left\n\t\t}\n\t\tlast := len(stack) - 1\n\t\tcurrent = stack[last]\n\t\tstack = stack[:last]\n\t\tif previous != nil && current.Val <= previous.Val {\n\t\t\treturn false\n\t\t}\n\t\tprevious = current\n\t\tcurrent = current.Right\n\t}\n\treturn true\n}',
        notes: [
          {
            match: 'stack := []*TreeNode{}',
            note: 'boxes waiting to be read',
            tone: 'blue',
            role: 'setup',
            why: 'The stack lets the in-order reading run without recursion.',
          },
          {
            match: 'var previous *TreeNode',
            note: 'nothing read yet',
            tone: 'orange',
            role: 'setup',
            why: 'Instead of a (lo, hi) window per box, this way only remembers the last box read.',
          },
          {
            match: 'current := root',
            note: 'start at the top, 5',
            tone: 'blue',
            role: 'setup',
            why: 'The reading begins by diving left from the top box.',
          },
          {
            match: 'for current != nil || len(stack) > 0 {',
            note: 'until every box is read',
            tone: 'teal',
            role: 'loop',
            why: 'Work remains while there is a right side to explore or a box on the stack.',
          },
          {
            match: 'for current != nil {',
            note: 'dive left',
            tone: 'blue',
            role: 'loop',
            why: 'A box’s whole left side is read before the box itself.',
          },
          {
            match: 'stack = append(stack, current)',
            note: 'dive left: stack each box',
            tone: 'blue',
            role: 'push',
            why: 'Pushing 5, 4 remembers the way back up.',
          },
          {
            match: 'current = current.Left',
            note: 'step to the left kid',
            tone: 'blue',
            role: 'move',
            why: 'Keep going until there is no left kid.',
          },
          {
            match: 'last := len(stack) - 1',
            note: 'where the top is',
            tone: 'green',
            role: 'setup',
            why: 'The top of the stack is the end of the slice.',
          },
          {
            match: 'current = stack[last]',
            note: 'read the top: next in order',
            tone: 'green',
            role: 'lookup',
            why: 'The top is always the next box in reading order.',
          },
          {
            match: 'stack = stack[:last]',
            note: 'off the stack',
            tone: 'green',
            role: 'pop',
            why: 'Shrinking the slice drops the top without copying.',
          },
          {
            match: 'if previous != nil && current.Val <= previous.Val {',
            note: 'not bigger than the last? 3 ≤ 5',
            tone: 'red',
            role: 'compare',
            why: 'A real search tree reads strictly upward, so any drop or tie breaks the rule.',
          },
          {
            match: 'return false',
            note: 'the reading dropped: not a BST',
            tone: 'red',
            role: 'result',
            why: 'It stops at once: box 7 is never read.',
          },
          {
            match: 'previous = current',
            note: 'remember the last box read',
            tone: 'orange',
            role: 'update',
            why: 'Only one number is needed to check the next box.',
          },
          {
            match: 'current = current.Right',
            note: 'step into the right side',
            tone: 'purple',
            role: 'move',
            why: 'After a box come the boxes of its right side: from 5 the walk goes to 6.',
          },
          {
            match: 'return true',
            note: 'read everything, always upward',
            tone: 'green',
            role: 'result',
            why: 'Every box was bigger than the one before it, so the rule holds everywhere.',
          },
        ],
        cost: {
          time: 'each box read at most once → O(n)',
          space: 'the stack holds one climb down → O(h)',
        },
      },
    },
  ],
};

export default spec;
