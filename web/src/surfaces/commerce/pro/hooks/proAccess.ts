import type { PlanAllowance } from '@/lib/billing/planAllowances';
import { exceedsAllowance, type ProFeature } from '@/lib/billing/proFeatures';
import type { ProViewer } from './useProViewer';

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
  /** The viewer's plan is not known, so nothing is offered. */
  | 'unconfirmed'
  /** Off for this viewer: a release flag, or a catalog where Pro does not include it. */
  | 'unavailable';

export interface ProAccessInput {
  readonly configSettled: boolean;
  readonly released: boolean;
  readonly viewer: ProViewer;
  /** The plan flag's answer; ignored for a feature an allowance opens. */
  readonly flagAllowed: boolean;
  /** The viewer's limit on the meter that opens the feature, or part of it. */
  readonly currentLimit: number | null;
  readonly proIncludes: boolean;
  readonly proAllowance: PlanAllowance | null;
}

const WITHOUT_A_PLAN: Readonly<Partial<Record<ProViewer, ProAccess>>> = {
  checking: 'checking',
  guest: 'signed-out',
  'session-expired': 'session-expired',
  unconfirmed: 'unconfirmed',
  withheld: 'unconfirmed',
};

export function resolveProAccess(
  entitlement: ProFeature['entitlement'],
  input: ProAccessInput,
): ProAccess {
  const { viewer, proIncludes } = input;
  if (!input.configSettled) return 'checking';
  if (!input.released) return 'unavailable';
  if (viewer === 'staff') return 'included';
  if (entitlement.kind === 'flag' && input.flagAllowed) return 'included';

  const current = input.currentLimit ?? 0;
  if (current === 0 && !proIncludes) return 'unavailable';
  const unplanned = WITHOUT_A_PLAN[viewer];
  if (unplanned) return unplanned;

  if (viewer === 'member') return current === 0 ? 'unavailable' : 'included';
  if (current === 0) return 'locked';
  const proHasMore =
    entitlement.kind === 'flag' ? proIncludes : exceedsAllowance(input.proAllowance, current);
  return proHasMore ? 'limited' : 'included';
}

export function canOpenProFeature(access: ProAccess): boolean {
  return access === 'included' || access === 'limited';
}
