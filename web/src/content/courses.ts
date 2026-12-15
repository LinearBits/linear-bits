import { builtInCourse } from './builtInCourseSources';
import type { CourseDef } from './types';
import { algorithmPatternsCourse } from './algorithmPatternsCourse';
import { loadCommunityContributions, mergeCommunityContributions } from './community';
import { foundationCourses } from './foundationCourses';
import { twoPointerMemoryClassCourse } from './twoPointerMemoryClassCourse';

const coreCourseIds = [
  'backtracking',
  'graphs',
  'binary-search',
  'dynamic-programming',
  'arrays',
  'trees',
  'heaps',
  'linked-lists',
  'greedy',
];

export const curatedCourses: CourseDef[] = mergeCommunityContributions(
  [
    ...coreCourseIds.map(builtInCourse),
    algorithmPatternsCourse,
    twoPointerMemoryClassCourse,
    ...foundationCourses,
  ],
  loadCommunityContributions(),
);
