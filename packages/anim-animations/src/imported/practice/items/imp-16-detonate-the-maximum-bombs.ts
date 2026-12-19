import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt:
        'Four bombs of radius 5 sit on the diagonal, and one bomb of radius 1 sits far away. How many can one start detonate?',
      choices: [
        { label: '4. Bomb 0 reaches 1, then 2, then 3. Bomb 4 stays intact', correct: true },
        { label: '5. Every bomb is inside the first blast' },
        { label: '2. A bomb reaches only its nearest neighbor' },
        { label: '1. Equal radii never reach each other' },
      ],
      explain:
        'A step of 3 and 3 is 18 in the square, and 25 covers it. The next step of 6 and 6 is 72, so the chain passes through the middle bombs. Bomb 4 is far outside.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt:
        'Bomb 0 can reach bomb 1, and the later bombs continue the diagonal. What is the chain?',
      choices: [
        {
          label: '0, then 1, then 2, then 3. The size is 4, and bomb 4 stays intact',
          correct: true,
        },
        { label: 'Stop after bomb 1. A reached bomb does not detonate its own neighbors' },
        { label: 'Also detonate bomb 4 from bomb 3' },
        { label: 'Start at bomb 4. The smallest radius is tried first' },
      ],
      explain:
        'The search follows the one neighbor that is inside the radius, and that neighbor does the same. Bomb 4 is never entered.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Before any chain starts, which pairs does radius 5 cover?',
      choices: [
        {
          label: 'Squared distance 18 <= 25 reaches the diagonal neighbors, but not bomb 4',
          correct: true,
        },
        { label: 'Bomb 0 covers bomb 2 directly. 72 is within 25' },
        { label: 'Bomb 4 covers bomb 0. A radius of 1 reaches across the board' },
        { label: 'No edges exist because squared distance is not compared with r²' },
      ],
      explain:
        '3 squared plus 3 squared is 18, and 5 squared is 25. 6 squared plus 6 squared is 72, which 25 does not cover.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'Bombs at (0,0) and (10,0) have radius 6, and the bomb at (5,0) has radius 1. The edges are treated as mutual. What is missed?',
      choices: [
        {
          label: 'The answer is 2: each outer bomb reaches the center, which reaches none',
          correct: true,
        },
        { label: 'Nothing changes: the answer is 3 because detonation edges are symmetric' },
        { label: 'The answer is 1. A radius of 6 cannot cover a gap of 5' },
        { label: 'The answer is 3. The two outer bombs reach each other' },
      ],
      explain:
        '25 is within 36, so each outer bomb reaches the middle. The middle radius squared is 1, so it reaches neither, and 100 is beyond 36, so the outer bombs miss each other.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt:
        'Every pair is checked for an edge, and every bomb is used as a start. What is the cost?',
      choices: [
        { label: 'O(n³) time and O(n²) space', correct: true },
        { label: 'O(n) time and O(n) space — only one start is searched' },
        { label: 'O(n³) time and O(1) space — only a counter is stored' },
        { label: 'O(n²) time and O(n) space — the chains are not searched' },
      ],
      explain: 'The directed edges can be dense. Searching from every bomb walks those edges.',
    },
  ],
};
