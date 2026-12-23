import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { CATEGORIES } from './taxonomy.data';
import { getLiveCategories } from './taxonomyLive';

export interface CourseGroup {
  id: string;
  title: string;
  summary: string;
  icon: string;
}

function groupsFromCategories(
  categories: ReadonlyArray<{
    id: string;
    title: string;
    summary?: string;
    icon?: string;
    curriculumContract?: 'teach-practice-assess' | 'lesson-only';
  }>,
): CourseGroup[] {
  return categories
    .filter((category) => category.curriculumContract !== 'lesson-only')
    .map((category) => ({
      id: category.id,
      title: category.title,
      summary: category.summary ?? '',
      icon: category.icon ?? '',
    }));
}

/**
 * Static fallback groups (compile-time). Prefer `liveCourseGroups()` at runtime
 * so admin-created browse categories receive titles/icons/order.
 */
export const COURSE_GROUPS: readonly CourseGroup[] = groupsFromCategories(CATEGORIES);

export const COURSE_GROUP_ORDER = COURSE_GROUPS.map((group) => group.id);

/** Live browse categories → course groups (API taxonomy when hydrated). */
export function liveCourseGroups(
  runtime: AppRuntime = currentAppRuntime(),
): readonly CourseGroup[] {
  return groupsFromCategories(getLiveCategories(runtime));
}

export const SOURCE_TO_GROUP: Readonly<Record<string, string>> = {
  'lib-graph': 'graphs',
  'lib-backtracking': 'backtracking',
  'lib-binary-search': 'binary-search',
  'lib-dynamic-programming': 'dynamic-programming',
  'prep-arrays': 'arrays',
  'prep-strings': 'strings',
  'prep-hash-maps': 'hash-maps',
  'prep-linked-lists': 'linked-lists',
  'prep-stacks-queues': 'stacks-queues',
  'prep-trees': 'trees',
  'prep-tries': 'tries',
  'prep-matrices': 'matrices',
  'prep-database': 'database',
  'prep-intervals': 'intervals',
  'prep-prefix-sum': 'prefix-sum',
  'prep-sliding-window': 'sliding-window',
  'prep-sorting': 'sorting',
  'prep-math': 'math',
  'prep-streams-io': 'streams-io',
  'prep-design': 'design',
};

/** Own keys only: a course id like `constructor` must not resolve to an Object member. */
function groupForSource(source: string): string {
  return hasOwn(SOURCE_TO_GROUP, source) ? (SOURCE_TO_GROUP[source] ?? source) : source;
}

export function courseGroupIdFor(sourceId: string, declaredGroupId?: string): string {
  const declared = declaredGroupId?.trim().toLowerCase();
  if (declared) return groupForSource(declared);
  return groupForSource(sourceId.trim().toLowerCase());
}

export function courseGroupFor(
  id: string,
  groups?: readonly CourseGroup[],
  runtime: AppRuntime = currentAppRuntime(),
): CourseGroup | undefined {
  const groupId = courseGroupIdFor(id);
  return (groups ?? liveCourseGroups(runtime)).find((group) => group.id === groupId);
}
