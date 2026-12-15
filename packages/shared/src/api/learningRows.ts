/**
 * Learner-state rows the Learn API sends and accepts (`/api/progress`,
 * `/api/reviews`, `/api/notes`, `/api/enrollments`, `/api/reads`,
 * `/api/assessments`, `/api/learning/grade-checkpoint`).
 *
 * The web client and the mobile app read the same JSON, so they share these
 * declarations instead of each restating them. Field names follow the Go wire
 * structs in `backend/internal/domains/learning/learning`.
 */

export interface ProblemProgressRow {
  problemId: string;
  attempts: number;
  correct: number;
  streak: number;
  bestStreak: number;
  mastered: boolean;
  runPassed?: boolean;
  runPassedVersion?: string;
  runPassedAt?: string;
  dojoLevels?: Record<string, { stars: number; bestMoves: number }>;
  lastAttemptAt?: string;
  updatedAt: string;
}

export interface ReviewCardRow {
  problemId: string;
  due: string;
  intervalDays: number;
  reps: number;
  /** Present only when the client has a real FSRS blob — omit rather than push `{}`. */
  fsrs?: unknown;
  updatedAt: string;
}

export interface AttemptRow {
  id: string;
  problemId: string;
  kind: 'quiz' | 'reassemble' | 'recall' | 'learning_event';
  correct: boolean;
  durationMs?: number;
  detail?: unknown;
  createdAt?: string;
}

export interface NoteRow {
  itemId: string;
  kind: 'note' | 'edge_cases';
  body: string;
  updatedAt: string;
  archivedAt?: string | null;
  deletedAt?: string;
}

export interface EnrollmentRow {
  courseId: string;
  enrolledAt?: string;
  lastItemId?: string;
  progress: number;
  completedAt?: string;
  updatedAt?: string;
}

export interface LessonReadRow {
  itemId: string;
  readAt: string;
  deletedAt?: string;
}

export interface AssessmentRow {
  checkpointId: string;
  bestPct: number;
  attempts: number;
  passedAt?: string;
  updatedAt?: string;
}

export interface ActivityDayRow {
  date: string;
  count: number;
}

/** `GET /api/assessments`: Recall Dojo passes come back as problem ids, not rows. */
export interface AssessmentsPull {
  results: AssessmentRow[];
  completedRecallProblemIds: string[];
}

/** `POST /api/learning/grade-checkpoint`. `saved: false` means graded but stored nowhere. */
export interface GradeCheckpointResponse {
  checkpointId: string;
  correct: number;
  total: number;
  pct: number;
  passed: boolean;
  correctQuestionIds?: string[];
  bestPct: number;
  attempts: number;
  passedAt?: string | null;
  contentVersion?: string;
  saved?: boolean;
  /** `pass_fail`: correct/pct/bestPct are total/100 on a pass and 0 on a fail. */
  scoring?: 'pass_fail';
}

/** Why the server counts a required item complete, or what it still needs. */
export type CourseEvidenceReason =
  | 'read'
  | 'not_read'
  | 'checkpoint_passed'
  | 'checkpoint_not_passed'
  | 'verified_run'
  | 'recall_dojo'
  | 'needs_verified_run'
  | 'needs_verified_run_or_recall'
  | 'unsupported_kind';

/** One required item's verdict in `GET /api/enrollments/{courseId}/evidence`. */
export interface CourseEvidenceItemRow {
  itemId: string;
  kind: string;
  contentVersion: string;
  complete: boolean;
  reason: CourseEvidenceReason;
  /** Completed only by a verified run made after viewing the reference solution. */
  assisted: boolean;
  evidenceVersion?: string;
}

/** `GET /api/enrollments/{courseId}/evidence`: the server's one course-completion rule, per item. */
export interface CourseEvidenceRow {
  courseId: string;
  complete: boolean;
  completedAt?: string;
  items: CourseEvidenceItemRow[];
}
