import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';
import { splitCodeIntoPieces } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'In [2,5,1,4], what is the array just after insertion sort places key=1?',
    choices: [
      {
        label: '[2,1,5,4]: shift only the 5.',
      },
      {
        label: '[2,5,1,4]: leave the key in place.',
      },
      {
        label: '[1,2,5,4]: shift both 5 and 2, then insert 1.',
        correct: true,
      },
      {
        label: '[1,5,2,4]: swap 1 directly with 2.',
      },
    ],
    explain:
      'The sorted prefix [2,5] shifts right while its values exceed the key. After moving 5 and 2, place 1 in the gap at index 0.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'How many element shifts does insertion sort perform on [1,2,3,4]?',
    choices: [
      {
        label: 'Zero: every new key already follows the sorted prefix.',
        correct: true,
      },
      {
        label: 'Three: one shift per outer-loop step.',
      },
      {
        label: 'Six: every pair must be moved.',
      },
      {
        label: 'Four: every value moves once.',
      },
    ],
    explain:
      'The inner condition never finds a larger predecessor, so no elements shift. The algorithm still checks each next key, giving linear best-case work.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Why does stable insertion sort shift while nums[j] > key, rather than >= key?',
    choices: [
      {
        label: 'The >= comparison would prevent all shifts.',
      },
      {
        label: 'The > comparison makes the worst case linear.',
      },
      {
        label: 'The > comparison avoids reading the last element.',
      },
      {
        label: 'Equal earlier values stay before the new key.',
        correct: true,
      },
    ],
    explain:
      'Stopping at an equal predecessor inserts the new key after earlier equal values. Shifting on >= could reverse their original order.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'How many shifts does insertion sort need for reverse input [5,4,3,2,1]?',
    choices: [
      {
        label: 'Four: each key shifts one predecessor.',
      },
      {
        label: 'Ten: the keys shift 1+2+3+4 predecessors.',
        correct: true,
      },
      {
        label: 'Five: one shift per value.',
      },
      {
        label: 'Twenty-five: every value crosses every value.',
      },
    ],
    explain:
      'Each new key is smaller than the entire sorted prefix, so the four passes shift 1, 2, 3, and 4 elements. That totals 10 and illustrates quadratic worst-case work.',
  },
];

const go = `func insertionSort(nums []int) {
	for i := 1; i < len(nums); i++ {
		key := nums[i]
		j := i - 1
		for j >= 0 && nums[j] > key {
			nums[j+1] = nums[j]
			j--
		}
		nums[j+1] = key
	}
}`;

export const codePieces: CodePiece[] = splitCodeIntoPieces(go) ?? [];
