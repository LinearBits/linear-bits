/**
 * Whether the City Decoder should auto-open when a host that opted into the
 * arrival prompt is entered. Memory rooms stay on the painting and do not
 * consult this; Spatial still opens the quiz on demand.
 *
 * Closing the dialog is for now. "Don't show the dialog today" writes today's
 * local calendar date; the next calendar day the rooms ask again. Spatial
 * still opens the quiz on demand while the day is snoozed.
 */
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { MEMORY_LANGUAGE_QUIZ_HIDDEN_ON_KEY } from './memoryLanguageStorageKeys';
export {
  MEMORY_LANGUAGE_PROGRESS_STORAGE_KEY,
  MEMORY_LANGUAGE_PROGRESS_VERSION,
} from './memoryLanguageStorageKeys';

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function localCalendarDate(now = Date.now()): string {
  const date = new Date(now);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// `safeLocalStorage` guards the getter only; the calls themselves can still
// throw (quota, a private window), and this runs from a click on the boot path.
export function isMemoryLanguageQuizHiddenToday(now = Date.now()): boolean {
  let stored: string | null = null;
  try {
    stored = safeLocalStorage()?.getItem(MEMORY_LANGUAGE_QUIZ_HIDDEN_ON_KEY) ?? null;
  } catch {
    return false;
  }
  return DATE_KEY.test(stored ?? '') && stored === localCalendarDate(now);
}

export function hideMemoryLanguageQuizToday(now = Date.now()): void {
  try {
    safeLocalStorage()?.setItem(MEMORY_LANGUAGE_QUIZ_HIDDEN_ON_KEY, localCalendarDate(now));
  } catch {
    // Best effort: the prompt simply shows again next time.
  }
}

export function clearMemoryLanguageQuizHide(): void {
  try {
    safeLocalStorage()?.removeItem(MEMORY_LANGUAGE_QUIZ_HIDDEN_ON_KEY);
  } catch {
    // Nothing to clear when storage is unreachable.
  }
}
