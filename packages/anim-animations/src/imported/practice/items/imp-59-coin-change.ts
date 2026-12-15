import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'The coins are {1, 3, 4} and the amount is 6. What is the fewest number of coins?',
      choices: [
        { label: '2. A 3-coin on dp[3] = 1 makes dp[6] = 2', correct: true },
        { label: '3. The largest coin, 4, is taken first' },
        { label: '6. Only the coin 1 is used' },
        { label: '-1. 6 is not a multiple of 4' },
      ],
      explain: 'dp[3] is 1. One more 3-coin makes 6, which is fewer than 4 then two 1-coins.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'dp[3] is 1 for coins {1, 3, 4}. How is amount 6 filled?',
      choices: [
        { label: 'A 3-coin on dp[3] sets dp[6] to 2', correct: true },
        { label: 'A 4-coin on dp[2] is kept, so the answer is 3' },
        { label: 'Six 1-coins, because 1 is listed first' },
        { label: 'Amount 6 is skipped. Only amounts equal to a coin are filled' },
      ],
      explain: 'A 1-coin on dp[5] and a 4-coin on dp[2] both cost 3. The 3-coin on dp[3] costs 2.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'The coins are {1, 2, 5} and the amount is 0. What is the answer?',
      choices: [
        { label: '0. dp[0] is 0, so no coin is needed', correct: true },
        { label: '-1. Nothing has been made yet' },
        { label: '1. The smallest coin is used once' },
        { label: '5. The largest coin is the default' },
      ],
      explain: 'Amount 0 is the base cell. It is not the -1 of an impossible amount.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'The only coin is 2 and the amount is 3. What is the answer?',
      choices: [
        { label: '-1. dp[1] stays unreachable, so a 2-coin cannot land on 3', correct: true },
        { label: '2. One coin of 2 and one leftover 1' },
        { label: '0. An odd amount needs no coins' },
        { label: '1. Round 3 up to the next coin' },
      ],
      explain: 'dp[2] is 1, but 3 - 2 = 1 was never filled. No coin reaches 3 from a filled cell.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt: 'Every amount is filled once, and every coin is tried there. What is the cost?',
      choices: [
        { label: 'O(amount * len(coins)) time and O(amount) space', correct: true },
        { label: 'Exponential time — every combination is retried' },
        { label: 'O(amount · |coins|) time and O(amount · |coins|) space — store 2D table' },
        { label: 'O(len(coins)) time and O(1) space — only the largest coin is kept' },
      ],
      explain: 'The table has one cell per amount. Each cell looks at every coin.',
    },
  ],
};
