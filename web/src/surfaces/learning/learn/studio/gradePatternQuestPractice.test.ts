import { beforeEach, describe, expect, it, vi } from 'vitest';

const checkPatternQuestAnswer = vi.hoisted(() => vi.fn());
vi.mock('@/platform/api/contentApi', () => ({ checkPatternQuestAnswer }));

import { gradePatternQuestPractice } from './gradePatternQuestPractice';

const questions = [
  { id: 'q1', choices: [{ id: 'a' }, { id: 'b' }] },
  { id: 'q2', choices: [{ id: 'c' }, { id: 'd' }] },
];
const input = {
  checkpointId: 'arrays-pattern-quest',
  questions,
  answers: { q1: 'a', q2: 'c' },
  contentVersion: 'v1',
  passPct: 100,
};

beforeEach(() => {
  checkPatternQuestAnswer.mockReset();
  checkPatternQuestAnswer.mockImplementation(
    async (_id: string, answer: { questionId: string }) => ({
      ok: true,
      status: 200,
      data: {
        correct: answer.questionId === 'q1',
        correctChoiceId: answer.questionId === 'q1' ? 'a' : 'd',
        explain: answer.questionId === 'q1' ? 'First explanation.' : 'Second explanation.',
        contentVersion: 'v1',
      },
    }),
  );
});

describe('gradePatternQuestPractice', () => {
  it('grades a complete published draw and keeps the server review', async () => {
    expect(await gradePatternQuestPractice(input)).toEqual({
      kind: 'graded',
      correct: 1,
      total: 2,
      pct: 50,
      passed: false,
      correctQuestionIds: ['q1'],
      verdicts: {
        q1: { correctChoiceId: 'a', explain: 'First explanation.' },
        q2: { correctChoiceId: 'd', explain: 'Second explanation.' },
      },
    });
    expect(checkPatternQuestAnswer).toHaveBeenCalledTimes(2);
    expect(checkPatternQuestAnswer).toHaveBeenCalledWith('arrays-pattern-quest', {
      questionId: 'q1',
      choiceId: 'a',
      expectedContentVersion: 'v1',
    });
  });

  it('grades a long quest a few requests at a time and retries a rate-limited answer', async () => {
    vi.useFakeTimers();
    try {
      const many = Array.from({ length: 10 }, (_, i) => ({
        id: `q${i}`,
        choices: [{ id: 'a' }, { id: 'b' }],
      }));
      let inFlight = 0;
      let peak = 0;
      let limited = false;
      checkPatternQuestAnswer.mockImplementation(
        async (_id: string, answer: { questionId: string }) => {
          inFlight++;
          peak = Math.max(peak, inFlight);
          await Promise.resolve();
          inFlight--;
          if (answer.questionId === 'q3' && !limited) {
            limited = true;
            return { ok: false, status: 429, error: 'slow down' };
          }
          return {
            ok: true,
            status: 200,
            data: { correct: true, correctChoiceId: 'a', explain: '', contentVersion: 'v1' },
          };
        },
      );
      const graded = gradePatternQuestPractice({
        ...input,
        questions: many,
        answers: Object.fromEntries(many.map((q) => [q.id, 'a'])),
      });
      await vi.runAllTimersAsync();

      expect(await graded).toMatchObject({ kind: 'graded', correct: 10, total: 10 });
      expect(peak).toBeLessThanOrEqual(4);
      expect(checkPatternQuestAnswer).toHaveBeenCalledTimes(11);
    } finally {
      vi.useRealTimers();
    }
  });

  it('refuses an incomplete draw without asking the server', async () => {
    expect(await gradePatternQuestPractice({ ...input, answers: { q1: 'a' } })).toEqual({
      kind: 'failed',
    });
    expect(checkPatternQuestAnswer).not.toHaveBeenCalled();
  });

  it('reloads a changed quest before recording a score', async () => {
    checkPatternQuestAnswer.mockResolvedValueOnce({ ok: false, status: 409, error: 'changed' });
    expect(await gradePatternQuestPractice(input)).toEqual({ kind: 'changed' });
  });

  it('rejects a contradictory server verdict', async () => {
    checkPatternQuestAnswer.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { correct: false, correctChoiceId: 'a', explain: 'bad', contentVersion: 'v1' },
    });
    expect(await gradePatternQuestPractice(input)).toEqual({ kind: 'failed' });
  });
});
