import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'n is 4 and k is 2. Which rows are returned?',
      choices: [
        { label: '[1, 2], [1, 3], [1, 4], [2, 3], [2, 4], and [3, 4]', correct: true },
        { label: '[1, 2] only' },
        { label: '[4, 1] as well, because order is another row' },
        { label: '[1, 1], because a number may be repeated' },
      ],
      explain: 'The numbers increase, and each pair from 1..4 is recorded once.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'n is 4 and k is 2. What is recorded first?',
      choices: [
        { label: '[1, 2], by picking 1 and then 2', correct: true },
        { label: '[1, 4], because 4 is the largest' },
        { label: '[1], before a second number is picked' },
        { label: '[2, 1], because 2 is tried before 1' },
      ],
      explain:
        'The next pick is always larger than the last. After [1, 2] is recorded, 2 is undone and 3 is tried.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'At the root of 4 choose 2, which starts are tried?',
      choices: [
        { label: '1, 2, and 3. A row cannot start with 4', correct: true },
        { label: '1, 2, 3, and 4. Every number is a start' },
        { label: '4, 3, 2, and 1. The search walks downward' },
        { label: 'Only 1. The first number decides the row' },
      ],
      explain: 'A start of 4 leaves no larger number, so the pair cannot be finished.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'n is 5 and k is 3. The root tries 4. What is missed?',
      choices: [
        { label: 'A start of 4 leaves only 5, so the root must stop at 3', correct: true },
        { label: 'Nothing. [4, 5] belongs in the answer' },
        { label: 'Nothing. [4, 5, 5] belongs in the answer' },
        { label: 'Nothing. [5, 4, 3] belongs in the answer' },
      ],
      explain:
        'The last useful start is n - k + 1. For 5 choose 3 that is 3, and the rows run from [1, 2, 3] to [3, 4, 5].',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt:
        'There are C(n, k) rows, and each recorded row is a copy of k numbers. What is the cost?',
      choices: [
        { label: 'O(k * C(n,k)) time and O(k * C(n,k)) space', correct: true },
        { label: 'O(n!) time — every permutation is built' },
        { label: 'O(k * C(n,k)) time and O(k) space — only the current row is stored' },
        { label: 'O(n) time and O(1) space — one nested loop writes the rows' },
      ],
      explain: 'Each combination is built once in increasing order, then copied into the result.',
    },
  ],
};
