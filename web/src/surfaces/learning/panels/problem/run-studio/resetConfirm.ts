/**
 * One rule for every control that resets the Run Studio editor to its starter:
 * the gear menu's "Reset recall" (an inline confirm row) and the quick-actions
 * dock's Reset (a native confirm). A reset replaces the persisted, synced draft,
 * so past a few lines it must ask first wherever it is offered.
 */
const RESET_CONFIRM_ABOVE_LINES = 3;

export const RESET_CONFIRM_PROMPT = 'Reset code to starter?';

/** Whether resetting a draft of `lineCount` lines throws away enough code to ask first. */
export function resetNeedsConfirm(lineCount: number): boolean {
  return lineCount > RESET_CONFIRM_ABOVE_LINES;
}

/** True when the reset may go ahead: a short draft, or the learner confirmed. */
export function confirmCodeReset(
  lineCount: number,
  ask: (message: string) => boolean = (message) => window.confirm(message),
): boolean {
  return !resetNeedsConfirm(lineCount) || ask(RESET_CONFIRM_PROMPT);
}
