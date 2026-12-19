import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt:
        'Turning "horse" into "ros", the cell is o against o. dp[1][1] is 1. What is dp[2][2]?',
      choices: [
        { label: '2. A matching letter still costs one replace' },
        { label: '1. Copy the diagonal. Matching letters are free', correct: true },
        { label: '0. A match resets the distance' },
        { label: '3. Add the up, left, and diagonal cells' },
      ],
      explain: 'o matches o, so the cell copies dp[1][1]. No edit is added.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'The next letters are o and s. Up is 3, left is 1, diagonal is 2. What is the cell?',
      choices: [
        { label: '1. Take the cheapest neighbor and stop' },
        { label: '2. Add 1 to the cheapest of up, left, and diagonal', correct: true },
        { label: '6. Add all three neighbors' },
        { label: '3. A mismatch always costs the up cell' },
      ],
      explain: 'o is not s, so the cell is 1 + min(3, 1, 2) = 2. The left cell is the insert.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'The source is empty and the target is "abc". What is the answer?',
      choices: [
        { label: '0. An empty source needs no edits' },
        { label: '3. Insert a, b, and c. That is dp[0][3]', correct: true },
        { label: '1. One insert covers the whole word' },
        { label: 'Look inside the grid. The top row is only a border' },
      ],
      explain: 'An empty word becomes "abc" by three inserts. No inner cell is filled.',
    },
    {
      id: 'medium-edge',
      difficulty: 'Medium',
      prompt: 'On a mismatch, which neighbor can you read?',
      choices: [
        { label: 'The cell to the right. It is the next insert' },
        { label: 'Only up, left, and diagonal. Those three are already filled', correct: true },
        { label: 'The cell below. Delete reads downward' },
        { label: 'Any filled border, then skip the neighbors' },
      ],
      explain: 'The row is filled left to right, so only up, left, and the diagonal exist yet.',
    },
  ],
};
