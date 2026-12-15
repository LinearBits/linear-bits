import { isRequiredCurriculumItem } from '@/content/courseCompletion';
import type { CurriculumRole, ItemKind } from '@/content/types';
import type { AssessmentEvidence, ItemStat, ReviewCard } from './ports';

/**
 * Every checkpoint passes at 100%, the mark the server grades and completes
 * courses with (`courseEvidenceQuery`), whatever a pack authored.
 */
const CHECKPOINT_PASS_PCT = 100;

export interface LearningItem {
  id: string;
  kind: ItemKind;
  curriculumRole: CurriculumRole;
  requiredForCompletion: boolean;
  contentVersion: string;
}

export interface LearningEvidence {
  stat?: ItemStat;
  read?: boolean;
  assessment?: AssessmentEvidence | null;
  review?: ReviewCard;
  /** The server holds a passed Recall Dojo for this problem (counts as completion, not mastery). */
  recallPassed?: boolean;
  /** Best type-along progress fraction in [0,1]. Cosmetic: it marks an item started, never complete. */
  typeAlongBestPct?: number;
}

export type LearningStateStatus = 'not-started' | 'in-progress' | 'completed' | 'mastered';

export interface LearningItemState {
  attempted: boolean;
  completed: boolean;
  mastered: boolean;
  status: LearningStateStatus;
  countsTowardCompletion: boolean;
}

function checkpointPassed(assessment: AssessmentEvidence | null | undefined) {
  return assessment?.unverified !== true && (assessment?.bestPct ?? 0) >= CHECKPOINT_PASS_PCT;
}

/** FSRS State.Review — graduated; Again-only Learning cards must not grant mastery. */
const FSRS_STATE_REVIEW = 2;

function hasSuccessfulScheduledReview(review: ReviewCard | undefined): boolean {
  if (!review || review.reps < 2 || review.stability <= 0) return false;
  if ((review.lapses ?? 0) >= review.reps) return false;
  // Prefer explicit FSRS state when present; legacy cards without state keep the
  // reps/stability/lapses gate (still stronger than Again×2 Learning cards that
  // now carry state=Learning).
  if (review.state != null) return review.state === FSRS_STATE_REVIEW;
  return true;
}

/**
 * The single owner of item completion and mastery semantics. Completion is the
 * server's course evidence: a read, a 100% checkpoint, and for a problem a
 * verified run at the current version or a passed Recall Dojo.
 */
export function resolveLearningState(
  item: LearningItem,
  evidence: LearningEvidence = {},
): LearningItemState {
  const hasCurrentRunEvidence =
    evidence.stat?.runPassed === true && evidence.stat.runPassedVersion === item.contentVersion;

  const attempted =
    item.kind === 'reading'
      ? Boolean(evidence.read) || (evidence.typeAlongBestPct ?? 0) > 0
      : item.kind === 'quiz'
        ? (evidence.assessment?.attempts ?? 0) > 0
        : Boolean(
            hasCurrentRunEvidence ||
            evidence.recallPassed ||
            (evidence.stat?.attempts ?? 0) > 0 ||
            (evidence.typeAlongBestPct ?? 0) > 0,
          );

  const completed =
    item.kind === 'reading'
      ? Boolean(evidence.read)
      : item.kind === 'quiz'
        ? checkpointPassed(evidence.assessment)
        : hasCurrentRunEvidence || evidence.recallPassed === true;

  // Mastery requires a current canonical run plus a graduated FSRS Review card.
  const mastered =
    item.kind === 'problem'
      ? hasCurrentRunEvidence && hasSuccessfulScheduledReview(evidence.review)
      : completed;

  const status: LearningStateStatus = mastered
    ? 'mastered'
    : completed
      ? 'completed'
      : attempted
        ? 'in-progress'
        : 'not-started';

  return {
    attempted,
    completed,
    mastered,
    status,
    countsTowardCompletion: isRequiredCurriculumItem(item) && completed,
  };
}

export function isItemComplete(item: LearningItem, evidence: LearningEvidence = {}): boolean {
  return resolveLearningState(item, evidence).completed;
}
