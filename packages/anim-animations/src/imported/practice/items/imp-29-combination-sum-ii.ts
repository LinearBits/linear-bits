import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt:
        'The candidates are [10, 1, 2, 7, 6, 1, 5] and the target is 8. Which rows are returned?',
      choices: [
        { label: '[1, 1, 6], [1, 2, 5], [1, 7], and [2, 6]', correct: true },
        { label: '[1, 2, 5] twice, once for each 1' },
        { label: '[10], because 10 is the largest value under the target' },
        { label: '[1, 1, 1, 1, 1, 1, 1, 1], because 1 can be reused' },
      ],
      explain:
        'The sorted pool is [1, 1, 2, 5, 6, 7, 10]. Each index is used once, and equal values at one depth are skipped.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt:
        'The pool is sorted to [1, 1, 2, 5, 6, 7, 10] and the target is 8. What is recorded first?',
      choices: [
        { label: '[1, 1, 6], by picking the first 1, the second 1, then 6', correct: true },
        { label: 'Nothing. The search starts at 10 and 10 is larger than 8' },
        { label: '[1, 7], before any row that uses both 1s' },
        { label: 'Nothing. A duplicate cannot follow the first 1' },
      ],
      explain:
        'The second 1 is a later index, so it may follow the first. 6 then uses up the remaining 6.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt:
        'The candidates are [2, 5, 2, 1, 2] and the target is 5. How many times is [1, 2, 2] returned?',
      choices: [
        { label: 'Once. Three 2s do not open a copy for every pair', correct: true },
        { label: 'Three times, once for each 2 that can be the first 2' },
        { label: 'Never. Equal values cannot share a row' },
        { label: 'Once for [1, 2, 2] and once for [2, 1, 2]' },
      ],
      explain:
        'The other row is [5]. An equal 2 at the same depth is skipped, so the pair of 2s is written once.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'The second 1 also starts a search on [1, 1, 2, 5, 6, 7, 10] with target 8. What is missed?',
      choices: [
        {
          label: '[1, 2, 5] and [1, 7] are recorded again. The real answer has four rows',
          correct: true,
        },
        { label: 'Nothing. Each copy of 1 must open its own copies of those rows' },
        { label: '[1, 1, 6] must be dropped. Two equal values cannot share a row' },
        { label: '[2, 2, 2, 2] belongs in the answer. A picked value may be reused' },
      ],
      explain:
        'Skip a value that equals the previous one at the same depth. A later index of that value is still available deeper in the row.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt:
        'Each index is taken or skipped, and every recorded row is a copy of the path. What is the cost?',
      choices: [
        { label: 'O(n * 2^n) time and O(n * 2^n) space', correct: true },
        { label: 'O(n * 2^n) time and O(n) space — only the current row is stored' },
        { label: 'Unbounded time — a chosen value can be reused' },
        { label: 'O(n log n) time and O(n) space — sorting decides the rows' },
      ],
      explain:
        'The search moves to a later index after every pick. Saving a row copies it, so later undos do not rewrite it.',
    },
  ],
};
