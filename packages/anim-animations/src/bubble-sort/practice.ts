import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';
import { splitCodeIntoPieces } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The array is [5, 2, 8, 1, 9, 3]. What is it after bubble sort?',
    choices: [
      { label: '[1, 2, 3, 5, 8, 9]. The first pass locks 9', correct: true },
      { label: '[5, 2, 8, 1, 9, 3]. It stops after one comparison' },
      { label: '[9, 8, 5, 3, 2, 1]. It sorts descending' },
      { label: '[2, 5, 1, 8, 3, 9]. It stops after the first pass' },
    ],
    explain:
      'Each pass swaps adjacent inversions. The largest unsorted value lands at the end of that pass.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The first pair in [5, 2, 8, 1, 9, 3] is 5 then 2. What happens?',
    choices: [
      { label: 'Swap them. The array becomes [2, 5, 8, 1, 9, 3]', correct: true },
      { label: 'Leave them. 5 is already smaller' },
      { label: 'Swap 5 with 9' },
      { label: 'Move 1 to the front in one step' },
    ],
    explain: 'Only neighbors are compared. 5 is greater than 2, so the larger value steps right.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The first pass of [5, 2, 8, 1, 9, 3] just finished. What is locked?',
    choices: [
      { label: 'Index 5 is 9, and later passes do not compare it', correct: true },
      { label: 'Index 0 is 1' },
      { label: 'Nothing. The first pass only compares' },
      { label: 'The whole array is sorted' },
    ],
    explain:
      'The first pass ends as [2, 5, 1, 8, 3, 9]. The inner bound shrinks past the locked tail.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The array is [1, 2, 4, 3, 5]. The scan reaches 4 then 3 and does not swap. What remains?',
    choices: [
      { label: '[1, 2, 4, 3, 5]. 4 is still ahead of 3', correct: true },
      { label: '[1, 2, 3, 4, 5]. A later pass fixes a skipped pair' },
      { label: '[1, 2, 3, 5, 4]. 5 swaps with 4' },
      { label: '[4, 1, 2, 3, 5]. 4 bubbles to the front' },
    ],
    explain:
      '4 is greater than the next cell. That is the only inversion, so skipping it leaves the array unsorted.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each pass locks one more tail slot and the swaps happen in place. What is the cost?',
    choices: [
      { label: 'O(n²) time and O(1) space', correct: true },
      { label: 'O(n) time — each value moves at most once' },
      { label: 'O(n²) time and O(n) space — an auxiliary array holds the swaps' },
      { label: 'O(1) time — one pass is enough for every array' },
    ],
    explain: 'The nested scans are quadratic. Only a few index variables are stored.',
  },
];

export const goSolution = `func bubbleSort(nums []int) {
	n := len(nums)
	for i := 0; i < n-1; i++ {
		swapped := false
		for j := 0; j < n-1-i; j++ {
			if nums[j] > nums[j+1] {
				nums[j], nums[j+1] = nums[j+1], nums[j]
				swapped = true
			}
		}
		if !swapped {
			break
		}
	}
}
`;

export const codePieces: CodePiece[] = splitCodeIntoPieces(goSolution) ?? [];
