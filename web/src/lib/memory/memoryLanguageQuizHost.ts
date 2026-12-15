import type { ComponentType } from 'react';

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

let loadDialog: (() => Promise<DialogModule>) | null = null;

/** Routing registers the dialog so `memory-room` never imports `memory-language`. */
export function registerMemoryLanguageQuizDialog(load: () => Promise<DialogModule>): void {
  loadDialog = load;
}

export function resetMemoryLanguageQuizDialogForTests(): void {
  loadDialog = null;
}

export function loadMemoryLanguageQuizDialog(): Promise<DialogModule> {
  if (!loadDialog) {
    return Promise.reject(new Error('Memory language quiz dialog is not registered'));
  }
  return loadDialog();
}
