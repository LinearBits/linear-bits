import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'Charset "ab", k = 2. Which strings are recorded?',
      choices: [
        { label: 'aa, ab, ba, bb. Letters may repeat, and order matters', correct: true },
        { label: 'ab only. Repeats and the swapped order are skipped' },
        { label: 'a, b, ab. Shorter prefixes are answers too' },
        { label: 'aa, bb. Different letters cannot share a string' },
      ],
      explain: 'Each position tries a and then b. That is 2^2 = 4 strings.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'The path is "aa" and it has just been recorded. What is the next string?',
      choices: [
        { label: 'ab. Drop the last a, then append b', correct: true },
        { label: 'aa again. The path is not undone' },
        { label: 'ba. The first letter changes before the second' },
        { label: 'Nothing. The first branch is the whole answer' },
      ],
      explain: 'Backtracking removes the trailing a so the same position can try b.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Charset "abc", k = 2. How many strings are there?',
      choices: [
        { label: '9: aa, ab, ac, ba, bb, bc, ca, cb, cc', correct: true },
        { label: '6: the combinations, with ab and ba counted once' },
        { label: '3: one string per letter' },
        { label: '8: every non-empty subset' },
      ],
      explain: 'Each of the 2 positions has 3 choices. 3^2 = 9.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'A search refuses to reuse a letter on "ab", k = 2. What is lost?',
      choices: [
        { label: 'aa and bb. It also treats ab and ba as one pair', correct: true },
        { label: 'Nothing. Reuse is illegal for length k' },
        { label: 'Only ba. The first order is enough' },
        { label: 'The empty string. k = 2 still records prefixes' },
      ],
      explain: 'Every position may use any charset letter, including one already on the path.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt: 'There are s^k strings and each one is copied at length k. What is the cost?',
      choices: [
        { label: 'O(k * s^k) time and O(k * s^k) space', correct: true },
        { label: 'O(s * k) time and O(k) space' },
        { label: 'O(2^s) time and O(s) space' },
        { label: 'O(k) time and O(1) space — only the last string is kept' },
      ],
      explain: 'The tree has s^k leaves, and recording each leaf copies k characters.',
    },
  ],
};
