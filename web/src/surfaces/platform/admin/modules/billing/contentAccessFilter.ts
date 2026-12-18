import type {
  AdminContentAccessCourse,
  AdminContentAccessProblem,
} from '@linearbits/shared/billing/adminApi';

export type ContentAccessTier = 'all' | 'free' | 'pro' | 'changed';
export type ContentAccessDrafts = Record<string, boolean>;

export type ContentAccessProblemState = {
  ownPro: boolean;
  viaCourses: string[];
  viaOther: boolean;
  effectivePro: boolean;
  changed: boolean;
};

export type ContentAccessDerived = {
  courseIsPro: (course: AdminContentAccessCourse) => boolean;
  problems: Map<string, ContentAccessProblemState>;
  courseCounts: Map<string, { total: number; pro: number }>;
  totals: { problems: number; free: number; pro: number };
};

export function filterContentAccessGroups({
  derived,
  sortedCourses,
  problemsByCourse,
  courseFilter,
  needle,
  tier,
  courseDrafts,
  problemDrafts,
}: {
  derived: ContentAccessDerived | null;
  sortedCourses: AdminContentAccessCourse[];
  problemsByCourse: Map<string, AdminContentAccessProblem[]>;
  courseFilter: string;
  needle: string;
  tier: ContentAccessTier;
  courseDrafts: ContentAccessDrafts;
  problemDrafts: ContentAccessDrafts;
}) {
  if (!derived) return [];
  const filtersActive = needle !== '' || tier !== 'all';
  const matchesTier = (problem: AdminContentAccessProblem) => {
    if (problem.id in problemDrafts) return true;
    const state = derived.problems.get(problem.id)!;
    if (tier === 'free') return !state.effectivePro;
    if (tier === 'pro') return state.effectivePro;
    if (tier === 'changed') return state.changed;
    return true;
  };
  return sortedCourses
    .filter((course) => !courseFilter || course.id === courseFilter)
    .map((course) => {
      const courseHit = needle !== '' && course.title.toLowerCase().includes(needle);
      const problems = (problemsByCourse.get(course.id) ?? []).filter((problem) => {
        if (!matchesTier(problem)) return false;
        if (!needle || courseHit) return true;
        const topic = problem.placements.find((p) => p.courseId === course.id)?.topicTitle ?? '';
        return (
          problem.title.toLowerCase().includes(needle) ||
          problem.id.toLowerCase().includes(needle) ||
          topic.toLowerCase().includes(needle)
        );
      });
      const keep =
        !filtersActive ||
        problems.length > 0 ||
        course.id in courseDrafts ||
        (courseHit && tier === 'all');
      return { course, problems, keep };
    })
    .filter((group) => group.keep);
}
