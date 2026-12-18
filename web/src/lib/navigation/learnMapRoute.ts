import { decodeRoutePart, pathnameRest } from '@/lib/navigation/appRoute';
import {
  canonicalCourseId,
  canonicalTopicId,
  legacyCourseChapter,
} from '@/lib/content/courseContinuity';

function routeCourseId(): string | null | undefined {
  if (typeof location === 'undefined') return null;
  const parts = pathnameRest(location.pathname).split('/');
  if (parts[0] !== 'learn' || parts[1] !== 'map') return null;
  if (parts.length === 2) return null;
  if (parts.length !== 3) return undefined;
  const id = parts[2]?.trim();
  if (!id) return undefined;
  const decoded = decodeRoutePart(id);
  return decoded || undefined;
}

export function readMapCourseId(): string | null | undefined {
  const id = routeCourseId();
  return id ? canonicalCourseId(legacyCourseChapter(id)?.courseId ?? id) : id;
}

export type MapRootView = 'courses' | 'roadmap' | 'flowchart';

export function readMapRootView(): MapRootView {
  if (typeof location === 'undefined') return 'courses';
  const raw = new URLSearchParams(location.search).get('view');
  if (raw === 'roadmap' || raw === 'flowchart') return raw;
  return 'courses';
}

export function readMapChapterId(): string | null {
  if (typeof location === 'undefined') return null;
  const chapter = new URLSearchParams(location.search).get('chapter');
  if (chapter) return canonicalTopicId(chapter);
  const id = routeCourseId();
  return id ? (legacyCourseChapter(id)?.chapterId ?? null) : null;
}
