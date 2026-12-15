import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content';

const recordLearningEvent = vi.hoisted(() => vi.fn());

vi.mock('@/store/persistence/learningEventQueue', () => ({ recordLearningEvent }));

import { recordMobileConceptQuizAnswer } from './mobileQuizEvidence';

const item = {
  id: 'two-sum',
  skillIds: ['arrays', 'hash-map'],
  contentVersion: 'v3',
} as Item;

describe('mobile conceptual quiz evidence', () => {
  beforeEach(() => recordLearningEvent.mockReset());

  it('records privacy-safe quiz feedback (SRS scheduling is handled by the deck)', () => {
    recordMobileConceptQuizAnswer(item, false);

    expect(recordLearningEvent).toHaveBeenCalledWith({
      itemId: 'two-sum',
      skillIds: ['arrays', 'hash-map'],
      source: 'quiz',
      contentVersion: 'v3',
      correct: false,
      scorePct: 0,
      policyVersion: 'concept-quiz-v1',
    });
  });
});
