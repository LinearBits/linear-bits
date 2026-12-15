import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The list 3→2→0→−4 loops back to node 2. What observation proves a cycle?',
    choices: [
      {
        label: 'The value 2 appears twice in the traversal.',
      },
      {
        label: 'Slow and fast reach the same node after advancing.',
        correct: true,
      },
      {
        label: 'Fast reaches the end of the list.',
      },
      {
        label: 'The list contains a negative value.',
      },
    ],
    explain:
      'Pointer identity proves a cycle: with fast moving two links and slow one, they meet inside the loop. Repeated values alone do not prove repeated nodes.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'On 1→2→3→null, when does Floyd’s cycle check return false?',
    choices: [
      {
        label: 'When slow reaches the middle node.',
      },
      {
        label: 'As soon as slow and fast hold different values.',
      },
      {
        label: 'After exactly three slow-pointer steps.',
      },
      {
        label: 'When fast or fast.Next is null.',
        correct: true,
      },
    ],
    explain:
      'An acyclic list ends. If fast cannot take its next two-step move, there is no cycle; a finite list lets it run off the tail.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Inside a cycle of length k, why must slow and fast eventually meet?',
    choices: [
      {
        label: 'Fast gains one position per iteration modulo k.',
        correct: true,
      },
      {
        label: 'They compare node values, which must repeat.',
      },
      {
        label: 'Slow pauses whenever fast reaches the tail.',
      },
      {
        label: 'Both pointers move at the same speed after entering the loop.',
      },
    ],
    explain:
      'Once both are in the cycle, fast advances one extra link relative to slow on each iteration. Their relative offset visits every residue modulo k, including zero.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Which loop guard safely lets fast advance two links on an acyclic list?',
    choices: [
      {
        label: 'slow != null',
      },
      {
        label: 'fast.Next.Next != null',
      },
      {
        label: 'fast != null && fast.Next != null',
        correct: true,
      },
      {
        label: 'slow != fast',
      },
    ],
    explain:
      'Check fast before reading fast.Next, then check fast.Next before advancing to fast.Next.Next. Without both checks, a short acyclic list can dereference null.',
  },
];

export const codePieces: CodePiece[] = [
  {
    id: 'sig',
    code: 'func hasCycle(head *ListNode) bool {\n\tslow, fast := head, head',
    role: 'detect cycle in linked list',
  },
  {
    id: 'core-a',
    code: '\tfor fast != nil && fast.Next != nil {\n\t\tslow = slow.Next\n\t\tfast = fast.Next.Next',
    role: 'advance slow by 1 and fast by 2 each step',
  },
  {
    id: 'core-b',
    code: '\t\tif slow == fast {\n\t\t\treturn true\n\t\t}',
    role: 'meeting pointers proves a cycle',
  },
  {
    id: 'close',
    code: '\t}\n\treturn false\n}',
    role: 'reached end — no cycle',
  },
];
