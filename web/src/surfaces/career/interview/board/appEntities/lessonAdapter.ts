/**
 * Lessons and quizzes: catalog `reading` / `quiz` items. The catalog is already
 * in memory (the board's problem cards read it), so nothing loads; the gate is
 * the catalog's own verdict, which walls the summary for a locked viewer.
 */
import { GraduationCapIcon } from 'lucide-react';
import { getLiveCatalog } from '@/content/catalogStore';
import type { Item } from '@/content/types';
import { problemStudioUrl } from '../ideaBoardLinks';
import type { AppEntityAdapter, AppEntityHit } from './appEntityTypes';
import { rankByText } from './appEntityText';

function lessonItem(id: string): Item | undefined {
  const item = getLiveCatalog().getItem(id);
  return item && item.kind !== 'problem' ? item : undefined;
}

export const lessonAdapter: AppEntityAdapter = {
  type: 'lesson',
  label: 'Lesson',
  icon: GraduationCapIcon,
  color: 'lavender',
  load: async (id) => {
    const item = lessonItem(id);
    if (!item) return null;
    const catalog = getLiveCatalog();
    const course = catalog.getCourse(item.courseId);
    const topic = catalog.getTopic(item.topicId);
    return {
      view: {
        title: item.title,
        subtitle: [item.kind === 'quiz' ? 'Quiz' : 'Lesson', course?.title ?? topic?.title]
          .filter(Boolean)
          .join(' · '),
        blurb: (item.summary || item.gist || item.learningObjectives[0] || '').trim() || undefined,
        facts: [
          item.estimatedMinutes ? `${item.estimatedMinutes} min` : '',
          topic && topic.title !== course?.title ? topic.title : '',
          item.passPct ? `Pass ${item.passPct}%` : '',
          item.learningObjectives.length ? `${item.learningObjectives.length} objectives` : '',
        ].filter(Boolean),
      },
      gate: { type: 'catalog', itemId: item.id },
    };
  },
  href: (id) => problemStudioUrl(id),
  search: async (query, limit) => {
    const items = getLiveCatalog().items.filter((item) => item.kind !== 'problem');
    return rankByText(
      items,
      query,
      (item) => [item.title, item.tags.join(' '), item.topicId, item.courseId],
      limit,
    ).map((item): AppEntityHit => ({
      type: 'lesson',
      id: item.id,
      title: item.title,
      detail: item.kind === 'quiz' ? 'Quiz' : 'Lesson',
    }));
  },
  // Workspace links carry `?item=`; problems are claimed by the problem kind first.
  parseUrl: (url) => {
    const id = url.searchParams.get('item');
    return id && lessonItem(id) ? id : null;
  },
};
