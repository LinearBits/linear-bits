import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'Nodes 0, 1, and 2 form a triangle, then 2-3-4. Which edges are critical?',
      choices: [
        { label: '3-4 and 2-3. The triangle edges stay', correct: true },
        { label: 'Every edge. Removing any edge disconnects a node' },
        { label: '0-1. It is the first edge followed' },
        { label: 'None. The network starts connected' },
      ],
      explain:
        '4 can reach back only as far as 3, and 3 can reach back only as far as itself. The triangle has a back edge to 0.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: '4 has just been entered from 3. Which edges are marked on the way back?',
      choices: [
        { label: 'Edge 3-4 (low 4 > disc 3), then edge 2-3 (low 3 > disc 2)', correct: true },
        { label: '0-2. The walk returns to the triangle next' },
        { label: 'Only 3-4. A node with one neighbor ends the search' },
        { label: 'Nothing. 4 was discovered after 3, so the edge is a back edge' },
      ],
      explain:
        '4 has no earlier neighbor, so its earliest time stays 4. 3 never sees a time earlier than 3.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Just after 2 reaches back to 0, what is the earliest time at 2?',
      choices: [
        { label: '0. The edges 0-1, 1-2, and 0-2 are not critical', correct: true },
        { label: '2. A back edge does not count' },
        { label: '1. Edge 1-2 was already marked critical' },
        { label: 'The search is finished. The triangle has no tail' },
      ],
      explain:
        '2 sees 0, which was discovered at time 0, so its earliest time drops to 0. That bypasses the triangle edges.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'The earliest time at 1 equals the discovery time of 0. A comparison uses >=. What is missed?',
      choices: [
        {
          label: '0-1 is not a bridge (low == disc); only 3-4 and 2-3 are critical edges',
          correct: true,
        },
        { label: 'Nothing. Equal times mean 0-1 is critical' },
        { label: 'Nothing. Every edge whose child was discovered later is critical' },
        { label: '2-3 should be dropped because an equal time cancels every bridge' },
      ],
      explain:
        'A back edge that lands on the parent makes the times equal. Removing 0-1 still leaves the path through 2.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt: 'Each node and each edge is visited once. What is the cost?',
      choices: [
        { label: 'O(V+E) time and O(V+E) space', correct: true },
        { label: 'O(V·(V+E)) time and O(V) space — the search restarts from every node' },
        { label: 'O(V+E) time and O(1) space — only the current node is stored' },
        { label: 'O(E) time and O(1) space — discovery times are not stored' },
      ],
      explain:
        'Discovery times and the adjacency lists are stored. Each edge is examined a constant number of times.',
    },
  ],
};
