import type { ApiContentCourse } from '@linearbits/shared/api/types';
import type { FreeSetRules, FreeSetSettings } from './freeSetApi';

/**
 * Pure rule helpers for the free-by-category grid.
 *
 * The server omits empty rule fields, so the read model fills the UI shape once.
 */

/** The ladder, in the order it is taught. */
const DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const;
type Difficulty = (typeof DIFFICULTIES)[number];

export interface CourseRuleRow {
  id: string;
  title: string;
  /** Problem-kind placements per difficulty. */
  counts: Record<Difficulty, number>;
  /** Placements carrying no rating — only a whole-course rule can free them. */
  unrated: number;
  problems: number;
  /** A course with no problems at all is readings and quizzes, never gated. */
  lessonsOnly: boolean;
}

export const EMPTY_RULES: FreeSetRules = {
  difficulties: [],
  courseIds: [],
  courseDifficulties: {},
  guestPreview: false,
};

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

/** Case-insensitive membership, the way the server matches. */
export function hasRuleValue(values: readonly string[] | undefined, value: string): boolean {
  const key = normalize(value);
  return Boolean(values?.some((entry) => normalize(entry) === key));
}

/**
 * Go omits empty rule fields from JSON. Normalize once before read-only panels
 * inspect the policy.
 */
export function withRuleDefaults(settings: FreeSetSettings): FreeSetSettings {
  const rules = (settings?.rules ?? {}) as Partial<FreeSetRules>;
  return {
    ...settings,
    keepStarterProblems: settings?.keepStarterProblems !== false,
    rules: {
      difficulties: rules.difficulties ?? [],
      courseIds: rules.courseIds ?? [],
      courseDifficulties: rules.courseDifficulties ?? {},
      guestPreview: Boolean(rules.guestPreview),
    },
  };
}

/**
 * The difficulty cells stored for one course. The server matches the course key
 * case-insensitively (and unions keys that differ only by case), so an exact
 * property lookup undercounted a rule stored under `Arrays` for course `arrays`.
 */
function ruleCells(rules: FreeSetRules, courseId: string): string[] {
  const key = normalize(courseId);
  return Object.entries(rules.courseDifficulties).flatMap(([course, levels]) =>
    normalize(course) === key ? levels : [],
  );
}

/** Whether any rule frees a problem. `guestPreview` alone frees nothing. */
export function hasCategoryRules(rules: FreeSetRules): boolean {
  return (
    rules.difficulties.some((value) => value.trim()) ||
    rules.courseIds.some((value) => value.trim()) ||
    Object.values(rules.courseDifficulties).some((levels) => levels.some((value) => value.trim()))
  );
}

/** Course × difficulty counts, built from the catalog the model already pulled. */
export function buildCourseRuleRows(courses: ApiContentCourse[]): CourseRuleRow[] {
  const rows: CourseRuleRow[] = [];
  for (const course of courses) {
    if (course.archived) continue;
    const counts: Record<Difficulty, number> = { Easy: 0, Medium: 0, Hard: 0 };
    let unrated = 0;
    let problems = 0;
    for (const topic of course.topics ?? []) {
      if (topic.archived) continue;
      for (const item of topic.items ?? []) {
        if (item.kind !== 'problem' || item.archived || item.published === false) continue;
        problems += 1;
        const match = DIFFICULTIES.find(
          (level) => normalize(level) === normalize(item.difficulty ?? ''),
        );
        if (match) counts[match] += 1;
        else unrated += 1;
      }
    }
    rows.push({
      id: course.id,
      title: course.title,
      counts,
      unrated,
      problems,
      lessonsOnly: problems === 0,
    });
  }
  return rows;
}

/**
 * How many problem placements the current rules free.
 *
 * Unrated placements are never counted against a difficulty rule — the server
 * will not free them either, and a count that promised otherwise would be the
 * operator's only signal that the policy is narrower than it reads.
 */
export function countFreedByRules(rows: CourseRuleRow[], rules: FreeSetRules): number {
  let freed = 0;
  for (const row of rows) {
    if (hasRuleValue(rules.courseIds, row.id)) {
      freed += row.problems;
      continue;
    }
    const cells = ruleCells(rules, row.id);
    for (const level of DIFFICULTIES) {
      if (hasRuleValue(rules.difficulties, level) || hasRuleValue(cells, level)) {
        freed += row.counts[level];
      }
    }
  }
  return freed;
}

/**
 * Course ids the rules reference that the catalog no longer has a row for.
 *
 * A chapter that is deleted, archived, or renamed leaves its rule behind. The
 * grid draws one row per LIVE chapter, so an orphaned rule renders nothing at
 * all: it cannot be seen, cannot be unticked, and keeps sitting in the saved
 * policy where the next operator will not know it exists. This is the same
 * class of defect `resolvedCount` surfaces for orphaned curated ids, and it
 * gets the same treatment — put it on screen.
 *
 * Only meaningful once the catalog has loaded; a caller that cannot read the
 * catalog must not report every rule as orphaned.
 */
export function orphanRuleCourseIds(rows: readonly CourseRuleRow[], rules: FreeSetRules): string[] {
  const live = new Set(rows.map((row) => normalize(row.id)));
  const referenced = [...rules.courseIds, ...Object.keys(rules.courseDifficulties)];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of referenced) {
    const key = normalize(id);
    if (!key || live.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(id);
  }
  return out;
}
