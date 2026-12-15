import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';
import { splitCodeIntoPieces } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'After the first selection-sort round on [5,2,8,1], what is the array?',
    choices: [
      {
        label: '[2,5,8,1]: stop scanning at the first smaller value.',
      },
      {
        label: '[1,2,8,5]: swap the suffix minimum into index 0.',
        correct: true,
      },
      {
        label: '[1,5,8,2]: swap 1 with the adjacent 2.',
      },
      {
        label: '[5,2,1,8]: move the minimum only one position.',
      },
    ],
    explain:
      'Scan the whole unsorted suffix to find 1 at index 3, then swap it with 5 at index 0. The sorted prefix is now [1].',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'On already sorted [1,2,3,4], how many value comparisons does selection sort make?',
    choices: [
      {
        label: 'Zero: sorted input skips every suffix scan.',
      },
      {
        label: 'Three: compare only adjacent pairs.',
      },
      {
        label: 'Four: compare each value once.',
      },
      {
        label: 'Six: scan suffixes of lengths 3, 2, and 1.',
        correct: true,
      },
    ],
    explain:
      'Selection sort still scans each remaining suffix, even when no swap is needed. For four values it makes 3+2+1=6 comparisons.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Why track minIdx through a round instead of swapping on every new minimum?',
    choices: [
      {
        label: 'One final swap places the minimum with fewer writes.',
        correct: true,
      },
      {
        label: 'Each candidate swap would make comparisons impossible.',
      },
      {
        label: 'The index identifies the array midpoint.',
      },
      {
        label: 'It changes the comparison count to linear.',
      },
    ],
    explain:
      'The inner scan only remembers the smallest remaining value. Swapping once after that scan grows the sorted prefix while keeping writes low.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Why is ordinary swap-based selection sort not stable on [2a,2b,1]?',
    choices: [
      {
        label: 'It cannot sort values with equal keys.',
      },
      {
        label: 'The scan skips the value 1.',
      },
      {
        label: 'Swapping 1 with 2a leaves 2b before 2a.',
        correct: true,
      },
      {
        label: 'Equal values always swap with each other directly.',
      },
    ],
    explain:
      'The first swap turns [2a,2b,1] into [1,2b,2a]. The two equal-key values changed relative order, even though the numeric sort is correct.',
  },
];

const go = `func selectionSort(nums []int) {
	n := len(nums)
	for i := 0; i < n-1; i++ {
		minIdx := i
		for j := i + 1; j < n; j++ {
			if nums[j] < nums[minIdx] {
				minIdx = j
			}
		}
		if minIdx != i {
			nums[i], nums[minIdx] = nums[minIdx], nums[i]
		}
	}
}`;

export const codePieces: CodePiece[] = splitCodeIntoPieces(go) ?? [];
