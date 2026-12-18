import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'The digits are "123" and the target is 6. Which expressions are kept?',
      choices: [
        { label: '"1+2+3" and "1*2*3". Both evaluate to 6', correct: true },
        { label: 'Only "1+2+3". Multiplication is not allowed between digits' },
        { label: '"12+3" and "1+23". Joining digits is the only way to change the value' },
        { label: '"1+2*3". That expression is 7, and it is kept anyway' },
      ],
      explain: '1+2+3 is 6, and 1*2*3 is 6. 1+2*3 is 7, so it is discarded.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt:
        'The path is "2+3", the value is 5, and the previous operand is 3. What does "*2" do?',
      choices: [
        {
          label: 'Set the value to 5 - 3 + 3*2, which is 8. The new previous operand is 6',
          correct: true,
        },
        { label: 'Set the value to 5*2, which is 10. The previous operand is ignored' },
        { label: 'Set the value to 5+2, which is 7. "*" is treated as "+"' },
        { label: 'Set the value to 2*3*2, which is 12. The plus is discarded' },
      ],
      explain:
        'Star binds to the previous operand only. Remove 3 from the running value, add 3*2, and remember 6.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'After the path is "2+3" and before the next operator, what is stored?',
      choices: [
        { label: 'The running value is 5. The previous operand is 3', correct: true },
        { label: 'The previous operand is 5. Multiplication binds to the whole sum' },
        { label: 'The previous operand stays 2 because "*" always rewrites the first one' },
        { label: 'Record "2+3" early by checking the target before consuming all digits' },
      ],
      explain:
        'Plus sets the previous operand to the value just added. Multiplication will undo that 3, not the whole 5.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'The digits are "105" and the target is 5. Which operand is illegal?',
      choices: [
        { label: '"1*05". The answers are "1*0+5" and "10-5"', correct: true },
        { label: 'Nothing. "1*05" is a valid way to make 5' },
        { label: 'A lone 0. "1*0+5" cannot be an answer' },
        { label: 'Using no operators. "105" is kept even though it misses 5' },
      ],
      explain: 'A lone 0 is an operand. Growing it into 05 is stopped. 1*0+5 is 5, and 10-5 is 5.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt:
        'Each placement consumes at least one digit, and the path is as long as the digit string. What is the cost?',
      choices: [
        { label: 'O(n * 4^n) time and O(n) space', correct: true },
        { label: 'O(n) time and O(1) space — one left-to-right pass is enough' },
        { label: 'O(n · 4^n) time and O(n²) space — store every partial value in a table' },
        { label: 'O(4^n) time and O(1) space — the path is not stored' },
      ],
      explain:
        'Between n digits there are a few operator choices, and the recursion depth follows the digit string.',
    },
  ],
};
