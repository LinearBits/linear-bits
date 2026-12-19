import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'Start at node 1 on the 6-node graph. Node 6 is isolated. What is returned?',
      choices: [
        { label: '[6, 6, 12, 18, -1]. Nodes 2 and 3 are one edge away', correct: true },
        { label: '[0, 6, 6, 12, 18, -1]. The start is kept' },
        { label: '[1, 1, 2, 3, -1]. Distances count hops' },
        { label: '[6, 6, 6, 6, 6]. The isolated node is reached' },
      ],
      explain:
        'Each edge counts 6. Nodes 2 and 3 are 6, node 4 is 12, node 5 is 18, and node 6 stays -1. The start is omitted.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'Node 1 is dequeued and its distance is 0. What is written next?',
      choices: [
        { label: 'dist[2] = 6 and dist[3] = 6, then enqueue 2 and 3', correct: true },
        { label: 'Both distances become 1' },
        { label: 'Node 6 is enqueued because it has no edges' },
        { label: 'The answer is written before node 4 is visited' },
      ],
      explain: 'Nodes 2 and 3 are the only neighbors of node 1. Each edge adds 6.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt:
        'Node 2 discovers node 4 and sets dist[4] = 12. Node 3 also has an edge to node 4. What happens?',
      choices: [
        { label: 'Node 4 stays 12 and is not enqueued again', correct: true },
        { label: 'Node 4 is set to 6 because node 3 is closer to the start' },
        { label: 'Node 4 is pushed a second time' },
        { label: 'Node 4 is reset to -1' },
      ],
      explain:
        'The distance is written on discovery. The later edge sees a distance that is no longer -1.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'The start is node 3. Distances are [6, 12, 0, 6, 12, -1]. What is returned?',
      choices: [
        { label: '[6, 12, 6, 12, -1]. Node 3 is omitted', correct: true },
        { label: '[12, 0, 6, 12, -1]. The first slot is dropped' },
        { label: '[6, 12, 0, 6, 12]. The isolated node is dropped' },
        { label: '[-1, -1, -1, -1, -1]. Edges are followed only from the lower end' },
      ],
      explain:
        'The omitted slot is the start, wherever it sits. From node 3, nodes 1 and 4 are one edge away.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt: 'Each node is enqueued once and each edge is scanned once. What is the cost?',
      choices: [
        { label: 'O(V+E) time and O(V+E) space', correct: true },
        { label: 'O(V^2) time — the search restarts from every node' },
        { label: 'O(V+E) time and O(1) space — the queue is not stored' },
        { label: 'O(E) time and O(1) space — unreachable nodes are skipped' },
      ],
      explain: 'The queue and the distance array are linear in the graph.',
    },
  ],
};
