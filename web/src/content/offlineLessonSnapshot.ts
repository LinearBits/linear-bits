import type { LessonDef } from './lessons/types';
import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import { loadOfflineSnapshot } from './loadOfflineSnapshot';
import { hasOwn } from '@/lib/runtime/hasOwn';

const publicOfflineItemIds = new Set<string>(FREE_PRACTICE_ITEM_IDS);

export function isPublicOfflineLessonItem(itemId: string): boolean {
  return publicOfflineItemIds.has(itemId);
}

/**
 * Runtime-only public fallback. The generated snapshot is filtered too, but
 * this allowlist keeps a future generator regression from exposing a paid body.
 */
export async function loadOfflineLesson(
  itemId: string,
  lessonId = itemId,
): Promise<LessonDef | null> {
  if (!isPublicOfflineLessonItem(itemId)) return null;
  const snapshot = await loadOfflineSnapshot();
  const lessons = snapshot?.lessons;
  return lessons && hasOwn(lessons, lessonId) ? (lessons[lessonId] ?? null) : null;
}
