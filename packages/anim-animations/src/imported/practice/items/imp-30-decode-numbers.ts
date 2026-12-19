import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'The digits are "12". Which decodings are returned?',
      choices: [
        { label: '"ab" and "l". 1 then 2, and 12 as one key', correct: true },
        { label: 'Only "ab". A two-digit key is never tried' },
        { label: 'Only "l". Single digits are ignored once a pair fits' },
        { label: 'Nothing. 12 is past the alphabet' },
      ],
      explain: '1 is a and 2 is b. 12 is l. Both consume the whole string.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: '"12" has taken 1, and the path is "a". What completes the search?',
      choices: [
        { label: 'Take 2 to finish "ab". Separately, take 12 as "l"', correct: true },
        { label: 'Take 2 and stop. The pair branch is abandoned' },
        { label: 'Take 12 inside the "a" path, producing "al"' },
        { label: 'Reject 2. A digit used in a pair cannot be a single key' },
      ],
      explain:
        'From the remaining 2, the one-digit key finishes ab. The root also tries 12 on its own.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Just after taking 1 from "12", what is true?',
      choices: [
        { label: 'The path is "a" and the remaining digit is 2', correct: true },
        { label: '"ab" is finished. Taking 1 also consumes 2' },
        { label: '"l" is already recorded' },
        { label: 'The 1 was dropped. Only the last digit is decoded' },
      ],
      explain:
        'The one-digit branch writes a and leaves index 1. The two-digit branch is a separate call.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'The digits are "106". A branch also tries a key that starts with 0. What is missed?',
      choices: [
        {
          label: 'Only "jf" (10, 6); "0" and "06" are invalid keys, and "30" yields []',
          correct: true,
        },
        { label: 'Nothing. "af" is also valid from 1, then 0, then 6' },
        { label: '"j" and "f" are two separate decodings' },
        { label: '"30" is a letter when the digits are "30"' },
      ],
      explain: '10 is j and the leftover 6 is f. A key cannot start with 0, and 30 is past 26.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt:
        'Each call consumes one digit or two, and every finished decoding is stored. What is the cost?',
      choices: [
        { label: 'O(s * 2^s) time and O(s * 2^s) space', correct: true },
        { label: 'O(s) time and O(s) space — the digits are scanned once' },
        { label: 'O(s * 2^s) time and O(1) space — only the current path is stored' },
        { label: 'O(1) time and O(1) space — there are only 26 keys' },
      ],
      explain:
        'A position can branch to one digit or two. The stored decodings can grow with that branching.',
    },
  ],
};
