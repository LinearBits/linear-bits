import type { QuizQuestion } from '@linear-anim/runtime/core/types';
import { shuffleSeeded } from './shuffleSeeded';

/**
 * Checkpoint scoring — a graded assessment, not a practice quiz. Every answer counts
 * (no restart-on-wrong); the final percentage decides pass/fail. Pure and tested.
 */

export interface CheckpointResult {
  correct: number;
  total: number;
  pct: number;
  passed: boolean;
  /** The server answers pass or fail only: its counts are total/100 on a pass and 0 on a fail. */
  scoring?: 'pass_fail';
}

export interface CheckpointAttemptResult extends CheckpointResult {
  correctQuestionIds: string[];
}

/** Index of the single correct choice, or -1 if malformed. */
export function correctIndex(q: QuizQuestion): number {
  return q.choices.findIndex((c) => c.correct);
}

/**
 * Whether a single chosen index correctly answers a question. The checkpoint UI
 * is single-select, so a `multiSelect` question is only satisfiable when it has
 * exactly one correct choice and that is the one picked — otherwise picking any
 * single correct choice would be scored as a (wrong) pass.
 */
export function isCheckpointAnswerCorrect(q: QuizQuestion, answer: number | null): boolean {
  if (answer == null) return false;
  if (q.multiSelect) {
    const correctIdxs = q.choices.flatMap((c, i) => (c.correct ? [i] : []));
    return correctIdxs.length === 1 && correctIdxs[0] === answer;
  }
  return answer === correctIndex(q);
}

/** Take the first N in served order; the server selects Pattern Quest order. */
export function drawQuestions(questions: QuizQuestion[], drawCount?: number): QuizQuestion[] {
  let drawn = questions;
  if (drawCount != null && Number.isFinite(drawCount)) {
    const count = Math.max(0, Math.floor(drawCount));
    drawn = count >= questions.length ? questions : questions.slice(0, count);
  }
  return drawn.map((q, i) => {
    // Generate a simple deterministic seed based on ID (or index as fallback)
    let seed = 1337 + i;
    for (let j = 0; j < q.id.length; j++) {
      seed = (Math.imul(seed, 31) + q.id.charCodeAt(j)) >>> 0;
    }
    return { ...q, choices: shuffleSeeded(q.choices, seed) };
  });
}

/**
 * Integer percent, floored — the server's formula (`correct * 100 / total` in
 * backend/internal/domains/learning/learning/trust.go). Rounding passed 2/3 against a 67% mark
 * locally while the server recorded 66% and a fail.
 */
function checkpointPct(correct: number, total: number): number {
  return total ? Math.floor((correct * 100) / total) : 0;
}

export function scoreCheckpoint(
  questions: QuizQuestion[],
  answers: ReadonlyArray<number | null>,
  passPct: number,
): CheckpointResult {
  const total = questions.length;
  let correct = 0;
  for (let i = 0; i < total; i++) {
    if (isCheckpointAnswerCorrect(questions[i]!, answers[i] ?? null)) correct++;
  }
  const pct = checkpointPct(correct, total);
  return { correct, total, pct, passed: pct >= passPct };
}

export function scoreCheckpointAttempt(
  allQuestions: QuizQuestion[],
  attemptQuestions: QuizQuestion[],
  answers: ReadonlyArray<number | null>,
  previouslyCorrectQuestionIds: ReadonlySet<string>,
  passPct: number,
): CheckpointAttemptResult {
  const correctQuestionIds = new Set(previouslyCorrectQuestionIds);
  attemptQuestions.forEach((question, index) => {
    if (isCheckpointAnswerCorrect(question, answers[index] ?? null)) {
      correctQuestionIds.add(question.id);
    } else {
      correctQuestionIds.delete(question.id);
    }
  });
  const validIds = new Set(allQuestions.map((question) => question.id));
  const retainedIds = [...correctQuestionIds].filter((id) => validIds.has(id));
  const total = allQuestions.length;
  const correct = retainedIds.length;
  const pct = checkpointPct(correct, total);
  return {
    correct,
    total,
    pct,
    passed: pct >= passPct,
    correctQuestionIds: retainedIds,
  };
}
