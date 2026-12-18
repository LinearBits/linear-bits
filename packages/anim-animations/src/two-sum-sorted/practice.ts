import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'On [1, 2, 4, 6, 8, 9, 11] the target is 14. The pointers sit on 1 and 11, and the sum is 12. Which pointer moves?',
    choices: [
      { label: 'The right pointer. 12 is short, so drop the large end' },
      {
        label: 'The left pointer. 11 is still the best partner, and 1 is too small',
        correct: true,
      },
      { label: 'Both. A short sum means the window is in the wrong place' },
      { label: 'Neither. Scan every pair from the left' },
    ],
    explain: 'A short sum cannot be fixed by a smaller right value. Step the left pointer onto 2.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt:
      'Same array, target 14. The pointers are on 4 and 11, and the sum is 15. Which step is legal?',
    choices: [
      { label: 'Move the left pointer onto 6. 15 is too big' },
      { label: 'Move the right pointer onto 9. 11 is too big to pair with 4', correct: true },
      { label: 'Return [3, 7], the 1-based ends' },
      { label: 'Move both pointers inward' },
    ],
    explain:
      'A long sum discards the right value. With left already at 4, every remaining left value paired with 11 sums to at least 15.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The walk hits 6 + 8 = 14 at indexes 3 and 4. What is returned?',
    choices: [
      { label: '[3, 4], the 0-based indexes' },
      { label: '[4, 5], the 1-based positions', correct: true },
      { label: '[6, 8], the values' },
      { label: '14, the target' },
    ],
    explain: 'The contract asks for 1-based positions. Index 3 is position 4.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Which rule misses 6 + 8?',
    choices: [
      { label: 'A short sum steps the left pointer; a long sum steps the right' },
      { label: 'A short sum steps the right pointer; a long sum steps the left', correct: true },
      { label: 'Equal sums return 1-based positions' },
      { label: 'Stop when the pointers meet' },
    ],
    explain: 'Swapping the directions walks away from the only pair that adds to 14.',
  },
];

export const codePieces: CodePiece[] = [
  {
    id: 'sig',
    code: 'func twoSum(nums []int, target int) []int {\n\tleft, right := 0, len(nums)-1',
    role: 'return 1-based positions of the two numbers that sum to target',
  },
  {
    id: 'core-a',
    code: '\tfor left < right {\n\t\tsum := nums[left] + nums[right]',
    role: 'compare the current pair sum against the target',
  },
  {
    id: 'core-b',
    code: '\t\tif sum == target {\n\t\t\treturn []int{left + 1, right + 1}\n\t\t}\n\t\tif sum < target {\n\t\t\tleft++\n\t\t} else {\n\t\t\tright--\n\t\t}',
    role: 'return on a hit; otherwise move the pointer that can still improve the sum',
  },
  {
    id: 'close',
    code: '\t}\n\treturn nil\n}',
    role: 'no valid pair',
  },
];
