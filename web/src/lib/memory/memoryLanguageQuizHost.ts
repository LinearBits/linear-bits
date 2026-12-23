import type { ComponentType } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

/** Props the City Decoder dialog accepts from any host (landing, bible, rooms). */
export type MemoryLanguageQuizDialogProps = {
  onClose: () => void;
  onHideToday?: (() => void) | undefined;
  initialChapterId?: string | undefined;
  /** Open on the spread containing this question id; wins over initialChapterId. */
  initialQuestionId?: string | undefined;
  finale?: { label: string; onAction: () => void } | undefined;
};

type DialogModule = { default: ComponentType<MemoryLanguageQuizDialogProps> };

interface QuizHostState {
  loadDialog: (() => Promise<DialogModule>) | null;
}

const QUIZ_HOST_TOKEN = createRuntimeToken<QuizHostState>('lib/memory/memoryLanguageQuizHost');

function hostState(runtime: AppRuntime): QuizHostState {
  return runtime.get(QUIZ_HOST_TOKEN, () => ({ loadDialog: null }));
}

/** Routing registers the dialog so `memory-room` never imports `memory-language`. */
export function registerMemoryLanguageQuizDialog(
  load: () => Promise<DialogModule>,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  hostState(runtime).loadDialog = load;
}

export function resetMemoryLanguageQuizDialogForTests(
  runtime: AppRuntime = currentAppRuntime(),
): void {
  hostState(runtime).loadDialog = null;
}

export function loadMemoryLanguageQuizDialog(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<DialogModule> {
  const load = hostState(runtime).loadDialog;
  if (!load) {
    return Promise.reject(new Error('Memory language quiz dialog is not registered'));
  }
  return load();
}
