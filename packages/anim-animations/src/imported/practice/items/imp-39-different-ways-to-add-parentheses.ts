import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'The expression is "2-1-1". Which values can it take?',
      choices: [
        { label: '[0, 2]. (2-1)-1 is 0, and 2-(1-1) is 2', correct: true },
        { label: '[0]. The expression is read only from left to right' },
        { label: '[2]. The right side is always grouped first' },
        { label: '[1]. The two ones cancel before the 2 is used' },
      ],
      explain:
        'Each operator is a split. The first minus combines 2 with 0. The second minus combines 1 with 1.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: '"1-1" is 0 and "2-1" is 1. What are the two combines?',
      choices: [
        { label: '2-0 is 2, and 1-1 is 0', correct: true },
        { label: 'Only 2-0. The second split is discarded' },
        { label: 'Both splits produce 2, because the sides are added' },
        { label: 'Only 0. The 2 is combined with 1 and with 1 again' },
      ],
      explain:
        'The operator between the two finished sides is applied to every pair. Here each side has one value.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Before either split of "2-1-1" is combined, what are the pieces?',
      choices: [
        { label: 'One split is 2 and "1-1". The other is "2-1" and 1', correct: true },
        { label: 'Only 2 and "1-1". The second minus is not a split' },
        { label: 'Three numbers at once. Both minuses are applied together' },
        { label: '0 is already stored. The combine happens before the sides are known' },
      ],
      explain:
        'Every operator is tried as the root of the grouping. The two minuses give the two different pairs of pieces.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'The expression is "10+5*2", and each digit is read as its own number. What is missed?',
      choices: [
        { label: 'The values are [20, 30]. 10+(5*2) is 20, and (10+5)*2 is 30', correct: true },
        { label: 'Nothing. Only 30 is possible, because multiplication comes first' },
        { label: 'Only 20 is possible, because the plus is always outer' },
        { label: 'The digits 1 and 0 are separate numbers, so the values include 12 and 7' },
      ],
      explain:
        'A span with no operator is parsed as one integer. 10 stays 10, then the plus and the times are the two splits.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt:
        'Each split shortens the expression, and the number of groupings follows the Catalan counts. What is the cost?',
      choices: [
        { label: 'O(C_n) time and O(C_n) space', correct: true },
        { label: 'O(n) time and O(1) space — one left-to-right pass is enough' },
        { label: 'O(C_n) time and O(1) space — only the latest value is stored' },
        { label: 'O(n²) time and O(n) space — every pair of digits is tried once' },
      ],
      explain:
        'The groupings of an expression are the Catalan many ways to parenthesize it. Each finished side is kept.',
    },
  ],
};
