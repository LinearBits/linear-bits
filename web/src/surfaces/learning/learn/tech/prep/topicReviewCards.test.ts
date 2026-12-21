import { describe, expect, it } from 'vitest';
import type { TechPrepReview } from '@/platform/api/techPrepApi';
import {
  countRecall,
  gradeTopicCard,
  mergeTopicCards,
  parseTopicCard,
  previewTopicGrades,
  recallStrength,
  summarizeDue,
  topicCardsFromRows,
  waitLabel,
} from './topicReviewCards';

const NOW = Date.UTC(2026, 11, 21, 12);
const DAY = 86_400_000;
const question = { id: 'react-guide-render', skillId: 'react' };

describe('topic review cards', () => {
  it('schedules exactly what the grade buttons promised', () => {
    const waits = previewTopicGrades(undefined, NOW);
    for (const rating of [1, 2, 3, 4] as const) {
      expect(gradeTopicCard(question, undefined, rating, NOW).due - NOW).toBe(waits[rating]);
    }
    expect(waits[1]).toBeLessThan(waits[3]);
    expect(waits[3]).toBeLessThan(waits[4]);
  });

  it('calls a question solid once the scheduler leaves it alone for a week', () => {
    let card = gradeTopicCard(question, undefined, 3, NOW);
    expect(recallStrength(undefined)).toBe('new');
    expect(recallStrength(card)).toBe('learning');
    for (let turn = 0; turn < 4; turn += 1) card = gradeTopicCard(question, card, 3, card.due);
    expect(card.intervalDays).toBeGreaterThanOrEqual(7);
    expect(recallStrength(card)).toBe('solid');
    expect(recallStrength(gradeTopicCard(question, card, 1, card.due))).toBe('learning');
  });

  it('survives storage and the API, and drops rows it could not continue from', () => {
    const card = gradeTopicCard(question, undefined, 2, NOW);
    expect(parseTopicCard(JSON.parse(JSON.stringify(card)))).toEqual(card);
    const row: TechPrepReview = {
      ...card,
      due: new Date(card.due).toISOString(),
      updatedAt: new Date(card.updatedAt).toISOString(),
      fsrs: JSON.parse(JSON.stringify(card.fsrs)),
    };
    expect(topicCardsFromRows([row, { ...row, questionId: 'broken', fsrs: {} }])).toEqual({
      [card.questionId]: card,
    });
  });

  it('keeps whichever copy has more reviews, then the later one', () => {
    const once = gradeTopicCard(question, undefined, 3, NOW);
    const twice = gradeTopicCard(question, once, 3, NOW + DAY);
    const id = question.id;
    expect(mergeTopicCards({ [id]: once }, { [id]: twice })[id]).toBe(twice);
    const saved = { [id]: twice };
    expect(mergeTopicCards(saved, { [id]: once })).toBe(saved);
    const later = { ...once, updatedAt: NOW + 1 };
    expect(mergeTopicCards({ [id]: once }, { [id]: later })[id]).toBe(later);
  });

  it('counts strength and what is due', () => {
    const card = gradeTopicCard(question, undefined, 1, NOW);
    const cards = { [card.questionId]: card };
    expect(countRecall([question.id, 'toString'], cards, card.due)).toEqual({
      total: 2,
      fresh: 1,
      learning: 1,
      solid: 0,
      due: 1,
    });
    expect(summarizeDue(cards, NOW)).toEqual({
      scheduled: 1,
      due: 0,
      dueTopics: 0,
      nextDue: card.due,
    });
    expect(summarizeDue(cards, card.due)).toMatchObject({ due: 1, dueTopics: 1, nextDue: null });
  });

  it.each([
    [20_000, '1 min'],
    [10 * 60_000, '10 min'],
    [60 * 60_000, '1 hour'],
    [DAY, '1 day'],
    [8 * DAY, '8 days'],
    [60 * DAY, '2 months'],
    [400 * DAY, '1 year'],
  ])('labels a wait of %i ms as %s', (ms, label) => {
    expect(waitLabel(ms)).toBe(label);
  });
});
