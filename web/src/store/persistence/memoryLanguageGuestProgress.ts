import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { MEMORY_LANGUAGE_QUIZ_QUESTION_IDS } from '@/lib/memory/memoryLanguageQuizQuestionIds';

import {
  MEMORY_LANGUAGE_PROGRESS_STORAGE_KEY,
  MEMORY_LANGUAGE_PROGRESS_VERSION,
} from '@/lib/memory/memoryLanguageQuizPrompt';

export { MEMORY_LANGUAGE_PROGRESS_STORAGE_KEY, MEMORY_LANGUAGE_PROGRESS_VERSION };

export interface MemoryLanguageGuestProgress {
  version: string;
  completedQuestionIds: string[];
}

const QUESTION_IDS = new Set(MEMORY_LANGUAGE_QUIZ_QUESTION_IDS);

type GuestProgressReader = () => MemoryLanguageGuestProgress | null;

interface GuestProgressReaderState {
  reader: GuestProgressReader | null;
}

const READER_TOKEN = createRuntimeToken<GuestProgressReaderState>(
  'store/memoryLanguageGuestProgress/reader',
);

function stateOf(runtime: AppRuntime): GuestProgressReaderState {
  return runtime.get(READER_TOKEN, () => ({ reader: null }));
}

export function registerMemoryLanguageGuestProgressReader(
  reader: GuestProgressReader,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  stateOf(runtime).reader = reader;
}

export function memoryLanguageGuestProgressSnapshot(
  runtime: AppRuntime = currentAppRuntime(),
): MemoryLanguageGuestProgress | null {
  const registered = stateOf(runtime).reader?.();
  if (registered) return registered;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MEMORY_LANGUAGE_PROGRESS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { version?: unknown; completed?: unknown };
    if (parsed.version !== MEMORY_LANGUAGE_PROGRESS_VERSION || !Array.isArray(parsed.completed)) {
      return null;
    }
    const completedQuestionIds = [
      ...new Set(
        parsed.completed.filter(
          (id): id is string => typeof id === 'string' && QUESTION_IDS.has(id),
        ),
      ),
    ];
    return completedQuestionIds.length
      ? { version: MEMORY_LANGUAGE_PROGRESS_VERSION, completedQuestionIds }
      : null;
  } catch {
    return null;
  }
}
