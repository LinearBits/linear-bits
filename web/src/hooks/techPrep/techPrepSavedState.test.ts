import { expect, it } from 'vitest';
import { skillWith } from './techPrepSavedState';

it('preserves notes and applies an explicit zero when updating a skill', () => {
  const saved = skillWith('design', undefined, { notes: 'Review queues', flashcardsReviewed: 2 });
  const next = skillWith('design', saved, { flashcardsReviewed: 0 });
  expect(next).toMatchObject({ notes: 'Review queues', flashcardsReviewed: 0 });
});
