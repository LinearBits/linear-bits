import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The window is [0, 4] on [1, 3, 5, 7, 9], and the target is 5. Mid is 2. What happens?',
    choices: [
      { label: 'Keep the right half. 5 might still sit past the middle' },
      { label: 'Return 2. values[2] is 5', correct: true },
      { label: 'Return 5, the value, instead of the index' },
      { label: 'Start over at index 0 and scan forward' },
    ],
    explain: 'The middle of [0, 4] is index 2, and that cell is the target.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt:
      'On [1, 3, 4, 6, 8, 9, 11, 14, 17] the target is 14. Mid is 4 and values[4] is 8. What is next?',
    choices: [
      { label: 'Set hi = 3. 8 is smaller, so keep the left half' },
      { label: 'Set lo = 5. 8 is smaller, so drop the left half', correct: true },
      { label: 'Return 4. The middle is close enough' },
      { label: 'Set lo = 4. Keep the middle that was already too small' },
    ],
    explain: '8 is less than 14, so everything through index 4 is too small. lo becomes mid + 1.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'On [10, 20, 30, 40, 50] the target is 3. Mid is 30. What must you check?',
    choices: [
      { label: 'Set lo = mid. A larger middle means the target is to the right' },
      { label: 'Set hi = mid - 1. 30 is larger, so drop the right half', correct: true },
      { label: 'Set hi = mid. Leaving mid in the window is safe' },
      { label: 'Return 0. The target is smaller than every value' },
    ],
    explain: '30 is greater than 3, so hi becomes mid - 1. Leaving mid in the window can loop.',
  },
  {
    id: 'medium-edge',
    difficulty: 'Medium',
    prompt: 'The target is 7, between 6 and 8, and lo has passed hi. What is the answer?',
    choices: [
      { label: '7. The gap between 6 and 8 is the answer' },
      { label: '-1. An empty window means 7 is absent', correct: true },
      { label: 'The index of 6. The closest value counts' },
      { label: 'Keep searching. An empty window skipped a cell' },
    ],
    explain: 'Once lo passes hi, every index has been ruled out. Return -1.',
  },
];

/** Ordered decomposition of the Go solution for the Code Studio reassemble drill. */
export const codePieces: CodePiece[] = [
  {
    id: "sig",
    code: "func search(nums []int, target int) int {\n\tlo, hi := 0, len(nums)-1\n\tfor lo <= hi {",
    role: "signature — return the index of target, or -1 if absent",
  },
  {
    id: "core-a",
    code: "\t\tmid := lo + (hi-lo)/2\n\t\tswitch {\n\t\tcase nums[mid] == target:\n\t\t\treturn mid",
    role: "compare midpoint to target; return on exact match",
  },
  {
    id: "core-b",
    code: "\t\tcase nums[mid] < target:\n\t\t\tlo = mid + 1\n\t\tdefault:\n\t\t\thi = mid - 1\n\t\t}",
    role: "shrink the search window left or right",
  },
  {
    id: "close",
    code: "\t}\n\treturn -1\n}",
    role: "lo passed hi with no match → target is absent",
  },
];
