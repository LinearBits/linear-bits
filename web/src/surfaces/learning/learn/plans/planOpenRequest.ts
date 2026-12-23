/**
 * Cross-surface Practice navigation. Hub vs detail lives in the URL
 * (`#plan/{id}`); these helpers write that hash and notify a mounted
 * Plans surface so a no-op URL write (already on the hub) still runs
 * side effects such as starting the free set.
 */
import { readCurrentPage } from '@/lib/navigation/appRoute';
import { armKeepPlansHash, takeKeepPlansHash, writePlansHash } from '@/lib/navigation/plansRoute';

const PLAN_OPEN_REQUEST_EVENT = 'linearbits:plan-open-request';

function notify(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(PLAN_OPEN_REQUEST_EVENT));
}

export function requestPlanOpen(planId: string): void {
  const alreadyOnPlans = readCurrentPage() === 'plans';
  writePlansHash(planId, { replace: false });
  if (!alreadyOnPlans) armKeepPlansHash();
  notify();
}

/** Ask the Plans surface for the hub — it may be sitting on a plan's detail. */
export function requestPlansHub(): void {
  takeKeepPlansHash();
  writePlansHash(null, { replace: true });
  notify();
}

export function subscribePlanOpenRequest(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(PLAN_OPEN_REQUEST_EVENT, handler);
  return () => {
    window.removeEventListener(PLAN_OPEN_REQUEST_EVENT, handler);
  };
}
