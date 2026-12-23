import {
  clampConceptOverviewProblemPct,
  OVERVIEW_PROBLEM_CONCEPT_DEFAULT,
  OVERVIEW_PROBLEM_DEFAULT,
} from '@/lib/editor/resizeSplit';

/**
 * Course ids that use code-trace / scene text viz instead of graph animations.
 * The Go & OpenRTB concept courses were removed; this stays as the seam for any
 * future concept course (empty ⇒ every course uses the standard algorithm viz).
 */
const CONCEPT_COURSE_IDS: readonly string[] = Object.freeze([]);

export function isConceptCourse(item: Readonly<{ courseId: string }>): boolean {
  return CONCEPT_COURSE_IDS.includes(item.courseId.trim().toLowerCase());
}

/**
 * Course ids whose mobile deck shows each concept as plain scrollable text
 * (walkthrough + memory hook + key points + code) instead of an animated
 * walkthrough. Empty since the recall-first Go Course was removed.
 */
const TEXT_ONLY_COURSE_IDS: readonly string[] = Object.freeze([]);

export function isTextOnlyCourse(courseId?: string): boolean {
  return !!courseId && TEXT_ONLY_COURSE_IDS.includes(courseId.trim().toLowerCase());
}

/** Widen the saved overview split once for concept courses still on the algo default. */
export function conceptOverviewProblemPct(savedPct: number): number {
  if (!Number.isFinite(savedPct)) return OVERVIEW_PROBLEM_CONCEPT_DEFAULT;
  return clampConceptOverviewProblemPct(
    savedPct === OVERVIEW_PROBLEM_DEFAULT ? OVERVIEW_PROBLEM_CONCEPT_DEFAULT : savedPct,
  );
}
