import type { PlanAllowance } from '@/lib/billing/planAllowances';
import type { ProFeature } from '@/lib/billing/proFeatures';

export type ProAccess =
  /** The plan or the site config has not answered yet. */
  | 'checking'
  | 'included'
  /** The viewer's plan has some of it and Pro has more. */
  | 'limited'
  | 'locked'
  /** A free account comes before any plan. */
  | 'signed-out'
  | 'session-expired'
  /** Billing could not be read, so a plan the viewer may hold is unknown. */
  | 'unconfirmed'
  /** A release flag keeps it, or the page it opens, off for this viewer. */
  | 'unavailable';

export interface ProAccessInput {
  readonly configSettled: boolean;
  readonly released: boolean;
  readonly staff: boolean;
  readonly signedIn: boolean;
  readonly planResolved: boolean;
  readonly sessionExpired: boolean;
  readonly planConfirmed: boolean;
  /** The plan flag's answer; ignored for a feature an allowance opens. */
  readonly flagAllowed: boolean;
  /** The viewer's limit on the meter that opens the feature, or part of it. */
  readonly currentLimit: number | null;
  readonly proAllowance: PlanAllowance | null;
}

function raisedByPro(current: number, pro: PlanAllowance | null): boolean {
  if (!pro || current < 0) return false;
  return pro.limit < 0 || pro.limit > current;
}

export function resolveProAccess(
  entitlement: ProFeature['entitlement'],
  input: ProAccessInput,
): ProAccess {
  if (!input.configSettled) return 'checking';
  if (!input.released) return 'unavailable';
  if (input.staff) return 'included';
  if (entitlement.kind === 'flag' && input.flagAllowed) return 'included';
  if (!input.planResolved) return 'checking';
  if (input.sessionExpired) return 'session-expired';
  if (!input.signedIn) return 'signed-out';
  if (!input.planConfirmed) return 'unconfirmed';
  const current = input.currentLimit ?? 0;
  if (current === 0) return 'locked';
  if (entitlement.kind === 'flag') return 'limited';
  return raisedByPro(current, input.proAllowance) ? 'limited' : 'included';
}

export function canOpenProFeature(access: ProAccess): boolean {
  return access === 'included' || access === 'limited';
}
