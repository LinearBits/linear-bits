import {
  builtInCourse,
  builtInFoundationAliases,
  builtInFoundationCourses,
} from './builtInCourseSources';
import { rehomePrepReferenceProblems } from './prepReferenceRehoming';
import type { CourseDef } from './types';

export const SORTING_ALGORITHMS_TOPIC = builtInCourse('sorting').topics.find(
  ({ id }) => id === 'sorting',
)!;
const foundationItemAliases = builtInFoundationAliases;
export const promotedReferencePluginIds = new Set(Object.keys(foundationItemAliases));
export const foundationCourses = builtInFoundationCourses;

/**
 * Keep promoted plugins in the core path once while preserving every other prep
 * item as reference, placed in the wing its technique belongs to
 * (see PREP_REFERENCE_REHOMES).
 */
export function omitPromotedReferenceProblems(courses: readonly CourseDef[]): CourseDef[] {
  return rehomePrepReferenceProblems(omitPromoted(courses)).map((course) => ({
    ...course,
    topics: course.topics.filter((topic) => topic.items.length > 0),
  }));
}

function omitPromoted(courses: readonly CourseDef[]): CourseDef[] {
  return courses.map((course) => ({
    ...course,
    topics: course.topics.map((topic) => ({
      ...topic,
      items: topic.items.filter(
        (item) => !item.pluginId || !promotedReferencePluginIds.has(item.pluginId),
      ),
    })),
  }));
}
