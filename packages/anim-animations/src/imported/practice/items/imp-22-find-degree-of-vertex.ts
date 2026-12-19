import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'Row 2 is [0, 1, 3, 4]. What is the degree of vertex 2?',
      choices: [
        { label: '4. The row length is the degree', correct: true },
        { label: '8. Every row that lists 2 is added as well' },
        { label: '3. The vertex itself is subtracted from the row' },
        { label: '6. Every row in the graph is counted' },
      ],
      explain: 'The edges touching 2 are stored as 0, 1, 3, and 4 in its own row.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt:
        'Three neighbors of vertex 2 have been counted, and the last entry is 4. What is the degree?',
      choices: [
        { label: '4. The 2 stored in row 0 is not added', correct: true },
        { label: '5. Add the 2 from row 0 as well' },
        { label: '3. The last neighbor is the vertex itself' },
        { label: 'The neighbors of 4. Open that row next' },
      ],
      explain: 'Entry 4 is the edge 2–4. After it, the row is finished, and the degree is 4.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'The entries of row 2 are being counted. What else has been opened?',
      choices: [
        { label: 'Nothing. The neighbors so far are a prefix of [0, 1, 3, 4]', correct: true },
        { label: 'Row 0. The edge 2–0 must be counted from both ends' },
        { label: 'A visited mark on 2. A degree count is a graph search' },
        { label: 'The answer 4. It is known before the row is read' },
      ],
      explain:
        'Each edge is stored in this row once. The matching entry in the neighbor row is the same edge.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'Row 3 is [1, 2, 4]. What is deg(3)?',
      choices: [
        { label: '3. Counting every row that mentions 3 returns 6', correct: true },
        { label: '6. Each edge is stored twice, so both copies count' },
        { label: '4. The vertex 3 is included in its own degree' },
        { label: '1. Only the first neighbor is an edge' },
      ],
      explain: 'The three neighbors are the three edges. The reverse entries are those same edges.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt: 'The queried row is read once and nothing else is stored. What is the cost?',
      choices: [
        { label: 'O(1) time and O(1) space', correct: true },
        { label: 'O(V+E) time and O(V) space — every row is searched' },
        { label: 'O(1) time and O(V) space — a visited mark is stored per vertex' },
        { label: 'O(degree) time and O(degree) space — copy all neighbors into a new list' },
      ],
      explain: 'The degree is the length of one row, and that length is already stored.',
    },
  ],
};
