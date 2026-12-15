/**
 * One idempotency key per operator intent.
 *
 * The key is reused while the same intent is retried (a lost response, a second
 * click) and replaced the moment the intent changes or succeeds, so a retry is
 * one operation and a different amount is never reported as the earlier one.
 */
export interface OperatorIntentKey {
  /** The key for this intent, minted on first use. */
  for(intent: string): string;
  /** Call after a confirmed success: the next submission is a new operation. */
  settle(): void;
}

export function createOperatorIntentKey(): OperatorIntentKey {
  let held: { intent: string; key: string } | null = null;
  return {
    for(intent) {
      if (held?.intent !== intent) held = { intent, key: crypto.randomUUID() };
      return held.key;
    },
    settle() {
      held = null;
    },
  };
}
