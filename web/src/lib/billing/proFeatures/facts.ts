import { countLabel } from '@/lib/utils/plural';
import { describeAllowance, resolvePlanAllowance, type PlanAllowance } from '../planAllowances';
import type { ProCopy, ProFacts } from './types';

type PlanCatalog = Parameters<typeof resolvePlanAllowance>[0];

/** The allowances Pro copy quotes, read from the live catalog. */
export function proFacts(catalog: PlanCatalog, paidPlanId = 'pro'): ProFacts {
  return {
    free: (meter) => resolvePlanAllowance(catalog, 'free', meter),
    pro: (meter) => resolvePlanAllowance(catalog, paidPlanId, meter),
  };
}

/** Whether a plan's allowance is more than `current`. Negative is unlimited. */
export function exceedsAllowance(allowance: PlanAllowance | null, current: number): boolean {
  if (!allowance || current < 0) return false;
  return allowance.limit < 0 || allowance.limit > current;
}

export function proCopy(copy: ProCopy, facts: ProFacts): string {
  return typeof copy === 'string' ? copy : copy(facts);
}

export function sentence(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** "20 AI requests a day", or `fallback` when the plan has none or it is unknown. */
export function quota(
  allowance: PlanAllowance | null,
  noun: readonly [singular: string, plural: string],
  fallback: string,
): string {
  return allowance && allowance.limit !== 0 ? describeAllowance(allowance, noun) : fallback;
}

/** "10 live boards with up to 9 guests each", or null when either count is open-ended. */
export function boardCapacity(
  boards: PlanAllowance | null,
  guests: PlanAllowance | null,
): string | null {
  if (!boards || boards.limit < 0 || !guests || guests.limit < 0) return null;
  return `${countLabel(boards.limit, 'live board')} with up to ${countLabel(guests.limit, 'guest')} each`;
}
