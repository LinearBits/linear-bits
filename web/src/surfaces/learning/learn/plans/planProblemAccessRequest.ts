import { useSyncExternalStore } from 'react';
import type { CatalogLockReason } from '@/content/catalogLock';

export interface PlanProblemAccessRequest {
  itemId: string;
  /**
   * The clicking surface's read of the lock, kept because it keys the dedupe —
   * NOT the ask that gets rendered. {@link PlanProblemAccessDialogHost}
   * re-resolves the verdict and the wallet when the request lands, so a caller
   * that guesses 'plan' for a learner holding tokens still gets the spend
   * offered rather than a subscription.
   */
  reason: CatalogLockReason;
}

let current: PlanProblemAccessRequest | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

export function requestPlanProblemAccess(itemId: string, reason: CatalogLockReason): void {
  const clean = itemId.trim();
  if (!clean) return;
  if (current?.itemId === clean && current.reason === reason) return;
  current = { itemId: clean, reason };
  emit();
}

export function dismissPlanProblemAccess(): void {
  if (current === null) return;
  current = null;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot(): PlanProblemAccessRequest | null {
  return current;
}

export function usePlanProblemAccessRequest(): PlanProblemAccessRequest | null {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export function resetPlanProblemAccessForTests(): void {
  current = null;
  listeners.clear();
}
