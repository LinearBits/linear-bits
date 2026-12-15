import { describe, expect, it } from 'vitest';
import type { QuizQuestion } from '@/core/types';
import {
  correctIndex,
  drawQuestions,
  isCheckpointAnswerCorrect,
  scoreCheckpoint,
  scoreCheckpointAttempt,
} from './checkpoint';

const q = (id: string, correctAt: number): QuizQuestion => ({
  id,
  prompt: id,
  explain: 'x',
  choices: [0, 1, 2].map((i) => ({
    label: `c${i}`,
    ...(i === correctAt ? { correct: true } : {}),
  })),
});

const QS = [q('a', 0), q('b', 1), q('c', 2), q('d', 0), q('e', 1)];

describe('scoreCheckpoint', () => {
  it('counts every answer and passes at threshold', () => {
    const answers = [0, 1, 2, 0, 1]; // all correct
    expect(scoreCheckpoint(QS, answers, 80)).toEqual({
      correct: 5,
      total: 5,
      pct: 100,
      passed: true,
    });
  });

  it('fails below threshold and treats unanswered as wrong', () => {
    const answers = [0, 1, null, 9, 9]; // 2/5 correct
    const r = scoreCheckpoint(QS, answers, 80);
    expect(r.correct).toBe(2);
    expect(r.pct).toBe(40);
    expect(r.passed).toBe(false);
  });

  it('passes exactly at the boundary', () => {
    const answers = [0, 1, 2, 0, 9]; // 4/5 = 80%
    expect(scoreCheckpoint(QS, answers, 80).passed).toBe(true);
  });
});

describe('scoreCheckpointAttempt', () => {
  it('preserves prior correct answers during a missed-only retry', () => {
    const first = scoreCheckpointAttempt(QS, QS, [0, 9, 2, 9, 9], new Set(), 80);
    expect(first.correctQuestionIds).toEqual(['a', 'c']);

    const missed = QS.filter((question) => !first.correctQuestionIds.includes(question.id));
    const repaired = scoreCheckpointAttempt(
      QS,
      missed,
      [1, 0, 1],
      new Set(first.correctQuestionIds),
      80,
    );
    expect(repaired).toMatchObject({ correct: 5, total: 5, pct: 100, passed: true });
  });

  it('does not let a small retry subset inflate the full checkpoint score', () => {
    const repaired = scoreCheckpointAttempt(QS, [QS[4]!], [1], new Set(), 80);
    expect(repaired).toMatchObject({ correct: 1, total: 5, pct: 20, passed: false });
  });
});

describe('drawQuestions', () => {
  it('returns all when no draw count', () => {
    expect(drawQuestions(QS)).toHaveLength(5);
  });
  it('samples the first N', () => {
    expect(drawQuestions(QS, 3)).toHaveLength(3);
  });
  it('never interprets an invalid negative count as a reverse slice', () => {
    expect(drawQuestions(QS, -1)).toEqual([]);
    const drawn = drawQuestions(QS, Number.NaN);
    expect(drawn).toHaveLength(QS.length);
    // drawn questions have the same IDs as QS
    expect(drawn.map((q) => q.id)).toEqual(QS.map((q) => q.id));
  });
});

describe('correctIndex', () => {
  it('finds the correct choice', () => {
    expect(correctIndex(q('z', 2))).toBe(2);
  });
});

describe('isCheckpointAnswerCorrect — multi-select safety', () => {
  const multi: QuizQuestion = {
    id: 'm',
    prompt: 'm',
    explain: 'x',
    multiSelect: true,
    choices: [{ label: 'a', correct: true }, { label: 'b', correct: true }, { label: 'c' }],
  };

  it('never scores a >1-correct multi-select question from a single pick', () => {
    expect(isCheckpointAnswerCorrect(multi, 0)).toBe(false);
    expect(isCheckpointAnswerCorrect(multi, 1)).toBe(false);
    expect(scoreCheckpoint([multi], [0], 100).correct).toBe(0);
  });

  it('scores a single-correct multi-select only when that choice is picked', () => {
    const single: QuizQuestion = {
      ...multi,
      choices: [{ label: 'a', correct: true }, { label: 'b' }, { label: 'c' }],
    };
    expect(isCheckpointAnswerCorrect(single, 0)).toBe(true);
    expect(isCheckpointAnswerCorrect(single, 1)).toBe(false);
  });
});

describe('checkpoint percent', () => {
  it('floors like the server grader, so 2/3 does not pass a 67% mark', () => {
    const three = [q('a', 0), q('b', 1), q('c', 2)];
    const result = scoreCheckpointAttempt(three, three, [0, 1, 0], new Set(), 67);
    expect(result).toMatchObject({ correct: 2, total: 3, pct: 66, passed: false });
    expect(scoreCheckpoint(three, [0, 1, 0], 67)).toMatchObject({ pct: 66, passed: false });
  });
});
