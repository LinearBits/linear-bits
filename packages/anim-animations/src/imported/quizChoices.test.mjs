import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quizChoices } from './quizChoices.ts';

test('correct choice rotates through every position for a four-question problem quiz', () => {
  const positions = Array.from({ length: 4 }, (_, index) =>
    quizChoices('sample-problem', index, 'answer', ['other 1', 'other 2', 'other 3']).findIndex(
      (choice) => choice.correct,
    ),
  );
  assert.deepEqual(new Set(positions), new Set([0, 1, 2, 3]));
});
