import { describe, it, expect } from 'vitest';
import type { InterviewQuestion, QuestionCategory } from '@/platform/api/interviewApi';
import { computeCoverage } from './questionCoverage';

function q(id: string, category: QuestionCategory, asked: boolean): InterviewQuestion {
  return { id, text: `Q ${id}`, category, asked };
}

describe('computeCoverage', () => {
  it('returns all zeros and empty arrays for no questions', () => {
    const result = computeCoverage([]);
    expect(result).toEqual({
      total: 0,
      asked: 0,
      pending: 0,
      percent: 0,
      byCategory: [],
      pendingQuestions: [],
    });
  });

  it('computes total/asked/pending/percent for a mix', () => {
    const questions = [
      q('1', 'general', true),
      q('2', 'technical', false),
      q('3', 'behavioral', true),
      q('4', 'coding', false),
    ];
    const result = computeCoverage(questions);
    expect(result.total).toBe(4);
    expect(result.asked).toBe(2);
    expect(result.pending).toBe(2);
    expect(result.percent).toBe(50);
  });

  it('groups by category and sorts by total desc then category asc', () => {
    const questions = [
      q('1', 'technical', true),
      q('2', 'technical', false),
      q('3', 'behavioral', true),
      q('4', 'coding', false),
    ];
    const result = computeCoverage(questions);
    expect(result.byCategory).toEqual([
      { category: 'technical', total: 2, asked: 1 },
      { category: 'behavioral', total: 1, asked: 1 },
      { category: 'coding', total: 1, asked: 0 },
    ]);
  });

  it('rounds percent (1 of 3 -> 33)', () => {
    const questions = [q('1', 'general', true), q('2', 'general', false), q('3', 'general', false)];
    expect(computeCoverage(questions).percent).toBe(33);
  });

  it('lists pending questions in original order', () => {
    const questions = [
      q('1', 'general', false),
      q('2', 'technical', true),
      q('3', 'coding', false),
    ];
    const pending = computeCoverage(questions).pendingQuestions;
    expect(pending.map((p) => p.id)).toEqual(['1', '3']);
  });
});
