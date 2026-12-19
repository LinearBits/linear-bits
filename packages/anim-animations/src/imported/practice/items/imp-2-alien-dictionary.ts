import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: "The words are wrt, wrf, er, ett, rftt. What order does Kahn's walk return?",
      choices: [
        { label: '"wertf". w before e before r before t before f', correct: true },
        { label: '"wrtfe". Letters in the order they are first seen' },
        { label: '"ftrwe". The finish stack is reversed' },
        { label: '"". The words contain a cycle' },
      ],
      explain: 'The edges are t→f, w→e, r→t, and e→r. Only w starts with in-degree 0.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'wrt and wrf first differ at the third letter. Which edge is that?',
      choices: [
        { label: "t → f. The earlier word's letter comes first", correct: true },
        { label: 'f → t. The later word comes first' },
        { label: 'w → r. The shared prefix is an edge' },
        { label: 'No edge. The words share a prefix' },
      ],
      explain: 'Only the first difference counts. t is in the earlier word, so t comes before f.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: "w is placed and e's in-degree falls to 0. What is next?",
      choices: [
        { label: 'Enqueue e. Every predecessor of e is already placed', correct: true },
        { label: 'Enqueue f. It is the last letter seen' },
        { label: 'Enqueue r and t together' },
        { label: 'Stop. One source is enough' },
      ],
      explain: "w→e was e's only incoming edge. A letter is ready when its in-degree hits 0.",
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'The words are abc, then ab. What is the answer?',
      choices: [
        { label: '"". A longer word is listed ahead of its own prefix', correct: true },
        { label: '"abc". The longer word comes first' },
        { label: '"cba". Reverse the first word' },
        { label: '"ab". Drop the extra letter' },
      ],
      explain:
        'ab is a proper prefix of abc and is listed after it. No letter order sorts that pair.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt:
        'Every character is compared once and the alphabet has a fixed set of letters. What is the cost?',
      choices: [
        { label: 'O(C) time and O(1) space', correct: true },
        { label: 'O(C^2) time — every pair of words is compared' },
        { label: 'O(1) time — the first word is the alphabet' },
        { label: 'O(C) time and O(C) space — one node per character occurrence' },
      ],
      explain:
        'The scan reads each character a constant number of times. The graph is bounded by the alphabet.',
    },
  ],
};
