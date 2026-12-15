/**
 * Turns a diagnostic result into something the learner can click.
 *
 * A recommended *track* is only useful if it resolves to a real first item in
 * whatever catalog this device actually has — which offline is the bundled
 * static one. When the recommended course is missing, the next track in
 * curriculum order is tried rather than showing a dead button.
 */
import { DIAGNOSTIC_TRACK_ORDER } from '@/content/diagnosticBank';
import type { Catalog, Course, Item } from '@/content';

export interface RecommendedStart {
  /** Course group actually resolved (may differ from the requested track). */
  trackId: string;
  courseTitle: string;
  item: Item;
}

function firstProblem(catalog: Catalog, trackId: string): Item | undefined {
  const course = resolveCourse(catalog, trackId);
  if (!course) return undefined;
  const items = course.topics.flatMap((topic) => topic.items);
  return (
    items.find((item) => item.kind === 'problem' && item.curriculumRole !== 'reference') ??
    items.find((item) => item.curriculumRole !== 'reference') ??
    items[0]
  );
}

export function resolveRecommendedStart(
  catalog: Catalog,
  recommendedTrack: string,
): RecommendedStart | null {
  const start = DIAGNOSTIC_TRACK_ORDER.indexOf(recommendedTrack);
  const order =
    start >= 0
      ? [recommendedTrack, ...DIAGNOSTIC_TRACK_ORDER.slice(start + 1)]
      : [recommendedTrack, ...DIAGNOSTIC_TRACK_ORDER];
  for (const trackId of order) {
    const item = firstProblem(catalog, trackId);
    if (!item) continue;
    const courseTitle = resolveCourse(catalog, trackId)?.title ?? trackId;
    return { trackId, courseTitle, item };
  }
  return null;
}

function resolveCourse(catalog: Catalog, trackId: string): Course | undefined {
  const directCourse =
    typeof catalog.getCourse === 'function' ? catalog.getCourse(trackId) : undefined;
  if (directCourse) return directCourse;
  return catalog.courses.find((course) => course.id === trackId);
}
