import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';
import { splitCodeIntoPieces } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The first size-3 window of [2,1,5,1,3,2] sums to 8. What is the next window sum?',
    choices: [
      {
        label: '6: subtract 2 but forget the new 1.',
      },
      {
        label: '7: subtract 2 and add the next 1.',
        correct: true,
      },
      {
        label: '9: add 3 before the window reaches it.',
      },
      {
        label: '8: keep the previous total unchanged.',
      },
    ],
    explain:
      'Sliding from [2,1,5] to [1,5,1] removes 2 and adds 1, so the running sum changes from 8 to 7.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'For [4,2,1] with k=3, how many complete windows must be checked?',
    choices: [
      {
        label: 'Zero: there is no window until the array has four values.',
      },
      {
        label: 'Two: one window before and one after a slide.',
      },
      {
        label: 'Three: start at every index.',
      },
      {
        label: 'One: the whole array is the only size-3 window.',
        correct: true,
      },
    ],
    explain:
      'When k equals the array length, the seeded first window is also the last. Its sum is 7; no slide occurs.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'What maximum size-3 sum does [2,1,5,1,3,2] contain?',
    choices: [
      {
        label: '8, from the first window [2,1,5].',
      },
      {
        label: '7, from [1,5,1].',
      },
      {
        label: '9, from [5,1,3].',
        correct: true,
      },
      {
        label: '10, from a noncontiguous choice of values.',
      },
    ],
    explain:
      'The size-3 window totals are 8, 7, 9, and 6. The maximum is 9 from the contiguous window [5,1,3].',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'For [-8,-3,-6] with k=2, what must the maximum-window routine return?',
    choices: [
      {
        label: '-9: initialize best from the first valid window.',
        correct: true,
      },
      {
        label: '0: initialize best to zero even though no window sums to zero.',
      },
      {
        label: '-3: choose the largest single value.',
      },
      {
        label: '-11: never compare the second window.',
      },
    ],
    explain:
      'The two valid window sums are -11 and -9. Seeding best with the first sum, then comparing after the slide, returns -9; seeding best with zero would be wrong.',
  },
];

export const goSolution = `func maxSubarraySumK(values []int, k int) int {
	sum := 0
	for i := 0; i < k; i++ {
		sum += values[i]
	}
	best := sum
	for right := k; right < len(values); right++ {
		sum += values[right] - values[right-k]
		if sum > best {
			best = sum
		}
	}
	return best
}
`;

export const codePieces: CodePiece[] = splitCodeIntoPieces(goSolution) ?? [];
