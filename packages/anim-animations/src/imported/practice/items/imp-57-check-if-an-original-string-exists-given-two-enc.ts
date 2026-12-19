import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'The strings are "l2t" and "leet". Can they encode the same original string?',
      choices: [
        { label: 'Yes. The 2 covers the "ee" in "leet"', correct: true },
        { label: 'No. A digit cannot stand for letters' },
        { label: 'No. The strings have different lengths' },
        { label: 'Yes, only if every character is identical' },
      ],
      explain:
        'The leading l matches. The 2 accounts for two letters, and those are the two e characters. Then t matches t.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: '"l2t" and "leet" start at (0, 0, 0). What happens first?',
      choices: [
        { label: 'Match l with l, then expand 2 and set diff to 2', correct: true },
        { label: 'Expand 2 before matching l' },
        { label: 'Fail because e is not 2' },
        { label: 'Read 2 as the letter two' },
      ],
      explain: 'At diff 0 the next letters must be equal. After that, the digit is a length.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'The strings are "a5b" and "c5b". Both decode to 7 characters. What is the answer?',
      choices: [
        { label: 'False. At diff 0 the letters a and c do not match', correct: true },
        { label: 'True. Equal lengths are enough' },
        { label: 'True. The shared 5 and the shared b decide it' },
        { label: 'False. A digit run cannot be length 5' },
      ],
      explain: 'When diff is 0, the next literal letters have to be the same character.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'The strings are "l123e" and "44". 123 is read as one length. What is missed?',
      choices: [
        {
          label: 'Split 1 + 2 + 3 plus "l" and "e" gives 8 letters, matching 4 + 4',
          correct: true,
        },
        { label: 'Nothing. A run is always one number, so the answer is false' },
        { label: '44 means forty-four hidden letters' },
        { label: 'The answer is true because both strings contain digits' },
      ],
      explain:
        'A digit run may end at any digit. l + 1 + 2 + 3 + e is 8 characters, and 4 + 4 is 8 hidden letters.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt:
        'Each state (i, j, diff) is stored once, and diff stays within a bounded range. What is the cost?',
      choices: [
        { label: 'O(m·n·2000) time and O(m·n·2000) space', correct: true },
        { label: 'Exponential time — every split is retried with no memo' },
        { label: 'O(m·n·2000) time and O(1) space — only the current indices are stored' },
        { label: 'O(m + n) time — one scan of each string' },
      ],
      explain: 'The memo key is the pair of positions plus the length difference.',
    },
  ],
};
