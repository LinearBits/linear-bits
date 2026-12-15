import dataStructures from '@linearbits/course-data-structures/navigation';
import algorithms from '@linearbits/course-algorithms/navigation';
import design from '@linearbits/course-design/navigation';
import type { BrowseCategory, BrowseTrack } from './taxonomy.data';
import type { CourseDef } from './types';

type BuiltInCourseSource = {
  track: BrowseTrack;
  categories: BrowseCategory[];
  courses: CourseDef[];
  aliases: Record<string, string>;
  order: Record<string, number>;
  foundationCourseIds: string[];
  trackAliases?: Record<string, string>;
  lessonLeafCategoryIds?: string[];
};

export const builtInCourseSources = [dataStructures, algorithms, design] as [
  BuiltInCourseSource,
  BuiltInCourseSource,
  BuiltInCourseSource,
];

export const courseLessonLeafCategories = new Set(
  builtInCourseSources.flatMap(({ lessonLeafCategoryIds }) => lessonLeafCategoryIds ?? []),
);

const definitions = new Map(
  builtInCourseSources.flatMap((source) =>
    source.courses.map((course) => [course.id, course] as const),
  ),
);

export function builtInCourse(id: string): CourseDef {
  const course = definitions.get(id);
  if (!course) throw new Error(`Missing built-in course source ${id}`);
  return course;
}

export const builtInFoundationCourses = builtInCourseSources
  .flatMap(({ foundationCourseIds, order }) =>
    foundationCourseIds.map((id) => ({ id, order: order[id]! })),
  )
  .sort((a, b) => a.order - b.order)
  .map(({ id }) => builtInCourse(id));

export const builtInFoundationAliases: Record<string, string> = Object.assign(
  {},
  ...builtInCourseSources.map(({ aliases }) => aliases),
);
