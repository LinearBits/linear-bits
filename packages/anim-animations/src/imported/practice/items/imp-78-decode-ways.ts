import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'The input is "226". How many ways does it decode?',
      choices: [
        { label: '3. The readings are 2,2,6 and 22,6 and 2,26', correct: true },
        { label: '2. A pair can be used only at the start' },
        { label: '1. The whole string is one code' },
        { label: '6. Every split of three digits is valid' },
      ],
      explain:
        'After "22" there are 2 ways. The last 6 adds those 2, and the pair 26 adds the 1 way of the first "2".',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: '"226" has just reached the last 6, and "22" has 2 ways. What is added?',
      choices: [
        {
          label: 'Add the 2 ways for "22" (with "6") and the 1 way for "2" (with "26")',
          correct: true,
        },
        { label: 'Only the 2 ways. 26 is past 9, so the pair is closed' },
        { label: 'Only the pair 26, so the total stays 1' },
        { label: 'The 2 ways multiplied by 6' },
      ],
      explain:
        'A non-zero digit always opens the single-digit door. 26 is inside 10–26, so the pair door opens too.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Just after "22" inside "226", what are the last two counts?',
      choices: [
        { label: 'The prefix "2" has 1 way, and the prefix "22" has 2 ways', correct: true },
        { label: '3 is already stored. The last digit is counted early' },
        { label: 'Both prefixes have count 1, because only the latest digit is stored' },
        { label: '"22" has count 0 because 22 is past 9' },
      ],
      explain:
        '2 alone is one way of the first digit. 22 is that way plus the pair 22 from the empty prefix.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'The input is "106", and any pair of at most 26 is accepted. What is missed?',
      choices: [
        {
          label: 'Only 10 then 6 works (answer 1); "06" is invalid and "100" returns 0',
          correct: true,
        },
        { label: 'Nothing. "06" is a second reading, so the answer is 2' },
        { label: 'A 0 anywhere makes the whole string invalid, so the answer is 0' },
        { label: 'The 0 can be skipped, so the answer is 3' },
      ],
      explain:
        '10 is a code and the following 6 stands alone. A pair that starts with 0 is not a code, and a lone 0 is not a letter.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt: 'Each prefix is counted once from the two previous counts. What is the cost?',
      choices: [
        { label: 'O(n) time and O(1) space', correct: true },
        { label: 'Exponential time and O(n) space — every split is tried' },
        { label: 'O(n) time and O(n²) space — a count is stored for every substring' },
        { label: 'O(1) time and O(1) space — only the last digit is read' },
      ],
      explain: 'Two running counts are enough. Each new digit reads them once.',
    },
  ],
};
