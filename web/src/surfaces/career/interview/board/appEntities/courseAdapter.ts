/**
 * Courses: a catalog course (what learners call a Topic — Two pointers,
 * Algorithm Patterns…) with its lesson and problem counts. Gated by nothing of
 * its own: the course map is public, its items carry their own locks.
 */
import { MapIcon as MapIcon } from 'lucide-react';
import { getLiveCatalog } from '@/content/catalogStore';
import type { Course } from '@/content/types';
import { pagePath } from '@/lib/navigation/appRoute';
import type { AppEntityAdapter } from './appEntityTypes';
import { pageTail, rankByText } from './appEntityText';

function counts(course: Course): { problems: number; lessons: number; minutes: number } {
  let problems = 0;
  let lessons = 0;
  let minutes = 0;
  for (const topic of course.topics) {
    for (const item of topic.items) {
      if (item.kind === 'problem') problems += 1;
      else lessons += 1;
      minutes += item.estimatedMinutes ?? 0;
    }
  }
  return { problems, lessons, minutes };
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export const courseAdapter: AppEntityAdapter = {
  type: 'course',
  label: 'Course',
  icon: MapIcon,
  color: 'amber',
  load: async (id) => {
    const course = getLiveCatalog().getCourse(id);
    if (!course) return null;
    const { problems, lessons, minutes } = counts(course);
    return {
      view: {
        title: course.title,
        subtitle: `Course · ${plural(course.topics.length, 'section')}`,
        blurb: course.summary?.trim() || undefined,
        facts: [
          problems ? plural(problems, 'problem') : '',
          lessons ? plural(lessons, 'lesson') : '',
          minutes >= 60 ? `~${Math.round(minutes / 60)} h` : minutes ? `~${minutes} min` : '',
          ...course.topics.slice(0, 1).map((topic) => `Starts: ${topic.title}`),
        ].filter(Boolean),
      },
      gate: { type: 'open' },
    };
  },
  href: (id) => `${pagePath('course')}/${encodeURIComponent(id)}`,
  search: async (query, limit) =>
    rankByText(
      getLiveCatalog().courses,
      query,
      (course) => [course.title, course.summary, course.id],
      limit,
    ).map((course) => ({
      type: 'course' as const,
      id: course.id,
      title: course.title,
      detail: plural(course.topics.length, 'section'),
    })),
  // `/learn/map/{courseId}`
  parseUrl: (url) => {
    const id = pageTail(url, pagePath('course'));
    return id && getLiveCatalog().getCourse(id) ? id : null;
  },
};
