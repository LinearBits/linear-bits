import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'The edges are 0→1, 1→2, 2→0, and 2→3. Does the graph have a cycle?',
      choices: [
        { label: 'Yes. The edge 2→0 hits 0 while 0 is still grey', correct: true },
        { label: 'No. A node can point back at an ancestor and stay acyclic' },
        { label: 'Yes, but only after 3 and 4 are finished' },
        { label: 'No. 2→0 is the same edge as 0→2 written twice' },
      ],
      explain:
        'The search enters 0, then 1, then 2. From 2, 0 is still on the stack, so 2→0 closes a cycle before 3 is opened.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'The stack is 0, 1, 2, and the next edge from 2 is 2→0. What is decided?',
      choices: [
        { label: 'Return true. 0 is grey, and 3 is not visited', correct: true },
        { label: 'Follow 2→3 first. Edges are tried from the highest neighbor' },
        { label: 'Color 0 black and keep searching. A grey hit is only a cross edge' },
        { label: 'Return false. The path 0→1→2 has no repeated node yet' },
      ],
      explain:
        '0 is still on the stack, so 2→0 is a back edge. The search reports the cycle immediately.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Just as the search arrives at 2 in 0→1→2→0, what is on the stack?',
      choices: [
        { label: '0, 1, 2. Node 0 is grey, not black', correct: true },
        { label: 'Only 2. Ancestors are popped before the child is entered' },
        { label: '0 is already black. Entering 1 finishes 0' },
        { label: '3 is grey. The extra edge 2→3 is taken before 2→0' },
      ],
      explain:
        'A node stays grey until every outgoing edge has been tried. 0 and 1 are still waiting when 2 is entered.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'The edges are 0→1, 0→2, 1→3, 2→3, and 3→4. Two paths reach 3. What is missed if that is called a cycle?',
      choices: [
        { label: 'The answer is false. When 2 looks at 3, 3 is already black', correct: true },
        { label: 'Nothing. Two edges into 3 close a cycle' },
        { label: '3 is grey twice, so the answer is true' },
        { label: 'A node with two parents is always a cycle' },
      ],
      explain:
        'The first path finishes 3 and colors it black. The later edge 2→3 reaches a finished node, so it does not close a cycle.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt: 'Each node is entered once and each edge is followed once. What is the cost?',
      choices: [
        { label: 'O(V+E) time and O(V) space', correct: true },
        { label: 'O(E²) time and O(V) space — the search restarts from every edge' },
        { label: 'O(V+E) time and O(1) space — only the current node is stored' },
        { label: 'O(V) time and O(V) space — edges are not examined' },
      ],
      explain:
        'The color of each node and the recursion stack are enough. Every edge is tried once.',
    },
  ],
};
