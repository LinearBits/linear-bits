import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 's is "babgbag" and t is "bag". How many distinct subsequences equal bag?',
      choices: [
        {
          label: '5. The five index choices of b, a, and g are different subsequences',
          correct: true,
        },
        { label: '1. One left-to-right spelling of bag is enough' },
        { label: '3. Only the three b letters in babgbag are counted' },
        { label: '7. Every letter of babgbag is its own subsequence' },
      ],
      explain:
        'Two subsequences differ when they use different indexes of s. bag can be picked from babgbag in 5 ways.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'The last g matches. The skip above is 1 and the diagonal is 4. What is the cell?',
      choices: [
        { label: '1 + 4 = 5', correct: true },
        { label: 'The skip only, so the cell stays 1' },
        { label: 'The diagonal only, so the cell stays 4' },
        { label: '1 times 4, so the cell is 4' },
      ],
      explain: 'A match may skip this letter or use it. Those two sets of ways are added.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Before any letter of "babgbag" is paired with "bag", what is the base of the table?',
      choices: [
        {
          label: 'The empty-target column is all 1s. The empty-source row is 0 after that',
          correct: true,
        },
        { label: 'Every base cell is 0. The empty target has no way' },
        { label: 'dp[0][3] is 1. The empty source already forms bag' },
        { label: 'The first column is blank and filled later with the letters' },
      ],
      explain:
        'Picking nothing forms the empty target once. No pick from an empty source can form b, a, or g.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'The last letters match, and only the cell above is copied. What is missed?',
      choices: [
        { label: 'The diagonal. "babgbag" / "bag" returns 1 instead of 5', correct: true },
        { label: 'Nothing. A matched letter must be ignored' },
        { label: 'The row should restart at 0, because a match clears earlier ways' },
        { label: '"babgbag" / "bag" would return 3, matching "rabbbit" / "rabbit"' },
      ],
      explain:
        'The skip keeps ways that do not use this letter. The diagonal keeps ways that use it. "rabbbit" / "rabbit" returns 3.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt:
        'Each cell is filled once from earlier cells, and the whole table is stored. What is the cost?',
      choices: [
        { label: 'O(m*n) time and O(m*n) space', correct: true },
        { label: 'O(m) time and O(1) space — s is scanned once' },
        { label: 'O(m*n) time and O(n) space — only the last row is stored' },
        { label: 'O(m+n) time and O(m+n) space — each string is walked once' },
      ],
      explain:
        'There is one cell per source prefix and target prefix, and each cell reads cells already filled.',
    },
  ],
};
