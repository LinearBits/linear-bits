import { useMemo } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { resolveRunAllowances, type RunAllowances } from '@/lib/billing/planAllowances';

export {
  FALLBACK_PLAN_ALLOWANCES,
  allowancePeriodPhrase,
  describeAllowance,
  paidRunLimitsPhrase,
  planAllowance,
  resolvePlanAllowance,
  resolveRunAllowances,
  runsAndTracesPhrase,
} from '@/lib/billing/planAllowances';
export type {
  MeterKey,
  PlanAllowance,
  PlanAllowancePeriod,
  RunAllowances,
} from '@/lib/billing/planAllowances';

/** {@link resolveRunAllowances} against the live catalog. */
export function useRunAllowances(paidPlanId = 'pro'): RunAllowances {
  const plans = useOptionalEntitlements()?.fullCatalog?.plans;
  return useMemo(() => resolveRunAllowances(plans, paidPlanId), [plans, paidPlanId]);
}
