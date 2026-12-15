import { describe, expect, it } from 'vitest';
import type { QuizQuestion } from '@/core/types';
import {
  acceptedCheckpointGrade,
  buildCheckpointAnswerMap,
  hasInvalidQuestions,
} from './checkpointGrading';

const ids = ['q1', 'q2', 'q3', 'q4'];
const grade = (overrides: Record<string, unknown> = {}) => ({
  checkpointId: 'cp',
  correct: 3,
  total: 4,
  pct: 75,
  passed: true,
  bestPct: 75,
  attempts: 1,
  passedAt: '2026-10-18T10:00:00Z',
  contentVersion: 'v1',
  ...overrides,
});

describe('acceptedCheckpointGrade', () => {
  it('accepts a grade that agrees with the attempt on screen', () => {
    expect(acceptedCheckpointGrade(grade(), 'cp', ids, 70, 'v1')).toEqual({
      correct: 3,
      total: 4,
      pct: 75,
      passed: true,
      bestPct: 75,
      attempts: 1,
      passedAt: Date.parse('2026-10-18T10:00:00Z'),
    });
  });

  it.each([
    ['another checkpoint', { checkpointId: 'other' }],
    ['a different question count', { total: 5 }],
    ['a pct the server formula would not produce', { pct: 76, bestPct: 76 }],
    ['a pass verdict that contradicts the pass mark', { passed: false }],
    ['a best score below this attempt', { bestPct: 50 }],
    ['a stale content version', { contentVersion: 'v0' }],
    ['a saved pass with no pass time', { passedAt: null }],
    ['an unsaved grade claiming a pass time', { saved: false }],
    ['duplicate correct ids', { correctQuestionIds: ['q1', 'q1', 'q2'] }],
    ['correct ids that miscount', { correctQuestionIds: ['q1'] }],
  ])('refuses %s', (_label, overrides) => {
    expect(acceptedCheckpointGrade(grade(overrides), 'cp', ids, 70, 'v1')).toBeNull();
  });

  it('accepts a latched pass after the author raised the pass mark', () => {
    const latched = grade({ correct: 2, pct: 50, passed: false, bestPct: 75, attempts: 2 });
    expect(acceptedCheckpointGrade(latched, 'cp', ids, 80, 'v1')).toMatchObject({
      passed: false,
      bestPct: 75,
      passedAt: Date.parse('2026-10-18T10:00:00Z'),
    });
  });

  it('refuses non-object payloads', () => {
    expect(acceptedCheckpointGrade(null, 'cp', ids, 70, 'v1')).toBeNull();
    expect(acceptedCheckpointGrade([], 'cp', ids, 70, 'v1')).toBeNull();
  });
});

const question = (id: string, choices: QuizQuestion['choices']): QuizQuestion =>
  ({ id, prompt: `Prompt ${id}`, choices }) as QuizQuestion;

describe('hasInvalidQuestions', () => {
  const ok = question('a', [
    { label: 'yes', correct: true },
    { label: 'no' },
  ] as QuizQuestion['choices']);

  it('accepts a complete or fully redacted answer key', () => {
    expect(hasInvalidQuestions([ok])).toBe(false);
    expect(
      hasInvalidQuestions([
        question('b', [{ label: 'x' }, { label: 'y' }] as QuizQuestion['choices']),
      ]),
    ).toBe(false);
  });

  it('rejects a partially redacted key and duplicate ids', () => {
    const redacted = question('b', [{ label: 'x' }, { label: 'y' }] as QuizQuestion['choices']);
    expect(hasInvalidQuestions([ok, redacted])).toBe(true);
    expect(hasInvalidQuestions([ok, ok])).toBe(true);
  });
});

describe('buildCheckpointAnswerMap', () => {
  const yes = { label: 'yes', correct: true };
  const no = { label: 'no' };
  const authored = [question('a', [yes, no] as QuizQuestion['choices'])];
  // The draw shuffles the same choice objects.
  const drawn = [question('a', [no, yes] as QuizQuestion['choices'])];

  it('names an id-less choice by its authored position', () => {
    expect(buildCheckpointAnswerMap(authored, drawn, drawn, [1], {})).toEqual({ a: 'a#0' });
  });

  it('prefers an explicit choice id and fills missed-only retries from history', () => {
    const withIds = [
      question('a', [
        { id: 'ca', label: 'x' },
        { id: 'cb', label: 'y' },
      ] as unknown as QuizQuestion['choices']),
      question('b', [
        { id: 'cc', label: 'x' },
        { id: 'cd', label: 'y' },
      ] as unknown as QuizQuestion['choices']),
    ];
    expect(buildCheckpointAnswerMap(withIds, withIds, [withIds[1]!], [0], { a: 1 })).toEqual({
      a: 'cb',
      b: 'cc',
    });
  });
});
