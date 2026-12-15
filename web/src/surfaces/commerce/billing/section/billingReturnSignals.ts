const NON_PURCHASABLE_METERS = new Set(['learn_tokens']);

/** Coarse "did a credit pack land" signal: the sum of every bought balance. */
export function totalCreditBalance(
  me: { balances?: Record<string, number> } | null | undefined,
): number {
  return Object.entries(me?.balances ?? {}).reduce(
    (sum, [key, value]) => (NON_PURCHASABLE_METERS.has(key) ? sum : sum + (value ?? 0)),
    0,
  );
}

/** Coarse "did a one-time unlock land" signal: how many content grants are on file. */
export function unlockedContentCount(
  me: { content?: Record<string, boolean> } | null | undefined,
): number {
  return Object.keys(me?.content ?? {}).length;
}

/**
 * What a customer-portal visit usually changes without touching the plan or its
 * status: a cancellation scheduled (or undone) and the period it runs to. Null
 * until billing has answered.
 */
export function portalScheduleKey(
  me:
    | {
        cancel_at?: string | null;
        cancel_at_period_end?: boolean;
        current_period_end?: string | null;
      }
    | null
    | undefined,
): string | null {
  if (!me) return null;
  return `${me.cancel_at ?? ''}|${me.cancel_at_period_end === true ? 1 : 0}|${me.current_period_end ?? ''}`;
}
