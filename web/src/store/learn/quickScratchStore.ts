import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  ensureScratchForProblem,
  ensureScratchForSnippet,
  setActiveScratchId,
  type EnsureSnippetScratchOptions,
} from '@/store/persistence/multiScratchStore';
import type { ScratchLang, ScratchType } from '@/store/persistence/scratchTemplates';

export interface QuickScratchRequest {
  readonly problemId?: string | undefined;
  readonly problemTitle?: string | undefined;
  readonly scratchId?: string | undefined;
  readonly initialType?: ScratchType | undefined;
  /** The language a new problem scratch starts in (the app default when unset). */
  readonly codeLang?: ScratchLang | undefined;
  /** Open (or create) the one scratch that owns this lesson snippet. */
  readonly snippet?: EnsureSnippetScratchOptions | undefined;
}

interface QuickScratchState {
  readonly open: boolean;
  readonly problemId?: string | undefined;
  readonly problemTitle?: string | undefined;
  readonly scratchId?: string | undefined;
}

interface QuickScratchStoreRecord {
  state: QuickScratchState;
  readonly listeners: Set<() => void>;
}

const QUICK_SCRATCH_TOKEN = createRuntimeToken<QuickScratchStoreRecord>(
  'store/learn/quickScratchStore',
);

function emit(record: QuickScratchStoreRecord): void {
  for (const listener of [...record.listeners]) {
    listener();
  }
}

function recordOf(runtime: AppRuntime): QuickScratchStoreRecord {
  return runtime.get(QUICK_SCRATCH_TOKEN, (rt) => {
    const record: QuickScratchStoreRecord = {
      state: { open: false },
      listeners: new Set(),
    };
    rt.onAccountReset(() => {
      if (!record.state.open) return;
      record.state = {
        open: false,
        problemId: undefined,
        problemTitle: undefined,
        scratchId: undefined,
      };
      emit(record);
    });
    return record;
  });
}

export function openQuickScratch(request: QuickScratchRequest = {}, runtime?: AppRuntime): void {
  let targetScratchId = request.scratchId;
  let problemTitle = request.problemTitle;

  if (request.snippet) {
    const scratch = ensureScratchForSnippet(request.snippet);
    targetScratchId = scratch.id;
    problemTitle = request.snippet.lesson?.lessonTitle ?? scratch.problemTitle ?? problemTitle;
  } else if (request.problemId) {
    const scratch = ensureScratchForProblem(
      request.problemId,
      request.problemTitle,
      request.initialType,
      request.codeLang,
    );
    targetScratchId = scratch.id;
  } else if (targetScratchId) {
    setActiveScratchId(targetScratchId);
  }

  if (!runtime) return;
  const record = recordOf(runtime);
  record.state = {
    open: true,
    problemId: request.problemId,
    problemTitle,
    scratchId: targetScratchId,
  };
  emit(record);
}

export function closeQuickScratch(runtime?: AppRuntime): void {
  if (!runtime) return;
  const record = recordOf(runtime);
  if (!record.state.open) return;
  record.state = {
    open: false,
    problemId: undefined,
    problemTitle: undefined,
    scratchId: undefined,
  };
  emit(record);
}

export function toggleQuickScratch(runtime?: AppRuntime): void {
  if (!runtime) return;
  if (recordOf(runtime).state.open) {
    closeQuickScratch(runtime);
  } else {
    openQuickScratch({}, runtime);
  }
}

export function getQuickScratchState(runtime?: AppRuntime): QuickScratchState {
  return runtime ? recordOf(runtime).state : { open: false };
}

export function isQuickScratchOpen(runtime?: AppRuntime): boolean {
  return runtime ? recordOf(runtime).state.open : false;
}

export function subscribeQuickScratch(runtime: AppRuntime, callback: () => void): () => void {
  const record = recordOf(runtime);
  record.listeners.add(callback);
  return () => {
    record.listeners.delete(callback);
  };
}

export function useQuickScratchState(): QuickScratchState {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (callback: () => void) => subscribeQuickScratch(runtime, callback),
    [runtime],
  );
  const read = useCallback(() => getQuickScratchState(runtime), [runtime]);
  return useSyncExternalStore(subscribe, read, read);
}

export function resetQuickScratchForTests(runtime?: AppRuntime): void {
  if (!runtime) return;
  const record = recordOf(runtime);
  record.state = { open: false };
  emit(record);
}
