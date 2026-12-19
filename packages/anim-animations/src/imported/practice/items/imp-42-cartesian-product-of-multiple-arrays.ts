import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'The lists are [[1, 2], [3, 4], [5]]. Which tuples are returned?',
      choices: [
        { label: '(1, 3, 5), (1, 4, 5), (2, 3, 5), and (2, 4, 5)', correct: true },
        { label: 'Only (1, 3, 5)' },
        { label: '(1, 2), (3, 4), and (5)' },
        { label: '8 tuples, because the last list is repeated' },
      ],
      explain: 'Two choices, two choices, then one choice: 2 × 2 × 1 = 4 paths, and none repeat.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: '(1, 3, 5) was just recorded from [[1, 2], [3, 4], [5]]. What is the next tuple?',
      choices: [
        { label: '(1, 4, 5). Drop 5, then drop 3, and pick 4', correct: true },
        { label: '(2, 3, 5). The search starts over' },
        { label: '(1, 3, 4). 3 stays and 4 is appended' },
        { label: 'Nothing. One tuple from the first list is enough' },
      ],
      explain: 'Backtracking drops the last pick so the next element of that list can be tried.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt:
        'The lists are [[1, 1], [2], [3, 4]]. The two 1s build (1, 2, 3) twice. How many tuples are kept?',
      choices: [
        { label: '2. The key set keeps (1, 2, 3) and (1, 2, 4) once each', correct: true },
        { label: '4. Both copies of each row are returned' },
        { label: '1. A repeated element collapses every tuple' },
        { label: '3. One tuple per list' },
      ],
      explain: 'The two 1s walk the same rows twice. The key set records each distinct row once.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'The lists are [["a,b", "a"], ["c", "b,c"]]. A key joins elements with commas. How many tuples survive?',
      choices: [
        {
          label: '3 if joined with commas: ["a,b","c"] and ["a","b,c"] collide vs 4 tuples',
          correct: true,
        },
        { label: '4. A comma join keeps element boundaries' },
        { label: '2. "a,b" splits into two elements' },
        { label: '1. Every row joins to the same key' },
      ],
      explain:
        'The key must length-prefix each element. "3:a,b;1:c;" and "1:a;3:b,c;" are different tuples.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt: 'There are m lists of up to n elements, and every tuple is stored. What is the cost?',
      choices: [
        { label: 'O(m · n^m) time and O(m · n^m) space', correct: true },
        { label: 'O(m) time — one pass over the lists' },
        { label: 'O(m · n^m) time and O(m) space — only the current path is stored' },
        { label: 'O(n^2) time — each pair of lists is crossed once' },
      ],
      explain: 'Each list multiplies the number of paths. The result stores every distinct tuple.',
    },
  ],
};
