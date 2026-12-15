import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import type { CourseDef } from './types';

const publicItemIds = new Set<string>(FREE_PRACTICE_ITEM_IDS);

/** Keep the offline catalog inside the signed-in Free contract. */
export function publicOfflineCourses(courses: readonly CourseDef[]): CourseDef[] {
  return courses.flatMap((course) => {
    const topics = course.topics.flatMap((topic) => {
      const items = topic.items
        .filter((item) => publicItemIds.has(item.id))
        .map(({ lessonBody: _lessonBody, ...item }) => item);
      return items.length ? [{ ...topic, items }] : [];
    });
    return topics.length ? [{ ...course, topics }] : [];
  });
}
