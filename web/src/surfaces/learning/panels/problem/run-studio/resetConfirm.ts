import { requestConfirm } from '@/lib/chrome/confirmDialogStore';

/**
 * One rule for every control that resets the Run Studio editor to its starter:
 * the gear menu's "Reset recall" (an inline confirm row) and the quick-actions
 * dock's Reset (the app's dialog). A reset replaces the persisted, synced draft,
 * so past a few lines it must ask first wherever it is offered.
 */
const RESET_CONFIRM_ABOVE_LINES = 3;

export const RESET_CONFIRM_PROMPT = 'Reset code to starter?';

/** Whether resetting a draft of `lineCount` lines throws away enough code to ask first. */
export function resetNeedsConfirm(lineCount: number): boolean {
  return lineCount > RESET_CONFIRM_ABOVE_LINES;
}

/** Runs `reset` for a short draft, or once the learner confirms. */
export async function resetWhenConfirmed(
  lineCount: number,
  reset: () => void,
  ask: typeof requestConfirm = requestConfirm,
): Promise<void> {
  const confirmed =
    !resetNeedsConfirm(lineCount) ||
    (await ask({
      title: RESET_CONFIRM_PROMPT,
      body: 'The starter replaces the code in your editor.',
      confirmLabel: 'Reset code',
    }));
  if (confirmed) reset();
}
