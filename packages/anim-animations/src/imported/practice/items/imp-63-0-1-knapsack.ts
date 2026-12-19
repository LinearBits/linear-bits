import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt:
        'Weights 1, 3, 4, 5 and values 1, 4, 5, 7, capacity 7. What does the full table report?',
      choices: [
        { label: 'dp[4][7] is 9. Take weight 3 value 4 and weight 4 value 5', correct: true },
        { label: 'dp[4][7] is 17. Every item fits' },
        { label: 'dp[4][7] is 7. Only the heaviest item is kept' },
        { label: 'dp[4][7] is 8. Weight 5 value 7 plus weight 1 value 1' },
      ],
      explain: 'Weight 3 and weight 4 use the whole capacity. 4 + 5 = 9, which beats 7 + 1 = 8.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'Item weight 4 value 5, capacity 7. Skip is 5 and take is 9. Which cell is written?',
      choices: [
        { label: 'dp[3][7] = 5, because skip is safer' },
        { label: 'dp[3][7] = 9, the max of skip and take', correct: true },
        { label: 'dp[3][7] = 14, skip plus take' },
        { label: 'dp[3][3] = 9, the leftover capacity' },
      ],
      explain: 'Take reads the previous row at capacity 3, which is 4, then adds 5.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt:
        'A 1D row places the weight-1 value-1 item while scanning capacity left to right. What breaks?',
      choices: [
        {
          label: 'Later cells read the value just written, so the item is counted again',
          correct: true,
        },
        { label: 'The row stays all zeros' },
        { label: 'Only capacity 0 changes' },
        { label: 'The scan is the same as reading the previous row' },
      ],
      explain: 'Right to left reads cells that still belong to the previous item.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'Weights 1 and 0, values 5 and 7, capacity 1. A search stops when the bag is full. What is lost?',
      choices: [
        { label: 'The weight-0 item. Both fit, so the answer is 12, not 7', correct: true },
        { label: 'Nothing. A full bag cannot take another item' },
        { label: 'The weight-1 item, because zero weight is taken first' },
        { label: 'Capacity 1, because a zero-weight item does not fit' },
      ],
      explain: 'Weight 0 still fits after the bag reaches capacity. Stopping there drops value 7.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt: 'Each item is considered once for every capacity. What is the cost of the 1D sweep?',
      choices: [
        { label: 'O(n * capacity) time and O(capacity) space', correct: true },
        { label: 'O(2^n) time and O(1) space' },
        { label: 'O(n) time and O(n * capacity) space' },
        { label: 'O(capacity) time and O(n) space' },
      ],
      explain: 'The sweep fills one row of length capacity for each of the n items.',
    },
  ],
};
