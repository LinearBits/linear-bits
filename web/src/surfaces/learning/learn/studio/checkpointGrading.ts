import type { QuizQuestion } from '@/core/types';
import { MAX_RFC3339_TIMESTAMP_MS } from '@/store/persistence';

/**
 * Pure grading seams for CheckpointSurface: what the server's grade must look
 * like before it may overwrite local progress, whether a drawn attempt is safe
 * to score at all, and the answer map the grader accepts.
 */

/**
 * A grade the client may trust. Every field is cross-checked against the
 * attempt on screen — the question set, the pass mark and the content version —
 * so a garbled or mismatched response is refused rather than recorded.
 */
export type AcceptedCheckpointGrade = {
  correct: number;
  total: number;
  pct: number;
  passed: boolean;
  bestPct: number;
  attempts: number;
  passedAt?: number;
  correctQuestionIds?: string[];
};

export function acceptedCheckpointGrade(
  value: unknown,
  checkpointId: string,
  questionIds: readonly string[],
  passPct: number,
  expectedContentVersion: string | undefined,
): AcceptedCheckpointGrade | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const grade = value as Record<string, unknown>;
  if (grade.checkpointId !== checkpointId) return null;

  const { correct, total, pct, passed, bestPct, attempts } = grade;
  if (
    typeof correct !== 'number' ||
    !Number.isSafeInteger(correct) ||
    correct < 0 ||
    typeof total !== 'number' ||
    !Number.isSafeInteger(total) ||
    total < 0 ||
    total !== questionIds.length ||
    correct > total ||
    typeof attempts !== 'number' ||
    !Number.isSafeInteger(attempts) ||
    attempts < 1 ||
    typeof pct !== 'number' ||
    !Number.isSafeInteger(pct) ||
    pct < 0 ||
    pct > 100 ||
    pct !== Math.floor((correct * 100) / total) ||
    typeof bestPct !== 'number' ||
    !Number.isSafeInteger(bestPct) ||
    bestPct < pct ||
    bestPct > 100 ||
    typeof passed !== 'boolean' ||
    passed !== pct >= passPct
  ) {
    return null;
  }
  if (expectedContentVersion && grade.contentVersion !== expectedContentVersion) return null;

  let passedAt: number | undefined;
  if (grade.passedAt !== null && grade.passedAt !== undefined) {
    if (typeof grade.passedAt !== 'string' || !grade.passedAt.trim()) return null;
    const parsed = Date.parse(grade.passedAt);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > MAX_RFC3339_TIMESTAMP_MS) return null;
    passedAt = parsed;
  }
  // A pass is latched: passedAt may outlive a pass mark the author later raised, so a
  // best score now under the mark with a pass time is valid. Only a saved best at or
  // over the mark with no pass time is inconsistent.
  if (grade.saved !== false && bestPct >= passPct && passedAt === undefined) return null;
  if (grade.saved === false && passedAt !== undefined) return null;

  let correctQuestionIds: string[] | undefined;
  if (grade.correctQuestionIds !== undefined) {
    if (!Array.isArray(grade.correctQuestionIds)) return null;
    const allowed = new Set(questionIds);
    const seen = new Set<string>();
    correctQuestionIds = [];
    for (const rawId of grade.correctQuestionIds) {
      if (typeof rawId !== 'string' || !allowed.has(rawId) || seen.has(rawId)) return null;
      seen.add(rawId);
      correctQuestionIds.push(rawId);
    }
    if (correctQuestionIds.length !== correct) return null;
  }

  return {
    correct,
    total,
    pct,
    passed,
    bestPct,
    attempts,
    ...(passedAt !== undefined ? { passedAt } : {}),
    ...(correctQuestionIds ? { correctQuestionIds } : {}),
  };
}

/**
 * What a grade the server refused tells the learner: the wait a 429 asked for
 * (the cooldown grows after repeated failures), or that grading is down (503).
 * Null for any other refusal.
 */
export function gradeRefusalNote(status: number, retryAfterMs?: number): string | null {
  if (status === 429) {
    const seconds = Math.max(1, Math.ceil((retryAfterMs ?? 5_000) / 1_000));
    const wait =
      seconds >= 90
        ? `${Math.ceil(seconds / 60)} minutes`
        : `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
    return `Too many attempts in a row. Wait ${wait}, then resubmit. Your answers are still here.`;
  }
  if (status === 503) {
    return 'Grading is unavailable right now. Your answers are still here: try again in a minute.';
  }
  return null;
}

/**
 * True when the draw cannot be scored safely: a duplicate or blank id, a blank
 * prompt or choice, fewer than two choices, more than one correct choice, or an
 * answer key that is neither complete nor fully redacted.
 */
export function hasInvalidQuestions(questions: readonly QuizQuestion[]): boolean {
  const ids = new Set<string>();
  const correctCounts: number[] = [];
  const structurallyInvalid = questions.some((question) => {
    const correctChoices = question.choices.filter((choice) => choice.correct).length;
    correctCounts.push(correctChoices);
    const duplicateId = ids.has(question.id);
    ids.add(question.id);
    return (
      duplicateId ||
      !question.id.trim() ||
      !question.prompt.trim() ||
      question.choices.length < 2 ||
      question.choices.some((choice) => !choice.label.trim()) ||
      correctChoices > 1
    );
  });
  if (structurallyInvalid) return true;
  const redactedAnswerKey = correctCounts.every((count) => count === 0);
  const completeAnswerKey = correctCounts.every((count) => count === 1);
  return !redactedAnswerKey && !completeAnswerKey;
}

/**
 * The server grades whole attempts only — a map missing any question is a 400 —
 * so a missed-only retry re-posts the answers the earlier attempt already gave.
 * An id-less choice is named by its AUTHORED position, not by where this draw
 * shuffled it to (`drawQuestions` reorders the same choice objects).
 */
export function buildCheckpointAnswerMap(
  authored: readonly QuizQuestion[],
  questions: readonly QuizQuestion[],
  activeQuestions: readonly QuizQuestion[],
  answers: ReadonlyArray<number | null>,
  answerHistory: Readonly<Record<string, number | null>>,
): Record<string, string> {
  const activeIndexById = new Map<string, number>();
  for (let i = 0; i < activeQuestions.length; i += 1) {
    const id = activeQuestions[i]!.id;
    if (!activeIndexById.has(id)) activeIndexById.set(id, i);
  }
  const authoredById = new Map<string, QuizQuestion>();
  for (const candidate of authored) {
    if (!authoredById.has(candidate.id)) authoredById.set(candidate.id, candidate);
  }
  const answerMap: Record<string, string> = {};
  for (const q of questions) {
    const activeIndex = activeIndexById.get(q.id);
    const choiceIdx = activeIndex !== undefined ? answers[activeIndex] : answerHistory[q.id];
    if (choiceIdx == null) continue;
    const choice = q.choices[choiceIdx];
    if (!choice) continue;
    const choiceId = (choice as { id?: unknown }).id;
    if (typeof choiceId === 'string') {
      answerMap[q.id] = choiceId;
      continue;
    }
    const authoredIdx = authoredById.get(q.id)?.choices.indexOf(choice) ?? -1;
    if (authoredIdx >= 0) answerMap[q.id] = `${q.id}#${authoredIdx}`;
  }
  return answerMap;
}

export function buildReviewQuestions(
  questions: readonly QuizQuestion[],
  practiceVerdicts: Readonly<Record<string, { explain: string; correctChoiceId: string }>>,
): QuizQuestion[] {
  return questions.map((candidate) => {
    const verdict = practiceVerdicts[candidate.id];
    if (!verdict) return candidate;
    return {
      ...candidate,
      explain: verdict.explain,
      choices: candidate.choices.map((c) => ({
        ...c,
        correct: 'id' in c && c.id === verdict.correctChoiceId,
      })),
    };
  });
}

export function buildCheckpointResultBreakdowns(
  hasExactBreakdown: boolean,
  questions: readonly QuizQuestion[],
  reviewQuestions: readonly QuizQuestion[],
  correctQuestionIds: ReadonlySet<string>,
  answerHistory: Readonly<Record<string, number | null>>,
) {
  if (!hasExactBreakdown) {
    return { missedQuestions: [], resultMissedQuestions: [], resultAllQuestions: [] };
  }
  const numberById = new Map(questions.map((candidate, idx) => [candidate.id, idx + 1]));
  const missedQuestions = reviewQuestions.filter(
    (candidate) => !correctQuestionIds.has(candidate.id),
  );
  return {
    missedQuestions,
    resultMissedQuestions: missedQuestions.map((q) => ({
      question: q,
      selectedIndex: answerHistory[q.id] ?? null,
      questionNumber: numberById.get(q.id) ?? 0,
    })),
    resultAllQuestions: reviewQuestions.map((q, idx) => ({
      question: q,
      selectedIndex: answerHistory[q.id] ?? null,
      questionNumber: idx + 1,
    })),
  };
}
