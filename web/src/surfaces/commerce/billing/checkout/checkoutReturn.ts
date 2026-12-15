/** True only when account state actually changed after a checkout return. */
export function checkoutReturnConfirmed(input: {
  kind: 'plan' | 'credits';
  planBefore: string;
  planNow: string;
  statusBefore: string;
  statusNow: string;
  creditsGrew: boolean;
  unlocksGrew: boolean;
  /** This tab started the checkout. A typed success URL must not confirm. */
  pendingPurchase?: boolean;
  periodEndBefore?: string | null;
  periodEndNow?: string | null;
  intervalBefore?: string | null;
  intervalNow?: string | null;
}): boolean {
  if (input.kind === 'credits') return input.creditsGrew;
  const planChanged = input.planNow !== input.planBefore && input.planNow !== 'free';
  const statusActivated =
    (input.statusNow === 'active' || input.statusNow === 'trialing') &&
    input.statusNow !== input.statusBefore;
  const stillPaid =
    input.planNow !== 'free' && (input.statusNow === 'active' || input.statusNow === 'trialing');
  const periodMoved =
    input.pendingPurchase === true &&
    stillPaid &&
    (input.periodEndBefore ?? '') !== '' &&
    (input.periodEndNow ?? '') !== '' &&
    input.periodEndNow !== input.periodEndBefore;
  const intervalMoved =
    input.pendingPurchase === true &&
    stillPaid &&
    (input.intervalBefore ?? '') !== '' &&
    (input.intervalNow ?? '') !== '' &&
    input.intervalNow !== input.intervalBefore;
  return (
    planChanged ||
    statusActivated ||
    input.unlocksGrew ||
    input.creditsGrew ||
    periodMoved ||
    intervalMoved
  );
}

/** Paid Learn access after a plan checkout — Pro (or another paid plan) is live. */
export function paidPlanConfirmed(planId: string, status: string): boolean {
  return planId !== 'free' && (status === 'active' || status === 'trialing');
}
