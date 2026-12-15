import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';
import { splitCodeIntoPieces } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'Using the last value 2 as pivot, what is [3,1,4,2] after one Lomuto partition?',
    choices: [
      {
        label: '[2,1,4,3]: put the pivot at the first index.',
      },
      {
        label: '[1,2,4,3]: move 1 left, then seat the pivot.',
        correct: true,
      },
      {
        label: '[1,3,2,4]: leave 3 before the pivot.',
      },
      {
        label: '[1,2,3,4]: partition also sorts the right side.',
      },
    ],
    explain:
      'Only 1 is smaller than pivot 2, so it moves to the left boundary. Swapping the pivot into the next slot produces [1,2,4,3].',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'After a Lomuto partition seats pivot 2 at index 1, which ranges still need sorting?',
    choices: [
      {
        label: 'The whole array, including the seated pivot.',
      },
      {
        label: 'Only the left range, because the right is already sorted.',
      },
      {
        label: 'Only the right range, because the left is already sorted.',
      },
      {
        label: 'The ranges strictly left and right of index 1.',
        correct: true,
      },
    ],
    explain:
      'The pivot is in its final position. Partition guarantees values to its left are smaller and values to its right are not smaller; each side still sorts independently.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'With the last element as pivot, what happens on already sorted [1,2,3,4,5]?',
    choices: [
      {
        label: 'Every pivot is the maximum, leaving an empty side and O(n²) work.',
        correct: true,
      },
      {
        label: 'Every pivot splits the range in half, giving O(n log n) work.',
      },
      {
        label: 'No partitions run because the array is sorted.',
      },
      {
        label: 'The pivot moves to the first index on every pass.',
      },
    ],
    explain:
      'The last pivot is always the largest remaining value. Each partition scans nearly the whole range but shrinks it by only one, producing quadratic work.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Why must the range-stack version skip a range when lo >= hi before reading nums[hi]?',
    choices: [
      {
        label: 'It makes every nonempty partition stable.',
      },
      {
        label: 'It avoids allocating the range stack.',
      },
      {
        label: 'Empty input has hi=-1; singleton ranges need no partition.',
        correct: true,
      },
      {
        label: 'It prevents equal values from entering the right range.',
      },
    ],
    explain:
      'The initial range for an empty slice is (0,-1). Guarding lo >= hi avoids an invalid pivot read and also skips already sorted singleton ranges.',
  },
];

export const goSolution = `func quickSort(nums []int) {
	stack := [][2]int{{0, len(nums) - 1}}
	for len(stack) > 0 {
		r := stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		lo, hi := r[0], r[1]
		if lo >= hi {
			continue
		}
		pivot := nums[hi]
		i := lo
		for j := lo; j < hi; j++ {
			if nums[j] < pivot {
				nums[i], nums[j] = nums[j], nums[i]
				i++
			}
		}
		nums[i], nums[hi] = nums[hi], nums[i]
		stack = append(stack, [2]int{i + 1, hi})
		stack = append(stack, [2]int{lo, i - 1})
	}
}
`;

export const codePieces: CodePiece[] = splitCodeIntoPieces(goSolution) ?? [];
