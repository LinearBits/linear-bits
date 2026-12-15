import { OFFLINE_LESSON_IDS } from '@/content/_generated/offlineLessonIds';
import type { Item } from '@/content/types';

const AUTHORED_LESSON_IDS = new Set(OFFLINE_LESSON_IDS);

/**
 * True when the mobile deck can deal this item as swipe cards — a plugin
 * problem, or a reading lesson with an authored body. Browse uses this to keep
 * lessons inside the mobile surface instead of bouncing to the studio; kept
 * out of deckModel so the browse chunk never drags in the plugin loader.
 *
 * Existence comes from the generated lesson-id manifest, not the lessons
 * barrel — importing the barrel pulls every lesson module into the MobileApp
 * chunk. Bodies still resolve through getLesson at card-open time.
 */
export function isMobileDealableItem(item: Item): boolean {
  if (item.pluginId) return true;
  return item.kind === 'reading' && AUTHORED_LESSON_IDS.has(item.lessonId ?? item.id);
}
