import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';
import { splitCodeIntoPieces } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'In the first merge pass on [5,2,8,1], what do the two sorted runs become?',
    choices: [
      {
        label: '[5,2] and [8,1]: merging waits until the final pass.',
      },
      {
        label: '[1,2] and [5,8]: sort the whole array immediately.',
      },
      {
        label: '[2,5] and [1,8]: merge each adjacent pair.',
        correct: true,
      },
      {
        label: '[2,1] and [5,8]: compare values across unrelated runs.',
      },
    ],
    explain:
      'At width 1, each element is already a sorted run. Merging adjacent singletons yields [2,5] and [1,8]; the next pass combines those runs.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'When merging sorted runs [2,5] and [1,8], which value is written first?',
    choices: [
      {
        label: '1: it is the smaller front value.',
        correct: true,
      },
      {
        label: '2: the left run always writes first.',
      },
      {
        label: '5: compare the back of each run first.',
      },
      {
        label: '8: write the right run in reverse order.',
      },
    ],
    explain:
      'Compare only the fronts of the two sorted runs: 2 versus 1. Write 1, advance the right pointer, and continue merging.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Why does the merge step choose the left value when both fronts are equal?',
    choices: [
      {
        label: 'It removes duplicate values from the output.',
      },
      {
        label: 'It lowers the extra space below O(n).',
      },
      {
        label: 'It prevents a run from having an odd length.',
      },
      {
        label: 'It preserves the original order of equal values.',
        correct: true,
      },
    ],
    explain:
      'Using <= for the left front writes an earlier equal value before a later one. This tie rule keeps merge sort stable.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Why does merge sort still take O(n log n) time on reverse input [5,4,3,2,1]?',
    choices: [
      {
        label: 'Reverse input skips every merge pass.',
      },
      {
        label: 'Each pass touches O(n) values and run width doubles.',
        correct: true,
      },
      {
        label: 'Every pair of values is compared once.',
      },
      {
        label: 'The scratch buffer turns all merges into O(1) work.',
      },
    ],
    explain:
      'Each pass merges across the array in linear work. Doubling the run width takes about log₂ n passes, regardless of input order.',
  },
];

export const goSolution = `func mergeSort(nums []int) {
	n := len(nums)
	buf := make([]int, n)
	for width := 1; width < n; width *= 2 {
		for lo := 0; lo+width < n; lo += 2 * width {
			mid := lo + width - 1
			hi := lo + 2*width - 1
			if hi > n-1 {
				hi = n - 1
			}
			i, j, k := lo, mid+1, lo
			for i <= mid && j <= hi {
				if nums[i] <= nums[j] {
					buf[k] = nums[i]
					i++
				} else {
					buf[k] = nums[j]
					j++
				}
				k++
			}
			for i <= mid {
				buf[k] = nums[i]
				i++
				k++
			}
			for j <= hi {
				buf[k] = nums[j]
				j++
				k++
			}
			copy(nums[lo:hi+1], buf[lo:hi+1])
		}
	}
}
`;

export const codePieces: CodePiece[] = splitCodeIntoPieces(goSolution) ?? [];
