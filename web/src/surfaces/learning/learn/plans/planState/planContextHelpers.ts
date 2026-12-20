import type { ActivePlanState } from '@/domain/learn/ports';
import type { PrepPlan } from '../data/prepPlansApi';
import type { PlansRepository } from '../data/planRepository';
import type { PlanSaveSnapshot } from './planSaveRetryStorage';

export const DEBOUNCE_MS = 1500;
export type PendingPlanSave = { plan: PrepPlan; ids: string[]; comp: Set<string> };
export type RetryPlanSave = { plan: PlanSaveSnapshot; ids: string[]; comp: Set<string> };
export type CompletionOverlay = { ids: ReadonlySet<string>; completed: ReadonlySet<string> };
export type ConfirmedPlanSave = CompletionOverlay & { sequence: number };
export type PlanAudience = { repo: PlansRepository; userId: string | null; isAnonymous: boolean };

export function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

export function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const id of a) if (!b.has(id)) return false;
  return true;
}

export function samePointer(a: ActivePlanState | null, b: ActivePlanState): boolean {
  return a !== null && a.planId === b.planId && a.running === b.running && a.index === b.index;
}

/**
 * Stands in while billing cannot say whether this account's plans live in the
 * account or on this device. Every read fails, so the hub shows its own error
 * and retry instead of listing device plans as the account's; asking again
 * re-reads the plan first.
 */
export function createUnconfirmedPlanRepository(
  recheckPlan: () => Promise<unknown>,
): PlansRepository {
  let asked = false;
  const refuse = async (): Promise<never> => {
    if (asked) {
      await recheckPlan();
      // Lets the provider swap in the confirmed repository before this one
      // reports a failure nobody should see.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    asked = true;
    throw new Error("Couldn't confirm your plan. Try again.");
  };
  return {
    kind: 'cloud',
    summaries: refuse,
    list: refuse,
    get: refuse,
    create: refuse,
    update: refuse,
    delete: refuse,
    setArchived: refuse,
    refreshFreePractice: refuse,
    generate: async () => null,
  };
}
