import type { Item } from '@/content/types';
import { recordLearningEvent } from '@/store/persistence/learningEventQueue';

export function recordMobileConceptQuizAnswer(item: Item, correct: boolean): void {
  recordLearningEvent({
    itemId: item.id,
    skillIds: item.skillIds,
    source: 'quiz',
    contentVersion: item.contentVersion,
    correct,
    scorePct: correct ? 100 : 0,
    policyVersion: 'concept-quiz-v1',
  });
}
