import { useSyncExternalStore } from 'react';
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

let state: QuickScratchState = {
  open: false,
};

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function openQuickScratch(request: QuickScratchRequest = {}): void {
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

  state = {
    open: true,
    problemId: request.problemId,
    problemTitle,
    scratchId: targetScratchId,
  };
  emit();
}

export function closeQuickScratch(): void {
  if (!state.open) return;
  state = {
    open: false,
    problemId: undefined,
    problemTitle: undefined,
    scratchId: undefined,
  };
  emit();
}

export function toggleQuickScratch(): void {
  if (state.open) {
    closeQuickScratch();
  } else {
    openQuickScratch();
  }
}

export function getQuickScratchState(): QuickScratchState {
  return state;
}

export function isQuickScratchOpen(): boolean {
  return state.open;
}

export function subscribeQuickScratch(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

export function useQuickScratchState(): QuickScratchState {
  return useSyncExternalStore(subscribeQuickScratch, getQuickScratchState, getQuickScratchState);
}

export function resetQuickScratchForTests(): void {
  state = { open: false };
  emit();
}
