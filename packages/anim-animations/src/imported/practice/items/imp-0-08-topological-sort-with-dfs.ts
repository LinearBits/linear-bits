import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt:
        'Edges 0→2, 0→3, 1→3, 2→4, 3→4, 3→5. Node 2 points at unvisited 4. What is pushed first?',
      choices: [
        { label: '2 — a node is pushed when it is entered' },
        { label: '0 — the outer loop pushes the start first' },
        { label: '4 — 4 has no outgoing edge, so it finishes immediately', correct: true },
        { label: '3 — the higher node number finishes first' },
      ],
      explain: 'The walk goes 0 into 2 into 4. Node 4 is black and pushed before 2 returns.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt:
        'That same graph finishes as stack [4, 2, 5, 3, 0, 1]. What is the topological order?',
      choices: [
        { label: '[4, 2, 5, 3, 0, 1] — the finish stack is already the answer' },
        { label: '[1, 0, 3, 5, 2, 4] — reverse the finish stack', correct: true },
        { label: '[0, 2, 4, 3, 5, 1] — the enter order' },
        { label: '[0, 1, 2, 3, 4, 5] — node numbers sorted' },
      ],
      explain:
        'A node is pushed after the nodes it points at, so the stack is reverse topological order.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt:
        'Edges 0→1, 0→3, 3→1, 1→2, and node 4 has no edges. Why is pre-order [0, 1, 2, 3, 4] wrong?',
      choices: [
        { label: '1 comes before 3, so the edge 3→1 is broken.', correct: true },
        { label: '0 comes first, and a source is never first.' },
        { label: 'Node 4 is included, and an edgeless node must be dropped.' },
        { label: '2 comes before 1, and a sink must be last.' },
      ],
      explain: '0 reaches 1 directly and again through 3. Node 1 has to wait until 3 finishes.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'On that shortcut graph, where does edgeless node 4 come from?',
      choices: [
        { label: 'It is dropped. A node with no edges is not in the graph.' },
        {
          label: 'The outer loop starts a DFS there after 0, 1, 2, and 3 are black.',
          correct: true,
        },
        { label: 'Node 0 reaches it through the shortcut.' },
        { label: 'It is pushed when the walk first enters 0.' },
      ],
      explain:
        'The reference order is [4, 0, 3, 1, 2]. Node 4 is last on the finish stack, so it leads after the reverse.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt: 'How much work does one DFS of the DAG take, and how much extra memory?',
      choices: [
        { label: 'O(V^2) time and O(V^2) space — every pair is checked' },
        { label: 'O(V+E) time and O(V) space — each node and edge once', correct: true },
        { label: 'O(V+E) time and O(1) space — the stack is not stored' },
        { label: 'O(E log V) time and O(V) space — indegrees are sorted' },
      ],
      explain:
        'Each node is pushed once and each edge is followed once. The finish stack holds V nodes.',
    },
  ],
};
