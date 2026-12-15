import type { LessonDef } from './types';
import { getOfflineSnapshotSync } from '../loadOfflineSnapshot';
import { LESSONS, LESSON_LIST } from './registry';

export type { LessonDef, LessonBlock } from './types';
export { LESSON_LIST };

/**
 * Bootstrap lesson lookup. Runtime offline fallback prefers snapshot lessons
 * once `loadOfflineSnapshot` has resolved.
 */
export function getLesson(id: string): LessonDef | undefined {
  const fromSnap = getOfflineSnapshotSync()?.lessons?.[id];
  if (fromSnap) return fromSnap;
  return LESSONS[id];
}

export function hasLesson(id: string): boolean {
  return getLesson(id) !== undefined;
}
