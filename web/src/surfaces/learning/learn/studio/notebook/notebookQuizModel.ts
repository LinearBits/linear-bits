/** Scoring + local persistence for the notebook "Check your knowledge" quiz.
    Pure helpers only — no React — so the masthead chip, the dialog, and tests
    all read the same rules.

    The quiz is a clean-run drill: a wrong answer sends the learner back to
    question 1, so a finished run is always all-correct. What varies — and what
    is worth recording — is how many slips it took to get there. */

import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import type { NotebookTone } from './notebookLessonContent';
import { countLabel } from '@/lib/utils/plural';

export type NotebookQuizRecord = {
  /** Question count the run was cleared against. */
  total: number;
  /** Fewest wrong answers across cleared runs (0 = straight through). */
  bestSlips: number;
  /** Wrong answers in the most recent cleared run. */
  lastSlips: number;
  /** Cleared runs. */
  runs: number;
};

const EMPTY: NotebookQuizRecord = { total: 0, bestSlips: 0, lastSlips: 0, runs: 0 };

function isNotebookQuizRecord(value: unknown): value is NotebookQuizRecord {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    Number.isFinite(row.total) &&
    Number.isFinite(row.bestSlips) &&
    Number.isFinite(row.lastSlips) &&
    Number.isFinite(row.runs)
  );
}

/** Stored result for a lesson, or null when the quiz has never been cleared. */
export function readNotebookQuizRecord(lessonId: string): NotebookQuizRecord | null {
  if (!lessonId) return null;
  const stored = readStorageJson<NotebookQuizRecord>(
    STORAGE_KEYS.NOTEBOOK_QUIZ(lessonId),
    EMPTY,
    isNotebookQuizRecord,
  );
  return stored.runs > 0 ? stored : null;
}

/** Folds one cleared run into the stored record. A changed question count
    retires the old best — the two runs are no longer comparable. */
export function recordNotebookQuizClear(
  lessonId: string,
  total: number,
  slips: number,
): NotebookQuizRecord {
  const prev = readNotebookQuizRecord(lessonId);
  const comparable = prev && prev.total === total;
  const next: NotebookQuizRecord = {
    total,
    bestSlips: comparable ? Math.min(prev.bestSlips, slips) : slips,
    lastSlips: slips,
    runs: (prev?.runs ?? 0) + 1,
  };
  if (lessonId) writeStorageJson(STORAGE_KEYS.NOTEBOOK_QUIZ(lessonId), next);
  return next;
}

export type NotebookQuizGrade = {
  /** Big hand-lettered mark inside the pencil circle. */
  mark: string;
  /** Headline above the run line. */
  headline: string;
  /** One-line coaching note. */
  note: string;
  tone: NotebookTone;
  /** Mascot mood on the results sheet. */
  mood: 'happy' | 'smug' | 'worried';
};

/** Report-card copy for a cleared run, graded on slips rather than score —
    every finished run is all-correct by construction. */
export function notebookQuizGrade(slips: number): NotebookQuizGrade {
  if (slips === 0) {
    return {
      mark: 'A+',
      headline: 'Straight through',
      note: 'No resets, no second guesses. This one is yours — go use it on a problem.',
      tone: 'green',
      mood: 'smug',
    };
  }
  if (slips === 1) {
    return {
      mark: 'A',
      headline: 'Cleared it',
      note: 'One slip, then a clean run. That is the shape settling into place.',
      tone: 'green',
      mood: 'happy',
    };
  }
  if (slips <= 3) {
    return {
      mark: 'B',
      headline: 'Cleared it the long way',
      note: 'A few resets got you there. Reread the notes below and it will stick.',
      tone: 'blue',
      mood: 'happy',
    };
  }
  return {
    mark: 'C',
    headline: 'Got there in the end',
    note: 'That took some doing. Another pass over the lesson will make the next run quick.',
    tone: 'orange',
    mood: 'worried',
  };
}

/** "3 of 5" style label. */
export function scoreLabel(score: number, total: number): string {
  return `${score} of ${total}`;
}

/** "no slips" / "1 slip" / "4 slips" — used on the chip, header, and sheet. */
export function slipsLabel(slips: number): string {
  if (slips === 0) return 'no slips';
  return `${countLabel(slips, 'slip')}`;
}
