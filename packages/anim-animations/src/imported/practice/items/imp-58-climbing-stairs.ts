import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'n is 5 and you are filling step 3. dp[2] is 2 and dp[1] is 1. What is dp[3]?',
      choices: [
        { label: '2. Step 3 copies the step just below' },
        { label: '3. Add the ways from one below and two below', correct: true },
        { label: '2. Multiply the two earlier counts' },
        { label: '6. Three steps means three times dp[2]' },
      ],
      explain: 'Step 3 is reached from step 2 or step 1, so 2 + 1 = 3.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'dp[4] is 5 and dp[3] is 3. What is the answer for 5 steps?',
      choices: [
        { label: '5. The last filled cell is the answer' },
        { label: '8. dp[5] is 5 + 3', correct: true },
        { label: '15. Multiply the last two counts' },
        { label: '2. Only the 1-step and the 2-step count' },
      ],
      explain: 'The top is one step from 4 or two steps from 3. 5 + 3 = 8.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'n is 1. What must you check before any sum?',
      choices: [
        { label: 'Add dp[0] and a missing cell below it' },
        { label: 'Return 1. One step has a single 1-step way up', correct: true },
        { label: 'Return 0. You have not moved yet' },
        { label: 'Return 2. One step or two steps both reach it' },
      ],
      explain: 'A single stair never takes the sum. There is one way up.',
    },
    {
      id: 'medium-edge',
      difficulty: 'Medium',
      prompt: 'After dp[3] = 3, which earlier counts do you still need?',
      choices: [
        { label: 'The whole table. Every earlier step can still be a jump' },
        { label: 'Only dp[3] and dp[2]. The next step adds those two', correct: true },
        { label: 'Only dp[0]. Every count grows from the ground' },
        { label: 'None. The answer is n' },
      ],
      explain: 'The next count is the sum of the last two. Older cells are finished.',
    },
  ],
};
