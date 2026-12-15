import type { PackCourseMigration } from '@linearbits/sdk/plugin';
import { DISCOVERED_COURSE_CONTINUITY } from '@/lib/_generated/discoveredContinuity';

type CourseMove = Extract<PackCourseMigration, { kind: 'move-course-progress' }>;
type ItemRename = Extract<PackCourseMigration, { kind: 'rename-items' }>;

/** Course moves and item renames: both carry learner progress from old ids to new. */
const migrations: readonly (CourseMove | ItemRename)[] = DISCOVERED_COURSE_CONTINUITY;

export const packCourseMoves = migrations.filter(
  (migration): migration is CourseMove => migration.kind === 'move-course-progress',
);
export const packItemAliases = Object.fromEntries(
  migrations.flatMap(({ items, drafts }) =>
    [...items, ...(drafts ?? [])].map(({ from, to }) => [from, to]),
  ),
);

const courses = new Map(
  packCourseMoves.map(({ sourceCourseId, courseId }) => [sourceCourseId, courseId]),
);
const topics = new Map(
  packCourseMoves.flatMap(({ courseId, topics }) =>
    (topics ?? []).map(({ from, to }) => [from, { courseId, chapterId: to }]),
  ),
);

export function canonicalCourseId(id: string): string {
  return courses.get(id) ?? id;
}

export function canonicalTopicId(id: string): string {
  return topics.get(id)?.chapterId ?? id;
}

export function legacyCourseChapter(id: string) {
  return topics.get(id);
}
