import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: '0 unlocks 1 and 2, both unlock 3, and 3 unlocks 4. What order is returned?',
      choices: [
        { label: '[0, 1, 2, 3, 4]. Only 0 starts with no prerequisites', correct: true },
        { label: '[4, 3, 2, 1, 0]. The last course is taken first' },
        { label: 'null. Two courses pointing at 3 are a cycle' },
        { label: '[1, 2, 0, 3, 4]. A course can be taken before the one that unlocks it' },
      ],
      explain: 'The unmet counts are 0, 1, 1, 2, 1. Only course 0 can start.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'The order is [0, 1], and 2 is ready. What is taken next?',
      choices: [
        {
          label: '2, which frees 3, then 3, which frees 4. The order is [0, 1, 2, 3, 4]',
          correct: true,
        },
        { label: '4. Course 3 can be skipped once 2 is taken' },
        { label: '3, before 2, because 3 was already waiting' },
        { label: 'Nothing. The order stops at [0, 1, 2]' },
      ],
      explain: 'Taking 2 drops 3 to 0. Taking 3 drops 4 to 0. Every course is then in the order.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Just after taking 0 and then 1, what is true of course 3?',
      choices: [
        { label: 'The order is [0, 1], and 3 still needs one more prerequisite', correct: true },
        { label: '3 is free. One of its prerequisites is enough' },
        { label: 'The schedule is finished. 0 and 1 cover every course' },
        { label: '2 has already been taken with 1' },
      ],
      explain:
        '3 starts with two unmet prerequisites. Taking 1 lowers that to one. 2 is still in the queue.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'Edges are 0→1, 1→2, 2→0, and 3→4. The queue starts at 3. What is missed if an order is still returned?',
      choices: [
        {
          label: 'Return null: only [3, 4] finish while 0, 1, and 2 remain in a cycle',
          correct: true,
        },
        { label: 'Nothing. [3, 4, 0, 1, 2] breaks the cycle by starting at 0' },
        { label: 'Nothing. [0, 1, 2, 3, 4] is valid even with a cycle' },
        { label: '[3, 4] is enough. A partial order counts' },
      ],
      explain: 'The queue starts at 3, then 4, and then empties. Three courses were never freed.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt:
        'Each course is enqueued at most once, and each edge is followed once. What is the cost?',
      choices: [
        { label: 'O(V+E) time and O(V+E) space', correct: true },
        { label: 'O(V·E) time and O(V) space — every edge is retried from scratch' },
        { label: 'O(V+E) time and O(1) space — only the current course is stored' },
        { label: 'O(V) time and O(V) space — edges are not stored' },
      ],
      explain:
        'The queue and the adjacency lists hold the graph. A course whose count hits 0 is enqueued once.',
    },
  ],
};
