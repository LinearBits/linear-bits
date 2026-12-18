import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'The tree is 4 with left 2 (1, 3) and right 6 (5, 7). Inorder is [1, 2, 3, 4, 5, 6, 7]. When is 4 recorded?',
    choices: [
      { label: 'Before either child. That list would start at 4' },
      { label: 'After the left subtree and before the right', correct: true },
      { label: 'After both children. That list would end at 4' },
      { label: 'When it is dequeued, ahead of 2 and 6' },
    ],
    explain: 'Inorder is left, node, right. 4 sits between [1, 2, 3] and [5, 6, 7].',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'Same tree, preorder. The walk has just arrived at 4. What is appended next?',
    choices: [
      { label: '1. The leftmost leaf comes first' },
      { label: '4, then the walk descends to 2', correct: true },
      { label: '2, then 1, then 4' },
      { label: 'Nothing until both children return' },
    ],
    explain: 'Preorder records the node on arrival, then the left subtree, then the right.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt:
      'Level order of that tree is [4, 2, 6, 1, 3, 5, 7]. 4 was just dequeued. What joins the frontier, and where?',
    choices: [
      { label: '2 then 6, at the back of a queue', correct: true },
      { label: '6 then 2, at the back of a queue' },
      { label: '2 then 6, on a stack, so 6 is visited next' },
      { label: '1, 3, 5, and 7, the leaves, immediately' },
    ],
    explain: 'Level order enqueues the left child, then the right, and dequeues from the front.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Which rule changes [4, 2, 6, 1, 3, 5, 7] into [4, 6, 2, 7, 5, 3, 1]?',
    choices: [
      { label: 'Enqueue left then right, dequeue from the front' },
      {
        label: 'Push children on a stack and pop, so the right child is visited first',
        correct: true,
      },
      { label: 'Skip a null child instead of recording it' },
      { label: 'Record a node only after both subtrees return' },
    ],
    explain: 'A stack reverses the children. Level order needs a queue.',
  },
];

/** Ordered decomposition of the Go solution for the Code Studio reassemble drill. */
export const codePieces: CodePiece[] = [
  {
    id: 'node',
    code: 'type Node struct{ Val int; Left, Right *Node }\nfunc inorder(n *Node, out *[]int) {\n\tif n == nil {\n\t\treturn\n\t}',
    role: 'node type — value plus left/right child pointers',
  },
  {
    id: 'core-a',
    code: '\tinorder(n.Left, out)\n\t*out = append(*out, n.Val)\n\tinorder(n.Right, out)\n}',
    role: 'visit left subtree, current node, then right subtree',
  },
  {
    id: 'core-b',
    code: 'func levelOrder(root *Node) []int {\n\tout := []int{}\n\tif root == nil {\n\t\treturn out\n\t}\n\tq := []*Node{root}',
    role: 'start breadth-first traversal with the root in a queue',
  },
  {
    id: 'close',
    code: '\tfor len(q) > 0 {\n\t\tn := q[0]\n\t\tq = q[1:]\n\t\tout = append(out, n.Val)\n\t\tif n.Left != nil {\n\t\t\tq = append(q, n.Left)\n\t\t}\n\t\tif n.Right != nil {\n\t\t\tq = append(q, n.Right)\n\t\t}\n\t}\n\treturn out\n}',
    role: 'return the breadth-first visit sequence',
  },
];
