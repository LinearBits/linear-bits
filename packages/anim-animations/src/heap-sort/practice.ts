import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';
import { splitCodeIntoPieces } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'After bottom-up max-heap construction on [5,2,8,1], what is the array?',
    choices: [
      {
        label: '[5,2,8,1]: leave the largest value at index 2.',
      },
      {
        label: '[8,2,5,1]: sift 8 to the root.',
        correct: true,
      },
      {
        label: '[1,2,5,8]: fully sort during heap construction.',
      },
      {
        label: '[8,5,2,1]: sort the remaining values descending.',
      },
    ],
    explain:
      'Sift down the last parent, then the root. The root 5 swaps with its larger child 8, producing max-heap [8,2,5,1].',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'From max-heap [8,2,5,1], what becomes fixed after the first root-to-tail swap?',
    choices: [
      {
        label: '1 at index 0: the smallest value is already sorted.',
      },
      {
        label: '2 at index 1: every heap child is fixed.',
      },
      {
        label: '5 at index 2: the larger child is fixed.',
      },
      {
        label: '8 at index 3: the maximum enters the sorted tail.',
        correct: true,
      },
    ],
    explain:
      'The max root 8 swaps with the last heap value 1. Index 3 is now a sorted suffix and must stay outside later sifts.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'After that swap gives [1,2,5,8], how should the size-3 heap be repaired?',
    choices: [
      {
        label: 'Swap 1 with larger child 5, giving [5,2,1,8].',
        correct: true,
      },
      {
        label: 'Swap 1 with smaller child 2, giving [2,1,5,8].',
      },
      {
        label: 'Compare 1 with the sorted 8 and swap them back.',
      },
      {
        label: 'Leave 1 at the root because the tail is sorted.',
      },
    ],
    explain:
      'A max-heap parent must be at least as large as both children. Among 2 and 5, choose 5; the heap prefix becomes [5,2,1].',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Why must siftDown use heap size end after the maximum moves to index end?',
    choices: [
      {
        label: 'To make heap construction O(1).',
      },
      {
        label: 'To preserve the original order of equal values.',
      },
      {
        label: 'To keep the sorted tail out of later heap repairs.',
        correct: true,
      },
      {
        label: 'To skip comparing the heap root with its children.',
      },
    ],
    explain:
      'The heap is the prefix [0,end); indices from end onward already hold the largest values in order. Including them could pull a fixed value back into the heap.',
  },
];

export const goSolution = `func heapSort(nums []int) {
	n := len(nums)
	for i := n/2 - 1; i >= 0; i-- {
		siftDown(nums, i, n)
	}
	for end := n - 1; end > 0; end-- {
		nums[0], nums[end] = nums[end], nums[0]
		siftDown(nums, 0, end)
	}
}

func siftDown(nums []int, root, size int) {
	for {
		largest := root
		left, right := 2*root+1, 2*root+2
		if left < size && nums[left] > nums[largest] {
			largest = left
		}
		if right < size && nums[right] > nums[largest] {
			largest = right
		}
		if largest == root {
			return
		}
		nums[root], nums[largest] = nums[largest], nums[root]
		root = largest
	}
}
`;

export const codePieces: CodePiece[] = splitCodeIntoPieces(goSolution) ?? [];
