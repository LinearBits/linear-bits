import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'The coins are {1, 2, 5} and the amount is 5. How many combinations are there?',
      choices: [
        { label: '4. dp[3][5] = 4', correct: true },
        { label: '9. Each order of the same coins is its own way' },
        { label: '1. Only the coin 5 is used' },
        { label: '0. 5 is not a multiple of every coin' },
      ],
      explain: 'The four combinations are 5, 2+2+1, 2+1+1+1, and five 1s. Order is ignored.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'dp[2][5] is 3 for coins {1, 2, 5}. How does the 5-coin row finish amount 5?',
      choices: [
        { label: 'Add the skip count 3 to dp[3][0] = 1, so the cell becomes 4', correct: true },
        { label: 'Replace 3 with 1, because a 5-coin is available' },
        { label: 'Add the number of coins, so the cell becomes 6' },
        { label: 'Skip the 5. A coin equal to the amount does not count' },
      ],
      explain:
        'Skipping the 5 keeps the 3 ways from coins 1 and 2. Using one 5 on amount 0 adds the fourth way.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'The coins are {1, 2, 5} and the amount is 0. What is the answer?',
      choices: [
        { label: '1. The empty choice is one way to make 0', correct: true },
        { label: '0. No coins have been chosen' },
        { label: '3. One way per coin' },
        { label: '5. One way per unit of amount' },
      ],
      explain: 'Every row stores 1 in the amount-0 column. Later cells add onto that 1.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'Coins {1, 2, 5} make amount 5, and 1 then 2 is counted apart from 2 then 1. What is missed?',
      choices: [
        { label: 'The combination count is 4. Splitting orders returns 9', correct: true },
        { label: 'Nothing. Every order is a different combination' },
        { label: 'Only one sorted sequence survives, so the answer is 1' },
        { label: 'Repeated coins are not allowed, so the answer is 0' },
      ],
      explain:
        'Coins stay in the outer loop, so each combination is written once. Amount-first loops count orders.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt:
        'Each coin is applied across the amount once, and only one amount row must be kept. What is the cost?',
      choices: [
        { label: 'O(amount * len(coins)) time and O(amount) space', correct: true },
        { label: 'Exponential time — every order is retried' },
        { label: 'O(amount · |coins|) time and O(amount · |coins|) space — store all ways' },
        { label: 'O(len(coins)) time and O(1) space — only the largest coin is counted' },
      ],
      explain:
        'Each cell is the skip count plus, when the coin fits, the count for the leftover amount.',
    },
  ],
};
