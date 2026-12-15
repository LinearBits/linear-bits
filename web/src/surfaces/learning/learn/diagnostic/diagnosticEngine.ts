/**
 * Pure state machine for the placement diagnostic.
 *
 * Two rounds: six core questions, then three advanced ones only if the core
 * round was nearly clean. That is the whole adaptation — enough to tell a
 * refresher apart from a beginner without pretending to be an IRT engine.
 *
 * What it will NOT do: call one right answer "mastery". Each track is probed
 * once, so the vocabulary is deliberately `looked solid` / `worth a look`, and
 * the caller is expected to render the caveat alongside.
 */
import {
  DIAGNOSTIC_QUESTIONS,
  DIAGNOSTIC_TRACK_ORDER,
  type DiagnosticQuestion,
} from '@/content/diagnosticBank';

const CORE_QUESTIONS = DIAGNOSTIC_QUESTIONS.filter((question) => question.tier === 'core');
const ADVANCED_QUESTIONS = DIAGNOSTIC_QUESTIONS.filter((question) => question.tier === 'advanced');

/** Core score at or above this unlocks the advanced round. */
const ADVANCED_UNLOCK = CORE_QUESTIONS.length - 1;

export type DiagnosticLevel = 'foundation' | 'core' | 'advanced';

export interface DiagnosticProgress {
  /** Question ids already answered, in order. */
  asked: readonly string[];
  /** Question id → chosen choice index. */
  answers: Readonly<Record<string, number>>;
}

export interface CategoryBreakdown {
  track: string;
  label: string;
  answered: number;
  correct: number;
  accuracy: number;
}

export interface DiagnosticResult {
  level: DiagnosticLevel;
  /** Browse-taxonomy category id to start from. */
  recommendedTrack: string;
  recommendedTrackLabel: string;
  /** Tracks whose single question was answered correctly. */
  solidTracks: { id: string; label: string }[];
  /** Tracks whose single question was missed. */
  shakyTracks: { id: string; label: string }[];
  answered: number;
  correct: number;
  categoryBreakdowns: CategoryBreakdown[];
}

export const EMPTY_PROGRESS: DiagnosticProgress = { asked: [], answers: {} };

function isCorrect(question: DiagnosticQuestion, choice: number | undefined): boolean {
  return choice === question.answer;
}

function scoreRound(
  questions: readonly DiagnosticQuestion[],
  progress: DiagnosticProgress,
): { answered: number; correct: number } {
  let answered = 0;
  let correct = 0;
  for (const question of questions) {
    const choice = progress.answers[question.id];
    if (choice === undefined) continue;
    answered += 1;
    if (isCorrect(question, choice)) correct += 1;
  }
  return { answered, correct };
}

/** True when the core round is finished and clean enough to justify going deeper. */
export function advancedRoundUnlocked(progress: DiagnosticProgress): boolean {
  const core = scoreRound(CORE_QUESTIONS, progress);
  return core.answered === CORE_QUESTIONS.length && core.correct >= ADVANCED_UNLOCK;
}

/** The next unanswered question, or null when the diagnostic is finished. */
export function nextQuestion(progress: DiagnosticProgress): DiagnosticQuestion | null {
  const pending = CORE_QUESTIONS.find((question) => progress.answers[question.id] === undefined);
  if (pending) return pending;
  if (!advancedRoundUnlocked(progress)) return null;
  return ADVANCED_QUESTIONS.find((question) => progress.answers[question.id] === undefined) ?? null;
}

/**
 * How many questions this run will ask in total. Grows from 6 to 9 the moment
 * the advanced round unlocks, which is why the surface shows "question 7" rather
 * than a percentage that would jump backwards.
 */
export function plannedQuestionCount(progress: DiagnosticProgress): number {
  return advancedRoundUnlocked(progress)
    ? CORE_QUESTIONS.length + ADVANCED_QUESTIONS.length
    : CORE_QUESTIONS.length;
}

/**
 * Denominator for the question CURRENTLY on screen.
 *
 * `plannedQuestionCount` flips from core-only to core+advanced the instant the
 * advanced round unlocks — which happens as the last core answer is recorded,
 * while its feedback is still displayed. The counter then rewrote itself from
 * "question 6 of 6" to "question 6 of 9" under the learner's eyes.
 */
export function questionCountForTier(tier: DiagnosticQuestion['tier']): number {
  return tier === 'core'
    ? CORE_QUESTIONS.length
    : CORE_QUESTIONS.length + ADVANCED_QUESTIONS.length;
}

export function recordAnswer(
  progress: DiagnosticProgress,
  questionId: string,
  choice: number,
): DiagnosticProgress {
  if (progress.answers[questionId] !== undefined) return progress;
  return {
    asked: [...progress.asked, questionId],
    answers: { ...progress.answers, [questionId]: choice },
  };
}

function trackRef(question: DiagnosticQuestion): { id: string; label: string } {
  return { id: question.track, label: question.trackLabel };
}

/**
 * Computes category breakdown with safe division avoiding NaN or division-by-zero
 * on unattempted categories.
 */
export function computeCategoryBreakdowns(progress: DiagnosticProgress): CategoryBreakdown[] {
  const map = new Map<string, { label: string; answered: number; correct: number }>();

  for (const q of DIAGNOSTIC_QUESTIONS) {
    const choice = progress.answers[q.id];
    let stat = map.get(q.track);
    if (!stat) {
      stat = { label: q.trackLabel, answered: 0, correct: 0 };
      map.set(q.track, stat);
    }
    if (choice !== undefined) {
      stat.answered += 1;
      if (isCorrect(q, choice)) {
        stat.correct += 1;
      }
    }
  }

  return DIAGNOSTIC_TRACK_ORDER.map((track) => {
    const entry = map.get(track) ?? { label: track, answered: 0, correct: 0 };
    const accuracy = entry.answered > 0 ? Math.round((entry.correct / entry.answered) * 100) : 0;
    return {
      track,
      label: entry.label,
      answered: entry.answered,
      correct: entry.correct,
      accuracy,
    };
  });
}

export function scoreDiagnostic(progress: DiagnosticProgress): DiagnosticResult {
  const solidTracks: { id: string; label: string }[] = [];
  const shakyTracks: { id: string; label: string }[] = [];
  let answered = 0;
  let correct = 0;

  for (const question of DIAGNOSTIC_QUESTIONS) {
    const choice = progress.answers[question.id];
    if (choice === undefined) continue;
    answered += 1;
    if (isCorrect(question, choice)) {
      correct += 1;
      solidTracks.push(trackRef(question));
    } else {
      shakyTracks.push(trackRef(question));
    }
  }

  const core = scoreRound(CORE_QUESTIONS, progress);
  const advanced = scoreRound(ADVANCED_QUESTIONS, progress);
  const level: DiagnosticLevel =
    advanced.answered > 0 && advanced.correct >= 2
      ? 'advanced'
      : core.correct <= Math.floor(CORE_QUESTIONS.length / 2)
        ? 'foundation'
        : 'core';

  // Start at the earliest gap in curriculum order — a learner who missed arrays
  // is not served by being sent to graphs just because graphs also went wrong.
  const earliestGap = DIAGNOSTIC_TRACK_ORDER.find((track) =>
    shakyTracks.some((entry) => entry.id === track),
  );
  // A clean sweep still needs somewhere to go: the deepest track probed.
  const fallback =
    [...DIAGNOSTIC_TRACK_ORDER]
      .reverse()
      .find((track) => solidTracks.some((entry) => entry.id === track)) ??
    DIAGNOSTIC_TRACK_ORDER[0] ??
    'arrays';
  const recommendedTrack = earliestGap ?? fallback;
  const recommendedTrackLabel =
    DIAGNOSTIC_QUESTIONS.find((question) => question.track === recommendedTrack)?.trackLabel ??
    recommendedTrack;

  // No percentile here: nothing ranks this learner against anyone else, and a
  // rescaled score dressed as a rank is an invented figure.
  const categoryBreakdowns = computeCategoryBreakdowns(progress);

  return {
    level,
    recommendedTrack,
    recommendedTrackLabel,
    solidTracks,
    shakyTracks,
    answered,
    correct,
    categoryBreakdowns,
  };
}
