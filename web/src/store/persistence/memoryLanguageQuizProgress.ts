import { useSyncExternalStore } from 'react';
import {
  pullMemoryLanguageProgress,
  pushMemoryLanguageProgress,
  type MemoryLanguageProgressRow,
} from '@/platform';
import { getPlatformFetchAudienceKey } from '@/platform/api/platformClient';
import { syncFailure, type SyncResult } from '@/lib/network/syncResult';
import { createSyncStore } from '@/store/createSyncStore';
import {
  MEMORY_LANGUAGE_PROGRESS_STORAGE_KEY,
  MEMORY_LANGUAGE_PROGRESS_VERSION,
  registerMemoryLanguageGuestProgressReader,
} from '@/store/persistence/memoryLanguageGuestProgress';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { MEMORY_LANGUAGE_QUIZ_QUESTION_IDS } from '@/lib/memory/memoryLanguageQuizQuestionIds';

/**
 * The City Decoder passport, as one shared store.
 *
 * The quiz now runs in a dialog that can open from the Language Bible page,
 * the landing page, or a memory room, while the Bible page keeps a passport
 * on screen behind it. All of them read and write the same local-storage key
 * through this store, so a correct answer inside the dialog moves every
 * passport that is currently mounted — including one in another tab, via the
 * `storage` event.
 */
export interface MemoryLanguageQuizProgress {
  version: string;
  completed: readonly string[];
  revision: number;
}

const VERSION = MEMORY_LANGUAGE_PROGRESS_VERSION;
/** The pre-dialog key, kept verbatim so nobody's passport resets. */
export const MEMORY_LANGUAGE_QUIZ_PROGRESS_KEY = MEMORY_LANGUAGE_PROGRESS_STORAGE_KEY;

const QUIZ_QUESTION_IDS = new Set<string>(MEMORY_LANGUAGE_QUIZ_QUESTION_IDS);

const EMPTY: MemoryLanguageQuizProgress = { version: VERSION, completed: [], revision: 0 };
let activeSubscriptions = 0;
let inMemoryProgress = EMPTY;
let storageWriteFailed = false;

function normalizeCompleted(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.filter((id): id is string => typeof id === 'string' && QUIZ_QUESTION_IDS.has(id)),
    ),
  ];
}

export function hydrateMemoryLanguageQuizProgress(value: unknown): MemoryLanguageQuizProgress {
  if (!value || typeof value !== 'object') return EMPTY;
  const parsed = value as Partial<MemoryLanguageQuizProgress>;
  if (parsed.version !== VERSION) return EMPTY;
  const completed = normalizeCompleted(parsed.completed);
  const revision =
    typeof parsed.revision === 'number' &&
    Number.isSafeInteger(parsed.revision) &&
    parsed.revision >= 0
      ? parsed.revision
      : 0;
  return completed.length === 0 && revision === 0
    ? EMPTY
    : { version: VERSION, completed, revision };
}

function fromServerRow(
  row: MemoryLanguageProgressRow | undefined,
): MemoryLanguageQuizProgress | null {
  if (
    !row ||
    row.version !== VERSION ||
    !Array.isArray(row.completedQuestionIds) ||
    !Number.isSafeInteger(row.revision) ||
    row.revision < 0
  )
    return null;
  return hydrateMemoryLanguageQuizProgress({
    version: row.version,
    completed: row.completedQuestionIds,
    revision: row.revision,
  });
}

function unionProgress(
  local: MemoryLanguageQuizProgress,
  remote: MemoryLanguageQuizProgress,
): MemoryLanguageQuizProgress {
  return {
    version: VERSION,
    completed: normalizeCompleted([...remote.completed, ...local.completed]),
    revision: Math.max(local.revision, remote.revision),
  };
}

async function pullProgress(): Promise<MemoryLanguageQuizProgress | null> {
  const result = await pullMemoryLanguageProgress(VERSION);
  if (!result.ok || !result.data) return null;
  return fromServerRow(result.data.progress);
}

async function refreshAfterConflict(): Promise<MemoryLanguageQuizProgress | SyncResult> {
  const result = await pullMemoryLanguageProgress(VERSION);
  if (!result.ok) return syncFailure(result.status, result.error);
  const progress = fromServerRow(result.data?.progress);
  return progress ?? syncFailure(502, 'invalid memory language progress response');
}

/**
 * The server accepts at most one newly-mastered question per write. Pulling first
 * and advancing one id at a time preserves offline work, while a 409 refreshes
 * the revision and retries without dropping either device's completed ids.
 */
export async function syncMemoryLanguageQuizProgress(
  local: MemoryLanguageQuizProgress,
  opts: { keepalive?: boolean } = {},
): Promise<SyncResult> {
  const audience = getPlatformFetchAudienceKey();
  const audienceChanged = () => getPlatformFetchAudienceKey() !== audience;
  const initial = await refreshAfterConflict();
  if (audienceChanged()) return syncFailure(401, 'Quiz progress sync session changed');
  if ('ok' in initial) return initial;

  const target = normalizeCompleted([...initial.completed, ...local.completed]);
  let current = initial;
  for (const questionId of target) {
    if (current.completed.includes(questionId)) continue;
    let conflicts = 0;
    while (!current.completed.includes(questionId)) {
      const result = await pushMemoryLanguageProgress(
        {
          version: VERSION,
          completedQuestionIds: [...current.completed, questionId],
          revision: current.revision,
        },
        opts,
      );
      if (audienceChanged()) return syncFailure(401, 'Quiz progress sync session changed');
      if (result.ok) {
        const acknowledged = fromServerRow(result.data?.progress);
        if (
          !acknowledged ||
          acknowledged.revision <= current.revision ||
          !acknowledged.completed.includes(questionId) ||
          current.completed.some((id) => !acknowledged.completed.includes(id))
        ) {
          return syncFailure(502, 'invalid memory language progress response');
        }
        current = acknowledged;
        continue;
      }
      if (result.status !== 409 || conflicts >= 2) {
        return syncFailure(result.status, result.error);
      }
      conflicts += 1;
      const refreshed = await refreshAfterConflict();
      if (audienceChanged()) return syncFailure(401, 'Quiz progress sync session changed');
      if ('ok' in refreshed) return refreshed;
      current = refreshed;
    }
  }
  return { ok: true, retryable: false, status: 200, code: 'synced', value: current };
}

const progressSync = createServerSync<MemoryLanguageQuizProgress>({
  key: MEMORY_LANGUAGE_QUIZ_PROGRESS_KEY,
  empty: EMPTY,
  pull: pullProgress,
  push: syncMemoryLanguageQuizProgress,
  merge: unionProgress,
  fromPushValue: hydrateMemoryLanguageQuizProgress,
  persist: (progress) => {
    inMemoryProgress = progress;
    try {
      window.localStorage.setItem(MEMORY_LANGUAGE_QUIZ_PROGRESS_KEY, JSON.stringify(progress));
      storageWriteFailed = false;
    } catch {
      storageWriteFailed = true;
      // The in-memory passport still works for this tab when storage is unavailable.
    }
  },
  debounceMs: 250,
});

function loadStoredProgress(): MemoryLanguageQuizProgress {
  if (typeof window === 'undefined') return EMPTY;
  if (storageWriteFailed) return inMemoryProgress;
  try {
    const raw = window.localStorage.getItem(MEMORY_LANGUAGE_QUIZ_PROGRESS_KEY);
    inMemoryProgress = hydrateMemoryLanguageQuizProgress(raw ? (JSON.parse(raw) as unknown) : null);
    return inMemoryProgress;
  } catch {
    return inMemoryProgress;
  }
}

function sameProgress(
  left: MemoryLanguageQuizProgress,
  right: MemoryLanguageQuizProgress,
): boolean {
  return (
    left.revision === right.revision &&
    left.completed.length === right.completed.length &&
    left.completed.every((id, index) => id === right.completed[index])
  );
}

const store = createSyncStore<MemoryLanguageQuizProgress>(
  MEMORY_LANGUAGE_QUIZ_PROGRESS_KEY,
  loadStoredProgress,
  progressSync.save,
);
progressSync.attach(store);
registerMemoryLanguageGuestProgressReader(() => {
  const progress = readMemoryLanguageQuizProgress();
  return progress.completed.length
    ? { version: progress.version, completedQuestionIds: [...progress.completed] }
    : null;
});

export function readMemoryLanguageQuizProgress(): MemoryLanguageQuizProgress {
  if (activeSubscriptions === 0) {
    const stored = loadStoredProgress();
    if (!sameProgress(stored, store.get())) store.set(stored);
  }
  return store.get();
}

export function subscribeMemoryLanguageQuizProgress(listener: () => void): () => void {
  if (activeSubscriptions === 0) {
    const stored = loadStoredProgress();
    const current = store.get();
    if (!sameProgress(stored, current)) store.set(stored);
  }
  activeSubscriptions += 1;
  const unsubscribe = store.subscribe(listener);
  return () => {
    unsubscribe();
    activeSubscriptions = Math.max(0, activeSubscriptions - 1);
  };
}

/** Records a mastered question. A repeat answer is a no-op. */
export function markMemoryLanguageQuizMastered(questionId: string): void {
  if (!QUIZ_QUESTION_IDS.has(questionId)) return;
  store.update((current) =>
    current.completed.includes(questionId)
      ? current
      : {
          version: VERSION,
          completed: [...current.completed, questionId],
          revision: current.revision,
        },
  );
}

export function useMemoryLanguageQuizProgress(): MemoryLanguageQuizProgress {
  return useSyncExternalStore(
    subscribeMemoryLanguageQuizProgress,
    readMemoryLanguageQuizProgress,
    () => EMPTY,
  );
}

export function resetMemoryLanguageQuizProgressForTests(): void {
  storageWriteFailed = false;
  store.set(loadStoredProgress());
}
