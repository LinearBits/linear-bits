import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt:
        'The array is [5, 7, 7, 8, 8, 10] and the target is 8. What are the first and last indexes?',
      choices: [
        { label: '[3, 4]. The first 8 is at index 3 and the last 8 is at index 4', correct: true },
        { label: '[3, 3]. Only the first match is kept' },
        { label: '[4, 4]. The rightmost 8 is both ends' },
        { label: '[-1, -1]. A repeated value is treated as absent' },
      ],
      explain: '8 occupies indexes 3 and 4. The values on either side are 7 and 10.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'The upper search for target 8 closes at index 5. What is the last index?',
      choices: [
        { label: '4. The value at 5 is 10, so the last 8 is one step left', correct: true },
        { label: '5. The closing index is the last match' },
        { label: '3. The upper search is ignored once the first match is known' },
        { label: '5, and the first index moves there too' },
      ],
      explain: 'Index 5 is the first value above 8. The last 8 sits one step left of it.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'The lower search for target 8 has converged. Where did it stop?',
      choices: [
        { label: 'Index 3, whose value is 8. Index 4 is not the first', correct: true },
        { label: 'Index 4. The later 8 is the lower bound' },
        { label: 'Index 1. The value 7 is the insertion point for 8' },
        { label: 'The last index is already recorded. The upper search runs first' },
      ],
      explain:
        'A value of 8 can be the first one, so the search keeps that index and discards the right side.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'The array is [5, 7, 7, 8, 8, 10] and the target is 10. Where may the upper search stop?',
      choices: [
        {
          label: 'At index 6. The answer is [5, 5]. Capping the search at 5 prints [5, 4]',
          correct: true,
        },
        { label: 'At index 5 only. The answer is [5, 4]' },
        { label: 'Nowhere. A target at the last index is absent, so the answer is [-1, -1]' },
        { label: 'At index 4. The 8 before 10 is included, so the answer is [4, 5]' },
      ],
      explain:
        'Nothing is above 10, so the upper bound is one past the end, at index 6. The last position is 5.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt:
        'Each search halves the remaining range, and only the two bounds are stored. What is the cost?',
      choices: [
        { label: 'O(log n) time and O(1) space', correct: true },
        { label: 'O(n) time and O(1) space — every index is scanned' },
        { label: 'O(log n) time and O(n) space — a bound is stored for every value' },
        { label: 'O(n log n) time and O(1) space — re-sort the array before each search' },
      ],
      explain:
        'Two binary searches each take a logarithmic number of probes, and no extra list is stored.',
    },
  ],
};
