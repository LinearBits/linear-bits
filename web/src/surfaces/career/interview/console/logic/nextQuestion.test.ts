import { describe, expect, it } from 'vitest';
import type { InterviewQuestion } from '@/platform/api/interviewApi';
import { suggestNextQuestion } from './nextQuestion';

const q = (
  id: string,
  category: InterviewQuestion['category'],
  asked = false,
): InterviewQuestion => ({ id, text: `Q ${id}`, category, asked });

describe('suggestNextQuestion', () => {
  it('returns null with no pending questions', () => {
    expect(suggestNextQuestion([])).toBeNull();
    expect(suggestNextQuestion([q('a', 'coding', true)])).toBeNull();
  });

  it('prefers a category with nothing asked yet', () => {
    const bank = [
      q('a', 'coding', true),
      q('b', 'coding'),
      q('c', 'behavioral'), // behavioral: 0/1 asked → lowest ratio
    ];
    expect(suggestNextQuestion(bank)?.id).toBe('c');
  });

  it('breaks ratio ties toward the bigger planned category, then bank order', () => {
    const bank = [
      q('a', 'behavioral'),
      q('b', 'coding'),
      q('c', 'coding'), // coding planned=2 beats behavioral planned=1 at equal 0% asked
    ];
    expect(suggestNextQuestion(bank)?.id).toBe('b');
  });
});
