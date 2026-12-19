import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt:
        'Seven books, (1,1), (2,3), (2,3), (1,1), (1,1), (1,1), (1,2), go on shelves of width 4. What is the minimum height?',
      choices: [
        { label: '6. The last shelf is books 4 through 7', correct: true },
        { label: '12. Each book gets its own shelf' },
        { label: '7. The last book sits alone on a shelf of height 2' },
        { label: '4. The whole row fits on the shelf that holds the first three books' },
      ],
      explain:
        'The first three books cost 4. Books 4 through 7 use the whole width and add a height of 2.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'Books 4 through 7 fit in width 4 and their tallest book is 2. What is dp[7]?',
      choices: [
        { label: '6. Add that 2 to dp[3], which is 4', correct: true },
        { label: '7. Add 2 to dp[6], leaving the last book alone' },
        { label: '8. The last shelf contributes its thickness, 4, on top of 4' },
        { label: '2. The earlier books are discarded once a full shelf is found' },
      ],
      explain:
        'The last shelf starts at book 4. Everything before it costs 4, and this shelf is only as tall as the book of height 2.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Before the last book is placed, what is already known about the width-4 row?',
      choices: [
        { label: 'dp[3] is 4 and dp[6] is 5. dp[0] is 0', correct: true },
        { label: 'dp[7] is already 6. The last shelf is chosen first' },
        { label: 'dp[3] is 7. Each of the first three books has its own shelf' },
        { label: 'dp[0] is the first book height. An empty prefix still takes a shelf' },
      ],
      explain:
        'Books 2 and 3 share a shelf of height 3 on top of the first book. Six books can be done in height 5.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'The books are (1,3), (2,4), and (3,2), and the width is 4. Which shelf split is illegal?',
      choices: [
        {
          label: '6: the last two books exceed width together, and 1 per shelf costs 9',
          correct: true,
        },
        { label: 'The answer is 9. Each book needs its own shelf' },
        { label: 'The answer is 4. All three books share one shelf' },
        { label: '8: place the last two books together even though their width is 5 > 4' },
      ],
      explain:
        'Thickness 2 + 3 is 5, past the width. The first two share a shelf of height 4, and the last book adds 2.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt:
        'Each prefix tries the suffixes that still fit, and one height is stored per prefix. What is the cost?',
      choices: [
        { label: 'O(n²) time and O(n) space', correct: true },
        { label: 'O(n) time and O(1) space — the books are walked once' },
        { label: 'O(n²) time and O(n²) space — a height is stored for every pair of books' },
        { label: 'O(n · width) time and O(n) space — every leftover width is stored' },
      ],
      explain:
        'A prefix can start its last shelf at any earlier book, and the stored answers are one per prefix.',
    },
  ],
};
