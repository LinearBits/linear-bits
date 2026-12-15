import { describe, expect, it } from 'vitest';
import { quizFromApi } from './quizFromApi';

describe('quizFromApi', () => {
  it('maps difficulty for conceptual questions', () => {
    const quiz = quizFromApi([
      {
        id: 'easy-pattern',
        prompt: 'Which approach fits?',
        difficulty: 'Easy',
        explain: 'Hash map',
        choices: [
          { label: 'Hash map — fits this problem', isCorrect: true },
          { label: 'Binary search — different approach', isCorrect: false },
        ],
      },
    ]);
    expect(quiz).toHaveLength(1);
    expect(quiz[0]).toMatchObject({
      id: 'easy-pattern',
      difficulty: 'Easy',
      choices: [
        { label: 'Hash map — fits this problem', correct: true },
        { label: 'Binary search — different approach' },
      ],
    });
    expect(quiz[0]?.promptCode).toBeUndefined();
  });

  it('maps promptCode, language, and choice code when present', () => {
    const quiz = quizFromApi([
      {
        id: 'q1',
        prompt: 'What does this do?',
        promptCode: 'left++',
        language: 'go',
        explain: 'Advances left',
        choices: [
          { label: 'Advance left — need larger sum', isCorrect: true, code: 'left++' },
          { label: 'Retreat right — sum too big', isCorrect: false, code: 'right--' },
        ],
      },
    ]);
    expect(quiz).toHaveLength(1);
    expect(quiz[0]).toMatchObject({
      id: 'q1',
      promptCode: 'left++',
      language: 'go',
      choices: [
        { label: 'Advance left — need larger sum', correct: true, code: 'left++' },
        { label: 'Retreat right — sum too big', code: 'right--' },
      ],
    });
  });

  it('drops archived questions and sparse quizzes', () => {
    expect(
      quizFromApi([
        {
          id: 'a',
          prompt: 'x',
          archived: true,
          choices: [
            { label: 'A', isCorrect: true },
            { label: 'B', isCorrect: false },
          ],
        },
        { id: 'b', prompt: 'y', choices: [{ label: 'Only one', isCorrect: true }] },
      ]),
    ).toEqual([]);
  });
});
