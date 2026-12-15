import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';
import { splitCodeIntoPieces } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: '1 → 2 → 3 is reversed in place. What is returned when curr becomes null?',
    choices: [
      { label: 'The original head, which still points at 2' },
      { label: 'prev, which now holds 3, the old tail', correct: true },
      { label: 'next, the node that was saved before the last flip' },
      { label: 'A newly allocated list 3 → 2 → 1' },
    ],
    explain: 'When curr is null the walk is finished. prev is the new head.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'curr is 2, prev is 1, and next was saved as 3. Which write is next?',
    choices: [
      { label: 'Point 2 at 1, then advance prev to 2 and curr to 3', correct: true },
      { label: 'Point 2 at 3, leaving the original link' },
      { label: 'Point 1 at 2 again, then stop' },
      { label: 'Return 2 immediately' },
    ],
    explain: 'Save next, point curr at prev, then advance both pointers.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'On 1 → 2 → 3, you set 1.next = prev before saving 1.next. What is lost?',
    choices: [
      { label: 'Nothing. The old next can be read again from 1' },
      { label: 'The edge to 2, so 3 can no longer be reached', correct: true },
      { label: 'Only the value 1. The rest of the list is intact' },
      { label: 'prev, which is still null' },
    ],
    explain: 'The old next is the only path into the unvisited suffix. Save it before the flip.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Which reversal uses extra space the in-place walk does not need?',
    choices: [
      { label: 'Three pointers: prev, curr, and a saved next' },
      { label: 'Returning prev when curr is null' },
      { label: 'Pushing every node onto a stack, then relinking on the way out', correct: true },
      { label: 'An empty list returning null because prev never moves' },
    ],
    explain: 'The in-place walk is O(1) extra space. A stack of nodes is O(n).',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'The walk flips one link per node and keeps three pointers. What is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(n) time and O(n) space — every node is copied' },
      { label: 'O(1) time — the head pointer is swapped with the tail' },
      { label: 'O(n^2) time — each flip rescans the list' },
    ],
    explain: 'Each node is visited once. prev, curr, and next are the only extra values.',
  },
];

export const goSolution = `type ListNode struct {
	Val  int
	Next *ListNode
}

func reverseList(head *ListNode) *ListNode {
	var prev *ListNode
	curr := head
	for curr != nil {
		next := curr.Next
		curr.Next = prev
		prev = curr
		curr = next
	}
	return prev
}
`;

export const codePieces: CodePiece[] = splitCodeIntoPieces(goSolution) ?? [];
