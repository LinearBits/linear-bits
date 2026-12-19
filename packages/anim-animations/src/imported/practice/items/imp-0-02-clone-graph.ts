import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt:
        'The adjacency lists are [1, 2], [0, 2, 3], [0, 1, 4], [1, 4], [2, 3]. What does the clone contain?',
      choices: [
        { label: 'All 5 nodes, with the copy of 0 stored before 0→1', correct: true },
        { label: 'The original nodes, because the neighbor lists can be shared' },
        { label: 'Two copies of node 0, one for each neighbor' },
        { label: 'Only node 0. The other nodes wait for a later search' },
      ],
      explain:
        'Every reachable node is copied once. The first visit to 0 stores that copy, then the walk enters 1.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'The clone starts at node 0. What happens before the edge 0→1 is followed?',
      choices: [
        {
          label: 'The copy of 0 is stored, even though its neighbor list is unfinished',
          correct: true,
        },
        { label: 'Nothing is stored yet. The copy of 0 is created on the way back' },
        { label: 'Nodes 1, 2, 3, and 4 are copied first' },
        { label: 'The search returns null because node 0 still has neighbors' },
      ],
      explain: 'The copy is stored on the first visit, before any neighbor is entered.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt:
        'Node 1 has an edge back to 0, and 0 is already being copied. What does that edge do?',
      choices: [
        { label: 'Reuse the stored copy of 0. It does not recurse', correct: true },
        { label: 'Copy 0 again' },
        { label: 'Drop the edge. A copied graph cannot contain a cycle' },
        { label: 'Return null' },
      ],
      explain:
        'The map answers "already copied" before the neighbor walk. That is what stops the cycle.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'The adjacency list is empty. The copy of each node is stored only after its neighbors finish. What goes wrong?',
      choices: [
        {
          label: 'Empty input returns null; storing clones after recursing loops on cycles',
          correct: true,
        },
        { label: 'Nothing. An empty list still returns a copy of node 0' },
        { label: 'The empty list returns the original node' },
        { label: 'A cycle is fine as long as each edge is copied twice' },
      ],
      explain:
        'No node 0 means there is nothing to copy. On a real graph, the copy has to exist before a neighbor points back.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt: 'Each node is copied once, and each edge is wired once. What is the cost?',
      choices: [
        { label: 'O(V+E) time and O(V) space', correct: true },
        { label: 'O(V+E) time and O(V+E) space — every edge is stored twice' },
        { label: 'Exponential time — every neighbor is retried from scratch' },
        { label: 'O(V) time and O(1) space — the original nodes are reused' },
      ],
      explain:
        'The map holds one copy per node. Walking the adjacency lists touches each edge a constant number of times.',
    },
  ],
};
