import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'The grid is [[1,1,0,0],[1,0,0,1],[0,0,1,1],[0,0,0,0]]. How many islands are there?',
      choices: [
        { label: '1. Every land cell touches another by a diagonal' },
        { label: '2. (0,0) starts one island, and (1,3) starts the other', correct: true },
        { label: '3. (2,2) is separate from (1,3)' },
        { label: '4. Each land cell is its own island' },
      ],
      explain: '(0,0) connects to (0,1) and (1,0). (1,3) connects down to (2,3) and left to (2,2).',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: '(0,0) is unvisited land. What starts there?',
      choices: [
        { label: 'Nothing. The first row is scanned only for water' },
        { label: 'Island 1, then stamp every 4-connected land cell', correct: true },
        { label: 'A count for (0,0) and another for (0,1)' },
        { label: 'A diagonal island that also takes (1,1)' },
      ],
      explain:
        'An unvisited 1 starts one island. Its 4-connected land is stamped so it is not counted again.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt:
        'The grid is [[1,1,1],[0,1,0],[1,0,1]]. (0,0) has already been flooded. What does (2,0) do?',
      choices: [
        { label: 'Nothing. It belongs to the island that started at (0,0)' },
        { label: 'Start island 2. The cell above it is water', correct: true },
        { label: 'Join (2,2) across the diagonal' },
        { label: 'Stop the scan. A water cell ends the count' },
      ],
      explain: 'Water at (1,0) separates (2,0) from the first island. (2,2) is a third island.',
    },
    {
      id: 'medium-edge',
      difficulty: 'Medium',
      prompt:
        'The grid is [[1,0,1],[1,0,1],[1,1,1]]. The flood starts at (0,0). How many islands are counted?',
      choices: [
        { label: '2. The right arm never meets the left arm' },
        { label: '1. The bottom row joins the right arm back to the start', correct: true },
        { label: '3. Each column of land is its own island' },
        { label: '0. A cup shape is water' },
      ],
      explain:
        'The flood goes down the left arm, along the bottom, and up to (0,2). That cell is already stamped.',
    },
  ],
};
