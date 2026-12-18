import type { QuizQuestion } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The array is [1, 3, 4, 6, 8, 9, 11, 14, 17] and the target is 9. Where is it?',
    choices: [
      { label: 'Index 5. search(5, 5) reads 9', correct: true },
      { label: 'Index 4. The first middle is the answer' },
      { label: 'Index 6. 11 is close enough' },
      { label: '-1. A recursive search cannot return an interior index' },
    ],
    explain:
      'search(0, 8) reads 8 and goes right. search(5, 8) reads 11 and goes left. search(5, 5) reads 9.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'search(0, 8) reads values[4] = 8, and the target is 9. What is the next call?',
    choices: [
      { label: 'search(5, 8). Drop the middle that was too small', correct: true },
      { label: 'search(4, 8). Keep the middle that was too small' },
      { label: 'search(0, 3). 8 is smaller, so keep the left half' },
      { label: 'Return 4' },
    ],
    explain: '8 is less than 9, so the next frame is the right half and starts at mid + 1.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The target is 7. search(3, 3) reads 6. What does the next call return?',
    choices: [
      { label: '-1. search(4, 3) is an empty window', correct: true },
      { label: '3. The last cell is close enough' },
      { label: '4. The empty window is still a valid index' },
      { label: '6. Return the value instead of the index' },
    ],
    explain: '6 is still smaller than 7, so the call is search(4, 3). lo > hi returns -1.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The target is 17, the last cell. The base case is written as lo >= hi. What happens at search(8, 8)?',
    choices: [
      { label: 'It returns -1 before reading 17. The empty test is lo > hi', correct: true },
      { label: 'It returns 8. A one-cell window is empty' },
      { label: 'It recurses to search(8, 8) again' },
      { label: 'It returns 17, the value' },
    ],
    explain: 'A one-cell window still has a middle. Only lo > hi is empty.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each call halves the window and waits for the recursive call. What is the cost?',
    choices: [
      { label: 'O(log n) time and O(log n) space', correct: true },
      { label: 'O(log n) time and O(1) space — the calls do not stack' },
      { label: 'O(n) time — every cell is compared' },
      { label: 'O(1) time — the first middle is enough' },
    ],
    explain: 'The window halves each call. The call stack holds one frame per half.',
  },
];
