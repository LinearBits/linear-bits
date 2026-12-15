import { useMemo } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { resolveRunAllowances, type RunAllowances } from '@/lib/billing/planAllowances';

export * from '@/lib/billing/planAllowances';

/** {@link resolveRunAllowances} against the live catalog. */
export function useRunAllowances(paidPlanId = 'pro'): RunAllowances {
  const plans = useOptionalEntitlements()?.fullCatalog?.plans;
  return useMemo(() => resolveRunAllowances(plans, paidPlanId), [plans, paidPlanId]);
}
