import { describe, expect, it } from 'vitest';
import { checkpointFromApi } from './fromApi';

describe('checkpointFromApi', () => {
  it('maps published questions, explanations, correctness, and author order', () => {
    const checkpoint = checkpointFromApi({
      id: 'graphs-checkpoint',
      courseId: 'graphs',
      title: 'Graphs checkpoint',
      passPct: 100,
      contentVersion: 'v2',
      questions: [
        {
          id: 'later',
          prompt: 'Later?',
          sortOrder: 2,
          choices: [
            { id: 'later-wrong', label: 'Wrong', sortOrder: 2 },
            { id: 'later-right', label: 'Right', isCorrect: true, sortOrder: 1 },
          ],
        },
        {
          id: 'first',
          prompt: 'First?',
          explain: 'Because the invariant holds.',
          sortOrder: 1,
          choices: [
            { label: 'Yes', isCorrect: true },
            { label: 'No', isCorrect: false },
          ],
        },
      ],
    });

    expect(checkpoint.questions.map((question) => question.id)).toEqual(['first', 'later']);
    expect(checkpoint.questions[0]?.explain).toBe('Because the invariant holds.');
    expect(checkpoint.questions[1]?.choices).toEqual([
      { id: 'later-right', label: 'Right', correct: true },
      { id: 'later-wrong', label: 'Wrong' },
    ]);
  });

  it('keeps zero-order entries first when an older API omits their sortOrder', () => {
    const checkpoint = checkpointFromApi({
      id: 'stacks-queues-pattern-quest',
      courseId: 'stacks-queues',
      title: 'Stacks and Queues Pattern Quest',
      passPct: 100,
      contentVersion: '2',
      questions: [
        {
          id: 'first',
          prompt: 'First?',
          choices: [
            { id: 'first-choice', label: 'First choice' },
            { id: 'second-choice', label: 'Second choice', sortOrder: 1 },
          ],
        },
        {
          id: 'second',
          prompt: 'Second?',
          sortOrder: 1,
          choices: [{ id: 'choice', label: 'Choice' }],
        },
      ],
    });

    expect(checkpoint.questions.map((question) => question.id)).toEqual(['first', 'second']);
    expect(checkpoint.questions[0]?.choices.map((choice) => choice.id)).toEqual([
      'first-choice',
      'second-choice',
    ]);
  });
});
